// Home Control – © 2026 Niko.T (github.com/niko-apps) · MIT-Lizenz
// Klang: Wiedergabe-Qualität (Music Assistant, gilt für alle Sonos-Boxen) und Klangfarbe je Box
// (Bass, Höhen, Balance, Loudness, Überblenden … – das, was die Sonos-Integration in Home Assistant anbietet).
"use strict";
const ha = require("./ha");
const { settings, IS_ADDON, randomId } = require("./core");

const ID = /^media_player\.[a-z0-9_]+$/;

// ---------- Qualität (Music Assistant) ----------
// Music Assistant verlangt für Einstellungen einen eigenen Schlüssel (Token), den Niko in Music Assistant erstellt.
const QUALITIES = ["lossless_uncompressed", "lossless_compressed", "compressed"];

function maBase() {
  const s = settings();
  if (s.maUrl) return String(s.maUrl).replace(/\/+$/, "");
  if (IS_ADDON) return "http://172.30.32.1:8095";   // Music Assistant läuft im Host-Netz, vom Add-on aus über das interne Gateway
  try { return "http://" + new URL(s.haUrl).hostname + ":8095"; } catch { return "http://homeassistant.local:8095"; }
}

async function maApi(command, args = {}, timeoutMs = 8000) {
  const token = settings().maToken;
  if (!token) { const e = new Error("Für die Qualität braucht Home Control einmal einen Schlüssel aus Music Assistant."); e.code = "notoken"; throw e; }
  let r;
  try {
    r = await fetch(maBase() + "/api", {
      method: "POST", signal: AbortSignal.timeout(timeoutMs),
      headers: { "content-type": "application/json", authorization: "Bearer " + token },
      body: JSON.stringify({ command, args, message_id: randomId() }),
    });
  } catch (e) { throw Object.assign(new Error("Music Assistant ist gerade nicht erreichbar."), { code: e?.name === "TimeoutError" ? "timeout" : "offline" }); }
  const j = await r.json().catch(() => null);
  if (r.status === 401) { const e = new Error("Music Assistant lehnt den Schlüssel ab – bitte in Music Assistant einen neuen erstellen."); e.code = "badtoken"; throw e; }
  if (!r.ok || (j && j.error_code)) throw new Error("Music Assistant: " + (j?.details || "Fehler " + r.status));
  return j;
}

let sonosCache = { at: 0, ids: [] };
async function sonosPlayers() {
  if (Date.now() - sonosCache.at < 300000 && sonosCache.ids.length) return sonosCache.ids;
  const all = await maApi("players/all");
  const ids = (Array.isArray(all) ? all : []).filter((p) => p.provider === "sonos" && p.type !== "group").map((p) => p.player_id);
  sonosCache = { at: Date.now(), ids };
  return ids;
}

async function quality() {
  if (!settings().maToken) return { tokenSet: false, value: null };
  try {
    const ids = await sonosPlayers();
    const vals = new Set();
    for (const id of ids) { const c = await maApi("config/players/get", { player_id: id }); vals.add(c?.values?.playback_quality?.value ?? c?.values?.playback_quality?.default_value); }
    const list = [...vals].filter(Boolean);
    return { tokenSet: true, value: list.length === 1 ? list[0] : null, mixed: list.length > 1, boxes: ids.length };
  } catch (e) { return { tokenSet: true, value: null, error: e.message, badToken: e.code === "badtoken" }; }
}

async function setQuality(q) {
  if (!QUALITIES.includes(q)) throw new Error("Unbekannte Qualität");
  const ids = await sonosPlayers();
  for (const id of ids) await maApi("config/players/save", { player_id: id, values: { playback_quality: q } });
  return { ok: true, boxes: ids.length };
}

