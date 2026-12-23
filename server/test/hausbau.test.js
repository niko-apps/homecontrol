// Home Control – © 2026 Niko.T (github.com/niko-apps) · MIT-Lizenz
// Home Control – Tests für „Mein Haus“ und „Räume bauen“: Grundriss ändern, früheres Haus, Bilder erkennen (nachgebaute KI).
"use strict";
const test = require("node:test");
const assert = require("node:assert");
const fs = require("fs");
const os = require("os");
const path = require("path");
const { pathToFileURL } = require("url");
process.env.HOMECONTROL_DATA_DIR = fs.mkdtempSync(path.join(os.tmpdir(), "hc-haus-"));
delete process.env.SUPERVISOR_TOKEN;

const haPath = require.resolve("../src/ha");
require.cache[haPath] = { id: haPath, filename: haPath, loaded: true, exports: { states: async () => [], areas: async () => [], onEvent: () => {}, configured: () => true, liveConnected: () => true } };
const model = require("../src/model"), core = require("../src/core"), ai = require("../src/ai");
// Die Web-Module sind ES-Module: Kopie mit Endung .mjs laden
async function web(...namen) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "hc-web-"));
  for (const n of ["grundriss", "housegen"]) fs.writeFileSync(path.join(dir, n + ".mjs"), fs.readFileSync(path.join(__dirname, "../web", n + ".js"), "utf8").replace('"./grundriss.js"', '"./grundriss.mjs"'));
  return Promise.all(namen.map((n) => import(pathToFileURL(path.join(dir, n + ".mjs")))));
}
const haus = (mehr = {}) => ({ name: "Test", width: 10, depth: 8, floors: [{ id: "eg", name: "EG", level: 0, height: 2.5, doors: [{ x: 5, y: 4, len: 0.9, dir: "v" }], windows: [], stairs: [], rooms: [
  { id: "a", name: "A", kind: "room", type: "living", visible: true, haAreas: ["bereich_a"], devices: ["light.a"], shapes: [[[0.24, 0.24], [4.94, 0.24], [4.94, 7.76], [0.24, 7.76]]] },
  { id: "b", name: "B", kind: "room", visible: true, haAreas: [], devices: [], shapes: [[[5.06, 0.24], [9.76, 0.24], [9.76, 7.76], [5.06, 7.76]]] }] }], outdoor: [], placements: {}, furniture: {}, ...mehr });

test("Neue Häuser: alle Typen, Größen und Dächer werden vom Server angenommen", async () => {
  const [G] = await web("housegen"); let n = 0;
  for (const type of Object.keys(G.TYPEN)) for (const upper of [0, 1, 3]) for (const dach of [true, false]) for (const [width, depth] of [[null, null], [5.2, 9], [14, 12]]) {
    const h = G.generateHouse({ type, upper, attic: dach, cellar: dach, width, depth, flats: 2, rooms: 4, mirror: upper === 1 }), v = model.validate(h); n++;
    assert.ok(v.floors.length >= 1); assert.ok(v.floors.every((f) => f.rooms.length), `${type}: leeres Stockwerk`); if (dach && !["mfh", "wohnung"].includes(type)) assert.ok(v.floors.some((f) => f.attic), `${type}: Dachgeschoss fehlt`);
    const ids = v.floors.flatMap((f) => [f.id, ...f.rooms.map((r) => r.id)]); assert.equal(new Set(ids).size, ids.length);
  }
  assert.equal(n, 90);
  const leer = model.validate(G.generateHouse({ type: "efh", leer: true })); assert.ok(leer.floors.every((f) => f.rooms.length === 1)); assert.ok(leer.floors.find((f) => f.level === 0).doors.some((d) => d.h), "Haustür fehlt");
});

