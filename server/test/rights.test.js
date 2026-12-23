// Home Control – © 2026 Niko.T (github.com/niko-apps) · MIT-Lizenz
// Home Control – Tests für Gruppen, Sperrzeiten und Sperre (Home Guard).
"use strict";
const test = require("node:test");
const assert = require("node:assert");
const fs = require("fs");
const os = require("os");
const path = require("path");

process.env.HOMECONTROL_DATA_DIR = fs.mkdtempSync(path.join(os.tmpdir(), "hv-rights-"));
delete process.env.SUPERVISOR_TOKEN;
const house = require("../src/house");

test("Gruppen, Sperrzeiten und Sperre", () => {
  house.save({ light: [{ id: "light.flur", name: "Flur" }], lock: [{ id: "lock.haustuer", name: "Haustür" }], switch: [{ id: "switch.tv", name: "TV" }] });
  const p = house.permissions();
  assert.deepEqual(p.groups.map((g) => g.id), ["admin", "member", "child", "guest"], "Start-Gruppen aus den alten Rollen");

  // Eigene Gruppe „Teenager“: alles außer Kameras, am Wochenende keine Türen, nachts gar nichts
  p.groups = house.cleanGroups([...p.groups, { name: "Teenager", icon: "🎧", base: "all", categories: { camera: false },
    may: { tasks: true, automations: false }, rules: [{ cat: "lock", days: [0, 6], from: "00:00", to: "00:00" }, { cat: "*", days: [], from: "23:00", to: "06:00" }] }]);
  const teen = p.groups.find((g) => g.name === "Teenager");
  p.persons["person.a"] = { role: teen.id };
  p.persons["person.b"] = { role: "admin" };
  house.savePermissions(p);

  const sat = new Date(2026, 11, 19, 12, 0), mon = new Date(2026, 11, 21, 12, 0), night = new Date(2026, 11, 21, 2, 0);
  assert.match(house.blockedNow("person.a", "lock", sat), /Türen/);
  assert.equal(house.blockedNow("person.a", "lock", mon), null);
  assert.equal(house.blockedNow("person.a", "light", sat), null);
  assert.match(house.blockedNow("person.a", "light", night), /23:00–06:00/);
  // Sonntag 2 Uhr gehört zum Fenster ab Samstag 23 Uhr (Tage leer = jeden Tag)
  assert.match(house.blockedNow("person.a", "switch", new Date(2026, 11, 20, 2, 0)), /gesperrt/);
  assert.equal(house.blockedNow("person.b", "lock", sat), null, "Admin wird nie gesperrt");

  // Sperre per Knopf
  house.setBlock("person.a", 60);
  assert.match(house.blockedNow("person.a", "light", mon), /gesperrt bis/);
  assert.throws(() => house.checkControl("person.a", "light.flur", "turn_on"), /Home Guard/);
  assert.ok(house.accessLog().some((e) => e.kind === "denied" && e.person === "person.a"), "Abgelehnter Versuch steht im Protokoll");
  house.setBlock("person.a", "off");
  assert.equal(house.rightsOf("person.a").block, null);
  assert.throws(() => house.setBlock("person.b", 60), /Admins/);

  // Admin-Gruppe bleibt immer erhalten und darf alles
  const g2 = house.cleanGroups([{ id: "member", name: "Familie", base: "all" }]);
  assert.ok(g2[0].admin && g2[0].may.delete);
  assert.equal(house.rightsOf("person.a").automations, false);
});

test("Meldungen: Einstellungen werden geprüft, Ruhefenster über Mitternacht", () => {
  const a = house.cleanAlerts({ unlock: 1, denied: false, how: "call", quiet: [{ days: [6, 0], from: "22:00", to: "07:00", mode: "silent" }, { from: "kaputt", mode: "x" }] });
  assert.deepEqual(a, { unlock: true, denied: false, how: "call", quiet: [{ days: [0, 6], from: "22:00", to: "07:00", mode: "silent" }, { days: [], from: "00:00", to: "00:00", mode: "notify" }] });
  const sat23 = new Date(2026, 11, 19, 23, 0), sun3 = new Date(2026, 11, 20, 3, 0), mon3 = new Date(2026, 11, 21, 3, 0);
  const q = a.quiet[0];
  assert.equal(house.inWindow(q, sat23), true);
  assert.equal(house.inWindow(q, sun3), true, "Sonntag 3 Uhr gehört zur Samstagnacht");
  assert.equal(house.inWindow(q, mon3), true, "Montag 3 Uhr gehört zur Sonntagnacht");
  assert.equal(house.inWindow(q, new Date(2026, 11, 22, 3, 0)), false, "Dienstag 3 Uhr = Montagnacht, nicht gewählt");
});
