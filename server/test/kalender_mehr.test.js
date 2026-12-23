// Home Control – © 2026 Niko.T (github.com/niko-apps) · MIT-Lizenz
// Kalender: neue Termin-Angaben, mehrere Kalender, Kategorien, Suche, Einblick, Papierkorb, Einladungen, Fotos, Weitergeben, Erinnerungen, Feiertage, Speicher
"use strict";
process.env.TZ = "Europe/Berlin";
process.env.HOMECONTROL_DATA_DIR = require("fs").mkdtempSync(require("os").tmpdir() + "/hc-kalmehr-");
const test = require("node:test"), assert = require("node:assert"), http = require("node:http"), fs = require("fs"), path = require("path");
const core = require("../src/core"), ha = require("../src/ha"), H = require("../src/house"), phones = require("../src/phones");
const GEHEIM = require("crypto").randomBytes(12).toString("hex");   // nur für diesen Testlauf
core.saveSettings({ apiSecret: GEHEIM, lockAttempts: 50 });
ha.persons = async () => [["anna", "Anna"], ["ben", "Ben"], ["kind", "Kind"], ["gast", "Gast"]].map(([i, n]) => ({ id: "person." + i, name: n, home: true }));
H.savePermissions({ default: "member", persons: { "person.anna": { role: "admin" }, "person.ben": { role: "member" }, "person.kind": { role: "child" }, "person.gast": { role: "guest" } }, groups: H.BASE_GROUPS });
const post = []; phones.notify = async (wen, titel, text, x) => { post.push({ wen, titel, text, ...x }); return { sent: true, results: [1] }; };
// Nachgebautes Home Assistant mit der Integration „Feiertag“
const HA = { flows: new Map(), eintraege: new Map(), n: 0, weg: [], bereiche: [] };
ha.states = async () => [...HA.eintraege.values()].map((e) => ({ entity_id: e.entity, state: "off", attributes: { friendly_name: e.name, supported_features: 0 } }));
ha.state = async (id) => { const s = (await ha.states()).find((x) => x.entity_id === id); if (!s) throw Object.assign(new Error("weg"), { status: 404 }); return s; };
ha.wsCall = async (t) => (t === "config/entity_registry/list" ? [...HA.eintraege].map(([id, e]) => ({ entity_id: e.entity, config_entry_id: id })) : null);
ha.request = async (p, { method = "GET", body } = {}) => {
  const F = "/config/config_entries/flow", neu = (land, region) => { const id = "eintrag" + ++HA.n; HA.eintraege.set(id, { entity: "calendar.feiertag_" + HA.n, name: land + (region ? ", " + region : "") }); return { type: "create_entry", title: land, result: { entry_id: id } }; };
  if (p === F) { const id = "flow-" + ++HA.n + "-abc"; HA.flows.set(id, {}); return { flow_id: id, type: "form", step_id: "user", data_schema: [{ name: "country", default: "DE", selector: { country: { countries: ["DE", "GR", "MC"] } } }] }; }
  if (p.startsWith(F + "/")) {
    const id = p.slice(F.length + 1), f = HA.flows.get(id); if (!f) throw Object.assign(new Error("weg"), { status: 404 }); if (method === "DELETE") { HA.flows.delete(id); return {}; }
    if (body.country === "MC") { HA.flows.delete(id); return neu("Monaco"); } if (body.country) { f.land = body.country; return { flow_id: id, type: "form", step_id: "options", data_schema: [{ name: "province", selector: { select: { options: [{ value: "BY", label: "Bayern" }, { value: "BE", label: "Berlin" }, { value: "Augsburg", label: "" }] } } }, { name: "categories", selector: { select: { options: ["catholic", "school"] } } }] }; }
    HA.flows.delete(id); if (f.land === "GR") return { type: "abort", reason: "already_configured" }; HA.letzte = body; return neu(f.land, body.province);
  }
  if (p.startsWith("/config/config_entries/entry/")) { HA.weg.push(p.slice(29)); HA.eintraege.delete(p.slice(29)); return {}; }
  if (p.startsWith("/calendars/")) {                                     // wie in echt: nur das erste und das letzte Jahr des Zeitraums
    const u = new URL("http://x" + p), a = u.searchParams.get("start"), b = u.searchParams.get("end"); HA.bereiche.push([a, b]); return [...new Set([a.slice(0, 4), b.slice(0, 4)])].map((j) => ({ start: { date: j + "-01-01" }, end: { date: j + "-01-02" }, summary: "Neujahr" })).filter((e) => e.start.date >= a.slice(0, 10) && e.start.date < b.slice(0, 10));
  }
  return [];
};
const { handle } = require("../src/server"), L = require("../src/logins"), K = require("../src/calendar"), M = require("../src/kalmehr"), A = require("../src/kalaufgaben"), R = require("../src/calremind"), I = require("../src/ical"), SP = require("../src/speicher");
let base, server; const tok = {}, cal = {};
test.before(async () => {
  server = http.createServer((q, s) => handle(q, s).catch((e) => { s.writeHead(e.status || 500, { "content-type": "application/json" }); s.end(JSON.stringify({ error: e.message })); }));
  await new Promise((r) => server.listen(0, "127.0.0.1", r)); base = "http://127.0.0.1:" + server.address().port;
  for (const p of ["anna", "ben", "kind", "gast"]) tok[p] = L.issue("person." + p, "handy-" + p + "-0001");
  for (const [k, b] of Object.entries({ fam: { name: "Familie", see: "alle", edit: "alle" }, arb: { name: "Arbeit", see: "alle", edit: "alle" }, ben: { name: "Bens Kalender", owner: "person.ben", see: [], edit: ["person.ben"] } })) cal[k] = (await call("anna", "POST", "/api/admin/calendar/calendar", { create: true, ...b })).body.calendar.id;
});
test.after(() => { server.close(); server.closeAllConnections(); });
const call = async (who, method, p, body) => { const r = await fetch(base + p, { method, headers: { "content-type": "application/json", "x-homecontrol-token": tok[who] }, body: body ? JSON.stringify(body) : undefined }); return { code: r.status, body: await r.json() }; };
const gut = async (...a) => { const r = await call(...a); assert.equal(r.code, 200, a[2] + " " + JSON.stringify(r.body)); return r.body; };
const tage = (n) => I.dateStr(I.floorDay(I.toLocal(I.houseZone(), Date.now())) + n * I.DAY);
const termin = async (who, b) => (await gut(who, "POST", "/calendar/event", b)).event;
const sicht = async (who, a = -5, b = 30) => (await gut(who, "GET", `/calendar?from=${tage(a)}&to=${tage(b)}`));
const roh = (id) => { const f = K.find(id); return K.objsOf(f.cal)[f.o.path].ics; };

