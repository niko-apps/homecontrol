// Home Control – © 2026 Niko.T (github.com/niko-apps) · MIT-Lizenz
// Daikin-Klimaanlagen direkt im Heimnetz. Grund: Die Stufe „Flüster“ (Mond mit Baum auf der Fernbedienung) kennt die Daikin-Cloud nicht,
// das WLAN-Modul der Anlage (z. B. BRP069A4x) schon. Home Assistant liefert nur die Geräte-Kennung (MAC), die Adresse findet Home Control selbst.
"use strict";
const http = require("http");
const ha = require("./ha");
const { readJSON, writeJSON, settings, log, IS_ADDON } = require("./core");

const FILE = "daikin.json", LEISE = "quiet", IST_LEISE = /silen|quiet|leise|flüster|fluester|whisper/i;
const STUFE = { A: "auto", B: LEISE, 3: "1", 4: "2", 5: "3", 6: "4", 7: "5" };   // so heißen die Stufen im Modul
const ALT = 20_000, FRISCH = 90_000, PAUSE = 15 * 60_000;
const kennung = (m) => String(m || "").replace(/[^0-9a-f]/gi, "").toUpperCase();
const PRIVAT = /^(10\.|192\.168\.|172\.(1[6-9]|2\d|3[01])\.)/;

// Antwort des Moduls: „ret=OK,pow=1,mode=4,…“
function hole(ip, pfad, ms = 3500) {
  return new Promise((ja, nein) => {
    const r = http.get(`http://${ip}/${pfad}`, { timeout: ms, agent: false }, (a) => {
      let t = ""; a.setEncoding("utf8");
      a.on("data", (d) => { t += d; if (t.length > 4096) r.destroy(new Error("Antwort zu lang")); });
      a.on("end", () => { const o = Object.fromEntries(t.trim().split(",").map((x) => { const i = x.indexOf("="); return [x.slice(0, i), x.slice(i + 1)]; })); o.ret === "OK" ? ja(o) : nein(new Error("Die Klimaanlage hat abgelehnt")); });
      a.on("error", nein);
    });
    const ende = setTimeout(() => r.destroy(new Error("Keine Antwort")), ms); r.on("close", () => clearTimeout(ende));
    r.on("timeout", () => r.destroy(new Error("Keine Antwort"))); r.on("error", nein);
  });
}

// ---------- Welche Geräte in Home Assistant sind Daikin-Anlagen? ----------
let reg = { at: 0, mac: new Map() };
async function kennungen() {
  if (Date.now() - reg.at < 600_000) return reg.mac;
  try {
    const l = await ha.wsCall("config/device_registry/list"), mac = new Map();
    for (const d of Array.isArray(l) ? l : []) { const m = /daikin/i.test(d.manufacturer || "") && (d.connections || []).find((c) => c[0] === "mac"); if (m && kennung(m[1]).length === 12) mac.set(d.id, kennung(m[1])); }
    reg = { at: Date.now(), mac };
  } catch { reg.at = Date.now() - 570_000; }
  return reg.mac;
}

