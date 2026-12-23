// Home Control – © 2026 Niko.T (github.com/niko-apps) · MIT-Lizenz
// Termin-Erinnerungen in bis zu 6 Stufen: Mitteilung, Anruf oder Durchsage. Jede Stufe löst höchstens einmal aus, auch nach einem Neustart.
// „Erledigt“ oder ein angenommener Anruf beendet alle weiteren Stufen dieses Termins für diese Person. In der Ruhezeit wird nie angerufen
// und nie durchgesagt – stattdessen kommt eine Mitteilung.
"use strict";
const { readJSON, writeJSON, log, isQuietTime, dailyCount, dailyAdd, randomId } = require("./core");
const ha = require("./ha");
const house = require("./house");
const phones = require("./phones");
const events = require("./events");
const cal = require("./calendar");
const I = require("./ical");
const aufgaben = require("./kalaufgaben");

const FILE = "calendar_fired.json", DAY = I.DAY, MIN = I.MIN;
const LATE = 15 * MIN;                     // verpasste Stufen nur nachholen, wenn sie höchstens so alt sind
const AHEAD = 20 * MIN;                    // so weit wird vorausgeplant
const RING = 120_000;                      // so lange nach dem Anruf zählt Abnehmen als „Erledigt“

// Austauschbar für Tests: Uhr, Zustellung, Personen
const real = {
  now: () => Date.now(), quiet: (d) => isQuietTime(d),
  notify: (...a) => phones.notify(...a), call: (...a) => phones.call(...a), phonesOf: (id) => phones.phonesOf(id),
  announce: (text) => require("./tts").announce(text, null), persons: () => allPersons(),
};
let env = { ...real };
function setEnv(x) { env = { ...real, ...x }; cal.setClock(env.now); plan = null; again.clear(); }

const again = new Map();                   // nicht zugestellt: ab wann der nächste Versuch dran ist
let state = null;
function load() { return (state ??= { fired: {}, acked: {}, snoozed: [], tokens: {}, ...readJSON(FILE, {}) }); }
const save = () => writeJSON(FILE, load());
function reload() { state = null; plan = null; ringing.length = 0; again.clear(); }

let lastPersons = [];
async function allPersons() {
  let l = null; try { l = (await ha.persons()).map((p) => p.id); } catch { /* Home Assistant gerade weg: die von vorhin nehmen */ }
  if (l) lastPersons = l;
  const known = lastPersons.length ? lastPersons : [...Object.keys(readJSON("notify_targets.json", {})), ...phones.list().map((p) => p.personId).filter(Boolean)];
  return [...new Set([...known, ...house.localPersons().map((p) => p.id)])];
}

