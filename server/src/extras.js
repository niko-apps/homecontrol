// Home Control – © 2026 Niko.T (github.com/niko-apps) · MIT-Lizenz
// Wetter-Karte und Licht-Übersicht (Räume, Stimmungen, Statistik).
"use strict";
const { settings, readJSON, writeJSON, log } = require("./core");
const ha = require("./ha");
const house = require("./house");
const lampe = require("./lampe");

// ---------- Wetter ----------
const CONDITIONS = {
  "clear-night": ["🌙", "Klar"], cloudy: ["☁️", "Bewölkt"], exceptional: ["⚠️", "Unwetter"], fog: ["🌫️", "Nebel"], hail: ["🌨️", "Hagel"],
  lightning: ["🌩️", "Gewitter"], "lightning-rainy": ["⛈️", "Gewitter mit Regen"], partlycloudy: ["⛅", "Teils bewölkt"], pouring: ["🌧️", "Starkregen"],
  rainy: ["🌦️", "Regen"], snowy: ["❄️", "Schnee"], "snowy-rainy": ["🌨️", "Schneeregen"], sunny: ["☀️", "Sonnig"], windy: ["💨", "Windig"], "windy-variant": ["💨", "Windig"],
};
let forecastCache = { at: 0, id: "", list: [] };

// Quelle: Open-Meteo am Standort des Hauses (dieselbe wie die Wetter-Seite). Nur wenn das nicht geht oder in den
// Einstellungen bewusst ein Wetter-Gerät gewählt ist, kommt es aus Home Assistant.
async function weather() {
  if (!settings().weatherEntity) {
    const b = await require("./wx").brief().catch(() => null);
    if (b) {
      const at = (d, t) => (d && t ? new Date(d + "T" + t).toISOString() : null), D = b.days[0] || {};
      return { available: true, source: "open-meteo", condition: b.condition, icon: (CONDITIONS[b.condition] || ["🌡️"])[0], text: b.text, temperature: b.t, unit: "°C", humidity: b.hu, feels: b.feel,
        wind: b.ws, windUnit: "km/h", sunrise: at(D.date, D.rise), sunset: at(D.date, D.set),
        forecast: b.days.slice(0, 5).map((d) => ({ date: d.date, icon: (CONDITIONS[d.condition] || ["🌡️"])[0], text: d.text, high: d.hi, low: d.lo, rain: d.rp })) };
    }
  }
  const states = await ha.states();
  const wanted = settings().weatherEntity;
  const s = states.find((x) => x.entity_id === wanted) || states.find((x) => x.entity_id.startsWith("weather."));
  if (!s) return { available: false };
  const a = s.attributes || {};
  const [icon, text] = CONDITIONS[s.state] || ["🌡️", s.state];
  // Vorhersage höchstens alle 30 Minuten holen (Dienst mit Antwort).
  if (forecastCache.id !== s.entity_id || Date.now() - forecastCache.at > 30 * 60_000) {
    try {
      const r = await ha.callService("weather", "get_forecasts", { entity_id: s.entity_id, type: "daily" }, true);
      const list = r?.service_response?.[s.entity_id]?.forecast || r?.[s.entity_id]?.forecast || [];
      forecastCache = { at: Date.now(), id: s.entity_id, list };
    } catch { forecastCache = { at: Date.now(), id: s.entity_id, list: [] }; }
  }
  const sun = states.find((x) => x.entity_id === "sun.sun");
  return {
    available: true, condition: s.state, icon, text,
    temperature: a.temperature ?? null, unit: a.temperature_unit || "°C", humidity: a.humidity ?? null,
    wind: a.wind_speed ?? null, windUnit: a.wind_speed_unit || "km/h",
    sunrise: sun?.attributes?.next_rising || null, sunset: sun?.attributes?.next_setting || null,
    forecast: forecastCache.list.slice(0, 5).map((f) => ({
      date: f.datetime, icon: (CONDITIONS[f.condition] || ["🌡️"])[0], text: (CONDITIONS[f.condition] || [, f.condition])[1],
      high: f.temperature ?? null, low: f.templow ?? null, rain: f.precipitation_probability ?? null,
    })),
  };
}

