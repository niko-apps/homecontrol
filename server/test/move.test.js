// Home Control – © 2026 Niko.T (github.com/niko-apps) · MIT-Lizenz
// Umzug von der alten Add-on-Kennung: Daten werden einmal komplett übernommen
"use strict";
const test = require("node:test");
const assert = require("node:assert");
const fs = require("fs");
const os = require("os");
const path = require("path");
const data = fs.mkdtempSync(path.join(os.tmpdir(), "hc-move-data-"));
const from = fs.mkdtempSync(path.join(os.tmpdir(), "hc-move-from-"));
process.env.HOMECONTROL_DATA_DIR = data;
process.env.HOMECONTROL_MOVE_DIR = from;
const core = require("../src/core");
const { moveImport } = require("../src/importer");

test("Umzug übernimmt Daten und Einstellungen genau einmal", () => {
  const before = core.settings().apiSecret;
  fs.writeFileSync(path.join(from, "settings.json"), JSON.stringify({ apiSecret: "alt-geheim", assistantName: "Test" }));
  fs.writeFileSync(path.join(from, "phones.json"), JSON.stringify([{ id: "p1", name: "Handy" }]));
  fs.writeFileSync(path.join(from, "options.json"), "{\"x\":1}");
  fs.mkdirSync(path.join(from, "images")); fs.writeFileSync(path.join(from, "images", "a.jpg"), "bild");
  moveImport();                                   // ohne UMZUG_OK.txt passiert nichts
  assert.equal(core.settings().apiSecret, before);
  fs.writeFileSync(path.join(from, "UMZUG_OK.txt"), "ok");
  moveImport();
  assert.equal(core.settings().apiSecret, "alt-geheim");
  assert.deepEqual(core.readJSON("phones.json"), [{ id: "p1", name: "Handy" }]);
  assert.ok(fs.existsSync(path.join(data, "images", "a.jpg")));
  assert.ok(!fs.existsSync(path.join(data, "options.json")));
  fs.writeFileSync(path.join(from, "phones.json"), "[]");
  moveImport();                                   // zweites Mal: nichts überschreiben
  assert.equal(core.readJSON("phones.json").length, 1);
});
