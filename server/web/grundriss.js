// Home Control – © 2026 Niko.T (github.com/niko-apps) · MIT-Lizenz
// Rechnen mit Grundrissen (nur Geometrie, keine Oberfläche): Räume zeichnen, teilen, zusammenlegen, Wände schieben,
// Türen und Fenster an die nächste Wand setzen, Haus vergrößern oder drehen, KI-Erkennung in saubere Räume umwandeln.
// Räume sind Innenmaße in Metern: außen 24 cm Wand, dazwischen 11,5 cm. Zum Rechnen werden sie kurz „Wand an Wand“ gedacht (brutto).
export const INNEN = 0.115, AUSSEN = 0.24;
const r3 = (v) => Math.round(v * 1000) / 1000, gleich = (a, b, e = 0.006) => Math.abs(a - b) < e;
export const flaeche = (s) => Math.abs(orient(s));
function orient(s) { let a = 0; for (let i = 0; i < s.length; i++) { const [x, y] = s[i], [p, q] = s[(i + 1) % s.length]; a += x * q - p * y; } return a / 2; }
export function drin([x, y], s) { let c = false; for (let i = 0, j = s.length - 1; i < s.length; j = i++) { const [a, b] = s[i], [p, q] = s[j]; if (b > y !== q > y && x < (p - a) * (y - b) / (q - b) + a) c = !c; } return c; }
export const raumBei = (f, x, y) => f.rooms.find((r) => r.shapes.some((s) => drin([x, y], s))) || null;
export const kasten = (s) => ({ x0: Math.min(...s.map((p) => p[0])), x1: Math.max(...s.map((p) => p[0])), y0: Math.min(...s.map((p) => p[1])), y1: Math.max(...s.map((p) => p[1])) });
export const gerade = (r) => r.shapes.every((s) => s.every((p, i) => { const q = s[(i + 1) % s.length]; return gleich(p[0], q[0], 0.02) || gleich(p[1], q[1], 0.02); }));