// ---------- Licht ----------
// Stimmungen wie im Video: ein Tipp setzt alle Lichter eines Raums (oder des Hauses).
const MODES = {
  hell: { name: "Hell", icon: "☀️", data: { brightness_pct: 100, color_temp_kelvin: 4500 } },
  gemuetlich: { name: "Gemütlich", icon: "🛋️", data: { brightness_pct: 45, color_temp_kelvin: 2700 } },
  lesen: { name: "Lesen", icon: "📖", data: { brightness_pct: 80, color_temp_kelvin: 4000 } },
  nacht: { name: "Nachtlicht", icon: "🌙", data: { brightness_pct: 8, color_temp_kelvin: 2200 } },
  aus: { name: "Aus", icon: "⭘", data: null },
};

async function areaMap() {
  const m = new Map();
  try { for (const a of await ha.areas()) for (const id of a.entities) m.set(id, a.name); } catch { /* optional */ }
  return m;
}

// „An seit“ pro Licht merken, um eine einfache Tages-Statistik (Brenndauer) zu führen.
const STATS = "light_stats.json";
function stats() { const s = readJSON(STATS, { day: "", minutes: {} }); const today = new Date().toISOString().slice(0, 10); return s.day === today ? s : { day: today, minutes: {} }; }
let lastTick = Date.now();
async function statsTick() {
  const now = Date.now(), mins = (now - lastTick) / 60000; lastTick = now;
  try {
    const s = stats();
    for (const st of await ha.states()) if (st.state === "on" && (st.entity_id.startsWith("light.") || lampe.ist(st.entity_id, st.attributes?.friendly_name))) s.minutes[st.entity_id] = (s.minutes[st.entity_id] || 0) + mins;
    writeJSON(STATS, s);
  } catch { /* HA gerade weg */ }
}

async function lights(personId) {
  const [states, areas, technical] = await Promise.all([ha.states(), areaMap(), ha.technicalIds()]);
  const byId = new Map(states.map((s) => [s.entity_id, s]));
  const st = stats();
  const list = house.all().filter((e) => (e.domain === "light" || lampe.ist(e.id, e.name)) && house.canSee(personId, e.id) && !technical.has(e.id)).map((e) => {
    const s = byId.get(e.id), a = s?.attributes || {};
    return {
      id: e.id, name: e.name || a.friendly_name || e.id, room: e.area || areas.get(e.id) || "Ohne Raum", image: e.image || null,
      on: s?.state === "on", available: s && s.state !== "unavailable",
      brightness: a.brightness != null ? Math.round(a.brightness / 2.55) : null,
      dimmable: (a.supported_color_modes || []).some((m) => m !== "onoff"),
      color: a.rgb_color ? `rgb(${a.rgb_color.join(",")})` : null,
      since: s?.last_changed || null, minutesToday: Math.round(st.minutes[e.id] || 0),
      canControl: house.canControl(personId, e.id),
    };
  });
  const rooms = new Map();
  for (const l of list) { if (!rooms.has(l.room)) rooms.set(l.room, []); rooms.get(l.room).push(l); }
  return {
    modes: Object.entries(MODES).map(([id, m]) => ({ id, name: m.name, icon: m.icon })),
    total: list.length, on: list.filter((l) => l.on).length,
    minutesToday: Math.round(list.reduce((n, l) => n + l.minutesToday, 0)),
    rooms: [...rooms.entries()].sort((a, b) => a[0].localeCompare(b[0], "de")).map(([name, ls]) => ({ name, on: ls.filter((l) => l.on).length, lights: ls })),
  };
}

// Stimmung für einen Raum (room) oder alle Lichter (room leer) setzen.
async function setMode(personId, mode, room = "") {
  const m = MODES[mode];
  if (!m) throw new Error("Unbekannte Stimmung");
  const v = await lights(personId);
  const ids = v.rooms.filter((r) => !room || r.name === room).flatMap((r) => r.lights).filter((l) => l.canControl && l.available).map((l) => l.id);
  if (!ids.length) throw new Error("Keine Lichter, die du schalten darfst.");
  const dimmable = new Set(v.rooms.flatMap((r) => r.lights).filter((l) => l.dimmable).map((l) => l.id));
  // Lampen an einem Schaltmodul kennen nur an und aus: bei gedämpften Stimmungen bleiben sie, wie sie sind
  const modul = ids.filter((id) => !id.startsWith("light.")); for (const id of modul) ids.splice(ids.indexOf(id), 1);
  for (const id of modul) if (!m.data || m.data.brightness_pct >= 70) await ha.callService(id.split(".")[0], m.data ? "turn_on" : "turn_off", { entity_id: id });
  if (!m.data) { if (ids.length) await ha.callService("light", "turn_off", { entity_id: ids }); }
  else {
    const dim = ids.filter((id) => dimmable.has(id)), plain = ids.filter((id) => !dimmable.has(id));
    if (dim.length) await ha.callService("light", "turn_on", { entity_id: dim, ...m.data }).catch(() => ha.callService("light", "turn_on", { entity_id: dim, brightness_pct: m.data.brightness_pct }));
    if (plain.length) await ha.callService("light", "turn_on", { entity_id: plain });
  }
  log(`[LICHT] Stimmung „${m.name}“${room ? " in " + room : " im ganzen Haus"} (${ids.length + modul.length} Lichter)`);
  return { ok: true, count: ids.length + modul.length };
}

