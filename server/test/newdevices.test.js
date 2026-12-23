// Home Control – © 2026 Niko.T (github.com/niko-apps) · MIT-Lizenz
// Neue Geräte automatisch freigeben: nur wirklich neue, nie Schlösser, nur wenn eingeschaltet
"use strict";
const test = require("node:test");
const assert = require("node:assert");
const fs = require("fs");
const os = require("os");
const path = require("path");
process.env.HOMECONTROL_DATA_DIR = fs.mkdtempSync(path.join(os.tmpdir(), "hc-newdev-"));
const core = require("../src/core");
const house = require("../src/house");
const { check } = require("../src/newdevices");

const st = (id, name) => ({ entity_id: id, state: "off", attributes: { friendly_name: name } });
const env = (states) => ({ states, areas: [{ name: "Küche", entities: ["light.kueche_neu"] }], technical: new Set(["switch.technik"]) });

test("Erster Lauf merkt nur, danach kommen nur neue Geräte dazu", async () => {
  core.saveSettings({ autoAllowNew: true });
  assert.deepStrictEqual(await check(env([st("light.alt", "Alt")])), []);
  assert.strictEqual(house.find("light.alt"), null, "vorhandene Geräte werden beim ersten Lauf nicht freigegeben");
  const added = await check(env([st("light.alt", "Alt"), st("light.kueche_neu", "Küche neu"), st("lock.tuer", "Tür"), st("switch.technik", "Technik")]));
  assert.deepStrictEqual(added, ["Küche neu"]);
  assert.strictEqual(house.find("light.kueche_neu").area, "Küche");
  assert.strictEqual(house.find("lock.tuer"), null, "Schlösser nie automatisch");
  house.removeEntity("light.kueche_neu");
  assert.deepStrictEqual(await check(env([st("light.kueche_neu", "Küche neu")])), [], "selbst entferntes Häkchen bleibt weg");
});

test("Ausgeschaltet: neue Geräte werden nur gemerkt", async () => {
  core.saveSettings({ autoAllowNew: false });
  assert.deepStrictEqual(await check(env([st("fan.neu", "Ventilator")])), []);
  core.saveSettings({ autoAllowNew: true });
  assert.deepStrictEqual(await check(env([st("fan.neu", "Ventilator")])), [], "auch nach Einschalten kein Nachholen alter Geräte");
});
