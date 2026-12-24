// Home Control – © 2026 Niko.T (github.com/niko-apps) · MIT-Lizenz
// Startbildschirm: Uhr, Wetter, Räume und Geräte-Karten mit gerechneten 3D-Geräten hinter Glas.
// Dieselbe Oberfläche für Browser, Handy und Wand-Tablet – woher die Daten kommen, sagt der „Anschluss“:
//   HCHome.mount({ root, get(pfad), post(pfad, daten), art(adresse), paths, admin, room, onWeather, onGuard, onPeople, onMusicAll, unten })
// Karten werden einmal gebaut und danach nur noch aktualisiert (sonst würden die 3D-Bilder dauernd neu anfangen).
"use strict";

// ---------- Laufband: Leiste mit der Maus festhalten und nach links oder rechts schieben ----------
// Finger wischen wie gewohnt, Mausrad geht auch. Nach dem Ziehen zählt der Klick nicht als Antippen. Ränder blenden weich aus (Klassen fl/fr).
function dragBand(el, key) {
  if (el.dataset.band) return el; el.dataset.band = "1";
  const X = (dragBand.x = dragBand.x || {});
  const edges = () => { el.classList.toggle("fl", el.scrollLeft > 4); el.classList.toggle("fr", el.scrollLeft + el.clientWidth < el.scrollWidth - 4); if (key && el.isConnected) X[key] = el.scrollLeft; };
  el.classList.add("band"); el.addEventListener("scroll", edges, { passive: true });
  el.addEventListener("wheel", (e) => { if (Math.abs(e.deltaY) > Math.abs(e.deltaX) && el.scrollWidth > el.clientWidth + 2) { const x = el.scrollLeft; el.scrollLeft += e.deltaY; if (el.scrollLeft !== x) e.preventDefault(); } }, { passive: false });
  let id = null, x0 = 0, s0 = 0, moved = false, v = 0, lx = 0, lt = 0, raf = 0;
  el.addEventListener("pointerdown", (e) => { if (e.pointerType !== "mouse" || e.button) return; cancelAnimationFrame(raf); id = e.pointerId; x0 = lx = e.clientX; s0 = el.scrollLeft; moved = false; v = 0; lt = e.timeStamp; });
  const move = (e) => {
    if (e.pointerId !== id) return;
    if (!moved && Math.abs(e.clientX - x0) < 6) return;
    if (!moved) { moved = true; el.classList.add("grab"); try { el.setPointerCapture(id); } catch {} }
    if (el.scrollWidth <= el.clientWidth + 2) { for (const k of el.children) { k.style.transition = "none"; k.style.translate = (e.clientX - x0) * .22 + "px"; } e.preventDefault(); return; }   // alles sichtbar: nur federn
    el.scrollLeft = s0 - (e.clientX - x0); const dt = Math.max(1, e.timeStamp - lt); v = v * 0.6 + ((lx - e.clientX) / dt) * 0.4; lx = e.clientX; lt = e.timeStamp; e.preventDefault();
  };
  const end = (e) => {
    if (e.pointerId !== id) return; id = null; if (!moved) return; for (const k of el.children) if (k.style.translate) { k.style.transition = "translate .45s cubic-bezier(.2,1.6,.4,1)"; k.style.translate = ""; setTimeout(() => (k.style.transition = ""), 480); }
    let sp = e.timeStamp - lt > 80 ? 0 : v * 16; const roll = () => { if (Math.abs(sp) < 0.4) { el.classList.remove("grab"); return; } el.scrollLeft += sp; sp *= 0.94; raf = requestAnimationFrame(roll); }; roll();   // läuft weich aus
    setTimeout(() => { moved = false; }, 0);
  };
  el.addEventListener("pointermove", move); el.addEventListener("pointerup", end); el.addEventListener("pointercancel", end);
  el.addEventListener("click", (e) => { if (moved) { e.stopPropagation(); e.preventDefault(); } }, true);
  el.addEventListener("dragstart", (e) => e.preventDefault());
  requestAnimationFrame(() => { if (key && X[key]) el.scrollLeft = X[key]; edges(); });
  if (window.ResizeObserver) new ResizeObserver(edges).observe(el);
  return el;
}

