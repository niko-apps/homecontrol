// Home Control – © 2026 Niko.T (github.com/niko-apps) · MIT-Lizenz
// Erinnerungen zum Abhaken („Müll rausstellen“, „Pass verlängern“): mit oder ohne Datum, einmalig oder wiederkehrend, für eine oder mehrere Personen.
// Erinnert wird über calremind.js (Mitteilung, Anruf, Durchsage). Nicht zu verwechseln mit tasks.js: Das sind Aufträge an das Haus.
"use strict";
const { readKept, writeKept, log, randomId } = require("./core");
const house = require("./house");
const cal = require("./calendar");
const I = require("./ical");
const { CalError } = cal, DAY = I.DAY;

const FILE = "calendar_tasks.json", MAX = 3000, BEHALTEN = 6 * 366 * DAY;
const STD = { timed: [{ how: "notify", min: 0 }], allday: [{ how: "notify", days: 0, at: "09:00" }] };
let db = null, uhr = () => Date.now(); const setUhr = (fn) => { uhr = fn || (() => Date.now()); };
const load = () => (db ??= { items: [], ...(readKept(FILE).value || {}) });
const save = () => { const d = load(); d.items = d.items.filter((x) => !x.done || x.doneAt > uhr() - BEHALTEN); writeKept(FILE, d); cal.begin("aufgaben"); };      // begin() weckt auch calremind.js
function reload() { db = null; }

// Fällig: „2026-12-24“ (den ganzen Tag) oder „2026-12-24T18:00“ (Zeit am Haus)
const lokal = (due) => { const m = /^(\d{4}-\d{2}-\d{2})(?:T(\d{2}):(\d{2}))?$/.exec(due || ""), d = m && I.dayOf(m[1]); return d == null || (m[2] && (m[2] > 23 || m[3] > 59)) ? null : { allDay: !m[2], t: d + (m[2] ? m[2] * I.HOUR + m[3] * I.MIN : 0) }; };
const zeit = (due) => { const l = lokal(due); return l && (l.allDay ? cal.dayStart(l.t) : I.toUtc(I.houseZone(), l.t)); };
const ende = (due) => { const l = lokal(due); return l && (l.allDay ? cal.dayStart(l.t + DAY) : I.toUtc(I.houseZone(), l.t)); };
const text = (l) => I.dateStr(l.t) + (l.allDay ? "" : `T${new Date(l.t).toISOString().slice(11, 16)}`);

const sieht = (x, who, ich) => who === house.ADMIN || (!!ich && (x.von === ich || x.fuer.includes(ich))) || (!x.fuer.length && !x.von && cal.freieWahl(who));
const darf = (x, who, ich) => sieht(x, who, ich) && (who === house.ADMIN || !house.rightsOf(who).block);
const hol = (id, who, ich) => { const x = load().items.find((i) => i.id === id); if (!x || !sieht(x, who, ich)) throw new CalError(404, "Diese Erinnerung gibt es nicht mehr."); if (!darf(x, who, ich)) throw new CalError(403, "Du darfst diese Erinnerung nicht ändern."); return x; };
const zeig = (x, who, ich) => ({ id: x.id, title: x.title, note: x.note || "", due: x.due, allDay: !!x.due && !x.due.includes("T"), repeat: x.repeat || null, fuer: x.fuer, von: x.von, remind: x.remind || null, wichtig: !!x.wichtig, done: !!x.done, doneAt: x.doneAt || null, doneBy: x.doneBy || null, ueber: !x.done && !!x.due && ende(x.due) <= uhr(), darf: darf(x, who, ich) });
const ordnung = (a, b) => (a.due ? zeit(a.due) : Infinity) - (b.due ? zeit(b.due) : Infinity) || b.wichtig - a.wichtig || a.title.localeCompare(b.title, "de");

