// Home Control – © 2026 Niko.T (github.com/niko-apps) · MIT-Lizenz
// Klimaanlagen (climate.*) für die Klima-Karte: Zustand lesen und steuern.
"use strict";
const ha = require("./ha"), daikin = require("./daikin");
const { readJSON, writeJSON, log } = require("./core");

const MODE_DE = { off: "Aus", cool: "Kühlen", heat: "Heizen", auto: "Automatik", heat_cool: "Heizen/Kühlen", dry: "Entfeuchten", fan_only: "Lüften" };
const ID_RE = /^climate\.[a-z0-9_]+$/;

function num(v) { if (v == null || v === "") return null; const n = Number(v); return Number.isFinite(n) ? n : null; }

// ---------- Ausschalten nach … (läuft im Server, auch ohne offene Seite; übersteht einen Neustart) ----------
const TFILE = "climate_timer.json";
let timers = null;
const tm = () => (timers ||= readJSON(TFILE, {}) || {});
function setTimer(id, min) {
  const m = Math.max(0, Math.min(720, Math.round(Number(min) || 0)));
  if (m) tm()[id] = { at: Date.now() + m * 60_000, min: m }; else delete tm()[id];
  writeJSON(TFILE, tm()); return tm()[id] || null;
}
async function tick(now = Date.now()) {
  for (const [id, t] of Object.entries(tm())) {
    if (now < t.at) continue;
    if (now - t.at > 3 * 3600_000) { delete tm()[id]; writeJSON(TFILE, tm()); continue; }   // Server war lange aus: nicht nachträglich schalten
    try { await ha.callService("climate", "turn_off", { entity_id: id }); delete tm()[id]; writeJSON(TFILE, tm()); log(`[KLIMA] ${id} nach ${t.min} Minuten ausgeschaltet`); }
    catch (e) { log(`[KLIMA] Ausschalt-Timer ${id}: ${e.message}`); }   // beim nächsten Takt noch einmal
  }
}

// ---------- Zusatz-Schalter derselben Anlage: Luftreiniger (Streamer/Ionisator), Außentemperatur ----------
const AIR = /stream|ioni[sz]|purif|luftrein|air_?clean|plasma/i, OUT = /outdoor|outside|aussen|außen/i;
let dev = { at: 0, of: new Map(), aus: new Set() };
async function deviceOf() {   // Gerät → seine Einträge (aus dem Verzeichnis von Home Assistant)
  if (Date.now() - dev.at < 600_000) return dev.of;
  try { const r = await ha.wsCall("config/entity_registry/list_for_display"), alle = r.entities || []; dev = { at: Date.now(), of: new Map(alle.filter((e) => e.di).map((e) => [e.ei, e.di])), aus: new Set(alle.filter((e) => e.hb || (r.entity_categories || {})[e.ec] === "diagnostic").map((e) => e.ei)) }; }
  catch { dev.at = Date.now() - 540_000; }
  return dev.of;
}
// Gehört dieser Eintrag zur Klimaanlage? Zuerst über das Gerät, sonst über den gleichen Namensanfang
function belongs(of, climateId, id) { const a = of.get(climateId), b = of.get(id); if (a || b) return !!a && a === b; return id.split(".")[1].startsWith(climateId.split(".")[1]); }
const airOf = (states, of, id) => states.find((s) => s.entity_id.startsWith("switch.") && AIR.test(s.entity_id + " " + (s.attributes?.friendly_name || "")) && belongs(of, id, s.entity_id)) || null;

