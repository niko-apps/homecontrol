// Home Control – © 2026 Niko.T (github.com/niko-apps) · MIT-Lizenz
// KI-Schlüssel prüfen und Ersatz-Mitteilung, wenn bei einem Anruf die Stimme nicht startet
"use strict";
const test = require("node:test");
const assert = require("node:assert");
const fs = require("fs");
const os = require("os");
const path = require("path");
process.env.HOMECONTROL_DATA_DIR = fs.mkdtempSync(path.join(os.tmpdir(), "hc-keys-"));
const core = require("../src/core");
const ai = require("../src/ai");

const answer = (status, body = {}) => async () => ({ ok: status >= 200 && status < 300, status, json: async () => body });

test("Schlüssel-Prüfung: gültig, abgelehnt, Guthaben leer, nicht erreichbar", async () => {
  core.saveSettings({ geminiKey: "AIza-test", anthropicKey: "", openaiKey: "" });
  assert.strictEqual((await ai.checkKey("geminiKey", answer(200))).ok, true);
  const bad = await ai.checkKey("geminiKey", answer(400, { error: { message: "API key not valid. Please pass a valid API key." } }));
  assert.strictEqual(bad.ok, false);
  assert.match(bad.error, /not valid/);
  const empty = await ai.checkKey("geminiKey", answer(429, { error: { message: "quota" } }));
  assert.strictEqual(empty.ok, false);
  assert.match(empty.error, /Guthaben/);
  const offline = await ai.checkKey("geminiKey", async () => { throw new Error("offline"); });
  assert.strictEqual(offline.ok, null);
  assert.strictEqual(await ai.checkKey("anthropicKey", answer(200)), null, "ohne Schlüssel keine Prüfung");
  assert.ok(!("anthropicKey" in ai.keysStatus()));
});

test("Schlüssel geht nur im Kopf mit, nie in der Adresse", () => {
  for (const [name, make] of Object.entries(ai.KEY_CHECKS)) {
    const { url, headers } = make("GEHEIM123");
    assert.ok(!url.includes("GEHEIM123"), name);
    assert.ok(Object.values(headers).some((v) => String(v).includes("GEHEIM123")), name);
  }
});

test("Ersatz-Mitteilung nur, wenn die KI-Stimme scheitert", async () => {
  const phones = require("../src/phones");
  const sent = [];
  phones.notify = async (who, title, text, opts) => { sent.push({ who, title, text, opts }); return { sent: true }; };
  const { VoiceCall, FALLBACK_ACTIONS } = require("../src/voice");
  const fakePhone = { readyState: 3, on() {}, send() {}, close() {} };

  const c1 = new VoiceCall(fakePhone, { kind: "away_check", details: "Schlafzimmer Deckenlampe (on)", personId: "person.a" });
  c1.finish("gemini_closed_1007 API key not valid");
  await new Promise((r) => setTimeout(r, 20));
  assert.strictEqual(sent.length, 1);
  assert.deepStrictEqual(sent[0].who, ["person.a"]);
  assert.match(sent[0].text, /Deckenlampe/);
  assert.match(sent[0].text, /Schlüssel/);
  assert.deepStrictEqual(sent[0].opts.actions, FALLBACK_ACTIONS.away_check);

  const c2 = new VoiceCall(fakePhone, { kind: "away_check", details: "x" });
  c2.finish("phone_closed");   // selbst aufgelegt → keine Mitteilung
  const c3 = new VoiceCall(fakePhone, { kind: "test_call", details: "x" });
  c3.finish("error");          // Testanruf → keine Mitteilung
  const c4 = new VoiceCall(fakePhone, { kind: "away_check", details: "x" });
  c4.ready = true; c4.finish("gemini_closed");   // Gespräch lief schon → keine Mitteilung
  await new Promise((r) => setTimeout(r, 20));
  assert.strictEqual(sent.length, 1);
});
