// Home Control – © 2026 Niko.T (github.com/niko-apps) · MIT-Lizenz
// Home Control – neue Musikseite im Glas-Stil.
// Oben: „Jetzt läuft“ mit großem Cover, Fortschritt, Steuerung, Lautstärke.
// Rechts: alle Lautsprecher (Sonos …) mit eigener Lautstärke und „spielt mit“-Schalter.
// Darunter: Musik wählen (Favoriten/Bibliothek), Musikdienste mit Status statt Verweis auf Music Assistant.
// Ersetzt drawMusic() für die Musikseite (#music2); die alten Teile (Szenen, Wer hört?, Bibliothek) bleiben.
"use strict";

const M2I = {
  play: '<path d="M8 5v14l11-7z" fill="currentColor" stroke="none"/>', pause: '<path d="M7 5h4v14H7zM13 5h4v14h-4z" fill="currentColor" stroke="none"/>',
  prev: '<path d="M6 5v14" /><path d="M19 5L9 12l10 7z" fill="currentColor" stroke="none"/>', next: '<path d="M18 5v14"/><path d="M5 5l10 7-10 7z" fill="currentColor" stroke="none"/>',
  shuffle: '<path d="M3 7h3c4 0 6 10 10 10h5M3 17h3c1.6 0 2.8-1.5 3.8-3.4M14 8.6C15 7.2 16 7 16 7h5M18 4l3 3-3 3M18 14l3 3-3 3"/>',
  repeat: '<path d="M4 11V9a3 3 0 013-3h13M17 3l3 3-3 3M20 13v2a3 3 0 01-3 3H4M7 21l-3-3 3-3"/>',
  vol: '<path d="M4 9h4l5-4v14l-5-4H4z"/><path d="M16 9a4 4 0 010 6M18.5 6.5a8 8 0 010 11"/>', mute: '<path d="M4 9h4l5-4v14l-5-4H4z"/><path d="M17 9l5 6M22 9l-5 6"/>',
  spk: '<rect x="6" y="3" width="12" height="18" rx="6"/><circle cx="12" cy="14" r="3"/><circle cx="12" cy="7" r=".8"/>',
  lib: '<path d="M4 4h4v16H4zM10 4h4v16h-4zM16 5l4 1-3 14-4-1z"/>', note: '<path d="M9 18V5l11-2v13"/><circle cx="6" cy="18" r="3"/><circle cx="17" cy="16" r="3"/>',
  house: '<path d="M3 11l9-7 9 7"/><path d="M5 10v10h14V10"/>',
};
const m2i = (n, cls = "") => { const s = document.createElementNS("http://www.w3.org/2000/svg", "svg"); s.setAttribute("viewBox", "0 0 24 24"); s.setAttribute("class", "m2i " + cls); s.innerHTML = M2I[n] || ""; return s; };
const m2fmt = (s) => { s = Math.max(0, Math.round(s || 0)); return Math.floor(s / 60) + ":" + String(s % 60).padStart(2, "0"); };
let m2prog = null;

const _drawMusicOld = drawMusic;
// eslint-disable-next-line no-global-assign
drawMusic = function () { if (muBoxId === "music2") return drawMusicHero(); return _drawMusicOld(); };

// Boxen, die gerade dazu- oder weggeschaltet werden: sofort so zeigen, wie gewünscht, bis die Box es meldet (höchstens 15 s)
const m2wait = new Map();   // Box → { on, until, name }
function m2settle(cur, sp) {
  const real = new Set(cur.group.length ? cur.group : [cur.id]);
  for (const [id, w] of m2wait) {
    if (real.has(id) === w.on) { m2wait.delete(id); continue; }
    if (Date.now() > w.until) { m2wait.delete(id); muToast(w.on ? `„${w.name}“ hat nicht geantwortet und spielt nicht mit.` : `„${w.name}“ spielt noch mit.`); continue; }
    w.on ? real.add(id) : real.delete(id);
  }
  return real;
}

