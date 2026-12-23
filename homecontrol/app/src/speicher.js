// Home Control – © 2026 Niko.T (github.com/niko-apps) · MIT-Lizenz
// Speicher: Wie viel Platz braucht was, und wie weit reicht es zurück? Dazu: einen frei wählbaren Zeitraum endgültig löschen.
// Gelöscht wird nur, was einen Zeitpunkt hat und nur hier liegt. Kopien fremder Kalender (iCloud, Google …) bleiben unangetastet – sie gehören dem Anbieter.
"use strict";
const fs = require("fs");
const path = require("path");
const { DATA_DIR, dataPath, readJSON, writeJSON, log } = require("./core");
const I = require("./ical");
const cal = require("./calendar");
const DAY = I.DAY;

const laenge = (x) => Buffer.byteLength(JSON.stringify(x) || "");
const datei = (n) => { try { return fs.statSync(dataPath(n)).size; } catch { return 0; } };
function ordner(d) { let n = 0; try { for (const f of fs.readdirSync(d, { withFileTypes: true })) { const p = path.join(d, f.name); try { n += f.isDirectory() ? ordner(p) : fs.statSync(p).size; } catch { /* gerade gelöscht */ } } } catch { /* gibt es nicht */ } return n; }
const iso = (x) => Date.parse(x);

// Jeder Bereich: zeilen() → [{ at, bytes, … }], weg(menge) löscht genau diese Zeilen
const BEREICHE = {
  gespraeche: {
    zeilen: () => (readJSON("brain.json", {}).history || []).map((x) => ({ at: iso(x.at), bytes: laenge(x), k: x.id })),
    weg: (l) => { const b = readJSON("brain.json", {}), d = new Set(l.map((x) => x.k)); b.history = b.history.filter((x) => !d.has(x.id)); writeJSON("brain.json", b); },
  },
  befehle: {
    zeilen: () => (readJSON("brain.json", {}).items || []).map((x) => ({ at: iso(x.lastUsed || x.at), bytes: laenge(x), k: x.phrase })),
    weg: (l) => { const b = readJSON("brain.json", {}), d = new Set(l.map((x) => x.k)); b.items = b.items.filter((x) => !d.has(x.phrase)); writeJSON("brain.json", b); },
  },
  termine: {                                                              // nur eigene Kalender, nur ganz Vergangenes; laufende Serien und Geburtstage bleiben
    zeilen: () => cal.load().calendars.filter((c) => cal.typeOf(c) === "local").flatMap((c) => Object.entries(cal.objsOf(c)).map(([name, o]) => {
      const x = { bytes: laenge(o), cal: c.id, name, u: o.u, at: null }; if (!o.b || o.b[1] == null || o.b[1] - 2 * DAY > Date.now()) return x;
      const l = I.occurrences(cal.rootOf(c, name, o), o.b[0] - DAY, o.b[1] + DAY), t = (y) => (y.allDay ? [cal.dayStart(y.start), cal.dayStart(y.end)] : [y.start, y.end]); if (!l.length) return x;
      const e = Math.max(...l.map((y) => t(y)[1])); return e <= Date.now() ? { ...x, at: Math.min(...l.map((y) => t(y)[0])), bis: e } : x;
    })),
    weg: (l) => { for (const x of l) { cal.localDelete(x.cal, x.name); if (x.u) cal.vergiss(`${x.cal}~${cal.hash(x.u)}`); } },
  },
  erinnerungen: {
    zeilen: () => require("./kalaufgaben").load().items.map((x) => ({ at: x.done ? x.doneAt : null, bytes: laenge(x), k: x.id })),
    weg: (l) => require("./kalaufgaben").vergiss(l.map((x) => x.k)),
  },
  papierkorb: { zeilen: () => require("./kalmehr").korbZeilen(), weg: (l) => require("./kalmehr").korbVergiss(l.map((x) => x.k)) },
  fotos: { zeilen: () => require("./kalmehr").fotoZeilen(), weg: (l) => require("./kalmehr").fotoVergiss(l.map((x) => x.k)) },
  alarm: {
    zeilen: () => (require("./guard").load().history || []).map((x) => ({ at: iso(x.at), bytes: laenge(x), k: x.at + x.text })),
    weg: (l) => require("./guard").vergiss(new Set(l.map((x) => x.k))),
  },
  zugriffe: {
    zeilen: () => require("./house").accessLog().map((x) => ({ at: iso(x.at), bytes: laenge(x), k: x })),
    weg: (l) => { const a = require("./house").accessLog(), d = new Set(l.map((x) => x.k)), rest = a.filter((x) => !d.has(x)); a.length = 0; a.push(...rest); writeJSON("access_log.json", a); },
  },
  protokoll: {
    zeilen: () => ["server.log.1", "server.log"].flatMap((f) => { let t = ""; try { t = fs.readFileSync(dataPath(f), "utf8"); } catch { return []; } let at = 0; return t.split("\n").filter(Boolean).map((z, i) => { const m = /^(\d{4}-\d{2}-\d{2}) (\d{2}:\d{2}:\d{2})/.exec(z); if (m) at = Date.parse(`${m[1]}T${m[2]}`); return { at, bytes: Buffer.byteLength(z) + 1, f, i }; }); }),
    weg: (l) => { for (const f of ["server.log.1", "server.log"]) { const d = new Set(l.filter((x) => x.f === f).map((x) => x.i)); if (d.size) fs.writeFileSync(dataPath(f), fs.readFileSync(dataPath(f), "utf8").split("\n").filter(Boolean).filter((_, i) => !d.has(i)).join("\n") + "\n"); } },
  },
};
const zeilen = (id) => { try { return BEREICHE[id].zeilen(); } catch (e) { log(`[SPEICHER] ${id}: ${e.message}`); return []; } };

