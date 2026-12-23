// Home Control – © 2026 Niko.T (github.com/niko-apps) · MIT-Lizenz
// Neues Haus aus wenigen Angaben: Wohnung, Einfamilienhaus, Doppelhaus, Reihenhaus oder Mehrfamilienhaus.
// Legt Räume, Türen, Fenster und Treppen auf ALLEN Stockwerken an, dazu Grundstück, Bäume und Stellplatz.
// Maße in Metern: x = entlang der Straße (0 = links), y = 0 hinten (Garten) … Tiefe vorne (Straße).
// Danach lässt sich alles in „Räume bauen“ und im 3D-Haus weiter anpassen. t() übersetzt die Raumnamen.

import { innenmass, AUSSEN } from "./grundriss.js";
const r2 = (v) => Math.round(v * 100) / 100, grenz = (v, a, b, sonst) => Math.max(a, Math.min(b, Number.isFinite(Number(v)) ? Number(v) : sonst));
const rect = (x0, y0, x1, y1) => [[r2(x0), r2(y0)], [r2(x1), r2(y0)], [r2(x1), r2(y1)], [r2(x0), r2(y1)]];
export const TYPEN = {
  efh: { name: "Einfamilienhaus", icon: "🏡", w: 10, d: 9, upper: 1, attic: true, cellar: true, roof: "sattel" },
  doppel: { name: "Doppelhaushälfte", icon: "🏘", w: 7.5, d: 10, upper: 1, attic: true, cellar: true, roof: "sattel" },
  reihen: { name: "Reihenhaus", icon: "🏘", w: 6, d: 10.5, upper: 1, attic: true, cellar: true, roof: "sattel" },
  mfh: { name: "Mehrfamilienhaus", icon: "🏢", w: 19, d: 11, upper: 2, attic: false, cellar: true, roof: "sattel" },
  wohnung: { name: "Wohnung", icon: "🚪", w: 10.5, d: 8.5, upper: 0, attic: false, cellar: false, roof: "ohne" },
};
// Raumart → Bodenbelag und Fenster (Breite, Brüstung, Höhe)
const ART = {
  living: ["wood", 2.2, 0.05, 2.15], dining: ["wood", 1.6, 0.05, 2.15], kitchen: ["tile", 1.3, 1.05, 1.15], bath: ["tile", 0.8, 1.2, 0.95], bedroom: ["wood", 1.4, 0.9, 1.3], kidroom: ["wood", 1.4, 0.9, 1.3],
  office: ["wood", 1.2, 0.9, 1.3], hall: ["stone", 0], laundry: ["tile", 0.8, 1.2, 0.8], storage: ["concrete", 0.7, 1.4, 0.6], hobby: ["concrete", 0.9, 1.3, 0.6], wardrobe: ["wood", 0.8, 0.9, 1.3],
};

