// Home Control – © 2026 Niko.T (github.com/niko-apps) · MIT-Lizenz
// Adressen: ergänzen, ablehnen, prüfen, für die App
"use strict";
const fs = require("fs"), os = require("os"), path = require("path"), http = require("http"), test = require("node:test"), assert = require("node:assert");
process.env.HOMECONTROL_DATA_DIR ||= fs.mkdtempSync(path.join(os.tmpdir(), "hc-adressen-"));
const A = require("../src/adressen"), { saveSettings, settings } = require("../src/core");

test("Adresse: http:// und Port werden ergänzt, Unsinn wird abgelehnt", () => {
  for (const [ein, aus] of [["192.0.2.5", "http://192.0.2.5:8000"], [" http://192.0.2.5 ", "http://192.0.2.5:8000"], ["192.0.2.5:8123/lovelace?x=1", "http://192.0.2.5:8123"], ["http://192.0.2.5:80", "http://192.0.2.5"],
    ["https://haus.example/", "https://haus.example"], ["https://haus.example:8443", "https://haus.example:8443"], ["", ""], [null, ""]]) assert.strictEqual(A.normal(ein, 8000), aus, String(ein));
  for (const x of ["kein name", "ftp://192.0.2.5", "http://jemand:geheim@192.0.2.5", "javascript:alert(1)", "http://", "<b>"]) assert.strictEqual(A.normal(x, 8000), null, x);
});
test("Adresse: die App bekommt nur, was eingetragen ist", async () => {
  saveSettings({ remoteUrl: "" }); assert.strictEqual(A.fuerApp(), null);
  const p = Number(settings().port); saveSettings({ remoteUrl: `http://100.64.0.10:${p}` });
  assert.deepStrictEqual(A.fuerApp(), { host: "100.64.0.10", port: p, https: false }); assert.strictEqual((await A.info()).app, true);
  saveSettings({ remoteUrl: "https://haus.example" }); assert.deepStrictEqual(A.fuerApp(), { host: "haus.example", port: 443, https: true }); assert.strictEqual((await A.info()).app, false);
  saveSettings({ remoteUrl: "" });
});
test("Adresse: nur Tailscale-Adressen werden gemerkt", async () => {
  A.merke("192.0.2.5:8000"); assert.strictEqual((await A.info()).gesehen, ""); A.merke("100.128.0.1:8000"); assert.strictEqual((await A.info()).gesehen, "");
  A.merke("100.64.0.10:8000"); assert.strictEqual((await A.info()).gesehen, "http://100.64.0.10:8000"); A.merke("192.0.2.5:8000"); assert.strictEqual((await A.info()).gesehen, "http://100.64.0.10:8000");
});
test("Adresse prüfen: Home Control, anderes Gerät, keine Antwort", async () => {
  const auf = (fn) => new Promise((r) => { const s = http.createServer(fn).listen(0, "127.0.0.1", () => r(s)); }), url = (s) => "http://127.0.0.1:" + s.address().port;
  const hc = await auf((q, a) => a.end(JSON.stringify({ ok: true, app: "Home Control", engine: "node", version: "9.9.9" }))), fremd = await auf((q, a) => { a.statusCode = 404; a.end("<html>"); }), stumm = await auf(() => {});
  try {
    assert.deepStrictEqual(await A.pruefe(url(hc)), { stand: "ok", version: "9.9.9" }); assert.strictEqual((await A.pruefe(url(fremd))).stand, "anders");
    assert.strictEqual((await A.pruefe(url(stumm), 300)).stand, "aus"); assert.strictEqual((await A.pruefe("kein name")).stand, "ungueltig");
  } finally { for (const s of [hc, fremd, stumm]) { s.closeAllConnections(); s.close(); } }
  assert.strictEqual((await A.pruefe(url({ address: () => ({ port: 9 }) }), 800)).stand, "aus");
});

test("Sichere Adresse: Cloud oder eigene https-Adresse, sonst leer", async () => {
  const seiten = { config: { url_path: "config", config: null }, x: { url_path: "local_homecontrol", config: { addon: "local_homecontrol" } } };
  const ha = (netz, p = seiten) => ({ wsCall: async (t) => (t === "network/url" ? netz : p) }), frage = (...a) => { A._vergiss(); return A.sicher(ha(...a)); };
  assert.equal(await frage({ cloud: "https://beispiel.ui.nabu.casa", external: null }), "https://beispiel.ui.nabu.casa/local_homecontrol");
  assert.equal(await frage({ cloud: null, external: "https://haus.example/" }), "https://haus.example/local_homecontrol");
  assert.equal(await frage({ cloud: null, external: "http://haus.example" }), "", "ohne https kein Mikrofon");
  assert.equal(await frage({ cloud: "https://beispiel.ui.nabu.casa" }, { config: seiten.config }), "", "kein Add-on");
  assert.equal(await frage({ cloud: "https://beispiel.ui.nabu.casa" }, { x: { url_path: "../boese", config: { addon: "local_homecontrol" } } }), "");
  A._vergiss(); assert.equal(await A.sicher({ wsCall: async () => { throw new Error("weg"); } }), "", "Fehler wird nicht gemerkt");
  assert.equal(await A.sicher(ha({ cloud: "https://beispiel.ui.nabu.casa" })), "https://beispiel.ui.nabu.casa/local_homecontrol");
});
test("Sichere Seite selbst eingetragen: nur https, mit Pfad, geht vor der automatischen", async () => {
  assert.equal(A.sichereSeite(" https://haus.example/homecontrol/ "), "https://haus.example/homecontrol"); assert.equal(A.sichereSeite("haus.example"), "https://haus.example"); assert.equal(A.sichereSeite(""), "");
  for (const x of ["http://haus.example", "https://a:b@haus.example", "javascript:alert(1)", "https://haus.example/<b>", "https://"]) assert.equal(A.sichereSeite(x), null, x);
  const ha = { wsCall: async (t) => (t === "network/url" ? { cloud: "https://beispiel.ui.nabu.casa" } : { x: { url_path: "local_homecontrol", config: { addon: "local_homecontrol" } } }) };
  require("../src/core").saveSettings({ sicherUrl: "https://haus.example" }); A._vergiss(); assert.equal(await A.sicher(ha), "https://haus.example"); assert.equal(await A.sicher(ha, true), "https://beispiel.ui.nabu.casa/local_homecontrol", "die automatische bleibt abfragbar"); require("../src/core").saveSettings({ sicherUrl: "" });
});
