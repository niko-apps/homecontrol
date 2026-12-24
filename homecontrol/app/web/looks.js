// Home Control – © 2026 Niko.T (github.com/niko-apps) · MIT-Lizenz
// Seite „Räume und Bilder“: Räume anlegen, sortieren, ausblenden, Symbol und Hintergrund wählen; Bild je Gerät; Bild für Home Guard.
"use strict";
(() => {
  const H = HCHome, ic = H.ic, esc = H.esc, $ = (q, r = document) => r.querySelector(q), $$ = (q, r = document) => [...r.querySelectorAll(q)];
  let D = null, teil = "raeume", such = "", probe = "away", raumAuf = "", HA = null;   // raumAuf = Raum, dessen Karten gerade ausgesucht werden; HA = alle Geräte aus Home Assistant
  const SYMBOLE = ["house", "sofa", "bed", "bath", "food", "door", "star", "herz", "pfote", "book", "pc", "treppe", "kleid", "wama", "werk", "car", "baum", "leaf", "sun", "buch", "handy", "music", "film", "cube"].filter((n) => GLYPH_PATHS[n]);
  const VORSCHLAG = ["Treppenhaus", "Kellerraum", "Außen", "Garten"];
  const holen = async () => { const n = await api("api/admin/looks"); H.sammlung(n.sammlung, mitToken, true); return n; };
  const senden = async (b) => { const r = await post("api/admin/looks", b); D = r.looks || (await holen()); if (typeof HOME !== "undefined") HOME?.laden?.(); return r; };
  const fehler = (e) => alert(e.message || "Das hat nicht geklappt");
  const bgStil = (r) => { const u = r.bg === "foto" ? mitToken(`backdrop?room=${encodeURIComponent(r.name)}&v=${r.photo}`) : HCBg.vorschau(r.bg); return u ? `background-image:url('${u}')` : ""; };
  const LISTE3 = [["lamp", "Hängelampe"], ["birne", "Glühbirne"], ["deckenl", "Deckenleuchte"], ["stehlampe", "Stehlampe"], ["tischlampe", "Tischlampe"], ["spots", "Strahler"], ["wandl", "Wandleuchte"], ["led", "LED-Band"], ["plug", "Steckdose"], ["decke", "Heizdecke"], ["bed", "Bett"], ["ac", "Klimaanlage"], ["standk", "Standgerät"], ["heizk", "Heizkörper"], ["thermo", "Thermostat"], ["venti", "Ventilator"], ["shutter", "Rollladen"], ["tv", "Fernseher"], ["pc", "Computer"], ["speaker", "Lautsprecher"], ["vinyl", "Schallplatte"], ["vac", "Saugroboter"], ["cam", "Kamera"], ["kamaussen", "Außenkamera"], ["kaminnen", "Innenkamera"], ["kaffee", "Kaffeemaschine"], ["wama", "Waschmaschine"], ["lock", "Schloss"], ["phone", "Handy"]];

  // ---------- Räume ----------
  function raeume(b) {
    if (raumAuf) return raumKarten(b, raumAuf);
    const L = [{ ...D.home, name: "", titel: "Zuhause" }, ...D.rooms.map((r) => ({ ...r, titel: r.name }))];
    b.innerHTML = `<div class="lkneu k g"><div class="titel"><div><b>Raum anlegen</b><small>Der Raum entsteht auch in Home Assistant.</small></div></div><form><input maxlength="60" placeholder="Name, zum Beispiel Treppenhaus" aria-label="Name des Raums"><button class="chip on">Anlegen</button></form><div class="chips"></div></div><div class="lkraeume"></div>`;
    const frei = VORSCHLAG.filter((v) => !D.rooms.some((r) => r.name.toLowerCase() === v.toLowerCase())), F = $("form", b), I = $("input", b), leg = async (n) => { try { const r = await senden({ action: "create", name: n }); I.value = ""; zeig(); if (r.neu === false) alert(`„${n}“ gab es in Home Assistant schon. Der Raum wird jetzt angezeigt.`); } catch (e) { fehler(e); } };
    $(".lkneu .chips", b).innerHTML = frei.map((v) => `<button class="chip" type="button">${esc(v)}</button>`).join(""); $$(".lkneu .chips .chip", b).forEach((c) => (c.onclick = () => leg(c.textContent))); F.onsubmit = (e) => { e.preventDefault(); if (I.value.trim()) leg(I.value.trim()); };
    const Z = $(".lkraeume", b); L.forEach((r, i) => {
      const c = H.el(`<article class="lkraum g${r.hide ? " aus" : ""}"><button class="lkbild" style="${bgStil(r)}" aria-label="${esc(r.titel)} bearbeiten"><i>${ic(H.raumIcon(r.titel === "Zuhause" ? "Haus" : r.titel, r.icon))}</i></button><div class="lktxt"><b>${esc(r.titel)}</b><small>${r.hide ? "Ausgeblendet" : r.name ? (r.empty ? "Noch kein Gerät" : "") : "Startseite"}</small></div><button class="chip lkkart">${ic("liste")}<span>Karten auswählen</span></button>${r.name ? `<div class="lkwerk"><button class="rnd hoch" aria-label="Nach vorn"${i === 1 ? " disabled" : ""}>${ic("auf")}</button><button class="rnd runter" aria-label="Nach hinten"${i === L.length - 1 ? " disabled" : ""}>${ic("auf")}</button><button class="rnd auge" aria-label="${r.hide ? "Einblenden" : "Ausblenden"}" title="${r.hide ? "Einblenden" : "Ausblenden"}">${ic(r.hide ? "ban" : "check")}</button></div>` : ""}</article>`);
      $(".lkbild", c).onclick = () => raumBlatt(r); $(".lkkart", c).onclick = () => kartenVon(r.name);
      const schieb = async (d) => { const n = D.rooms.map((x) => x.name), k = n.indexOf(r.name); [n[k], n[k + d]] = [n[k + d], n[k]]; try { await senden({ action: "order", rooms: n }); zeig(); } catch (e) { fehler(e); } };
      if (r.name) { $(".hoch", c).onclick = () => schieb(-1); $(".runter", c).onclick = () => schieb(1); $(".auge", c).onclick = async () => { try { await senden({ action: "room", name: r.name, hide: !r.hide }); zeig(); } catch (e) { fehler(e); } }; }
      Z.append(c);
    });
  }
  const kartenVon = (name) => { if (name) { raumAuf = name; teil = "raeume"; } else teil = "start"; suchS = ""; zeig(); scrollTo(0, 0); };
  // Karten in einem Raum: was dort steht, in welcher Reihenfolge, und was man dazunehmen kann (auch Geräte aus anderen Räumen und ganz neue)
  const GEHT = /^(light|switch|input_boolean|cover|valve|climate|lock|camera|vacuum|lawn_mower|fan|humidifier)\./;
  function raumKarten(b, name) {
    const r = D.rooms.find((x) => x.name === name); if (!r) { raumAuf = ""; return raeume(b); }
    const dev = new Map(D.devices.map((d) => [d.id, d])), auto = (typeof HOME !== "undefined" && HOME?.S.d && HOME.raumKarten(name).auto) || D.devices.filter((d) => d.room === name && GERAET[d.kind]).map((d) => d.id), weg = r.weg || [];
    const was = (k) => { const d = dev.get(k), f = FESTE[k]; return f ? [f[0], "", f[1]] : d && GERAET[d.kind] ? [d.name, d.room || "Ohne Raum", GERAET[d.kind]] : null; };
    const liste = r.karten ? [...r.karten.filter(was), ...auto.filter((k) => !r.karten.includes(k) && !weg.includes(k))] : auto, hier = (k) => dev.get(k)?.room === name;
    const nimm = async (keys) => {
      if (keys) for (const k of keys) if (!liste.includes(k) && dev.get(k) && !dev.get(k).room) await post("api/admin/housemap", { id: k, area: name });   // Gerät ohne Raum gehört ab jetzt hierher
      await senden({ action: "room", name, karten: keys, ...(keys ? { weg: [...new Set([...weg, ...liste])].filter((k) => !keys.includes(k)) } : {}) });
    };
    auswahl(b, { eigen: !!r.karten, ohneFuer: true, liste, nimm, danach: () => {}, was, alle: [...new Set([...auto, ...D.devices.filter((d) => GERAET[d.kind]).sort((x, y) => hier(y.id) - hier(x.id)).map((d) => d.id), ...(typeof HOME !== "undefined" && HOME?.S.kal?.calendars.length ? ["kalender"] : [])])],
      titel: "Karten in diesem Raum", eigenText: "Du hast selbst ausgesucht.", autoText: "Hier stehen alle Geräte dieses Raums.", hinweis: "Tippe unter „Dazunehmen“ auf ein Gerät, dann steht es auch in diesem Raum. Mit dem Kreuz nimmst du es wieder weg. Das Gerät selbst bleibt erhalten. Gilt für alle im Haus.",
      da: "Das steht in diesem Raum", suche: "Karte oder Gerät suchen", leer: "Noch keine Karte. Nimm eine dazu.", neu: { name, geht: GEHT, dazu: async (e) => { await post("api/admin/housemap", { id: e.id, name: e.name, area: name }); HA = null; if (r.karten) await senden({ action: "room", name, karten: [...liste, e.id], weg }); await HOME?.laden?.(); } } });
    const kopf = H.el(`<div class="lkkopf"><button class="chip" data-z>${ic("auf")}<span>Alle Räume</span></button><h3 data-noi18n>${esc(name)}</h3><span class="lkkr"><button class="chip" data-h>${ic("image")}<span>Hintergrund und Symbol</span></button><button class="chip" data-s>${ic("sofa")}<span>Raum ansehen</span></button></span></div>`); b.prepend(kopf);
    $("[data-z]", kopf).onclick = () => { raumAuf = ""; zeig(); }; $("[data-h]", kopf).onclick = () => raumBlatt({ ...r, titel: name }); $("[data-s]", kopf).onclick = () => { showTab("overview"); HOME?.geh(name); };
  }
  // ---------- Auswahlfenster ----------
  const { blatt, schliess, FESTE, GERAET } = H;
  async function kleinesFoto(f) { const u = URL.createObjectURL(f); try { const i = new Image(); i.src = u; await i.decode(); for (const [m, q] of [[1920, .82], [1600, .74], [1280, .66]]) { const k = Math.min(1, m / Math.max(i.width, i.height)), c = document.createElement("canvas"); c.width = i.width * k; c.height = i.height * k; c.getContext("2d").drawImage(i, 0, 0, c.width, c.height); const s = c.toDataURL("image/jpeg", q); if (s.length < 900000) return s; } throw new Error("Das Foto ist zu groß"); } catch (e) { throw new Error(e.message === "Das Foto ist zu groß" ? e.message : "Dieses Foto kann nicht gelesen werden"); } finally { URL.revokeObjectURL(u); } }
  function raumBlatt(r) {
    const w = blatt(r.titel, "Hintergrund und Symbol", `<div class="lkliste lkhin"><button class="lkz g" data-kart><i>${ic("liste")}</i><div><b>${r.name ? "Karten in diesem Raum" : "Karten auf der Startseite"}</b><small>Geräte hinzufügen, abwählen und sortieren.</small></div></button></div><h4>Hintergrund</h4><div class="lkbg">${r.name ? `<button data-b=""><i class="wie"></i><span>Wie Zuhause</span></button>` : ""}${HCBg.LISTE.map((x) => `<button data-b="${x.id}"><i style="${HCBg.vorschau(x.id) ? `background-image:url('${HCBg.vorschau(x.id)}')` : ""}" class="${x.id}"></i><span>${esc(x.name)}</span></button>`).join("")}<label data-b="foto"><i style="${r.photo ? bgStil({ ...r, bg: "foto" }) : ""}" class="eigenes">${r.photo ? "" : ic("image")}</i><span>Eigenes Foto</span><input type="file" accept="image/*" hidden></label></div><h4>Wie stark scheint er durch?</h4><div class="lkstark"><div class="lkprobe2"><i></i><b>So sieht es aus</b></div><label><span>Verblasst</span><input type="range" min="0" max="100" step="5" value="${r.fade ?? 30}" aria-label="Stärke des Hintergrunds"><span>Kräftig</span><output>${r.fade ?? 30} %</output></label>${r.name ? `<button class="chip lkgleich">Gleich stark wie Zuhause</button>` : ""}</div><h4>Symbol</h4><div class="lksym"><button data-i="" class="chip">Automatisch</button>${SYMBOLE.map((s) => `<button class="lks" data-i="${s}" aria-label="${s}">${ic(s)}</button>`).join("")}</div>`, zeig);
    $("[data-kart]", w).onclick = () => { schliess(); kartenVon(r.name); }; const hausfoto = typeof HOME !== "undefined" && HOME?.S.d?.backdrop ? mitToken("backdrop?v=" + HOME.S.d.backdrop) : "", mark = () => { const q = r.name ? D.rooms.find((x) => x.name === r.name) : { ...D.home, name: "" }; Object.assign(r, q); $$("[data-i]", w).forEach((e) => e.classList.toggle("on", e.dataset.i === (r.icon || ""))); $$("[data-b]", w).forEach((e) => e.classList.toggle("on", e.dataset.b === (r.bg || (r.name ? "" : hausfoto ? "foto" : "warm")))); probe(); };
    const R = $(".lkstark input", w), probe = () => { const h = r.bg || !r.name ? r : { ...D.home, name: "" }, q = h.bg ? h : { ...h, bg: "warm" }, i = $(".lkprobe2 i", w), G = $(".lkgleich", w); i.style = !h.bg && hausfoto ? `background-image:url('${hausfoto}')` : bgStil(q); if (G) { G.hidden = !!r.bg; G.classList.toggle("on", !r.fadeEigen); } i.style.opacity = R.value / 100; i.style.filter = `saturate(${.3 + R.value / 100 * .6})`; $(".lkstark output", w).textContent = R.value + " %"; };
    R.oninput = probe; R.onchange = () => tu({ fade: +R.value }); if ($(".lkgleich", w)) $(".lkgleich", w).onclick = () => tu({ fade: null }); if (!r.name && hausfoto && !r.photo) { const e = $(".eigenes", w); e.innerHTML = ""; e.style.backgroundImage = `url('${hausfoto}')`; }
    const tu = async (p) => { try { await senden({ action: "room", name: r.name, ...p }); const n = r.name ? D.rooms.find((x) => x.name === r.name) : D.home; R.value = n?.fade ?? 30; mark(); if (r.photo) $(".eigenes", w).style = bgStil({ ...r, bg: "foto" }); } catch (e) { fehler(e); } };
    $$("[data-i]", w).forEach((e) => (e.onclick = () => tu({ icon: e.dataset.i }))); $$("button[data-b]", w).forEach((e) => (e.onclick = () => tu({ bg: e.dataset.b }))); $("input[type=file]", w).onchange = async (e) => { const f = e.target.files[0]; if (!f) return; try { await tu({ photo: await kleinesFoto(f) }); } catch (x) { fehler(x); } e.target.value = ""; }; mark();
  }
  // ---------- Bewegung ----------
  const STUFEN = [["Aus", 0], ["Dezent", 25], ["Normal", 50], ["Stark", 100]], mvWort = (v) => (v === 0 ? "Aus" : v < 38 ? "Dezent" : v <= 65 ? "Normal" : "Stark"), mvVon = (id) => D.motion?.[id] ?? D.motion?.["*"] ?? 50;
  const mvSetz = H.bewegSetz;
  // id "*" = alle. ziel(v) zeigt die Bewegung sofort, gespeichert wird beim Loslassen
  function bewegung(id, ziel, nachher) {
    const alle = id === "*", b = H.el(`<div class="lkbew"><div class="chips">${alle ? "" : `<button class="chip" data-v="">Wie alle</button>`}${STUFEN.map(([n, v]) => `<button class="chip" data-v="${v}">${n}</button>`).join("")}</div><div class="lkbz"><input type="range" min="0" max="100" aria-label="Stärke der Bewegung"><output></output></div></div>`), R = $("input", b);
    const zeigB = (v) => { R.value = v; const eigen = alle || D.motion?.[id] != null; $("output", b).textContent = mvWort(+v); $$(".chip", b).forEach((c) => c.classList.toggle("on", c.dataset.v === "" ? !eigen : eigen && +c.dataset.v === +v)); ziel(+v); };
    const sag = async (v) => { try { await senden({ action: "motion", id, value: v }); zeigB(mvVon(id)); nachher?.(); } catch (e) { fehler(e); } };
    R.oninput = () => { $("output", b).textContent = mvWort(+R.value); ziel(+R.value); }; R.onchange = () => sag(+R.value); $$(".chip", b).forEach((c) => (c.onclick = () => sag(c.dataset.v === "" ? null : +c.dataset.v))); setTimeout(() => zeigB(mvVon(id))); return b;
  }
  // ---------- Geräte ----------
  const EXTRA = [{ id: "musik", name: "Schallplatte", room: "Musik-Karte", fest: "vinyl", on: true, ok: true }, { id: "u:guard", name: "Home Guard", room: "Bild auf der Karte", fest: "stahl", on: true, ok: true }];
  const autoBild = { light: "lamp", switch: "plug", climate: "ac", cover: "shutter", lock: "lock", camera: "cam", vacuum: "vac", media_player: "speaker", fan: "plug", tv: "tv", bed: "bed" };
  const artVon = (d) => d.fest || d.art || H.autoArt(d) || autoBild[d.kind] || "plug";
  function malen(kasten, art, d, zustand) { const n = H.bildEl(art, d, zustand || (() => d)); if (!n) return false; kasten.replaceChildren(n.el); n.start(); return true; }
  // Farbe der Rollläden und Fensterrahmen: gilt für die Karten, die Räume und das 3D-Haus
  const F_ROLLO = [["#6c6960", "Quarzgrau"], ["#383e42", "Anthrazit"], ["#a5a8a6", "Silber"], ["#f1f0ea", "Weiß"], ["#d9cfb8", "Creme"], ["#5a3a29", "Braun"], ["#222426", "Schwarz"]], F_RAHMEN = [["#f1f1f0", "Weiß"], ["#e6dcc4", "Creme"], ["#a5a8a6", "Silber"], ["#383e42", "Anthrazit"], ["#222426", "Schwarz"], ["#a87b4f", "Holz hell"], ["#6e4326", "Holz dunkel"], ["#35513f", "Grün"]], F_GLAS = [["", "Klar"], ["#5b6168", "Grau"], ["#6b4a2c", "Bronze"], ["#2f5f86", "Blau"], ["#3a6e58", "Grün"], ["#eef1f2", "Milchglas"]];
  function farbKarte() {
    const F = { ...D.farben }, k = H.el(`<div class="lkneu k g"><div class="titel"><div><b>Farbe von Rollläden und Fenstern</b><small>Gilt für alle Karten, die Räume und das 3D-Haus.</small></div></div><div class="lkbewz"><i class="lkvor"></i><div class="lkfarben">${[["shutter", "Rollläden", F_ROLLO], ["frame", "Fensterrahmen", F_RAHMEN], ["glass", "Fensterglas", F_GLAS]].map(([f, n, L]) => `<section data-f="${f}"><h4>${n}</h4><div class="lkfw">${L.map(([c, t]) => `<button data-c="${c}"${c ? ` style="background:${c}"` : ` class="klar"`} aria-label="${t}" title="${t}"></button>`).join("")}<label title="Eigene Farbe"><input type="color" aria-label="Eigene Farbe"></label></div></section>`).join("")}</div></div></div>`), neu = { shutter: "shutterColor", frame: "frameColor", glass: "glassColor" }; let uhr, offen = {};
    const mark = () => $$("section", k).forEach((s) => { const c = F[s.dataset.f]; let da = false; $$("[data-c]", s).forEach((x) => { const an = x.dataset.c === c; da ||= an; x.classList.toggle("on", an); }); $("label", s).classList.toggle("on", !da); $("input", s).value = c || "#9fb4c2"; });
    const setz = (f, c, warten) => { F[f] = c; offen[neu[f]] = c; mark(); H.FARBEN.rollo = F.shutter; H.FARBEN.rahmen = F.frame; H.FARBEN.glas = F.glass; clearTimeout(uhr); uhr = setTimeout(async () => { try { const o = offen; offen = {}; await post("api/admin/looks", { action: "hausfarbe", ...o }); D.farben = { ...F }; HOME?.laden?.(); } catch (e) { fehler(e); } }, warten); };
    $$("section", k).forEach((s) => { $$("[data-c]", s).forEach((x) => (x.onclick = () => setz(s.dataset.f, x.dataset.c, 0))); $("input", s).oninput = (e) => setz(s.dataset.f, e.target.value, 500); });
    H.FARBEN.rollo = F.shutter; H.FARBEN.rahmen = F.frame; H.FARBEN.glas = F.glass; mark(); malen($(".lkvor", k), "shutter", {}, () => ({ kind: "cover", pos: 35 + 30 * Math.sin(performance.now() / 5000) })); return k;
  }
  function geraete(b) {
    b.innerHTML = `<div class="lkneu k g"><div class="titel"><div><b>Bewegung der Bilder</b><small>Gilt für alle Geräte. Tippe unten auf ein Gerät, um es einzeln einzustellen.</small></div></div></div><input class="lksuche" type="search" placeholder="Gerät suchen" aria-label="Gerät suchen" value="${esc(such)}"><div class="lkger"></div>`; const Z = $(".lkger", b); b.insertBefore(farbKarte(), $(".lksuche", b)); if (window.HCSammlung) b.insertBefore(HCSammlung.karte(D.sammlung || [], async () => { D = await holen(); zeig(); }), $(".lksuche", b));
    const liste = () => { H.los(Z); Z.innerHTML = ""; const q = such.toLowerCase(), L = [...D.devices, ...EXTRA].filter((d) => !q || (d.name + " " + (d.room || "")).toLowerCase().includes(q)); Z.liste = L; if (!L.length) Z.innerHTML = `<p class="lkleer">Kein Gerät gefunden.</p>`;
      for (const d of L) { const c = H.el(`<button class="lkg g"><i></i><b>${esc(d.name)}</b><small>${esc(d.room || "Ohne Raum")}</small></button>`); c.onclick = () => geraetBlatt(d); Z.append(c); malen($("i", c), artVon(d), d); mvSetz(c, mvVon(d.id)); if (D.motion?.[d.id] != null) $("small", c).append(" · " + mvWort(D.motion[d.id])); } };
    $(".lkneu", b).append(bewegung("*", (v) => $$(".lkg", Z).forEach((c, i) => { const d = Z.liste?.[i]; if (d && D.motion?.[d.id] == null) mvSetz(c, v); }), () => {}));
    $(".lksuche", b).oninput = (e) => { such = e.target.value; liste(); }; liste();
  }
  function geraetBlatt(d) {
    if (d.fest) {   // Schallplatte und Home Guard: nur die Bewegung
      const w = blatt(d.name, "Wie stark soll sich das Bild bewegen?", `<div class="lkbewz"><i class="lkvor"></i><div class="lkbr"></div></div>`, zeig); malen($(".lkvor", w), d.fest, d, () => ({ ...d, on: true })); $(".lkbr", w).append(bewegung(d.id, (v) => mvSetz(w, v))); return;
    }
    const w = blatt(d.name, "Bewegung und Bild", `<div class="lkbewz"><i class="lkvor"></i><div class="lkbr"><h4>Bewegung</h4></div></div><h4>Raum</h4><div class="lkraumw"><select aria-label="Raum"><option value="">Ohne Raum</option>${D.rooms.map((r) => `<option value="${esc(r.name)}"${r.name === d.room ? " selected" : ""}>${esc(r.name)}</option>`).join("")}</select>${d.kind === "cover" && window.HCRollo ? `<button class="chip" data-rollo>${ic("gear")}<span>Rollladen einstellen</span></button>` : ""}</div><h4>Bild</h4><div class="lkwahl"><label data-a="foto"><i>${ic("image")}</i><span>Eigenes Bild oder GIF</span><input type="file" accept="image/png,image/jpeg,image/webp,image/gif" hidden></label></div>`, zeig), Z = $(".lkwahl", w), mark = () => $$("[data-a]", Z).forEach((e) => e.classList.toggle("on", e.dataset.a === (d.art || "")));
    const setz = async (art) => { try { await senden({ action: "device", id: d.id, art }); Object.assign(d, D.devices.find((x) => x.id === d.id)); if (!d.art) delete d.art; mark(); vorschau(); } catch (e) { fehler(e); } }, an = () => ({ ...d, on: Math.floor(performance.now() / 3500) % 2 === 0, level: 90, pos: 100, locked: true });
    const vorschau = () => { const v = $(".lkvor", w); H.los(v); v.replaceChildren(); malen(v, artVon(d), d, () => ({ ...d, on: true, level: 80, pos: 60, locked: true })); mvSetz(v, mvVon(d.id)); };
    // Glas-Symbol: großes Verzeichnis zum Aussuchen, das gewählte Symbol steht auf der Kachel
    function glasKnopf() {
      if (!window.HCGlas) return; const da = /^g_/.test(d.art || ""), e = { ...d, domain: d.id.split(".")[0], attributes: {} }; let n = da ? d.art.slice(2).replace(/_/g, "-") : ""; const zeige = () => { const i = new Image(); i.src = HCGlas.bild(n || HCGlas.fuer(e)); i.alt = ""; i.className = "glasb"; return i; };
      const c = H.el(`<button data-a="${da ? esc(d.art) : "g_"}"><i class="lkglas"></i><span>Glas-Symbol</span></button>`); $("i", c).append(zeige()); c.onclick = () => HCGlas.waehlen({ titel: d.name, unter: "Glas-Symbol statt des bewegten Bildes", jetzt: n, zeig: zeige, setz: async (x) => { await senden({ action: "device", id: d.id, art: x ? "g_" + x.replace(/-/g, "_") : "" }); n = x; Object.assign(d, D.devices.find((y) => y.id === d.id)); if (!x) delete d.art; zeig(); } }); Z.append(c);
    }
    vorschau(); $(".lkbr", w).append(bewegung(d.id, (v) => mvSetz(w, v)));
    $(".lkraumw select", w).onchange = async (e) => { const n = e.target.value; try { await post("api/admin/housemap", { id: d.id, area: n || null }); D = await holen(); Object.assign(d, D.devices.find((x) => x.id === d.id)); e.target.value = d.room || ""; if (typeof HOME !== "undefined") HOME?.laden?.(); } catch (x) { fehler(x); } };
    if ($("[data-rollo]", w)) $("[data-rollo]", w).onclick = () => HCRollo.zeig(d, { nachher: () => { if (typeof HOME !== "undefined") HOME?.laden?.(); } });
    if (d.image) malen($("[data-a=foto] i", Z), "foto", d);
    const dazu = (a, n, art) => { const c = H.el(`<button data-a="${a}"><i></i><span>${esc(n)}</span></button>`); if (!malen($("i", c), art, d, an)) return; c.onclick = () => setz(a); Z.append(c); };
    dazu("", "Automatisch", artVon({ ...d, art: "" }));
    // Bild suchen oder eines aus der Sammlung nehmen
    if (window.HCSammlung) {
      const c = H.el(`<button data-a="suche"><i class="lkglas">${ic("such")}</i><span>Bild suchen</span></button>`); c.onclick = () => HCSammlung.suche(d, async (n) => { D = await holen(); if (n) await senden({ action: "device", id: d.id, art: "f_" + n.id }).catch(fehler); zeig(); const x = D.devices.find((y) => y.id === d.id); if (x) geraetBlatt(x); }); Z.prepend(c);
      for (const e of D.sammlung || []) { dazu("f_" + e.id, e.name, "f_" + e.id); const k = $(`[data-a="f_${e.id}"] span`, Z); if (k) k.dataset.noi18n = ""; }
    }
    glasKnopf(); for (const [a, n] of LISTE3) if (a !== "thermo" || d.kind === "climate") dazu(a, n, a);
    $("input", Z).onchange = async (e) => { const f = e.target.files[0]; if (!f) return; try { if (f.size > 8e6) throw new Error("Das Bild ist zu groß (höchstens 8 MB)"); const r = await fetch(`api/admin/image?key=${encodeURIComponent("dev_" + d.id)}&entity=${encodeURIComponent(d.id)}`, { method: "POST", headers: { "content-type": f.type, ...(typeof token !== "undefined" && token ? { "x-homecontrol-token": token } : {}) }, body: f }); const j = await r.json().catch(() => ({})); if (!r.ok) throw new Error(j.error || "Hochladen hat nicht geklappt"); await setz("foto"); malen($("[data-a=foto] i", Z), "foto", d); } catch (x) { fehler(x); } e.target.value = ""; }; mark();
  }
  // ---------- Home Guard ----------
  function guard(b) {
    const A = Object.entries(HCFilm.LISTE).filter(([, x]) => x.wo === "guard").map(([id, x]) => [id, x.name]), jetzt = A.some(([id]) => id === D.guard) ? D.guard : A[0][0];
    b.innerHTML = `<div class="chips lkprobe">${[["off", "Aus"], ["away", "Weg"], ["night", "Nacht"], ["vacation", "Urlaub"], ["alarm", "Alarm"]].map(([m, n]) => `<button class="chip" data-m="${m}">${n}</button>`).join("")}</div><p class="lkhin">Zum Ansehen einen Status antippen. Home Guard wird dabei nicht umgeschaltet.</p><div class="lkguard"></div>`; const Z = $(".lkguard", b), mark = () => $$(".lkprobe .chip", b).forEach((c) => c.classList.toggle("on", c.dataset.m === probe)); $$(".lkprobe .chip", b).forEach((c) => (c.onclick = () => { probe = c.dataset.m; mark(); })); mark();
    for (const [id, n] of A) { const c = H.el(`<button class="lkwacht g${id === jetzt ? " on" : ""}"><canvas aria-hidden="true"></canvas><b>${esc(n)}</b><small>${id === jetzt ? "Ausgewählt" : "Antippen zum Auswählen"}</small></button>`); Z.append(c); H.drei($("canvas", c), id, () => ({ mode: probe === "alarm" ? "away" : probe, alarm: probe === "alarm", on: probe !== "off" })); c.onclick = async () => { try { await senden({ action: "guard", id }); zeig(); } catch (e) { fehler(e); } }; }
  }
  // ---------- Startseite: welche Karten, in welcher Reihenfolge ----------
  let suchS = "";
  let fuerS = "geraet"; const startFuer = () => (!D.anzeige?.ich ? "alle" : D.anzeige.alle ? fuerS : "geraet");
  function startseite(b) {
    const dev = new Map(D.devices.map((d) => [d.id, d]));
    auswahl(b, { feld: "start", liste: D.start || (typeof HOME !== "undefined" && HOME?.startKarten?.()) || [], alle: [...Object.keys(FESTE), ...D.devices.filter((d) => GERAET[d.kind]).map((d) => d.id)], danach: () => HOME?.laden?.(),
      was: (k) => { const d = dev.get(k), f = FESTE[k]; return f ? [f[0], "", f[1]] : d ? [d.name, d.room || "Ohne Raum", GERAET[d.kind] || "cube"] : null; },
      titel: "Karten auf der Startseite", eigenText: "Du hast selbst ausgesucht.", autoText: "Home Control sucht passende Karten selbst aus.", hinweis: "Jedes Gerät darf seine eigene Startseite haben. „Für alle“ ist die Vorgabe für Geräte, auf denen noch nichts Eigenes eingestellt ist.",
      da: "Das steht auf der Startseite", suche: "Karte oder Gerät suchen", leer: "Noch keine Karte. Nimm rechts eine dazu." });
  }
  // Menüleiste: Seiten und einzelne Karten, „Mehr“ steht immer da (menue.js)
  function menueWahl(b) {
    auswahl(b, { feld: "menue", liste: D.menue || HCMenue.jetzt(), alle: HCMenue.alle(), was: HCMenue.was, danach: () => HCMenue.setze(D.menue),
      titel: "Menüleiste", eigenText: "Du hast selbst ausgesucht.", autoText: "Es gilt die gewohnte Auswahl.", hinweis: "Jedes Gerät darf seine eigene Menüleiste haben. „Mehr“ und das Mikrofon stehen immer da. Passt nicht alles hinein, lässt sich die Leiste schieben.",
      da: "Das steht in der Menüleiste", suche: "Seite oder Karte suchen", leer: "" });
  }
  // Auswählen und sortieren: oben für wen, links was da ist, rechts was man dazunehmen kann
  function auswahl(b, o) {
    const eigen = o.eigen ?? !!D[o.feld], L = o.liste, was = o.was;
    const sag = async (keys) => { try { if (o.nimm) await o.nimm(keys); else { await post("api/admin/view", { fuer: startFuer(), [o.feld]: keys }); D = await holen(); } o.danach(); const y = scrollY; zeig(); scrollTo(0, y); } catch (e) { fehler(e); } };
    b.innerHTML = `<div class="lkneu k g"><div class="titel"><div><b>${o.titel}</b><small>${eigen ? o.eigenText : o.autoText}</small></div></div><p class="lkfuer">${o.hinweis}</p>${!o.ohneFuer && D.anzeige?.ich && D.anzeige.alle ? `<div class="chips" role="group" aria-label="Gilt für"><button class="chip${startFuer() === "geraet" ? " on" : ""}" data-f="geraet">Nur dieses Gerät</button><button class="chip${startFuer() === "alle" ? " on" : ""}" data-f="alle">Für alle</button></div>` : ""}<div class="chips"><button class="chip${eigen ? "" : " on"}" data-a="auto">Automatisch</button><button class="chip${eigen ? " on" : ""}" data-a="eigen">Selbst auswählen</button></div></div><div class="lkzwei"><section><h4>${o.da}</h4><div class="lkliste"></div></section><section><h4>Dazunehmen</h4><input class="lksuche" type="search" placeholder="${o.suche}" aria-label="${o.suche}" value="${esc(suchS)}"><div class="lkliste dazu"></div>${o.neu ? `<div class="lkfremd" hidden><h4>Noch nicht in Home Control</h4><div class="lkliste"></div></div>` : ""}</section></div>`;
    $$("[data-f]", b).forEach((x) => (x.onclick = () => { fuerS = x.dataset.f; zeig(); }));
    $("[data-a=auto]", b).onclick = () => eigen && sag(null); $("[data-a=eigen]", b).onclick = () => !eigen && sag(L);
    const Z = $(".lkliste", b), da = L.filter(was); Z.innerHTML = da.map((k, i) => { const [n, u, s] = was(k); return `<div class="lkz g" data-k="${esc(k)}"><button class="griff" aria-label="Verschieben">${ic("liste")}</button><i>${ic(s)}</i><div><b>${esc(n)}</b><small>${esc(u)}</small></div><button class="rnd hoch" aria-label="Nach oben"${i ? "" : " disabled"}>${ic("auf")}</button><button class="rnd runter" aria-label="Nach unten"${i < da.length - 1 ? "" : " disabled"}>${ic("auf")}</button><button class="rnd weg" aria-label="Entfernen"${o.feld === "menue" && da.length < 2 ? " disabled" : ""}>${ic("x")}</button></div>`; }).join("") || `<p class="lkleer">${o.leer}</p>`;
    const folge = () => $$(".lkz", Z).map((x) => x.dataset.k);
    $$(".lkz", Z).forEach((z) => {
      const tausch = (d) => { const n = folge(), i = n.indexOf(z.dataset.k); [n[i], n[i + d]] = [n[i + d], n[i]]; sag(n); };
      $(".hoch", z).onclick = () => tausch(-1); $(".runter", z).onclick = () => tausch(1); $(".weg", z).onclick = () => sag(folge().filter((k) => k !== z.dataset.k));
      const g = $(".griff", z); let y0 = null; g.onpointerdown = (e) => { y0 = e.clientY; g.setPointerCapture(e.pointerId); z.classList.add("hebt"); };
      g.onpointermove = (e) => { if (y0 == null) return; let d = e.clientY - y0; const v = z.previousElementSibling, h = z.nextElementSibling; if (v && d < -v.offsetHeight / 2) { const a = z.offsetTop; Z.insertBefore(z, v); y0 += z.offsetTop - a; g.setPointerCapture(e.pointerId); } else if (h && d > h.offsetHeight / 2) { const a = z.offsetTop; Z.insertBefore(h, z); y0 += z.offsetTop - a; } d = e.clientY - y0; z.style.translate = `0 ${d}px`; };
      g.onpointerup = g.onpointercancel = () => { if (y0 == null) return; y0 = null; z.classList.remove("hebt"); z.style.translate = ""; const n = folge(); if (n.join() !== da.join()) sag(n); };
    });
    // Geräte aus Home Assistant, die Home Control noch nicht kennt: die aus diesem Raum gleich, alle anderen beim Suchen
    const fremd = async (q) => {
      const B = $(".lkfremd", b); if (!HA) try { HA = (await api("api/admin/entities")).entities; } catch { return; } if (!B.isConnected || q !== suchS.toLowerCase()) return;
      const l = HA.filter((e) => !e.inMap && !e.technical && o.neu.geht.test(e.id) && (q.length > 1 ? (e.name + " " + (e.area || "")).toLowerCase().includes(q) : e.area === o.neu.name)).slice(0, 30), Y = $(".lkliste", B); B.hidden = !l.length;
      Y.innerHTML = l.map((e, i) => `<button class="lkz g" data-i="${i}"><i>${ic(GERAET[e.id.split(".")[0]] || "plug")}</i><div><b>${esc(e.name)}</b><small>${esc(e.area || "Ohne Raum")}</small></div><em>${ic("plus")}</em></button>`).join("");
      $$(".lkz", Y).forEach((x) => (x.onclick = async () => { x.disabled = true; try { await o.neu.dazu(l[+x.dataset.i]); D = await holen(); const y = scrollY; zeig(); scrollTo(0, y); } catch (e) { fehler(e); x.disabled = false; } }));
    };
    const X = $(".dazu", b), liste = () => { const q = suchS.toLowerCase(), alle = o.alle.filter((k) => !da.includes(k) && was(k).slice(0, 2).join(" ").toLowerCase().includes(q)); X.innerHTML = alle.map((k) => { const [n, u, s] = was(k); return `<button class="lkz g" data-k="${esc(k)}"><i>${ic(s)}</i><div><b>${esc(n)}</b><small>${esc(u)}</small></div><em>${ic("plus")}</em></button>`; }).join("") || `<p class="lkleer">Nichts gefunden.</p>`; $$(".lkz", X).forEach((x) => (x.onclick = () => sag([...folge(), x.dataset.k]))); if (o.neu) fremd(q); };
    $(".lksuche", b).oninput = (e) => { suchS = e.target.value; liste(); }; liste();
  }
  function zeig() {
    const S = $("#looksseite"); if (!S || !D) return; H.los(S); S.innerHTML = `<div class="lktabs g" role="tablist">${[["start", "Startseite", "house"], ["raeume", "Räume", "sofa"], ["geraete", "Geräte", "plug"], ["guard", "Home Guard", "shield"], ["menue", "Menü", "list"]].map(([k, n, i]) => `<button role="tab" data-t="${k}" aria-selected="${teil === k}">${ic(i)}<span>${n}</span></button>`).join("")}</div><div class="lkseite"></div>`;
    $$(".lktabs button", S).forEach((x) => (x.onclick = () => { teil = x.dataset.t; suchS = raumAuf = ""; zeig(); })); ({ start: startseite, raeume, geraete, guard, menue: menueWahl })[teil]($(".lkseite", S)); H.schleife();
  }
  window.renderLooks = async () => { try { D = await holen(); zeig(); } catch (e) { const S = $("#looksseite"); if (S) S.innerHTML = `<p class="lkleer">${esc(e.message)}</p>`; } };
  window.raumKartenZeigen = (name) => { raumAuf = name; teil = "raeume"; suchS = ""; HA = null; showTab("looks"); };
  window.looksZeigen = (t) => { raumAuf = ""; const haus = t === "zuhause"; if (t) teil = haus ? "raeume" : t; showTab("looks"); if (haus) renderLooks().then(() => D && raumBlatt({ ...D.home, name: "", titel: "Zuhause" })); };
  // ---------- Regler: Helligkeit, Grau–Braun, farbiges Licht (gilt für alle Geräte im Haus) ----------
  const FERTIG = [["Standard", 50, 20, 50], ["Grau", 50, 0, 40], ["Braun", 50, 70, 60], ["Hell", 80, 15, 50], ["Dunkel", 18, 10, 45]];
  window.tonRegler = () => {
    const K = $("#tonKarte"); if (!K || K.firstChild) return; let t = { ...HCBg.TON, ...(HOME?.S.d?.tone || HCBg.regler()) }, uhr;
    K.innerHTML = `<h2>${ic("image")} Farbe und Helligkeit</h2><p class="muted">Schieben und zusehen: Die Seite ändert sich sofort. Gilt für alle Geräte im Haus.</p><div class="tonw">${FERTIG.map(([n], i) => `<button class="chip" data-f="${i}">${n}</button>`).join("")}</div>` + [["hell", "Helligkeit", "Dunkel", "Hell", "linear-gradient(90deg,#0c0c0c,#8d8d8d)"], ["ton", "Farbton", "Grau", "Braun", "linear-gradient(90deg,#5d5e60,#7c4f30)"], ["licht", "Farbiges Licht", "Wenig", "Viel", "linear-gradient(90deg,#4c4c4c,#2f9d8b 55%,#d9763a)"]].map(([k, n, a, z, v]) => `<label><b>${n}</b><input type="range" min="0" max="100" data-k="${k}" style="--tv:${v}" aria-label="${n}"><span><i>${a}</i><i>${z}</i></span></label>`).join("");
    const zeigT = () => { $$("input", K).forEach((x) => (x.value = t[x.dataset.k])); $$("[data-f]", K).forEach((c) => { const f = FERTIG[c.dataset.f]; c.classList.toggle("on", t.hell === f[1] && t.ton === f[2] && t.licht === f[3]); }); };
    const nimm = (spaeter) => { HCBg.zieht = true; HCBg.farbe(t); zeigT(); clearTimeout(uhr); uhr = setTimeout(async () => { try { const r = await senden({ action: "tone", tone: t }); if (HOME?.S.d) HOME.S.d.tone = r?.tone || t; } catch (e) { fehler(e); } HCBg.zieht = false; }, spaeter); };
    $$("input", K).forEach((x) => (x.oninput = () => { t = { ...t, [x.dataset.k]: +x.value }; nimm(500); })); $$("[data-f]", K).forEach((c) => (c.onclick = () => { const f = FERTIG[c.dataset.f]; t = { hell: f[1], ton: f[2], licht: f[3] }; nimm(0); })); zeigT();
  };
})();
