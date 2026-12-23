// Home Control – © 2026 Niko.T (github.com/niko-apps) · MIT-Lizenz
// Home Control – ein Foto pro Person (in Home Control aufgenommen oder gewählt), überall genutzt:
// Übersicht · Personen, Personen-Seite, Musik „Wer hört?“, Raumansicht. Ohne eigenes Foto: Bild aus Home Assistant.
"use strict";
const fs = require("fs");
const path = require("path");
const { dataPath } = require("./core");

const fileOf = (id) => dataPath(path.join("photos", "person_" + String(id).replace(/[^a-z0-9_]/gi, "_").slice(0, 80) + ".jpg"));
const okId = (id) => typeof id === "string" && /^[a-z0-9_.\-]{2,80}$/i.test(id);

function stamp(id) { if (!okId(id)) return 0; try { return Math.round(fs.statSync(fileOf(id)).mtimeMs); } catch { return 0; } }
function read(id) { if (!okId(id)) return null; try { return fs.readFileSync(fileOf(id)); } catch { return null; } }
function save(id, data) {
  if (!okId(id)) throw new Error("Unbekannte Person");
  if (data == null) { try { fs.unlinkSync(fileOf(id)); } catch {} return 0; }
  const m = /^data:image\/jpeg;base64,([A-Za-z0-9+/=]+)$/.exec(String(data)); if (!m) throw new Error("Bitte ein Foto (JPEG) schicken");
  const buf = Buffer.from(m[1], "base64");
  if (buf.length < 500 || buf.length > 600_000 || buf[0] !== 0xff || buf[1] !== 0xd8) throw new Error("Foto ist ungültig oder zu groß");
  fs.mkdirSync(path.dirname(fileOf(id)), { recursive: true }); fs.writeFileSync(fileOf(id), buf);
  return stamp(id);
}
// Bild-Adresse für die Oberfläche (der Browser hängt noch den Login-Schlüssel an) – oder null, wenn es gar kein Bild gibt
function avatar(p) {
  const t = stamp(p.id);
  if (!t && !p.picture) return null;
  return "api/admin/person/picture?id=" + encodeURIComponent(p.id) + "&v=" + (t || 1);
}
module.exports = { read, save, stamp, avatar };
