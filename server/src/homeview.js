// Home Control – © 2026 Niko.T (github.com/niko-apps) · MIT-Lizenz
// Startbildschirm (Web, Tablet): Räume mit ihren Geräten in einer Form, die die Geräte-Karten direkt zeigen können,
// dazu Personen, Home Guard, Türen und Wetter. Jede Person bekommt nur, was sie sehen darf (levelOf in house.js).
// Schalten für Personen: control() prüft Rechte und Grenzen (höchste Lautstärke, Temperaturbereich).
"use strict";
const ha = require("./ha");
const house = require("./house");
const lampe = require("./lampe");

const num = (v) => { const n = Number(v); return v !== null && v !== "" && Number.isFinite(n) ? n : null; };
const KIND = { light: "light", cover: "cover", climate: "climate", lock: "lock", camera: "camera", vacuum: "vacuum", lawn_mower: "vacuum", switch: "switch", input_boolean: "switch",
  fan: "fan", humidifier: "switch", valve: "switch", scene: "scene", script: "scene", button: "scene", media_player: "tv" };
const BED = /lattenrost|bett\b|bed\b|matratze|sessel|couch|hubtisch|schreibtisch/i;   // Motoren ohne Rollladen: nur hoch/stopp/runter
const TV = /tv\b|_tv|fernseher|samsung|ez1000|apple_tv/i;

// Akku-Fühler gehören per Namen zum Gerät: lock.haustuer → sensor.haustuer_batterie
function batteries(states) {
  const list = states.filter((s) => s.entity_id.startsWith("sensor.") && s.attributes?.device_class === "battery" && num(s.state) != null).map((s) => [s.entity_id.slice(7), num(s.state)]);
  return (id, a) => num(a?.battery_level) ?? list.find(([o]) => o.startsWith(id.split(".")[1] + "_"))?.[1] ?? null;
}
function device(e, s, room, bat, clim) {
  const a = s?.attributes || {}, dom = e.id.split(".")[0]; let kind = KIND[dom]; if (!kind) return null;
  const name = e.name && e.name !== e.id ? e.name : a.friendly_name || e.id;
  if (dom === "media_player" && !TV.test(e.id + " " + name + " " + (a.device_class || ""))) return null;   // Boxen stehen auf der Musik-Karte
  if (dom === "cover" && BED.test(name + " " + e.id)) kind = "motor";
  if (kind === "switch" && lampe.ist(e.id, name)) kind = "light";   // Lampe an einem Schaltmodul
  const d = { id: e.id, kind, name, room, image: e.image || null, state: s?.state ?? "unavailable", ok: !!s && !(s.state === "unavailable" || (s.state === "unknown" && !["scene", "script", "button", "cover"].includes(dom))), battery: bat(e.id, a) };
  if (kind === "light") Object.assign(d, { on: s?.state === "on", level: s?.state === "on" ? (a.brightness != null ? Math.max(1, Math.round(a.brightness / 2.55)) : 100) : 0,
    dim: (a.supported_color_modes || []).some((m) => m !== "onoff"), warm: (a.supported_color_modes || []).some((m) => /color_temp|hs|xy|rgb/.test(m)), kelvin: num(a.color_temp_kelvin), color: a.rgb_color && /hs|xy|rgb/.test(a.color_mode || "") ? `rgb(${a.rgb_color.slice(0, 3).map(Number).join(",")})` : null });
  else if (kind === "cover" || kind === "motor") Object.assign(d, { pos: num(a.current_position), canPos: a.current_position != null || !!(a.supported_features & 4), moving: /opening|closing/.test(s?.state || "") ? s.state : null, ...(({ auf, ab }) => ({ auf, ab }))(require("./rollo").von(e.id) || {}) });
  else if (kind === "climate") { const c = clim.get(e.id); if (!c) return null; Object.assign(d, c, { kind: "climate", id: e.id, name, room: room || c.area, inside: c.room }); }
  else if (kind === "lock") Object.assign(d, { locked: s?.state === "locked", busy: /ing$/.test(s?.state || "") });
  else if (kind === "vacuum") Object.assign(d, { on: /cleaning|mowing/.test(s?.state || ""), docked: s?.state === "docked", fan: a.fan_speed || null });
  else if (kind === "camera") Object.assign(d, { on: !["off", "unavailable"].includes(s?.state) });
  else d.on = !["off", "unavailable", "unknown", "standby", "idle"].includes(s?.state || "off");
  return d;
}

