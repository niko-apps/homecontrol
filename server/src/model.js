// Home Control – © 2026 Niko.T (github.com/niko-apps) · MIT-Lizenz
// Hausmodell: Stockwerke und Räume in Metern (aus dem Grundriss). Grundlage für Raum-Editor und 3D-Plan.
// Gespeichert in house_model.json:
// { name, width, depth,
//   floors: [{ id, name, level, height, rooms: [Raum], doors: [{ x, y, len, dir: "h"|"v", open? }],
//              windows: [{ x, y, len, dir, sill, h }],      // open = Durchgang ohne Türblatt; Fenster in Außenwänden
//              stairs: [{ x0, y0, x1, y1, top, from?, to?, steps?, door?, rails?, material? }] }],
//              // Treppe: Öffnung im Boden, top = Seite mit der obersten Stufe (x0|x1|y0|y1); from/to = Höhe unten/oben (≤ 0, relativ
//              // zum Geschoss; from = to → Podest), steps = Stufenzahl, door = Tür oben, rails = Kanten mit Geländer
//   outdoor: [{ id, name, haAreas, side, kind, shapes, devices }],   // shapes dürfen außerhalb des Hauses liegen (auch negativ)
//   placements: { entity_id: { floor, x, y, h } },                  // frei platzierte Geräte (floor = Stockwerk-ID oder "site" = außen)
//   furniture: { "raum-id:nr": { x, y, rot } | { hidden: true } },   // von Hand verschobene/entfernte Möbel im 3D-Haus
//   fences: null | [{ id, type: "bars"|"privacy"|"rail", pts: [[x,y], …], gates: [{ at, w, kind: "door"|"gate" }] }] }
//           // Zäune/Geländer außen; null = Vorschlag aus dem 3D-Haus; at = Meter ab dem ersten Punkt (Mitte der Tür)
//   items: null | [{ id, kind, x, y, rot, s, w?, h?, v?, color?, color2?, light?, entity? }]   // Außen-Objekte (Bäume, Autos, Leuchten …)
//   building: { upper, roof: "sattel"|"flach", roofColor, pitch, shutterColor? } · roofItems: null | [{ id, kind: pv|gaube|kamin, side, x, w, rows?, u? }]
//   plot: null | { left, right, front, back, ground: rasen|kies|erde|keiner } (Abstand Grundstücksgrenze ↔ Hauswand in m)
//   paving: null | { w, mat: platten|kies }                                  // Plattenweg ringsum am Haus
//   locked: true|false                                                                    // Hausplan gesperrt (Bearbeiten erst nach Entsperren)
// Raum: { id, name, haAreas, kind, visible, shapes: [[[x,y], …], …], devices: [entity_id, …], floor? (wood|tile|stone|concrete) }
//   kind:    room · stairs · passage · corridor · shared · rented
//   shapes:  ein oder mehrere Vielecke (nach dem Zusammenlegen mehrere); x nach rechts, y nach hinten → vorne, in Metern
//   devices: fest zugeordnete Geräte; alle anderen kommen automatisch über die HA-Bereiche (haAreas) dazu.
"use strict";
const { readJSON, writeJSON } = require("./core");
const house = require("./house");
const ha = require("./ha");
const lampe = require("./lampe");

const FILE = "house_model.json";
const KINDS = new Set(["room", "stairs", "passage", "corridor", "shared", "rented"]);
const SIDES = new Set(["front", "back", "left", "right", "around"]);
const OUT_KINDS = new Set(["garden", "parking", "terrace", "stairs", "path", "street", "wall", "garage"]);
const SITE_LO = -60, SITE_HI = 260;      // Grundstück darf über das Haus hinausgehen
const MAX_M = 200;                       // größtes erlaubtes Maß in Metern
const ID_RE = /^[a-z0-9_]{1,40}$/;
const ENTITY_RE = /^[a-z_]+\.[a-z0-9_]+$/;

const slug = (s) => String(s).toLowerCase().normalize("NFKD").replace(/[^a-z0-9]+/g, "_").replace(/^_|_$/g, "").slice(0, 40) || "raum";
const m = (v) => Math.round(Number(v) * 100) / 100;                       // auf Zentimeter runden
const text = (v, max = 60) => String(v ?? "").trim().slice(0, max);
const empty = () => ({ name: "", width: 0, depth: 0, floors: [], outdoor: [], placements: {}, furniture: {}, fences: null, items: null, locked: false });

function load() { return { ...empty(), ...readJSON(FILE, {}) }; }
function save(model) { writeJSON(FILE, model); }

