// Home Control – © 2026 Niko.T (github.com/niko-apps) · MIT-Lizenz
// „Home Automation“: einfache eigene Automationen, nach Räumen sortiert.
// Jede Automation: Name, Raum, WANN (Uhrzeit, Sonnenauf-/-untergang, Gerät ändert sich, nur per Knopf/Sprache),
// NUR WENN (jemand/niemand zu Hause, Zeitfenster) und WAS PASSIERT (Geräte mit Aktion).
// Läuft im Add-on selbst. Schlösser und Alarmanlage sind ausgeschlossen (die brauchen Face ID).
"use strict";
const { readJSON, writeJSON, log, randomId } = require("./core");
const ha = require("./ha");
const house = require("./house");

const FILE = "automations.json";
const TIME_RE = /^([01]\d|2[0-3]):[0-5]\d$/;
const ID_RE = /^[a-z_]+\.[a-z0-9_]+$/;
const DOS = new Set(["on", "off", "toggle", "brightness", "position", "temperature", "heat", "scene", "play", "pause", "music"]);
const FORBIDDEN = /^(lock|alarm_control_panel)\./;

function list() { return readJSON(FILE, []); }
function save(l) { writeJSON(FILE, l); }

// ---------- Prüfen, was aus der Oberfläche kommt ----------
function cleanTrigger(t) {
  if (!t || typeof t !== "object") return null;
  if (t.type === "time" && TIME_RE.test(t.at || "")) return { type: "time", at: t.at, days: cleanDays(t.days) };
  if (t.type === "sun") return { type: "sun", event: t.event === "sunrise" ? "sunrise" : "sunset", offset: clampInt(t.offset, -180, 180), days: cleanDays(t.days) };
  if (t.type === "state" && ID_RE.test(t.entity || "")) return { type: "state", entity: t.entity, to: String(t.to || "").slice(0, 30) };
  if (t.type === "manual") return { type: "manual" };
  return null;
}
const cleanDays = (d) => [...new Set((Array.isArray(d) ? d : []).map(Number).filter((x) => Number.isInteger(x) && x >= 0 && x <= 6))].sort();
const clampInt = (v, a, b) => Math.max(a, Math.min(b, Math.round(Number(v) || 0)));
function cleanAction(a) {
  if (!a || typeof a !== "object" || !ID_RE.test(a.entity || "") || FORBIDDEN.test(a.entity)) return null;
  const doo = DOS.has(a.do) ? a.do : "on";
  const out = { entity: a.entity, do: doo };
  if (doo === "brightness" || doo === "position") out.value = clampInt(a.value, 0, 100);
  if (doo === "temperature" || doo === "heat") out.value = Math.max(5, Math.min(35, Math.round(Number(a.value || 21) * 2) / 2));
  if (doo === "music") {                         // Musik: Playlist/Sender (Music Assistant) + Lautstärke
    if (!/^media_player\./.test(a.entity) || !/^[a-z_]+:\/\/[^\s]{1,300}$/.test(a.uri || "")) return null;
    out.uri = a.uri; out.title = String(a.title || "").slice(0, 80); out.mtype = String(a.mtype || "playlist").slice(0, 12);
    out.value = clampInt(a.value ?? 15, 0, 100); out.shuffle = !!a.shuffle;
    if (/^[a-z0-9]{4,12}$/.test(a.by || "")) out.by = a.by;   // „Von wem?“ – Musik-Profil der Person
  }
  return out;
}
function clean(item) {
  if (!item || typeof item !== "object") throw new Error("Automation fehlt");
  const name = String(item.name || "").trim().slice(0, 80);
  if (!name) throw new Error("Bitte einen Namen eingeben (z. B. Videoabend Wohnzimmer)");
  const c = item.conditions || {};
  return {
    id: /^[a-z0-9]{4,20}$/.test(item.id || "") ? item.id : randomId(5).toLowerCase().replace(/[^a-z0-9]/g, "x"),
    name, room: String(item.room || "").slice(0, 60), enabled: item.enabled !== false,
    ...(item.kind === "music" ? { kind: "music", icon: String(item.icon || "🎶").slice(0, 4) } : {}),
    triggers: (Array.isArray(item.triggers) ? item.triggers : []).map(cleanTrigger).filter(Boolean).slice(0, 10),
    conditions: { presence: ["home", "away"].includes(c.presence) ? c.presence : "any",
      ...(TIME_RE.test(c.from || "") && TIME_RE.test(c.to || "") ? { from: c.from, to: c.to } : {}) },
    actions: (Array.isArray(item.actions) ? item.actions : []).map(cleanAction).filter(Boolean).slice(0, 40),
    note: String(item.note || "").slice(0, 200),
    // eigene Sprachbefehle zusätzlich zum Namen, z. B. „Kinoabend“, „Film schauen“
    phrases: [...new Set((Array.isArray(item.phrases) ? item.phrases : []).map((p) => String(p).trim().slice(0, 60)).filter(Boolean))].slice(0, 10),
  };
}