async function view(personId, { all = false } = {}) {
  const [states, areas, technical, clim, persons] = await Promise.all([ha.states(), ha.areas().catch(() => []), ha.technicalIds(), require("./climate").list().catch(() => []), ha.persons().catch(() => [])]);
  const L = require("./looks"), looks = L.load();
  const byId = new Map(states.map((s) => [s.entity_id, s])), areaOf = new Map(), climMap = new Map(clim.map((c) => [c.id, c])), bat = batteries(states);
  for (const a of areas) for (const id of a.entities) areaOf.set(id, a.name);
  const devices = [];
  for (const e of house.all()) {
    if (technical.has(e.id) || (!all && !house.canSee(personId, e.id))) continue;
    const d = device(e, byId.get(e.id), e.area || areaOf.get(e.id) || "", bat, climMap); if (!d) continue;
    d.can = d.ok && (all || house.canControl(personId, e.id)); if (looks.devices[e.id]) { d.art = looks.devices[e.id]; if (d.art === "foto") try { d.imageV = Math.round(require("fs").statSync(house.imagePath(d.image)).mtimeMs); } catch { delete d.art; } } devices.push(d);
  }
  // Lautsprecher → Raum (für die Musik-Karte im Raum): Bereich aus Home Assistant, sonst Box heißt wie der Raum
  const names = new Set(areas.map((a) => a.name)), speakers = {};
  for (const s of states) if (s.entity_id.startsWith("media_player.") && !TV.test(s.entity_id) && (all || house.canSee(personId, s.entity_id))) {
    const n = s.attributes?.friendly_name || "", r = house.find(s.entity_id)?.area || areaOf.get(s.entity_id) || (names.has(n) ? n : ""); if (r) speakers[s.entity_id] = r;
  }
  const { roomTemp, DEVICE_TEMP_RE } = require("./model"), used = new Set(devices.map((d) => d.room).filter(Boolean)), rooms = [];
  const order = [...areas.map((a) => a.name), ...[...used].filter((r) => !areas.some((a) => a.name === r))];
  for (const name of order) {
    const a = areas.find((x) => x.name === name), sens = (a?.entities || []).map((id) => byId.get(id)).filter((s) => s && s.entity_id.startsWith("sensor.") && !DEVICE_TEMP_RE.test(s.entity_id + " " + (s.attributes?.friendly_name || "")));
    const t = sens.find((s) => s.attributes.device_class === "temperature" && roomTemp(s) != null), hu = sens.find((s) => s.attributes.device_class === "humidity" && num(s.state) != null);
    const spk = Object.values(speakers).includes(name);
    // Räume ohne Geräte sieht nur, wer verwalten darf (Kinder und Gäste sehen nur Räume mit etwas darin)
    const empty = !used.has(name) && !spk && !L.lookOf(name, looks).karten?.some((k) => devices.some((d) => d.id === k)); if (empty && !(all || house.rightsOf(personId).admin)) continue;
    rooms.push({ name, empty, temp: t ? roomTemp(t) : null, hum: hu ? Math.round(num(hu.state)) : null, speaker: spk, on: devices.filter((d) => d.room === name && d.on && ["light", "climate", "switch", "fan"].includes(d.kind)).length });
  }
  const guard = require("./guard"), g = guard.load(), r = house.rightsOf(personId), photos = require("./photos");
  const sicht = (l) => l?.filter((k) => !k.includes(".") || devices.some((d) => d.id === k));
  return { rooms: L.arrange(rooms).map((x) => (x.karten && !all ? { ...x, karten: sicht(x.karten), weg: sicht(x.weg) } : x)), home: L.lookOf(""), scenes: scenes(personId, all, devices), devices, speakers, backdrop: require("./backdrop").stamp(), tone: looks.tone, sammlung: require("./sammlung").fuer(devices.map((d) => d.art).filter((a) => /^f_/.test(a || ""))), bilder: ["sw", "weg"].includes(require("./core").settings().personPics) ? require("./core").settings().personPics : "farbe", motion: Object.fromEntries(Object.entries(looks.motion).filter(([k]) => !k.includes(".") || devices.some((d) => d.id === k))), ...farben(), guard: { mode: g.mode, look: looks.guard, alarm: guard.alarmNow() }, admin: all || r.admin, limits: all || r.admin ? {} : r.limits,
    people: [...persons, ...(all ? house.localPersons() : [])].filter((p) => p.home !== null).map((p) => ({ id: p.id, name: p.name, home: !!p.home, avatar: photos.avatar(p) })) };
}

// Szenen im Raum: eigene Automationen (z. B. „Kinoabend“) und Szenen/Skripte aus Home Assistant, die ausgewählt sind.
// Raum = was in der Automation steht, sonst der Raum, in dem alle ihre Geräte liegen.
function scenes(personId, all, devices) {
  const A = require("./automations"), out = [];
  for (const a of A.list()) {
    if (a.enabled === false || !a.actions.length) continue;
    const orte = [...new Set(a.actions.map((x) => house.roomOf(x.entity)))], room = a.room || (orte.length === 1 ? orte[0] : "");
    const can = all || a.actions.every((x) => house.canControl(personId, x.entity)); if (!can) continue;
    out.push({ id: a.id, name: a.name, room, art: "auto" });
  }
  for (const d of devices) if (d.kind === "scene" && d.can) out.push({ id: d.id, name: d.name, room: d.room, art: "ha" });
  return out;
}
async function runScene(personId, id, { admin = false } = {}) {
  const A = require("./automations"), a = A.list().find((x) => x.id === id); if (!a || a.enabled === false) throw new Error("Diese Automation gibt es nicht mehr");
  if (!admin && !a.actions.every((x) => house.canControl(personId, x.entity))) throw new Error("Keine Berechtigung für „" + a.name + "“");
  const r = await A.run(a.id, "Startbildschirm"); if (r && r.ok === false) throw new Error(r.error || "Das hat nicht geklappt"); return { ok: true };
}