// ---------- Planen ----------
const startOf = (o) => (o.allDay ? cal.dayStart(o.start) : o.start);
// Woran eine Erinnerung ihren Termin wiedererkennt. Manche Kalender-Abos (Müll, Ferien) geben ihren Terminen bei jedem Abruf eine neue Kennung –
// dort zählen Titel und Beginn, sonst käme dieselbe Erinnerung nach jedem Abgleich noch einmal.
const evKey = (c, o) => `${cal.typeOf(c) === "ics" ? `${c.id}~${cal.hash(cal.toEvent(c, o, house.ADMIN).title)}` : cal.idOf(c, o)}@${startOf(o)}`;
cal.onMove((from, to) => {                 // Termin in einen anderen Kalender verschoben: „schon erinnert“ und „erledigt“ gehen mit
  const st = load(); let n = 0; const swap = (k) => (k.startsWith(from + "@") || k.startsWith(from + "~") ? to + k.slice(from.length) : k);
  for (const o of [st.fired, st.acked]) for (const k of Object.keys(o)) { const b = swap(k); if (b !== k) { o[b] = o[k]; delete o[k]; n++; } }
  for (const o of [...Object.values(st.tokens), ...st.snoozed]) { const b = swap(o.key); if (b !== o.key) { o.key = b; n++; } }
  if (n) save();
});
// Mit Wegezeit zählt „30 Minuten vorher“ ab dem Losfahren
function dueAt(o, s, weg = 0) {
  if (!o.allDay) return o.start - weg * MIN - (s.min || 0) * MIN;
  const m = /^(\d{2}):(\d{2})$/.exec(s.at || "08:00"); return I.toUtc(I.houseZone(), o.start - (s.days || 0) * DAY + m[1] * I.HOUR + m[2] * MIN);
}
const sign = (s) => (s.min != null ? `${s.how}-${s.min}` : `${s.how}-${s.days}-${s.at}`);
let plan = null;                           // { rev, until, items } – neu, wenn sich Termine ändern oder die Vorausschau zu Ende geht
function planned(now) {
  if (plan && plan.rev === cal.revision() && now >= plan.from && now + MIN < plan.until) return plan.items;
  const items = [], from = now - LATE, until = now + AHEAD;
  for (const c of cal.load().calendars) {
    if (!c.on) continue;
    const base = cal.remindOf(c), own = Object.entries(cal.load().eventRemind).filter(([k]) => k.startsWith(c.id + "~")).flatMap(([, l]) => l);
    const stages = [...base.timed, ...base.allday, ...own]; if (!stages.length) continue;
    const far = Math.max(...stages.map((s) => (s.min != null ? s.min * MIN : (s.days + 1) * DAY)));
    for (const o of cal.hits(c, from - DAY, until + far + 2 * DAY)) {
      const list = cal.ownStages(c, o) ?? (o.allDay ? base.allday : base.timed); if (!list.length) continue; const weg = cal.travelOf(c, o), ein = cal.einlOf(c, o)?.an;
      const begun = cal.begunAt(c, o);          // Stufen, die beim Eintragen oder Ändern schon vorbei waren, kommen nicht mehr
      for (const s of list) { const at = dueAt(o, s, weg); if (at >= from && at < until && at >= begun) items.push({ at, ...(ein ? { ein } : {}), stage: s, calId: c.id, key: evKey(c, o), id: cal.idOf(c, o), event: cal.toEvent(c, o, house.ADMIN), start: startOf(o), wer: cal.ownWer(c, o), ohne: (cal.ownWer(c, o) || base).ohne }); }
    }
  }
  for (const a of aufgaben.offene()) for (const s of a.stages) { const at = dueAt({ allDay: a.allDay, start: a.allDay ? a.tag : a.start }, s); if (at >= from && at < until && at >= a.seit - MIN) items.push({ at, stage: s, aufgabe: a.id, key: a.key, id: a.id, event: { title: a.title, place: "", allDay: a.allDay, birthday: false, age: null, aufgabe: true }, start: a.start, wer: null, persons: a.persons, ohne: [] }); }
  plan = { rev: cal.revision(), from: now - MIN, until, items: items.sort((a, b) => a.at - b.at) };
  return plan.items;
}

// ---------- Texte ----------
const clock = (t) => I.isoIn(I.houseZone(), t).slice(11, 16);
function dayWord(start, now) {
  const z = I.houseZone(), n = Math.round((I.floorDay(I.toLocal(z, start)) - I.floorDay(I.toLocal(z, now))) / DAY), d = I.dateStr(I.toLocal(z, start));
  return n === 0 ? "heute" : n === 1 ? "morgen" : n === 2 ? "übermorgen" : `am ${["Sonntag", "Montag", "Dienstag", "Mittwoch", "Donnerstag", "Freitag", "Samstag"][new Date(d + "T00:00:00Z").getUTCDay()]}, ${Number(d.slice(8))}.${Number(d.slice(5, 7))}.`;
}
function inWords(ms) {
  const m = Math.round(ms / MIN); if (m <= 0) return "jetzt"; if (m < 60) return m === 1 ? "in 1 Minute" : `in ${m} Minuten`;
  const h = Math.floor(m / 60), r = m % 60; if (h < 24) return `in ${h === 1 ? "1 Stunde" : h + " Stunden"}${r ? ` und ${r} Minuten` : ""}`;
  return "";
}
function textFor(e, start, now) {
  const day = dayWord(start, now), where = e.place ? ` · ${e.place.split("\n")[0].slice(0, 80)}` : "";
  if (e.birthday) return `${day[0].toUpperCase() + day.slice(1)}${e.age ? ` · wird ${e.age}` : ""}`;
  if (e.aufgabe) return `${day[0].toUpperCase() + day.slice(1)}${e.allDay ? "" : ` um ${clock(start)} Uhr`} fällig`;
  if (e.allDay) return `${day[0].toUpperCase() + day.slice(1)}, ganztägig${where}`;
  const w = inWords(start - now); return `${day[0].toUpperCase() + day.slice(1)} um ${clock(start)} Uhr${w && w !== "jetzt" ? ` (${w})` : w ? " – jetzt" : ""}${e.travel ? ` · Losfahren um ${clock(start - e.travel * MIN)} Uhr` : ""}${where}`;
}
const spoken = (e, start, now) => `${e.title}: ${textFor(e, start, now).replace(/ · /g, ", ")}`;