// ---------- Ausführen ----------
function serviceFor(a) {
  const d = a.entity.split(".")[0];
  switch (a.do) {
    case "on": return d === "cover" ? ["cover", "open_cover", {}] : d === "scene" ? ["scene", "turn_on", {}] : d === "script" ? ["script", "turn_on", {}] : [d, "turn_on", {}];
    case "off": return d === "cover" ? ["cover", "close_cover", {}] : [d, "turn_off", {}];
    case "toggle": return [d, "toggle", {}];
    case "brightness": return ["light", "turn_on", { brightness_pct: a.value }];
    case "position": return ["cover", "set_cover_position", { position: a.value }];
    case "temperature": case "heat": return ["climate", "set_temperature", { temperature: a.value }];
    case "music": return ["media_player", "play_media", {}];
    case "scene": return ["scene", "turn_on", {}];
    case "play": return ["media_player", "media_play", {}];
    case "pause": return ["media_player", "media_pause", {}];
  }
  return [d, "turn_on", {}];
}
async function conditionsOk(au, now = new Date()) {
  const c = au.conditions || {};
  if (c.from && c.to && !house.inWindow({ days: [], from: c.from, to: c.to }, now)) return false;
  if (c.presence !== "any") {
    const persons = await ha.persons().catch(() => []);
    const home = persons.some((p) => p.home);
    if (c.presence === "home" && !home) return false;
    if (c.presence === "away" && home) return false;
  }
  return true;
}
async function run(id, why = "Knopf") {
  const l = list(), au = l.find((x) => x.id === id);
  if (!au) throw new Error("Automation nicht gefunden");
  const errors = [];
  // Musik: gleiche Playlist auf mehreren Boxen → Boxen gruppieren, jede mit eigener Lautstärke
  const byUri = new Map();
  for (const a of au.actions) if (a.do === "music") byUri.set(a.uri, [...(byUri.get(a.uri) || []), a]);
  const grouped = new Set();
  for (const [uri, arr] of byUri) {
    if (arr.length < 2) continue;
    try {
      for (const a of arr) house.checkControl(house.ADMIN, a.entity, "play_media", { task: true });
      const [lead, ...rest] = arr;
      for (const a of arr) await require("./music").setLevel(a.entity, a.value).catch(() => {});
      await ha.callService("media_player", "join", { entity_id: lead.entity, group_members: rest.map((a) => a.entity) }).catch((e) => errors.push("Gruppieren: " + e.message));
      await require("./music").playOn({ entity: lead.entity, uri, type: lead.mtype });
      if (lead.shuffle) await ha.callService("media_player", "shuffle_set", { entity_id: lead.entity, shuffle: true }).catch(() => {});
    } catch (e) { errors.push(`${arr[0].entity}: ${e.message}`); }
    arr.forEach((a) => grouped.add(a));
  }
  for (const a of au.actions) {
    if (grouped.has(a)) continue;
    const [domain, service, extra] = serviceFor(a);
    try {
      // Volle Rechte: Anlegen darf nur die Verwaltung, und wer sie per Sprache oder Knopf startet, wird dort geprüft
      house.checkControl(house.ADMIN, a.entity, service, { task: true });
      if (a.do === "music") {
        await require("./music").playOn({ entity: a.entity, uri: a.uri, type: a.mtype, volume: a.value });
        if (a.shuffle) await ha.callService("media_player", "shuffle_set", { entity_id: a.entity, shuffle: true }).catch(() => {});
      } else if (a.do === "heat") {
        await ha.callService("climate", "set_hvac_mode", { entity_id: a.entity, hvac_mode: "heat" }).catch(() => {});
        await ha.callService("climate", "set_temperature", { entity_id: a.entity, temperature: a.value });
      } else await ha.callService(domain, service, { entity_id: a.entity, ...extra });
    } catch (e) { errors.push(`${a.entity}: ${e.message}`); }
  }
  au.lastRun = new Date().toISOString(); au.lastError = errors.length ? errors.join(" · ").slice(0, 300) : null;
  save(l);
  log(`[AUTOMATION] „${au.name}“ (${why}) → ${au.actions.length - errors.length}/${au.actions.length} ausgeführt${errors.length ? " · Fehler: " + errors[0] : ""}`);
  return { ok: !errors.length, errors };
}

