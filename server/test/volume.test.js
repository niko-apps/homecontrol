// Home Control – © 2026 Niko.T (github.com/niko-apps) · MIT-Lizenz
// Lautstärke-Kalibrierung: leiseste Stufe und Ausgleich je Box, hin und zurück
"use strict";
process.env.HOMECONTROL_DATA_DIR = require("fs").mkdtempSync(require("os").tmpdir() + "/hc-vol-");
const test = require("node:test");
const assert = require("node:assert");
const M = require("../src/music");

test("Stufe 0 bleibt still, 1 % ist schon hörbar", () => {
  M.setCalibration({ min: 5 });
  assert.equal(M.toActual("media_player.kueche", 0), 0);
  assert.equal(M.toActual("media_player.kueche", 1), 6);
  assert.equal(M.toActual("media_player.kueche", 100), 100);
});
test("Ausgleich: lautere Box bekommt weniger", () => {
  M.setCalibration({ entity: "media_player.buro", factor: 70 });
  assert.equal(M.toActual("media_player.buro", 50), Math.round(52.5 * 0.7));
  assert.equal(M.toActual("media_player.kueche", 50), 53);
});
test("Rückweg zeigt wieder die eingestellte Stufe", () => {
  for (const u of [1, 10, 25, 50, 80]) {
    assert.ok(Math.abs(M.toLevel("media_player.buro", M.toActual("media_player.buro", u)) - u) <= 2, "Stufe " + u);
    assert.ok(Math.abs(M.toLevel("media_player.kueche", M.toActual("media_player.kueche", u)) - u) <= 1, "Stufe " + u);
  }
});
test("Unsinnige Werte werden abgelehnt", () => {
  assert.throws(() => M.setCalibration({ min: 50 }));
  assert.throws(() => M.setCalibration({ entity: "media_player.buro", factor: 5 }));
});
