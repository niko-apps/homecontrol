// Home Control – © 2026 Niko.T (github.com/niko-apps) · MIT-Lizenz
"use strict";
process.env.HOMECONTROL_DATA_DIR = require("fs").mkdtempSync(require("os").tmpdir() + "/hc-acc-");
const test = require("node:test");
const assert = require("node:assert");
const ha = require("../src/ha");
const core = require("../src/core");
const sound = require("../src/sound");

// Music Assistant nachspielen
const calls = [];
let USERS = [{ user_id: "admin1", username: "niko", display_name: "Niko", role: "admin", player_filter: [], enabled: true }];
let SPOT = [];
let FLOW = { type: "external" };
const SUBMITTED = [];
let SLOW = 0;
sound.maApi = async (cmd, args = {}) => {
  calls.push([cmd, args]);
  switch (cmd) {
    case "auth/users": return USERS;
    case "auth/me": return { user_id: "admin1" };
    case "players/all": return [{ player_id: "RINCON_A", display_name: "Büro", provider: "sonos", type: "player" }, { player_id: "apX", display_name: "Büro", provider: "airplay", type: "player" }];
    case "config/providers": return SPOT;
    case "auth/user/create": USERS.push({ user_id: "u2", username: args.username, display_name: args.display_name, role: args.role, player_filter: args.player_filter }); return { user_id: "u2" };
    case "config/providers/setup": return { flow_id: "f1", url: "https://accounts.spotify.com/authorize?x=1" };
    case "config/flows/get": return FLOW;
    case "config/flows/submit": SUBMITTED.push(args.values); if (SLOW) await new Promise((r) => setTimeout(r, SLOW)); return args.values.use_developer_key === false ? { type: "finish", result: { instance_id: "spotify--FORM" } }
      : { type: "form", step_id: "developer_optin", last_step: true, entries: [{ key: "use_developer_key", type: "boolean", default_value: false, label: "Use dev key" }] };
    case "config/providers/set_access": return null;
    case "auth/token/create": return "tok_" + args.name;
    default: return null;
  }
};
ha.persons = async () => [{ id: "person.niko", name: "Niko" }, { id: "person.mia", name: "Mia" }];
require("../src/house").localPersons = () => [{ id: "hv.rafael", name: "Rafael", local: true }];
core.saveSettings({ maToken: "x".repeat(30) });
const A = require("../src/maaccounts");

test("Übersicht verknüpft vorhandene Konten über den Namen", async () => {
  const v = await A.view();
  assert.equal(v.people.find((p) => p.id === "person.niko").user.id, "admin1");
  assert.equal(v.people.find((p) => p.id === "person.mia").user, null);
  assert.equal(v.players[1].via, "AirPlay");
  assert.ok(v.people.some((p) => p.id === "hv.rafael"), "Personen nur aus Home Control gehören dazu");
});
test("Konto anlegen: Name, Rolle, nur bekannte Boxen, zufälliges Passwort", async () => {
  await A.create({ personId: "person.mia", role: "guest", players: ["RINCON_A", "fremd"] });
  const c = calls.find((x) => x[0] === "auth/user/create")[1];
  assert.equal(c.display_name, "Mia"); assert.equal(c.username, "mia"); assert.equal(c.role, "guest");
  assert.deepEqual(c.player_filter, ["RINCON_A"]); assert.ok(c.password.length >= 20);
  assert.equal(core.settings().maPeople["person.mia"], "u2");
  await assert.rejects(A.create({ personId: "person.mia", role: "chef" }));
});
test("Spotify: Link nur von Spotify, neues Konto gehört danach nur der Person", async () => {
  const r = await A.spotifyStart({ userId: "u2" });
  assert.match(r.url, /^https:\/\/accounts\.spotify\.com\//);
  assert.equal((await A.spotifyCheck({ flowId: "f1" })).done, false);
  SPOT = [{ instance_id: "spotify--NEU", domain: "spotify", access: { owner: null, sharing: "everyone", shared_users: [] } }];
  const d = await A.spotifyCheck({ flowId: "f1" });
  assert.equal(d.done, true);
  const sa = calls.filter((x) => x[0] === "config/providers/set_access").pop()[1];
  assert.deepEqual(sa, { instance_id: "spotify--NEU", sharing: "private", owner: "u2", shared_users: [], shared_playback: "never" });
});
test("Freigabe: ausgewählte Personen braucht mindestens eine, eigenes Admin-Konto nicht löschbar", async () => {
  await assert.rejects(A.spotifyAccess({ instanceId: "spotify--NEU", owner: "u2", sharing: "selected", users: [] }));
  await A.spotifyAccess({ instanceId: "spotify--NEU", owner: "u2", sharing: "selected", users: ["admin1", "u2", "fremd"] });
  assert.deepEqual(calls.filter((x) => x[0] === "config/providers/set_access").pop()[1].shared_users, ["admin1"]);
  await assert.rejects(A.remove({ userId: "admin1" }), /eigenes Admin-Konto/);
  assert.equal((await A.makeToken({ name: "Handy" })).token, "tok_Handy");
});

test("Spotify: Fragen von Music Assistant kommen in der Karte an und werden beantwortet", async () => {
  await A.spotifyStart({ userId: "u2" });
  FLOW = { type: "form", step_id: "playback_backend", entries: [{ key: "playback_backend", type: "string", required: true, default_value: "soloist",
    options: [{ title: "Soloist", value: "soloist" }, { title: "Librespot", value: "librespot" }] }] };
  const c = await A.spotifyCheck({ flowId: "f1" });
  assert.equal(c.done, false); assert.equal(c.step.type, "form"); assert.equal(c.step.entries[0].label, "Wie soll Spotify abspielen?");
  assert.equal(c.step.entries[0].value, "soloist"); assert.equal(c.step.entries[0].options.length, 2);
  const n = await A.spotifySubmit({ flowId: "f1", values: { playback_backend: "librespot" } });
  assert.equal(n.step.id, "developer_optin"); assert.equal(n.step.last, true);
  const d = await A.spotifySubmit({ flowId: "f1", values: { use_developer_key: false } });
  assert.equal(d.done, true);
  const sa = calls.filter((x) => x[0] === "config/providers/set_access").pop()[1];
  assert.equal(sa.instance_id, "spotify--FORM"); assert.equal(sa.owner, "u2"); assert.equal(sa.sharing, "private");
  FLOW = { type: "abort", reason: "premium_required" };
  await A.spotifyStart({ userId: "u2" });
  await assert.rejects(A.spotifyCheck({ flowId: "f1" }), /Premium/);
});

test("Spotify: langsames Music Assistant blockiert die Karte nicht", async () => {
  FLOW = { type: "form", step_id: "developer_optin", last_step: true, entries: [] };
  await A.spotifyStart({ userId: "u2" });
  SLOW = 5000;
  const t = Date.now();
  const r = await A.spotifySubmit({ flowId: "f1", values: { use_developer_key: false } });
  assert.ok(Date.now() - t < 4800); assert.equal(r.done, false); assert.equal(r.step.id, "sending");
  assert.equal((await A.spotifyCheck({ flowId: "f1" })).step.id, "sending");
  await new Promise((res) => setTimeout(res, 1500));
  const d = await A.spotifyCheck({ flowId: "f1" });
  assert.equal(d.done, true);
  SLOW = 0;
});
