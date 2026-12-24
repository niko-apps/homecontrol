// Home Control – © 2026 Niko.T (github.com/niko-apps) · MIT-Lizenz
// Räume und Bilder: Symbol, Hintergrund, Reihenfolge und Sichtbarkeit je Raum, Bild je Gerät, Bild für Home Guard.
// Räume selbst kommen aus Home Assistant (Bereiche). „Raum anlegen“ legt dort einen neuen Bereich an, damit beide gleich bleiben.
// Gespeichert in looks.json: { rooms: { Name: { icon, bg, hide } }, order: [Name], devices: { "switch.x": "decke" }, icons: { "switch.x": "printer" }, guard: "schild", start: [Karte], mass: { Karte: { w, h, f } }, cams: [{ id, w, r }], views: { Person: { Gerät: { start, mass, cams, at } } } }
"use strict";
const fs = require("fs");
const path = require("path");
const crypto = require("crypto");
const { readJSON, writeJSON, dataPath, log } = require("./core");

const FILE = "looks.json", WORT = /^[a-z0-9_]{1,24}$/;
const FADE = 30;                                   // Hintergrund liegt verblasst hinter dem Glas (Prozent)
const TON = { hell: 50, ton: 20, licht: 50 };        // Regler: dunkel–hell, grau–braun, wenig–viel farbiges Licht (0–100)
const HOME = "";                                   // Raumname "" = Seite „Zuhause“
function load() { const l = readJSON(FILE, {}); return { rooms: l.rooms || {}, order: Array.isArray(l.order) ? l.order : [], devices: l.devices || {}, icons: l.icons || {}, guard: l.guard || "", tone: { ...TON, ...(l.tone || {}) }, start: Array.isArray(l.start) ? l.start : null, mass: l.mass && typeof l.mass === "object" ? l.mass : null, cams: Array.isArray(l.cams) ? l.cams : null, menue: Array.isArray(l.menue) ? l.menue : null, views: l.views && typeof l.views === "object" ? l.views : {}, motion: l.motion || {} }; }
function save(l) { writeJSON(FILE, l); return l; }

// ---------- eigenes Foto je Raum ----------
const fotoDatei = (name) => dataPath(path.join("raumbilder", crypto.createHash("sha1").update(String(name)).digest("hex").slice(0, 20) + ".jpg"));
function fotoStamp(name) { try { return Math.round(fs.statSync(fotoDatei(name)).mtimeMs); } catch { return 0; } }
function foto(name) { try { return fs.readFileSync(fotoDatei(name)); } catch { return null; } }
function setFoto(name, data) {
  const f = fotoDatei(name);
  if (data == null) { try { fs.unlinkSync(f); } catch {} return 0; }
  const m = /^data:image\/jpeg;base64,([A-Za-z0-9+/=]+)$/.exec(String(data)); if (!m) throw new Error("Bitte ein Foto (JPEG) schicken");
  const buf = Buffer.from(m[1], "base64");
  if (buf.length < 500 || buf.length > 700_000 || buf[0] !== 0xff || buf[1] !== 0xd8) throw new Error("Foto ist ungültig oder zu groß");
  fs.mkdirSync(path.dirname(f), { recursive: true }); fs.writeFileSync(f, buf); return fotoStamp(name);
}

