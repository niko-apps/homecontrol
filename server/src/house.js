// Home Control – © 2026 Niko.T (github.com/niko-apps) · MIT-Lizenz
// Haus-Karte (welche Geräte Home Control kennt), Rechte pro Person, eigene Bilder.
"use strict";
const fs = require("fs");
const path = require("path");
const { readJSON, writeJSON, dataPath, log } = require("./core");

// ---------- Haus-Karte: {"light": [{"id": "light.kueche", "name": "Küche", "area": "Küche", "image": "…"}], …} ----------
function load() { return readJSON("home_map.json", {}); }
function save(map) { writeJSON("home_map.json", map); }
function all() {
  const out = [];
  for (const [domain, items] of Object.entries(load())) for (const it of items || []) out.push({ ...it, domain });
  return out;
}
function find(id) { return all().find((e) => e.id === id) || null; }
function allowedIds() { return new Set(all().map((e) => e.id)); }
function locks() { return (load().lock || []).map((e) => ({ id: e.id, name: e.name || e.id })); }

function setEntity(id, fields) {
  const map = load();
  const domain = id.split(".")[0];
  const list = map[domain] || (map[domain] = []);
  let item = list.find((e) => e.id === id);
  if (!item) { item = { id, name: fields.name || id }; list.push(item); }
  Object.assign(item, fields);
  for (const k of Object.keys(item)) if (item[k] === null || item[k] === "") delete item[k];
  item.id = id;
  if (!item.name) item.name = id;
  save(map);
  return item;
}
function removeEntity(id) {
  const map = load();
  const domain = id.split(".")[0];
  map[domain] = (map[domain] || []).filter((e) => e.id !== id);
  if (!map[domain].length) delete map[domain];
  save(map);
}

// Kurzfassung für die KI (Name, Raum, Art) – ohne Bilder und interne Felder.
function forPrompt(personId) {
  const lines = [];
  for (const e of all()) {
    if (!canSee(personId, e.id)) continue;
    lines.push(`${e.id} | ${e.name || ""}${e.area ? " | " + e.area : ""}${e.note ? " | " + e.note : ""}`);
  }
  return lines.join("\n");
}

// ---------- Sicherheitsregeln ----------
// Diese Arten darf die KI überhaupt schalten:
const WRITE_DOMAINS = new Set(["light", "switch", "climate", "cover", "fan", "media_player", "scene", "script",
  "input_boolean", "vacuum", "humidifier", "water_heater", "button", "number", "select", "valve", "lawn_mower"]);
// Nur mit Face ID in der App (nie per Sprache, nie in Aufgaben):
const FACE_ID_DOMAINS = new Set(["lock", "alarm_control_panel"]);
const SERVICE_RE = /^[a-z_]+$/;