// ---------- Prüfen (alles, was von außen kommt, läuft hier durch) ----------
function num(v, what, lo = 0, hi = MAX_M) {
  const n = Number(v);
  if (!Number.isFinite(n) || n < lo || n > hi) throw new Error(`${what}: Zahl zwischen ${lo} und ${hi} erwartet`);
  return m(n);
}
function cleanId(v, what) {
  const id = String(v ?? "");
  if (!ID_RE.test(id)) throw new Error(`${what}: ungültige Kennung „${id.slice(0, 40)}“`);
  return id;
}
function cleanDevices(list) {
  if (list == null) return [];
  if (!Array.isArray(list)) throw new Error("devices muss eine Liste sein");
  return [...new Set(list.slice(0, 300).map(String).filter((id) => ENTITY_RE.test(id)))];
}
function cleanAreas(v, where) {
  const list = v == null ? [] : Array.isArray(v) ? v : [v];
  if (list.length > 10) throw new Error(`${where}: höchstens 10 HA-Bereiche`);
  return [...new Set(list.filter(Boolean).map((a) => cleanId(a, where + " HA-Bereich")))];
}
function cleanShape(pts, where, lo = 0, hi = MAX_M) {
  if (!Array.isArray(pts) || pts.length < 3 || pts.length > 64) throw new Error(`${where}: Fläche braucht 3–64 Eckpunkte`);
  return pts.map((p) => {
    if (!Array.isArray(p) || p.length !== 2) throw new Error(`${where}: Eckpunkt [x, y] erwartet`);
    return [num(p[0], where, lo, hi), num(p[1], where, lo, hi)];
  });
}
function cleanPlacement(p, floorIds, where) {
  const floor = String(p?.floor || "");
  if (floor !== "site" && !floorIds.has(floor)) throw new Error(`${where}: unbekanntes Stockwerk „${floor.slice(0, 20)}“`);
  return { floor, x: num(p.x, where, SITE_LO, SITE_HI), y: num(p.y, where, SITE_LO, SITE_HI), h: num(p.h ?? 0, where, -5, 30) };
}
// Bodenbelag im 3D-Haus (ohne Angabe: passend zur Raumart)
const FLOORS = new Set(["wood", "tile", "stone", "concrete"]);
// Raumart (unabhängig vom Namen und der Sprache): bestimmt Möbel und Boden im 3D-Haus
const ROOM_TYPES = new Set(["living", "dining", "kitchen", "bath", "bedroom", "kidroom", "office", "hall", "laundry", "storage", "hobby", "wardrobe", "none"]);
function cleanRoom(r, where) {
  const name = text(r?.name);
  if (!name) throw new Error(`${where}: Name fehlt`);
  const kind = KINDS.has(r.kind) ? r.kind : "room";
  if (!Array.isArray(r.shapes) || !r.shapes.length || r.shapes.length > 20) throw new Error(`${where}: 1–20 Flächen erwartet`);
  return {
    id: r.id ? cleanId(r.id, where) : slug(name),
    name,
    haAreas: cleanAreas(r.haAreas ?? r.haArea, where),
    kind,
    visible: r.visible !== false && kind !== "rented",
    shapes: r.shapes.map((s, i) => cleanShape(s, `${where} Fläche ${i + 1}`)),
    devices: cleanDevices(r.devices),
    ...(FLOORS.has(r.floor) ? { floor: r.floor } : {}),
    ...(ROOM_TYPES.has(r.type) ? { type: r.type } : {}),
  };
}
function validate(input) {
  if (!input || typeof input !== "object") throw new Error("Hausmodell fehlt");
  const out = { name: text(input.name, 80), width: num(input.width ?? 0, "width"), depth: num(input.depth ?? 0, "depth"), floors: [], outdoor: [], placements: {}, furniture: {}, fences: null, items: null, locked: false };
  const ids = new Set();
  const unique = (id, where) => { if (ids.has(id)) throw new Error(`${where}: Kennung „${id}“ doppelt`); ids.add(id); return id; };
  if (!Array.isArray(input.floors) || !input.floors.length || input.floors.length > 10) throw new Error("1–10 Stockwerke erwartet");
  for (const [fi, f] of input.floors.entries()) {
    const where = `Stockwerk ${fi + 1}`;
    if (!Array.isArray(f.rooms) || f.rooms.length > 200) throw new Error(`${where}: Raumliste fehlt oder zu lang`);
    const floor = {
      id: unique(cleanId(f.id || slug(f.name), where), where),
      name: text(f.name) || where,
      level: Math.round(num(f.level ?? 0, where + " level", -5, 20)),
      height: num(f.height ?? 2.5, where + " height", 1.8, 6),
      ...(f.attic === true ? { attic: true } : {}),
      rooms: [],
      doors: [],
      windows: [],
      stairs: [],
    };
    for (const [ri, r] of f.rooms.entries()) {
      const room = cleanRoom(r, `${floor.name}, Raum ${ri + 1}`);
      unique(room.id, room.name);
      floor.rooms.push(room);
    }
    for (const d of (Array.isArray(f.doors) ? f.doors : []).slice(0, 200)) {
      const door = { x: num(d.x, where + " Tür"), y: num(d.y, where + " Tür"), len: num(d.len, where + " Tür", 0.3, 5), dir: d.dir === "v" ? "v" : "h" };
      if (d.open) door.open = true;
      if (d.h != null) door.h = num(d.h, where + " Tür", 1.5, 3);
      floor.doors.push(door);
    }
    for (const w of (Array.isArray(f.windows) ? f.windows : []).slice(0, 200)) {
      floor.windows.push({ x: num(w.x, where + " Fenster"), y: num(w.y, where + " Fenster"), len: num(w.len, where + " Fenster", 0.2, 6),
        dir: w.dir === "v" ? "v" : "h", sill: num(w.sill ?? 0.9, where + " Fenster", 0, 2.5), h: num(w.h ?? 1.3, where + " Fenster", 0.2, 3) });
    }
    for (const t of (Array.isArray(f.stairs) ? f.stairs : []).slice(0, 10)) {
      const st = { x0: num(t.x0, where + " Treppe"), y0: num(t.y0, where + " Treppe"), x1: num(t.x1, where + " Treppe"), y1: num(t.y1, where + " Treppe"),
        top: ["x0", "x1", "y0", "y1"].includes(t.top) ? t.top : "y1" };
      // optional: from/to = Höhe unten/oben relativ zum Boden dieses Geschosses (≤ 0; ohne from: Boden darunter, ohne to: 0)
      if (t.from != null) st.from = num(t.from, where + " Treppe", -6, 0);
      if (t.to != null) st.to = num(t.to, where + " Treppe", -6, 0);
      if (st.from != null && st.to != null && st.from > st.to) throw new Error(`${where}: Treppe – unten liegt höher als oben`);
      if (t.steps != null) st.steps = Math.round(num(t.steps, where + " Treppe", 0, 40));
      if (t.door === true) st.door = true;                                   // Tür an der obersten Stufe
      if (Array.isArray(t.rails)) st.rails = t.rails.filter((r) => ["x0", "x1", "y0", "y1"].includes(r)).slice(0, 4);
      if (t.material === "stone") st.material = "stone";
      if (st.x1 - st.x0 < 0.5 || st.y1 - st.y0 < 0.5) throw new Error(`${where}: Treppe zu klein`);
      floor.stairs.push(st);
    }
    out.floors.push(floor);
  }
  for (const [i, o] of (Array.isArray(input.outdoor) ? input.outdoor : []).slice(0, 30).entries()) {
    const name = text(o.name); if (!name) throw new Error(`Außenbereich ${i + 1}: Name fehlt`);
    const shapes = Array.isArray(o.shapes) ? o.shapes.slice(0, 20).map((sh, k) => cleanShape(sh, `${name} Fläche ${k + 1}`, SITE_LO, SITE_HI)) : [];
    out.outdoor.push({
      id: unique(cleanId(o.id || slug(name), name), name), name,
      haAreas: cleanAreas(o.haAreas ?? o.haArea, name),
      side: SIDES.has(o.side) ? o.side : "around",
      kind: OUT_KINDS.has(o.kind) ? o.kind : "garden",
      shapes,
      devices: cleanDevices(o.devices),
    });
  }
  const floorIds = new Set(out.floors.map((f) => f.id));
  const pl = input.placements && typeof input.placements === "object" ? Object.entries(input.placements).slice(0, 500) : [];
  for (const [id, p] of pl) if (ENTITY_RE.test(id)) out.placements[id] = cleanPlacement(p, floorIds, id);
  const fu = input.furniture && typeof input.furniture === "object" ? Object.entries(input.furniture).slice(0, 1000) : [];
  for (const [key, p] of fu) if (FURN_RE.test(key)) { try { out.furniture[key] = cleanFurniture(p, key); } catch { /* unbekanntes Möbel weglassen */ } }
  if (Array.isArray(input.fences)) out.fences = cleanFences(input.fences);
  if (Array.isArray(input.items)) out.items = cleanItems(input.items);
  if (input.locked === true) out.locked = true;
  Object.assign(out, cleanHouse(input));
  return out;
}