// ---------- Zustellen ----------
const ringing = [];                        // gerade klingelnde Erinnerungs-Anrufe: { phones, at, person, key, until, text }
function tokenFor(item, person) {
  const st = load(), old = Object.entries(st.tokens).find(([, t]) => t.key === item.key && t.person === person); if (old) return old[0];
  const t = randomId(12); st.tokens[t] = { key: item.key, person, ohne: item.ohne || [], start: item.start, until: item.start + 2 * DAY, event: { title: item.event.title, place: item.event.place, allDay: item.event.allDay, birthday: item.event.birthday, age: item.event.age, ...(item.event.travel ? { travel: item.event.travel } : {}), ...(item.event.aufgabe ? { aufgabe: true } : {}) } };
  return t;
}
async function sendNote(item, person, now) {
  const tok = tokenFor(item, person); load().tokens[tok].ohne = item.ohne || []; save();
  const r = await env.notify([person], `${item.event.aufgabe ? "☑️" : item.event.birthday ? "🎂" : "📅"} ${item.event.title}`, textFor(item.event, item.start, now),
    { ...(item.ohne?.length ? { ohne: item.ohne } : {}), tag: "homecontrol-cal-" + tok, actions: [{ action: "HC_CAL_OK_" + tok, title: "Erledigt" }, { action: "HC_CAL_LATER_" + tok, title: "In 10 Minuten" }] });
  log(`[TERMIN] Mitteilung an ${person}: ${item.event.title} → ${r.sent ? "raus" : r.reason || "nicht zugestellt"}`);
  return { how: "notify", ...r };
}
async function sendCall(item, person, now) {
  const why = env.quiet(new Date(env.now())) ? "Ruhezeit" : dailyCount("calls") >= events.rules().maxCallsPerDay ? "Tageslimit für Anrufe erreicht" : null, ph = why ? [] : env.phonesOf(person).filter((p) => !item.ohne?.includes(phones.kennung("t", p.id))), text = spoken(item.event, item.start, now);
  if (!why && ph.length) {
    const ring = { phones: new Set(ph.map((p) => p.id)), at: now, person, key: item.key, until: item.start + DAY, text }; ringing.push(ring);      // schon vor dem Senden: Abnehmen geht manchmal schneller als die Antwort
    const r = await env.call("calendar", text, ph);
    log(`[TERMIN] Anruf bei ${person}: ${item.event.title} → ${r.sent ? "raus" : r.reason}`);
    if (r.sent) { dailyAdd("calls"); return { how: "call", ...r }; }
    ringing.splice(ringing.indexOf(ring), 1);
  } else log(`[TERMIN] Kein Anruf bei ${person} (${why || "kein Handy für Anrufe angemeldet"}) – schicke eine Mitteilung`);
  return { ...(await sendNote(item, person, now)), instead: why || "Anruf ging nicht" };
}
const acked = (key, person) => { const a = load().acked; return !!(a[`${key}|${person}`] || a[`${key}|*`]); };
function acknowledge(key, person, until) { load().acked[`${key}|${person || "*"}`] = until; load().snoozed = load().snoozed.filter((s) => !(s.key === key && (!person || s.person === person))); save(); }

function prune(now) {
  const st = load(); let n = 0;
  for (const [k, t] of Object.entries(st.fired)) if (t < now - 2 * DAY) { delete st.fired[k]; n++; }
  for (const [k, t] of Object.entries(st.acked)) if (t < now) { delete st.acked[k]; n++; }
  for (const [k, t] of Object.entries(st.tokens)) if (t.until < now) { delete st.tokens[k]; n++; }
  return n;
}

