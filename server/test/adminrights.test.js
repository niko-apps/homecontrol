// Home Control – © 2026 Niko.T (github.com/niko-apps) · MIT-Lizenz
// Verwaltung schaltet mit vollen Rechten, auch wenn die Standard-Gruppe (unbekannte Personen) fast nichts darf.
"use strict";
process.env.SUPERVISOR_TOKEN = "test";   // Ingress gibt es nur im Add-on
process.env.HOMECONTROL_DATA_DIR = require("fs").mkdtempSync(require("os").tmpdir() + "/hc-admin-");
const test = require("node:test");
const assert = require("node:assert");
const H = require("../src/house"), ha = require("../src/ha"), X = require("../src/extras"), V = require("../src/homeview"), A = require("../src/automations"), S = require("../src/server");
const calls = [];
ha.callService = async (d, s, b) => { calls.push([d, s, b.entity_id]); };
ha.states = async () => [{ entity_id: "light.bett", state: "on", attributes: { supported_color_modes: ["brightness"], friendly_name: "Bett" } }];
ha.areas = async () => [{ id: "s", name: "Schlafzimmer", entities: ["light.bett"] }];
ha.technicalIds = async () => new Set();
ha.persons = async () => [{ id: "person.chef", name: "Chef", userId: "u1", home: true }, { id: "person.kind", name: "Kind", userId: "u2", home: true }];
for (const id of ["light.bett", "lock.tuer"]) H.setEntity(id, { name: id });
const groups = H.cleanGroups([...H.BASE_GROUPS.filter((g) => g.admin), { id: "wenig", name: "Neu", base: "none" }]);
H.savePermissions({ default: "wenig", persons: { "person.chef": { role: "admin" } }, groups });
const ingress = (user) => ({ headers: { "x-ingress-path": "/x", "x-remote-user-id": user }, socket: { remoteAddress: "172.30.32.2" } });

test("Unbekannte dürfen weiter nichts, die Verwaltung darf dimmen, Stimmungen und Szenen setzen", async () => {
  await assert.rejects(X.setBrightness(null, "light.bett", 40), /Keine Berechtigung/);
  calls.length = 0;
  await X.setBrightness(H.ADMIN, "light.bett", 40);
  await X.setMode(H.ADMIN, Object.keys(X.MODES)[0]);
  await X.roomScene(H.ADMIN, "kino", ["light.bett"]);
  await V.control(H.ADMIN, { entity_id: "light.bett", service: "turn_on", level: 60 }, { admin: true });
  assert.equal(calls.length, 4);
});
test("Eine Automation läuft auch, wenn die Standard-Gruppe das Gerät nicht schalten darf", async () => {
  const a = A.upsert({ name: "Gute Nacht", actions: [{ entity: "light.bett", do: "off" }], triggers: [] });
  const r = await A.run(a.id, "Test"); assert.deepEqual(r.errors, []); assert.equal(r.ok, true);
});
test("Türschlösser bleiben auch für die Verwaltung hinter Face ID und in Aufgaben gesperrt", () => {
  assert.throws(() => H.checkControl(H.ADMIN, "lock.tuer", "unlock"), /Face ID/); assert.throws(() => H.checkControl(H.ADMIN, "lock.tuer", "unlock", { task: true }), /grundsätzlich gesperrt/);
});
test("Den Verwaltungs-Ausweis kann niemand von außen vortäuschen", () => {
  for (const x of ["*admin*", "ADMIN", "Verwaltung", String(H.ADMIN), JSON.parse(JSON.stringify(H.ADMIN) || "null")]) assert.equal(H.rightsOf(x).admin, false);
  assert.equal(H.rightsOf(H.ADMIN).admin, true); assert.equal(H.rightsOf(null).admin, false);
});
test("Wer handelt: Admin bekommt volle Rechte, ein anderer HA-Benutzer nur seine eigenen", async () => {
  assert.equal(await S.actor(ingress("u1")), H.ADMIN);
  assert.equal(await S.actor(ingress("u2")), "person.kind");
  assert.equal(await S.actor(ingress("fremd")), null);
});