// ---------- Suchen ----------
// Alle Räume und Außenbereiche als flache Liste (mit Stockwerk).
function places(model = load()) {
  const out = [];
  for (const f of model.floors) for (const r of f.rooms) out.push({ place: r, floor: f });
  for (const o of model.outdoor) out.push({ place: o, floor: null });
  return out;
}
function findPlace(model, id) {
  const hit = places(model).find((p) => p.place.id === id);
  if (!hit) throw new Error("Raum nicht gefunden");
  return hit;
}
// Fläche eines Vielecks (Schnürsenkel-Formel), in m².
function area(shape) {
  let a = 0;
  for (let i = 0; i < shape.length; i++) { const [x1, y1] = shape[i], [x2, y2] = shape[(i + 1) % shape.length]; a += x1 * y2 - x2 * y1; }
  return Math.abs(a) / 2;
}
const roomArea = (r) => m(r.shapes.reduce((s, sh) => s + area(sh), 0));

// ---------- Ändern (Raum-Editor) ----------
// Beim Ersetzen wird das bisherige Haus aufgehoben (house_model_vorher.json) und lässt sich zurückholen.
const VORHER = "house_model_vorher.json";
function replace(input) { const model = validate(input), alt = load(); if (alt.floors.length) writeJSON(VORHER, alt); save(model); return model; }
const hasPrevious = () => !!readJSON(VORHER, null)?.floors?.length;
function restorePrevious() { const alt = readJSON(VORHER, null); if (!alt?.floors?.length) throw new Error("Es gibt kein früheres Haus"); const jetzt = load(), model = validate(alt); if (jetzt.floors.length) writeJSON(VORHER, jetzt); save(model); return model; }
// Grundriss ändern (Räume bauen): Form, Türen, Fenster, Treppen und Maße kommen neu, alles andere bleibt am Raum hängen –
// HA-Bereiche, Geräte und Möbel gehören weiter zu ihrem Raum, solange es ihn gibt.
function setPlan(input) {
  const model = load(), alt = new Map(places(model).map(({ place }) => [place.id, place])), nimm = (o, felder) => Object.fromEntries(felder.filter((k) => o?.[k] !== undefined).map((k) => [k, o[k]]));
  if (!Array.isArray(input?.floors)) throw new Error("Grundriss fehlt");
  const floors = input.floors.map((f) => ({ ...nimm(f, ["id", "name", "level", "height", "attic", "doors", "windows", "stairs"]), rooms: (Array.isArray(f.rooms) ? f.rooms : []).map((r) => {
    const a = alt.get(r?.id); return { ...nimm(r, ["id", "name", "kind", "type", "floor", "shapes", "visible"]), haAreas: a?.haAreas || r?.haAreas || [], devices: a?.devices || r?.devices || [] }; }) }));
  const ids = new Set(floors.flatMap((f) => [f.id, ...f.rooms.map((r) => r.id)])), stock = new Set([...floors.map((f) => f.id), "site"]);
  const next = validate({ ...model, width: input.width ?? model.width, depth: input.depth ?? model.depth, floors, ...(Array.isArray(input.outdoor) ? { outdoor: input.outdoor.map((o) => ({ ...o, haAreas: alt.get(o?.id)?.haAreas || [], devices: alt.get(o?.id)?.devices || [] })) } : {}), ...(Array.isArray(input.items) ? { items: input.items } : {}),
    placements: Object.fromEntries(Object.entries(model.placements || {}).filter(([, p]) => stock.has(p.floor))), furniture: Object.fromEntries(Object.entries(input.furniture || model.furniture || {}).filter(([k]) => ids.has(k.split(":")[0]))) });
  save(next); return next;
}
function reset() { save(empty()); }

