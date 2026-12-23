// Home Control – © 2026 Niko.T (github.com/niko-apps) · MIT-Lizenz
// Home Control – Tests für das Hausmodell (nachgebautes Home Assistant, keine echten Geräte).
"use strict";
const test = require("node:test");
const assert = require("node:assert");
const fs = require("fs");
const os = require("os");
const path = require("path");

process.env.HOMECONTROL_DATA_DIR = fs.mkdtempSync(path.join(os.tmpdir(), "hv-model-"));
delete process.env.SUPERVISOR_TOKEN;

const fakeStates = {
  "light.decke_a": { state: "on", attributes: { friendly_name: "Decke A" } },
  "light.decke_b": { state: "off", attributes: { friendly_name: "Decke B" } },
  "sensor.temp_a": { state: "21.46", attributes: { device_class: "temperature", unit_of_measurement: "°C" } },
  "sensor.feuchte_a": { state: "48.2", attributes: { device_class: "humidity" } },
  "sensor.nas_laufwerk_1_temperatur": { state: "107.6", attributes: { device_class: "temperature", unit_of_measurement: "°F", friendly_name: "NAS Laufwerk 1 Temperatur" } },
  "sensor.temp_b": { state: "68", attributes: { device_class: "temperature", unit_of_measurement: "°F" } },
  "switch.waschmaschine": { state: "on", attributes: { friendly_name: "Waschmaschine" } },
  "switch.stehlampe_a": { state: "on", attributes: { friendly_name: "Stehlampe" } },
  "binary_sensor.radar_a": { state: "on", attributes: { device_class: "presence" } },
};
const haPath = require.resolve("../src/ha");
require.cache[haPath] = { id: haPath, filename: haPath, loaded: true, exports: {
  states: async () => Object.entries(fakeStates).map(([entity_id, s]) => ({ entity_id, ...s })),
  areas: async () => [
    { id: "raum_a", name: "Raum A", entities: ["light.decke_a", "switch.waschmaschine", "switch.stehlampe_a", "sensor.temp_a", "sensor.feuchte_a", "binary_sensor.radar_a"] },
    { id: "raum_b", name: "Raum B", entities: ["sensor.nas_laufwerk_1_temperatur", "light.decke_b", "sensor.temp_b"] },
  ],
  onEvent: () => {}, configured: () => true, liveConnected: () => true,
} };

const house = require("../src/house");
const model = require("../src/model");
house.save({ light: [{ id: "light.decke_a", name: "Decke A" }, { id: "light.decke_b", name: "Decke B" }],
  switch: [{ id: "switch.waschmaschine", name: "Waschmaschine" }, { id: "switch.stehlampe_a", name: "Stehlampe" }] });

const sq = (x, y, w, h) => [[x, y], [x + w, y], [x + w, y + h], [x, y + h]];
const sample = () => ({
  name: "Testhaus", width: 10, depth: 8,
  floors: [{ id: "eg", name: "Erdgeschoss", level: 0, height: 2.5, rooms: [
    { id: "a", name: "Raum A", haArea: "raum_a", shapes: [sq(0, 0, 5, 4)] },
    { id: "b", name: "Raum B", haArea: "raum_b", shapes: [sq(5, 0, 5, 4)] },
    { id: "keller_fremd", name: "Fremd", kind: "rented", shapes: [sq(0, 4, 10, 4)] },
  ], doors: [{ x: 5, y: 2, len: 0.9, dir: "v" }] }],
  outdoor: [{ id: "garten", name: "Garten", side: "front" }],
});

test("Import: gültiges Modell wird gespeichert, vermietete Räume sind unsichtbar", () => {
  const m = model.replace(sample());
  assert.equal(m.floors[0].rooms.length, 3);
  assert.equal(m.floors[0].rooms[2].visible, false);
  assert.equal(model.roomArea(m.floors[0].rooms[0]), 20);
});

test("Import: falsche Daten werden abgelehnt", () => {
  assert.throws(() => model.validate({ floors: [] }), /Stockwerke/);
  const bad = sample(); bad.floors[0].rooms[0].shapes = [[[0, 0], [1, 1]]];
  assert.throws(() => model.validate(bad), /Eckpunkte/);
  const far = sample(); far.floors[0].rooms[0].shapes[0][0] = [9999, 0];
  assert.throws(() => model.validate(far), /Zahl/);
  const dup = sample(); dup.floors[0].rooms[1].id = "a";
  assert.throws(() => model.validate(dup), /doppelt/);
  const evil = sample(); evil.floors[0].rooms[0].id = "../x";
  assert.throws(() => model.validate(evil), /Kennung/);
});

