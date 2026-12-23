// Home Control – © 2026 Niko.T (github.com/niko-apps) · MIT-Lizenz
// Aufgaben: „Mach in 10 Minuten das Licht aus“, „Ruf mich an, wenn die Waschmaschine fertig ist“,
// „Sag Bescheid, wenn es draußen unter 5 Grad hat“, „Mach jeden Abend um 22 Uhr das Licht aus“,
// „Wenn ich näher als 5 km bin, Heizung an“. Einmalige Bedingungs-Aufgaben verfallen am nächsten Morgen.
"use strict";
const { readJSON, writeJSON, randomId, log, isQuietTime, minutesOf } = require("./core");
const ha = require("./ha");
const house = require("./house");
const phones = require("./phones");

const FILE = "tasks.json";
const MAX_TASKS = 50;
const load = () => readJSON(FILE, []);
const save = (l) => writeJSON(FILE, l);

function nextMorning(from = new Date()) {
  const d = new Date(from);
  d.setDate(d.getDate() + (d.getHours() >= 7 ? 1 : 0));
  d.setHours(7, 0, 0, 0);
  return d.getTime();
}
function nextAt(hhmm, repeat, from = new Date()) {
  const m = minutesOf(hhmm);
  if (m == null) throw new Error("Uhrzeit bitte als HH:MM");
  const d = new Date(from);
  d.setHours(Math.floor(m / 60), m % 60, 0, 0);
  if (d.getTime() <= from.getTime()) d.setDate(d.getDate() + 1);
  if (repeat === "weekdays") while ([0, 6].includes(d.getDay())) d.setDate(d.getDate() + 1);
  return d.getTime();
}
function distanceKm(a, b) {
  const R = 6371, rad = (x) => x * Math.PI / 180;
  const dLat = rad(b.lat - a.lat), dLon = rad(b.lon - a.lon);
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(rad(a.lat)) * Math.cos(rad(b.lat)) * Math.sin(dLon / 2) ** 2;
  return 2 * R * Math.asin(Math.sqrt(h));
}

function describe(t) {
  const w = t.when;
  let when = "";
  if (w.runAt && !w.at) when = "um " + new Date(w.runAt).toLocaleTimeString("de-DE", { hour: "2-digit", minute: "2-digit" });
  else if (w.at) when = (t.repeat === "daily" ? "täglich " : t.repeat === "weekdays" ? "werktags " : "") + "um " + w.at;
  else if (w.entity_id) when = `wenn ${house.find(w.entity_id)?.name || w.entity_id} ${w.below != null ? "unter " + w.below : w.above != null ? "über " + w.above : "= " + w.state}`;
  else if (w.near_home_km) when = `wenn näher als ${w.near_home_km} km`;
  const a = t.action;
  const what = a.type === "control" ? `${house.find(a.entity_id)?.name || a.entity_id} → ${a.service}` : a.type === "call" ? "Anruf" : "Mitteilung";
  return `${what} ${when}`.trim();
}

