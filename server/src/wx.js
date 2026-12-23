// Home Control – © 2026 Niko.T (github.com/niko-apps) · MIT-Lizenz
// Wetter für die Raumansicht: 16 Tage + Stunden von Open-Meteo (kostenlos, ohne Schlüssel).
// Zuhause = Standort aus Home Assistant (zone.home); dazu eigene Lieblingsorte (wx_places.json).
// Hinweis: Dafür gehen die Koordinaten der Orte an open-meteo.com.
"use strict";
const { readJSON, writeJSON, log, settings } = require("./core");
const ha = require("./ha");

const FILE = "wx_places.json";
const cache = new Map();             // "lat,lon" → { at, data }
const every = () => Math.max(1, Math.min(1440, Math.round(Number(settings().weatherMinutes) || 15)));   // Einstellungen → Wetter
// Weitere Orte höchstens alle 10 Minuten (der freie Dienst erlaubt 10.000 Abfragen am Tag)
const ttl = (zuhause) => (zuhause ? every() : Math.max(10, every())) * 60_000 - 5000;

// Unsere Wetterbilder: 0 sonnig · 1 heiter · 2 leicht bewölkt · 3 bedeckt · 4 Schauer · 5 leichter Regen · 6 Schnee · 7 starker Regen · 8 Gewitter · 9 windig · 10 Nebel
const TEXT = ["Sonnig", "Heiter", "Leicht bewölkt", "Bedeckt", "Schauer", "Leichter Regen", "Schnee", "Starker Regen", "Gewitter", "Windig", "Nebel"];
function code(wmo, wind) {
  let c;
  if (wmo === 0) c = 0; else if (wmo === 1) c = 1; else if (wmo === 2) c = 2; else if (wmo === 3) c = 3;
  else if (wmo === 45 || wmo === 48) c = 10;
  else if (wmo >= 51 && wmo <= 57) c = 5; else if (wmo === 61 || wmo === 63 || wmo === 66) c = 5;
  else if (wmo === 65 || wmo === 67 || wmo === 82) c = 7;
  else if ((wmo >= 71 && wmo <= 77) || wmo === 85 || wmo === 86) c = 6;
  else if (wmo === 80 || wmo === 81) c = 4;
  else if (wmo >= 95) c = 8; else c = 3;
  if (c <= 3 && wind >= 40) c = 9;
  return c;
}

const places = () => readJSON(FILE, []);
function addPlace(p) {
  const name = String(p.name || "").trim().slice(0, 60), lat = Number(p.lat), lon = Number(p.lon);
  if (!name || !Number.isFinite(lat) || !Number.isFinite(lon) || Math.abs(lat) > 90 || Math.abs(lon) > 180) throw new Error("Ort unvollständig");
  const list = places();
  if (list.some((x) => Math.abs(x.lat - lat) < .01 && Math.abs(x.lon - lon) < .01)) throw new Error(name + " ist schon gespeichert");
  if (list.length >= 20) throw new Error("Höchstens 20 Lieblingsorte");
  list.push({ id: "p" + require("crypto").randomBytes(5).toString("hex"), name, region: String(p.region || "").slice(0, 80), lat: +lat.toFixed(3), lon: +lon.toFixed(3) });
  writeJSON(FILE, list);
  return list;
}
function removePlace(id) { const list = places().filter((x) => x.id !== id); writeJSON(FILE, list); return list; }

// Reihenfolge der Lieblingsorte (Kennungen in der neuen Folge; fehlende bleiben hinten)
function orderPlaces(ids) {
  const f = Array.isArray(ids) ? ids.map(String) : [], nr = (p) => { const i = f.indexOf(p.id); return i < 0 ? 999 : i; };
  const list = places().sort((a, b) => nr(a) - nr(b)); writeJSON(FILE, list); return list;
}

