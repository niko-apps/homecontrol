// Home Control – © 2026 Niko.T (github.com/niko-apps) · MIT-Lizenz
// Termin-Erinnerungen mit gestellter Uhr: Stufen, Neustart, Erledigt, In 10 Minuten, Ruhezeit, Tageslimit, Durchsage. Es geht nichts an echte Geräte.
"use strict";
process.env.TZ = "Europe/Berlin";
process.env.HOMECONTROL_DATA_DIR = require("fs").mkdtempSync(require("os").tmpdir() + "/hc-kalerinnern-");
const test = require("node:test");
const assert = require("node:assert");
const core = require("../src/core"), ha = require("../src/ha"), H = require("../src/house"), E = require("../src/events");
core.saveSettings({ quietEnabled: false });
ha.persons = async () => [{ id: "person.anna", name: "Anna" }, { id: "person.ben", name: "Ben" }, { id: "person.kind", name: "Kind" }];
H.savePermissions({ default: "member", persons: { "person.anna": { role: "admin" }, "person.ben": { role: "member" }, "person.kind": { role: "child" } }, groups: H.BASE_GROUPS });
const K = require("../src/calendar"), R = require("../src/calremind"), V = require("../src/voice");
let last = null, now = 0, out = [], quiet = false, phonesOf = {}, callOk = true;
const env = { now: () => now, quiet: () => quiet, persons: async () => ["person.anna", "person.ben", "person.kind"], phonesOf: (id) => phonesOf[id] || [],
  notify: async (p, title, text, o) => { if (o.ohne) last = o.ohne; out.push({ how: "notify", to: p[0], title, text, tag: o.tag, actions: o.actions.map((a) => a.action) }); return { sent: true }; },
  call: async (kind, text, ph) => { out.push({ how: "call", kind, text, to: ph[0].id }); return callOk ? { sent: true } : { sent: false, reason: "aus" }; }, announce: async (text) => { out.push({ how: "announce", text }); return {}; } };
const at = (s) => Date.parse(s + ":00+01:00"), go = async (s) => { now = at(s); out = []; await R.tick(); return out; }, short = (l) => l.map((x) => `${x.how}:${(x.to || "").replace("person.", "")}`).sort();
const calNew = async (name, x) => (await K.saveCalendar({ create: true, name, ...x })).calendar.id;
const add = async (cal, title, start, x = {}) => (await K.saveEvent({ cal, title, start, ...x }, H.ADMIN)).event;
test.beforeEach(async () => { for (const c of [...K.load().calendars]) await K.saveCalendar({ id: c.id, delete: true }); require("fs").rmSync(core.dataPath("calendar_fired.json"), { force: true }); R.reload(); quiet = false; callOk = true; phonesOf = {}; R.setEnv(env); });

