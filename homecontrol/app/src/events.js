// Home Control – © 2026 Niko.T (github.com/niko-apps) · MIT-Lizenz
// Ereignisse → Anruf oder Mitteilung: „Alle weg, aber Geräte laufen noch“, „Jemand an der Tür“,
// eigene Ereignisse aus Home Assistant (Automation sendet homecontrol_event oder POST /event).
"use strict";
const { readJSON, writeJSON, settings, log, isQuietTime, dailyCount, dailyAdd } = require("./core");
const ha = require("./ha");
const house = require("./house");
const phones = require("./phones");

// ---------- Regeln (call_rules.json, gleiche Felder wie bisher) ----------
const RULE_DEFAULTS = {
  presenceMode: "all", awayPersons: [], awayDelayMinutes: 3,
  watchOn: [], watchOff: [],
  maxCallMinutes: 10, maxDayMinutes: 30, maxCallsPerDay: 10,
  awayCallMode: "last", awayFallback: [], awayAlso: [], answerSeconds: 45,
  idleSeconds: 5, hangupSeconds: 5,
  quietNotify: true, notifyKinds: ["away_check", "door_person"], maxNotificationsPerDay: 5,
  doorCamera: "", doorDescribe: true,
};
function rules() { return { ...RULE_DEFAULTS, ...readJSON("call_rules.json", {}) }; }
function saveRules(patch) {
  const r = { ...rules(), ...patch };
  const clamp = (k, lo, hi) => { r[k] = Math.min(hi, Math.max(lo, Number(r[k]) || lo)); };
  clamp("idleSeconds", 5, 120); clamp("hangupSeconds", 5, 120); clamp("answerSeconds", 20, 120); clamp("awayDelayMinutes", 1, 60);
  clamp("maxCallMinutes", 1, 120); clamp("maxDayMinutes", 1, 600); clamp("maxCallsPerDay", 0, 100); clamp("maxNotificationsPerDay", 0, 50);
  writeJSON("call_rules.json", r);
  return r;
}
const WATCH_DEFAULT = new Set(["light", "climate", "fan"]);
const WATCHABLE = new Set(["light", "climate", "fan", "switch", "media_player"]);
function watches(r, id) {
  const d = id.split(".")[0];
  if (!WATCHABLE.has(d)) return false;
  if (r.watchOn.includes(id)) return true;
  if (r.watchOff.includes(id)) return false;
  return WATCH_DEFAULT.has(d);
}

// ---------- Ereignis-Arten (call_events.json) ----------
const EVENT_DEFAULTS = { away_check: { label: "", enabled: true }, door_person: { label: "", enabled: true } };
const BUILTIN_LABELS = { away_check: "Abwesenheit: Geräte noch an", door_person: "Jemand an der Tür", guard: "Alarm", task: "Aufgabe", calendar: "Termin", test_call: "Testanruf", on_request: "Anruf auf Wunsch (Siri)" };
function events() { return { ...EVENT_DEFAULTS, ...readJSON("call_events.json", {}) }; }
function label(kind) { return events()[kind]?.label || BUILTIN_LABELS[kind] || kind; }

// ---------- Wer hat abgenommen? ----------
const answers = []; const active = new Map(); const answerHooks = [];
function onAnswered(fn) { answerHooks.push(fn); }           // z. B. Termin-Erinnerungen: abgenommen = erledigt
function answered(phoneId, kind = "", details = "") {
  for (const fn of answerHooks) { try { fn(phoneId, kind, details); } catch (e) { log("[ANRUF] " + e.message); } }
  answers.push({ phone: phoneId || "?", at: Date.now() });
  while (answers.length && Date.now() - answers[0].at > 3600_000) answers.shift();
  active.set(phoneId || "?", (active.get(phoneId || "?") || 0) + 1);
}
function ended(phoneId) { const k = phoneId || "?"; active.set(k, Math.max(0, (active.get(k) || 1) - 1)); }
const anyActive = () => [...active.values()].some((n) => n > 0);
const anyAnswered = (ids, since) => answers.some((a) => a.at >= since && (ids.has(a.phone) || a.phone === "?"));
async function waitForAnswer(ids, seconds) {
  const since = Date.now();
  for (let i = 0; i < Math.max(5, seconds) / 2; i++) {
    if (anyAnswered(ids, since)) return true;
    await new Promise((r) => setTimeout(r, 2000));
  }
  return anyAnswered(ids, since);
}

// ---------- Laufende Geräte bei Abwesenheit ----------
async function runningDevices() {
  const r = rules();
  const byId = new Map((await ha.states()).map((s) => [s.entity_id, s]));
  const out = [];
  for (const e of house.all()) {
    if (!watches(r, e.id)) continue;
    const st = byId.get(e.id)?.state;
    if (st && !["off", "unavailable", "unknown", "standby", "idle"].includes(st)) out.push(`${e.name || e.id} (${st})`);
  }
  return out;
}