test("Neue Angaben: Link, beschäftigt, Wegezeit, Gäste – gespeichert wie bei Apple", async () => {
  const e = await termin("ben", { cal: cal.fam, title: "Arzt", start: tage(3) + "T10:00", end: tage(3) + "T11:00", url: "www.praxis.de/termin", busy: false, travel: 30, gaeste: [{ name: "Opa", mail: "Opa@Example.org" }] });
  assert.deepEqual([e.url, e.busy, e.travel, e.gaeste], ["https://www.praxis.de/termin", false, 30, [{ name: "Opa", mail: "opa@example.org", st: "offen" }]]);
  const t = roh(e.id); assert.match(t, /TRANSP:TRANSPARENT/); assert.match(t, /X-APPLE-TRAVEL-DURATION;VALUE=DURATION:PT30M/); assert.match(t, /URL;VALUE=URI:https:\/\/www\.praxis\.de\/termin/);
  const n = (await gut("ben", "POST", "/calendar/event", { id: e.id, url: "", busy: true, travel: 0, gaeste: [] })).event; assert.deepEqual([n.url, n.busy, n.travel, n.gaeste], ["", true, 0, []]); assert.doesNotMatch(roh(n.id), /TRAVEL|ATTENDEE|URL/);
  for (const url of ["javascript:alert(1)", "data:text/html,x", "file:///etc/passwd"]) assert.equal((await call("ben", "POST", "/calendar/event", { id: e.id, url })).code, 400, url);
  assert.equal((await call("ben", "POST", "/calendar/event", { id: e.id, gaeste: [{ mail: "kein@" }] })).code, 400);
});
test("Wegezeit: „30 Minuten vorher“ zählt ab dem Losfahren", async () => {
  const start = Date.parse(tage(4) + "T08:00:00Z"), e = await termin("ben", { cal: cal.fam, title: "Zug", start: new Date(start).toISOString(), end: new Date(start + 3600e3).toISOString(), travel: 45, remind: [{ how: "notify", min: 30 }], wer: { persons: ["person.ben"] } });
  let jetzt = start - 76 * 60e3; post.length = 0; R.setEnv({ now: () => jetzt, notify: phones.notify, quiet: () => false }); await R.tick(); assert.equal(post.length, 0); jetzt = start - 74 * 60e3; await R.tick();
  assert.equal(post.length, 1); assert.match(post[0].text, /Losfahren um \d\d:\d\d Uhr/); R.setEnv({}); await gut("ben", "POST", "/calendar/event/delete", { id: e.id });
});
test("Ein Termin in mehreren Kalendern: einmal sichtbar, gemeinsam geändert und gelöscht", async () => {
  const e = await termin("anna", { cals: [cal.fam, cal.arb], title: "Messe", start: tage(6), end: tage(8), allDay: true }), da = async (w) => (await sicht(w)).events.filter((x) => x.title.startsWith("Messe"));
  assert.deepEqual((await da("anna")).map((x) => [...x.cals].sort()), [[cal.fam, cal.arb].sort()]);
  const n = await termin("anna", { id: e.id, title: "Messe Köln" }); assert.deepEqual((await da("ben")).map((x) => x.title), ["Messe Köln"]); assert.equal([cal.fam, cal.arb].every((c) => Object.values(K.objsOf(K.calendar(c))).some((o) => o.ics.includes("Messe Köln"))), true);
  await termin("anna", { id: n.id, title: "Messe Köln", cals: [cal.arb] }); let l = await da("anna"); assert.deepEqual(l.map((x) => x.cals), [[cal.arb]]); assert.equal(K.load().verbund.length, 0);
  await termin("anna", { id: l[0].id, cals: [cal.arb, cal.fam, cal.ben] }); l = await da("anna"); assert.equal(l[0].cals.length, 3); assert.equal(l.length, 1);
  assert.equal((await call("ben", "POST", "/calendar/event", { cals: [], title: "x", start: tage(1) })).code, 400);
  await gut("anna", "POST", "/calendar/event/delete", { id: l[0].id }); assert.equal((await da("anna")).length, 0); assert.equal(K.load().verbund.length, 0);
  const korb = (await gut("anna", "GET", "/calendar/papierkorb")).items.filter((i) => i.title === "Messe Köln"); assert.equal(korb.length, 1);
  await gut("anna", "POST", "/calendar/papierkorb", { ids: [korb[0].id], was: "zurueck" }); l = await da("anna"); assert.deepEqual(l.map((x) => x.cals.length), [3]); await gut("anna", "POST", "/calendar/event/delete", { id: l[0].id });
});
test("Kategorien: automatisch, einzeln, für alle mit dem Namen, eigene anlegen und löschen", async () => {
  const f = await termin("ben", { cal: cal.fam, title: "Friseur Emil", start: tage(-2) + "T10:00", end: tage(-2) + "T11:30" }), a = await termin("ben", { cal: cal.arb, title: "Sitzung", start: tage(-2) + "T13:00", end: tage(-2) + "T14:00" }); assert.deepEqual([f.kat, a.kat], ["sonstiges", "arbeit"]);
  const eig = await gut("ben", "POST", "/calendar/kategorien", { name: "Schönheit", color: "#AA3377" }), kat = async (t) => (await sicht("ben")).events.filter((e) => e.title === t).map((e) => e.kat);
  await gut("ben", "POST", "/calendar/kategorie", { ids: [f.id], kat: eig.id }); assert.deepEqual(await kat("Friseur Emil"), [eig.id]);
  const g = await termin("ben", { cal: cal.fam, title: "friseur emil", start: tage(5) + "T10:00", end: tage(5) + "T11:00" }); assert.equal(g.kat, "sonstiges"); await gut("ben", "POST", "/calendar/kategorie", { ids: [f.id], kat: "privat", alle: true }); assert.deepEqual([...await kat("Friseur Emil"), ...await kat("friseur emil")], ["privat", "privat"]);
  await gut("ben", "POST", "/calendar/kategorie", { ids: [f.id], kat: eig.id }); await gut("ben", "POST", "/calendar/kategorien", { id: eig.id, delete: true }); assert.deepEqual(await kat("Friseur Emil"), ["privat"]);
  assert.equal((await call("ben", "POST", "/calendar/kategorien", { name: "privat" })).code, 400); assert.equal((await call("kind", "POST", "/calendar/kategorien", { name: "X" })).code, 403); assert.equal((await call("ben", "POST", "/calendar/kategorie", { ids: [f.id], kat: "gibtsnicht" })).code, 404);
  await gut("ben", "POST", "/calendar/kategorien", { id: "arbeit", name: "Büro", color: "#112233" }); assert.deepEqual((await sicht("ben")).kategorien.find((k) => k.id === "arbeit"), { id: "arbeit", name: "Büro", color: "#112233", eigen: false, umbenannt: true }); await gut("ben", "POST", "/calendar/kategorien", { id: "arbeit", delete: true });
});
test("Suche: Wörter in beliebiger Reihenfolge, Zeitraum, Person – fremde Kalender bleiben verborgen", async () => {
  await termin("ben", { cal: cal.ben, title: "Zahnärztin", place: "Köln", start: tage(-20) + "T09:00", end: tage(-20) + "T10:00" }); await termin("ben", { cal: cal.ben, title: "Zahnarzt alt", start: tage(-900) + "T09:00", end: tage(-900) + "T10:00" });
  const q = async (w, x) => { const r = await gut(w, "GET", "/calendar/suche?" + new URLSearchParams(x)); return [...r.kommt, ...r.war].map((e) => e.title); };
  assert.deepEqual(await q("ben", { q: "koln zahnarzt", zeit: "30tage" }), ["Zahnärztin"]); assert.deepEqual(await q("ben", { q: "zahn", zeit: "7tage" }), []); assert.deepEqual(await q("ben", { q: "zahn", zeit: "5jahre" }), ["Zahnärztin", "Zahnarzt alt"]);
  assert.deepEqual(await q("kind", { q: "zahn", zeit: "5jahre" }), []); assert.deepEqual(await q("ben", { q: "zahn", zeit: "alle", wer: "person.anna" }), []); assert.deepEqual(await q("anna", { q: "zahn", zeit: "alle", wer: "person.ben" }), ["Zahnärztin", "Zahnarzt alt"]);
  assert.equal((await call("ben", "GET", "/calendar/suche?q=")).code, 400); assert.equal((await call("ben", "GET", "/calendar/suche?q=x&zeit=quatsch")).code, 400);
});
test("Zeiträume am festen Tag: Mittwoch, 23. Dezember 2026", () => {
  M.setUhr(() => Date.parse("2026-12-23T20:00:00+01:00")); const z = (x) => M.zeitraum(x).map((t) => I.dateStr(t)).join(" ");
  assert.deepEqual(["heute", "7tage", "30tage", "jahr", "5jahre", "diesewoche", "letztewoche", "diesermonat", "letztermonat", "diesesjahr", "letztesjahr"].map(z), ["2026-12-23 2026-12-23", "2026-12-17 2026-12-23", "2026-11-24 2026-12-23", "2026-01-01 2026-12-31", "2021-12-23 2026-12-23", "2026-12-21 2026-12-23", "2026-12-14 2026-12-20", "2026-12-01 2026-12-23", "2026-11-01 2026-11-30", "2026-01-01 2026-12-23", "2025-01-01 2025-12-31"]);
  M.setUhr(() => Date.parse("2027-01-01T00:30:00+01:00")); assert.equal(z("letztermonat"), "2026-12-01 2026-12-31"); assert.equal(z("letztewoche"), "2026-12-21 2026-12-27"); M.setUhr();
});
test("Einblick: Stunden und Tage je Kategorie, am Rand des Zeitraums abgeschnitten", async () => {
  await termin("anna", { cal: cal.arb, title: "Nachtschicht", start: "2024-12-31T22:00", end: "2025-01-01T06:00" }); await termin("anna", { cal: cal.arb, title: "Besprechung", start: "2025-03-03T09:00", end: "2025-03-03T10:30" }); await termin("anna", { cal: cal.fam, title: "Ostsee", start: "2025-07-01", end: "2025-07-08", allDay: true });
  await gut("anna", "POST", "/calendar/kategorie", { id: (await gut("anna", "GET", "/calendar/suche?q=ostsee&zeit=alle")).war[0].id, kat: "reise" });
  const r = await gut("anna", "GET", "/calendar/einblick?zeit=frei&von=2025-01-01&bis=2025-12-31"); assert.deepEqual(r.kategorien.map((k) => [k.id, k.n, k.min, k.tage]), [["reise", 1, 0, 7], ["arbeit", 2, 450, 0]]); assert.deepEqual(r.gesamt, { n: 3, min: 450, tage: 7 }); assert.deepEqual(r.events.map((e) => e.title), ["Nachtschicht", "Besprechung", "Ostsee"]);
});
test("Papierkorb: ganze Serie, einzelnes Vorkommen, mehrere auf einmal, Rechte, endgültig löschen", async () => {
  const s = await termin("ben", { cal: cal.fam, title: "Yoga", start: tage(1) + "T18:00", end: tage(1) + "T19:00", repeat: { freq: "daily", interval: 1, count: 5 }, remind: [{ how: "notify", min: 10 }] }), da = async () => (await sicht("ben")).events.filter((e) => e.title.startsWith("Yoga")); let l = await da(); assert.equal(l.length, 5);
  await termin("ben", { id: l[2].id, scope: "one", title: "Yoga im Park" }); l = await da(); await gut("ben", "POST", "/calendar/event/delete", { ids: [l[1].id, l[2].id], scope: "one" }); assert.equal((await da()).length, 3);
  const korb = async (w = "ben") => (await gut(w, "GET", "/calendar/papierkorb")).items; let k = (await korb()).filter((i) => i.one); assert.deepEqual(k.map((i) => i.title).sort(), ["Yoga", "Yoga im Park"]); assert.equal((await korb("kind")).length, 0);
  assert.equal((await gut("ben", "POST", "/calendar/papierkorb", { ids: k.map((i) => i.id), was: "zurueck" })).n, 2); assert.deepEqual((await da()).map((e) => e.title), ["Yoga", "Yoga", "Yoga im Park", "Yoga", "Yoga"]);
  await gut("ben", "POST", "/calendar/event/delete", { id: s.id, scope: "all" }); assert.equal((await da()).length, 0); k = (await korb()).filter((i) => i.title.startsWith("Yoga")); assert.equal(k.length, 1); await gut("ben", "POST", "/calendar/papierkorb", { ids: [k[0].id], was: "zurueck" }); l = await da(); assert.equal(l.length, 5); assert.deepEqual(l[0].remind, [{ how: "notify", min: 10 }]);
  await gut("ben", "POST", "/calendar/event/delete", { id: s.id, scope: "all" }); k = (await korb()).filter((i) => i.title.startsWith("Yoga")); assert.equal((await call("kind", "POST", "/calendar/papierkorb", { ids: [k[0].id], was: "weg" })).code, 404); await gut("ben", "POST", "/calendar/papierkorb", { ids: [k[0].id], was: "weg" }); assert.equal((await korb()).some((i) => i.title.startsWith("Yoga")), false);
});
test("Einladen in der Familie: Mitteilung mit Knöpfen, Antwort, Termin aus fremdem Kalender wird sichtbar", async () => {
  post.length = 0; const e = await termin("ben", { cal: cal.ben, title: "Überraschung", start: tage(7) + "T15:00", end: tage(7) + "T16:00", familie: ["person.kind", "person.ben"] }); await new Promise((r) => { setTimeout(r, 30); });
  assert.deepEqual(e.familie, [{ person: "person.kind", st: "offen" }]); assert.deepEqual(post.map((p) => p.wen), [["person.kind"]]); assert.match(post[0].text, /^Von Ben · /); assert.deepEqual(post[0].actions.map((a) => a.title), ["Zusagen", "Absagen", "Vielleicht"]);
  let v = await sicht("kind"); assert.equal(v.einladungen, 1); assert.deepEqual(v.events.filter((x) => x.title === "Überraschung").map((x) => [x.canEdit, x.canDelete]), [[false, false]]); assert.equal(v.calendars.find((c) => c.id === cal.ben).name, "Einladungen"); assert.equal((await sicht("gast")).events.length, 0);
  assert.equal((await call("kind", "POST", "/calendar/event/delete", { id: e.id })).code, 404); assert.equal(R.onAction(post[0].actions[0].action), true); await new Promise((r) => { setTimeout(r, 30); }); assert.match(post[1].titel, /Kind hat zugesagt/); assert.deepEqual(post[1].wen, ["person.ben"]);
  const ei = async (w) => (await gut(w, "GET", "/calendar/einladungen")).items.filter((i) => i.event.title === "Überraschung").map((i) => [i.art, i.st || i.event.familie[0].st]); assert.deepEqual(await ei("kind"), [["erhalten", "ja"]]); assert.deepEqual(await ei("ben"), [["gesendet", "ja"]]);
  await gut("kind", "POST", "/calendar/einladung", { id: e.id, st: "nein" }); assert.equal((await sicht("kind")).events.some((x) => x.title === "Überraschung"), false); assert.deepEqual(await ei("kind"), [["erhalten", "nein"]]); assert.equal((await call("gast", "POST", "/calendar/einladung", { id: e.id, st: "ja" })).code, 404);
  assert.equal((await call("kind", "POST", "/calendar/einladung", { id: e.id, st: "quatsch" })).code, 400);
});
test("Einladung von außen beantworten: eigene Adresse wird gefunden, fremde Zeilen bleiben unverändert", () => {
  const t = ["BEGIN:VCALENDAR", "VERSION:2.0", "BEGIN:VEVENT", "UID:e1", "DTSTART:20270105T090000Z", "DTEND:20270105T100000Z", "SUMMARY:Runde", "ORGANIZER;CN=Chef:mailto:chef@firma.example", 'ATTENDEE;CN="Ben, B.";PARTSTAT=NEEDS-ACTION;RSVP=TRUE:MAILTO:Ben@example.org', "ATTENDEE;CN=Eva;PARTSTAT=ACCEPTED:mailto:eva@example.org", "END:VEVENT", "END:VCALENDAR", ""].join("\r\n");
  const neu = I.serialize(I.answer(I.parse(t), "e1", ["ben@example.org"], "ja")).replace(/\r\n /g, ""); assert.match(neu, /ATTENDEE;CN="Ben, B\.";PARTSTAT=ACCEPTED:MAILTO:Ben@example\.org/); assert.match(neu, /ATTENDEE;CN=Eva;PARTSTAT=ACCEPTED:mailto:eva@example\.org/); assert.equal(I.answer(I.parse(t), "e1", ["fremd@example.org"], "ja"), null);
  const ev = I.parse(t).comps[0]; assert.deepEqual([I.orgaOf(ev).mail, I.guestsOf(ev).map((g) => [g.name, g.st])], ["chef@firma.example", [["Ben, B.", "offen"], ["Eva", "ja"]]]);
});
const JPG = "data:image/jpeg;base64," + Buffer.concat([Buffer.from([0xff, 0xd8, 0xff, 0xe0]), Buffer.alloc(500, 7)]).toString("base64");
test("Fotos: nur echte Bilder, nur mit Recht, höchstens acht, verwaiste werden aufgeräumt", async () => {
  const e = await termin("ben", { cal: cal.fam, title: "Fototag", start: tage(2) + "T10:00", end: tage(2) + "T11:00" }), dazu = (w, x = {}) => call(w, "POST", "/calendar/foto", { id: e.id, bild: JPG, klein: JPG, ...x });
  assert.equal((await dazu("ben", { bild: "data:image/svg+xml;base64,PHN2Zz4=" })).code, 400); assert.equal((await dazu("ben", { bild: "data:image/jpeg;base64," + Buffer.from("<script>").toString("base64") })).code, 400); assert.equal((await dazu("kind")).code, 404);
  let r; for (let i = 0; i < 8; i++) { r = await dazu("ben"); assert.equal(r.code, 200); } assert.equal((await dazu("ben")).code, 400); const [a] = r.body.fotos, ord = path.join(process.env.HOMECONTROL_DATA_DIR, "kalenderfotos");
  assert.equal((await gut("ben", "GET", `/calendar/foto?id=${e.id}&foto=${a}&gross=1`)).bild, JPG); assert.equal((await call("kind", "GET", `/calendar/foto?id=${e.id}&foto=${a}`)).code, 404); assert.equal((await call("ben", "GET", `/calendar/foto?id=${e.id}&foto=../../settings`)).code, 404);
  assert.equal((await gut("ben", "POST", "/calendar/foto/loeschen", { id: e.id, foto: a })).fotos.length, 7); await gut("ben", "POST", "/calendar/event/delete", { id: e.id }); const alt = new Date(Date.now() - 3 * 864e5); for (const f of fs.readdirSync(ord)) fs.utimesSync(path.join(ord, f), alt, alt);
  assert.equal(M.putzen(), 2); assert.equal(fs.readdirSync(ord).length, 14);      // die sieben im Papierkorb bleiben
});
test("Weitergeben: Kalender-Datei ohne Gäste-Adressen, einzelne Vorkommen ohne Serie", async () => {
  const e = await termin("ben", { cal: cal.fam, title: "Chor: Probe/1", place: "Saal", start: tage(1) + "T20:00", end: tage(1) + "T21:00", repeat: { freq: "weekly", interval: 1 }, gaeste: [{ mail: "geheim@example.org" }] }), l = (await sicht("ben")).events.filter((x) => x.title === "Chor: Probe/1");
  const ein = await gut("ben", "POST", "/calendar/datei", { ids: [l[0].id] }), ser = await gut("ben", "POST", "/calendar/datei", { ids: [l[0].id], serie: true }); assert.equal(ein.name, "Chor Probe1"); const ev = (t) => t.slice(t.indexOf("BEGIN:VEVENT")); assert.doesNotMatch(ein.ics + ser.ics, /geheim/); assert.doesNotMatch(ev(ein.ics), /RRULE/); assert.match(ev(ser.ics), /RRULE/); assert.match(ein.ics, /BEGIN:VTIMEZONE/); assert.equal(I.parse(ser.ics).comps.filter((c) => c.name === "VEVENT").length, 1);
  assert.equal((await gut("ben", "POST", "/calendar/datei", { ids: l.map((x) => x.id) })).n, l.length); assert.equal((await call("kind", "POST", "/calendar/datei", { ids: [e.id] })).code, 404);
});
test("Erinnerungen: anlegen, im Kalender, abhaken, wiederholen, Papierkorb, nur für die Richtigen", async () => {
  const neu = async (w, b) => (await gut(w, "POST", "/calendar/aufgabe", b)).aufgabe, liste = (w) => gut(w, "GET", "/calendar/aufgaben"), a = await neu("ben", { title: "Pass verlängern", due: tage(3) }), b = await neu("kind", { title: "Hausaufgaben", due: tage(-1) + "T16:00" }); assert.deepEqual([a.fuer, a.allDay, b.ueber], [["person.ben"], true, true]);
  assert.deepEqual((await liste("kind")).offen.map((x) => x.title), ["Hausaufgaben"]); assert.equal((await call("kind", "POST", "/calendar/aufgabe/erledigt", { id: a.id })).code, 404); assert.equal((await call("kind", "POST", "/calendar/aufgabe", { title: "x", fuer: ["person.anna"] })).code, 403);
  assert.deepEqual((await sicht("kind")).aufgaben.map((x) => [x.title, x.tag]), [["Hausaufgaben", tage(0)]]); await gut("kind", "POST", "/calendar/aufgabe/erledigt", { id: b.id }); const l = await liste("kind"); assert.deepEqual([l.offen.length, l.erledigt[0].title, l.erledigt[0].doneBy], [0, "Hausaufgaben", "person.kind"]); await gut("kind", "POST", "/calendar/aufgabe/erledigt", { id: b.id, an: false }); assert.equal((await liste("kind")).offen.length, 1);
  const w = await neu("ben", { title: "Müll", due: tage(0), repeat: { freq: "weekly" } }); await gut("ben", "POST", "/calendar/aufgabe/erledigt", { id: w.id }); const m = (await liste("ben")); assert.equal(m.offen.find((x) => x.title === "Müll").due, tage(7)); assert.equal(m.erledigt.filter((x) => x.title === "Müll").length, 1);
  await gut("ben", "POST", "/calendar/aufgabe/loeschen", { id: a.id }); const k = (await gut("ben", "GET", "/calendar/papierkorb")).items.find((i) => i.art === "erinnerung"); assert.equal(k.title, "Pass verlängern"); assert.equal((await gut("kind", "GET", "/calendar/papierkorb")).items.length, 0); await gut("ben", "POST", "/calendar/papierkorb", { ids: [k.id], was: "zurueck" }); assert.equal((await liste("ben")).offen.some((x) => x.id === a.id), true);
  for (const x of [{ title: " " }, { title: "x", due: "2026-13-40" }, { title: "x", repeat: { freq: "weekly" } }]) assert.equal((await call("ben", "POST", "/calendar/aufgabe", x)).code, 400, JSON.stringify(x));
  assert.equal((await gut("ben", "GET", "/calendar/suche?q=mull&zeit=alle")).aufgaben.length, 2);
});
test("Erinnerung am Monatsletzten: Februar verkürzt nur diesen einen Monat", () => {
  const n = (due, repeat, nach, anker) => A.naechste({ due, anker, repeat: { interval: 1, ...repeat } }, Date.parse(nach)); assert.equal(n("2027-01-31", { freq: "monthly" }, "2027-01-31T12:00:00+01:00"), "2027-02-28"); assert.equal(n("2027-02-28", { freq: "monthly" }, "2027-02-28T12:00:00+01:00", "2027-01-31"), "2027-03-31"); assert.equal(n("2024-02-29T08:00", { freq: "yearly" }, "2024-03-01T00:00:00Z"), "2025-02-28T08:00"); assert.equal(n("2026-12-01", { freq: "daily", interval: 3 }, "2026-12-23T12:00:00Z"), "2026-12-25");
});
test("Erinnerung aufs Handy: kommt einmal, „Erledigt“ hakt ab – eine alte Mitteilung nicht die nächste Woche", async () => {
  let jetzt = Date.parse(tage(1) + "T17:58:00+01:00"); A.setUhr(() => jetzt); const w = (await gut("ben", "POST", "/calendar/aufgabe", { title: "Blumen", due: tage(1) + "T18:00", repeat: { freq: "daily" } })).aufgabe; R.setEnv({ now: () => jetzt, notify: phones.notify, quiet: () => false }); post.length = 0;
  const zeit = I.toUtc(I.houseZone(), I.dayOf(tage(1)) + 18 * I.HOUR); jetzt = zeit - 60e3; await R.tick(); assert.equal(post.filter((p) => /Blumen/.test(p.titel)).length, 0); jetzt = zeit + 5e3; await R.tick(); await R.tick(); const p = post.filter((x) => /Blumen/.test(x.titel)); assert.equal(p.length, 1); assert.match(p[0].text, /um 18:00 Uhr fällig/); assert.deepEqual(p[0].wen, ["person.ben"]);
  const due = async () => (await gut("ben", "GET", "/calendar/aufgaben")).offen.find((x) => x.id === w.id).due; R.onAction(p[0].actions[0].action); assert.equal(await due(), tage(2) + "T18:00"); R.onAction(p[0].actions[0].action); assert.equal(await due(), tage(2) + "T18:00"); A.setUhr(); R.setEnv({});
});
test("Feiertage: Land und Bundesland wählen, alle Jahre da, jeder sieht sie, ohne Erinnerung, wieder entfernen", async () => {
  const F = "/api/admin/calendar/feiertage"; assert.equal((await call("ben", "GET", F)).code, 403); assert.deepEqual((await gut("anna", "GET", F)).laender, ["DE", "GR", "MC"]); assert.equal(HA.flows.size, 0);
  const w = await gut("anna", "POST", F, { land: "DE" }); assert.deepEqual(w.regionen.map((r) => r.name), ["Augsburg", "Bayern", "Berlin"]); assert.deepEqual(w.arten, ["catholic", "school"]); const r = await gut("anna", "POST", F, { weiter: w.weiter, land: "DE", region: "BY", arten: ["catholic"], name: "Feiertage Bayern" }); assert.deepEqual(HA.letzte, { province: "BY", categories: ["catholic"] });
  const kal = (await sicht("kind")).calendars.find((c) => c.id === r.id); assert.deepEqual([kal.name, kal.canEdit, kal.stages], ["Feiertage Bayern", false, { timed: [], allday: [] }]); const jahre = (await gut("kind", "GET", "/calendar/suche?q=neujahr&zeit=5jahre")).war.map((e) => [e.start.slice(0, 4), e.kat]), j = new Date().getFullYear(); assert.deepEqual(jahre, [0, 1, 2, 3, 4].map((n) => [String(j - n), "feiertag"]));
  await K.syncNow(); assert.equal((await gut("kind", "GET", "/calendar/suche?q=neujahr&zeit=5jahre")).war.length, 5);      // der zweite Abgleich holt nur Neues und verliert nichts
  assert.equal((await call("anna", "POST", F, { weiter: (await gut("anna", "POST", F, { land: "GR" })).weiter, land: "GR" })).code, 409); const mc = await gut("anna", "POST", F, { land: "MC", name: "Monaco" }); assert.equal((await gut("anna", "GET", F)).da.length, 2);
  const x = await gut("anna", "POST", F, { land: "DE" }); await gut("anna", "POST", F, { weiter: x.weiter, abbrechen: true }); assert.equal(HA.flows.size, 0); await gut("anna", "POST", F, { weg: true, id: r.id }); await gut("anna", "POST", F, { weg: true, id: mc.id }); assert.equal(HA.eintraege.size, 0); assert.equal((await sicht("kind")).calendars.some((c) => c.feiertage), false); assert.equal((await call("anna", "POST", F, { land: "../x" })).code, 400);
});
test("Speicher: Größen, Probe zählt nur, Zeitraum löscht genau das Gewählte", async () => {
  const S = "/api/admin/speicher"; assert.equal((await call("ben", "GET", S)).code, 403); core.writeJSON("brain.json", { enabled: true, keepMonths: 0, items: [], history: [["2021-03-01", "alt"], ["2022-12-31", "rand"], ["2023-01-01", "neu"]].map(([d, t], i) => ({ id: "g" + i, at: d + "T12:00:00.000Z", text: t, reply: "ok" })) });
  const u = await gut("anna", "GET", S), g = u.bereiche.find((b) => b.id === "gespraeche"); assert.equal(g.n, 3); assert.equal(g.von.slice(0, 10), "2021-03-01"); assert.ok(u.gesamt > 1000 && u.frei > 0 && g.bytes > 50); assert.ok(Math.abs(u.gesamt - [...u.bereiche, ...u.sonst].reduce((s, b) => s + b.bytes, 0)) < u.gesamt * 0.6);
  const p = await gut("anna", "POST", S, { bereiche: ["gespraeche"], von: "2021-01-01", bis: "2022-12-31" }); assert.deepEqual([p.probe, p.n], [true, 2]); assert.equal(core.readJSON("brain.json").history.length, 3); await gut("anna", "POST", S, { bereiche: ["gespraeche"], von: "2021-01-01", bis: "2022-12-31", probe: false }); assert.deepEqual(core.readJSON("brain.json").history.map((x) => x.text), ["neu"]);
  const alt = await termin("anna", { cal: cal.fam, title: "Uralt", start: "2022-05-05T10:00", end: "2022-05-05T11:00" }), ser = await termin("anna", { cal: cal.fam, title: "Dauerserie", start: "2022-05-05T12:00", end: "2022-05-05T13:00", repeat: { freq: "monthly", interval: 1 } }), end = await termin("anna", { cal: cal.fam, title: "Kurs", start: "2022-05-01T12:00", end: "2022-05-01T13:00", repeat: { freq: "weekly", interval: 1, count: 6 } });
  assert.equal((await gut("anna", "POST", S, { bereiche: ["termine"], bis: "2022-05-31" })).n, 1); assert.equal((await gut("anna", "POST", S, { bereiche: ["termine"], von: "2022-05-01", bis: "2022-06-30", probe: false })).n, 2); assert.equal(K.find(alt.id), null); assert.equal(K.find(end.id), null); assert.ok(K.find(ser.id)); assert.equal((await gut("anna", "GET", "/calendar/papierkorb")).items.some((i) => i.title === "Uralt"), false);
  for (const b of [{ bereiche: [], bis: "2022-01-01" }, { bereiche: ["einstellungen"], bis: "2022-01-01" }, { bereiche: ["alarm"], bis: "" }, { bereiche: ["alarm"], von: "2023-01-01", bis: "2022-01-01" }]) assert.equal((await call("anna", "POST", S, b)).code, 400, JSON.stringify(b));
  for (const id of Object.keys(SP.BEREICHE)) await gut("anna", "POST", S, { bereiche: [id], bis: tage(0), probe: false }); const n = await gut("anna", "GET", S); assert.ok(n.bereiche.find((b) => b.id === "fotos").n === 0 && n.bereiche.find((b) => b.id === "papierkorb").n === 0); assert.ok(core.readJSON("settings.json").apiSecret);
});