function rename(id, name) {
  const model = load();
  const n = text(name); if (!n) throw new Error("Name fehlt");
  findPlace(model, id).place.name = n;
  save(model);
}
// Raum mit Home-Assistant-Bereichen verknüpfen (leere Liste = lösen). Ein Bereich gehört höchstens zu einem Raum.
function setAreas(id, areas) {
  const model = load();
  const list = cleanAreas(areas, "Raum");
  const target = findPlace(model, id).place;
  for (const { place } of places(model)) place.haAreas = (place.haAreas || []).filter((a) => !list.includes(a));
  target.haAreas = list;
  save(model);
}
function setVisible(id, visible) {
  const model = load();
  const { place, floor } = findPlace(model, id);
  if (!floor) throw new Error("Außenbereiche sind immer sichtbar");
  place.visible = !!visible;
  save(model);
}
// Bodenbelag eines Raums (wood|tile|stone|concrete); null = automatisch nach Raumart
function setFloor(id, mat) {
  const model = load();
  const { place, floor } = findPlace(model, id);
  if (!floor) throw new Error("Boden gibt es nur in Räumen");
  if (mat && !FLOORS.has(mat)) throw new Error("Unbekannter Boden");
  if (mat) place.floor = mat; else delete place.floor;
  save(model);
}
// Gerät fest einem Raum geben (aus allen anderen entfernt); roomId null = wieder automatisch über den HA-Bereich.
function assign(entityId, roomId) {
  const id = String(entityId || "");
  if (!ENTITY_RE.test(id)) throw new Error("Ungültige Geräte-Kennung");
  const model = load();
  const target = roomId ? findPlace(model, roomId).place : null;
  for (const { place } of places(model)) place.devices = (place.devices || []).filter((d) => d !== id);
  if (target) target.devices.push(id);
  save(model);
}
// Gerät frei auf den Plan setzen (Ziehen & Ablegen). Liegt der Punkt in einem Raum/Außenbereich, gehört das Gerät
// ab dann fest dorthin (wie „assign“). floor = Stockwerk-ID oder "site" (außen, h = Höhe an der Hauswand).
function place(entityId, p) {
  const id = String(entityId || "");
  if (!ENTITY_RE.test(id)) throw new Error("Ungültige Geräte-Kennung");
  const model = load();
  model.placements = model.placements || {};
  const spot = cleanPlacement(p, new Set(model.floors.map((f) => f.id)), "Platz");
  model.placements[id] = spot;
  let target = null;
  if (spot.floor === "site") {
    const wall = spot.h > 0.3 ? model.outdoor.find((o) => o.kind === "wall") : null;   // hoch an der Hauswand
    target = wall || model.outdoor.find((o) => (o.shapes || []).some((sh) => inside([spot.x, spot.y], sh)));
  } else {
    const f = model.floors.find((x) => x.id === spot.floor);
    target = f.rooms.find((r) => r.shapes.some((sh) => inside([spot.x, spot.y], sh))) || null;
  }
  for (const { place: pl } of places(model)) pl.devices = (pl.devices || []).filter((d) => d !== id);
  if (target) target.devices.push(id);
  save(model);
  return { ...spot, room: target?.id || null };
}
// ---------- Möbel (3D-Haus) ----------
// Schlüssel = Raum-ID + Nummer des Möbelstücks im Raum (so wie das 3D-Haus sie aufstellt).
// Schlüssel „raum:nr“ = automatisch gestelltes Möbel, „stockwerk:n…“ = selbst hinzugefügtes (dann mit kind)
// „raum:r…“ = Möbel der Raumansicht (verstellbar: w/h/d in Metern, e = Höhe über dem Boden, l2 = Länge der Ecke beim Ecksofa)
const FURN_RE = /^[a-z0-9_-]{1,40}:(\d{1,3}|n[a-z0-9]{1,10}|r[a-z0-9]{1,10})$/;
const ROOM_KINDS = new Set(["ecksofa", "sofa", "sessel", "couchtisch", "teppich", "lowboard", "tv", "wandboard", "vitrine", "sideboard", "regal", "stehlampe",
  "deckenlampe", "pflanze", "bild", "kerzen", "esstisch", "stuhl", "bett", "nachttisch", "kleiderschrank", "kommode", "schreibtisch", "buerostuhl", "kueche",
  "kuehlschrank", "wanne", "dusche", "wc", "waschtisch", "klima", "laufband", "handtuchheizung", "waschmaschine", "trockner", "heimtrainer", "garderobe", "schuhschrank", "werkbank", "lagerregal"]);
const FURN_KINDS = new Set(["bett2", "bett1", "nachttisch", "schrank", "kommode", "sofa", "sessel", "couchtisch", "tv", "teppich", "regal", "pflanze", "stehlampe",
  "esstisch", "stuhl", "kueche", "kuehlschrank", "schreibtisch", "werkbank", "bank", "wanne", "wc", "waschbecken", "waschmaschine"]);