test("Ansicht: Geräte, Temperatur, Feuchte, Anwesenheit kommen über den HA-Bereich", async () => {
  model.replace(sample());
  const v = await model.view(null, { all: true });
  const a = v.floors[0].rooms.find((r) => r.id === "a");
  assert.equal(a.temp, 21.5);
  assert.equal(a.humidity, 48);
  assert.equal(a.occupied, true);
  assert.equal(a.lightsOn, 2);                                       // Decke + Stehlampe-Steckdose, nicht die Waschmaschine
  assert.deepEqual(a.devices.map((d) => d.id).sort(), ["light.decke_a", "switch.stehlampe_a", "switch.waschmaschine"]);   // Sensoren zählen, werden aber nicht als Gerät gelistet
  assert.deepEqual(a.areaNames, ["Raum A"]);
  const b = v.floors[0].rooms.find((r) => r.id === "b");
  assert.equal(b.temp, 20);                                          // NAS-Festplatte übersprungen, °F umgerechnet
  const personView = await model.view(null);
  assert.equal(personView.floors[0].rooms.some((r) => r.id === "keller_fremd"), false);
});

test("Editor: umbenennen, Gerät fest zuordnen und wieder lösen", async () => {
  model.replace(sample());
  model.rename("a", "Wohnzimmer");
  model.assign("light.decke_b", "a");
  let v = await model.view(null, { all: true });
  let a = v.floors[0].rooms.find((r) => r.id === "a");
  assert.equal(a.name, "Wohnzimmer");
  assert.ok(a.devices.find((d) => d.id === "light.decke_b").fixed);
  model.assign("light.decke_b", null);
  v = await model.view(null, { all: true });
  assert.ok(v.floors[0].rooms.find((r) => r.id === "b").devices.some((d) => d.id === "light.decke_b"));
  assert.throws(() => model.assign("kein gerät", "a"), /Kennung/);
  assert.throws(() => model.rename("gibtsnicht", "x"), /nicht gefunden/);
});

test("Editor: HA-Bereich umhängen nimmt ihn dem alten Raum weg", () => {
  model.replace(sample());
  model.setAreas("a", ["raum_a", "raum_b"]);
  const m = model.load();
  assert.deepEqual(m.floors[0].rooms[1].haAreas, []);
  assert.throws(() => model.setAreas("a", ["böse id"]), /Kennung/);
});

test("Editor: Räume zusammenlegen", async () => {
  model.replace(sample());
  const r = model.merge(["a", "b"], "Großer Raum");
  assert.equal(r.shapes.length, 2);
  assert.equal(model.roomArea(r), 40);
  const m = model.load();
  assert.deepEqual(m.floors[0].rooms.map((x) => x.id), ["a", "keller_fremd"]);
  const v = await model.view(null, { all: true });
  // Beide HA-Bereiche hängen jetzt am zusammengelegten Raum → beide Lampen sind drin.
  assert.deepEqual(v.floors[0].rooms[0].haAreas, ["raum_a", "raum_b"]);
  assert.equal(v.floors[0].rooms[0].devices.length, 4);
  assert.equal(v.floors[0].rooms[0].lightsOn, 2);
  assert.throws(() => model.merge(["a"]), /zwei/);
  assert.throws(() => model.merge(["a", "garten"]), /Außenbereiche/);
});