// ---------- Rechte: Gruppen (frei benennbar) + Person (permissions.json) ----------
// Gruppe: { id, name, icon, base: "all" (alles außer gesperrten Gruppen) | "none" (nur eingeschaltete Gruppen), admin?,
//           categories: { light: true|false, … }, may: { tasks, automations, delete, locks, cameras },
//           rules: [{ cat: "*"|Gerätegruppe, days: [0–6, 0 = Sonntag], from: "HH:MM", to: "HH:MM" }] }   // Sperrzeiten
// Person:  { role: Gruppen-ID, allow, deny, categories, tasks/locks/cameras/automations/delete (eigene Abweichung),
//           rules: [...] (eigene Sperrzeiten), block: { until: ISO-Zeit | null = bis zum Aufheben } }
// Die alten Rollen admin/member/child/guest sind die vier Start-Gruppen (gleiche IDs → alte Daten gelten weiter).
const ROLES = ["admin", "member", "child", "guest"];
const CATEGORIES = {
  light: ["light"],
  climate: ["climate", "fan", "humidifier", "water_heater"],
  cover: ["cover", "valve"],
  lock: ["lock", "alarm_control_panel"],
  camera: ["camera"],
  media: ["media_player"],
  switch: ["switch", "input_boolean", "vacuum", "lawn_mower", "button", "number", "select", "scene", "script"],
};
const CAT_NAMES = { light: "Licht", climate: "Klima", cover: "Rollos & Fenster", lock: "Türen & Alarm", camera: "Kameras", media: "Musik & TV", switch: "Schalter & Szenen" };
const MAY = ["tasks", "automations", "delete", "locks", "cameras", "password"];
// Person ohne Gruppe: Es gilt nur, was bei ihr selbst eingestellt ist. Alles andere ist aus.
const OHNE = Object.freeze({ id: "-", name: "Ohne Gruppe", icon: "🔑", base: "none", categories: {}, may: {}, rules: [], rooms: {}, limits: {} });
const BASE_GROUPS = [
  { id: "admin", name: "Admin", icon: "👑", base: "all", admin: true, categories: {}, may: { tasks: true, automations: true, delete: true, locks: true, cameras: true, password: true }, rules: [] },
  { id: "member", name: "Familie", icon: "🏠", base: "all", categories: {}, may: { tasks: true, automations: false, delete: false, locks: true, cameras: true }, rules: [] },
  { id: "child", name: "Kinder", icon: "🧒", base: "none", categories: { light: true, media: true }, may: { tasks: true, automations: false, delete: false, locks: false, cameras: false }, rules: [] },
  { id: "guest", name: "Gäste", icon: "🧳", base: "none", categories: { light: true }, may: { tasks: false, automations: false, delete: false, locks: false, cameras: false }, rules: [] },
];
function categoryOf(id) {
  const d = String(id).split(".")[0];
  return Object.keys(CATEGORIES).find((c) => CATEGORIES[c].includes(d)) || null;
}
function permissions() {
  const p = { default: "member", persons: {}, ...readJSON("permissions.json", {}) };
  if (!Array.isArray(p.groups) || !p.groups.length) p.groups = BASE_GROUPS.map((g) => JSON.parse(JSON.stringify(g)));
  if (!p.groups.some((g) => g.admin)) p.groups.unshift(JSON.parse(JSON.stringify(BASE_GROUPS[0])));
  return p;
}
function savePermissions(p) { writeJSON("permissions.json", p); }
const TIME_RE = /^([01]\d|2[0-3]):[0-5]\d$/;
const GID_RE = /^[a-z0-9_-]{1,30}$/;
function cleanRules(list) {
  if (!Array.isArray(list)) return [];
  return list.slice(0, 20).map((r) => ({
    cat: r?.cat === "*" || CATEGORIES[r?.cat] ? r.cat : "*",
    days: [...new Set((Array.isArray(r?.days) ? r.days : []).map(Number).filter((d) => Number.isInteger(d) && d >= 0 && d <= 6))].sort(),
    from: TIME_RE.test(r?.from || "") ? r.from : "00:00", to: TIME_RE.test(r?.to || "") ? r.to : "00:00",
  }));
}
// Gruppenliste prüfen (aus der Weboberfläche). Die Admin-Gruppe bleibt immer da und darf immer alles.
function cleanGroups(list) {
  if (!Array.isArray(list)) throw new Error("Gruppen fehlen");
  const ids = new Set(), out = [];
  for (const g of list.slice(0, 30)) {
    let id = GID_RE.test(g?.id || "") && g.id !== OHNE.id ? g.id : "g" + Math.random().toString(36).slice(2, 8);
    if (ids.has(id)) continue; ids.add(id);
    const name = String(g?.name || "").trim().slice(0, 40) || "Gruppe";
    const admin = id === "admin" || g?.admin === true;
    const cats = {}; for (const c of Object.keys(CATEGORIES)) if (typeof g?.categories?.[c] === "boolean") cats[c] = g.categories[c];
    const may = {}; for (const k of MAY) may[k] = admin ? true : !!g?.may?.[k];
    out.push({ id, name, icon: String(g?.icon || "👤").slice(0, 4), base: admin || g?.base !== "none" ? "all" : "none", ...(admin ? { admin: true } : {}),
      categories: admin ? {} : cats, may, rules: admin ? [] : cleanRules(g?.rules), ...(admin ? {} : { rooms: cleanRooms(g?.rooms), limits: cleanLimits(g?.limits) }) });
  }
  if (!out.some((g) => g.admin)) out.unshift(JSON.parse(JSON.stringify(BASE_GROUPS[0])));
  return out;
}
function groupOf(p, id) { if (id === OHNE.id) return OHNE; return p.groups.find((g) => g.id === id) || p.groups.find((g) => g.id === p.default) || p.groups.find((g) => !g.admin) || p.groups[0]; }
// Ausweis der Verwaltung (Weboberfläche mit vollen Rechten, Automationen). Ein Objekt statt Text: So kann ihn niemand von außen mitschicken.
// „null“ heißt dagegen „unbekannte Person“ und bekommt nur die Rechte der Standard-Gruppe.
const ADMIN = Object.freeze({ toString: () => "Verwaltung", toJSON: () => null });
function rightsOf(personId) {
  const p = permissions(), chef = personId === ADMIN;
  const r = (!chef && personId && p.persons[personId]) || {};
  const g = chef ? p.groups.find((x) => x.admin) || BASE_GROUPS[0] : groupOf(p, r.role);
  const flag = (k) => (r[k] !== undefined ? !!r[k] : !!g.may?.[k]);
  return {
    role: g.admin ? "admin" : g.id, group: g, admin: !!g.admin,
    allow: r.allow || [], deny: r.deny || [],
    locks: flag("locks"), tasks: flag("tasks"), cameras: flag("cameras"), automations: flag("automations"), delete: flag("delete"), password: !!g.admin || flag("password"),
    // Gruppen: true = ganze Gruppe erlaubt, false = gesperrt, fehlt = nach Gruppe
    categories: { ...(g.categories || {}), ...(r.categories || {}) },
    rules: [...(g.rules || []), ...cleanRules(r.rules)],
    rooms: r.rooms || {}, devices: r.devices || {}, limits: { ...(g.limits || {}), ...(r.limits || {}) },
    block: r.block && (r.block.until == null || Date.parse(r.block.until) > Date.now()) ? r.block : null,
  };
}
// Ist diese Person gerade gesperrt (ganz oder für diese Gerätegruppe)? → Grund als Text, sonst null.
// Liegt „now“ im Zeitfenster einer Regel ({days, from, to})? Fenster über Mitternacht zählen zum Vortag.
function inWindow(ru, now = new Date()) {
  const min = now.getHours() * 60 + now.getMinutes(), day = now.getDay();
  const toMin = (t) => Number(t.slice(0, 2)) * 60 + Number(t.slice(3));
  const a = toMin(ru.from), b = toMin(ru.to);
  const inWin = a === b ? true : a < b ? min >= a && min < b : min >= a || min < b;
  if (!inWin) return false;
  const d = a > b && min < b ? (day + 6) % 7 : day;
  return !ru.days.length || ru.days.includes(d);
}
// Meldungen an die Admins für eine Person: bei Tür auf / bei blockiertem Versuch; Ruhefenster: nur Mitteilung oder ganz still
function cleanAlerts(a) {
  if (!a || typeof a !== "object") return null;
  return { unlock: !!a.unlock, denied: !!a.denied, how: a.how === "call" ? "call" : "notify",
    quiet: cleanRules((Array.isArray(a.quiet) ? a.quiet : []).map((q) => ({ ...q, cat: "*" }))).map((q, i) => ({ days: q.days, from: q.from, to: q.to, mode: a.quiet[i]?.mode === "silent" ? "silent" : "notify" })) };
}
function blockedNow(personId, cat, now = new Date()) {
  const r = rightsOf(personId);
  if (r.admin) return null;
  if (r.block) return r.block.until ? `gesperrt bis ${new Date(r.block.until).toLocaleString("de-DE", { weekday: "short", hour: "2-digit", minute: "2-digit" })}` : "gesperrt";
  const min = now.getHours() * 60 + now.getMinutes(), day = now.getDay();
  const toMin = (t) => Number(t.slice(0, 2)) * 60 + Number(t.slice(3));
  for (const ru of r.rules) {
    if (ru.cat !== "*" && ru.cat !== cat) continue;
    const a = toMin(ru.from), b = toMin(ru.to);
    // Zeitfenster über Mitternacht (22:00–07:00): der Teil nach Mitternacht gehört zum Vortag
    const inWin = a === b ? true : a < b ? min >= a && min < b : min >= a || min < b;
    if (!inWin) continue;
    const d = a > b && min < b ? (day + 6) % 7 : day;
    if (ru.days.length && !ru.days.includes(d)) continue;
    return `zu dieser Zeit gesperrt (${ru.cat === "*" ? "alles" : CAT_NAMES[ru.cat]}, ${ru.from}–${ru.to})`;
  }
  return null;
}
// ---------- Feine Rechte: je Raum und Geräteart, je Gerät ----------
// Stufen: "off" = sieht es nicht · "see" = sieht es, darf aber nicht schalten · "use" = darf schalten.
// rooms: { "Küche": { "*": "off", light: "use" }, "*": { "*": "off" } }   „*“ als Raum = alle anderen Räume, „*“ als Art = alles im Raum
// devices: { "light.kueche": "see" }   geht vor allem anderen
// Reihenfolge: Gerät → Raum der Person → „alle anderen“ der Person → Raum der Gruppe → „alle anderen“ der Gruppe → Gerätegruppen wie bisher
const LEVELS = ["off", "see", "use"];
let areaIndex = null;   // Gerät → Raum aus Home Assistant (für den Start gemerkt in area_index.json)
function areas() { if (!areaIndex) areaIndex = new Map(Object.entries(readJSON("area_index.json", {}))); return areaIndex; }
function setAreaIndex(list) {
  if (!Array.isArray(list) || !list.length) return;
  const known = allowedIds(), m = {};
  for (const a of list) for (const id of a.entities || []) if (known.has(id)) m[id] = a.name;
  const txt = JSON.stringify(m); if (txt === setAreaIndex.last) return; setAreaIndex.last = txt;
  areaIndex = new Map(Object.entries(m)); writeJSON("area_index.json", m);
}
function roomOf(id) { return find(id)?.area || areas().get(id) || ""; }
function cleanRooms(o) {
  const out = {};
  for (const [room, m] of Object.entries(o && typeof o === "object" ? o : {}).slice(0, 80)) {
    const c = {}; for (const [k, v] of Object.entries(m && typeof m === "object" ? m : {})) if ((k === "*" || CATEGORIES[k]) && LEVELS.includes(v)) c[k] = v;
    if (Object.keys(c).length) out[String(room).slice(0, 60)] = c;
  }
  return out;
}
function cleanDevices(o) {
  const out = {};
  for (const [id, v] of Object.entries(o && typeof o === "object" ? o : {}).slice(0, 400)) if (/^[a-z_]+\.[a-z0-9_]+$/.test(id) && LEVELS.includes(v)) out[id] = v;
  return out;
}
// Grenzen: Musik höchstens so laut, Klima nur in diesem Bereich
function cleanLimits(o) {
  const n = (v, a, b) => (v === null || v === undefined || v === "" || !Number.isFinite(Number(v)) ? null : Math.max(a, Math.min(b, Number(v))));
  const l = { volumeMax: n(o?.volumeMax, 1, 100), tempMin: n(o?.tempMin, 5, 35), tempMax: n(o?.tempMax, 5, 35) };
  if (l.tempMin != null && l.tempMax != null && l.tempMin > l.tempMax) [l.tempMin, l.tempMax] = [l.tempMax, l.tempMin];
  return Object.fromEntries(Object.entries(l).filter(([, v]) => v != null));
}
function ruleLevel(r, cat, room) {
  for (const src of [r.rooms, r.group.rooms]) {
    for (const key of room ? [room, "*"] : ["*"]) { const m = src?.[key], v = m && ((cat && m[cat]) || m["*"]); if (v) return v; }
  }
  return null;
}
// Stufe für eine Geräteart in einem Raum (id = null) oder für ein einzelnes Gerät
function levelFor(r, { id = null, cat, room }) {
  if (r.admin) return "use";
  if (id && r.devices[id]) return r.devices[id];
  const face = id ? FACE_ID_DOMAINS.has(id.split(".")[0]) : cat === "lock";
  const old = () => (face && !r.locks ? "see" : "use");
  if (id && r.deny.includes(id)) return "off";
  if (id && r.allow.includes(id)) return cat === "camera" && !r.cameras ? "off" : old();
  const v = ruleLevel(r, cat, room); if (v) return v;
  const c = cat ? r.categories[cat] : undefined;
  if (cat === "camera" && !r.cameras) return "off";
  if (c === false) return "off";
  if (r.group.base === "none") return c === true ? old() : "off";
  return old();
}
// → "off" | "see" | "use"
function levelOf(personId, id) { return levelFor(rightsOf(personId), { id, cat: categoryOf(id), room: roomOf(id) }); }
// Tabelle Raum × Geräteart für eine Person oder eine Gruppe (Weboberfläche: Personen → Rechte)
function rightsTable({ person = null, group = null }, { technical = new Set(), nameOf = () => null } = {}) {
  let r;
  if (group) {
    const g = permissions().groups.find((x) => x.id === group); if (!g) throw new Error("Unbekannte Gruppe");
    r = { admin: !!g.admin, group: g, devices: {}, allow: [], deny: [], rooms: {}, limits: g.limits || {}, categories: g.categories || {}, locks: !!g.may?.locks, cameras: !!g.may?.cameras };
  } else r = rightsOf(person);
  const devices = all().filter((e) => categoryOf(e.id) && !technical.has(e.id)).map((e) => { const cat = categoryOf(e.id), room = roomOf(e.id); return { id: e.id, name: (e.name && e.name !== e.id ? e.name : nameOf(e.id)) || e.id, room, cat, level: levelFor(r, { id: e.id, cat, room }), own: !!(r.devices[e.id] || r.allow.includes(e.id) || r.deny.includes(e.id)) }; });
  // Vergleich mit der eigenen Gruppe: Wie viele Geräte darf die Person weniger bzw. mehr als die anderen in der Gruppe?
  let vergleich = null;
  if (person && !r.admin && r.group.id !== OHNE.id) {
    const g = r.group, gr = { admin: false, group: g, devices: {}, allow: [], deny: [], rooms: {}, categories: g.categories || {}, locks: !!g.may?.locks, cameras: !!g.may?.cameras };
    vergleich = { weniger: 0, mehr: 0 }; for (const d of devices) { const x = LEVELS.indexOf(d.level) - LEVELS.indexOf(levelFor(gr, { id: d.id, cat: d.cat, room: d.room })); if (x < 0) vergleich.weniger++; else if (x > 0) vergleich.mehr++; }
  }
  const cats = Object.keys(CATEGORIES).filter((c) => devices.some((d) => d.cat === c)), rooms = [...new Set(devices.map((d) => d.room).filter(Boolean))].sort((a, b) => a.localeCompare(b, "de"));
  const row = (room) => ({ room, own: (group ? r.group.rooms : r.rooms)?.[room || "*"] || {}, cats: Object.fromEntries(cats.filter((c) => !room || devices.some((d) => d.room === room && d.cat === c)).map((c) => [c, levelFor(r, { cat: c, room })])) });
  return { admin: r.admin, group: { id: r.group.id, name: r.group.name }, vergleich, cats, rows: [...rooms.map(row), row("")], devices, limits: r.limits, ownLimits: group ? r.group.limits || {} : permissions().persons[person]?.limits || {} };
}
// Aus der Gruppe herauslösen: Was die Person bisher durfte, wird zu ihren eigenen Rechten. So ändert sich erst etwas, wenn man es einstellt.
function loesen(personId) {
  const r = rightsOf(personId), t = rightsTable({ person: personId }), rooms = {};
  for (const z of t.rows) rooms[z.room || "*"] = { ...z.cats };
  return { role: OHNE.id, rooms: cleanRooms(rooms), devices: { ...r.devices }, limits: cleanLimits(r.limits), rules: cleanRules(r.rules), ...Object.fromEntries(MAY.map((k) => [k, k === "password" && r.admin ? true : !!r[k]])) };
}
function applyLimits(personId, service, data) {
  const l = rightsOf(personId).admin ? {} : rightsOf(personId).limits, d = { ...data };
  if (l.volumeMax != null && d.volume_level != null) d.volume_level = Math.min(Number(d.volume_level) || 0, l.volumeMax / 100);
  for (const k of ["temperature", "target_temp_high", "target_temp_low"]) if (d[k] != null) d[k] = Math.max(l.tempMin ?? -99, Math.min(l.tempMax ?? 99, Number(d[k])));
  return d;
}
function canSee(personId, id) {
  if (!allowedIds().has(id)) return false;
  return levelOf(personId, id) !== "off";
}
function canControl(personId, id) {
  if (!canSee(personId, id)) return false;
  if (blockedNow(personId, categoryOf(id))) return false;
  return levelOf(personId, id) === "use";
}

