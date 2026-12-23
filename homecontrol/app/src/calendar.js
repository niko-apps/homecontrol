// Home Control – © 2026 Niko.T (github.com/niko-apps) · MIT-Lizenz
// Kalender: Konten (eigener Kalender, CalDAV, Abo-Link, Home Assistant), Rechte je Person, Abgleich im Hintergrund,
// Termine lesen, anlegen, ändern und löschen. Passwörter und Abo-Links bleiben auf dem Server – weder Oberfläche noch Protokoll sehen sie.
// Rechnen mit Terminen: ical.js · Sprache der Anbieter: caldav.js · Handys am eigenen Kalender: caldavserver.js · Erinnern: calremind.js
"use strict";
const crypto = require("crypto");
const { readJSON, writeJSON, readKept, writeKept, log, randomId } = require("./core");
const ha = require("./ha");
const house = require("./house");
const I = require("./ical");
const D = require("./caldav");

const FILE = "calendar.json", CACHE = "calendar_cache.json", LOCAL = "calendar_local.json";
const DAY = I.DAY, MAX_DAYS = 400, KEEP_DAYS = 750, ICS_MAX = 20 * 1024 * 1024, MAX_STAGES = 6;
const COLORS = ["#4C8DDE", "#E0884A", "#4FA36B", "#B26BC7", "#D9605F", "#3FA9A5", "#C9A227", "#7C83DB"];
class CalError extends Error { constructor(status, msg) { super(msg); this.status = status; } }

// ---------- Gespeichertes ----------
const START = { timed: [{ how: "notify", min: 60 }], allday: [{ how: "notify", days: 0, at: "08:00" }], every: 15, dauer: 60 };
let db = null, cache = null, own = null, rev = 1;
function load() {
  if (!db) { const r = readKept(FILE), d = r.value || {}; if (r.state === "kopie" || r.state === "kaputt") log(`[KALENDER] ${FILE} war beschädigt – ${r.state === "kopie" ? "die Sicherheitskopie gilt" : "die Konten müssen neu eingetragen werden"}`); db = { accounts: [], calendars: [], eventRemind: {}, eventWho: {}, farben: {}, server: { on: false }, ...d, defaults: { ...START, ...(d.defaults || {}) } }; }
  return db;
}
const save = () => { rev++; writeKept(FILE, load()); };
const store = () => (cache ??= readJSON(CACHE, {}));
const saveStore = () => { rev++; writeJSON(CACHE, store()); };
// Die eigenen Kalender gibt es nur hier. Ist die Datei beschädigt und auch die Sicherheitskopie nicht lesbar, wird nichts mehr geschrieben –
// sonst wären die Termine endgültig weg, und die Handys würden ihre Kopien ebenfalls löschen.
const BROKEN = "Die Datei mit euren eigenen Kalendern ist beschädigt. Home Control ändert daran nichts, damit keine Termine verloren gehen. Bitte in Home Assistant das letzte Backup von Home Control wiederherstellen.";
let broken = false;
const mine = () => {
  if (!own) { const r = readKept(LOCAL); own = r.value || {}; broken = r.state === "kaputt"; if (broken || r.state === "kopie") log(`[KALENDER FEHLER] ${broken ? BROKEN : LOCAL + " war beschädigt – die Sicherheitskopie gilt, die letzte Änderung kann fehlen"}`); }
  return own;
};
const isBroken = () => { mine(); return broken; };
const needMine = () => { if (isBroken()) throw new CalError(503, BROKEN); };
const saveMine = () => { needMine(); rev++; writeKept(LOCAL, mine()); };
function reload() { db = cache = own = null; broken = false; parsed.clear(); rev++; }
const account = (id) => load().accounts.find((a) => a.id === id) || null;
const calendar = (id) => load().calendars.find((c) => c.id === id) || null;
const typeOf = (cal) => account(cal.accountId)?.type || "local";
const objsOf = (cal) => (typeOf(cal) === "local" ? mine()[cal.id]?.objs : store()[cal.id]?.objs) || {};

// ---------- Rechte ----------
// who = house.ADMIN (Verwaltung), eine Person oder null (unbekannt). Bei Gruppen, die nur ausdrücklich Erlaubtes dürfen (Kinder, Gäste),
// zählt „alle“ nicht: Sie sehen und ändern nur Kalender, in denen sie mit Namen stehen (oder die ihnen gehören).
const inList = (list, who) => { if (Array.isArray(list)) return !!who && list.includes(who); const r = house.rightsOf(who); return list === "alle" && (r.admin || r.group.base !== "none"); };
function sees(cal, who) { return !!cal.on && (who === house.ADMIN || (!!cal.owner && cal.owner === who) || inList(cal.see, who)); }
function mayEdit(cal, who) { return sees(cal, who) && (who === house.ADMIN || (!house.rightsOf(who).block && inList(cal.edit, who))); }
const edits = (cal, who) => !!cal.writable && mayEdit(cal, who);

// ---------- Erinnerungs-Stufen prüfen ----------
const HOW = ["notify", "call", "announce"], AT = /^([01]\d|2[0-3]):[0-5]\d$/;
function cleanStages(list, allday) {
  if (!Array.isArray(list)) return [];
  const seen = new Set(), out = [];
  for (const s of list) {
    if (!s || !HOW.includes(s.how)) continue;
    const n = Number(allday ? s.days : s.min); if (!Number.isFinite(n) || (allday && s.days == null) || (!allday && s.min == null)) continue;
    const x = allday ? { how: s.how, days: Math.max(0, Math.min(60, Math.round(n))), at: AT.test(s.at || "") ? s.at : "08:00" } : { how: s.how, min: Math.max(0, Math.min(40320, Math.round(n))) };
    const k = JSON.stringify(x); if (!seen.has(k)) { seen.add(k); out.push(x); }
  }
  return out.sort((a, b) => (allday ? b.days - a.days || a.at.localeCompare(b.at) : b.min - a.min)).slice(0, MAX_STAGES);
}
const persons = (v) => [...new Set((Array.isArray(v) ? v : []).map(String).filter((x) => /^[a-z_]+\.[\w.-]{1,80}$/i.test(x)))].slice(0, 50);
const people = (v) => (v === "alle" ? "alle" : persons(v));
function remindOf(cal) {
  const d = load().defaults, r = cal.remind || {};
  return { persons: r.persons || "wie sehen", ohne: r.ohne || [], timed: r.timed || d.timed, allday: r.allday || d.allday };
}

// Wer wird an diesen einen Termin erinnert, und auf welchen Handys nicht? { persons: [...], ohne: [Kennungen aus phones.js] }, null = wie im Kalender
const geraete = (v) => [...new Set((Array.isArray(v) ? v : []).map(String).filter((x) => /^[nt]-[0-9a-f]{12}$/.test(x)))].slice(0, 60);
const cleanWer = (w) => { const p = persons(w?.persons); return p.length ? { persons: p, ohne: geraete(w.ohne) } : null; };
// Kinder und Gäste dürfen nur Personen erinnern lassen, die den Kalender ohnehin sehen – sonst könnten sie anderen Anrufe schicken
const freieWahl = (who) => who === house.ADMIN || (!!who && house.rightsOf(who).group.base !== "none");
function needWer(cal, wer, who) { if (wer && !freieWahl(who) && wer.persons.some((p) => p !== who && !sees(cal, p))) throw new CalError(403, "Du kannst nur Personen auswählen, die diesen Kalender auch sehen."); }
const PFARBEN = ["#4C8DDE", "#D9605F", "#4FA36B", "#E0884A", "#B26BC7", "#3FA9A5", "#C7689B", "#C9A227"];
// Personen mit ihrer Farbe. „kalender“ = dieser Person gehört mindestens einer der sichtbaren Kalender
function personen(everyone, who, ich = null) {
  const da = new Set(load().calendars.filter((c) => c.owner && sees(c, who)).map((c) => c.owner));
  return everyone.map((p, i) => ({ id: p.id, name: p.name, color: load().farben[p.id] || PFARBEN[i % PFARBEN.length], ich: p.id === ich, kalender: da.has(p.id) })).filter((p) => freieWahl(who) || p.kalender || p.ich || p.id === who).sort((a, b) => b.ich - a.ich);
}