// Kanten eines Raums mit Richtung nach außen (nx, ny)
export function kanten(r) {
  const out = []; r.shapes.forEach((s, si) => { const v = orient(s) > 0 ? 1 : -1; s.forEach((a, i) => { const b = s[(i + 1) % s.length], dx = b[0] - a[0], dy = b[1] - a[1], L = Math.hypot(dx, dy); if (L > 0.02) out.push({ r, s, si, i, a, b, L, waag: Math.abs(dy) < Math.abs(dx), nx: v * dy / L, ny: -v * dx / L }); }); });
  return out;
}
// Verschiebt alle Kanten eines Vielecks um eigene Beträge nach außen (weg(kante) in Metern, negativ = nach innen)
function versetzt(r, si, weg) {
  const s = r.shapes[si], v = orient(s) > 0 ? 1 : -1, n = s.length, d = s.map((a, i) => { const b = s[(i + 1) % n], dx = b[0] - a[0], dy = b[1] - a[1], L = Math.hypot(dx, dy) || 1, k = weg({ r, s, si, i, a, b, L, waag: Math.abs(dy) < Math.abs(dx), nx: v * dy / L, ny: -v * dx / L }); return Math.abs(dy) < Math.abs(dx) ? [0, (-v * dx / L) * k] : [(v * dy / L) * k, 0]; });
  return s.map((p, i) => { const a = d[(i + n - 1) % n], b = d[i]; return [r3(p[0] + (a[0] || b[0])), r3(p[1] + (a[1] || b[1]))]; });
}
const rand = (k, W, D) => (k.waag ? (k.ny < 0 && k.a[1] < 0.45) || (k.ny > 0 && k.a[1] > D - 0.45) : (k.nx < 0 && k.a[0] < 0.45) || (k.nx > 0 && k.a[0] > W - 0.45));
// Gegenüberliegende Kante eines Nachbarraums (höchstens 40 cm Wand dazwischen)
function gegen(k, alle, max = 0.4) {
  const out = []; for (const g of alle) { if (g === k || g.waag !== k.waag || k.nx * g.nx + k.ny * g.ny > -0.9) continue; const ab = k.waag ? (g.a[1] - k.a[1]) * Math.sign(k.ny) : (g.a[0] - k.a[0]) * Math.sign(k.nx); if (ab < -0.02 || ab > max) continue;
    const [p, q] = k.waag ? [k.a[0], k.b[0]] : [k.a[1], k.b[1]], [u, w] = k.waag ? [g.a[0], g.b[0]] : [g.a[1], g.b[1]], ue = Math.min(Math.max(p, q), Math.max(u, w)) - Math.max(Math.min(p, q), Math.min(u, w)); if (ue > 0.05) out.push({ g, ab: Math.max(0, ab), ue }); }
  return out.sort((a, b) => a.ab - b.ab);
}
// Aus „Wand an Wand“ werden Innenmaße
export function innenmass(shape, W, D, aussen = AUSSEN) {
  return versetzt({ shapes: [shape] }, 0, (k) => (k.waag ? k.a[1] < 0.02 || k.a[1] > D - 0.02 : k.a[0] < 0.02 || k.a[0] > W - 0.02) ? -aussen : -INNEN / 2);
}
const dicke = (f) => (f.level < 0 ? 0.3 : AUSSEN);
// Alle geraden Räume „Wand an Wand“ → Raster aus Zellen, jede Zelle gehört einem Raum (oder niemandem)
function raster(f, W, D, mehrX = [], mehrY = []) {
  const alle = f.rooms.filter(gerade).flatMap(kanten), br = [];
  for (const r of f.rooms.filter(gerade)) r.shapes.forEach((_, si) => br.push({ id: r.id, s: versetzt(r, si, (k) => { if (rand(k, W, D)) return k.waag ? (k.ny < 0 ? k.a[1] : D - k.a[1]) : k.nx < 0 ? k.a[0] : W - k.a[0]; const g = gegen(k, alle)[0]; return g ? g.ab / 2 : INNEN / 2; }) }));
  const ordne = (werte, max) => { const s = [...werte].map((v) => Math.max(0, Math.min(max, v))).sort((a, b) => a - b), out = []; let g = []; const zu = () => { if (g.length) out.push(g.some((v) => v < 0.02) ? 0 : g.some((v) => v > max - 0.02) ? max : r3(g.reduce((a, b) => a + b, 0) / g.length)); g = []; }; for (const v of s) { if (g.length && v - g[0] > 0.13) zu(); g.push(v); } zu(); return out; };
  const xs0 = ordne([0, W, ...br.flatMap((b) => b.s.map((p) => p[0]))], W), ys0 = ordne([0, D, ...br.flatMap((b) => b.s.map((p) => p[1]))], D);
  const dazu = (l, m) => [...new Set([...l, ...m.map((v) => l.find((u) => Math.abs(u - v) < 0.03) ?? r3(v))])].sort((a, b) => a - b), xs = dazu(xs0, mehrX), ys = dazu(ys0, mehrY);
  const wer = []; for (let i = 0; i < xs.length - 1; i++) { wer.push([]); for (let j = 0; j < ys.length - 1; j++) { const p = [(xs[i] + xs[i + 1]) / 2, (ys[j] + ys[j + 1]) / 2]; wer[i].push(br.find((b) => drin(p, b.s))?.id ?? null); } }
  return { xs, ys, wer };
}
// Umriss aller Zellen, für die ist(i, j) gilt → Vielecke (zusammenhängende Teile; mit Loch: Rechtecke)
export function umriss({ xs, ys, wer }, ist) {
  const nx = xs.length - 1, ny = ys.length - 1, da = (i, j) => i >= 0 && j >= 0 && i < nx && j < ny && ist(wer[i][j], i, j), geht = new Map(), key = (i, j) => i * 1000 + j, dazu = (a, b) => { const k = key(...a); (geht.get(k) || geht.set(k, []).get(k)).push(b); };
  for (let i = 0; i < nx; i++) for (let j = 0; j < ny; j++) if (da(i, j)) { if (!da(i, j - 1)) dazu([i, j], [i + 1, j]); if (!da(i + 1, j)) dazu([i + 1, j], [i + 1, j + 1]); if (!da(i, j + 1)) dazu([i + 1, j + 1], [i, j + 1]); if (!da(i - 1, j)) dazu([i, j + 1], [i, j]); }
  const out = []; let loch = false;
  while (geht.size) {
    const st = geht.keys().next().value, start = [Math.floor(st / 1000), st % 1000]; let p = start, von = null; const weg = [];
    do { const l = geht.get(key(...p)); let k = 0; if (l.length > 1 && von) { const [dx, dy] = [p[0] - von[0], p[1] - von[1]]; k = Math.max(0, l.findIndex((q) => Math.sign(q[0] - p[0]) === -Math.sign(dy) && Math.sign(q[1] - p[1]) === Math.sign(dx))); } const q = l.splice(k, 1)[0]; if (!l.length) geht.delete(key(...p)); weg.push(p); von = p; p = q; } while (p[0] !== start[0] || p[1] !== start[1]);
    const pts = weg.map(([i, j]) => [xs[i], ys[j]]), ecken = pts.filter((q, i) => { const a = pts[(i + pts.length - 1) % pts.length], b = pts[(i + 1) % pts.length]; return !(gleich(a[0], q[0], 1e-6) && gleich(q[0], b[0], 1e-6)) && !(gleich(a[1], q[1], 1e-6) && gleich(q[1], b[1], 1e-6)); });
    if (orient(ecken) > 0) out.push(ecken); else loch = true;
  }
  if (!loch) return out;
  const R = []; for (let i = 0; i < nx; i++) for (let j = 0; j < ny; j++) if (da(i, j)) { const j0 = j; while (da(i, j + 1)) j++; R.push([[xs[i], ys[j0]], [xs[i + 1], ys[j0]], [xs[i + 1], ys[j + 1]], [xs[i], ys[j + 1]]]); } return R;
}
const kurz = (n) => String(n || "").toLowerCase().replace(/ä/g, "ae").replace(/ö/g, "oe").replace(/ü/g, "ue").replace(/ß/g, "ss").normalize("NFKD").replace(/[^a-z0-9]+/g, "_").replace(/^_|_$/g, "").slice(0, 34) || "raum";
export function neueKennung(model, name) { const da = new Set([...model.floors.flatMap((f) => [f.id, ...f.rooms.map((r) => r.id)]), ...(model.outdoor || []).map((o) => o.id)]); let k = kurz(name), n = k, i = 2; while (da.has(n)) n = `${k}_${i++}`; return n; }
export const neuerRaum = (model, name, mehr = {}) => ({ id: neueKennung(model, name), name, kind: "room", visible: true, haAreas: [], devices: [], shapes: [], ...mehr });