// ---------- Home Guard: Zugangs-Protokoll (Anmeldungen, abgelehnte Versuche) ----------
let accessCache = null;
function accessLog() { if (!accessCache) accessCache = readJSON("access_log.json", []); return accessCache; }
const accessHooks = [];
function onAccess(fn) { accessHooks.push(fn); }
function logAccess(personId, kind, detail = "") {
  const list = accessLog();
  const entry = { at: new Date().toISOString(), person: personId || null, kind, detail: String(detail).slice(0, 160) };
  list.unshift(entry);
  for (const f of accessHooks) { try { Promise.resolve(f(entry)).catch((e) => log("[HOME GUARD] Meldung: " + e.message)); } catch (e) { log("[HOME GUARD] Meldung: " + e.message); } }
  if (list.length > 300) list.length = 300;
  clearTimeout(logAccess.t); logAccess.t = setTimeout(() => writeJSON("access_log.json", list), 2000);
  if (kind !== "login") log(`[HOME GUARD] ${kind}: ${personId || "unbekannt"} ${detail}`);
}
const lastLogin = new Map();
function noteLogin(personId, via) {
  const key = (personId || "?") + via;
  if (Date.now() - (lastLogin.get(key) || 0) < 30 * 60_000) return;
  lastLogin.set(key, Date.now());
  logAccess(personId, "login", via);
}
function setBlock(personId, minutes) {
  const p = permissions();
  if (!personId) throw new Error("Person fehlt");
  const r = p.persons[personId] || (p.persons[personId] = {});
  if (groupOf(p, r.role).admin) throw new Error("Admins kann man nicht sperren – erst eine andere Gruppe wählen.");
  if (minutes === "off" || minutes === 0) delete r.block;
  else r.block = { until: minutes == null ? null : new Date(Date.now() + Math.max(1, Math.min(60 * 24 * 365, Number(minutes) || 60)) * 60_000).toISOString() };
  savePermissions(p);
  logAccess(personId, minutes === "off" || minutes === 0 ? "unblock" : "block", r.block?.until ? "bis " + new Date(r.block.until).toLocaleString("de-DE") : minutes === "off" || minutes === 0 ? "" : "bis zum Aufheben");
  return r.block || null;
}

