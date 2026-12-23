// Home Control – © 2026 Niko.T (github.com/niko-apps) · MIT-Lizenz
// CalDAV: unser Client gegen unseren eigenen Server (echtes HTTP auf diesem Rechner) und gegen einen nachgebauten Anbieter nach Art von iCloud
"use strict";
process.env.TZ = "Europe/Berlin";
process.env.HOMECONTROL_DATA_DIR = require("fs").mkdtempSync(require("os").tmpdir() + "/hc-caldav-");
const test = require("node:test");
const assert = require("node:assert");
const http = require("node:http");
const fs = require("node:fs");
const core = require("../src/core"), ha = require("../src/ha"), H = require("../src/house");
const MAIN = "haupt-test-kalender-1";
core.saveSettings({ apiSecret: MAIN, lockAttempts: 5, lockMinutes: 1 });
ha.persons = async () => [{ id: "person.anna", name: "Anna Übersee", home: true }, { id: "person.ben", name: "Ben", home: true }, { id: "person.kind", name: "Kind", home: true }];
ha.states = async () => []; ha.request = async () => { throw new Error("kein Netz im Test"); };
H.savePermissions({ default: "member", persons: { "person.anna": { role: "admin" }, "person.ben": { role: "member" }, "person.kind": { role: "child" } }, groups: H.BASE_GROUPS });
const { handle } = require("../src/server");
const L = require("../src/logins"), D = require("../src/caldav"), K = require("../src/calendar"), I = require("../src/ical");
L.setPassword("person.anna", "anna-geheim"); L.setPassword("person.ben", "ben-geheim"); L.setPassword("person.kind", "kind-geheim");

let base, server; const direct = (u, o) => fetch(u, o);
test.before(async () => {
  server = http.createServer((q, s) => handle(q, s).catch((e) => { s.writeHead(e.status || 500, { "content-type": "application/json" }); s.end(JSON.stringify({ error: e.message })); }));
  await new Promise((r) => server.listen(0, "127.0.0.1", r)); base = "http://127.0.0.1:" + server.address().port;
});
test.after(() => { server.close(); server.closeAllConnections(); });
test.afterEach(() => D.setTransport(null));
const basic = (u, p) => ({ authorization: "Basic " + Buffer.from(`${u}:${p}`).toString("base64") });
const dav = async (method, path, who = ["Ben", "ben-geheim"], { headers = {}, body } = {}) => {
  const r = await direct(base + path, { method, headers: { ...(who ? basic(...who) : {}), ...headers }, body, redirect: "manual" }); return { code: r.status, h: r.headers, text: await r.text() };
};
const ics = (uid, extra = "", start = "20270105T100000") => `BEGIN:VCALENDAR\r\nVERSION:2.0\r\nPRODID:-//Handy//DE\r\nBEGIN:VEVENT\r\nUID:${uid}\r\nDTSTAMP:20261201T000000Z\r\nDTSTART;TZID=Europe/Berlin:${start}\r\nDURATION:PT1H\r\nSUMMARY:Zahnarzt\\, 2. Stock\r\n${extra}END:VEVENT\r\nEND:VCALENDAR\r\n`;
const iso = (d) => new Date(d).toISOString().slice(0, 10);

