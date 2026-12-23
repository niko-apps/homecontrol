// Home Control – © 2026 Niko.T (github.com/niko-apps) · MIT-Lizenz
// Kalender-Dateien: lesen, schreiben, Wiederholungen, Zeitumstellung, Ändern ohne Verlust
"use strict";
process.env.TZ = "Europe/Berlin";
const test = require("node:test");
const assert = require("node:assert");
const I = require("../src/ical");

const cal = (...l) => ["BEGIN:VCALENDAR", "VERSION:2.0", ...l, "END:VCALENDAR", ""].join("\r\n");
const ev = (...l) => cal("BEGIN:VEVENT", "UID:a1@example.org", "SUMMARY:Test", ...l, "END:VEVENT");
const utc = (s) => Date.parse(s);
const iso = (t) => I.isoIn(I.houseZone(), t);
// Alle Vorkommen als kurzer Text („2026-03-23T18:00“, bei Ganztags nur das Datum)
const list = (txt, from, to, zone) => I.occurrences(typeof txt === "string" ? I.parse(txt) : txt, utc(from), utc(to)).sort((a, b) => a.start - b.start)
  .map((o) => (o.allDay ? I.dateStr(o.start) : I.isoIn(zone ? I.iana(zone) : I.houseZone(), o.start).slice(0, 16)));
const days = (txt, from, to) => list(txt, from + "T00:00:00Z", to + "T00:00:00Z").map((x) => x.slice(0, 10));