let busy = false;
async function tick() {
  if (busy) return; busy = true;
  try {
    const now = env.now(), st = load(), due = planned(now).filter((i) => i.at <= now && i.at > now - LATE), jobs = [];
    if (due.length) {
      const everyone = await env.persons();
      for (const i of due) {
        const c = i.aufgabe ? null : cal.calendar(i.calId); if (!c && !i.aufgabe) continue;
        const r = i.aufgabe ? { persons: i.persons || everyone.filter((p) => cal.freieWahl(p)) } : i.wer || cal.remindOf(c); let who = Array.isArray(r.persons) ? r.persons : everyone.filter((p) => cal.sees(c, p));
        if (i.ein) who = [...new Set([...who, ...Object.keys(i.ein)])].filter((p) => i.ein[p]?.st !== "nein");      // Eingeladene gehören dazu, wer abgesagt hat nicht
        const open = who.filter((p) => !acked(i.key, p));
        for (const p of i.stage.how === "announce" ? (open.length ? ["*"] : []) : open) {
          const f = `${i.key}|${sign(i.stage)}|${p}`; if (st.fired[f] || again.get(f) > now) continue;
          jobs.push({ item: i, person: p, open, f, g: `${i.key}|${p}` });
        }
      }
    }
    // Erst merken, dann senden: Stürzt der Server dazwischen ab, kommt nichts doppelt.
    const later = st.snoozed.filter((s) => s.at <= now); st.snoozed = st.snoozed.filter((s) => s.at > now);
    for (const j of jobs) { st.fired[j.f] = now; again.delete(j.f); }
    for (const [k, t] of again) if (now - t > LATE) again.delete(k);
    if (prune(now) + jobs.length + later.length) save();
    const noted = new Set();                 // je Termin und Person zählt nur die jüngste fällige Stufe – nach einem Ausfall kommt nicht alles auf einmal
    for (const j of jobs.filter((x) => x.item.at === latestOf(jobs, x))) {
      let lost = 0, there = 0;                 // nicht angekommen, obwohl es eine Adresse gibt / angekommen
      const count = (r) => { if (r?.sent) there++; else if (r?.results?.length) lost++; };
      try {
        const note = async (p) => { const k = `${j.item.key}|${p}|${j.item.at}`; if (!noted.has(k)) { noted.add(k); count(await sendNote(j.item, p, now)); } };
        if (j.item.stage.how === "notify") await note(j.person);
        else if (j.item.stage.how === "call") { const r = await sendCall(j.item, j.person, now); count(r); if (r.how === "notify") noted.add(`${j.item.key}|${j.person}|${j.item.at}`); }
        else if (env.quiet(new Date(env.now()))) { log(`[TERMIN] Ruhezeit – keine Durchsage, dafür Mitteilungen: ${j.item.event.title}`); for (const p of j.open) await note(p); }
        else { const r = await env.announce("Erinnerung. " + spoken(j.item.event, j.item.start, now)); log(`[TERMIN] Durchsage: ${j.item.event.title} → ${r?.error || "raus"}`); if (r?.error) for (const p of j.open) await note(p); }
      } catch (e) { lost++; log(`[TERMIN FEHLER] ${j.item.event.title}: ${e.message}`); }
      // Bei niemandem angekommen (Home Assistant startet gerade, Internet weg): in einer Minute noch einmal, höchstens bis 15 Minuten nach der Zeit
      if (lost && !there) { delete st.fired[j.f]; again.set(j.f, now + MIN); save(); }
    }
    for (const s of later) {
      const due = s.due ?? s.at, t = st.tokens[s.token]; if (now - due > LATE || !t || acked(t.key, t.person)) continue;
      const r = await sendNote({ key: t.key, start: t.start, event: t.event, ohne: t.ohne }, t.person, now).catch((e) => { log("[TERMIN FEHLER] " + e.message); return { sent: false, results: [e] }; });
      if (!r.sent && r.results?.length && !st.snoozed.some((x) => x.token === s.token)) { st.snoozed.push({ ...s, due, at: now + MIN }); save(); }
    }
  } finally { busy = false; }
}
const latestOf = (jobs, x) => Math.max(...jobs.filter((j) => j.g === x.g).map((j) => j.item.at));