function drawMusicHero() {
  const box = $("#music2");
  // Höhe kurz festhalten, damit die Seite beim Neuzeichnen nicht nach oben springt
  const y = scrollY, keep = box.offsetHeight; if (keep) { box.style.minHeight = keep + "px"; requestAnimationFrame(() => { box.style.minHeight = ""; if (Math.abs(scrollY - y) > 1) scrollTo(0, y); }); }
  box.innerHTML = "";
  clearInterval(m2prog);
  const sp = MU.speakers || [];
  if (!sp.length) {
    box.append(h("div", { class: "m2empty" }, m2i("spk", "xl"), h("b", {}, "Noch keine Lautsprecher gefunden"),
      h("p", { class: "muted" }, "In Home Assistant die Integration „Sonos“ hinzufügen – sie findet die Boxen meist von selbst. Danach erscheinen sie hier.")));
    return;
  }
  if (!sp.some((s) => s.id === muSel)) muSel = (sp.find((s) => s.playing) || sp[0]).id;
  const cur = sp.find((s) => s.id === muSel);
  const send = async (action, value, extra = {}, ent = cur.id) => {
    muHold = Date.now() + 1500;
    // Liedwechsel: sofort zeigen, dass etwas passiert, und danach öfter nachfragen, bis das neue Lied da ist
    const skip = action === "next" || action === "prev";
    if (skip) { const t = document.querySelector(".m2title"); if (t) t.textContent = action === "next" ? "Nächstes Lied …" : "Vorheriges Lied …"; document.querySelector(".m2hero")?.classList.add("m2wait"); }
    const before = cur.title;
    try { await post("api/admin/music", { entity: ent, action, value, ...extra }); } catch (e) { alert(e.message); }
    if (!skip) return setTimeout(renderMusic, 700);
    muHold = 0; let n = 0;
    const poll = async () => { n++; await renderMusic(); const now = (MU?.speakers || []).find((x) => x.id === cur.id); if (n < 8 && (!now || now.title === before)) setTimeout(poll, 500); };
    setTimeout(poll, 250);
  };
  const artUrl = cur.art ? cur.art + "&token=" + encodeURIComponent(token) : null;
  const hold = () => { muHold = Date.now() + 5000; };

  // ---- Jetzt läuft ----
  const hero = h("div", { class: "m2hero" + (cur.playing ? " playing" : "") });
  if (artUrl) hero.append(h("div", { class: "m2bg", style: `background-image:url("${artUrl}")` }));
  const cover = h("div", { class: "m2cover" + (artUrl ? "" : " noimg") }, artUrl ? h("img", { src: artUrl, alt: "" }) : devArt("vinyl", { on: cur.playing }));
  // Bild lässt sich nicht laden → nur die Schallplatte zeigen (statt eines leeren Rahmens)
  const coverImg = cover.querySelector("img"); if (coverImg) coverImg.onerror = () => { coverImg.remove(); cover.classList.add("noimg"); };
  // Schallplatte schaut beim Abspielen hinter dem Cover hervor und dreht sich
  if (artUrl) cover.prepend(devArt("vinyl", { on: cur.playing }));
  const bar = h("div", { class: "m2bar" }, h("i", {}, h("span", { class: "rgring" }, h("b"), h("b"), h("b"))));
  const tPos = h("span", {}, "0:00"), tDur = h("span", {}, cur.duration ? m2fmt(cur.duration) : "");
  const tick = () => {
    if (!cur.duration) { bar.style.visibility = "hidden"; return; }
    let p = cur.position || 0;
    if (cur.playing && cur.positionAt) p += (Date.now() - Date.parse(cur.positionAt)) / 1000;
    p = Math.min(p, cur.duration); bar.firstChild.style.width = (p / cur.duration) * 100 + "%"; tPos.textContent = m2fmt(p);
  };
  // Zeitstrahl mit Finger oder Maus ziehen → vor- oder zurückspulen
  let seeking = false;
  const tickRun = tick;
  const at = (ev) => { const r = bar.getBoundingClientRect(); return Math.max(0, Math.min(1, (ev.clientX - r.left) / r.width)); };
  const showAt = (f) => { bar.firstChild.style.width = f * 100 + "%"; tPos.textContent = m2fmt(f * cur.duration); };
  bar.onpointerdown = (ev) => {
    if (!cur.duration) return;
    seeking = true; bar.classList.add("drag"); bar.setPointerCapture(ev.pointerId); hold(); showAt(at(ev)); ev.preventDefault();
  };
  bar.onpointermove = (ev) => { if (seeking) { hold(); showAt(at(ev)); } };
  const end = (ev) => {
    if (!seeking) return; seeking = false; bar.classList.remove("drag");
    const sec = at(ev) * cur.duration;
    cur.position = sec; cur.positionAt = new Date().toISOString();   // sofort dort weiterzählen, bis Home Assistant nachzieht
    send("seek", Math.round(sec));
  };
  bar.onpointerup = end; bar.onpointercancel = () => { seeking = false; bar.classList.remove("drag"); tickRun(); };
  tick(); if (cur.playing) m2prog = setInterval(() => { if (!seeking) tick(); }, 1000);
  const toVol = (p) => Math.round(p / 10), toPos = (v) => Math.round(Math.max(0, v) * 10);
  // Hauptregler: wie bei Sonos – alle Zimmer der Gruppe um gleich viel (Durchschnitt wird angezeigt)
  const vol = h("input", { type: "range", min: 0, max: 1000, value: toPos(cur.volume ?? 0), class: "m2range", title: "Alle Zimmer gleichmäßig lauter oder leiser" });
  const volTxt = h("span", { class: "m2pct" }, (cur.volume ?? "–") + " %");
  const volWrap = h("span", { class: "rgwrap" }, easyRange(vol), h("span", { class: "rgring" }, h("b"), h("b"), h("b")));
  const gMembers = (cur.group?.length > 1 ? cur.group : [cur.id]).map((id) => sp.find((x) => x.id === id)).filter(Boolean);
  const each = {};   // Regler der einzelnen Zimmer: { box: zeigen(stufe) }
  groupVolume(vol, cur.id, gMembers, { hold, onBoxes: (lv) => { for (const [id, l] of Object.entries(lv)) each[id]?.(l); },
    onPaint: (lvl, f) => { volWrap.style.setProperty("--f", f); volTxt.textContent = lvl + " %"; } });
  const btn = (n, title, fn, cls = "") => h("button", { class: "m2b " + cls, title, onclick: fn }, m2i(n));
  hero.append(cover, h("div", { class: "m2meta" },
    h("div", { class: "m2where" }, m2i("spk"), h("span", {}, cur.name + (cur.group.length > 1 ? ` + ${cur.group.length - 1} weitere` : ""))),
    h("div", { class: "m2title" }, cur.title || (cur.playing ? "Läuft" : "Gerade läuft nichts")),
    h("div", { class: "m2artist" }, [cur.artist, cur.album].filter(Boolean).join(" · ") || (cur.title ? cur.source : "Wähle unten eine Playlist oder einen Sender")),
    h("div", { class: "m2time" }, tPos, bar, tDur),
    h("div", { class: "m2ctl" },
      cur.shuffle !== null ? btn("shuffle", "Zufall", () => send("shuffle", !cur.shuffle), "sm" + (cur.shuffle ? " on" : "")) : h("span", { class: "m2b sm ghost" }),
      btn("prev", "Zurück", () => send("prev")),
      btn(cur.playing ? "pause" : "play", cur.playing ? "Pause" : "Abspielen", () => send("toggle"), "main"),
      btn("next", "Weiter", () => send("next")),
      h("span", { class: "m2b sm ghost" })),
    h("div", { class: "m2volrow" }, btn(cur.muted ? "mute" : "vol", "Stumm", () => send("mute", !cur.muted), "sm"), volWrap, volTxt),
    h("div", { class: "m2pick" }, h("button", { onclick: () => musicChooser(cur, () => setTimeout(renderMusic, 900)) }, m2i("lib"), " Musik wählen"))));

  // ---- Lautsprecher: was spielt, steht oben mit Regler; alles andere darunter als kleine Kacheln ----
  const grp = m2settle(cur, sp);
  const poll = () => { clearTimeout(poll.t); poll.t = setTimeout(async () => { muHold = 0; await renderMusic(); if (m2wait.size) poll(); }, 900); };
  if (m2wait.size) poll();
  const want = async (ids) => {   // neue Zusammenstellung: sofort zeigen, dann schalten
    const next = new Set([cur.id, ...ids]);
    for (const s of sp) if (s.id !== cur.id && next.has(s.id) !== grp.has(s.id)) m2wait.set(s.id, { on: next.has(s.id), until: Date.now() + 15000, name: s.name });
    muSig = ""; drawMusic();
    try { await post("api/admin/music", { entity: cur.id, action: "group", value: [...next] }); } catch (e) { m2wait.clear(); alert(e.message); }
    poll();
  };
  const pickBox = (s) => { muSel = s.id; localStorage.setItem("hc_music_speaker", s.id); m2wait.clear(); muSig = ""; drawMusic(); };
  const on = sp.filter((s) => grp.has(s.id)).sort((a, b) => (b.id === cur.id) - (a.id === cur.id) || a.name.localeCompare(b.name, "de"));
  const other = sp.filter((s) => !grp.has(s.id) && s.playing), off = sp.filter((s) => !grp.has(s.id) && !s.playing).sort((a, b) => a.name.localeCompare(b.name, "de"));
  const list = h("div", { class: "m2on" });
  for (const s of on) {
    const lead = s.id === cur.id, w = m2wait.has(s.id);
    const sv = h("input", { type: "range", min: 0, max: 100, value: s.volume ?? 0, class: "m2range sm", disabled: s.volume == null, "aria-label": "Lautstärke " + s.name });
    const num = h("span", { class: "m2pct" });
    const show = (v) => { sv.value = v; sv.style.setProperty("--v", v + "%"); num.textContent = v + " %"; };
    s.volume == null ? (num.textContent = "–") : show(s.volume); each[s.id] = show;
    sv.onpointerdown = hold; sv.oninput = () => { hold(); show(Number(sv.value)); };
    sv.onchange = () => { s.volume = Number(sv.value); delete s.wish; send("volume", s.volume, {}, s.id); };
    list.append(h("div", { class: "m2s" + (lead ? " sel" : "") + (s.playing ? " playing" : "") + (w ? " wait" : "") },
      devArt("speaker", { on: s.playing }), h("div", { class: "m2s-t" }, h("b", {}, s.name), w ? h("small", {}, "wird dazugeschaltet …") : null),
      lead ? h("span", { class: "m2lead", title: "Diese Box steuerst du gerade" }, "steuert") : h("button", { class: "m2sw on", title: "Spielt mit – antippen zum Entfernen", "aria-label": s.name + " herausnehmen", onclick: () => want([...grp].filter((x) => x !== s.id)) }),
      h("div", { class: "m2s-vol" }, easyRange(sv), num)));
  }
  const tile = (s) => {
    const w = m2wait.has(s.id);
    return h("div", { class: "m2off" + (s.playing ? " playing" : "") + (w ? " wait" : "") },
      h("button", { class: "m2off-n", title: "Diese Box steuern", onclick: () => pickBox(s) }, h("b", {}, s.name), h("small", {}, w ? "wird ausgeschaltet …" : s.playing ? s.title || "spielt" : s.state === "paused" ? "Pause" : "aus")),
      h("button", { class: "m2sw", disabled: !cur.canGroup, title: cur.canGroup ? "Mitspielen lassen" : "Lässt sich nicht zusammenschalten", "aria-label": s.name + " mitspielen lassen", onclick: () => want([...grp, s.id]) }));
  };
  const side = h("div", { class: "m2side" }, h("div", { class: "m2side-h" }, h("b", {}, "Hier läuft Musik"), h("span", { class: "muted" }, `${on.length} von ${sp.length}`)), list);
  if (other.length) side.append(h("div", { class: "m2side-h sub" }, h("b", {}, "Spielen etwas anderes")), h("div", { class: "m2offs" }, ...other.map(tile)));
  if (off.length) side.append(h("div", { class: "m2side-h sub" }, h("b", {}, "Ausgeschaltet"), h("span", { class: "muted" }, "Schalter = spielt mit")), h("div", { class: "m2offs" }, ...off.map(tile)));
  if (sp.length > 1) side.append(h("div", { class: "m2side-btns" },
    h("button", { class: "sec", onclick: () => want(sp.map((s) => s.id)) }, m2i("house"), " Überall"),
    h("button", { class: "sec", onclick: () => want([]) }, "Nur hier")));
  const strip = musicStrip(cur, { onPlay: () => setTimeout(renderMusic, 900) });
  box.append(h("div", { class: "m2layout" }, h("div", { class: "m2main" }, hero, strip), side));
  drawSound();   // Klang-Karte nur neu, wenn eine andere Box gewählt wurde
}