// ---------- Auslöser ----------
const ranAt = new Map();
async function tick(now = new Date()) {
  const hhmm = String(now.getHours()).padStart(2, "0") + ":" + String(now.getMinutes()).padStart(2, "0");
  const key = now.toISOString().slice(0, 16);
  for (const au of list()) {
    if (!au.enabled) continue;
    for (const t of au.triggers) {
      if (t.type !== "time" || t.at !== hhmm || (t.days.length && !t.days.includes(now.getDay()))) continue;
      if (ranAt.get(au.id) === key) continue;
      ranAt.set(au.id, key);
      if (await conditionsOk(au, now)) run(au.id, "Uhrzeit " + t.at).catch((e) => log("[AUTOMATION] " + e.message));
    }
  }
}
function onEvent(ev) {
  if (ev.event_type !== "state_changed") return;
  const { entity_id, new_state, old_state } = ev.data || {};
  if (!new_state || !old_state || new_state.state === old_state.state) return;
  for (const au of list()) {
    if (!au.enabled) continue;
    for (const t of au.triggers) {
      if (t.type === "state" && t.entity === entity_id && (!t.to || t.to === new_state.state)) {
        conditionsOk(au).then((ok) => ok && run(au.id, "Gerät " + entity_id)).catch((e) => log("[AUTOMATION] " + e.message));
      }
      if (t.type === "sun" && entity_id === "sun.sun") {
        const ev2 = new_state.state === "below_horizon" ? "sunset" : new_state.state === "above_horizon" ? "sunrise" : null;
        if (ev2 !== t.event) continue;
        const day = new Date().getDay();
        if (t.days.length && !t.days.includes(day)) continue;
        // Versatz: positiv = später; negativ geht nur, indem wir vorher die Zeit aus sun.sun nehmen → hier: später ausführen, früher über tick
        if (t.offset >= 0) setTimeout(() => conditionsOk(au).then((ok) => ok && run(au.id, (t.event === "sunset" ? "Sonnenuntergang" : "Sonnenaufgang") + (t.offset ? ` +${t.offset} Min` : ""))), t.offset * 60000);
      }
    }
  }
}
// Sonnenereignisse mit negativem Versatz („30 Min vor Sonnenuntergang“): aus sun.sun die nächste Zeit lesen
async function sunTick(now = new Date()) {
  const wants = list().filter((au) => au.enabled && au.triggers.some((t) => t.type === "sun" && t.offset < 0));
  if (!wants.length) return;
  let sun; try { sun = await ha.state("sun.sun"); } catch { return; }
  for (const au of wants) for (const t of au.triggers) {
    if (t.type !== "sun" || t.offset >= 0) continue;
    const next = Date.parse(sun?.attributes?.[t.event === "sunset" ? "next_setting" : "next_rising"] || "");
    if (!next) continue;
    const at = new Date(next + t.offset * 60000);
    if (Math.abs(at - now) > 30000 || (t.days.length && !t.days.includes(at.getDay()))) continue;
    const key = au.id + at.toISOString().slice(0, 16);
    if (ranAt.get(key)) continue; ranAt.set(key, 1);
    if (await conditionsOk(au, now)) run(au.id, `${-t.offset} Min vor ${t.event === "sunset" ? "Sonnenuntergang" : "Sonnenaufgang"}`).catch(() => {});
  }
}

