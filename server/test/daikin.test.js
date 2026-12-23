// Home Control – © 2026 Niko.T (github.com/niko-apps) · MIT-Lizenz
"use strict";
// Daikin im Heimnetz: Stufe „Flüster“, die der Cloud-Zugang nicht anbietet (nachgebautes WLAN-Modul, keine echten Geräte)
const test = require("node:test"), assert = require("node:assert"), os = require("os"), fs = require("fs"), path = require("path"), http = require("http");
const DIR = process.env.HOMECONTROL_DATA_DIR = fs.mkdtempSync(path.join(os.tmpdir(), "hc-daikin-"));
const ha = require("../src/ha"), climate = require("../src/climate"), daikin = require("../src/daikin");
const MAC = "AABBCC001122", zustand = { ret: "OK", pow: "0", mode: "4", adv: "", stemp: "24.0", shum: "0", f_rate: "5", f_dir: "1" }, fragen = []; let taub = false;
const modul = http.createServer((q, r) => {
  fragen.push(q.url); const u = new URL(q.url, "http://x");
  if (u.pathname === "/common/basic_info") return r.end(`ret=OK,type=aircon,mac=${MAC},name=x`);
  if (u.pathname === "/aircon/set_control_info") { if (!taub) for (const [k, v] of u.searchParams) zustand[k] = v; return r.end("ret=OK,adv="); }
  if (u.pathname === "/aircon/get_control_info") return r.end(Object.entries(zustand).map((x) => x.join("=")).join(","));
  r.end("ret=PARAM NG");
});
const stufen = ["auto", "1", "2", "3", "4", "5"], attr = { friendly_name: "Klima", hvac_modes: ["off", "heat"], temperature: 24, fan_modes: stufen, fan_mode: "5" };
const states = [{ entity_id: "climate.buero", state: "off", attributes: attr }, { entity_id: "climate.fremd", state: "off", attributes: { ...attr, friendly_name: "Andere Marke" } }, { entity_id: "climate.lokal", state: "off", attributes: { ...attr, friendly_name: "Kann es schon", fan_modes: ["Auto", "Silence", "1"], fan_mode: "1" } }], calls = [];
ha.states = async () => states; ha.areas = async () => []; ha.state = async (id) => states.find((s) => s.entity_id === id); ha.callService = async (d, s, data) => { calls.push([d + "." + s, data]); };
ha.wsCall = async (t) => t === "config/device_registry/list" ? [{ id: "d1", manufacturer: "Daikin", connections: [["mac", "aa:bb:cc:00:11:22"]] }, { id: "d2", manufacturer: "Midea", connections: [["mac", "aa:bb:cc:00:11:33"]] }, { id: "d3", manufacturer: "Daikin", connections: [["mac", "aa:bb:cc:00:11:44"]] }]
  : { entities: [{ ei: "climate.buero", di: "d1" }, { ei: "climate.fremd", di: "d2" }, { ei: "climate.lokal", di: "d3" }] };
const warte = (ms) => new Promise((ja) => setTimeout(ja, ms)), von = async (id) => (await climate.list()).find((k) => k.id === id);

test.before(() => new Promise((ja) => modul.listen(0, "127.0.0.1", ja)));
test.after(() => modul.close());

test("Ohne gefundenes Modul bleibt alles wie bisher", async () => {
  const k = await von("climate.buero"); assert.deepEqual(k.fanModes, stufen); assert.equal(k.fan, "5");
  await assert.rejects(climate.control("climate.buero", "fan", "quiet"), /nicht möglich/); assert.equal(calls.length, 0);
});
test("Suche erkennt die Anlage an ihrer Kennung und merkt sich die Adresse", async () => {
  await daikin.suche(["127.0.0.1:1", "127.0.0.1:" + modul.address().port]);
  assert.deepEqual(JSON.parse(fs.readFileSync(path.join(DIR, "daikin.json"), "utf8")), { [MAC]: "127.0.0.1:" + modul.address().port });
});
test("„Flüster“ steht nach Auto in der Liste, die Stufe kommt frisch von der Anlage", async () => {
  await von("climate.buero"); await warte(120); const k = await von("climate.buero");
  assert.deepEqual(k.fanModes, ["auto", "quiet", "1", "2", "3", "4", "5"]); assert.equal(k.fan, "3");
});
test("Flüster stellt nur die Stufe um: Ein/Aus, Temperatur und Richtung bleiben", async () => {
  calls.length = 0; fragen.length = 0; await climate.control("climate.buero", "fan", "quiet");
  assert.ok(fragen.includes("/aircon/set_control_info?pow=0&mode=4&stemp=24.0&shum=0&f_rate=B&f_dir=1"), fragen.join("\n")); assert.equal(calls.length, 0); assert.equal((await von("climate.buero")).fan, "quiet");
  await climate.control("climate.buero", "fan", "auto"); assert.equal(zustand.f_rate, "A"); assert.equal((await von("climate.buero")).fan, "auto"); assert.equal(calls.length, 0);
});
test("Nimmt die Anlage nichts an: normale Stufen gehen über Home Assistant, Flüster meldet es ehrlich", async () => {
  taub = true; calls.length = 0; await climate.control("climate.buero", "fan", "4"); assert.deepEqual(calls, [["climate.set_fan_mode", { entity_id: "climate.buero", fan_mode: "4" }]]);
  await assert.rejects(climate.control("climate.buero", "fan", "quiet"), /Heimnetz/); assert.equal(calls.length, 1); taub = false;
});
test("Andere Marken und Anlagen, die Silence schon melden, bleiben unberührt", async () => {
  assert.deepEqual((await von("climate.fremd")).fanModes, stufen); assert.deepEqual((await von("climate.lokal")).fanModes, ["Auto", "Silence", "1"]);
  calls.length = 0; fragen.length = 0; await climate.control("climate.lokal", "fan", "Silence"); assert.deepEqual(calls, [["climate.set_fan_mode", { entity_id: "climate.lokal", fan_mode: "Silence" }]]); assert.equal(fragen.length, 0);
});
test("Sprachbefehl „ganz leise“ landet auch bei der Flüsterstufe", async () => {
  const house = require("../src/house"), alt = house.checkControl; house.checkControl = () => "climate"; calls.length = 0;
  try { const r = await require("../src/tools").run("control", { entity_id: "climate.buero", service: "set_fan_mode", fan_mode: "leise" }, {}); assert.equal(r.ok, true, JSON.stringify(r)); assert.equal(zustand.f_rate, "B"); assert.equal(calls.length, 0);
    await require("../src/tools").run("control", { entity_id: "climate.lokal", service: "set_fan_mode", fan_mode: "quiet" }, {}); assert.equal(calls[0][1].fan_mode, "Silence"); }
  finally { house.checkControl = alt; }
});
test("Entfeuchten kennt nur Auto: dann kein Flüster", async () => {
  attr.fan_modes = ["auto"]; assert.deepEqual((await von("climate.buero")).fanModes, ["auto"]); attr.fan_modes = stufen;
});