// ---- Musikdienste: Status statt Verweis auf eine fremde Oberfläche ----
async function drawServices() {
  const box = $("#muServices"); if (!box) return; box.innerHTML = "";
  const sonos = (MU?.speakers || []).length;
  let sv = null; try { sv = MU?.musicAssistant ? (await post("api/admin/music", { action: "services" })).services : null; } catch {}
  let radio = 0; try { if (MU?.musicAssistant) radio = (await post("api/admin/music", { action: "library", type: "radio", limit: 200 })).items.length; } catch {}
  const acc = (d) => sv?.[d]?.accounts || 0, pls = (d) => sv?.[d]?.playlists || 0;
  const okTxt = (d) => `${acc(d)} ${acc(d) === 1 ? "Konto" : "Konten"} · ${pls(d)} Playlists`;
  box.innerHTML = "";
  const card = (logo, name, color, ok, okText, steps, note) => h("div", { class: "m2svc" + (ok ? " ok" : ""), style: `--c:${color}` },
    h("div", { class: "m2svc-h" }, h("span", { class: "m2logo" }, logo), h("b", {}, name), h("span", { class: "m2svc-st" }, ok ? "✓ " : "", ok ? okText : "nicht verbunden")),
    ok ? null : h("ol", {}, ...steps.map((s) => h("li", {}, s))), note ? h("p", { class: "muted small" }, note) : null);
  box.append(h("div", { class: "rhead" }, h("h2", { class: "grow" }, "Musikdienste")),
    h("p", { class: "muted small" }, "Home Control fragt nie nach deinen Passwörtern. Angemeldet wird immer direkt beim Dienst."),
    h("div", { class: "m2svcs" },
      card("●", "Spotify", "#1ed760", acc("spotify") > 0, okTxt("spotify"),
        ["Weiter oben unter „Musik-Konten“ bei der Person auf „Spotify verbinden“ tippen.", "Bei Spotify anmelden und bestätigen.", "Fertig – deine Playlists erscheinen hier nach ein paar Minuten."],
        "Spotify Family: jede Person kann ihr eigenes Konto verbinden (je Konto spielt Spotify immer nur auf einer Box-Gruppe gleichzeitig)."),
      card("▶", "YouTube Music", "#ff3b30", acc("ytmusic") > 0, okTxt("ytmusic"),
        ["Music Assistant → ⚙️ → „Musikanbieter“ → ＋ → „YouTube Music“.", "Anmelden wie angezeigt (Google-Konto des Family-Abos)."],
        "YouTube Music geht, die Anmeldung muss aber ab und zu erneuert werden – Home Control zeigt dann hier einen Hinweis."),
      card("a", "Amazon Music", "#25d1da", false, "",
        ["Amazon bietet keine offene Schnittstelle – kein Programm kann Amazon Music direkt steuern.", "Weg über Sonos: in der Sonos-App „Amazon Music“ hinzufügen und Lieblings-Playlists als Sonos-Favorit speichern.", "Die Favoriten erscheinen dann hier unter „Musik wählen → Sonos-Favoriten“."]),
      card("◉", "Radio", "#ffb84d", radio > 0 || !!MU?.musicAssistant, radio ? `${radio} Sender` : "bereit", ["Radio ist in Music Assistant schon dabei."]),
      card("▦", "Sonos", "#e8e8e8", sonos > 0, `${sonos} Lautsprecher`, ["In Home Assistant: Einstellungen → Geräte & Dienste → „Sonos“ hinzufügen."], sonos ? "Weitere Boxen erscheinen automatisch, sobald sie im WLAN sind." : null)));
}