async function setBrightness(personId, id, pct) {
  house.checkControl(personId, id, "turn_on");
  const p = Math.max(0, Math.min(100, Math.round(Number(pct))));
  if (!id.startsWith("light.")) await ha.callService(id.split(".")[0], p ? "turn_on" : "turn_off", { entity_id: id });
  else if (p === 0) await ha.callService("light", "turn_off", { entity_id: id });
  else await ha.callService("light", "turn_on", { entity_id: id, brightness_pct: p });
  return { ok: true };
}

// Raum-Szenen der Raumansicht: wirken auf die übergebenen Geräte eines Raums (Lichter; „Alles aus“ auch Medien und Schalter).
const SCENES = {
  kino: { name: "Kino", light: { brightness_pct: 10, color_temp_kelvin: 2200 } },
  gemuetlich: { name: "Gemütlich", light: { brightness_pct: 45, color_temp_kelvin: 2700 } },
  hell: { name: "Hell", light: { brightness_pct: 100, color_temp_kelvin: 4500 } },
  aus: { name: "Alles aus", light: null },
};
async function roomScene(personId, scene, ids) {
  const sc = SCENES[scene];
  if (!sc) throw new Error("Unbekannte Szene");
  const list = [...new Set((Array.isArray(ids) ? ids : []).map(String))].slice(0, 80);
  const states = new Map((await ha.states()).map((x) => [x.entity_id, x]));
  const ok = (id, service) => { try { house.checkControl(personId, id, service); return true; } catch { return false; } };
  const lights = list.filter((id) => id.startsWith("light.") && ok(id, "turn_on"));
  let n = 0;
  if (!sc.light) {
    if (lights.length) { await ha.callService("light", "turn_off", { entity_id: lights }); n += lights.length; }
    for (const id of list) {
      const d = id.split(".")[0];
      if (d === "media_player" && states.get(id)?.state === "playing" && ok(id, "media_pause")) { await ha.callService("media_player", "media_pause", { entity_id: id }).catch(() => {}); n++; }
      if (lampe.ist(id, house.find(id)?.name || states.get(id)?.attributes?.friendly_name) && ok(id, "turn_off")) { await ha.callService(d, "turn_off", { entity_id: id }).catch(() => {}); n++; }
    }
  } else if (lights.length) {
    const dim = lights.filter((id) => (states.get(id)?.attributes?.supported_color_modes || []).some((m) => m !== "onoff"));
    const plain = lights.filter((id) => !dim.includes(id));
    const warm = dim.filter((id) => (states.get(id)?.attributes?.supported_color_modes || []).some((m) => /color_temp|hs|xy|rgb/.test(m)));
    const bright = dim.filter((id) => !warm.includes(id));
    if (warm.length) await ha.callService("light", "turn_on", { entity_id: warm, ...sc.light }).catch(() => ha.callService("light", "turn_on", { entity_id: warm, brightness_pct: sc.light.brightness_pct }));
    if (bright.length) await ha.callService("light", "turn_on", { entity_id: bright, brightness_pct: sc.light.brightness_pct });
    if (plain.length) await ha.callService("light", "turn_on", { entity_id: plain });
    n += lights.length;
  }
  if (!n) throw new Error("Keine Geräte, die du schalten darfst.");
  log(`[SZENE] „${sc.name}“ (${n} Geräte)`);
  return { ok: true, count: n };
}

