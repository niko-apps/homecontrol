// Home Control – © 2026 Niko.T (github.com/niko-apps) · MIT-Lizenz
// Auslieferung ist leer: keine Schlüssel in den Grundeinstellungen, Vorlage ohne Werte, frischer Start ohne Daten
"use strict";
const test = require("node:test");
const assert = require("node:assert");
const fs = require("fs");
const os = require("os");
const path = require("path");
const dir = fs.mkdtempSync(path.join(os.tmpdir(), "hc-leer-"));
process.env.HOMECONTROL_DATA_DIR = dir;
const vorlage = JSON.parse(fs.readFileSync(path.join(__dirname, "..", "..", "vorlage", "einstellungen.leer.json"), "utf8"));
fs.writeFileSync(path.join(dir, "settings.json"), JSON.stringify(vorlage));   // so, wie es jemand mit der leeren Vorlage macht
const core = require("../src/core");

test("Grundeinstellungen enthalten keine Schlüssel und keine Adressen", () => {
  for (const k of core.SECRET_KEYS) assert.ok(!core.DEFAULTS[k], k + " muss leer sein");
  for (const k of ["haUrl", "haUrl2", "maUrl", "publicUrl", "remoteUrl", "localUrl", "weatherEntity"]) assert.strictEqual(core.DEFAULTS[k], "", k);
});

test("Leere Vorlage: nur das Relay ist ausgefüllt, alle Felder sind bekannt", () => {
  for (const [k, v] of Object.entries(vorlage)) {
    assert.ok(k in core.DEFAULTS, k + " kennt Home Control nicht");
    assert.strictEqual(v, k === "relayUrl" ? core.DEFAULTS.relayUrl : "", k);
  }
});

test("Start mit leerer Vorlage: eigenes zufälliges Passwort, sonst wird nichts gespeichert", () => {
  assert.ok(core.settings().apiSecret.length >= 20);
  assert.deepStrictEqual(Object.keys(JSON.parse(fs.readFileSync(path.join(dir, "settings.json"), "utf8"))), ["apiSecret"]);
});