// Rechteck über den Plan ziehen: Die Fläche gehört danach dem neuen Raum, andere Räume werden passend kleiner.
// → { floor, weg: [Räume, die ganz verschwunden sind] }
export function zeichne(f, W, D, q, raum) {
  const x0 = Math.max(0, Math.min(q.x0, q.x1)), x1 = Math.min(W, Math.max(q.x0, q.x1)), y0 = Math.max(0, Math.min(q.y0, q.y1)), y1 = Math.min(D, Math.max(q.y0, q.y1)); if (x1 - x0 < 0.6 || y1 - y0 < 0.6) throw new Error("Der Raum ist zu klein. Bitte größer aufziehen.");
  const G = raster(f, W, D, [x0, x1], [y0, y1]), neu = (i, j) => { const x = (G.xs[i] + G.xs[i + 1]) / 2, y = (G.ys[j] + G.ys[j + 1]) / 2; return x > x0 && x < x1 && y > y0 && y < y1; }, betroffen = new Set(); let schraeg = false;
  for (const r of f.rooms.filter((r) => !gerade(r))) if (r.shapes.some((s) => { const b = kasten(s); return b.x1 > x0 && b.x0 < x1 && b.y1 > y0 && b.y0 < y1; })) schraeg = true; if (schraeg) throw new Error("Hier liegt ein Raum mit schrägen Wänden. Zeichne bitte daneben.");
  for (let i = 0; i < G.wer.length; i++) for (let j = 0; j < G.wer[i].length; j++) if (neu(i, j)) { if (G.wer[i][j]) betroffen.add(G.wer[i][j]); G.wer[i][j] = raum.id; }
  return setze(f, W, D, G, betroffen, [raum]);
}
function setze(f, W, D, G, betroffen, dazu = []) {
  const t = dicke(f), form = (id) => umriss(G, (w) => w === id).map((s) => innenmass(s, W, D, t)).filter((s) => { const b = kasten(s); return b.x1 - b.x0 > 0.35 && b.y1 - b.y0 > 0.35 && flaeche(s) > 0.3; }), weg = [], rooms = [];
  for (const r of f.rooms) { if (!betroffen.has(r.id)) { rooms.push(r); continue; } const shapes = form(r.id); if (shapes.length) rooms.push({ ...r, shapes }); else weg.push(r); }
  for (const r of dazu) { const shapes = form(r.id); if (!shapes.length) throw new Error("Der Raum ist zu klein. Bitte größer aufziehen."); rooms.push({ ...r, shapes }); }
  return { floor: aufraeumen({ ...f, rooms }, W, D), weg };
}
// Wand einziehen: teilt einen Raum an der Linie x = at (dir "v") oder y = at (dir "h"); der kleinere Teil wird zum neuen Raum
export function teile(f, W, D, id, dir, at, raum) {
  const alt = f.rooms.find((r) => r.id === id); if (!alt) throw new Error("Bitte erst einen Raum wählen."); if (!gerade(alt)) throw new Error("Räume mit schrägen Wänden lassen sich nicht teilen.");
  const G = raster(f, W, D, dir === "v" ? [at] : [], dir === "h" ? [at] : []), seite = (i, j) => (dir === "v" ? (G.xs[i] + G.xs[i + 1]) / 2 > at : (G.ys[j] + G.ys[j + 1]) / 2 > at); let a = 0, b = 0;
  const jede = (fn) => { for (let i = 0; i < G.wer.length; i++) for (let j = 0; j < G.wer[i].length; j++) if (G.wer[i][j] === id) fn(i, j, (G.xs[i + 1] - G.xs[i]) * (G.ys[j + 1] - G.ys[j])); };
  jede((i, j, q) => (seite(i, j) ? (b += q) : (a += q))); if (a < 0.5 || b < 0.5) throw new Error("Die Wand liegt zu nah am Rand."); const kl = b <= a, um = []; jede((i, j) => { if (seite(i, j) === kl) um.push([i, j]); }); for (const [i, j] of um) G.wer[i][j] = raum.id;
  return setze(f, W, D, G, new Set([id]), [raum]);
}
// Raum löschen. an = Raum, der die Fläche bekommt (sonst bleibt sie leer)
export function loesche(f, W, D, id, an = null) {
  if (!an) return { floor: aufraeumen({ ...f, rooms: f.rooms.filter((r) => r.id !== id) }, W, D), weg: f.rooms.filter((r) => r.id === id) };
  const G = raster(f, W, D); for (const s of G.wer) s.forEach((w, j) => { if (w === id) s[j] = an; }); const e = setze({ ...f, rooms: f.rooms.filter((r) => r.id !== id) }, W, D, G, new Set([an])); return { floor: e.floor, weg: f.rooms.filter((r) => r.id === id) };
}
export const nachbarn = (f, id) => { const alle = f.rooms.flatMap(kanten), m = new Map(); for (const k of alle.filter((k) => k.r.id === id)) for (const { g, ue } of gegen(k, alle)) if (g.r.id !== id) m.set(g.r, (m.get(g.r) || 0) + ue); return [...m].sort((a, b) => b[1] - a[1]).map(([r]) => r); };