// „Köln“, „Köln, Deutschland“ und „Griechenland, Thessaloniki“ finden alle ihren Ort
async function search(q) {
  q = String(q || "").trim().slice(0, 80);
  if (q.length < 2) return [];
  const direkt = await suche(q); if (direkt.length) return direkt;
  const teile = q.split(/,/.test(q) ? /\s*,\s*/ : /\s+/).filter((t) => t.length > 1).slice(0, 4); if (teile.length < 2) return [];
  for (const t of teile) {
    const rest = teile.filter((x) => x !== t).map((x) => x.toLowerCase());
    const da = (await suche(t, 20)).filter((x) => rest.every((y) => (x.name + " " + x.region).toLowerCase().includes(y))); if (da.length) return da.slice(0, 6);
  }
  return [];
}
async function suche(q, n = 6) {
  const r = await fetch(`https://geocoding-api.open-meteo.com/v1/search?count=${n}&language=de&format=json&name=${encodeURIComponent(q)}`, { signal: AbortSignal.timeout(8000) });
  if (!r.ok) throw new Error("Ortssuche nicht erreichbar");
  const j = await r.json();
  return (j.results || []).map((x) => ({ name: x.name, region: [x.admin1, x.country].filter(Boolean).join(", "), lat: x.latitude, lon: x.longitude }));
}

const HOURLY = "temperature_2m,apparent_temperature,dew_point_2m,relative_humidity_2m,surface_pressure,precipitation,precipitation_probability,cloud_cover,sunshine_duration,wind_speed_10m,wind_gusts_10m,wind_direction_10m,weather_code,is_day";
const DAILY = "weather_code,temperature_2m_max,temperature_2m_min,precipitation_sum,precipitation_probability_max,sunshine_duration,wind_speed_10m_max,wind_gusts_10m_max,wind_direction_10m_dominant,uv_index_max,sunrise,sunset,relative_humidity_2m_mean";
const CURRENT = "temperature_2m,apparent_temperature,relative_humidity_2m,precipitation,weather_code,cloud_cover,surface_pressure,wind_speed_10m,wind_gusts_10m,wind_direction_10m,is_day";
async function forecast(lat, lon, zuhause = true) {
  const key = `${lat.toFixed(3)},${lon.toFixed(3)}`, hit = cache.get(key);
  if (hit && Date.now() - hit.at < ttl(zuhause)) return hit.data;
  const url = `https://api.open-meteo.com/v1/forecast?latitude=${lat}&longitude=${lon}&current=${CURRENT}&hourly=${HOURLY}&daily=${DAILY}&timezone=auto&forecast_days=16&wind_speed_unit=kmh`;
  const r = await fetch(url, { signal: AbortSignal.timeout(12000) });
  if (!r.ok) { if (hit) return hit.data; throw new Error("Open-Meteo nicht erreichbar (" + r.status + ")"); }
  const j = await r.json(), H = j.hourly, D = j.daily;
  const hours = H.time.map((t, i) => {
    const ws = Math.round(H.wind_speed_10m[i]), c = code(H.weather_code[i], ws);
    return {
      t: Math.round(H.temperature_2m[i]), feel: Math.round(H.apparent_temperature[i]), dew: Math.round(H.dew_point_2m[i]), hu: Math.round(H.relative_humidity_2m[i]),
      p: Math.round(H.surface_pressure[i] * 10) / 10, rp: H.precipitation_probability[i] ?? null, mm: Math.round((H.precipitation[i] || 0) * 10) / 10,
      cl: Math.round(H.cloud_cover[i]), sm: Math.round((H.sunshine_duration[i] || 0) / 60), ws, g: Math.round(H.wind_gusts_10m[i]), dir: Math.round(H.wind_direction_10m[i]),
      c, night: H.is_day[i] === 0, time: t,
    };
  });
  const days = D.time.map((date, i) => {
    const wind = Math.round(D.wind_speed_10m_max[i]);
    return {
      date, c: code(D.weather_code[i], wind), lo: Math.round(D.temperature_2m_min[i]), hi: Math.round(D.temperature_2m_max[i]),
      rp: D.precipitation_probability_max[i] ?? null, mm: Math.round((D.precipitation_sum[i] || 0) * 10) / 10, sun: Math.round((D.sunshine_duration[i] || 0) / 360) / 10,
      wind, gust: Math.round(D.wind_gusts_10m_max[i]), dir: Math.round(D.wind_direction_10m_dominant[i]), uv: Math.round(D.uv_index_max[i] ?? 0),
      hum: Math.round(D.relative_humidity_2m_mean?.[i] ?? 0), rise: String(D.sunrise[i]).slice(11, 16), set: String(D.sunset[i]).slice(11, 16),
      hrs: hours.slice(i * 24, i * 24 + 24), leer: D.temperature_2m_max[i] == null || D.weather_code[i] == null,
    };
  }).filter((d) => d.hrs.length === 24 && !d.leer).map(({ leer, ...d }) => d);   // der letzte Tag kommt manchmal noch ohne Werte
  const C = j.current, w = C ? Math.round(C.wind_speed_10m) : 0;
  const now = C ? { t: Math.round(C.temperature_2m * 10) / 10, feel: Math.round(C.apparent_temperature), hu: Math.round(C.relative_humidity_2m), p: Math.round(C.surface_pressure), mm: Math.round((C.precipitation || 0) * 10) / 10,
    cl: Math.round(C.cloud_cover), ws: w, g: Math.round(C.wind_gusts_10m), dir: Math.round(C.wind_direction_10m), c: code(C.weather_code, w), night: C.is_day === 0, time: C.time } : null;
  const data = { tz: j.timezone, at: Date.now(), now, days };
  cache.set(key, { at: Date.now(), data });
  return data;
}