// ---------- Eigene Szenen pro Raum (Raumansicht) ----------
// room_scenes.json: { raumId: [ { id, name, icon, entities: { entity_id: { state, brightness, color_temp_kelvin, rgb_color, position } } } ] }
const SCN_ID = /^[a-z0-9_-]{1,40}$/, ENT_ID = /^(light|switch|cover|fan|input_boolean)\.[a-z0-9_]+$/;
const loadScenes = () => readJSON("room_scenes.json", {});
function roomScenes(roomId) { return loadScenes()[String(roomId)] || []; }
function cleanScene(sc) {
  const name = String(sc?.name || "").trim().slice(0, 30);
  if (!name) throw new Error("Bitte einen Namen für die Szene eingeben.");
  const icon = [...String(sc?.icon || "✨")].slice(0, 2).join("");
  const ents = {};
  for (const [id, v] of Object.entries(sc?.entities || {}).slice(0, 60)) {
    if (!ENT_ID.test(id) || !v || typeof v !== "object") continue;
    const dom = id.split(".")[0], o = {};
    if (dom === "cover") { const pos = Math.round(Number(v.position)); if (!(pos >= 0 && pos <= 100)) continue; o.position = pos; }
    else {
      o.state = v.state === "on" ? "on" : "off";
      if (dom === "light" && o.state === "on") {
        const b = Math.round(Number(v.brightness)); if (b >= 1 && b <= 100) o.brightness = b;
        const k = Math.round(Number(v.color_temp_kelvin)); if (k >= 1500 && k <= 9000) o.color_temp_kelvin = k;
        if (Array.isArray(v.rgb_color) && v.rgb_color.length === 3 && v.rgb_color.every((c) => c >= 0 && c <= 255)) o.rgb_color = v.rgb_color.map(Math.round);
      }
    }
    ents[id] = o;
  }
  if (!Object.keys(ents).length) throw new Error("Die Szene braucht mindestens ein Gerät.");
  return { name, icon, entities: ents };
}
function saveRoomScene(roomId, sc) {
  roomId = String(roomId || ""); if (!SCN_ID.test(roomId)) throw new Error("Ungültiger Raum");
  const all = loadScenes(), list = all[roomId] || [], clean = cleanScene(sc);
  const id = SCN_ID.test(String(sc?.id || "")) && list.some((x) => x.id === sc.id) ? sc.id : "s" + Date.now().toString(36);
  const i = list.findIndex((x) => x.id === id);
  if (i >= 0) list[i] = { id, ...clean }; else { if (list.length >= 24) throw new Error("Höchstens 24 eigene Szenen pro Raum"); list.push({ id, ...clean }); }
  all[roomId] = list; writeJSON("room_scenes.json", all);
  return list;
}
function deleteRoomScene(roomId, id) {
  const all = loadScenes(); all[String(roomId)] = (all[String(roomId)] || []).filter((x) => x.id !== id);
  writeJSON("room_scenes.json", all); return all[String(roomId)];
}
async function runRoomScene(personId, roomId, id) {
  const sc = roomScenes(roomId).find((x) => x.id === id);
  if (!sc) throw new Error("Szene nicht gefunden");
  const ok = (eid, service) => { try { house.checkControl(personId, eid, service); return true; } catch { return false; } };
  let n = 0;
  for (const [eid, v] of Object.entries(sc.entities)) {
    const dom = eid.split(".")[0];
    try {
      if (dom === "cover") { if (ok(eid, "set_cover_position")) { await ha.callService("cover", "set_cover_position", { entity_id: eid, position: v.position }); n++; } continue; }
      const svc = v.state === "on" ? "turn_on" : "turn_off";
      if (!ok(eid, svc)) continue;
      const data = { entity_id: eid };
      if (dom === "light" && svc === "turn_on") { if (v.brightness) data.brightness_pct = v.brightness; if (v.rgb_color) data.rgb_color = v.rgb_color; else if (v.color_temp_kelvin) data.color_temp_kelvin = v.color_temp_kelvin; }
      await ha.callService(dom, svc, data).catch(() => ha.callService(dom, svc, { entity_id: eid }));
      n++;
    } catch { /* ein Gerät klappt nicht – die anderen weiter */ }
  }
  if (!n) throw new Error("Keine Geräte, die du schalten darfst.");
  log(`[SZENE] „${sc.name}“ (${n} Geräte)`);
  return { ok: true, count: n };
}

function start() { setInterval(statsTick, 60_000); }

module.exports = { weather, lights, setMode, setBrightness, roomScene, roomScenes, saveRoomScene, deleteRoomScene, runRoomScene, MODES, SCENES, start };