async function create(args, ctx = {}) {
  const personId = ctx.personId || null;
  const rights = house.rightsOf(personId);
  if (!rights.tasks) throw new Error("Keine Berechtigung für Aufgaben");
  const action = args.action || {}, when = args.when || {};
  const repeat = ["daily", "weekdays"].includes(args.repeat) ? args.repeat : null;
  const list = load();
  if (list.length >= MAX_TASKS) throw new Error("Zu viele offene Aufgaben (max. 50)");

  const t = { id: randomId(6), personId, personName: ctx.personName || null, created: Date.now(), repeat, action: {}, when: {} };
  // Aktion prüfen
  if (action.type === "control") {
    house.checkControl(personId, String(action.entity_id || ""), String(action.service || ""), { task: true });
    t.action = { type: "control", entity_id: action.entity_id, service: action.service };
    if (action.data && typeof action.data === "object") t.action.data = action.data;
  } else if (action.type === "call" || action.type === "notify") {
    t.action = { type: action.type, text: String(action.text || args.label || "Erinnerung").slice(0, 200) };
  } else throw new Error("Aktion fehlt (control, notify oder call)");

  // Bedingung prüfen
  if (when.delay_seconds != null) {
    t.when.runAt = Date.now() + Math.max(1, Math.min(7 * 86400, Number(when.delay_seconds))) * 1000;
    if (t.action.type === "control") {
      // Wird das Gerät inzwischen von Hand geschaltet, entfällt die Aufgabe (wie bisher).
      try { t.expected = (await ha.state(t.action.entity_id)).state; } catch {}
    }
  } else if (when.at) {
    t.when.at = String(when.at);
    t.when.runAt = nextAt(t.when.at, repeat);
  } else if (when.entity_id) {
    const id = String(when.entity_id);
    if (!house.canSee(personId, id)) throw new Error("Sensor ist nicht freigegeben (Menü „Geräte“): " + id);
    t.when.entity_id = id;
    if (when.below != null) t.when.below = Number(when.below);
    else if (when.above != null) t.when.above = Number(when.above);
    else if (when.state != null) t.when.state = String(when.state);
    else throw new Error("Bedingung fehlt (below, above oder state)");
    if (!repeat) t.expiresAt = nextMorning();
  } else if (when.near_home_km) {
    if (!personId) throw new Error("Für Ortsaufgaben muss bekannt sein, wer du bist (App: „Ich bin …“).");
    t.when.near_home_km = Math.max(0.2, Math.min(100, Number(when.near_home_km)));
    if (!repeat) t.expiresAt = nextMorning();
  } else throw new Error("Bedingung fehlt (delay_seconds, at, entity_id oder near_home_km)");

  t.label = String(args.label || describe(t)).slice(0, 120);
  list.push(t);
  save(list);
  log(`[AUFGABE ${t.id}] neu: ${t.label}`);
  return { ok: true, id: t.id, label: t.label, verfaellt: t.expiresAt ? new Date(t.expiresAt).toLocaleString("de-DE") : null };
}

function listFor(personId) {
  const r = house.rightsOf(personId);
  return load().filter((t) => r.role === "admin" || !t.personId || t.personId === personId)
    .map((t) => ({ id: t.id, label: t.label, repeat: t.repeat, person: t.personName }));
}
function cancel(id, personId) {
  const list = load();
  const t = list.find((x) => x.id === id);
  if (!t) return { error: "Aufgabe nicht gefunden" };
  if (personId && t.personId && t.personId !== personId && !house.rightsOf(personId).delete) return { error: "Nicht deine Aufgabe" };
  save(list.filter((x) => x.id !== id));
  log(`[AUFGABE ${id}] gelöscht`);
  return { ok: true };
}

async function execute(t) {
  const a = t.action;
  if (a.type === "control") {
    const domain = house.checkControl(t.personId, a.entity_id, a.service, { task: true });
    await ha.callService(domain, a.service, { entity_id: a.entity_id, ...(a.data || {}) });
    log(`[AUFGABE ${t.id}] ${a.entity_id} → ${a.service}`);
    return;
  }
  const targets = t.personId ? [t.personId] : null;
  if (a.type === "call" && !isQuietTime()) {
    const ph = t.personId ? phones.phonesOf(t.personId) : [];
    const res = await phones.call("task", a.text, ph.length ? ph : null);
    log(`[AUFGABE ${t.id}] Anruf: ${res.sent ? "raus" : res.reason}`);
    if (res.sent) return;
  }
  const res = await phones.notify(targets, require("./core").settings().assistantName, a.text);
  log(`[AUFGABE ${t.id}] Mitteilung: ${res.sent ? "raus" : res.reason}`);
}

// Prüft, ob eine Bedingung jetzt erfüllt ist.
function conditionMet(t, stateOf, person, home) {
  const w = t.when;
  if (w.entity_id) {
    const s = stateOf(w.entity_id);
    if (!s || s.state === "unavailable" || s.state === "unknown") return false;
    if (w.state != null) return s.state === w.state;
    const v = Number(s.state);
    if (Number.isNaN(v)) return false;
    return w.below != null ? v < w.below : v > w.above;
  }
  if (w.near_home_km && person && home && person.latitude != null) {
    return distanceKm({ lat: person.latitude, lon: person.longitude }, home) <= w.near_home_km;
  }
  return false;
}