// ---------- Warnungen (Deutscher Wetterdienst, über den freien Dienst Bright Sky) und Pollen (Copernicus, über Open-Meteo) ----------
// Beides ohne Schlüssel. Es gehen nur die auf etwa 1 km gerundeten Koordinaten des Ortes hinaus.
const zusatz = new Map();
async function mitCache(key, ms, holen, leer) {
  const h = zusatz.get(key); if (h && Date.now() - h.at < ms) return h.v;
  try { const v = await holen(); zusatz.set(key, { at: Date.now(), v }); return v; }
  catch { zusatz.set(key, { at: Date.now() - ms + 120_000, v: h?.v ?? leer }); return h?.v ?? leer; }   // Störung: in 2 Minuten wieder versuchen
}
const STUFE = { minor: 1, moderate: 2, severe: 3, extreme: 4 };
const warnungen = (lat, lon) => mitCache(`w${lat.toFixed(2)},${lon.toFixed(2)}`, Math.min(10, every()) * 60_000, async () => {
  const r = await fetch(`https://api.brightsky.dev/alerts?lat=${lat.toFixed(2)}&lon=${lon.toFixed(2)}`, { signal: AbortSignal.timeout(8000) });
  if (r.status === 404) return [];                 // außerhalb von Deutschland gibt es keine Warnungen vom DWD
  if (!r.ok) throw new Error(String(r.status));
  return alerts(await r.json());
}, null);
function alerts(j, now = Date.now()) {
  return (j.alerts || []).filter((a) => !a.expires || Date.parse(a.expires) > now).map((a) => ({ level: STUFE[a.severity] || 1, title: String(a.headline_de || a.event_de || "Wetterwarnung").replace(/^Amtliche\s+/i, "").slice(0, 120), event: String(a.event_de || "").slice(0, 60),
    text: String(a.description_de || "").slice(0, 600), tip: String(a.instruction_de || "").slice(0, 600), titleEn: String(a.headline_en || a.event_en || "").replace(/^Official\s+/i, "").slice(0, 120), textEn: String(a.description_en || "").slice(0, 600), tipEn: String(a.instruction_en || "").slice(0, 600),
    from: a.onset || a.effective || null, to: a.expires || null })).sort((a, b) => b.level - a.level).slice(0, 8);
}
// Grenzen in Pollen je m³: ab hier schwach / mittel / stark
const POLLEN = [["alder_pollen", "Erle", [1, 11, 101]], ["birch_pollen", "Birke", [1, 11, 101]], ["grass_pollen", "Gräser", [1, 6, 31]], ["mugwort_pollen", "Beifuß", [1, 4, 16]], ["ragweed_pollen", "Ambrosia", [1, 6, 11]], ["olive_pollen", "Olive", [1, 21, 201]]];
const pollen = (lat, lon) => mitCache(`p${lat.toFixed(2)},${lon.toFixed(2)}`, 60 * 60_000, async () => {
  const r = await fetch(`https://air-quality-api.open-meteo.com/v1/air-quality?latitude=${lat.toFixed(2)}&longitude=${lon.toFixed(2)}&hourly=${POLLEN.map((p) => p[0]).join(",")},european_aqi&timezone=auto&forecast_days=4`, { signal: AbortSignal.timeout(8000) });
  if (!r.ok) throw new Error(String(r.status));
  return pollenDays((await r.json()).hourly);
}, {});
function pollenDays(H) {
  const out = {};
  (H?.time || []).forEach((t, i) => { const d = (out[t.slice(0, 10)] ||= { list: POLLEN.map(([, name]) => ({ name, level: 0, max: 0, ok: false })), aqi: null });
    POLLEN.forEach(([k, , g], n) => { const v = H[k]?.[i]; if (v == null) return; const p = d.list[n]; p.ok = true; if (v > p.max) { p.max = Math.round(v); p.level = v >= g[2] ? 3 : v >= g[1] ? 2 : v >= g[0] ? 1 : 0; } });
    const q = H.european_aqi?.[i]; if (q != null) d.aqi = Math.max(d.aqi ?? 0, Math.round(q)); });
  for (const d of Object.values(out)) d.list = d.list.filter((p) => p.ok).map(({ ok, ...p }) => p);
  return out;
}