// ---------- Sprache ----------
// Sätze werden in Wörter zerlegt, Füllwörter fallen weg, Endungen werden vereinfacht.
// So passen „Starte Videoabend im Schlafzimmer“, „Videoabend starten“, „Beenden des Videoabends“ zum Eintrag „Videoabend“ bzw. „Videoabend beenden“.
const norm = (t) => String(t || "").toLowerCase().replace(/ß/g, "ss").replace(/[^a-z0-9äöü ]+/g, " ").replace(/\s+/g, " ").trim();
const STOP = new Set(["bitte", "mal", "jetzt", "doch", "starte", "starten", "start", "mach", "mache", "machen", "aktiviere", "aktivieren", "los", "lass", "uns",
  "den", "die", "das", "der", "dem", "des", "ein", "eine", "einen", "und", "hey", "ok", "okay", "du", "ich", "wir", "will", "möchte", "moechte", "gerne", "gern"]);
const stem = (w) => w.replace(/(ens|en|es|s|e|n)$/, "") || w;
const toks = (t) => norm(t).split(" ").filter((w) => w && !STOP.has(w)).map(stem);
const key = (t) => [...new Set(toks(t))].sort().join(" ");
// Raum aus dem Satz holen („… im Schlafzimmer“, „… in der Küche“)
function splitRoom(text, rooms) {
  const n = norm(text);
  for (const r of [...rooms].sort((a, b) => b.length - a.length)) {
    const rn = norm(r); if (!rn) continue;
    const m = n.match(new RegExp(`(?:^|\\s)(?:im|in der|in dem|in|fürs|für das|für den|für die)?\\s*${rn.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}(?:\\s|$)`));
    if (m) return { rest: (n.slice(0, m.index) + " " + n.slice(m.index + m[0].length)).trim(), room: r };
  }
  return { rest: n, room: null };
}
const wordsOf = (x) => [x.name, ...(x.phrases || [])];
// Sucht die Automation zu einem gesprochenen Satz. hereRoom = Raum der Sprachbox / des Tablets.
function matchText(text, hereRoom = null) {
  const l = list().filter((x) => x.enabled);
  const rooms = [...new Set(l.map((x) => x.room).filter(Boolean))];
  const { rest, room } = splitRoom(text, rooms);
  const k = key(rest); if (!k) return null;
  const hits = l.filter((x) => wordsOf(x).some((w) => key(w) === k));
  if (!hits.length) return null;
  const want = room || hereRoom;
  if (want) { const inRoom = hits.filter((x) => norm(x.room) === norm(want)); if (inRoom.length) return inRoom[0]; if (room) return null; }
  if (hits.length === 1) return hits[0];
  const noRoom = hits.filter((x) => !x.room);
  return noRoom.length === 1 ? noRoom[0] : null;        // mehrdeutig → KI fragt nach dem Raum
}
const matchExact = matchText;
// Für die KI: unscharfe Suche nach Name/Sprachbefehl (+ Raum)
function findByName(name, room) {
  const exact = matchText(name + (room ? " im " + room : ""), room);
  if (exact) return exact;
  const n = key(name), r = norm(room);
  const l = list().filter((x) => x.enabled);
  const inRoom = (x) => !r || norm(x.room) === r || norm(x.room).includes(r);
  const like = (x) => wordsOf(x).some((w) => { const kw = key(w); return kw && n && (kw.includes(n) || n.includes(kw)); });
  return l.find((x) => like(x) && inRoom(x)) || l.find(like);
}

