// Home Control – © 2026 Niko.T (github.com/niko-apps) · MIT-Lizenz
// Eigenes Hintergrundbild hinter dem Glas (z. B. ein Foto vom Wohnzimmer). Liegt nur in den Daten des Add-ons und wird
// nur mit Anmeldung ausgeliefert. Ohne eigenes Bild zeigt die Oberfläche einen gezeichneten, warmen Hintergrund.
"use strict";
const fs = require("fs");
const path = require("path");
const { dataPath } = require("./core");
const FILE = () => dataPath("hintergrund.jpg"), OFF = () => dataPath("hintergrund.aus");
// Beim ersten Start: liegt dem Add-on ein eigenes Bild bei (seed/hintergrund.jpg, nicht öffentlich), wird es übernommen
function seed() { const s = path.join(__dirname, "..", "seed", "hintergrund.jpg"); try { if (!fs.existsSync(FILE()) && !fs.existsSync(OFF()) && fs.existsSync(s)) fs.copyFileSync(s, FILE()); } catch {} }
function stamp() { try { return Math.round(fs.statSync(FILE()).mtimeMs); } catch { return 0; } }
function read() { try { return fs.readFileSync(FILE()); } catch { return null; } }
function save(data) {
  if (data == null) { try { fs.unlinkSync(FILE()); } catch {} fs.writeFileSync(OFF(), "1"); return 0; }
  const m = /^data:image\/jpeg;base64,([A-Za-z0-9+/=]+)$/.exec(String(data)); if (!m) throw new Error("Bitte ein Foto (JPEG) schicken");
  const buf = Buffer.from(m[1], "base64");
  if (buf.length < 500 || buf.length > 700_000 || buf[0] !== 0xff || buf[1] !== 0xd8) throw new Error("Foto ist ungültig oder zu groß");
  fs.writeFileSync(FILE(), buf); try { fs.unlinkSync(OFF()); } catch {}
  return stamp();
}
module.exports = { seed, stamp, read, save };
