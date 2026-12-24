// Home Control – © 2026 Niko.T (github.com/niko-apps) · MIT-Lizenz
// Räume und Bilder, Alarm-Verlauf, Wetter-Zusatz
"use strict";
const fs = require("fs"), os = require("os"), path = require("path"), test = require("node:test"), assert = require("node:assert");
process.env.HOMECONTROL_DATA_DIR ||= fs.mkdtempSync(path.join(os.tmpdir(), "hc-looks-"));
const L = require("../src/looks"), G = require("../src/guard"), W = require("../src/wx");

test("Räume: Reihenfolge, Ausblenden, leere zuletzt", () => {
  L.setOrder(["Büro"]); L.setRoom("Keller", { hide: true }); L.setRoom("Bad", { icon: "bath", bg: "meer" });
  const r = [{ name: "Mias Zimmer", empty: true }, { name: "Bad" }, { name: "Keller" }, { name: "Büro" }];
  assert.deepStrictEqual(L.arrange(r).map((x) => x.name), ["Büro", "Bad", "Mias Zimmer"]);
  assert.deepStrictEqual(L.arrange(r, { all: true }).map((x) => x.name), ["Büro", "Bad", "Keller", "Mias Zimmer"]);
  assert.strictEqual(L.arrange(r)[1].bg, "meer");
});
test("Räume und Bilder: falsche Werte werden abgelehnt", () => {
  assert.throws(() => L.setRoom("Bad", { bg: "../../x" })); assert.throws(() => L.setDevice("x", "decke")); assert.throws(() => L.setDevice("switch.a", "<b>"));
  assert.throws(() => L.setRoom("Bad", { photo: "data:image/png;base64,AAAA" }));
  assert.strictEqual(L.lookOf("__proto__").icon, "");
  assert.strictEqual(L.lookOf("Bad").fade, 30); L.setRoom("Bad", { fade: 60 }); assert.strictEqual(L.lookOf("Bad").fade, 60); assert.throws(() => L.setRoom("Bad", { fade: 140 })); L.setRoom("Bad", { fade: null }); assert.strictEqual(L.load().rooms.Bad?.fade, undefined);
  L.setRoom("", { fade: 0 }); assert.strictEqual(L.lookOf("").fade, 0);
});
test("Bild je Gerät setzen und wieder entfernen", () => {
  L.setDevice("switch.heizdecke", "decke"); assert.strictEqual(L.load().devices["switch.heizdecke"], "decke");
  L.setDevice("switch.heizdecke", ""); assert.ok(!("switch.heizdecke" in L.load().devices));
});
test("Alarm-Verlauf: Tage einstellbar, Löschen hinterlässt eine Spur", () => {
  const c = G.load(); c.history = [{ at: new Date().toISOString(), text: "neu" }, { at: new Date(Date.now() - 40 * 864e5).toISOString(), text: "alt" }]; G.save(c);
  assert.strictEqual(G.setHistoryDays(0).history.length, 2); assert.strictEqual(G.setHistoryDays(30).history.length, 1);
  const l = G.clearHistory(null, "Test").history; assert.strictEqual(l.length, 1); assert.match(l[0].text, /gelöscht durch Test/);
});
test("Wetter: Takt aus den Einstellungen, Grenzen 1 bis 1440 Minuten", () => {
  const { saveSettings } = require("../src/core");
  assert.strictEqual(W.every(), 15); saveSettings({ weatherMinutes: 1 }); assert.strictEqual(W.every(), 1); saveSettings({ weatherMinutes: 99999 }); assert.strictEqual(W.every(), 1440); saveSettings({ weatherMinutes: 15 });
});
test("Wetter: Warnungen und Pollen werden lesbar", () => {
  const j = { alerts: [{ severity: "minor", event_de: "NEBEL", headline_de: "Amtliche WARNUNG vor NEBEL", expires: "2999-01-01T00:00:00Z" }, { severity: "severe", event_de: "STURM", headline_de: "Amtliche WARNUNG vor STURM", expires: "2999-01-01T00:00:00Z" }, { severity: "minor", event_de: "ALT", expires: "2000-01-01T00:00:00Z" }] };
  const a = W.alerts(j); assert.deepStrictEqual(a.map((x) => x.event), ["STURM", "NEBEL"]); assert.strictEqual(a[0].title, "WARNUNG vor STURM");
  const p = W.pollenDays({ time: ["2027-05-01T10:00", "2027-05-01T11:00"], birch_pollen: [5, 140], grass_pollen: [0, 0], alder_pollen: [null, null], european_aqi: [20, 44] })["2027-05-01"];
  assert.deepStrictEqual(p.list, [{ name: "Birke", level: 3, max: 140 }, { name: "Gräser", level: 0, max: 0 }]); assert.strictEqual(p.aqi, 44);
});
test("Farbregler: Standard, Grenzen, Zurücksetzen", () => {
  assert.deepStrictEqual(L.load().tone, { hell: 50, ton: 20, licht: 50 }); assert.strictEqual(L.setTone({ hell: 80 }).tone.hell, 80); assert.strictEqual(L.load().tone.ton, 20);
  assert.throws(() => L.setTone({ ton: 101 })); assert.throws(() => L.setTone({ licht: "x" })); assert.strictEqual(L.setTone(null).tone.hell, 50);
});
test("Startseite: eigene Karten, Reihenfolge, zurück auf automatisch", () => {
  assert.strictEqual(L.load().start, null); L.setStart(["musik", "light.a", "u:guard", "light.a"]); assert.deepStrictEqual(L.load().start, ["musik", "light.a", "u:guard"]);
  assert.throws(() => L.setStart(["<b>"])); assert.throws(() => L.setStart("musik")); L.setStart(null); assert.strictEqual(L.load().start, null);
});
test("Eigene Anzeige: je Gerät, neues Gerät übernimmt die der Person, sonst Vorgabe für alle", () => {
  L.setStart(["musik", "light.a"]); assert.deepStrictEqual(L.viewOf("person.a", "handy1").start, ["musik", "light.a"]);
  L.setView("person.a", "handy1", "start", ["light.b", "musik"]); assert.deepStrictEqual(L.viewOf("person.a", "handy1").start, ["light.b", "musik"]); assert.strictEqual(L.viewOf("person.a", "handy1").eigen.start, true);
  assert.deepStrictEqual(L.viewOf("person.b", "handy2").start, ["musik", "light.a"]); assert.deepStrictEqual(L.viewOf("person.a", "tablet1").start, ["light.b", "musik"]);
  L.setView("person.a", "tablet1", "start", ["szenen"]); assert.deepStrictEqual(L.viewOf("person.a", "handy1").start, ["light.b", "musik"]); assert.deepStrictEqual(L.viewOf("person.a", "tablet1").start, ["szenen"]);
  L.setView("person.a", "tablet1", "start", null); assert.deepStrictEqual(L.viewOf("person.a", "tablet1").start, ["musik", "light.a"]); assert.strictEqual(L.viewOf("person.a", "tablet1").eigen.start, false);
  L.setView("", "web-aaaabbbb", "start", ["musik"]); assert.deepStrictEqual(L.viewOf("", "web-ccccdddd").start, ["musik", "light.a"]);   // Geräte ohne Person erben nichts voneinander
  L.dropViews({ person: "person.a" }); assert.deepStrictEqual(L.viewOf("person.a", "handy1").start, ["musik", "light.a"]); L.dropViews({ geraet: "web-aaaabbbb" }); assert.deepStrictEqual(L.load().views, {}); L.setStart(null);
  for (const x of ["__proto__", "", "a b", "<b>"]) assert.throws(() => L.setView("person.a", x, "start", ["musik"])); assert.throws(() => L.setView("__proto__", "h", "start", ["musik"])); assert.throws(() => L.setView("person.a", "h", "start", [])); assert.throws(() => L.setView("person.a", "h", "tone", 5));
});
test("Kameras: Reihenfolge und Größe, Grenzen", () => {
  const c = [{ id: "camera.flex", w: 6, r: 56 }, { id: "camera.tuer", w: 12, r: 40 }]; L.setCams(c); assert.deepStrictEqual(L.viewOf("person.a", "h").cams, c); L.setView("person.a", "h", "cams", [c[1]]); assert.deepStrictEqual(L.viewOf("person.a", "h").cams, [c[1]]);
  for (const x of [{ w: 2 }, { w: 13 }, { r: 10 }, { r: 200 }, { id: "light.x" }, { w: "x" }]) assert.throws(() => L.setCams([{ ...c[0], ...x }])); assert.throws(() => L.setCams([c[0], c[0]])); L.setCams(null); L.dropViews({ person: "person.a" });
});
test("Startkarten: Größe je Karte, für alle und je Gerät, Grenzen", () => {
  const g = { musik: { w: 6, h: 320, f: "l" }, "light.a": { w: 4, h: 200, f: "s" } }; L.setMass(g); assert.deepStrictEqual(L.viewOf("person.a", "h").mass, g);
  L.setView("person.a", "h", "mass", { musik: { w: 12, h: 180.4, f: "m" } }); assert.deepStrictEqual(L.viewOf("person.a", "h").mass, { musik: { w: 12, h: 180, f: "m" } }); assert.deepStrictEqual(L.viewOf("person.b", "x").mass, g);
  for (const x of [{ w: 1 }, { w: 13 }, { h: 90 }, { h: 1300 }, { f: "x" }]) assert.throws(() => L.setMass({ musik: { ...g.musik, ...x } })); assert.throws(() => L.setMass([])); assert.throws(() => L.setMass({ "<b>": g.musik })); L.setMass(null); L.dropViews({ person: "person.a" }); assert.strictEqual(L.viewOf("person.a", "h").mass, null);
});
test("Bewegung: je Gerät, für alle, aus und zurück", () => {
  assert.deepStrictEqual(L.load().motion, {}); L.setMotion("*", 25); L.setMotion("light.a", 0); L.setMotion("musik", 100); assert.deepStrictEqual(L.load().motion, { "*": 25, "light.a": 0, musik: 100 });
  assert.throws(() => L.setMotion("light.a", 101)); assert.throws(() => L.setMotion("__proto__", 5)); assert.throws(() => L.setMotion("<b>", 5)); L.setMotion("light.a", null); assert.ok(!("light.a" in L.load().motion)); L.setMotion("*", null); L.setMotion("musik", null);
});
test("Wetter: 24 Stunden beim Tag (Standard) oder oben", () => {
  const { DEFAULTS } = require("../src/core"); assert.strictEqual(DEFAULTS.weatherHours, "tag");
});
test("Lieblingsorte: mehrere anlegen, keine doppelten, sortieren, entfernen", () => {
  const W = require("../src/wx"), v = W.places(); for (const p of v) W.removePlace(p.id);
  const a = W.addPlace({ name: "Köln", region: "NRW, Deutschland", lat: 50.933, lon: 6.95 })[0]; assert.throws(() => W.addPlace({ name: "Köln", lat: 50.9331, lon: 6.9501 }), /schon/);
  const L = W.addPlace({ name: "Thessaloniki", region: "Griechenland", lat: 40.64, lon: 22.94 }), b = L[1]; assert.strictEqual(L.length, 2);
  if (a.id !== b.id) assert.deepStrictEqual(W.orderPlaces([b.id, a.id]).map((x) => x.name), ["Thessaloniki", "Köln"]);
  assert.notStrictEqual(a.id, b.id); assert.deepStrictEqual(W.removePlace(b.id).map((x) => x.name), ["Köln"]); W.removePlace(a.id); assert.throws(() => W.addPlace({ name: "X", lat: 999, lon: 0 }));
});
test("Menüleiste: je Gerät, Vorgabe für alle, falsche Werte", () => {
  assert.strictEqual(L.viewOf("person.m", "web-mmmmmmmm").menue, null); L.setMenue(["overview", "calendar", "overview"]);
  assert.deepStrictEqual(L.viewOf("person.m", "web-mmmmmmmm").menue, ["overview", "calendar"]);
  L.setView("person.m", "web-mmmmmmmm", "menue", ["overview", "karte:ki"]); assert.deepStrictEqual(L.viewOf("person.m", "web-mmmmmmmm").menue, ["overview", "karte:ki"]); assert.deepStrictEqual(L.viewOf("person.n", "web-nnnnnnnn").menue, ["overview", "calendar"]);
  for (const x of [[], "overview", ["<b>"], ["karte:"], ["karte:../x"], Array(41).fill("music")]) assert.throws(() => L.setMenue(x), /Unbekannter/);
  L.setView("person.m", "web-mmmmmmmm", "menue", null); assert.deepStrictEqual(L.viewOf("person.m", "web-mmmmmmmm").menue, ["overview", "calendar"]); L.setMenue(null); assert.strictEqual(L.viewOf("person.m", "web-mmmmmmmm").menue, null); L.dropViews({ person: "person.m" });
});
test("Karten pro Raum: eigene Auswahl, abgewählte Geräte, wieder automatisch", () => {
  L.setRoom("Büro", { karten: ["light.a", "musik", "light.a"], weg: ["switch.b", "light.a"] }); assert.deepStrictEqual(L.lookOf("Büro").karten, ["light.a", "musik"]); assert.deepStrictEqual(L.lookOf("Büro").weg, ["switch.b"]);
  assert.throws(() => L.setRoom("Büro", { karten: ["<b>"] })); assert.throws(() => L.setRoom("Büro", { karten: "light.a" })); assert.deepStrictEqual(L.lookOf("Büro").karten, ["light.a", "musik"]);
  L.setRoom("Büro", { karten: null }); assert.ok(!("karten" in L.lookOf("Büro")) && !("weg" in L.lookOf("Büro")));
});
test("Stärke des Hintergrunds: eigene je Raum, sonst wie Zuhause", () => {
  L.setRoom("", { fade: 60 }); assert.strictEqual(L.lookOf("Flur").fade, 60); assert.strictEqual(L.lookOf("Flur").fadeEigen, false);
  L.setRoom("Flur", { fade: 30 }); assert.strictEqual(L.lookOf("Flur").fade, 30); assert.strictEqual(L.lookOf("Flur").fadeEigen, true); assert.strictEqual(L.lookOf("").fade, 60, "Zuhause bleibt");
  L.setRoom("Flur", { fade: null }); assert.strictEqual(L.lookOf("Flur").fade, 60); L.setRoom("Flur", { bg: "meer" }); assert.strictEqual(L.lookOf("Flur").fade, 30, "eigenes Bild: normale Stärke"); L.setRoom("Flur", { bg: "" }); L.setRoom("", { fade: null });
});