function liste(who, ich) {
  const l = load().items.filter((x) => sieht(x, who, ich)).map((x) => zeig(x, who, ich));
  return { offen: l.filter((x) => !x.done).sort((a, b) => ordnung(a, b) || 0), erledigt: l.filter((x) => x.done).sort((a, b) => b.doneAt - a.doneAt).slice(0, 300), std: STD };
}
// Für den Kalender: was im Zeitraum fällig ist; Überfälliges steht bei heute
function imKalender(von, bis, who, ich) {
  const h = I.floorDay(I.toLocal(I.houseZone(), uhr()));
  return load().items.filter((x) => x.due && sieht(x, who, ich)).map((x) => ({ ...zeig(x, who, ich), tag: null })).map((x) => { const t = I.floorDay(lokal(x.due).t); return { ...x, tag: I.dateStr(x.ueber && t < h ? h : t) }; }).filter((x) => x.tag >= von && x.tag <= bis).sort(ordnung);
}
const suche = (worte, who, ich, schlicht) => load().items.filter((x) => sieht(x, who, ich) && worte.every((w) => schlicht(`${x.title} ${x.note}`).includes(w))).map((x) => zeig(x, who, ich)).sort((a, b) => a.done - b.done || ordnung(a, b));
const erledigt = (t0, t1, who, ich) => load().items.filter((x) => x.done && x.doneAt >= t0 && x.doneAt < t1 && sieht(x, who, ich)).sort((a, b) => a.doneAt - b.doneAt).map((x) => ({ id: x.id, title: x.title, doneAt: x.doneAt, doneBy: x.doneBy }));