let family, secret;
test("Eigener Server: ab Werk aus, dann nur mit eigenem Passwort – nie mit dem Haupt-Passwort", async () => {
  family = (await K.saveCalendar({ create: true, name: "Familie & Co", color: "#4C8DDE" })).calendar; secret = (await K.saveCalendar({ create: true, name: "Annas Tagebuch", color: "#112233" })).calendar;
  await K.saveCalendar({ id: secret.id, owner: "person.anna", see: [], edit: ["person.anna"] });
  assert.equal((await dav("PROPFIND", "/dav/")).code, 404);
  K.saveDefaults({ server: true });
  const no = await dav("PROPFIND", "/dav/", null); assert.equal(no.code, 401); assert.match(no.h.get("www-authenticate"), /^Basic realm=/);
  assert.equal((await dav("OPTIONS", "/dav/", null)).code, 401);
  assert.equal((await dav("PROPFIND", "/dav/", ["Ben", MAIN])).code, 401);
  assert.equal((await dav("PROPFIND", "/dav/", ["Anna Übersee", "ben-geheim"])).code, 401);
  for (const u of ["Ben", "ben", "person.ben"]) assert.equal((await dav("PROPFIND", "/dav/", [u, "ben-geheim"])).code, 207);
  assert.equal((await dav("PROPFIND", "/dav/", ["Anna Übersee", "anna-geheim"])).code, 207);
  const o = await dav("OPTIONS", "/dav/"); assert.equal(o.code, 200); assert.match(o.h.get("dav"), /calendar-access/);
  const w = await dav("PROPFIND", "/.well-known/caldav", null); assert.equal(w.code, 301); assert.equal(w.h.get("location"), "/dav/");
  assert.equal((await dav("PROPFIND", "/dav/", ["Ben", "ben-geheim"], { headers: { "x-ingress-path": "/api/hassio_ingress/x" } })).code, 404);
});
test("Eigener Server: jede Person findet nur ihre Kalender", async () => {
  const find = async (user, pass) => (await D.discover({ url: base, user, pass, preset: "own" })).calendars;
  const ben = await find("Ben", "ben-geheim"), anna = await find("person.anna", "anna-geheim");
  assert.deepEqual(ben.map((c) => [c.name, c.color, c.writable]), [["Familie & Co", "#4C8DDE", true]]);
  assert.deepEqual(anna.map((c) => c.name), ["Familie & Co", "Annas Tagebuch"]);
  await assert.rejects(find("Kind", "kind-geheim"), /gibt es keinen Kalender/);
  assert.equal((await dav("PROPFIND", `/dav/calendars/person.ben/${secret.id}/`)).code, 404);
  assert.equal((await dav("PROPFIND", `/dav/calendars/person.anna/${secret.id}/`)).code, 404);
  assert.equal((await dav("PUT", `/dav/calendars/person.ben/${secret.id}/x.ics`, undefined, { body: ics("x") })).code, 404);
});
test("Eigener Server: anlegen, abgleichen, ändern, löschen – mit Schutz vor Überschreiben", async () => {
  const acc = { url: base, user: "Ben", pass: "ben-geheim", preset: "own" }, [cal] = (await D.discover(acc)).calendars;
  let s = await D.sync(acc, cal); assert.deepEqual(s.objs, {});
  const url = cal.href + "a%20b%C3%BC.ics", p = await D.put(acc, url, ics("t1", "X-EIGENES:bleibt\r\n"), { fresh: true }); assert.ok(p.etag);
  await assert.rejects(D.put(acc, url, ics("t1"), { fresh: true }), (e) => e.status === 412);
  const ev = K.view({ from: "2027-01-01", to: "2027-01-31" , who: "person.ben" }).events; assert.equal(ev.length, 1); assert.equal(ev[0].title, "Zahnarzt, 2. Stock"); assert.equal(ev[0].start, "2027-01-05T10:00:00+01:00");
  const n = await D.sync(acc, cal, s); assert.equal(n.changed.length, 1); s = n; const [path] = Object.keys(s.objs); assert.match(s.objs[path].ics, /X-EIGENES:bleibt/);
  assert.equal((await D.sync(acc, cal, s)).same, true);
  await K.saveEvent({ id: ev[0].id, title: "Zahnarzt neu" }, "person.ben");      // in Home Control geändert, das Handy weiß noch nichts
  await assert.rejects(D.put(acc, url, ics("t1"), { etag: s.objs[path].etag }), /inzwischen an einem anderen Gerät/);
  s = await D.sync(acc, cal, s); assert.match(s.objs[path].ics, /SUMMARY:Zahnarzt neu/); assert.match(s.objs[path].ics, /X-EIGENES:bleibt/);
  await D.del(acc, url, s.objs[path].etag); s = await D.sync(acc, cal, s); assert.deepEqual(s.gone, [path]); assert.deepEqual(s.objs, {});
  const bad = await dav("REPORT", new URL(cal.href).pathname, undefined, { body: `<sync-collection xmlns="DAV:"><sync-token>urn:homecontrol:${family.id}:99999</sync-token><sync-level>1</sync-level><prop><getetag/></prop></sync-collection>` });
  assert.equal(bad.code, 403); assert.match(bad.text, /valid-sync-token/);
});
test("Eigener Server: Handy-Anfragen mit Zeitraum, unbekannten Eigenschaften und Farbwunsch", async () => {
  const path = `/dav/calendars/person.ben/${family.id}/`;
  await dav("PUT", path + "w.ics", undefined, { body: ics("w", "RRULE:FREQ=WEEKLY\r\n") }); await dav("PUT", path + "alt.ics", undefined, { body: ics("alt", "", "20240105T100000") });
  const q = (a, b) => dav("REPORT", path, undefined, { headers: { depth: "1" }, body: `<?xml version="1.0"?><B:calendar-query xmlns:B="urn:ietf:params:xml:ns:caldav"><A:prop xmlns:A="DAV:"><A:getetag/><B:calendar-data/></A:prop><B:filter><B:comp-filter name="VCALENDAR"><B:comp-filter name="VEVENT"><B:time-range start="${a}" end="${b}"/></B:comp-filter></B:comp-filter></B:filter></B:calendar-query>` });
  const r = await q("20270601T000000Z", "20270701T000000Z"); assert.equal(r.code, 207); assert.match(r.text, /w\.ics/); assert.ok(!r.text.includes("alt.ics")); assert.match(r.text, /RRULE:FREQ=WEEKLY/);
  assert.match((await q("20240101T000000Z", "20240201T000000Z")).text, /alt\.ics/);
  const p = await dav("PROPFIND", path, undefined, { headers: { depth: "0" }, body: `<A:propfind xmlns:A="DAV:"><A:prop><A:displayname/><A:quota-used-bytes/><F:fremd xmlns:F="urn:fremd"/></A:prop></A:propfind>` });
  assert.match(p.text, /<d:displayname>Familie &amp; Co<\/d:displayname>/); const m = D.multistatus(Buffer.from(p.text), base); assert.deepEqual([...m.list[0].props.keys()], ["DAV: displayname"]); assert.match(p.text, /404 Not Found/);
  const c = await dav("PROPPATCH", path, undefined, { body: `<A:propertyupdate xmlns:A="DAV:"><A:set><A:prop><D:calendar-color xmlns:D="http://apple.com/ns/ical/">#FF0000FF</D:calendar-color></A:prop></A:set></A:propertyupdate>` });
  assert.equal(c.code, 207); assert.equal(K.calendar(family.id).color, "#4C8DDE");
  assert.equal((await dav("DELETE", path)).code, 403); assert.equal((await dav("MKCALENDAR", `/dav/calendars/person.ben/neu/`)).code, 403);
  assert.equal((await dav("PUT", path + "todo.ics", undefined, { body: "BEGIN:VCALENDAR\r\nBEGIN:VTODO\r\nUID:q\r\nEND:VTODO\r\nEND:VCALENDAR\r\n" })).code, 403);
  assert.equal((await dav("PUT", path + "doppelt.ics", undefined, { body: ics("w") })).code, 403);
  assert.equal((await dav("PROPFIND", path, undefined, { body: "<kaputt" })).code, 400);
  assert.equal((await dav("GET", path + "w.ics")).code, 200); assert.equal((await dav("GET", path + "fehlt.ics")).code, 404);
});
test("Eigener Server: nur lesen heißt nur lesen, neues Passwort gilt sofort", async () => {
  await K.saveCalendar({ id: family.id, see: ["person.kind", "person.ben"], edit: ["person.ben"] }); const kid = ["Kind", "kind-geheim"], path = `/dav/calendars/person.kind/${family.id}/`;
  const c = (await D.discover({ url: base, user: "Kind", pass: "kind-geheim", preset: "own" })).calendars; assert.deepEqual(c.map((x) => [x.name, x.writable]), [["Familie & Co", false]]);
  assert.equal((await dav("GET", path + "w.ics", kid)).code, 200);
  assert.equal((await dav("PUT", path + "neu.ics", kid, { body: ics("neu") })).code, 403); assert.equal((await dav("DELETE", path + "w.ics", kid)).code, 403);
  L.setPassword("person.kind", "kind-geheim-2"); assert.equal((await dav("GET", path + "w.ics", kid)).code, 401); assert.equal((await dav("GET", path + "w.ics", ["Kind", "kind-geheim-2"])).code, 200);
});

