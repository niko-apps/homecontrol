// Home Control – © 2026 Niko.T (github.com/niko-apps) · MIT-Lizenz
// Abmelden, eigenes Passwort ändern, Personen ohne Gruppe, abgemeldete Wand-Tablets
"use strict";
const fs = require("fs"), os = require("os"), path = require("path");
process.env.HOMECONTROL_DATA_DIR = fs.mkdtempSync(path.join(os.tmpdir(), "hc-konto-"));
const test = require("node:test"), assert = require("node:assert");
const core = require("../src/core"), house = require("../src/house"), logins = require("../src/logins"), phones = require("../src/phones"), konto = require("../src/konto");
const rechte = (id, r) => { const p = house.permissions(); p.persons[id] = r; house.savePermissions(p); };
for (const [id, area] of [["light.kueche", "Küche"], ["light.kind", "Kinderzimmer"], ["climate.kind", "Kinderzimmer"], ["lock.tuer", "Flur"], ["camera.hof", "Hof"]]) house.setEntity(id, { name: id, area });

test("Passwort ändern geht nur mit Erlaubnis und altem Passwort, das eigene Handy bleibt angemeldet", () => {
  logins.setPassword("person.kind", "altes-geheim"); rechte("person.kind", { role: "member" });
  const hier = logins.issue("person.kind", "handy-0001"), dort = logins.issue("person.kind", "handy-0002"), who = { personId: "person.kind", personName: "Kind", phoneId: "handy-0001" };
  assert.throws(() => konto.passwort(who, { alt: "altes-geheim", neu: "neues-geheim" }, hier), /darfst du nicht/);
  assert.strictEqual(konto.view(who, { eigen: true }).passwort, false);
  rechte("person.kind", { role: "member", password: true }); assert.strictEqual(konto.view(who, { eigen: true }).passwort, true);
  assert.throws(() => konto.passwort(who, { alt: "falsch", neu: "neues-geheim" }, hier), (e) => /bisherige/.test(e.message) && !!e.falsch);
  assert.throws(() => konto.passwort(who, { alt: "altes-geheim", neu: "kurz" }, hier), /mindestens/);
  assert.throws(() => konto.passwort(who, { alt: "altes-geheim", neu: "altes-geheim" }, hier), /anderes/);
  konto.passwort(who, { alt: "altes-geheim", neu: "neues-geheim" }, hier);
  assert.ok(logins.check("person.kind", "neues-geheim")); assert.ok(!logins.check("person.kind", "altes-geheim"));
  assert.ok(logins.session(hier)); assert.strictEqual(logins.session(dort), null);
  assert.strictEqual(house.rightsOf("person.chef").password, false); rechte("person.chef", { role: "admin" }); assert.strictEqual(house.rightsOf("person.chef").password, true);
});
test("Abmelden löscht nur den Schlüssel dieses Handys", () => {
  const a = logins.issue("person.kind", "handy-0003"), b = logins.issue("person.kind", "handy-0004");
  konto.abmelden({ personId: "person.kind", phoneId: "handy-0003" }, a); assert.strictEqual(logins.session(a), null); assert.ok(logins.session(b));
  assert.strictEqual(konto.view({}, { ingress: true }).knopf, false); assert.strictEqual(konto.view({}).knopf, true);
  core.saveSettings({ logoutPhone: false }); assert.strictEqual(konto.view({}).knopf, false); core.saveSettings({ logoutPhone: true });
});
test("Wand-Tablet: abmelden nur wenn eingeschaltet, anmelden mit Passwort der Person oder App-Passwort", () => {
  phones.register({ phone_id: "tablet-0001", name: "Flur", platform: "android", kind: "tablet" }); phones.update("tablet-0001", { personId: "person.kind", kind: "tablet" });
  const who = { personId: "person.kind", personName: "Kind", phoneId: "tablet-0001" };
  assert.strictEqual(konto.view(who).knopf, false); assert.throws(() => konto.abmelden(who, ""), /ausgeschaltet/);
  core.saveSettings({ logoutTablet: true }); konto.abmelden(who, ""); assert.strictEqual(konto.view(who).abgemeldet, true);
  assert.throws(() => konto.anmelden(who, { passwort: "falsch" }), (e) => e.status === 403 && !!e.falsch); assert.strictEqual(konto.view(who).abgemeldet, true);
  konto.anmelden(who, { passwort: "neues-geheim" }); assert.strictEqual(konto.view(who).abgemeldet, false);
  konto.abmelden(who, ""); konto.anmelden(who, { passwort: core.settings().apiSecret }); assert.strictEqual(konto.view(who).abgemeldet, false);
  require("../src/tablets").setPin("4711"); konto.abmelden(who, ""); assert.throws(() => konto.anmelden(who, { passwort: "4712" }), /PIN falsch/); konto.anmelden(who, { passwort: "4711" }); assert.strictEqual(konto.view(who).abgemeldet, false);
});
test("Ohne Gruppe: nichts erlaubt außer dem, was bei der Person steht", () => {
  rechte("person.frei", { role: "-" }); for (const id of ["light.kueche", "lock.tuer", "camera.hof"]) assert.strictEqual(house.canSee("person.frei", id), false, id);
  const r = house.rightsOf("person.frei"); assert.deepStrictEqual([r.admin, r.tasks, r.automations, r.delete, r.locks, r.cameras, r.password], [false, false, false, false, false, false, false]);
  rechte("person.frei", { role: "-", rooms: { Kinderzimmer: { "*": "use" } } }); assert.ok(house.canControl("person.frei", "light.kind")); assert.ok(house.canControl("person.frei", "climate.kind")); assert.strictEqual(house.canSee("person.frei", "light.kueche"), false);
  assert.ok(!house.cleanGroups([{ id: "-", name: "Trick" }]).some((g) => g.id === "-"), "eine echte Gruppe darf nicht so heißen");
});
test("Herauslösen aus der Gruppe ändert erst einmal nichts", () => {
  for (const role of ["member", "child", "guest"]) {
    rechte("person.x", { role, rooms: { Hof: { "*": "off" } } }); const vorher = house.rightsTable({ person: "person.x" }).devices.map((d) => [d.id, d.level]), may = (({ tasks, automations, delete: d, locks, cameras }) => [tasks, automations, d, locks, cameras])(house.rightsOf("person.x"));
    rechte("person.x", house.loesen("person.x")); assert.deepStrictEqual(house.rightsTable({ person: "person.x" }).devices.map((d) => [d.id, d.level]), vorher, role);
    const n = house.rightsOf("person.x"); assert.deepStrictEqual([n.tasks, n.automations, n.delete, n.locks, n.cameras], may, role); assert.strictEqual(n.role, "-");
  }
});
test("Kind in der Familie darf weniger als die Mutter, die Gruppe bleibt gleich", () => {
  rechte("person.mutter", { role: "member" }); rechte("person.kind2", { role: "member", rooms: { Küche: { "*": "see" }, Flur: { "*": "off" } } });
  assert.ok(house.canControl("person.mutter", "light.kueche")); assert.ok(!house.canControl("person.kind2", "light.kueche")); assert.ok(house.canSee("person.kind2", "light.kueche"));
  assert.deepStrictEqual(house.rightsTable({ person: "person.kind2" }).vergleich, { weniger: 2, mehr: 0 }); assert.deepStrictEqual(house.rightsTable({ person: "person.mutter" }).vergleich, { weniger: 0, mehr: 0 });
});