// ---------- Klangfarbe je Box (Sonos-Regler aus Home Assistant) ----------
// Entitäts-Namen hängen von der Sprache ab, mit der die Box eingerichtet wurde (z. B. „treble“ oder „hohen“).
const KINDS = [
  ["bass", /_bass$/],
  ["treble", /_(treble|hohen|hoehen)$/],
  ["balance", /_balance$/],
  ["loudness", /_loudness$/],
  ["crossfade", /_(crossfade|uberblenden|ueberblenden)$/],
  ["night", /_(night_sound|nachtmodus|night_mode)$/],
  ["speech", /_(speech_enhancement|dialog_mode|sprachverbesserung)$/],
  ["sub", /_(subwoofer_enabled|sub_enabled|subwoofer)$/],
  ["subGain", /_(sub_gain|subwoofer_gain|subwoofer_pegel)$/],
  ["surround", /_(surround_enabled|surround)$/],
  ["surroundLevel", /_(surround_level|surround_pegel)$/],
  ["musicSurround", /_(music_surround_level|musik_surround_pegel)$/],
];
const kindOf = (id) => (KINDS.find(([, re]) => re.test(id)) || [])[0] || null;

// Zur gewählten Box (auch Music-Assistant-Eintrag) die echte Sonos-Box finden
async function nativeOf(entity) {
  const m = await require("./music").ma();
  return m.native?.[entity] || entity;
}

const CTRL_TPL = (e) => `{% set ns = namespace(l=[]) %}{% set d = device_id('${e}') %}{% if d %}{% for x in device_entities(d) if x.startswith('number.') or x.startswith('switch.') %}`
  + `{% set ns.l = ns.l + [[x, states(x), state_attr(x,'min'), state_attr(x,'max'), state_attr(x,'step')]] %}{% endfor %}{% endif %}{{ ns.l | tojson }}`;

async function controlsOf(entity) {
  const native = await nativeOf(entity);
  if (!ID.test(native)) return { native, controls: [] };
  let rows = [];
  try { rows = JSON.parse(await ha.template(CTRL_TPL(native))); } catch { rows = []; }
  const controls = [];
  for (const [id, st, min, max, step] of rows) {
    const kind = kindOf(id); if (!kind || controls.some((c) => c.kind === kind)) continue;
    if (st === "unavailable" || st === "unknown") continue;
    if (id.startsWith("number.")) controls.push({ kind, id, type: "range", value: Number(st), min: Number(min ?? -10), max: Number(max ?? 10), step: Number(step || 1) });
    else controls.push({ kind, id, type: "switch", value: st === "on" });
  }
  return { native, controls };
}

async function view(entity) {
  if (!ID.test(entity)) throw new Error("Unbekannter Lautsprecher");
  const [{ native, controls }, q] = await Promise.all([controlsOf(entity), quality()]);
  return { entity, native, controls, quality: q, calibration: require("./music").calibration(entity) };
}

async function setControl(entity, kind, value, all = false) {
  if (!ID.test(entity)) throw new Error("Unbekannter Lautsprecher");
  if (!KINDS.some(([k]) => k === kind)) throw new Error("Unbekannter Regler");
  // „Auf alle Boxen“: dieselbe Einstellung an jeder Sonos-Box, die diesen Regler hat
  let targets = [entity];
  if (all) { const m = await require("./music").ma(); targets = m.sonos?.length ? m.sonos : [entity]; }
  let n = 0;
  for (const t of targets) {
    const c = (await controlsOf(t)).controls.find((x) => x.kind === kind); if (!c) continue;
    if (c.type === "range") {
      const v = Math.max(c.min, Math.min(c.max, Math.round(Number(value))));
      if (!Number.isFinite(v)) throw new Error("Ungültiger Wert");
      await ha.callService("number", "set_value", { entity_id: c.id, value: v });
    } else await ha.callService("switch", value ? "turn_on" : "turn_off", { entity_id: c.id });
    n++;
  }
  return { ok: true, boxes: n };
}

module.exports = { view, quality, setQuality, setControl, QUALITIES, kindOf, maApi, maBase };
