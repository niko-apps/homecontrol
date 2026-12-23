// Home Control – © 2026 Niko.T (github.com/niko-apps) · MIT-Lizenz
// Übernimmt Einstellungen aus einer früheren Installation (Ordner mit import.env und JSON-Dateien).
// Als Add-on: Ordner /addons/homecontrol_import (über die Samba-Freigabe „addons“ ablegen) – wird einmal übernommen.
"use strict";
const fs = require("fs");
const path = require("path");
const core = require("./core");

const ENV_MAP = { HA_URL: "haUrl", HA_URL_2: "haUrl2", HA_TOKEN: "haToken", AI_PROVIDER: "aiProvider", ANTHROPIC_API_KEY: "anthropicKey",
  OPENAI_API_KEY: "openaiKey", GEMINI_API_KEY: "geminiKey", APP_SECRET: "apiSecret", QUIET_START: "quietStart", QUIET_END: "quietEnd",
  CLAUDE_MODEL: "claudeModel", OPENAI_MODEL: "openaiModel", GEMINI_LIVE_MODEL: "geminiLiveModel", GEMINI_VOICE: "geminiVoice" };

function importFrom(src, { noHa = false } = {}) {
  const done = [];
  const env = {};
  const envFile = path.join(src, "import.env");
  if (fs.existsSync(envFile)) for (const line of fs.readFileSync(envFile, "utf8").split("\n")) {
    const m = /^([A-Z0-9_]+)=(.*)$/.exec(line.trim()); if (m) env[m[1]] = m[2].trim().replace(/^"|"$/g, "");
  }
  const patch = {};
  for (const [k, v] of Object.entries(ENV_MAP)) if (env[k]) patch[v] = env[k];
  if (env.QUIET_ENABLED) patch.quietEnabled = env.QUIET_ENABLED === "true";
  if (env.EVENT_COOLDOWN_SEC) patch.eventCooldownSec = Number(env.EVENT_COOLDOWN_SEC);
  if (noHa) { delete patch.haUrl; delete patch.haUrl2; delete patch.haToken; }
  if (Object.keys(patch).length) { core.saveSettings(patch); done.push("Einstellungen (" + Object.keys(patch).length + ")"); }
  for (const f of ["home_map.json", "call_rules.json", "call_events.json", "ui_settings.json", "permissions.json", "notify_targets.json", "notify_names.json", "guard.json"]) {
    const p = path.join(src, f);
    if (fs.existsSync(p)) { fs.copyFileSync(p, core.dataPath(f)); done.push(f); }
  }
  const pf = path.join(src, "phones.json");
  if (fs.existsSync(pf) && !fs.existsSync(core.dataPath("phones.json"))) {
    const old = JSON.parse(fs.readFileSync(pf, "utf8")).filter((p) => !p.legacy);
    core.writeJSON("phones.json", old.map((p) => ({ id: p.id, name: p.name, personId: p.personId, call: p.call !== false, notify: p.notify !== false })));
    done.push("Handys (" + old.length + ")");
  }
  return done;
}

// Umzug von der früheren Add-on-Kennung „homevoice“: deren letzte Version hat alle Daten nach
// /addons/homecontrol_umzug kopiert. Hier einmal komplett übernehmen (nur wenn noch nichts umgezogen ist).
function moveImport() {
  const dir = process.env.HOMECONTROL_MOVE_DIR || "/addons/homecontrol_umzug";
  const marker = core.dataPath("moved.json");
  if (!fs.existsSync(path.join(dir, "UMZUG_OK.txt")) || fs.existsSync(marker)) return;
  const SKIP = new Set(["options.json", "UMZUG_OK.txt", "server.log"]);
  const done = [];
  for (const f of fs.readdirSync(dir)) {
    if (SKIP.has(f)) continue;
    fs.cpSync(path.join(dir, f), core.dataPath(f), { recursive: true, force: true }); done.push(f);
  }
  core.reloadSettings();
  core.writeJSON("moved.json", { at: new Date().toISOString(), from: dir, files: done.length });
  core.log(`[UMZUG] ${done.length} Einträge aus der alten Installation übernommen.`);
}

// Beim Start: einmalig übernehmen, wenn ein Import-Ordner da ist.
function autoImport() {
  try { moveImport(); } catch (e) { core.log("[UMZUG] Fehler: " + e.message); }
  const dir = process.env.HOMECONTROL_IMPORT_DIR || "/addons/homecontrol_import";
  const marker = core.dataPath("imported.json");
  if (!fs.existsSync(dir) || fs.existsSync(marker)) return;
  try {
    const done = importFrom(dir, { noHa: core.IS_ADDON });
    core.writeJSON("imported.json", { at: new Date().toISOString(), done });
    core.log("[IMPORT] Übernommen: " + done.join(", ") + " – den Ordner homecontrol_import kannst du jetzt löschen.");
  } catch (e) { core.log("[IMPORT] Fehler: " + e.message); }
}

module.exports = { importFrom, autoImport, moveImport };

if (require.main === module) {
  const src = process.argv[2];
  if (!src || !fs.existsSync(src)) { console.error("Aufruf: node src/importer.js <ordner> [--no-ha]"); process.exit(1); }
  console.log("Übernommen:", importFrom(src, { noHa: process.argv.includes("--no-ha") }).join(", "));
}
