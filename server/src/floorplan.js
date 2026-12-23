// Home Control – © 2026 Niko.T (github.com/niko-apps) · MIT-Lizenz
// Hausplan: Räume als Flächen, Geräte als Punkte darauf – per Ziehen anzuordnen.
// Gespeichert in floorplan.json: { bg, rooms: [{id,name,x,y,w,h}], pos: {entity_id: {x,y}} }
// Koordinaten im Plan-Raster W×H (unabhängig von der Bildschirmgröße).
"use strict";
const { readJSON, writeJSON } = require("./core");
const house = require("./house");
const ha = require("./ha");
const { roomTemp, DEVICE_TEMP_RE } = require("./model");

const W = 1000, H = 650;
const ON_STATES = new Set(["on", "open", "opening", "unlocked", "playing", "heat", "cool", "heat_cool", "auto", "dry", "fan_only", "home", "cleaning"]);
const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, Math.round(Number(v) || 0)));
const slug = (s) => String(s).toLowerCase().normalize("NFKD").replace(/[^a-z0-9]+/g, "_").replace(/^_|_$/g, "").slice(0, 40) || "raum";

function load() { return { bg: null, rooms: [], pos: {}, ...readJSON("floorplan.json", {}) }; }
function save(p) { writeJSON("floorplan.json", p); }

// Raum eines Geräts: eigener Eintrag in der Haus-Karte, sonst der Bereich aus Home Assistant.
async function areaMap() {
  const m = new Map();
  try { for (const a of await ha.areas()) for (const id of a.entities) m.set(id, a.name); } catch { /* optional */ }
  return m;
}

// Fehlende Räume automatisch anlegen (Raster mit 4 Spalten), bestehende bleiben, wie sie sind.
// Neue Räume kommen in Reihen zu je 4 darunter; die Höhe richtet sich nach der Zahl der Geräte.
function ensureRooms(plan, names) {
  const have = new Set(plan.rooms.map((r) => r.name));
  const count = new Map();
  for (const n of names) if (n) count.set(n, (count.get(n) || 0) + 1);
  const missing = [...count.keys()].filter((n) => !have.has(n));
  if (!missing.length) return false;
  const cols = 4, cw = Math.round((W - 50) / cols);
  const perRow = Math.max(1, Math.floor((cw - 20) / 70));
  let top = plan.rooms.reduce((m, r) => Math.max(m, r.y + r.h + 10), 10);
  for (let i = 0; i < missing.length; i += cols) {
    const row = missing.slice(i, i + cols);
    const rh = Math.max(150, ...row.map((n) => 90 + Math.ceil(count.get(n) / perRow) * 62));
    row.forEach((name, c) => {
      let id = slug(name); while (plan.rooms.some((x) => x.id === id)) id += "_";
      plan.rooms.push({ id, name, x: 10 + c * (cw + 10), y: top, w: cw, h: rh });
    });
    top += rh + 10;
  }
  return true;
}
const heightOf = (plan) => Math.max(H, plan.rooms.reduce((m, r) => Math.max(m, r.y + r.h + 10), 0));

// Gerät ohne gespeicherte Position: der Reihe nach in seinen Raum setzen.
function autoPos(room, index) {
  const perRow = Math.max(1, Math.floor((room.w - 20) / 70));
  return { x: room.x + 40 + (index % perRow) * 70, y: room.y + 80 + Math.floor(index / perRow) * 62 };
}