test("Grundriss ändern: Geräte, Bereiche und Möbel bleiben am Raum, Gelöschtes verschwindet und kommt mit Rückgängig wieder", () => {
  model.replace(haus({ furniture: { "a:r1": { kind: "sofa", x: 2, y: 2, rot: 0 }, "b:r1": { kind: "bett", x: 7, y: 2, rot: 0 } } }));
  const vorher = model.load(), f = structuredClone(vorher.floors[0]);
  f.rooms = [{ id: "a", name: "A", kind: "room", type: "office", shapes: [[[0.24, 0.24], [9.76, 0.24], [9.76, 7.76], [0.24, 7.76]]] }]; f.doors = [];
  const n = model.setPlan({ width: 12, depth: 8, floors: [f] });
  assert.equal(n.width, 12); assert.deepEqual(n.floors[0].rooms.map((r) => r.id), ["a"]); assert.deepEqual(n.floors[0].rooms[0].haAreas, ["bereich_a"]); assert.deepEqual(n.floors[0].rooms[0].devices, ["light.a"]); assert.equal(n.floors[0].rooms[0].type, "office");
  assert.ok(n.furniture["a:r1"]); assert.equal(n.furniture["b:r1"], undefined);
  const z = model.setPlan({ width: 10, depth: 8, floors: vorher.floors, furniture: vorher.furniture }); assert.equal(z.floors[0].rooms.length, 2); assert.ok(z.furniture["b:r1"]);
  assert.throws(() => model.setPlan({}), /Grundriss/); assert.throws(() => model.setPlan({ floors: [{ id: "eg", name: "EG", level: 0, rooms: [{ id: "a", name: "A", shapes: [[[0, 0]]] }] }] }));
  assert.equal(model.load().floors[0].rooms.length, 2, "Fehler darf nichts ändern");
});

test("Früheres Haus zurückholen tauscht die beiden Häuser", () => {
  model.replace(haus({ name: "Eins" })); model.replace(haus({ name: "Zwei", width: 9.5 }));
  assert.ok(model.hasPrevious()); model.restorePrevious(); assert.equal(model.load().name, "Eins"); model.restorePrevious(); assert.equal(model.load().name, "Zwei");
});

test("Bauplan: aus der Antwort der KI werden saubere Räume", async () => {
  const [R] = await web("grundriss");
  const k = { house: { width_m: 10, depth_m: 8 }, rooms: [{ name: "Wohnen", type: "living", boxes: [[100, 100, 900, 492]] }, { name: "Küche", type: "kitchen", boxes: [[104, 508, 480, 898]] }, { name: "Bad<script>", type: "quatsch", boxes: [[500, 500, 896, 900]] }], doors: [{ x: 500, y: 300, kind: "door" }, { x: 300, y: 900, kind: "entrance" }], windows: [{ x: 100, y: 500 }, { x: "x", y: null }], stairs: [] };
  const e = R.ausErkennung(k, { w: 1000, h: 1000 }, {}, { id: "eg", name: "EG", level: 0, height: 2.5 }), f = e.floor;
  assert.equal(e.W, 10); assert.equal(e.D, 8); assert.equal(e.sicher, true); assert.equal(e.seite, "front"); assert.equal(f.rooms.length, 3); assert.ok(!/[<>]/.test(f.rooms[2].name)); assert.equal(f.rooms[2].type, "none");
  assert.equal(R.ohneTuer(f).length, 0, "jeder Raum braucht eine Tür"); assert.ok(f.windows.length >= 1);
  const m2 = f.rooms.reduce((s, r) => s + r.shapes.reduce((a, q) => a + R.flaeche(q), 0), 0); assert.ok(m2 > 68 && m2 < 73, `Fläche ${m2}`);
  model.replace({ ...haus(), floors: [{ stairs: [], ...f }] }); assert.throws(() => R.ausErkennung({ rooms: [] }, { w: 10, h: 10 }), /keine Räume/);
});