test("Zeilen: falten bei 75 Bytes ohne Umlaute zu zerteilen, wieder zusammensetzen, Sonderzeichen", () => {
  const title = "Größe, Maß; „Übergabe“ 🎂 ".repeat(8).trim(), { root } = I.create({ title, start: { allDay: true, day: Date.UTC(2026, 0, 5) }, note: "Zeile 1\nZeile 2 \\ Ende" }, { uid: "x" });
  const out = I.serialize(root);
  for (const l of out.split("\r\n")) { assert.ok(Buffer.byteLength(l) <= 75, l); assert.ok(!l.includes("\uFFFD")); }
  const b = I.parse(out).comps[0]; assert.equal(I.text(b, "SUMMARY"), title); assert.equal(I.text(b, "DESCRIPTION"), "Zeile 1\nZeile 2 \\ Ende");
  // Manche Programme trennen mitten in einem Umlaut (nach Bytes)
  const raw = Buffer.from(ev("DTSTART:20260105T100000Z", "LOCATION:Küche"), "utf8"), at = raw.indexOf(Buffer.from("ü")) + 1;
  assert.equal(I.text(I.parse(Buffer.concat([raw.subarray(0, at), Buffer.from("\r\n "), raw.subarray(at)])).comps[0], "LOCATION"), "Küche");
  assert.equal(I.text(I.parse(Buffer.from(ev("DTSTART:20260105T100000Z", "LOCATION:Küche"), "latin1")).comps[0], "LOCATION"), "Küche", "alte Zeichensätze");
});
test("Parameter in Anführungszeichen, fremde Zeilenenden, kein Kalender", () => {
  const p = I.prop(I.parse(ev('ATTENDEE;CN="Muster: Anna; B";ROLE=CHAIR:mailto:anna@example.org', "DTSTART:20260105T100000Z").replace(/\r\n/g, "\n")).comps[0], "ATTENDEE");
  assert.equal(p.params.CN, "Muster: Anna; B"); assert.equal(p.value, "mailto:anna@example.org");
  assert.throws(() => I.parse("<html>Anmelden</html>"), /keine Kalender-Datei/);
});
test("Zeitzonen: üblicher Name, Windows-Name, langer Pfad, eigene Beschreibung, unbekannt, ohne Zone, UTC", () => {
  const at = (l, extra = []) => iso(I.occurrences(I.parse(cal(...extra, "BEGIN:VEVENT", "UID:z", l, "END:VEVENT")), utc("2026-01-01"), utc("2027-01-01"))[0].start);
  assert.equal(at("DTSTART;TZID=Europe/Berlin:20260701T100000"), "2026-07-01T10:00:00+02:00");
  assert.equal(at("DTSTART;TZID=America/New_York:20260115T100000"), "2026-01-15T16:00:00+01:00");
  assert.equal(at("DTSTART;TZID=W. Europe Standard Time:20260701T100000"), "2026-07-01T10:00:00+02:00");
  assert.equal(at('DTSTART;TZID="Eastern Standard Time":20260701T100000'), "2026-07-01T16:00:00+02:00");
  assert.equal(at("DTSTART;TZID=/freeassociation.sourceforge.net/America/New_York:20260115T100000"), "2026-01-15T16:00:00+01:00");
  const tz = ["BEGIN:VTIMEZONE", "TZID:Hausgemacht", "BEGIN:STANDARD", "DTSTART:16010101T030000", "TZOFFSETFROM:-0400", "TZOFFSETTO:-0500", "RRULE:FREQ=YEARLY;BYDAY=1SU;BYMONTH=11", "END:STANDARD",
    "BEGIN:DAYLIGHT", "DTSTART:16010101T020000", "TZOFFSETFROM:-0500", "TZOFFSETTO:-0400", "RRULE:FREQ=YEARLY;BYDAY=2SU;BYMONTH=3", "END:DAYLIGHT", "END:VTIMEZONE"];
  assert.equal(at("DTSTART;TZID=Hausgemacht:20260115T100000", tz), "2026-01-15T16:00:00+01:00", "Winter");
  assert.equal(at("DTSTART;TZID=Hausgemacht:20260701T100000", tz), "2026-07-01T16:00:00+02:00", "Sommer");
  assert.equal(at("DTSTART;TZID=Hausgemacht:20260310T100000", tz), "2026-03-10T15:00:00+01:00", "USA schon Sommer, wir noch nicht");
  assert.equal(at("DTSTART;TZID=Gibt Es Nicht:20260701T100000"), "2026-07-01T10:00:00+02:00");
  assert.equal(at("DTSTART:20260701T100000"), "2026-07-01T10:00:00+02:00");
  assert.equal(at("DTSTART:20260701T100000Z"), "2026-07-01T12:00:00+02:00");
});
test("Fehlende und doppelte Stunde bei der Zeitumstellung", () => {
  const z = I.iana("Europe/Berlin");
  assert.equal(iso(I.toUtc(z, Date.UTC(2026, 2, 29, 2, 30))), "2026-03-29T03:30:00+02:00");
  assert.equal(iso(I.toUtc(z, Date.UTC(2026, 9, 25, 2, 30))), "2026-10-25T02:30:00+02:00");
  assert.equal(iso(I.toUtc(z, Date.UTC(2026, 9, 25, 3, 0))), "2026-10-25T03:00:00+01:00");
});
test("Dauer statt Ende, ganztägig mit Ende ausschließlich, ohne Ende", () => {
  const one = (...l) => I.occurrences(I.parse(ev(...l)), utc("2026-01-01"), utc("2027-01-01"))[0];
  const a = one("DTSTART:20260105T100000Z", "DURATION:PT1H30M"); assert.equal(a.end - a.start, 90 * I.MIN);
  const b = one("DTSTART;VALUE=DATE:20260105", "DTEND;VALUE=DATE:20260108"); assert.equal(I.dateStr(b.end), "2026-01-08");
  const c = one("DTSTART;VALUE=DATE:20260105"); assert.equal(I.dateStr(c.end), "2026-01-06");
  const txt = ev("DTSTART;VALUE=DATE:20260105", "DTEND;VALUE=DATE:20260106");
  assert.deepEqual(list(txt, "2026-01-05T23:00:00Z", "2026-01-20T00:00:00Z"), [], "am Folgetag nicht mehr dabei");
  assert.equal(list(txt, "2026-01-05T22:00:00Z", "2026-01-05T23:00:00Z").length, 1);
});
test("Wiederholung bleibt über die Zeitumstellung bei derselben Uhrzeit – auch die Nachtschicht", () => {
  const t = ev("DTSTART;TZID=Europe/Berlin:20260302T180000", "DTEND;TZID=Europe/Berlin:20260302T190000", "RRULE:FREQ=WEEKLY");
  assert.deepEqual(list(t, "2026-03-20T00:00:00Z", "2026-04-10T00:00:00Z"), ["2026-03-23T18:00", "2026-03-30T18:00", "2026-04-06T18:00"]);
  const n = I.occurrences(I.parse(ev("DTSTART;TZID=Europe/Berlin:20260327T220000", "DTEND;TZID=Europe/Berlin:20260328T060000", "RRULE:FREQ=DAILY")), utc("2026-03-28T12:00Z"), utc("2026-03-29T12:00Z"));
  assert.deepEqual(n.map((o) => [iso(o.start), iso(o.end)]), [["2026-03-28T22:00:00+01:00", "2026-03-29T06:00:00+02:00"]]);
});
test("Regeln: täglich, Abstand, Anzahl, Ende als Zeitpunkt und als Datum", () => {
  assert.deepEqual(days(ev("DTSTART:20260101T100000Z", "RRULE:FREQ=DAILY;INTERVAL=3;COUNT=4"), "2026-01-01", "2026-02-01"), ["2026-01-01", "2026-01-04", "2026-01-07", "2026-01-10"]);
  assert.deepEqual(days(ev("DTSTART:20260101T100000Z", "RRULE:FREQ=DAILY;INTERVAL=3;COUNT=4"), "2026-01-08", "2026-02-01"), ["2026-01-10"], "Anzahl zählt ab dem ersten Termin");
  assert.deepEqual(days(ev("DTSTART:20260101T100000Z", "RRULE:FREQ=DAILY;UNTIL=20260103T100000Z"), "2026-01-01", "2026-02-01").length, 3, "Ende zählt mit");
  assert.deepEqual(days(ev("DTSTART:20260101T100000Z", "RRULE:FREQ=DAILY;UNTIL=20260103T095959Z"), "2026-01-01", "2026-02-01").length, 2);
  assert.deepEqual(days(ev("DTSTART;TZID=Europe/Berlin:20260101T200000", "RRULE:FREQ=DAILY;UNTIL=20260103"), "2026-01-01", "2026-02-01").length, 3);
  assert.deepEqual(list(ev("DTSTART;VALUE=DATE:20260101", "RRULE:FREQ=DAILY;UNTIL=20260103"), "2026-01-01T00:00Z", "2026-02-01T00:00Z"), ["2026-01-01", "2026-01-02", "2026-01-03"]);
});
test("Regeln: Wochentage, zweiter Montag, letzter Freitag, Monatsletzter, Wochenbeginn, BYSETPOS", () => {
  assert.deepEqual(days(ev("DTSTART:20260105T100000Z", "RRULE:FREQ=WEEKLY;BYDAY=MO,WE,FR;COUNT=5"), "2026-01-01", "2026-02-01"), ["2026-01-05", "2026-01-07", "2026-01-09", "2026-01-12", "2026-01-14"]);
  assert.deepEqual(days(ev("DTSTART:20260112T100000Z", "RRULE:FREQ=MONTHLY;BYDAY=2MO;COUNT=3"), "2026-01-01", "2026-06-01"), ["2026-01-12", "2026-02-09", "2026-03-09"]);
  assert.deepEqual(days(ev("DTSTART:20260130T100000Z", "RRULE:FREQ=MONTHLY;BYDAY=-1FR;COUNT=3"), "2026-01-01", "2026-06-01"), ["2026-01-30", "2026-02-27", "2026-03-27"]);
  assert.deepEqual(days(ev("DTSTART:20260131T100000Z", "RRULE:FREQ=MONTHLY;BYMONTHDAY=-1;COUNT=3"), "2026-01-01", "2026-06-01"), ["2026-01-31", "2026-02-28", "2026-03-31"]);
  assert.deepEqual(days(ev("DTSTART:20260131T100000Z", "RRULE:FREQ=MONTHLY;COUNT=3"), "2026-01-01", "2026-12-01"), ["2026-01-31", "2026-03-31", "2026-05-31"], "Monate ohne 31. fallen aus");
  // Beispiel aus der Norm: Wochenbeginn macht bei „alle 2 Wochen“ einen Unterschied
  assert.deepEqual(days(ev("DTSTART:19970805T090000Z", "RRULE:FREQ=WEEKLY;INTERVAL=2;COUNT=4;BYDAY=TU,SU;WKST=MO"), "1997-08-01", "1997-10-01"), ["1997-08-05", "1997-08-10", "1997-08-19", "1997-08-24"]);
  assert.deepEqual(days(ev("DTSTART:19970805T090000Z", "RRULE:FREQ=WEEKLY;INTERVAL=2;COUNT=4;BYDAY=TU,SU;WKST=SU"), "1997-08-01", "1997-10-01"), ["1997-08-05", "1997-08-17", "1997-08-19", "1997-08-31"]);
  assert.deepEqual(days(ev("DTSTART:20260130T100000Z", "RRULE:FREQ=MONTHLY;BYDAY=MO,TU,WE,TH,FR;BYSETPOS=-1;COUNT=3"), "2026-01-01", "2026-06-01"), ["2026-01-30", "2026-02-27", "2026-03-31"], "letzter Werktag");
});
test("Regeln: jährlich mit Monat und Wochentag, 29. Februar, Wochen- und Tagesnummer", () => {
  assert.deepEqual(days(ev("DTSTART:20250511T100000Z", "RRULE:FREQ=YEARLY;BYMONTH=5;BYDAY=2SU"), "2025-01-01", "2028-01-01"), ["2025-05-11", "2026-05-10", "2027-05-09"], "Muttertag");
  assert.deepEqual(days(ev("DTSTART;VALUE=DATE:20240229", "RRULE:FREQ=YEARLY"), "2024-01-01", "2029-01-01"), ["2024-02-29", "2028-02-29"]);
  assert.deepEqual(days(ev("DTSTART:19970512T090000Z", "RRULE:FREQ=YEARLY;BYWEEKNO=20;BYDAY=MO"), "1997-01-01", "2000-01-01"), ["1997-05-12", "1998-05-11", "1999-05-17"]);
  assert.deepEqual(days(ev("DTSTART:19970101T090000Z", "RRULE:FREQ=YEARLY;INTERVAL=3;COUNT=4;BYYEARDAY=1,100"), "1997-01-01", "2001-01-01"), ["1997-01-01", "1997-04-10", "2000-01-01", "2000-04-09"]);
  assert.deepEqual(days(ev("DTSTART:19980101T090000Z", "RRULE:FREQ=YEARLY;UNTIL=20000131T140000Z;BYMONTH=1;BYDAY=SU,MO"), "1998-01-01", "1998-01-20"), ["1998-01-01", "1998-01-04", "1998-01-05", "1998-01-11", "1998-01-12", "1998-01-18", "1998-01-19"]);
});
test("Ausnahmen: gelöscht, zusätzlich, verschoben, abgesagt", () => {
  const t = cal("BEGIN:VEVENT", "UID:s", "SUMMARY:Sport", "DTSTART;TZID=Europe/Berlin:20260105T180000", "DTEND;TZID=Europe/Berlin:20260105T190000", "RRULE:FREQ=WEEKLY;COUNT=6",
    "EXDATE;TZID=Europe/Berlin:20260112T180000", "RDATE;TZID=Europe/Berlin:20260107T120000", "END:VEVENT",
    "BEGIN:VEVENT", "UID:s", "SUMMARY:Sport spät", "RECURRENCE-ID:20260119T170000Z", "DTSTART;TZID=Europe/Berlin:20260120T200000", "DTEND;TZID=Europe/Berlin:20260120T210000", "END:VEVENT",
    "BEGIN:VEVENT", "UID:s", "RECURRENCE-ID;TZID=Europe/Berlin:20260126T180000", "STATUS:CANCELLED", "DTSTART;TZID=Europe/Berlin:20260126T180000", "END:VEVENT");
  assert.deepEqual(list(t, "2026-01-01T00:00Z", "2026-03-01T00:00Z"), ["2026-01-05T18:00", "2026-01-07T12:00", "2026-01-20T20:00", "2026-02-02T18:00", "2026-02-09T18:00"]);
  const o = I.occurrences(I.parse(t), utc("2026-01-20T00:00Z"), utc("2026-01-21T00:00Z")); assert.equal(o.length, 1); assert.equal(o[0].key, "20260119T170000Z", "Kennung ist die ursprüngliche Zeit"); assert.equal(I.text(o[0].ev, "SUMMARY"), "Sport spät");
  assert.deepEqual(list(t, "2026-01-19T00:00Z", "2026-01-20T00:00Z"), [], "am alten Tag steht nichts mehr");
  assert.deepEqual(list(ev("DTSTART:20260105T100000Z", "STATUS:CANCELLED"), "2026-01-01T00:00Z", "2026-03-01T00:00Z"), []);
  assert.deepEqual(days(ev("DTSTART;TZID=Europe/Berlin:20260105T180000", "RRULE:FREQ=DAILY;COUNT=3", "EXDATE;VALUE=DATE:20260106"), "2026-01-01", "2026-02-01"), ["2026-01-05", "2026-01-07"], "Ausnahme nur mit Datum");
});
test("Alte Serien sind schnell, unmögliche Regeln laufen nicht endlos", () => {
  const t0 = performance.now(), old = I.parse(ev("DTSTART;TZID=Europe/Berlin:20050103T070000", "RRULE:FREQ=DAILY"));
  assert.equal(I.occurrences(old, utc("2026-12-01"), utc("2026-12-31T23:00:00Z")).length, 31);
  assert.deepEqual(days(ev("DTSTART:20050103T070000Z", "RRULE:FREQ=YEARLY;BYMONTH=2;BYMONTHDAY=30"), "2026-01-01", "2027-01-01"), []);
  assert.deepEqual(days(ev("DTSTART:20050103T070000Z", "RRULE:FREQ=SECONDLY"), "2026-01-01", "2027-01-01"), []);
  assert.equal(days(ev("DTSTART:19000101T070000Z", "RRULE:FREQ=DAILY;COUNT=999999"), "2026-01-01", "2026-01-11").length, 10);
  assert.ok(performance.now() - t0 < 500);
});
test("Grenzen einer Datei (für schnelles Suchen)", () => {
  assert.equal(I.bounds(I.parse(ev("DTSTART:20260105T100000Z", "RRULE:FREQ=DAILY")))[1], null);
  const b = I.bounds(I.parse(ev("DTSTART:20260105T100000Z", "RRULE:FREQ=WEEKLY;COUNT=3"))); assert.ok(b[0] <= utc("2026-01-05T10:00Z") && b[1] >= utc("2026-01-19T10:00Z") && b[1] < utc("2026-01-26T10:00Z"));
});
test("Wiederholung für die Oberfläche: einfach, besonders, Text", () => {
  const r = (...l) => { const x = I.parse(ev(...l)); return [I.repeatOf(x.comps[0], x), I.repeatText(x.comps[0], x)]; };
  assert.deepEqual(r("DTSTART:20260105T100000Z"), [null, ""]);
  assert.deepEqual(r("DTSTART:20260105T100000Z", "RRULE:FREQ=WEEKLY;BYDAY=WE,MO"), [{ freq: "weekly", interval: 1, days: ["MO", "WE"], until: null, count: null }, "Jede Woche am Montag und Mittwoch"]);
  assert.deepEqual(r("DTSTART;TZID=Europe/Berlin:20260105T180000", "RRULE:FREQ=DAILY;INTERVAL=2;UNTIL=20260201T225959Z"), [{ freq: "daily", interval: 2, days: [], until: "2026-02-01", count: null }, "Alle 2 Tage, bis 01.02.2026"]);
  assert.deepEqual(r("DTSTART;VALUE=DATE:19900315", "RRULE:FREQ=YEARLY;BYMONTH=3;BYMONTHDAY=15")[0].freq, "yearly");
  assert.deepEqual(r("DTSTART:20260112T100000Z", "RRULE:FREQ=MONTHLY;BYDAY=2MO"), ["custom", "Jeden Monat am zweiten Montag"]);
  assert.deepEqual(r("DTSTART:20260130T100000Z", "RRULE:FREQ=MONTHLY;BYDAY=MO,TU,WE,TH,FR;BYSETPOS=-1"), ["custom", "Jeden Monat am letzten Werktag"]);
});

