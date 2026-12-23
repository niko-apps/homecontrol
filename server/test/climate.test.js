// Home Control – © 2026 Niko.T (github.com/niko-apps) · MIT-Lizenz
"use strict";
// Klima: Ausschalt-Timer, Luftreiniger und Schwenken links/rechts
const test = require("node:test"), assert = require("node:assert"), os = require("os"), fs = require("fs"), path = require("path");
process.env.HOMECONTROL_DATA_DIR = fs.mkdtempSync(path.join(os.tmpdir(), "hc-klima-"));
const ha = require("../src/ha"), climate = require("../src/climate");
const calls = [];
const states = [
  { entity_id: "climate.wohnen", state: "cool", attributes: { friendly_name: "Klima", hvac_modes: ["off", "cool"], temperature: 21, swing_modes: ["off", "on"], swing_mode: "off", swing_horizontal_modes: ["off", "on"], swing_horizontal_mode: "off" } },
  { entity_id: "switch.wohnen_streamer", state: "off", attributes: { friendly_name: "Streamer" } },
  { entity_id: "switch.buero_streamer", state: "on", attributes: { friendly_name: "Streamer Büro" } },
  { entity_id: "sensor.wohnen_outdoor_temperature", state: "4.5", attributes: { device_class: "temperature" } },
];
ha.states = async () => states; ha.areas = async () => []; ha.state = async (id) => states.find((s) => s.entity_id === id);
ha.wsCall = async () => ({ entities: [] }); ha.callService = async (d, s, data) => { calls.push([d + "." + s, data]); };

test("Liste zeigt Luftreiniger und Außentemperatur derselben Anlage", async () => {
  const [k] = await climate.list();
  assert.equal(k.air, "switch.wohnen_streamer"); assert.equal(k.airOn, false); assert.equal(k.outside, 4.5); assert.deepEqual(k.swingHModes, ["off", "on"]);
});
test("Luftreiniger und seitliches Schwenken gehen an die richtige Stelle", async () => {
  calls.length = 0; await climate.control("climate.wohnen", "air", true); await climate.control("climate.wohnen", "swingH", "on");
  assert.deepEqual(calls, [["switch.turn_on", { entity_id: "switch.wohnen_streamer" }], ["climate.set_swing_horizontal_mode", { entity_id: "climate.wohnen", swing_horizontal_mode: "on" }]]);
  await assert.rejects(climate.control("climate.wohnen", "swingH", "quer"));
});
test("Ausschalt-Timer: schaltet erst nach der Zeit aus, danach ist er weg", async () => {
  calls.length = 0; await climate.control("climate.wohnen", "timer", 30);
  assert.equal((await climate.list())[0].timerMin, 30);
  await climate.tick(Date.now() + 29 * 60_000); assert.equal(calls.length, 0);
  await climate.tick(Date.now() + 31 * 60_000); assert.deepEqual(calls, [["climate.turn_off", { entity_id: "climate.wohnen" }]]);
  await climate.tick(Date.now() + 60 * 60_000); assert.equal(calls.length, 1); assert.equal((await climate.list())[0].timer, null);
});
test("Von Hand ausschalten oder „Nie“ löscht den Timer; nach langem Stillstand wird nicht nachträglich geschaltet", async () => {
  await climate.control("climate.wohnen", "timer", 60); await climate.control("climate.wohnen", "power", false); assert.equal((await climate.list())[0].timer, null);
  await climate.control("climate.wohnen", "timer", 60); await climate.control("climate.wohnen", "timer", 0); assert.equal((await climate.list())[0].timer, null);
  calls.length = 0; await climate.control("climate.wohnen", "timer", 30); await climate.tick(Date.now() + 5 * 3600_000); assert.equal(calls.length, 0);
});
test("Sonderfunktionen anderer Hersteller: nur vom selben Gerät, ohne Hauptschalter und Diagnose", async () => {
  const st = [
    { entity_id: "climate.midea", state: "heat_cool", attributes: { friendly_name: "Büro Klima", hvac_modes: ["off", "heat_cool"], target_temp_low: 20, target_temp_high: 24, min_temp: 16, max_temp: 30, humidity: 50, min_humidity: 35, max_humidity: 85 } },
    { entity_id: "switch.midea", state: "on", attributes: { friendly_name: "Büro Klima" } }, { entity_id: "switch.midea_beep", state: "on", attributes: { friendly_name: "Büro Klima Prompt tone beep" } },
    { entity_id: "switch.midea_econo", state: "off", attributes: { friendly_name: "Büro Klima Econo mode" } }, { entity_id: "select.midea_vane", state: "2", attributes: { friendly_name: "Büro Klima Vane", options: ["1", "2", "3"] } },
    { entity_id: "number.midea_zone", state: "40", attributes: { friendly_name: "Büro Klima Zone 1", min: 0, max: 100, step: 5, unit_of_measurement: "%" } }, { entity_id: "switch.fremd", state: "off", attributes: { friendly_name: "Gartenpumpe" } },
  ], alt = ha.states; ha.states = async () => st; const altS = ha.state; ha.state = async (id) => st.find((s) => s.entity_id === id);
  const [k] = await climate.list(); assert.deepEqual(k.extras.map((e) => [e.art, e.name]), [["switch", "Piepton"], ["switch", "Sparen"], ["select", "Lamellen"], ["number", "Zone 1"]]); assert.equal(k.low, 20); assert.equal(k.hum, 50);
  calls.length = 0; await climate.control("climate.midea", "extra", { id: "switch.midea_econo", value: true }); await climate.control("climate.midea", "extra", { id: "select.midea_vane", value: "3" }); await climate.control("climate.midea", "extra", { id: "number.midea_zone", value: 500 }); await climate.control("climate.midea", "low", 25); await climate.control("climate.midea", "humidity", 20);
  assert.deepEqual(calls.map((c) => c[1]), [{ entity_id: "switch.midea_econo" }, { entity_id: "select.midea_vane", option: "3" }, { entity_id: "number.midea_zone", value: 100 }, { entity_id: "climate.midea", target_temp_low: 25, target_temp_high: 25.5 }, { entity_id: "climate.midea", humidity: 35 }]);
  await assert.rejects(climate.control("climate.midea", "extra", { id: "switch.fremd", value: true })); await assert.rejects(climate.control("climate.midea", "extra", { id: "select.midea_vane", value: "9" })); ha.states = alt; ha.state = altS;
});
test("Daikin: der Raumname steckt in allen Kennungen und darf keine Funktion vortäuschen", async () => {
  const st = [
    { entity_id: "climate.schlafzimmer_daikin_schlafzi_raumtemperatur", state: "off", attributes: { friendly_name: "Daikin Schlafzi  Raumtemperatur", hvac_modes: ["off", "cool"] } },
    { entity_id: "select.schlafzimmer_daikin_schlafzi_zeitplan", state: "off", attributes: { friendly_name: "Daikin Schlafzi  Zeitplan", options: ["0", "1", "2", "off"] } },
  ];
  const alt = ha.states, ws = ha.wsCall; ha.states = async () => st; ha.wsCall = async () => ({ entities: st.map((s) => ({ ei: s.entity_id, di: "d1" })) });
  const uhr = Date.now; Date.now = () => uhr() + 700_000;   // das gemerkte Verzeichnis ist abgelaufen
  try { const [k] = await climate.list(); assert.deepEqual(k.extras.map((e) => [e.art, e.name, e.icon, e.labels]), [["select", "Zeitplan", "clock", ["Plan 1", "Plan 2", "Plan 3", "Aus"]]]); }
  finally { Date.now = uhr; ha.states = alt; ha.wsCall = ws; }
});