test("Geräte frei platzieren: Raum wird erkannt, außen mit negativen Koordinaten", async () => {
  const m = sample();
  m.outdoor = [{ id: "hof", name: "Hof", kind: "parking", shapes: [[[-3, -5], [10, -5], [10, 0], [-3, 0]]] }];
  model.replace(m);
  const first = m.floors[0];
  const r0 = first.rooms[0], [x0, y0] = r0.shapes[0][0];
  const p = model.place("light.decke_b", { floor: first.id || "eg", x: x0 + 0.5, y: y0 + 0.5 });
  assert.equal(p.room, model.load().floors[0].rooms[0].id);
  const q = model.place("switch.waschmaschine", { floor: "site", x: 2, y: -2 });
  assert.equal(q.room, "hof");
  const v = await model.view(null, { all: true });
  assert.equal(v.placements.length, 2);
  assert.ok(v.devices.some((d) => d.id === "light.decke_b"));
  assert.throws(() => model.place("light.decke_b", { floor: "mond", x: 1, y: 1 }));
  model.unplace("light.decke_b");
  assert.equal(Object.keys(model.load().placements).length, 1);
  const all = (m) => [...m.floors.flatMap((f) => f.rooms), ...m.outdoor];
  // Innentreppe bleibt beim Speichern erhalten, zu kleine wird abgelehnt
  const withStairs = model.load(); withStairs.floors[0].stairs = [{ x0: 1, y0: 1, x1: 1.8, y1: 4, top: "y1" }];
  assert.deepEqual(model.replace(withStairs).floors[0].stairs, [{ x0: 1, y0: 1, x1: 1.8, y1: 4, top: "y1" }]);
  withStairs.furniture = { "a:0": { x: 1, y: 2, rot: 450 }, "a:1": { hidden: true }, "BAD KEY": { x: 1, y: 1 } };
  const fu = model.replace(withStairs).furniture;
  assert.deepEqual(fu, { "a:0": { x: 1, y: 2, rot: 90 }, "a:1": { hidden: true } }, "Möbel werden geprüft und gekürzt");
  delete withStairs.furniture;
  // Zäune: werden geprüft, Tür bleibt auf dem Zaun, null = Vorschlag
  assert.equal(model.load().fences ?? null, null);
  const fz = model.setFences([{ id: "vorne", type: "privacy", pts: [[0, 0], [4.004, 0], [4, 3]], gates: [{ at: 99, w: 1, kind: "gate" }] }, { type: "quatsch", pts: [[1, 1], [2, 1]] }]);
  assert.deepEqual(fz[0], { id: "vorne", type: "privacy", pts: [[0, 0], [4, 0], [4, 3]], gates: [{ at: 7, w: 1, kind: "gate" }] });
  assert.equal(fz[1].type, "bars"); assert.equal(fz[1].id, "z2");
  assert.throws(() => model.setFences([{ pts: [[1, 1]] }]), /Punkte/);
  assert.throws(() => model.setFences([{ pts: [[1, 1], [1, 1.05]] }]), /zu kurz/);
  assert.equal(model.replace({ ...withStairs, fences: fz }).fences.length, 2, "Zäune bleiben beim Import erhalten");
  assert.equal(model.setFences(null), null);
  // Außen-Objekte
  const its = model.setItems([{ id: "baum_rot", kind: "baum", x: 3.8, y: 11, rot: 370, s: 1.15, color: "#5A2A2A" },
    { kind: "poller", x: 1, y: 2, light: "weiss", entity: "light.weg" }, { kind: "ufo", x: 0, y: 0 }]);
  assert.deepEqual(its[0], { id: "baum_rot", kind: "baum", x: 3.8, y: 11, rot: 10, s: 1.15, color: "#5a2a2a" });
  assert.equal(its.length, 2, "Unbekannte Objekte fallen weg"); assert.equal(its[1].entity, "light.weg");
  assert.throws(() => model.setItems([{ kind: "auto", x: 1, y: 1, s: 9 }]), /Größe/);
  assert.equal(model.setLocked(true), true); assert.equal(model.load().locked, true); model.setLocked(false);
  assert.equal(model.setItems(null), null);
  // Möbel: Größe, Farbe, selbst hinzugefügt
  const fa = model.setAllFurniture({ "eg:nab12": { kind: "sofa", x: 2, y: 3, rot: -90, s: 1.2, color: "#4C6A92" }, "wohnen:3": { x: 1, y: 1, sx: 1 }, "eg:nxx": { kind: "rakete", x: 0, y: 0 } });
  assert.deepEqual(fa["eg:nab12"], { x: 2, y: 3, rot: 270, s: 1.2, color: "#4c6a92", kind: "sofa" });
  assert.deepEqual(fa["wohnen:3"], { x: 1, y: 1, rot: 0 });
  assert.ok(!("eg:nxx" in fa), "unbekanntes Möbel wird weggelassen");
  assert.throws(() => model.moveFurniture("eg:nzz", { kind: "rakete", x: 0, y: 0 }), /Unbekanntes Möbel/);
  // Haus, Dach, Grundstück
  const hs = model.setHouse({ building: { upper: 2, roof: "sattel", roofColor: "#8C3A2A" }, roofItems: [{ kind: "pv", x: 4, w: 5, rows: 2 }, { kind: "x" }],
    plot: { left: 3, right: 5, front: 6, back: 10 }, paving: { w: 0.6 } });
  assert.equal(hs.building.roofColor, "#8c3a2a"); assert.equal(hs.roofItems.length, 1); assert.equal(hs.plot.ground, "rasen"); assert.equal(hs.paving.mat, "platten");
  assert.throws(() => model.setHouse({ building: { upper: 9 } }), /Obergeschosse/);
  assert.equal(model.replace({ ...model.load() }).plot.front, 6, "Grundstück bleibt beim Import");
  assert.deepEqual(model.setHouse({ building: null, roofItems: null, plot: null, paving: null }), { building: null, roofItems: null, plot: null, paving: null });
  withStairs.floors[0].rooms[0].floor = "stone";
  assert.equal(model.replace(withStairs).floors[0].rooms[0].floor, "stone", "Bodenbelag bleibt erhalten");
  withStairs.floors[0].stairs = [{ x0: 1, y0: 1, x1: 1.2, y1: 4 }];
  assert.throws(() => model.replace(withStairs), /Treppe zu klein/);
  assert.ok(!all(model.load()).some((r) => (r.devices || []).includes("light.decke_b")), "Entfernen löst die feste Zuordnung");
});

