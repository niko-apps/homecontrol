// Home Control – © 2026 Niko.T (github.com/niko-apps) · MIT-Lizenz
// Home Control – Musik-Seite (Sonos, Spotify, Playlists, Radio).
// Nutzt die Helfer aus app.js ($, h, api, post, showTab, token).
"use strict";

let muBoxId = "music", muLib = { type: localStorage.getItem("hc_mu_type") || "playlist", q: "", profile: localStorage.getItem("hc_mu_profile") || "" };
const muPicks = {};
let muHold = 0, muSig = "";   // während der Regler bewegt wird, nicht neu zeichnen
let MU = null, muSel = localStorage.getItem("hc_music_speaker") || "", muTimer = null, muBrowse = null;

// ---------- Musik ----------
async function renderMusic(boxId) {
  clearTimeout(muTimer);
  if (boxId) muBoxId = boxId;
  if (!$("#" + muBoxId) || $("#" + muBoxId).closest("section")?.hidden) muBoxId = !$('[data-page="music"]')?.hidden ? "music2" : "music";
  const box = $("#" + muBoxId); if (!box) return;
  try { MU = await api("api/admin/music"); } catch (e) {
    box.innerHTML = ""; box.append(h("p", { class: "muted" }, "Musik nicht verfügbar: " + e.message)); return;
  }
  // Nur neu zeichnen, wenn sich etwas geändert hat und niemand gerade einen Regler/Knopf bedient
  const sig = JSON.stringify(MU) + muBoxId + muSel;
  // Regler (range) behalten nach dem Ziehen mit der Maus den Fokus – der darf das Neuzeichnen nicht aufhalten, nur ein Textfeld
  const act = document.activeElement, busy = Date.now() < muHold || ($("#" + muBoxId).contains(act) && act.tagName === "INPUT" && act.type !== "range");
  if (!$("#" + muBoxId).childElementCount || (!busy && sig !== muSig)) { muSig = sig; drawMusic(); }
  muTimer = setTimeout(() => { if (!$("#" + muBoxId).closest("section").hidden && !document.hidden) renderMusic(); }, 6000);
}
function drawMusic() {
  const box = $("#" + muBoxId); box.innerHTML = "";
  const sp = MU.speakers;
  if (!sp.length) {
    box.append(h("div", { class: "muempty" }, h("div", { class: "big" }, "🎵"),
      h("p", {}, "Noch keine Lautsprecher gefunden."),
      h("p", { class: "muted" }, "In Home Assistant die Integration „Sonos“ hinzufügen (findet die Boxen meist von selbst). Für Spotify zusätzlich „Spotify“ einrichten – dann kannst du hier Playlists auf die Boxen schicken.")));
    return;
  }
  if (!sp.some((s) => s.id === muSel)) muSel = (sp.find((s) => s.playing) || sp[0]).id;
  const cur = sp.find((s) => s.id === muSel);
  const send = async (action, value, extra = {}) => { try { await post("api/admin/music", { entity: cur.id, action, value, ...extra }); } catch (e) { alert(e.message); } setTimeout(renderMusic, 600); };
  const art = cur.art ? h("img", { src: cur.art + "&token=" + encodeURIComponent(token), alt: "" }) : h("div", { class: "noart" }, "🎵");
  // Der Knopf steht genau auf dem Wert: halber Weg = 50 %
  const toVol = (p) => Math.round(p / 10), toPos = (v) => Math.round(Math.max(0, v) * 10);
  const vol = h("input", { type: "range", min: 0, max: 1000, step: 1, value: toPos(cur.volume ?? 0), class: "muvol" });
  const volTxt = h("span", { class: "muted small mupct" }, (cur.volume ?? "–") + " %");
  const paint = () => { vol.style.setProperty("--p", vol.value / 10 + "%"); volTxt.textContent = toVol(vol.value) + " %"; };
  paint(); if (cur.volume == null) volTxt.textContent = "– %";
  const hold = () => { muHold = Date.now() + 5000; };
  vol.onpointerdown = hold; vol.ontouchstart = hold; vol.onmousedown = hold; vol.onfocus = hold;
  vol.oninput = () => { hold(); paint(); };
  vol.onchange = () => { hold(); send("volume", toVol(vol.value)); };
  const now = h("div", { class: "munow" },
    h("div", { class: "muart" + (cur.playing ? " playing" : "") }, art),
    h("div", { class: "mumeta" },
      h("div", { class: "muwhere" }, "🔊 " + cur.name + (cur.group.length > 1 ? ` + ${cur.group.length - 1}` : "")),
      h("div", { class: "mutitle" }, cur.title || (cur.playing ? "Spielt" : "Nichts läuft")),
      h("div", { class: "muartist muted" }, [cur.artist, cur.album].filter(Boolean).join(" · ") || cur.source || " "),
      h("div", { class: "muctl" },
        h("button", { class: "sec round", title: "Zurück", onclick: () => send("prev") }, "⏮"),
        h("button", { class: "round big", title: cur.playing ? "Pause" : "Abspielen", onclick: () => send("toggle") }, cur.playing ? "⏸" : "▶"),
        h("button", { class: "sec round", title: "Weiter", onclick: () => send("next") }, "⏭"),
        cur.shuffle !== null ? h("button", { class: "sec round" + (cur.shuffle ? " on" : ""), title: "Zufall", onclick: () => send("shuffle", !cur.shuffle) }, "🔀") : null),
      h("div", { class: "muvolrow" }, h("button", { class: "sec round small", title: "Stumm", onclick: () => send("mute", !cur.muted) }, cur.muted ? "🔇" : "🔈"), vol, volTxt)));
  // Boxen: antippen = diese steuern; Häkchen = mitspielen (Gruppe)
  const grp = new Set(cur.group.length ? cur.group : [cur.id]);
  const spk = h("div", { class: "muspk" }, h("div", { class: "aulabel" }, "Lautsprecher – antippen zum Steuern, ☑ = spielt mit"));
  for (const s of sp) {
    const c = h("input", { type: "checkbox", checked: grp.has(s.id), disabled: s.id === cur.id || !cur.canGroup, title: s.id === cur.id ? "Diese Box steuerst du gerade" : "Mitspielen lassen" });
    c.onclick = (e) => e.stopPropagation();
    c.onchange = () => { c.checked ? grp.add(s.id) : grp.delete(s.id); send("group", [...grp]); };
    spk.append(h("div", { class: "muchip" + (s.id === cur.id ? " sel" : "") + (s.playing ? " playing" : ""), onclick: () => { muSel = s.id; localStorage.setItem("hc_music_speaker", s.id); muSig = ""; drawMusic(); } },
      c, h("span", { class: "grow" }, s.name), h("small", { class: "muted" }, s.playing ? "♪ " + (s.title || "spielt").slice(0, 24) : s.state === "paused" ? "Pause" : ""),
      s.volume != null ? h("small", { class: "muted" }, s.volume + " %") : null));
  }
  if (sp.length > 1) spk.append(h("div", { class: "chips" },
    h("button", { class: "sec small", onclick: () => send("group", sp.map((s) => s.id)) }, "🏠 Überall spielen"),
    h("button", { class: "sec small", onclick: () => send("group", []) }, "Nur hier")));
  // Musik wählen
  // Die Auswahl bleibt beim automatischen Auffrischen offen (eigenes Element je Karte)
  muPicks[muBoxId] = muPicks[muBoxId] || h("div", { class: "mubrowse" });
  const pick = muPicks[muBoxId];
  const openBrowse = async (cid = null, ctype = null, trail = []) => {
    pick.innerHTML = ""; pick.append(h("p", { class: "muted" }, "Lädt …"));
    let r; try { r = await post("api/admin/music", { action: "browse", entity: cur.id, contentId: cid, contentType: ctype }); } catch (e) { pick.innerHTML = ""; pick.append(h("p", { class: "muted" }, "Durchsuchen geht hier nicht: " + e.message)); return; }
    muBrowse = { r, trail };
    pick.innerHTML = "";
    const head = h("div", { class: "rhead" }, trail.length ? h("button", { class: "sec small", onclick: () => { const t = trail.slice(0, -1); const last = t[t.length - 1]; openBrowse(last?.id || null, last?.type || null, t); } }, "← Zurück") : null,
      h("b", { class: "grow" }, r.title || "Musik"), h("button", { class: "sec small", onclick: () => { pick.innerHTML = ""; } }, "✕"));
    const grid = h("div", { class: "mugrid" });
    for (const c of r.children) {
      const tile = h("button", { class: "mutile", title: c.title }, c.thumb ? h("img", { src: c.thumb, alt: "", loading: "lazy" }) : h("div", { class: "noart" }, c.expand ? "📁" : "🎵"), h("span", {}, c.title));
      tile.onclick = async () => {
        if (c.play && (!c.expand || ["playlist", "album", "track", "music", "favorite"].includes(c.cls))) { await send("playMedia", null, { contentId: c.id, contentType: c.type }); pick.innerHTML = ""; }
        else if (c.expand) openBrowse(c.id, c.type, [...trail, { id: c.id, type: c.type, title: c.title }]);
      };
      grid.append(tile);
    }
    if (!r.children.length) grid.append(h("p", { class: "muted" }, "Leer."));
    pick.append(head, grid);
  };
  const tools = h("div", { class: "chips" }, h("button", { onclick: () => openBrowse() }, "📚 Musik wählen (Favoriten, Spotify, Radio)"));
  if (MU.spotify && MU.spotify.sources.length) {
    const sel = h("select", {}, h("option", { value: "" }, "Spotify abspielen auf …"), ...MU.spotify.sources.map((x) => h("option", { value: x, selected: x === MU.spotify.source }, x)));
    sel.onchange = () => sel.value && send("spotifySource", sel.value, { spotify: MU.spotify.id });
    tools.append(h("span", { class: "spot" }, "🟢 Spotify", sel));
  }
  box.append(h("div", { class: "mulayout" }, now, spk), tools, pick);
}

