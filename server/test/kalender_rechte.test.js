// Home Control – © 2026 Niko.T (github.com/niko-apps) · MIT-Lizenz
// Kalender über die Schnittstelle: Rechte je Person, Verwaltung nur für Admins, Serien, Geburtstage, Home-Assistant-Kalender, KI-Werkzeuge
"use strict";
process.env.TZ = "Europe/Berlin";
process.env.HOMECONTROL_DATA_DIR = require("fs").mkdtempSync(require("os").tmpdir() + "/hc-kalrechte-");
const test = require("node:test");
const assert = require("node:assert");
const http = require("node:http");
const core = require("../src/core"), ha = require("../src/ha"), H = require("../src/house");
const MAIN = "haupt-test-kalender-2";
core.saveSettings({ apiSecret: MAIN, lockAttempts: 50 });
ha.persons = async () => [{ id: "person.anna", name: "Anna", home: true }, { id: "person.ben", name: "Ben", home: true }, { id: "person.kind", name: "Kind", home: true }, { id: "person.gast", name: "Gast", home: false }];
H.savePermissions({ default: "member", persons: { "person.anna": { role: "admin" }, "person.ben": { role: "member" }, "person.kind": { role: "child" }, "person.gast": { role: "guest" } }, groups: H.BASE_GROUPS });
// Nachgebautes Home Assistant
const HA = { calls: [], list: [], features: 7, down: false };
ha.states = async () => [{ entity_id: "calendar.muell", state: "off", attributes: { friendly_name: "Müll", supported_features: HA.features } }, { entity_id: "light.x", state: "on", attributes: {} }];
ha.state = async (id) => { const s = (await ha.states()).find((x) => x.entity_id === id); if (!s) throw Object.assign(new Error("weg"), { status: 404 }); return s; };
ha.request = async (p) => { if (HA.down) throw new Error("weg"); HA.calls.push(["GET", p]); return p.startsWith("/calendars/") ? structuredClone(HA.list) : []; };
ha.callService = async (d, s, data) => { HA.calls.push([d + "." + s, data]); HA.list.push({ start: data.start_date ? { date: data.start_date } : { dateTime: data.start_date_time }, end: data.end_date ? { date: data.end_date } : { dateTime: data.end_date_time }, summary: data.summary, description: data.description || null, location: data.location || null, uid: "neu-" + HA.list.length, recurrence_id: null, rrule: null }); };
ha.wsCall = async (type, x) => { HA.calls.push([type, x]); if (type.endsWith("/delete")) HA.list = HA.list.filter((e) => !(e.uid === x.uid && (!x.recurrence_id || e.recurrence_id === x.recurrence_id))); return null; };
const { handle } = require("../src/server");
const L = require("../src/logins"), K = require("../src/calendar"), T = require("../src/tools");
let base, server; const tok = {};
test.before(async () => {
  server = http.createServer((q, s) => handle(q, s).catch((e) => { s.writeHead(e.status || 500, { "content-type": "application/json" }); s.end(JSON.stringify({ error: e.message })); }));
  await new Promise((r) => server.listen(0, "127.0.0.1", r)); base = "http://127.0.0.1:" + server.address().port;
  for (const p of ["anna", "ben", "kind", "gast"]) tok[p] = L.issue("person." + p, "handy-" + p + "-0001");
});
test.after(() => { server.close(); server.closeAllConnections(); });
const call = async (who, method, path, body) => {
  const r = await fetch(base + path, { method, headers: { "content-type": "application/json", ...(who ? { "x-homecontrol-token": who === "main" ? MAIN : tok[who] } : {}) }, body: body ? JSON.stringify(body) : undefined }); return { code: r.status, body: await r.json().catch(() => ({})) };
};
const list = async (who, from = "2027-03-01", to = "2027-04-30") => (await call(who, "GET", `/calendar?from=${from}&to=${to}`)).body;
const cal = {};

