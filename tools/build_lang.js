// Home Control – © 2026 Niko.T (github.com/niko-apps) · MIT-Lizenz
// Übersetzungen (JSON pro Sprache) prüfen und als server/web/lang/<code>.js ablegen.
// Aufruf: node tools/build_lang.js <ordner-mit-json> [--strings strings.json --help help_de.json]
"use strict";
const fs = require("fs"), path = require("path");
const [dir] = process.argv.slice(2);
const arg = (k) => { const i = process.argv.indexOf(k); return i > 0 ? process.argv[i + 1] : null; };
const strings = JSON.parse(fs.readFileSync(arg("--strings"), "utf8"));
// optional: Nachträge (--extra <ordner> --strings2 <liste>) – kleine zweite Runde mit übersehenen Texten
const extraDir = arg("--extra"), strings2 = arg("--strings2") ? JSON.parse(fs.readFileSync(arg("--strings2"), "utf8")) : [];
const help = JSON.parse(fs.readFileSync(arg("--help"), "utf8"));
const outDir = path.join(__dirname, "..", "server", "web", "lang");
fs.mkdirSync(outDir, { recursive: true });
const ph = (s) => (String(s).match(/\{\d\}/g) || []).sort().join();
for (const f of fs.readdirSync(dir).filter((f) => /^[a-z]{2}\.json$/.test(f))) {
  const code = f.slice(0, 2), d = JSON.parse(fs.readFileSync(path.join(dir, f), "utf8"));
  const ui = {}, probs = [];
  if (extraDir && fs.existsSync(path.join(extraDir, f))) Object.assign(d.ui, JSON.parse(fs.readFileSync(path.join(extraDir, f), "utf8")).ui);
  else if (strings2.length) probs.push("Nachträge fehlen");
  for (const s of [...strings, ...strings2]) {
    const tr = d.ui && d.ui[s];
    if (typeof tr !== "string" || !tr.trim()) { probs.push("fehlt: " + s.slice(0, 40)); continue; }
    if (ph(tr) !== ph(s)) { probs.push("Platzhalter: " + s.slice(0, 40)); continue; }
    if (/\bLuna\b/.test(tr)) { probs.push("Luna: " + s.slice(0, 40)); continue; }
    ui[s] = tr;
  }
  const hp = {};
  for (const k of Object.keys(help)) {
    const e = d.help && d.help[k];
    if (Array.isArray(e) && e.length === 2 && e[1] && !/\bLuna\b/.test(e.join(" "))) hp[k] = e; else probs.push("Hilfe fehlt: " + k);
  }
  fs.writeFileSync(path.join(outDir, code + ".js"),
    "// Home Control – Übersetzung (" + code + "), erzeugt mit tools/build_lang.js\nvar HC_LANG_DATA = " + JSON.stringify({ ui, help: hp }) + ";\n");
  console.log(code, Object.keys(ui).length + "/" + (strings.length + strings2.length), "Texte,", Object.keys(hp).length + "/" + Object.keys(help).length, "Hilfe", probs.length ? "– " + probs.length + " Probleme: " + probs.slice(0, 3).join(" | ") : "");
}