// ---------- Wand schieben ----------
// Welche Kanten hängen an dieser Wand? (alle Räume auf beiden Seiten; T-Stöße gehen mit)
export function wandVon(f, W, D, x, y, max = 0.3) {
  let best = null; const alle = f.rooms.flatMap(kanten); for (const k of alle) { const ab = k.waag ? Math.abs(y - k.a[1]) : Math.abs(x - k.a[0]), t = k.waag ? (x - k.a[0]) / (k.b[0] - k.a[0]) : (y - k.a[1]) / (k.b[1] - k.a[1]); if (t < 0 || t > 1 || ab > max || (best && ab >= best.ab)) continue; best = { k, ab }; }
  if (!best || rand(best.k, W, D)) return best ? { aussen: true, k: best.k } : null; const set = new Set([best.k]), los = [best.k]; while (los.length) for (const { g } of gegen(los.pop(), alle)) if (!set.has(g)) { set.add(g); los.push(g); }
  const teile = [...set], c = teile.map((k) => (k.waag ? k.a[1] : k.a[0])), a = teile.flatMap((k) => (k.waag ? [k.a[0], k.b[0]] : [k.a[1], k.b[1]])); return { waag: best.k.waag, teile, mitte: (Math.min(...c) + Math.max(...c)) / 2, von: Math.min(...a), bis: Math.max(...a) };
}
export function schiebe(f, wand, delta) {
  const neu = new Map(f.rooms.map((r) => [r.id, r])), je = new Map(); for (const k of wand.teile) (je.get(k.r.id) || je.set(k.r.id, []).get(k.r.id)).push(k);
  for (const [id, ks] of je) { const r = neu.get(id), shapes = r.shapes.map((s, si) => { const p = s.map((q) => [...q]); for (const k of ks.filter((k) => k.si === si)) for (const i of [k.i, (k.i + 1) % s.length]) p[i][wand.waag ? 1 : 0] = r3(s[i][wand.waag ? 1 : 0] + delta); return p; });
    shapes.forEach((p, si) => { const s = r.shapes[si]; p.forEach((a, i) => { const b = p[(i + 1) % p.length], c = s[i], d = s[(i + 1) % s.length], l = Math.hypot(b[0] - a[0], b[1] - a[1]), richtig = (b[0] - a[0]) * (d[0] - c[0]) + (b[1] - a[1]) * (d[1] - c[1]) > 0; if (!richtig || (l < 0.6 && l < Math.hypot(d[0] - c[0], d[1] - c[1]) - 0.01)) throw new Error("zu eng"); }); }); neu.set(id, { ...r, shapes }); }
  const mit = (o) => (o.dir === (wand.waag ? "h" : "v") && Math.abs((wand.waag ? o.y : o.x) - wand.mitte) < 0.3 && (wand.waag ? o.x : o.y) > wand.von - 0.1 && (wand.waag ? o.x : o.y) < wand.bis + 0.1 ? { ...o, [wand.waag ? "y" : "x"]: r3((wand.waag ? o.y : o.x) + delta) } : o);
  return { ...f, rooms: f.rooms.map((r) => neu.get(r.id)), doors: (f.doors || []).map(mit) };
}
// Haus breiter oder tiefer machen: Außenwände rechts und vorne wandern mit, auf allen Stockwerken
export function groesse(model, W2, D2) {
  const W = model.width, D = model.depth, dx = W2 - W, dy = D2 - D, m = { ...model, width: r3(W2), depth: r3(D2) };
  m.floors = model.floors.map((f) => ({ ...f, rooms: f.rooms.map((r) => ({ ...r, shapes: r.shapes.map((s) => s.map(([x, y]) => [x > W - 0.45 ? r3(x + dx) : x, y > D - 0.45 ? r3(y + dy) : y])) })), doors: (f.doors || []).map((o) => ({ ...o, x: o.x > W - 0.3 ? r3(o.x + dx) : o.x, y: o.y > D - 0.3 ? r3(o.y + dy) : o.y })), windows: (f.windows || []).map((o) => ({ ...o, x: o.dir === "v" && o.x > W / 2 ? r3(W2) : o.x, y: o.dir === "h" && o.y > D / 2 ? r3(D2) : o.y })) }));
  for (const f of m.floors) for (const r of f.rooms) for (const s of r.shapes) { const b = kasten(s); if (b.x1 - b.x0 < 0.6 || b.y1 - b.y0 < 0.6) throw new Error(`So passt „${r.name}“ nicht mehr hinein.`); }
  m.floors = m.floors.map((f) => aufraeumen(f, W2, D2));
  const y = (v) => (v > D - 0.05 ? r3(v + dy) : v), x = (v) => (v > W - 0.05 ? r3(v + dx) : v);
  m.outdoor = (model.outdoor || []).map((o) => ({ ...o, shapes: (o.shapes || []).map((s) => s.map((p) => [x(p[0]), y(p[1])])) })); if (Array.isArray(model.items)) m.items = model.items.map((o) => ({ ...o, x: x(o.x), y: y(o.y) })); return m;
}
// Grundriss um 90° im Uhrzeigersinn drehen (Breite und Tiefe tauschen)
export function drehe(f, W, D) {
  const p = ([x, y]) => [r3(D - y), r3(x)], o = (q) => ({ ...q, x: r3(D - q.y), y: r3(q.x), dir: q.dir === "h" ? "v" : "h" }), S = { y0: "x1", y1: "x0", x0: "y0", x1: "y1" };
  return { ...f, rooms: f.rooms.map((r) => ({ ...r, shapes: r.shapes.map((s) => s.map(p)) })), doors: (f.doors || []).map(o), windows: (f.windows || []).map(o), stairs: (f.stairs || []).map((t) => ({ ...t, x0: r3(D - t.y1), x1: r3(D - t.y0), y0: t.x0, y1: t.x1, top: S[t.top], ...(t.rails ? { rails: t.rails.map((k) => S[k]) } : {}) })) };
}