// Prüft eine Schalt-Anfrage. Wirft einen verständlichen Fehler, wenn sie nicht erlaubt ist.
function checkControl(personId, id, service, { faceId = false, task = false } = {}) {
  if (!allowedIds().has(id)) throw new Error(`Nicht freigegeben (Menü „Geräte“): ${id}`);
  const why = blockedNow(personId, categoryOf(id));
  if (why) { logAccess(personId, "denied", `${find(id)?.name || id}: ${why}`); throw new Error(`Home Guard: ${why}`); }
  if (!canControl(personId, id)) { logAccess(personId, "denied", `${find(id)?.name || id}: keine Berechtigung`); throw new Error(`Keine Berechtigung für ${find(id)?.name || id}`); }
  const domain = id.split(".")[0];
  if (!SERVICE_RE.test(service)) throw new Error(`Ungültiger Befehl: ${service}`);
  if (FACE_ID_DOMAINS.has(domain)) {
    if (task) throw new Error("Türschlösser und Alarmanlage sind in Aufgaben grundsätzlich gesperrt.");
    if (!faceId) throw new Error("Dafür ist Face ID in der App nötig.");
    if (domain === "lock" && /^(unlock|open)$/.test(service)) logAccess(personId, "unlock", find(id)?.name || id);
    return domain;
  }
  if (!WRITE_DOMAINS.has(domain)) throw new Error(`Schalten ist für diese Geräte-Art gesperrt: ${domain}`);
  return domain;
}