test("Jede Stufe genau einmal, nur für Personen, die den Kalender sehen – auch nach einem Neustart", async () => {
  const c = await calNew("Familie", { remind: { timed: [{ how: "notify", min: 60 }, { how: "notify", min: 10 }], allday: [] } }); await add(c, "Zahnarzt", "2027-01-12T15:00", { place: "Hauptstraße 1" });
  assert.deepEqual(await go("2027-01-12T13:59"), []); const a = await go("2027-01-12T14:00"); assert.deepEqual(short(a), ["notify:anna", "notify:ben"]); assert.match(a[0].title, /Zahnarzt/); assert.equal(a[0].text, "Heute um 15:00 Uhr (in 1 Stunde) · Hauptstraße 1");
  assert.deepEqual(await go("2027-01-12T14:01"), []); R.reload(); K.reload(); assert.deepEqual(await go("2027-01-12T14:02"), []);
  const b = await go("2027-01-12T14:50"); assert.equal(b.length, 2); assert.equal(b[0].tag, a.find((x) => x.to === b[0].to).tag); assert.match(b[0].text, /in 10 Minuten/); assert.deepEqual(await go("2027-01-12T15:30"), []);
});
test("Je Termin: zweite Person dazu, nur bestimmte Handys, geht beim Verschieben mit und wirkt nicht rückwirkend", async () => {
  const P = require("../src/phones"), a = P.kennung("t", "h1"), n = P.kennung("n", "notify.x"), c = await calNew("Arbeit", { see: ["person.ben"], remind: { timed: [{ how: "notify", min: 60 }, { how: "call", min: 10 }], allday: [] } }), d = await calNew("Privat", { see: ["person.ben"], remind: { timed: [{ how: "notify", min: 60 }, { how: "call", min: 10 }], allday: [] } });
  phonesOf = { "person.ben": [{ id: "h1" }, { id: "h2" }], "person.anna": [{ id: "h3" }] }; now = at("2027-01-12T08:00"); const e = await add(c, "Messe", "2027-01-12T15:00", { wer: { persons: ["person.ben", "person.anna"], ohne: [a, n] } });
  const v = (await K.saveEvent({ id: e.id, cal: d, scope: "all", title: "Messe" }, H.ADMIN)).event; assert.deepEqual(v.wer, { persons: ["person.ben", "person.anna"], ohne: [a, n] }); assert.equal(Object.keys(K.load().eventWho).length, 1);
  assert.deepEqual(short(await go("2027-01-12T14:00")), ["notify:anna", "notify:ben"]); assert.deepEqual(last, [a, n]); assert.deepEqual(short(await go("2027-01-12T14:50")), ["call:h2", "call:h3"]);
  now = at("2027-01-12T14:55"); await K.saveEvent({ id: v.id, wer: { persons: ["person.kind"] } }, H.ADMIN); assert.deepEqual(await go("2027-01-12T14:56"), [], "wer erst jetzt dazukommt, bekommt keine schon vergangene Stufe");
  await K.deleteEvent({ id: v.id }, H.ADMIN); assert.equal(Object.keys(K.load().eventWho).length, 0);
});
test("Je Kalender: ein Handy ausnehmen gilt für alle Termine darin", async () => {
  const P = require("../src/phones"), c = await calNew("Familie", { remind: { persons: ["person.ben"], ohne: [P.kennung("t", "h1")], timed: [{ how: "call", min: 10 }], allday: [] } }); phonesOf = { "person.ben": [{ id: "h1" }, { id: "h2" }] }; await add(c, "Zug", "2027-01-12T15:00"); assert.deepEqual(short(await go("2027-01-12T14:50")), ["call:h2"]);
});
test("Verpasste Stufen: bis 15 Minuten nachholen, ältere nicht, und nur die jüngste", async () => {
  const c = await calNew("Familie", { see: ["person.ben"], remind: { timed: [{ how: "notify", min: 60 }, { how: "notify", min: 55 }, { how: "notify", min: 5 }] } }); await add(c, "Sport", "2027-01-12T15:00");
  const a = await go("2027-01-12T14:10"); assert.deepEqual(short(a), ["notify:ben"]); assert.match(a[0].text, /in 50 Minuten/); assert.deepEqual(await go("2027-01-12T14:11"), []);
  await add(c, "Alt", "2027-01-13T15:00"); assert.deepEqual(await go("2027-01-13T14:30"), []); assert.equal((await go("2027-01-13T14:55")).length, 1);
});
test("„Erledigt“ beendet weitere Stufen nur für diese Person, „In 10 Minuten“ erinnert noch einmal", async () => {
  const c = await calNew("Familie", { remind: { timed: [{ how: "notify", min: 60 }, { how: "notify", min: 30 }, { how: "notify", min: 5 }] } }), e = await add(c, "Besuch", "2027-01-12T15:00"); const a = await go("2027-01-12T14:00"), ben = a.find((x) => x.to === "person.ben"), anna = a.find((x) => x.to === "person.anna");
  assert.match(ben.actions[0], /^HC_CAL_OK_/); assert.match(ben.actions[1], /^HC_CAL_LATER_/); assert.ok(R.onAction(ben.actions[0])); assert.ok(R.onAction(anna.actions[1])); R.reload();
  assert.deepEqual(short(await go("2027-01-12T14:09")), []); assert.deepEqual(short(await go("2027-01-12T14:10")), ["notify:anna"]); assert.deepEqual(short(await go("2027-01-12T14:30")), ["notify:anna"]);
  R.ack(e.id, "person.anna"); assert.deepEqual(await go("2027-01-12T14:55"), []); assert.equal(R.onAction("HC_CAL_OK_000000000000"), false); assert.throws(() => R.ack(e.id, "person.kind"), (x) => x.status === 404);
});
test("„Erledigt“ ohne bekannte Person (Browser der Verwaltung) gilt für alle", async () => {
  const c = await calNew("Familie", { remind: { timed: [{ how: "notify", min: 30 }] } }), e = await add(c, "Besuch", "2027-01-12T15:00"); R.ack(e.id, H.ADMIN, null); assert.deepEqual(await go("2027-01-12T14:30"), []);
});
test("Anruf mit Anlass „calendar“; Abnehmen zählt als Erledigt", async () => {
  phonesOf = { "person.ben": [{ id: "handy-ben" }] }; const c = await calNew("Familie", { remind: { persons: ["person.ben"], timed: [{ how: "call", min: 30 }, { how: "notify", min: 5 }] } }); await add(c, "Zug", "2027-01-12T15:00"); await add(c, "Bus", "2027-01-13T15:00");
  const a = await go("2027-01-12T14:30"); assert.deepEqual(short(a), ["call:handy-ben"]); assert.equal(a[0].kind, "calendar"); assert.match(a[0].text, /Zug: Heute um 15:00 Uhr/);
  now += 20_000; R.onAnswered("handy-anna", "calendar"); R.onAnswered("handy-ben", "door_person"); R.onAnswered("handy-ben", "calendar"); assert.deepEqual(await go("2027-01-12T14:55"), []);
  assert.equal((await go("2027-01-13T14:30")).length, 1); now += 10 * 60_000; R.onAnswered("handy-ben", "calendar"); assert.equal((await go("2027-01-13T14:55")).length, 1);      // viel später abgenommen: gehört nicht dazu
});
test("Ruhezeit, Tageslimit, kein Handy, fehlgeschlagener Anruf → Mitteilung", async () => {
  phonesOf = { "person.ben": [{ id: "handy-ben" }] }; const c = await calNew("Familie", { remind: { persons: ["person.ben", "person.anna"], timed: [{ how: "call", min: 30 }], allday: [] } }); for (const d of [12, 13, 14, 15]) await add(c, "Frühdienst", `2027-01-${d}T06:00`);
  quiet = true; assert.deepEqual(short(await go("2027-01-12T05:30")), ["notify:anna", "notify:ben"]); quiet = false; assert.deepEqual(short(await go("2027-01-13T05:30")), ["call:handy-ben", "notify:anna"]);
  callOk = false; assert.deepEqual(short(await go("2027-01-14T05:30")), ["call:handy-ben", "notify:anna", "notify:ben"]); callOk = true;
  for (let i = core.dailyCount("calls"); i < E.rules().maxCallsPerDay; i++) core.dailyAdd("calls"); assert.deepEqual(short(await go("2027-01-15T05:30")), ["notify:anna", "notify:ben"]);
});
test("Durchsage einmal für alle; in der Ruhezeit stattdessen Mitteilungen; wenn alle „Erledigt“ sagen, keine mehr", async () => {
  const c = await calNew("Familie", { remind: { timed: [{ how: "announce", min: 10 }, { how: "notify", min: 60 }] } }); await add(c, "Essen", "2027-01-12T12:00"); await add(c, "Essen", "2027-01-13T12:00"); await add(c, "Essen", "2027-01-14T12:00"); await go("2027-01-12T11:00");
  const a = await go("2027-01-12T11:50"); assert.deepEqual(short(a), ["announce:"]); assert.match(a[0].text, /^Erinnerung\. Essen: Heute um 12:00 Uhr/); await go("2027-01-13T11:00"); quiet = true; assert.deepEqual(short(await go("2027-01-13T11:50")), ["notify:anna", "notify:ben"]); quiet = false;
  for (const n of await go("2027-01-14T11:00")) R.onAction(n.actions[0]); assert.deepEqual(await go("2027-01-14T11:50"), []);
});
test("Ganztägig und Geburtstag: Tage vorher zur eingestellten Uhrzeit; eigene Stufen gehen vor", async () => {
  const c = await calNew("Geburtstage", { see: ["person.ben"], remind: { timed: [], allday: [{ how: "notify", days: 1, at: "18:00" }, { how: "notify", days: 0, at: "08:00" }] } }); await add(c, "Oma", "1950-01-13", { allDay: true, repeat: { freq: "yearly" } });
  const a = await go("2027-01-12T18:00"); assert.equal(a[0].text, "Morgen · wird 77"); assert.match(a[0].title, /🎂 Oma/); assert.equal((await go("2027-01-13T08:00"))[0].text, "Heute · wird 77");
  const e = await add(c, "Opa", "2027-01-20", { allDay: true, remind: [{ how: "notify", days: 3, at: "09:30" }] }); assert.equal(e.remind.length, 1); assert.match((await go("2027-01-17T09:30"))[0].text, /^Am Mittwoch, 20\.1\./); assert.deepEqual(await go("2027-01-20T08:00"), []);
});
test("Verschobener Termin erinnert zur neuen Zeit, gelöschter und ausgeschalteter gar nicht", async () => {
  const c = await calNew("Familie", { see: ["person.ben"], remind: { timed: [{ how: "notify", min: 30 }] } }), e = await add(c, "Treffen", "2027-01-12T15:00"); assert.equal((await go("2027-01-12T14:30")).length, 1);
  const m = (await K.saveEvent({ id: e.id, start: "2027-01-12T17:00" }, H.ADMIN)).event; assert.equal((await go("2027-01-12T16:30")).length, 1); await K.saveEvent({ id: m.id, start: "2027-01-12T19:00" }, H.ADMIN); await K.saveCalendar({ id: c, on: false }); assert.deepEqual(await go("2027-01-12T18:30"), []); await K.saveCalendar({ id: c, on: true }); assert.equal((await go("2027-01-12T18:31")).length, 1);
});
test("Probe aus der Verwaltung beachtet die Ruhezeit; Anlass und Knöpfe sind überall bekannt", async () => {
  now = at("2027-01-12T03:00"); out = []; quiet = true; phonesOf = { "person.ben": [{ id: "handy-ben" }] }; const r = await R.test({ how: "call", person: "person.ben" }); assert.equal(r.how, "notify"); assert.match(r.note, /Ruhezeit/); assert.deepEqual(short(out), ["notify:ben"]);
  assert.equal((await R.test({ how: "announce" })).sent, false); await assert.rejects(R.test({ how: "x" }), (e) => e.status === 400); await assert.rejects(R.test({ how: "notify" }), /Person/);
  assert.equal(E.BUILTIN_LABELS.calendar, "Termin"); assert.ok(V);
  let got = null; E.onAnswered((p, k) => { got = [p, k]; }); E.answered("handy-x", "calendar"); E.ended("handy-x"); assert.deepEqual(got, ["handy-x", "calendar"]);
});
