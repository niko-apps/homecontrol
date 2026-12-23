// Eigenes Passwort je Person, Anmeldung in der App, Handys bleiben Handys
"use strict";
process.env.HOMECONTROL_DATA_DIR = require("fs").mkdtempSync(require("os").tmpdir() + "/hc-login-");
const test = require("node:test");
const assert = require("node:assert");
const http = require("node:http");
const core = require("../src/core"), ha = require("../src/ha"), H = require("../src/house"), phones = require("../src/phones");
core.saveSettings({ apiSecret: "haupt-test-1", lockAttempts: 50 });
ha.persons = async () => [{ id: "person.papa", name: "Papa", home: true }, { id: "person.kind", name: "Kind", home: false }];
H.savePermissions({ default: "member", persons: { "person.papa": { role: "admin" }, "person.kind": { role: "child" } }, groups: H.BASE_GROUPS });
const { handle } = require("../src/server");
const L = require("../src/logins");
require("../src/floorplan").view = async () => ({});
let base, server;
test.before(async () => {
  server = http.createServer((q, s) => handle(q, s).catch((e) => { s.writeHead(e.status || 500, { "content-type": "application/json" }); s.end(JSON.stringify({ error: e.message })); }));
  await new Promise((r) => server.listen(0, "127.0.0.1", r)); base = "http://127.0.0.1:" + server.address().port;
});
test.after(() => server.close());
const call = async (method, path, body, token, phone) => {
  const r = await fetch(base + path, { method, headers: { "content-type": "application/json", ...(token ? { "x-homecontrol-token": token } : {}), ...(phone ? { "x-homecontrol-phone": phone } : {}) }, body: body ? JSON.stringify(body) : undefined });
  return { code: r.status, body: await r.json().catch(() => ({})) };
};
const login = (person_id, password, phone_id) => call("POST", "/login", { person_id, password, phone_id });
const PAPA = "handy-papa-0001", KIND = "handy-kind-0001", MAIN = "haupt-test-1";