// ---------- Termine finden ----------
const hash = (s) => crypto.createHash("sha1").update(String(s)).digest("hex").slice(0, 12);
const parsed = new Map();
function rootOf(cal, path, o) {
  const k = cal.id + " " + path, p = parsed.get(k); if (p && p.ics === o.ics) return p.root;
  let root = null; try { root = I.parse(o.ics); } catch { /* beschädigter Eintrag: überspringen */ }
  if (parsed.size > 4000) parsed.clear();
  parsed.set(k, { ics: o.ics, root });
  return root;
}
// Zu jedem Eintrag merken: Zeitraum und Kennung. So muss beim Anzeigen nicht jede Datei geöffnet werden.
function describe(o, { trim = false } = {}) {
  let root; try { root = I.parse(o.ics); } catch { return { ...o, ics: "", bad: true }; }
  const b = I.bounds(root), u = [...I.groups(root).keys()][0] || null;
  if (!b) return { ...o, ics: "", bad: true };
  if (trim && b[1] != null && b[1] < Date.now() - KEEP_DAYS * DAY) return { etag: o.etag, ...(o.path ? { path: o.path } : {}), ics: "", old: true };
  return { ...o, b, u };
}
function* hits(cal, from, to) {
  if (typeOf(cal) === "ha") { for (const o of haList(cal)) if (o.allDay ? o.start < I.toLocal(I.houseZone(), to) && o.end > I.toLocal(I.houseZone(), from) : o.start < to && (o.end > from || (o.end === o.start && o.start >= from))) yield o; return; }
  for (const [path, o] of Object.entries(objsOf(cal))) {
    if (!o.ics || (o.b && (o.b[0] > to + DAY || (o.b[1] != null && o.b[1] < from - DAY)))) continue;
    const root = rootOf(cal, path, o); if (!root) continue;
    for (const x of I.occurrences(root, from, to)) { x.path = path; yield x; }
  }
}
const idOf = (cal, o) => `${cal.id}~${hash(o.uid)}${o.key ? "~" + o.key : ""}`;
const ID = /^([\w-]+)~([0-9a-f]{12})(?:~(\d{8}(?:T\d{6}Z)?))?$/;
// Termin zu einer Kennung → { cal, o } oder null
function find(id) {
  const m = ID.exec(String(id || "")), cal = m && calendar(m[1]); if (!cal) return null;
  const key = m[3] || null, near = (from, to) => { for (const o of hits(cal, from, to)) if (idOf(cal, o) === m[0]) return { cal, o }; return null; };
  if (typeOf(cal) === "ha") return near(-8e14, 8e14);
  for (const [path, x] of Object.entries(objsOf(cal))) {
    if (!x.ics || (typeOf(cal) !== "ics" && x.u && hash(x.u) !== m[2])) continue;
    const root = rootOf(cal, path, x); if (!root) continue;
    for (const g of I.groups(root).values()) {
      if (typeOf(cal) !== "ics" && hash(g.uid) !== m[2]) continue;
      const windows = [];
      if (key) { const t = I.parseTime(key).local; windows.push([t - 2 * DAY, t + 2 * DAY]); }
      for (const ev of key ? g.overrides : g.masters) { const s = I.span(ev, root); if (s) { const a = s.allDay ? s.local : s.utc; windows.push([a - 2 * DAY, a + s.dur + 2 * DAY]); } }
      for (const [a, b] of windows) for (const o of I.occurrences(root, a, b, { only: g.uid })) if (idOf(cal, o) === m[0]) { o.path = path; return { cal, o }; }
    }
  }
  return null;
}

// ---------- Termin für die Oberfläche ----------
const errorOf = (c) => c.error || (typeOf(c) === "local" && isBroken() ? BROKEN : null);
const BIRTHDAY = /geburtstag|birthday/i;
const ruleMemo = new WeakMap();
function ruleFor(o) {
  if (o.haEvent) return o.rule;
  if (!o.master) return { repeat: null, text: "" };
  let r = ruleMemo.get(o.master); if (!r) ruleMemo.set(o.master, r = { repeat: I.repeatOf(o.master, o.root), text: I.repeatText(o.master, o.root) });
  return r;
}
const remindKey = (cal, o, one) => `${cal.id}~${hash(o.uid)}${one && o.key ? "~" + o.key : ""}`;
function ownStages(cal, o) {
  const e = load().eventRemind, l = e[remindKey(cal, o, true)] ?? e[remindKey(cal, o, false)] ?? null; if (!l) return null; const c = cleanStages(l, o.allDay);
  return c.length || !l.length ? c : null;                          // am Handy von „mit Uhrzeit“ auf „ganzer Tag“ gestellt: Die eigenen Stufen passen nicht mehr → es gilt der Kalender, nicht „keine“
}
function ownWer(cal, o) { const e = load().eventWho; return cleanWer(e[remindKey(cal, o, true)] ?? e[remindKey(cal, o, false)]); }
const field = (o, name) => (o.haEvent ? String(o.haEvent[{ SUMMARY: "summary", LOCATION: "location", DESCRIPTION: "description" }[name]] || "").trim() : I.text(o.ev, name));
function ageOf(cal, o, rule) {
  const year = new Date(o.allDay ? o.start : I.toLocal(I.houseZone(), o.start)).getUTCFullYear();
  let born = !o.haEvent && Number(I.value(o.ev, "X-HC-BIRTHYEAR") || (o.master && I.value(o.master, "X-HC-BIRTHYEAR"))) || null;
  // Ohne eigene Angabe zählt der Beginn der Serie – aber nur, wenn er nach einem Geburtsjahr aussieht (1604 heißt bei Apple „Jahr unbekannt“)
  if (!born && cal.birthdays && o.master && rule.repeat && (rule.repeat.freq === "yearly" || /FREQ=YEARLY/i.test(I.value(o.master, "RRULE")))) { const s = I.span(o.master, o.root); born = s ? new Date(s.local).getUTCFullYear() : null; }
  const age = born ? year - born : 0; return born >= 1900 && age >= 1 && age <= 125 ? age : null;
}
function haMay(cal, o) { const f = cal.features || 0, uid = !!o.haEvent.uid; return { edit: uid && !!(f & 4), del: uid && !!(f & 2) }; }      // kann der Kalender nur anlegen und löschen (z. B. Google), gibt es kein Ändern: Neu anlegen verlöre Gäste und Einladungs-Links
function toEvent(cal, o, who) {
  const z = I.houseZone(), rule = ruleFor(o), title = field(o, "SUMMARY") || "(ohne Titel)", birthday = !!cal.birthdays || BIRTHDAY.test(title), e = edits(cal, who), h = o.haEvent ? haMay(cal, o) : { edit: true, del: true };
  return { id: idOf(cal, o), cal: cal.id, uid: o.uid, start: o.allDay ? I.dateStr(o.start) : I.isoIn(z, o.start), end: o.allDay ? I.dateStr(o.end) : I.isoIn(z, o.end), allDay: o.allDay,
    title, place: field(o, "LOCATION"), note: field(o, "DESCRIPTION"), repeat: rule.repeat, repeatText: rule.text, instance: o.key || null,
    birthday, age: birthday ? ageOf(cal, o, rule) : null, canEdit: e && h.edit, canDelete: e && h.del, remind: ownStages(cal, o), wer: ownWer(cal, o), guests: o.haEvent ? 0 : I.propsOf(o.ev, "ATTENDEE").length };
}
const dayStart = (d) => I.toUtc(I.houseZone(), d);
// Termine von … bis … (beide Tage zählen mit)
function view({ from, to, who = null } = {}) {
  const today = I.floorDay(I.toLocal(I.houseZone(), Date.now())), a = from ? I.dayOf(from) : today, b = to ? I.dayOf(to) : a == null ? null : a + 31 * DAY;
  if (a == null || b == null) throw new CalError(400, "Bitte Anfang und Ende als Datum angeben (JJJJ-MM-TT).");
  if (b < a) throw new CalError(400, "Das Ende liegt vor dem Anfang.");
  if (b - a > MAX_DAYS * DAY) throw new CalError(400, `Höchstens ${MAX_DAYS} Tage auf einmal.`);
  const cals = load().calendars.filter((c) => sees(c, who)), events = [], t0 = dayStart(a), t1 = dayStart(b + DAY);
  for (const c of cals) for (const o of hits(c, t0, t1)) events.push(toEvent(c, o, who));
  const at = (e) => (e.allDay ? dayStart(I.dayOf(e.start)) - 1 : Date.parse(e.start));
  events.sort((x, y) => at(x) - at(y) || x.title.localeCompare(y.title, "de"));
  const syncs = cals.map((c) => account(c.accountId)).filter((x) => x && x.type !== "local" && x.lastSync).map((x) => x.lastSync).sort();
  return { calendars: cals.map((c) => ({ id: c.id, type: typeOf(c), name: c.name, color: c.color, stages: (({ timed, allday }) => ({ timed, allday }))(remindOf(c)), canEdit: edits(c, who), canRemind: mayEdit(c, who), birthdays: !!c.birthdays, owner: c.owner || null, werStd: remindOf(c).persons, stale: !!errorOf(c) })), events, dauer: load().defaults.dauer, synced: syncs[syncs.length - 1] || null };
}

