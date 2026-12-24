// Home Control – © 2026 Niko.T (github.com/niko-apps) · MIT-Lizenz
// HTTP-Server: Schnittstelle für die Apps, Einstellungsseite (Home-Assistant-Seitenleiste) und Telefon-WebSocket.
"use strict";
const http = require("http");
const fs = require("fs");
const path = require("path");
const { WebSocketServer } = require("ws");
const core = require("./core");
const { settings, saveSettings, publicSettings, log, logLines, VERSION, APP_NAME, IS_ADDON, readJSON, writeJSON, dailyCount, safeEqual } = core;
const ha = require("./ha");
const house = require("./house");
const phones = require("./phones");
const logins = require("./logins");
const events = require("./events");
const tasks = require("./tasks");
const guard = require("./guard");
const ai = require("./ai");
const tools = require("./tools");
const tts = require("./tts");
require("./alerts");                    // Home Guard: Meldungen an Admins (Tür auf / blockierter Versuch)
const floorplan = require("./floorplan");
const model = require("./model");
const extras = require("./extras");
const climate = require("./climate");
const wx = require("./wx");
const kalender = require("./calendar");
const kalmehr = require("./kalmehr"), kalaufgaben = require("./kalaufgaben");
const kalenderDav = require("./caldavserver");
const { VoiceCall } = require("./voice");

const WEB_DIR = path.join(__dirname, "..", "web");
const MIME = { ".html": "text/html; charset=utf-8", ".js": "text/javascript; charset=utf-8", ".css": "text/css; charset=utf-8",
  ".svg": "image/svg+xml", ".png": "image/png", ".jpg": "image/jpeg", ".webp": "image/webp", ".gif": "image/gif", ".mp4": "video/mp4", ".json": "application/json",
  ".gltf": "model/gltf+json", ".bin": "application/octet-stream" };

class HttpError extends Error { constructor(status, msg) { super(msg); this.status = status; } }

function send(res, status, body, type = "application/json; charset=utf-8", extra = {}) {
  const data = Buffer.isBuffer(body) ? body : Buffer.from(typeof body === "string" ? body : JSON.stringify(body));
  res.writeHead(status, { "content-type": type, "content-length": data.length, "cache-control": "no-store", ...extra });
  res.end(data);
}
const json = (res, obj, status = 200) => send(res, status, obj);

function readBody(req, limit = 6_000_000) {
  return new Promise((resolve, reject) => {
    const chunks = []; let size = 0;
    req.on("data", (c) => { size += c.length; if (size > limit) { reject(new HttpError(413, "Zu groß")); req.destroy(); } else chunks.push(c); });
    req.on("end", () => resolve(Buffer.concat(chunks)));
    req.on("error", reject);
  });
}
async function readJSONBody(req, max = 1_000_000) {
  const buf = await readBody(req, max);
  if (!buf.length) return {};
  try { return JSON.parse(buf.toString("utf8")); } catch { throw new HttpError(400, "Ungültiges JSON"); }
}

// ---------- Wer fragt? ----------
// Home Assistant Ingress: Anfrage kommt vom Supervisor-Proxy (172.30.32.2), HA hat die Person schon angemeldet.
function isIngress(req) {
  const ip = (req.socket.remoteAddress || "").replace(/^::ffff:/, "");
  return IS_ADDON && ip === "172.30.32.2" && !!req.headers["x-ingress-path"];
}
function tokenOf(req, url) {
  return req.headers["x-homecontrol-token"] || req.headers["x-homevoice-token"] /* Apps bis zum Umbau */ || url.searchParams.get("token") || "";
}
function authorized(req, url) {
  if (isIngress(req)) return true;
  return safeEqual(tokenOf(req, url), settings().apiSecret) || !!logins.session(tokenOf(req, url));
}
// Angemeldetes Handy einer Person (eigener Zugangsschlüssel statt Haupt-Passwort) → { personId, phoneId } oder null
function sessionOf(req) { return isIngress(req) ? null : logins.session(tokenOf(req, new URL(req.url, "http://x"))); }
// Home Guard: nach X falschen Passwörtern in 10 Minuten wird diese Adresse Y Minuten gesperrt (Home Guard → Zugang einstellbar).
// Gezählt wird nur ein wirklich eingegebenes, falsches Passwort: ohne Passwort (noch nicht angemeldet) zählt nicht,
// und dasselbe falsche Passwort zählt nur einmal (ein offener Tab mit altem Passwort fragt alle paar Sekunden nach).
const failed = new Map();
function ipOf(req) { return (req.socket.remoteAddress || "").replace(/^::ffff:/, ""); }
function isLan(ip) { return /^(127\.|10\.|192\.168\.|172\.(1[6-9]|2\d|3[01])\.|::1$|fd|fe80:)/i.test(ip); }
const ownNet = (ip) => isLan(ip) || /^100\.(6[4-9]|[7-9]\d|1[01]\d|12[0-7])\./.test(ip);   // Heimnetz oder Tailscale
// Steht ein Weiterleiter davor (Proxy, Tunnel), zählt die Adresse des Geräts dahinter – sonst sähe jede Anfrage aus dem Internet wie „zu Hause“ aus.
const fromHome = (req) => ownNet(ipOf(req)) && !req.headers.forwarded && ["x-forwarded-for", "x-real-ip", "cf-connecting-ip"].flatMap((h) => String(req.headers[h] || "").split(",")).map((x) => x.trim().replace(/^::ffff:/, "")).filter(Boolean).every(ownNet);
function lockActive(ip) { const s = settings(); return s.lockEnabled !== false && !(s.lockTrustLan && isLan(ip)); }
function lockedOut(req) { const ip = ipOf(req), f = failed.get(ip); return !!(f && f.until > Date.now() && lockActive(ip)); }
function noteFailed(req, where, given) {
  const ip = ipOf(req), now = Date.now(), s = settings();
  if (!given) return;                                   // kein Passwort mitgeschickt = nur „nicht angemeldet“
  let f = failed.get(ip);
  if (!f || (now - f.first > 10 * 60_000 && f.until < now)) f = { n: 0, first: now, until: 0, seen: [] };
  const tag = require("crypto").createHash("sha256").update(String(given)).digest("hex").slice(0, 12);
  if (f.seen.includes(tag)) return;                     // dasselbe falsche Passwort nicht mehrfach zählen
  f.seen.push(tag); f.n++;
  const max = Math.max(3, Number(s.lockAttempts) || 10), mins = Math.max(1, Number(s.lockMinutes) || 15);
  if (f.n >= max && !f.until && lockActive(ip)) { f.until = now + mins * 60_000; house.logAccess(null, "lockout", `${ip} – ${mins} Minuten gesperrt (${f.n} falsche Passwörter)`); }
  else house.logAccess(null, "failed", `${where} von ${ip}`);
  failed.set(ip, f);
  if (failed.size > 500) failed.clear();
}
function lockList() {
  const now = Date.now();
  return [...failed.entries()].filter(([, f]) => f.until > now).map(([ip, f]) => ({ ip, until: new Date(f.until).toISOString(), attempts: f.n }));
}

// Person zu einer Anfrage: über das Handy (phone_id) oder den angemeldeten HA-Benutzer (Ingress).
let personCache = { at: 0, list: [] };
async function personsCached() {
  if (Date.now() - personCache.at > 30_000) {
    try {
      const l = await ha.persons(), own = house.localPersons();
      // Home Assistant startet gerade und kennt noch niemanden: nicht mit einer leeren Liste weiterarbeiten
      if (!l.length && Object.keys(house.permissions().persons || {}).some((id) => !own.some((p) => p.id === id))) throw new Error("Personen noch nicht geladen");
      personCache = { at: Date.now(), list: [...l, ...own] };
    } catch { /* die Liste von vorhin gilt weiter */ }
  }
  return personCache.at ? personCache.list : house.localPersons();
}
const personsUnsure = () => !personCache.at;                         // seit dem Start noch keine Antwort von Home Assistant
async function whoIs(req, body = {}) {
  // Angemeldetes Handy: Es zählt die Person aus der Anmeldung. Was das Handy sonst über sich behauptet, ist egal.
  const s = sessionOf(req);
  if (s) return { ...s, personName: (await personsCached()).find((p) => p.id === s.personId)?.name || null };
  const phoneId = body.phone_id || req.headers["x-homecontrol-phone"] || req.headers["x-homevoice-phone"] /* Apps bis zum Umbau */ || null;
  let personId = null;
  if (phoneId) personId = phones.get(String(phoneId))?.personId || null;
  if (!personId && isIngress(req) && req.headers["x-remote-user-id"]) {
    personId = (await personsCached()).find((p) => p.userId === req.headers["x-remote-user-id"])?.id || null;
  }
  const person = personId ? (await personsCached()).find((p) => p.id === personId) : null;
  return { personId, personName: person?.name || (isIngress(req) ? req.headers["x-remote-user-display-name"] || null : null), phoneId };
}