test("Liste für die Anmeldung zeigt nur Kennung und Namen", async () => {
  const r = await call("GET", "/login/persons");
  assert.equal(r.code, 200);
  assert.deepEqual(r.body.persons, [{ id: "person.papa", name: "Papa" }, { id: "person.kind", name: "Kind" }]);
});
test("Eigenes Passwort: richtig meldet an, falsch und fremd nicht", async () => {
  L.setPassword("person.papa", "papa-geheim"); L.setPassword("person.kind", "kind-geheim");
  assert.equal((await login("person.kind", "falsch-falsch", KIND)).code, 401);
  assert.equal((await login("person.papa", "kind-geheim", KIND)).code, 401);
  assert.equal((await login("person.gibtsnicht", "kind-geheim", KIND)).code, 401);
  const r = await login("person.kind", "kind-geheim", KIND);
  assert.equal(r.code, 200); assert.equal(r.body.admin, false); assert.equal(r.body.person.name, "Kind"); assert.ok(r.body.token.length > 30);
});
test("Kind kommt nicht in die Verwaltung, auch nicht mit fremder Handy-Kennung", async () => {
  const papa = (await login("person.papa", "papa-geheim", PAPA)).body.token, kind = (await login("person.kind", "kind-geheim", KIND)).body.token;
  assert.equal((await call("GET", "/api/admin/secret", null, kind)).code, 403);
  assert.equal((await call("GET", "/api/admin/secret", null, kind, PAPA)).code, 403);
  assert.equal((await call("GET", "/floorplan", null, kind, PAPA)).body.canEdit, false);
  assert.equal((await call("GET", "/floorplan", null, papa)).body.canEdit, true);
  assert.equal((await call("GET", "/api/admin/secret", null, papa)).code, 200);
});
test("Beim Anmelden für Anrufe zählt die angemeldete Person, nicht was das Handy behauptet", async () => {
  const kind = (await login("person.kind", "kind-geheim", KIND)).body.token;
  assert.equal((await call("POST", "/voip/register", { phone_id: PAPA, phone_name: "Schlau", person_id: "person.papa", token: "a".repeat(64) }, kind)).code, 200);
  assert.equal(phones.get(PAPA), null);
  assert.equal(phones.get(KIND).personId, "person.kind"); assert.notEqual(phones.get(KIND).kind, "tablet");
});
test("Passwort ändern oder Handy entfernen meldet das Handy ab", async () => {
  let t = (await login("person.kind", "kind-geheim", KIND)).body.token;
  L.setPassword("person.kind", "neues-geheim");
  assert.equal((await call("GET", "/floorplan", null, t)).code, 401);
  assert.equal((await login("person.kind", "kind-geheim", KIND)).code, 401);
  t = (await login("person.kind", "neues-geheim", KIND)).body.token;
  assert.equal((await call("GET", "/floorplan", null, t)).code, 200);
  const papa = (await login("person.papa", "papa-geheim", PAPA)).body.token;
  assert.equal((await call("POST", "/api/admin/phone", { id: KIND, delete: true }, papa)).code, 200);
  assert.equal((await call("GET", "/floorplan", null, t)).code, 401);
});
test("Haupt-Passwort gilt weiter, zu kurze Passwörter nicht, gespeichert wird nur ein Hash", async () => {
  const r = await login("person.papa", MAIN, PAPA);
  assert.equal(r.code, 200); assert.equal(r.body.admin, true);
  assert.equal((await call("GET", "/api/admin/secret", null, MAIN)).code, 200);
  assert.throws(() => L.setPassword("person.kind", "kurz"), /mindestens 6/);
  const file = require("fs").readFileSync(core.dataPath("logins.json"), "utf8");
  for (const s of ["papa-geheim", "neues-geheim", r.body.token]) assert.ok(!file.includes(s));
});
test("Nur Admins vergeben Passwörter", async () => {
  const papa = (await login("person.papa", "papa-geheim", PAPA)).body.token, kind = (await login("person.kind", "neues-geheim", KIND)).body.token;
  assert.equal((await call("POST", "/api/admin/person-password", { person: "person.papa", password: "gehackt-123" }, kind)).code, 403);
  assert.equal((await call("POST", "/api/admin/person-password", { person: "person.kind", password: "von-papa-1" }, papa)).code, 200);
  assert.equal((await login("person.kind", "von-papa-1", KIND)).code, 200);
  assert.equal((await call("POST", "/api/admin/person-password", { person: "person.kind", password: null }, papa)).code, 200);
  assert.equal((await login("person.kind", "von-papa-1", KIND)).code, 401);
});
test("Eine Person darf mehrere Handys haben", () => {
  core.writeJSON("phones.json", []);
  phones.register({ phone_id: "zwei-aaaa-1", phone_name: "Duo", person_id: "person.papa", token: "a".repeat(64) });
  phones.register({ phone_id: "zwei-bbbb-2", phone_name: "iPad", person_id: "person.papa", token: "b".repeat(64) });
  assert.deepEqual(phones.phonesOf("person.papa").map((p) => p.id), ["zwei-aaaa-1", "zwei-bbbb-2"]);
});
test("Neu installierte App: der alte Eintrag desselben Handys geht im neuen auf", () => {
  const relay = { url: "https://relay.example", device_id: "c".repeat(32), secret: "s".repeat(64) };
  core.writeJSON("phones.json", []);
  phones.register({ phone_id: "alt-aaaa-1", phone_name: "Duo", person_id: "person.papa", relay });
  phones.update("alt-aaaa-1", { notify: false });
  phones.register({ phone_id: "neu-bbbb-2", phone_name: "Duo", person_id: "", relay: { ...relay, device_id: "d".repeat(32) } });
  const l = phones.list();
  assert.equal(l.length, 1); assert.equal(l[0].id, "neu-bbbb-2"); assert.equal(l[0].personId, "person.papa"); assert.equal(l[0].notify, false);
});
