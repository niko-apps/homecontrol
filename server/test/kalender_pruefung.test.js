// Home Control – © 2026 Niko.T (github.com/niko-apps) · MIT-Lizenz
// Kalender: Fehler, die bei der Durchsicht vor 0.11.0 gefunden wurden. Jeder Test stellt einen davon nach. Nichts geht an echte Geräte oder Anbieter.
"use strict";
process.env.TZ = "Europe/Berlin";
process.env.HOMECONTROL_DATA_DIR = require("fs").mkdtempSync(require("os").tmpdir() + "/hc-kalpruef-");
const test = require("node:test");
const assert = require("node:assert");
const fs = require("node:fs");
const http = require("node:http");
const core = require("../src/core"), ha = require("../src/ha"), H = require("../src/house"), E = require("../src/events");
const MAIN = "haupt-test-kalender-3";
core.saveSettings({ apiSecret: MAIN, quietEnabled: false, lockAttempts: 5, lockMinutes: 1 });
const ALL = [{ id: "person.anna", name: "Anna" }, { id: "person.ben", name: "Ben" }, { id: "person.kind", name: "Kind" }];
const HA = { persons: [], down: false, calls: [], list: [], features: 7 };
ha.persons = async () => { if (HA.down) throw new Error("weg"); return HA.persons; };
ha.states = async () => [{ entity_id: "calendar.x", state: "off", attributes: { friendly_name: "HA-Kalender", supported_features: HA.features } }];
ha.state = async () => (await ha.states())[0];
ha.request = async (p) => (p.startsWith("/calendars/") ? structuredClone(HA.list) : []);
ha.callService = async (d, s, x) => { HA.calls.push([d + "." + s, x]); }; ha.wsCall = async (t, x) => { HA.calls.push([t, x]); return null; };
H.savePermissions({ default: "member", persons: { "person.anna": { role: "admin" }, "person.ben": { role: "member" }, "person.kind": { role: "child" } }, groups: H.BASE_GROUPS });
const { handle } = require("../src/server");
const K = require("../src/calendar"), I = require("../src/ical"), D = require("../src/caldav"), R = require("../src/calremind"), L = require("../src/logins");
L.setPassword("person.ben", "ben-geheim");

let base, server; const direct = (u, o) => fetch(u, o), basic = (u, p) => ({ authorization: "Basic " + Buffer.from(`${u}:${p}`).toString("base64") });
test.before(async () => {
  server = http.createServer((q, s) => handle(q, s).catch((e) => { s.writeHead(e.status || 500, { "content-type": "application/json" }); s.end(JSON.stringify({ error: e.message })); }));
  await new Promise((r) => server.listen(0, "127.0.0.1", r)); base = "http://127.0.0.1:" + server.address().port;
});
test.after(() => { server.close(); server.closeAllConnections(); });
const dav = async (method, path, { headers = {}, body, who = ["Ben", "ben-geheim"] } = {}) => { const r = await direct(base + path, { method, headers: { ...basic(...who), ...headers }, body, redirect: "manual" }); return { code: r.status, h: r.headers, text: await r.text() }; };

// Gestellte Uhr und Zustellung für die Erinnerungen
let now = 0, out = [], quiet = () => false, noteOk = true, callOk = true, ph = {};
const env = { now: () => now, quiet: (d) => quiet(d), persons: async () => ALL.map((p) => p.id), phonesOf: (id) => ph[id] || [],
  notify: async (p, title, text, o) => { out.push({ how: "notify", to: p[0], title, text, actions: o.actions.map((a) => a.action) }); return noteOk ? { sent: true, results: [{ ok: true }] } : { sent: false, results: [{ ok: false, error: "weg" }] }; },
  call: async (kind, text, l) => { out.push({ how: "call", text, to: l[0].id }); return callOk ? { sent: true } : { sent: false, reason: "aus" }; }, announce: async () => ({}) };
