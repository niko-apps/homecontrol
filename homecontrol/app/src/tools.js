// Home Control – © 2026 Niko.T (github.com/niko-apps) · MIT-Lizenz
// Werkzeuge, die die KI in Chat und Telefonat benutzen darf. Jede Aktion läuft durch die Rechte der Person.
"use strict";
const ha = require("./ha");
const house = require("./house");
const { log, settings } = require("./core");

// Erlaubte Zusatzwerte beim Schalten (z. B. Helligkeit) – nichts anderes wird durchgereicht.
const EXTRA_KEYS = new Set(["brightness_pct", "color_temp_kelvin", "rgb_color", "temperature", "hvac_mode",
  "position", "volume_level", "percentage", "option", "value", "preset_mode", "fan_mode", "source", "media_content_id", "media_content_type"]);

const T = (name, description, properties = {}, required = []) => ({ name, description, properties, required });
const S = (description) => ({ type: "string", description });
const N = (description) => ({ type: "number", description });
const B = (description) => ({ type: "boolean", description });

const ALL = [
  T("get_state", "Liest den aktuellen Zustand eines freigegebenen Geräts.", { entity_id: S("z. B. light.kueche") }, ["entity_id"]),
  T("control", "Schaltet ein Gerät sofort (turn_on, turn_off, toggle, set_temperature, open_cover, close_cover, set_cover_position, volume_set, set_fan_mode, …). "
    + "Zusatzwerte nur wenn nötig.",
    { entity_id: S("Gerät"), service: S("Befehl"), brightness_pct: N("Helligkeit 0–100"), color_temp_kelvin: N("Farbtemperatur"),
      temperature: N("Soll-Temperatur"), hvac_mode: S("heat, cool, auto, off"), position: N("Rollladen-Position 0–100"),
      volume_level: N("Lautstärke 0–1"), percentage: N("Ventilator 0–100"), fan_mode: S("Lüfterstufe der Klimaanlage (Befehl set_fan_mode): auto, 1 bis 5 oder quiet = flüsterleise, auch „Nachtmodus“ oder „ganz leise“ genannt"), option: S("Auswahl") }, ["entity_id", "service"]),
  T("house_status", "Überblick über das Haus: was ist an, offen, unverschlossen, wer ist zu Hause, Alarmanlage."),
  T("who_is_home", "Wer ist zu Hause, wer unterwegs, und in welchen Räumen gerade Bewegung/Anwesenheit erkannt wird."),
  T("explain", "Erklärt, warum ein Gerät so ist, wie es ist: wer oder was es zuletzt geschaltet hat (Person, Automation, App).",
    { entity_id: S("Gerät") }, ["entity_id"]),
  T("schedule_task", "Plant eine Aufgabe. Genau EINE Bedingung angeben: delay_seconds, at, sensor (+ below/above/state) oder near_home_km. "
    + "Aktion: control (Gerät schalten), notify (Mitteilung) oder call (Anruf). Türschlösser und Alarmanlage sind in Aufgaben verboten.",
    { action: S("control, notify oder call"), entity_id: S("bei control: Gerät"), service: S("bei control: Befehl"),
      text: S("bei notify/call: was gesagt werden soll"),
      delay_seconds: N("in so vielen Sekunden"), at: S("Uhrzeit HH:MM"),
      sensor: S("Sensor/Gerät für die Bedingung"), below: N("Wert unter"), above: N("Wert über"), state: S("Zustand, z. B. off"),
      near_home_km: N("wenn die Person näher als so viele km am Haus ist"),
      repeat: S("daily oder weekdays (sonst leer)"), label: S("kurze Beschreibung") }, ["action"]),
  T("run_automation", "Startet eine eigene Automation aus „Home Automation“ (z. B. „Videoabend“, „Guten Morgen“, „Kinoabend im Schlafzimmer“). Jede Automation hat einen Namen und eigene Sprachbefehle. Ohne Namen: Liste der Automationen.",
    { name: S("Name der Automation"), room: S("Raum (optional, wenn es den Namen mehrfach gibt)") }),
  T("list_tasks", "Zeigt offene Aufgaben."),
  T("cancel_task", "Löscht eine Aufgabe.", { id: S("Aufgaben-ID") }, ["id"]),
  T("camera_snapshot", "Holt ein aktuelles Bild einer Kamera und beschreibt, was darauf zu sehen ist (z. B. wer vor der Tür steht).",
    { entity_id: S("camera.…"), question: S("worauf achten (optional)") }, ["entity_id"]),
  T("announce", "Spricht eine Durchsage über einen Lautsprecher im Haus.", { text: S("Text"), media_player: S("Lautsprecher (optional)") }, ["text"]),
  T("guard", "Home Guard (Alarm): Status abfragen oder scharf schalten (arm_away, arm_night, arm_vacation). Unscharf schalten nur in der App mit Face ID.",
    { mode: S("status, arm_away, arm_night oder arm_vacation") }, ["mode"]),
];
ALL.push(
  T("weather", "Aktuelles Wetter und Vorhersage der nächsten Tage (Temperatur, Regen, Wind, Sonnenauf-/-untergang)."),
  T("light_mode", "Setzt eine Lichtstimmung für einen Raum oder das ganze Haus: hell, gemuetlich, lesen, nacht oder aus.",
    { mode: S("hell, gemuetlich, lesen, nacht oder aus"), room: S("Raumname (leer = ganzes Haus)") }, ["mode"]),
  T("calendar_read", "Liest Termine aus den Kalendern, die die Person sehen darf. Liefert auch die Kalender-Namen und die IDs zum Löschen.",
    { from: S("Datum JJJJ-MM-TT (leer = heute)"), to: S("Datum JJJJ-MM-TT (leer = 7 Tage weiter)"), search: S("nur Termine mit diesem Wort") }),
  T("calendar_add", "Trägt einen Termin ein.",
    { title: S("Titel"), start: S("JJJJ-MM-TTTHH:MM, ganztägig nur JJJJ-MM-TT"), end: S("wie start (leer = 1 Stunde), ganztägig: letzter Tag"), calendar: S("Name des Kalenders (leer = passender)"),
      place: S("Ort"), note: S("Notiz"), repeat: S("daily, weekly, monthly oder yearly"), remind_minutes: N("so viele Minuten vorher erinnern (nur wenn gewünscht)") }, ["title", "start"]),
  T("calendar_delete", "Löscht einen Termin. Vorher mit calendar_read suchen und die Person fragen, ob es der richtige ist.",
    { id: S("Termin-ID"), all: B("bei einer Serie alle Termine löschen") }, ["id"]),
);
const HANGUP = T("auflegen", "Beendet das Telefonat. Aufrufen, sobald sich die Person verabschiedet hat oder nichts mehr braucht – nachdem du dich kurz verabschiedet hast.");