// ---------- Antworten ----------
// Knöpfe in der Mitteilung (events.js reicht „HC_CAL_…“ hierher weiter)
function onAction(action) {
  if (require("./kalmehr").onAction(action)) return true;
  const m = /^HC_CAL_(OK|LATER)_([a-f0-9]{6,32})$/.exec(String(action)), t = m && load().tokens[m[2]]; if (!t) return false;
  if (m[1] === "OK" && t.key.startsWith("aufgabe~")) { const [, id, at] = /^aufgabe~(\w+)@(\d+)$/.exec(t.key) || []; if (id) aufgaben.fertig(id, t.person, Number(at)); acknowledge(t.key, null, t.start + 2 * DAY); log(`[TERMIN] Erinnerung erledigt: ${t.event.title} (${t.person})`); }
  else if (m[1] === "OK") { acknowledge(t.key, t.person, t.start + 2 * DAY); log(`[TERMIN] Erledigt: ${t.event.title} (${t.person})`); }
  else { const st = load(); st.snoozed = st.snoozed.filter((s) => s.token !== m[2]); st.snoozed.push({ at: env.now() + 10 * MIN, token: m[2], key: t.key, person: t.person }); save(); log(`[TERMIN] In 10 Minuten noch einmal: ${t.event.title} (${t.person})`); }
  return true;
}
// Jemand hat abgenommen. kind = Anlass des Gesprächs, details = der Text des Anrufs, wenn die App beides mitschickt.
// Klingeln zwei Termine zugleich, gilt nur der angenommene als erledigt. Lässt sich das nicht sagen, bleiben beide offen – lieber einmal zu viel erinnern.
const plainText = (s) => String(s || "").slice(0, 160).replace(/[+\s]+/g, " ").trim();
function onAnswered(phoneId, kind, details = "") {
  const now = env.now(); for (let i = ringing.length - 1; i >= 0; i--) if (now - ringing[i].at > RING) ringing.splice(i, 1);
  if (kind && kind !== "calendar") return;
  const mine = ringing.filter((x) => x.phones.has(phoneId)), text = plainText(details), same = text ? mine.filter((x) => plainText(x.text) === text) : [], one = new Set(mine.map((x) => `${x.key}|${x.person}`)).size === 1;
  for (const r of same.length ? same : one ? mine : []) { acknowledge(r.key, r.person, r.until + DAY); ringing.splice(ringing.indexOf(r), 1); log(`[TERMIN] Anruf angenommen – keine weiteren Erinnerungen (${r.person})`); }
}
// „Erledigt“ in der App. who = Rechte, person = wer es ist. Ohne bekannte Person (Verwaltung im Browser) gilt es für alle.
function ack(id, who, person = typeof who === "string" ? who : null) {
  const f = cal.find(id); if (!f || !cal.sees(f.cal, who)) throw new cal.CalError(404, "Diesen Termin gibt es nicht mehr.");
  acknowledge(evKey(f.cal, f.o), person, startOf(f.o) + 2 * DAY);
  return { ok: true };
}
// Probe aus der Verwaltung
async function test({ how, person } = {}) {
  if (!["notify", "call", "announce"].includes(how)) throw new cal.CalError(400, "Bitte Mitteilung, Anruf oder Durchsage wählen.");
  const now = env.now(), item = { key: "probe@" + now, start: now + 60 * MIN, event: { title: "Probe-Termin", place: "", allDay: false, birthday: false, age: null } };
  if (how === "announce") {
    if (env.quiet(new Date(env.now()))) return { sent: false, how, reason: "Gerade ist Ruhezeit – dann gibt es keine Durchsagen." };
    const r = await env.announce("Erinnerung. " + spoken(item.event, item.start, now)); return { sent: !r?.error, how, reason: r?.error };
  }
  if (!person) throw new cal.CalError(400, "Bitte eine Person auswählen.");
  const r = how === "call" ? await sendCall(item, String(person), now) : await sendNote(item, String(person), now);
  return { sent: !!r.sent, how: r.how, reason: r.reason, ...(r.instead ? { note: `Kein Anruf (${r.instead}) – stattdessen kam eine Mitteilung.` } : {}) };
}

let timer = null;
function start() {
  if (timer) return;
  events.onAnswered(onAnswered);
  timer = setInterval(() => tick().catch((e) => log("[TERMIN] " + e.message)), 20_000); timer.unref();
  setTimeout(() => tick().catch((e) => log("[TERMIN] " + e.message)), 15_000).unref();
}

module.exports = { start, tick, onAction, onAnswered, ack, test, setEnv, reload, textFor };