// Sonderfunktionen anderer Hersteller: Was Home Assistant zum selben Gerät als Schalter, Auswahl oder Zahl anbietet, kommt automatisch dazu.
const FUNKTION = [[/child|kinder|lock/i, "Kindersicherung", "lock"], [/outdoor.*(quiet|silen)|(quiet|silen).*outdoor|aussen.*leise/i, "Außengerät leise", "moon"], [/econo|\beco\b|energy.?sav|spar/i, "Sparen", "blatt"], [/powerful|turbo|boost|jet/i, "Turbo", "turbo"], [/quiet|silen|leise|mute/i, "Leise", "moon"], [/sleep|schlaf|good.?night/i, "Schlafen", "moon"],
  [/beep|buzz|sound|ton\b|piep/i, "Piepton", "bell"], [/display|\bled\b|panel.?light|anzeige|\blight\b/i, "Anzeige am Gerät", "sun"], [/self.?clean|clean|x.?fan|blow|dry.?coil|reinig/i, "Selbstreinigung", "drop"], [/uv|steril|health/i, "Keimschutz", "shield"], [/fresh.?air|frischluft|ventilat/i, "Frischluft", "prop"], [/frost|anti.?freez|8.?(deg|heat|°)/i, "Frostschutz", "snow"], [/presence|human|motion|sensing|follow|comfort|komfort/i, "Folgt Personen", "people"], [/window|fenster/i, "Fenster-Erkennung", "door"], [/humidif|befeucht/i, "Befeuchter", "drop"], [/vane|flap|swing|lamell|air.?direction/i, "Lamellen", "hoch"], [/fan/i, "Lüfterstufe", "prop"], [/timer/i, "Timer", "clock"], [/zeitplan|schedule/i, "Zeitplan", "clock"]];
// Was Anlage und Funktion gemeinsam vorne stehen haben, gehört nicht zum Namen („Daikin Büro Raumtemperatur“, „Daikin Büro Zeitplan“ → „Zeitplan“)
function rest(name, anlage, trenn) { const a = String(name).trim().split(trenn), b = String(anlage).trim().split(trenn); let i = 0; while (i < a.length && i < b.length && a[i].toLowerCase() === b[i].toLowerCase()) i++; return a.slice(i).join(" "); }
function funktionen(states, of, id, luft) {
  const s0 = states.find((s) => s.entity_id === id), n0 = String(s0?.attributes?.friendly_name || "").trim(), da = new Set(), out = [];
  for (const s of states) {
    const dom = s.entity_id.split(".")[0], a = s.attributes || {}; if (!["switch", "select", "number"].includes(dom) || s.entity_id === luft || dev.aus.has(s.entity_id) || ["unavailable", "unknown"].includes(s.state) || !belongs(of, id, s.entity_id)) continue;
    const voll = String(a.friendly_name || s.entity_id), roh = rest(voll, n0, /[\s:·]+/).replace(/^[\s-]+/, ""); if (!roh) continue;   // heißt genau wie die Anlage: das ist ihr Hauptschalter
    const f = FUNKTION.find(([r]) => r.test(roh + " " + rest(s.entity_id.split(".")[1], id.split(".")[1], "_"))), name = f && !da.has(f[1]) ? f[1] : roh; da.add(name);
    const e = { id: s.entity_id, art: dom, name, eigen: name === roh, icon: f?.[2] || "spark" };
    if (dom === "switch") e.on = s.state === "on";
    else if (dom === "select") { e.value = s.state; e.options = (a.options || []).map(String).slice(0, 20); if (e.options.length < 2) continue;
      if (name === "Zeitplan" && e.options.every((o) => /^(off|\d)$/i.test(o))) e.labels = e.options.map((o) => /^off$/i.test(o) ? "Aus" : "Plan " + (+o + 1)); }   // Daikin zählt seine Pläne ab 0
    else { e.value = num(s.state); e.min = num(a.min) ?? 0; e.max = num(a.max) ?? 100; e.step = num(a.step) || 1; e.unit = String(a.unit_of_measurement || ""); if (e.value == null || e.max <= e.min) continue; }
    out.push(e); if (out.length >= 16) break;
  }
  return out;
}