async function uebersicht() {
  const bereiche = Object.keys(BEREICHE).map((id) => { const l = zeilen(id), t = l.map((x) => x.at).filter((x) => x > 0); return { id, bytes: l.reduce((s, x) => s + x.bytes, 0), n: l.length, von: t.length ? new Date(t.reduce((a, b) => Math.min(a, b))).toISOString() : null, bis: t.length ? new Date(t.reduce((a, b) => Math.max(a, b))).toISOString() : null }; });
  const gesamt = ordner(DATA_DIR), kopien = datei("calendar_cache.json"), bilder = ["images", "hausbilder"].reduce((s, d) => s + ordner(dataPath(d)), 0) + datei("hintergrund.jpg") + datei("looks.json"), rest = Math.max(0, gesamt - kopien - bilder - bereiche.reduce((s, x) => s + x.bytes, 0));
  let frei = null; try { const s = await fs.promises.statfs(DATA_DIR); frei = s.bavail * s.bsize; } catch { /* unbekannt */ }
  return { gesamt, frei, bereiche, sonst: [{ id: "kopien", bytes: kopien }, { id: "bilder", bytes: bilder }, { id: "rest", bytes: rest }] };
}
// { bereiche: [...], von, bis (Tage, beide zählen mit; von leer = von Anfang an), probe } → probe zählt nur
async function loesche({ bereiche, von, bis, probe = true } = {}, wer = "") {
  const F = (m) => Object.assign(new Error(m), { status: 400 }), l = [...new Set(Array.isArray(bereiche) ? bereiche.map(String) : [])]; if (!l.length || l.some((x) => !Object.hasOwn(BEREICHE, x))) throw F("Bitte mindestens einen Bereich auswählen.");
  const a = von ? I.dayOf(String(von)) : null, b = I.dayOf(String(bis || "")); if (b == null || (von && a == null)) throw F("Bitte Anfang und Ende als Datum angeben (JJJJ-MM-TT)."); if (a != null && b < a) throw F("Das Ende liegt vor dem Anfang.");
  const t0 = a == null ? -Infinity : cal.dayStart(a), t1 = cal.dayStart(b + DAY), je = {}; let n = 0, bytes = 0;
  for (const id of l) {
    const treffer = zeilen(id).filter((x) => x.at > 0 && x.at >= t0 && (x.bis ?? x.at + 1) <= t1); je[id] = { n: treffer.length, bytes: treffer.reduce((s, x) => s + x.bytes, 0) }; n += je[id].n; bytes += je[id].bytes;
    if (!probe && treffer.length) BEREICHE[id].weg(treffer);
  }
  if (!probe && n) { log(`[SPEICHER] ${n} Einträge endgültig gelöscht (${l.join(", ")}, ${von || "Anfang"} bis ${bis})${wer ? " durch " + wer : ""}`); if (l.includes("alarm")) require("./guard").spur(wer); }
  return { ok: true, probe: !!probe, n, bytes, je };
}
module.exports = { uebersicht, loesche, BEREICHE };