const HCHome = (() => {
  Object.assign(GLYPH_PATHS, { heiz: "M12 3c.6 3 4.8 5.2 4.8 10a4.8 4.8 0 0 1-9.600 0c0-1.700.8-2.800 1.700-3.800.2 1.400 1 2.100 1.700 2.300C10.200 8.600 10.700 5.300 12 3z", prop: "M12 10.600a1.400 1.400 0 1 0 0 2.800 1.400 1.400 0 0 0 0-2.800z|M12 10.600C10 7 11 3.500 14 3.500c2.600 0 2.600 3.500-.8 7.300|M13.200 12.700c4 .1 6.600 2.600 5.100 5.200-1.300 2.200-4.300.5-5.900-4.500|M10.800 12.700c-2.100 3.500-5.600 4.400-7.100 1.800-1.300-2.200 1.700-4 6.900-3", treppe: "M4 20h4.5v-4.500h4V11h4V6.500H20", kleid: "M12 9c0-1.300 1.700-1.500 1.700-3a1.800 1.800 0 0 0-3.500-.5|M12 9l8.700 7.200c.9.800.4 2-.7 2H4c-1.100 0-1.600-1.200-.7-2z", wama: "M5 3.500h14v17H5z|M12 9.300a4 4 0 1 0 0 8 4 4 0 0 0 0-8z|M8 6.300h2.500|M16 6.300h.1", werk: "M14.600 6.300a4 4 0 0 1 5-3.600L17 5.300l.4 1.900 1.900.4L21.900 5a4 4 0 0 1-5.200 4.900L8.800 17.800a2.100 2.100 0 0 1-3-3z", baum: "M12 3 7 9.500h2.300L5.500 15.500h13L14.700 9.500H17z|M12 15.500V21", buch: "M4 5.500c3-1.200 5.500-.8 8 1 2.500-1.800 5-2.200 8-1V18c-3-1.200-5.500-.8-8 1-2.500-1.800-5-2.200-8-1z|M12 6.500V19", handy: "M8 3h8a1.500 1.500 0 0 1 1.500 1.500v15A1.500 1.500 0 0 1 16 21H8a1.500 1.500 0 0 1-1.500-1.500v-15A1.500 1.500 0 0 1 8 3z|M11 18h2", stern: "M12 3.500l2.600 5.400 5.900.8-4.300 4.100 1 5.900L12 16.900l-5.200 2.800 1-5.900L3.500 9.700l5.900-.8z", herz: "M12 20C5 15.500 3.500 11.500 3.500 9A4.500 4.500 0 0 1 12 7a4.500 4.500 0 0 1 8.500 2c0 2.500-1.500 6.500-8.500 11z", pfote: "M12 12.500c-2.500 0-5 2.700-5 5 0 1.500 1.200 2.300 2.500 2 1-.2 1.500-.5 2.500-.5s1.500.3 2.500.5c1.300.3 2.500-.5 2.500-2 0-2.300-2.500-5-5-5z|M6 9.500v1.500|M9.500 5.500v2|M14.500 5.500v2|M18 9.500v1.500", minus: "M5 12h14", pfeil: "M7 17 17 7|M8 7h9v9", x: "M6 6l12 12|M18 6 6 18", auf: "m6 15 6-6 6 6", ab: "m6 9 6 6 6-6", halt: "M7 7h10v10H7z", blatt: "M11 20A7 7 0 0 1 9.800 6.100C15.500 5 17 4.500 19 2c1 2 2 4.200 2 8 0 5.500-4.800 10-10 10z|M2 21c0-3 1.900-5.400 5.100-6", turbo: "M13 2 4.500 13.500H11L10 22l8.500-11.500H12z", hoch: "M12 4v16|m8 8 4-4 4 4|m8 16 4 4 4-4", vorn: "M5 4.500h14|M12 20V9|m7.500 13.500 4.500-4.500 4.500 4.500", quer: "M4 12h16|m8 8-4 4 4 4|m16 8 4 4-4 4", stream: "M3 8h11a3 3 0 1 0-3-3|M3 12h15a3 3 0 1 1-3 3|M3 16h7a2.500 2.500 0 1 1-2.500 2.500", koffer: "M4 8h16v11H4z|M9 8V5h6v3", komfort: "M4 18v-5a2 2 0 0 1 4 0v2h8v-2a2 2 0 0 1 4 0v5z|M6 11V8a2 2 0 0 1 2-2h8a2 2 0 0 1 2 2v3", schild: "M12 3l7 3v5c0 5-3.200 8.400-7 10-3.800-1.600-7-5-7-10V6z|m9 12 2 2 4-4", topf: "M5 11h14v5a4 4 0 0 1-4 4H9a4 4 0 0 1-4-4z|M3 11h18|M9 7V4|M12 7V3|M15 7V4", tuer: "M6 21V4a1 1 0 0 1 1-1h10a1 1 0 0 1 1 1v17|M3 21h18|M14.500 12h.01", tisch: "M3 9h18|M5 9v10|M19 9v10|M8 9V5h8v4", wanne: "M4 12h16v2a5 5 0 0 1-5 5H9a5 5 0 0 1-5-5z|M6 12V6a2 2 0 0 1 4 0|M8 19l-1 2|M16 19l1 2", hantel: "M6 7v10|M18 7v10|M3.500 9.500v5|M20.500 9.500v5|M6 12h12", spiel: "M7 8h10a5 5 0 0 1 4.500 7l-.5 1.500a2 2 0 0 1-3.300.8L15.500 15h-7l-2.200 2.300a2 2 0 0 1-3.300-.8L2.500 15A5 5 0 0 1 7 8z|M8 10.500v3|M6.500 12h3|M16 11h.01|M17.500 13h.01", kiste: "M4 7h16v13H4z|M3 4h18v3H3z|M10 11h4", tv: "M3 5h18v12H3z|M8 21h8|M12 17v4", liste: "M8 6h13|M8 12h13|M8 18h13|M3 6h.01|M3 12h.01|M3 18h.01" });
  for (const k of Object.keys(GLYPH_PATHS)) GLYPH_PATHS[k] = GLYPH_PATHS[k].replace(/(\.\d)00(?!\d)/g, "$1");
  const $ = (s, e) => e.querySelector(s), $$ = (s, e) => [...e.querySelectorAll(s)];
  const el = (h) => { const t = document.createElement("template"); t.innerHTML = h.trim(); return t.content.firstElementChild; };
  const esc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]);
  const de = (n, d = 1) => (n == null ? "–" : Number(n).toLocaleString("de-DE", { minimumFractionDigits: d, maximumFractionDigits: d }));
  const lang = () => document.documentElement.lang || "de";
  const ic = (n) => `<svg class="i" viewBox="0 0 24 24" aria-hidden="true">${(GLYPH_PATHS[n] || "").split("|").map((d) => `<path d="${d}"/>`).join("")}</svg>`;
  const voll = (d) => `<svg class="i" viewBox="0 0 24 24" aria-hidden="true"><path d="${d}"/></svg>`;
  const PLAY = voll("M7 4.5v15a1 1 0 0 0 1.5.9l12-7.500a1 1 0 0 0 0-1.700l-12-7.500A1 1 0 0 0 7 4.500z"), PAUSE = voll("M7 4h3.500v16H7zM13.500 4H17v16h-3.500z"), VOR = voll("M5 5.500v13l9-6.500zM15.500 5.500H18v13h-2.500z"), ZUR = voll("M19 5.500v13L10 12zM6 5.500h2.500v13H6z");
  // Text aus Teilen setzen (jeder Teil ein eigener Text – so lassen sich Wörter übersetzen, Zahlen nicht); nur bei Änderung
  const txt = (e, ...t) => { const k = t.join("\u0001"); if (e.dataset.t === k) return; e.dataset.t = k; e.textContent = ""; for (const x of t) if (x !== "" && x != null) { const s = document.createElement("span"); s.textContent = x; e.append(s); } };
  const MODI = { cool: ["Kühlen", "snow", "#58c8ff", "Kühlt auf"], heat: ["Heizen", "heiz", "#ff5238", "Heizt auf"], heat_cool: ["Automatik", "refresh", "#ffc48a", "Automatik"], auto: ["Automatik", "refresh", "#ffc48a", "Automatik"], dry: ["Entfeuchten", "drop", "#3ef2d0", "Entfeuchtet"], fan_only: ["Lüften", "prop", "#efe8df", "Lüftet"] };

  // ---------- 3D-Zeichner (ohne WebGL: gezeichnete Bilder aus devart.js) ----------
  let G = null, tot = false; const FIT = { ac: 1.42, tv: 1.35, bed: 1.2, vac: 1.05, vinyl: 1.1, lamp: .87, shutter: .86, heizk: 1.5, standk: .95, lock: .8, speaker: .74, phone: .74, siren: .82, stehlampe: .62, tischlampe: .82, birne: .72, deckenl: 1.35, spots: 1.3, led: 1.35, wandl: .9, venti: .74, kaffee: .9, wama: .92, pc: 1.25, thermo: 1, kamaussen: 1.05, kaminnen: .85 };   // Breite zu Höhe, die ganz ins Bild passen muss
  const KANN = ["lamp", "plug", "ac", "shutter", "vac", "cam", "lock", "phone", "tv", "speaker", "vinyl", "bed", "siren", "heizk", "standk", "stehlampe", "tischlampe", "birne", "deckenl", "spots", "led", "wandl", "venti", "kaffee", "wama", "pc", "thermo", "kamaussen", "kaminnen"], SAMML = new Map(), kann = (a) => KANN.includes(a) || SAMML.has(a) || !!window.HCFilm?.hat(a);
  // Bildersammlung (sammlung.js): „f_<id>“ → eigenes Foto, das sich bewegt. adr macht aus dem Pfad eine Adresse mit Anmeldung, nur = die Liste ist vollständig
  function sammlung(l, adr, nur) { if (nur) for (const k of [...SAMML.keys()]) if (k !== "f_vorschau") SAMML.delete(k); for (const e of l || []) if (SAMML.get("f_" + e.id)?.v !== e.v) SAMML.set("f_" + e.id, { ...e, quelle: adr(`sammlungbild?id=${e.id}&v=${e.v}`) }); if (l?.length || nur) G?.sammlung([...SAMML.values()]); }
  function vorschau(e) { if (e) SAMML.set("f_vorschau", e); else SAMML.delete("f_vorschau"); G?.sammlung([...SAMML.values()]); }   // Bild, das gerade bearbeitet wird
  const wartet = [], takt = new Set();
  const bereit = import("./geraete3d.js").then((m) => { m.start(1024); G = m; m.sammlung([...SAMML.values()]); for (const [c, k, f] of wartet.splice(0)) if (c.isConnected || c.dataset.neu) G.attach(c, k, f); }).catch((e) => { tot = true; console.warn("3D nicht möglich: " + e.message); for (const w of wartet.splice(0)) ersatz(...w); });
  const ERS = { ac: "climate", lamp: "light", cam: "camera", vac: "vacuum", shutter: "cover", vinyl: "vinyl", lock: "lock", speaker: "speaker", plug: "switch", tv: "tv", bed: "switch", siren: "lock", phone: "speaker", kal: "generic" };
  function ersatz(c, k, f) { try { const s = f(), a = devArt(ERS[k] || "switch", { on: !!(s.on ?? s.locked), level: s.b ?? (s.p != null ? s.p / 100 : 1), mode: "cool" }); a.classList.add("ersatz"); c.replaceWith(a); } catch {} }
  const drei = (c, k, f) => { if (window.HCFilm?.hat(k)) return HCFilm.an(c, k, f); if (tot) return ersatz(c, k, f); if (G) G.attach(c, k, f); else { c.dataset.neu = "1"; wartet.push([c, k, f]); } };
  const los = (r) => { G?.detachAll(r); window.HCFilm?.los(r); };
  // Ein Bild nach Wahl: 3D-Art („decke“, „lamp“ …) oder „foto“ (hochgeladen, auch GIF). stand() liefert das Gerät mit seinem Zustand
  const FARBEN = { rollo: "", rahmen: "", glas: "" };   // Farbe der Rollläden und Fensterrahmen (Seite „Räume und Bilder“)
  const stand3d = (d) => ({ on: d.on ?? (d.kind === "lock" ? !!d.locked : d.kind === "camera" ? d.ok : (d.pos ?? 0) > 0), b: d.level != null ? d.level / 100 : 1, k: d.kelvin || 3000, color: d.color || (d.kind === "climate" ? (MODI[d.mode] || MODI.cool)[2] : null), locked: d.locked ?? !d.on, p: d.pos ?? (d.on ? 100 : 0), pos: 0, vol: .6, speed: .5, dir: 0, label: "", alarm: false, temp: d.inside ?? NaN, ziel: d.target ?? NaN, aktiv: d.action ? !/idle|off/.test(d.action) : true, dim: !!d.dim, mode: d.on ? "away" : "off", farbe: FARBEN.rollo, rahmen: FARBEN.rahmen, glas: FARBEN.glas });
  // Schalter und Steckdosen, deren Name verrät, was daran hängt, bekommen gleich das passende Bild
  const LICHT = [[/stehlampe|stehleuchte|leselampe|bogenlampe|floor.?lamp/i, "stehlampe"], [/tischlampe|tischleuchte|nachttisch|schreibtischl|table.?lamp|\bgo\b/i, "tischlampe"], [/wandl(ampe|euchte|icht)|wall.?l(amp|ight)/i, "wandl"], [/\bled|lichterkette|lightstrip|led-?(band|streifen|strip)|\bstrip\b/i, "led"], [/spots?\b|strahler/i, "spots"]];   // Lampen, deren Name sagt, wie sie aussehen
  const NAME = [[/heizdecke|w[äa]rmedecke|heizmatte/i, "decke"], [/ventilator|\bfan\b/i, "venti"], [/kaffee|espresso/i, "kaffee"], [/waschmasch|trockner/i, "wama"], [/heizung|heizk[öo]rper|radiator|heizl[üu]fter/i, "heizk"], [/computer|monitor|\bpc\b|\bmac\b/i, "pc"], [/stehlampe|leselampe/i, "stehlampe"], [/fernseher|\btv\b/i, "tv"], [/\bled\b|lichterkette/i, "led"]];
  const autoArt = (d) => { if (d.kind === "climate") return d.modes?.length && !d.modes.some((m) => /cool|dry|fan/.test(m.id)) && kann("heizk") ? "heizk" : ""; const n = d.name + " " + d.id.replace(/[._]/g, " "); if (d.kind === "light") return LICHT.find(([r]) => r.test(n))?.[1] || ""; return ["switch", "fan"].includes(d.kind) && !/steckdose|stecker/i.test(n) ? NAME.find(([r, a]) => kann(a) && r.test(n))?.[1] || "" : ""; };
  // Bewegungsstärke an die Bilder in r geben. Eigene GIFs kennen nur an und aus: bei 0 steht ihr erstes Bild
  function bewegSetz(r, v) {
    for (const c of $$("canvas", r)) if (c.dataset.mv !== String(v)) c.dataset.mv = v;
    for (const e of $$("img.eigenbild", r)) {
      if (e.classList.contains("glasbild")) { e.style.setProperty("--mv", (v / 50).toFixed(2)); continue; }
      if (+v) { if (e.dataset.echt) { e.src = e.dataset.echt; delete e.dataset.echt; } continue; } if (e.dataset.echt) continue;
      if (!e.complete || !e.naturalWidth) { e.addEventListener("load", () => bewegSetz(r, v), { once: true }); continue; }
      const c = document.createElement("canvas"); c.width = e.naturalWidth; c.height = e.naturalHeight; c.getContext("2d").drawImage(e, 0, 0); e.dataset.echt = e.src; e.src = c.toDataURL();
    }
  }
  function bildEl(art, d, stand) {
    if (art === "foto") { if (!d.image) return null; const e = document.createElement("img"); e.className = "eigenbild"; e.alt = ""; e.draggable = false; e.src = "images/" + encodeURIComponent(d.image) + "?v=" + (d.imageV || 1); return { el: e, start() {} }; }
    if (/^g_/.test(art)) { const e = document.createElement("img"); e.className = "eigenbild glasbild"; e.alt = ""; e.draggable = false; e.src = `glas/${art.slice(2).replace(/_/g, "-")}.webp`; const f = () => { if (e.isConnected) e.dataset.lebt = "1"; else if (e.dataset.lebt) return takt.delete(f); const an = !!stand3d(stand()).on; if (e._an !== an) e.classList.toggle("an", (e._an = an)); }; return { el: e, start: () => takt.add(f) }; }
    if (!kann(art)) return null;
    if (tot && SAMML.has(art)) { const e = document.createElement("img"); e.className = "eigenbild"; e.alt = ""; e.src = SAMML.get(art).quelle; return { el: e, start() {} }; }   // ohne 3D: das Foto selbst
    const c = document.createElement("canvas"); c.setAttribute("aria-hidden", "true"); c.dataset.fit = FIT[art] || Math.min(1.6, Math.max(.7, SAMML.get(art)?.verh || 1)); return { el: c, start: () => drei(c, art, () => stand3d(stand())) };
  }
  let laeuft = false; const ruhig = matchMedia("(prefers-reduced-motion:reduce)").matches;
  // Schwache Tablets: kommen über 4 Sekunden weniger als 22 Bilder pro Sekunde an, wird das Glas ohne Weichzeichner gemalt („sparsam“)
  let sparsam = false; try { sparsam = localStorage.getItem("hc_sparsam") === "1"; } catch {} if (sparsam) document.documentElement.classList.add("sparsam");
  let mT = 0, mN = 0, vor = 0; const messen = (t) => { if (sparsam) return; if (vor && t - vor < 400) { mT += t - vor; mN++; } vor = t; if (mT < 4000) return; if (mN / mT * 1000 < 22 && !document.hidden) { if (++messen.lahm >= 2) { sparsam = true; document.documentElement.classList.add("sparsam"); try { localStorage.setItem("hc_sparsam", "1"); } catch {} } } else messen.lahm = 0; mT = mN = 0; }; messen.lahm = 0;
  function schleife() { if (laeuft) return; laeuft = true; const f = (t) => { requestAnimationFrame(f); if (document.hidden) { vor = 0; return; } messen(t); G?.frame(); takt.forEach((x) => x()); regenBild(); }; requestAnimationFrame(f); }

  // ---------- Wetter hinter dem Glas ----------
  let rg = null, rx = null, TR = [], art = "", tv = 0, rn = 0;
  function regen(cond) {
    const a = ruhig ? "" : /snow/.test(cond) ? "schnee" : /pouring|lightning/.test(cond) ? "stark" : /rain/.test(cond) ? "regen" : ""; if (a === art) return; art = a;
    rg = document.getElementById("regen"); if (!rg) return; rx = rg.getContext("2d"); rg.width = innerWidth; rg.height = innerHeight; rx.clearRect(0, 0, rg.width, rg.height);
    TR = a ? Array.from({ length: Math.min(160, Math.round(innerWidth * innerHeight / (a === "stark" ? 6500 : 9500))) }, () => ({ x: Math.random() * innerWidth * 1.1, y: Math.random() * innerHeight, z: .35 + Math.random() * .65 })) : [];
  }
  addEventListener("resize", () => { const a = art; art = ""; if (a) regen({ schnee: "snow", stark: "pouring", regen: "rain" }[a]); });
  function regenBild() {
    if (!TR.length || rn++ & 1) return; const t = performance.now(), dt = Math.min(.06, (t - tv) / 1000); tv = t; rx.clearRect(0, 0, rg.width, rg.height); const S = art === "schnee"; if (!S) { rx.lineCap = "round"; }
    for (const d of TR) {
      d.y += d.z * dt * (S ? 70 : 980); d.x -= S ? Math.sin(t / 900 + d.z * 40) * .5 : d.z * dt * 90; if (d.y > rg.height + 20) { d.y = -30; d.x = Math.random() * rg.width * 1.1; }
      if (S) { rx.fillStyle = `rgba(255,255,255,${.2 + d.z * .5})`; rx.beginPath(); rx.arc(d.x, d.y, 1 + d.z * 2.4, 0, 7); rx.fill(); }
      else { rx.strokeStyle = `rgba(205,226,255,${.1 + d.z * .3})`; rx.lineWidth = d.z * 1.5; rx.beginPath(); rx.moveTo(d.x, d.y); rx.lineTo(d.x - 2.4 * d.z, d.y + 27 * d.z); rx.stroke(); }
    }
  }

  // ---------- Bausteine ----------
  const schalter = (t) => `<button class="sw" role="switch" aria-checked="false" aria-label="${esc(t)}"></button>`;
  const akku = (p) => (p == null ? "" : `<span class="akku${p <= 20 ? " leer" : ""}"><span>${[1, 2, 3, 4, 5].map((i) => `<em class="${p >= i * 20 - 12 ? "v" : ""}"></em>`).join("")}</span>${Math.round(p)} %</span>`);
  // Kamerabild holen. Fällt die Kamera kurz aus, schickt der Server das letzte gute Bild und in „x-bild-alter“ dessen Alter in Sekunden.
  // b = Fläche für das Bild, darin .rec („Live“ oder die Uhrzeit des letzten Bildes). → Alter in Sekunden, null = noch gar kein Bild
  const uhr = (t, s) => new Date(t).toLocaleTimeString("de-DE", { hour: "2-digit", minute: "2-digit", ...(s ? { second: "2-digit" } : {}) });
  async function kamHol(b, url) {
    if (b.holt) return b.stand; b.holt = true;
    try {
      const r = await fetch(url, { cache: "no-store" }); if (!r.ok) throw new Error(r.status); const alter = +r.headers.get("x-bild-alter") || 0, u = URL.createObjectURL(await r.blob()), im = new Image(); im.src = u; await im.decode();
      const alt = b.bildUrl; b.style.backgroundImage = `url("${u}")`; b.bildUrl = u; b.vom = Date.now() - alter * 1000; if (alt) setTimeout(() => URL.revokeObjectURL(alt), 1500);
    } catch { /* das letzte Bild bleibt stehen, unten steht dann seine Uhrzeit */ } finally { b.holt = false; }
    b.stand = b.vom ? Math.round((Date.now() - b.vom) / 1000) : null; b.classList.toggle("ohne", b.stand == null); const rec = $(".rec", b), steht = b.stand != null && b.stand > 20; rec.hidden = b.stand == null; rec.classList.toggle("alt", steht); const t = steht ? uhr(b.vom) : "Live"; if (rec.dataset.t !== t) { rec.dataset.t = t; rec.textContent = t; }
    return b.stand;
  }
  const kamWeg = (r) => $$(".bild", r).forEach((b) => { if (b.bildUrl) URL.revokeObjectURL(b.bildUrl); });

  function karte(kl, html, art, st, fit = 1) { const c = el(`<article class="k g ${kl}"><div class="licht"></div><div class="streif"></div>${art ? `<canvas data-fit="${fit}" aria-hidden="true"></canvas>` : ""}${html}</article>`); $(".titel b", c)?.setAttribute("lang", "de"); if (art) drei($("canvas", c), art, st); return c; }   // lang: Gerätenamen richtig trennen
  const schein = (c, farbe, an, streif = 0) => { c.style.setProperty("--lc", farbe); c.style.setProperty("--lo", an); c.style.setProperty("--so", streif); };
  const setSw = (c, on, can = true) => { const s = $(".sw", c); if (!s) return; s.classList.toggle("on", !!on); s.setAttribute("aria-checked", !!on); s.disabled = !can; };
  const icons = [[/treppe|stiege/i, "treppe"], [/umkleid|ankleid|garderobe/i, "kleid"], [/wasch|trocken/i, "wama"], [/werkz|werkst|material|technik/i, "werk"], [/mobil|handy/i, "handy"], [/^haus\b/i, "house"], [/garten|wiese/i, "baum"], [/wohn|living/i, "sofa"], [/k[üu]che|kitchen/i, "topf"], [/kind.*bad|bad.*kind|bad|dusch|\bwc\b|toilet/i, "wanne"], [/schlaf|eltern|bed/i, "bed"], [/b[üu]ro|arbeit|office/i, "tisch"], [/flur|diele|eingang|treppe|hall/i, "tuer"], [/hobby|fitness|sport/i, "hantel"], [/kind|spiel|zimmer/i, "spiel"], [/garten|terras|balkon|au[ßs]en|hof/i, "leaf"], [/garage|auto|carport/i, "car"], [/wasch|trocken/i, "drop"], [/keller|lager|abstell|kammer|vorrat/i, "kiste"], [/ess/i, "food"]];
  const raumIcon = (n, eigen) => (eigen && GLYPH_PATHS[eigen] ? eigen : null) || icons.find(([r]) => r.test(n))?.[1] || "cube";
  // Punkte-Regler: tippen oder ziehen. f(wert, fertig) – fertig = Finger losgelassen. Der Knopf steht immer genau auf dem Wert (0–100), die Punkte sind nur die Spur.
  function regler(d, wert, f, { farbe, n = 12, start } = {}) {
    if (farbe) d.style.setProperty("--c", farbe); d.innerHTML = "<i></i>".repeat(n) + `<s class="knopf"></s>`; let zieht = false, w = 0; const RAND = 8;   // halber Knopf: so liegt 0 ganz links und 100 ganz rechts
    const P = $$("i", d), mal = (v) => { w = v; const p = Math.min(1, Math.max(0, v / 100)); d.style.setProperty("--p", p); P.forEach((x, i) => (x.className = v > 0 && i / (n - 1) <= p + .004 ? "on" : "")); d.classList.toggle("leer", v <= 0); d.setAttribute("aria-valuenow", v); };
    d.setAttribute("aria-valuemin", 0); d.setAttribute("aria-valuemax", 100);
    const geh = (e, z) => { const r = d.getBoundingClientRect(), v = Math.round(100 * Math.min(1, Math.max(0, (e.clientX - r.left - RAND) / (r.width - 2 * RAND)))); d.classList.toggle("zieht", !z); if (v !== w || z) { mal(v); f(v, z); } };
    let id = null, x0 = 0, y0 = 0;
    d.addEventListener("pointerdown", (e) => { if (e.button > 0 || d.classList.contains("fest")) return; e.stopPropagation(); id = e.pointerId; x0 = e.clientX; y0 = e.clientY; start?.(); if (e.pointerType !== "touch") { zieht = true; d.setPointerCapture(id); geh(e); } });
    d.addEventListener("pointermove", (e) => { if (e.pointerId !== id) return; if (!zieht && Math.abs(e.clientX - x0) > 5 && Math.abs(e.clientX - x0) > Math.abs(e.clientY - y0)) { zieht = true; d.setPointerCapture(id); } if (zieht) geh(e); });
    d.addEventListener("pointerup", (e) => { if (e.pointerId !== id) return; id = null; geh(e, true); zieht = false; });
    d.addEventListener("pointercancel", () => { id = null; d.classList.remove("zieht"); if (zieht) f(w, true); zieht = false; });
    d.addEventListener("keydown", (e) => { const s = { ArrowRight: 5, ArrowUp: 5, ArrowLeft: -5, ArrowDown: -5 }[e.key]; if (!s || d.classList.contains("fest")) return; e.preventDefault(); start?.(); const v = Math.max(0, Math.min(100, w + s)); mal(v); f(v, true); });
    mal(wert); return { set: (v) => { if (!zieht && id == null) mal(v); }, get zieht() { return zieht || id != null; } };
  }
  const zeit = (s) => { s = Math.max(0, Math.round(s || 0)); return Math.floor(s / 60) + ":" + String(s % 60).padStart(2, "0"); };

  // ---------- Fenster über der Seite (Auswahl, Erklärung) ----------
  let offen = null;
  function blatt(titel, unter, inhalt, zu) {
    schliess(); const w = el(`<div class="lkblatt hc2"><div class="lkfenster" role="dialog" aria-label="${esc(titel)}"><div class="bkopf"><div><b>${esc(titel)}</b><small>${esc(unter)}</small></div><button class="rnd lkzu" aria-label="Schließen">${ic("x")}</button></div><div class="lkinhalt">${inhalt}</div></div></div>`);
    document.body.append(w); offen = { w, zu }; w.onclick = (e) => { if (e.target === w) schliess(); }; $(".lkzu", w).onclick = schliess; return w;
  }
  function schliess() { if (!offen) return; los(offen.w); offen.w.remove(); const z = offen.zu; offen = null; z?.(); }
  addEventListener("keydown", (e) => { if (e.key === "Escape" && offen) schliess(); });
  // Namen der Karten, die kein einzelnes Gerät sind, und Symbole je Geräteart (Auswahl für die Startseite)
  const FESTE = { musik: ["Musik", "music"], stimmung: ["Lichtstimmung", "bulb"], szenen: ["Szenen", "zap"], kalender: ["Kalender", "kalender"], "u:guard": ["Home Guard", "shield"], "u:leute": ["Personen", "users"], "u:auto": ["Automationen", "zap"], "u:haus": ["Haus", "house"], "u:heute": ["Heute", "sun"], "u:sagen": ["Durchsage", "megaphone"], "u:app": ["App verbinden", "phone"] };
  const GERAET = { light: "bulb", climate: "thermo", cover: "window", camera: "camera", lock: "lock", vacuum: "fan", tv: "film", motor: "bed", switch: "plug", fan: "fan" };

  // ==================== Startbildschirm ====================
  function mount(o) {
    const P = { calendar: "calendar", home: "home", control: "control", climate: "climate", music: "music", wx: "wx", lights: "lights", mode: "lights/mode", view: "view", ...o.paths };
    const S = { d: null, mu: null, wx: null, li: null, raum: o.room || "", karten: new Map(), halt: new Map(), libs: null, libAt: 0, muHalt: 0, sig: "", offen: null, klima: (() => { try { return localStorage.getItem("hc_klima") || ""; } catch { return ""; } })() };
    const root = o.root; root.classList.add("hc2");
    root.innerHTML = `<header class="kopf"><div class="kuhr"><div class="uhr"></div><div class="datum"></div></div><button class="kwetter" hidden aria-label="Wetter öffnen"></button><div class="kstatus"></div></header>
      <div class="kraum"><div class="raeume" role="tablist" aria-label="Räume"></div><button class="schub l" aria-label="Räume nach links" tabindex="-1">${ic("auf")}</button><button class="schub r" aria-label="Räume nach rechts" tabindex="-1">${ic("auf")}</button><div class="punkte" aria-hidden="true"></div></div><div class="karten"></div>`;
    const K = $(".karten", root), R = $(".raeume", root); dragBand(R, "raeume"); for (const [k, v] of [["l", -1], ["r", 1]]) $(".schub." + k, root).onclick = () => R.scrollBy({ left: v * R.clientWidth * .7, behavior: "smooth" });
    const sagFehler = (e) => (o.fehler ? o.fehler(e.message) : alert(e.message));
    const halt = (id, ms = 4500) => S.halt.set(id, Date.now() + ms), haelt = (id) => (S.halt.get(id) || 0) > Date.now();
    let bald = 0; const gleich = (ms = 900) => { clearTimeout(bald); bald = setTimeout(laden, ms); };
    async function tu(d, service, extra = {}) { halt(d.id); try { await o.post(P.control, { entity_id: d.id, service, ...extra }); } catch (e) { S.halt.delete(d.id); sagFehler(e); laden(); return; } gleich(); }
    async function klimaTu(d, action, value) { halt(d.id, 6000); try { await o.post(P.climate, { entity_id: d.id, action, value }); } catch (e) { S.halt.delete(d.id); sagFehler(e); laden(); return; } gleich(1500); }
    // Beim Ziehen nicht jeden Punkt senden: höchstens alle 250 ms und einmal zum Schluss
    const drossel = (f, ms = 250) => { let t = 0, z = 0; return (v, fertig) => { clearTimeout(t); const r = ms - (Date.now() - z); if (fertig || r <= 0) { z = Date.now(); f(v); } else t = setTimeout(() => { z = Date.now(); f(v); }, r); }; };

    // ---------- Kopf ----------
    let uhrT = "";
    function kopf() {
      const n = new Date(), t = n.toLocaleTimeString("de-DE", { hour: "2-digit", minute: "2-digit" }); if (t !== uhrT) { uhrT = t; $(".uhr", root).textContent = t; $(".datum", root).textContent = n.toLocaleDateString(lang(), { weekday: "long", day: "numeric", month: "long" }); }
      const h = S.wx?.places?.find((p) => p.home) || S.wx?.places?.[0], w = $(".kwetter", root);
      if (h?.now) {
        const c = h.now, k = [c.t, c.c, c.feel, c.ws].join(); w.hidden = false;
        if (w.dataset.k !== k) { w.dataset.k = k; w.innerHTML = `<span class="grad">${Math.round(c.t)}<sup>°</sup></span><div><b>${wxIcon(c.c, c.night, 34)}<span>${c.night && c.c <= 1 ? "Klar" : esc(S.wx.texts[c.c])}</span></b><small><span>Gefühlt</span> ${c.feel}° · <span>Wind</span> ${c.ws} km/h</small></div><p>${wxTip(h)}</p>`; }
        regen(["", "", "", "", "rain", "rain", "snow", "pouring", "lightning", "", ""][c.c]);
      }
      const d = S.d, st = $(".kstatus", root); if (!d) return; const locks = d.devices.filter((x) => x.kind === "lock"), offen = locks.filter((x) => !x.locked && x.ok), lampen = d.devices.filter((x) => x.kind === "light" && x.on).length, M = { off: "Guard aus", away: "Guard an", night: "Guard Nacht", vacation: "Guard Urlaub" };
      const k = JSON.stringify([offen.length, locks.length, lampen, d.guard.mode, d.people]); if (st.dataset.k === k) return; st.dataset.k = k;
      st.innerHTML = `<div class="pillen">${locks.length ? `<button class="pille g${offen.length ? " rot" : ""}" data-w="lock">${ic(offen.length ? "unlock" : "lock")}<span>${offen.length ? (locks.length > 1 ? "Tür offen" : "Haustür offen") : locks.length > 1 ? "Türen zu" : "Haustür zu"}</span></button>` : ""}<button class="pille g" data-w="guard">${ic("schild")}<span>${M[d.guard.mode] || "Guard an"}</span></button>${lampen ? `<button class="pille g" data-w="licht">${ic("bulb")}<span>${lampen}</span><span>an</span></button>` : ""}</div>
        <span class="leute${d.people.length > 4 ? " viele" : ""}" role="button" tabindex="0" aria-label="Personen">${d.people.map((p, n) => [p, n % 6]).map(([p, i]) => `<i class="${p.home ? "" : "weg"}" style="--p1:${["#ffb066", "#5fe9d0", "#f08fa8", "#8fb4ff", "#d6b2ff", "#b5e08a"][i]};--p2:${["#c2551f", "#13806e", "#99364f", "#37539c", "#6b429c", "#4b7a2a"][i]}" title="${esc(p.name)}">${p.avatar ? `<img src="${esc(o.art(p.avatar))}" alt="">` : esc((p.name || "?").slice(0, 1))}</i>`).join("")}</span>`;
      for (const b of $$("[data-w]", st)) b.onclick = () => ({ guard: o.onGuard, licht: o.onLight, lock: () => { const l = locks[0]; if (l?.room) geh(l.room); } })[b.dataset.w]?.(); const lt = dragBand($(".leute", st)); lt.onclick = () => o.onPeople?.();
    }
    $(".kwetter", root).onclick = () => o.onWeather?.(); if (o.onCalendar) for (const q of [".uhr", ".datum"]) { $(q, root).style.cursor = "pointer"; $(q, root).onclick = () => o.onCalendar(); }

    // ---------- Räume ----------
    function leiste() {
      const L = [["", "Zuhause", raumIcon("Haus", S.d?.home?.icon)], ...(S.d?.rooms || []).map((r) => [r.name, r.name, raumIcon(r.name, r.icon), r])], k = JSON.stringify([L, S.raum]); if (R.dataset.k === k) return; const neu = R.dataset.r !== S.raum; R.dataset.k = k; R.dataset.r = S.raum;
      R.innerHTML = L.map(([id, n, i, r]) => `<button class="raum g${id === S.raum ? " on" : ""}${r?.empty ? " leer" : ""}" role="tab" aria-selected="${id === S.raum}" data-r="${esc(id)}">${ic(i)}<span>${esc(n)}</span>${r?.on ? `<em aria-label="etwas an"></em>` : ""}</button>`).join("");
      $(".punkte", root).innerHTML = L.map(([id]) => `<i class="${id === S.raum ? "on" : ""}"></i>`).join("");
      $$(".raum", R).forEach((b) => (b.onclick = () => geh(b.dataset.r)));
      const a = $(".raum.on", R); if (neu && a) R.scrollTo({ left: a.offsetLeft - R.clientWidth / 2 + a.offsetWidth / 2, behavior: "smooth" });
    }
    function geh(r) { window.HCOrdnen?.stopp(); S.raum = r; S.sig = ""; o.onRoom?.(r); hinten(); leiste(); karten(); if (root.getBoundingClientRect().top < -80) root.scrollIntoView({ block: "start" }); }

    // Hintergrund: der des Raums, sonst der von „Zuhause“, sonst eigenes Foto oder das gezeichnete Zimmer
    function hinten() {
      document.documentElement.dataset.leute = S.d?.bilder || "farbe";
      if (window.HCBg && S.d?.tone && !HCBg.zieht) HCBg.farbe(S.d.tone);
      if (!window.HCBg || !S.d) return; const r = S.raum && o.aktiv?.() !== false && S.d.rooms.find((x) => x.name === S.raum), l = r?.bg ? r : S.d.home || {}, n = r?.bg ? S.raum : "";   // auf anderen Seiten gilt „Zuhause“
      HCBg.zeig(l.bg || "", l.bg === "foto" && l.photo ? o.art("backdrop?room=" + encodeURIComponent(n) + "&v=" + l.photo) : !l.bg && S.d.backdrop ? o.art("backdrop?v=" + S.d.backdrop) : "", (r || l).fade);
    }

    // ---------- Welche Karten? ----------
    const FAHRT = new Map();   // Rollläden, die gerade unterwegs sind: { p Ziel, von, neu, seit, bis }
    const GR = { climate: 0, light: 1, cover: 2, camera: 3, lock: 4, vacuum: 6, tv: 7, motor: 8, switch: 9, fan: 9 };
    const bewegt = (k) => String(S.d?.motion?.[k] ?? S.d?.motion?.["*"] ?? 50);   // Bewegungsstärke je Gerät
    const kurzKey = (k) => (k.startsWith("u:") ? k.split(":").slice(0, 2).join(":") : k);
    // Mehrere Klimageräte liegen auf der Startseite zusammen in einer Karte (ids = alle darin). Welches sie zeigt, wählt man oben in der Karte.
    function klimaEins(L) {
      const l = L.filter((x) => x.d.kind === "climate"); if (l.length < 2) return L; const w = l.find((x) => x.d.id === S.klima) || l.find((x) => x.d.on) || l[0]; S.klima ||= w.d.id;
      return L.flatMap((x) => (x === l[0] ? [{ ...w, key: x.key, ids: l.map((y) => y.key) }] : l.includes(x) ? [] : [x]));
    }
    function auswahl() {
      const all = (S.d?.devices || []).filter((d) => BAU[d.kind] && d.ok), L = [];
      const wahl = S.probe || S.d?.start; if (!S.raum && wahl) {   // selbst ausgesucht (Einstellungen → Startseite)
        const U = o.unten?.() || [], box = musikBox(), sz = (S.d.scenes || []).filter((x) => x.art === "ha" || !o.unten), F = { musik: box && { key: "musik", bau: BAU.musik, d: box }, stimmung: S.li?.modes?.length && { key: "stimmung", bau: BAU.stimmung, d: {} }, szenen: sz.length && { key: "szenen", bau: BAU.szenen, d: sz }, kalender: (S.kal?.calendars.length || o.unten) && window.HCKal && { key: "kalender", bau: BAU.kalender, d: {} } };
        return klimaEins(wahl.map((k) => { if (k in F) return F[k]; if (k.startsWith("u:")) { const u = U.find((x) => kurzKey(x.key) === k); return u && { key: u.key, bau: u.bau, d: {} }; } const d = all.find((x) => x.id === k); return d && { key: k, bau: BAU[d.kind], d }; }).filter(Boolean));
      }
      if (S.raum) { L.push(...all.filter((d) => d.room === S.raum).sort((a, b) => GR[a.kind] - GR[b.kind] || a.name.localeCompare(b.name, "de"))); }
      else {   // „Zuhause“: von jeder Art das Wichtigste, Laufendes zuerst
        const nimm = (k, n, f = () => true) => L.push(...all.filter((d) => d.kind === k && f(d)).sort((a, b) => !!b.on - !!a.on || a.name.localeCompare(b.name, "de")).slice(0, n));
        const steuerbar = all.some((d) => d.kind === "climate" && d.can); nimm("climate", 99, (d) => d.can || !steuerbar); L.sort((a, b) => a.name.localeCompare(b.name, "de")); nimm("light", 3); nimm("cover", 1); nimm("camera", 1); nimm("lock", 2); nimm("vacuum", 1); nimm("tv", 1, (d) => d.on); nimm("switch", 2, (d) => d.on); nimm("motor", 1, () => L.filter((d) => d.kind !== "climate").length < 4);
      }
      const box = musikBox(), einzeln = L.map((d) => ({ key: d.id, bau: BAU[d.kind], d })), out = S.raum ? einzeln : klimaEins(einzeln), sz = S.raum ? (S.d.scenes || []).filter((x) => x.room === S.raum) : (S.d.scenes || []).filter((x) => x.art === "ha" || !o.unten); if (box) { const at = S.raum ? Math.min(out.length, 3) : Math.min(out.length, 4); out.splice(at, 0, { key: "musik", bau: BAU.musik, d: box }); }
      if (all.some((d) => d.kind === "light" && d.can && (!S.raum || d.room === S.raum)) && S.li?.modes?.length) out.push({ key: "stimmung", bau: BAU.stimmung, d: {} });
      if (S.raum ? sz.length || (o.onScene && out.length) : sz.length) out.splice(S.raum ? Math.min(out.length, 1) : out.length, 0, { key: "szenen", bau: BAU.szenen, d: sz });
      if (S.raum) return raumWahl(out, all);
      if (!S.raum && S.kal?.calendars.length && window.HCKal) out.splice(Math.min(out.length, 3), 0, { key: "kalender", bau: BAU.kalender, d: {} });
      if (!S.raum && o.unten) out.push(...o.unten().map((u) => ({ key: u.key, bau: u.bau, d: {} })));
      return out;
    }
    // Raum: selbst ausgesuchte Karten zuerst, in ihrer Reihenfolge. Neue Geräte des Raums kommen von selbst dazu, abgewählte bleiben weg.
    function raumWahl(auto, all) {
      const r = !S.nurAuto && S.d.rooms.find((x) => x.name === S.raum); if (!r?.karten) return auto; const da = new Map(auto.map((x) => [kurzKey(x.key), x]));
      const eigen = r.karten.map((k) => { if (da.has(k)) return da.get(k); if (k === "kalender") return S.kal?.calendars.length && window.HCKal ? { key: "kalender", bau: BAU.kalender, d: {} } : null; const d = all.find((x) => x.id === k); return d && { key: k, bau: BAU[d.kind], d }; }).filter(Boolean);
      return [...eigen, ...auto.filter((x) => !r.karten.includes(kurzKey(x.key)) && !r.weg.includes(kurzKey(x.key)))];
    }
    const sigVon = (L) => S.raum + "|" + L.map((x) => x.key + (x.d.art || "") + (x.ids ? x.d.id + x.ids.join("+") : "")).join();
    const neueKarte = (x) => { const k = x.bau(x.d, x); if (x.d.kind) eigenBild(k, x.d); k.art = x.d.art; k.raum = S.raum; k.wer = x.d.id; k.ids = x.ids; return k; };
    // Anderes Klimagerät in der gemeinsamen Karte: nur diese eine Karte neu zeichnen
    function klimaWahl(id) {
      S.klima = id; try { localStorage.setItem("hc_klima", id); } catch { /* ohne Speicher gilt die Wahl bis zum Neuladen */ }
      const L = auswahl(), x = L.find((y) => y.ids?.includes(id)), alt = x && S.karten.get(x.key); if (!alt || alt.wer === id) return;
      const n = neueKarte(x); n.el.style.animation = "none"; los(alt.el); alt.weg?.(); alt.el.replaceWith(n.el); S.karten.set(x.key, n); bewegSetz(n.el, bewegt(id)); n.zeig(x.d); S.sig = sigVon(L); fuellen();
    }
    const karteVon = (id) => [...S.karten.values()].find((k) => k.wer === id);
    function karten() {
      if (!S.d) return; const L = auswahl(), sig = sigVon(L);
      if (sig !== S.sig && !(S.sig && window.HCOrdnen?.laeuft())) {   // während „Bewegen“ bleibt die Anordnung stehen
        S.sig = sig; const alt = S.karten; S.karten = new Map(); let i = 0;
        for (const x of L) { let k = alt.get(x.key); if (k && k.raum === S.raum && k.art === x.d.art && k.wer === x.d.id && String(k.ids) === String(x.ids)) alt.delete(x.key); else { k = neueKarte(x); k.el.style.animationDelay = i * 45 + "ms"; } S.karten.set(x.key, k); i++; }
        for (const k of alt.values()) { los(k.el); k.weg?.(); k.el.remove(); }
        K.replaceChildren(...[...S.karten.values()].map((k) => k.el)); for (const x of L) if (!haelt(x.d.id || x.key)) S.karten.get(x.key)?.zeig(x.d);
        fuellen();
        $(".kwahlz", root)?.remove(); const frei = !S.raum && L.length && S.d.anzeige?.ich;
        if (frei || o.onCards) { const z = el(`<div class="kwahlz">${frei ? `<button class="kwahl g" data-bew>${ic("hoch")}<span>Karten bewegen</span></button>` : ""}${o.onCards ? `<button class="kwahl g" data-wahl>${ic("gear")}<span>Karten auswählen / ändern</span></button>` : ""}</div>`), b = $("[data-bew]", z), w = $("[data-wahl]", z); if (b) b.onclick = kartenBewegen; if (w) w.onclick = () => o.onCards(S.raum); K.before(z); }
        if (!L.length) K.append(el(`<article class="k g leerk">${S.raum && o.admin ? `<b>In diesem Raum ist noch kein Gerät.</b><small>Tippe auf „Geräte wählen“ und suche aus, was in diesem Raum stehen soll.</small><div class="chips"><button class="chip on" data-geraete>Geräte wählen</button><button class="chip" data-raeume>Räume einrichten</button></div>` : `<b>Hier ist noch nichts freigegeben.</b><small>Geräte wählst du unter „Mehr → Geräte“ aus. Was jede Person sieht, stellst du unter „Personen“ ein.</small>`}</article>`)); $$("[data-geraete]", K).forEach((b) => (b.onclick = () => (S.raum && o.onCards ? o.onCards(S.raum) : o.onDevices?.()))); $$("[data-raeume]", K).forEach((b) => (b.onclick = () => o.onLooks?.()));
      }
      for (const x of L) { const k = S.karten.get(x.key), m = bewegt(x.d.id || kurzKey(x.key)); if (!k) continue; bewegSetz(k.el, m); if (x.key === "musik" ? Date.now() > S.muHalt : !haelt(x.d.id || x.key)) k.zeig(x.d); if (k.el.classList.contains("mass")) HCMasse.passe(k.el); }
    }
    // Karten verschieben, größer oder kleiner ziehen, entfernen, dazunehmen und wieder festsetzen: für dieses Gerät oder (Admin) als Vorgabe für alle
    const els = () => [...K.children].filter((c) => !c.classList.contains("leerk")), keyVon = (e) => { for (const [k, v] of S.karten) if (v.el === e) return kurzKey(k); }, idsVon = (e) => { for (const v of S.karten.values()) if (v.el === e && v.ids) return v.ids; return [keyVon(e)].filter(Boolean); };
    const setz = async (fuer, start, mass) => { await o.post(P.view, { fuer, start, mass }); S.probe = S.mass = null; const n = await o.get(P.home); S.d = { ...S.d, start: n.start, mass: n.mass, anzeige: n.anzeige }; S.sig = ""; karten(); };
    function kartenBewegen() {
      const jetzt = () => els().flatMap(idsVon), bau = (l) => { S.probe = l; S.sig = ""; karten(); };
      S.mass = { ...S.d.mass }; bau(jetzt()); HCOrdnen.an({ raster: K, karten: els, packen: fuellen, anzeige: S.d.anzeige, hinweis: "Karten ziehen zum Verschieben, am Rand ziehen für die Größe",
        groesse: {
          start: (c) => ({ w: massVon(keyVon(c))?.w || normal(c), h: c.offsetHeight, b: c.offsetWidth, col: (K.clientWidth + luft()) / 12 }),
          zieh: (c, s, k, dx, dy) => { const b = s.b + (k.includes("r") ? dx : k === "l" ? -dx : 0); setzMass(keyVon(c), k === "u" ? s.w : (b + luft()) / s.col, s.h + (k.includes("u") ? dy : 0)); },
          taste: (c, dw, dh) => setzMass(keyVon(c), (massVon(keyVon(c))?.w || normal(c)) + dw, c.offsetHeight + dh * 16),
        },
        weg: (k) => { const raus = idsVon(k), l = jetzt().filter((x) => !raus.includes(x)); if (!l.length) return; bau(l); HCOrdnen.neu(); },
        dazu: () => {
          const da = new Set(jetzt()), kann = { kalender: !!window.HCKal && (!!S.kal?.calendars.length || !!o.unten), musik: !!musikBox(), stimmung: !!S.li?.modes?.length, szenen: !!(S.d.scenes || []).filter((x) => x.art === "ha" || !o.unten).length }; let q = "";
          const alle = [...Object.keys(FESTE).filter((k) => (k.startsWith("u:") ? !!o.unten : kann[k])).map((k) => [k, FESTE[k][0], "", FESTE[k][1]]), ...S.d.devices.filter((d) => BAU[d.kind] && d.ok).map((d) => [d.id, d.name, d.room || "Ohne Raum", GERAET[d.kind] || "cube"])].filter(([k]) => !da.has(k));
          const w = blatt("Karte dazunehmen", "Tippe an, was auf die Startseite soll. Es steht dann ganz vorne.", `<input class="lksuche" type="search" placeholder="Karte oder Gerät suchen" aria-label="Karte oder Gerät suchen"><div class="lkliste"></div>`), Z = $(".lkliste", w);
          const zeig = () => { const l = alle.filter((x) => (x[1] + " " + x[2]).toLowerCase().includes(q)); Z.innerHTML = l.map(([k, n, u, s]) => `<button class="lkz g" data-k="${esc(k)}"><i>${ic(s)}</i><div><b>${esc(n)}</b><small>${esc(u)}</small></div><em>${ic("plus")}</em></button>`).join("") || `<p class="lkleer">Nichts gefunden.</p>`; $$(".lkz", Z).forEach((b) => (b.onclick = () => { bau([b.dataset.k, ...jetzt()]); HCOrdnen.neu(); schliess(); els()[0]?.scrollIntoView({ block: "center", behavior: "smooth" }); })); };
          $(".lksuche", w).oninput = (e) => { q = e.target.value.toLowerCase(); zeig(); }; zeig();
        },
        fertig: (fuer) => { const da = new Set(jetzt()); return setz(fuer, [...da], Object.fromEntries(Object.entries(S.mass).filter(([k]) => da.has(k)))); }, zuruecksetzen: (fuer) => setz(fuer, null, null), zurueck: () => { S.probe = S.mass = null; S.sig = ""; karten(); } });
    }
    // Rechtsklick oder lange drücken: das Wichtigste für genau diese Karte, ohne erst „Karten bewegen“ zu suchen. Gilt für dieses Gerät.
    const startListe = () => { if (S.d.start) return [...S.d.start]; const r = S.raum; S.raum = ""; try { return auswahl().flatMap((x) => x.ids || [kurzKey(x.key)]); } finally { S.raum = r; } };
    function kartenMenue(c) {
      const ids = idsVon(c), da = startListe(), drauf = ids.some((k) => da.includes(k)); if (!ids.length || (S.raum && !ids[0].includes("."))) return;
      const zeile = (a, i, t, u) => `<button class="lkz g" data-a="${a}"><i>${ic(i)}</i><div><b>${t}</b><small>${u}</small></div></button>`, w = blatt($(".titel b", c)?.textContent || "Karte", "Was möchtest du mit dieser Karte machen?",
        `<div class="lkliste kmenue">${zeile("vorn", "vorn", drauf ? "Ganz nach vorne" : "Auf die Startseite", "Steht dann als erste Karte auf der Startseite.")}${S.raum ? "" : zeile("bew", "hoch", "Karten bewegen", "Alle Karten verschieben oder ihre Größe ändern.")}${drauf && da.length > ids.length ? zeile("weg", "x", "Von der Startseite nehmen", "Das Gerät selbst bleibt erhalten.") : ""}</div>`);
      const rest = da.filter((k) => !ids.includes(k)), tu = async (neu, text) => { schliess(); try { await setz("geraet", neu); if (S.raum) geh(""); root.scrollIntoView({ block: "start", behavior: "smooth" }); meldung(text, () => setz("geraet", da)); } catch (e) { sagFehler(e); } };
      const TUN = { vorn: () => tu([...ids, ...rest], "Steht jetzt ganz vorne."), weg: () => tu(rest, "Steht nicht mehr auf der Startseite."), bew: () => { schliess(); kartenBewegen(); } };
      $$("[data-a]", w).forEach((b) => (b.onclick = () => TUN[b.dataset.a]()));
    }
    function meldung(text, zurueck) {
      $$(".kmeld", document).forEach((x) => x.remove()); const m = el(`<div class="hc2 zleiste g kmeld" role="status"><span class="zinfo">${ic("check")}<span>${text}</span></span><button class="chip">Rückgängig</button></div>`), weg = setTimeout(() => m.remove(), 8000);
      $("button", m).onclick = async () => { clearTimeout(weg); m.remove(); try { await zurueck(); } catch (e) { sagFehler(e); } }; document.body.append(m);
    }
    {
      const karteAus = (e) => { const c = e.target.closest?.(".k"); return c && c.parentNode === K && !c.classList.contains("leerk") && S.d?.anzeige?.ich && !HCOrdnen.laeuft() && !e.target.closest("input,select,textarea") ? c : null; };
      let halt = 0, von = null, zu = 0; const lass = () => { clearTimeout(halt); von = null; }, auf = (c) => { lass(); if (offen) return; zu = Date.now(); kartenMenue(c); };
      K.addEventListener("contextmenu", (e) => { const c = karteAus(e); if (!c) return; e.preventDefault(); auf(c); });
      // iPhone und iPad kennen kein „contextmenu“: dort zählt langes Drücken neben den Knöpfen
      K.addEventListener("pointerdown", (e) => { lass(); const c = e.pointerType === "mouse" || e.target.closest("button,a,[role=slider],.reg,.dots,.band") ? null : karteAus(e); if (!c) return; von = { x: e.clientX, y: e.clientY }; halt = setTimeout(() => auf(c), 650); });
      K.addEventListener("pointermove", (e) => { if (von && Math.hypot(e.clientX - von.x, e.clientY - von.y) > 9) lass(); }); for (const n of ["pointerup", "pointercancel"]) K.addEventListener(n, lass);
      // Loslassen nach dem langen Drücken schaltet nichts
      addEventListener("click", (e) => { if (e.target.closest(".kmenue,.lkzu")) zu = 0; else if (Date.now() - zu < 900) { zu = 0; e.stopPropagation(); e.preventDefault(); } }, true);
    }
    // ---------- Größe der Karten: w = Breite in Zwölfteln, h = Höhe in Pixeln, f = Bildschirm, auf dem sie eingestellt wurde ----------
    const SPALTEN = { s: 1, m: 2, l: 3 }, schirm = () => (matchMedia("(max-width:700px)").matches ? "s" : matchMedia("(max-width:1120px)").matches ? "m" : "l"), luft = () => parseFloat(getComputedStyle(K).columnGap) || 16;
    const normal = (c) => (12 / SPALTEN[schirm()]) * (c.classList.contains("b2") && schirm() !== "s" ? 2 : 1);
    // Auf dem Handy eingestellt gilt nur dort, zwischen Tablet und großem Bildschirm wird umgerechnet
    function massVon(key) { const m = S.raum ? null : (S.mass || S.d?.mass || {})[key], f = schirm(); if (!m || m.f === f) return m || null; return f === "s" || m.f === "s" ? null : { w: Math.min(12, Math.max(2, Math.round(m.w * SPALTEN[m.f] / SPALTEN[f]))), h: m.h, f }; }
    function setzMass(key, w, h) { const f = schirm(), g = (v, a, b) => Math.min(b, Math.max(a, Math.round(v))); S.mass = { ...S.mass, [key]: { w: g(w, { s: 5, m: 3, l: 2 }[f], 12), h: g(h / 4, 28, 240) * 4, f } }; }
    // Mit eigenen Größen liegt ein feines Raster darunter (12 Spalten, Reihen von 4 px): So rücken kleine Karten lückenlos neben große
    const RO = new ResizeObserver(() => { if (K.classList.contains("frei")) requestAnimationFrame(fuellen); });
    function fuellen() {
      const k = [...S.karten].map(([key, v]) => [v.el, massVon(kurzKey(key))]).filter(([c]) => c.parentNode === K), frei = !S.raum && (!!S.mass || k.some(([, m]) => m)); K.classList.toggle("frei", frei);
      if (!frei) { for (const c of K.children) c.style.gridRow = ""; for (const [c] of k) HCMasse.frei(c); return auffuellen(); }
      for (const [c, m] of k) { c.style.gridColumn = "span " + (m ? m.w : normal(c)); if (!m) HCMasse.frei(c); RO.observe(c); } for (const [c, m] of k) if (m) HCMasse.passe(c, m.h);
      const g = luft(), hoch = k.map(([c]) => c.offsetHeight); k.forEach(([c], i) => (c.style.gridRow = "auto / span " + Math.ceil((hoch[i] + g) / 4)));
    }
    // Bleibt in der letzten Reihe Platz, wird die letzte Karte so breit, dass keine Lücke entsteht
    function auffuellen() {
      const l = [...K.children], z = l[l.length - 1]; if (!z) return; l.forEach((c) => (c.style.gridColumn = "")); const n = getComputedStyle(K).gridTemplateColumns.split(" ").length;
      const felder = l.reduce((a, c) => a + (c.classList.contains("h2") ? 2 : 1) * (n > 1 && c.classList.contains("b2") ? 2 : 1), 0), rest = (n - felder % n) % n; if (rest && n > 1 && l.length >= n && !z.classList.contains("b2") && !z.classList.contains("h2")) z.style.gridColumn = `span ${rest + 1}`;
    }
    addEventListener("resize", fuellen);
    const kurz = (d, wort) => (S.raum ? (d.name.replace(new RegExp("^" + S.raum.replace(/[.*+?^${}()|[\]\\]/g, "\\$&") + "\\s+", "i"), "") || wort) : d.name);
    const fest = (c, d) => c.classList.toggle("fest", !d.can);
    // Selbst gewähltes Bild (Seite „Räume und Bilder“): anderes 3D-Bild oder eigenes Foto/bewegtes GIF
    function eigenBild(k, d) { const cv = $("canvas", k.el), art = d.art || autoArt(d); if (!art || !cv) return k; const n = bildEl(art, d, () => S.d?.devices.find((x) => x.id === d.id) || d); if (!n) return k; los(k.el); cv.replaceWith(n.el); n.start(); return k; }

    // ---------- Karten ----------
    const BAU = {
      climate(d0, x0) {
        const ids = x0?.ids, G = () => (ids || []).map((id) => S.d.devices.find((y) => y.id === id)).filter(Boolean), wo = (g, l) => (g.room && l.filter((y) => y.room === g.room).length < 2 ? g.room : g.name);
        let d = d0; const c = karte("klima h2" + (ids ? " mehr" : ""), `<div class="titel"><div><b></b><small></small></div><button class="auf" aria-label="Alle Einstellungen">${ic("pfeil")}</button>${schalter("Klima an oder aus")}</div>${ids ? `<div class="kwer" role="group" aria-label="Klimagerät wählen">${G().map((g, i, l) => `<button class="chip${g.id === d0.id ? " on" : ""}" data-g="${esc(g.id)}" aria-pressed="${g.id === d0.id}"><i></i><span data-noi18n>${esc(wo(g, l))}</span></button>`).join("")}</div>` : ""}<div class="temp"><button class="rnd m" aria-label="kälter">${ic("minus")}</button><div><strong><span></span><sup>°C</sup></strong><small class="rt"></small></div><button class="rnd p" aria-label="wärmer">${ic("plus")}</button></div><div class="chips"></div>`, "ac", () => klimaBild(d), 1.42);
        const send = drossel((v) => klimaTu(d, "temp", v), 500), temp = (v) => { d.target = Math.max(d.min, Math.min(d.max, Math.round(v / d.step) * d.step)); zeig(d); halt(d.id, 6000); send(d.target); S.offen?.(); };
        $(".chips", c).innerHTML = d.modes.filter((m) => MODI[m.id]).slice(0, 5).map((m) => `<button class="chip" data-f="${m.id}" aria-label="${MODI[m.id][0]}" title="${MODI[m.id][0]}">${ic(MODI[m.id][1])}</button>`).join("");
        $(".sw", c).onclick = () => { d.on = !d.on; if (!d.on) d.mode = "off"; else if (d.mode === "off") d.mode = d.lastMode || "cool"; zeig(d); klimaTu(d, "power", d.on); };
        $(".m", c).onclick = () => temp((d.target ?? 21) - d.step); $(".p", c).onclick = () => temp((d.target ?? 21) + d.step); $(".auf", c).onclick = () => klimaFenster(d.id);
        $$(".chips .chip", c).forEach((b) => (b.onclick = () => { d.on = true; d.mode = b.dataset.f; zeig(d); klimaTu(d, "mode", d.mode); }));
        if (ids) { const B = dragBand($(".kwer", c), "kwer"); $$("[data-g]", B).forEach((b) => (b.onclick = () => klimaWahl(b.dataset.g))); requestAnimationFrame(() => { const a = $(".on", B); if (a) B.scrollLeft = a.offsetLeft - (B.clientWidth - a.offsetWidth) / 2; });
          // Das Bild sitzt zwischen Auswahl und Temperatur, auch wenn der Name zwei Zeilen braucht
          const T = $(".temp", c), platz = () => { if (c.classList.contains("mass") || !B.offsetHeight) return; const o = B.offsetTop + B.offsetHeight - 14; c.style.setProperty("--kt", o + "px"); c.style.setProperty("--kb", Math.max(150, T.offsetTop - o + 34) + "px"); }; new ResizeObserver(platz).observe(c); new ResizeObserver(platz).observe($(".titel", c)); }
        function zeig(n) { d = n; if (ids) for (const g of G()) { const i = $(`[data-g="${CSS.escape(g.id)}"] i`, c); if (i) i.style.setProperty("--kp", g.on ? (MODI[g.mode] || MODI.cool)[2] : ""); } if (d.mode !== "off") d.lastMode = d.mode; const m = MODI[d.mode] || MODI.cool; $(".titel b", c).textContent = kurz(d, "Klima"); txt($(".titel small", c), d.on ? m[3] : "Aus", d.on && d.target != null && /auf$/.test(m[3]) ? ` ${de(d.target)}°` : ""); $("strong span", c).textContent = d.target == null && d.low != null && d.high != null ? `${de(d.low, 0)}–${de(d.high, 0)}` : de(d.target); $$(".temp .rnd", c).forEach((x) => (x.hidden = d.target == null)); txt($(".rt", c), "Raum", d.inside != null ? ` ${de(d.inside)}°` : " –");
          setSw(c, d.on, d.can); fest(c, d); $$(".chips .chip", c).forEach((b) => b.classList.toggle("on", d.on && b.dataset.f === d.mode)); schein(c, m[2], d.on ? .95 : 0, d.on && ["cool", "heat"].includes(d.mode) ? 1 : 0); }
        return { el: c, zeig };
      },
      light(d0) {
        let d = d0; const c = karte("lampe", `<div class="titel"><div><b></b><small></small></div>${schalter("Licht an oder aus")}</div><div class="chips">${d0.warm ? `<button class="chip" data-n="Warm" title="Warmweiß"><i class="lf" style="--lf:#ffb35c"></i>Warm</button><button class="chip" data-n="Kalt" title="Kaltweiß"><i class="lf" style="--lf:#cfe2ff"></i>Kalt</button>` : `<button class="chip" data-n="Hell">Hell</button><button class="chip" data-n="Halb">Halb</button>`}<button class="chip" data-n="Nacht">Nacht</button></div><div class="reg"><div class="dots" role="slider" aria-label="Helligkeit" tabindex="0"></div><output></output></div>`, "lamp", () => ({ on: d.on && d.level > 0, b: d.level / 100, k: d.kelvin, color: d.color }), .87);
        const STUFE = { Warm: [0, 2700], Kalt: [0, 5500], Hell: [100], Halb: [50], Nacht: [12, 2200] }   /* 0 = Helligkeit bleibt */, send = drossel((v) => (v > 0 ? tu(d, "turn_on", { level: v }) : tu(d, "turn_off")));
        const r = regler($(".dots", c), d.on ? d.level : 0, (v, f) => { d.level = v; d.on = v > 0; halt(d.id); zeig(d, true); send(v, f); }, { n: 12 });
        $(".sw", c).onclick = () => { d.on = !d.on; if (d.on && !d.level) d.level = d.alt || 70; zeig(d); tu(d, d.on ? "turn_on" : "turn_off"); };
        $$(".chip", c).forEach((b) => (b.onclick = () => { const [l0, k] = STUFE[b.dataset.n], l = l0 || (d.on && d.level > 20 ? Math.round(d.level) : 70); d.on = true; d.level = d.dim ? l : 100; if (d.warm) { d.kelvin = k; d.color = null; } zeig(d); tu(d, "turn_on", d.dim ? { level: l, ...(d.warm ? { kelvin: k } : {}) } : {}); }));
        function zeig(n, z) { d = n; if (d.level) d.alt = d.level; $(".titel b", c).textContent = kurz(d, "Licht"); const art = !d.on || d.color ? "" : d.level <= 20 ? "Nacht" : d.warm ? (d.kelvin ? (d.kelvin >= 4000 ? "Kalt" : "Warm") : "") : d.level >= 95 ? "Hell" : Math.abs(d.level - 50) < 6 ? "Halb" : ""; txt($("small", c), d.on ? "An" : "Aus", art && d.dim ? ", " : "", art && d.dim ? HC_I18N.t({ Nacht: "Nachtlicht", Warm: "warmweiß", Kalt: "kaltweiß", Hell: "hell", Halb: "halb hell" }[art]) : "");
          setSw(c, d.on, d.can); fest(c, d); if (!z) r.set(d.on ? d.level : 0); $("output", c).textContent = d.on ? Math.round(d.level) + " %" : "0 %"; $(".reg", c).hidden = !d.dim; $(".chips", c).hidden = !d.dim; $$(".chip", c).forEach((b) => b.classList.toggle("on", b.dataset.n === art)); schein(c, d.on && d.color ? d.color : d.warm && d.kelvin >= 4000 ? "#cfe0ff" : "#ff9a35", d.on ? .25 + d.level / 130 : 0); }
        return { el: c, zeig };
      },
      cover(d0) {
        let d = d0; const st = { p: d.pos ?? (d.state === "closed" ? 0 : 100), farbe: S.d?.shutter, rahmen: S.d?.frame, glas: S.d?.glass }, c = karte("rollo h2", `<div class="titel"><div><b></b><small></small></div><button class="auf ho" aria-label="ganz auf">${ic("auf")}</button><button class="auf stopp" aria-label="Stopp">${ic("halt")}</button><button class="auf ru" aria-label="ganz zu">${ic("ab")}</button></div><div class="unten"><div class="reg"><div class="dots" role="slider" aria-label="Öffnung" tabindex="0"></div><output></output></div><div class="chips">${[0, 25, 50, 75, 100].map((p) => `<button class="chip" data-p="${p}">${p === 0 ? "Zu" : p === 100 ? "Auf" : p + " %"}</button>`).join("")}${o.admin && window.HCRollo ? `<button class="chip rein" aria-label="Rollladen einstellen" title="Rollladen einstellen">${ic("gear")}</button>` : ""}</div></div>`, "shutter", () => st, .86);
        // Viele Rollladen-Schalter melden ihre Stellung erst, wenn sie stehen. Bis dahin gilt das Ziel, sonst springt das Bild zwischendurch zurück.
        const wo = (n) => n.pos ?? (n.state === "closed" ? 0 : n.state === "open" ? 100 : null);
        function unterwegs(n) {
          const f = FAHRT.get(n.id), p = wo(n), t = Date.now(); if (!f) return null; if (p == null) return t < f.bis ? f : (FAHRT.delete(n.id), null);
          if (p !== f.neu) { f.neu = p; f.seit = t; } const da = Math.abs(p - f.p) <= 2, steht = p !== f.von && !n.moving && t - f.seit > 8000;   // angekommen, oder unterwegs angehalten
          if (da || steht || t > f.bis) { FAHRT.delete(n.id); return null; } return f;
        }
        const fahr = (p) => { const s = p > (st.now ?? st.p) ? d.auf : d.ab; FAHRT.set(d.id, { p, von: wo(d), neu: wo(d), seit: Date.now(), bis: Date.now() + (s ? s * 1200 + 8000 : 75000) }); st.auf = d.auf; st.ab = d.ab; st.p = p; halt(d.id, 9000); mal(); d.canPos && p % 100 ? tu(d, "set_cover_position", { position: p }) : tu(d, p >= 50 ? "open_cover" : "close_cover"); halt(d.id, 9000); };
        const r = regler($(".dots", c), st.p, (v, f) => { st.p = v; halt(d.id, 9000); mal(true); if (f) fahr(v); }, { farbe: "#ffc27a", n: 20 });
        $$(".chip[data-p]", c).forEach((b) => (b.onclick = () => fahr(+b.dataset.p))); $(".ho", c).onclick = () => fahr(100); $(".ru", c).onclick = () => fahr(0); if ($(".rein", c)) $(".rein", c).onclick = () => HCRollo.zeig(d, { nachher: laden }); $(".stopp", c).onclick = () => { FAHRT.delete(d.id); st.p = st.now ?? st.p; mal(); tu(d, "stop_cover"); };
        function mal(z) { const p = st.p; txt($("small", c), p <= 0 ? "Geschlossen" : p >= 100 ? "Ganz offen" : Math.round(p) + " %", p > 0 && p < 100 ? " offen" : ""); $("output", c).textContent = Math.round(p) + " %"; if (!z) r.set(p); $$(".chip[data-p]", c).forEach((b) => b.classList.toggle("on", Math.abs(+b.dataset.p - p) < 1)); schein(c, "#ff9c55", .12 + p / 150); }
        function zeig(n) { d = n; st.farbe = S.d?.shutter; st.rahmen = S.d?.frame; st.glas = S.d?.glass; $(".titel b", c).textContent = kurz(d, "Rollladen"); fest(c, d); if (!r.zieht) { const p = unterwegs(d)?.p ?? wo(d) ?? st.p; if (p !== st.p) { st.p = p; st.auf = st.ab = null; } mal(); } $$('.chip[data-p="25"],.chip[data-p="50"],.chip[data-p="75"]', c).forEach((b) => (b.hidden = !d.canPos)); $(".reg", c).hidden = !d.canPos; }
        return { el: c, zeig };
      },
      motor(d0) {   // Lattenrost, Sessel, Tisch: fährt, solange nicht gestoppt wird
        let d = d0, dir = 0, t = 0; const c = karte("bett", `<div class="titel"><div><b></b><small></small></div></div><div class="chips"><button class="chip ho" aria-label="hoch">${ic("auf")}</button><button class="chip stopp" aria-label="Stopp">${ic("halt")}</button><button class="chip ru" aria-label="runter">${ic("ab")}</button></div>`, "bed", () => ({ p: d.pos, dir }), 1.15);
        const f = (x, s) => () => { dir = x; clearTimeout(t); if (x) t = setTimeout(() => { dir = 0; zeig(d); }, 20000); zeig(d); tu(d, s); }; $(".ho", c).onclick = f(1, "open_cover"); $(".stopp", c).onclick = f(0, "stop_cover"); $(".ru", c).onclick = f(-1, "close_cover");
        function zeig(n) { d = n; $("b", c).textContent = kurz(d, "Bett"); fest(c, d); const m = dir || (d.moving === "opening" ? 1 : d.moving === "closing" ? -1 : 0); txt($("small", c), m > 0 ? "Fährt hoch" : m < 0 ? "Fährt runter" : d.pos != null ? d.pos + " %" : "Bereit"); $(".ho", c).classList.toggle("on", m > 0); $(".ru", c).classList.toggle("on", m < 0); schein(c, "#3ef2d0", m ? .6 : .2); }
        return { el: c, zeig };
      },
      camera(d0) {
        let d = d0; const c = karte("kamera", `<div class="titel"><div><b></b><small></small></div></div><div class="bild"><span class="rec">Live</span></div>`, "cam", () => ({ on: d.ok }), 1), b = $(".bild", c); let t = 0, wort = "Online";
        const neu = async () => { if (document.hidden || !b.isConnected || !o.cam) return; const a = await kamHol(b, o.cam(d.id)), w = a == null ? "Gerade kein Bild" : a > 20 ? "Letztes Bild" : "Online"; if (w !== wort) { wort = w; zeig(d); } }; t = setInterval(neu, 6000); setTimeout(neu, 60); c.onclick = () => o.onCameras?.(d.id);
        function zeig(n) { d = n; $("b", c).textContent = kurz(d, "Kamera"); const s = $("small", c), k = d.battery + wort; if (s.dataset.k !== k) { s.dataset.k = k; s.innerHTML = d.battery != null && wort === "Online" ? akku(d.battery) : `<span>${wort}</span>`; } schein(c, "#ff5a48", d.ok ? .38 : 0); }
        return { el: c, zeig, weg: () => { clearInterval(t); kamWeg(c); } };
      },
      vacuum(d0) {
        let d = d0; const c = karte("robo", `<div class="titel"><div><b></b><small></small></div>${schalter("Saugroboter an oder aus")}</div><span class="ak"></span><div class="chips"><button class="chip st">Station</button><button class="chip rm">Pause</button></div>`, "vac", () => ({ on: d.on }), 1.05);
        $(".sw", c).onclick = () => { d.on = !d.on; zeig(d); tu(d, d.on ? "start" : "return_to_base"); }; $(".st", c).onclick = () => { d.on = false; zeig(d); tu(d, "return_to_base"); }; $(".rm", c).onclick = () => { d.on = false; zeig(d); tu(d, "pause"); };
        const T = { cleaning: "Saugt", docked: "In der Station", returning: "Fährt zur Station", paused: "Pause", idle: "Bereit", error: "Braucht Hilfe", mowing: "Mäht" };
        function zeig(n) { d = n; $("b", c).textContent = kurz(d, "Saugroboter"); setSw(c, d.on, d.can); fest(c, d); txt($("small", c), d.on ? T.cleaning : T[d.state] || "Bereit"); const a = $(".ak", c); if (a.dataset.k !== String(d.battery)) { a.dataset.k = d.battery; a.innerHTML = akku(d.battery); } schein(c, d.state === "error" ? "#ff5a4a" : "#3ef2d0", d.on ? .7 : .12); }
        return { el: c, zeig };
      },
      lock(d0) {
        let d = d0; const c = karte("schloss", `<div class="titel"><div><b></b><small></small></div></div><span class="ak"></span><div class="chips"><button class="chip z">Verriegeln</button>${window.HCApp ? `<button class="chip oeffnen">Öffnen</button>` : ""}</div><small class="hinw">Öffnen geht nur in der App mit Face ID.</small>`, "lock", () => ({ locked: d.locked }), .8);
        $(".z", c).onclick = () => { if (d.locked) return; d.locked = true; zeig(d); tu(d, "lock"); }; if (window.HCApp) $(".oeffnen", c).onclick = () => HCApp.door(d.id, kurz(d, "Haustür"));   // iPhone-App: aufschließen nur mit Face ID
        function zeig(n) { d = n; $("b", c).textContent = kurz(d, "Haustür"); const s = $("small", c); txt(s, d.busy ? "Einen Moment …" : d.locked ? "Verriegelt" : "Offen"); s.classList.toggle("rot", !d.locked); const a = $(".ak", c); if (a.dataset.k !== String(d.battery)) { a.dataset.k = d.battery; a.innerHTML = akku(d.battery); } { const z = $(".z", c); txt(z, d.locked ? "Verriegelt" : "Verriegeln"); z.classList.toggle("on", !d.locked); z.disabled = !!d.locked; } $(".chips", c).hidden = !o.admin && !window.HCApp; $(".hinw", c).hidden = !!window.HCApp || (d.locked && !!o.admin); schein(c, d.locked ? "#3ef2d0" : "#ff5a4a", .6); }
        return { el: c, zeig };
      },
      switch(d0) {
        let d = d0; const c = karte("dose", `<div class="titel"><div><b></b><small></small></div>${schalter("Gerät an oder aus")}</div>`, "plug", () => ({ on: d.on }), 1);
        $(".sw", c).onclick = () => { d.on = !d.on; zeig(d); tu(d, d.on ? "turn_on" : "turn_off"); };
        function zeig(n) { d = n; $("b", c).textContent = kurz(d, "Schalter"); setSw(c, d.on, d.can); fest(c, d); txt($("small", c), d.on ? "An" : "Aus"); schein(c, "#3ef2d0", d.on ? .6 : .06); }
        return { el: c, zeig };
      },
      tv(d0) {
        let d = d0; const c = karte("tvk", `<div class="titel"><div><b></b><small></small></div>${schalter("Fernseher an oder aus")}</div>`, "tv", () => ({ on: d.on }), 1.35);
        $(".sw", c).onclick = () => { d.on = !d.on; zeig(d); tu(d, d.on ? "turn_on" : "turn_off"); };
        function zeig(n) { d = n; $("b", c).textContent = kurz(d, "Fernseher"); setSw(c, d.on, d.can); fest(c, d); txt($("small", c), d.state === "playing" ? "Spielt" : d.state === "paused" ? "Pause" : d.on ? "An" : "Aus"); schein(c, "#5fc7d8", d.on ? .7 : .05); }
        return { el: c, zeig };
      },
      szenen(d0) {   // Knöpfe wie „Kinoabend“: eigene Automationen und Szenen aus Home Assistant, die zu diesem Raum gehören
        let d = d0; const c = karte("szenen b2", `<div class="titel"><div><b>Szenen</b><small></small></div>${o.onScene ? `<button class="auf neu" aria-label="Neue Szene anlegen" title="Neue Szene anlegen">${ic("plus")}</button>` : ""}</div><div class="szn"></div>`, null), Z = dragBand($(".szn", c), "szn" + S.raum); if (o.onScene) $(".neu", c).onclick = () => o.onScene(S.raum);
        const SI = [[/kino|film|tv|serie/i, "tv"], [/nacht|schlaf|bett/i, "moon"], [/morgen|aufsteh|weck/i, "sun"], [/party|musik|tanz/i, "music"], [/weg|verlass|abwes/i, "tuer"], [/ess|koch|abendbrot/i, "food"], [/lesen|buch/i, "buch"], [/gaming|spiel/i, "spiel"], [/warm|heiz/i, "heiz"], [/aus$/i, "power"]], si = (n) => SI.find(([r]) => r.test(n))?.[1] || "spark";
        function zeig(n) {
          d = n; txt($("small", c), d.length ? "Antippen startet" : o.onScene ? "Vorschläge – antippen und Geräte wählen" : "Noch keine für diesen Raum"); schein(c, "#b48bff", d.length ? .5 : .15); const k = JSON.stringify(d); if (Z.dataset.k === k) return; Z.dataset.k = k;
          Z.innerHTML = d.map((s, i) => `<button data-i="${i}"><i>${ic(si(s.name))}</i><span>${esc(s.name.replace(new RegExp("\\s+" + (S.raum || "\u0000").replace(/[.*+?^${}()|[\]\\]/g, "\\$&") + "$", "i"), ""))}</span></button>`).join("") || (o.onScene ? ["Kinoabend", "Gemütlich", "Gute Nacht", "Lesen", "Alles aus"].map((x) => `<button class="idee" data-neu="${x}"><i>${ic(si(x))}</i><span>${x}</span></button>`).join("") : "");
          $$("[data-neu]", Z).forEach((b) => (b.onclick = () => o.onScene(S.raum, b.dataset.neu)));
          $$("[data-i]", Z).forEach((b) => (b.onclick = async () => { const s = d[+b.dataset.i]; if (b.disabled) return; b.disabled = true; b.classList.add("on"); try { await o.post(P.control, s.art === "ha" ? { entity_id: s.id, service: s.id.startsWith("button.") ? "press" : "turn_on" } : { automation: s.id }); b.classList.add("gut"); } catch (e) { sagFehler(e); } setTimeout(() => { b.disabled = false; b.classList.remove("on", "gut"); }, 1800); gleich(900); }));
        }
        return { el: c, zeig };
      },
      kalender() { return HCKal.karte(() => S.kal, (x) => o.onCalendar?.(x), !!o.unten); },
      stimmung() {
        const c = karte("stimm b2", `<div class="titel"><div><b>Stimmung</b><small></small></div></div><div class="moden"></div>`, null);
        const LI = { off: "power" };
        const M = $(".moden", c); M.innerHTML = (S.li?.modes || []).map((m) => `<button class="mode" data-m="${esc(m.id)}"><i>${esc(m.icon)}</i><span>${esc(m.name)}</span></button>`).join(""); dragBand(M, "moden");
        $$(".mode", M).forEach((b) => (b.onclick = async () => { b.classList.add("on"); try { await o.post(P.mode, { mode: b.dataset.m, room: S.raum }); } catch (e) { sagFehler(e); } setTimeout(() => b.classList.remove("on"), 1600); gleich(700); }));
        function zeig() { const l = S.d.devices.filter((x) => x.kind === "light" && (!S.raum || x.room === S.raum)), an = l.filter((x) => x.on).length; txt($("small", c), an + "/" + l.length, " Lichter an"); schein(c, "#ff9a35", l.length ? .15 + .6 * an / l.length : .1); }
        return { el: c, zeig };
      },
      musik,
    };
    BAU.fan = BAU.switch;
    const klimaBild = (d) => { const i = d.fanModes.indexOf(d.fan), n = d.fanModes.length, auto = /auto/i.test(d.fan || ""), leise = /silen|quiet|leise|low/i.test(d.fan || ""); return { on: d.on, color: (MODI[d.mode] || MODI.cool)[2], label: d.target != null ? de(d.target, d.target % 1 ? 1 : 0) : "", speed: Math.min(1, auto || i < 0 ? .5 : leise ? .2 : .25 + .75 * i / Math.max(1, n - 1)), swing: schwenk(d).v, swingH: schwenk(d).h }; };
    // Lamellen: manche Anlagen melden hoch/runter und links/rechts getrennt, andere in einem Feld (vertical/horizontal/both)
    const AUS = /^(off|stop|stopped|aus)$/i;
    const schwenk = (d) => { const s = d.swing || "", both = /both|3d/i.test(s); return d.swingHModes?.length ? { v: !!s && !AUS.test(s), h: !!d.swingH && !AUS.test(d.swingH) } : { v: both || (!!s && !AUS.test(s) && !/horiz/i.test(s)), h: both || /horiz/i.test(s) }; };

    // ---------- Musik ----------
    function musikBox() {
      const sp = S.mu?.speakers || []; if (!sp.length) return null; const raumVon = S.d.speakers || {}; let c;
      if (S.raum) { const l = sp.filter((s) => (raumVon[s.id] || "") === S.raum); c = l.find((s) => s.playing) || l.find((s) => s.title) || l[0]; if (!c) return null; }
      else c = sp.find((s) => s.playing) || sp.find((s) => s.title) || sp[0];
      if (c.group?.length > 1) c = sp.find((s) => s.id === c.group[0]) || c;   // über den Chef der Gruppe steuern
      return c;
    }
    const alben = async () => { if (S.libs && Date.now() - S.libAt < 300000) return S.libs; const pr = o.profile?.(); const r = await o.post(P.music, { action: "library", type: "playlist", limit: 60, person: pr?.personId || null }); S.libAt = Date.now(); const f = pr?.playlists || (S.mu.profiles?.length === 1 ? S.mu.profiles[0].playlists || [] : []), da = new Set(f.map((x) => x.uri)); return (S.libs = [...f, ...(r.items || []).filter((x) => !da.has(x.uri))]); };
    function musik(d0) {
      let d = d0, titel = "", bildUrl = null, bild = null, spult = false, base = null; const pos = () => { let p = d.position || 0; if (d.playing && d.positionAt) p += (Date.now() - Date.parse(d.positionAt)) / 1000; return d.duration ? Math.min(1, p / d.duration) : 0; };
      const c = karte("musik b2", `<div class="in"><div class="oben"><div><div class="lied"></div><small class="wer"></small></div><button class="nxt z" aria-label="zurück">${ZUR}</button><button class="play" aria-label="Abspielen oder Pause"></button><button class="nxt v" aria-label="weiter">${VOR}</button></div>
        <div class="zeit"><span class="t1"></span><div class="bahn" role="slider" aria-label="Stelle im Lied" tabindex="0"><i></i></div><span class="t2"></span></div>
        <div class="laut">${ic("speaker")}<button class="stf" data-s="-1" aria-label="Leiser">−</button><div class="dots" role="slider" aria-label="Lautstärke für alle Räume, die mitspielen" tabindex="0"></div><button class="stf" data-s="1" aria-label="Lauter">+</button><output></output></div>
        <div class="boxen" aria-label="Räume"></div><div class="alben"></div></div>`, "vinyl", () => ({ on: d.playing, pos: pos(), cover: bild }), 1.1);
      const B = dragBand($(".boxen", c), "boxen" + S.raum), A = dragBand($(".alben", c), "alben" + S.raum), warte = (ms = 3000) => (S.muHalt = Date.now() + ms);
      const post = (x) => o.post(P.music, { entity: d.id, ...x }), gruppe = () => (S.mu.speakers || []).filter((s) => (d.group?.length ? d.group : [d.id]).includes(s.id));
      const schick = async (action, value) => { warte(); try { await post({ action, value }); } catch (e) { sagFehler(e); } setTimeout(musikLaden, 3050); };
      $(".play", c).onclick = () => { d.playing = !d.playing; if (!d.playing) d.position = pos() * (d.duration || 0); d.positionAt = new Date().toISOString(); zeig(d); schick("toggle"); };
      const spring = (a) => async () => { const alt = d.title; txt($(".lied", c), a === "next" ? "Nächstes Lied …" : "Voriges Lied …"); warte(12000); try { await post({ action: a }); } catch (e) { sagFehler(e); } for (let i = 0; i < 9; i++) { await new Promise((r) => setTimeout(r, 450)); try { S.mu = await o.get(P.music); } catch {} if (S.mu.speakers.find((s) => s.id === d.id)?.title !== alt) break; } S.muHalt = 0; karten(); };
      $(".v", c).onclick = spring("next"); $(".z", c).onclick = spring("prev");
      // Zeitstrahl
      const bahn = $(".bahn", c), an = (e) => { const r = bahn.getBoundingClientRect(); return Math.min(1, Math.max(0, (e.clientX - r.left) / r.width)); }, mal = (p) => { bahn.style.setProperty("--p", p * 100 + "%"); const t = zeit(p * (d.duration || 0)), x = $(".t1", c); if (x.textContent !== t) x.textContent = t; };
      bahn.onpointerdown = (e) => { if (!d.duration) return; spult = true; bahn.setPointerCapture(e.pointerId); mal(an(e)); warte(5000); }; bahn.onpointermove = (e) => { if (spult) { mal(an(e)); warte(5000); } }; bahn.onpointerup = (e) => { if (!spult) return; spult = false; d.position = an(e) * d.duration; d.positionAt = new Date().toISOString(); schick("seek", Math.round(d.position)); }; bahn.onpointercancel = () => (spult = false);
      // Hauptregler: alle Räume, die mitspielen, um gleich viel – die Abstände bleiben
      const mittel = (l) => { const v = l.filter((m) => m.volume != null); return v.length ? Math.round(v.reduce((a, m) => a + m.volume, 0) / v.length) : 0; };
      const sende = drossel(({ delta, zero, basis }) => { if (basis) o.post(P.music, { entity: d.id, action: "groupVolume", value: delta, base: basis, zero }).catch(sagFehler); }, 220);
      let stand = mittel(gruppe()); const stell = (v, f) => {
        stand = v;
        base ||= { m: mittel(gruppe()), b: Object.fromEntries(gruppe().filter((m) => m.volume != null).map((m) => [m.id, m.wish ?? m.volume])) }; warte(3500); const delta = v - base.m, zero = v === 0;
        for (const m of gruppe()) if (base.b[m.id] != null) { const w = base.b[m.id] + delta; m.volume = zero ? 0 : Math.max(0, Math.min(100, w)); if (zero || w !== m.volume) m.wish = zero ? base.b[m.id] : w; else delete m.wish; }
        $(".laut output", c).textContent = v; boxen(); sende({ delta, zero, basis: base.b }, f); if (f) { base = null; setTimeout(musikLaden, 3600); }
      }, L = regler($(".laut .dots", c), stand, stell, { farbe: "#3ef2d0", n: 25, start: () => { base = null; warte(3500); } });
      // − und +: genau ein Prozent, gedrückt halten läuft weiter
      let haltU = 0, amLaufen = false; for (const b of $$(".stf", c)) {
        const schritt = () => { const v = Math.max(0, Math.min(100, stand + +b.dataset.s)); if (v !== stand) { L.set(v); stell(v, false); } }, ende = () => { if (!amLaufen) return; amLaufen = false; clearTimeout(haltU); stell(stand, true); };
        b.onpointerdown = (e) => { if (e.button > 0) return; amLaufen = true; base = null; schritt(); const weiter = () => { schritt(); haltU = setTimeout(weiter, 90); }; haltU = setTimeout(weiter, 420); }; b.onpointerup = b.onpointerleave = b.onpointercancel = ende;
        b.onclick = (e) => { if (e.detail === 0) { base = null; schritt(); stell(stand, true); } };   // Tastatur
      }
      function boxen() {
        const g = new Set(d.group?.length ? d.group : [d.id]), sp = S.mu.speakers || [], l = [...sp].sort((a, b) => (b.id === d.id) - (a.id === d.id) || g.has(b.id) - g.has(a.id) || b.playing - a.playing || a.name.localeCompare(b.name, "de")), k = l.map((s) => s.id + g.has(s.id) + s.playing + s.can).join();
        if (B.dataset.k !== k) { B.dataset.k = k; const x = B.scrollLeft; B.innerHTML = l.map((s) => `<button class="box${g.has(s.id) ? " on" : ""}${s.id === d.id ? " chef" : ""}${!g.has(s.id) && s.playing ? " sonst" : ""}" data-b="${esc(s.id)}"${s.can === false ? " disabled" : ""}>${esc(s.name)}<b></b></button>`).join(""); B.scrollLeft = x;
          $$(".box", B).forEach((b) => (b.onclick = () => { const id = b.dataset.b; if (id === d.id) return; if (!d.canGroup) return sagFehler(new Error("Diese Lautsprecher lassen sich nicht zusammen schalten.")); const n = new Set(d.group?.length ? d.group : [d.id]); n.has(id) ? n.delete(id) : n.add(id); d.group = [...n]; warte(6000); boxen(); post({ action: "group", value: d.group }).catch(sagFehler).then(() => setTimeout(() => { S.muHalt = 0; musikLaden(); }, 2500)); })); }
        for (const b of $$(".box", B)) { const s = sp.find((q) => q.id === b.dataset.b), t = g.has(s.id) && s.volume != null ? String(s.volume) : ""; const q = $("b", b); if (q.textContent !== t) q.textContent = t; }
      }
      const F = ["#ff9a55", "#3ef2d0", "#ff7a4c", "#a9c46c", "#8fa4e6"];
      function zeig(n) {
        d = n; txt($(".lied", c), d.title || (d.playing ? "Musik läuft" : "Nichts läuft")); const g = gruppe(); txt($(".wer", c), ...(d.artist ? [d.artist, " · "] : []), d.name, g.length > 1 ? ` + ${g.length - 1}` : "");
        const p = $(".play", c), k = d.playing ? "1" : "0"; if (p.dataset.k !== k) { p.dataset.k = k; p.innerHTML = d.playing ? PAUSE : PLAY; } c.classList.toggle("ohneZeit", !d.duration); $(".t2", c).textContent = zeit(d.duration); if (!spult) mal(pos());
        if (!L.zieht && !amLaufen) { const v = stand = mittel(g); L.set(v); $(".laut output", c).textContent = v; } boxen(); fest(c, { can: d.can !== false });
        if (d.art !== bildUrl) { bildUrl = d.art; if (!d.art) bild = null; else { const im = new Image(); im.onload = () => { if (bildUrl !== n.art) return; const q = document.createElement("canvas"); q.width = q.height = 512; const m = Math.min(im.width, im.height); try { q.getContext("2d").drawImage(im, (im.width - m) / 2, (im.height - m) / 2, m, m, 0, 0, 512, 512); bild = q; } catch {} }; im.onerror = () => { if (bildUrl === n.art) bild = null; }; im.src = o.art(d.art); } }
        if (d.title !== titel) { titel = d.title; } schein(c, F[[...String(d.title || "")].reduce((a, x) => a + x.charCodeAt(0), 0) % F.length], d.playing ? .7 : .15);
      }
      const lauf = () => { if (d.playing && d.duration && !spult && c.isConnected) mal(pos()); }; takt.add(lauf);
      if (S.mu.musicAssistant) alben().then((l) => { A.innerHTML = l.slice(0, 30).map((a, i) => `<button data-i="${i}">${a.image ? `<img src="${esc(a.image)}" alt="" loading="lazy" draggable="false">` : `<span class="nb">${ic("music")}</span>`}<span>${esc(a.name)}${a.artist ? `<small>${esc(a.artist)}</small>` : ""}</span></button>`).join("") + (o.onMusicAll ? `<button class="alle" data-alle>${ic("liste")}<span>Alle Playlists und Radio</span></button>` : "");
        $$("[data-i]", A).forEach((b) => (b.onclick = async () => { const it = l[+b.dataset.i]; if (b.classList.contains("on")) return; b.classList.add("on", "wartet"); try { await post({ action: "playUri", uri: it.uri, type: it.type || "playlist", person: o.profile?.()?.personId || null }); } catch (e) { sagFehler(e); } b.classList.remove("wartet"); setTimeout(() => b.classList.remove("on"), 4000); S.muHalt = 0; setTimeout(musikLaden, 900); setTimeout(musikLaden, 3000); }));
        const q = $("[data-alle]", A); if (q) q.onclick = () => o.onMusicAll(d, S.mu); if (!l.length) A.hidden = true; }).catch(() => (A.hidden = true)); else A.hidden = true;
      return { el: c, zeig, weg: () => takt.delete(lauf) };
    }

    // ---------- Klima-Fenster: alles, was die Anlage kann ----------
    function klimaFenster(id) {
      let b = document.getElementById("blatt"); if (!b) { b = el(`<div id="blatt" class="hc2" hidden></div>`); document.body.append(b); } los(b);
      const alle = () => S.d.devices.filter((x) => x.kind === "climate"), D = () => S.d.devices.find((x) => x.id === id), d = D(); if (!d) return;
      const FN = (f) => (/^auto$/i.test(f) ? "Auto" : /silen|quiet/i.test(f) ? "Flüster" : /leise/i.test(f) ? "Leise" : /^low$/i.test(f) ? "Niedrig" : /^med/i.test(f) ? "Mittel" : /^high$/i.test(f) ? "Hoch" : f), stufe = (n) => `<span class="stufe">${[7, 9, 12, 15, 18].map((h, i) => `<i class="${i < n ? "v" : ""}" style="height:${h}px"></i>`).join("")}</span>`;
      const EX = [[/boost|power|turbo/i, "Turbo", "turbo"], [/eco|spar/i, "Sparen", "blatt"], [/comfort|komfort/i, "Komfort", "komfort"], [/away|abwes/i, "Abwesend", "koffer"], [/sleep|schlaf/i, "Schlafen", "moon"]], ex = d.presetModes.filter((p) => !/^(none|normal|home)$/i.test(p)).map((p) => { const e = EX.find(([r]) => r.test(p)); return [p, e?.[1] || p, e?.[2] || "spark"]; });
      const AU = (t) => (t === "Auto" ? " data-noi18n" : ""), chip = (w, v, t, i = "", f = "") => `<button class="chip${w === "fan" && t === "Flüster" ? " leis" : ""}" data-w="${w}" data-v="${esc(v)}"${f ? ` data-f="${f}"` : ""}>${i}<span${AU(t)}>${esc(t)}</span></button>`, stufen = d.fanModes.filter((f) => !/auto|silen|quiet|leise/i.test(f)), einfach = d.swingModes.every((s) => AUS.test(s) || /^(on|swing|auto|vertical|horizontal|both|3d)$/i.test(s)), stellen = einfach ? [] : d.swingModes, hatH = d.swingHModes?.length > 1 || (einfach && d.swingModes.some((s) => /horiz|both|3d/i.test(s))), hatV = einfach && d.swingModes.length > 1;
      // Feste Lamellen-Stellungen (viele Hersteller): jede Stellung einzeln wählbar
      const SN = (s) => (AUS.test(s) ? "Aus" : /^auto$/i.test(s) ? "Auto" : /both|3d|all/i.test(s) ? "Alle" : /^(swing|on|vertical)$/i.test(s) ? "Schwenken" : /up.*mid|mid.*up|upper/i.test(s) ? "Oben Mitte" : /low.*mid|mid.*low|lower/i.test(s) ? "Unten Mitte" : /up|top|high/i.test(s) ? "Oben" : /mid|cent/i.test(s) ? "Mitte" : /down|bottom|low/i.test(s) ? "Unten" : /horiz/i.test(s) ? "Links und rechts" : /^\d+$/.test(s) ? "Stufe " + s : s.replace(/_/g, " "));
      const schalt = d.extras?.filter((e) => e.art === "switch") || [], wahl = d.extras?.filter((e) => e.art === "select") || [], zahl = d.extras?.filter((e) => e.art === "number") || [];
      b.innerHTML = `<div class="fenster g" role="dialog" aria-label="Klima"><div class="licht"></div><div class="streif"></div><button class="auf zu" aria-label="Schließen">${ic("x")}</button><div class="fl"><h2>${esc(d.name)}</h2><small class="wo"></small><canvas data-fit="1.5" data-mv="${bewegt(id)}"></canvas><div class="rad" role="slider" aria-label="Zieltemperatur" tabindex="0"><canvas width="616" height="616"></canvas><div class="mitte"><strong><span></span><sup>°</sup></strong><small>Ziel</small></div><button class="rnd m" aria-label="kälter">${ic("minus")}</button><button class="rnd p" aria-label="wärmer">${ic("plus")}</button></div></div>
        <div class="fr"><div class="kopfsw"><div class="chips kr">${alle().length > 1 ? alle().map((r) => `<button class="chip raumw${r.id === id ? " on" : ""}" data-r="${r.id}">${esc(r.room || r.name)}</button>`).join("") : ""}</div>${schalter("An oder aus")}</div>
        <div class="gr gross"><h3>Betriebsart</h3><div class="chips">${d.modes.filter((m) => MODI[m.id]).map((m) => chip("mode", m.id, MODI[m.id][0], ic(MODI[m.id][1]), m.id)).join("")}</div></div>
        ${d.fanModes.length ? `<div class="gr"><h3>Lüfter</h3><div class="chips luft">${d.fanModes.map((f) => chip("fan", f, FN(f), /auto/i.test(f) ? ic("prop") : /silen|quiet/i.test(f) ? ic("mondbaum") : /leise/i.test(f) ? ic("moon") : stufe(Math.max(1, Math.round((stufen.indexOf(f) + 1) / stufen.length * 5))))).join("")}</div></div>` : ""}
        ${stellen.length ? `<div class="gr"><h3>Luftrichtung</h3><div class="chips luft">${stellen.map((s) => chip("swing", s, SN(s))).join("")}</div></div>` : ""}
        ${hatV || hatH ? `<div class="gr"><h3>Luftrichtung schwenken</h3><div class="chips">${hatV ? chip("sw", "v", "Hoch und runter", ic("hoch")) : ""}${hatH ? chip("sw", "h", "Links und rechts", ic("quer")) : ""}</div></div>` : ""}
        ${d.low != null && d.high != null ? `<div class="gr"><h3>Temperaturbereich in der Automatik</h3><div class="zweit">${[["low", "Nicht kälter als"], ["high", "Nicht wärmer als"]].map(([w, t]) => `<div><small>${t}</small><span><button class="rnd" data-t="${w}" data-d="-1" aria-label="kälter">${ic("minus")}</button><b data-t="${w}"></b><button class="rnd" data-t="${w}" data-d="1" aria-label="wärmer">${ic("plus")}</button></span></div>`).join("")}</div></div>` : ""}
        ${ex.length || d.air || schalt.length ? `<div class="gr"><h3>Extras</h3><div class="chips extras">${ex.map(([p, t, i]) => chip("preset", p, t, ic(i))).join("")}${d.air ? chip("air", "1", "Luftreiniger", ic("stream")) : ""}${schalt.map((e) => chip("extra", e.id, e.name, ic(e.icon))).join("")}</div></div>` : ""}
        ${wahl.map((e) => `<div class="gr"><h3>${esc(e.name)}</h3><div class="chips luft">${e.options.map((v, i) => `<button class="chip" data-w="wahl" data-e="${e.id}" data-v="${esc(v)}"><span${AU(e.labels?.[i] || (e.name === "Lamellen" ? SN(v) : FN(v)))}>${esc(e.labels?.[i] || (e.name === "Lamellen" ? SN(v) : FN(v)))}</span></button>`).join("")}</div></div>`).join("")}
        ${zahl.length || d.hum != null ? `<div class="gr"><h3>Feineinstellung</h3><div class="feinr">${d.hum != null ? `<label><small>Ziel-Luftfeuchte</small><input type="range" data-n="hum" min="${d.humMin}" max="${d.humMax}" step="1"><b></b></label>` : ""}${zahl.map((e) => `<label><small>${esc(e.name)}</small><input type="range" data-n="${e.id}" min="${e.min}" max="${e.max}" step="${e.step}"><b></b></label>`).join("")}</div></div>` : ""}
        <div class="gr"><h3>Ausschalten nach</h3><div class="chips">${[[0, "Nie"], [30, "30 Min."], [60, "1 Std."], [120, "2 Std."], [240, "4 Std."]].map(([m, t]) => chip("timer", m, t)).join("")}</div></div>
        <div class="werte"><div><b class="wr">–</b><small>Raum</small></div><div><b class="wd">–</b><small>Draußen</small></div><div class="wfb"><b class="wf">–</b><small>Luftfeuchte</small></div></div></div></div>`;
      b.hidden = false; const f = $(".fenster", b), rad = $(".rad", b), x = $("canvas", rad).getContext("2d"); { const cv = $(".fl>canvas", b), art = d.art || autoArt(d), n = art && bildEl(art, d, () => D() || d); if (n) { cv.replaceWith(n.el); n.start(); } else drei(cv, "ac", () => klimaBild(D() || d)); }
      const send = drossel((v) => klimaTu(D(), "temp", v), 500), karteZeig = () => karteVon(id)?.zeig(D()), exVon = (k, eid) => k.extras?.find((e) => e.id === eid), sendB = { low: drossel((v) => klimaTu(D(), "low", v), 500), high: drossel((v) => klimaTu(D(), "high", v), 500) };
      function zeig() {
        const k = D(); if (!k) return zu(); const m = MODI[k.mode] || MODI.cool, sw = schwenk(k); setSw(f, k.on, k.can); fest(f, k); txt($(".wo", b), k.on ? m[3] : "Aus", k.on && /auf$/.test(m[3]) ? ` ${de(k.target)}°` : ""); { const nur = k.target == null; $("strong span", rad).textContent = !nur ? de(k.target) : k.low != null && k.high != null ? `${de(k.low, 0)}–${de(k.high, 0)}` : "–"; rad.classList.toggle("nurz", nur); } schein(f, m[2], k.on ? 1 : 0, k.on && ["cool", "heat"].includes(k.mode) ? 1 : 0);
        $(".wr", b).textContent = k.inside != null ? de(k.inside) + "°" : "–"; const dr = k.outside ?? S.wx?.places?.find((p) => p.home)?.now?.t; $(".wd", b).textContent = dr != null ? de(dr) + "°" : "–"; $(".wfb", b).hidden = k.humidity == null; $(".wf", b).textContent = k.humidity != null ? k.humidity + " %" : "";
        const rest = k.timer ? Math.round((k.timer - Date.now()) / 60000) : 0;
        $$(".chip[data-w]", b).forEach((c) => { const { w, v } = c.dataset; c.classList.toggle("on", w === "mode" ? k.on && k.mode === v : w === "sw" ? sw[v] : w === "preset" ? k.preset === v : w === "air" ? !!k.airOn : w === "timer" ? (+v === 0 ? !rest : k.timerMin === +v && rest > 0) : w === "extra" ? !!exVon(k, v)?.on : w === "wahl" ? exVon(k, c.dataset.e)?.value === v : k[w] === v); });
        $$("b[data-t]", b).forEach((e) => (e.textContent = k[e.dataset.t] != null ? de(k[e.dataset.t]) + "°" : "–")); $$("[data-n]", b).forEach((e) => { const x = e.dataset.n === "hum" ? { value: k.hum, unit: "%" } : exVon(k, e.dataset.n); if (!x) return; if (document.activeElement !== e || !e.zieht) e.value = x.value; e.nextElementSibling.textContent = String(e.value).replace(".", ",") + (x.unit ? " " + x.unit : ""); });
        const N = 57, a0 = Math.PI * .75, a1 = Math.PI * 1.5, q = ((k.target ?? k.min) - k.min) / Math.max(1, k.max - k.min); x.clearRect(0, 0, 616, 616); for (let i = 0; i < N; i++) { const p = i / (N - 1), a = a0 + a1 * p, an = p <= q + .001, kopf = an && (i + 1) / (N - 1) > q + .001; x.beginPath(); x.arc(308 + Math.cos(a) * 278, 308 + Math.sin(a) * 278, kopf ? 14 : 7.5, 0, 7); x.fillStyle = an ? (kopf ? "#fff" : m[2]) : "rgba(255,255,255,.2)"; x.shadowColor = m[2]; x.shadowBlur = an && k.on ? (kopf ? 34 : 16) : 0; x.globalAlpha = an && !k.on ? .45 : 1; x.fill(); } x.globalAlpha = 1; x.shadowBlur = 0; karteZeig();
      }
      $(".sw", f).onclick = () => { const k = D(); k.on = !k.on; if (k.on && k.mode === "off") k.mode = k.lastMode || "cool"; zeig(); klimaTu(k, "power", k.on); };
      const mitEx = (k, eid, wert, neu) => { const e = exVon(k, eid); if (!e || !k.can) return; Object.assign(e, neu); zeig(); klimaTu(k, "extra", { id: eid, value: wert }); };
      $$("button[data-t]", b).forEach((c) => (c.onclick = () => { const k = D(), w = c.dataset.t; if (!k.can) return; k[w] = Math.min(k.max, Math.max(k.min, Math.round(((k[w] ?? 21) + c.dataset.d * k.step) / k.step) * k.step)); if (w === "low") k.high = Math.max(k.high, k.low + k.step); else k.low = Math.min(k.low, k.high - k.step); halt(id, 6000); zeig(); sendB[w](k[w]); }));
      $$("[data-n]", b).forEach((e) => { e.oninput = () => { e.zieht = true; const x = e.nextElementSibling, u = e.dataset.n === "hum" ? "%" : exVon(D(), e.dataset.n)?.unit; x.textContent = String(e.value).replace(".", ",") + (u ? " " + u : ""); }; e.onchange = () => { e.zieht = false; const k = D(), v = +e.value; if (!k.can) return zeig(); if (e.dataset.n === "hum") { k.hum = v; zeig(); klimaTu(k, "humidity", v); } else mitEx(k, e.dataset.n, v, { value: v }); }; });
      $$(".chip[data-w]", b).forEach((c) => (c.onclick = () => {
        const k = D(), { w, v } = c.dataset; if (w === "swing") { k.swing = v; zeig(); return klimaTu(k, "swing", v); } if (w === "extra") return mitEx(k, v, !exVon(k, v)?.on, { on: !exVon(k, v)?.on }); if (w === "wahl") return mitEx(k, c.dataset.e, v, { value: v });
        if (w === "mode") { k.mode = v; k.on = true; zeig(); return klimaTu(k, "mode", v); } if (w === "fan") { k.fan = v; zeig(); return klimaTu(k, "fan", v); }
        if (w === "timer") { k.timer = +v ? Date.now() + v * 60000 : 0; k.timerMin = +v; zeig(); return klimaTu(k, "timer", +v); } if (w === "air") { k.airOn = !k.airOn; zeig(); return klimaTu(k, "air", k.airOn); }
        if (w === "preset") { const n = k.preset === v ? k.presetModes.find((p) => /^(none|normal|home)$/i.test(p)) || "none" : v; k.preset = n; zeig(); return klimaTu(k, "preset", n); }
        const s = schwenk(k), an = !s[v];
        if (k.swingHModes?.length && v === "h") { const n = an ? k.swingHModes.find((m) => !AUS.test(m)) : k.swingHModes.find((m) => AUS.test(m)); k.swingH = n; zeig(); return n != null && klimaTu(k, "swingH", n); }
        const V = v === "v" ? an : s.v, H = v === "h" ? an : s.h, such = (r) => k.swingModes.find((m) => r.test(m)), n = k.swingHModes?.length ? (an ? such(/^(swing|on|vertical|auto)$/i) || k.swingModes.find((m) => !AUS.test(m)) : such(AUS)) : V && H ? such(/both|3d/i) || such(/vert/i) : V ? such(/^vert/i) || such(/^(on|swing|auto)$/i) : H ? such(/horiz/i) : such(AUS); if (n != null) { k.swing = n; zeig(); klimaTu(k, "swing", n); }
      }));
      $$(".raumw", b).forEach((c) => (c.onclick = () => { klimaWahl(c.dataset.r); klimaFenster(c.dataset.r); }));
      const t = (v) => { const k = D(); if (!k.can) return; k.target = Math.min(k.max, Math.max(k.min, Math.round(v / k.step) * k.step)); halt(id, 6000); zeig(); send(k.target); }; $(".m", rad).onclick = () => t(D().target - D().step); $(".p", rad).onclick = () => t(D().target + D().step);
      rad.onkeydown = (e) => { const s = { ArrowUp: 1, ArrowRight: 1, ArrowDown: -1, ArrowLeft: -1 }[e.key]; if (s) { e.preventDefault(); t(D().target + s * D().step); } };
      const dreh = (e) => { const k = D(), r = rad.getBoundingClientRect(); let a = Math.atan2(e.clientY - r.top - r.height / 2, e.clientX - r.left - r.width / 2) - Math.PI * .75; while (a < 0) a += Math.PI * 2; if (a > Math.PI * 1.5) a = a > Math.PI * 1.75 ? 0 : Math.PI * 1.5; t(k.min + a / (Math.PI * 1.5) * (k.max - k.min)); };
      rad.onpointerdown = (e) => { if (e.target.closest("button")) return; const r = rad.getBoundingClientRect(), q = Math.hypot(e.clientX - r.left - r.width / 2, e.clientY - r.top - r.height / 2); if (q < r.width * .3) return; rad.setPointerCapture(e.pointerId); dreh(e); rad.onpointermove = dreh; }; rad.onpointerup = rad.onpointercancel = () => (rad.onpointermove = null);
      const esc1 = (e) => e.key === "Escape" && zu(); function zu() { S.offen = null; b.hidden = true; los(b); b.innerHTML = ""; removeEventListener("keydown", esc1); document.body.classList.remove("blattauf"); } $(".zu", b).onclick = zu; b.onclick = (e) => e.target === b && zu(); addEventListener("keydown", esc1); document.body.classList.add("blattauf"); S.offen = zeig; zeig();
    }

    // ---------- Laden ----------
    let laedt = false, wxAt = 0, tot = false;
    async function laden() {
      if (laedt || tot) return; laedt = true;
      try {
        const alt = new Map((S.d?.devices || []).map((d) => [d.id, d])), n = await o.get(P.home);
        // Gerade bedientes Gerät: eigenen Stand behalten, bis Home Assistant nachgekommen ist
        n.devices = n.devices.map((d) => { const a = alt.get(d.id); return a && haelt(d.id) ? a : a?.lastMode ? { ...d, lastMode: a.lastMode } : d; });
        S.d = n; sammlung(n.sammlung, o.art); FARBEN.rollo = n.shutter; FARBEN.rahmen = n.frame; FARBEN.glas = n.glass; if (S.raum && !n.rooms.some((r) => r.name === S.raum)) S.raum = "";
        if (!S.li && n.devices.some((d) => d.kind === "light")) S.li = await o.get(P.lights).catch(() => null);
        hinten(); leiste(); kopf(); karten(); S.offen?.(); o.ok?.();
      } catch (e) { o.offline?.(e.message); } laedt = false;
    }
    async function musikLaden() { if (Date.now() < S.muHalt || tot) return; try { const m = await o.get(P.music); if (Date.now() < S.muHalt) return; S.mu = m; if (S.d) karten(); } catch {} }
    async function wetterLaden() { if (Date.now() - wxAt < (S.wx?.every || 5) * 60000 - 2000) return; wxAt = Date.now(); try { S.wx = await o.get(P.wx); wxDefs(); kopf(); } catch { wxAt = Date.now() - Math.max(0, (S.wx?.every || 5) - 1) * 60000; } }
    // Kalender: die nächsten 31 Tage für die Start-Karte, alle 2 Minuten und nach jeder Änderung
    let kalAt = 0; async function kalLaden(jetzt) { if (!window.HCKal || !o.onCalendar || (!jetzt && Date.now() - kalAt < 118000)) return; kalAt = Date.now(); try { const [a, b] = HCKal.spanne(31), vorher = !!S.kal?.calendars.length; S.kal = await o.get(`${P.calendar}?from=${a}&to=${b}`); o.kalDa?.(!!S.kal.calendars.length); if (vorher !== !!S.kal.calendars.length) S.sig = ""; karten(); } catch { /* beim nächsten Mal */ } }
    const sichtbar = () => !document.hidden && root.offsetParent !== null;
    kopf(); schleife(); wetterLaden(); musikLaden().then(laden).then(() => kalLaden());
    const T1 = setInterval(() => { kopf(); if (sichtbar()) { laden(); wetterLaden(); kalLaden(); } }, o.takt || 5000), T2 = setInterval(() => { if (sichtbar()) musikLaden(); }, 4000);
    document.addEventListener("visibilitychange", () => { if (sichtbar()) { laden(); musikLaden(); } });
    return { laden, musikLaden, geh, hinten, wetterNeu: () => { wxAt = 0; wetterLaden(); }, kalNeu: () => kalLaden(true), raum: () => S.raum, S, bewegt, startKarten: () => { if (!S.d) return []; const r = S.raum, s = S.d.start; S.raum = ""; S.d.start = null; try { return auswahl().flatMap((x) => x.ids || [kurzKey(x.key)]); } finally { S.raum = r; S.d.start = s; } }, raumKarten: (n) => { if (!S.d) return { auto: [], jetzt: [] }; const r = S.raum, L = () => auswahl().map((x) => kurzKey(x.key)); S.raum = n; try { S.nurAuto = true; const auto = L(); S.nurAuto = false; return { auto, jetzt: L() }; } finally { S.raum = r; S.nurAuto = false; } }, klimaFenster, neu: () => { S.sig = ""; S.libs = null; karten(); }, ende: () => { tot = true; clearInterval(T1); clearInterval(T2); } };
  }

  // ==================== Kamera-Seite ====================
  // Ohne eigene Anordnung: eine große, daneben die anderen. Mit „Bewegen“ festgesetzt: Reihenfolge und Größe je Kamera (w = Breite in Zwölfteln, r = Höhe in % der Breite).
  const mvAlle = () => (typeof HOME !== "undefined" && HOME?.bewegt?.("*")) || "50";   // Bewegungsstärke für Bilder ohne eigenes Gerät
  function kameras(root, { list, cam, admin, start, neu: gefunden = [], dazu, raeume = [], onDevices, cams = null, anzeige = {}, sichern }) {
    window.HCOrdnen?.stopp(); root.classList.add("hc2"); los(root); schleife(); let h = Math.max(0, list.findIndex((k) => k.id === start)); clearInterval(root._t); root._ro?.disconnect();
    const schmal = () => matchMedia("(max-width:700px)").matches, grenz = (v, a, b) => Math.min(b, Math.max(a, Math.round(v))), M = new Map(), kamEl = () => $$(".kam[data-i]", root), kamId = (c) => list[+c.dataset.i].id;
    const masse = (c, w, r) => { w = schmal() ? (w <= 8 ? 6 : 12) : grenz(w, 3, 12); r = grenz(r, 25, 160); M.set(kamId(c), { w, r }); zeigMass(c, w, r); }, zeigMass = (c, w, r) => { c.style.setProperty("--kw", w); c.style.setProperty("--kh", r); c.classList.toggle("klein", w <= 6); };
    // Reihen sind 4 px hoch: So rücken kleine Fenster lückenlos neben große
    const packen = () => { if (!$(".kameras.frei", root)) return; for (const c of kamEl()) c.style.gridRowEnd = "span " + Math.ceil((c.offsetHeight + 16) / 4); };
    const mal = () => {
      const frei = Array.isArray(cams) && cams.length, pos = new Map((cams || []).map((c, i) => [c.id, i])), folge = frei ? [...list.keys()].sort((a, b) => (pos.get(list[a].id) ?? 99) - (pos.get(list[b].id) ?? 99)) : [h, ...list.keys()].filter((i, n, a) => list[i] && a.indexOf(i) === n);
      los(root); kamWeg(root); root.innerHTML = `<div class="kamkopf g"><div class="licht"></div><canvas data-fit="1.1" data-mv="${mvAlle()}"></canvas><div class="kamt"><b>Kameras</b><small>${list.length ? `<span>${list.length}</span> <span>verbunden</span>, <span>${list.filter((k) => k.ok).length}</span> <span>online</span>` : "Noch keine Kamera verbunden"}${gefunden.length ? `, <span class="kamneu"><span>${gefunden.length}</span> <span>neu gefunden</span></span>` : ""}</small></div><div class="chips kamk">${list.length && sichern && anzeige.ich ? `<button class="chip" data-bew>${ic("hoch")}<span>Bewegen</span></button>` : ""}${admin ? `<button class="chip on" data-dazu>${ic("plus")}<span>Kamera hinzufügen</span></button>` : ""}</div></div><div class="kameras${frei ? " frei" : ""}">${folge.map((i, n) => `<article class="kam g${n || frei ? "" : " haupt"}" data-i="${i}"><div class="bild" data-id="${esc(list[i].id)}"><span class="rec">Live</span><time></time></div><div class="fuss"><div><b>${esc(list[i].name)}</b><small>${esc(list[i].room || "")}</small></div>${akku(list[i].battery)}</div></article>`).join("")}${!list.length && admin ? `<article class="kam g leer"><div class="bild"><span>${ic("camera")}<b>Noch keine Kamera</b><small>Tippe oben auf „Kamera hinzufügen“. Dort steht Schritt für Schritt, wie es geht.</small></span></div></article>` : ""}</div>`;
      drei($(".kamkopf canvas", root), "cam", () => ({ on: true })); schein($(".kamkopf", root), "#ff5a48", .4); const d = $("[data-dazu]", root), b = $("[data-bew]", root); if (d) d.onclick = hinzu; if (b) b.onclick = bewegen;
      if (frei) kamEl().forEach((c) => { const m = cams[pos.get(kamId(c))] || { w: 6, r: 56 }; M.set(kamId(c), { w: m.w, r: m.r }); zeigMass(c, m.w, m.r); });
      kamEl().forEach((c) => (c.onclick = () => { if (HCOrdnen.laeuft()) return; if ($(".kameras.frei", root)) { c.classList.toggle("gross"); packen(); if (c.classList.contains("gross")) c.scrollIntoView({ block: "nearest", behavior: "smooth" }); return; } if (c.classList.contains("haupt")) return; h = +c.dataset.i; mal(); }));
      root._ro?.disconnect(); root._ro = new ResizeObserver(() => packen()); root._ro.observe($(".kameras", root)); packen();
      let n = 0; const neu = () => { if (document.hidden || root.offsetParent === null) return; n++; $$(".bild[data-id]", root).forEach(async (b, i) => { if (i && n % 3 !== 1) return; if (await kamHol(b, cam(b.dataset.id)) != null) $("time", b).textContent = uhr(b.vom, true); }); }; clearInterval(root._t); root._t = setInterval(neu, 2000); neu();
    };
    function bewegen() {
      const R = $(".kameras", root), vorher = cams;
      // Aus der automatischen Ansicht heraus: jedes Fenster fängt so groß an, wie es gerade zu sehen ist
      if (!R.classList.contains("frei")) { const ist = kamEl().map((c) => { const b = $(".bild", c).getBoundingClientRect(); return [c, c.classList.contains("haupt") && !schmal() && list.length > 1 ? 8 : schmal() || list.length === 1 ? 12 : 4, b.height / b.width * 100]; }); R.classList.add("frei"); kamEl().forEach((c) => c.classList.remove("haupt")); ist.forEach(([c, w, r]) => masse(c, w, r)); }
      kamEl().forEach((c) => c.classList.remove("gross")); const stand = () => kamEl().map((c) => ({ id: kamId(c), ...M.get(kamId(c)) })), setz = async (fuer, wert) => { const n = await sichern({ fuer, cams: wert }); cams = n === undefined ? wert : n; };
      HCOrdnen.an({ raster: R, karten: kamEl, packen, anzeige, hinweis: "Fenster ziehen zum Verschieben, am Rand ziehen für die Größe",
        groesse: {
          start: (c) => { const b = $(".bild", c), m = M.get(kamId(c)); return { ...m, col: (R.clientWidth + 16) / 12, h: b.offsetHeight, rand: c.offsetWidth - b.offsetWidth, breite: c.offsetWidth }; },
          zieh: (c, s, k, dx, dy) => { const b = s.breite + (k.includes("r") ? dx : k === "l" ? -dx : 0), w = k === "u" ? s.w : (b + 16) / s.col; masse(c, w, s.r); if (k.includes("u")) masse(c, M.get(kamId(c)).w, (s.h + dy) / ($(".bild", c).offsetWidth || 1) * 100); },
          taste: (c, dw, dr) => { const m = M.get(kamId(c)); masse(c, schmal() && dw ? (dw > 0 ? 12 : 6) : m.w + dw, m.r + dr * 4); },
        },
        fertig: async (fuer) => { await setz(fuer, stand()); mal(); }, zuruecksetzen: async (fuer) => { await setz(fuer, null); mal(); }, zurueck: () => { cams = vorher; mal(); } });
    }
    // Schritt für Schritt: verbinden, einschalten, Raum festlegen
    function hinzu() {
      const raum = (k, r = "") => `<select data-raum aria-label="Raum für ${esc(k.name)}"><option value="">Raum wählen</option>${raeume.map((n) => `<option value="${esc(n)}"${n === r ? " selected" : ""} data-noi18n>${esc(n)}</option>`).join("")}</select>`;
      const zeile = (k, i, neu) => `<div class="lkz g kamz" data-${neu ? "neu" : "da"}="${i}"><i>${ic("camera")}</i><div><b data-noi18n>${esc(k.name)}</b><small>${neu ? "In Home Assistant gefunden, hier noch aus" : "Eingeschaltet"}</small></div>${raum(k, k.room)}${neu ? `<button class="chip on">Einschalten</button>` : ""}</div>`;
      const w = blatt("Kamera hinzufügen", "Drei Schritte, jeder nur einmal je Kamera", `<ol class="schritte"><li><b>In Home Assistant verbinden</b><p>Öffne in Home Assistant „Einstellungen → Geräte & Dienste → Integration hinzufügen“ und suche den Hersteller deiner Kamera, zum Beispiel UniFi Protect, Reolink oder ONVIF.</p></li>
        <li><b>In Home Control einschalten</b><p>Verbinden allein reicht nicht: Home Control zeigt nur Kameras, die du hier einschaltest. Wähle den Raum und tippe auf „Einschalten“.</p>${gefunden.length ? `<div class="lkliste">${gefunden.map((k, i) => zeile(k, i, true)).join("")}</div>` : `<p class="kamnix">Gerade ist keine neue Kamera da. Hast du sie eben erst verbunden, tippe auf „Neu suchen“.</p>`}<div class="chips"><button class="chip" data-such>${ic("refresh")}<span>Neu suchen</span></button><button class="chip" data-ger>${ic("plug")}<span>Alle Geräte ansehen</span></button></div></li>
        <li><b>Raum festlegen</b><p>Die Kamera erscheint in diesem Raum und nur bei Personen, die den Raum sehen dürfen. Das stellst du unter „Mehr → Personen“ ein.</p>${list.length ? `<div class="lkliste">${list.map((k, i) => zeile(k, i, false)).join("")}</div>` : ""}</li></ol>`);
      $("[data-such]", w).onclick = async (e) => { e.currentTarget.disabled = true; await dazu(); }; $("[data-ger]", w).onclick = () => { schliess(); onDevices?.(); };
      $$("[data-neu]", w).forEach((z) => ($("button", z).onclick = async (e) => { const b = e.currentTarget; b.disabled = true; try { await dazu(gefunden[+z.dataset.neu], $("select", z).value); } catch (x) { b.disabled = false; alert(x.message); } }));
      $$("[data-da] select", w).forEach((s) => (s.onchange = async () => { const k = list[+s.closest("[data-da]").dataset.da]; try { await dazu(k, s.value); } catch (x) { alert(x.message); } }));
    }
    mal(); return { hinzu };
  }
  return { sammlung, vorschau, FARBEN, blatt, schliess, FESTE, GERAET, mount, kameras, bewegSetz, bildEl, stand3d, autoArt, kann, karte, schein, schalter, setSw, regler, akku, ic, txt, esc, el, drei, los, schleife, bereit, raumIcon };
})();
