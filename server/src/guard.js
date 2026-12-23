// Home Control – © 2026 Niko.T (github.com/niko-apps) · MIT-Lizenz
// Home Guard (Alarm): eigene Alarmanlage. Überwacht gewählte Tür-/Fenster-/Bewegungs-/Rauch-/Wassersensoren.
// Scharf (abwesend oder Nacht) → bei Auslösung Anruf + Mitteilung mit Kamerabild, optional Sirene.
// Rauch- und Wassermelder schlagen immer an, auch unscharf.
"use strict";
const { readJSON, writeJSON, log, settings } = require("./core");
const ha = require("./ha");
const house = require("./house");
const phones = require("./phones");

const FILE = "guard.json";
// Frühere Versionen hießen „sentinel.json“ – einmalig übernehmen.
try {
  const fs = require("fs");
  if (fs.existsSync(require("./core").dataPath("sentinel.json")) && !fs.existsSync(require("./core").dataPath(FILE))) fs.renameSync(require("./core").dataPath("sentinel.json"), require("./core").dataPath(FILE));
} catch { /* egal */ }
const DEFAULT = {
  mode: "off",                 // off · away · night · vacation
  sensors: { away: [], night: [], vacation: [] },
  simulate: [],                // Urlaub: diese Lichter abends zufällig schalten (Anwesenheit vortäuschen)
  simulateFrom: "18:00", simulateTo: "23:30",
  always: [],                  // Rauch/Wasser/Gas: immer
  cameras: {},                 // sensor → camera (für das Bild in der Mitteilung)
  siren: "",
  autoArmAway: false,          // scharf, wenn niemand zu Hause ist
  autoDisarmHome: false,       // unscharf, wenn jemand heimkommt
  call: true, notify: true,
  historyDays: 90,             // Alarm-Verlauf so viele Tage behalten (0 = immer)
  history: [],
};
function load() { const c = { ...DEFAULT, ...readJSON(FILE, {}) }; c.sensors = { ...DEFAULT.sensors, ...c.sensors }; return c; }
function save(c) { writeJSON(FILE, c); }

const MODE_NAMES = { away: "abwesend", night: "Nacht", vacation: "Urlaub" };
function statusText() {
  const c = load();
  if (c.mode === "off") return "Home Guard: unscharf";
  return `Home Guard: scharf (${MODE_NAMES[c.mode] || c.mode}, ${(c.sensors[c.mode] || []).length} Sensoren)${c.mode === "vacation" && c.simulate.length ? ", Anwesenheit wird vorgetäuscht" : ""}`;
}

function addHistory(c, text) {
  c.history = prune([{ at: new Date().toISOString(), text }, ...(c.history || [])], c.historyDays);
}
const MAX_HISTORY = 5000;
function prune(list, days) { const ab = days > 0 ? Date.now() - days * 86_400_000 : 0; return (list || []).filter((x) => Date.parse(x.at) >= ab).slice(0, MAX_HISTORY); }
function setHistoryDays(days) { const c = load(); c.historyDays = Math.max(0, Math.min(3650, Math.round(Number(days) || 0))); c.history = prune(c.history, c.historyDays); save(c); return c; }
// Löschen hinterlässt einen Eintrag, damit niemand unbemerkt Spuren entfernt. at = nur dieser Eintrag
function clearHistory(at = null, by = "") {
  const c = load(); if (at) c.history = c.history.filter((x) => x.at !== at); else c.history = [];
  addHistory(c, (at ? "Ein Eintrag gelöscht" : "Verlauf gelöscht") + (by ? " durch " + by : "")); save(c); return c;
}

// Zeitraum gelöscht (speicher.js): auch das hinterlässt einen Eintrag
function vergiss(keys) { const c = load(); c.history = c.history.filter((x) => !keys.has(x.at + x.text)); save(c); }
function spur(by) { const c = load(); addHistory(c, "Zeitraum aus dem Verlauf gelöscht" + (by ? " durch " + by : "")); save(c); }

async function openSensors(mode) {
  const c = load();
  const ids = c.sensors[mode] || [];
  if (!ids.length) return [];
  const byId = new Map((await ha.states()).map((s) => [s.entity_id, s]));
  return ids.filter((id) => byId.get(id)?.state === "on").map((id) => house.find(id)?.name || id);
}

async function arm(mode, by = "") {
  if (!["away", "night", "vacation"].includes(mode)) throw new Error("Modus: away, night oder vacation");
  const c = load();
  const open = await openSensors(mode).catch(() => []);
  c.mode = mode;
  addHistory(c, `scharf (${MODE_NAMES[mode]})${by ? " durch " + by : ""}${open.length ? " – offen: " + open.join(", ") : ""}`);
  save(c);
  log(`[GUARD] scharf: ${mode}${by ? " (" + by + ")" : ""}`);
  return { ok: true, mode, offen: open, hinweis: open.length ? "Diese Sensoren sind noch offen und lösen erst nach Schließen und erneutem Öffnen aus." : undefined };
}

function disarm(by = "") {
  const c = load();
  c.mode = "off"; alarmBis = 0;
  addHistory(c, "unscharf" + (by ? " durch " + by : ""));
  save(c);
  log(`[GUARD] unscharf${by ? " (" + by + ")" : ""}`);
  return { ok: true, mode: "off" };
}