export function generateHouse(o = {}) {
  const type = TYPEN[o.type] ? o.type : o.flats > 1 ? "mfh" : "efh", V = TYPEN[type], t = o.t || ((x) => x);
  const frei = !!(o.leer || o.plan), W = r2(grenz(o.width ?? o.length, frei ? 3 : type === "mfh" ? 9 : 4.8, 60, V.w)), D = r2(grenz(o.depth, frei ? 3 : 5.5, frei ? 60 : 30, V.d));
  const upper = type === "wohnung" ? 0 : Math.round(grenz(o.upper, 0, 6, V.upper)), attic = type !== "wohnung" && !!(o.attic ?? V.attic) && !["flach", "ohne", "pult"].includes(o.roof || V.roof), cellar = type !== "wohnung" && !!(o.cellar ?? V.cellar);
  const floors = [], used = new Set(), wand = { left: !!o.neighbors?.left, right: !!o.neighbors?.right };
  const id = (name) => { let k = String(name).toLowerCase().replace(/ä/g, "ae").replace(/ö/g, "oe").replace(/ü/g, "ue").replace(/ß/g, "ss").normalize("NFKD").replace(/[^a-z0-9]+/g, "_").replace(/^_|_$/g, "").slice(0, 34) || "raum", n = k, i = 2; while (used.has(n)) n = `${k}_${i++}`; used.add(n); return n; };
  const geschoss = (kurz, name, level, mehr = {}) => { const f = { id: kurz, name: t(name), level, height: level < 0 ? 2.2 : 2.5, rooms: [], doors: [], windows: [], stairs: [], ...mehr }; used.add(kurz); floors.push(f); return f; };
  const raum = (f, name, art, shape, extra = {}) => { const n = extra.nr ? `${t(name)} ${extra.nr}` : t(name); const r = { id: id(n), name: n, kind: extra.kind || (art === "hall" ? "corridor" : "room"), visible: extra.visible !== false, type: art, haAreas: [], devices: [], shapes: [Array.isArray(shape[0][0]) ? shape[0] : shape], floor: extra.floor || ART[art]?.[0] || "wood" }; f.rooms.push(r); return r; };
  const tuer = (f, x, y, dir, len = 0.9, mehr = {}) => f.doors.push({ x: r2(x), y: r2(y), len, dir, ...mehr });
  const fenster = (f, x, y, dir, len, sill = 0.9, h = 1.3) => { if (len > 0.3) f.windows.push({ x: r2(x), y: r2(y), len: r2(len), dir, sill, h }); };
  // Fenster eines Raums an einer Außenseite: Mitte und Breite passen sich der Wand an
  const licht = (f, art, seite, a, b, wie = {}) => {
    if ((seite === "left" || seite === "right") && wand[seite]) return;
    const [, len0, sill, h] = ART[art] || ART.bedroom, L = b - a; if (!len0 || L < 0.9) return; const oben = f.level > 0 && sill < 0.2, kg = f.level < 0;
    const n = !kg && L > 5.2 ? 2 : 1, len = Math.min(kg ? 0.8 : wie.len || len0, L / n - 0.5), s = kg ? 1.55 : oben ? 0.9 : sill, hh = kg ? 0.5 : oben ? 1.3 : h;
    for (let i = 0; i < n; i++) { const m = a + L * (i + 0.5) / n; if (seite === "back" || seite === "front") fenster(f, m, seite === "back" ? 0 : D, "h", len, s, hh); else fenster(f, seite === "left" ? 0 : W, m, "v", Math.min(len, 1.3), Math.max(s, 0.9), 1.3); }
  };
  let haustuer = W / 2, terrasse = [0, W];

  // ---------- Wohnung in einem Rechteck: Mittelflur, Zimmer nach hinten und vorne ----------
  // eingang: "left" | "right" (vom Treppenhaus) oder "front" (eigene Haustür)
  function wohnung(f, x0, x1, eingang, zimmer, p = {}) {
    const L = x1 - x0, fl = 1.25, ym = r2(D * 0.54), y0 = r2(ym - fl / 2), y1 = r2(ym + fl / 2), nr = p.nr;
    const hinten = [["Wohnzimmer", "living", 1.6]], vorne = [["Küche", "kitchen", 1], ["Bad", "bath", 0.75]];
    if (zimmer >= 2) hinten.push(["Schlafzimmer", "bedroom", 1.15]); if (zimmer >= 3) vorne.push(["Kinderzimmer", "kidroom", 1.05]); if (zimmer >= 4) hinten.push([zimmer > 4 || L > 11 ? "Kinderzimmer 2" : "Büro", zimmer > 4 || L > 11 ? "kidroom" : "office", 1]); if (zimmer >= 5) vorne.push(["Büro", "office", 0.95]);
    if (eingang === "front") vorne.splice(1, 0, ["Eingang", "hall", 0.62]);
    if (eingang === "left") { hinten.reverse(); vorne.reverse(); }
    raum(f, "Flur", "hall", rect(x0, y0, x1, y1), { nr });
    for (const [liste, ya, yb, wandY, seite] of [[hinten, 0, y0, y0, "back"], [vorne, y1, D, y1, "front"]]) {
      const summe = liste.reduce((s, z) => s + z[2], 0); let x = x0;
      liste.forEach(([name, art, g], i) => {
        const xe = i === liste.length - 1 ? x1 : r2(x + L * g / summe), m = (x + xe) / 2; raum(f, name, art, rect(x, ya, xe, yb), { nr });
        tuer(f, art === "living" ? m : m, wandY, "h", art === "living" ? 1.3 : 0.85);
        if (name === "Eingang") { haustuer = m; tuer(f, m, D, "h", 1, { h: 2.1 }); } else licht(f, art, seite, x, xe);
        if (x === 0 && x0 === 0 && art !== "bath") licht(f, art === "living" ? "bedroom" : art, "left", ya, yb); if (xe === W && x1 === W && art !== "bath") licht(f, art === "living" ? "bedroom" : art, "right", ya, yb);
        if (art === "living" && !f.level) terrasse = [x, xe]; x = xe;
      });
    }
    if (eingang === "left") tuer(f, x0, ym, "v", 0.95); if (eingang === "right") tuer(f, x1, ym, "v", 0.95);
  }

  // ---------- Haus für eine Familie: Flur mit Treppe in der Mitte, bei schmalen Häusern an der Seite ----------
  function familie() {
    const schmal = W < 7.4, vt = r2(Math.max(4.15, Math.min(D * (schmal ? 0.53 : 0.47), D - 3))), ym = r2(D - vt), fb = schmal ? 2.05 : 2.35, rb = schmal ? 0 : r2(Math.max(2.3, Math.min(3.3, W * 0.29)));
    const hx1 = schmal ? fb : r2(W - rb), hx0 = r2(hx1 - fb), tl = Math.min(3.2, vt - 1.05), T = schmal ? { x0: 0.08, x1: 1 } : { x0: r2(hx1 - 1), x1: r2(hx1 - 0.08) }, treppe = { ...T, y0: r2(ym + 1.05), y1: r2(ym + 1.05 + tl - 0.1), top: "y0" };
    const gang = schmal ? 1 + (fb - 1) / 2 : hx0 + (fb - 1) / 2;      // Mitte des Wegs neben der Treppe
    const eg = geschoss("eg", "Erdgeschoss", 0); haustuer = gang;
    raum(eg, "Flur", "hall", rect(hx0, ym, hx1, D)); tuer(eg, gang, D, "h", 1, { h: 2.1 });
    const teilen = W > 8.4, xt = teilen ? r2(W * 0.6) : W;
    raum(eg, "Wohnzimmer", "living", rect(0, 0, xt, ym)); licht(eg, "living", "back", 0, xt, { len: 2.4 }); licht(eg, "bedroom", "left", 0, ym); terrasse = [0, xt];
    if (teilen) { raum(eg, "Esszimmer", "dining", rect(xt, 0, W, ym)); licht(eg, "dining", "back", xt, W); licht(eg, "bedroom", "right", 0, ym); tuer(eg, xt, ym / 2, "v", 1.9, { open: true }); } else licht(eg, "bedroom", "right", 0, ym);
    tuer(eg, Math.min(xt - 0.6, hx0 + 0.65), ym, "h", 0.95);
    if (schmal) {        // Küche neben dem Flur, Gäste-WC vorne am Eingang
      const wc = W - fb > 3.4; const kx = fb, wx = r2(fb + 1.25), wy = r2(D - 1.75);
      raum(eg, "Küche", "kitchen", wc ? [[kx, ym], [W, ym], [W, D], [wx, D], [wx, wy], [kx, wy]] : rect(kx, ym, W, D)); licht(eg, "kitchen", "front", wc ? wx : kx, W); tuer(eg, kx, ym + 0.55, "v", 0.85);
      if (wc) { raum(eg, "Gäste-WC", "bath", rect(kx, wy, wx, D)); tuer(eg, kx, D - 0.75, "v", 0.75); licht(eg, "bath", "front", kx, wx, { len: 0.5 }); }
    } else {
      const wx = r2(hx0 - 1.3), wy = r2(D - 1.9), wc = hx0 > 3.4;
      raum(eg, "Küche", "kitchen", wc ? [[0, ym], [hx0, ym], [hx0, wy], [wx, wy], [wx, D], [0, D]] : rect(0, ym, hx0, D)); licht(eg, "kitchen", "front", 0, wc ? wx : hx0); licht(eg, "kitchen", "left", ym, D); tuer(eg, hx0, ym + 1.15, "v", 0.9);
      if (wc) { raum(eg, "Gäste-WC", "bath", rect(wx, wy, hx0, D)); tuer(eg, hx0, D - 0.8, "v", 0.75); licht(eg, "bath", "front", wx, hx0, { len: 0.6 }); }
      raum(eg, rb > 2.7 ? "Büro" : "Hauswirtschaftsraum", rb > 2.7 ? "office" : "laundry", rect(hx1, ym, W, D)); tuer(eg, hx1, ym + 0.52, "v", 0.85); licht(eg, "office", "front", hx1, W); licht(eg, "office", "right", ym, D);
    }
    let kind = 1;
    for (let k = 1; k <= upper; k++) {
      const f = geschoss(k === 1 ? "og" : "og" + k, k === 1 ? "Obergeschoss" : `${k}. Obergeschoss`, k); f.stairs.push({ ...treppe });
      const xs = schmal ? r2(W * 0.52) : r2((hx0 + hx1) / 2), Z = k === 1 ? ["Schlafzimmer", "bedroom"] : ["Gästezimmer", "bedroom"];
      if (schmal) {        // Flur mit Querstück, Bad innen, Zimmer nach vorne
        const q = r2(ym + 1.02), by = r2(q + Math.max(1.9, (vt - 1.02) * 0.4));
        raum(f, "Flur oben", "hall", [[0, ym], [W, ym], [W, q], [fb, q], [fb, D], [0, D]], k > 1 ? { nr: k } : {});
        raum(f, "Bad", "bath", rect(fb, q, W, by), k > 1 ? { nr: k } : {}); tuer(f, fb + 0.6, q, "h", 0.8); licht(f, "bath", "right", q, by);
        raum(f, "Kinderzimmer", "kidroom", rect(fb, by, W, D), { nr: kind > 1 ? kind : 0 }); kind++; tuer(f, fb, by + 0.6, "v", 0.85); licht(f, "kidroom", "front", fb, W); licht(f, "hall", "front", 0, fb); fenster(f, gang, D, "h", 0.7);
      } else {
        raum(f, "Flur oben", "hall", rect(hx0, ym, hx1, D), k > 1 ? { nr: k } : {}); fenster(f, gang, D, "h", 0.9);
        raum(f, "Kinderzimmer", "kidroom", rect(0, ym, hx0, D), { nr: kind > 1 ? kind : 0 }); kind++; licht(f, "kidroom", "front", 0, hx0); licht(f, "kidroom", "left", ym, D); tuer(f, hx0, ym + 1.15, "v", 0.85);
        raum(f, "Bad", "bath", rect(hx1, ym, W, D), k > 1 ? { nr: k } : {}); licht(f, "bath", "front", hx1, W); licht(f, "bath", "right", ym, D); tuer(f, hx1, ym + 0.52, "v", 0.8);
      }
      raum(f, Z[0], Z[1], rect(0, 0, xs, ym), k > 2 ? { nr: k - 1 } : {}); licht(f, "bedroom", "back", 0, xs); licht(f, "bedroom", "left", 0, ym); tuer(f, schmal ? xs - 0.8 : hx0 + 0.55, ym, "h", 0.85);
      raum(f, "Kinderzimmer", "kidroom", rect(xs, 0, W, ym), { nr: kind }); kind++; licht(f, "kidroom", "back", xs, W); licht(f, "kidroom", "right", 0, ym); tuer(f, schmal ? xs + 0.8 : hx1 - 0.55, ym, "h", 0.85);
    }
    if (attic) dach({ ...treppe }, schmal ? 0 : hx0, schmal ? fb : hx1, ym);
    if (cellar) {
      const kg = geschoss("kg", "Kellergeschoss", -1); eg.stairs.push({ ...treppe, material: "stone" });
      raum(kg, "Kellerflur", "hall", rect(hx0, ym, hx1, D)); const xs = schmal ? r2(Math.min(W - 1.8, fb)) : r2((hx0 + hx1) / 2);
      raum(kg, "Hobbyraum", "hobby", rect(0, 0, xs, ym), { floor: "wood" }); raum(kg, "Vorratskeller", "storage", rect(xs, 0, W, ym)); tuer(kg, schmal ? gang - 0.3 : hx0 + 0.55, ym, "h", 0.85); tuer(kg, schmal ? xs : hx1 - 0.55, schmal ? ym / 2 : ym, schmal ? "v" : "h", 0.85);
      licht(kg, "hobby", "back", 0, xs); licht(kg, "storage", "back", xs, W);
      if (schmal) { raum(kg, "Waschküche", "laundry", rect(fb, ym, W, D)); tuer(kg, fb, ym + 0.55, "v", 0.85); licht(kg, "laundry", "front", fb, W); }
      else { raum(kg, "Waschküche", "laundry", rect(0, ym, hx0, D)); tuer(kg, hx0, ym + 1.15, "v", 0.85); licht(kg, "laundry", "front", 0, hx0); raum(kg, "Heizungskeller", "storage", rect(hx1, ym, W, D)); tuer(kg, hx1, ym + 0.52, "v", 0.85); licht(kg, "storage", "front", hx1, W); }
    }
  }
  function dach(treppe, a, b, ym) {
    const f = geschoss("dg", "Dachgeschoss", upper + 1, { attic: true }); f.stairs.push(treppe);
    if (W > 7.4) { const xs = r2((a + b) / 2); raum(f, "Studio", "living", [[0, 0], [xs, 0], [xs, ym], [b, ym], [b, D], [0, D]]); raum(f, "Dachboden", "storage", [[xs, 0], [W, 0], [W, D], [b, D], [b, ym], [xs, ym]], { floor: "wood" }); tuer(f, xs, ym / 2, "v", 0.85); fenster(f, 0, D * 0.5, "v", 1.2); if (!wand.right) fenster(f, W, D * 0.5, "v", 1.2); }
    else { raum(f, "Studio", "living", rect(0, 0, W, D)); for (const s of ["left", "right"]) if (!wand[s]) fenster(f, s === "left" ? 0 : W, D * 0.35, "v", 1); }
  }

  // ---------- Mehrfamilienhaus: Treppenhaus in der Mitte, 1–2 Wohnungen je Geschoss ----------
  function mehrere() {
    const n = Math.round(grenz(o.flats, 1, 2, 2)), sb = 2.7, aw = r2(n > 1 ? (W - sb) / 2 : W - sb), sx = aw, tl = 3.2, T = { x0: r2(sx + 0.12), x1: r2(sx + 1.25), y0: r2(D * 0.36), y1: r2(D * 0.36 + tl), top: "y0" };
    const eigene = o.own ? { level: Math.round(grenz(o.own.level, 0, upper, 0)), side: n > 1 && o.own.side === "right" ? "right" : "left" } : null, zimmer = Math.round(grenz(o.rooms, 1, 5, aw > 8.5 ? 4 : 3)); let nr = 0;
    for (let k = 0; k <= upper; k++) {
      const f = k === 0 ? geschoss("eg", "Erdgeschoss", 0) : geschoss(k === 1 ? "og" : "og" + k, k === 1 ? "Obergeschoss" : `${k}. Obergeschoss`, k);
      raum(f, "Treppenhaus", "stairs", rect(sx, 0, sx + sb, D), { kind: "stairs", floor: "stone", nr: k ? k + 1 : 0 }); if (k) f.stairs.push({ ...T, material: "stone" }); fenster(f, sx + sb / 2, 0, "h", 1, 1.1, 1.2); if (k) fenster(f, sx + sb / 2, D, "h", 1.2);
      for (const seite of n > 1 ? ["left", "right"] : ["left"]) {
        nr++; const x0 = seite === "left" ? 0 : r2(sx + sb), x1 = seite === "left" ? aw : W;
        if (eigene && (eigene.level !== k || eigene.side !== seite)) { raum(f, "Wohnung", "none", rect(x0, 0, x1, D), { kind: "rented", visible: false, nr }); for (const s of ["back", "front"]) { licht(f, "bedroom", s, x0, (x0 + x1) / 2); licht(f, "bedroom", s, (x0 + x1) / 2, x1); } tuer(f, seite === "left" ? aw : r2(sx + sb), D * 0.54, "v", 0.95); }
        else wohnung(f, x0, x1, seite === "left" ? "right" : "left", zimmer, { nr: eigene ? 0 : nr });
      }
    }
    haustuer = sx + sb - 0.75; tuer(floors[0], haustuer, D, "h", 1.1, { h: 2.1 });
    if (attic) { const f = geschoss("dg", "Dachgeschoss", upper + 1, { attic: true }); f.stairs.push({ ...T, material: "stone" }); raum(f, "Dachboden", "storage", rect(0, 0, W, D), { floor: "wood" }); }
    if (cellar) {
      const kg = geschoss("kg", "Kellergeschoss", -1); floors.find((f) => !f.level).stairs.push({ ...T, material: "stone" }); raum(kg, "Kellertreppe", "stairs", rect(sx, 0, sx + sb, D), { kind: "stairs", floor: "stone" });
      const ym = r2(D * 0.54), y0 = r2(ym - 0.65), y1 = r2(ym + 0.65); let i = 0;
      for (const [x0, x1] of n > 1 ? [[0, aw], [r2(sx + sb), W]] : [[0, aw]]) { raum(kg, "Kellerflur", "hall", rect(x0, y0, x1, y1), { floor: "concrete", nr: x0 ? 2 : 0 }); tuer(kg, x0 ? x0 : x1, ym, "v", 0.95); const m = r2((x0 + x1) / 2); for (const [a, b] of [[x0, m], [m, x1]]) for (const [ya, yb, yw, s] of [[0, y0, y0, "back"], [y1, D, y1, "front"]]) { const letzte = ++i === (n > 1 ? 8 : 4); raum(kg, letzte ? "Waschküche" : "Keller", letzte ? "laundry" : "storage", rect(a, ya, b, yb), { nr: letzte ? 0 : i }); tuer(kg, (a + b) / 2, yw, "h", 0.85); licht(kg, "storage", s, a, b); } }
    }
  }

  // ---------- Selbst zeichnen oder vom Bauplan: je Stockwerk die erkannten Räume, sonst ein großer Raum ----------
  function offen() {
    const P = o.plan || {}, stufen = [...(cellar ? [-1] : []), 0, ...Array.from({ length: upper }, (_, i) => i + 1), ...(attic ? [upper + 1] : [])], treppen = {};
    for (const l of stufen) {
      const dg = attic && l === upper + 1, p = P[l], name = l < 0 ? "Kellergeschoss" : !l ? (type === "wohnung" ? "Wohnung" : "Erdgeschoss") : dg ? "Dachgeschoss" : l === 1 ? "Obergeschoss" : `${l}. Obergeschoss`, f = geschoss(l < 0 ? "kg" : !l ? "eg" : dg ? "dg" : l === 1 ? "og" : "og" + l, name, l, dg ? { attic: true } : {});
      if (p) { f.rooms = p.floor.rooms.map((r) => ({ ...r, id: id(r.name), haAreas: [], devices: [], fertig: true })); f.doors = p.floor.doors.map((d) => ({ ...d })); f.windows = p.floor.windows.map((w) => ({ ...w })); treppen[l] = p.treppen || []; }
      else raum(f, l < 0 ? "Kellerraum" : dg ? "Dachboden" : "Raum", l < 0 || dg ? "storage" : "none", rect(0, 0, W, D), dg ? { floor: "wood" } : { nr: l > 0 ? l + 1 : 0 });
    }
    // Treppen stehen im oberen Stockwerk: zuerst die vom Plan darunter, sonst die vom Plan darüber
    for (let i = 1; i < floors.length; i++) { const q = treppen[floors[i - 1].level]?.length ? treppen[floors[i - 1].level] : treppen[floors[i].level] || []; const s = q[0] || floors[i - 1].stairs[0]; if (s) floors[i].stairs.push({ x0: s.x0, x1: s.x1, y0: s.y0, y1: s.y1, top: s.top, ...(floors[i].level === 0 ? { material: "stone" } : {}) }); }
    const eg = floors.find((f) => !f.level), vorn = eg.doors.find((d) => d.dir === "h" && d.y > D - 0.1);
    if (vorn) haustuer = vorn.x; else if (!eg.doors.some((d) => d.h)) { const fl = eg.rooms.find((r) => r.type === "hall" && r.shapes.some((s) => s.some((q) => q[1] > D - 0.5))), xs = fl ? fl.shapes.flat().filter((q) => q[1] > D - 0.5).map((q) => q[0]) : []; haustuer = xs.length ? (Math.min(...xs) + Math.max(...xs)) / 2 : W / 2; eg.windows = eg.windows.filter((w) => !(w.dir === "h" && w.y > D - 0.1 && Math.abs(w.x - haustuer) < w.len / 2 + 0.6)); tuer(eg, haustuer, D, "h", 1, { h: 2.1 }); }
    if (!o.plan) for (const f of floors) if (f.level >= 0 && !f.attic) { licht(f, "bedroom", "back", 0, W); licht(f, "bedroom", "front", haustuer + 0.7, W); }
  }

  if (frei) offen(); else if (type === "wohnung") wohnung(geschoss("eg", "Wohnung", 0), 0, W, "front", Math.round(grenz(o.rooms, 1, 5, 3)));
  else if (type === "mfh") mehrere(); else familie();
  floors.sort((a, b) => a.level - b.level);
  if (o.mirror) spiegeln();
  for (const f of floors) for (const r of f.rooms) { if (r.fertig) delete r.fertig; else r.shapes = r.shapes.map((s) => innenmass(s, W, D, f.level < 0 ? 0.3 : AUSSEN)); }
  function spiegeln() {
    const m = (x) => r2(W - x); haustuer = m(haustuer); terrasse = [m(terrasse[1]), m(terrasse[0])];
    for (const f of floors) { for (const r of f.rooms) r.shapes = r.shapes.map((s) => s.map(([x, y]) => [m(x), y]).reverse()); for (const q of [...f.doors, ...f.windows]) q.x = m(q.x); f.stairs = f.stairs.map((s) => ({ ...s, x0: m(s.x1), x1: m(s.x0) })); }
  }

  // ---------- Grundstück ----------
  const li = wand.left ? 0 : type === "reihen" ? 2.5 : type === "mfh" ? 6 : 5, re = wand.right ? 0 : type === "reihen" ? 2.5 : type === "mfh" ? 6 : 6, hi = type === "mfh" ? 10 : 8, vo = type === "reihen" ? 4.5 : 6, outdoor = [], items = [], ding = (kind, x, y, m = {}) => items.push({ id: "g" + (items.length + 1), kind, x: r2(x), y: r2(y), rot: 0, s: 1, ...m });
  const aussen = (k, name, kind, side, shape) => outdoor.push({ id: id(k), name: t(name), kind, side, haAreas: [], devices: [], shapes: [].concat(shape[0][0][0] !== undefined ? shape : [shape]) });
  if (type !== "wohnung") {
    const xa = -li, xe = W + re, tw = Math.min(5.5, terrasse[1] - terrasse[0]), tm = (terrasse[0] + terrasse[1]) / 2;
    aussen("garten", "Garten", "garden", "around", [rect(wand.left ? -3.6 : xa, -hi, wand.right ? W + 3.6 : xe, 0), rect(li ? xa : -3.6, 0, 0, D), rect(W, 0, re ? xe : W + 3.6, D), rect(wand.left ? -3.6 : xa, D, haustuer - 0.75, D + vo), rect(haustuer + 0.75, D, wand.right ? W + 3.6 : xe, D + vo)]);
    aussen("weg", "Weg zur Haustür", "path", "front", rect(haustuer - 0.75, D, haustuer + 0.75, D + vo));
    aussen("strasse", "Straße", "street", "front", rect(wand.left ? -3.6 : xa, D + vo, wand.right ? W + 3.6 : xe, D + vo + 5));
    aussen("terrasse", "Terrasse", "terrace", "back", rect(tm - tw / 2, -3.4, tm + tw / 2, 0));
    ding("gartentisch", tm, -1.9, { color: "#5a3d28" }); ding("sonnenschirm", tm + 0.1, -1.95, { color: "#d8d2c6" });
    ding("baum", xe - 1.6, -hi + 2.2, { s: 1.1, color: "#456b3d", v: "laub" }); ding("baum", xa + 1.7, -hi + 2, { s: 0.95, color: "#6b8f45", v: "obst" });
    for (let x = xa + 1.5; x < xe - 1; x += 3) ding("hecke", x, -hi + 0.45, { w: 3, color: "#456b3d", v: "schnitt" });
    const platz = haustuer < W / 2 ? 1 : -1, px = type === "mfh" ? null : platz > 0 ? Math.min(xe - 1.6, Math.max(haustuer + 2.6, W - 1.2)) : Math.max(xa + 1.6, Math.min(haustuer - 2.6, 1.2));
    if (px != null) { ding("einfahrt", px, D + vo / 2, { w: 3, d: r2(vo), color: "#8d8a84", v: "gerade" }); ding("auto", px, D + vo / 2, { v: type === "efh" ? "suv" : "kleinwagen", color: "#6b6e73", rot: 180 }); }
    else for (let i = 0; i < 4; i++) { const x = W * 0.62 + i * 2.7; if (x + 1.3 < xe) { ding("stellplatz", x, D + vo - 2.7, { color: "#e9e9e4", w: 2.6, d: 5 }); if (i % 2 === 0) ding("auto", x, D + vo - 2.7, { v: i ? "kombi" : "kleinwagen", color: i ? "#1f3a63" : "#9ea3a8", rot: 180 }); } }
    ding("tonne", haustuer - platz * 1.7, D + 0.6, { color: "#23332b", color2: "#e3c21a" }); ding("tonne", haustuer - platz * 2.45, D + 0.6, { color: "#23332b", color2: "#1f4fa3" }); ding("strauch", haustuer - platz * 1.35, D + vo - 0.8, { color: "#456b3d", v: "kugel" });
  }
  return {
    name: o.name || t(type === "wohnung" ? "Meine Wohnung" : "Mein Haus"), width: W, depth: D, floors, outdoor, placements: {}, furniture: {},
    building: { type, upper, roof: o.roof || V.roof, roofColor: o.roofColor || ((o.roof || V.roof) === "flach" ? "#8d8a84" : "#8c3a2a"), pitch: o.pitch || (type === "mfh" ? 32 : 40), roofMat: (o.roof || V.roof) === "flach" ? "kies" : (o.roof || V.roof) === "pult" ? "blech" : "pfanne", wall: { mat: "putz", color: "#ece8df" }, frameColor: "#f1f1f0", ...(type === "wohnung" ? { base: 0.15 } : { base: cellar ? 0.6 : 0.3 }), ...(wand.left || wand.right ? { neighbors: wand } : {}), ...(o.building || {}) },
    ...(type === "wohnung" ? { plot: { left: 0.6, right: 0.6, front: 0.6, back: 0.6, ground: "keiner" } } : {}),
    roofItems: type === "wohnung" ? [] : [{ id: "kamin_1", kind: "kamin", side: "back", x: r2(W * 0.4), w: 0.6, u: 0.8 }], fences: [], items,
  };
}