test("Verwaltung: nur mit vollen Rechten, ohne Anmeldung gar nichts", async () => {
  for (const p of ["", "/account", "/calendar", "/sync", "/defaults", "/test-reminder"]) for (const who of ["ben", "kind", "gast"]) assert.equal((await call(who, p ? "POST" : "GET", "/api/admin/calendar" + p, p ? {} : null)).code, 403, who + p);
  assert.equal((await call(null, "GET", "/api/admin/calendar")).code, 401); assert.equal((await call(null, "GET", "/calendar")).code, 401);
  for (const who of ["anna", "main"]) assert.equal((await call(who, "GET", "/api/admin/calendar")).code, 200);
  for (const [k, b] of Object.entries({ familie: { name: "Familie", see: "alle", edit: "alle" }, kind: { name: "Schule", see: ["person.kind", "person.ben"], edit: [] }, anna: { name: "Annas Kalender", owner: "person.anna", see: [], edit: ["person.anna"] }, aus: { name: "Aus", on: false } })) {
    const r = await call("anna", "POST", "/api/admin/calendar/calendar", { create: true, color: "#336699", ...b }); assert.equal(r.code, 200); cal[k] = r.body.calendar.id;
  }
  assert.equal((await call("anna", "POST", "/api/admin/calendar/calendar", { create: true, name: " " })).code, 400);
});
test("Sehen: „alle“ gilt nicht für Kinder und Gäste, Verwaltung sieht alle eingeschalteten", async () => {
  const names = async (w) => (await list(w)).calendars.map((c) => c.name + (c.canEdit ? "+" : ""));
  assert.deepEqual(await names("ben"), ["Familie+", "Schule"]); assert.deepEqual(await names("kind"), ["Schule"]); assert.deepEqual(await names("gast"), []);
  assert.deepEqual(await names("anna"), ["Familie+", "Schule+", "Annas Kalender+"]); assert.deepEqual(await names("main"), ["Familie+", "Schule+", "Annas Kalender+"]);
});
test("Eintragen und Löschen nur, wo es erlaubt ist – fremde Kalender verraten nichts", async () => {
  const ev = { title: "Test", start: "2027-03-02T10:00", end: "2027-03-02T11:00" };
  assert.equal((await call("kind", "POST", "/calendar/event", { ...ev, cal: cal.kind })).code, 403); assert.equal((await call("kind", "POST", "/calendar/event", { ...ev, cal: cal.familie })).code, 404); assert.equal((await call("ben", "POST", "/calendar/event", { ...ev, cal: cal.anna })).code, 404);
  const a = (await call("anna", "POST", "/calendar/event", { ...ev, cal: cal.anna, place: "Praxis", note: "Zeile 1\nZeile 2" })).body.event;
  assert.deepEqual({ ...a, id: 0, uid: 0 }, { id: 0, cal: cal.anna, uid: 0, start: "2027-03-02T10:00:00+01:00", end: "2027-03-02T11:00:00+01:00", allDay: false, title: "Test", place: "Praxis", note: "Zeile 1\nZeile 2", repeat: null, repeatText: "", instance: null, birthday: false, age: null, canEdit: true, canDelete: true, remind: null, wer: null, guests: 0, url: "", busy: true, travel: 0, gaeste: [], orga: null, kat: "sonstiges", fotos: [], familie: [], cals: [cal.anna] });
  for (const w of ["ben", "kind"]) { assert.equal((await call(w, "POST", "/calendar/event/delete", { id: a.id })).code, 404); assert.equal((await call(w, "POST", "/calendar/event", { id: a.id, title: "x" })).code, 404); assert.equal((await call(w, "POST", "/calendar/ack", { id: a.id })).code, 404); }
  const s = (await call("anna", "POST", "/calendar/event", { ...ev, cal: cal.kind })).body.event; const seen = (await list("kind")).events; assert.deepEqual(seen.map((e) => [e.title, e.canEdit]), [["Test", false]]);
  assert.equal((await call("kind", "POST", "/calendar/event/delete", { id: s.id })).code, 403); assert.equal((await call("ben", "POST", "/calendar/event", { id: s.id, remind: [{ how: "notify", min: 5 }] })).code, 403);
  assert.equal((await call("anna", "POST", "/calendar/event/delete", { id: s.id })).body.ok, true); assert.equal((await list("kind")).events.length, 0);
  const block = H.permissions(); block.persons["person.ben"].block = { until: null }; H.savePermissions(block);
  assert.equal((await call("ben", "POST", "/calendar/event", { ...ev, cal: cal.familie })).code, 403); delete block.persons["person.ben"].block; H.savePermissions(block);
});
test("Eingaben werden geprüft", async () => {
  const bad = async (b, q) => { const r = await call("ben", "POST", "/calendar/event", { cal: cal.familie, title: "x", start: "2027-03-02T10:00", ...b }); assert.equal(r.code, 400, JSON.stringify(b)); assert.match(r.body.error, q); };
  await bad({ title: " " }, /Titel/); await bad({ start: "morgen" }, /Datum/); await bad({ start: "2027-02-30" }, /Datum/); await bad({ start: "2027-03-02T25:00" }, /Uhrzeit/); await bad({ start: undefined }, /Datum/); await bad({ end: "2027-03-01T10:00" }, /vor dem Anfang/); await bad({ repeat: { freq: "daily", until: "2027-01-01" } }, /vor dem ersten/);
  for (const q of ["from=2027-01-01&to=2028-12-31", "from=2027-02-01&to=2027-01-01", "from=x&to=y"]) assert.equal((await call("ben", "GET", "/calendar?" + q)).code, 400);
  assert.equal((await call("ben", "POST", "/calendar/event", { id: "quatsch~1", title: "x" })).code, 404);
});
test("Serie: einen Termin verschieben, alle umbenennen, einen löschen – Uhrzeit bleibt über die Zeitumstellung", async () => {
  const r = (await call("ben", "POST", "/calendar/event", { cal: cal.familie, title: "Chor", start: "2027-03-15T19:00", end: "2027-03-15T20:30", repeat: { freq: "weekly", interval: 1, days: ["MO"], until: null, count: null } })).body.event;
  const chor = async () => (await list("ben")).events.filter((e) => e.uid === r.uid); let l = await chor();
  assert.deepEqual(l.map((e) => e.start).slice(1, 4), ["2027-03-22T19:00:00+01:00", "2027-03-29T19:00:00+02:00", "2027-04-05T19:00:00+02:00"]); assert.equal(new Set(l.map((e) => e.id)).size, l.length); assert.ok(l[0].instance); assert.match(l[0].repeatText, /Montag/);
  const m = await call("ben", "POST", "/calendar/event", { id: l[1].id, scope: "one", title: "Chor", start: "2027-03-23T18:00", end: "2027-03-23T19:30" }); assert.equal(m.body.event.start, "2027-03-23T18:00:00+01:00"); assert.equal(m.body.event.instance, l[1].instance);
  await call("ben", "POST", "/calendar/event", { id: l[3].id, scope: "all", title: "Chorprobe" }); l = await chor(); assert.ok(l.every((e) => e.title === "Chorprobe")); assert.equal(l[1].start, "2027-03-23T18:00:00+01:00");
  await call("ben", "POST", "/calendar/event/delete", { id: l[2].id, scope: "one" }); assert.equal((await chor()).length, l.length - 1);
  const bad = await call("anna", "POST", "/calendar/event", { id: l[0].id, scope: "one", cal: cal.anna }); assert.equal(bad.code, 400);
  const mv = await call("anna", "POST", "/calendar/event", { id: l[0].id, scope: "all", cal: cal.anna }); assert.equal(mv.body.event.cal, cal.anna); assert.equal((await chor()).length, 0);
  assert.equal((await call("anna", "POST", "/calendar/event/delete", { id: mv.body.event.id, scope: "all" })).code, 200);
});
test("Ganztägig: letzter Tag zählt nicht mit, Zeitraum schließt beide Tage ein", async () => {
  const e = (await call("ben", "POST", "/calendar/event", { cal: cal.familie, title: "Urlaub", allDay: true, start: "2027-06-10", end: "2027-06-12" })).body.event; assert.equal(e.start, "2027-06-10"); assert.equal(e.end, "2027-06-12");
  const n = async (a, b) => (await list("ben", a, b)).events.length; assert.equal(await n("2027-06-12", "2027-06-20"), 0); assert.equal(await n("2027-06-11", "2027-06-11"), 1); assert.equal(await n("2027-06-01", "2027-06-10"), 1); assert.equal(await n("2027-06-01", "2027-06-09"), 0);
  const t = (await call("ben", "POST", "/calendar/event", { id: e.id, allDay: false, start: "2027-06-10T09:00", end: "2027-06-10T10:00" })).body.event; assert.equal(t.allDay, false); assert.equal(t.start, "2027-06-10T09:00:00+02:00");
});
test("Geburtstage: Alter aus Geburtsjahr oder Beginn der Serie, bei unbekanntem Jahr keins", async () => {
  const g = (await call("anna", "POST", "/api/admin/calendar/calendar", { create: true, name: "Geburtstage" })).body.calendar; assert.equal(g.birthdays, true);
  const add = (title, start, x = {}) => call("ben", "POST", "/calendar/event", { cal: g.id, title, start, allDay: true, repeat: { freq: "yearly" }, ...x });
  await add("Oma", "1950-03-10"); await add("Opa", "1604-03-11"); await add("Onkel", "2020-03-12", { birthYear: 1980 });
  const ev = (await list("ben")).events.filter((e) => e.cal === g.id); assert.deepEqual(ev.map((e) => [e.title, e.start, e.birthday, e.age]), [["Oma", "2027-03-10", true, 77], ["Opa", "2027-03-11", true, null], ["Onkel", "2027-03-12", true, 47]]);
  const f = (await call("ben", "POST", "/calendar/event", { cal: cal.familie, title: "Geburtstag Tante", start: "2020-04-01", allDay: true, repeat: { freq: "yearly" } })).body.event; assert.equal(f.birthday, true); assert.equal(f.age, null);
});
test("Eigene Erinnerungen je Termin und Standard je Kalender", async () => {
  const e = (await call("ben", "POST", "/calendar/event", { cal: cal.familie, title: "Flug", start: "2027-04-20T06:00", remind: [{ how: "call", min: 90 }, { how: "notify", min: 1440 }, { how: "quatsch", min: 1 }, { how: "notify", min: 1440 }] })).body.event;
  assert.deepEqual(e.remind, [{ how: "notify", min: 1440 }, { how: "call", min: 90 }]);
  assert.deepEqual((await call("ben", "POST", "/calendar/event", { id: e.id, remind: null })).body.event.remind, null);
  const c = (await call("anna", "POST", "/api/admin/calendar/calendar", { id: cal.familie, remind: { persons: ["person.ben"], timed: Array.from({ length: 9 }, (_, i) => ({ how: "notify", min: i })), allday: [{ how: "announce", days: 1, at: "18:00" }] } })).body.calendar;
  assert.equal(c.remind.timed.length, 6); assert.deepEqual(c.remind.persons, ["person.ben"]); assert.deepEqual(c.remind.allday, [{ how: "announce", days: 1, at: "18:00" }]); assert.equal(c.remindOwn, true);
  const d = (await call("anna", "POST", "/api/admin/calendar/calendar", { id: cal.familie, remind: null })).body.calendar; assert.deepEqual(d.remind, { persons: "wie sehen", ohne: [], timed: [{ how: "notify", min: 60 }], allday: [{ how: "notify", days: 0, at: "08:00" }] });
  assert.equal((await call("anna", "POST", "/api/admin/calendar/defaults", { every: 2 })).code, 400); assert.equal((await call("anna", "POST", "/api/admin/calendar/defaults", { every: 30 })).body.defaults.every, 30);
});
test("Personen und Handys je Termin: wer erinnert wird, darf nur bestimmen, wer eintragen darf", async () => {
  const P = require("../src/phones"), ev = { cal: cal.familie, title: "Elternabend", start: "2027-04-22T19:00" }, w = { persons: ["person.anna", "person.ben"], ohne: [P.kennung("n", "notify.mobile_app_ben"), "quatsch"] };
  const e = (await call("ben", "POST", "/calendar/event", { ...ev, wer: w })).body.event; assert.deepEqual(e.wer, { persons: w.persons, ohne: [w.ohne[0]] }); assert.equal(e.end, "2027-04-22T20:00:00+02:00");
  assert.equal((await call("ben", "POST", "/calendar/event", { id: e.id, wer: { persons: [] } })).body.event.wer, null); assert.equal((await call("kind", "POST", "/calendar/event", { id: e.id, wer: w })).code, 404);
  // Kinder dürfen in ihrem Kalender eintragen, aber niemanden erinnern lassen, der ihn nicht sieht
  await call("anna", "POST", "/api/admin/calendar/calendar", { id: cal.kind, see: ["person.kind", "person.anna"], edit: ["person.kind", "person.anna"] }); const k = (x) => call("kind", "POST", "/calendar/event", { cal: cal.kind, title: "Turnen", start: "2027-04-23T15:00", wer: { persons: x } });
  assert.equal((await k(["person.ben"])).code, 403); const t = await k(["person.anna", "person.kind"]); assert.equal(t.code, 200); assert.equal((await call("kind", "POST", "/calendar/event", { id: t.body.event.id, wer: { persons: ["person.gast"] } })).code, 403);
  await call("anna", "POST", "/calendar/event/delete", { id: t.body.event.id }); await call("anna", "POST", "/calendar/event/delete", { id: e.id });
  await call("anna", "POST", "/api/admin/calendar/calendar", { id: cal.kind, edit: ["person.anna"] });
  // Auswahl der Handys: nur Kennungen, nie die echten – und nur für Leute, die eintragen dürfen
  core.writeJSON("notify_targets.json", { "person.ben": ["notify.mobile_app_ben", "notify.mobile_app_ben_alt"] }); P.register({ phone_id: "handy-ben-geheim-1", phone_name: "Ben", person_id: "person.ben" }); P.register({ phone_id: "handy-anna-geheim-1", phone_name: "Annas iPhone", person_id: "person.anna" });
  const h = await call("ben", "GET", "/calendar/handys"), b = h.body.personen.find((p) => p.id === "person.ben"); assert.deepEqual(b.geraete.map((g) => [g.name, g.art]), [["ben", ["notify", "call"]], ["ben alt", ["notify"]]]); assert.doesNotMatch(JSON.stringify(h.body), /geheim|mobile_app/);
  assert.deepEqual((await call("gast", "GET", "/calendar/handys")).body.personen, []); assert.ok(!(await call("kind", "GET", "/calendar/handys")).body.personen.some((p) => p.id === "person.gast"));
});
test("Personen mit Farbe, Dauer neuer Termine", async () => {
  await call("anna", "POST", "/api/admin/calendar/calendar", { id: cal.anna, owner: "person.anna" }); const a = await list("anna"); assert.deepEqual(a.personen.map((p) => [p.name, p.ich, p.kalender]).slice(0, 2), [["Anna", true, true], ["Ben", false, false]]); assert.match(a.personen[1].color, /^#[0-9A-Fa-f]{6}$/); assert.equal(a.dauer, 60);
  assert.deepEqual((await list("gast")).personen.map((p) => p.name), ["Gast"]);
  await call("anna", "POST", "/api/admin/calendar/defaults", { dauer: 30, farben: { "person.ben": "#123456", "person.anna": "rot" } }); const b = await list("ben"); assert.equal(b.personen.find((p) => p.name === "Ben").color.toLowerCase(), "#123456"); assert.equal(b.dauer, 30);
  const e = (await call("ben", "POST", "/calendar/event", { cal: cal.familie, title: "Kurz", start: "2027-04-22T19:00" })).body.event; assert.equal(e.end, "2027-04-22T19:30:00+02:00"); await call("ben", "POST", "/calendar/event/delete", { id: e.id });
  assert.equal((await call("anna", "POST", "/api/admin/calendar/defaults", { dauer: 2 })).code, 400); await call("anna", "POST", "/api/admin/calendar/defaults", { dauer: 60 }); assert.equal((await call("ben", "POST", "/api/admin/calendar/defaults", { dauer: 60 })).code, 403);
});
test("Nach einem Neustart ist alles noch da", async () => { const a = await list("ben"); K.reload(); assert.deepEqual(await list("ben"), a); assert.ok(a.events.length > 3); });

test("Home-Assistant-Kalender: lesen, anlegen, Serie ändern und löschen", async () => {
  HA.list = [{ start: { date: "2027-01-04" }, end: { date: "2027-01-05" }, summary: "Papier", description: null, location: null, uid: "s1", recurrence_id: "20270104", rrule: "FREQ=WEEKLY" }, { start: { date: "2027-01-11" }, end: { date: "2027-01-12" }, summary: "Papier", description: null, location: null, uid: "s1", recurrence_id: "20270111", rrule: "FREQ=WEEKLY" }, { start: { dateTime: "2027-01-05T10:00:00+01:00" }, end: { dateTime: "2027-01-05T11:00:00+01:00" }, summary: "Ohne Kennung", uid: null }];
  assert.deepEqual((await call("anna", "GET", "/api/admin/calendar")).body.haCalendars, [{ entity: "calendar.muell", name: "Müll", writable: true, used: false }]);
  assert.equal((await call("anna", "POST", "/api/admin/calendar/account", { type: "ha", entity: "light.x" })).code, 400);
  const r = (await call("anna", "POST", "/api/admin/calendar/account", { type: "ha", entity: "calendar.muell" })).body; const id = r.calendars[0].id; assert.equal(r.calendars[0].on, false); await call("anna", "POST", "/api/admin/calendar/calendar", { id, on: true });
  const evs = async () => (await list("ben", "2027-01-01", "2027-01-31")).events.filter((e) => e.cal === id); let l = await evs();
  assert.deepEqual(l.map((e) => [e.title, e.start, e.canEdit, e.instance]), [["Papier", "2027-01-04", true, "20270104"], ["Ohne Kennung", "2027-01-05T10:00:00+01:00", false, null], ["Papier", "2027-01-11", true, "20270111"]]); assert.equal(l[0].repeat.freq, "weekly");
  HA.calls = []; const n = (await call("ben", "POST", "/calendar/event", { cal: id, title: "Glas", start: "2027-01-13T07:00", end: "2027-01-13T07:15", place: "Hof" })).body.event; assert.equal(n.title, "Glas");
  assert.deepEqual(HA.calls[0], ["calendar.create_event", { entity_id: "calendar.muell", summary: "Glas", location: "Hof", start_date_time: "2027-01-13T07:00:00+01:00", end_date_time: "2027-01-13T07:15:00+01:00" }]);
  await call("ben", "POST", "/calendar/event", { cal: id, title: "Bio", start: "2027-01-14", allDay: true, repeat: { freq: "weekly", interval: 2 } }); const c = HA.calls.find((x) => x[0] === "calendar/event/create")[1]; assert.match(c.event.rrule, /^FREQ=WEEKLY;INTERVAL=2/); assert.deepEqual([c.event.dtstart, c.event.dtend], ["2027-01-14", "2027-01-15"]);
  await call("ben", "POST", "/calendar/event", { id: l[2].id, scope: "one", title: "Papier später", start: "2027-01-12", allDay: true }); const u = HA.calls.find((x) => x[0] === "calendar/event/update")[1]; assert.equal(u.recurrence_id, "20270111"); assert.equal(u.recurrence_range, undefined); assert.equal(u.event.dtstart, "2027-01-12"); assert.equal(u.event.rrule, undefined);
  await call("ben", "POST", "/calendar/event/delete", { id: l[0].id, scope: "one" }); assert.deepEqual(HA.calls.find((x) => x[0] === "calendar/event/delete")[1], { entity_id: "calendar.muell", uid: "s1", recurrence_id: "20270104" });
  HA.down = true; await K.syncNow(r.account.id); assert.ok((await evs()).length >= 2); const ad = (await call("anna", "GET", "/api/admin/calendar")).body.accounts.find((a) => a.id === r.account.id); assert.match(ad.error, /nicht erreichbar/); HA.down = false;
});
test("KI-Werkzeuge arbeiten mit den Rechten der fragenden Person", async () => {
  const kid = { personId: "person.kind", channel: "chat" }, ben = { personId: "person.ben", channel: "chat" };
  const a = await T.run("calendar_add", { title: "Pizza", start: "2027-05-07T18:00", calendar: "familie", remind_minutes: 30 }, ben); assert.equal(a.kalender, "Familie"); assert.equal(a.ende, "2027-05-07T19:00:00+02:00");
  const r = await T.run("calendar_read", { from: "2027-05-01", to: "2027-05-31", search: "pizza" }, ben); assert.equal(r.termine.length, 1); assert.equal(r.termine[0].id, a.id);
  assert.equal((await T.run("calendar_read", { from: "2027-05-01", to: "2027-05-31" }, kid)).termine.length, 0);
  assert.match((await T.run("calendar_add", { title: "Süßes", start: "2027-05-07" }, kid)).error, /keinem Kalender/); assert.match((await T.run("calendar_delete", { id: a.id }, kid)).error, /gibt es nicht/);
  const tag = await T.run("calendar_add", { title: "Messe", start: "2027-05-10", end: "2027-05-12" }, ben); assert.equal(tag.ende, "2027-05-13");
  assert.equal((await T.run("calendar_delete", { id: a.id }, ben)).ok, true); assert.ok(T.schema && T.systemPrompt(ben).includes("calendar"));
});
test("Kalender löschen und Konto entfernen", async () => {
  assert.equal((await call("anna", "POST", "/api/admin/calendar/account", { id: "local", delete: true })).code, 400);
  assert.equal((await call("anna", "POST", "/api/admin/calendar/calendar", { id: cal.familie, delete: true })).body.ok, true); assert.ok(!(await list("ben")).calendars.some((c) => c.id === cal.familie));
});