// ---------- Eigene Kalender (liegen nur hier) ----------
const etagFor = (ics, n) => `"${hash(ics)}-${n}"`;
function localBox(calId) { return (mine()[calId] ??= { rev: 1, floor: 1, objs: {}, gone: {} }); }
function localPut(calId, name, ics) {
  needMine(); if (name === "__proto__") throw new CalError(400, "Dieser Name geht nicht.");
  const b = localBox(calId), old = Object.hasOwn(b.objs, name) ? b.objs[name] : null; b.rev++; const o = describe({ etag: etagFor(ics, b.rev), ics, rev: b.rev });
  if (o.bad) throw new CalError(400, "Dieser Termin ist beschädigt (kein gültiger Beginn).");
  b.objs[name] = o; delete b.gone[name]; saveMine(); if (o.u && old?.b?.[0] !== o.b?.[0]) begin(`${calId}~${hash(o.u)}`); return o;
}
function localDelete(calId, name) {
  needMine(); const b = localBox(calId); if (!Object.hasOwn(b.objs, name)) return false;
  delete b.objs[name]; b.gone[name] = ++b.rev;
  const g = Object.entries(b.gone).sort((x, y) => y[1] - x[1]); if (g.length > 1000) { b.floor = g[1000][1]; b.gone = Object.fromEntries(g.slice(0, 1000)); }
  saveMine(); return true;
}

// ---------- Schreiben ----------
const touched = new Map();                                        // während eines Abgleichs selbst geschriebene Einträge (gehen vor)
function setObj(cal, path, o) {
  const box = (store()[cal.id] ??= { objs: {} }); box.objs ??= {};
  if (o) box.objs[path] = describe(o); else delete box.objs[path];
  touched.set(cal.id + " " + path, { cal: cal.id, path, o: o ? box.objs[path] : null, at: Date.now() });
  saveStore();
}
const accFor = (cal) => { const a = account(cal.accountId); if (!a) throw new CalError(404, "Dieses Konto gibt es nicht mehr."); return a; };
const urlOf = (cal, path) => new URL(objsOf(cal)[path]?.path || path, cal.href).href;
async function writeRoot(cal, path, root, uid, { merge = false } = {}) {
  const ics = I.serialize(root), type = typeOf(cal);
  if (type === "local") { const name = path || (/^[\w.@-]{1,120}$/.test(uid) ? uid : hash(uid)) + ".ics"; localPut(cal.id, name, ics); return name; }
  if (type !== "caldav") throw new CalError(403, "Dieser Kalender lässt sich nur lesen.");
  const acc = accFor(cal), fresh = !path, url = fresh ? new URL(encodeURIComponent(uid) + ".ics", cal.href.replace(/\/*$/, "/")).href : urlOf(cal, path), key = path || D.canon(url);
  let r, etag = fresh ? null : objsOf(cal)[path]?.etag;
  try {
    // Der Anbieter hat beim letzten Speichern keinen Stand genannt: erst nachsehen, ob inzwischen jemand anderes geändert hat
    if (!fresh && !etag) { const n = await D.fetchOne(acc, url); if (!sameFile(n.ics, objsOf(cal)[path].ics)) { setObj(cal, path, { ...objsOf(cal)[path], ...n }); throw new D.DavError(D.explain(412, acc), 409); } etag = n.etag; }
    try { r = await D.put(acc, url, ics, { fresh, etag }); }
    catch (e) {                                                      // Verschieben, zweiter Anlauf: Der Termin liegt schon am Ziel (beim ersten Mal ging nur das Löschen am alten Ort schief)
      if (!(e.status === 412 && fresh && merge)) throw e;
      const n = await D.fetchOne(acc, url); let g = null; try { g = I.groups(I.parse(n.ics)); } catch { /* etwas Fremdes */ } if (!g?.has(uid)) throw e;
      r = await D.put(acc, url, ics, { etag: n.etag });
    }
  }
  catch (e) {
    if (e.status === 409) throw new CalError(409, e.message);
    if (e.status === 412 && !fresh) await reloadOne(cal, path);
    if (e.status === 404 && !fresh) setObj(cal, path, null);
    throw new CalError(e.status === 412 ? 409 : e.status === 403 ? 403 : 502, e.message);
  }
  let o = { etag: r.etag, ics, ...(objsOf(cal)[path]?.path ? { path: objsOf(cal)[path].path } : {}) };
  if (!r.etag) { try { o = { ...o, ...(await D.fetchOne(acc, url)) }; } catch { /* der nächste Abgleich holt den Stand nach */ } }
  setObj(cal, key, o);
  return key;
}
const sameFile = (a, b) => { const n = (t) => String(t || "").replace(/\r?\n[ \t]/g, "").split(/\r?\n/).filter((l) => l && !/^(DTSTAMP|LAST-MODIFIED|CREATED|PRODID|SEQUENCE)\b/i.test(l)).sort().join("\n"); return n(a) === n(b); };
async function reloadOne(cal, path) {
  try { const n = await D.fetchOne(accFor(cal), urlOf(cal, path)); setObj(cal, path, { ...objsOf(cal)[path], ...n }); } catch (e) { if (e.status === 404 || e.status === 410) setObj(cal, path, null); }
}
async function eraseObj(cal, path) {
  if (typeOf(cal) === "local") { localDelete(cal.id, path); return; }
  if (typeOf(cal) !== "caldav") throw new CalError(403, "Dieser Kalender lässt sich nur lesen.");
  try { await D.del(accFor(cal), urlOf(cal, path), objsOf(cal)[path]?.etag); }
  catch (e) { if (e.status === 412) await reloadOne(cal, path); throw new CalError(e.status === 412 ? 409 : e.status === 403 ? 403 : 502, e.message); }
  setObj(cal, path, null);
}
// Seit wann gilt dieser Termin so? Erinnerungen, deren Zeit davor lag, kommen nicht mehr: Wer um 9:40 Uhr einen Termin für 10 Uhr einträgt, soll nicht
// sofort wegen „30 Minuten vorher“ angerufen werden. Schlüssel: Termin, ganzer Kalender oder „*“.
const since = new Map(), movers = []; let clock = () => Date.now();
const setClock = (fn) => { clock = fn || (() => Date.now()); };
function begin(key) { const now = clock(); for (const [k, t] of since) if (now - t > DAY) since.delete(k); since.set(key, now); rev++; }
const begunAt = (cal, o) => Math.max(...["*", cal.id, `${cal.id}~${hash(o.uid)}`].map((k) => { const t = since.get(k); return t <= clock() ? t : -Infinity; }));      // eine Zeit in der Zukunft heißt: Die Uhr wurde gestellt
const onMove = (fn) => movers.push(fn);                           // calremind.js: „schon erinnert“ und „erledigt“ wandern mit

function setStages(key, list, allDay) {
  const e = load().eventRemind; if (JSON.stringify(e[key] ?? null) !== JSON.stringify(list == null ? null : cleanStages(list, allDay))) begin(key.split("~").slice(0, 2).join("~"));
  if (list == null) delete e[key]; else e[key] = cleanStages(list, allDay); save(); }
function setWer(key, wer) {
  const e = load().eventWho, w = cleanWer(wer); if (JSON.stringify(e[key] ?? null) === JSON.stringify(w)) return;
  begin(key.split("~").slice(0, 2).join("~")); if (w) e[key] = w; else delete e[key]; save();
}
// Termin in einen anderen Kalender gewandert: seine eigenen Erinnerungen gehen mit
function moveStages(from, to, uid) {
  const a = `${from.id}~${hash(uid)}`, b = `${to.id}~${hash(uid)}`; let n = 0;
  for (const e of [load().eventRemind, load().eventWho]) for (const k of Object.keys(e)) if (k === a || k.startsWith(a + "~")) { e[b + k.slice(a.length)] = e[k]; delete e[k]; n++; } if (n) save();
  begin(b); for (const fn of movers) fn(a, b);
}
function dropStages(prefix) { let n = 0; for (const e of [load().eventRemind, load().eventWho]) for (const k of Object.keys(e)) if (k === prefix || k.startsWith(prefix + "~")) { delete e[k]; n++; } if (n) save(); }

