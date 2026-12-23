// Home Control – © 2026 Niko.T (github.com/niko-apps) · MIT-Lizenz
"use strict";
const os = require("os"), path = require("path"), fs = require("fs");
process.env.HOMECONTROL_DATA_DIR = fs.mkdtempSync(path.join(os.tmpdir(), "hc-cams-"));
const test = require("node:test"), assert = require("node:assert");
const C = require("../src/cams");
const B = (t) => ({ type: "image/jpeg", data: Buffer.from(t) });

test("fällt die Kamera aus, kommt das letzte Bild mit seinem Alter", async () => {
  let jetzt = 1e6, geht = true; C.setEnv({ now: () => jetzt, hol: async () => { if (!geht) throw new Error("500"); return B("a"); } });
  assert.equal((await C.bild("camera.a")).alter, 0);
  geht = false; jetzt += 40_000; const x = await C.bild("camera.a");
  assert.equal(String(x.data), "a"); assert.equal(x.alter, 40);
  geht = true; jetzt += 5000; assert.equal((await C.bild("camera.a")).alter, 0);
});
test("ein sehr altes Bild wird nicht mehr gezeigt, ohne Bild kommt der Fehler", async () => {
  let jetzt = 1e6, geht = true; C.setEnv({ now: () => jetzt, hol: async () => { if (!geht) throw new Error("500"); return B("a"); } });
  await C.bild("camera.a"); geht = false; jetzt += 16 * 60_000;
  await assert.rejects(C.bild("camera.a"), /500/); await assert.rejects(C.bild("camera.b"), /500/);
});
test("mehrere Geräte zugleich fragen nur einmal", async () => {
  let n = 0; C.setEnv({ now: () => 1e6, hol: async () => { n++; await new Promise((r) => setTimeout(r, 20)); return B("a"); } });
  await Promise.all([1, 2, 3, 4].map(() => C.bild("camera.a"))); assert.equal(n, 1);
});
test("antwortet die Kamera zu langsam, kommt erst das letzte Bild", async () => {
  let jetzt = 1e6, warte = 0; C.setEnv({ now: () => jetzt, geduld: 20, hol: async () => { await new Promise((r) => setTimeout(r, warte)); return B("neu" + warte); } });
  await C.bild("camera.a"); warte = 80; jetzt += 9000;
  assert.equal(String((await C.bild("camera.a")).data), "neu0"); await new Promise((r) => setTimeout(r, 90));
  assert.equal(String((await C.bild("camera.a")).data), "neu80");
});
test("ein leeres Bild zählt als Ausfall", async () => {
  C.setEnv({ now: () => 1e6, hol: async () => ({ type: "image/jpeg", data: Buffer.alloc(0) }) });
  await assert.rejects(C.bild("camera.a"), /leeres Bild/);
});
