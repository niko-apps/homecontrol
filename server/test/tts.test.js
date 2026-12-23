// Home Control – © 2026 Niko.T (github.com/niko-apps) · MIT-Lizenz
// Stimme: In den Ton darf nichts gelangen, was kein Ton ist (sonst knirscht es am Ende)
"use strict";
process.env.HOMECONTROL_DATA_DIR = require("fs").mkdtempSync(require("os").tmpdir() + "/hc-tts-");
const test = require("node:test");
const assert = require("node:assert");
const { wav, pcmOf, fadeEnd } = require("../src/tts");
const tone = (n) => { const b = Buffer.alloc(n * 2); for (let i = 0; i < n; i++) b.writeInt16LE(8000, i * 2); return b; };
const chunk = (id, data) => { const h = Buffer.alloc(8); h.write(id, 0); h.writeUInt32LE(data.length, 4); return Buffer.concat([h, data, Buffer.alloc(data.length % 2)]); };

test("fertige WAV-Datei mit Anhang: nur der Ton bleibt übrig", () => {
  const t = tone(4000), whole = wav(t, 24000);
  const junk = chunk("C2PA", Buffer.from("Created by Google Generative AI".repeat(200)));
  const r = pcmOf(Buffer.concat([whole, junk]), 24000);
  assert.equal(r.pcm.length, t.length); assert.equal(r.rate, 24000); assert.ok(r.pcm.equals(t));
});
test("Abtastrate steht in der Datei, nicht in der Annahme", () => {
  assert.equal(pcmOf(wav(tone(100), 16000), 24000).rate, 16000);
});
test("Roher Ton geht unverändert durch, ungerade Länge wird gerade gemacht", () => {
  assert.equal(pcmOf(tone(100), 24000).pcm.length, 200);
  assert.equal(pcmOf(Buffer.concat([tone(100), Buffer.from([1])]), 24000).pcm.length, 200);
});
test("Datei ohne Ton wird abgelehnt", () => {
  assert.throws(() => pcmOf(Buffer.concat([Buffer.from("RIFF\0\0\0\0WAVE"), chunk("LIST", Buffer.alloc(10))]), 24000));
});
test("Ende wird weich ausgeblendet, davor bleibt alles gleich", () => {
  const p = fadeEnd(tone(4800), 24000), n = p.length / 2;
  assert.equal(p.readInt16LE(0), 8000); assert.equal(p.readInt16LE((n - 400) * 2), 8000);
  assert.ok(Math.abs(p.readInt16LE((n - 1) * 2)) < 100);
});
test("Server-Adresse ohne http:// davor wird ergänzt, sonst findet der Lautsprecher die Durchsage nicht", async () => {
  const { saveSettings } = require("../src/core"), { baseUrl } = require("../src/tts");
  for (const [ein, aus] of [["192.0.2.5:8000", "http://192.0.2.5:8000"], [" 192.0.2.5:8000/ ", "http://192.0.2.5:8000"], ["http://192.0.2.5:8000/", "http://192.0.2.5:8000"], ["https://haus.example", "https://haus.example"], ["HTTPS://haus.example/", "https://haus.example"], ["192.0.2.5", "http://192.0.2.5:8000"]]) {
    saveSettings({ publicUrl: ein }); assert.equal(await baseUrl(), aus);
  }
  saveSettings({ publicUrl: "  " }); assert.equal(await baseUrl(), "");
});
