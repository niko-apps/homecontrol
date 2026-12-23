// Home Control – © 2026 Niko.T (github.com/niko-apps) · MIT-Lizenz
// Klima-Hersteller: bekannte Marken, Suche in der ganzen Liste von Home Assistant, eigene Einträge; Farbe des Fensterglases
"use strict";
process.env.HOMECONTROL_DATA_DIR = require("fs").mkdtempSync(require("os").tmpdir() + "/hc-klima-");
const test = require("node:test"), assert = require("node:assert"), ha = require("../src/ha"), K = require("../src/klimahersteller");
ha.wsCall = async (t) => t === "config_entries/get" ? [{ domain: "daikin_onecta" }, { domain: "hue" }] : { core: { integration: { samsung: { name: "Samsung", integrations: { samsungtv: { name: "Smart TV", config_flow: true }, alt: { name: "Alt", config_flow: false } } }, carrier: { name: "Carrier", integration_type: "virtual", supported_by: "midea" }, gree: { name: "Gree Climate", config_flow: true }, "böse<b>": { name: "X", config_flow: true } } }, custom: { integration: { daikin_onecta: { name: "Daikin Onecta", config_flow: true } } } };
test("bekannte Hersteller, eingerichtet und über HACS", async () => {
  const v = await K.view(""), f = (d) => v.liste.find((x) => x.domain === d); assert.ok(v.liste.length > 35); assert.strictEqual(f("daikin_onecta").da, true); assert.strictEqual(f("daikin_onecta").bereit, true); assert.strictEqual(f("panasonic_cc").bereit, false); assert.strictEqual(f("gree").da, false); assert.deepStrictEqual(v.treffer, []);
  assert.strictEqual(new Set(K.BEKANNT.map((b) => b[1])).size, K.BEKANNT.length, "keine Kennung doppelt"); for (const [, d, r] of K.BEKANNT) { assert.match(d, /^[a-z][a-z0-9_]+$/); if (r) assert.match(r, /^[\w.-]+\/[\w.-]+$/); }
});
test("Suche in der ganzen Liste", async () => {
  assert.deepStrictEqual((await K.view("sams")).treffer.map((x) => [x.name, x.domain]), [["Samsung – Smart TV", "samsungtv"]]); assert.deepStrictEqual((await K.view("carrier")).treffer.map((x) => x.domain), ["midea"]); assert.deepStrictEqual((await K.view("böse")).treffer, []);
});
test("eigene Hersteller anlegen und entfernen", async () => {
  K.dazu({ name: "Klima Keller", domain: "klima_keller" }); K.dazu({ name: "Ohne Kennung" }); assert.throws(() => K.dazu({ name: "x" }), /Namen/); assert.throws(() => K.dazu({ name: "Bös", domain: "../weg" }), /Kennung/);
  assert.deepStrictEqual((await K.view("")).eigene.map((e) => [e.name, e.domain]), [["Klima Keller", "klima_keller"], ["Ohne Kennung", ""]]); K.weg("Klima Keller"); assert.strictEqual((await K.view("")).eigene.length, 1);
});
test("ohne Verbindung zu Home Assistant bleibt die Liste da", async () => { K._leer(); ha.wsCall = async () => { throw new Error("weg"); }; const v = await K.view("sams"); assert.ok(v.liste.length > 35); assert.strictEqual(v.katalog, 0); });
test("Fensterglas: Farbe speichern, zurück auf klar, Unsinn abgelehnt", () => {
  const L = require("../src/looks"); assert.strictEqual(L.setHausfarbe({ glassColor: "#2F5F86" }).glass, "#2f5f86"); assert.strictEqual(L.setHausfarbe({ shutterColor: "#ffffff" }).glass, "#2f5f86"); assert.throws(() => L.setHausfarbe({ glassColor: "blau" }), /Farbe/); assert.strictEqual(L.setHausfarbe({ glassColor: "" }).glass, "");
  L.setIcon("switch.a", "mac-mini"); assert.strictEqual(L.load().icons["switch.a"], "mac-mini"); assert.throws(() => L.setIcon("switch.a", "../x"), /Symbol/); L.setIcon("switch.a", ""); assert.strictEqual(L.load().icons["switch.a"], undefined);
});