// Wand-Tablet-Sperre (PIN, Kiosk, Einstellungen aus der Ferne öffnen) darf nur ändern, wer volle Rechte hat:
// – über Home Assistant (Seitenleiste): der angemeldete HA-Benutzer muss zu einer Person mit vollen Rechten gehören,
// – über eine App (Handy/Tablet): deren Person muss volle Rechte haben,
// – im Browser direkt mit dem App-Passwort: erlaubt (wer das Passwort kennt, verwaltet Home Control ohnehin).
// Gibt es noch gar keine Person mit vollen Rechten, ist es erlaubt – sonst könnte sich niemand mehr einrichten.
async function needAdmin(req, what = "die Wand-Tablet-Sperre ändern") {
  const who = await whoIs(req, {});
  const viaApp = !!(req.headers["x-homecontrol-phone"] || req.headers["x-homevoice-phone"] || sessionOf(req));
  if (!viaApp && !isIngress(req)) return;
  if (who.personId && house.rightsOf(who.personId).admin) return;
  // Weiß Home Control gerade nicht, wer im Haus wohnt, zählen die gespeicherten Rechte. Sonst dürfte in dieser Zeit jeder alles.
  const ids = (await personsCached()).map((p) => p.id); if (personsUnsure()) ids.push(...Object.keys(house.permissions().persons || {}));
  if (!ids.some((id) => house.rightsOf(id).admin)) return;
  throw new HttpError(403, `Nur wer in Home Control volle Rechte hat (Admin), darf ${what}.`);
}
// Eigene Anzeige je Gerät (Startkarten, Kameras): welche Person sitzt vor welchem Gerät?
async function platzVon(req) {
  const who = await whoIs(req, {}), g = String(req.headers["x-homecontrol-geraet"] || "");
  return { wer: who.personId || "", name: who.personName || "", geraet: who.phoneId ? String(who.phoneId) : /^[a-z0-9]{8,32}$/.test(g) ? "web-" + g : "" };
}
async function mitAnzeige(req, v) {
  const L = require("./looks"), p = await platzVon(req), a = L.viewOf(p.wer, p.geraet), da = new Set(v.devices.map((d) => d.id));
  v.start = a.start && a.start.filter((k) => !k.includes(".") || da.has(k)); v.cams = a.cams && a.cams.filter((c) => da.has(c.id)); v.mass = a.mass || {}; v.menue = a.menue;
  v.anzeige = { eigen: a.eigen, person: p.name, ich: !!p.geraet, alle: (await actor(req)) === house.ADMIN };
  return v;
}
async function setzAnzeige(req, body) {
  const L = require("./looks"), p = await platzVon(req), felder = ["start", "mass", "cams", "menue"].filter((f) => body[f] !== undefined);
  if (!felder.length) throw new HttpError(400, "Nichts zum Speichern");
  if (body.fuer === "alle") await needAdmin(req, "die Anzeige für alle festlegen");
  else if (!p.geraet) throw new HttpError(400, "Dieses Gerät ist nicht bekannt");
  try {
    for (const f of felder) {
      const wert = body[f] ?? null; if (body.fuer !== "alle") { L.setView(p.wer, p.geraet, f, wert); continue; }
      ({ start: L.setStart, mass: L.setMass, cams: L.setCams, menue: L.setMenue })[f](wert); if (p.geraet) L.setView(p.wer, p.geraet, f, null);   // wer „für alle“ festlegt, sieht das auch selbst
    }
  } catch (e) { throw new HttpError(400, e.message); }
  return { ok: true };
}
// Wer schaltet hier aus der Verwaltung? Mit vollen Rechten: house.ADMIN, sonst die Person mit ihren eigenen Rechten (oder null = unbekannt).
async function actor(req) {
  try { await needAdmin(req); return house.ADMIN; } catch { return (await whoIs(req, {})).personId; }
}
// Kalender sind privater als Lampen: Auch solange noch niemand volle Rechte hat (Ersteinrichtung), sieht eine angemeldete Person nur, was für sie freigegeben ist.
async function reader(req) {
  const { personId } = await whoIs(req, {}); return personId ? (house.rightsOf(personId).admin ? house.ADMIN : personId) : actor(req);
}

// ---------- Geräte für die App (Kacheln mit eigenen Bildern) ----------
async function devicesFor(personId) {
  const byId = new Map((await ha.states()).map((s) => [s.entity_id, s]));
  const haArea = new Map();
  try { for (const a of await ha.areas()) for (const id of a.entities) haArea.set(id, a.name); } catch { /* Räume sind optional */ }
  const technical = await ha.technicalIds();
  return house.all().filter((e) => house.canSee(personId, e.id) && !technical.has(e.id)).map((e) => {
    const s = byId.get(e.id);
    return { id: e.id, name: e.name || s?.attributes?.friendly_name || e.id, domain: e.domain, area: e.area || haArea.get(e.id) || "", image: e.image || null, icon: e.icon || null,
      state: s?.state ?? "unknown", unit: s?.attributes?.unit_of_measurement || null,
      brightness: s?.attributes?.brightness ?? null, temperature: s?.attributes?.current_temperature ?? null,
      canControl: house.canControl(personId, e.id) };
  });
}

// ---------- App-Schnittstelle ----------
async function appRoute(req, res, url, key) {
  const body = req.method === "POST" ? await readJSONBody(req, key === "POST /calendar/foto" ? 4_000_000 : 1_000_000) : {};
  const who = await whoIs(req, body);
  house.noteLogin(who.personId, who.phoneId ? "App" : "Weboberfläche");
  switch (key) {
    case "GET /locks": return json(res, { locks: house.locks().filter((l) => house.canControl(who.personId, l.id)) });

    case "POST /chat": {
      if (typeof body.message !== "string") throw new HttpError(422, "message fehlt");
      const ctx = { ...who, channel: "chat", images: [], room: typeof body.room === "string" ? body.room.slice(0, 60) : null };
      try {
        const reply = await ai.chat(body.message, body.history, ctx);
        return json(res, { reply, fromMemory: !!ctx.fromMemory, images: ctx.images.map((i) => ({ entity: i.entity, type: i.type, data: i.data })) });
      } catch (e) { log("[CHAT] Fehler: " + e.message); throw new HttpError(500, e.message); }
    }

    case "POST /lock/action": {
      const id = String(body.entity_id || ""), service = String(body.service || "");
      if (!["lock", "unlock", "open"].includes(service)) throw new HttpError(400, "Erlaubt: lock, unlock oder open");
      if (body.face_id_verified !== true) throw new HttpError(403, "Face ID erforderlich");
      if (!id.startsWith("lock.")) throw new HttpError(400, "Kein Schloss");
      try { house.checkControl(who.personId, id, service, { faceId: true }); } catch (e) { throw new HttpError(403, e.message); }
      await ha.callService("lock", service, { entity_id: id });
      log(`[SCHLOSS] ${id} → ${service}${who.personName ? " (" + who.personName + ")" : ""}`);
      return json(res, { ok: true, entity_id: id, service });
    }

    // Eigenes Konto auf diesem Gerät: wer bin ich, abmelden, eigenes Passwort ändern
    case "GET /konto": return json(res, require("./konto").view(who, { ingress: isIngress(req), eigen: !!sessionOf(req) }));
    case "POST /konto/abmelden": return json(res, require("./konto").abmelden(who, tokenOf(req, url)));
    case "POST /konto/anmelden": case "POST /konto/passwort": {
      try { return json(res, require("./konto")[key.endsWith("passwort") ? "passwort" : "anmelden"](who, body, tokenOf(req, url))); }
      catch (e) { if (e.falsch) noteFailed(req, key.endsWith("passwort") ? "Passwort ändern" : "Anmeldung am Tablet", e.falsch); throw new HttpError(e.status || 400, e.message); }
    }

    case "GET /tablet/config": {
      const c = await require("./tablets").config(who);
      if (!c) throw new HttpError(404, "Dieses Gerät ist nicht als Tablet angemeldet");
      return json(res, c);
    }
    case "POST /tablet/unlock": {
      try { require("./tablets").unlock(who.phoneId, String(body.pin || "")); return json(res, { ok: true }); }
      catch (e) { throw new HttpError(e.status || 403, e.message); }
    }
    case "POST /tablet/status": {
      if (!require("./tablets").settingsOf(who.phoneId)) throw new HttpError(404, "Dieses Gerät ist nicht als Tablet angemeldet");
      return json(res, { ok: true, status: require("./tablets").status(who.phoneId, body) });
    }
    case "POST /tablet/assist": {
      if (typeof body.text !== "string" || !body.text.trim()) throw new HttpError(422, "text fehlt");
      try { return json(res, await require("./tablets").assist(who, body.text, body.history)); }
      catch (e) { log("[TABLET] Fehler: " + e.message); throw new HttpError(500, e.message); }
    }
    case "POST /voip/register": {
      const s = sessionOf(req);
      const p = phones.register(s ? { ...body, phone_id: s.phoneId, person_id: s.personId, kind: undefined } : body);
      log(`[HANDY] „${p.name}“ angemeldet (${p.relay ? "Relay" : p.voipToken ? "eigener Schlüssel" : p.fcmToken ? "Android" : "ohne Anruf"})`);
      const adr = require("./adressen"); if (!isIngress(req)) adr.merke(req.headers.host);
      return json(res, { ok: true, count: phones.list().length, mode: p.relay ? "relay" : "own_key", phone_id: p.id, remote: adr.fuerApp() });
    }

    case "POST /event": {
      const kind = String(body.kind || "");
      if (kind === "away_check" && events.rules().presenceMode !== "ha") return json(res, { ok: true, skipped: "presence_by_server" });
      return json(res, await events.handle(kind, String(body.details || "")));
    }

    case "GET /ui-settings": return json(res, readJSON("ui_settings.json", { theme_mode: "two_tone" }));
    case "POST /ui-settings": {
      const cur = { ...readJSON("ui_settings.json", {}), ...body };
      writeJSON("ui_settings.json", cur);
      return json(res, { ok: true, settings: cur });
    }

    case "GET /persons": {
      const list = [...(await ha.persons().catch(() => events.presence.persons)), ...house.localPersons()];
      return json(res, { persons: list.map((p) => ({ id: p.id, name: p.name, home: p.home })) });
    }

    case "POST /voip/test": {
      const phone = who.phoneId ? phones.get(who.phoneId) : null;
      const kind = body.kind === "on_request" ? "on_request" : "test_call";
      const r = await phones.call(kind, kind === "on_request" ? "Du wolltest sprechen" : "Testanruf", phone ? [phone] : null);
      log(`[TESTANRUF] ${r.sent ? "raus" : r.reason}`);
      return json(res, r);
    }

    case "GET /status": return json(res, { ...(await tools.houseStatus(who.personId)), person: who.personName });
    case "GET /devices": return json(res, { devices: await devicesFor(who.personId) });
    case "POST /control": {
      const id = String(body.entity_id || ""), service = String(body.service || "");
      try { house.checkControl(who.personId, id, service); } catch (e) { throw new HttpError(403, e.message); }
      await require("./homeview").control(who.personId, body);
      log(`[APP] ${id} → ${service}${who.personName ? " (" + who.personName + ")" : ""}`);
      return json(res, { ok: true });
    }
    case "GET /floorplan": {
      const v = await floorplan.view(who.personId);
      return json(res, { ...v, canEdit: house.rightsOf(who.personId).role === "admin" });
    }
    case "GET /house-model": return json(res, await model.view(who.personId));
    case "POST /floorplan/place": {
      if (house.rightsOf(who.personId).role !== "admin") throw new HttpError(403, "Nur Admins dürfen den Hausplan ändern.");
      try { return json(res, floorplan.place(body)); } catch (e) { throw new HttpError(400, e.message); }
    }
    // Startbildschirm und Wand-Tablet: nur, was diese Person sehen und schalten darf
    case "GET /home": return json(res, await mitAnzeige(req, await require("./homeview").view(who.personId)));
    case "POST /view": return json(res, await setzAnzeige(req, body));
    case "GET /wx": return json(res, await wx.view());
    case "POST /climate": try { return json(res, await require("./homeview").climateFor(who.personId, body)); } catch (e) { throw new HttpError(403, e.message); }
    case "GET /music": return json(res, await require("./homeview").musicView(who.personId));
    case "POST /music": try { return json(res, await require("./homeview").musicFor(who.personId, body)); } catch (e) { throw new HttpError(403, e.message); }
    case "GET /weather": return json(res, await extras.weather());
    case "GET /lights": return json(res, await extras.lights(who.personId));
    case "POST /lights/mode": try { return json(res, await extras.setMode(who.personId, String(body.mode || ""), String(body.room || ""))); } catch (e) { throw new HttpError(403, e.message); }
    case "POST /lights/brightness": try { return json(res, await extras.setBrightness(who.personId, String(body.entity_id || ""), body.brightness)); } catch (e) { throw new HttpError(403, e.message); }
    // Kalender: Mit vollen Rechten sieht man alle eingeschalteten Kalender, sonst nur die freigegebenen
    case "GET /calendar": { const w = await reader(req); return json(res, { ...kalender.view({ from: url.searchParams.get("from"), to: url.searchParams.get("to"), who: w, ich: who.personId || null }), aufgaben: kalaufgaben.imKalender(String(url.searchParams.get("from") || ""), String(url.searchParams.get("to") || url.searchParams.get("from") || ""), w, who.personId || null), kategorien: kalmehr.kategorien(), einladungen: kalmehr.einladungen(w, who.personId || null).offen, ich: who.personId || null, personen: kalender.personen(await personsCached(), w, who.personId || null) }); }
    case "GET /calendar/handys": {   // wen und welche Handys man beim Erinnern auswählen kann
      const w = await reader(req), l = kalender.personen(await personsCached(), w, who.personId || null); if (!kalender.load().calendars.some((c) => kalender.mayEdit(c, w))) return json(res, { personen: [] });
      const g = await phones.geraete(l.map((p) => p.id)); return json(res, { personen: l.map((p) => ({ id: p.id, name: p.name, geraete: g[p.id] })) });
    }
    case "POST /calendar/event": return json(res, await kalender.saveEvent(body, await reader(req), who.personId || null));
    case "POST /calendar/event/delete": return json(res, await kalender.deleteEvent(body, await reader(req), who.personId || null));
    case "GET /calendar/termin": { const w = await reader(req), ich = who.personId || null, f = kalender.find(url.searchParams.get("id")); if (!f || !(kalender.sees(f.cal, w) || (ich && kalender.einlOf(f.cal, f.o)?.an[ich]))) throw new HttpError(404, "Diesen Termin gibt es nicht mehr. Bitte die Ansicht neu laden."); return json(res, { event: kalender.toEvent(f.cal, f.o, w) }); }
    case "GET /calendar/suche": return json(res, kalmehr.suche(Object.fromEntries(url.searchParams), await reader(req), who.personId || null));
    case "GET /calendar/einblick": return json(res, kalmehr.einblick(Object.fromEntries(url.searchParams), await reader(req), who.personId || null));
    case "POST /calendar/kategorie": return json(res, kalmehr.ordneZu(body, await reader(req)));
    case "POST /calendar/kategorien": return json(res, kalmehr.speichereKategorie(body, await reader(req)));
    case "GET /calendar/papierkorb": return json(res, kalmehr.papierkorb(await reader(req), who.personId || null));
    case "POST /calendar/papierkorb": return json(res, await kalmehr.korbAktion(body, await reader(req), who.personId || null));
    case "GET /calendar/einladungen": return json(res, kalmehr.einladungen(await reader(req), who.personId || null));
    case "POST /calendar/einladung": return json(res, await kalmehr.antworte(body, await reader(req), who.personId || null));
    case "GET /calendar/foto": return json(res, kalmehr.foto(Object.fromEntries(url.searchParams), await reader(req), who.personId || null));
    case "POST /calendar/foto": return json(res, kalmehr.fotoDazu(body, await reader(req), who.personId || null));
    case "POST /calendar/foto/loeschen": return json(res, kalmehr.fotoWeg(body, await reader(req), who.personId || null));
    case "POST /calendar/datei": return json(res, kalmehr.datei(body, await reader(req), who.personId || null));
    case "GET /calendar/aufgaben": return json(res, kalaufgaben.liste(await reader(req), who.personId || null));
    case "POST /calendar/aufgabe": return json(res, kalaufgaben.speichere(body, await reader(req), who.personId || null));
    case "POST /calendar/aufgabe/erledigt": return json(res, kalaufgaben.erledige(body, await reader(req), who.personId || null));
    case "POST /calendar/aufgabe/loeschen": return json(res, kalaufgaben.loesche(body, await reader(req), who.personId || null));
    case "POST /calendar/ack": return json(res, require("./calremind").ack(body.id, await reader(req), who.personId || null));
    case "GET /tasks": return json(res, { tasks: tasks.listFor(who.personId) });
    case "POST /tasks/cancel": return json(res, tasks.cancel(String(body.id || ""), who.personId));
    case "GET /guard": { const c = guard.load(); return json(res, { mode: c.mode, status: guard.statusText(), history: c.history.slice(0, 10) }); }
    case "POST /guard": {
      const mode = String(body.mode || "");
      if (mode === "off") {
        if (body.face_id_verified !== true && !isIngress(req)) throw new HttpError(403, "Face ID erforderlich");
        if (!house.rightsOf(who.personId).locks) throw new HttpError(403, "Keine Berechtigung");
        return json(res, guard.disarm(who.personName || "App"));
      }
      return json(res, await guard.arm(mode, who.personName || "App"));
    }
    case "POST /announce": return json(res, await tts.announce(String(body.text || ""), body.media_player || null, who.personId));
    default: throw new HttpError(404, "Not Found");
  }
}