// Zeitangabe aus der Oberfläche: „2026-12-24“, „2026-12-24T18:00“ (Zeit am Haus) oder mit Zeitabstand („…+01:00“, „…Z“)
function when(v, allDay) {
  const s = String(v ?? "").trim(), z = I.houseZone(), day = I.dayOf(s.slice(0, 10));
  if (day == null) throw new CalError(400, "Bitte ein gültiges Datum angeben.");
  const m = /T(\d{2}):(\d{2})(?::(\d{2})(?:\.\d+)?)?(Z|[+-]\d{2}:?\d{2})?$/.exec(s);
  if (s.length > 10 && !m) throw new CalError(400, "Bitte eine gültige Uhrzeit angeben.");
  const utc = m && m[4] ? Date.parse(s) : m ? I.toUtc(z, day + m[1] * I.HOUR + m[2] * I.MIN + (m[3] || 0) * 1000) : I.toUtc(z, day);
  if (Number.isNaN(utc) || (m && (m[1] > 23 || m[2] > 59))) throw new CalError(400, "Bitte eine gültige Uhrzeit angeben.");
  return allDay ? { allDay: true, day: m && m[4] ? I.floorDay(I.toLocal(z, utc)) : day } : { allDay: false, utc };
}
const plain = (v) => String(v ?? "").replace(/\r\n?/g, "\n").trim(), cut = (v, n) => plain(v).slice(0, n);
function times(body, before = null) {
  if (body.start === undefined && body.allDay === undefined && body.end === undefined) return {};
  const allDay = typeof body.allDay === "boolean" ? body.allDay : body.start !== undefined ? /^\d{4}-\d{2}-\d{2}$/.test(String(body.start)) : !!before?.allDay;
  const start = when(body.start ?? before?.start, allDay); let end = null;
  if (body.end) end = when(body.end, allDay);
  else if (before && before.allDay === allDay) { const len = allDay ? I.dayOf(before.end) - I.dayOf(before.start) : Date.parse(before.end) - Date.parse(before.start); end = allDay ? { allDay, day: start.day + len } : { allDay, utc: start.utc + len }; }
  if (allDay) { if (!end || end.day <= start.day) end = { allDay, day: start.day + DAY }; }
  else if (!end) end = { allDay, utc: start.utc + load().defaults.dauer * I.MIN };
  else if (end.utc < start.utc) throw new CalError(400, "Das Ende liegt vor dem Anfang.");
  if (before && before.allDay === allDay && (allDay ? I.dateStr(start.day) === before.start && I.dateStr(end.day) === before.end : start.utc === Date.parse(before.start) && end.utc === Date.parse(before.end))) return {};
  if ((allDay ? end.day - start.day : end.utc - start.utc) > 366 * DAY) throw new CalError(400, "Ein Termin kann höchstens ein Jahr lang sein.");
  return { start, end };
}
function changes(body, before) {
  const ch = times(body, before);
  if (body.title !== undefined || !before) { const t = cut(body.title, 300); if (!t) throw new CalError(400, "Bitte einen Titel eingeben."); if (!before || plain(body.title) !== before.title) ch.title = t; }
  for (const [k, n] of [["place", 500], ["note", 10_000]]) if (body[k] !== undefined) if (!before || plain(body[k]) !== before[k]) ch[k] = cut(body[k], n);      // erst vergleichen, dann kürzen: Eine sehr lange Notiz bleibt ganz, wenn sie niemand anfasst
  if (body.birthYear !== undefined) { const y = Math.round(Number(body.birthYear)); ch.birthYear = y >= 1900 && y <= new Date().getFullYear() ? y : null; }
  return ch;
}
const plainError = (fn) => { try { return fn(); } catch (e) { throw e.status ? e : new CalError(400, e.message); } };
const myCal = (id, who) => { const c = calendar(String(id || "")); if (!c || !sees(c, who)) throw new CalError(404, "Diesen Kalender gibt es nicht (oder er ist für dich nicht freigegeben)."); return c; };
const needEdit = (cal, who) => { if (!cal.writable) throw new CalError(403, `Den Kalender „${cal.name}“ kann man nur lesen.`); if (!mayEdit(cal, who)) throw new CalError(403, `Du darfst im Kalender „${cal.name}“ nichts ändern.`); };
// Den Termin nach dem Speichern wiederfinden: gleiche Kennung, sonst gleicher Beginn, sonst der erste
function after(cal, uid, key, start, who) {
  const base = `${cal.id}~${hash(uid)}`, f = key && find(base + "~" + key); if (f) return toEvent(cal, f.o, who);
  const at = start ? (start.allDay ? dayStart(start.day) : start.utc) : null, all = at == null ? [] : [...hits(cal, at - DAY, at + 8 * DAY)].filter((o) => o.uid === uid).sort((a, b) => a.start - b.start);
  const o = all.find((x) => x.start === (start.allDay ? start.day : start.utc)) || all[0] || find(base)?.o;
  if (o) return toEvent(cal, o, who);
  for (const [path, x] of Object.entries(objsOf(cal))) if (x.u === uid && x.b) { const l = I.occurrences(rootOf(cal, path, x), x.b[0], Math.min(x.b[1] ?? Infinity, x.b[0] + 800 * DAY)); if (l.length) return toEvent(cal, l[0], who); }
  return null;
}

async function saveEvent(body = {}, who = null) {
  if (body.wer !== undefined) body = { ...body, wer: cleanWer(body.wer) };
  if (!body.id) {
    const cal = myCal(body.cal, who); needEdit(cal, who); needWer(cal, body.wer, who);
    const ch = changes(body, null); if (!ch.start) throw new CalError(400, "Bitte Datum und Uhrzeit angeben.");
    ch.repeat = body.repeat ?? null; plainError(() => I.cleanRepeat(ch.repeat));
    if (typeOf(cal) === "ha") return { ok: true, event: await haCreate(cal, ch, body, who) };
    const { root, uid } = plainError(() => I.create(ch)); await writeRoot(cal, null, root, uid); begin(`${cal.id}~${hash(uid)}`);
    const event = after(cal, uid, null, ch.start, who);
    if (Array.isArray(body.remind)) { setStages(`${cal.id}~${hash(uid)}`, body.remind, ch.start.allDay); if (event) event.remind = cleanStages(body.remind, ch.start.allDay); }
    if (body.wer) { setWer(`${cal.id}~${hash(uid)}`, body.wer); if (event) event.wer = body.wer; }
    log(`[KALENDER] neuer Termin in „${cal.name}“`);
    return { ok: true, event };
  }
  const f = find(body.id); if (!f || !sees(f.cal, who)) throw new CalError(404, "Diesen Termin gibt es nicht mehr. Bitte die Ansicht neu laden.");
  const { cal, o } = f, before = toEvent(cal, o, who), one = o.series && body.scope !== "all";
  const only = (body.remind !== undefined || body.wer !== undefined) && Object.keys(body).every((k) => ["id", "cal", "scope", "remind", "wer"].includes(k)) && (!body.cal || body.cal === cal.id);
  if (only) {                                                      // nur die Erinnerung: geht auch bei Kalendern zum Nur-Lesen
    if (!mayEdit(cal, who)) throw new CalError(403, `Du darfst im Kalender „${cal.name}“ nichts ändern.`);
    needWer(cal, body.wer, who); if (body.remind !== undefined) setStages(remindKey(cal, o, one), body.remind ?? null, o.allDay); if (body.wer !== undefined) setWer(remindKey(cal, o, one), body.wer);
    return { ok: true, event: toEvent(cal, o, who) };
  }
  needEdit(cal, who);
  const goal = body.cal && body.cal !== cal.id ? myCal(body.cal, who) : cal, ch = changes(body, before);
  if (goal !== cal) { needEdit(goal, who); if (one) throw new CalError(400, "Ein einzelner Termin einer Serie kann nicht in einen anderen Kalender. Bitte „alle Termine der Serie“ wählen."); if ([goal, cal].some((c) => typeOf(c) === "ha")) throw new CalError(400, "Termine lassen sich nicht von oder nach Home Assistant verschieben. Bitte neu anlegen und den alten löschen."); }
  if (!one && body.repeat !== undefined) ch.repeat = body.repeat; needWer(goal, body.wer, who);
  const allDay = ch.start ? ch.start.allDay : o.allDay;
  if (typeOf(cal) === "ha") { const event = await haUpdate(cal, o, ch, one, who); if (ch.start) begin(`${cal.id}~${hash(o.uid)}`); if (body.remind !== undefined) setStages(remindKey(cal, o, one), body.remind, allDay); if (body.wer !== undefined) setWer(remindKey(cal, o, one), body.wer); return { ok: true, event }; }
  const root = rootOf(cal, o.path, objsOf(cal)[o.path]), uid = I.value(o.ev, "UID");
  const next = plainError(() => (one ? I.editOne(root, uid, o.key, ch) : I.editAll(root, uid, o.key, ch)));
  if (goal !== cal) { await writeRoot(goal, null, next, uid, { merge: true }); await eraseObj(cal, o.path); moveStages(cal, goal, uid); }
  else await writeRoot(cal, o.path, next, uid);
  if (ch.start || ch.repeat !== undefined && !I.sameRepeat(before.repeat, ch.repeat) && (before.repeat || ch.repeat)) begin(`${goal.id}~${hash(uid)}`);
  if (body.remind !== undefined) setStages(remindKey(goal, o, one), body.remind, allDay);
  if (body.wer !== undefined) setWer(remindKey(goal, o, one), body.wer);
  log(`[KALENDER] Termin in „${goal.name}“ geändert${one ? " (nur dieser eine)" : ""}`);
  return { ok: true, event: after(goal, uid, ch.start && !one ? null : o.key, ch.start || when(before.start, before.allDay), who) };
}
async function deleteEvent({ id, scope } = {}, who = null) {
  const f = find(id); if (!f || !sees(f.cal, who)) throw new CalError(404, "Diesen Termin gibt es nicht mehr. Bitte die Ansicht neu laden.");
  const { cal, o } = f; needEdit(cal, who); const one = o.series && scope !== "all";
  if (typeOf(cal) === "ha") await haDelete(cal, o, one);
  else {
    const next = one ? plainError(() => I.removeOne(rootOf(cal, o.path, objsOf(cal)[o.path]), I.value(o.ev, "UID"), o.key)) : null;
    if (next) await writeRoot(cal, o.path, next, o.uid); else await eraseObj(cal, o.path);
  }
  dropStages(one ? remindKey(cal, o, true) : `${cal.id}~${hash(o.uid)}`);
  log(`[KALENDER] Termin in „${cal.name}“ gelöscht${one ? " (nur dieser eine)" : ""}`);
  return { ok: true };
}