const lastSent = new Map();
function cooldownOk(kind) {
  const cd = Number(settings().eventCooldownSec || 300) * 1000;
  return !(lastSent.get(kind) && Date.now() - lastSent.get(kind) < cd);
}

async function doorSnapshot(details) {
  const r = rules();
  if (!r.doorCamera) return { text: details, image: null };
  try {
    const img = await ha.cameraImage(r.doorCamera);
    let desc = "";
    if (r.doorDescribe) desc = await require("./ai").describeImage(img, "Jemand steht an der Haustür. Beschreibe die Person kurz (Kleidung, Paket, bekannt wirkender Bote?).");
    return { text: [details, desc].filter(Boolean).join(" – "), image: `/api/camera_proxy/${r.doorCamera}` };
  } catch (e) { log("[TÜR] Kamerabild: " + e.message); return { text: details, image: null }; }
}

async function handle(kind, details = "") {
  if (!kind) return { ok: false, error: "kind fehlt" };
  const ev = events();
  if (!ev[kind]) { ev[kind] = { label: "", enabled: true }; writeJSON("call_events.json", ev); }
  if (ev[kind].enabled === false) return { ok: true, skipped: "disabled" };
  if (!cooldownOk(kind)) return { ok: true, skipped: "cooldown" };
  const r = rules();
  let text = details, image = null, actions = [];

  if (kind === "away_check") {
    const running = await runningDevices();
    log(`[EREIGNIS away_check] ${details}: ${running.length ? running.join(", ") : "alles aus"}`);
    if (!running.length) return { ok: true, running, wake: { sent: false, reason: "Alles aus" } };
    text = running.join(", ");
    actions = [{ action: "HC_AWAY_ALL_OFF", title: "Alles ausschalten" }];
  }
  if (kind === "door_person") {
    ({ text, image } = await doorSnapshot(details || "Jemand ist an der Tür"));
    actions = [{ action: "HC_DOOR_ANNOUNCE", title: "Durchsage: Komme gleich" }];
  }

  // Ruhezeit: kein Anruf – bei wichtigen Ereignissen eine Mitteilung.
  if (isQuietTime()) {
    if (!r.quietNotify || !r.notifyKinds.includes(kind)) { log(`[EREIGNIS ${kind}] Ruhezeit – kein Anruf`); return { ok: true, skipped: "quiet_hours" }; }
    if (dailyCount("notifications") >= r.maxNotificationsPerDay) return { ok: true, skipped: "notify_limit" };
    const note = await phones.notify(null, `${settings().assistantName} – ${label(kind)}`, text, { actions, image, tag: "homecontrol-" + kind });
    if (note.sent) { dailyAdd("notifications"); lastSent.set(kind, Date.now()); }
    log(`[MITTEILUNG ${kind}] ${text} → ${note.sent ? "raus" : note.reason}`);
    return { ok: true, kind, notify: note };
  }
  if (dailyCount("calls") >= r.maxCallsPerDay) { log(`[EREIGNIS ${kind}] Tageslimit erreicht – kein Anruf`); return { ok: true, skipped: "call_limit" }; }

  // Mitteilung mit Bild zusätzlich (Tür), damit man sieht, wer da ist.
  if (image) phones.notify(null, `${settings().assistantName} – ${label(kind)}`, text, { actions, image, tag: "homecontrol-" + kind }).catch(() => {});
  if (kind === "away_check") return callAway(kind, text);
  const wake = await phones.call(kind, text);
  if (wake.sent) { dailyAdd("calls"); lastSent.set(kind, Date.now()); }
  log(`[EREIGNIS ${kind}] ${text} → ${wake.sent ? "Anruf raus" : wake.reason}`);
  return { ok: true, kind, details: text, wake };
}