const at = (s) => Date.parse(s + ":00+01:00"), go = async (s) => { now = at(s); out = []; await R.tick(); return out.map((x) => x.how + ":" + x.to.replace("person.", "")); };
const calNew = async (name, x) => (await K.saveCalendar({ create: true, name, ...x })).calendar.id, add = async (cal, title, start, x = {}) => (await K.saveEvent({ cal, title, start, ...x }, H.ADMIN)).event;
const view = (from, to = from) => K.view({ from, to, who: H.ADMIN }).events;
const ics = (uid, { start = "20270105T100000", title = "T " + uid, extra = "" } = {}) => `BEGIN:VCALENDAR\r\nVERSION:2.0\r\nBEGIN:VEVENT\r\nUID:${uid}\r\nDTSTAMP:20261201T000000Z\r\nDTSTART;TZID=Europe/Berlin:${start}\r\nDURATION:PT1H\r\nSUMMARY:${title}\r\n${extra}END:VEVENT\r\nEND:VCALENDAR\r\n`;
test.beforeEach(async () => { now = at("2027-01-01T00:00"); quiet = () => false; noteOk = callOk = true; ph = {}; R.reload(); R.setEnv(env); });
test.afterEach(async () => { D.setTransport(null); for (const a of [...K.load().accounts]) if (a.type !== "local") await K.saveAccount({ id: a.id, delete: true }); });