// ---------- Türen und Fenster ----------
// Nächste Wand zu einem Punkt → { x, y, dir, aussen, von, bis } (x, y liegt auf der Wandmitte; von/bis = freie Wandlänge)
export function anWand(f, W, D, x, y, max = 0.8) {
  const alle = f.rooms.flatMap(kanten); let best = null;
  for (const k of alle) { const a = rand(k, W, D), g = a ? null : gegen(k, alle)[0], c = k.waag ? k.a[1] : k.a[0], w = a ? (k.waag ? (k.ny < 0 ? 0 : D) : k.nx < 0 ? 0 : W) : c + (k.waag ? k.ny : k.nx) * (g ? g.ab / 2 : INNEN / 2);
    let [u, v] = k.waag ? [Math.min(k.a[0], k.b[0]), Math.max(k.a[0], k.b[0])] : [Math.min(k.a[1], k.b[1]), Math.max(k.a[1], k.b[1])]; const p = k.waag ? x : y;
    if (g) { const l = gegen(k, alle).map((z) => (k.waag ? [Math.max(u, Math.min(z.g.a[0], z.g.b[0])), Math.min(v, Math.max(z.g.a[0], z.g.b[0]))] : [Math.max(u, Math.min(z.g.a[1], z.g.b[1])), Math.min(v, Math.max(z.g.a[1], z.g.b[1]))])), t = l.find((z) => p >= z[0] && p <= z[1]) || l.sort((a, b) => Math.min(Math.abs(p - a[0]), Math.abs(p - a[1])) - Math.min(Math.abs(p - b[0]), Math.abs(p - b[1])))[0]; [u, v] = t; }
    const q = Math.max(u, Math.min(v, p)), ab = Math.hypot(q - p, (k.waag ? y : x) - w); if (ab > max || (best && ab >= best.ab - 1e-6)) continue; best = { ab, x: r3(k.waag ? q : w), y: r3(k.waag ? w : q), dir: k.waag ? "h" : "v", aussen: a, von: u, bis: v, frei: a || g != null }; }
  return best;
}
// Öffnung in die Wand einpassen: Breite und Lage so, dass links und rechts noch Wand bleibt
export function passe(o, w) { const L = w.bis - w.von, len = Math.max(0.3, Math.min(o.len, L - 0.1)), p = Math.max(w.von + len / 2 + 0.04, Math.min(w.bis - len / 2 - 0.04, w.dir === "h" ? o.x : o.y)); return { ...o, len: r3(len), dir: w.dir, x: r3(w.dir === "h" ? p : w.x), y: r3(w.dir === "h" ? w.y : p) }; }
// Türen und Fenster ohne Wand entfernen (z. B. nach dem Teilen oder Löschen)
export function aufraeumen(f, W, D) {
  const ok = (o, art) => { const w = anWand(f, W, D, o.x, o.y, 0.35); return !!w && w.dir === o.dir && (art === "t" ? w.frei : w.aussen); };
  return { ...f, doors: (f.doors || []).filter((o) => ok(o, "t")), windows: (f.windows || []).filter((o) => ok(o, "f")) };
}
// Räume, die man durch keine Tür erreicht
export function ohneTuer(f) {
  const e = 0.34, nach = new Map(f.rooms.map((r) => [r.id, 0])); for (const t of f.doors || []) for (const s of [-1, 1]) { const r = raumBei(f, t.dir === "h" ? t.x : t.x + s * e, t.dir === "h" ? t.y + s * e : t.y); if (r) nach.set(r.id, nach.get(r.id) + 1); } return f.rooms.filter((r) => !nach.get(r.id) && r.kind !== "rented");
}
// Fehlende Türen ergänzen: zuerst zum Flur, sonst zum Nachbarn mit der längsten gemeinsamen Wand
export function tuerenErgaenzen(f, W, D) {
  let g = f; const nie = new Set(); for (let n = 0; n < 60; n++) { const r = ohneTuer(g).find((r) => !nie.has(r.id)); if (!r) break; const alle = g.rooms.flatMap(kanten), l = alle.filter((k) => k.r.id === r.id).flatMap((k) => gegen(k, alle).filter((z) => z.g.r.id !== r.id && z.ue > 0.45).map((z) => ({ k, ...z }))); const flur = (z) => (z.g.r.type === "hall" || ["corridor", "stairs", "passage"].includes(z.g.r.kind) ? 100 : 0) + (z.ue > 0.75 ? 50 : 0) + z.ue; l.sort((a, b) => flur(b) - flur(a)); if (!l.length) { nie.add(r.id); continue; }
    nie.add(r.id); const { k, g: h, ab } = l[0], wa = k.waag, u = Math.max(Math.min(k.a[wa ? 0 : 1], k.b[wa ? 0 : 1]), Math.min(h.a[wa ? 0 : 1], h.b[wa ? 0 : 1])), v = Math.min(Math.max(k.a[wa ? 0 : 1], k.b[wa ? 0 : 1]), Math.max(h.a[wa ? 0 : 1], h.b[wa ? 0 : 1])), m = (u + v) / 2, w = (wa ? k.a[1] : k.a[0]) + (wa ? k.ny : k.nx) * ab / 2; g = { ...g, doors: [...(g.doors || []), { x: r3(wa ? m : w), y: r3(wa ? w : m), len: r3(Math.min(0.88, v - u - 0.1)), dir: wa ? "h" : "v" }] }; }
  return g;
}
const FENSTER = { living: [2, 0.05, 2.15], dining: [1.6, 0.05, 2.15], kitchen: [1.3, 1.05, 1.15], bath: [0.8, 1.2, 0.95], hall: [0], laundry: [0.8, 1.2, 0.8], storage: [0.7, 1.3, 0.7] };
// Ein Fenster je Raum und Außenwand, wenn der Raum noch keins hat
export function fensterErgaenzen(f, W, D) {
  const windows = [...(f.windows || [])]; for (const r of f.rooms) { const ks = kanten(r).filter((k) => rand(k, W, D) && k.L > 1.1); if (!ks.length || windows.some((w) => { const e = 0.5, p = w.dir === "h" ? [w.x, w.y < D / 2 ? e : D - e] : [w.x < W / 2 ? e : W - e, w.y]; return r.shapes.some((s) => drin(p, s)); })) continue; const [len, sill, h] = f.level < 0 ? [0.8, 1.55, 0.5] : FENSTER[r.type] || [1.3, 0.9, 1.3]; if (!len) continue; const k = ks.sort((a, b) => b.L - a.L)[0], m = k.waag ? (k.a[0] + k.b[0]) / 2 : (k.a[1] + k.b[1]) / 2, s = f.level > 0 && sill < 0.5 ? 0.9 : sill; windows.push({ x: r3(k.waag ? m : k.nx < 0 ? 0 : W), y: r3(k.waag ? (k.ny < 0 ? 0 : D) : m), len: r3(Math.min(len, k.L - 0.4)), dir: k.waag ? "h" : "v", sill: s, h: s !== sill ? 1.3 : h }); }
  return { ...f, windows };
}