// ---------- ändern ----------
const nameOk = (n) => { const s = String(n ?? "").trim(); if (s.length > 60) throw new Error("Der Raumname ist zu lang (höchstens 60 Zeichen)"); return s; };
const kartenListe = (l) => { if (!Array.isArray(l) || l.length > 80 || !l.every((k) => KARTE.test(String(k)))) throw new Error("Unbekannte Karte"); return [...new Set(l.map(String))]; };
function setRoom(name, p = {}) {
  const l = load(), n = nameOk(name), r = { ...(Object.hasOwn(l.rooms, n) ? l.rooms[n] : {}) };
  for (const k of ["icon", "bg"]) if (k in p) { const v = String(p[k] || ""); if (v && !WORT.test(v)) throw new Error("Unbekannte Auswahl"); if (v) r[k] = v; else delete r[k]; }
  if ("hide" in p) { if (p.hide && n !== HOME) r.hide = true; else delete r.hide; }
  if ("fade" in p) { const v = Math.round(Number(p.fade)); if (p.fade == null) delete r.fade; else if (!(v >= 0 && v <= 100)) throw new Error("Stärke bitte zwischen 0 und 100"); else r.fade = v; }   // wie stark der Hintergrund durchscheint
  if ("photo" in p) { setFoto(n, p.photo); if (p.photo) r.bg = "foto"; else if (r.bg === "foto") delete r.bg; }
  // Karten im Raum: karten = selbst ausgesuchte Reihenfolge, weg = Geräte des Raums, die nicht zu sehen sein sollen; null = automatisch
  if ("karten" in p) { if (p.karten == null) { delete r.karten; delete r.weg; } else { r.karten = kartenListe(p.karten); r.weg = kartenListe(p.weg || []).filter((k) => !r.karten.includes(k)); } }
  if (Object.keys(r).length) l.rooms[n] = r; else delete l.rooms[n];
  return save(l);
}
function setOrder(names) { const l = load(); l.order = [...new Set((Array.isArray(names) ? names : []).map(nameOk).filter(Boolean))].slice(0, 200); return save(l); }
function setDevice(id, art) {
  if (!/^[a-z_]+\.[a-z0-9_]+$/.test(String(id))) throw new Error("Unbekanntes Gerät");
  const l = load(); if (art && !/^(?:[a-z0-9_]{1,24}|g_[a-z0-9_]{1,40})$/.test(String(art))) throw new Error("Unbekanntes Bild");   // g_… = Glas-Symbol
  if (art) l.devices[id] = String(art); else delete l.devices[id];
  return save(l);
}
// Kleines Symbol in der Geräteliste: Name aus der Glas-Sammlung, "auto" = automatisch trotz eigenem Bild, leer = eigenes Bild oder automatisch
function setIcon(id, icon) {
  if (!/^[a-z_]+\.[a-z0-9_]+$/.test(String(id))) throw new Error("Unbekanntes Gerät"); const l = load();
  if (icon && !/^[a-z0-9-]{1,40}$/.test(String(icon))) throw new Error("Unbekanntes Symbol"); if (icon) l.icons[id] = String(icon); else delete l.icons[id]; return save(l);
}
// Farbe der Rollläden und Fensterrahmen: gehört zum Haus (house_model.json), gilt für Karten, Räume und 3D-Haus
function setHausfarbe(b) {
  const M = require("./model"), jetzt = M.load().building || {}, neu = { ...jetzt };
  for (const k of ["shutterColor", "frameColor", "glassColor"]) if (k in b) { if (b[k] && !/^#[0-9a-f]{6}$/i.test(String(b[k]))) throw new Error("Unbekannte Farbe"); if (b[k]) neu[k] = String(b[k]).toLowerCase(); else delete neu[k]; }
  M.setHouse({ building: neu }); return { shutter: neu.shutterColor || "", frame: neu.frameColor || "", glass: neu.glassColor || "" };
}
function setGuard(id) { const l = load(); if (id && !WORT.test(String(id))) throw new Error("Unbekanntes Bild"); l.guard = String(id || ""); return save(l); }

function setTone(p) {
  const l = load(), t = { ...(p == null ? TON : l.tone) };
  for (const k of Object.keys(TON)) if (p && k in p) { const v = Math.round(Number(p[k])); if (!(v >= 0 && v <= 100)) throw new Error("Regler bitte zwischen 0 und 100"); t[k] = v; }
  l.tone = t; return save(l);
}

// Bewegung der Gerätebilder: 0 = aus, 50 = normal, 100 = stark. "*" gilt für alle, die nichts Eigenes haben; null = wieder wie alle.
function setMotion(id, v) {
  const l = load(), k = String(id); if (!/^(?:\*|musik|u:guard|[a-z_]+\.[a-z0-9_]+)$/.test(k)) throw new Error("Unbekanntes Gerät");
  if (v == null) delete l.motion[k]; else { const n = Math.round(Number(v)); if (!(n >= 0 && n <= 100)) throw new Error("Bewegung bitte zwischen 0 und 100"); l.motion[k] = n; }
  return save(l);
}
// Anordnung: Karten der Startseite (start), ihre Größe (mass) und Kameras (cams: Reihenfolge und Größe); null = automatisch.
// Vorgabe für alle: l.start / l.mass / l.cams. Eigene Anzeige je Gerät: l.views[Person oder "-"][Gerät] = { start, mass, cams, at }.
// Ein neues Gerät derselben Person fängt mit ihrer zuletzt gespeicherten Anzeige an, sonst gilt die Vorgabe für alle.
const KARTE = /^(?:[a-z_]+\.[a-z0-9_]+|musik|stimmung|szenen|kalender|u:[a-z]{2,12})$/, WIE_ALLE = "alle";
const PRUEF = {
  start(keys) {
    if (!Array.isArray(keys) || !keys.length || keys.length > 80 || !keys.every((k) => KARTE.test(String(k)))) throw new Error("Unbekannte Karte");
    return [...new Set(keys.map(String))];
  },
  // Menüleiste: Seiten („music“) und einzelne Karten („karte:ki“), siehe web/menue.js
  menue(keys) {
    if (!Array.isArray(keys) || !keys.length || keys.length > 40 || !keys.every((k) => /^(karte:)?[a-z0-9]{2,20}$/.test(String(k)))) throw new Error("Unbekannter Menüeintrag");
    return [...new Set(keys.map(String))];
  },
  // Größe je Karte: w = Breite in Zwölfteln, h = Höhe in Pixeln, f = auf welchem Bildschirm eingestellt (s Handy, m Tablet, l groß)
  mass(o) {
    if (!o || typeof o !== "object" || Array.isArray(o) || Object.keys(o).length > 80) throw new Error("Unbekannte Größe");
    return Object.fromEntries(Object.entries(o).map(([k, m]) => {
      const w = Math.round(Number(m?.w)), h = Math.round(Number(m?.h)); if (!KARTE.test(k)) throw new Error("Unbekannte Karte");
      if (!(w >= 2 && w <= 12) || !(h >= 100 && h <= 1200) || !["s", "m", "l"].includes(m.f)) throw new Error("Größe ist nicht möglich"); return [k, { w, h, f: m.f }];
    }));
  },
  // w = Breite in Zwölfteln (3–12), r = Bildhöhe in Prozent der Bildbreite
  cams(list) {
    if (!Array.isArray(list) || list.length > 60) throw new Error("Unbekannte Anordnung");
    const da = new Set();
    return list.map((c) => {
      const id = String(c?.id), w = Math.round(Number(c?.w)), r = Math.round(Number(c?.r)); if (!/^camera\.[a-z0-9_]+$/.test(id) || da.has(id)) throw new Error("Unbekannte Kamera");
      if (!(w >= 3 && w <= 12) || !(r >= 25 && r <= 160)) throw new Error("Größe ist nicht möglich"); da.add(id); return { id, w, r };
    });
  },
};
function setFuerAlle(feld, wert) { const l = load(); if (wert == null) delete l[feld]; else l[feld] = PRUEF[feld](wert); return save(l); }
const setStart = (keys) => setFuerAlle("start", keys), setMass = (o) => setFuerAlle("mass", o), setCams = (list) => setFuerAlle("cams", list), setMenue = (keys) => setFuerAlle("menue", keys);

const SCHLUESSEL = /^(?!_)[A-Za-z0-9_.:-]{1,80}$/, eigene = (l, wer) => (Object.hasOwn(l.views, wer) ? l.views[wer] : {});
const FELDER = ["start", "mass", "cams", "menue"], gesetzt = (v) => !!v && typeof v === "object";
// Was gilt auf diesem Gerät? → { start, mass, cams, eigen: { start, mass, cams } }
function viewOf(wer, geraet) {
  const l = load(), g = eigene(l, wer || "-"), hier = geraet && Object.hasOwn(g, geraet) ? g[geraet] : null, out = { eigen: {} };
  const andere = wer ? Object.entries(g).filter(([k]) => k !== geraet).map(([, v]) => v).sort((a, b) => (b.at || 0) - (a.at || 0)) : [];
  for (const f of FELDER) {
    const v = hier && f in hier ? hier[f] : andere.find((a) => gesetzt(a[f]))?.[f];
    out.eigen[f] = gesetzt(v); out[f] = out.eigen[f] ? v : l[f] ?? null;
  }
  return out;
}
// wert null = wieder wie die Vorgabe für alle
function setView(wer, geraet, feld, wert) {
  const w = wer || "-"; if (!PRUEF[feld]) throw new Error("Unbekannte Anordnung"); if (!SCHLUESSEL.test(w) || !SCHLUESSEL.test(String(geraet || ""))) throw new Error("Dieses Gerät ist nicht bekannt");
  const l = load(), g = { ...eigene(l, w) }; g[geraet] = { ...(Object.hasOwn(g, geraet) ? g[geraet] : {}), [feld]: wert == null ? WIE_ALLE : PRUEF[feld](wert), at: Date.now() };
  const alt = Object.entries(g).sort((a, b) => (b[1].at || 0) - (a[1].at || 0)).slice(0, 40); l.views[w] = Object.fromEntries(alt); return save(l);
}
function dropViews({ person, geraet }) {
  const l = load(); if (person) delete l.views[person]; if (geraet) for (const g of Object.values(l.views)) delete g[geraet];
  for (const [k, g] of Object.entries(l.views)) if (!Object.keys(g).length) delete l.views[k]; return save(l);
}

// Neuer Raum = neuer Bereich in Home Assistant
async function createRoom(name) {
  const n = nameOk(name); if (n.length < 2) throw new Error("Bitte einen Namen eingeben, z. B. Treppenhaus");
  const ha = require("./ha"), da = await ha.areas();
  if (da.some((a) => a.name.toLowerCase() === n.toLowerCase())) { setRoom(da.find((a) => a.name.toLowerCase() === n.toLowerCase()).name, { hide: false }); return { name: n, neu: false }; }
  await ha.wsCall("config/area_registry/create", { name: n }); log("[RÄUME] in Home Assistant angelegt: " + n);
  return { name: n, neu: true };
}

// Eigene Reihenfolge zuerst, dann Räume mit Geräten, dann leere. Ausgeblendete fallen weg (außer für die Verwaltung).
function arrange(rooms, { all = false } = {}) {
  const l = load(), pos = new Map(l.order.map((n, i) => [n, i]));
  return rooms.map((r, i) => ({ ...r, ...lookOf(r.name, l), i })).filter((r) => all || !r.hide)
    .sort((a, b) => (pos.get(a.name) ?? 1e6) - (pos.get(b.name) ?? 1e6) || !!a.empty - !!b.empty || a.i - b.i).map(({ i, ...r }) => r);
}
// Stärke des Hintergrunds: eigene des Raums; bei „Wie Zuhause“ sonst die von Zuhause (fadeEigen sagt, ob es eine eigene ist)
function lookOf(name, l = load()) { const o = (n) => (Object.hasOwn(l.rooms, n) ? l.rooms[n] : {}), r = o(name); return { icon: r.icon || "", bg: r.bg || "", fade: r.fade ?? (name && !r.bg ? o(HOME).fade : null) ?? FADE, fadeEigen: r.fade != null, ...(r.karten ? { karten: r.karten, weg: r.weg || [] } : {}), photo: r.bg === "foto" ? fotoStamp(name) : 0, hide: !!r.hide }; }

module.exports = { setMenue, setHausfarbe, setMotion, setTone, setStart, setMass, setCams, viewOf, setView, dropViews, load, setRoom, setOrder, setDevice, setIcon, setGuard, createRoom, arrange, lookOf, foto };