function cleanFurniture(p, key = "") {
  if (p?.hidden === true) return { hidden: true };
  const out = { x: num(p?.x, "Möbel", -50, 80), y: num(p?.y, "Möbel", -50, 80), rot: ((Math.round(num(p?.rot ?? 0, "Möbel", -720, 720)) % 360) + 360) % 360 };
  if (p?.s != null && Number(p.s) !== 1) out.s = num(p.s, "Möbel-Größe", 0.3, 3);
  if (p?.sx != null && Number(p.sx) !== 1) out.sx = num(p.sx, "Möbel-Breite", 0.3, 3);
  if (COLOR_RE.test(p?.color || "")) out.color = p.color.toLowerCase();
  if (/:n/.test(key)) { if (!FURN_KINDS.has(p?.kind)) throw new Error("Unbekanntes Möbelstück"); out.kind = p.kind; }
  if (/:r/.test(key)) {
    if (!ROOM_KINDS.has(p?.kind)) throw new Error("Unbekanntes Möbelstück");
    out.kind = p.kind;
    for (const k of ["w", "h", "d", "l2"]) if (p[k] != null) out[k] = num(p[k], "Möbel-Maß", 0.01, 12);
    if (p.e != null) out.e = num(p.e, "Möbel-Höhe", 0, 4);
    if (p.v != null) out.v = Math.round(num(p.v, "Möbel-Variante", 0, 9));
    if (p.side === "l" || p.side === "r") out.side = p.side;
    if (COLOR_RE.test(p?.color || "")) out.color = p.color.toLowerCase();
    if (p.entity != null && p.entity !== "") { if (!ENTITY_RE.test(String(p.entity))) throw new Error("Ungültiges Gerät"); out.entity = String(p.entity); }
    if (p.lock === true) out.lock = true;
    const label = String(p.label ?? "").replace(/[<>\u0000-\u001f]/g, "").trim().slice(0, 30); if (label) out.label = label;
  }
  return out;
}
function setAllFurniture(map) {
  const model = load();
  const out = {};
  for (const [key, p] of Object.entries(map && typeof map === "object" ? map : {}).slice(0, 400)) if (FURN_RE.test(key) && !/:r/.test(key)) { try { out[key] = cleanFurniture(p, key); } catch { /* weglassen */ } }
  // Möbel der Raumansicht („:r…“) gehören nicht dem 3D-Haus – sie bleiben, wie sie gespeichert sind
  for (const [key, p] of Object.entries(model.furniture || {})) if (/:r/.test(key)) out[key] = p;
  model.furniture = out; save(model);
  return out;
}
// Raumansicht: alle eigenen Möbel eines Raums auf einmal ersetzen (pieces = { "raum:r…": {…} }; leer = Vorschlag wieder zeigen)
function cleanRoomPieces(roomId, pieces) {
  roomId = String(roomId || "");
  if (!ID_RE.test(roomId)) throw new Error("Ungültiger Raum");
  const list = Object.entries(pieces && typeof pieces === "object" ? pieces : {});
  if (list.length > 120) throw new Error("Zu viele Möbel in einem Raum (höchstens 120)");
  const out = {};
  for (const [key, p] of list) {
    if (!key.startsWith(roomId + ":r") || !FURN_RE.test(key)) throw new Error("Ungültiges Möbelstück: " + key);
    out[key] = cleanFurniture(p, key);
  }
  return out;
}
function setRoomFurniture(roomId, pieces) {
  roomId = String(roomId || "");
  const clean = cleanRoomPieces(roomId, pieces);
  const model = load();
  const keep = Object.fromEntries(Object.entries(model.furniture || {}).filter(([k]) => !k.startsWith(roomId + ":r")));
  Object.assign(keep, clean);
  if (Object.keys(keep).length > 600) throw new Error("Zu viele Möbel");
  model.furniture = keep; save(model);
  return Object.fromEntries(Object.entries(keep).filter(([k]) => k.startsWith(roomId + ":r")));
}
function moveFurniture(key, p) {
  key = String(key || "");
  if (!FURN_RE.test(key)) throw new Error("Ungültiges Möbelstück");
  const model = load();
  model.furniture = model.furniture || {};
  if (p === null) delete model.furniture[key]; else model.furniture[key] = cleanFurniture(p, key);
  if (Object.keys(model.furniture).filter((k) => !/:r/.test(k)).length > 400) throw new Error("Zu viele verschobene Möbel");
  save(model);
  return model.furniture[key] || null;
}
// ---------- Zäune (3D-Haus, außen) ----------
const FENCE_TYPES = new Set(["bars", "privacy", "rail"]);
function cleanFences(list) {
  if (!Array.isArray(list)) throw new Error("Zaunliste fehlt");
  if (list.length > 80) throw new Error("Zu viele Zäune (höchstens 80)");
  const ids = new Set();
  return list.map((f, i) => {
    const where = `Zaun ${i + 1}`;
    if (!Array.isArray(f?.pts) || f.pts.length < 2 || f.pts.length > 60) throw new Error(`${where}: 2–60 Punkte erwartet`);
    const pts = f.pts.map((p) => [m(num(p?.[0], where, SITE_LO, SITE_HI)), m(num(p?.[1], where, SITE_LO, SITE_HI))]);
    let len = 0; for (let k = 1; k < pts.length; k++) len += Math.hypot(pts[k][0] - pts[k - 1][0], pts[k][1] - pts[k - 1][1]);
    if (len < 0.2) throw new Error(`${where}: zu kurz`);
    let id = typeof f.id === "string" && ID_RE.test(f.id) ? f.id : `z${i + 1}`;
    while (ids.has(id)) id += "_";
    ids.add(id);
    const gates = (Array.isArray(f.gates) ? f.gates : []).slice(0, 12).map((g) => ({
      at: m(Math.min(len, num(g?.at, where + " Tür", 0, SITE_HI))), w: m(num(g?.w ?? 1, where + " Tür", 0.6, 6)), kind: g?.kind === "gate" ? "gate" : "door",
    }));
    return { id, type: FENCE_TYPES.has(f.type) ? f.type : "bars", pts, gates };
  });
}
function setFences(list) {
  const model = load();
  model.fences = list === null ? null : cleanFences(list);
  save(model);
  return model.fences;
}
// ---------- Außen-Objekte (Bäume, Autos, Tonnen, Leuchten …) ----------
const ITEM_KINDS = new Set(["strasse", "einfahrt", "stellplatz", "weg", "wiese", "rasen", "beet", "kiesflaeche", "terrasse", "teich", "pool", "baumgruppe", "blumentopf", "hochbeet", "motorrad", "fahrrad", "wohnmobil", "wohnwagen", "anhaenger", "lkw", "bus", "traktor", "boot",
  "carport", "garage", "gartenhaus", "gewaechshaus", "pavillon", "gartenmauer", "stufen", "schaukel", "spielturm", "sandkasten", "tischtennis", "basketball", "tor", "sonnenschirm", "liege", "bank", "lounge", "grill", "feuerschale", "brunnen", "whirlpool", "waeschespinne", "regentonne", "hundehuette",
  "laterne", "strahler", "lichterkette", "wallbox", "waermepumpe", "markise", "vordach", "baum", "nadelbaum", "strauch", "hecke", "auto", "tonne", "gartentisch", "trampolin", "poller", "wandleuchte", "garagenleuchte", "steckdose", "briefkasten", "klingel"]);
