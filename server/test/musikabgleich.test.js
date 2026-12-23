// Home Control – © 2026 Niko.T (github.com/niko-apps) · MIT-Lizenz
// Musik: Konten auswählen, Abgleich von Hand und im Takt, Playlists aus der Sonos-App
"use strict";
process.env.HOMECONTROL_DATA_DIR = require("fs").mkdtempSync(require("os").tmpdir() + "/hc-musik-");
const test = require("node:test"), assert = require("node:assert"), core = require("../src/core"), ha = require("../src/ha"), sound = require("../src/sound");
core.saveSettings({ maToken: "test-token" }); const rufe = [], dienste = [];
const PL = [["Eigene", "spotify--A", true], ["Gefolgt", "spotify--A", false], ["Von Mama", "spotify--B", true]].map(([name, i, e]) => ({ uri: "library://playlist/" + name, name, media_type: "playlist", is_editable: e, provider_mappings: [{ provider_instance: i, provider_domain: "spotify" }] }));
let kaputt = false;
sound.maApi = async (c, a) => { rufe.push([c, a]); if (c === "music/sync" && kaputt) throw new Error("Spotify bremst"); if (c === "config/providers") return ["A", "B"].map((x) => ({ instance_id: "spotify--" + x, domain: "spotify", enabled: true, access: { owner: "u" + x, sharing: "private" } })); if (c === "auth/users") return [{ user_id: "uA", username: "papa", display_name: "Papa", role: "admin" }, { user_id: "uB", username: "mama", display_name: "Mama", role: "user" }]; if (c === "music/playlists/library_items") return PL; return []; };
ha.persons = async () => [{ id: "person.papa", name: "Papa" }, { id: "person.mama", name: "Mama" }];
ha.template = async () => JSON.stringify({ ma: [["media_player.kueche_2", "Küche"]], sonos: [["media_player.kueche", "Küche"]] });
const F = { favorites: [["object.container.playlistContainer"], ["object.item.audioItem.audioBroadcast"]] }, k = (title, id, type, play) => ({ title, media_content_id: id, media_content_type: type, can_play: !!play, can_expand: !play, thumbnail: id === "FV:2/3" ? "https://bild/x.png" : null });
ha.wsCall = async (t, x) => { if (t === "config_entries/get") return [{ entry_id: "m", state: "loaded" }]; if (t !== "media_player/browse_media") return []; assert.equal(x.entity_id, "media_player.kueche"); if (x.media_content_type === "favorites") return { children: F.favorites.map(([i]) => k(i, i, "favorites_folder")) }; if (x.media_content_id === "SQ:") return { children: [k("Kinderlieder", "SQ:4", "playlist", true), k("Autofahrt", "SQ:30", "playlist", true)] }; return { children: x.media_content_id.includes("Broadcast") ? [k("Küstenradio", "FV:2/3", "favorite_item_id", true)] : [k("Kinderlieder", "SQ:4", "favorite_item_id", true)] }; };
ha.callService = async (...a) => { dienste.push(a); return {}; };
const A = require("../src/musikabgleich"), M = require("../src/music");
test("Quellen mit Namen der Besitzer und die Sonos-App", async () => { assert.deepEqual((await A.view()).quellen.map((q) => [q.id, q.name, q.dienst, q.an]), [["spotify--A", "Papa", "Spotify", true], ["spotify--B", "Mama", "Spotify", true], ["sonos", "", "Sonos-App", true]]); });
test("Sonos-Playlists stehen in der Bibliothek, jede nur einmal", async () => {
  const l = await M.library({ sonos: true }); assert.deepEqual(l.map((x) => x.name), ["Eigene", "Gefolgt", "Von Mama", "Autofahrt", "Kinderlieder"]); assert.deepEqual(l[0].von, ["spotify--A"]); assert.equal(l[1].eigen, false); assert.equal((await M.library({})).length, 3, "ohne Wunsch keine Sonos-Playlists");
  assert.deepEqual((await M.library({ sonos: true, type: "radio" })).map((x) => [x.name, x.image]), [["Küstenradio", "https://bild/x.png"]]); assert.equal((await M.library({ type: "sonos" })).length, 3);
});
test("Sonos-Playlist spielt direkt auf der Sonos-Box", async () => {
  const [l] = (await M.library({ type: "sonos" })).filter((x) => x.name === "Kinderlieder"); await M.playOn({ entity: "media_player.kueche_2", uri: l.uri, type: l.type }); assert.deepEqual(dienste.pop(), ["media_player", "play_media", { entity_id: "media_player.kueche", media_content_id: "SQ:4", media_content_type: "favorite_item_id" }]);
  const [r] = await M.library({ sonos: true, type: "radio" }); await M.playOn({ entity: "media_player.kueche", uri: r.uri }); assert.equal(dienste.pop()[2].media_content_id, "FV:2/3");
  await assert.rejects(() => M.playOn({ entity: "media_player.fernseher", uri: l.uri }), /Sonos-Boxen/); assert.equal(A.sonosZiel("sonos://böse/x"), null);
});
test("Konto abwählen: überall weg und nicht mehr abgeglichen", async () => {
  A.setze({ quelle: "spotify--B", an: false }); assert.deepEqual((await M.library({ sonos: true })).map((x) => x.name), ["Eigene", "Gefolgt", "Autofahrt", "Kinderlieder"]); rufe.length = 0; await A.jetzt(); assert.deepEqual(rufe.filter((r) => r[0] === "music/sync"), [["music/sync", { providers: ["spotify--A"] }]]);
  A.setze({ quelle: "sonos", an: false }); assert.equal((await M.library({ type: "sonos" })).length, 0); A.setze({ quelle: "sonos", an: true }); A.setze({ quelle: "spotify--B", an: true }); rufe.length = 0; await A.jetzt("playlist"); assert.deepEqual(rufe.find((r) => r[0] === "music/sync")[1].media_types, ["playlist"]);
});
test("Takt speichern, Unsinn abgelehnt, Fehler sichtbar", async () => {
  assert.equal((await A.view()).takt, 60); A.setze({ takt: 5 }); assert.equal((await A.view()).takt, 5); assert.throws(() => A.setze({ takt: 1 }), /Takt/); assert.throws(() => A.setze({ quelle: "../x", an: true }), /Quelle/);
  kaputt = true; await assert.rejects(() => A.jetzt(), /bremst/); assert.match((await A.view()).error, /bremst/); await A.jetzt("playlist"); kaputt = false; await A.jetzt(); assert.equal((await A.view()).error, null);
});