// Ein Schalt-Befehl vom Startbildschirm. personId undefined = Verwaltung (Web-Oberfläche)
const EXTRA = { set_cover_position: (b) => ({ position: Math.max(0, Math.min(100, Math.round(Number(b.position) || 0))) }),
  turn_on: (b) => ({ ...(b.kelvin ? { color_temp_kelvin: Math.max(1500, Math.min(9000, Math.round(Number(b.kelvin)))) } : {}), ...(b.level != null ? { brightness_pct: Math.max(1, Math.min(100, Math.round(Number(b.level)))) } : {}) }) };
async function control(personId, b, { admin = false, faceId = false } = {}) {
  if (b.automation) return runScene(personId, String(b.automation), { admin });
  const id = String(b.entity_id || ""), dom = id.split(".")[0]; let service = String(b.service || "");
  const domain = house.checkControl(admin ? house.ADMIN : personId, id, service, { faceId: faceId || (admin && dom === "lock" && service === "lock") });
  let data = { entity_id: id, ...(EXTRA[service] && (service !== "turn_on" || dom === "light") ? EXTRA[service](b) : {}) };
  if (!admin) { const l = await limited(personId, id, service, data); service = l.service; data = l.data; }
  await ha.callService(domain, service, data);
  return { ok: true };
}
// Grenzen der Person einhalten – auch bei „lauter“ (sonst käme man in kleinen Schritten darüber)
async function limited(personId, id, service, data) {
  const max = house.rightsOf(personId).admin ? null : house.rightsOf(personId).limits.volumeMax;
  if (service === "volume_up" && max != null) {
    const v = num((await ha.state(id).catch(() => null))?.attributes?.volume_level) ?? 0;
    return { service: "volume_set", data: { ...data, volume_level: Math.min(Math.max(v, 0) + 0.05, max / 100) } };
  }
  return { service, data: house.applyLimits(personId, service, data) };
}
async function climateFor(personId, b) {
  const id = String(b.entity_id || ""); house.checkControl(personId, id, "turn_on");
  const v = b.action === "temp" ? house.applyLimits(personId, "", { temperature: Number(b.value) }).temperature : b.value;
  await require("./climate").control(id, String(b.action || ""), v); return { ok: true };
}

// ---------- Musik mit den Rechten der Person ----------
const canBox = (personId, id) => house.canControl(personId, id);
async function musicView(personId) {
  const v = await require("./music").view(), r = house.rightsOf(personId);
  const speakers = v.speakers.filter((s) => house.canSee(personId, s.id)).map((s) => ({ ...s, can: canBox(personId, s.id) }));
  return { musicAssistant: v.musicAssistant, speakers, profiles: v.profiles.filter((p) => p.personId === personId), volumeMax: r.admin ? null : r.limits.volumeMax ?? null };
}
async function musicFor(personId, b) {
  const M = require("./music"), id = String(b.entity || ""), a = String(b.action || ""), max = house.rightsOf(personId).admin ? 100 : house.rightsOf(personId).limits.volumeMax ?? 100;
  if (a === "library") return { items: await M.library({ ...b, person: personId }) };
  if (a === "search") return M.searchAll(String(b.q || ""), personId);
  if (!canBox(personId, id)) { house.checkControl(personId, id, "turn_on"); throw new Error("Keine Berechtigung für diese Box"); }
  if (a === "playUri") return { ok: true, ...(await M.playOn({ entity: id, uri: b.uri, type: b.type, radio: b.radio, person: personId })) };
  if (!["play", "pause", "toggle", "next", "prev", "seek", "volume", "groupVolume", "mute", "shuffle", "group"].includes(a)) throw new Error("Unbekannte Aktion");
  const q = { entity: id, action: a, value: b.value };
  if (a === "volume") q.value = Math.min(Number(b.value) || 0, max);
  if (a === "groupVolume") {
    q.zero = b.zero; q.base = {};
    for (const [k, v] of Object.entries(b.base || {})) if (canBox(personId, k)) q.base[k] = Math.min(Number(v) || 0, max - (Number(b.value) || 0));
  }
  if (a === "group") {   // Räume, die diese Person nicht schalten darf, bleiben, wie sie sind
    const now = (await ha.state(id).catch(() => null))?.attributes?.group_members || [];
    q.value = [...(Array.isArray(b.value) ? b.value : []).filter((x) => canBox(personId, x)), ...now.filter((x) => !canBox(personId, x))];
  }
  await M.control(q); return { ok: true };
}

// Farbe der Rollläden (Standard Quarzgrau) und Fensterrahmen (Standard Weiß), dieselbe wie am 3D-Haus
function farben() { let b = {}; try { b = require("./model").load().building || {}; } catch {} return { shutter: b.shutterColor || "#6c6960", frame: b.frameColor || "#f1f1f0", glass: b.glassColor || "" }; }
module.exports = { view, control, limited, climateFor, musicView, musicFor, device };