// ---- Musik wählen: Playlists (Spotify), Radio, Alben … aus Music Assistant, dazu die Sonos-Favoriten ----
function muToast(text) {
  document.querySelectorAll(".mutoast").forEach((x) => x.remove());
  const t = h("div", { class: "mutoast", role: "status" }, text); (document.querySelector("dialog[open]") || document.body).append(t);
  requestAnimationFrame(() => t.classList.add("on")); setTimeout(() => { t.classList.remove("on"); setTimeout(() => t.remove(), 400); }, 3500);
}
// Spielt ab, im Namen der gewählten Person (sonst im Namen des Konto-Besitzers – das entscheidet der Server)
async function playMusic(entity, it) {
  const r = await post("api/admin/music", { action: "playUri", entity, uri: it.uri, type: it.type, radio: it.type === "artist", person: curProfile()?.personId || null });
  if (r.slow) muToast("Spotify startet noch – das erste Lied dauert manchmal etwas.");
  return r;
}
const muShelf = new Map();   // kurz gemerkte Listen, damit die Leiste beim Neuzeichnen nicht flackert
async function shelf(type) {
  const person = curProfile()?.personId || null, key = type + "|" + (person || ""), c = muShelf.get(key);
  if (c && Date.now() - c.at < 120000) return c.items;
  const items = (await post("api/admin/music", { action: "library", type, limit: 200, person, sonos: true })).items; await muAbHolen().catch(() => {});
  muShelf.set(key, { at: Date.now(), items }); return items;
}
function musicTile(it, entity, onPlay) {
  const t = h("button", { class: "mutile", title: it.name + (it.artist ? " – " + it.artist : "") },
    it.image ? h("img", { src: it.image, alt: "", loading: "lazy" }) : h("div", { class: "noart" }, m2i("note")),
    h("span", {}, it.name), it.artist ? h("small", { class: "muted" }, it.artist) : null);
  t.onclick = async () => {
    if (t.classList.contains("busy")) return; t.classList.add("busy");
    try { await playMusic(entity, it); onPlay?.(it); } catch (e) { alert(e.message); }
    t.classList.remove("busy");
  };
  return t;
}
// Leiste mit Playlists zum Wischen – ein Tipp spielt sie auf der gewählten Box
const muStripX = {};   // Wisch-Stand je Leiste (Übersicht / Musikseite)
function musicStrip(cur, { onPlay, small = false } = {}) {
  const row = h("div", { class: "mustrip-row" }), pos = small ? "s" : "m";
  dragBand(row); row.addEventListener("scroll", () => { muStripX[pos] = row.scrollLeft; }, { passive: true });
  const all = h("button", { class: "mustrip-all", onclick: () => musicChooser(cur, onPlay) }, "Alle");
  const box = h("div", { class: "mustrip" + (small ? " small" : "") }, h("div", { class: "mustrip-h" }, h("b", {}, curProfile() ? "Playlists von " + curProfile().name : "Playlists"), all), row);
  if (!MU?.musicAssistant && !small) { box.hidden = true; return box; }
  const fill = (items) => {
    const prof = curProfile(), first = prof?.playlists || [], seen = new Set(first.map((x) => x.uri));
    const list = [...first, ...muPasst(items).filter((x) => !seen.has(x.uri))];
    row.innerHTML = ""; row.append(...list.slice(0, 24).map((it) => musicTile(it, cur.id, onPlay)));
    if (!list.length) row.append(h("p", { class: "muted small" }, "Noch keine Playlists. Unter „Musik-Konten“ kannst du Spotify verbinden."));
    row.scrollLeft = muStripX[pos] || 0;
  };
  const c = muShelf.get("playlist|" + (curProfile()?.personId || "")); if (c) { fill(c.items); requestAnimationFrame(() => { row.scrollLeft = muStripX[pos] || 0; }); }
  shelf("playlist").then((items) => { if (!c || c.items !== items) fill(items); }).catch((e) => { if (!row.childElementCount) row.append(h("p", { class: "muted small" }, e.message)); });
  return box;
}
function musicChooser(cur, onPlay) {
  let dlg = $("#m2dlg");
  if (!dlg) { dlg = h("dialog", { id: "m2dlg", class: "audialog m2dlg" }); document.body.append(dlg); }
  const TABS = [["playlist", "Playlists"], ["radio", "Radio"], ["album", "Alben"], ["artist", "Künstler"], ["track", "Titel"], ["fav", "Sonos-Favoriten"]];
  let tab = localStorage.getItem("hc_mu_pick") || "playlist"; if (!TABS.some((t) => t[0] === tab)) tab = "playlist";
  if (!MU?.musicAssistant) tab = "fav";
  let run = 0;
  const done = (it) => { dlg.close(); onPlay?.(it); };
  const q = h("input", { type: "search", placeholder: "Suchen – Titel, Künstler, Playlist …", "aria-label": "Suchen" });
  let qt; q.oninput = () => { clearTimeout(qt); qt = setTimeout(load, 350); };
  const tabs = h("div", { class: "mpick-tabs" }), who = h("div", { class: "mpick-who" }), quelle = h("div", { class: "mpick-q" }), grid = h("div", { class: "mugrid big" });
  const paint = () => {
    tabs.innerHTML = ""; tabs.append(...TABS.map(([t, l]) => h("button", { class: "chip" + (t === tab ? " on" : ""), onclick: () => { tab = t; localStorage.setItem("hc_mu_pick", t); q.value = ""; paint(); load(); } }, l)));
    const ps = MU?.profiles || []; who.innerHTML = ""; who.hidden = !ps.length || tab === "fav";
    who.append(...[null, ...ps].map((p) => h("button", { class: "chip" + (muLib.profile === (p?.id || "") ? " on" : ""), onclick: () => { muLib.profile = p?.id || ""; localStorage.setItem("hc_mu_profile", muLib.profile); paint(); load(); } }, p ? p.name : "Alle")));
    q.hidden = tab === "fav";
  };
  // Ordner der Box (Sonos-Favoriten, Radio in der Sonos-App …)
  const folder = async (cid = null, ctype = null, trail = []) => {
    const n = ++run; grid.innerHTML = ""; grid.append(h("p", { class: "muted full" }, "Lädt …"));
    let r; try { r = await post("api/admin/music", { action: "browse", entity: cur.id, contentId: cid, contentType: ctype }); }
    catch (e) { if (n === run) { grid.innerHTML = ""; grid.append(h("p", { class: "muted full" }, "Durchsuchen geht hier nicht: " + e.message)); } return; }
    if (n !== run) return; grid.innerHTML = "";
    if (trail.length) grid.append(h("div", { class: "full" }, h("button", { class: "sec small", onclick: () => { const t = trail.slice(0, -1), l = t[t.length - 1]; folder(l?.id || null, l?.type || null, t); } }, "‹ Zurück"), h("b", {}, " " + trail[trail.length - 1].title)));
    for (const c of r.children) {
      const t = h("button", { class: "mutile", title: c.title }, c.thumb ? h("img", { src: c.thumb, alt: "", loading: "lazy" }) : h("div", { class: "noart" }, m2i(c.expand ? "lib" : "note")), h("span", {}, c.title));
      t.onclick = async () => {
        if (c.play && (!c.expand || ["playlist", "album", "track", "music", "favorite"].includes(c.cls))) {
          t.classList.add("busy");
          try { await post("api/admin/music", { entity: cur.id, action: "playMedia", contentId: c.id, contentType: c.type }); done(c); } catch (e) { alert(e.message); }
          t.classList.remove("busy");
        } else if (c.expand) folder(c.id, c.type, [...trail, { id: c.id, type: c.type, title: c.title }]);
      };
      grid.append(t);
    }
    if (!r.children.length) grid.append(h("p", { class: "muted full" }, "Hier ist nichts."));
  };
  async function load() {
    const n = ++run; grid.innerHTML = ""; quelle.replaceChildren(); grid.append(h("p", { class: "muted full" }, "Lädt …"));
    if (tab === "fav") {   // Playlists und Favoriten aus der Sonos-App; ohne Sonos die Ordner der Box
      const l = await post("api/admin/music", { action: "library", type: "sonos" }).then((r) => r.items, () => []); if (n !== run) return; if (!l.length) return folder();
      grid.innerHTML = ""; for (const [t, name] of [["playlist", "Playlists"], ["radio", "Radio"], ["album", "Alben"], ["track", "Titel"]]) { const x = l.filter((y) => y.type === t); if (x.length) grid.append(h("div", { class: "aulabel full" }, name), ...x.map((it) => musicTile(it, cur.id, done))); } return;
    }
    try {
      const txt = q.value.trim(), prof = curProfile(); let groups;
      if (txt) {
        const r = await post("api/admin/music", { action: "search", q: txt, person: prof?.personId || null });
        groups = [["Playlists", r.playlists], ["Titel", r.tracks], ["Alben", r.albums], ["Künstler", r.artists], ["Radio", r.radio]];
      } else {
        const alle = await shelf(tab), items = muPasst(alle), own = tab === "playlist" ? prof?.playlists || [] : [], seen = new Set(own.map((x) => x.uri));
        groups = own.length ? [["Lieblings-Playlists", own], ["Alle Playlists", items.filter((x) => !seen.has(x.uri))]] : [[null, items]];
      }
      if (n !== run) return; grid.innerHTML = ""; if (!txt) quelle.append(muQuellen(await shelf(tab), load));
      for (const [name, items] of groups) if (items?.length) { if (name) grid.append(h("div", { class: "aulabel full" }, name)); grid.append(...items.map((it) => musicTile(it, cur.id, done))); }
      if (!grid.childElementCount) grid.append(h("p", { class: "muted full" }, txt ? "Nichts gefunden." : "Hier ist noch nichts."));
    } catch (e) { if (n === run) { grid.innerHTML = ""; grid.append(h("p", { class: "muted full" }, "Konnte nicht laden: " + e.message)); } }
  }
  dlg.innerHTML = "";
  dlg.append(h("div", { class: "rhead" }, h("h2", { class: "grow" }, "Musik wählen · " + cur.name), h("button", { class: "sec small", title: "Schließen", onclick: () => dlg.close() }, "✕")), who, tabs, q, grid);
  paint(); if (!dlg.open) dlg.showModal(); load();
}