// ---------- Nachgebauter Anbieter: Umleitung auf „p42-…“, eigenwillige Vorsilben, kein sync-token ----------
function provider({ token = false, host = "caldav.icloud.com", part = "p42-caldav.icloud.com", redirect = null } = {}) {
  const st = { weg: false, seen: [], n: 1, objs: { "/111/calendars/home/eins.ics": { etag: '"1"', ics: ics("eins") } }, pass: "abcd-efgh-ijkl-mnop", down: false, broken: false, ctag: 1 };
  const multi = (body) => new Response(`<?xml version='1.0' encoding='UTF-8'?><multistatus xmlns='DAV:'>${body}</multistatus>`, { status: 207 });
  const ok = (href, props) => `<response><href>${href}</href><propstat><prop>${props}</prop><status>HTTP/1.1 200 OK</status></propstat><propstat><prop><quota xmlns='urn:x'/></prop><status>HTTP/1.1 404 Not Found</status></propstat></response>`;
  D.setTransport(async (url, o) => {
    const u = new URL(url), h = o.headers, m = o.method || "GET"; st.seen.push({ m, host: u.host, path: u.pathname, auth: !!h.authorization });
    if (st.down) throw Object.assign(new TypeError("fetch failed"), { cause: { code: "ECONNREFUSED" } });
    if (redirect && u.host === host) return new Response(null, { status: 302, headers: { location: redirect } });
    if (![host, part].includes(u.host)) throw new Error("Unerwartete Adresse " + u.host);
    if (h.authorization !== "Basic " + Buffer.from("anna@example.org:" + st.pass).toString("base64")) return new Response("", { status: 401, headers: { "www-authenticate": 'Basic realm="x"' } });
    if (u.host === host) return new Response(null, { status: 301, headers: { location: `https://${part}${u.pathname}` } });
    const body = String(o.body || ""), p = decodeURIComponent(u.pathname);
    if (m === "PROPFIND" && p === "/") return multi(ok("/", "<current-user-principal><href>/111/principal/</href></current-user-principal>"));
    if (m === "PROPFIND" && p === "/111/principal/") return multi(ok(p, `<zz:calendar-home-set xmlns:zz='urn:ietf:params:xml:ns:caldav'><href xmlns='DAV:'>https://${part}:443/111/calendars/</href></zz:calendar-home-set>`));
    const cal = `<resourcetype><collection/><q:calendar xmlns:q='urn:ietf:params:xml:ns:caldav'/></resourcetype><displayname><![CDATA[Privat & mehr]]></displayname><calendar-color xmlns='http://apple.com/ns/ical/' symbolic-color='custom'>#1BADF8FF</calendar-color><current-user-privilege-set><privilege><read/></privilege><privilege><write/></privilege></current-user-privilege-set>
      <s:getctag xmlns:s='http://calendarserver.org/ns/'>c${st.ctag}</s:getctag>${token ? `<sync-token>t${st.ctag}</sync-token>` : ""}`;
    const list = (n) => cal.replace("<![CDATA[Privat & mehr]]>", n) + `<C:supported-calendar-component-set xmlns:C='urn:ietf:params:xml:ns:caldav'><C:comp name='${n === "Liste" ? "VTODO" : "VEVENT"}'/></C:supported-calendar-component-set>`;
    if (m === "PROPFIND" && p === "/111/calendars/") return multi(ok(p, "<resourcetype><collection/></resourcetype>") + (st.weg ? "" : ok("/111/calendars/home/", cal)) + ok("/111/calendars/todo/", list("Liste")) + ok("/111/calendars/ferien/", list("Ferien").replace("<privilege><write/></privilege>", "")));
    if (m === "PROPFIND" && /^\/111\/calendars\/(home|ferien)\/$/.test(p)) return st.broken ? new Response("", { status: 503 }) : multi(ok(p, cal));
    const inside = Object.entries(st.objs).filter(([k]) => k.startsWith(p));
    if (m === "REPORT" && body.includes("sync-collection")) return new Response("", { status: 403 });
    if (m === "REPORT" && body.includes("calendar-query")) return multi(inside.map(([k, v]) => ok(k, `<getetag>${v.etag.replace(/"/g, "&quot;")}</getetag>`)).join(""));
    if (m === "REPORT") return multi(inside.filter(([k]) => body.includes(k)).map(([k, v]) => ok(k, `<getetag>${v.etag}</getetag><k:calendar-data xmlns:k='urn:ietf:params:xml:ns:caldav'><![CDATA[${v.ics}]]></k:calendar-data>`)).join(""));
    const old = st.objs[p];
    if (m === "PUT" || m === "DELETE") {
      if ((h["if-none-match"] && old) || (h["if-match"] && h["if-match"] !== old?.etag)) return new Response("", { status: 412 });
      if (m === "DELETE") delete st.objs[p]; else st.objs[p] = { etag: `"${++st.n}0"`, ics: o.body }; st.ctag++; return new Response(null, { status: 204 });      // iCloud schickt nach dem Speichern oft kein ETag
    }
    if (m === "GET" && old) return new Response(old.ics, { headers: { etag: old.etag } });
    return new Response("", { status: 404 });
  });
  return st;
}
let acc, home;
test("Anbieter: Konto anlegen folgt der Umleitung, findet Kalender und hält Geheimnisse zurück", async () => {
  const st = provider();
  await assert.rejects(K.saveAccount({ type: "caldav", preset: "icloud", user: "anna@example.org", pass: "normales-passwort" }), /app-spezifisches Passwort.*account\.apple\.com/);
  assert.equal(K.load().accounts.filter((a) => a.type === "caldav").length, 0);
  const r = await K.saveAccount({ type: "caldav", preset: "icloud", user: "anna@example.org", pass: "abcd-efgh-ijkl-mnop" }); acc = r.account;
  assert.deepEqual(r.calendars.map((c) => [c.name, c.color, c.writable, c.on]), [["Privat & mehr", "#1BADF8", true, false], ["Ferien", "#1BADF8", false, false]]);
  assert.equal(acc.passSet, true); assert.equal(acc.name, "iCloud"); assert.ok(!JSON.stringify(r).includes("abcd-efgh"));
  assert.ok(st.seen.every((s) => /(^|\.)icloud\.com$/.test(s.host)));
  home = r.calendars[0].id; await K.saveCalendar({ id: home, on: true });
  assert.equal(K.view({ from: "2027-01-01", to: "2027-01-31", who: "person.ben" }).events.filter((e) => e.cal === home).length, 1);
});
test("Anbieter: Termin anlegen, ändern, löschen; Änderung am anderen Gerät wird nicht überschrieben", async () => {
  const st = provider(); st.objs = { "/111/calendars/home/eins.ics": { etag: '"1b"', ics: ics("eins", "X-APPLE-TRAVEL:ja\r\nBEGIN:VALARM\r\nACTION:DISPLAY\r\nTRIGGER:-PT15M\r\nEND:VALARM\r\n") } }; st.ctag = 77; await K.syncNow(acc.id);
  const mine = () => K.view({ from: "2027-01-01", to: "2027-02-28", who: "person.ben" }).events.filter((e) => e.cal === home);
  await assert.rejects(K.saveEvent({ cal: home, title: "x", start: "2027-01-07T07:00", repeat: { freq: "stündlich" } }, "person.ben"), (e) => e.status === 400 && /Wiederholung kenne ich nicht/.test(e.message));
  const ev = (await K.saveEvent({ cal: home, title: "Müllabfuhr", start: "2027-01-07T07:00", end: "2027-01-07T07:30", repeat: { freq: "weekly", interval: 2, days: ["TH"], count: 3 } }, "person.ben")).event;
  assert.deepEqual(ev.repeat, { freq: "weekly", interval: 2, days: ["TH"], until: null, count: 3 }); assert.equal(ev.start, "2027-01-07T07:00:00+01:00");
  assert.equal(ev.title, "Müllabfuhr"); assert.equal(Object.keys(st.objs).length, 2); assert.equal(mine().filter((e) => e.uid === ev.uid).length, 3);
  const eins = mine().find((e) => e.uid === "eins"); await K.saveEvent({ id: eins.id, title: "Verlegt", start: "2027-01-06T11:00" }, "person.ben");
  const file = st.objs["/111/calendars/home/eins.ics"]; assert.match(file.ics, /SUMMARY:Verlegt/); assert.match(file.ics, /X-APPLE-TRAVEL:ja/); assert.match(file.ics, /TRIGGER:-PT15M/);
  file.etag = '"fremd"'; file.ics = file.ics.replace("Verlegt", "Vom Handy");
  await assert.rejects(K.saveEvent({ id: eins.id, title: "Überschreiben" }, "person.ben"), (e) => e.status === 409 && /anderen Gerät/.test(e.message));
  assert.match(st.objs["/111/calendars/home/eins.ics"].ics, /Vom Handy/); assert.equal(mine().find((e) => e.uid === "eins").title, "Vom Handy");
  await K.deleteEvent({ id: mine().find((e) => e.uid === ev.uid && e.start.startsWith("2027-01-21")).id, scope: "one" }, "person.ben"); assert.equal(mine().filter((e) => e.uid === ev.uid).length, 2);
  await K.deleteEvent({ id: mine().find((e) => e.uid === ev.uid).id, scope: "all" }, "person.ben"); assert.deepEqual(Object.keys(st.objs), ["/111/calendars/home/eins.ics"]);
});
test("Anbieter: Störung und falsches Passwort lassen die letzten Termine stehen, andere Konten laufen weiter", async () => {
  const st = provider(); st.ctag = 500; await K.syncNow(acc.id); const count = () => K.view({ from: "2027-01-01", to: "2027-01-31" , who: H.ADMIN }).events.filter((e) => e.cal === home).length; assert.equal(count(), 1);
  st.down = true; await K.syncAccount(acc.id); assert.match(K.account(acc.id).error, /Verbindung abgelehnt/); assert.equal(count(), 1);
  st.down = false; st.broken = true; await K.syncAccount(acc.id); assert.match(K.account(acc.id).error, /Störung/); assert.equal(count(), 1);
  st.broken = false; st.pass = "widerrufen"; st.ctag++; await K.syncAccount(acc.id); assert.match(K.account(acc.id).error, /app-spezifisches Passwort/); assert.equal(count(), 1);
  st.pass = "abcd-efgh-ijkl-mnop"; await K.syncAccount(acc.id); assert.equal(K.account(acc.id).error, null); assert.ok(K.account(acc.id).lastSync);
});
test("Beim Anbieter gelöschter Kalender: Hinweis, dann hier löschbar", async () => {
  const st = provider(); await assert.rejects(K.saveCalendar({ id: home, delete: true }), /Nur eigene Kalender/); st.weg = true; await K.syncNow(acc.id);
  assert.match(K.calendar(home).error, /nicht mehr/); st.weg = false; await K.syncNow(acc.id); assert.equal(K.calendar(home).error, null); assert.equal(K.calendar(home).on, true);
  st.weg = true; await K.syncNow(acc.id); assert.equal((await K.saveCalendar({ id: home, delete: true })).ok, true); assert.equal(K.calendar(home), null);
});
test("Anbieter mit abgelehntem sync-token: Rückfall auf den Vergleich der Stände", async () => {
  const st = provider({ token: true }), a = { url: "https://caldav.icloud.com/", user: "anna@example.org", pass: st.pass, preset: "icloud" }, cal = { href: "https://p42-caldav.icloud.com/111/calendars/home/" };
  let s = await D.sync(a, cal); assert.equal(s.token, "t1"); st.objs["/111/calendars/home/zwei.ics"] = { etag: '"9"', ics: ics("zwei") }; delete st.objs["/111/calendars/home/eins.ics"]; st.ctag++;
  s = await D.sync(a, cal, s); assert.deepEqual(Object.keys(s.objs), ["/111/calendars/home/zwei.ics"]); assert.deepEqual(s.gone, ["/111/calendars/home/eins.ics"]);
});
test("Zugangsdaten gehen nie an fremde oder unverschlüsselte Adressen", async () => {
  for (const [to, msg] of [["https://caldav.icloud.com.example.org/", /fremde Adresse/], ["http://p1-caldav.icloud.com/", /unverschlüsselte Adresse/]]) {
    const st = provider({ redirect: to }); await assert.rejects(D.discover({ url: "https://caldav.icloud.com/", user: "anna@example.org", pass: "geheim", preset: "icloud" }), msg);
    assert.ok(st.seen.every((s) => s.host === "caldav.icloud.com"));
  }
  assert.equal(D.site("a.b.example.co.uk"), "example.co.uk"); assert.notEqual(D.site("eins.synology.me"), D.site("zwei.synology.me")); assert.equal(D.site("192.168.0.5"), "192.168.0.5");
  assert.equal(D.presetUrl("gmx", "a@example.org"), "https://caldav.gmx.net/"); assert.equal(D.presetUrl("webde"), "https://caldav.web.de/");
});
test("Digest-Anmeldung (manche eigene Server)", async () => {
  let hits = 0; D.setTransport(async (url, o) => { hits++; const a = o.headers.authorization || ""; return a.startsWith("Digest ") && /response="[0-9a-f]{32}"/.test(a) && /nc=0000000\d/.test(a) ? new Response("ok") : new Response("", { status: 401, headers: { "www-authenticate": 'Digest realm="Kalender", nonce="abc", qop="auth", algorithm=MD5' } }); });
  const r = await D.request({ url: "https://dav.example.org/", user: "anna", pass: "x" }, "GET", "https://dav.example.org/a"); assert.equal(r.status, 200); assert.equal(hits, 2);
});
test("XML: Vorsilben, Standard-Namensräume, CDATA, Sonderzeichen; nichts Fremdes wird nachgeladen", () => {
  const r = D.parseXml(`<!DOCTYPE a [<!ENTITY x SYSTEM "file:///etc/passwd">]><a xmlns="DAV:" xmlns:k='urn:k'><!-- <b/> --><k:b t="1 &gt; 0">A &amp; &#66;&#x43;<![CDATA[<d>]]>&x;</k:b><b xmlns="urn:neu"/></a>`);
  assert.equal(r.ns, "DAV:"); assert.deepEqual(r.children.map((c) => [c.ns, c.name]), [["urn:k", "b"], ["urn:neu", "b"]]); assert.equal(r.children[0].text, "A & BC<d>&x;"); assert.equal(r.children[0].attrs.t, "1 > 0");
  for (const s of ["", "<a>", "<a></b>", "kein xml"]) assert.throws(() => D.parseXml(s), /XML/);
});