// Kompletter Plan für eine Person (oder null = Einstellungsseite: alles).
async function view(personId, { all = false } = {}) {
  const plan = load();
  const [states, areaOf, technical] = await Promise.all([ha.states(), areaMap(), ha.technicalIds()]);
  const byId = new Map(states.map((s) => [s.entity_id, s]));
  const items = house.all().filter((e) => !technical.has(e.id) && (all || house.canSee(personId, e.id)));
  const roomOf = (e) => e.area || areaOf.get(e.id) || "";
  if (ensureRooms(plan, items.map(roomOf))) save(plan);

  // Anwesenheit und Temperatur pro Raum aus Home Assistant (auch Sensoren außerhalb der Haus-Karte).
  const occ = new Map(), temp = new Map();
  for (const s of states) {
    const area = areaOf.get(s.entity_id); if (!area) continue;
    const dc = s.attributes.device_class;
    if (s.entity_id.startsWith("binary_sensor.") && ["occupancy", "presence", "motion"].includes(dc) && s.state === "on") occ.set(area, true);
    if (s.entity_id.startsWith("sensor.") && dc === "temperature" && !temp.has(area) && !technical.has(s.entity_id)
      && !DEVICE_TEMP_RE.test(`${s.entity_id} ${s.attributes.friendly_name || ""}`) && roomTemp(s) != null) temp.set(area, `${roomTemp(s)}°C`);
  }

  const counter = new Map();
  const devices = items.map((e) => {
    const s = byId.get(e.id), areaName = roomOf(e);
    const room = plan.rooms.find((r) => r.name === areaName) || null;
    let p = plan.pos[e.id];
    if (!p && room) { const n = counter.get(room.id) || 0; counter.set(room.id, n + 1); p = autoPos(room, n); }
    return {
      id: e.id, name: e.name || s?.attributes?.friendly_name || e.id, domain: e.domain, room: room?.id || null,
      state: s?.state ?? "unknown", on: ON_STATES.has(s?.state), unit: s?.attributes?.unit_of_measurement || null,
      deviceClass: s?.attributes?.device_class || null, image: e.image || null,
      x: p ? p.x : null, y: p ? p.y : null, placed: !!plan.pos[e.id],
      canControl: house.canControl(personId, e.id) && (house.WRITE_DOMAINS.has(e.domain) || house.FACE_ID_DOMAINS.has(e.domain)),
    };
  });
  const rooms = plan.rooms.map((r) => ({ ...r, occupied: !!occ.get(r.name), temp: temp.get(r.name) || null,
    on: devices.filter((d) => d.room === r.id && d.on && ["light", "switch", "fan", "media_player", "climate"].includes(d.domain)).length }));
  return { w: W, h: heightOf(plan), bg: plan.bg, rooms, devices };
}

// Ein Gerät oder einen Raum verschieben/verändern.
function place(body) {
  const plan = load();
  const id = String(body.id || "");
  if (id.startsWith("room:")) {
    const r = plan.rooms.find((x) => x.id === id.slice(5));
    if (!r) throw new Error("Raum nicht gefunden");
    if ("w" in body) r.w = clamp(body.w, 60, W);
    const maxH = heightOf(plan) + 300;
    if ("h" in body) r.h = clamp(body.h, 50, maxH);
    r.x = clamp(body.x ?? r.x, 0, W - r.w); r.y = clamp(body.y ?? r.y, 0, maxH - r.h);
    // Geräte des Raums wandern mit (werden dabei fest platziert).
    for (const d of Array.isArray(body.devices) ? body.devices.slice(0, 200) : []) {
      if (house.allowedIds().has(String(d.id))) plan.pos[d.id] = { x: clamp(d.x, 0, W), y: clamp(d.y, 0, maxH) };
    }
  } else {
    if (!house.allowedIds().has(id)) throw new Error("Gerät ist nicht freigegeben (Menü „Geräte“)");
    if (body.x === null) delete plan.pos[id];
    else plan.pos[id] = { x: clamp(body.x, 0, W), y: clamp(body.y, 0, heightOf(plan) + 300) };
  }
  save(plan);
  return { ok: true };
}

function addRoom(name) {
  const plan = load();
  const n = String(name || "").trim().slice(0, 60);
  if (!n) throw new Error("Name fehlt");
  ensureRooms(plan, [n]);
  save(plan);
  return plan.rooms.find((r) => r.name === n);
}
function removeRoom(id) {
  const plan = load();
  plan.rooms = plan.rooms.filter((r) => r.id !== id);
  save(plan);
}
function setBackground(name) { const plan = load(); plan.bg = name || null; save(plan); }
// Alles zurück auf das automatische Raster.
function reset() { const plan = load(); save({ bg: plan.bg, rooms: [], pos: {} }); }

module.exports = { view, place, addRoom, removeRoom, setBackground, reset, W, H };