function schema(t) {
  const s = { type: "object", properties: t.properties };
  if (t.required.length) s.required = t.required;
  return s;
}

// Lazy, damit keine Kreis-Abhängigkeiten entstehen.
const tasks = () => require("./tasks");
const guard = () => require("./guard");
const ai = () => require("./ai");

const SKIP_STATES = new Set(["off", "unavailable", "unknown", "standby", "idle", "closed", "locked", "not_home", "paused"]);

const STATE_DE = { on: "an", off: "aus", open: "offen", closed: "zu", playing: "spielt", paused: "pausiert", idle: "bereit",
  unlocked: "offen", locked: "zu", jammed: "klemmt", unlocking: "schließt auf", locking: "schließt ab", heat: "heizt", cool: "kühlt", auto: "automatisch" };
const de = (state) => STATE_DE[state] || state;

async function houseStatus(personId) {
  const map = house.all().filter((e) => house.canSee(personId, e.id));
  const byId = new Map((await ha.states()).map((s) => [s.entity_id, s]));
  const technical = await ha.technicalIds();
  const on = [], open = [], doors = [], unlocked = [], climate = [], unavailable = [], OPENING = new Set(["door", "window", "garage_door", "opening", "garage", "gate"]);
  for (const e of map) {
    const s = byId.get(e.id);
    if (!s || technical.has(e.id)) continue;
    const name = (e.name !== e.id && e.name) || s.attributes?.friendly_name || e.id, isOpening = OPENING.has(s.attributes?.device_class);
    if (s.state === "unavailable") { unavailable.push(name); continue; }
    if (e.domain === "lock") { if (s.state !== "locked") unlocked.push(`${name} (${de(s.state)})`); continue; }
    if (e.domain === "cover") { if (s.state === "open") { open.push(name); if (isOpening) doors.push(name); } continue; }
    if (e.domain === "binary_sensor") { if (s.state === "on" && isOpening) { open.push(name); doors.push(name); } continue; }
    if (e.domain === "climate") { climate.push(`${name}: ${s.attributes.current_temperature ?? "?"} °C → ${s.attributes.temperature ?? "-"} (${de(s.state)})`); continue; }
    if (["light", "switch", "fan", "media_player"].includes(e.domain) && !SKIP_STATES.has(s.state)) on.push(`${name} (${de(s.state)})`);
  }
  const where = (p) => p.home ? "zu Hause" : p.state === "not_home" ? "unterwegs" : ["unknown", "unavailable"].includes(p.state) ? "unbekannt" : p.state;
  const persons = (await ha.persons()).map((p) => `${p.name}: ${where(p)}`);
  return { an: on, offen: open, fenster_tueren_offen: doors, nicht_verschlossen: unlocked, klima: climate, nicht_erreichbar: unavailable.slice(0, 15),
    personen: persons, alarm: guard().statusText() };
}