function wiederholung(r) {
  if (!r) return null; const n = Math.round(Number(r.interval) || 1); if (!["daily", "weekly", "monthly", "yearly"].includes(r.freq) || !(n >= 1 && n <= 99)) throw new CalError(400, "Diese Wiederholung kenne ich nicht."); return { freq: r.freq, interval: n };
}
function speichere(body = {}, who, ich) {
  if (!ich && who !== house.ADMIN) throw new CalError(403, "Bitte zuerst anmelden."); if (who !== house.ADMIN && house.rightsOf(who).block) throw new CalError(403, "Du darfst gerade nichts ändern.");
  const x = body.id ? hol(String(body.id), who, ich) : { id: randomId(12), title: "", note: "", due: null, repeat: null, fuer: [], von: ich || null, remind: null, done: false, at: uhr() }, vor = JSON.stringify([x.due, x.remind]);
  if (body.title !== undefined || !body.id) { const t = String(body.title || "").trim().slice(0, 200); if (!t) throw new CalError(400, "Bitte eingeben, woran erinnert werden soll."); x.title = t; }
  if (body.note !== undefined) x.note = String(body.note || "").replace(/\r\n?/g, "\n").trim().slice(0, 4000);
  if (body.due !== undefined) { const d = body.due ? String(body.due).slice(0, 16) : null; if (d && !lokal(d)) throw new CalError(400, "Bitte ein gültiges Datum angeben."); if (d !== x.due) x.anker = d; x.due = d; }
  if (body.repeat !== undefined) x.repeat = wiederholung(body.repeat); if (x.repeat && !x.due) throw new CalError(400, "Zum Wiederholen braucht es ein Datum.");
  if (body.fuer !== undefined) { const p = cal.persons(body.fuer); if (!cal.freieWahl(who) && p.some((y) => y !== ich)) throw new CalError(403, "Du kannst nur dich selbst erinnern."); x.fuer = p; }
  else if (!body.id && ich) x.fuer = [ich];
  if (body.remind !== undefined) x.remind = Array.isArray(body.remind) ? cal.cleanStages(body.remind, !!x.due && !x.due.includes("T")) : null;
  if (typeof body.wichtig === "boolean") x.wichtig = body.wichtig;
  if (!body.id) { if (load().items.length >= MAX) throw new CalError(400, "Es gibt schon sehr viele Erinnerungen. Bitte erst alte löschen."); load().items.push(x); }
  if (vor !== JSON.stringify([x.due, x.remind]) || !body.id) x.seit = uhr(); save(); log(`[TERMIN] Erinnerung ${body.id ? "geändert" : "angelegt"}`); return { ok: true, aufgabe: zeig(x, who, ich) };
}
// Nächster Termin einer Wiederholung nach „nach“. Gezählt wird ab dem ersten Datum: „am 31.“ bleibt am 31., auch wenn der Februar dazwischenliegt.
function naechste(x, nach) {
  const a = lokal(x.anker || x.due), jetzt = lokal(x.due).t, { freq, interval } = x.repeat, d = new Date(a.t);
  for (let k = 1; k < 20000; k++) {
    let t; if (freq === "daily" || freq === "weekly") t = a.t + k * interval * (freq === "weekly" ? 7 : 1) * DAY;
    else { const m = d.getUTCMonth() + k * interval * (freq === "yearly" ? 12 : 1), y = d.getUTCFullYear(), last = new Date(Date.UTC(y, m + 1, 0)).getUTCDate(); t = Date.UTC(y, m, Math.min(d.getUTCDate(), last)) + (a.t - I.floorDay(a.t)); }
    const l = { allDay: a.allDay, t }; if (t > jetzt && ende(text(l)) > nach) return text(l);
  }
  return null;
}
function hake(x, an, person) {
  if (!an) { x.done = false; x.doneAt = x.doneBy = null; }
  else if (x.repeat && x.due) { load().items.push({ ...x, id: randomId(12), repeat: null, done: true, doneAt: uhr(), doneBy: person || null, aus: x.id }); x.due = naechste(x, uhr()); x.seit = uhr(); if (!x.due) { x.repeat = null; x.done = true; x.doneAt = uhr(); } }
  else { x.done = true; x.doneAt = uhr(); x.doneBy = person || null; }
}
function erledige({ id, ids, an = true } = {}, who, ich) { for (const i of (Array.isArray(ids) ? ids : [id]).map(String)) hake(hol(i, who, ich), an !== false, ich); save(); return { ok: true }; }
// „Erledigt“ in der Mitteilung (calremind.js). due = für welchen Termin sie kam: Wer eine alte Mitteilung antippt, hakt nicht die nächste Woche ab.
function fertig(id, person, due) { const x = load().items.find((i) => i.id === id); if (!x || x.done || (due && zeit(x.due) !== due)) return false; hake(x, true, person); save(); return true; }
function loesche({ id, ids } = {}, who, ich) {
  const l = [...new Set((Array.isArray(ids) ? ids : [id]).map(String))].map((i) => hol(i, who, ich)), M = require("./kalmehr"); for (const x of l) M.legAb({ art: "erinnerung", von: ich || null, item: x }); load().items = load().items.filter((x) => !l.includes(x)); save(); return { ok: true, n: l.length };
}
function zurueck(item) { if (load().items.some((x) => x.id === item.id)) throw new CalError(409, `„${item.title}“ steht schon wieder in der Liste.`); load().items.push({ ...item, seit: uhr() }); save(); }

const vergiss = (ids) => { const d = load(); d.items = d.items.filter((x) => !(x.done && ids.includes(x.id))); save(); };       // Speicher: endgültig löschen
// Für calremind.js: alle offenen Erinnerungen mit Datum, samt Stufen und Personen
function offene() {
  return load().items.filter((x) => !x.done && x.due).map((x) => { const l = lokal(x.due), start = zeit(x.due); return { id: x.id, key: `aufgabe~${x.id}@${start}`, start, allDay: l.allDay, tag: l.t, stages: x.remind || (l.allDay ? STD.allday : STD.timed), seit: x.seit || 0, persons: x.fuer.length ? x.fuer : x.von ? [x.von] : null, title: x.title }; });
}
module.exports = { load, reload, setUhr, liste, imKalender, suche, erledigt, speichere, erledige, fertig, loesche, zurueck, vergiss, offene, sieht, darf, naechste, STD };