// ================= Eigene Musik-Seite =================
const MU_TYPES = [["playlist", "📃 Playlists"], ["album", "💿 Alben"], ["artist", "🎤 Künstler"], ["radio", "📻 Radio"], ["track", "🎵 Titel"], ["podcast", "🎙 Podcasts"]];
// Music Assistant läuft als eigene Seite in Home Assistant (Seitenleiste „Music Assistant“)
const haBase = () => /hassio_ingress|\/api\/hassio|\/hassio\/ingress/.test(location.pathname) ? location.origin
  : ((typeof D !== "undefined" && D?.settings?.haUrl) || `${location.protocol}//${location.hostname}`).replace(/\/$/, "");
const maUrl = () => haBase() + "/d5369777_music_assistant";
async function renderMusicPage() {
  await renderMusic("music2");
  drawScenes(); drawProfiles(); drawLibrary(); drawServices(); if (typeof drawAccounts === "function") drawAccounts();
}
function curProfile() { return (MU?.profiles || []).find((p) => p.id === muLib.profile) || null; }
function drawProfiles() {
  const box = $("#muProfiles"); if (!box) return; box.innerHTML = "";
  const ps = MU?.profiles || [];
  const chips = h("div", { class: "muprof" });
  const chip = (p) => h("button", { class: "mupchip" + (muLib.profile === (p?.id || "") ? " sel" : ""), onclick: () => { muLib.profile = p?.id || ""; localStorage.setItem("hc_mu_profile", muLib.profile); drawProfiles(); drawLibrary(); } },
    h("span", { class: "ic" }, p ? p.icon : "🏠"), h("span", {}, p ? p.name : "Alle"), p ? h("small", { class: "muted" }, p.playlists.length + " ♪") : null);
  chips.append(chip(null), ...ps.map(chip));
  const add = h("button", { class: "mupchip add", title: "Neue Person, z. B. ein Familienmitglied mit eigenem Spotify" }, "＋ Person");
  add.onclick = () => profileEditor(null);
  chips.append(add);
  box.append(h("div", { class: "rhead" }, h("h2", { class: "grow" }, "👥 Wer hört?"),
    curProfile() ? h("button", { class: "sec small", title: "Name/Symbol ändern", onclick: () => profileEditor(curProfile()) }, "✏️") : null,
    curProfile() ? h("button", { class: "sec small", onclick: async () => { if (!confirm(`„${curProfile().name}“ entfernen? (Die Musik selbst bleibt.)`)) return; const r = await post("api/admin/music", { action: "profileDelete", id: muLib.profile }); MU.profiles = r.profiles; muLib.profile = ""; drawProfiles(); drawLibrary(); } }, "🗑") : null),
    chips,
    h("p", { class: "muted small" }, curProfile() ? `Oben siehst du die Lieblings-Playlists von ${curProfile().name}. Mit ☆ auf einer Playlist fügst du sie hinzu.` : "Wähle eine Person, dann siehst du ihre Lieblings-Playlists zuerst. Mit ☆ merkst du dir eine Playlist für diese Person."));
}
// ---------- Wessen Musik? Auswahl nach Konto, dazu die Sonos-App; Abgleich von Hand oder im Takt ----------
let muAb = null, muAbAt = 0;   // Stand vom Server: { quellen, takt, takte, at, error, laeuft }
const muTakt = { 0: "von selbst, etwa alle 12 Stunden", 5: "alle 5 Minuten", 10: "alle 10 Minuten", 15: "alle 15 Minuten", 30: "alle 30 Minuten", 60: "jede Stunde", 180: "alle 3 Stunden", 360: "alle 6 Stunden", 720: "alle 12 Stunden", 1440: "einmal am Tag" };
const muMerk = () => { try { return JSON.parse(localStorage.getItem("hc_mu_quelle") || "{}"); } catch { return {}; } };
const muWahl = () => ({ q: "", eigen: false, ...muMerk()[muLib.profile || "alle"] });
function muSetz(x) { const m = muMerk(); m[muLib.profile || "alle"] = { ...muWahl(), ...x }; try { localStorage.setItem("hc_mu_quelle", JSON.stringify(m)); } catch { /* nicht schlimm */ } }
async function muAbHolen(neu) { if (neu || !muAb || Date.now() - muAbAt > 60000) { muAb = await post("api/admin/music", { action: "abgleich", ...(neu || {}) }); muAbAt = Date.now(); if (neu) muShelf.clear(); } return muAb; }
const muQName = (q) => (q.name ? (muAb.quellen.filter((x) => x.name === q.name).length > 1 ? q.name + " · " + q.dienst : q.name) : q.dienst);
// Nur was zur Auswahl passt. Gibt es das gemerkte Konto nicht mehr, zählt „Alle“.
function muPasst(items) {
  const w = muWahl(), q = w.q && items.some((x) => x.von?.includes(w.q)) ? w.q : "", selbst = w.eigen && items.some((x) => x.eigen);
  return items.filter((x) => (!q || x.von?.includes(q)) && (!selbst || x.eigen || !x.von));
}
function muQuellen(items, neu) {
  const row = h("div", { class: "chips muq", role: "group", "aria-label": "Wessen Musik?" }), da = (muAb?.quellen || []).filter((q) => q.an && items.some((x) => x.von?.includes(q.id))), w = muWahl(), q0 = da.some((q) => q.id === w.q) ? w.q : "";
  const chip = (an, tu, ...t) => h("button", { class: "chip" + (an ? " on" : ""), "aria-pressed": String(an), onclick: () => { tu(); neu(); } }, ...t);
  if (da.length > 1) row.append(chip(!q0, () => muSetz({ q: "" }), h("span", {}, "Alle Konten")), ...da.map((q) => chip(q0 === q.id, () => muSetz({ q: q.id }), h("span", q.name ? { "data-noi18n": "" } : {}, muQName(q)), h("small", {}, String(items.filter((x) => x.von?.includes(q.id)).length)))));
  if (items.some((x) => x.eigen) && items.some((x) => !x.eigen)) row.append(chip(w.eigen, () => muSetz({ eigen: !w.eigen }), h("span", {}, "Nur selbst erstellte")));
  row.hidden = !row.childElementCount; return row;
}
// Zeile „Zuletzt abgeglichen“ mit Knopf und Einstellungen
let muAbAuf = false;
function muAbgleich(fertig) {
  const box = h("div", { class: "muab" }), err = h("p", { class: "ka-fehler", role: "alert" });
  const mal = () => {
    if (!muAb) return; const zeit = muAb.at ? new Date(muAb.at) : null, tag = zeit && zeit.toDateString() !== new Date().toDateString();
    const los = h("button", { class: "sec small", disabled: muAb.laeuft }, muAb.laeuft ? "Gleicht ab …" : "Jetzt abgleichen");
    los.onclick = async () => { los.disabled = true; los.textContent = "Gleicht ab …"; err.textContent = ""; try { await muAbHolen({ los: true }); } catch (e) { err.textContent = e.message; } mal(); fertig(); for (const s of [8, 25]) setTimeout(() => { if (box.isConnected) { muShelf.clear(); fertig(); } }, s * 1000); };   // Music Assistant arbeitet im Hintergrund weiter
    const takt = h("select", { "aria-label": "Wie oft abgleichen?" }, ...muAb.takte.map((t) => h("option", { value: t, selected: t === muAb.takt }, muTakt[t]))), setz = async (b) => { err.textContent = ""; try { await muAbHolen(b); mal(); fertig(); } catch (e) { err.textContent = e.message; } };
    takt.onchange = () => setz({ takt: Number(takt.value) });
    const d = h("details", { open: muAbAuf }, h("summary", {}, "Abgleich einstellen"), h("label", { class: "row" }, h("span", { class: "grow" }, "Neue Playlists holen"), takt),
      h("p", { class: "muted small" }, "Im Takt werden nur die Playlists geholt, der Knopf holt alles. Bei sehr kurzem Takt kann Spotify bremsen, eine Stunde reicht meistens."),
      h("h4", {}, "Diese Konten anzeigen und abgleichen"), ...muAb.quellen.map((q) => { const i = h("input", { type: "checkbox", checked: q.an }); i.onchange = () => setz({ quelle: q.id, an: i.checked }); return h("label", { class: "row" }, h("span", { class: "grow" }, h("span", q.name ? { "data-noi18n": "" } : {}, muQName(q)), q.name ? h("small", { class: "muted", "data-noi18n": "" }, " " + q.dienst) : null), i); }));
    d.ontoggle = () => { muAbAuf = d.open; };
    box.replaceChildren(h("div", { class: "row" }, h("span", { class: "grow muted small" }, ...(zeit ? [h("span", {}, "Zuletzt abgeglichen:"), " ", h("span", { "data-noi18n": "" }, (tag ? zeit.toLocaleDateString(document.documentElement.lang || "de", { day: "numeric", month: "short" }) + " " : "") + zeit.toLocaleTimeString(document.documentElement.lang || "de", { hour: "2-digit", minute: "2-digit" }))] : [h("span", {}, "Noch nicht abgeglichen")]), " · ", h("span", {}, muTakt[muAb.takt])), los), ...(muAb.error ? [h("p", { class: "ka-fehler", role: "alert" }, muAb.error)] : []), err, d);
  };
  mal(); muAbHolen().then(mal).catch(() => {}); return box;
}
async function drawLibrary() {
  const box = $("#muLibrary"); if (!box) return; box.innerHTML = "";
  if (!MU?.musicAssistant) {
    box.append(h("div", { class: "muempty" }, h("div", { class: "big" }, "📚"), h("p", {}, "Für Playlists, Spotify, YouTube Music und Radio brauchst du „Music Assistant“."),
      h("p", { class: "muted" }, "Unten bei „Musikdienste verbinden“ steht, wie das geht.")));
    return;
  }
  const prof = curProfile();
  const tabs = h("div", { class: "chips" }, ...MU_TYPES.map(([t, l]) => h("button", { class: t === muLib.type ? "" : "sec", onclick: () => { muLib.type = t; localStorage.setItem("hc_mu_type", t); drawLibrary(); } }, l)));
  const q = h("input", { type: "search", placeholder: "Suchen – Titel, Künstler, Playlist …", value: muLib.q, class: "grow" });
  let qt; q.oninput = () => { clearTimeout(qt); qt = setTimeout(() => { muLib.q = q.value.trim(); fill(); }, 350); };
  const target = h("div", { class: "muted small" });
  const grid = h("div", { class: "mugrid big" }), quelle = h("div");
  box.append(h("div", { class: "rhead" }, h("h2", { class: "grow" }, "📚 Meine Musik"), target,
    h("button", { class: "sec small", onclick: () => $("#muServices")?.scrollIntoView({ behavior: "smooth" }) }, "＋ Dienst verbinden")), tabs, h("div", { class: "row" }, q), quelle, grid, muAbgleich(() => fill()));
  const cur = () => (MU.speakers || []).find((s) => s.id === muSel);
  target.textContent = cur() ? "spielt auf: 🔊 " + cur().name : "";
  const tile = (it) => {
    const fav = prof && prof.playlists.some((x) => x.uri === it.uri);
    const star = prof ? h("span", { class: "mustar" + (fav ? " on" : ""), title: fav ? "Bei " + prof.name + " entfernen" : "Zu " + prof.name + " hinzufügen" }, fav ? "★" : "☆") : null;
    if (star) star.onclick = async (e) => {
      e.stopPropagation();
      const pl = fav ? prof.playlists.filter((x) => x.uri !== it.uri) : [...prof.playlists, { uri: it.uri, name: it.name, image: it.image, type: it.type }];
      const r = await post("api/admin/music", { action: "profile", profile: { ...prof, playlists: pl } }); MU.profiles = r.profiles; drawProfiles(); drawLibrary();
    };
    const t = h("button", { class: "mutile", title: it.name + (it.artist ? " – " + it.artist : "") },
      it.image ? h("img", { src: it.image, alt: "", loading: "lazy" }) : h("div", { class: "noart" }, it.type === "radio" ? "📻" : it.type === "artist" ? "🎤" : "🎵"),
      h("span", {}, it.name), it.artist ? h("small", { class: "muted" }, it.artist) : null, star);
    t.onclick = async () => {
      const s = cur(); if (!s) return alert("Erst oben einen Lautsprecher antippen.");
      t.classList.add("busy");
      try { await playMusic(s.id, it); } catch (e) { alert(e.message); }
      t.classList.remove("busy"); setTimeout(renderMusic, 800);
    };
    return t;
  };
  async function fill() {
    grid.innerHTML = ""; grid.append(h("p", { class: "muted" }, "Lädt …"));
    let items = [];
    try {
      const person = prof?.personId || null;
      if (muLib.q) { const r = await post("api/admin/music", { action: "search", q: muLib.q, person }); items = [...r.playlists, ...r.artists, ...r.albums, ...r.tracks, ...r.radio]; }
      else items = (await post("api/admin/music", { action: "library", type: muLib.type, limit: 200, person, sonos: true })).items;
      await muAbHolen().catch(() => {});
    } catch (e) { grid.innerHTML = ""; grid.append(h("p", { class: "muted" }, "Konnte nicht laden: " + e.message)); return; }
    grid.innerHTML = ""; quelle.replaceChildren(); if (!muLib.q) { quelle.append(muQuellen(items, fill)); items = muPasst(items); }
    if (prof && !muLib.q && muLib.type === "playlist" && prof.playlists.length) {
      grid.append(h("div", { class: "aulabel full" }, "⭐ " + prof.name), ...prof.playlists.map(tile), h("div", { class: "aulabel full" }, "Alle Playlists"));
    }
    grid.append(...items.map(tile));
    if (!items.length) grid.append(h("p", { class: "muted" }, muLib.q ? "Nichts gefunden." : "Hier ist noch nichts. Neue Playlists vom Handy oder PC erscheinen nach dem nächsten Abgleich."));
  }
  fill();
}
function drawServices() {
  const box = $("#muServices"); if (!box) return; box.innerHTML = "";
  const link = (txt, url) => h("a", { href: url, target: "_blank", rel: "noopener", class: "btn sec small" }, txt);
  const S = [
    ["🟢 Spotify (auch Familien-Abo)", "„Music Assistant öffnen“ antippen → links ⚙️ Einstellungen → Anbieter (Providers) → ＋ Hinzufügen → „Spotify“. Jede Person meldet sich selbst auf der Spotify-Seite an. Für jedes Familienmitglied einfach noch einmal „Spotify“ hinzufügen – bis zu 6 Konten. Ihre Playlists erscheinen dann hier, auch neue vom Handy oder PC."],
    ["🔴 YouTube Music", "In Music Assistant → Musikanbieter → ＋ „YouTube Music“, dann selbst anmelden."],
    ["🔵 Amazon Music", "Amazon Music in der Sonos-App verbinden (Einstellungen → Dienste). Danach findest du es oben unter „📚 Musik wählen“ bei den Sonos-Favoriten."],
    ["⚫ Sonos-App", "Playlists und Favoriten aus der Sonos-App stehen von selbst unter „Meine Musik“. Dort filterst du sie mit „Sonos-App“."],
    ["📻 Radio, Podcasts, eigene Musik", "Radio ist schon dabei. Musik vom NAS: in Music Assistant „Dateisystem (SMB)“ hinzufügen."],
  ];
  box.append(h("div", { class: "rhead" }, h("h2", { class: "grow" }, "🔌 Musikdienste verbinden"), link("Music Assistant öffnen ↗", maUrl())),
    h("p", { class: "muted small" }, "Home Control fragt nie nach deinem Passwort. Die Anmeldung machst du immer selbst auf der Seite des Dienstes."),
    h("p", { class: "muted small" }, "Wichtig: In Music Assistant NICHT bei „Player“ / „gefundene Geräte“ suchen (dort fragt es z. B. beim Apple TV nach einem Kopplungscode – das brauchst du nicht). Musikdienste stehen unter ⚙️ Einstellungen → Musikanbieter."),
    h("div", { class: "musvc" }, ...S.map(([t, d]) => h("div", { class: "musvcitem" }, h("b", {}, t), h("p", { class: "muted small" }, d)))));
}
// Auswahl für Automationen: Playlist/Sender suchen
async function musicPicker(onPick, profId) {
  let dlg = $("#muPickDlg");
  if (!dlg) { dlg = h("dialog", { id: "muPickDlg", class: "audialog" }); document.body.append(dlg); }
  dlg.innerHTML = "";
  const q = h("input", { type: "search", placeholder: "Suchen …", class: "grow" });
  const prof = (MU?.profiles || []).find((p) => p.id === profId && p.playlists.length);
  const type = h("select", {}, prof ? h("option", { value: "_prof" }, (prof.icon || "🎧") + " Von " + prof.name) : null, ...MU_TYPES.map(([t, l]) => h("option", { value: t }, l)));
  const grid = h("div", { class: "mugrid" });
  dlg.append(h("div", { class: "rhead" }, h("h2", { class: "grow" }, "🎵 Was soll laufen?"), h("button", { class: "sec small", onclick: () => dlg.close() }, "✕")), h("div", { class: "row" }, type, q), grid);
  const person = prof?.personId || null;
  const show = (items) => { grid.innerHTML = ""; for (const it of items) { const b = h("button", { class: "mutile" }, it.image ? h("img", { src: it.image, alt: "", loading: "lazy" }) : h("div", { class: "noart" }, "🎵"), h("span", {}, it.name)); b.onclick = () => { onPick(it); dlg.close(); }; grid.append(b); } if (!items.length) grid.append(h("p", { class: "muted" }, "Nichts gefunden.")); };
  const load = async () => {
    grid.innerHTML = "Lädt …";
    try {
      if (q.value.trim()) { const r = await post("api/admin/music", { action: "search", q: q.value.trim(), person }); show([...r.playlists, ...r.radio, ...r.albums, ...r.artists, ...r.tracks]); }
      else if (type.value === "_prof") show(prof.playlists);
      else show((await post("api/admin/music", { action: "library", type: type.value, limit: 200, person })).items);
    } catch (e) { grid.textContent = "Musik nicht verfügbar: " + e.message; }
  };
  let t; q.oninput = () => { clearTimeout(t); t = setTimeout(load, 350); }; type.onchange = load;
  dlg.showModal(); load();
}