async function whoIsHome() {
  const persons = await ha.persons();
  const rooms = [];
  try {
    const areas = await ha.areas();
    const byId = new Map((await ha.states()).map((s) => [s.entity_id, s]));
    for (const a of areas) {
      const hit = a.entities.filter((id) => {
        const s = byId.get(id);
        if (!s || s.state !== "on" || !id.startsWith("binary_sensor.")) return false;
        return ["occupancy", "presence", "motion"].includes(s.attributes.device_class);
      });
      if (hit.length) rooms.push(a.name);
    }
  } catch { /* Räume sind optional */ }
  return {
    personen: persons.map((p) => ({ name: p.name, zuhause: ["unknown", "unavailable"].includes(p.state) ? "unbekannt (kein Standort)" : p.home,
      ort: p.home ? "zu Hause" : p.state === "not_home" ? "unterwegs" : ["unknown", "unavailable"].includes(p.state) ? "unbekannt" : p.state, seit: p.lastChanged })),
    raeume_mit_anwesenheit: rooms,
    jemand_zuhause: persons.some((p) => p.home) || rooms.length > 0,
  };
}

async function explain(personId, id) {
  if (!house.canSee(personId, id)) throw new Error("Unbekanntes Gerät: " + id);
  const s = await ha.state(id);
  const entries = (await ha.logbook(id, 48)).slice(-6).map((e) => ({
    wann: e.when, was: e.message || e.state, durch: e.context_user_id ? "eine Person (App/Dashboard)" : (e.context_event_type || e.context_domain || ""),
    ausloeser: e.context_name || e.context_entity_id_name || e.context_entity_id || null,
  }));
  return { geraet: house.find(id)?.name || id, zustand: s.state, seit: s.last_changed, letzte_aenderungen: entries };
}