test("Solange Home Assistant die Personen nicht nennt, hat niemand zusätzliche Rechte – und das Handy bekommt „später noch einmal“", async () => {
  const kind = L.issue("person.kind", "handy-kind-0001"), get = (path) => direct(base + path, { headers: { "x-homecontrol-token": kind } }), ask = async (path) => (await get(path)).status;
  await calNew("Annas Tagebuch", { owner: "person.anna", see: [], edit: ["person.anna"] }); const sees = async () => (await (await get("/calendar?from=2027-01-01&to=2027-01-02")).json()).calendars.map((c) => c.name);
  K.saveDefaults({ server: true }); HA.persons = [];              // Home Assistant antwortet, kennt aber noch niemanden (kurz nach dem Start)
  assert.equal(await ask("/api/admin/calendar"), 403); assert.deepEqual(await sees(), []); const early = await dav("PROPFIND", "/dav/"); assert.equal(early.code, 503); assert.ok(early.h.get("retry-after"));
  HA.down = true; assert.equal(await ask("/api/admin/calendar"), 403); assert.deepEqual(await sees(), []); for (let i = 0; i < 8; i++) assert.equal((await dav("PROPFIND", "/dav/")).code, 503); HA.down = false;
  HA.persons = ALL; assert.equal(await ask("/api/admin/calendar"), 403); assert.equal((await dav("PROPFIND", "/dav/")).code, 207);      // die Versuche von eben zählen nicht als falsch
  const t = Date.now; try { Date.now = () => t() + 31_000; HA.persons = []; assert.equal(await ask("/api/admin/calendar"), 403); assert.deepEqual(await sees(), []); assert.equal((await dav("PROPFIND", "/dav/")).code, 207); } finally { Date.now = t; HA.persons = ALL; }      // eine leere Antwort ersetzt die bekannte Liste nicht
});
test("Private Kalender bleiben privat, auch solange noch niemand als Admin eingetragen ist", async () => {
  const was = structuredClone(H.permissions()), kind = L.issue("person.kind", "handy-kind-0002"), names = async (h) => (await (await direct(base + "/calendar?from=2027-01-01&to=2027-01-02", { headers: h })).json()).calendars.map((c) => c.name);
  H.savePermissions({ ...was, persons: { "person.kind": { role: "child" } } }); try { assert.ok(!(await names({ "x-homecontrol-token": kind })).includes("Annas Tagebuch")); assert.ok((await names({ "x-homecontrol-token": MAIN })).includes("Annas Tagebuch")); } finally { H.savePermissions(was); }
});
test("Beschädigte Datei der eigenen Kalender: Sicherheitskopie gilt, ohne Kopie wird nichts überschrieben", async () => {
  const c = await calNew("Familie", { see: "alle", edit: "alle" }), f = core.dataPath("calendar_local.json"); for (const d of [1, 2, 3]) await add(c, "Wichtig " + d, `2027-05-0${d}T10:00`);
  const full = fs.readFileSync(f); fs.writeFileSync(f, full.subarray(0, full.length - 30)); K.reload();
  assert.ok(view("2027-05-01", "2027-05-31").length >= 2); await add(c, "Neu", "2027-05-09T10:00"); assert.match(fs.readFileSync(f, "utf8"), /Wichtig 1[\s\S]*Neu/);
  fs.writeFileSync(f, "{ kaputt"); fs.writeFileSync(f + ".bak", ""); K.reload();
  await assert.rejects(add(c, "Danach", "2027-05-10T10:00"), (e) => e.status === 503 && /beschädigt/.test(e.message)); assert.equal(fs.readFileSync(f, "utf8"), "{ kaputt"); assert.match((await K.adminView([])).calendars.find((x) => x.id === c).error, /beschädigt/);
  assert.equal((await dav("PROPFIND", `/dav/calendars/person.ben/${c}/`)).code, 503);
  fs.writeFileSync(f, full); fs.writeFileSync(f + ".bak", full); K.reload(); assert.equal(view("2027-05-01", "2027-05-31").length, 3); for (const x of fs.readdirSync(core.dataPath("."))) if (/kaputt-/.test(x)) fs.rmSync(core.dataPath(x));
});
test("Abo mit wechselnden Kennungen erinnert trotzdem nur einmal", async () => {
  let n = 0, uid = true; D.setTransport(async () => new Response(`BEGIN:VCALENDAR\r\nVERSION:2.0\r\nBEGIN:VEVENT\r\n${uid ? `UID:${++n}-zufall\r\n` : ""}DTSTAMP:20270113T0${++n % 9}0000Z\r\nDTSTART;VALUE=DATE:20270113\r\nSUMMARY:Restmüll\r\nEND:VEVENT\r\nEND:VCALENDAR\r\n`, { headers: { "content-type": "text/calendar" } }));
  ph = { "person.ben": [{ id: "handy-ben" }] }; const a = await K.saveAccount({ type: "ics", url: "https://stadt.example/x.ics" }), id = a.calendars[0].id;
  await K.saveCalendar({ id, on: true, remind: { persons: ["person.ben"], allday: [{ how: "call", days: 0, at: "08:00" }, { how: "notify", days: 0, at: "08:10" }], timed: [] } });
  assert.deepEqual(await go("2027-01-13T08:00"), ["call:handy-ben"]); await K.syncNow(a.account.id); assert.deepEqual(await go("2027-01-13T08:05"), []);
  const e = view("2027-01-13")[0]; R.ack(e.id, H.ADMIN, "person.ben"); await K.syncNow(a.account.id); assert.deepEqual(await go("2027-01-13T08:10"), []);      // „Erledigt“ gilt auch nach dem nächsten Abgleich
  uid = false; await K.syncNow(a.account.id); const x = view("2027-01-13")[0].id; await K.syncNow(a.account.id); assert.equal(view("2027-01-13")[0].id, x);      // ohne Kennung zählt der Inhalt, nicht der Abruf-Zeitpunkt
});
test("Kommt eine Erinnerung nicht an, folgt in einer Minute der nächste Versuch – ohne Adresse nicht", async () => {
  const c = await calNew("Arzt", { remind: { persons: ["person.ben"], timed: [{ how: "notify", min: 60 }] } }); await add(c, "Arzt", "2027-01-15T10:00");
  noteOk = false; assert.deepEqual(await go("2027-01-15T09:00"), ["notify:ben"]); now += 20_000; out = []; await R.tick(); assert.equal(out.length, 0); assert.deepEqual(await go("2027-01-15T09:01"), ["notify:ben"]);
  noteOk = true; assert.deepEqual(await go("2027-01-15T09:02"), ["notify:ben"]); const later = out[0].actions[1]; assert.deepEqual(await go("2027-01-15T09:03"), []);
  R.onAction(later); noteOk = false; assert.deepEqual(await go("2027-01-15T09:13"), ["notify:ben"]); noteOk = true; assert.deepEqual(await go("2027-01-15T09:14"), ["notify:ben"]); assert.deepEqual(await go("2027-01-15T09:15"), []);      // auch „In 10 Minuten“
  await add(c, "Bus", "2027-01-16T10:00"); R.setEnv({ ...env, notify: async () => { out.push({ how: "notify", to: "ben" }); return { sent: false, reason: "Keine Mitteilungs-Adresse eingestellt" }; } }); assert.equal((await go("2027-01-16T09:00")).length, 1); assert.deepEqual(await go("2027-01-16T09:02"), []);
});
test("Zwei Termine klingeln zugleich: Abnehmen gilt nur für den angenommenen", async () => {
  ph = { "person.ben": [{ id: "handy-ben" }] }; const c = await calNew("Zwei", { remind: { persons: ["person.ben"], timed: [{ how: "call", min: 30 }, { how: "notify", min: 5 }] } });
  for (const d of ["16", "17"]) { await add(c, "Zug + Bus", `2027-01-${d}T10:00`); await add(c, "Kind abholen", `2027-01-${d}T10:00`); }
  await go("2027-01-16T09:30"); const text = out.find((x) => /Zug/.test(x.text)).text; now += 15_000; R.onAnswered("handy-ben", "calendar", text.slice(0, 160).replace(/\+/g, " ")); await go("2027-01-16T09:55"); assert.deepEqual(out.map((x) => x.title), ["📅 Kind abholen"]);
  await go("2027-01-17T09:30"); now += 15_000; R.onAnswered("handy-ben", "calendar"); assert.equal((await go("2027-01-17T09:55")).length, 2);      // die App nennt den Anlass nicht: lieber einmal zu viel
  let got = null; E.onAnswered((...a) => { got = a; }); E.answered("handy-y", "calendar", "Zug"); E.ended("handy-y"); assert.deepEqual(got, ["handy-y", "calendar", "Zug"]);
});
test("Am Handy auf „ganzer Tag“ gestellt: Es gelten die Stufen des Kalenders, nicht gar keine", async () => {
  const c = await calNew("Ausflug", { remind: { persons: ["person.ben"], timed: [{ how: "notify", min: 60 }], allday: [{ how: "notify", days: 0, at: "08:00" }] } }), e = await add(c, "Ausflug", "2027-01-12T10:00", { remind: [{ how: "notify", min: 30 }] }), [name, o] = Object.entries(K.objsOf(K.calendar(c)))[0];
  K.localPut(c, name, o.ics.replace(/DTSTART;TZID[^\r]*/, "DTSTART;VALUE=DATE:20270112").replace(/DTEND;TZID[^\r]*/, "DTEND;VALUE=DATE:20270113")); assert.equal(view("2027-01-12").find((x) => x.id === e.id).remind, null); assert.deepEqual(await go("2027-01-12T08:00"), ["notify:ben"]);
  const none = await add(c, "Still", "2027-01-13", { allDay: true, remind: [] }); assert.deepEqual(none.remind, []); assert.deepEqual(await go("2027-01-13T08:00"), []);      // „keine Erinnerung“ bleibt „keine“
});
test("Kurzfristig eingetragen oder verschoben: keine Erinnerung für schon vergangene Stufen, aber die späteren", async () => {
  ph = { "person.ben": [{ id: "handy-ben" }] }; const rem = { persons: ["person.ben"], timed: [{ how: "call", min: 30 }, { how: "notify", min: 5 }] }, a = await calNew("A", { remind: rem }), b = await calNew("B", { remind: rem });
  now = at("2027-01-18T09:40"); await add(a, "Spontan", "2027-01-18T10:00"); assert.deepEqual(await go("2027-01-18T09:40"), []); assert.deepEqual(await go("2027-01-18T09:55"), ["notify:ben"]);
  const e = await add(a, "Umzug", "2027-01-19T10:00", { remind: [{ how: "call", min: 30 }, { how: "notify", min: 10 }] }); assert.deepEqual(await go("2027-01-19T09:30"), ["call:handy-ben"]); R.ack(e.id, H.ADMIN, "person.ben");
  const m = (await K.saveEvent({ id: e.id, cal: b, scope: "all" }, H.ADMIN)).event; assert.equal(m.cal, b); assert.equal(m.remind.length, 2); assert.deepEqual(await go("2027-01-19T09:35"), []); assert.deepEqual(await go("2027-01-19T09:50"), []);      // eigene Stufen und „Erledigt“ ziehen mit um
});
test("Ruhezeit wird unmittelbar vor jedem Anruf geprüft", async () => {
  ph = { "person.anna": [{ id: "handy-anna" }], "person.ben": [{ id: "handy-ben" }] }; const c = await calNew("Spät", { remind: { persons: ["person.anna", "person.ben"], timed: [{ how: "call", min: 0 }] } }); await add(c, "Tablette", "2027-01-20T22:29");
  quiet = (d) => d.getTime() >= at("2027-01-20T22:30"); R.setEnv({ ...env, call: async (k, t, l) => { out.push({ how: "call", to: l[0].id }); now += 70_000; return { sent: true }; } }); assert.deepEqual(await go("2027-01-20T22:29"), ["call:handy-anna", "notify:ben"]);
});
test("Sehr lange Notiz bleibt beim Ändern des Titels vollständig; ein sehr langer Termin lässt sich umbenennen", async () => {
  const c = await calNew("Lang"), note = "x".repeat(15_000); K.localPut(c, "lang.ics", ics("lang", { extra: `DESCRIPTION:${note}\r\n` })); K.localPut(c, "reise.ics", ics("reise").replace("DURATION:PT1H", "DURATION:P600D"));
  const [e, r] = ["T lang", "T reise"].map((t) => view("2027-01-05").find((x) => x.title === t)); const n = (await K.saveEvent({ ...e, title: "Kurz" }, H.ADMIN)).event; assert.equal(n.title, "Kurz"); assert.equal(n.note.length, 15_000);
  assert.equal((await K.saveEvent({ ...r, title: "Weltreise" }, H.ADMIN)).event.title, "Weltreise");
});