const COLOR_RE = /^#[0-9a-f]{6}$/i;
function cleanItems(list) {
  if (!Array.isArray(list)) throw new Error("Objektliste fehlt");
  if (list.length > 400) throw new Error("Zu viele Objekte (höchstens 400)");
  const ids = new Set();
  return list.filter((it) => ITEM_KINDS.has(it?.kind)).map((it, i) => {
    const where = `Objekt ${i + 1}`;
    let id = typeof it.id === "string" && ID_RE.test(it.id) ? it.id : `o${i + 1}`;
    while (ids.has(id)) id += "_";
    ids.add(id);
    const o = { id, kind: it.kind, x: num(it.x, where, SITE_LO, SITE_HI), y: num(it.y, where, SITE_LO, SITE_HI),
      rot: Math.round(((Number(it.rot) || 0) % 360 + 360) % 360), s: num(it.s ?? 1, where + " Größe", 0.2, 4) };
    if (it.w != null) o.w = num(it.w, where + " Breite", 0.3, 80);
    if (it.d != null) o.d = num(it.d, where + " Länge", 0.3, 80);
    if (it.h != null) o.h = num(it.h, where + " Höhe", 0, 12);
    if (typeof it.v === "string" && /^[a-z]{2,20}$/.test(it.v)) o.v = it.v;
    if (COLOR_RE.test(it.color || "")) o.color = it.color.toLowerCase();
    if (COLOR_RE.test(it.color2 || "")) o.color2 = it.color2.toLowerCase();
    if (it.light === "warm" || it.light === "weiss") o.light = it.light;
    if (typeof it.entity === "string" && ENTITY_RE.test(it.entity)) o.entity = it.entity;
    return o;
  });
}
function setItems(list) {
  const model = load();
  model.items = list === null ? null : cleanItems(list);
  save(model);
  return model.items;
}
// ---------- Haus, Dach, Grundstück ----------
const ROOF_KINDS = new Set(["pv", "gaube", "kamin", "dachfenster", "sat"]);
const ROOFS = new Set(["sattel", "walm", "krueppel", "zelt", "pult", "mansard", "tonne", "flach", "ohne"]), COVERS = new Set(["ziegel", "pfanne", "biber", "schiefer", "blech", "gruen", "kies", "reet", "foto"]);
const WALLS = new Set(["klinker", "putz", "holz", "holzv", "stein", "fachwerk", "schiefer", "beton", "foto"]), HOUSE_TYPES = new Set(["wohnung", "efh", "reihen", "doppel", "mfh"]), PHOTO_RE = /^[a-f0-9]{8,40}$/;
function cleanWall(w) {
  if (!w || typeof w !== "object" || !WALLS.has(w.mat)) return null;
  return { mat: w.mat, ...(COLOR_RE.test(w.color || "") ? { color: w.color.toLowerCase() } : {}), ...(PHOTO_RE.test(w.photo || "") ? { photo: w.photo } : {}), ...(w.size != null ? { size: num(w.size, "Fotogröße", 0.2, 20) } : {}) };
}
function cleanHouse(input) {
  const out = {};
  const b = input.building;
  if (b && typeof b === "object") out.building = { upper: Math.round(num(b.upper ?? 1, "Obergeschosse", 0, 8)), roof: ROOFS.has(b.roof) ? b.roof : "sattel",
    roofColor: COLOR_RE.test(b.roofColor || "") ? b.roofColor.toLowerCase() : "#2a2c31", pitch: Math.round(num(b.pitch ?? 43, "Dachneigung", 3, 60)),
    ...(COLOR_RE.test(b.shutterColor || "") ? { shutterColor: b.shutterColor.toLowerCase() } : {}), ...(COLOR_RE.test(b.frameColor || "") ? { frameColor: b.frameColor.toLowerCase() } : {}), ...(COLOR_RE.test(b.glassColor || "") ? { glassColor: b.glassColor.toLowerCase() } : {}),
    ...(COLOR_RE.test(b.doorColor || "") ? { doorColor: b.doorColor.toLowerCase() } : {}), ...(COVERS.has(b.roofMat) && b.roofMat !== "ziegel" ? { roofMat: b.roofMat } : {}), ...(PHOTO_RE.test(b.roofPhoto || "") ? { roofPhoto: b.roofPhoto } : {}), ...(b.roofSize != null ? { roofSize: num(b.roofSize, "Fotogröße", 0.2, 20) } : {}),
    ...(b.first === "quer" ? { first: "quer" } : {}), ...(b.dreh === true ? { dreh: true } : {}), ...(cleanWall(b.wall) ? { wall: cleanWall(b.wall) } : {}), ...(cleanWall(b.wallUp) ? { wallUp: cleanWall(b.wallUp) } : {}),
    ...(b.base != null ? { base: num(b.base, "Sockelhöhe", 0, 2) } : {}), ...(HOUSE_TYPES.has(b.type) ? { type: b.type } : {}), ...(b.real === true ? { real: true } : {}), ...(b.neighbors?.left || b.neighbors?.right ? { neighbors: { left: !!b.neighbors.left, right: !!b.neighbors.right } } : {}) };
  if (Array.isArray(input.roofItems)) {
    if (input.roofItems.length > 60) throw new Error("Zu viele Dach-Teile");
    const ids = new Set();
    out.roofItems = input.roofItems.filter((r) => ROOF_KINDS.has(r?.kind)).map((r, i) => {
      let id = typeof r.id === "string" && ID_RE.test(r.id) ? r.id : `r${i + 1}`; while (ids.has(id)) id += "_"; ids.add(id);
      const o = { id, kind: r.kind, side: r.side === "back" ? "back" : "front", x: num(r.x, "Dach-Teil", -5, MAX_M), w: num(r.w ?? 1, "Dach-Teil Breite", 0.3, MAX_M) };
      if (r.kind === "pv") o.rows = Math.round(num(r.rows ?? 3, "PV-Reihen", 1, 8));
      if (["kamin", "dachfenster", "sat"].includes(r.kind)) o.u = num(r.u ?? 0.8, "Kamin", 0, 1);
      return o;
    });
  }
  const p = input.plot;
  if (p && typeof p === "object") out.plot = { left: num(p.left, "Grundstück links", 0, 150), right: num(p.right, "Grundstück rechts", 0, 150),
    front: num(p.front, "Grundstück vorne", 0, 150), back: num(p.back, "Grundstück hinten", 0, 150), ground: ["rasen", "kies", "erde", "keiner"].includes(p.ground) ? p.ground : "rasen" };
  const pv = input.paving;
  if (pv && typeof pv === "object" && Number(pv.w) > 0) out.paving = { w: num(pv.w, "Plattenweg", 0.2, 3), mat: pv.mat === "kies" ? "kies" : "platten" };
  return out;
}
// Eigene Fotos für Fassade und Dach: hausbilder/<id>.jpg (die Kennung ergibt sich aus dem Inhalt)
const PHOTO_DIR = () => require("./core").dataPath("hausbilder"), photoFile = (id) => require("path").join(PHOTO_DIR(), id + ".jpg");
function housePhoto(id) { if (!PHOTO_RE.test(String(id || ""))) return null; try { return require("fs").readFileSync(photoFile(id)); } catch { return null; } }
function addHousePhoto(data) {
  const fs = require("fs"), m = /^data:image\/jpeg;base64,([A-Za-z0-9+/=]+)$/.exec(String(data)); if (!m) throw new Error("Bitte ein Foto (JPEG) schicken");
  const buf = Buffer.from(m[1], "base64"); if (buf.length < 500 || buf.length > 900_000 || buf[0] !== 0xff || buf[1] !== 0xd8) throw new Error("Foto ist ungültig oder zu groß");
  const id = require("crypto").createHash("sha1").update(buf).digest("hex").slice(0, 20), dir = PHOTO_DIR(); fs.mkdirSync(dir, { recursive: true });
  // aufräumen: Fotos, die seit einer Woche nicht mehr benutzt werden
  const b = load().building || {}, used = new Set([id, b.roofPhoto, b.wall?.photo, b.wallUp?.photo]);
  for (const f of fs.readdirSync(dir)) if (/^[a-f0-9]{20}\.jpg$/.test(f) && !used.has(f.slice(0, 20)) && Date.now() - fs.statSync(photoFile(f.slice(0, 20))).mtimeMs > 7 * 864e5) fs.unlinkSync(photoFile(f.slice(0, 20)));
  fs.writeFileSync(photoFile(id), buf); return id;
}
function setHouse(input) {
  const model = load();
  const c = cleanHouse(input || {});
  for (const k of ["building", "roofItems", "plot", "paving"]) if (k in (input || {})) { if (input[k] === null) delete model[k]; else if (c[k]) model[k] = c[k]; else delete model[k]; }
  save(model);
  return { building: model.building || null, roofItems: model.roofItems || null, plot: model.plot || null, paving: model.paving || null };
}
function setLocked(on) {
  const model = load();
  model.locked = on === true;
  save(model);
  return model.locked;
}
function resetFurniture() {
  const model = load();
  model.furniture = Object.fromEntries(Object.entries(model.furniture || {}).filter(([k]) => /:r/.test(k)));
  save(model);
}
function unplace(entityId) {
  const model = load();
  const id = String(entityId || "");
  if (model.placements) delete model.placements[id];
  // Feste Zuordnung vom Platzieren wieder lösen → das Gerät gehört wieder zu seinem Home-Assistant-Bereich
  for (const { place: pl } of places(model)) pl.devices = (pl.devices || []).filter((d) => d !== id);
  save(model);
}
function inside([x, y], sh) {
  let c = false;
  for (let i = 0, j = sh.length - 1; i < sh.length; j = i++) {
    const [xi, yi] = sh[i], [xj, yj] = sh[j];
    if ((yi > y) !== (yj > y) && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi) c = !c;
  }
  return c;
}