// ---------- Home Assistant ----------
// Home Assistant löst Serien selbst auf und liefert fertige Vorkommen.
const haTime = (t) => (t?.date ? { allDay: true, at: I.dayOf(t.date) } : { allDay: false, at: Date.parse(t?.dateTime || t) });
function haList(cal) {
  const box = store()[cal.id]; if (!box?.events) return [];
  if (box.list?.from !== box.events) {
    const list = box.events.map((e) => {
      const s = haTime(e.start), x = haTime(e.end); if (s.at == null || Number.isNaN(s.at)) return null;
      const series = !!(e.rrule || e.recurrence_id), key = series ? (s.allDay ? I.ymd(s.at) : I.stamp(s.at)) : null; let rule = { repeat: null, text: "" };
      if (e.rrule) { try { const root = I.parse(`BEGIN:VCALENDAR\nBEGIN:VEVENT\nUID:x\nDTSTART${s.allDay ? ";VALUE=DATE:" + I.ymd(s.at) : ":" + I.stamp(s.at)}\nRRULE:${String(e.rrule).replace(/^RRULE:/i, "")}\nEND:VEVENT\nEND:VCALENDAR`), ev = root.comps[0]; rule = { repeat: I.repeatOf(ev, root), text: I.repeatText(ev, root) }; } catch { rule = { repeat: "custom", text: "Wiederholt sich" }; } }
      else if (series) rule = { repeat: "custom", text: "Wiederholt sich" };
      return { uid: e.uid || "ha-" + hash(`${e.summary}|${s.at}`), key, series, allDay: s.allDay, start: s.at, end: Number.isFinite(x.at) ? Math.max(x.at, s.at) : s.at + (s.allDay ? DAY : 0), haEvent: e, rule };
    }).filter(Boolean);
    Object.defineProperty(box, "list", { value: { from: box.events, items: list }, enumerable: false, configurable: true });
  }
  return box.list.items;
}
async function haSync(cal) {
  const z = I.houseZone(), iso = (t) => encodeURIComponent(I.isoIn(z, t)), now = Date.now(); let st, list;
  try { st = await ha.state(cal.href); list = await ha.request(`/calendars/${encodeURIComponent(cal.href)}?start=${iso(now - 100 * DAY)}&end=${iso(now + 500 * DAY)}`, { timeout: 25_000 }); }
  catch (e) { throw new Error(e.status === 404 ? "Diesen Kalender gibt es in Home Assistant nicht mehr." : e.status ? `Home Assistant kann den Kalender gerade nicht lesen (Antwort ${e.status}).` : "Home Assistant ist gerade nicht erreichbar."); }
  if (!Array.isArray(list)) throw new Error("Home Assistant hat keine Termine geliefert.");
  const f = Number(st.attributes?.supported_features) || 0, name = st.attributes?.friendly_name || cal.href;
  if (cal.features !== f || cal.writable !== !!(f & 1) || (!cal.renamed && cal.name !== name)) { cal.features = f; cal.writable = !!(f & 1); if (!cal.renamed) cal.name = name; save(); }
  const box = (store()[cal.id] ??= {}); if (JSON.stringify(box.events) !== JSON.stringify(list)) { box.events = list; saveStore(); }
}
const haEventData = (ch, o) => {
  const z = I.houseZone(), s = ch.start || (o.allDay ? { allDay: true, day: o.start } : { allDay: false, utc: o.start }), e = ch.end || (o.allDay ? { day: o.end } : { utc: o.end });
  const d = { summary: ch.title ?? field(o, "SUMMARY"), dtstart: s.allDay ? I.dateStr(s.day) : I.isoIn(z, s.utc), dtend: s.allDay ? I.dateStr(e.day) : I.isoIn(z, e.utc) };
  const place = ch.place ?? (o ? field(o, "LOCATION") : ""), note = ch.note ?? (o ? field(o, "DESCRIPTION") : ""); if (place) d.location = place; if (note) d.description = note;
  return d;
};
// Wiederholung als Regel-Text für Home Assistant
function haRule(ch) { const r = I.cleanRepeat(ch.repeat); if (!r || r === "custom") return null; return I.value(I.create({ title: "x", start: ch.start, end: ch.end, repeat: r }).root.comps.find((c) => c.name === "VEVENT"), "RRULE"); }
const haFail = (e) => new CalError(502, /Live-Verbindung/.test(e.message) ? "Home Assistant ist gerade nicht verbunden. Bitte gleich noch einmal versuchen." : "Home Assistant hat den Termin nicht angenommen: " + e.message);
async function haCreate(cal, ch, body, who) {
  const d = haEventData(ch, null), rrule = plainError(() => haRule(ch));
  try {
    if (rrule) await ha.wsCall("calendar/event/create", { entity_id: cal.href, event: { ...d, rrule } });
    else await ha.callService("calendar", "create_event", { entity_id: cal.href, summary: d.summary, ...(d.description ? { description: d.description } : {}), ...(d.location ? { location: d.location } : {}), ...(ch.start.allDay ? { start_date: d.dtstart, end_date: d.dtend } : { start_date_time: d.dtstart, end_date_time: d.dtend }) });
  } catch (e) { throw haFail(e); }
  await haSync(cal).catch(() => {});
  const at = ch.start.allDay ? ch.start.day : ch.start.utc, o = haList(cal).find((x) => x.start === at && field(x, "SUMMARY") === d.summary) || haList(cal).filter((x) => x.start >= at && field(x, "SUMMARY") === d.summary).sort((a, b) => a.start - b.start)[0];
  if (o) begin(`${cal.id}~${hash(o.uid)}`);
  if (o && Array.isArray(body.remind)) setStages(remindKey(cal, o, false), body.remind, o.allDay);
  if (o && body.wer) setWer(remindKey(cal, o, false), body.wer);
  log(`[KALENDER] neuer Termin in „${cal.name}“ (Home Assistant)`);
  return o ? toEvent(cal, o, who) : null;
}
const HA_ONE = "Home Assistant verrät bei dieser Serie nicht, welcher Termin gemeint ist. Einzelne Termine bitte im ursprünglichen Kalender ändern oder löschen.";
// „Dieser und alle folgenden“: Die Regel gilt ab dem offenen Vorkommen. Wandert es auf einen anderen Wochentag, wandern die Tage mit; eine feste Anzahl zählt nur noch den Rest.
function haSeriesRule(cal, o, ch) {
  const z = I.houseZone(), raw = o.haEvent.rrule, was = o.rule.repeat, want = ch.repeat === undefined ? was : plainError(() => I.cleanRepeat(ch.repeat)), day = (t, all) => I.floorDay(all ? t : I.toLocal(z, t));
  const shift = ch.start ? Math.round(((ch.start.allDay ? ch.start.day : day(ch.start.utc, false)) - day(o.start, o.allDay)) / DAY) : 0, start = ch.start || (o.allDay ? { allDay: true, day: o.start } : { allDay: false, utc: o.start });
  const count = Number(/(?:^|;)COUNT=(\d+)/i.exec(raw || "")?.[1]) || null, kept = !!raw && (want === "custom" || I.sameRepeat(was, want));
  if (!kept) return want && want !== "custom" ? plainError(() => haRule({ start, end: ch.end, repeat: want })) : null;
  let rest = null;
  if (count) { const all = haList(cal).filter((x) => x.uid === o.uid).sort((a, b) => a.start - b.start); if (all.length !== count) throw new CalError(400, "Diese Serie endet nach einer festen Anzahl von Terminen. Bitte im ursprünglichen Kalender ändern oder hier „Endet: an einem Tag“ wählen."); rest = count - all.findIndex((x) => x.start === o.start); }
  if (want === "custom") { if (shift && /BY(DAY|MONTHDAY|YEARDAY|WEEKNO|SETPOS)=/i.test(raw)) throw new CalError(400, "Diese Serie hat eine besondere Wiederholung. Uhrzeit und Texte lassen sich hier ändern, der Tag bitte im ursprünglichen Kalender."); return rest ? String(raw).replace(/COUNT=\d+/i, "COUNT=" + rest) : raw; }
  const W = ["MO", "TU", "WE", "TH", "FR", "SA", "SU"], days = (want.days || []).map((d) => W[(((W.indexOf(d) + shift) % 7) + 7) % 7]), until = want.until && shift ? I.dateStr(I.dayOf(want.until) + shift * DAY) : want.until;
  return plainError(() => haRule({ start, end: ch.end, repeat: { ...want, days, until, count: rest } }));
}
async function haUpdate(cal, o, ch, one, who) {
  const e = o.haEvent; if (!haMay(cal, o).edit) throw new CalError(403, "Diesen Termin kann Home Assistant nicht ändern. Bitte im ursprünglichen Kalender ändern.");
  const d = haEventData(ch, o);
  if (one && o.series && !e.recurrence_id) throw new CalError(400, HA_ONE);
  try {
    // „alle“ heißt in Home Assistant: ab diesem Vorkommen (den Anfang der Serie verrät es nicht)
    const rrule = one ? null : haSeriesRule(cal, o, ch);
    await ha.wsCall("calendar/event/update", { entity_id: cal.href, uid: e.uid, ...(o.series && e.recurrence_id ? { recurrence_id: e.recurrence_id, ...(one ? {} : { recurrence_range: "THISANDFUTURE" }) } : {}), event: { ...d, ...(rrule ? { rrule: String(rrule).replace(/^RRULE:/i, "") } : {}) } });
  } catch (x) { throw x.status ? x : haFail(x); }
  await haSync(cal).catch(() => {});
  const at = ch.start ? (ch.start.allDay ? ch.start.day : ch.start.utc) : o.start, n = haList(cal).find((x) => x.start === at && field(x, "SUMMARY") === d.summary);
  return n ? toEvent(cal, n, who) : null;
}
async function haDelete(cal, o, one) {
  const e = o.haEvent; if (!haMay(cal, o).del) throw new CalError(403, "Diesen Termin kann Home Assistant nicht löschen. Bitte im ursprünglichen Kalender löschen.");
  if (one && o.series && !e.recurrence_id) throw new CalError(400, HA_ONE);      // sonst löscht Home Assistant die ganze Serie
  try { await ha.wsCall("calendar/event/delete", { entity_id: cal.href, uid: e.uid, ...(one && e.recurrence_id ? { recurrence_id: e.recurrence_id } : {}) }); } catch (x) { throw haFail(x); }
  await haSync(cal).catch(() => {});
}
async function haCalendars() {
  const used = new Set(load().calendars.filter((c) => typeOf(c) === "ha").map((c) => c.href));
  try { return (await ha.states()).filter((s) => s.entity_id.startsWith("calendar.")).map((s) => ({ entity: s.entity_id, name: s.attributes?.friendly_name || s.entity_id, writable: !!((Number(s.attributes?.supported_features) || 0) & 1), used: used.has(s.entity_id) })).sort((a, b) => a.name.localeCompare(b.name, "de")); }
  catch { return []; }
}

