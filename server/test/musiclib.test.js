// Home Control – © 2026 Niko.T (github.com/niko-apps) · MIT-Lizenz
"use strict";
process.env.HOMECONTROL_DATA_DIR = require("fs").mkdtempSync(require("os").tmpdir() + "/hc-lib-");
const test = require("node:test");
const assert = require("node:assert");
const core = require("../src/core");
const sound = require("../src/sound");

// Music Assistant: zwei private Spotify-Konten (Niko, Mia) + Radio ohne Besitzer
const PROV = [
  { instance_id: "spotify--N", domain: "spotify", access: { owner: "uN", sharing: "private", shared_users: [] } },
  { instance_id: "spotify--L", domain: "spotify", access: { owner: "uL", sharing: "private", shared_users: [] } },
  { instance_id: "radiobrowser", domain: "radiobrowser", access: {} },
];
const pl = (id, name, prov) => ({ uri: "library://playlist/" + id, name, media_type: "playlist", provider_mappings: [{ provider_instance: prov }],
  metadata: { images: [{ type: "thumb", path: "https://i.scdn.co/x" + id, remotely_accessible: true }] } });
const ITEMS = [pl(1, "Nikos Mix", "spotify--N"), pl(2, "Toms Mix", "spotify--L"), pl(3, "Alle Favoriten", "builtin"),
  { uri: "library://playlist/4", name: "Eigenes Bild", media_type: "playlist", provider_mappings: [{ provider_instance: "builtin" }], metadata: { images: [{ type: "thumb", path: "/x", remotely_accessible: false, proxy_id: "abcdef0123456789" }] } }];
const calls = [];
sound.maApi = async (cmd, args) => {
  calls.push(cmd);
  if (cmd === "config/providers") return PROV;
  if (cmd === "music/playlists/library_items") return ITEMS;
  if (cmd === "music/search") return { playlists: ITEMS, artists: [], albums: [], tracks: [], radio: [] };
  return null;
};
core.saveSettings({ maToken: "x".repeat(30), maPeople: { "person.niko": "uN", "hv.tom": "uL" } });
const M = require("../src/music");

test("Bibliothek kommt direkt aus Music Assistant (auch private Konten)", async () => {
  const all = await M.library({ type: "playlist" });
  assert.equal(all.length, 4);
  assert.ok(calls.includes("music/playlists/library_items"));
  assert.equal(all[0].image, "https://i.scdn.co/x1");
  assert.equal(all[3].image, "api/admin/music/img?id=abcdef0123456789");
});
test("Pro Person nur eigene Spotify-Playlists und gemeinsame", async () => {
  const tom = (await M.library({ type: "playlist", person: "hv.tom" })).map((x) => x.name);
  assert.deepEqual(tom, ["Toms Mix", "Alle Favoriten", "Eigenes Bild"]);
  const niko = (await M.library({ type: "playlist", person: "person.niko" })).map((x) => x.name);
  assert.deepEqual(niko, ["Nikos Mix", "Alle Favoriten", "Eigenes Bild"]);
  const gast = (await M.library({ type: "playlist", person: "person.gast" })).map((x) => x.name);
  assert.deepEqual(gast, ["Alle Favoriten", "Eigenes Bild"]);
});
test("Suche filtert genauso", async () => {
  const r = await M.searchAll("mix", "hv.tom");
  assert.deepEqual(r.playlists.map((x) => x.name), ["Toms Mix", "Alle Favoriten", "Eigenes Bild"]);
});

// ---------- Abspielen im Namen der richtigen Person ----------
const ha = require("../src/ha");
const played = [], haCalls = [];
const oldApi = sound.maApi;
let maFail = null;
sound.maApi = async (cmd, args) => {
  if (cmd === "music/item_by_uri") { const it = ITEMS.find((x) => x.uri === args.uri); if (!it) throw new Error("Music Assistant: not found"); return it; }
  if (cmd === "player_queues/play_media") { if (maFail) throw maFail; played.push(args); return null; }
  return oldApi(cmd, args);
};
ha.state = async (id) => ({ entity_id: id, attributes: id === "media_player.kueche" ? { active_queue: "RINCON_K" } : {} });
ha.wsCall = async (type, x) => (type === "config/entity_registry/get" && x.entity_id === "media_player.bad" ? { platform: "music_assistant", unique_id: "RINCON_B" } : { platform: "sonos", unique_id: "x" });
ha.callService = async (d, s, data) => { haCalls.push([d, s, data]); return {}; };

test("Abspielen läuft direkt über Music Assistant und im Namen des Konto-Besitzers", async () => {
  await M.playOn({ entity: "media_player.kueche", uri: "library://playlist/1", type: "playlist" });
  assert.deepEqual(played.at(-1), { queue_id: "RINCON_K", media: "library://playlist/1", option: "replace", user: "uN" });
  await M.playOn({ entity: "media_player.bad", uri: "library://playlist/2", type: "playlist" });
  assert.equal(played.at(-1).queue_id, "RINCON_B"); assert.equal(played.at(-1).user, "uL");
  assert.equal(haCalls.length, 0);
});
test("Gemeinsame Musik braucht keinen Besitzer", async () => {
  await M.playOn({ entity: "media_player.kueche", uri: "library://playlist/3" });
  assert.equal("user" in played.at(-1), false);
});
test("Gewählte Person: eigene Musik ja, fremde private Musik nein", async () => {
  await M.playOn({ entity: "media_player.kueche", uri: "library://playlist/2", person: "hv.tom" });
  assert.equal(played.at(-1).user, "uL");
  const n = played.length;
  await assert.rejects(M.playOn({ entity: "media_player.kueche", uri: "library://playlist/1", person: "hv.tom" }), /privaten Konto/);
  await assert.rejects(M.playOn({ entity: "media_player.kueche", uri: "library://playlist/1", person: "person.gast" }), /privaten Konto/);
  await assert.rejects(M.playOn({ entity: "media_player.kueche", uri: "spotify://track/unbekannt", person: "person.gast" }), /zuordnen/);
  assert.equal(played.length, n);
});
test("Box ohne Music Assistant geht weiter über Home Assistant", async () => {
  await M.playOn({ entity: "media_player.nur_sonos", uri: "library://playlist/3", type: "playlist" });
  assert.equal(haCalls.at(-1)[1], "play_media");
});
test("Langsamer Start ist kein Fehler, echte Fehler kommen verständlich an", async () => {
  maFail = Object.assign(new Error("Music Assistant ist gerade nicht erreichbar."), { code: "timeout" });
  assert.deepEqual(await M.playOn({ entity: "media_player.kueche", uri: "library://playlist/3" }), { slow: true });
  maFail = new Error("Music Assistant: No playable item found to start playback");
  await assert.rejects(M.playOn({ entity: "media_player.kueche", uri: "library://playlist/3" }), /nichts Abspielbares/);
  maFail = new Error("Music Assistant: tom does not have access to player RINCON_K");
  await assert.rejects(M.playOn({ entity: "media_player.kueche", uri: "library://playlist/3" }), /darf auf dieser Box/);
  maFail = null;
});
test("Musikdienste zählen nach Konto statt nach Adresse", async () => {
  const s = await M.services();
  assert.deepEqual(s.spotify, { accounts: 2, playlists: 2 });
});
