// Home Control – © 2026 Niko.T (github.com/niko-apps) · MIT-Lizenz
// Telefonat: Bericht der App (kam der Ton wirklich heraus?) landet sauber im Protokoll
const test = require("node:test"), assert = require("node:assert"), os = require("os"), fs = require("fs"), path = require("path");
process.env.HOMECONTROL_DATA_DIR = fs.mkdtempSync(path.join(os.tmpdir(), "hc-"));
const { VoiceCall } = require("../src/voice");
const call = () => new VoiceCall({ readyState: 1, send() {}, close() {}, on() {} }, {});

test("Bericht der App wird gemerkt, Zahlen und Text werden geprüft", () => {
  const c = call();
  c.fromPhoneText(JSON.stringify({ type: "app_audio", event: "stumm", route: "Speaker\n[FAKE]", volume: 62, received: 7.8, played: "x", audible: 0, repairs: 1, restarts: 0 }));
  assert.equal(c.app.event, "stumm"); assert.equal(c.app.route, "SpeakerFAKE"); assert.equal(c.app.played, 0); assert.equal(c.app.received, 7.8);
});
test("Unbekannte Texte vom Handy stören nicht", () => { const c = call(); c.fromPhoneText("kein json"); c.fromPhoneText('{"type":"neu"}'); assert.equal(c.app, undefined); });