// Alle Klimaanlagen mit Raum und Raumtemperatur (Fallback: Temperatursensor im selben Bereich).
async function list() {
  const [states, areas, of] = await Promise.all([ha.states(), ha.areas().catch(() => []), deviceOf()]);
  const byId = new Map(states.map((s) => [s.entity_id, s]));
  const areaOf = new Map();
  for (const a of areas) for (const id of a.entities) areaOf.set(id, a);
  return Promise.all(states.filter((s) => ID_RE.test(s.entity_id)).map(async (s) => {
    const a = s.attributes || {}, area = areaOf.get(s.entity_id), direkt = await daikin.fuer(of.get(s.entity_id), a.fan_modes).catch(() => null);
    let room = num(a.current_temperature);
    if (room == null && area) {
      const t = area.entities.map((id) => byId.get(id)).find((x) => x && x.entity_id.startsWith("sensor.") && x.attributes?.device_class === "temperature" && num(x.state) != null);
      if (t) room = num(t.state);
    }
    const air = airOf(states, of, s.entity_id), out = states.find((x) => x.entity_id.startsWith("sensor.") && x.attributes?.device_class === "temperature" && OUT.test(x.entity_id + " " + (x.attributes.friendly_name || "")) && belongs(of, s.entity_id, x.entity_id) && num(x.state) != null);
    const t = tm()[s.entity_id];
    return {
      id: s.entity_id, name: require("./house").find(s.entity_id)?.name || a.friendly_name || s.entity_id, area: area?.name || "", image: require("./house").find(s.entity_id)?.image || null,
      state: s.state, on: !["off", "unavailable", "unknown"].includes(s.state), available: !["unavailable", "unknown"].includes(s.state),
      mode: s.state, modeText: MODE_DE[s.state] || s.state, action: a.hvac_action || null,
      modes: (a.hvac_modes || []).map((m) => ({ id: m, name: MODE_DE[m] || m })),
      fan: direkt?.fan || a.fan_mode || null, fanModes: direkt?.fanModes || a.fan_modes || [],
      swing: a.swing_mode || null, swingModes: a.swing_modes || [], swingH: a.swing_horizontal_mode || null, swingHModes: a.swing_horizontal_modes || [], preset: a.preset_mode || null, presetModes: a.preset_modes || [],
      target: num(a.temperature), low: num(a.target_temp_low), high: num(a.target_temp_high), room, humidity: num(a.current_humidity),
      hum: num(a.humidity), humMin: num(a.min_humidity) ?? 30, humMax: num(a.max_humidity) ?? 99, extras: funktionen(states, of, s.entity_id, air?.entity_id), outside: out ? num(out.state) : null,
      air: air ? air.entity_id : null, airOn: air?.state === "on", timer: t && t.at > Date.now() ? t.at : null, timerMin: t && t.at > Date.now() ? t.min : 0,
      min: num(a.min_temp) ?? 16, max: num(a.max_temp) ?? 30, step: num(a.target_temp_step) ?? (a.unit_of_measurement === "°F" ? 1 : 0.5),
    };
  }));
}