// ---- Klang: Qualität (alle Sonos-Boxen) + Klangfarbe der gewählten Box ----
const SOUND_Q = [
  { v: "lossless_uncompressed", name: "Verlustfrei, unkomprimiert", fmt: "WAV", what: "Beste Stufe, roh – jedes Bit wie aufgenommen.", kbit: 1411 },
  { v: "lossless_compressed", name: "Verlustfrei, komprimiert", fmt: "FLAC", what: "Gleicher Klang, nur kleiner gepackt.", kbit: 900 },
  { v: "compressed", name: "Komprimiert", fmt: "MP3/AAC", what: "Wie Spotify selbst liefert – kaum hörbarer Unterschied.", kbit: 320 },
];
const SOUND_PRESETS = [
  { n: "Neutral", bass: 0, treble: 0, loudness: true },
  { n: "Mehr Bass", bass: 5, treble: 1, loudness: true },
  { n: "Weniger Bass", bass: -5, treble: 0, loudness: false },
  { n: "Klare Stimmen", bass: -3, treble: 4, loudness: false },
  { n: "Leise abends", bass: 2, treble: -1, loudness: true },
];
const SOUND_LABEL = {
  bass: ["Bass", "tiefe Töne"], treble: ["Höhen", "helle Töne"], balance: ["Balance", "links ↔ rechts"],
  loudness: ["Loudness", "bei leiser Musik mehr Bass und Höhen"], crossfade: ["Überblenden", "Lieder gehen weich ineinander über"],
  night: ["Nachtmodus", "laute Stellen leiser (Soundbar)"], speech: ["Sprache verbessern", "Stimmen deutlicher (Soundbar)"],
  sub: ["Subwoofer", "an / aus"], subGain: ["Subwoofer-Pegel", "wie stark der Subwoofer mitspielt"],
  surround: ["Surround", "hintere Boxen an / aus"], surroundLevel: ["Surround-Pegel (TV)", ""], musicSurround: ["Surround-Pegel (Musik)", ""],
};
let soundFor = null;

