// Home Control – © 2026 Niko.T (github.com/niko-apps) · MIT-Lizenz
// Klang-Regler: Sonos-Entitäten werden in beiden Sprachen erkannt (z. B. „treble“ und „hohen“)
"use strict";
process.env.HOMECONTROL_DATA_DIR = require("fs").mkdtempSync(require("os").tmpdir() + "/hc-sound-");
const test = require("node:test");
const assert = require("node:assert");
const { kindOf, QUALITIES } = require("../src/sound");

test("Klang-Regler werden erkannt", () => {
  assert.equal(kindOf("number.buro_buro_bass"), "bass");
  assert.equal(kindOf("number.buro_buro_treble"), "treble");
  assert.equal(kindOf("number.kinderzimmer_kinderzimmer_hohen"), "treble");
  assert.equal(kindOf("switch.kuche_kuche_loudness"), "loudness");
  assert.equal(kindOf("switch.kinderzimmer_kinderzimmer_uberblenden"), "crossfade");
  assert.equal(kindOf("switch.flur_flur_crossfade"), "crossfade");
  assert.equal(kindOf("number.bad_bad_balance"), "balance");
  assert.equal(kindOf("switch.sonos_alarm_21"), null);
  assert.equal(kindOf("switch.bad_bad_tv_autoplay"), null);
});
test("Drei Qualitätsstufen wie in Music Assistant", () => {
  assert.deepEqual(QUALITIES, ["lossless_uncompressed", "lossless_compressed", "compressed"]);
});