// ---------- Adresse im Heimnetz finden (ein Rundruf kommt nicht bis ins Add-on, deshalb einzeln fragen) ----------
let orte = null, sucht = null, gesucht = 0, pause = PAUSE;
const ort = () => (orte ||= readJSON(FILE, {}) || {});
async function netze() {
  const n = new Set(), dazu = (ip) => { if (PRIVAT.test(ip || "")) n.add(ip.split(".").slice(0, 3).join(".")); };
  if (IS_ADDON) try {
    const r = await fetch("http://supervisor/network/info", { headers: { authorization: "Bearer " + process.env.SUPERVISOR_TOKEN } });
    for (const i of (await r.json()).data?.interfaces || []) if (i.enabled !== false) for (const a of i.ipv4?.address || []) dazu(String(a).split("/")[0]);
  } catch { /* dann über die eingetragene Adresse */ }
  try { dazu(new URL(require("./adressen").normal(settings().publicUrl) || "").hostname); } catch { /* keine Adresse eingetragen */ }
  return [...n].slice(0, 3);
}
// Sucht alle Anlagen auf einmal, deren Adresse fehlt oder nicht mehr antwortet. Bleibt eine verschwunden, werden die Abstände länger (bis 6 Stunden).
function suche(ziele = null) {
  const fehlt = new Set([...reg.mac.values()].filter((m) => !ort()[m] || von(m).fehler >= 3)); if (sucht || !fehlt.size || (!ziele && Date.now() - gesucht < pause)) return sucht;
  gesucht = Date.now();
  return (sucht = (async () => {
    const l = ziele || (await netze()).flatMap((n) => Array.from({ length: 254 }, (_, i) => `${n}.${i + 1}`)); let neu = 0;
    await Promise.all(Array.from({ length: 24 }, async () => {
      while (l.length && fehlt.size) { const ip = l.shift(); try { const m = kennung((await hole(ip, "common/basic_info", 1200)).mac); if (fehlt.delete(m)) { ort()[m] = ip; module_.delete(m); neu++; } } catch { /* hier wohnt keine Daikin */ } }
    }));
    pause = fehlt.size ? Math.min(6 * 3600_000, pause * 2) : PAUSE;
    if (neu) { writeJSON(FILE, ort()); log(`[KLIMA] ${neu} Daikin-Anlage(n) im Heimnetz gefunden`); }
  })().catch(() => {}).finally(() => (sucht = null)));
}

// ---------- Zustand lesen und Stufe stellen ----------
const module_ = new Map();   // MAC → { at, f, fehler, laeuft }
const von = (mac) => { let m = module_.get(mac); if (!m) module_.set(mac, (m = { at: 0, probe: 0, f: "", fehler: 0, laeuft: null })); return m; };
function lies(mac) {
  const m = von(mac); if (m.laeuft) return m.laeuft; m.probe = Date.now();
  return (m.laeuft = hole(ort()[mac], "aircon/get_control_info").then((c) => { Object.assign(m, { at: Date.now(), f: c.f_rate, fehler: 0 }); return c; }, (e) => { m.fehler++; throw e; }).finally(() => (m.laeuft = null)));
}

// Für die Liste: sofort antworten, im Hintergrund nachlesen. null = nichts Zusätzliches bekannt.
async function fuer(geraet, fanModes) {
  if (!geraet || !Array.isArray(fanModes) || fanModes.length < 2 || fanModes.some((f) => IST_LEISE.test(f))) return null;   // Entfeuchten: nur Auto; „Silence“ schon da: nichts zu tun
  const mac = (await kennungen()).get(geraet); if (!mac) return null;
  if (!ort()[mac]) { suche(); return null; }
  const m = von(mac); if (Date.now() - m.probe > ALT) lies(mac).catch(() => {});
  if (m.fehler >= 3) { suche(); return null; }   // Adresse gewechselt oder Modul aus
  const f = Date.now() - m.at < FRISCH ? STUFE[m.f] : null, i = fanModes.findIndex((x) => /^auto$/i.test(x)) + 1;
  return { mac, fan: f && (f === LEISE || fanModes.includes(f)) ? f : null, fanModes: [...fanModes.slice(0, i), LEISE, ...fanModes.slice(i)] };
}

// Nur die Stufe ändern, alles andere bleibt, wie es die Anlage gerade meldet
async function stelle(mac, stufe) {
  const f = Object.keys(STUFE).find((k) => STUFE[k] === stufe); if (!f) throw new Error("Lüfterstufe nicht möglich: " + stufe);
  const c = await hole(ort()[mac], "aircon/get_control_info"), q = { pow: c.pow, mode: c.mode, stemp: c.stemp, shum: c.shum, f_rate: f, f_dir: c.f_dir };
  for (const [k, v] of Object.entries(q)) if (!/^[\w.-]+$/.test(v ?? "")) throw new Error("Unerwarteter Wert der Klimaanlage: " + k);
  await hole(ort()[mac], "aircon/set_control_info?" + Object.entries(q).map(([k, v]) => k + "=" + v).join("&"));
  const m = von(mac); if (m.laeuft) await m.laeuft.catch(() => {});
  if ((await lies(mac)).f_rate !== f) throw new Error("Die Klimaanlage hat die Lüfterstufe nicht übernommen");
}

module.exports = { fuer, stelle, suche, LEISE, IST_LEISE };
