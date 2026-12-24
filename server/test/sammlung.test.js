// Home Control – © 2026 Niko.T (github.com/niko-apps) · MIT-Lizenz
// Bildersammlung und Produktsuche: speichern, ändern, löschen, Grenzen, Listen lesen, Schutz vor Adressen im Heimnetz.
"use strict";
const os = require("os"), fs = require("fs"), path = require("path"); process.env.HOMECONTROL_DATA_DIR = fs.mkdtempSync(path.join(os.tmpdir(), "hc-sammlung-"));
const test = require("node:test"), assert = require("node:assert/strict");
const S = require("../src/sammlung"), P = require("../src/produkte"), L = require("../src/looks"), { dataPath } = require("../src/core"), { oeffentlich, adresse, liesZ, liesT, ausSeite, auspacken, ART, leeren } = P._test;
const PNG = Buffer.concat([Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]), Buffer.alloc(300, 7)]), DATA = "data:image/png;base64," + PNG.toString("base64");

test("Bild speichern, benutzen, ändern und löschen", () => {
  const e = S.speichern({ name: "  Hue <b>Go</b> ", art: "licht", punkte: [[.5, .3], [2, -1]], groesse: 900, kraft: 40, richtung: "unten", farbe: "#FFaa00", verh: .8, data: DATA });
  assert.match(e.id, /^[0-9a-f]{10}$/); assert.equal(e.name, "Hue  b Go /b"); assert.deepEqual(e.punkte, [[.5, .3], [1, 0]]); assert.equal(e.groesse, 100); assert.equal(e.farbe, "#ffaa00"); assert.deepEqual(S.bild(e.id), { data: PNG, type: "image/png" });
  L.setDevice("light.a", "f_" + e.id); L.setDevice("light.b", "lamp"); assert.deepEqual(S.fuer(["f_" + e.id, "lamp"]).map((x) => x.id), [e.id]); assert.deepEqual(S.fuer(["lamp"]), []);
  const n = S.speichern({ id: e.id, name: "Neu", art: "led", punkte: [[.2, .2]] }); assert.equal(n.name, "Neu"); assert.equal(n.typ, "png"); assert.ok(n.v > e.v); assert.equal(n.verh, .8); assert.equal(S.liste().length, 1);
  assert.deepEqual(S.loeschen(e.id), ["light.a"]); assert.equal(L.load().devices["light.a"], undefined); assert.equal(L.load().devices["light.b"], "lamp"); assert.equal(S.bild(e.id), null); assert.equal(fs.readdirSync(dataPath("sammlung")).length, 0);
});
test("Ungültiges wird abgewiesen", () => {
  assert.throws(() => S.speichern({ name: "", art: "nur", data: DATA }), /Namen/); assert.throws(() => S.speichern({ name: "x", art: "licht", punkte: [], data: DATA }), /antippen/); assert.throws(() => S.speichern({ name: "x", art: "bild", punkte: [[0, 0]], data: DATA }), /antippen/);
  for (const d of [null, "data:image/svg+xml;base64,PHN2Zz4=", "data:image/png;base64," + Buffer.alloc(300).toString("base64"), "data:image/webp;base64," + PNG.toString("base64")]) assert.throws(() => S.speichern({ name: "x", art: "nur", data: d }), /ungültig/);
  assert.throws(() => S.speichern({ id: "../../etc", name: "x", art: "nur" }), /nicht mehr/); assert.equal(S.bild("../settings"), null); assert.throws(() => S.loeschen("nix"), /nicht mehr/);
});
test("Nur öffentliche Adressen", () => {
  for (const ip of ["127.0.0.1", "10.1.2.3", "192.168.178.20", "172.20.0.1", "100.96.1.1", "169.254.169.254", "0.0.0.0", "224.0.0.1", "::1", "::", "fe80::1", "fd00::1", "::ffff:192.168.178.20", "2002:c0a8:b214::1", "64:ff9b::c0a8:b214"]) assert.equal(oeffentlich(ip), false, ip);
  for (const ip of ["1.1.1.1", "93.184.216.34", "2606:4700::1111"]) assert.equal(oeffentlich(ip), true, ip);
  for (const u of ["http://192.168.178.20/", "http://localhost/", "http://homeassistant/", "http://ha.local/x", "http://[::1]/", "http://2130706433/", "http://0x7f.1/", "https://a.de:8123/", "file:///etc/passwd", "ftp://a.de/", "https://u:p@a.de/"]) assert.throws(() => adresse(u), /nicht erlaubt/, u);
  assert.equal(adresse("/b.png", "https://a.de/x/y").href, "https://a.de/b.png");
});
test("Ein Name, der ins Heimnetz zeigt, wird beim Verbinden abgewiesen", async () => {
  const dns = require("dns"), alt = dns.lookup; dns.lookup = (h, o, cb) => cb(null, [{ address: "192.168.178.20", family: 4 }]);
  try { await assert.rejects(P._web.hole("http://boese.example/"), /nicht erlaubt/); } finally { dns.lookup = alt; }
});
const Zeile = (m, v, d) => `{\n\t\t"model": "${m}",\n\t\t"vendor": "${v}",\n\t\t"addedAt": "2026",\n\t\t"description": "${d}",\n\t\t"image": "../images/devices/${m.replace(/\//g, "-")}.png",\n\t\t"exposes": ["x"]\n\t},`;
test("Listen lesen und durchsuchen", async () => {
  const js = "window.L = [" + Zeile("DS-K02D/DS-K02E", "Aqara", "Aqara Shutter Switch H2 EU") + Zeile("7602031P7", "Philips", "Hue Go") + Zeile("G2015", "IKEA", "PILSKOTT floor lamp") + Array.from({ length: 120 }, (_, i) => Zeile("X" + i, "Firma", "Sensor \\\"gut\\\"")).join("") + "]";
  const tj = `{"templates":[{ "name": "Shelly Plug S", "model": "SHPLG-S", "type": "Plug", "template": Module 1, "image": "/assets/device_images/shelly_plug_S.webp" }, { "name": "Böse", "model": "", "type": "Plug", "image": "javascript:alert(1)" },` + Array.from({ length: 120 }, (_, i) => `{ "name": "T${i}", "model": "", "type": "Light", "image": "https://a.de/${i}.png" }`).join(",") + "]}";
  assert.deepEqual(liesZ(js)[0], ["DS-K02D/DS-K02E", "Aqara", "Aqara Shutter Switch H2 EU", "DS-K02D-DS-K02E"]); assert.equal(liesZ(js)[5][2], 'Sensor "gut"'); assert.ok(!liesT(tj).some((x) => /Böse/.test(x[1])));
  const alt = P._web.hole, geholt = []; leeren(); P._web.hole = async (u) => { geholt.push(u); return { url: u, data: /supported-devices/.test(u) ? Buffer.from('<link href="/assets/README-Ab_1-x.js">') : /README/.test(u) ? Buffer.from(js) : /templates\.json/.test(u) ? Buffer.from(tj) : PNG }; };
  try {
    let r = await P.suche("Aqara DS-K02E"); assert.equal(r.liste.length, 1); assert.equal(r.liste[0].bild, "z:DS-K02D-DS-K02E"); assert.equal(geholt.length, 3);
    r = await P.suche("ikea Stehlampe"); assert.equal(r.liste[0].modell, "G2015"); r = await P.suche("shelly plug s"); assert.equal(r.liste[0].bild, "t:/assets/device_images/shelly_plug_S.webp"); r = await P.suche("philips hue go nachtblau"); assert.equal(r.genau, false); assert.equal(r.liste[0].modell, "7602031P7"); assert.equal((await P.suche("gibtsnicht")).liste.length, 0); assert.equal(geholt.length, 3, "Listen nur einmal laden");
    assert.equal((await P.bild("z:7602031P7")).type, "image/png"); assert.equal(geholt.at(-1), "https://www.zigbee2mqtt.io/images/devices/7602031P7.png"); await assert.rejects(P.bild("z:../../x"), /Unbekannt/); await assert.rejects(P.bild("t:/etc/passwd"), /Unbekannt/); await assert.rejects(P.bild("file:///x"), /Unbekannt/);
  } finally { P._web.hole = alt; }
});
test("Produktseite: Bilder und Name", async () => {
  const h = `<title>Shop</title><meta property="og:title" content="Lampe &amp; mehr"><meta content="/gross.jpg?a=1&amp;b=2" property='og:image'><script type="application/ld+json">{"@graph":[{"@type":"Product","name":"Hue Go","brand":{"name":"Philips"},"image":["https://cdn.a.de/1.png"]}]}</script><img src="data:image/gif;base64,xx"><img width="40" src="/klein.png"><img srcset="/s.png 300w, /l.png 1200w" src="/s.png"><img src="http://192.168.178.20/geheim.png"><img src="/logo.svg">`;
  assert.deepEqual(ausSeite(h, "https://a.de/p/1"), { name: "Hue Go", hersteller: "Philips", bilder: ["https://a.de/gross.jpg?a=1&b=2", "https://cdn.a.de/1.png", "https://a.de/l.png"] });
  assert.equal(auspacken("https://www.google.com/imgres?imgurl=https%3A%2F%2Fa.de%2Fb.jpg&x=1"), "https://a.de/b.jpg"); assert.equal(ART(Buffer.from("<html>" + "x".repeat(80))), null); assert.equal(ART(PNG), "image/png");
  const alt = P._web.hole; try { P._web.hole = async () => { throw Object.assign(new Error("x"), { status: 403 }); }; await assert.rejects(P.link("https://shop.de/x"), /füge es hier ein/); P._web.hole = async (u) => ({ url: u, data: PNG }); assert.equal((await P.link("https://a.de/b.png")).liste[0].bild, "u:https://a.de/b.png"); P._web.hole = async (u) => ({ url: u, data: Buffer.from("<html>" + " ".repeat(90)) }); await assert.rejects(P.link("https://a.de/"), /kein Bild/); } finally { P._web.hole = alt; }
});