// ---------- Ändern ----------
const FREMD = cal("X-WR-CALNAME:Arbeit", "BEGIN:VTIMEZONE", "TZID:Europe/Berlin", "X-LIC-LOCATION:Europe/Berlin", "BEGIN:STANDARD", "DTSTART:19701025T030000", "TZOFFSETFROM:+0200", "TZOFFSETTO:+0100", "RRULE:FREQ=YEARLY;BYDAY=-1SU;BYMONTH=10", "END:STANDARD", "END:VTIMEZONE",
  "BEGIN:VEVENT", "UID:serie", "SUMMARY;LANGUAGE=de:Team", "DTSTART;TZID=Europe/Berlin:20260105T090000", "DTEND;TZID=Europe/Berlin:20260105T100000", "RRULE:FREQ=WEEKLY;BYDAY=MO", "EXDATE;TZID=Europe/Berlin:20260119T090000",
  'ATTENDEE;CN="Anna Muster";PARTSTAT=ACCEPTED:mailto:anna@example.org', "X-EIGENES;WERT=1:bleibt, wie es ist", "SEQUENCE:3", "BEGIN:VALARM", "ACTION:DISPLAY", "TRIGGER:-PT15M", "END:VALARM", "END:VEVENT",
  "BEGIN:VEVENT", "UID:serie", "RECURRENCE-ID;TZID=Europe/Berlin:20260126T090000", "SUMMARY;LANGUAGE=de:Team (Besuch)", "DTSTART;TZID=Europe/Berlin:20260126T110000", "DTEND;TZID=Europe/Berlin:20260126T120000", "END:VEVENT");
