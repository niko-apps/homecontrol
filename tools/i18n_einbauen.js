// Home Control – © 2026 Niko.T (github.com/niko-apps) · MIT-Lizenz
// Übersetzte Listen (xx.txt: „Nummer<TAB>Text“, passend zu de.txt) in tools/i18n/src/xx.json und strings.json übernehmen.
// Aufruf: node tools/i18n_einbauen.js <ordner>
"use strict";
const fs = require("fs"), path = require("path"), D = process.argv[2], I = path.join(__dirname, "i18n");
const les = (f) => new Map(fs.readFileSync(path.join(D, f), "utf8").split("\n").filter(Boolean).map((z) => { const i = z.indexOf("\t"); return [z.slice(0, i), z.slice(i + 1)]; }));
const de = les("de.txt"), sf = path.join(I, "strings.json"), st = new Set(JSON.parse(fs.readFileSync(sf, "utf8")));
for (const s of [...de.values(), ...JSON.parse(fs.readFileSync(path.join(I, "extra_de.json"), "utf8"))]) st.add(s);
fs.writeFileSync(sf, JSON.stringify([...st].sort(), null, 0));
for (const f of fs.readdirSync(D).filter((f) => /^[a-z]{2}\.txt$/.test(f) && f !== "de.txt")) {
  const p = path.join(I, "src", f.slice(0, 2) + ".json"), j = JSON.parse(fs.readFileSync(p, "utf8")), T = les(f);
  for (const [n, s] of de) if (T.get(n)) j.ui[s] = T.get(n);
  fs.writeFileSync(p, JSON.stringify(j, null, 1)); console.log(f.slice(0, 2), Object.keys(j.ui).length);
}