// ---------- Einstellungsseite ----------
const PATCHABLE = new Set(Object.keys(core.DEFAULTS).concat(["apnsKeyId", "apnsTeamId", "iosBundleId", "apnsSandbox", "ttsEngine"]));
PATCHABLE.delete("ghToken");   // nur über „Öffentliche Seiten“, mit Prüfung bei GitHub

async function adminRoute(req, res, url, key) {
  const body = req.method === "POST" ? await readJSONBody(req, /^POST \/api\/admin\/(house-ai|automations|sammlung)$/.test(key) ? 8_000_000 : 1_000_000) : {};
  if (/^(GET|POST) \/api\/admin\/calendar(\/|$)/.test(key)) await needAdmin(req, "Kalender verwalten");
  switch (key) {
    // Kalender: Konten, Rechte, Erinnerungen (nur mit vollen Rechten)
    case "GET /api/admin/calendar": return json(res, await kalender.adminView(await personsCached()));
    case "POST /api/admin/calendar/account": return json(res, await kalender.saveAccount(body));
    case "POST /api/admin/calendar/calendar": return json(res, await kalender.saveCalendar(body));
    case "POST /api/admin/calendar/sync": await kalender.syncNow(body.id ? String(body.id) : null); return json(res, { ok: true, ...(await kalender.adminView(await personsCached())) });
    case "POST /api/admin/calendar/defaults": return json(res, kalender.saveDefaults(body));
    case "GET /api/admin/calendar/feiertage": return json(res, await require("./feiertage").laender());
    case "POST /api/admin/calendar/feiertage": { const F = require("./feiertage"); return json(res, await (body.weg ? F.entferne(body) : body.abbrechen ? F.abbrechen(body) : body.weiter ? F.fertig(body) : F.waehle(body))); }
    case "POST /api/admin/calendar/test-reminder": return json(res, await require("./calremind").test(body));
    case "GET /api/admin/overview": {
      const persons = [...(await ha.persons().catch(() => [])), ...house.localPersons()].map((p) => ({ ...p, avatar: require("./photos").avatar(p), hasPassword: logins.hasPassword(p.id) }));
      const platz = await platzVon(req);
      return json(res, {
        menue: require("./looks").viewOf(platz.wer, platz.geraet).menue,
        version: VERSION, appName: APP_NAME, addon: IS_ADDON, ingress: isIngress(req), backdrop: require("./backdrop").stamp(),
        ha: { configured: ha.configured(), live: ha.liveConnected() },
        settings: publicSettings(), aiProvider: ai.provider(), keyStatus: ai.keysStatus(),
        rules: events.rules(), events: events.events(), builtinLabels: events.BUILTIN_LABELS,
        phones: phones.list().map(({ relay, voipToken, fcmToken, ...p }) => ({ ...p, push: relay ? "relay" : voipToken ? "own_key" : fcmToken ? "android" : "none" })),
        persons, permissions: house.permissions(), roles: house.ROLES,
        notifyTargets: readJSON("notify_targets.json", {}), notifyServices: await phones.notifyServices(), notifyDevices: await phones.notifyDevices(),
        guard: guard.load(), tasks: tasks.load(), categories: Object.keys(house.CATEGORIES), catNames: house.CAT_NAMES,
        today: { calls: dailyCount("calls"), notifications: dailyCount("notifications"), voiceMinutes: Math.round(dailyCount("voiceSeconds") / 60) },
        presence: { awaySince: events.presence.awaySince, error: events.presence.error },
      });
    }
    case "GET /api/admin/secret": return json(res, { apiSecret: settings().apiSecret });
    case "POST /api/admin/checkKeys": return json(res, { ok: true, keyStatus: await ai.checkKeys() });
    case "GET /api/admin/sicher": return json(res, { url: await require("./adressen").sicher() });
    case "GET /api/admin/adressen": return json(res, await require("./adressen").info());
    case "POST /api/admin/adressen": {
      const A = require("./adressen"), neu = {};
      for (const [k, ziel] of [["lokal", "publicUrl"], ["remote", "remoteUrl"]]) if (k in body) { neu[ziel] = A.normal(body[k]); if (neu[ziel] === null) throw new HttpError(400, "Das ist keine gültige Adresse."); }
      if ("sicher" in body) { neu.sicherUrl = A.sichereSeite(body.sicher); if (neu.sicherUrl === null) throw new HttpError(400, "Diese Adresse muss mit https:// beginnen."); }
      if (Object.keys(neu).length) { saveSettings(neu); log("[EINSTELLUNGEN] geändert: " + Object.keys(neu).join(", ")); }
      return json(res, { ...(await A.info()), settings: publicSettings() });
    }
    case "POST /api/admin/adressen/pruefen": return json(res, await require("./adressen").pruefe(body.adresse));
    // Öffentliche Seiten (Datenschutz, Hilfe, Impressum) auf GitHub
    case "GET /api/admin/seiten": case "POST /api/admin/seiten": case "POST /api/admin/seiten/schluessel": case "POST /api/admin/seiten/vorschau": case "POST /api/admin/seiten/hoch": case "POST /api/admin/seiten/pruefen": {
      await needAdmin(req, "die öffentlichen Seiten ändern");
      const S = require("./seiten"), tu = key.split("/api/admin/seiten")[1].slice(1);
      try {
        if (tu === "vorschau") return json(res, { seiten: S.baue(S.daten()) });
        if (tu === "pruefen") return json(res, { online: await S.pruefe() });
        if (tu === "schluessel") await S.setzeSchluessel(body.schluessel); else if (tu === "hoch") await S.hoch(); else if (req.method === "POST") S.speichere(body);
      } catch (e) { throw new HttpError(422, e.message); }
      return json(res, S.info());
    }
    case "GET /api/admin/log": return json(res, { log: logLines.slice(-200) });
    case "POST /api/admin/settings": {
      const patch = {};
      for (const [k, v] of Object.entries(body)) {
        if (!PATCHABLE.has(k)) continue;
        if (core.SECRET_KEYS.includes(k) && (v === "" || v == null)) continue; // leeres Feld = unverändert
        patch[k] = core.SECRET_KEYS.includes(k) ? String(v).trim() : v;   // eingefügte Leerzeichen/Zeilenumbrüche weg
      }
      if (patch.apiSecret !== undefined && String(patch.apiSecret).length < 8) throw new HttpError(400, "App-Passwort: mindestens 8 Zeichen");
      saveSettings(patch);
      if ("haUrl" in patch || "haToken" in patch || "haUrl2" in patch) ha.reconnectLive();
      log("[EINSTELLUNGEN] geändert: " + Object.keys(patch).join(", "));
      for (const k of Object.keys(patch)) if (ai.KEY_CHECKS[k]) await ai.checkKey(k);
      return json(res, { ok: true, settings: publicSettings(), keyStatus: ai.keysStatus() });
    }
    case "POST /api/admin/clear-secret": {
      const k = String(body.key || "");
      if (!["anthropicKey", "openaiKey", "geminiKey", "haToken"].includes(k)) throw new HttpError(400, "Unbekannt");
      saveSettings({ [k]: "" });
      return json(res, { ok: true });
    }
    case "POST /api/admin/rules": return json(res, { ok: true, rules: events.saveRules(body) });
    case "POST /api/admin/events": {
      const ev = events.events();
      for (const [k, v] of Object.entries(body)) {
        if (!/^[a-z0-9_]{1,40}$/.test(k)) throw new HttpError(400, "Ereignis-Name: nur Kleinbuchstaben, Ziffern und _");
        if (v === null) delete ev[k];
        else ev[k] = { label: String(v.label ?? ev[k]?.label ?? ""), enabled: v.enabled !== false };
      }
      writeJSON("call_events.json", ev);
      return json(res, { ok: true, events: ev });
    }
    case "GET /api/admin/tablets": {
      const T = require("./tablets");
      return json(res, { tablets: T.list(), voiceBoxes: await T.voiceBoxes().catch(() => []), pinSet: !!settings().tabletPinHash });
    }
    case "POST /api/admin/tablet": {
      await needAdmin(req);
      const T = require("./tablets");
      if (body.delete) { phones.remove(String(body.id)); require("./looks").dropViews({ geraet: String(body.id) }); return json(res, { ok: true }); }
      if ("name" in body || "personId" in body) phones.update(String(body.id), { ...("name" in body ? { name: String(body.name).slice(0, 40) } : {}), ...("personId" in body ? { personId: body.personId || null } : {}) });
      return json(res, { ok: true, tablet: T.save(String(body.id), body.tablet || {}) });
    }
    case "POST /api/admin/tabletpin": {
      await needAdmin(req);
      try { require("./tablets").setPin(body.pin ? String(body.pin) : ""); } catch (e) { throw new HttpError(422, e.message); }
      return json(res, { ok: true, pinSet: !!settings().tabletPinHash });
    }
    case "POST /api/admin/tablet/opensetup": {
      await needAdmin(req);
      require("./tablets").openSetupRemote(String(body.id || ""));
      return json(res, { ok: true });
    }
    case "POST /api/admin/voicebox": {
      await require("./tablets").setVoiceBox(String(body.id || ""), String(body.value || ""));
      return json(res, { ok: true });
    }
    case "POST /api/admin/person-password": {
      await needAdmin(req, "Passwörter vergeben");
      if (![...(await ha.persons().catch(() => [])), ...house.localPersons()].some((x) => x.id === body.person)) throw new HttpError(404, "Diese Person gibt es nicht.");
      try { logins.setPassword(String(body.person), body.password == null ? null : String(body.password).trim()); } catch (e) { throw new HttpError(422, e.message); }
      return json(res, { ok: true, hasPassword: logins.hasPassword(String(body.person)) });
    }
    case "POST /api/admin/phone": {
      if (body.delete) { phones.remove(String(body.id)); logins.dropPhone(String(body.id)); require("./looks").dropViews({ geraet: String(body.id) }); return json(res, { ok: true }); }
      const fields = {};
      for (const k of ["name", "call", "notify", "personId"]) if (k in body) fields[k] = body[k];
      return json(res, { ok: true, phone: phones.update(String(body.id), fields) });
    }
    case "GET /api/admin/rights": {
      const [technical, states] = await Promise.all([ha.technicalIds().catch(() => new Set()), ha.states().catch(() => [])]), names = new Map(states.map((x) => [x.entity_id, x.attributes?.friendly_name]));
      try { return json(res, house.rightsTable({ person: url.searchParams.get("person"), group: url.searchParams.get("group") }, { technical, nameOf: (id) => names.get(id) })); } catch (e) { throw new HttpError(400, e.message); }
    }
    case "POST /api/admin/permissions": {
      const p = house.permissions();
      try {
        if (body.groups) p.groups = house.cleanGroups(body.groups);
        const gids = new Set(p.groups.map((g) => g.id));
        if (body.default && gids.has(body.default) && !p.groups.find((g) => g.id === body.default).admin) p.default = body.default;
        if (!gids.has(p.default)) p.default = p.groups.find((g) => !g.admin)?.id || p.groups[0].id;
        if (body.person) {
          const alt = p.persons[body.person] || {}, neu = body.rights || {}, r = { ...alt, ...neu };
          if (r.role !== undefined && r.role !== null && r.role !== house.OHNE.id && !gids.has(r.role)) throw new Error("Unbekannte Gruppe");
          if (neu.role === house.OHNE.id && alt.role !== house.OHNE.id) Object.assign(r, house.loesen(body.person));
          else if (alt.role === house.OHNE.id && neu.role !== undefined && neu.role !== house.OHNE.id) for (const k of ["rooms", "devices", "allow", "deny", "limits", "categories", "rules", ...house.MAY]) delete r[k];   // zurück in eine Gruppe: Es gilt wieder die Gruppe
          if (r.role === null) delete r.role;
          if (body.rights?.rules !== undefined) r.rules = house.cleanRules(body.rights.rules);
          if (body.rights?.rooms !== undefined) r.rooms = house.cleanRooms(body.rights.rooms);
          if (body.rights?.devices !== undefined) r.devices = house.cleanDevices(body.rights.devices);
          for (const k of ["categories", ...house.MAY]) if (body.rights?.[k] === null) delete r[k];   // null = wieder wie die Gruppe
          if (body.rights?.limits !== undefined) r.limits = house.cleanLimits(body.rights.limits);
          if (body.rights?.alerts !== undefined) { const a = house.cleanAlerts(body.rights.alerts); if (a) r.alerts = a; else delete r.alerts; }
          delete r.block;                                     // Sperre nur über /api/admin/block
          if (p.persons[body.person]?.block) r.block = p.persons[body.person].block;
          p.persons[body.person] = r;
        }
      } catch (e) { throw new HttpError(400, e.message); }
      house.savePermissions(p);
      return json(res, { ok: true, permissions: p });
    }
    case "POST /api/admin/block": {
      try { return json(res, { ok: true, block: house.setBlock(String(body.person || ""), body.minutes === undefined ? null : body.minutes) }); }
      catch (e) { throw new HttpError(400, e.message); }
    }
    case "GET /api/admin/music": return json(res, await require("./music").view());
    case "POST /api/admin/music": {
      const M = require("./music");
      try {
        if (body.action === "browse") return json(res, await M.browse(String(body.entity || ""), body.contentId, body.contentType));
        if (body.action === "abgleich") { const A = require("./musikabgleich"); if (body.los) await A.jetzt("alles"); else if ("takt" in body || "quelle" in body) A.setze(body); return json(res, await A.view()); }
        if (body.action === "library") return json(res, { items: await M.library(body) });
        if (body.action === "search") return json(res, await M.searchAll(String(body.q || ""), body.person || null));
        if (body.action === "playUri") return json(res, { ok: true, ...(await M.playOn(body)) });
        if (body.action === "services") return json(res, { services: await M.services() });
        if (body.action === "profile") return json(res, { profile: M.saveProfile(body.profile || {}), profiles: M.profiles() });
        if (body.action === "photo") return json(res, { profiles: M.savePhoto(String(body.id || ""), body.data ?? null) });
        // Klang: Qualität (alle Sonos-Boxen, nur Admin) und Klangfarbe der gewählten Box
        if (body.action === "sound") return json(res, await require("./sound").view(String(body.entity || "")));
        if (body.action === "volCal") return json(res, M.setCalibration(body));
        if (body.action === "soundSet") return json(res, await require("./sound").setControl(String(body.entity || ""), String(body.kind || ""), body.value, !!body.all));
        if (body.action === "quality") { await needAdmin(req, "die Musik-Qualität für alle Boxen ändern"); return json(res, await require("./sound").setQuality(String(body.value || ""))); }
        if (body.action === "maToken") {
          await needAdmin(req, "den Music-Assistant-Schlüssel eintragen");
          const t = String(body.token || "").trim(); if (t.length < 20) throw new Error("Das sieht nicht wie ein Schlüssel aus – bitte den ganzen Text kopieren.");
          core.saveSettings({ maToken: t }); return json(res, { quality: await require("./sound").quality() });
        }
        // Musik-Konten in Music Assistant (nur Admin)
        if (String(body.action || "").startsWith("acc")) {
          await needAdmin(req, "Musik-Konten verwalten");
          const A = require("./maaccounts"), fn = { accView: A.view, accCreate: A.create, accUpdate: A.update, accRemove: A.remove,
            accSpotify: A.spotifyStart, accSpotifyCheck: A.spotifyCheck, accSpotifySubmit: A.spotifySubmit, accSpotifyCancel: A.spotifyCancel, accShare: A.spotifyAccess, accToken: A.makeToken }[body.action];
          if (!fn) throw new Error("Unbekannte Aktion");
          return json(res, await fn(body));
        }
        if (body.action === "profileDelete") { M.removeProfile(String(body.id || "")); return json(res, { profiles: M.profiles() }); }
        await M.control(body);
      } catch (e) { throw new HttpError(400, e.message); }
      return json(res, { ok: true });
    }
    case "GET /api/admin/lockouts": return json(res, { list: lockList(), mine: ipOf(req) });
    case "POST /api/admin/unlock": {
      const ip = String(body.ip || "");
      if (ip === "all") failed.clear(); else failed.delete(ip);
      house.logAccess(null, "unblock", ip === "all" ? "alle Sperren aufgehoben" : ip + " entsperrt");
      return json(res, { ok: true, list: lockList() });
    }
    case "GET /api/admin/models": return json(res, require("./models").view());
    case "POST /api/admin/models": return json(res, await require("./models").refresh(String(body.provider || "all")));
    case "POST /api/admin/localmodels": {
      try { return json(res, { list: await require("./models").local(body.url, body.key) }); }
      catch (e) { throw new HttpError(502, e.message); }
    }
    case "POST /api/admin/voicetest": {
      if (!settings().geminiKey) throw new HttpError(400, "Zum Anhören braucht es den Gemini-Schlüssel.");
      const text = String(body.text || "").trim().slice(0, 400) || "Hallo, ich bin Home Control.";
      const voice = /^[A-Za-z]{2,20}$/.test(body.voice || "") ? body.voice : undefined;
      try { return json(res, { audio: (await tts.speech(text, voice)).toString("base64") }); }
      catch (e) { throw new HttpError(502, "Stimme: " + e.message); }
    }
    case "GET /api/admin/haai": { const a = require("./autoai"); return json(res, { list: await a.haTasks(), use: await a.haEntity() }); }
    case "GET /api/admin/automations": return json(res, { list: require("./automations").list() });
    case "POST /api/admin/automations": {
      const A = require("./automations");
      try {
        if (body.action === "save") return json(res, { ok: true, item: A.upsert(body.item), list: A.list() });
        if (body.action === "delete") { A.remove(String(body.id || "")); return json(res, { ok: true, list: A.list() }); }
        if (body.action === "run") return json(res, { ...(await A.run(String(body.id || ""), "Weboberfläche")), list: A.list() });
        if (body.action === "ai") { try { return json(res, await require("./autoai").draft(body)); } catch (e) { throw new HttpError(502, e.message); } }
      } catch (e) { throw new HttpError(400, e.message); }
      throw new HttpError(400, "Unbekannte Aktion");
    }
    case "GET /api/admin/speicher": await needAdmin(req, "Speicher ansehen"); return json(res, await require("./speicher").uebersicht());
    case "POST /api/admin/speicher": await needAdmin(req, "Speicher aufräumen"); return json(res, await require("./speicher").loesche(body, (await whoIs(req, {})).personName || ""));
    case "GET /api/admin/brain": return json(res, require("./brain").view());
    case "POST /api/admin/brain": return json(res, require("./brain").update(body));
    case "GET /api/admin/access": return json(res, { log: house.accessLog().slice(0, 150) });
    case "POST /api/admin/person-add": {
      try { const p = house.addLocalPerson(body.name); personCache.at = 0; return json(res, { ok: true, person: p }); } catch (e) { throw new HttpError(400, e.message); }
    }
    case "POST /api/admin/person-remove": {
      if (!String(body.id || "").startsWith("hv.")) throw new HttpError(400, "Nur eigene Benutzer können hier gelöscht werden.");
      house.removeLocalPerson(String(body.id)); logins.dropPerson(String(body.id)); require("./looks").dropViews({ person: String(body.id) }); personCache.at = 0;
      return json(res, { ok: true });
    }
    case "GET /api/admin/floorplan": return json(res, { ...(await floorplan.view(null, { all: true })), canEdit: true });
    case "POST /api/admin/floorplan": {
      try {
        if (body.action === "add-room") return json(res, { ok: true, room: floorplan.addRoom(body.name) });
        if (body.action === "remove-room") { floorplan.removeRoom(String(body.id || "")); return json(res, { ok: true }); }
        if (body.action === "reset") { floorplan.reset(); return json(res, { ok: true }); }
        if (body.action === "clear-bg") { floorplan.setBackground(null); return json(res, { ok: true }); }
        return json(res, floorplan.place(body));
      } catch (e) { throw new HttpError(400, e.message); }
    }
    case "GET /api/admin/house-model": return json(res, { ...(await model.view(null, { all: true })), canEdit: true });
    // Bauplan, Raumfotos oder Hausfoto von der KI erkennen lassen (nur auf Knopfdruck, die Bilder werden nicht gespeichert)
    case "GET /api/admin/house-ai": return json(res, require("./hausai").bereit());
    case "POST /api/admin/house-ai": try { return json(res, await require("./hausai").erkenne(body)); } catch (e) { throw new HttpError(502, e.message); }
    case "POST /api/admin/house-model": {
      try {
        const id = String(body.id || "");
        switch (body.action) {
          case "import": return json(res, { ok: true, model: model.replace(body.model) });
          case "plan": model.setPlan(body); break;
          case "previous": model.restorePrevious(); break;
          case "reset": model.reset(); break;
          case "rename": model.rename(id, body.name); break;
          case "set-areas": model.setAreas(id, body.haAreas || []); break;
          case "visible": model.setVisible(id, body.visible); break;
          case "floor": model.setFloor(id, body.floor || null); break;
          case "assign": model.assign(body.entity_id, body.room || null); break;
          case "place": return json(res, { ok: true, placement: model.place(body.entity_id, body) });
          case "unplace": model.unplace(body.entity_id); break;
          case "furniture": return json(res, { ok: true, item: model.moveFurniture(body.key, body.reset ? null : body) });
          case "furniture-reset": model.resetFurniture(); break;
          case "furniture-all": return json(res, { ok: true, furniture: model.setAllFurniture(body.furniture) });
          case "room-furniture": return json(res, { ok: true, furniture: model.setRoomFurniture(body.room, body.pieces) });
          // Gespeicherte Einrichtungs-Stände pro Raum (room_saves.json, höchstens 15 pro Raum)
          case "room-saves": {
            const all = readJSON("room_saves.json", {}), room = String(body.room || "");
            if (!/^[a-z0-9_-]{1,40}$/.test(room)) throw new HttpError(400, "Ungültiger Raum");
            let list = all[room] || [];
            if (body.op === "add") {
              const name = String(body.name || "").replace(/[<>\u0000-\u001f]/g, "").trim().slice(0, 40) || new Date().toLocaleString("de-DE");
              list = [{ id: "v" + Date.now().toString(36), name, at: Date.now(), pieces: model.cleanRoomPieces(room, body.pieces) }, ...list].slice(0, 15);
            } else if (body.op === "delete") list = list.filter((x) => x.id !== body.id);
            if (body.op) { all[room] = list; writeJSON("room_saves.json", all); }
            return json(res, { ok: true, saves: list });
          }
          case "items": return json(res, { ok: true, items: model.setItems(body.reset ? null : body.items) });
          case "photo": return json(res, { ok: true, id: model.addHousePhoto(body.data) });
          case "house": return json(res, { ok: true, ...model.setHouse(body) });
          case "lock": return json(res, { ok: true, locked: model.setLocked(body.locked === true) });
          case "fences": return json(res, { ok: true, fences: model.setFences(body.reset ? null : body.fences) });
          case "merge": return json(res, { ok: true, room: model.merge(body.ids, body.name) });
          default: throw new Error("Unbekannte Aktion");
        }
        return json(res, { ok: true });
      } catch (e) { throw new HttpError(400, e.message); }
    }
    case "POST /api/admin/control": {
      const who = await actor(req);
      try { await require("./homeview").control(who, body, { admin: who === house.ADMIN }); } catch (e) { throw new HttpError(403, e.message); }
      return json(res, { ok: true });
    }
    case "GET /api/admin/home": return json(res, await mitAnzeige(req, await require("./homeview").view(null, { all: true })));
    case "POST /api/admin/view": return json(res, await setzAnzeige(req, body));
    case "GET /api/admin/looks": { const L = require("./looks"), v = await mitAnzeige(req, await require("./homeview").view(null, { all: true })); const da = new Map(v.rooms.map((r) => [r.name, r])), alle = await ha.areas().catch(() => []);
      return json(res, { farben: { shutter: v.shutter, frame: v.frame, glass: v.glass }, rooms: L.arrange([...new Set([...v.rooms.map((r) => r.name), ...alle.map((a) => a.name)])].map((name) => da.get(name) || { name, empty: true, devices: 0 }).map((r) => ({ name: r.name, empty: !v.devices.some((d) => d.room === r.name) && !r.speaker, devices: v.devices.filter((d) => d.room === r.name).length })), { all: true }), home: L.lookOf(""), devices: v.devices.map((d) => ({ id: d.id, name: d.name, room: d.room, kind: d.kind, art: d.art || "", image: d.image, imageV: d.imageV, on: !!d.on, level: d.level, pos: d.pos, inside: d.inside, target: d.target, mode: d.mode, dim: d.dim, locked: d.locked, ok: d.ok })), guard: L.load().guard, sammlung: require("./sammlung").liste(), start: v.start, menue: v.menue, anzeige: v.anzeige, motion: L.load().motion }); }
    // Rollladen einstellen: Laufzeit und Mitte (rollo.js). „fahr“ bewegt ihn beim Einstellen
    case "GET /api/admin/rollo": try { return json(res, await require("./rollo").ansicht(url.searchParams.get("id"))); } catch (e) { throw new HttpError(400, e.message); }
    case "POST /api/admin/rollo": {
      await needAdmin(req, "Rollläden einstellen"); const R = require("./rollo");
      try { return json(res, body.fahr ? await R.fahre(body.id, body.fahr) : { ok: true, werte: R.setze(body.id, body) }); } catch (e) { throw new HttpError(400, e.message); }
    }
    case "POST /api/admin/looks": {
      await needAdmin(req, "Räume und Bilder ändern"); const L = require("./looks");
      try {
        if (body.action === "room") L.setRoom(body.name, body); else if (body.action === "order") L.setOrder(body.rooms); else if (body.action === "device") L.setDevice(body.id, body.art);
        else if (body.action === "icon") L.setIcon(body.id, body.icon); else if (body.action === "guard") L.setGuard(body.id); else if (body.action === "hausfarbe") L.setHausfarbe(body);  else if (body.action === "motion") L.setMotion(body.id, body.value); else if (body.action === "tone") return json(res, { ok: true, tone: L.setTone(body.tone).tone }); else if (body.action === "create") return json(res, { ok: true, ...(await L.createRoom(body.name)) }); else throw new Error("Unbekannte Aktion");
        return json(res, { ok: true });
      } catch (e) { throw new HttpError(400, e.message); }
    }
    // Bildersammlung (sammlung.js) und Produktsuche (produkte.js, fragt erst auf Klick im Internet nach)
    case "POST /api/admin/sammlung": {
      await needAdmin(req, "Bilder ändern"); const M = require("./sammlung");
      try { return json(res, body.action === "loeschen" ? { ok: true, frei: M.loeschen(String(body.id)) } : { ok: true, bild: M.speichern(body) }); } catch (e) { throw new HttpError(400, e.message); }
    }
    case "GET /api/admin/produkte": {
      await needAdmin(req, "nach Bildern suchen"); const P = require("./produkte"), q = String(url.searchParams.get("q") || "").trim().slice(0, 1900);
      if (url.searchParams.has("fuer")) return json(res, { vorschlag: await P.vorschlag(url.searchParams.get("fuer")) });
      try { return json(res, /^https?:\/\//i.test(q) ? await P.link(q) : await P.suche(q)); } catch (e) { throw new HttpError(400, e.message); }
    }
    case "GET /api/admin/produktbild": {
      await needAdmin(req, "nach Bildern suchen");
      try { const b = await require("./produkte").bild(url.searchParams.get("b")); return send(res, 200, b.data, b.type, { "cache-control": "private, max-age=86400", "x-content-type-options": "nosniff" }); } catch { return send(res, 404, "Kein Bild", "text/plain"); }
    }
    case "POST /api/admin/backdrop": {
      await needAdmin(req, "Das Hintergrundbild ändern");
      try { return json(res, { ok: true, stamp: require("./backdrop").save(body.data ?? null) }); } catch (e) { throw new HttpError(400, e.message); }
    }
    case "GET /api/admin/climate": return json(res, { devices: await climate.list() });
    case "POST /api/admin/climate": {
      try { await climate.control(String(body.entity_id || ""), String(body.action || ""), body.value); }
      catch (e) { throw new HttpError(400, e.message); }
      return json(res, { ok: true });
    }
    case "POST /api/admin/notify-target": {
      const t = readJSON("notify_targets.json", {});
      const list = Array.isArray(body.services) ? body.services : body.service ? [body.service] : [];
      const ok = list.map(String).filter((x) => /^notify\.[a-z0-9_]+$/.test(x));
      if (ok.length) t[body.person] = ok; else delete t[body.person];
      writeJSON("notify_targets.json", t);
      return json(res, { ok: true, targets: t });
    }
    case "POST /api/admin/notify-name": {
      const n = readJSON("notify_names.json", {});
      const id = String(body.id || ""), name = String(body.name || "").trim().slice(0, 40);
      if (!/^notify\.[a-z0-9_]+$/.test(id)) throw new HttpError(400, "Unbekannte Adresse");
      if (name) n[id] = name; else delete n[id];
      writeJSON("notify_names.json", n);
      return json(res, { ok: true });
    }
    case "POST /api/admin/test-notify": {
      if (body.service) {                              // ein einzelnes Gerät testen (zum Auseinanderhalten)
        const id = String(body.service); if (!/^notify\.[a-z0-9_]+$/.test(id)) throw new HttpError(400, "Unbekannte Adresse");
        const [domain, service] = id.split(".");
        try { await ha.callService(domain, service, { title: APP_NAME, message: "Test für dieses Gerät: " + String(body.label || id).slice(0, 60) }); return json(res, { sent: true }); }
        catch (e) { return json(res, { sent: false, reason: e.message }); }
      }
      return json(res, await phones.notify(body.person ? [body.person] : null, APP_NAME, "Testmitteilung – so sehen Mitteilungen aus.",
        { actions: [{ action: "HC_TEST", title: "Okay" }] }));
    }
    case "POST /api/admin/test-call": {
      const p = body.phone ? phones.get(body.phone) : null;
      return json(res, await phones.call("test_call", "Testanruf", p ? [p] : null));
    }
    // Sprachbefehl aus dem Browser (z. B. Wandtablet): Aufnahme → Text → KI → Antwort (+ Stimme)
    case "POST /api/admin/voice-command": {
      const who = await whoIs(req, {});
      let heard = typeof body.text === "string" ? body.text.trim().slice(0, 500) : "";
      if (!heard && typeof body.audio === "string") {
        const buf = Buffer.from(body.audio, "base64");
        if (buf.length < 800) throw new HttpError(422, "Aufnahme zu kurz");
        try { heard = await ai.transcribe(buf, body.type); } catch (e) { throw new HttpError(502, e.message); }
      }
      if (!heard) return json(res, { heard: "", reply: "Ich habe leider nichts verstanden." });
      const ctx = { ...who, channel: "chat", images: [] };
      let reply;
      try { reply = await ai.chat(heard, body.history, ctx); } catch (e) { throw new HttpError(502, "KI-Fehler: " + e.message); }
      log(`[SPRACHE] Browser${who.personName ? " (" + who.personName + ")" : ""}: „${heard.slice(0, 80)}“`);
      let audio = null;
      if (body.speak && settings().geminiKey) { try { audio = (await tts.speech(reply)).toString("base64"); } catch (e) { log("[SPRACHE] Stimme: " + e.message); } }
      return json(res, { heard, reply, fromMemory: !!ctx.fromMemory, audio });
    }
    case "POST /api/admin/announce": return json(res, await tts.announce(String(body.text || ""), body.media_player || null, await actor(req)));
    case "POST /api/admin/guard": {
      const c = guard.load();
      for (const k of ["sensors", "always", "cameras", "siren", "autoArmAway", "autoDisarmHome", "call", "notify", "simulate", "simulateFrom", "simulateTo"]) if (k in body) c[k] = body[k];
      guard.save(c);
      if ("historyDays" in body) { await needAdmin(req, "Den Alarm-Verlauf ändern"); guard.setHistoryDays(body.historyDays); return json(res, { ok: true, guard: guard.load() }); }
      if (body.clearHistory) { await needAdmin(req, "Den Alarm-Verlauf löschen"); guard.clearHistory(typeof body.clearHistory === "string" ? body.clearHistory : null, "Einstellungsseite"); return json(res, { ok: true, guard: guard.load() }); }
      if (body.mode === "off") guard.disarm("Einstellungsseite");
      else if (["away", "night", "vacation"].includes(body.mode)) await guard.arm(body.mode, "Einstellungsseite");
      return json(res, { ok: true, guard: guard.load() });
    }
    case "GET /api/admin/weather": return json(res, await extras.weather());
    case "GET /api/admin/lights": return json(res, await extras.lights(await actor(req)));
    case "POST /api/admin/scene": {
      try {
        if (body.action === "list") return json(res, { scenes: extras.roomScenes(body.room) });
        if (body.action === "save") return json(res, { scenes: extras.saveRoomScene(body.room, body.scene) });
        if (body.action === "delete") return json(res, { scenes: extras.deleteRoomScene(body.room, String(body.id || "")) });
        if (body.action === "run") return json(res, await extras.runRoomScene(await actor(req), body.room, String(body.id || "")));
        return json(res, await extras.roomScene(await actor(req), String(body.scene || ""), body.entities));
      } catch (e) { throw new HttpError(400, e.message); }
    }
    // Wer bin ich? (Name + Bild der HA-Person für die linke Leiste der Raumansicht)
    case "GET /api/admin/me": {
      const who = await whoIs(req);
      const p = who.personId ? (await personsCached()).find((x) => x.id === who.personId) : null;
      return json(res, { name: who.personName || p?.name || null, picture: p ? require("./photos").avatar(p) : null, ingress: isIngress(req) });
    }
    case "GET /api/admin/me/picture": {
      const who = await whoIs(req);
      const p = who.personId ? (await personsCached()).find((x) => x.id === who.personId) : null;
      if (!p?.picture || !/^\/api\/image\/serve\/[a-z0-9]+\/[0-9x]+$/i.test(p.picture)) throw new HttpError(404, "Kein Bild");
      const r = await ha.request(p.picture.slice(4), { raw: true, timeout: 8000 });
      res.writeHead(200, { "content-type": r.headers.get("content-type") || "image/jpeg", "cache-control": "private, max-age=3600" });
      return res.end(Buffer.from(await r.arrayBuffer()));
    }
    // Foto einer Person setzen oder entfernen: Admin für alle, jeder für sich selbst
    case "POST /api/admin/person/photo": {
      const id = String(body.id || ""), who = await whoIs(req);
      if (who.personId !== id) await needAdmin(req, "Fotos anderer Personen ändern");
      try { return json(res, { ok: true, avatar: require("./photos").save(id, body.data ?? null) ? "api/admin/person/picture?id=" + encodeURIComponent(id) + "&v=" + require("./photos").stamp(id) : null }); }
      catch (e) { throw new HttpError(400, e.message); }
    }
    // Cover aus Music Assistant (eigene Bilder, die nicht im Internet liegen)
    case "GET /api/admin/music/img": {
      const im = await require("./music").maImg(String(url.searchParams.get("id") || ""));
      if (!im) throw new HttpError(404, "Kein Bild");
      res.writeHead(200, { "content-type": /^image\//.test(im.type) ? im.type : "image/jpeg", "cache-control": "private, max-age=86400" });
      return res.end(im.buf);
    }
    // Eigenes Foto einer Person (in Home Control aufgenommen)
    case "GET /api/admin/music/photo": {
      const buf = require("./music").readPhoto(String(url.searchParams.get("id") || ""));
      if (!buf) throw new HttpError(404, "Kein Foto");
      res.writeHead(200, { "content-type": "image/jpeg", "cache-control": "private, max-age=86400" });
      return res.end(buf);
    }
    // Foto einer Person aus Home Assistant (für „Wer hört?“ auf der Musikseite)
    case "GET /api/admin/person/picture": {
      const id = String(url.searchParams.get("id") || "");
      const own = require("./photos").read(id);    // eigenes Foto aus Home Control geht vor
      if (own) { res.writeHead(200, { "content-type": "image/jpeg", "cache-control": "private, max-age=86400" }); return res.end(own); }
      const p = (await personsCached()).find((x) => x.id === id);
      if (!p?.picture || !/^\/api\/image\/serve\/[a-z0-9]+\/[0-9x]+$/i.test(p.picture)) throw new HttpError(404, "Kein Bild");
      const r = await ha.request(p.picture.slice(4), { raw: true, timeout: 8000 });
      res.writeHead(200, { "content-type": r.headers.get("content-type") || "image/jpeg", "cache-control": "private, max-age=3600" });
      return res.end(Buffer.from(await r.arrayBuffer()));
    }
    case "GET /api/admin/wx": return json(res, await wx.view());
    case "POST /api/admin/wx": {
      try {
        if (body.action === "search") return json(res, { results: await wx.search(String(body.q || "")) });
        if (body.action === "add") return json(res, { places: wx.addPlace(body) });
        if (body.action === "remove") return json(res, { places: wx.removePlace(String(body.id || "")) });
        if (body.action === "order") return json(res, { places: wx.orderPlaces(body.ids) });
        if (body.action === "every") { await needAdmin(req, "Den Wetter-Takt ändern"); const m = Math.round(Number(body.minutes)); if (!(m >= 1 && m <= 1440)) throw new Error("Bitte 1 bis 1440 Minuten"); saveSettings({ weatherMinutes: m }); return json(res, { every: wx.every() }); }
        if (body.action === "hours") { await needAdmin(req, "Die Wetterseite ändern"); if (!["tag", "oben"].includes(body.where)) throw new Error("Unbekannte Auswahl"); saveSettings({ weatherHours: body.where }); return json(res, { hours: body.where }); }
        throw new Error("Unbekannte Aktion");
      } catch (e) { throw new HttpError(400, e.message); }
    }
    case "POST /api/admin/lights": {
      if (body.mode) return json(res, await extras.setMode(await actor(req), String(body.mode), String(body.room || "")));
      return json(res, await extras.setBrightness(await actor(req), String(body.entity_id || ""), body.brightness));
    }
    case "POST /api/admin/task-cancel": return json(res, tasks.cancel(String(body.id || ""), null));
    case "GET /api/admin/climate-makers": return json(res, await require("./klimahersteller").view(url.searchParams.get("q")));
    case "POST /api/admin/climate-makers": { const K = require("./klimahersteller"); if (body.action === "add") K.dazu(body); else if (body.action === "remove") K.weg(body.name); else throw new HttpError(400, "Unbekannte Aktion"); return json(res, await K.view("")); }
    case "GET /api/admin/entities": {
      const [states, areas] = await Promise.all([ha.states(), ha.areas().catch(() => [])]);
      const areaOf = new Map();
      for (const a of areas) for (const id of a.entities) areaOf.set(id, a.name);
      const inMap = new Map(house.all().map((e) => [e.id, e]));
      const technical = await ha.technicalIds(), L = require("./looks").load();
      const list = states.filter((s) => !/^(sun|zone|person|device_tracker|update|automation|conversation|tts|stt|event|weather|todo|calendar|image|ai_task|wake_word|assist_satellite|tag)\./.test(s.entity_id))
        .map((s) => ({ id: s.entity_id, name: s.attributes.friendly_name || s.entity_id, state: s.state, area: areaOf.get(s.entity_id) || "",
          deviceClass: s.attributes.device_class || null, technical: technical.has(s.entity_id), picture: s.attributes.entity_picture || null, inMap: inMap.has(s.entity_id), map: inMap.get(s.entity_id) || null, icon: L.icons[s.entity_id] || "", art: L.devices[s.entity_id] || "" }));
      return json(res, { entities: list, areas: areas.map((a) => a.name) });
    }
    case "POST /api/admin/housemap": {
      const id = String(body.id || "");
      if (!/^[a-z_]+\.[a-z0-9_]+$/.test(id)) throw new HttpError(400, "Ungültige entity_id");
      if (body.include === false) { house.removeEntity(id); return json(res, { ok: true }); }
      const fields = {};
      for (const k of ["name", "area", "note", "icon", "image"]) if (k in body) fields[k] = body[k] == null ? null : String(body[k]).slice(0, 200);
      return json(res, { ok: true, entity: house.setEntity(id, fields) });
    }
    case "POST /api/admin/housemap/bulk": {
      for (const it of Array.isArray(body.items) ? body.items : []) {
        if (/^[a-z_]+\.[a-z0-9_]+$/.test(it.id)) it.include === false ? house.removeEntity(it.id) : house.setEntity(it.id, { name: it.name, area: it.area });
      }
      return json(res, { ok: true });
    }
    default: throw new HttpError(404, "Not Found");
  }
}

// ---------- Statische Dateien ----------
function serveStatic(res, file, req, cache = "no-cache") {
  const p = path.join(WEB_DIR, file);
  if (!p.startsWith(WEB_DIR) || !fs.existsSync(p) || fs.statSync(p).isDirectory()) return send(res, 404, "Not Found", "text/plain");
  let data = fs.readFileSync(p);
  if (file === "index.html") data = Buffer.from(data.toString("utf8").replaceAll("__APP_NAME__", APP_NAME).replaceAll("__VERSION__", VERSION));
  send(res, 200, data, MIME[path.extname(p)] || "application/octet-stream", { "cache-control": cache });
}

const APP_KEYS = new Set(["GET /backdrop", "GET /sammlungbild", "GET /housephoto", "GET /tablet/config", "POST /tablet/assist", "POST /tablet/unlock", "POST /tablet/status", "GET /locks", "POST /chat", "POST /lock/action", "POST /voip/register", "POST /event", "GET /ui-settings",
  "POST /ui-settings", "GET /persons", "POST /voip/test", "GET /status", "GET /devices", "POST /control", "GET /tasks", "POST /tasks/cancel",
  "GET /home", "POST /view", "GET /wx", "POST /climate", "GET /music", "POST /music", "GET /guard", "POST /guard", "POST /announce", "GET /floorplan", "POST /floorplan/place", "GET /house-model", "GET /weather", "GET /lights", "POST /lights/mode",
  "POST /lights/brightness", "GET /calendar", "GET /calendar/handys", "POST /calendar/event", "POST /calendar/event/delete", "POST /calendar/ack", "GET /calendar/termin", "GET /calendar/suche", "GET /calendar/einblick", "POST /calendar/kategorie", "POST /calendar/kategorien", "GET /calendar/papierkorb", "POST /calendar/papierkorb",
  "GET /calendar/einladungen", "POST /calendar/einladung", "GET /calendar/foto", "POST /calendar/foto", "POST /calendar/foto/loeschen", "POST /calendar/datei", "GET /calendar/aufgaben", "POST /calendar/aufgabe", "POST /calendar/aufgabe/erledigt", "POST /calendar/aufgabe/loeschen", "GET /konto", "POST /konto/abmelden", "POST /konto/anmelden", "POST /konto/passwort"]);
// Ein abgemeldetes Wand-Tablet bekommt nur noch das, was es für die Anmeldung braucht
const ABGEMELDET_OK = new Set(["GET /konto", "POST /konto/anmelden", "GET /tablet/config", "POST /tablet/status", "POST /tablet/unlock"]);

async function handle(req, res) {
  const url = new URL(req.url, "http://x");
  const p = url.pathname.replace(/\/+$/, "") || "/";
  const key = `${req.method} ${p}`;
  if (req.headers.host && !isIngress(req)) tts.rememberHost(req.headers.host);

  // Kalender für iPhone, Mac und Android (CalDAV): eigene Anmeldung mit Name und Passwort der Person
  if (kalenderDav.wants(req.method, url.pathname)) return kalenderDav.handle(req, res, url.pathname, { persons: personsCached, unsure: personsUnsure, lockedOut, noteFailed, readBody, ingress: isIngress(req) || !!req.headers["x-ingress-path"], ownNet: fromHome(req) });

  if (key === "GET /health") { res.setHeader("access-control-allow-origin", "*"); return json(res, { ok: true, app: APP_NAME, version: VERSION, engine: "node", tasks: tasks.load().length, ha: ha.liveConnected() }); }   // auch andere Seiten dürfen fragen (Adressen prüfen)
  if (req.method === "GET" && p.startsWith("/tts/")) {
    const f = tts.file(p.slice(5));
    return f ? send(res, 200, fs.readFileSync(f), "audio/wav") : send(res, 404, "Not Found", "text/plain");
  }
  if (req.method === "GET" && p.startsWith("/images/")) {
    const f = house.imagePath(p.slice(8));
    return f ? send(res, 200, fs.readFileSync(f), MIME[path.extname(f)] || "application/octet-stream", { "cache-control": "max-age=300" })
      : send(res, 404, "Not Found", "text/plain");
  }
  if (req.method === "GET" && (p === "/" || p === "/admin")) return serveStatic(res, "index.html", req);
  if (req.method === "GET" && p === "/klima") return serveStatic(res, "klima.html", req);
  if (req.method === "GET" && p === "/tablet") return serveStatic(res, "tablet.html", req);
  // three.js (3D-Hausplan): versionierter Ordner, darf lange im Browser bleiben.
  if (req.method === "GET" && /^\/vendor\/three-[0-9.]+\/(three\.module|three\.core|OrbitControls|GLTFLoader|BufferGeometryUtils|SkeletonUtils|RoundedBoxGeometry|RoomEnvironment)\.js$/.test(p)) return serveStatic(res, p.slice(1), req, "max-age=31536000, immutable");
  // Raumansicht: Pflanzen-Modelle und Oberflächen (Poly Haven, CC0)
  if (req.method === "GET" && /^\/assets3d\/([a-z0-9_]+\/)?(textures\/)?[a-z0-9_]+\.(jpg|bin|gltf)$/.test(p)) return serveStatic(res, p.slice(1), req, "max-age=86400");
  if (req.method === "GET" && /^\/glas\/[a-z0-9-]+\.webp$/.test(p)) return serveStatic(res, p.slice(1), req, "max-age=604800");
  if (req.method === "GET" && /^\/lang\/[a-z]{2}\.js$/.test(p)) return serveStatic(res, p.slice(1), req);
  if (req.method === "GET" && /^\/(app\.js|start\.js|start\.css|weather\.js|kalender\.js|kalender2\.js|kalender3\.js|kalender4\.js|glas\.js|konto\.js|geraete3d\.js|bilder3d\.js|hintergrund\.js|grundriss\.js|raumbau\.js|meinhaus\.js|looks\.js|rollo\.js|menue\.js|seiten\.js|ordnen\.js|filme\.js|filme\/[a-z0-9_]+\.(?:mp4|png|webp)|wetter\/[a-z_]+\.webp|rights\.js|rooms\.js|editor\.js|automations\.js|music\.js|plan3d\.js|furniture3d\.js|site3d\.js|bau3d\.js|garten3d\.js|housegen\.js|roomview\.js|roomview\.css|roomfurn\.js|klima\.js|klima\.css|style\.css|glass\.css|glass\.js|overview\.js|devart\.js|sammlung\.js|music2\.js|music3\.js|accounts\.js|walltabs\.js|tablet\.js|tablet\.css|devart\.css|autoai\.js|logo\.svg|i18n\.js|help\.js|glyphs\.js)$/.test(p)) return serveStatic(res, p.slice(1), req);

  // Anmeldung in der App: „Wer bist du?“ und Passwort. Namen gibt es nur im eigenen Netz (Heimnetz, Tailscale).
  if (key === "GET /login/persons" || key === "POST /login") {
    if (lockedOut(req)) throw new HttpError(429, "Zu viele falsche Passwörter – bitte später noch einmal versuchen.");
    const persons = (await personsCached()).map((x) => ({ id: x.id, name: x.name }));
    if (req.method === "GET") { if (!fromHome(req) && !authorized(req, url)) throw new HttpError(401, "Ungültiges Passwort"); return json(res, { persons }); }
    const b = await readJSONBody(req), person = persons.find((x) => x.id === b.person_id), pw = String(b.password || "").trim(), phoneId = String(b.phone_id || "");
    if (!/^[0-9a-zA-Z-]{8,64}$/.test(phoneId)) throw new HttpError(422, "phone_id fehlt oder ist ungültig");
    if (!pw || !person || !(safeEqual(pw, settings().apiSecret) || logins.check(person.id, pw))) { noteFailed(req, "Anmeldung in der App", pw && (person?.id || "") + pw); throw new HttpError(401, "Das Passwort stimmt nicht."); }
    if (phones.get(phoneId)?.kind === "tablet") throw new HttpError(422, "Dieses Gerät ist als Wand-Tablet eingerichtet.");
    house.noteLogin(person.id, "App");
    log(`[ANMELDUNG] ${person.name} hat sich in der App angemeldet`);
    return json(res, { ok: true, token: logins.issue(person.id, phoneId), person, admin: !!house.rightsOf(person.id).admin });
  }

  if (APP_KEYS.has(key) || p.startsWith("/api/admin/") || p.startsWith("/camera/")) {
    if (!isIngress(req) && lockedOut(req)) {
      const f = failed.get(ipOf(req)), m = Math.max(1, Math.ceil((f.until - Date.now()) / 60_000));
      throw new HttpError(429, `Zu viele falsche Passwörter von diesem Gerät – noch ${m} Min. gesperrt. Entsperren: Home Control über die Home-Assistant-Seitenleiste öffnen → Home Guard → Zugang.`);
    }
    if (!authorized(req, url)) { noteFailed(req, p.startsWith("/api/admin/") ? "Weboberfläche" : "App", tokenOf(req, url)); throw new HttpError(401, "Ungültiges Passwort"); }
    const dieses = phones.get(String(req.headers["x-homecontrol-phone"] || url.searchParams.get("phone") || ""));
    if (dieses && !isIngress(req) && require("./konto").istAbgemeldet(dieses) && !ABGEMELDET_OK.has(key)) throw new HttpError(403, "Dieses Tablet ist abgemeldet.");
    if (req.method === "GET" && p.startsWith("/camera/")) {
      const id = decodeURIComponent(p.slice(8));
      const who = await whoIs(req, { phone_id: url.searchParams.get("phone") || undefined });   // Bilder können keine Kopfzeilen senden
      if (!id.startsWith("camera.") || !house.canSee(who.personId, id)) throw new HttpError(403, "Nicht freigegeben");
      const img = await require("./cams").bild(id);
      return send(res, 200, img.data, img.type, { "x-bild-alter": String(img.alter) });
    }
    if (key === "GET /backdrop") { const b = url.searchParams.has("room") ? require("./looks").foto(url.searchParams.get("room")) : require("./backdrop").read(); return b ? send(res, 200, b, "image/jpeg", { "cache-control": "private, max-age=86400" }) : send(res, 404, "Kein Bild", "text/plain"); }
    if (key === "GET /sammlungbild") { const b = require("./sammlung").bild(url.searchParams.get("id")); return b ? send(res, 200, b.data, b.type, { "cache-control": "private, max-age=2592000, immutable", "x-content-type-options": "nosniff" }) : send(res, 404, "Kein Bild", "text/plain"); }
    if (key === "GET /housephoto") { const b = model.housePhoto(url.searchParams.get("id")); return b ? send(res, 200, b, "image/jpeg", { "cache-control": "private, max-age=2592000, immutable" }) : send(res, 404, "Kein Bild", "text/plain"); }
    if (key === "GET /api/admin/music/art") {
      try { const img = await require("./music").art(String(url.searchParams.get("entity") || "")); return send(res, 200, img.data, img.type, { "cache-control": "max-age=60" }); }
      catch { return send(res, 404, "Kein Bild", "text/plain"); }
    }
    if (key === "POST /api/admin/image/remove") {
      const b = JSON.parse((await readBody(req, 10_000)).toString() || "{}");
      const e = house.find(String(b.entity || ""));
      if (e?.image) { try { house.deleteImage(e.image); } catch {} house.setEntity(e.id, { image: null }); }
      return json(res, { ok: true });
    }
    if (key === "POST /api/admin/image") {
      const type = String(req.headers["content-type"] || "").split(";")[0];
      if (url.searchParams.get("entity") && !house.find(url.searchParams.get("entity"))) throw new HttpError(400, "Bitte das Gerät zuerst unter „Geräte → Alle Geräte & Auswahl“ mit Häkchen auswählen.");
      const name = house.saveImage(url.searchParams.get("key") || "bild", type, await readBody(req));
      const id = url.searchParams.get("entity");
      if (id && house.find(id)) house.setEntity(id, { image: name });
      if (url.searchParams.get("floorplan")) floorplan.setBackground(name);
      return json(res, { ok: true, image: name });
    }
    if (p.startsWith("/api/admin/")) {
      const s = sessionOf(req);
      if (s && !house.rightsOf(s.personId).admin) throw new HttpError(403, "Nur wer volle Rechte hat (Admin), darf in die Verwaltung.");
      const dev = s ? null : req.headers["x-homecontrol-phone"], tab = dev && require("./tablets").settingsOf(String(dev));
      if (tab && !house.rightsOf((await whoIs(req, {})).personId).admin) throw new HttpError(403, "Dieses Tablet darf nicht in die Verwaltung.");
      return adminRoute(req, res, url, key);
    }
    return appRoute(req, res, url, key);
  }
  throw new HttpError(404, "Not Found");
}

function start(port) {
  const server = http.createServer((req, res) => {
    handle(req, res).catch((e) => {
      const status = e.status || 500;
      if (status >= 500) log(`[SERVER] Fehler bei ${req.method} ${req.url.split("?")[0]}: ${e.message}`);
      if (!res.headersSent) json(res, { detail: e.message, error: e.message }, status);
    });
  });
  const wss = new WebSocketServer({ noServer: true, maxPayload: 4 * 1024 * 1024 });
  const calls = new Set();
  server.on("upgrade", async (req, socket, head) => {
    const url = new URL(req.url, "http://x");
    if (url.pathname === "/ws/voice" && !lockedOut(req) && !authorized(req, url)) noteFailed(req, "Telefon", tokenOf(req, url));
    if (url.pathname !== "/ws/voice" || lockedOut(req) || !authorized(req, url)) {
      log("[TELEFON] Verbindung abgelehnt (" + (url.pathname !== "/ws/voice" ? "falsche Adresse" : "falsches Passwort") + ")");
      socket.write("HTTP/1.1 403 Forbidden\r\n\r\n"); socket.destroy(); return;
    }
    const phoneId = url.searchParams.get("phone_id") || null;
    const who = await whoIs(req, { phone_id: phoneId });
    if (phoneId && require("./konto").istAbgemeldet(phones.get(phoneId))) { log("[TELEFON] Verbindung abgelehnt (Tablet ist abgemeldet)"); socket.write("HTTP/1.1 403 Forbidden\r\n\r\n"); socket.destroy(); return; }
    wss.handleUpgrade(req, socket, head, (ws) => {
      log(`[TELEFON START] Handy verbunden (${url.searchParams.get("kind") || "-"})${who.personName ? " – " + who.personName : ""}`);
      const call = new VoiceCall(ws, { kind: url.searchParams.get("kind") || "", details: url.searchParams.get("details") || "",
        phoneId, personId: who.personId, personName: who.personName });
      events.answered(phoneId, url.searchParams.get("kind") || "", url.searchParams.get("details") || "");
      calls.add(call);
      call.onEnd = () => { events.ended(phoneId); calls.delete(call); };
      call.start();
    });
  });
  server.listen(port, "0.0.0.0", () => log(`[SERVER] ${APP_NAME} ${VERSION} läuft auf Port ${port}${IS_ADDON ? " (Home-Assistant-Add-on)" : ""}`));
  server.on("error", (e) => { log("[SERVER] Start fehlgeschlagen: " + e.message); process.exit(1); });
  return { server, calls };
}

module.exports = { start, handle, actor };