// ---------- Sprachboxen (Home Assistant Assist) ----------
// Home Control legt in Home Assistant eine Automation „Home Control – Sprachbefehle“ an. Sie hört auf alle Sprachbefehle
// und meldet Satz + Sprachbox an Home Control. Der Raum der Sprachbox entscheidet, welche Automation startet.
const HA_ID = "homecontrol_sprachbefehle";
const clip = (t) => String(t).replace(/[\[\](){}<>|^]/g, " ").replace(/\s+/g, " ").trim();
function haSentences() {
  const out = new Set();
  for (const x of list().filter((a) => a.enabled)) {
    const room = clip(x.room || "");
    for (const w0 of wordsOf(x)) {
      const w = clip(w0); if (!w) continue;
      const roomPart = room ? `[ (im|in der|in|fürs) ${room}]` : "";
      out.add(`[(starte|mach|aktiviere) ][(den|die|das) ]${w}[ starten]${roomPart}`);
      if (room) out.add(`[(starte|mach) ][(im|in der|in) ]${room} [(den|die|das) ]${w}[ starten]`);
    }
  }
  return [...out].slice(0, 400);
}
let syncTimer = null, lastSync = "";
function syncHA(now = false) {
  clearTimeout(syncTimer);
  syncTimer = setTimeout(async () => {
    if (!ha.configured()) return;
    const sentences = haSentences();
    const cfg = {
      alias: "Home Control – Sprachbefehle",
      description: "Wird von Home Control automatisch gepflegt (Menü Automationen). Bitte nicht hier ändern.",
      mode: "parallel",
      triggers: [{ trigger: "conversation", command: sentences }],
      conditions: [],
      actions: [
        { event: "homecontrol_voice", event_data: { sentence: "{{ trigger.sentence }}", device_id: "{{ trigger.device_id }}" } },
        { set_conversation_response: "Okay." },
      ],
    };
    const sig = JSON.stringify(sentences);
    if (sig === lastSync) return;
    try {
      if (!sentences.length) await ha.request("/config/automation/config/" + HA_ID, { method: "DELETE" }).catch(() => {});
      else await ha.request("/config/automation/config/" + HA_ID, { method: "POST", body: cfg });
      lastSync = sig;
      log(`[AUTOMATION] Sprachbefehle in Home Assistant aktualisiert (${sentences.length} Satzmuster)`);
    } catch (e) { log("[AUTOMATION] Sprachbefehle konnten nicht in Home Assistant eingetragen werden: " + e.message); }
  }, now ? 0 : 3000);
}
async function onVoice(data) {
  const sentence = String(data?.sentence || ""), dev = String(data?.device_id || "");
  let room = null;
  if (/^[a-f0-9]{8,40}$/.test(dev)) { try { room = (await ha.template(`{{ area_name('${dev}') or '' }}`)).trim() || null; } catch {} }
  const au = matchText(sentence, room);
  if (!au) { log(`[AUTOMATION] Sprachbox${room ? " (" + room + ")" : ""}: „${sentence}“ passt zu keiner Automation`); return; }
  if (!(await conditionsOk(au))) { log(`[AUTOMATION] „${au.name}“: Bedingung nicht erfüllt`); return; }
  await run(au.id, `Sprachbox${room ? " " + room : ""}: „${sentence}“`);
}

function upsert(item) {
  const c = clean(item), l = list(), i = l.findIndex((x) => x.id === c.id);
  if (i >= 0) l[i] = { ...l[i], ...c }; else l.push({ ...c, created: new Date().toISOString() });
  save(l); syncHA();
  return c;
}
function remove(id) { save(list().filter((x) => x.id !== id)); syncHA(); }

let timer = null;
function start() {
  clearInterval(timer);
  timer = setInterval(() => { tick().catch(() => {}); sunTick().catch(() => {}); }, 20000);
  ha.onEvent(onEvent);
  ha.onEvent((ev) => { if (ev.event_type === "homecontrol_voice") onVoice(ev.data).catch((e) => log("[AUTOMATION] " + e.message)); });
  setTimeout(() => syncHA(true), 15000);
}

module.exports = { list, upsert, remove, run, clean, findByName, matchExact, matchText, haSentences, key, tick, serviceFor, start };