// Zuerst wer zuletzt gegangen ist; nimmt niemand ab → Ersatz; danach die „zusätzlich“ gewählten.
async function callAway(kind, text) {
  const r = rules();
  const persons = await ha.persons().catch(() => []);
  const phonesOf = (ids) => ids.flatMap((id) => phones.phonesOf(id));
  let first = null, who = "alle mit Häkchen";
  if (r.awayCallMode === "last") {
    const gone = persons.filter((p) => !p.home && (r.presenceMode !== "people" || r.awayPersons.includes(p.id)));
    gone.sort((a, b) => new Date(b.lastChanged) - new Date(a.lastChanged));
    const last = gone[0];
    const ph = last ? phones.phonesOf(last.id) : [];
    if (ph.length) { first = ph; who = last.name + " (zuletzt gegangen)"; }
    if (!first) { const fb = phonesOf(r.awayFallback); if (fb.length) { first = fb; who = fb.map((p) => p.name).join(", "); } }
  }
  const firstIds = new Set((first || phones.list().filter((p) => p.call !== false)).map((p) => p.id));
  log(`[ABWESEND] Rufe an: ${who}`);
  const wake = await phones.call(kind, text, first);
  log(`[EREIGNIS ${kind}] ${text} → ${wake.sent ? "Anruf raus" : wake.reason}`);
  if (!wake.sent) return { ok: true, kind, details: text, wake };
  dailyAdd("calls"); lastSent.set(kind, Date.now());
  (async () => {
    const called = new Set(firstIds);
    if (!(await waitForAnswer(firstIds, r.answerSeconds))) {
      const fb = phonesOf(r.awayFallback).filter((p) => !called.has(p.id));
      if (!fb.length) log("[ABWESEND] Niemand hat abgenommen");
      else {
        log("[ABWESEND] Niemand hat abgenommen – rufe an: " + fb.map((p) => p.name).join(", "));
        fb.forEach((p) => called.add(p.id));
        const w = await phones.call(kind, text, fb);
        if (w.sent) dailyAdd("calls");
        await waitForAnswer(new Set(fb.map((p) => p.id)), r.answerSeconds);
      }
    }
    const also = phonesOf(r.awayAlso).filter((p) => !called.has(p.id));
    if (!also.length) return;
    for (let i = 0; i < 450 && anyActive(); i++) await new Promise((res) => setTimeout(res, 2000));
    log("[ABWESEND] Zusätzlich: " + also.map((p) => p.name).join(", "));
    const w = await phones.call(kind, text, also);
    if (w.sent) dailyAdd("calls");
  })().catch((e) => log("[ABWESEND] " + e.message));
  return { ok: true, kind, details: text, wake, first: who };
}

// ---------- Anwesenheit: alle 30 s prüfen ----------
const presence = { persons: [], awaySince: null, reported: false, sawHome: false, error: null };
async function presenceCheck() {
  try { presence.persons = await ha.persons(); presence.error = null; } catch (e) { presence.error = e.message; return; }
  const r = rules();
  if (r.presenceMode === "ha") { presence.awaySince = null; presence.reported = false; return; }
  const group = r.presenceMode === "people" ? presence.persons.filter((p) => r.awayPersons.includes(p.id)) : presence.persons;
  const away = group.length > 0 && group.every((p) => !p.home);
  if (!away) {
    if (presence.awaySince) log("[ANWESENHEIT] Wieder jemand zu Hause");
    presence.awaySince = null; presence.reported = false; presence.sawHome = true;
    return;
  }
  if (!presence.sawHome) return; // nach einem Neustart unterwegs nicht sofort anrufen
  if (!presence.awaySince) {
    presence.awaySince = Date.now();
    log(`[ANWESENHEIT] ${r.presenceMode === "people" ? group.map((p) => p.name).join(", ") : "Alle"} weg – prüfe in ${r.awayDelayMinutes} Min. die Geräte`);
  }
  if (!presence.reported && Date.now() - presence.awaySince >= r.awayDelayMinutes * 60_000) {
    presence.reported = true;
    await handle("away_check", r.presenceMode === "people" ? "Unterwegs: " + group.map((p) => p.name).join(", ") : "Niemand zu Hause");
  }
}

// ---------- Knöpfe in Mitteilungen ----------
async function onNotificationAction(action) {
  // „HV_“ nur für Mitteilungen, die vor 0.2.1 verschickt wurden
  action = String(action).replace(/^HV_/, "HC_");
  if (!action.startsWith("HC_")) return;
  log("[MITTEILUNG] Knopf gedrückt: " + action);
  if (action === "HC_AWAY_ALL_OFF") {
    const r = rules();
    const byId = new Map((await ha.states()).map((s) => [s.entity_id, s]));
    for (const e of house.all()) {
      if (!watches(r, e.id)) continue;
      const st = byId.get(e.id)?.state;
      if (st && !["off", "unavailable", "unknown"].includes(st)) {
        await ha.callService(e.domain, "turn_off", { entity_id: e.id }).catch((err) => log(`[AUS] ${e.id}: ${err.message}`));
      }
    }
    log("[MITTEILUNG] Alles ausgeschaltet");
  } else if (action === "HC_DOOR_ANNOUNCE") {
    require("./tts").announce("Einen Moment bitte, ich komme gleich.", rules().doorSpeaker || null).catch(() => {});
  } else if (action.startsWith("HC_CAL_")) {
    require("./calremind").onAction(action);
  } else if (action.startsWith("HC_GUARD_")) {
    require("./guard").onAction(action);
  }
}

function start() {
  setInterval(presenceCheck, 30_000);
  presenceCheck();
  ha.onEvent((ev) => {
    if (ev.event_type === "homecontrol_event") handle(String(ev.data?.kind || ""), String(ev.data?.details || "")).catch((e) => log("[EREIGNIS] " + e.message));
    if (ev.event_type === "mobile_app_notification_action") onNotificationAction(ev.data?.action || "").catch((e) => log("[KNOPF] " + e.message));
  });
}

module.exports = { rules, saveRules, events, label, handle, start, presence, answered, onAnswered, ended, runningDevices, watches, RULE_DEFAULTS, BUILTIN_LABELS };