// ---------- Anbieter mit Macken ----------
function anbieter() {
  const st = { objs: {}, ctag: 1, broken: null, empty: false, log: [], etag: true, noGet: false, noDelete: false }, multi = (b) => new Response(`<?xml version='1.0'?><multistatus xmlns='DAV:' xmlns:C='urn:ietf:params:xml:ns:caldav' xmlns:s='http://calendarserver.org/ns/'>${b}</multistatus>`, { status: 207 }), ok = (h, p) => `<response><href>${h}</href><propstat><prop>${p}</prop><status>HTTP/1.1 200 OK</status></propstat></response>`;
  D.setTransport(async (url, o = {}) => {
    const p = new URL(url).pathname, m = o.method || "GET", b = String(o.body || ""), of = (d) => Object.entries(st.objs).filter(([k]) => k.startsWith(d)); st.log.push([m, p, o.headers["if-match"] || null]);
    const cal = (n) => `<resourcetype><collection/><C:calendar/></resourcetype><displayname>${n}</displayname><s:getctag>c${st.ctag}</s:getctag><current-user-privilege-set><privilege><write/></privilege></current-user-privilege-set>`;
    if (m === "PROPFIND") return p === "/h/" ? multi(ok("/h/k/", cal("Privat")) + ok("/h/z/", cal("Zweiter"))) : multi(ok(p, /^\/h\/[kz]\/$/.test(p) ? cal("x") : "<C:calendar-home-set><href>/h/</href></C:calendar-home-set>"));
    if (m === "REPORT" && b.includes("calendar-query")) return multi(st.empty ? "" : of(p).map(([k, v]) => ok(k, `<getetag>${v.etag}</getetag>`)).join(""));
    if (m === "REPORT") return multi(of(p).filter(([k]) => b.includes(k) && k !== st.broken).map(([k, v]) => ok(k, `<getetag>${v.etag}</getetag><C:calendar-data>${v.ics}</C:calendar-data>`)).join(""));
    if (m === "PUT") { const old = st.objs[p]; if ((o.headers["if-match"] && o.headers["if-match"] !== old?.etag) || (o.headers["if-none-match"] && old)) return new Response("", { status: 412 }); st.objs[p] = { etag: `"e${++st.ctag}"`, ics: String(o.body) }; return new Response(null, { status: 204, headers: st.etag ? { etag: st.objs[p].etag } : {} }); }
    if (m === "DELETE") { if (st.noDelete) return new Response("", { status: 500 }); delete st.objs[p]; st.ctag++; return new Response(null, { status: 204 }); }
    if (m === "GET") return p === st.broken || st.noGet ? new Response("", { status: 500 }) : st.objs[p] ? new Response(st.objs[p].ics, { headers: { etag: st.objs[p].etag } }) : new Response("", { status: 404 });
    return new Response("", { status: 404 });
  });
  return st;
}
const konto = async () => { const a = await K.saveAccount({ type: "caldav", preset: "own", url: "https://dav.example.org/", user: "u", pass: "p" }); for (const c of a.calendars) await K.saveCalendar({ id: c.id, on: true }); return { id: a.account.id, k: a.calendars.find((c) => c.name === "Privat").id, z: a.calendars.find((c) => c.name === "Zweiter").id }; };
const titles = (cal) => view("2027-01-01", "2027-01-31").filter((e) => e.cal === cal).map((e) => e.title);