// Steuern: power (an/aus), temp (Zieltemperatur), mode (Betriebsart), fan (Lüfterstufe), swing (Lamellen hoch/runter), swingH (links/rechts),
// low/high (Automatik mit Bereich), humidity (Ziel-Luftfeuchte), extra ({ id, value }: Schalter, Auswahl oder Zahl desselben Geräts), preset (z. B. Eco, Powerful), air (Luftreiniger an/aus), timer (Minuten bis zum Ausschalten, 0 = nie).
async function control(id, action, value) {
  if (!ID_RE.test(id)) throw new Error("Keine Klimaanlage: " + id);
  const s = await ha.state(id);
  const a = s.attributes || {};
  if (action === "power") {
    const on = value === undefined ? s.state === "off" : !!value;
    if (!on) { if (tm()[id]) setTimer(id, 0); return ha.callService("climate", "turn_off", { entity_id: id }); }
    try { return await ha.callService("climate", "turn_on", { entity_id: id }); } catch {
      const m = (a.hvac_modes || []).find((x) => x !== "off") || "cool";
      return ha.callService("climate", "set_hvac_mode", { entity_id: id, hvac_mode: m });
    }
  }
  if (action === "temp") {
    const t = num(value);
    if (t == null) throw new Error("Ungültige Temperatur");
    const min = num(a.min_temp) ?? 16, max = num(a.max_temp) ?? 30;
    return ha.callService("climate", "set_temperature", { entity_id: id, temperature: Math.min(max, Math.max(min, t)) });
  }
  if (action === "low" || action === "high") {   // Automatik mit Bereich: nicht kälter als … und nicht wärmer als …
    const t = num(value), min = num(a.min_temp) ?? 7, max = num(a.max_temp) ?? 35, luft = num(a.target_temp_step) || 0.5; if (t == null) throw new Error("Ungültige Temperatur");
    let low = num(a.target_temp_low) ?? min, high = num(a.target_temp_high) ?? max; if (action === "low") { low = Math.min(max - luft, Math.max(min, t)); high = Math.max(high, low + luft); } else { high = Math.max(min + luft, Math.min(max, t)); low = Math.min(low, high - luft); }
    return ha.callService("climate", "set_temperature", { entity_id: id, target_temp_low: low, target_temp_high: high });
  }
  if (action === "humidity") {
    const h = num(value); if (h == null || num(a.humidity) == null) throw new Error("Luftfeuchte lässt sich hier nicht einstellen");
    return ha.callService("climate", "set_humidity", { entity_id: id, humidity: Math.round(Math.min(num(a.max_humidity) ?? 99, Math.max(num(a.min_humidity) ?? 30, h))) });
  }
  if (action === "extra") {   // Sonderfunktion: nur, was wirklich zu dieser Anlage gehört
    const states = await ha.states(), of = await deviceOf(), e = funktionen(states, of, id, airOf(states, of, id)?.entity_id).find((x) => x.id === value?.id), v = value?.value; if (!e) throw new Error("Diese Funktion gehört nicht zu der Anlage");
    if (e.art === "switch") return ha.callService("switch", v ? "turn_on" : "turn_off", { entity_id: e.id });
    if (e.art === "select") { if (!e.options.includes(v)) throw new Error("Auswahl nicht möglich: " + v); return ha.callService("select", "select_option", { entity_id: e.id, option: v }); }
    const n = num(v); if (n == null) throw new Error("Ungültiger Wert"); return ha.callService("number", "set_value", { entity_id: e.id, value: Math.min(e.max, Math.max(e.min, n)) });
  }
  if (action === "mode") {
    if (!(a.hvac_modes || []).includes(value)) throw new Error("Betriebsart nicht möglich: " + value);
    return ha.callService("climate", "set_hvac_mode", { entity_id: id, hvac_mode: value });
  }
  if (action === "fan") {
    const kennt = (a.fan_modes || []).includes(value), direkt = await daikin.fuer((await deviceOf()).get(id), a.fan_modes).catch(() => null);
    if (direkt?.fanModes.includes(value)) {   // Daikin im Heimnetz: sofort und ohne Cloud; „Flüster“ geht nur so
      try { return await daikin.stelle(direkt.mac, value); } catch (e) { log(`[KLIMA] ${id} direkt: ${e.message}`); if (!kennt) throw new Error("Die Klimaanlage ist im Heimnetz gerade nicht erreichbar"); }
    }
    if (!kennt) throw new Error("Lüfterstufe nicht möglich: " + value);
    return ha.callService("climate", "set_fan_mode", { entity_id: id, fan_mode: value });
  }
  if (action === "swing") {
    if (!(a.swing_modes || []).includes(value)) throw new Error("Lamellen-Stellung nicht möglich: " + value);
    return ha.callService("climate", "set_swing_mode", { entity_id: id, swing_mode: value });
  }
  if (action === "swingH") {
    if (!(a.swing_horizontal_modes || []).includes(value)) throw new Error("Lamellen-Stellung nicht möglich: " + value);
    return ha.callService("climate", "set_swing_horizontal_mode", { entity_id: id, swing_horizontal_mode: value });
  }
  if (action === "air") {
    const sw = airOf(await ha.states(), await deviceOf(), id); if (!sw) throw new Error("Diese Klimaanlage hat keinen Luftreiniger.");
    return ha.callService("switch", value ? "turn_on" : "turn_off", { entity_id: sw.entity_id });
  }
  if (action === "timer") return setTimer(id, value);
  if (action === "preset") {
    if (!(a.preset_modes || []).includes(value)) throw new Error("Sonderfunktion nicht möglich: " + value);
    return ha.callService("climate", "set_preset_mode", { entity_id: id, preset_mode: value });
  }
  throw new Error("Unbekannte Aktion");
}

module.exports = { list, control, MODE_DE, setTimer, tick };
