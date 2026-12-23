// Home Control – © 2026 Niko.T (github.com/niko-apps) · MIT-Lizenz
// Home Control – Tests für eigene Automationen (Home Automation)
"use strict";
const test = require("node:test");
const assert = require("node:assert");
const fs = require("fs");
const os = require("os");
const path = require("path");

process.env.HOMECONTROL_DATA_DIR = fs.mkdtempSync(path.join(os.tmpdir(), "hv-auto-"));
delete process.env.SUPERVISOR_TOKEN;
const A = require("../src/automations");

test("Automation wird geprüft: Name nötig, Schlösser verboten, Werte begrenzt", () => {
  assert.throws(() => A.clean({ name: "  " }), /Namen/);
  const c = A.clean({ name: "Videoabend", room: "Wohnzimmer",
    triggers: [{ type: "time", at: "20:15", days: [5, 6, 9] }, { type: "time", at: "25:00" }, { type: "sun", event: "sunset", offset: -500 }, { type: "manual" }],
    conditions: { presence: "home", from: "18:00", to: "23:00" },
    actions: [{ entity: "light.decke", do: "brightness", value: 140 }, { entity: "lock.haustuer", do: "on" }, { entity: "cover.rollo", do: "position", value: 30 }] });
  assert.deepEqual(c.triggers, [{ type: "time", at: "20:15", days: [5, 6] }, { type: "sun", event: "sunset", offset: -180, days: [] }, { type: "manual" }]);
  assert.deepEqual(c.actions, [{ entity: "light.decke", do: "brightness", value: 100 }, { entity: "cover.rollo", do: "position", value: 30 }]);
  assert.deepEqual(c.conditions, { presence: "home", from: "18:00", to: "23:00" });
});

test("Musik und Heizen als Schritt", () => {
  const c = A.clean({ name: "Morgens Bad", actions: [{ entity: "media_player.bad", do: "music", uri: "library://playlist/11", title: "2024", value: 140 },
    { entity: "media_player.bad", do: "music", uri: "kaputt" }, { entity: "climate.bad", do: "heat", value: 23.3 }] });
  assert.deepEqual(c.actions, [{ entity: "media_player.bad", do: "music", uri: "library://playlist/11", title: "2024", mtype: "playlist", value: 100, shuffle: false },
    { entity: "climate.bad", do: "heat", value: 23.5 }]);
});

test("Aktion → Home-Assistant-Befehl", () => {
  assert.deepEqual(A.serviceFor({ entity: "cover.rollo", do: "off" }), ["cover", "close_cover", {}]);
  assert.deepEqual(A.serviceFor({ entity: "light.x", do: "brightness", value: 40 }), ["light", "turn_on", { brightness_pct: 40 }]);
  assert.deepEqual(A.serviceFor({ entity: "climate.wz", do: "temperature", value: 21.5 }), ["climate", "set_temperature", { temperature: 21.5 }]);
});

test("Speichern, Name finden (Raum unterscheidet gleiche Namen), Löschen", () => {
  const a = A.upsert({ name: "Videoabend", room: "Wohnzimmer", actions: [{ entity: "light.a", do: "off" }] });
  const b = A.upsert({ name: "Videoabend", room: "Schlafzimmer", actions: [{ entity: "light.b", do: "off" }] });
  assert.equal(A.list().length, 2);
  assert.equal(A.findByName("videoabend", "Schlafzimmer").id, b.id);
  assert.equal(A.findByName("Videoabend").id, a.id);
  A.upsert({ ...a, name: "Videoabend groß" });
  assert.equal(A.list().find((x) => x.id === a.id).name, "Videoabend groß");
  A.upsert({ ...a, name: "Videoabend" });
  A.upsert({ ...b, phrases: ["Film schauen", "Kinoabend"] });
  assert.equal(A.findByName("Starte Kinoabend").id, b.id, "eigener Sprachbefehl");
  assert.equal(A.findByName("film schauen").id, b.id);
  assert.equal(A.matchExact("Kinoabend").id, b.id);
  // Raum aus der Sprachbox: „Videoabend starten“ im Schlafzimmer → Schlafzimmer-Version
  assert.equal(A.matchText("Videoabend starten", "Schlafzimmer").id, b.id);
  assert.equal(A.matchText("Videoabend starten", "Wohnzimmer").id, a.id);
  assert.equal(A.matchText("Videoabend starten"), null, "ohne Raum mehrdeutig");
  assert.equal(A.matchText("bitte starte den Videoabend im Wohnzimmer").id, a.id);
  const e = A.upsert({ name: "Videoabend beenden", room: "Schlafzimmer", phrases: ["schlafen", "gute Nacht"], actions: [{ entity: "media_player.tv", do: "off" }] });
  assert.equal(A.matchText("Beenden des Videoabends", "Schlafzimmer").id, e.id);
  assert.equal(A.matchText("schlafen").id, e.id);
  assert.ok(A.haSentences().some((x) => x.includes("Videoabend beenden")));
  A.remove(e.id);
  assert.equal(A.matchExact("Starte Videoabend im Schlafzimmer").id, b.id);
  assert.equal(A.matchExact("mach das Licht an"), null);
  A.remove(a.id); A.remove(b.id);
  assert.equal(A.list().length, 0);
});
