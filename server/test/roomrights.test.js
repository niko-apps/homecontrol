// Home Control – © 2026 Niko.T (github.com/niko-apps) · MIT-Lizenz
// Rechte je Raum, Geräteart und Gerät – und Grenzen für Lautstärke und Temperatur
"use strict";
process.env.HOMECONTROL_DATA_DIR = require("fs").mkdtempSync(require("os").tmpdir() + "/hc-room-");
const test = require("node:test");
const assert = require("node:assert");
const H = require("../src/house"), ha = require("../src/ha");
const AREAS = [{ id: "k", name: "Küche", entities: ["light.kueche", "climate.kueche", "media_player.kueche"] }, { id: "z", name: "Kinderzimmer", entities: ["light.kind", "media_player.kind", "cover.kind"] }, { id: "f", name: "Flur", entities: ["lock.haustuer", "camera.flur"] }];
for (const id of AREAS.flatMap((a) => a.entities)) H.setEntity(id, { name: id });
H.setAreaIndex(AREAS);
const set = (rights, group = {}) => { const p = { default: "member", persons: { kind: rights }, groups: H.cleanGroups([...H.BASE_GROUPS.filter((g) => g.id !== "child"), { ...H.BASE_GROUPS[2], ...group }]) }; H.savePermissions(p); };
const lv = (id) => H.levelOf("kind", id);

test("Ohne Raum-Regeln gilt alles wie vorher", () => {
  set({ role: "child" });
  assert.equal(lv("light.kueche"), "use"); assert.equal(lv("media_player.kind"), "use"); assert.equal(lv("cover.kind"), "off"); assert.equal(lv("lock.haustuer"), "off"); assert.equal(lv("camera.flur"), "off");
});
test("Nur das eigene Zimmer: alles andere ist unsichtbar", () => {
  set({ role: "child", rooms: { Kinderzimmer: { "*": "use" }, "*": { "*": "off" } } });
  assert.equal(lv("cover.kind"), "use"); assert.equal(lv("light.kueche"), "off"); assert.equal(H.canSee("kind", "light.kueche"), false);
  assert.throws(() => H.checkControl("kind", "light.kueche", "turn_on"), /Keine Berechtigung/); assert.equal(H.checkControl("kind", "light.kind", "turn_on"), "light");
});
test("Je Geräteart im Raum: Licht schalten, Klima nur sehen, Musik weg", () => {
  set({ role: "member", rooms: { Küche: { "*": "off", light: "use", climate: "see" } } });
  assert.equal(lv("light.kueche"), "use"); assert.equal(lv("climate.kueche"), "see"); assert.equal(lv("media_player.kueche"), "off"); assert.equal(lv("light.kind"), "use");
  assert.equal(H.canSee("kind", "climate.kueche"), true); assert.equal(H.canControl("kind", "climate.kueche"), false);
});
test("Einzelnes Gerät geht vor Raum, Person geht vor Gruppe", () => {
  set({ role: "child", rooms: { Küche: { light: "off" } }, devices: { "light.kueche": "see" } }, { rooms: { Küche: { "*": "use" } } });
  assert.equal(lv("light.kueche"), "see"); assert.equal(lv("climate.kueche"), "use");
});
test("Türschloss: ausdrücklich erlaubt geht, aber weiter nur mit Face ID", () => {
  set({ role: "child", rooms: { Flur: { lock: "use" } } });
  assert.equal(lv("lock.haustuer"), "use"); assert.throws(() => H.checkControl("kind", "lock.haustuer", "unlock"), /Face ID/);
  assert.equal(H.checkControl("kind", "lock.haustuer", "unlock", { faceId: true }), "lock");
});
test("Sperre und Unsinn: gesperrt bleibt gesperrt, falsche Stufen fallen weg", () => {
  assert.deepEqual(H.cleanRooms({ Küche: { light: "alles", quatsch: "use", media: "see" }, Leer: {} }), { Küche: { media: "see" } });
  assert.deepEqual(H.cleanDevices({ "light.a": "use", "böse id": "use", "light.b": 1 }), { "light.a": "use" });
  set({ role: "child", rooms: { Kinderzimmer: { "*": "use" } } }); H.setBlock("kind", 60); assert.equal(H.canControl("kind", "light.kind"), false);
});
test("Tabelle für die Oberfläche: Stufe je Raum und Art, eigene Einträge, Gruppe", () => {
  set({ role: "child", rooms: { Küche: { "*": "off" }, Flur: { lock: "see" } }, devices: { "light.kueche": "see" } });
  const t = H.rightsTable({ person: "kind" }), row = (n) => t.rows.find((x) => x.room === n);
  assert.equal(row("Küche").cats.light, "off"); assert.equal(row("Kinderzimmer").cats.light, "use"); assert.equal(row("Kinderzimmer").cats.cover, "off"); assert.equal(row("Flur").cats.lock, "see");
  assert.deepEqual(row("Küche").own, { "*": "off" }); assert.equal(row("Küche").cats.cover, undefined); assert.equal(row("").room, "");
  const d = t.devices.find((x) => x.id === "light.kueche"); assert.equal(d.level, "see"); assert.equal(d.own, true);
  assert.equal(H.rightsTable({ group: "child" }).rows.find((x) => x.room === "Küche").cats.light, "use"); assert.throws(() => H.rightsTable({ group: "gibtsnicht" }));
});
test("Grenzen: nicht lauter und nicht wärmer als erlaubt", async () => {
  set({ role: "member", limits: H.cleanLimits({ volumeMax: 40, tempMin: 24, tempMax: 18 }) });
  assert.deepEqual(H.applyLimits("kind", "volume_set", { volume_level: 0.9 }), { volume_level: 0.4 });
  assert.equal(H.applyLimits("kind", "set_temperature", { temperature: 30 }).temperature, 24); assert.equal(H.applyLimits("kind", "set_temperature", { temperature: 10 }).temperature, 18);
  const V = require("../src/homeview"); ha.state = async () => ({ attributes: { volume_level: 0.39 } });
  assert.deepEqual(await V.limited("kind", "media_player.kind", "volume_up", {}), { service: "volume_set", data: { volume_level: 0.4 } });
});
test("Musik: fremde Räume bleiben in der Gruppe, eigene Grenze gilt auch am Hauptregler", async () => {
  const V = require("../src/homeview"), M = require("../src/music"), seen = []; M.control = async (q) => { seen.push(q); };
  set({ role: "member", rooms: { Küche: { "*": "off" } }, limits: { volumeMax: 30 } });
  ha.state = async () => ({ attributes: { group_members: ["media_player.kind", "media_player.kueche"] } });
  await V.musicFor("kind", { entity: "media_player.kind", action: "group", value: [] }); assert.deepEqual(seen[0].value, ["media_player.kueche"]);
  await V.musicFor("kind", { entity: "media_player.kind", action: "groupVolume", value: 20, base: { "media_player.kind": 25, "media_player.kueche": 10 } }); assert.deepEqual(seen[1].base, { "media_player.kind": 10 });
  await assert.rejects(V.musicFor("kind", { entity: "media_player.kueche", action: "toggle" }));
});
