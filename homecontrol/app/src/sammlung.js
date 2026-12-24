// Home Control – © 2026 Niko.T (github.com/niko-apps) · MIT-Lizenz
// Bildersammlung: eigene Fotos und Produktbilder, die Home Control lebendig macht (Licht, Bildschirm, Anzeige, Kamera, Drehen).
// Liegt nur im Datenordner: sammlung.json (Liste) und sammlung/<id>.<png|webp> (freigestellte Bilder). Ein Gerät benutzt ein Bild über looks.json als Art „f_<id>“.
"use strict";
const fs = require("fs"), path = require("path"), crypto = require("crypto");
const { readJSON, writeJSON, dataPath, log } = require("./core");

const FILE = "sammlung.json", MAX = 200, ARTEN = ["licht", "bild", "anzeige", "kamera", "led", "drehen", "nur"], RICHTUNG = ["", "unten", "oben", "beide"];
const liste = () => { const l = readJSON(FILE, []); return Array.isArray(l) ? l : []; };
const datei = (e) => dataPath(path.join("sammlung", `${e.id}.${e.typ}`));
const zahl = (v, a, b, sonst) => { const n = Number(v); return v == null || v === "" || !Number.isFinite(n) ? sonst : Math.min(b, Math.max(a, n)); };
const text = (v, n) => String(v ?? "").replace(/[\u0000-\u001f<>]/g, " ").trim().slice(0, n);
function sauber(b, alt = {}) {
  const w = { ...alt, ...b }, art = ARTEN.includes(w.art) ? w.art : "nur", name = text(w.name, 60); if (!name) throw new Error("Bitte einen Namen eintragen");
  const punkte = (Array.isArray(w.punkte) ? w.punkte : []).slice(0, 6).map((p) => (Array.isArray(p) ? [zahl(p[0], 0, 1, .5), zahl(p[1], 0, 1, .5)].map((x) => Math.round(x * 1e4) / 1e4) : null)).filter(Boolean);
  if ({ licht: 1, led: 1, drehen: 1, kamera: 1, bild: 2, anzeige: 2 }[art] > punkte.length) throw new Error("Bitte im Bild antippen, wo es sich bewegen oder leuchten soll");
  const farbe = (f) => (/^#[0-9a-f]{6}$/i.test(String(f || "")) ? String(f).toLowerCase() : "");
  return { name, hersteller: text(w.hersteller, 60), modell: text(w.modell, 60), art, punkte, groesse: zahl(w.groesse, 2, 100, 20), kraft: zahl(w.kraft, 0, 100, 60), richtung: RICHTUNG.includes(w.richtung) ? w.richtung : "", farbe: farbe(w.farbe), deck: farbe(w.deck), verh: zahl(w.verh, .2, 5, 1), winkel: zahl(w.winkel, -60, 60, 0) };
}
function bildDaten(data) {
  const m = /^data:image\/(png|webp);base64,([A-Za-z0-9+/=]+)$/.exec(String(data || "")); if (!m) throw new Error("Das Bild ist ungültig");
  const b = Buffer.from(m[2], "base64"), ok = m[1] === "png" ? b[0] === 0x89 && b.toString("latin1", 1, 4) === "PNG" : b.toString("latin1", 0, 4) === "RIFF" && b.toString("latin1", 8, 12) === "WEBP";
  if (!ok || b.length < 100 || b.length > 3_000_000) throw new Error("Das Bild ist ungültig oder zu groß"); return { typ: m[1], b };
}
// Anlegen (ohne id, mit Bild) oder ändern (mit id, Bild nur bei Bedarf)
function speichern(body = {}) {
  const l = liste(), i = body.id ? l.findIndex((x) => x.id === body.id) : -1; if (body.id && i < 0) throw new Error("Dieses Bild gibt es nicht mehr"); if (i < 0 && l.length >= MAX) throw new Error("Die Sammlung ist voll (höchstens 200 Bilder)");
  const alt = i < 0 ? {} : l[i], neu = { id: alt.id || crypto.randomBytes(5).toString("hex"), typ: alt.typ, v: alt.v || 0, ...sauber(body, alt) }, d = body.data || i < 0 ? bildDaten(body.data) : null;
  if (d) { neu.typ = d.typ; fs.mkdirSync(dataPath("sammlung"), { recursive: true }); fs.writeFileSync(datei(neu), d.b); if (alt.typ && alt.typ !== neu.typ) try { fs.unlinkSync(datei(alt)); } catch {} }
  neu.v = Math.max(Date.now(), neu.v + 1); if (i < 0) l.unshift(neu); else l[i] = neu; writeJSON(FILE, l); log(`[BILDER] „${neu.name}“ gespeichert`); return neu;
}
// Löschen: Geräte, die das Bild benutzen, zeigen danach wieder das automatische
function loeschen(id) {
  const l = liste(), e = l.find((x) => x.id === id); if (!e) throw new Error("Dieses Bild gibt es nicht mehr"); writeJSON(FILE, l.filter((x) => x !== e)); try { fs.unlinkSync(datei(e)); } catch {}
  const L = require("./looks"), frei = Object.entries(L.load().devices).filter(([, a]) => a === "f_" + id).map(([d]) => d); for (const d of frei) L.setDevice(d, ""); return frei;
}
function bild(id) { const e = liste().find((x) => x.id === id); if (!e) return null; try { return { data: fs.readFileSync(datei(e)), type: "image/" + e.typ }; } catch { return null; } }
// Nur die Bilder, die in dieser Ansicht vorkommen (für Handys und Tablets)
function fuer(arten) { const s = new Set(arten); return s.size ? liste().filter((e) => s.has("f_" + e.id)) : []; }
module.exports = { liste, speichern, loeschen, bild, fuer };
