// Home Control – © 2026 Niko.T (github.com/niko-apps) · MIT-Lizenz
// Wand-Tablets („Home Control Tablet“ für Android und iPad).
// Ein Tablet meldet sich wie ein Handy an (phones.json, kind: "tablet") und bekommt eine Person → es sieht und darf nur,
// was diese Person darf (z. B. Tablet im Kinderzimmer = Rechte des Kindes). Ohne Person gelten die Standard-Rechte.
// Einstellungen je Tablet: Raum, Antwort über Home Control oder Home Assistant, Aktivierungswort, Bildschirm-Zeit.
"use strict";
const phones = require("./phones");
const house = require("./house");
const ha = require("./ha");
const { log } = require("./core");

const DEFAULTS = { room: "", backend: "homecontrol", wakeWord: "Hey Jarvis", wakeOn: true, screenOffMin: 2, motion: true, proximity: true, speak: true, kiosk: true };
const clean = (t = {}) => ({
  room: String(t.room ?? DEFAULTS.room).slice(0, 60),
  backend: t.backend === "ha" ? "ha" : "homecontrol",
  wakeWord: (String(t.wakeWord ?? DEFAULTS.wakeWord).replace(/[^\p{L}\p{N} '-]/gu, "").trim().slice(0, 30)) || DEFAULTS.wakeWord,
  wakeOn: t.wakeOn !== false,
  screenOffMin: Math.max(0.25, Math.min(120, Number(t.screenOffMin ?? DEFAULTS.screenOffMin) || DEFAULTS.screenOffMin)),
  motion: t.motion !== false, proximity: t.proximity !== false, speak: t.speak !== false,
  kiosk: t.kiosk !== false,          // Kiosk: App lässt sich am Tablet nicht verlassen, Einstellungen nur mit Admin-PIN
});

function list() { return phones.list().filter((p) => p.kind === "tablet").map((p) => ({ ...p, tablet: clean(p.tablet), status: p.tabletStatus || null, openSetup: undefined })); }
function settingsOf(id) { const p = phones.get(id); return p && p.kind === "tablet" ? clean(p.tablet) : null; }
function save(id, fields) {
  const p = phones.get(id); if (!p || p.kind !== "tablet") throw new Error("Tablet nicht gefunden");
  const t = clean({ ...clean(p.tablet), ...fields });
  phones.update(id, { tablet: t });
  return t;
}

// Home Assistant als „Gehirn“ prüft keine Home-Control-Rechte. Darum nur für Tablets einer Person mit vollen Rechten.
function backendFor(personId, t) {
  if (t.backend !== "ha") return "homecontrol";
  return house.rightsOf(personId).admin ? "ha" : "homecontrol";
}

async function config(who) {
  const t = settingsOf(who.phoneId);
  if (!t) return null;
  const r = house.rightsOf(who.personId);
  // „Einstellungen am Tablet öffnen“ aus Home Control: gilt einmal, 10 Minuten lang
  const p = phones.get(who.phoneId);
  const openSetup = !!(p.openSetup && p.openSetup > Date.now());
  if (p.openSetup) phones.update(who.phoneId, { openSetup: 0 });
  return { ...t, backendUsed: backendFor(who.personId, t), person: who.personName || null, personId: who.personId || null,
    admin: r.admin, blocked: !!r.block, pinSet: !!require("./core").settings().tabletPinHash, openSetup };
}

// ---------- Sperre der Tablet-Einstellungen (Admin-PIN, zentral in Home Control) ----------
const crypto = require("crypto");
const pinHash = (pin, salt) => crypto.scryptSync(String(pin), salt, 32).toString("hex");
function setPin(pin) {
  const core = require("./core");
  if (!pin) { core.saveSettings({ tabletPinHash: "" }); log("[TABLET] Admin-PIN entfernt"); return; }
  if (!/^\d{4,8}$/.test(String(pin))) throw new Error("Die PIN muss 4 bis 8 Ziffern haben.");
  const salt = crypto.randomBytes(12).toString("hex");
  core.saveSettings({ tabletPinHash: salt + ":" + pinHash(pin, salt) });
  log("[TABLET] Admin-PIN geändert");
}
const tries = new Map();   // Tablet → { n, until }: nach 5 falschen PINs 15 Minuten gesperrt
function unlock(phoneId, pin) {
  const t = tries.get(phoneId) || { n: 0, until: 0 };
  if (t.until > Date.now()) throw Object.assign(new Error(`Zu viele falsche PINs – bitte in ${Math.ceil((t.until - Date.now()) / 60000)} Minuten nochmal.`), { status: 429 });
  const stored = require("./core").settings().tabletPinHash || "";
  if (!stored) throw Object.assign(new Error("Keine Admin-PIN eingerichtet. Einstellungen am Tablet bitte aus Home Control öffnen (Einstellungen → Wand-Tablets)."), { status: 403 });
  const [salt, hash] = stored.split(":");
  const ok = crypto.timingSafeEqual(Buffer.from(hash, "hex"), Buffer.from(pinHash(pin, salt), "hex"));
  if (!ok) {
    t.n++; if (t.n >= 5) { t.until = Date.now() + 15 * 60_000; t.n = 0; }
    tries.set(phoneId, t);
    require("./house").logAccess(null, "failed", `Tablet-PIN falsch (${phones.get(phoneId)?.name || phoneId})`);
    throw Object.assign(new Error("PIN falsch."), { status: 403 });
  }
  tries.delete(phoneId);
  log(`[TABLET] Einstellungen am Tablet „${phones.get(phoneId)?.name || phoneId}“ mit PIN geöffnet`);
}
function openSetupRemote(id) {
  const p = phones.get(id); if (!p || p.kind !== "tablet") throw new Error("Tablet nicht gefunden");
  phones.update(id, { openSetup: Date.now() + 10 * 60_000 });
  log(`[TABLET] Einstellungen am Tablet „${p.name}“ werden geöffnet (aus Home Control)`);
}
// Das Tablet meldet, was es kann: Spracherkennung offline (Aktivierungswort), Kiosk-Art, App-Version
function status(phoneId, b = {}) {
  const pick = (v, ok) => (ok.includes(v) ? v : "unknown");
  const st = { voice: pick(b.voice, ["offline", "online", "none"]), kiosk: pick(b.kiosk, ["owner", "pinned", "off"]),
    platform: pick(b.platform, ["android", "ipad"]), app: String(b.app || "").slice(0, 20), at: new Date().toISOString() };
  phones.update(phoneId, { tabletStatus: st });
  return st;
}

// Gesprochener Satz → Antwort (Text). Home Control: eigene KI mit den Rechten der Person. Home Assistant: Assist-Gespräch.
async function assist(who, text, history) {
  const t = settingsOf(who.phoneId) || clean({});
  const used = backendFor(who.personId, t);
  if (used === "ha") {
    const r = await ha.wsCall("conversation/process", { text: String(text).slice(0, 500), language: "de" }, 30000);
    const speech = r?.response?.speech?.plain?.speech || "Erledigt.";
    log(`[TABLET] HA: „${String(text).slice(0, 80)}“`);
    return { reply: speech, backend: "ha" };
  }
  const ai = require("./ai");
  const ctx = { ...who, channel: "tablet", images: [], room: t.room || null };
  const reply = await ai.chat(String(text).slice(0, 500), Array.isArray(history) ? history.slice(-10) : [], ctx);
  log(`[TABLET] „${String(text).slice(0, 80)}“`);
  return { reply, backend: "homecontrol" };
}

// ---------- Aktivierungswort der Sprachboxen (Home Assistant Voice: select.*_aktivierungswort / *_wake_word) ----------
async function voiceBoxes() {
  const states = await ha.states();
  return states.filter((s) => s.entity_id.startsWith("select.") && /(aktivierungswort|wake_word)(_\d+)?$/.test(s.entity_id))
    .map((s) => ({ id: s.entity_id, name: (s.attributes.friendly_name || s.entity_id).replace(/\s*(Aktivierungswort|Wake word)$/i, ""), value: s.state, options: s.attributes.options || [] }));
}
async function setVoiceBox(id, value) {
  const box = (await voiceBoxes()).find((b) => b.id === id);
  if (!box) throw new Error("Sprachbox nicht gefunden");
  if (!box.options.includes(value)) throw new Error("Dieses Wort kennt die Sprachbox nicht");
  await ha.callService("select", "select_option", { entity_id: id, option: value });
  log(`[SPRACHBOX] ${box.name}: Aktivierungswort → ${value}`);
}

module.exports = { list, settingsOf, save, config, assist, voiceBoxes, setVoiceBox, setPin, unlock, openSetupRemote, status, DEFAULTS, clean };
