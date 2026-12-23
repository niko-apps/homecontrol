// Home Control – © 2026 Niko.T (github.com/niko-apps) · MIT-Lizenz
// Home Control – Tests mit nachgebautem Home Assistant (keine echten Geräte).
"use strict";
const test = require("node:test");
const assert = require("node:assert");
const fs = require("fs");
const os = require("os");
const path = require("path");

process.env.HOMECONTROL_DATA_DIR = fs.mkdtempSync(path.join(os.tmpdir(), "hv-test-"));
delete process.env.SUPERVISOR_TOKEN;

// Nachgebautes Home Assistant
const calls = [];
const fakeStates = {
  "light.flur": { state: "on", attributes: { friendly_name: "Flur" } },
  "lock.haustuer": { state: "locked", attributes: { friendly_name: "Haustür" } },
  "sensor.aussen": { state: "7", attributes: { unit_of_measurement: "°C" } },
  "person.anna": { state: "home", attributes: { friendly_name: "Anna", user_id: "u1" } },
  "person.ben": { state: "not_home", attributes: { friendly_name: "Ben" } },
};
const haPath = require.resolve("../src/ha");
require.cache[haPath] = { id: haPath, filename: haPath, loaded: true, exports: {
  states: async () => Object.entries(fakeStates).map(([entity_id, s]) => ({ entity_id, last_changed: "2026-12-17T10:00:00Z", ...s })),
  state: async (id) => ({ entity_id: id, ...fakeStates[id] }),
  callService: async (d, s, data) => { calls.push(`${d}.${s} ${data.entity_id}`); return {}; },
  persons: async () => [{ id: "person.anna", name: "Anna", home: true, state: "home" }, { id: "person.ben", name: "Ben", home: false, state: "not_home" }],
  areas: async () => [], logbook: async () => [], onEvent: () => {}, request: async () => [], configured: () => true, liveConnected: () => true,
} };

const house = require("../src/house");
const tools = require("../src/tools");
const tasks = require("../src/tasks");
house.save({ light: [{ id: "light.flur", name: "Flur" }], lock: [{ id: "lock.haustuer", name: "Haustür" }], sensor: [{ id: "sensor.aussen", name: "Außen" }] });

test("Schloss per Sprache/Chat: gesperrt", async () => {
  const r = await tools.run("control", { entity_id: "lock.haustuer", service: "unlock" });
  assert.match(r.error, /Face ID/);
  assert.equal(calls.length, 0);
});

test("Schloss in Aufgaben: immer gesperrt", async () => {
  const r = await tools.run("schedule_task", { action: "control", entity_id: "lock.haustuer", service: "unlock", delay_seconds: 60 });
  assert.match(r.error, /Aufgaben grundsätzlich gesperrt/);
  assert.equal(tasks.load().length, 0);
});

test("Unbekanntes Gerät und ungültiger Befehl", async () => {
  assert.match((await tools.run("control", { entity_id: "light.gibtsnicht", service: "turn_on" })).error, /nicht freigegeben/i);
  assert.match((await tools.run("control", { entity_id: "light.flur", service: "turn_on; rm" })).error, /Ungültiger Befehl/);
});

test("Licht schalten mit Helligkeit", async () => {
  const r = await tools.run("control", { entity_id: "light.flur", service: "turn_on", brightness_pct: 40, evil: 1 });
  assert.deepEqual(r, { ok: true });
  assert.equal(calls.pop(), "light.turn_on light.flur");
});

test("Kind darf nur Freigegebenes", async () => {
  house.savePermissions({ default: "member", persons: { "person.kid": { role: "child", allow: ["light.flur"] } } });
  assert.equal(house.canSee("person.kid", "sensor.aussen"), false);
  assert.equal(house.canControl("person.kid", "light.flur"), true);
  assert.equal(house.canControl("person.kid", "lock.haustuer"), false);
  assert.match((await tools.run("control", { entity_id: "sensor.aussen", service: "turn_on" }, { personId: "person.kid" })).error, /Keine Berechtigung/);
  assert.ok(!tools.systemPrompt({ personId: "person.kid" }).includes("sensor.aussen"));
});

test("Aufgaben: täglich, Bedingung, Verfall am Morgen, löschen", async () => {
  const a = await tools.run("schedule_task", { action: "control", entity_id: "light.flur", service: "turn_off", at: "23:59", repeat: "daily" });
  assert.ok(a.ok, JSON.stringify(a));
  const b = await tools.run("schedule_task", { action: "notify", text: "Kalt!", sensor: "sensor.aussen", below: 5 });
  assert.ok(b.ok && b.verfaellt, JSON.stringify(b));
  assert.equal((await tools.run("list_tasks", {})).tasks.length, 2);
  assert.ok((await tools.run("cancel_task", { id: a.id })).ok);
  assert.ok((await tools.run("cancel_task", { id: b.id })).ok);
  assert.equal(tasks.load().length, 0);
});

test("Bedingung löst erst bei Wechsel aus", async () => {
  fakeStates["sensor.aussen"].state = "3"; // schon unter 5 beim Anlegen
  const b = await tools.run("schedule_task", { action: "control", entity_id: "light.flur", service: "turn_off", sensor: "sensor.aussen", below: 5 });
  assert.ok(b.ok);
  const before = calls.length;
  for (let i = 0; i < 2; i++) { await new Promise((r) => setTimeout(r, 20)); await tasks.tick(true); }
  // primeNew läuft im Timer – hier von Hand: noch nicht „scharf“, also kein Auslösen
  assert.equal(calls.length, before);
  tasks.cancel(b.id);
});

test("Entfernung in km", () => {
  const d = tasks.distanceKm({ lat: 48.137, lon: 11.575 }, { lat: 48.180, lon: 11.575 });
  assert.ok(d > 4.5 && d < 5.0, String(d));
});