test("Ein unlesbarer Termin beim Anbieter hält den Rest nicht auf und wird später nachgeholt", async () => {
  const st = anbieter(); for (const n of ["1", "2"]) st.objs[`/h/k/e${n}.ics`] = { etag: `"o${n}"`, ics: ics("e" + n, { start: `2027010${n}T100000` }) }; const a = await konto(); assert.deepEqual(titles(a.k), ["T e1", "T e2"]);
  st.objs["/h/k/x.ics"] = { etag: '"x"', ics: ics("x", { start: "20270103T100000" }) }; st.objs["/h/k/neu.ics"] = { etag: '"n"', ics: ics("neu", { start: "20270104T100000" }) }; st.broken = "/h/k/x.ics"; st.ctag++;
  await K.syncNow(a.id); assert.deepEqual(titles(a.k), ["T e1", "T e2", "T neu"]); assert.equal(K.calendar(a.k).error || null, null); st.broken = null; await K.syncNow(a.id); assert.deepEqual(titles(a.k), ["T e1", "T e2", "T x", "T neu"]);
});
test("Eine leere Antwort des Anbieters löscht eigene Erinnerungen nicht", async () => {
  const st = anbieter(); st.objs["/h/k/e1.ics"] = { etag: '"o1"', ics: ics("e1") }; const a = await konto(), e = view("2027-01-05").find((x) => x.cal === a.k); await K.saveEvent({ id: e.id, remind: [{ how: "notify", min: 7 }] }, H.ADMIN);
  st.empty = true; for (let i = 0; i < 3; i++) { st.ctag++; await K.syncNow(a.id); } assert.deepEqual(titles(a.k), []); st.empty = false; st.ctag++; await K.syncNow(a.id); assert.deepEqual(view("2027-01-05").find((x) => x.cal === a.k).remind, [{ how: "notify", min: 7 }]);
});
test("Verschieben, bei dem das Löschen am alten Ort scheitert, gelingt beim zweiten Anlauf", async () => {
  const st = anbieter(); st.objs["/h/k/e1.ics"] = { etag: '"o1"', ics: ics("e1") }; const a = await konto(), e = view("2027-01-05").find((x) => x.cal === a.k);
  st.noDelete = true; await assert.rejects(K.saveEvent({ id: e.id, cal: a.z, scope: "all" }, H.ADMIN)); st.noDelete = false; await K.saveEvent({ id: e.id, cal: a.z, scope: "all" }, H.ADMIN); await K.syncNow(a.id); assert.deepEqual([titles(a.k), titles(a.z)], [[], ["T e1"]]);
});
test("Anbieter ohne Stand-Kennung: eine fremde Änderung wird nicht überschrieben", async () => {
  const st = anbieter(); st.objs["/h/k/e1.ics"] = { etag: '"o1"', ics: ics("e1") }; const a = await konto(), id = () => view("2027-01-05").find((x) => x.cal === a.k).id;
  st.etag = false; st.noGet = true; await K.saveEvent({ id: id(), title: "Neu 1" }, H.ADMIN); st.noGet = false; st.objs["/h/k/e1.ics"] = { etag: '"fremd"', ics: ics("e1", { title: "AM IPHONE" }) };
  await assert.rejects(K.saveEvent({ id: id(), title: "Neu 2" }, H.ADMIN), (x) => x.status === 409); assert.match(st.objs["/h/k/e1.ics"].ics, /AM IPHONE/); assert.deepEqual(titles(a.k), ["AM IPHONE"]);
  await K.saveEvent({ id: id(), title: "Neu 3" }, H.ADMIN); assert.equal(st.log.filter((x) => x[0] === "PUT").at(-1)[2], '"fremd"');
});