// Räume eines Stockwerks zusammenlegen: Flächen und Geräte wandern in den ersten Raum, die anderen verschwinden.
function merge(ids, name) {
  const list = [...new Set((Array.isArray(ids) ? ids : []).map(String))];
  if (list.length < 2) throw new Error("Mindestens zwei Räume wählen");
  const model = load();
  const hits = list.map((id) => findPlace(model, id));
  if (hits.some((h) => !h.floor)) throw new Error("Außenbereiche lassen sich nicht zusammenlegen");
  const floor = hits[0].floor;
  if (hits.some((h) => h.floor !== floor)) throw new Error("Nur Räume im selben Stockwerk zusammenlegen");
  const [keep, ...rest] = hits.map((h) => h.place);
  if (keep.shapes.length + rest.reduce((s, r) => s + r.shapes.length, 0) > 20) throw new Error("Zu viele Flächen");
  for (const r of rest) {
    keep.shapes.push(...r.shapes);
    keep.devices = [...new Set([...keep.devices, ...r.devices])];
    keep.haAreas = [...new Set([...keep.haAreas, ...r.haAreas])];
  }
  if (text(name)) keep.name = text(name);
  if (keep.kind !== "room" && rest.some((r) => r.kind === "room")) keep.kind = "room";
  floor.rooms = floor.rooms.filter((r) => !rest.includes(r));
  save(model);
  return keep;
}