// Karte zum Auf- und Zuklappen; der Zustand bleibt auf diesem Gerät gemerkt. Zugeklappt steht rechts die Kurzfassung.
function foldHead(wrap, key, title, short, openNow = false) {
  const k = "hc_fold_" + key;
  const btn = h("button", { type: "button", class: "foldh" }, h("b", {}, title), h("span", { class: "foldsum" }, short), h("span", { class: "foldarrow", "aria-hidden": "true" }));
  const paint = (open) => { wrap.classList.toggle("closed", !open); btn.setAttribute("aria-expanded", String(open)); };
  btn.onclick = () => { const open = wrap.classList.contains("closed"); localStorage.setItem(k, open ? "1" : "0"); paint(open); };
  wrap.classList.add("fold"); wrap.prepend(btn); paint(openNow || localStorage.getItem(k) === "1");
}

async function drawSound(force = false) {
  const box = $("#muSound"); if (!box) return;
  const cur = (MU.speakers || []).find((s) => s.id === muSel); if (!cur) { box.hidden = true; return; }
  if (!force && soundFor === cur.id) return;
  soundFor = cur.id; box.hidden = false;
  box.innerHTML = ""; box.append(h("div", { class: "rhead" }, h("h2", { class: "grow" }, "Klang"), h("span", { class: "muted" }, "lädt …")));
  let d; try { d = await post("api/admin/music", { action: "sound", entity: cur.id }); } catch (e) { box.lastChild.lastChild.textContent = e.message; return; }
  if (soundFor !== cur.id) return;
  box.innerHTML = "";
  box.append(h("div", { class: "sndgrid" }, soundQuality(d.quality), soundTone(cur, d.controls || [], d.calibration)));
}