// Termine lesen, eintragen, löschen – mit den Rechten der fragenden Person
async function calendarTool(name, args, personId) {
  const K = require("./calendar"), I = require("./ical"), date = (s) => String(s || "").trim().slice(0, 10), plus = (d, n) => { const t = I.dayOf(d); if (t == null) throw new Error("Datum bitte als JJJJ-MM-TT"); return I.dateStr(t + n * I.DAY); };
  if (name === "calendar_read") {
    const today = I.dateStr(I.toLocal(I.houseZone(), Date.now())), from = date(args.from) || today, v = K.view({ from, to: date(args.to) || plus(from, 7), who: personId });
    if (!v.calendars.length) return { error: "Es ist kein Kalender eingerichtet oder für diese Person freigegeben." };
    const names = new Map(v.calendars.map((c) => [c.id, c.name])), q = String(args.search || "").toLowerCase().trim(), hit = v.events.filter((e) => !q || `${e.title} ${e.place} ${e.note}`.toLowerCase().includes(q));
    return { kalender: v.calendars.map((c) => c.name + (c.canEdit ? "" : " (nur lesen)")), termine: hit.slice(0, 60).map((e) => ({ id: e.id, titel: e.title, ...(e.allDay ? { tag: e.start, ...(plus(e.start, 1) !== e.end ? { bis: plus(e.end, -1) } : {}) } : { von: e.start.slice(0, 16), bis: e.end.slice(0, 16) }),
      ...(e.place ? { ort: e.place } : {}), ...(e.repeatText ? { wiederholung: e.repeatText } : {}), ...(e.age ? { wird: e.age } : {}), kalender: names.get(e.cal) })), ...(hit.length > 60 ? { hinweis: `${hit.length} Treffer, nur die ersten 60 – Zeitraum verkleinern.` } : {}) };
  }
  if (name === "calendar_delete") return K.deleteEvent({ id: String(args.id || ""), scope: args.all === true ? "all" : "one" }, personId);
  const open = K.load().calendars.filter((c) => K.edits(c, personId)), want = String(args.calendar || "").toLowerCase().trim();
  if (!open.length) throw new Error("Diese Person darf in keinem Kalender etwas eintragen.");
  const cal = want ? open.find((c) => c.name.toLowerCase() === want) || open.find((c) => c.name.toLowerCase().includes(want)) : open.find((c) => c.owner && c.owner === personId) || open.find((c) => K.typeOf(c) === "local" && !c.birthdays) || open.find((c) => !c.birthdays) || open[0];
  if (!cal) throw new Error(`Keinen Kalender „${args.calendar}“ gefunden. Möglich: ${open.map((c) => c.name).join(", ")}`);
  const start = String(args.start || "").trim(), allDay = /^\d{4}-\d{2}-\d{2}$/.test(start), min = Number(args.remind_minutes);
  const r = await K.saveEvent({ cal: cal.id, title: args.title, start, end: args.end ? (allDay ? plus(date(args.end), 1) : String(args.end)) : undefined, allDay, place: args.place, note: args.note, repeat: args.repeat ? { freq: String(args.repeat) } : null,
    ...(args.remind_minutes != null && Number.isFinite(min) && !allDay ? { remind: [{ how: "notify", min }] } : {}) }, personId);
  return { ok: true, id: r.event?.id, kalender: cal.name, start: r.event?.start, ende: r.event?.end };
}