// ---------- Abo-Link ----------
const icsUrl = (raw) => D.normUrl(String(raw || "").trim().replace(/^webcals?:\/\//i, "https://"));
async function icsFetch(acc, prev = {}) {
  let res, buf; const h = { accept: "text/calendar, */*", "user-agent": "HomeControl" };
  if (acc.user) h.authorization = "Basic " + Buffer.from(`${acc.user}:${acc.pass || ""}`).toString("base64");
  if (prev.etag) h["if-none-match"] = prev.etag; if (prev.modified) h["if-modified-since"] = prev.modified;
  try { res = await D.transport(acc.url, { headers: h, redirect: "follow", signal: AbortSignal.timeout(40_000) }); if (res.status === 304) return { same: true }; buf = res.ok ? await D.readLimited(res, ICS_MAX) : null; }
  catch (e) { throw new Error(e instanceof D.DavError ? "Dieser Kalender ist zu groß (mehr als 20 MB)." : D.netError(e).replace("Kalender-Server", "Anbieter")); }
  if ([401, 403].includes(res.status)) throw new Error("Der Abo-Link wird abgelehnt. Vielleicht wurde er beim Anbieter zurückgesetzt – bitte den Link dort neu kopieren.");
  if ([404, 410].includes(res.status)) throw new Error("Unter diesem Abo-Link gibt es keinen Kalender (mehr). Bitte den Link beim Anbieter neu kopieren.");
  if (!buf) throw new Error(`Der Anbieter des Abo-Links hat gerade eine Störung (Antwort ${res.status}).`);
  let root; const text = I.decode(buf);
  try { root = I.parse(text); } catch {
    throw new Error(/(^|\.)google\./.test(new URL(acc.url).hostname) ? "Das ist der Link zur Kalender-Seite, nicht der Abo-Link. In Google Kalender: Einstellungen → dein Kalender → „Privatadresse im iCal-Format“ kopieren (endet auf .ics)." : "Unter diesem Link liegt kein Kalender. Gebraucht wird der Abo-Link, meist endet er auf .ics.");
  }
  return { text, etag: res.headers.get("etag"), modified: res.headers.get("last-modified"), name: I.text(root, "X-WR-CALNAME"), color: D.color(I.value(root, "X-APPLE-CALENDAR-COLOR")) };
}
async function icsSync(acc, cal) {
  const box = store()[cal.id] || {}, r = await icsFetch(acc, box.objs?.feed ? box : {}); if (r.same) return;
  if (box.objs?.feed?.ics === r.text) { box.etag = r.etag; box.modified = r.modified; saveStore(); return; }
  store()[cal.id] = { etag: r.etag, modified: r.modified, objs: { feed: { etag: r.etag, ics: r.text } } }; saveStore();
}

// ---------- Abgleich ----------
async function davSync(acc, cal) {
  const t0 = Date.now(), box = store()[cal.id] || {}, r = await D.sync(acc, cal, box); if (r.same) return;
  const objs = {}, seen = box.objs || {};
  for (const [k, o] of Object.entries(r.objs)) objs[k] = seen[k] === o && (o.b || o.old || o.bad) ? o : describe(o, { trim: true });
  for (const t of touched.values()) if (t.cal === cal.id && t.at >= t0) { if (t.o) objs[t.path] = t.o; else delete objs[t.path]; }
  for (const [k, t] of touched) if (t.at < Date.now() - 10 * 60_000) touched.delete(k);
  store()[cal.id] = { ctag: r.ctag, token: r.token, objs }; saveStore();
  if (r.skipped) log(`[KALENDER] ${cal.name}: ${r.skipped} Termin${r.skipped === 1 ? "" : "e"} beim Anbieter gerade nicht lesbar – alles andere ist aktuell`);
  // Erinnerungen von Terminen, die es nicht mehr gibt, vergessen – aber erst nach einer Woche: Manchmal antwortet ein Anbieter kurz mit einer leeren Liste
  const uids = new Set(Object.values(objs).map((o) => o.u && hash(o.u))), away = (load().away ??= {}); let n = 0;
  for (const k of new Set([...Object.keys(load().eventRemind), ...Object.keys(load().eventWho)])) {
    const m = ID.exec(k); if (!m || m[1] !== cal.id) continue; const a = `${m[1]}~${m[2]}`;
    if (uids.has(m[2])) { if (away[a]) { delete away[a]; n++; } } else if (!away[a]) { away[a] = Date.now(); n++; } else if (Date.now() - away[a] > 7 * DAY) { delete away[a]; dropStages(a); }
  }
  if (n) save();
}
const GONE = "Diesen Kalender gibt es beim Anbieter nicht mehr.";
const running = new Map(), next = new Map();
function calDefaults(acc, x) {
  const n = load().calendars.length;
  return { id: "c" + randomId(8), accountId: acc.id, href: x.href, name: String(x.name || "Kalender").slice(0, 80), color: x.color || COLORS[n % COLORS.length], on: false, writable: !!x.writable, birthdays: BIRTHDAY.test(x.name || ""), owner: null, see: "alle", edit: x.writable ? "alle" : [], remind: null, error: null };
}
// Kalender-Liste des Kontos übernehmen: Neue kommen (ausgeschaltet) dazu, eigene Einstellungen bleiben
function merge(acc, found) {
  const d = load(), known = d.calendars.filter((c) => c.accountId === acc.id), left = new Set(known);
  for (const x of found) {
    const c = known.find((k) => (acc.type === "caldav" ? D.canon(k.href) === D.canon(x.href) : k.href === x.href));
    if (!c) { d.calendars.push(calDefaults(acc, x)); continue; }
    left.delete(c); c.href = x.href; c.error = null; delete c.gone; if (x.name && !c.renamed) c.name = String(x.name).slice(0, 80); if (x.color && !c.recolored) c.color = x.color;
    if (acc.type === "caldav" && c.writable !== !!x.writable) { c.writable = !!x.writable; if (!c.writable) c.edit = []; }
  }
  // Verschwundene: eingeschaltete CalDAV-Kalender bleiben mit Hinweis stehen (vielleicht nur eine Störung) und lassen sich löschen
  for (const c of left) { if (c.on && acc.type === "caldav") { c.gone = true; c.error = GONE; } else dropCalendar(c.id); }
}
function dropCalendar(id) { const d = load(); d.calendars = d.calendars.filter((c) => c.id !== id); delete store()[id]; if (mine()[id]) { delete mine()[id]; saveMine(); } dropStages(id); }
// Ein Konto suchen lassen (beim Anlegen und einmal am Tag)
async function explore(acc) {
  if (acc.type === "caldav") { const r = await D.discover(acc); acc.lastFind = Date.now(); return r.calendars; }
  if (acc.type === "ics") { const r = await icsFetch(acc); return [{ href: "feed", name: r.name || acc.name || "Abo-Kalender", color: r.color, writable: false, first: r }]; }
  if (acc.type === "ha") {
    const all = await haCalendars(), want = String(acc.entity).split(",").map((s) => s.trim()); if (!all.length) throw new Error("In Home Assistant gibt es keinen Kalender (oder es ist gerade nicht verbunden).");
    return want.map((e) => { const x = all.find((c) => c.entity === e); if (!x) throw new Error(`Den Kalender „${e}“ gibt es in Home Assistant nicht.`); return { href: e, name: x.name, writable: x.writable }; });
  }
  return [];
}
// Ein Konto abgleichen. Fehler stehen danach beim Konto und beim Kalender; die letzten guten Termine bleiben sichtbar.
function syncAccount(id, { find: again = false } = {}) {
  if (running.has(id)) return running.get(id);
  const job = (async () => {
    const acc = account(id); if (!acc || acc.type === "local") return;
    let error = null, status = 0; const on = () => load().calendars.filter((c) => c.accountId === id && c.on);
    try { if (acc.type === "caldav" && (again || Date.now() - (acc.lastFind || 0) > DAY)) merge(acc, await explore(acc)); }
    catch (e) { status = e.status || 0; if (status === 401 || !on().length) error = e.message; else log(`[KALENDER] ${acc.name}: Suche nach neuen Kalendern: ${e.message}`); if (status === 401) for (const c of on()) c.error = e.message; }
    if (status !== 401) for (const cal of on()) {
      try { if (acc.type === "caldav") await davSync(acc, cal); else if (acc.type === "ics") await icsSync(acc, cal); else await haSync(cal); cal.error = cal.gone ? GONE : null; }
      catch (e) { cal.error = cal.gone ? GONE : e.message; error = error || e.message; status = e.status || 0; if (status === 401) break; }
    }
    if (!account(id)) { for (const k of Object.keys(store())) if (!calendar(k)) delete store()[k]; saveStore(); return; }      // inzwischen entfernt
    if (error && error !== acc.error) log(`[KALENDER] ${acc.name}: ${error}`); if (!error && acc.error) log(`[KALENDER] ${acc.name}: Abgleich klappt wieder`);
    acc.error = error; if (!error) acc.lastSync = new Date().toISOString();
    next.set(id, Date.now() + (status === 401 ? Math.max(60, every()) : every()) * I.MIN);      // falsches Passwort: selten probieren, sonst sperrt der Anbieter
    save();
  })().finally(() => running.delete(id));
  running.set(id, job); return job;
}
const every = () => Math.max(5, Math.min(1440, Math.round(Number(load().defaults.every)) || 15));
async function syncNow(id = null) {
  const acc = id ? account(id) || account(calendar(id)?.accountId) : null; if (id && !acc) throw new CalError(404, "Dieses Konto gibt es nicht.");
  for (const a of acc ? [acc] : [...load().accounts]) await syncAccount(a.id, { find: true });
}
let timer = null;
function start() {
  if (timer) return;
  load().accounts.forEach((a, i) => next.set(a.id, Date.now() + 8000 + i * 20_000));
  timer = setInterval(() => {                                       // höchstens ein Konto auf einmal, damit nichts auf einen Schlag losläuft
    if (running.size) return;
    const a = load().accounts.filter((x) => x.type !== "local" && (next.get(x.id) ?? 0) <= Date.now()).sort((x, y) => (next.get(x.id) || 0) - (next.get(y.id) || 0))[0];
    if (a) syncAccount(a.id).catch((e) => log("[KALENDER] Abgleich: " + e.message));
  }, 10_000);
  timer.unref();
}

// ---------- Verwaltung ----------
const pubAccount = (a) => ({ id: a.id, type: a.type, preset: a.preset || null, name: a.name, url: a.type === "caldav" ? a.url.split("?")[0] : null, urlSet: !!a.url, user: a.user || "", passSet: !!a.pass, entity: a.entity || null, lastSync: a.lastSync || null, error: a.error || null });
const pubCalendar = (c) => { return { id: c.id, accountId: c.accountId, type: typeOf(c), name: c.name, color: c.color, on: !!c.on, writable: !!c.writable, birthdays: !!c.birthdays, owner: c.owner || null, see: c.see, edit: c.edit, remind: remindOf(c), remindOwn: !!c.remind, error: errorOf(c), gone: !!c.gone }; };
const accountCalendars = (id) => load().calendars.filter((c) => c.accountId === id).map(pubCalendar);

async function saveAccount(body = {}) {
  const d = load();
  if (body.id && body.delete) {
    const a = account(body.id); if (!a) throw new CalError(404, "Dieses Konto gibt es nicht.");
    if (a.type === "local" && d.calendars.some((c) => c.accountId === a.id)) throw new CalError(400, "Hier liegen eigene Kalender. Bitte die Kalender einzeln löschen – ihre Termine gibt es sonst nirgends.");
    for (const c of d.calendars.filter((x) => x.accountId === a.id)) dropCalendar(c.id);
    d.accounts = d.accounts.filter((x) => x !== a); save(); save(); saveStore();      /* zweimal: auch aus der Sicherheitskopie verschwindet das Passwort */ log(`[KALENDER] Konto „${a.name}“ entfernt`);
    return { ok: true };
  }
  const old = body.id ? account(body.id) : null; if (body.id && !old) throw new CalError(404, "Dieses Konto gibt es nicht.");
  const type = old?.type || String(body.type || ""), preset = type === "caldav" ? old?.preset || (D.PRESETS[body.preset] ? body.preset : "own") : null, name = cut(body.name, 60);
  if (type === "local") { const a = old || localAccount(); if (name) a.name = name; save(); return { ok: true, account: pubAccount(a), calendars: accountCalendars(a.id) }; }
  if (!["caldav", "ics", "ha"].includes(type)) throw new CalError(400, "Diese Art von Kalender kenne ich nicht.");
  const a = { ...(old || { id: "a" + randomId(8), type, preset, name: "", url: "", user: "", pass: "", entity: "", lastSync: null, error: null }) };
  if (body.user !== undefined) a.user = cut(body.user, 200);
  if (body.pass) a.pass = preset === "icloud" ? String(body.pass).trim() : String(body.pass);
  if (type === "ha") { a.entity = body.entity !== undefined ? [].concat(body.entity).join(",") : a.entity; if (!/^calendar\.[a-z0-9_]+(,\s*calendar\.[a-z0-9_]+)*$/.test(a.entity)) throw new CalError(400, "Bitte einen Kalender aus Home Assistant auswählen."); }
  if (type !== "ha" && (!old || body.url || (preset && preset !== "own"))) {
    let u; try { u = type === "ics" ? icsUrl(body.url || a.url) : D.normUrl(body.url || D.presetUrl(preset, a.user) || a.url); } catch (e) { throw new CalError(400, type === "ics" && !body.url ? "Bitte den Abo-Link einfügen." : e.message); }
    // Neue Adresse bei einem anderen Anbieter: das alte Passwort geht nicht einfach dorthin mit
    if (old?.pass && !body.pass && D.site(new URL(u.url).hostname) !== D.site(new URL(old.url).hostname)) throw new CalError(400, "Die Adresse gehört zu einem anderen Anbieter. Bitte das Passwort dafür neu eingeben.");
    a.url = u.url; if (u.user && !a.user) a.user = u.user; if (u.pass && !body.pass) a.pass = u.pass;
  }
  if (type === "caldav" && (!a.user || !a.pass)) throw new CalError(400, preset === "icloud" ? "Bitte die E-Mail-Adresse deines Apple Accounts und ein app-spezifisches Passwort eintragen (account.apple.com → „Anmelden und Sicherheit“ → „App-spezifische Passwörter“)." : "Bitte Benutzername und Passwort eintragen.");
  a.name = name || a.name || (type === "caldav" ? D.PRESETS[preset].name : "");
  const changed = !old || ["url", "user", "pass", "entity"].some((k) => (old[k] || "") !== (a[k] || ""));
  let found = null;
  if (changed) { try { found = await explore(a); } catch (e) { throw new CalError(400, e.message); } }
  a.name = a.name || found?.[0]?.name || "Kalender"; a.error = null;
  if (old) { if (!account(old.id)) throw new CalError(404, "Dieses Konto gibt es nicht."); Object.assign(old, a); } else d.accounts.push(a);
  if (found) merge(old || a, found);
  if (type === "ics" && found) { const c = d.calendars.find((x) => x.accountId === a.id), r = found[0].first; store()[c.id] = { etag: r.etag, modified: r.modified, objs: { feed: { etag: r.etag, ics: r.text } } }; saveStore(); (old || a).lastSync = new Date().toISOString(); }
  next.set(a.id, Date.now() + every() * I.MIN); save();
  if (old && changed) syncAccount(a.id).catch(() => {});
  log(`[KALENDER] Konto „${a.name}“ ${old ? "geändert" : "angelegt"}${found ? `, ${found.length} Kalender gefunden` : ""}`);
  return { ok: true, account: pubAccount(old || a), calendars: accountCalendars(a.id) };
}
function localAccount() {
  const d = load(); let a = d.accounts.find((x) => x.type === "local");
  if (!a) d.accounts.unshift(a = { id: "local", type: "local", name: "Home Control", url: "", user: "", pass: "", entity: "", lastSync: null, error: null });
  return a;
}
async function saveCalendar(body = {}) {
  const d = load(); let c;
  if (body.create) {
    const name = cut(body.name, 80); if (!name) throw new CalError(400, "Bitte einen Namen für den Kalender eingeben.");
    c = { ...calDefaults(localAccount(), { href: "", name, color: D.color(body.color), writable: true }), on: true, renamed: true }; c.href = c.id; d.calendars.push(c); localBox(c.id); saveMine();
    log(`[KALENDER] eigener Kalender „${name}“ angelegt`);
  } else {
    c = calendar(String(body.id || "")); if (!c) throw new CalError(404, "Diesen Kalender gibt es nicht.");
    if (body.delete) {
      if (typeOf(c) !== "local" && !c.gone) throw new CalError(400, "Nur eigene Kalender lassen sich hier löschen. Fremde Kalender bitte ausschalten oder das Konto entfernen.");
      dropCalendar(c.id); save(); saveStore(); log(`[KALENDER] Kalender „${c.name}“ gelöscht`); return { ok: true };
    }
    if (body.name !== undefined && cut(body.name, 80) && cut(body.name, 80) !== c.name) { c.name = cut(body.name, 80); c.renamed = true; }
    if (D.color(body.color) && D.color(body.color) !== c.color) { c.color = D.color(body.color); c.recolored = true; }
  }
  if (typeof body.birthdays === "boolean") c.birthdays = body.birthdays;
  if (body.owner !== undefined) c.owner = persons([body.owner])[0] || null;
  if (body.see !== undefined) c.see = people(body.see);
  if (body.edit !== undefined) c.edit = people(body.edit);
  if (body.remind === null) c.remind = null;                       // wieder die Standard-Erinnerungen
  else if (body.remind && typeof body.remind === "object") {
    const r = body.remind, was = c.remind || {};
    c.remind = { persons: r.persons === undefined ? was.persons || "wie sehen" : Array.isArray(r.persons) ? persons(r.persons) : "wie sehen", ohne: r.ohne === undefined ? was.ohne || [] : geraete(r.ohne),
      timed: r.timed === undefined ? was.timed || null : r.timed && cleanStages(r.timed, false), allday: r.allday === undefined ? was.allday || null : r.allday && cleanStages(r.allday, true) };
  }
  const was = c.on; if (typeof body.on === "boolean") c.on = body.on;
  if (body.remind !== undefined || body.on === true) begin(c.id);
  save();
  if (c.on && !was && typeOf(c) !== "local") {                     // gerade eingeschaltet: gleich holen, die Antwort aber nicht ewig aufhalten
    const wait = new Promise((r) => { const t = setTimeout(r, 20_000); t.unref?.(); });
    if (running.has(c.accountId)) await Promise.race([running.get(c.accountId), wait]);
    await Promise.race([syncAccount(c.accountId).catch(() => {}), wait]);
  }
  return { ok: true, calendar: pubCalendar(c) };
}
function saveDefaults(body = {}) {
  const d = load();
  if (body.timed !== undefined) d.defaults.timed = cleanStages(body.timed, false);
  if (body.allday !== undefined) d.defaults.allday = cleanStages(body.allday, true);
  if (body.timed !== undefined || body.allday !== undefined) begin("*");
  if (body.dauer !== undefined) { const n = Math.round(Number(body.dauer)); if (!(n >= 5 && n <= 1440)) throw new CalError(400, "Bitte 5 bis 1440 Minuten."); d.defaults.dauer = n; }
  if (body.farben && typeof body.farben === "object") for (const [p, f] of Object.entries(body.farben)) if (persons([p]).length && D.color(f)) d.farben[p] = D.color(f);
  if (body.every !== undefined) { const n = Math.round(Number(body.every)); if (!(n >= 5 && n <= 1440)) throw new CalError(400, "Bitte 5 bis 1440 Minuten."); d.defaults.every = n; for (const a of d.accounts) next.set(a.id, Math.min(next.get(a.id) ?? Infinity, Date.now() + n * I.MIN)); }
  const on = typeof body.server === "boolean" ? body.server : body.server?.on ?? body.serverOn;
  if (typeof on === "boolean" && on !== d.server.on) { d.server.on = on; log(`[KALENDER] Zugang für Handys (CalDAV) ${on ? "eingeschaltet" : "ausgeschaltet"}`); }
  save();
  return { ok: true, defaults: d.defaults, server: { on: d.server.on } };
}
const serverOn = () => !!load().server.on;
async function adminView(everyone = []) {
  const d = load(), logins = require("./logins"), base = await require("./tts").baseUrl().catch(() => "");
  return { accounts: d.accounts.map(pubAccount), calendars: d.calendars.map(pubCalendar), defaults: { ...d.defaults, every: every() }, haCalendars: await haCalendars(), personen: personen(everyone, house.ADMIN),
    server: { on: serverOn(), url: base ? base + "/dav/" : "/dav/", users: everyone.map((p) => ({ person: p.id, name: p.name, user: p.name, passwordSet: logins.hasPassword(p.id) })) } };
}

module.exports = {
  CalError, load, reload, isBroken, hash, moveStages, begunAt, onMove, setClock, account, calendar, typeOf, objsOf, rootOf, sees, edits, mayEdit, remindOf, personen, freieWahl, ownWer, cleanStages, view, find, hits, toEvent, idOf, ownStages, saveEvent, deleteEvent,
  localBox, localPut, localDelete, saveAccount, saveCalendar, saveDefaults, adminView, syncAccount, syncNow, start, serverOn, revision: () => rev, dayStart, haCalendars,
};
