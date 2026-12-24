// Home Control – © 2026 Niko.T (github.com/niko-apps) · MIT-Lizenz
// Rollladen einstellen: Laufzeit, wirkliche Mitte, Umrechnung an einer Stelle
"use strict";
process.env.HOMECONTROL_DATA_DIR = require("fs").mkdtempSync(require("os").tmpdir() + "/hc-rollo-");
const test = require("node:test"), assert = require("node:assert"), http = require("http");
const R = require("../src/rollo"), core = require("../src/core"), ha = require("../src/ha");

test("Ohne Einstellung bleibt alles, wie es ist", () => {
  const s = { entity_id: "cover.a", state: "open", attributes: { current_position: 37 } }; assert.strictEqual(R.lesen(s), s); assert.equal(R.zuGeraet("cover.a", 37), 37); assert.deepStrictEqual(R.schreiben({ entity_id: "cover.a", position: 37 }), [{ entity_id: "cover.a", position: 37 }]);
});
test("Mitte bei 62: 50 % fährt auf 62, ganz zu und ganz auf bleiben, hin und zurück stimmt", () => {
  R.setze("cover.b", { mitte: 62 }); assert.equal(R.zuGeraet("cover.b", 50), 62); assert.equal(R.zuGeraet("cover.b", 0), 0); assert.equal(R.zuGeraet("cover.b", 100), 100); assert.equal(R.vomGeraet("cover.b", 62), 50);
  let vor = -1; for (let p = 0; p <= 100; p++) { const g = R.zuGeraet("cover.b", p); assert.ok(g >= vor); vor = g; assert.ok(Math.abs(R.vomGeraet("cover.b", g) - p) <= 1, p); }
  const s = { entity_id: "cover.b", state: "open", attributes: { current_position: 62, x: 1 } }, n = R.lesen(s); assert.equal(n.attributes.current_position, 50); assert.equal(n.attributes.x, 1); assert.equal(s.attributes.current_position, 62, "das Original bleibt");
  assert.deepStrictEqual(R.schreiben({ entity_id: ["cover.a", "cover.b"], position: 50 }).map((d) => [d.entity_id, d.position]), [["cover.a", 50], ["cover.b", 62]]);
});
test("Speichern, Löschen und falsche Werte", () => {
  assert.deepStrictEqual(R.setze("cover.c", { auf: 21.46, ab: 19 }), { auf: 21.5, ab: 19 }); R._neu(); assert.deepStrictEqual(R.von("cover.c"), { auf: 21.5, ab: 19 }, "liegt in rollo.json");
  assert.deepStrictEqual(R.setze("cover.c", { mitte: 50 }), { auf: 21.5, ab: 19 }, "50 ist keine Abweichung"); R.setze("cover.c", { auf: null, ab: null }); assert.equal(R.von("cover.c"), null);
  for (const [id, b] of [["light.a", { auf: 9 }], ["cover.c", { auf: 1 }], ["cover.c", { ab: 900 }], ["cover.c", { mitte: 5 }], ["cover.c", { mitte: "x" }], ["cover.../x", { auf: 9 }]]) assert.throws(() => R.setze(id, b), undefined, id); assert.equal(R.von("__proto__"), null);
});
test("Lesen und Fahren über Home Assistant rechnen um, das Einstellen selbst nicht", async () => {
  const calls = [], srv = http.createServer((q, a) => { let b = ""; q.on("data", (c) => (b += c)); q.on("end", () => { if (q.method === "POST") calls.push([q.url, JSON.parse(b)]); a.setHeader("content-type", "application/json"); a.end(q.url === "/api/states" ? JSON.stringify([{ entity_id: "cover.b", state: "open", attributes: { current_position: 62 } }]) : q.url.startsWith("/api/states/") ? JSON.stringify({ entity_id: "cover.b", state: "open", attributes: { current_position: 81 } }) : "[]"); }); });
  await new Promise((r) => srv.listen(0, "127.0.0.1", r)); core.saveSettings({ haUrl: "http://127.0.0.1:" + srv.address().port, haToken: "test" });
  try {
    assert.equal((await ha.states())[0].attributes.current_position, 50); assert.equal((await ha.state("cover.b")).attributes.current_position, 75);
    await ha.callService("cover", "set_cover_position", { entity_id: ["cover.a", "cover.b"], position: 50 }); assert.deepStrictEqual(calls.map((c) => [c[1].entity_id, c[1].position]).sort(), [["cover.a", 50], ["cover.b", 62]]); calls.length = 0;
    await R.fahre("cover.b", { service: "set_cover_position", position: 54 }); await R.fahre("cover.b", { service: "stop_cover" }); assert.deepStrictEqual(calls, [["/api/services/cover/set_cover_position", { entity_id: "cover.b", position: 54 }], ["/api/services/cover/stop_cover", { entity_id: "cover.b" }]]);
    await assert.rejects(R.fahre("cover.b", { service: "reload" })); await assert.rejects(R.fahre("lock.tuer", { service: "open_cover" }));
  } finally { srv.closeAllConnections(); srv.close(); }
});
test("Schalter erkennen: für den Aqara H2 gibt es eigene Schritte", async () => {
  const alt = ha.wsCall; ha.wsCall = async (t, x) => (t === "config/entity_registry/get" ? { device_id: x.entity_id === "cover.b" ? "d1" : null } : [{ id: "d1", manufacturer: "Aqara", model: "Shutter switch H2 EU", model_id: "DS-K02D" }]);
  assert.deepStrictEqual(await R.ansicht("cover.b"), { id: "cover.b", modell: "Aqara Shutter switch H2 EU", hilfe: "aqara_h2", werte: { mitte: 62 } }); assert.equal((await R.ansicht("cover.z")).hilfe, "");
  ha.wsCall = async () => { throw new Error("weg"); }; assert.equal((await R.ansicht("cover.b")).modell, "", "ohne Home Assistant geht das Fenster trotzdem auf"); ha.wsCall = alt;
});
