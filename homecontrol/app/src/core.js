// Home Control – © 2026 Niko.T (github.com/niko-apps) · MIT-Lizenz
// Grundlagen: Datenordner, Einstellungen, JSON-Dateien, Protokoll.
"use strict";
const fs = require("fs");
const path = require("path");
const crypto = require("crypto");

const APP_NAME = "Home Control";
const VERSION = "0.14.0";

// Als Home-Assistant-Add-on liegt alles in /data (wird mitgesichert).
// Als Docker-Container: Ordner per HOMECONTROL_DATA_DIR (Standard /data), lokal zum Testen ./data.
const DATA_DIR = process.env.HOMECONTROL_DATA_DIR
  || (fs.existsSync("/data") ? "/data" : path.join(__dirname, "..", "data"));
fs.mkdirSync(DATA_DIR, { recursive: true });

const IS_ADDON = !!process.env.SUPERVISOR_TOKEN;

function dataPath(name) { return path.join(DATA_DIR, name); }

function readJSON(name, fallback) {
  try { return JSON.parse(fs.readFileSync(dataPath(name), "utf8")); } catch { return fallback; }
}

function writeJSON(name, value) {
  const file = dataPath(name);
  const tmp = file + ".tmp-" + process.pid;
  fs.writeFileSync(tmp, JSON.stringify(value, null, 2));
  fs.renameSync(tmp, file);
}

// Für Dateien, deren Inhalt es nirgends sonst gibt (eigene Kalender): mit Sicherheitskopie (.bak), und eine beschädigte Datei wird nie
// stillschweigend durch eine leere ersetzt. → { value, state: "neu" | "gut" | "kopie" | "kaputt" }
function readKept(name) {
  const file = dataPath(name), bak = file + ".bak", there = fs.existsSync(file);
  const get = (f) => { const v = JSON.parse(fs.readFileSync(f, "utf8")); if (!v || typeof v !== "object") throw new Error("leer"); return v; };
  if (!there && !fs.existsSync(bak)) return { value: null, state: "neu" };
  if (there) { try { return { value: get(file), state: "gut" }; } catch { try { fs.copyFileSync(file, `${file}.kaputt-${Math.round(fs.statSync(file).mtimeMs)}`); } catch { /* nur zum Nachsehen */ } } }
  try { const value = get(bak); fs.copyFileSync(bak, file); return { value, state: "kopie" }; } catch { return { value: null, state: "kaputt" }; }
}
function writeKept(name, value) {
  const file = dataPath(name), tmp = file + ".tmp-" + process.pid, fd = fs.openSync(tmp, "w");
  try { fs.writeFileSync(fd, JSON.stringify(value, null, 2)); fs.fsyncSync(fd); } finally { fs.closeSync(fd); }      // erst sicher auf der Platte, dann austauschen
  if (fs.existsSync(file)) fs.copyFileSync(file, file + ".bak");
  fs.renameSync(tmp, file);
}

// ---------- Einstellungen (settings.json) ----------
// Alles, was im Web-Bereich eingestellt wird. Schlüssel werden nie an den Browser zurückgegeben.
const DEFAULTS = {
  apiSecret: "",
  autoAllowNew: false,
  weatherEntity: "",
  weatherHours: "tag",     // Die nächsten 24 Stunden: "tag" = beim Antippen eines Tages, "oben" = immer oben
  weatherMinutes: 15,      // Wetter so oft neu holen (Minuten, frei wählbar 1–1440)
  haUrl: "", haUrl2: "", haToken: "",
  aiProvider: "gemini",
  anthropicKey: "", openaiKey: "", geminiKey: "",
  useHaAi: false, haAiEntity: "",
  lockEnabled: true, lockAttempts: 10, lockMinutes: 15, lockTrustLan: false,   // Aussperren nach falschen Passwörtern (Home Guard → Zugang)   // Claude/KI aus Home Assistant mitbenutzen (ai_task), kein eigener Schlüssel nötig
  claudeModel: "claude-sonnet-5-5",
  claudeAutoModel: "claude-opus-5-5",   // für „Automation mit Claude“
  openaiModel: "gpt-4.1",
  localUrl: "", localModel: "", localKey: "",
  geminiModel: "gemini-flash-latest",
  geminiLiveModel: "models/gemini-4-live",
  geminiVoice: "Kore",
  ttsModel: "gemini-3.8-flash-tts",
  ttsVoice: "Kore",
  ttsPlayer: "",
  language: "de",
  haus3d: true,            // 3D-Haus benutzen (aus = Seite und Knöpfe verschwinden, nichts davon wird geladen)
  assistantName: "Home Control",
  climateMakers: [], musicSync: 60, musicHide: [], logoutPhone: true, logoutTablet: false,   // Abmelden unter „Mehr“: auf Handys und im Browser / auf Wand-Tablets
  personPics: "farbe",     // Personenbilder: "farbe", "sw" (schwarz-weiß), "weg" (schwarz-weiß, wenn unterwegs)
  quietEnabled: true, quietStart: "22:30", quietEnd: "07:00",
  eventCooldownSec: 300,
  relayUrl: "https://homecontrol-relay.nikoapps.workers.dev",
  publicUrl: "", remoteUrl: "", sicherUrl: "",   // Adresse dieses Servers zu Hause (leer = automatisch), unterwegs, z. B. Tailscale, und mit https für das Mikrofon (siehe adressen.js)
  volMin: 5, volCal: {},   // Lautstärke: leiseste hörbare Stufe (in % an der Box) und Ausgleich je Box (Faktor in %, 100 = unverändert)
  seitenRepo: "", ghToken: "",   // Öffentliche Seiten: GitHub-Projekt („name/projekt“, leer = Funktion ist unsichtbar) und Schlüssel dafür (siehe seiten.js)
  maUrl: "", maToken: "", maPeople: {},   // Music Assistant: Adresse (leer = automatisch) und Schlüssel für die Wiedergabe-Qualität
  port: 8000,
};
const SECRET_KEYS = ["apiSecret", "haToken", "anthropicKey", "openaiKey", "geminiKey", "localKey", "tabletPinHash", "maToken", "ghToken"];