// ================= Musik-Szenen: Playlist + Räume (je eigene Lautstärke) + optional Uhrzeit =================
let MS = [];
async function drawScenes() {
  const box = $("#muScenes"); if (!box) return;
  try { MS = (await api("api/admin/automations")).list.filter((a) => a.kind === "music"); } catch { MS = []; }
  box.innerHTML = "";
  const spkName = (id) => (MU?.speakers || []).find((x) => x.id === id)?.name || (typeof entName === "function" ? entName(id) : id);
  const grid = h("div", { class: "msgrid" });
  for (const a of MS) {
    const mus = a.actions.filter((x) => x.do === "music");
    const t = a.triggers.find((x) => x.type === "time");
    const play = h("button", { class: "msplay", title: "Jetzt abspielen" }, "▶");
    play.onclick = async (e) => {
      e.stopPropagation(); play.classList.add("busy");
      try { const r = await post("api/admin/automations", { action: "run", id: a.id }); if (!r.ok) alert("Teilweise nicht geklappt:\n" + r.errors.join("\n")); } catch (er) { alert(er.message); }
      play.classList.remove("busy"); setTimeout(renderMusic, 900);
    };
    grid.append(h("div", { class: "mscard" + (a.enabled ? "" : " off") },
      h("div", { class: "mstop" }, h("span", { class: "msicon" }, a.icon || "🎶"), h("div", { class: "grow" }, h("b", {}, a.name), h("div", { class: "muted small" }, "🎵 " + (mus[0]?.title || "Musik") + ((MU?.profiles || []).find((p) => p.id === mus[0]?.by) ? " · von " + MU.profiles.find((p) => p.id === mus[0].by).name : ""))), play),
      h("div", { class: "msrooms" }, ...mus.map((m) => h("span", { class: "mschip" }, "🔊 " + spkName(m.entity) + " · " + m.value + " %"))),
      h("div", { class: "msfoot" }, h("span", { class: "muted small grow" }, t ? `🕐 ${t.at} Uhr · ${dayText(t.days)}${a.enabled ? "" : " (aus)"}` : "👆 nur per Knopf / Sprache"),
        h("button", { class: "sec small", title: "Bearbeiten", onclick: () => sceneEditor(a) }, "✏️"))));
  }
  const add = h("button", { class: "mscard add", onclick: () => sceneEditor(null) }, h("span", { class: "big" }, "＋"), h("span", {}, "Neue Musik-Szene"), h("small", { class: "muted" }, "Playlist, Räume, Lautstärke, Uhrzeit"));
  grid.append(add);
  box.append(h("div", { class: "rhead" }, h("h2", { class: "grow" }, "🎶 Meine Musik-Szenen")),
    h("p", { class: "muted small" }, "Einmal einrichten, danach nur noch ▶ drücken – oder sie startet von selbst zur eingestellten Uhrzeit. Beispiel: „Morgens Bäder“ – ruhige Playlist, Bad 10 %, Kinderbad 8 %, Mo–Fr 6:30."), grid);
}
function sceneEditor(orig) {
  const sp = MU?.speakers || [];
  const A = orig ? JSON.parse(JSON.stringify(orig)) : { name: "", icon: "🎶", kind: "music", room: "Musik", enabled: true, triggers: [{ type: "manual" }], conditions: { presence: "any" }, actions: [], phrases: [] };
  const mus = A.actions.filter((x) => x.do === "music");
  const S = { uri: mus[0]?.uri || "", title: mus[0]?.title || "", mtype: mus[0]?.mtype || "playlist", shuffle: !!mus[0]?.shuffle, by: mus[0]?.by || "",
    rooms: new Map(mus.map((m) => [m.entity, m.value])),
    timed: A.triggers.some((t) => t.type === "time"), at: A.triggers.find((t) => t.type === "time")?.at || "07:00", days: A.triggers.find((t) => t.type === "time")?.days || [1, 2, 3, 4, 5] };
  let dlg = $("#msDlg"); if (!dlg) { dlg = h("dialog", { id: "msDlg", class: "audialog" }); document.body.append(dlg); }
  const draw = () => {
    dlg.innerHTML = "";
    const name = h("input", { value: A.name, placeholder: "Name, z. B. Morgens Bäder", class: "grow" }); name.oninput = () => { A.name = name.value; };
    const icon = iconGrid(A.icon, (ic) => { A.icon = ic; });
    const pl = h("button", { class: S.uri ? "sec" : "" }, S.uri ? "🎵 " + S.title + " – ändern" : "🎵 Playlist / Sender wählen …");
    pl.onclick = () => musicPicker((it) => { S.uri = it.uri; S.title = it.name; S.mtype = it.type; draw(); }, S.by);
    // Von wem? – Person wählen, dann stehen ihre Playlists oben in der Auswahl
    const whoRow = h("div", { class: "muwho" }, ...[{ id: "", name: "Alle", icon: "🏠" }, ...(MU?.profiles || [])].map((p) =>
      h("button", { type: "button", class: "mupchip" + (S.by === p.id ? " sel" : ""), onclick: () => { S.by = p.id; draw(); } }, h("span", { class: "ic" }, p.icon || "🎧"), h("span", {}, p.name))));
    const sh = h("input", { type: "checkbox", checked: S.shuffle }); sh.onchange = () => { S.shuffle = sh.checked; };
    const rooms = h("div", { class: "msedrooms" });
    for (const x of sp) {
      const on = S.rooms.has(x.id), vol = S.rooms.get(x.id) ?? 15;
      const c = h("input", { type: "checkbox", checked: on });
      const out = h("b", { class: "small" }, vol + " %");
      const r = h("input", { type: "range", min: 0, max: 60, value: vol, disabled: !on });
      c.onchange = () => { c.checked ? S.rooms.set(x.id, Number(r.value)) : S.rooms.delete(x.id); r.disabled = !c.checked; };
      r.oninput = () => { out.textContent = r.value + " %"; if (c.checked) S.rooms.set(x.id, Number(r.value)); };
      rooms.append(h("label", { class: "msedroom" + (on ? " on" : "") }, c, h("span", { class: "grow" }, "🔊 " + x.name), r, out));
    }
    if (!sp.length) rooms.append(h("p", { class: "muted" }, "Keine Lautsprecher gefunden."));
    const timed = h("input", { type: "checkbox", checked: S.timed }); timed.onchange = () => { S.timed = timed.checked; draw(); };
    const tbox = h("div", { class: "row wrap" });
    if (S.timed) { const tt = { days: S.days }; tbox.append(timePick(S.at, (v) => { S.at = v; }), dayChips(tt, () => { S.days = tt.days; draw(); })); }
    const del = orig ? h("button", { class: "sec danger", onclick: async () => { if (!confirm(`„${A.name}“ löschen?`)) return; await post("api/admin/automations", { action: "delete", id: A.id }); dlg.close(); drawScenes(); } }, "🗑 Löschen") : null;
    const ok = h("button", {}, "💾 Speichern");
    ok.onclick = async () => {
      if (!A.name.trim()) return alert("Bitte einen Namen eingeben.");
      if (!S.uri) return alert("Bitte eine Playlist oder einen Sender wählen.");
      if (!S.rooms.size) return alert("Bitte mindestens einen Raum ankreuzen.");
      const other = A.actions.filter((x) => x.do !== "music");
      A.actions = [...[...S.rooms].map(([entity, value]) => ({ entity, do: "music", uri: S.uri, title: S.title, mtype: S.mtype, value, shuffle: S.shuffle, ...(S.by ? { by: S.by } : {}) })), ...other];
      A.triggers = [...A.triggers.filter((t) => t.type !== "time" && t.type !== "manual"), S.timed ? { type: "time", at: S.at, days: S.days } : { type: "manual" }];
      try { await post("api/admin/automations", { action: "save", item: A }); dlg.close(); drawScenes(); } catch (e) { alert(e.message); }
    };
    const en = h("input", { type: "checkbox", checked: A.enabled !== false }); en.onchange = () => { A.enabled = en.checked; };
    dlg.append(...[
      h("div", { class: "rhead" }, h("h2", { class: "grow" }, orig ? "🎶 Musik-Szene ändern" : "🎶 Neue Musik-Szene"), h("button", { class: "sec small", onclick: () => dlg.close() }, "✕")),
      h("div", { class: "aulabel" }, "Name"), h("div", { class: "row" }, name),
      h("div", { class: "aulabel" }, "Symbol antippen"), icon,
      (MU?.profiles || []).length ? h("div", { class: "aulabel" }, "Von wem?") : null, (MU?.profiles || []).length ? whoRow : null,
      h("div", { class: "aulabel" }, "1 · Was soll laufen?"), h("div", { class: "row wrap" }, pl, h("label", { class: "chk" }, sh, "🔀 Zufällige Reihenfolge")),
      h("div", { class: "aulabel" }, "2 · In welchen Räumen – und wie laut?"), rooms,
      h("div", { class: "aulabel" }, "3 · Von selbst starten?"), h("label", { class: "chk" }, timed, "Zu einer Uhrzeit automatisch starten"), tbox,
      orig ? h("label", { class: "chk" }, en, "Szene ist aktiv (Uhrzeit gilt)") : null,
      h("p", { class: "muted small" }, "Sprachbefehl: „" + (A.name || "Name") + " starten“ – funktioniert automatisch."),
      h("div", { class: "aufoot end" }, del, h("span", { class: "grow" }), h("button", { class: "sec", onclick: () => dlg.close() }, "Abbrechen"), ok)].filter(Boolean));
  };
  draw(); if (!dlg.open) dlg.showModal();
}