test("Raumansicht: eigene Möbel pro Raum", () => {
  model.replace(sample());
  model.setAllFurniture({ "a:0": { x: 1, y: 1, rot: 0 } });
  const r = model.setRoomFurniture("a", {
    "a:rx1": { kind: "ecksofa", x: 2, y: 2, rot: 180, w: 3.45, l2: 2.7, d: 1, side: "l", entity: "light.decke_a", color: "#AABBCC", junk: 1 },
    "a:rx2": { kind: "pflanze", x: 1, y: 3, v: 4.4, h: 0.3, e: 0.46 },
  });
  assert.deepEqual(r["a:rx1"], { x: 2, y: 2, rot: 180, kind: "ecksofa", w: 3.45, l2: 2.7, d: 1, side: "l", color: "#aabbcc", entity: "light.decke_a" });
  assert.equal(r["a:rx2"].v, 4);
  assert.throws(() => model.setRoomFurniture("a", { "a:ry": { kind: "rakete", x: 1, y: 1 } }), /Unbekanntes/);
  assert.throws(() => model.setRoomFurniture("a", { "b:ry": { kind: "tv", x: 1, y: 1 } }), /Ungültiges Möbelstück/);
  assert.throws(() => model.setRoomFurniture("a", { "a:ry": { kind: "tv", x: 1, y: 1, entity: "kein gerät" } }), /Ungültiges Gerät/);
  // 3D-Haus speichert seine Möbel neu → Raumansicht-Möbel bleiben
  model.setAllFurniture({ "a:1": { x: 2, y: 2, rot: 90 }, "a:rboese": { kind: "tv", x: 0, y: 0 } });
  const f = model.load().furniture;
  assert.ok(f["a:rx1"] && f["a:rx2"] && f["a:1"] && !f["a:0"] && !f["a:rboese"]);
  model.resetFurniture?.();
  assert.ok(model.load().furniture["a:rx1"], "Zurücksetzen im 3D-Haus lässt die Raumansicht in Ruhe");
  // anderer Raum bleibt unberührt, leer = Vorschlag
  model.setRoomFurniture("b", { "b:r1": { kind: "bett", x: 6, y: 1 } });
  assert.deepEqual(model.setRoomFurniture("a", {}), {});
  assert.ok(model.load().furniture["b:r1"]);
});

test("Raum-Möbel: Sperre, Name und neue Möbelarten bleiben, Unsinn fliegt raus", () => {
  const model = require("../src/model");
  const out = model.cleanRoomPieces("wohnzimmer", {
    "wohnzimmer:ra1": { kind: "klima", x: 1, y: 2, rot: 270, lock: true, label: "Klima <b>oben</b>\u0007" },
    "wohnzimmer:ra2": { kind: "waschmaschine", x: 0.5, y: 0.5, lock: "ja" },
    "wohnzimmer:ra3": { kind: "handtuchheizung", x: 0.1, y: 0.2 },
  });
  assert.strictEqual(out["wohnzimmer:ra1"].lock, true);
  assert.strictEqual(out["wohnzimmer:ra1"].label, "Klima boben/b");
  assert.strictEqual(out["wohnzimmer:ra1"].kind, "klima");
  assert.strictEqual(out["wohnzimmer:ra2"].lock, undefined, "nur echtes true sperrt");
  assert.strictEqual(out["wohnzimmer:ra3"].kind, "handtuchheizung");
  assert.throws(() => model.cleanRoomPieces("wohnzimmer", { "kueche:ra1": { kind: "sofa", x: 1, y: 1 } }), /Ungültiges Möbelstück/);
  assert.throws(() => model.cleanRoomPieces("../x", {}), /Ungültiger Raum/);
  const many = Object.fromEntries(Array.from({ length: 121 }, (_, i) => [`bad:r${i}`, { kind: "wc", x: 1, y: 1 }]));
  assert.throws(() => model.cleanRoomPieces("bad", many), /höchstens 120/);
});