// Führt ein Werkzeug aus. ctx = {personId, channel: "chat"|"voice", images: []}
async function run(name, args = {}, ctx = {}) {
  const r = await runInner(name, args, ctx);
  if (Array.isArray(ctx.toolLog)) ctx.toolLog.push({ name, args: { ...args }, ok: !r?.error });   // fürs Gedächtnis (brain.js)
  return r;
}
async function runInner(name, args = {}, ctx = {}) {
  const personId = ctx.personId || null;
  try {
    switch (name) {
      case "get_state": {
        if (!house.canSee(personId, args.entity_id)) throw new Error("Unbekanntes Gerät: " + args.entity_id);
        const s = await ha.state(args.entity_id);
        const a = s.attributes || {};
        const keep = {};
        for (const k of ["friendly_name", "brightness", "current_temperature", "temperature", "hvac_action", "current_position",
          "unit_of_measurement", "media_title", "volume_level", "battery_level", "device_class"]) if (a[k] !== undefined) keep[k] = a[k];
        return { state: s.state, attributes: keep, last_changed: s.last_changed };
      }
      case "control": {
        const id = String(args.entity_id || ""), service = String(args.service || "");
        const domain = house.checkControl(personId, id, service, { faceId: false });
        const data = { entity_id: id };
        for (const [k, v] of Object.entries(args)) if (EXTRA_KEYS.has(k) && v !== null && v !== "") data[k] = v;
        const l = await require("./homeview").limited(personId, id, service, data);
        // „Flüster“ bei der Klimaanlage: läuft bei Daikin direkt im Heimnetz, bei anderen unter dem Namen des Herstellers
        const { IST_LEISE, LEISE } = require("./daikin");
        if (domain === "climate" && l.service === "set_fan_mode") { const w = String(l.data.fan_mode || ""), leise = IST_LEISE.test(w); await require("./climate").control(id, "fan", ((await ha.state(id)).attributes?.fan_modes || []).find((f) => leise ? IST_LEISE.test(f) : f.toLowerCase() === w.toLowerCase()) || (leise ? LEISE : w)); }
        else await ha.callService(domain, l.service, l.data);
        log(`[STEUERN] ${id} → ${service}${ctx.personName ? " (" + ctx.personName + ")" : ""}`);
        return { ok: true };
      }
      case "house_status": return await houseStatus(personId);
      case "run_automation": {
        const A = require("./automations");
        if (!args.name) return { automations: A.list().filter((x) => x.enabled).map((x) => ({ name: x.name, room: x.room, sprachbefehle: x.phrases || [] })) };
        const au = A.findByName(args.name, args.room);
        if (!au) return { error: `Keine Automation „${args.name}“ gefunden.` };
        if (!house.rightsOf(personId).admin && !house.rightsOf(personId).automations) {
          // Ausführen darf jeder, der alle Geräte darin schalten darf
          for (const a of au.actions) if (!house.canControl(personId, a.entity)) return { error: `Keine Berechtigung für ${a.entity}` };
        }
        const r = await A.run(au.id, "Sprache" + (ctx.personName ? " (" + ctx.personName + ")" : ""));
        return { ok: r.ok, name: au.name, room: au.room, errors: r.errors };
      }
      case "who_is_home": return await whoIsHome();
      case "explain": return await explain(personId, String(args.entity_id || ""));
      case "schedule_task": {
        const a = args;
        const action = { type: a.action, entity_id: a.entity_id, service: a.service, text: a.text };
        const when = a.delay_seconds ? { delay_seconds: a.delay_seconds } : a.at ? { at: a.at }
          : a.sensor ? { entity_id: a.sensor, below: a.below, above: a.above, state: a.state }
          : a.near_home_km ? { near_home_km: a.near_home_km } : {};
        for (const k of Object.keys(when)) if (when[k] === undefined || when[k] === null || when[k] === "") delete when[k];
        return await tasks().create({ action, when, repeat: a.repeat, label: a.label }, ctx);
      }
      case "list_tasks": return { tasks: tasks().listFor(personId) };
      case "cancel_task": return tasks().cancel(String(args.id || ""), personId);
      case "camera_snapshot": {
        const id = String(args.entity_id || "");
        if (!id.startsWith("camera.") || !house.canSee(personId, id)) throw new Error("Kamera nicht freigegeben: " + id);
        const img = await ha.cameraImage(id);
        if (ctx.images) ctx.images.push({ entity: id, type: img.type, data: img.data.toString("base64") });
        const text = await ai().describeImage(img, args.question || "Beschreibe kurz, was auf dem Kamerabild zu sehen ist, besonders Personen, Fahrzeuge und Pakete.");
        return { beschreibung: text };
      }
      case "announce": return await require("./tts").announce(String(args.text || ""), args.media_player, personId);
      case "guard": {
        const mode = String(args.mode || "status");
        if (mode === "status") return { status: guard().statusText() };
        if (mode === "arm_away" || mode === "arm_night" || mode === "arm_vacation") return guard().arm(mode.slice(4), ctx.personName || "KI");
        throw new Error("Unscharf schalten geht nur in der App mit Face ID.");
      }
      case "calendar_read": case "calendar_add": case "calendar_delete": return await calendarTool(name, args, personId);
      case "weather": return await require("./extras").weather();
      case "light_mode": return await require("./extras").setMode(personId, String(args.mode || ""), String(args.room || ""));
      default: return { error: "Unbekanntes Werkzeug: " + name };
    }
  } catch (e) {
    return { error: e.message };
  }
}

function systemPrompt(ctx = {}) {
  const s = settings();
  const who = (ctx.personName ? `Du sprichst mit ${ctx.personName}. ` : "")
    + (ctx.room ? `Die Person steht im Raum „${ctx.room}“: sagt sie keinen Raum („mach den Fernseher an“, „Videoabend starten“), ist dieser Raum gemeint. ` : "");
  const now = new Date().toLocaleString("de-DE", { weekday: "long", day: "numeric", month: "long", year: "numeric", hour: "2-digit", minute: "2-digit" });
  return `Du bist ${s.assistantName}, ein knapper, freundlicher Smart-Home-Assistent. Antworte in der Sprache der Person (Standard Deutsch). ${who}Jetzt ist ${now}.\n`
    + "Nutze nur Geräte aus dieser Liste (entity_id | Name | Raum):\n" + house.forPrompt(ctx.personId) + "\n"
    + "Regeln: Schalte nur, was die Person will. Türschlösser und Alarmanlage nie per Sprache/Chat öffnen oder unscharf schalten – dafür ist die App mit Face ID da. "
    + "Für Fragen wie „Warum ist X an?“ benutze explain. Für „Ruf mich an, wenn …“ / „Sag Bescheid, wenn …“ / „Mach um … aus“ benutze schedule_task. "
    + "Für Termine, Geburtstage und „Was steht an?“ benutze die calendar-Werkzeuge.";
}

module.exports = { ALL, HANGUP, schema, run, systemPrompt, houseStatus, whoIsHome };