let busy = false, lastStateCheck = 0, timer = null;
async function tick(force = false) {
  if (busy) return;
  const list = load();
  if (!list.length) return;
  busy = true;
  try {
    const now = Date.now();
    const due = [], drop = [], fired = [];
    const needsStates = list.some((t) => t.when.entity_id || t.when.near_home_km || t.expected);
    let byId = null, persons = null, home = null;
    if (needsStates && (force || now - lastStateCheck > 15000)) {
      lastStateCheck = now;
      try {
        const all = await ha.states();
        byId = new Map(all.map((s) => [s.entity_id, s]));
        const z = byId.get("zone.home");
        if (z) home = { lat: z.attributes.latitude, lon: z.attributes.longitude };
        persons = new Map(all.filter((s) => s.entity_id.startsWith("person.")).map((s) => [s.entity_id, s.attributes]));
      } catch { byId = null; }
    }
    for (const t of list) {
      if (t.expiresAt && now > t.expiresAt) { drop.push(t); log(`[AUFGABE ${t.id}] abgelaufen (nächster Morgen): ${t.label}`); continue; }
      if (t.when.runAt) {
        if (now >= t.when.runAt) { due.push(t); continue; }
        if (t.expected && byId) {
          const cur = byId.get(t.action.entity_id)?.state;
          if (cur && cur !== t.expected) { drop.push(t); log(`[AUFGABE ${t.id}] entfällt – ${t.action.entity_id} wurde von Hand auf ${cur} gestellt`); }
        }
        continue;
      }
      if (byId && conditionMet(t, (id) => byId.get(id), persons?.get(t.personId), home)) {
        // Erst auslösen, wenn die Bedingung NEU erfüllt ist (nicht schon beim Anlegen).
        if (t.armed !== true) continue;
        due.push(t);
      } else if (byId && t.armed === false) { t.armed = true; fired.push(t); }
    }
    if (!due.length && !drop.length && !fired.length) return;
    const handled = new Set([...due, ...drop].map((t) => t.id));
    // Neu laden: inzwischen angelegte Aufgaben nicht verlieren.
    let latest = load().filter((t) => !handled.has(t.id));
    for (const f of fired) { const x = latest.find((t) => t.id === f.id); if (x) x.armed = true; }
    for (const t of due) {
      if (t.repeat && t.when.at) latest.push({ ...t, when: { ...t.when, runAt: nextAt(t.when.at, t.repeat) } });
      else if (t.repeat) latest.push({ ...t, armed: false });
    }
    save(latest);
    for (const t of due) { try { await execute(t); } catch (e) { log(`[AUFGABE ${t.id} FEHLER] ${e.message}`); } }
  } finally { busy = false; }
}

// Bedingungen, die beim Anlegen schon erfüllt sind, erst nach einem Wechsel auslösen.
async function primeNew() {
  const list = load();
  let changed = false;
  for (const t of list) {
    if (t.armed !== undefined || !(t.when.entity_id || t.when.near_home_km)) continue;
    try {
      const all = await ha.states();
      const byId = new Map(all.map((s) => [s.entity_id, s]));
      const z = byId.get("zone.home");
      const home = z ? { lat: z.attributes.latitude, lon: z.attributes.longitude } : null;
      t.armed = !conditionMet(t, (id) => byId.get(id), byId.get(t.personId)?.attributes, home);
      changed = true;
    } catch {}
  }
  if (changed) save(list);
}

function start() {
  if (timer) return;
  timer = setInterval(() => { primeNew().then(() => tick()); }, 5000);
  ha.onEvent((ev) => {
    if (ev.event_type !== "state_changed") return;
    const id = ev.data?.entity_id;
    if (load().some((t) => t.when.entity_id === id || (t.when.near_home_km && t.personId === id))) tick(true);
  });
}

module.exports = { create, listFor, cancel, start, tick, load, save, describe, distanceKm, nextMorning };
