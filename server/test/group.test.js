// Home Control – © 2026 Niko.T (github.com/niko-apps) · MIT-Lizenz
// Zimmer dazu/weg: immer über den Chef der Gruppe – Home Assistant wird nur nachgespielt, nichts wird geschaltet
"use strict";
process.env.HOMECONTROL_DATA_DIR = require("fs").mkdtempSync(require("os").tmpdir() + "/hc-grp-");
const test = require("node:test");
const assert = require("node:assert");
const ha = require("../src/ha");
const calls = []; let members = [];
ha.state = async () => ({ attributes: { group_members: members } });
ha.callService = async (d, s, data) => { calls.push([s, data.entity_id, data.group_members]); };
const M = require("../src/music");
const run = async (id, want, now) => { members = now; calls.length = 0; await M.control({ entity: id, action: "group", value: want }); return calls.slice(); };

test("Zimmer dazu über einen Mitspieler → join beim Chef, niemand fliegt raus", async () => {
  const c = await run("media_player.kind", ["media_player.buro", "media_player.kind", "media_player.wohnzimmer"], ["media_player.buro", "media_player.kind"]);
  assert.deepEqual(c, [["join", "media_player.buro", ["media_player.wohnzimmer"]]]);
});
test("Zimmer heraus → nur dieses unjoin", async () => {
  const c = await run("media_player.buro", ["media_player.buro"], ["media_player.buro", "media_player.kind", "media_player.bad"]);
  assert.deepEqual(c, [["unjoin", "media_player.kind", undefined], ["unjoin", "media_player.bad", undefined]]);
});
test("„Nur hier“ an einem Mitspieler → alle außer Chef lösen, Box spielt allein", async () => {
  const c = await run("media_player.kind", [], ["media_player.buro", "media_player.kind"]);
  assert.deepEqual(c, [["unjoin", "media_player.kind", undefined]]);
});
test("Hauptregler: alle Boxen um gleich viel, Abstände bleiben, Grenzen 0–100", async () => {
  const set = {}; ha.callService = async (d, s, data) => { set[data.entity_id] = Math.round(data.volume_level * 100); };
  M.setCalibration({ min: 0 });
  await M.control({ entity: "media_player.buro", action: "groupVolume", value: 5, base: { "media_player.buro": 20, "media_player.kind": 10, "media_player.bad": 98 } });
  assert.deepEqual(set, { "media_player.buro": 25, "media_player.kind": 15, "media_player.bad": 100 });
  await M.control({ entity: "media_player.buro", action: "groupVolume", value: -15, base: { "media_player.buro": 20, "media_player.kind": 10 } });
  assert.equal(set["media_player.kind"], 0); assert.equal(set["media_player.buro"], 5);
});
test("Hauptregler ganz leise und wieder lauter: die alten Abstände kommen zurück", async () => {
  const st = { "media_player.buro": 10, "media_player.wohnzimmer": 5 };
  ha.callService = async (d, s, data) => { st[data.entity_id] = Math.round(data.volume_level * 100); };
  ha.states = async () => Object.entries(st).map(([id, v]) => ({ entity_id: id, state: "playing", attributes: { friendly_name: id, volume_level: v / 100, group_members: Object.keys(st) } }));
  ha.wsCall = async () => []; M.setCalibration({ min: 0 });
  const base = async () => Object.fromEntries((await M.view()).speakers.map((s) => [s.id, s.wish ?? s.volume]));
  const move = async (value, zero) => M.control({ entity: "media_player.buro", action: "groupVolume", value, zero, base: await base() });
  await move(5); assert.deepEqual(st, { "media_player.buro": 15, "media_player.wohnzimmer": 10 });
  await move(-12); assert.deepEqual(st, { "media_player.buro": 3, "media_player.wohnzimmer": 0 });
  await move(10); assert.deepEqual(st, { "media_player.buro": 13, "media_player.wohnzimmer": 8 });
  await move(-11, true); assert.deepEqual(st, { "media_player.buro": 0, "media_player.wohnzimmer": 0 });
  await move(11); assert.deepEqual(st, { "media_player.buro": 13, "media_player.wohnzimmer": 8 });
  await M.control({ entity: "media_player.wohnzimmer", action: "volume", value: 0 });   // von Hand auf 0 → gilt als echte 0
  assert.equal((await M.view()).speakers.find((s) => s.id === "media_player.wohnzimmer").wish, undefined);
});