// ---------- Kalender aus Home Assistant ----------
const ev = (d, x = {}) => ({ start: { dateTime: `2027-02-${d}T18:00:00+01:00` }, end: { dateTime: `2027-02-${d}T19:00:00+01:00` }, summary: "Training", description: null, location: null, uid: "s1", recurrence_id: `202702${d}T170000Z`, rrule: "FREQ=WEEKLY;BYDAY=MO;COUNT=3", ...x });
const haKonto = async (list, features = 7) => { HA.list = list; HA.features = features; HA.calls.length = 0; const a = await K.saveAccount({ type: "ha", entity: "calendar.x" }); await K.saveCalendar({ id: a.calendars[0].id, on: true }); return { v: () => view("2027-02-01", "2027-02-28").filter((e) => e.cal === a.calendars[0].id) }; };
const writes = () => HA.calls.filter((c) => String(c[0]).startsWith("calendar"));
test("Serie aus Home Assistant auf einen anderen Wochentag: Tag und Anzahl wandern mit", async () => {
  const { v } = await haKonto([ev("01"), ev("08"), ev("15")]), e = v()[1]; await K.saveEvent({ id: e.id, scope: "all", title: e.title, start: "2027-02-09T18:00", end: "2027-02-09T19:00", repeat: e.repeat }, H.ADMIN);
  const [type, x] = writes()[0]; assert.equal(type, "calendar/event/update"); assert.equal(x.recurrence_range, "THISANDFUTURE"); assert.match(x.event.rrule, /BYDAY=TU/); assert.match(x.event.rrule, /COUNT=2/); assert.doesNotMatch(x.event.rrule, /MO/);
});
test("Home Assistant nennt das Vorkommen nicht: „nur diesen“ wird abgelehnt, statt die ganze Serie zu treffen", async () => {
  const { v } = await haKonto([ev("01", { recurrence_id: null }), ev("08", { recurrence_id: null })]), e = v()[1];
  await assert.rejects(K.deleteEvent({ id: e.id, scope: "one" }, H.ADMIN), (x) => x.status === 400); await assert.rejects(K.saveEvent({ id: e.id, scope: "one", title: "x" }, H.ADMIN), (x) => x.status === 400); assert.deepEqual(writes(), []);
});
test("Kalender, der nur anlegen und löschen kann (Google über Home Assistant): kein Ändern, damit Gäste nicht verloren gehen", async () => {
  const { v } = await haKonto([ev("03", { uid: "g1", recurrence_id: null, rrule: null })], 3), e = v()[0]; assert.equal(e.canEdit, false); assert.equal(e.canDelete, true); await assert.rejects(K.saveEvent({ id: e.id, title: "Neu" }, H.ADMIN), (x) => x.status === 403); assert.deepEqual(writes(), []);
});