test("Garten: jedes Stück aus dem Katalog bleibt beim Speichern erhalten (auch Straße, Wiese … mit Breite und Länge)", () => {
  // Katalog aus der Weboberfläche lesen: alles, was man hinstellen kann, muss der Server kennen
  const web = path.join(__dirname, "../web"), src = fs.readFileSync(path.join(web, "site3d.js"), "utf8"), neu = fs.readFileSync(path.join(web, "garten3d.js"), "utf8");
  const teil = (t, a) => { const i = t.indexOf(a); return t.slice(i, t.indexOf("\n};", i)); };
  const kinds = [...(teil(src, "export const ITEM_TYPES") + teil(neu, "export const MEHR")).matchAll(/^ {2}([a-z]+): \{ name:/gm)].map((m) => m[1]);
  assert.ok(kinds.length > 60, "Katalog gelesen: " + kinds.length);
  const its = model.setItems(kinds.map((kind, i) => ({ id: "k" + i, kind, x: i % 20, y: 5, w: 5.5, d: 14 })));
  assert.deepEqual(its.map((i) => i.kind), kinds);
  assert.ok(its.every((i) => i.w === 5.5 && i.d === 14));
  model.setItems(null);
});

test("Haus: Dachform, Deckung, Fassade, Türen, Sockel und Nachbarn werden geprüft und gespeichert", () => {
  const b = model.setHouse({ building: { upper: 1, roof: "walm", first: "quer", roofMat: "pfanne", roofColor: "#8C3A2A", wall: { mat: "putz", color: "#E6D9B8" }, wallUp: { mat: "foto", photo: "0123456789abcdef0123", size: 3 },
    frameColor: "#383E42", doorColor: "#7a1f1f", base: 0.4, type: "doppel", neighbors: { right: true } }, roofItems: [{ kind: "dachfenster", x: 4, w: 2, u: 0.5 }, { kind: "sat", x: 2 }] });
  assert.deepEqual(b.building, { upper: 1, roof: "walm", roofColor: "#8c3a2a", pitch: 43, frameColor: "#383e42", doorColor: "#7a1f1f", roofMat: "pfanne", first: "quer", wall: { mat: "putz", color: "#e6d9b8" },
    wallUp: { mat: "foto", photo: "0123456789abcdef0123", size: 3 }, base: 0.4, type: "doppel", neighbors: { left: false, right: true } });
  assert.deepEqual(b.roofItems.map((r) => r.kind), ["dachfenster", "sat"]);
  const boese = model.setHouse({ building: { roof: "pyramide", roofMat: "gold", wall: { mat: "x" }, wallUp: { mat: "foto", photo: "../../etc/passwd" }, type: "burg" } }).building;
  assert.deepEqual(boese, { upper: 1, roof: "sattel", roofColor: "#2a2c31", pitch: 43, wallUp: { mat: "foto" } });
  model.setHouse({ building: null, roofItems: null });
});

test("Eigenes Foto für Fassade und Dach: nur echte JPEG-Bilder, Kennung aus dem Inhalt", () => {
  const jpg = Buffer.concat([Buffer.from([0xff, 0xd8]), Buffer.alloc(900, 7)]), url = "data:image/jpeg;base64," + jpg.toString("base64");
  const id = model.addHousePhoto(url);
  assert.match(id, /^[a-f0-9]{20}$/); assert.equal(model.addHousePhoto(url), id);
  assert.ok(model.housePhoto(id).equals(jpg));
  assert.equal(model.housePhoto("../settings"), null); assert.equal(model.housePhoto("f".repeat(20)), null);
  for (const x of ["", "data:image/png;base64,AAAA", "data:image/jpeg;base64," + Buffer.alloc(900, 1).toString("base64")]) assert.throws(() => model.addHousePhoto(x));
});