function soundQuality(q) {
  const wrap = h("div", { class: "sndq" }, h("p", { class: "muted small sndtip" }, "gilt für alle Sonos-Boxen"));
  const ready = q.tokenSet && !q.error;
  foldHead(wrap, "quality", "Qualität", !ready ? "einrichten" : q.mixed ? "unterschiedlich" : SOUND_Q.find((o) => o.v === q.value)?.name || "");
  const pick = async (v) => {
    if (!ready || v === q.value) return;
    wrap.classList.add("busy");
    try { await post("api/admin/music", { action: "quality", value: v }); q.value = v; q.mixed = false; flash(); }
    catch (e) { alert(e.message); }
    wrap.classList.remove("busy"); wrap.replaceWith(soundQuality(q));
  };
  for (const o of SOUND_Q) {
    const on = q.value === o.v;
    wrap.append(h("button", { class: "sndopt" + (on ? " on" : "") + (ready ? "" : " off"), onclick: () => pick(o.v), disabled: !ready },
      h("span", { class: "sndradio" }),
      h("span", { class: "sndtxt" }, h("b", {}, o.name, h("small", {}, " · " + o.fmt)), h("span", { class: "muted small" }, o.what)),
      h("span", { class: "sndrate" }, h("span", { class: "sndbar" }, h("i", { style: `width:${Math.round(o.kbit / 14.11)}%` })), h("small", {}, "~" + o.kbit + " kbit/s im WLAN"))));
  }
  if (q.mixed) wrap.append(h("p", { class: "muted small" }, "Die Boxen sind gerade unterschiedlich eingestellt – antippen stellt alle gleich."));
  wrap.append(h("p", { class: "muted small sndtip" }, "💡 Stockt die Musik, wenn du eine Box dazuschaltest? Eine Stufe tiefer wählen – dann geht weniger durchs WLAN."));
  if (!q.tokenSet || q.badToken || q.error) {
    const inp = h("input", { type: "password", placeholder: "Schlüssel hier einfügen", autocomplete: "off" });
    const save = h("button", {}, "Speichern");
    save.onclick = async () => {
      save.disabled = true;
      try { const r = await post("api/admin/music", { action: "maToken", token: inp.value }); wrap.replaceWith(soundQuality(r.quality)); }
      catch (e) { alert(e.message); save.disabled = false; }
    };
    wrap.append(h("div", { class: "sndsetup" },
      h("b", {}, q.badToken ? "Der Schlüssel funktioniert nicht mehr" : q.error && q.tokenSet ? q.error : "Einmal einrichten"),
      h("ol", {},
        h("li", {}, "In Home Assistant links „Music Assistant“ öffnen."),
        h("li", {}, "Unten links ⚙️ Einstellungen → Profil (dein Name) → „Langlebige Zugangs-Token“ → „Token erstellen“, Name z. B. „Home Control“."),
        h("li", {}, "Den angezeigten Schlüssel kopieren und hier einfügen.")),
      h("div", { class: "sndkey" }, inp, save)));
  }
  return wrap;
}