// ---------- Eigene Benutzer (ohne Person in Home Assistant, z. B. Gäste, Pflegekraft) ----------
function localPersons() { return (permissions().local || []).map((p) => ({ id: p.id, name: p.name, local: true, home: null })); }
function addLocalPerson(name) {
  const n = String(name || "").trim().slice(0, 60);
  if (!n) throw new Error("Name fehlt");
  const p = permissions();
  const list = p.local || [];
  const id = "hv." + n.toLowerCase().normalize("NFKD").replace(/[^a-z0-9]+/g, "_").replace(/^_|_$/g, "").slice(0, 30) + "_" + Date.now().toString(36).slice(-4);
  list.push({ id, name: n });
  p.local = list;
  p.persons[id] = { role: p.groups.some((g) => g.id === "guest") ? "guest" : p.default };
  savePermissions(p);
  return { id, name: n };
}
function removeLocalPerson(id) {
  const p = permissions();
  p.local = (p.local || []).filter((x) => x.id !== id);
  delete p.persons[id];
  savePermissions(p);
}

// ---------- Eigene Bilder für Geräte und Räume ----------
const IMG_DIR = dataPath("images");
fs.mkdirSync(IMG_DIR, { recursive: true });
const IMG_TYPES = { "image/png": "png", "image/jpeg": "jpg", "image/webp": "webp", "image/gif": "gif", "image/svg+xml": "svg" };