// ---------- Kalender-Format ----------
const of = (t) => I.parse(t), first = (r) => r.comps.find((c) => c.name === "VEVENT");
test("Termin in Weltzeit wird Serie: bleibt nach der Zeitumstellung bei der gleichen Uhrzeit", () => {
  const r = I.editAll(of(ics("u").replace(/DTSTART[^\r]*/, "DTSTART:20270303T170000Z")), "u", null, { repeat: { freq: "weekly", days: ["WE"] } });
  assert.deepEqual([...new Set(I.occurrences(r, Date.UTC(2027, 2, 1), Date.UTC(2027, 4, 1)).map((o) => I.isoIn(I.houseZone(), o.start).slice(11, 16)))], ["18:00"]);
});
test("Wiederholung an einem verschobenen Termin abschalten: Genau dieser bleibt übrig", () => {
  const extra = "RRULE:FREQ=WEEKLY;COUNT=4\r\n", mv = `BEGIN:VEVENT\r\nUID:s\r\nRECURRENCE-ID;TZID=Europe/Berlin:20270112T100000\r\nDTSTART;TZID=Europe/Berlin:20270113T150000\r\nDURATION:PT1H\r\nSUMMARY:Verschoben\r\nEND:VEVENT\r\nEND:VCALENDAR`;
  const src = of(ics("s", { extra }).replace("END:VCALENDAR", mv)), o = I.occurrences(src, Date.UTC(2027, 0, 13), Date.UTC(2027, 0, 14))[0], r = I.editAll(src, "s", o.key, { repeat: null }), all = I.occurrences(r, Date.UTC(2026, 0, 1), Date.UTC(2028, 0, 1));
  assert.equal(all.length, 1); assert.equal(I.text(all[0].ev, "SUMMARY"), "Verschoben"); assert.equal(I.isoIn(I.houseZone(), all[0].start).slice(0, 16), "2027-01-13T15:00");
});
test("Böswillige Regeln und kaputtes XML halten den Server nicht auf", () => {
  const h = Array.from({ length: 24 }, (_, i) => i).join(","), m = Array.from({ length: 60 }, (_, i) => i).join(","); let t = Date.now();
  for (const [rule, start] of [[`FREQ=DAILY;COUNT=999999999;BYHOUR=${h};BYMINUTE=${m}`, "10000101T000000Z"], ["FREQ=YEARLY;BYMONTH=2;BYMONTHDAY=30;COUNT=5", "19700101T000000Z"]]) { const r = of(ics("b", { extra: `RRULE:${rule}\r\n` }).replace(/DTSTART[^\r]*/, "DTSTART:" + start)); I.bounds(r); I.occurrences(r, Date.UTC(2027, 0, 1), Date.UTC(2027, 1, 1)); }
  assert.ok(Date.now() - t < 3000, "Regel " + (Date.now() - t)); t = Date.now(); for (const x of [`<a ${"x".repeat(150_000)}>`, `<a ${"x ".repeat(9_000)}>`]) try { D.parseXml(x); } catch { /* abgelehnt ist gut */ } assert.ok(Date.now() - t < 1500, "XML " + (Date.now() - t));
});
test("Eigenarten bleiben beim Ändern erhalten: einzelnes Anführungszeichen, zerteilte Umlaute, große Anzahl", () => {
  const r = I.editAll(of(ics("q", { extra: 'X-FREMD;NAME=Haus "alt:Wert\r\nRRULE:FREQ=DAILY;COUNT=5000\r\n' })), "q", null, { title: "Neu", repeat: I.repeatOf(first(of(ics("q", { extra: "RRULE:FREQ=DAILY;COUNT=5000\r\n" }))), null) }), s = I.serialize(r);
  assert.match(s, /X-FREMD;NAME=Haus "alt:Wert/); assert.match(s, /COUNT=5000/); assert.match(s, /SUMMARY:Neu/);
  const [a, b] = ics("u", { title: "Frühstück" }).split("ü"), split = Buffer.concat([Buffer.from(a), Buffer.from([0xc3]), Buffer.from("\r\n "), Buffer.from([0xbc]), Buffer.from(b + "ü" + ics("u", { title: "Frühstück" }).split("ü")[2])]); assert.match(I.keepText(split), /SUMMARY:Frühstück/);
});

// ---------- iPhone-Zugang ----------
test("iPhone-Zugang: Verschieben zwischen Kalendern, schwache Kennungen, seltsame Namen, nur von zu Hause", async () => {
  K.saveDefaults({ server: true }); const a = await calNew("Von", { see: "alle", edit: "alle" }), b = await calNew("Nach", { see: "alle", edit: "alle" }), z = await calNew("Fremd", { see: [], edit: [] }), home = (c, n) => `/dav/calendars/person.ben/${c}/${n}`;
  assert.equal((await dav("PUT", home(a, "e.ics"), { body: ics("mv") })).code, 201); const e = view("2027-01-05").find((x) => x.title === "T mv"); await K.saveEvent({ id: e.id, remind: [{ how: "notify", min: 9 }] }, H.ADMIN);
  const mv = (from, to, h = {}) => dav("MOVE", from, { headers: { destination: base + to, ...h } });
  assert.equal((await mv(home(a, "e.ics"), home(z, "e.ics"))).code, 409); assert.equal((await mv(home(a, "e.ics"), home(b, "e.ics"), { "if-match": '"alt"' })).code, 412); assert.equal((await mv(home(a, "e.ics"), home(b, "e.ics"))).code, 201);
  assert.equal((await dav("GET", home(a, "e.ics"))).code, 404); const g = await dav("GET", home(b, "e.ics")); assert.equal(g.code, 200); assert.deepEqual(view("2027-01-05").find((x) => x.title === "T mv").remind, [{ how: "notify", min: 9 }]);
  for (const n of ["constructor", "__proto__", "toString"]) assert.equal((await dav("GET", home(b, n))).code, 404);
  assert.equal((await dav("DELETE", home(b, "e.ics"), { headers: { "if-match": "W/" + g.h.get("etag") } })).code, 204);
  assert.equal((await dav("PROPFIND", "/dav/", { headers: { "x-forwarded-for": "203.0.113.9" } })).code, 403); assert.equal((await dav("PROPFIND", "/dav/", { headers: { "x-forwarded-for": "192.168.0.20" } })).code, 207);
});