// ---------- Erkennung aus einem Bauplan-Foto ----------
const ARTEN = new Set(["living", "dining", "kitchen", "bath", "bedroom", "kidroom", "office", "hall", "laundry", "storage", "hobby", "wardrobe", "none"]);
const NAMEN = { living: "Wohnzimmer", dining: "Esszimmer", kitchen: "Küche", bath: "Bad", bedroom: "Schlafzimmer", kidroom: "Kinderzimmer", office: "Büro", hall: "Flur", laundry: "Waschküche", storage: "Abstellraum", hobby: "Hobbyraum", wardrobe: "Ankleide", none: "Raum" };
// k = Antwort der KI (Kästen [y0, x0, y1, x1] in Tausendsteln des Bildes), bild = { w, h } in Pixeln
// mass = { W?, D? } bekannte Maße; sonst aus dem Plan (Maßzahlen oder Quadratmeter) oder 10 m Breite
export function ausErkennung(k, bild, mass = {}, f0 = {}, t = (x) => x) {
  const kiste = (b) => (Array.isArray(b) && b.length === 4 && b.every((v) => Number.isFinite(+v)) ? { x0: Math.min(+b[1], +b[3]) * bild.w / 1000, x1: Math.max(+b[1], +b[3]) * bild.w / 1000, y0: Math.min(+b[0], +b[2]) * bild.h / 1000, y1: Math.max(+b[0], +b[2]) * bild.h / 1000 } : null);
  const R = (k.rooms || []).slice(0, 40).map((r) => ({ ...r, b: (Array.isArray(r.boxes?.[0]) ? r.boxes : [r.box || r.boxes]).map(kiste).filter((b) => b && b.x1 - b.x0 > 2 && b.y1 - b.y0 > 2) })).filter((r) => r.b.length); if (!R.length) throw new Error("Auf dem Bild wurden keine Räume gefunden. Bitte den Plan gerade und hell fotografieren.");
  const alle = R.flatMap((r) => r.b), H = { x0: Math.min(...alle.map((b) => b.x0)), x1: Math.max(...alle.map((b) => b.x1)), y0: Math.min(...alle.map((b) => b.y0)), y1: Math.max(...alle.map((b) => b.y1)) }, pw = H.x1 - H.x0, ph = H.y1 - H.y0;
  const gut = (v, a, b) => (Number.isFinite(+v) && +v >= a && +v <= b ? +v : null); let W = gut(mass.W, 3, 60), D = gut(mass.D, 3, 60), sicher = !!(W || D); const kw = gut(k.house?.width_m, 3, 60), kd = gut(k.house?.depth_m, 3, 60);
  if (!W && !D) { if (kw || kd) { W = kw; D = kd; sicher = true; if (W && D && Math.abs(W / D / (pw / ph) - 1) > 0.25) D = null; } else { let m2 = 0, px = 0; for (const r of R) { const a = gut(r.area_m2, 1, 200); if (a) { m2 += a; px += r.b.reduce((s, b) => s + (b.x1 - b.x0) * (b.y1 - b.y0), 0); } } W = m2 > 5 ? Math.sqrt(m2 / px) * pw * 1.03 : 10; sicher = m2 > 5; } }
  if (!W) W = D * pw / ph; if (!D) D = W * ph / pw; W = Math.round(Math.max(3, Math.min(60, W)) * 100) / 100; D = Math.round(Math.max(3, Math.min(60, D)) * 100) / 100;
  const X = (x) => (x - H.x0) / pw * W, Y = (y) => (y - H.y0) / ph * D, linien = (v, max) => { const s = [0, max, ...v].sort((a, b) => a - b), o = []; let g = []; const zu = () => { if (g.length) o.push(g.includes(0) || g[0] < 0.4 ? 0 : g.includes(max) || g.at(-1) > max - 0.4 ? max : r3(g.reduce((a, b) => a + b, 0) / g.length)); g = []; }; for (const x of s) { if (g.length && x - g[0] > 0.42) zu(); g.push(x); } zu(); return [...new Set(o)]; };
  for (const r of R) r.b = r.b.map((b) => ({ x0: X(b.x0), x1: X(b.x1), y0: Y(b.y0), y1: Y(b.y1) }));
  const xs = linien(R.flatMap((r) => r.b.flatMap((b) => [b.x0, b.x1])), W), ys = linien(R.flatMap((r) => r.b.flatMap((b) => [b.y0, b.y1])), D), wer = [], model = { floors: [{ id: f0.id || "eg", rooms: [] }] }, rooms = model.floors[0].rooms;
  for (const r of R) { const type = ARTEN.has(r.type) ? r.type : "none", name = String(r.name || "").replace(/[<>\u0000-\u001f]/g, "").trim().slice(0, 40) || t(NAMEN[type]), q = neuerRaum({ floors: [...(f0.andere || []), ...model.floors] }, name, { type, ...(r.stairs || /treppe/i.test(name) && type === "hall" ? { kind: "stairs" } : type === "hall" ? { kind: "corridor" } : {}) }); r.id = q.id; r.a = r.b.reduce((s, b) => s + (b.x1 - b.x0) * (b.y1 - b.y0), 0); rooms.push(q); }
  for (let i = 0; i < xs.length - 1; i++) { wer.push([]); for (let j = 0; j < ys.length - 1; j++) { const x = (xs[i] + xs[i + 1]) / 2, y = (ys[j] + ys[j + 1]) / 2; wer[i].push(R.filter((r) => r.b.some((b) => x > b.x0 - 0.02 && x < b.x1 + 0.02 && y > b.y0 - 0.02 && y < b.y1 + 0.02)).sort((a, b) => a.a - b.a)[0]?.id ?? null); } }
  // Lücken: schmale Reste zum Nachbarn, große Reste werden ein eigener Raum
  const G = { xs, ys, wer }, nx = xs.length - 1, ny = ys.length - 1; for (let n = 0; n < 60; n++) { let was = null; for (let i = 0; i < nx && !was; i++) for (let j = 0; j < ny && !was; j++) if (wer[i][j] == null) { const c = [[i - 1, j, ys[j + 1] - ys[j]], [i + 1, j, ys[j + 1] - ys[j]], [i, j - 1, xs[i + 1] - xs[i]], [i, j + 1, xs[i + 1] - xs[i]]].filter(([a, b]) => wer[a]?.[b]).sort((a, b) => b[2] - a[2])[0], gross = Math.min(xs[i + 1] - xs[i], ys[j + 1] - ys[j]) > 0.95 && (xs[i + 1] - xs[i]) * (ys[j + 1] - ys[j]) > 2.2; if (c && !gross) was = [i, j, wer[c[0]][c[1]]]; }
    if (was) { wer[was[0]][was[1]] = was[2]; continue; } let i0 = -1, j0 = -1; for (let i = 0; i < nx && i0 < 0; i++) for (let j = 0; j < ny; j++) if (wer[i][j] == null) { i0 = i; j0 = j; break; } if (i0 < 0) break; const q = neuerRaum({ floors: [...(f0.andere || []), ...model.floors] }, t("Raum"), { type: "none" }), los = [[i0, j0]]; rooms.push(q); while (los.length) { const [i, j] = los.pop(); if (i < 0 || j < 0 || i >= nx || j >= ny || wer[i][j] != null) continue; wer[i][j] = q.id; los.push([i - 1, j], [i + 1, j], [i, j - 1], [i, j + 1]); } }
  const f = { id: "eg", name: "Erdgeschoss", level: 0, height: 2.5, doors: [], windows: [], stairs: [], ...f0, rooms: [] }; delete f.andere; const dd = dicke(f);
  for (const r of rooms) { const shapes = umriss(G, (w) => w === r.id).sort((a, b) => flaeche(b) - flaeche(a)).filter((s, i) => !i || flaeche(s) > 1).map((s) => innenmass(s, W, D, dd)).filter((s) => { const b = kasten(s); return b.x1 - b.x0 > 0.35 && b.y1 - b.y0 > 0.35; }); if (shapes.length) f.rooms.push({ ...r, shapes }); }
  const punkt = (o) => ({ x: X(+o.x * bild.w / 1000), y: Y(+o.y * bild.h / 1000) }), weit = (l, o) => !l.some((q) => Math.hypot(q.x - o.x, q.y - o.y) < 0.7);
  for (const o of (k.doors || []).slice(0, 80)) { const p = punkt(o), w = Number.isFinite(p.x + p.y) && anWand(f, W, D, p.x, p.y, 0.9); if (!w || !w.frei) continue; const eing = o.kind === "entrance"; if (w.aussen && !eing && o.kind !== "door") continue; const q = passe({ x: w.x === p.x ? p.x : w.dir === "h" ? p.x : w.x, y: w.dir === "h" ? w.y : p.y, len: gut(o.width_m, 0.6, 3.5) || (o.kind === "open" ? 1.4 : 0.88) }, w); if (o.kind === "open" && !w.aussen) q.open = true; if (w.aussen) q.h = 2.1; if (weit(f.doors, q)) f.doors.push(q); }
  for (const o of (k.windows || []).slice(0, 80)) { const p = punkt(o), w = Number.isFinite(p.x + p.y) && anWand(f, W, D, p.x, p.y, 0.9); if (!w?.aussen) continue; const r = raumBei(f, w.dir === "h" ? w.x : w.x < 1 ? 0.6 : W - 0.6, w.dir === "h" ? (w.y < 1 ? 0.6 : D - 0.6) : w.y), [, sill, h] = f.level < 0 ? [0, 1.55, 0.5] : FENSTER[r?.type]?.length > 1 ? FENSTER[r.type] : [0, 0.9, 1.3], oben = f.level > 0 && sill < 0.5; const q = passe({ x: w.dir === "h" ? p.x : w.x, y: w.dir === "h" ? w.y : p.y, len: gut(o.width_m, 0.4, 5) || 1.3, sill: oben ? 0.9 : sill, h: oben ? 1.3 : h }, w); if (weit(f.windows, q) && weit(f.doors, q)) f.windows.push(q); }
  const treppen = (k.stairs || []).slice(0, 4).map((s) => ({ b: kiste(s.box), up: s.up })).filter((s) => s.b).map(({ b, up }) => { const t = { x0: r3(Math.max(AUSSEN, X(b.x0))), x1: r3(Math.min(W - AUSSEN, X(b.x1))), y0: r3(Math.max(AUSSEN, Y(b.y0))), y1: r3(Math.min(D - AUSSEN, Y(b.y1))) }; return { ...t, top: { top: "y0", bottom: "y1", left: "x0", right: "x1" }[up] || (t.y1 - t.y0 > t.x1 - t.x0 ? "y0" : "x1") }; }).filter((t) => t.x1 - t.x0 > 0.6 && t.y1 - t.y0 > 0.6);
  const eingang = f.doors.find((d) => d.h); return { floor: fensterErgaenzen(tuerenErgaenzen(f, W, D), W, D), W, D, treppen, sicher, seite: eingang ? (eingang.dir === "h" ? (eingang.y < 1 ? "back" : "front") : eingang.x < 1 ? "left" : "right") : null };
}
