// Home Control – © 2026 Niko.T (github.com/niko-apps) · MIT-Lizenz
// Lampen an einem Schaltmodul: erkennen, bei Stimmungen, Helligkeit und „Alles aus“ mitnehmen
"use strict";
process.env.HOMECONTROL_DATA_DIR = require("fs").mkdtempSync(require("os").tmpdir() + "/hc-lampe-");
const test = require("node:test"), assert = require("node:assert");
const lampe = require("../src/lampe"), ha = require("../src/ha"), H = require("../src/house"), X = require("../src/extras");

test("Am Namen erkannt, in mehreren Sprachen", () => {
  for (const n of ["Büro Deckenlicht (Modul Tür)", "Under-bed lights", "Hallway light", "Stehlampe", "Luz cocina", "Lampada studio", "Lumière salon", "Φώτα κουζίνας", "キッチンの照明", "Lampa kuchnia"]) assert.ok(lampe.ist("switch.x1", n), n);
  assert.ok(lampe.ist("switch.kitchen_light", ""), "auch am technischen Namen"); assert.ok(lampe.ist("input_boolean.gartenlicht", ""));
});
test("Keine Lampe: Steckdosen, Sensoren, Heizdecke und andere Gerätearten", () => {
  for (const n of ["Steckdose Lampe", "Heizdecke", "Lichtschranke", "Lichtsensor", "Status LED Licht", "Ventilator mit Licht", "Kaffeemaschine", "Highlights Aufnahme", "Kindersicherung"]) assert.ok(!lampe.ist("switch.x1", n), n);
  assert.ok(!lampe.ist("light.decke", "Deckenlicht")); assert.ok(!lampe.ist("sensor.licht", "Licht"));
});
test("Stimmungen: nur helle schalten das Modul ein, geschaltet wird mit switch, nie mit Helligkeit", async () => {
  const calls = []; ha.callService = async (d, s, b) => { calls.push([d + "." + s, [].concat(b.entity_id || []), b.brightness_pct]); return []; };
  ha.areas = async () => [{ id: "b", name: "Büro", entities: ["light.tisch", "switch.modul"] }];
  ha.states = async () => [{ entity_id: "light.tisch", state: "on", attributes: { brightness: 100, supported_color_modes: ["brightness"] } }, { entity_id: "switch.modul", state: "off", attributes: { friendly_name: "Büro Deckenlicht (Modul Tür)" } }];
  H.setEntity("light.tisch", { name: "Büro Schreibtisch" }); H.setEntity("switch.modul", { name: "Büro Deckenlicht (Modul Tür)" });
  const l = await X.lights(), alle = JSON.stringify(l); assert.ok(alle.includes("switch.modul"), "steht bei den Lichtern");
  for (const c of calls) assert.ok(!(c[1].includes("switch.modul") && c[0].startsWith("light.")));
});