async function home() {
  try {
    const z = await ha.state("zone.home");
    const lat = Number(z?.attributes?.latitude), lon = Number(z?.attributes?.longitude);
    if (Number.isFinite(lat) && Number.isFinite(lon)) return { id: "home", name: z.attributes.friendly_name && !/^home$/i.test(z.attributes.friendly_name) ? z.attributes.friendly_name : "Zuhause", home: true, lat, lon };
  } catch { /* HA gerade nicht erreichbar */ }
  return null;
}

// Kurzform für Karten, Handy-Apps und die KI – dieselbe Quelle wie die Wetter-Seite
const COND = ["sunny", "sunny", "partlycloudy", "cloudy", "rainy", "rainy", "snowy", "pouring", "lightning-rainy", "windy", "fog"];
async function brief() {
  const h = await home(); if (!h) return null;
  const f = await forecast(h.lat, h.lon); if (!f.now) return null;
  return { ...f.now, condition: f.now.night && f.now.c <= 1 ? "clear-night" : COND[f.now.c], text: f.now.night && f.now.c <= 1 ? "Klar" : TEXT[f.now.c],
    days: f.days.map((d) => ({ date: d.date, condition: COND[d.c], text: TEXT[d.c], hi: d.hi, lo: d.lo, rp: d.rp ?? 0, rise: d.rise, set: d.set })) };
}

async function mitZusatz(p) {
  const [f, w, po] = await Promise.all([forecast(p.lat, p.lon, !!p.home), warnungen(p.lat, p.lon), pollen(p.lat, p.lon)]);
  return { ...f, warn: w, days: f.days.map((d) => ({ ...d, pollen: po[d.date]?.list || null, aqi: po[d.date]?.aqi ?? null })) };
}
async function view() {
  const list = [await home(), ...places()].filter(Boolean);
  const out = await Promise.all(list.map(async (p) => {
    try { return { id: p.id, name: p.name, region: p.region || "", home: !!p.home, ...(await mitZusatz(p)) }; }
    catch (e) { log("[WETTER] " + p.name + ": " + e.message); return { id: p.id, name: p.name, region: p.region || "", home: !!p.home, error: e.message, days: [] }; }
  }));
  return { texts: TEXT, every: every(), hours: settings().weatherHours === "oben" ? "oben" : "tag", places: out };
}

module.exports = { brief, view, search, addPlace, removePlace, orderPlaces, places, code, TEXT, every, alerts, pollenDays };