let lastAlarm = 0, alarmBis = 0;
const alarmNow = () => Date.now() < alarmBis;   // für das rote Bild auf dem Startbildschirm
async function trigger(sensorId, kind) {
  const c = load();
  const name = house.find(sensorId)?.name || sensorId;
  const text = kind === "always" ? `Achtung: ${name} hat ausgelöst!` : `Alarm: ${name} ausgelöst (${c.mode === "night" ? "Nachtmodus" : c.mode === "vacation" ? "Urlaub" : "niemand zu Hause"})`;
  addHistory(c, text);
  save(c);
  log("[GUARD] " + text); alarmBis = Date.now() + 10 * 60_000;
  if (Date.now() - lastAlarm < 60_000) return; // höchstens einmal pro Minute melden
  lastAlarm = Date.now();

  if (c.siren && kind !== "always") {
    ha.callService(c.siren.split(".")[0], "turn_on", { entity_id: c.siren }).catch((e) => log("[GUARD] Sirene: " + e.message));
  }
  let image = null, description = "";
  const cam = c.cameras[sensorId];
  if (cam) {
    try {
      const img = await ha.cameraImage(cam);
      image = `/api/camera_proxy/${cam}`;
      description = await require("./ai").describeImage(img, "Ist eine Person zu sehen? Beschreibe sie kurz.");
    } catch (e) { log("[GUARD] Kamerabild: " + e.message); }
  }
  const msg = description ? `${text}. Kamera: ${description}` : text;
  if (c.notify) {
    phones.notify(null, settings().assistantName + " – Alarm", msg, {
      image, tag: "homecontrol-guard", critical: true,
      actions: [{ action: "HC_GUARD_SIREN_OFF", title: "Sirene aus" }, { action: "HC_GUARD_OK", title: "Alles gut" }],
    }).catch(() => {});
  }
  if (c.call) {
    const res = await phones.call("guard", msg);
    log(`[GUARD] Anruf: ${res.sent ? "raus" : res.reason}`);
  }
}

function onState(ev) {
  if (ev.event_type !== "state_changed") return;
  const id = ev.data?.entity_id;
  const from = ev.data?.old_state?.state, to = ev.data?.new_state?.state;
  if (!id || from === to || to !== "on" || from === "unavailable" || from === "unknown") return;
  const c = load();
  if ((c.always || []).includes(id)) { trigger(id, "always"); return; }
  if (c.mode !== "off" && (c.sensors[c.mode] || []).includes(id)) trigger(id, c.mode);
}

// Automatisch scharf/unscharf nach Anwesenheit.
let wasSomeoneHome = null;
async function presenceTick() {
  const c = load();
  if (!c.autoArmAway && !c.autoDisarmHome) return;
  let persons;
  try { persons = await ha.persons(); } catch { return; }
  const someone = persons.some((p) => p.home);
  if (wasSomeoneHome === true && !someone && c.autoArmAway && c.mode === "off") await arm("away", "Automatik (alle weg)");
  if (wasSomeoneHome === false && someone && c.autoDisarmHome && (c.mode === "away" || c.mode === "vacation")) disarm("Automatik (jemand ist heimgekommen)");
  wasSomeoneHome = someone;
}

async function onAction(action) {
  const c = load();
  if (action === "HC_GUARD_SIREN_OFF" && c.siren) {
    await ha.callService(c.siren.split(".")[0], "turn_off", { entity_id: c.siren }).catch(() => {});
    log("[GUARD] Sirene über Mitteilung ausgeschaltet");
  }
  if (action === "HC_GUARD_OK") alarmBis = 0;
  if (action === "HC_GUARD_OK") log("[GUARD] Alarm in der Mitteilung als „Alles gut“ bestätigt");
}

// Urlaub: abends ausgewählte Lichter zufällig an- und ausschalten, damit das Haus bewohnt wirkt.
const simOn = new Set();
let nextSim = 0;
function minutesOf(hhmm) { const [h, m] = String(hhmm || "0:0").split(":").map(Number); return (h || 0) * 60 + (m || 0); }
async function simulateTick() {
  const c = load();
  const now = new Date(), mins = now.getHours() * 60 + now.getMinutes();
  const from = minutesOf(c.simulateFrom), to = minutesOf(c.simulateTo);
  const inWindow = from <= to ? mins >= from && mins < to : mins >= from || mins < to;
  const active = c.mode === "vacation" && (c.simulate || []).length && inWindow;
  if (!active) {
    // Fenster vorbei oder unscharf: was wir eingeschaltet haben, wieder aus.
    if (simOn.size) {
      await ha.callService("light", "turn_off", { entity_id: [...simOn].filter((id) => id.startsWith("light.")) }).catch(() => {});
      for (const id of simOn) if (!id.startsWith("light.")) ha.callService(id.split(".")[0], "turn_off", { entity_id: id }).catch(() => {});
      simOn.clear();
      log("[GUARD] Anwesenheit vortäuschen: Ende, Lichter aus");
    }
    return;
  }
  if (Date.now() < nextSim) return;
  nextSim = Date.now() + (15 + Math.random() * 30) * 60_000; // alle 15–45 Minuten etwas ändern
  const id = c.simulate[Math.floor(Math.random() * c.simulate.length)];
  const on = !simOn.has(id);
  await ha.callService(id.split(".")[0], on ? "turn_on" : "turn_off", { entity_id: id }).catch((e) => log("[GUARD] Simulation: " + e.message));
  on ? simOn.add(id) : simOn.delete(id);
  log(`[GUARD] Anwesenheit vortäuschen: ${house.find(id)?.name || id} ${on ? "an" : "aus"}`);
}

function start() {
  ha.onEvent(onState);
  setInterval(presenceTick, 30_000);
  setInterval(() => simulateTick().catch(() => {}), 60_000);
}

module.exports = { load, save, setHistoryDays, clearHistory, vergiss, spur, alarmNow, statusText, arm, disarm, start, onAction, openSensors };