let settingsCache = null;
function settings() {
  if (!settingsCache) settingsCache = { ...DEFAULTS, ...readJSON("settings.json", {}) };
  return settingsCache;
}
// Gespeichert werden nur eigene Werte – Grundeinstellungen bleiben im Code (neue Versionen können sie verbessern).
function saveSettings(patch) {
  const stored = { ...readJSON("settings.json", {}), ...patch };
  for (const k of Object.keys(stored)) if (k in DEFAULTS && stored[k] === DEFAULTS[k]) delete stored[k];
  writeJSON("settings.json", stored);
  settingsCache = null;
  return settings();
}
function reloadSettings() { settingsCache = null; }
// Für die Weboberfläche: Schlüssel nur als „gesetzt / nicht gesetzt“.
function publicSettings() {
  const s = { ...settings() };
  for (const k of SECRET_KEYS) { s[k + "Set"] = !!s[k]; delete s[k]; }
  return s;
}

// Beim ersten Start: zufälliges App-Passwort erzeugen.
let freshSecret = false;
if (!settings().apiSecret) { saveSettings({ apiSecret: crypto.randomBytes(18).toString("base64url") }); freshSecret = true; }

// ---------- Protokoll ----------
const logLines = [];
const logListeners = new Set();
function log(line) {
  const d = new Date();
  const pad = (n) => String(n).padStart(2, "0");
  const stamp = `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())} ${pad(d.getHours())}:${pad(d.getMinutes())}:${pad(d.getSeconds())}`;
  const entry = `${stamp} ${line}`;
  console.log(entry);
  logLines.push(entry);
  if (logLines.length > 500) logLines.splice(0, logLines.length - 500);
  try {
    const file = dataPath("server.log");
    if (fs.existsSync(file) && fs.statSync(file).size > 2_000_000) fs.renameSync(file, file + ".1");
    fs.appendFileSync(file, entry + "\n");
  } catch { /* Protokoll darf nie den Server stoppen */ }
  for (const fn of logListeners) { try { fn(entry); } catch {} }
}

// ---------- Kleinigkeiten ----------
function today() {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
}
function randomId(n = 8) { return crypto.randomBytes(n).toString("hex").slice(0, n); }
function minutesOf(hhmm) {
  const m = /^(\d{1,2}):(\d{2})$/.exec(String(hhmm || ""));
  return m ? Number(m[1]) * 60 + Number(m[2]) : null;
}
function inTimeRange(start, end, now = new Date()) {
  const s = minutesOf(start), e = minutesOf(end);
  if (s == null || e == null) return false;
  const cur = now.getHours() * 60 + now.getMinutes();
  return s <= e ? (s <= cur && cur < e) : (cur >= s || cur < e);
}
function isQuietTime(now = new Date()) {
  const s = settings();
  return !!s.quietEnabled && inTimeRange(s.quietStart, s.quietEnd, now);
}
function safeEqual(a, b) {
  const x = Buffer.from(String(a || "")), y = Buffer.from(String(b || ""));
  return x.length === y.length && x.length > 0 && crypto.timingSafeEqual(x, y);
}

// Tageszähler (Anrufe, Mitteilungen, Sprachsekunden)
function dailyCount(key) {
  const d = readJSON("daily_counts.json", {});
  return d.date === today() ? Number(d[key] || 0) : 0;
}
function dailyAdd(key, n = 1) {
  let d = readJSON("daily_counts.json", {});
  if (d.date !== today()) d = { date: today() };
  d[key] = Number(d[key] || 0) + n;
  writeJSON("daily_counts.json", d);
  return d[key];
}

// Nur beim allerersten Start: Passwort einmal ins Protokoll (für Docker ohne Home-Assistant-Seitenleiste).
if (freshSecret && !IS_ADDON) setImmediate(() => log("[START] Neues App-Passwort: " + settings().apiSecret + " (später unter Einstellungen änderbar)"));

module.exports = {
  APP_NAME, VERSION, DATA_DIR, IS_ADDON, dataPath, reloadSettings, readJSON, writeJSON, readKept, writeKept,
  settings, saveSettings, publicSettings, SECRET_KEYS, DEFAULTS,
  log, logLines, logListeners, today, randomId, minutesOf, inTimeRange, isQuietTime, safeEqual,
  dailyCount, dailyAdd,
};