// ---------- Ansicht mit Live-Werten aus Home Assistant ----------
// Geräte pro Raum: fest zugeordnet + automatisch über den HA-Bereich. Dazu Temperatur, Feuchte, Anwesenheit, Licht.
// Schalter zählen nur als Licht, wenn sie danach heißen (sonst leuchtet z. B. der Raum mit der Waschmaschinen-Steckdose), siehe lampe.js.
// Temperaturen von Geräten selbst (NAS-Festplatte, CPU, Akku …) sind keine Raumtemperatur.
const DEVICE_TEMP_RE = /cpu|prozessor|laufwerk|festplatt|disk|drive|volume|chip|soc|akku|batter|core|board|nas|router|wifi|wlan/i;
function roomTemp(s) {
  let v = parseFloat(s.state);
  if (!Number.isFinite(v)) return null;
  if (/F$/.test(s.attributes?.unit_of_measurement || "")) v = (v - 32) * 5 / 9;
  if (v < -25 || v > 45) return null;
  return Math.round(v * 10) / 10;
}
async function view(personId, { all = false } = {}) {
  const model = load();
  let states = [], areaList = [];
  let technical = new Set();
  try { [states, areaList] = await Promise.all([ha.states(), ha.areas()]); } catch { /* HA nicht erreichbar: nur das Modell */ }
  try { if (ha.technicalIds) technical = await ha.technicalIds(); } catch { /* optional */ }
  const byId = new Map(states.map((s) => [s.entity_id, s]));
  const areaOf = new Map();
  for (const a of areaList) for (const id of a.entities || []) areaOf.set(id, a.id);
  const areaNames = Object.fromEntries(areaList.map((a) => [a.id, a.name]));

  const fixed = new Map();                                   // entity_id → Raum (feste Zuordnung gewinnt)
  for (const { place } of places(model)) for (const d of place.devices || []) fixed.set(d, place.id);
  const byArea = new Map();                                  // HA-Bereich → Raum
  for (const { place } of places(model)) for (const a of place.haAreas || []) if (!byArea.has(a)) byArea.set(a, place.id);
  const roomOf = (id) => fixed.get(id) || byArea.get(areaOf.get(id)) || null;

  const known = new Set(house.all().filter((e) => all || house.canSee(personId, e.id)).map((e) => e.id));
  const info = new Map(places(model).map(({ place }) => [place.id, { devices: [], temp: null, humidity: null, occupied: false, lightsOn: 0 }]));
  const unplaced = [];
  for (const s of states) {
    const rid = roomOf(s.entity_id);
    if (!rid) {
      if (known.has(s.entity_id)) unplaced.push({ id: s.entity_id, name: s.attributes?.friendly_name || s.entity_id, domain: s.entity_id.split(".")[0], state: s.state });
      continue;
    }
    const i = info.get(rid), dc = s.attributes?.device_class, domain = s.entity_id.split(".")[0];
    const val = parseFloat(s.state);
    if (domain === "sensor" && dc === "temperature" && i.temp == null && !technical.has(s.entity_id)
      && !DEVICE_TEMP_RE.test(`${s.entity_id} ${s.attributes?.friendly_name || ""}`)) i.temp = roomTemp(s);
    if (domain === "sensor" && dc === "humidity" && i.humidity == null && Number.isFinite(val)) i.humidity = Math.round(val);
    if (domain === "binary_sensor" && ["occupancy", "presence", "motion"].includes(dc) && s.state === "on") i.occupied = true;
    if (!known.has(s.entity_id)) continue;                   // nur Geräte aus der Haus-Karte anzeigen (und schalten)
    const licht = domain === "light" || lampe.ist(s.entity_id, s.attributes?.friendly_name); if (s.state === "on" && licht) i.lightsOn++;
    const d = { id: s.entity_id, name: s.attributes?.friendly_name || s.entity_id, domain, state: s.state, fixed: fixed.get(s.entity_id) === rid, ...(licht && domain !== "light" ? { licht: true } : {}) };
    if (s.attributes?.unit_of_measurement) d.unit = String(s.attributes.unit_of_measurement);
    if (domain === "light" && s.state === "on" && Number.isFinite(s.attributes?.brightness)) d.brightness = Math.round(s.attributes.brightness / 2.55);
    if (domain === "light" && s.state === "on" && Array.isArray(s.attributes?.rgb_color) && /hs|xy|rgb/.test(s.attributes?.color_mode || "")) d.rgb = s.attributes.rgb_color.slice(0, 3).map(Number);
    if (domain === "cover" && Number.isFinite(s.attributes?.current_position)) d.position = s.attributes.current_position;
    if (dc) d.dc = String(dc);
    i.devices.push(d);
  }
  const dress = (r) => ({ ...r, fixedIds: r.devices || [], areaNames: (r.haAreas || []).map((a) => areaNames[a] || a), ...info.get(r.id) });
  const dev = (id) => { const s = byId.get(id); return { id, name: s?.attributes?.friendly_name || id, domain: id.split(".")[0], state: s?.state ?? "unavailable", room: roomOf(id), ...(lampe.ist(id, s?.attributes?.friendly_name) ? { licht: true } : {}) }; };
  const placements = Object.entries(model.placements || {}).filter(([id]) => known.has(id)).map(([id, p]) => ({ ...dev(id), ...p }));
  return {
    name: model.name, width: model.width, depth: model.depth,
    floors: model.floors.map((f) => ({ ...f, rooms: f.rooms.filter((r) => all || r.visible).map((r) => ({ ...dress(r), area: roomArea(r) })) })),
    outdoor: model.outdoor.map(dress),
    placements,
    furniture: model.furniture || {},
    fences: Array.isArray(model.fences) ? model.fences : null,
    items: Array.isArray(model.items) ? model.items : null,
    itemStates: Object.fromEntries((model.items || []).filter((it) => it.entity).map((it) => [it.entity, byId.get(it.entity)?.state ?? "unavailable"])),
    locked: model.locked === true, previous: all ? hasPrevious() : undefined,
    building: model.building || null, roofItems: model.roofItems || null, plot: model.plot || null, paving: model.paving || null,
    devices: all ? [...known].filter((id) => byId.has(id)).map(dev).sort((a, b) => a.name.localeCompare(b.name, "de")) : undefined,
    areas: all ? areaList.map((a) => ({ id: a.id, name: a.name })) : undefined,
    unplaced: all ? unplaced : undefined,
  };
}

module.exports = { setPlan, hasPrevious, restorePrevious, setFloor, roomTemp, DEVICE_TEMP_RE, load, validate, replace, reset, rename, setAreas, setVisible, assign, place, unplace, moveFurniture, resetFurniture, setAllFurniture, setRoomFurniture, cleanRoomPieces, setFences, setItems, setLocked, housePhoto, addHousePhoto, setHouse, merge, view, roomArea, KINDS };