// Lautstärke angleichen: leiseste Stufe (für alle) und Ausgleich dieser Box (lauter/leiser als die anderen)
function soundCal(cur, cal) {
  const box = h("div", { class: "sndcal" }, h("div", { class: "sndh" }, h("b", {}, "Lautstärke angleichen"), h("span", { class: "muted small" }, cur.name)));
  if (!cal) return box;
  const save = async (patch, lbl) => {
    try { await post("api/admin/music", { action: "volCal", ...patch }); flash(); muHold = 0; setTimeout(renderMusic, 300); } catch (e) { alert(e.message); }
  };
  const row = (title, sub, input, val) => h("div", { class: "sndrow" }, h("span", { class: "sndlbl" }, h("b", {}, title), h("small", { class: "muted" }, sub)), input, val);
  // Ausgleich: 30–300 %, angezeigt als „−20 %“ / „+30 %“
  const f = h("input", { type: "range", min: 30, max: 200, step: 5, value: cal.factor, class: "m2range sndr" });
  const fv = h("span", { class: "sndval" });
  const fpaint = () => { const d = f.value - 100; fv.textContent = d === 0 ? "gleich" : (d > 0 ? "+" : "−") + Math.abs(d) + " %"; f.style.setProperty("--p", ((f.value - 30) / 170) * 100 + "%"); };
  f.oninput = fpaint; f.onchange = () => save({ entity: cur.id, factor: Number(f.value) }); f.ondblclick = () => { f.value = 100; fpaint(); f.onchange(); };
  fpaint();
  // Leiseste Stufe: was 1 % am Regler an der Box bedeutet
  const m = h("input", { type: "range", min: 0, max: 20, step: 1, value: cal.min, class: "m2range sndr" });
  const mv = h("span", { class: "sndval" });
  const mpaint = () => { mv.textContent = m.value + " %"; m.style.setProperty("--p", (m.value / 20) * 100 + "%"); };
  m.oninput = mpaint; m.onchange = () => save({ min: Number(m.value) }); mpaint();
  box.append(
    row("Diese Box lauter / leiser", "Ist sie bei gleicher Stufe lauter als die anderen? Nach links schieben.", easyRange(f), fv),
    row("Leiseste Stufe", "So laut spielt eine Box bei 1 % am Regler – darunter hört man meist nichts.", easyRange(m), mv),
    h("p", { class: "muted small sndtip" }, `💡 So geht's: Alle Boxen auf dieselbe Stufe stellen (z. B. 20 %), durchs Haus gehen und die zu lauten Boxen hier etwas leiser stellen. Gerade an der Box: ${cur.boxVolume ?? "–"} %.`));
  return box;
}
function soundTone(cur, controls, cal) {
  const wrap = h("div", { class: "sndt" });
  foldHead(wrap, "tone", "Klangfarbe", cur.name);
  if (!controls.length) { wrap.append(h("p", { class: "muted" }, "Diese Box bietet keine Klang-Regler an (nur Sonos-Boxen haben Bass, Höhen usw.)."), soundCal(cur, cal)); return wrap; }
  const byKind = Object.fromEntries(controls.map((c) => [c.kind, c]));
  const set = async (kind, value, all = false) => {
    try { const r = await post("api/admin/music", { action: "soundSet", entity: cur.id, kind, value, all }); if (all) flash(); }
    catch (e) { alert(e.message); }
  };
  // Schnellwahl
  if (byKind.bass || byKind.treble) {
    wrap.append(h("div", { class: "sndpre" }, ...SOUND_PRESETS.map((p) => h("button", { class: "chip", onclick: async () => {
      for (const k of ["bass", "treble", "loudness"]) if (byKind[k]) { await set(k, p[k]); byKind[k].value = p[k]; }
      wrap.replaceWith(soundTone(cur, controls));
    } }, p.n))));
  }
  for (const c of controls) {
    const [name, hint] = SOUND_LABEL[c.kind] || [c.kind, ""];
    if (c.type === "range") {
      const isBal = c.kind === "balance";
      const fmtV = (v) => isBal ? (v === 0 ? "Mitte" : v < 0 ? "links " + -v : "rechts " + v) : (v > 0 ? "+" + v : String(v));
      const out = h("span", { class: "sndval" }, fmtV(c.value));
      const r = h("input", { type: "range", min: c.min, max: c.max, step: c.step || 1, value: c.value, class: "m2range sndr" });
      const paint = () => r.style.setProperty("--p", ((r.value - c.min) / (c.max - c.min)) * 100 + "%");
      paint();
      r.oninput = () => { out.textContent = fmtV(Number(r.value)); paint(); };
      r.onchange = () => { c.value = Number(r.value); set(c.kind, c.value); };
      r.ondblclick = () => { r.value = 0; r.oninput(); r.onchange(); };
      wrap.append(h("div", { class: "sndrow" }, h("span", { class: "sndlbl" }, h("b", {}, name), h("small", { class: "muted" }, hint)), easyRange(r), out));
    } else {
      const sw = h("button", { class: "m2sw" + (c.value ? " on" : ""), title: c.value ? "an" : "aus" });
      sw.onclick = () => { c.value = !c.value; sw.classList.toggle("on", c.value); set(c.kind, c.value); };
      wrap.append(h("div", { class: "sndrow sw" }, h("span", { class: "sndlbl" }, h("b", {}, name), h("small", { class: "muted" }, hint)), sw));
    }
  }
  wrap.append(h("div", { class: "sndall" },
    h("span", { class: "muted small" }, "Doppelt auf einen Regler tippen = zurück auf 0."),
    h("button", { class: "sec", onclick: async (ev) => {
      ev.target.disabled = true;
      for (const c of controls) if (["bass", "treble", "loudness", "crossfade"].includes(c.kind)) await set(c.kind, c.value, true);
      ev.target.disabled = false; flash();
    } }, "Auf alle Boxen übertragen")));
  wrap.append(soundCal(cur, cal));
  return wrap;
}
