// Home Control – © 2026 Niko.T (github.com/niko-apps) · MIT-Lizenz
// Home Control – Tests fürs Gedächtnis (Befehle ohne KI wiederholen).
"use strict";
const test = require("node:test");
const assert = require("node:assert");
const fs = require("fs");
const os = require("os");
const path = require("path");

process.env.HOMECONTROL_DATA_DIR = fs.mkdtempSync(path.join(os.tmpdir(), "hv-brain-"));
delete process.env.SUPERVISOR_TOKEN;
const brain = require("../src/brain");

test("Gedächtnis lernt nach dem zweiten gleichen Mal und schaltet dann ohne KI", async () => {
  const on = [{ name: "control", args: { entity_id: "light.flur", service: "turn_on" }, ok: true }];
  assert.equal(brain.normalize("  Licht im Flur AN! "), "licht im flur an");
  assert.equal(brain.learnable("mach es wieder an", on), false, "Bezug auf vorher Gesagtes wird nie gelernt");
  assert.equal(brain.learnable("tür auf", [{ name: "control", args: { entity_id: "lock.haustuer", service: "unlock" }, ok: true }]), false, "Schlösser nie");
  assert.equal(brain.learnable("licht im flur an", [{ name: "house_status", args: {}, ok: true }]), false, "nur Schalten");

  brain.observe("Licht im Flur an", on, "Flur ist an.", "person.a");
  assert.equal(brain.view().items.length, 0, "nach dem ersten Mal noch nicht gelernt");
  brain.observe("licht im flur an.", on, "Flur ist an.", "person.a");
  assert.equal(brain.view().items.length, 1);

  const ran = [];
  const reply = await brain.tryRecall("Licht im Flur an", {}, async (n, a) => { ran.push([n, a]); return { ok: true }; });
  assert.equal(reply, "Flur ist an.");
  assert.deepEqual(ran, [["control", { entity_id: "light.flur", service: "turn_on" }]]);
  assert.equal(brain.view().uses, 1);

  // Nicht erlaubt (z. B. Home Guard sperrt) → lieber die KI fragen
  assert.equal(await brain.tryRecall("Licht im Flur an", {}, async () => ({ error: "Home Guard: gesperrt" })), null);

  // Ausschalten und löschen
  brain.update({ phrase: "licht im flur an", itemEnabled: false });
  assert.equal(await brain.tryRecall("Licht im Flur an", {}, async () => ({ ok: true })), null);
  brain.update({ phrase: "licht im flur an", remove: true });
  assert.equal(brain.view().items.length, 0);

  // Verlauf: einzelne Zeilen löschen, Aufbewahrung
  brain.remember({ text: "a", reply: "x" }); brain.remember({ text: "b", reply: "y", failed: true });
  const h = brain.view().history; assert.equal(h.length, 2); assert.equal(h[0].failed, true);
  brain.update({ removeHistory: [h[0].id] });
  assert.deepEqual(brain.view().history.map((x) => x.text), ["a"]);
  assert.equal(brain.view().keepMonths, 3, "Standard: 3 Monate");
  brain.update({ keepMonths: 1 }); assert.equal(brain.view().keepMonths, 1);
  brain.update({ keepMonths: 5 }); assert.equal(brain.view().keepMonths, 5, "frei wählbar");
  brain.update({ keepMonths: 0 }); assert.equal(brain.view().keepMonths, 0, "für immer");
});