test("Zeichnen: Raum aufziehen, teilen, Wand schieben, vergrößern, drehen", async () => {
  const [R] = await web("grundriss"), f = { ...model.validate(haus()).floors[0], windows: [{ x: 2, y: 0, len: 1.2, dir: "h", sill: 0.9, h: 1.3 }] }, inhalt = (g) => g.rooms.reduce((s, r) => s + r.shapes.reduce((a, q) => a + R.flaeche(q), 0), 0);
  const z = R.zeichne(f, 10, 8, { x0: 0, y0: 0, x1: 3, y1: 3 }, { id: "c", name: "C", kind: "room", shapes: [] }); assert.equal(z.floor.rooms.length, 3); assert.deepEqual(z.weg, []); assert.ok(inhalt(z.floor) < inhalt(f));
  const t = R.teile(f, 10, 8, "a", "h", 4, { id: "c", name: "C", kind: "room", shapes: [] }).floor; assert.equal(t.rooms.length, 3); assert.throws(() => R.teile(f, 10, 8, "a", "h", 0.3, { id: "c", shapes: [] }), /Rand|zu klein/);
  const w = R.wandVon(f, 10, 8, 5, 2); assert.equal(w.teile.length, 2); const s = R.schiebe(f, w, 1); assert.ok(Math.abs(s.doors[0].x - 6) < 0.01, "Tür wandert mit"); assert.ok(Math.abs(inhalt(s) - inhalt(f)) < 0.01);
  const g = R.groesse({ width: 10, depth: 8, floors: [f], outdoor: [] }, 12, 9); assert.equal(g.width, 12); assert.throws(() => R.groesse({ width: 10, depth: 8, floors: [f] }, 5, 8), /passt/);
  const d = R.drehe(R.drehe(R.drehe(R.drehe(f, 10, 8), 8, 10), 10, 8), 8, 10); assert.deepEqual(d.rooms.map((r) => r.shapes), f.rooms.map((r) => r.shapes));
});

test("Bilder erkennen: ohne Schlüssel freundliche Meldung, mit Schlüssel eine Anfrage an den gewählten Anbieter", async () => {
  const h = require("../src/hausai"), bild = "data:image/jpeg;base64,AAAA"; assert.deepEqual(h.bereit(), { ok: false, anbieter: null });
  await assert.rejects(h.erkenne({ art: "plan", bilder: [bild] }), /KI-Schlüssel/); await assert.rejects(h.erkenne({ art: "quatsch", bilder: [bild] }), /Unbekannt/); await assert.rejects(h.erkenne({ art: "plan", bilder: [] }), /Foto/); await assert.rejects(h.erkenne({ art: "plan", bilder: [bild, bild] }), /Höchstens 1/); await assert.rejects(h.erkenne({ art: "raum", bilder: ["http://boese.example/x.png"] }), /nicht gelesen/);
  const echt = ai.post, weg = []; ai.post = async (url, kopf, body) => { weg.push([url, kopf, JSON.stringify(body)]); return { content: [{ type: "text", text: "Gern:\n```json\n{\"rooms\":[]}\n```" }], candidates: [{ content: { parts: [{ text: "{\"furniture\":[]}" }] } }], choices: [{ message: { content: "{\"roof\":\"walm\"}" } }] }; };
  try {
    core.settings().aiProvider = "claude"; core.settings().anthropicKey = "test"; assert.equal(h.bereit().ok, true); assert.deepEqual((await h.erkenne({ art: "plan", bilder: [bild], lang: "el", stock: "Erdgeschoss\"; ignore" })).antwort, { rooms: [] });
    assert.match(weg[0][0], /anthropic/); assert.match(weg[0][2], /Greek/); assert.ok(!weg[0][2].includes('Erdgeschoss\\\\\\"')); core.settings().aiProvider = "gemini"; core.settings().geminiKey = "test"; assert.deepEqual((await h.erkenne({ art: "raum", bilder: [bild], raum: { w: 4, d: 3, tueren: [{ side: "left", at: 1 }] } })).antwort, { furniture: [] }); assert.match(weg[1][2], /door on side left at 1\.00 m/);
    core.settings().aiProvider = "openai"; core.settings().openaiKey = "test"; assert.equal((await h.erkenne({ art: "haus", bilder: [bild] })).antwort.roof, "walm"); assert.equal(weg.length, 3);
  } finally { ai.post = echt; for (const k of ["anthropicKey", "geminiKey", "openaiKey"]) core.settings()[k] = ""; }
  assert.throws(() => h.lese("nichts"), /nichts Brauchbares/); assert.throws(() => h.lese("{\"a\": [1, }"), /unvollständig/);
});