// ---------- Abo-Link ----------
const FEED = "https://kalender.example.org/privat-7f3a9c/basic.ics";
const feed = (uid = "f1", title = "Ferien") => `BEGIN:VCALENDAR\nVERSION:2.0\nX-WR-CALNAME:Schulferien\nBEGIN:VEVENT\nUID:${uid}\nDTSTART;VALUE=DATE:20270201\nDTEND;VALUE=DATE:20270206\nSUMMARY:${title}\nEND:VEVENT\nEND:VCALENDAR\n`;
test("Abo-Link: webcal wird https, unverändert spart Daten, Link taucht nirgends auf", async () => {
  const calls = []; let answer = () => new Response(feed(), { headers: { etag: '"v1"', "last-modified": "Mon, 01 Dec 2026 10:00:00 GMT" } });
  D.setTransport(async (url, o) => { calls.push([url, o.headers]); return answer(); });
  const r = await K.saveAccount({ type: "ics", url: FEED.replace("https", "webcal") }); assert.equal(calls[0][0], FEED);
  assert.equal(r.account.name, "Schulferien"); assert.equal(r.account.urlSet, true); assert.equal(r.account.url, null); assert.equal(r.calendars[0].writable, false);
  await K.saveCalendar({ id: r.calendars[0].id, on: true, see: "alle" }); const mine = () => K.view({ from: "2027-02-01", to: "2027-02-28", who: "person.ben" }).events.filter((e) => e.cal === r.calendars[0].id);
  assert.deepEqual(mine().map((e) => [e.start, e.end, e.allDay, e.canEdit]), [["2027-02-01", "2027-02-06", true, false]]);
  answer = () => new Response(null, { status: 304 }); await K.syncNow(r.account.id); assert.equal(calls.at(-1)[1]["if-none-match"], '"v1"'); assert.equal(mine().length, 1);
  answer = () => new Response("<html>Anmelden</html>", { headers: { "content-type": "text/html" } }); await K.syncNow(r.account.id); assert.match(K.account(r.account.id).error, /kein Kalender/); assert.equal(mine().length, 1);
  answer = () => new Response("", { status: 404 }); await K.syncNow(r.account.id); assert.match(K.account(r.account.id).error, /neu kopieren/); assert.equal(mine().length, 1);
  await assert.rejects(K.saveEvent({ id: mine()[0].id, title: "x" }, H.ADMIN), (e) => e.status === 403);
  const out = JSON.stringify([await K.adminView([]), K.view({ from: "2027-02-01", to: "2027-02-28", who: H.ADMIN }), core.logLines || []]); for (const s of ["privat-7f3a9c", "abcd-efgh"]) assert.ok(!out.includes(s));
  const logs = fs.readdirSync(process.env.HOMECONTROL_DATA_DIR).filter((f) => /log/i.test(f)).map((f) => fs.readFileSync(process.env.HOMECONTROL_DATA_DIR + "/" + f, "utf8")).join(""); for (const s of ["privat-7f3a9c", "abcd-efgh", "anna-geheim", "ben-geheim"]) assert.ok(!logs.includes(s));
  D.setTransport(async () => new Response("x".repeat(100), { headers: { "content-length": String(30 * 1024 * 1024) } })); await assert.rejects(K.saveAccount({ type: "ics", url: FEED }), /zu groß/);
  await K.saveAccount({ id: r.account.id, delete: true }); assert.equal(K.calendar(r.calendars[0].id), null);
});
test("Zu viele falsche Passwörter am Kalender sperren die Adresse", async () => {
  for (let i = 0; i < 6; i++) await dav("PROPFIND", "/dav/", ["Ben", "falsch-" + i]);
  assert.equal((await dav("PROPFIND", "/dav/", ["Ben", "ben-geheim"])).code, 429);
});