function saveImage(key, mime, buffer) {
  const ext = IMG_TYPES[mime];
  if (!ext) throw new Error("Nur PNG, JPG, WEBP, GIF oder SVG");
  if (buffer.length > 4_000_000) throw new Error("Bild zu groß (max. 4 MB)");
  const safe = String(key).replace(/[^a-z0-9_.-]/gi, "_").slice(0, 80);
  for (const e of Object.values(IMG_TYPES)) { try { fs.unlinkSync(path.join(IMG_DIR, `${safe}.${e}`)); } catch {} }
  const name = `${safe}.${ext}`;
  fs.writeFileSync(path.join(IMG_DIR, name), buffer);
  log(`[BILD] ${name} gespeichert`);
  return name;
}
function imagePath(name) {
  const safe = path.basename(String(name));
  const p = path.join(IMG_DIR, safe);
  return fs.existsSync(p) ? p : null;
}
function deleteImage(name) { const p = imagePath(name); if (p) fs.unlinkSync(p); }

module.exports = {
  ADMIN, load, save, all, find, allowedIds, locks, setEntity, removeEntity, forPrompt,
  onAccess, inWindow, cleanAlerts, LEVELS, setAreaIndex, roomOf, cleanRooms, cleanDevices, cleanLimits, levelOf, rightsTable, applyLimits,
  WRITE_DOMAINS, FACE_ID_DOMAINS, ROLES, CATEGORIES, CAT_NAMES, MAY, OHNE, loesen, BASE_GROUPS, cleanGroups, cleanRules, blockedNow, accessLog, logAccess, noteLogin, setBlock, categoryOf, localPersons, addLocalPerson, removeLocalPerson, permissions, savePermissions, rightsOf, canSee, canControl, checkControl,
  saveImage, imagePath, deleteImage, IMG_TYPES,
};