const has = (root, ...parts) => { const t = I.serialize(root); for (const p of parts) assert.ok(t.includes(p), "fehlt: " + p); return t; };
const REST = ['ATTENDEE;CN="Anna Muster";PARTSTAT=ACCEPTED:mailto:anna@example.org', "X-EIGENES;WERT=1:bleibt, wie es ist", "TRIGGER:-PT15M", "X-LIC-LOCATION:Europe/Berlin", "X-WR-CALNAME:Arbeit"];
const all = (root) => list(root, "2026-01-01T00:00Z", "2026-02-10T00:00Z");
const at = (s) => ({ allDay: false, utc: utc(s) });

test("Unverändert lesen und schreiben verliert nichts", () => { assert.equal(I.serialize(I.parse(FREMD)), FREMD); });
test("Nur der Titel der Serie: alles andere bleibt Wort für Wort, eigene Titel einzelner Tage auch", () => {
  const r = I.editAll(I.parse(FREMD), "serie", "20260112T080000Z", { title: "Planung" });
  const t = has(r, ...REST, "SUMMARY:Planung", "Team (Besuch)", "RRULE:FREQ=WEEKLY;BYDAY=MO", "DTSTART;TZID=Europe/Berlin:20260105T090000", "SEQUENCE:4"); assert.equal(t.split("BEGIN:VEVENT").length, 3);
  assert.deepEqual(all(r), all(I.parse(FREMD)));
});
test("Ein Vorkommen ändern: eigener Eintrag, die Serie bleibt", () => {
  const r = I.editOne(I.parse(FREMD), "serie", "20260112T080000Z", { title: "Kurz", start: at("2026-01-13T14:00:00+01:00"), end: at("2026-01-13T14:30:00+01:00") });
  has(r, ...REST, "RECURRENCE-ID;TZID=Europe/Berlin:20260112T090000", "SUMMARY;LANGUAGE=de:Team\r\n");
  assert.deepEqual(all(r), ["2026-01-05T09:00", "2026-01-13T14:00", "2026-01-26T11:00", "2026-02-02T09:00", "2026-02-09T09:00"]);
  const o = I.occurrences(r, utc("2026-01-13"), utc("2026-01-14"))[0]; assert.equal(o.end - o.start, 30 * I.MIN); assert.equal(o.ev.comps[0].name, "VALARM"); assert.ok(!I.prop(o.ev, "RRULE"));
  const r2 = I.editOne(r, "serie", "20260112T080000Z", { title: "Noch kürzer" }); assert.equal(I.serialize(r2).split("BEGIN:VEVENT").length, 4, "kein zweiter Eintrag für denselben Tag"); assert.deepEqual(all(r2), all(r));
});
test("Serie verschieben: Uhrzeit für alle, gelöschte Tage bleiben gelöscht, verschobene bleiben verschoben", () => {
  const r = I.editAll(I.parse(FREMD), "serie", "20260202T080000Z", { start: at("2026-02-02T15:00:00+01:00"), end: at("2026-02-02T16:30:00+01:00") });
  has(r, ...REST, "DTSTART;TZID=Europe/Berlin:20260105T150000", "EXDATE;TZID=Europe/Berlin:20260119T150000", "RECURRENCE-ID;TZID=Europe/Berlin:20260126T150000");
  assert.deepEqual(all(r), ["2026-01-05T15:00", "2026-01-12T15:00", "2026-01-26T11:00", "2026-02-02T15:00", "2026-02-09T15:00"]);
});
test("Serie auf einen anderen Wochentag: die Regel wandert mit", () => {
  const r = I.editAll(I.parse(FREMD), "serie", "20260202T080000Z", { start: at("2026-02-04T09:00:00+01:00"), end: at("2026-02-04T10:00:00+01:00"), repeat: { freq: "weekly", interval: 1, days: ["MO"], until: null, count: null } });
  has(r, "BYDAY=WE"); assert.deepEqual(all(r), ["2026-01-07T09:00", "2026-01-14T09:00", "2026-01-26T11:00", "2026-02-04T09:00"]);
});
test("Besondere Regel: bleibt erhalten, Uhrzeit geht, anderer Tag wird verständlich abgelehnt", () => {
  const x = () => I.parse(ev("DTSTART;TZID=Europe/Berlin:20260112T100000", "DTEND;TZID=Europe/Berlin:20260112T110000", "RRULE:FREQ=MONTHLY;BYDAY=2MO;UNTIL=20260413T080000Z"));
  const r = I.editAll(x(), "a1@example.org", null, { title: "Neu", repeat: "custom", start: at("2026-01-12T18:00:00+01:00"), end: at("2026-01-12T19:00:00+01:00") });
  has(r, "BYDAY=2MO"); assert.deepEqual(list(r, "2026-01-01T00:00Z", "2027-01-01T00:00Z"), ["2026-01-12T18:00", "2026-02-09T18:00", "2026-03-09T18:00", "2026-04-13T18:00"], "letzter Termin geht nicht verloren");
  assert.throws(() => I.editAll(x(), "a1@example.org", null, { start: at("2026-01-13T10:00:00+01:00") }), /besondere Wiederholung/);
});
test("Regel ändern, Wiederholung ausschalten, aus Uhrzeit wird ganztägig", () => {
  const r = I.editAll(I.parse(FREMD), "serie", null, { repeat: { freq: "weekly", interval: 2, days: ["MO"] } });
  has(r, "INTERVAL=2", "EXDATE;TZID=Europe/Berlin:20260119T090000"); assert.deepEqual(all(r), ["2026-01-05T09:00", "2026-02-02T09:00"], "der geänderte 26.1. passt nicht mehr dazu");
  const s = I.editAll(I.parse(FREMD), "serie", "20260202T080000Z", { repeat: null, start: at("2026-02-02T09:00:00+01:00"), end: at("2026-02-02T10:00:00+01:00") });
  assert.deepEqual(all(s), ["2026-02-02T09:00"], "übrig bleibt der Tag, der offen war");
  const g = I.editAll(I.parse(FREMD), "serie", "20260112T080000Z", { start: { allDay: true, day: Date.UTC(2026, 0, 12) }, end: { allDay: true, day: Date.UTC(2026, 0, 13) } });
  has(g, "DTSTART;VALUE=DATE:20260105", "EXDATE;VALUE=DATE:20260119"); assert.deepEqual(all(g), ["2026-01-05", "2026-01-12", "2026-01-26T11:00", "2026-02-02", "2026-02-09"]);
});
test("Vorkommen löschen: Ausnahme in der Serie; ist nichts mehr übrig, darf die Datei weg", () => {
  const r = I.removeOne(I.parse(FREMD), "serie", "20260112T080000Z"); has(r, ...REST, "EXDATE;TZID=Europe/Berlin:20260112T090000"); assert.deepEqual(all(r), ["2026-01-05T09:00", "2026-01-26T11:00", "2026-02-02T09:00", "2026-02-09T09:00"]);
  assert.deepEqual(all(I.removeOne(r, "serie", "20260126T080000Z")), ["2026-01-05T09:00", "2026-02-02T09:00", "2026-02-09T09:00"], "auch ein verschobenes");
  const two = I.parse(ev("DTSTART:20260105T100000Z", "RRULE:FREQ=DAILY;COUNT=2")), one = I.removeOne(two, "a1@example.org", "20260105T100000Z"); assert.ok(one); assert.equal(I.removeOne(one, "a1@example.org", "20260106T100000Z"), null);
  assert.equal(I.removeOne(I.parse(ev("DTSTART:20260105T100000Z")), "a1@example.org", null), null);
});
test("Neuer Termin: Zeitzone mit Beschreibung, Ende der Wiederholung, erster passender Wochentag", () => {
  const { root, uid } = I.create({ title: "Chor", start: at("2026-03-02T19:00:00+01:00"), end: at("2026-03-02T21:00:00+01:00"), repeat: { freq: "weekly", days: ["TU"], until: "2026-04-07" } });
  const t = has(root, "TZID:Europe/Berlin", "RRULE:FREQ=YEARLY;BYMONTH=3;BYDAY=-1SU", "RRULE:FREQ=YEARLY;BYMONTH=10;BYDAY=-1SU", "UNTIL=20260407T215959Z", "DTSTART;TZID=Europe/Berlin:20260303T190000");
  assert.deepEqual(list(t, "2026-03-01T00:00Z", "2026-05-01T00:00Z"), ["2026-03-03", "2026-03-10", "2026-03-17", "2026-03-24", "2026-03-31", "2026-04-07"].map((d) => d + "T19:00")); assert.ok(uid.length > 20);
  // Die mitgegebene Beschreibung rechnet genauso wie die echte Zeitzone
  const own = I.parse(t.replaceAll("TZID=Europe/Berlin", "TZID=Haus").replace("TZID:Europe/Berlin", "TZID:Haus")); assert.deepEqual(list(own, "2026-03-01T00:00Z", "2026-05-01T00:00Z"), list(t, "2026-03-01T00:00Z", "2026-05-01T00:00Z"));
  assert.throws(() => I.create({ title: "x", start: at("2026-03-02T19:00:00+01:00"), end: at("2026-03-02T18:00:00+01:00") }), /Ende liegt vor/);
  assert.throws(() => I.create({ title: "x", start: at("2026-03-02T19:00:00+01:00"), repeat: { freq: "hourly" } }), /Wiederholung/);
});