// Symbol zum Antippen (statt Emoji tippen)
const MU_ICONS = ["🎧", "🎵", "🎶", "🎸", "🎹", "🥁", "🎤", "🎷", "👨", "👩", "👦", "👧", "👶", "🧑", "👴", "👵", "🦁", "🐱", "🐶", "🦄", "⭐", "❤️", "☀️", "🌙", "🛁", "🍳", "🧘", "🏃", "🎉", "📻", "🔥", "🌊"];
function iconGrid(cur, onPick) {
  const g = h("div", { class: "icongrid" });
  for (const ic of MU_ICONS) g.append(h("button", { class: "iconbtn" + (ic === cur ? " sel" : ""), type: "button", onclick: (e) => { e.preventDefault(); g.querySelectorAll(".sel").forEach((x) => x.classList.remove("sel")); e.currentTarget.classList.add("sel"); onPick(ic); } }, ic));
  return g;
}
function profileEditor(orig) {
  const P = orig ? { ...orig } : { name: "", icon: "🎧", playlists: [] };
  let dlg = $("#mpDlg"); if (!dlg) { dlg = h("dialog", { id: "mpDlg", class: "audialog" }); document.body.append(dlg); }
  dlg.innerHTML = "";
  const name = h("input", { value: P.name, placeholder: "z. B. Niko, Mama, Kind …", class: "grow" });
  const ok = h("button", {}, "💾 Speichern");
  ok.onclick = async () => {
    P.name = name.value.trim(); if (!P.name) return alert("Bitte einen Namen eingeben.");
    try {
      const r = await post("api/admin/music", { action: "profile", profile: P });
      MU.profiles = r.profiles; muLib.profile = r.profile.id; localStorage.setItem("hc_mu_profile", muLib.profile); dlg.close(); drawProfiles(); drawLibrary();
    } catch (e) { alert(e.message); }
  };
  dlg.append(h("div", { class: "rhead" }, h("h2", { class: "grow" }, orig ? "✏️ Person ändern" : "👤 Neue Person"), h("button", { class: "sec small", onclick: () => dlg.close() }, "✕")),
    h("div", { class: "aulabel" }, "Name"), h("div", { class: "row" }, name),
    h("div", { class: "aulabel" }, "Symbol antippen"), iconGrid(P.icon, (ic) => { P.icon = ic; }),
    h("div", { class: "aufoot end" }, h("span", { class: "grow" }), h("button", { class: "sec", onclick: () => dlg.close() }, "Abbrechen"), ok));
  dlg.showModal(); name.focus();
}
