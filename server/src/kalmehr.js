// Home Control – © 2026 Niko.T (github.com/niko-apps) · MIT-Lizenz
// Alles rund um den Kalender, was über Anzeigen und Eintragen hinausgeht: Kategorien, Suche, Einblick (was war wann, wie viele Stunden),
// Papierkorb, Einladungen in der Familie und von außen, Fotos zu Terminen, Weitergeben als Kalender-Datei.
"use strict";
const fs = require("fs");
const path = require("path");
const { dataPath, readKept, writeKept, log, randomId } = require("./core");
const ha = require("./ha");
const house = require("./house");
const phones = require("./phones");
const cal = require("./calendar");
const I = require("./ical");
const { CalError } = cal;
const DAY = I.DAY, MIN = I.MIN;

// ---------- Tage und Zeiträume ----------
// Tage sind hier „Mitternacht am Haus“ als Zahl ohne Zeitzone (wie in ical.js). Beide Enden zählen mit.
let uhr = () => Date.now(); const setUhr = (fn) => { uhr = fn || (() => Date.now()); };
const heute = () => I.floorDay(I.toLocal(I.houseZone(), uhr()));
function zeitraum(zeit, von, bis) {
  const h = heute(), d = new Date(h), j = d.getUTCFullYear(), m = d.getUTCMonth(), T = (y, mo, t = 1) => Date.UTC(y, mo, t), mo = h - ((d.getUTCDay() + 6) % 7) * DAY;
  switch (String(zeit || "")) {
    case "heute": return [h, h];
    case "7tage": return [h - 6 * DAY, h];
    case "30tage": return [h - 29 * DAY, h];
    case "jahr": return [T(j, 0), T(j, 11, 31)];
    case "5jahre": return [T(j - 5, m, d.getUTCDate()), h];
    case "kommend": return [h, h + 400 * DAY];
    case "alle": return [h - (cal.KEEP_DAYS - 2) * DAY, h + 400 * DAY];
    case "diesewoche": return [mo, h];
    case "letztewoche": return [mo - 7 * DAY, mo - DAY];
    case "diesermonat": return [T(j, m), h];
    case "letztermonat": return [T(j, m - 1), T(j, m, 0)];
    case "diesesjahr": return [T(j, 0), h];
    case "letztesjahr": return [T(j - 1, 0), T(j - 1, 11, 31)];
    case "frei": {
      const a = I.dayOf(String(von || "")), b = I.dayOf(String(bis || von || "")); if (a == null || b == null) throw new CalError(400, "Bitte Anfang und Ende als Datum angeben (JJJJ-MM-TT).");
      if (b < a) throw new CalError(400, "Das Ende liegt vor dem Anfang."); if (b - a > cal.KEEP_DAYS * DAY) throw new CalError(400, "Dieser Zeitraum ist zu lang."); return [a, b];
    }
    default: throw new CalError(400, "Diesen Zeitraum kenne ich nicht.");
  }
}
const schlicht = (s) => String(s || "").toLowerCase().normalize("NFKD").replace(/[\u0300-\u036f]/g, "").replace(/ß/g, "ss").replace(/\s+/g, " ").trim();
const startAt = (o) => (o.allDay ? cal.dayStart(o.start) : o.start), endAt = (o) => (o.allDay ? cal.dayStart(o.end) : o.end);

// ---------- Kategorien ----------
const KAT = [["arbeit", "Arbeit", "#4C8DDE"], ["privat", "Privat", "#3FA9A5"], ["schule", "Schule", "#C9A227"], ["reise", "Reise", "#E0884A"], ["fitness", "Fitness", "#4FA36B"], ["geburtstag", "Geburtstage", "#B26BC7"], ["feiertag", "Feiertage", "#D9605F"], ["sonstiges", "Sonstiges", "#8A97A8"]];
// Heißt der Kalender schon so, zählt das als Kategorie. „Familie“ ist absichtlich keine: Dort liegt alles Mögliche.
const WORTE = [["arbeit", /\b(arbeit|buro|dienst|schicht(en|plan)?|job|work|office|trabajo|travail|lavoro)\b/], ["privat", /\b(privat|personlich|private|personal)\b/], ["schule", /\b(schule|stundenplan|kita|kindergarten|uni|studium|school|ecole|escuela|scuola)\b/], ["reise", /\b(reisen?|urlaub|travel|trips?|vacation|holiday trip)\b/], ["fitness", /\b(fitness|sport|training|gym|verein)\b/], ["feiertag", /\b(feiertage?|holidays|festivos|jours feries|festivita)\b/], ["geburtstag", /\b(geburtstage?|birthdays?)\b/]];
let katMerk = { rev: -1 };
function kategorien() {
  if (katMerk.rev === cal.revision()) return katMerk.list;
  const eig = cal.load().kat, list = [...KAT.map(([id, name, color]) => { const x = eig.find((k) => k.id === id); return { id, name: x?.name || name, color: x?.color || color, eigen: false, umbenannt: !!x?.name }; }), ...eig.filter((k) => !KAT.some(([id]) => id === k.id)).map((k) => ({ id: k.id, name: k.name, color: k.color, eigen: true, umbenannt: true }))];
  katMerk = { rev: cal.revision(), list, ids: new Set(list.map((k) => k.id)), namen: new Map(list.map((k) => [schlicht(k.name), k.id])) }; return list;
}
function katVon(c, o, title, birthday) {
  kategorien(); const d = cal.load(), gut = (k) => (k && katMerk.ids.has(k) ? k : null);
  return gut(d.eventKat[cal.remindKey(c, o, true)]) || gut(d.eventKat[cal.remindKey(c, o, false)]) || gut(d.titelKat[schlicht(title)]) || (birthday ? "geburtstag" : null) || gut(c.kat) || katMerk.namen.get(schlicht(c.name)) || WORTE.find(([, r]) => r.test(schlicht(c.name)))?.[0] || "sonstiges";
}
cal.setKat(katVon);
const darfKat = (who) => { if (!cal.freieWahl(who) || !cal.load().calendars.some((c) => cal.mayEdit(c, who))) throw new CalError(403, "Du darfst Kategorien nicht ändern."); };
function speichereKategorie({ id, name, color, delete: weg } = {}, who) {
  darfKat(who); const d = cal.load(), n = String(name ?? "").trim().slice(0, 40), f = /^#[0-9a-f]{6}$/i.test(color || "") ? color : null;
  if (!id) {
    if (!n) throw new CalError(400, "Bitte einen Namen für die Kategorie eingeben."); if (kategorien().some((k) => schlicht(k.name) === schlicht(n))) throw new CalError(400, "Diese Kategorie gibt es schon.");
    if (d.kat.length >= 60) throw new CalError(400, "Das sind schon sehr viele Kategorien. Bitte erst eine löschen."); const neu = { id: "k" + randomId(8), name: n, color: f || "#7C83DB" }; d.kat.push(neu); cal.save(); return { ok: true, id: neu.id, kategorien: kategorien() };
  }
  const alt = kategorien().find((k) => k.id === id); if (!alt) throw new CalError(404, "Diese Kategorie gibt es nicht mehr.");
  if (weg) {                                                          // eigene: löschen · eingebaute: wieder wie am Anfang
    d.kat = d.kat.filter((k) => k.id !== id); if (alt.eigen) { for (const e of [d.eventKat, d.titelKat]) for (const k of Object.keys(e)) if (e[k] === id) delete e[k]; for (const c of d.calendars) if (c.kat === id) c.kat = null; }
  } else {
    if (n && kategorien().some((k) => k.id !== id && schlicht(k.name) === schlicht(n))) throw new CalError(400, "Diese Kategorie gibt es schon.");
    let x = d.kat.find((k) => k.id === id); if (!x) d.kat.push(x = { id }); const std = KAT.find(([i]) => i === id); if (n && n !== std?.[1]) x.name = n; else if (n && std) delete x.name; if (f) x.color = f;
  }
  cal.save(); return { ok: true, id, kategorien: kategorien() };
}
// Termine einer Kategorie zuordnen: { ids, kat } · alle = jeder Termin mit diesem Namen, auch künftige · nur = bei einer Serie nur dieser eine · kat null = wieder automatisch
function ordneZu({ ids, id, kat, alle, nur } = {}, who) {
  const d = cal.load(), k = kat == null || kat === "" ? null : String(kat); if (k && !kategorien().some((x) => x.id === k)) throw new CalError(404, "Diese Kategorie gibt es nicht mehr."); let n = 0;
  for (const x of [...new Set((Array.isArray(ids) ? ids : [id]).map(String))].slice(0, 1000)) {
    const f = cal.find(x); if (!f || !cal.sees(f.cal, who)) continue; if (!cal.mayEdit(f.cal, who)) throw new CalError(403, `Du darfst im Kalender „${f.cal.name}“ nichts ändern.`);
    const eins = cal.remindKey(f.cal, f.o, true), tail = eins.slice(cal.keyOf(eins).length);
    for (const g of cal.verbundVon(cal.keyOf(eins)) || [cal.keyOf(eins)]) { if (nur && tail) { if (k) d.eventKat[g + tail] = k; else delete d.eventKat[g + tail]; } else { for (const y of Object.keys(d.eventKat)) if (y === g || y.startsWith(g + "~")) delete d.eventKat[y]; if (k && !alle) d.eventKat[g] = k; } }
    if (alle || !k) { const t = schlicht(cal.toEvent(f.cal, f.o, who).title); if (k && alle) d.titelKat[t] = k; else if (alle) delete d.titelKat[t]; } n++;
  }
  if (!n) throw new CalError(404, "Diesen Termin gibt es nicht mehr. Bitte die Ansicht neu laden."); cal.save(); return { ok: true, n };
}

// ---------- Suche und Einblick ----------
const gehoert = (c, o, wer) => {
  if (!wer) return true; const e = cal.einlOf(c, o); if (wer === "-") return !c.owner;
  return c.owner === wer || !!cal.ownWer(c, o)?.persons.includes(wer) || (e ? e.von === wer || (e.an[wer] && e.an[wer].st !== "nein") : false);
};
function suche({ q = "", wer = "", zeit = "alle", von, bis, kat = "", cal: nur = "" } = {}, who, ich) {
  const [a, b] = zeitraum(zeit, von, bis), worte = schlicht(q).split(" ").filter(Boolean), namen = new Map(kategorien().map((k) => [k.id, schlicht(k.name)])); let l = [];
  if (!worte.length && !kat && !wer) throw new CalError(400, "Bitte ein Wort eingeben.");
  for (const [c, o] of cal.sichtbar(who, ich, cal.dayStart(a), cal.dayStart(b + DAY))) {
    if ((nur && c.id !== nur) || !gehoert(c, o, wer)) continue; const title = cal.field(o, "SUMMARY"), x = schlicht(`${title} ${cal.field(o, "LOCATION")} ${cal.field(o, "DESCRIPTION")} ${worte.length ? (({ url, gaeste }) => url + " " + gaeste.map((g) => g.name + " " + g.mail).join(" "))(cal.angaben(c, o)) : ""}`);
    if (kat || worte.some((w) => !x.includes(w))) { const e = cal.toEvent(c, o, who); if (kat && e.kat !== kat) continue; const y = x + " " + (namen.get(e.kat) || ""); if (worte.some((w) => !y.includes(w))) continue; l.push(e); } else l.push(cal.toEvent(c, o, who));
  }
  l = cal.buendeln(l); const at = (e) => (e.allDay ? cal.dayStart(I.dayOf(e.start)) : Date.parse(e.start)), jetzt = uhr(), kommt = l.filter((e) => (e.allDay ? cal.dayStart(I.dayOf(e.end)) : Date.parse(e.end)) > jetzt).sort((x, y) => at(x) - at(y)), war = l.filter((e) => !kommt.includes(e)).sort((x, y) => at(y) - at(x));
  return { von: I.dateStr(a), bis: I.dateStr(b), n: l.length, kommt: kommt.slice(0, 200), war: war.slice(0, 400), aufgaben: worte.length ? require("./kalaufgaben").suche(worte, who, ich, schlicht).slice(0, 50) : [] };
}
function einblick({ zeit = "diesesjahr", wer = "", von, bis } = {}, who, ich) {
  const [a, b] = zeitraum(zeit, von, bis), t0 = cal.dayStart(a), t1 = cal.dayStart(b + DAY); let l = [];
  for (const [c, o] of cal.sichtbar(who, ich, t0, t1)) if (gehoert(c, o, wer)) { const e = cal.toEvent(c, o, who); e.t = [Math.max(t0, startAt(o)), Math.min(t1, endAt(o))]; l.push(e); }
  l = cal.buendeln(l).sort((x, y) => x.t[0] - y.t[0] || Number(y.allDay) - Number(x.allDay)); const k = new Map(kategorien().map((x) => [x.id, { ...x, n: 0, min: 0, tage: 0 }]));
  for (const e of l) { const z = k.get(e.kat); z.n++; if (e.allDay) z.tage += Math.max(1, Math.round((e.t[1] - e.t[0]) / DAY)); else z.min += Math.max(0, Math.round((e.t[1] - e.t[0]) / MIN)); }
  const sum = (f) => [...k.values()].reduce((s, x) => s + x[f], 0);
  return { von: I.dateStr(a), bis: I.dateStr(b), kategorien: [...k.values()].filter((x) => x.n).sort((x, y) => y.min + y.tage * 480 - (x.min + x.tage * 480) || y.n - x.n), gesamt: { n: sum("n"), min: sum("min"), tage: sum("tage") }, mehr: Math.max(0, l.length - 3000),
    events: l.slice(-3000).map(({ id, cal: c, cals, title, start, end, allDay, place, kat, birthday, age, instance, canEdit }) => ({ id, cal: c, cals, title, start, end, allDay, place, kat, birthday, age, instance, canEdit })), erledigt: require("./kalaufgaben").erledigt(t0, t1, who, ich).slice(0, 500) };
}

// ---------- Papierkorb ----------
const KORB = "calendar_trash.json", KORB_TAGE = 400, KORB_MAX = 1500;
let korb = null;
const laden = () => (korb ??= { items: [], ...(readKept(KORB).value || {}) });
const sichern = () => writeKept(KORB, laden());
function legAb(x) { const k = laden(); k.items.unshift({ id: randomId(12), at: uhr(), ...x }); k.items = k.items.filter((i) => i.at > uhr() - KORB_TAGE * DAY).slice(0, KORB_MAX); sichern(); }
cal.onDelete(({ cal: c, event: e, one, ich, ics, extras, cals }) => {
  if (c.birthdays && !ich) return;                                      // Geburtstags-Kalender räumen Handys gern selbst um
  legAb({ art: "termin", von: ich || null, cal: c.id, calName: c.name, color: c.color, owner: c.owner || null, one: !!one, cals: cals || [c.id], ics, extras,
    event: Object.fromEntries(["uid", "instance", "title", "start", "end", "allDay", "place", "note", "url", "busy", "travel", "repeat", "repeatText", "birthday"].map((k) => [k, e[k]])) });
});
const darfSehen = (i, who, ich) => { if (i.art === "erinnerung") return require("./kalaufgaben").sieht(i.item, who, ich); const c = cal.calendar(i.cal); return c ? cal.sees(c, who) : who === house.ADMIN || (!!ich && (i.von === ich || i.owner === ich)); };
const darfZurueck = (i, who, ich) => { if (i.art === "erinnerung") return require("./kalaufgaben").darf(i.item, who, ich); const c = cal.calendar(i.cal); return c ? cal.edits(c, who) : darfSehen(i, who, ich); };
function papierkorb(who, ich) {
  return { tage: KORB_TAGE, items: laden().items.filter((i) => darfSehen(i, who, ich)).map((i) => ({ id: i.id, art: i.art, at: i.at, von: i.von, darf: darfZurueck(i, who, ich),
    ...(i.art === "erinnerung" ? { title: i.item.title, due: i.item.due, done: !!i.item.done } : { title: i.event.title, start: i.event.start, end: i.event.end, allDay: i.event.allDay, place: i.event.place, repeatText: i.one ? "" : i.event.repeatText, one: i.one, cal: i.cal, calName: cal.calendar(i.cal)?.name || i.calName, color: cal.calendar(i.cal)?.color || i.color, fort: !cal.calendar(i.cal) }) })) };
}
async function holZurueck(i, who, ich, ziel) {
  if (i.art === "erinnerung") return require("./kalaufgaben").zurueck(i.item);
  const c = cal.calendar(ziel || i.cal), e = i.event; if (!c) throw new CalError(409, `Den Kalender „${i.calName}“ gibt es nicht mehr. Bitte einen anderen Kalender auswählen.`);
  cal.freigabe.needEdit(c, who); const alt = `${i.cal}~${cal.hash(e.uid)}`; let neu = null, uid = e.uid;
  const einzeln = async () => { const r = await cal.saveEvent({ cal: c.id, title: e.title, start: e.start, end: e.end, allDay: e.allDay, place: e.place, note: e.note, url: e.url, busy: e.busy, travel: e.travel, repeat: i.one || e.repeat === "custom" ? null : e.repeat }, who, ich); neu = r.event && cal.keyOf(r.event.id); };
  if (!i.ics || cal.typeOf(c) === "ha") await einzeln();
  else {
    const hier = Object.entries(cal.objsOf(c)).find(([, x]) => x.u === uid);
    if (i.one) {
      const next = hier && I.restoreOne(cal.rootOf(c, hier[0], hier[1]), uid, e.instance, i.ics); if (next) { cal.begin(alt); await cal.writeRoot(c, hier[0], next, uid); neu = `${c.id}~${cal.hash(uid)}`; } else await einzeln();
    } else {
      if (hier) throw new CalError(409, `„${e.title}“ steht schon wieder im Kalender.`); let root = I.parse(i.ics); cal.begin(`${c.id}~${cal.hash(uid)}`);
      try { await cal.writeRoot(c, null, root, uid); }
      catch (x) { if (x.status !== 409 && x.status !== 403) throw x; const u = require("crypto").randomUUID(); root = I.parse(i.ics); for (const v of root.comps) if (v.name === "VEVENT") I.setProp(v, "UID", u); uid = u; cal.begin(`${c.id}~${cal.hash(uid)}`); await cal.writeRoot(c, null, root, uid); }      // manche Anbieter merken sich gelöschte Kennungen
      neu = `${c.id}~${cal.hash(uid)}`;
    }
  }
  if (neu) {                                                          // eigene Erinnerungen, Fotos, Kategorie, Einladungen kommen mit zurück
    const d = cal.load(); for (const [x, l] of Object.entries(i.extras || {})) if (cal.EXTRAS.includes(x)) for (const [k, v] of Object.entries(l)) d[x][k.startsWith(alt) ? neu + k.slice(alt.length) : k] ??= v; cal.save();
    if (!i.one) for (const id of (i.cals || []).filter((x) => x !== i.cal)) { const z = cal.calendar(id), f = z && cal.edits(z, who) && cal.finde(neu); if (f) { const n = await cal.kopie(f, z, who).catch(() => null); if (n) cal.verbinde([neu, cal.keyOf(n.id)]); } }
  }
}
async function korbAktion({ ids, was, cal: ziel } = {}, who, ich) {
  const k = laden(), l = k.items.filter((i) => (Array.isArray(ids) ? ids : []).includes(i.id) && darfSehen(i, who, ich)); if (!l.length) throw new CalError(404, "Das liegt nicht mehr im Papierkorb."); let n = 0; const fehler = [];
  for (const i of l) {
    if (!darfZurueck(i, who, ich)) { fehler.push(`„${i.event?.title || i.item?.title}“ darfst du nicht ändern.`); continue; }
    try { if (was === "zurueck") await holZurueck(i, who, ich, ziel); else if (was !== "weg") throw new CalError(400, "Zurückholen oder endgültig löschen?"); k.items = k.items.filter((x) => x !== i); n++; } catch (e) { fehler.push(e.message); }
  }
  if (n) { sichern(); log(`[KALENDER] Papierkorb: ${n} ${was === "zurueck" ? "zurückgeholt" : "endgültig gelöscht"}`); } if (!n) throw new CalError(400, fehler[0]); return { ok: true, n, fehler: [...new Set(fehler)] };
}

// ---------- Einladungen ----------
const TAGE = ["Sonntag", "Montag", "Dienstag", "Mittwoch", "Donnerstag", "Freitag", "Samstag"];
const wannText = (e) => { const d = String(e.start).slice(0, 10), t = I.dayOf(d); return `${TAGE[new Date(t).getUTCDay()]}, ${Number(d.slice(8))}.${Number(d.slice(5, 7))}.${e.allDay ? "" : ` um ${e.start.slice(11, 16)} Uhr`}${e.place ? ` · ${e.place.split("\n")[0].slice(0, 80)}` : ""}`; };
async function nameVon(id) { if (!id) return "der Verwaltung"; let l = []; try { l = await ha.persons(); } catch { /* gerade weg */ } return [...l, ...house.localPersons()].find((p) => p.id === id)?.name || id.replace(/^person\./, ""); }
cal.onInvite(({ event, an, von, key }) => {
  const e = cal.load().einl[key]; if (!e) return; for (const p of an) if (e.an[p]) e.an[p].tok = randomId(12); cal.save();
  (async () => {
    const wer = await nameVon(von);
    for (const p of an) { const tok = e.an[p]?.tok; if (!tok) continue; const r = await phones.notify([p], `✉️ Einladung: ${event.title}`, `Von ${wer} · ${wannText(event)}`, { tag: "homecontrol-einl-" + tok, actions: [["JA", "Zusagen"], ["NEIN", "Absagen"], ["VLT", "Vielleicht"]].map(([k, title]) => ({ action: `HC_CAL_${k}_${tok}`, title })) }); log(`[TERMIN] Einladung an ${p}: ${r.sent ? "raus" : r.reason || "nicht zugestellt"}`); }
  })().catch((x) => log("[TERMIN] Einladung: " + x.message));
});
const WORT = { ja: "zugesagt", nein: "abgesagt", vielleicht: "mit „vielleicht“ geantwortet" };
function setzeAntwort(key, person, st) {
  const e = cal.load().einl[key], a = e?.an[person]; if (!a) return false; const anders = a.st !== st; e.an[person] = { ...a, st, at: uhr() }; cal.save();
  if (anders && e.von && e.von !== person) (async () => { const f = cal.finde(key); await phones.notify([e.von], `${await nameVon(person)} hat ${WORT[st]}`, f ? `${cal.field(f.o, "SUMMARY")} · ${wannText(cal.toEvent(f.cal, f.o, house.ADMIN))}` : "", {}); })().catch(() => {});
  return true;
}
// Knöpfe in der Mitteilung
function onAction(action) {
  const m = /^HC_CAL_(JA|NEIN|VLT)_([a-f0-9]{6,32})$/.exec(String(action)); if (!m) return false;
  for (const [key, e] of Object.entries(cal.load().einl)) for (const [p, a] of Object.entries(e.an)) if (a.tok === m[2]) { setzeAntwort(key, p, { JA: "ja", NEIN: "nein", VLT: "vielleicht" }[m[1]]); log(`[TERMIN] ${p} hat ${WORT[{ JA: "ja", NEIN: "nein", VLT: "vielleicht" }[m[1]]]}`); return true; }
  return false;
}
const adressen = (c) => { const a = cal.account(c.accountId); return a?.type === "caldav" ? [...new Set([...(a.mails || []), ...(/@/.test(a.user || "") ? [a.user.toLowerCase()] : [])])] : []; };
let einlMerk = new Map();
function einladungen(who, ich) {
  const merk = `${who === house.ADMIN ? "*" : who}|${ich}`, st0 = `${cal.revision()}|${Math.floor(uhr() / (10 * MIN))}`, m = einlMerk.get(merk); if (m?.st === st0) return m.r;
  const jetzt = uhr(), l = new Map(), t0 = cal.dayStart(heute() - 90 * DAY), t1 = cal.dayStart(heute() + 400 * DAY);
  for (const [c, o] of cal.sichtbar(who, ich, t0, t1, { auchNein: true })) {
    const f = cal.einlOf(c, o); if (!f && !o.haEvent && !I.propsOf(o.ev, "ATTENDEE").length) continue; const w = cal.angaben(c, o); if (!f && !w.gaeste.length) continue;
    const meine = !c.owner || !ich || c.owner === ich ? adressen(c) : [], ich2 = w.gaeste.find((g) => meine.includes(g.mail)); let x = null;
    if (ich && f?.an[ich]) x = { art: "erhalten", st: f.an[ich].st, von: f.von, familie: true };
    else if (w.orga && ich2 && !meine.includes(w.orga.mail)) x = { art: "erhalten", st: ich2.st, vonName: w.orga.name || w.orga.mail, familie: false };
    else if ((f && (!ich || f.von === ich)) || (w.gaeste.length && (!w.orga || meine.includes(w.orga.mail)) && (!c.owner || !ich || c.owner === ich))) { const raus = !!w.orga && !!cal.account(c.accountId)?.sendet; x = { art: f || raus ? "gesendet" : "selbst", teilen: !!w.gaeste.length && !raus }; }
    if (!x) continue; const key = cal.verbundKey(cal.keyOf(cal.idOf(c, o))), alt = l.get(key), vorbei = endAt(o) <= jetzt; if (alt && (!alt.vorbei || (vorbei && alt.at > startAt(o)))) continue;
    l.set(key, { ...x, at: startAt(o), vorbei, event: cal.toEvent(c, o, who) });
  }
  const items = [...l.values()].sort((a, b) => a.vorbei - b.vorbei || (a.vorbei ? b.at - a.at : a.at - b.at)), r = { items, offen: items.filter((i) => i.art === "erhalten" && i.st === "offen" && !i.vorbei).length };
  if (einlMerk.size > 50) einlMerk.clear(); einlMerk.set(merk, { st: st0, r }); return r;
}
async function antworte({ id, st } = {}, who, ich) {
  if (!["ja", "nein", "vielleicht"].includes(st)) throw new CalError(400, "Bitte Ja, Nein oder Vielleicht wählen."); const key = cal.keyOf(id);
  if (ich) for (const k of cal.verbundVon(key) || [key]) if (setzeAntwort(k, ich, st)) return { ok: true };
  const f = cal.find(id); if (!f || !cal.sees(f.cal, who)) throw new CalError(404, "Diesen Termin gibt es nicht mehr. Bitte die Ansicht neu laden."); cal.freigabe.needEdit(f.cal, who);
  const next = f.o.haEvent ? null : I.answer(cal.rootOf(f.cal, f.o.path, cal.objsOf(f.cal)[f.o.path]), I.value(f.o.ev, "UID"), adressen(f.cal), st); if (!next) throw new CalError(400, "Zu diesem Termin gibt es keine Einladung für dich.");
  await cal.writeRoot(f.cal, f.o.path, next, f.o.uid); log(`[KALENDER] Einladung beantwortet: ${WORT[st]}`); return { ok: true };
}

// ---------- Fotos ----------
const FOTOS = () => dataPath("kalenderfotos"), FOTO_MAX = 8, ART = [[/^\xff\xd8\xff/, "jpeg"], [/^\x89PNG/, "png"], [/^RIFF[\s\S]{4}WEBP/, "webp"]];
function bild(v, max) {
  const m = /^data:image\/(?:jpeg|jpg|png|webp);base64,([A-Za-z0-9+/=]+)$/.exec(String(v || "")), b = m && Buffer.from(m[1], "base64"); if (!b?.length || !ART.some(([r]) => r.test(b.subarray(0, 16).toString("latin1")))) throw new CalError(400, "Das ist kein Foto, das ich lesen kann (JPG, PNG oder WebP).");
  if (b.length > max) throw new CalError(400, "Das Foto ist zu groß."); return b;
}
const fotoKeys = (id) => { const key = cal.keyOf(id); return cal.verbundVon(key) || [key]; };
function darfFoto(id, who, ich, aendern) {
  const f = cal.find(id), da = f && (cal.sees(f.cal, who) || (!aendern && ich && cal.eingeladen(f.cal, f.o).includes(ich))); if (!da) throw new CalError(404, "Diesen Termin gibt es nicht mehr. Bitte die Ansicht neu laden.");
  if (aendern && !cal.mayEdit(f.cal, who)) throw new CalError(403, `Du darfst im Kalender „${f.cal.name}“ nichts ändern.`); return f;
}
function fotoDazu({ id, bild: gross, klein } = {}, who, ich) {
  darfFoto(id, who, ich, true); const d = cal.load(), keys = fotoKeys(id); if ((d.fotos[keys[0]] || []).length >= FOTO_MAX) throw new CalError(400, `Höchstens ${FOTO_MAX} Fotos je Termin.`);
  const g = bild(gross, 2_600_000), k = bild(klein, 250_000), n = randomId(16); fs.mkdirSync(FOTOS(), { recursive: true }); fs.writeFileSync(path.join(FOTOS(), n + ".g"), g); fs.writeFileSync(path.join(FOTOS(), n + ".k"), k);
  for (const x of keys) d.fotos[x] = [...(d.fotos[x] || []), n]; cal.save(); return { ok: true, fotos: d.fotos[keys[0]] };
}
function fotoWeg({ id, foto } = {}, who, ich) { darfFoto(id, who, ich, true); const d = cal.load(); for (const x of fotoKeys(id)) if (d.fotos[x]) { d.fotos[x] = d.fotos[x].filter((f) => f !== foto); if (!d.fotos[x].length) delete d.fotos[x]; } cal.save(); return { ok: true, fotos: d.fotos[fotoKeys(id)[0]] || [] }; }
function foto({ id, foto: n, gross } = {}, who, ich) {
  darfFoto(id, who, ich, false); if (!/^[a-f0-9]{8,40}$/.test(String(n)) || !fotoKeys(id).some((k) => cal.load().fotos[k]?.includes(n))) throw new CalError(404, "Dieses Foto gibt es nicht mehr."); let b; try { b = fs.readFileSync(path.join(FOTOS(), n + (gross ? ".g" : ".k"))); } catch { throw new CalError(404, "Dieses Foto gibt es nicht mehr."); }
  return { bild: `data:image/${ART.find(([r]) => r.test(b.subarray(0, 16).toString("latin1")))?.[1] || "jpeg"};base64,${b.toString("base64")}` };
}
// Einmal am Tag: Fotos löschen, die zu keinem Termin und zu nichts im Papierkorb mehr gehören
function putzen() {
  let l; try { l = fs.readdirSync(FOTOS()); } catch { return 0; } const da = new Set([...Object.values(cal.load().fotos), ...laden().items.flatMap((i) => Object.values(i.extras?.fotos || {}))].flat()); let n = 0;
  for (const f of l) { const p = path.join(FOTOS(), f); if (!da.has(f.replace(/\.[gk]$/, "")) && Date.now() - fs.statSync(p).mtimeMs > DAY) { fs.unlinkSync(p); n++; } } return n;
}

// Für die Speicher-Übersicht (speicher.js)
const korbZeilen = () => laden().items.map((i) => ({ at: i.at, bytes: Buffer.byteLength(JSON.stringify(i)), k: i.id }));
const korbVergiss = (ids) => { const k = laden(), d = new Set(ids); k.items = k.items.filter((i) => !d.has(i.id)); sichern(); };
function fotoZeilen() { const l = new Map(); try { for (const f of fs.readdirSync(FOTOS())) { const s = fs.statSync(path.join(FOTOS(), f)), k = f.replace(/\.[gk]$/, ""), x = l.get(k) || { at: s.mtimeMs, bytes: 0, k }; x.bytes += s.size; l.set(k, x); } } catch { /* noch keine */ } return [...l.values()]; }
function fotoVergiss(ids) {
  const d = new Set(ids), c = cal.load(); for (const [k, l] of Object.entries(c.fotos)) { c.fotos[k] = l.filter((f) => !d.has(f)); if (!c.fotos[k].length) delete c.fotos[k]; } cal.save();
  for (const f of ids) for (const e of [".g", ".k"]) fs.rmSync(path.join(FOTOS(), f + e), { force: true });
}

// ---------- Weitergeben ----------
// Termine als Kalender-Datei (.ics) für andere Apps. Gäste-Adressen und Angaben, die nur Home Control braucht, bleiben draußen.
function datei({ ids, serie } = {}, who, ich) {
  const out = I.parse("BEGIN:VCALENDAR\r\nVERSION:2.0\r\nPRODID:-//Home Control//DE\r\nCALSCALE:GREGORIAN\r\nEND:VCALENDAR\r\n"), zonen = new Set(), da = new Set(); let name = "", n = 0;
  for (const id of [...new Set((Array.isArray(ids) ? ids : []).map(String))].slice(0, 500)) {
    const f = cal.find(id); if (!f || !(cal.sees(f.cal, who) || (ich && cal.eingeladen(f.cal, f.o).includes(ich)))) continue; const e = cal.toEvent(f.cal, f.o, who); let root;
    if (f.o.haEvent || (f.o.series && !serie)) root = I.create(cal.changes({ title: e.title, start: e.start, end: e.end, allDay: e.allDay, place: e.place, note: e.note, url: e.url, busy: e.busy })).root;
    else { const k = f.cal.id + f.o.uid; if (da.has(k)) continue; da.add(k); root = I.clone(cal.rootOf(f.cal, f.o.path, cal.objsOf(f.cal)[f.o.path])); root.comps = root.comps.filter((c) => c.name !== "VEVENT" || I.value(c, "UID") === f.o.uid); }
    for (const c of root.comps) {
      if (c.name === "VTIMEZONE") { const z = I.value(c, "TZID"); if (!zonen.has(z)) { zonen.add(z); out.comps.unshift(c); } }
      else if (c.name === "VEVENT") { c.props = c.props.filter((p) => !/^(ATTENDEE|ORGANIZER|X-HC-.*|ATTACH)$/.test(p.name)); c.comps = c.comps.filter((x) => x.name !== "VALARM"); out.comps.push(c); }
    }
    name ||= e.title; n++;
  }
  if (!n) throw new CalError(404, "Diesen Termin gibt es nicht mehr. Bitte die Ansicht neu laden.");
  return { name: (n === 1 ? name.replace(/[^\p{L}\p{N} _-]+/gu, "").trim().slice(0, 60) : "") || "Termine", n, ics: I.serialize(out) };
}

let timer = null;
function start() { if (timer) return; timer = setInterval(() => { try { putzen(); } catch (e) { log("[KALENDER] Fotos: " + e.message); } }, DAY); timer.unref(); setTimeout(() => { try { putzen(); } catch { /* morgen wieder */ } }, 10 * MIN).unref(); }
function reload() { korb = null; katMerk = { rev: -1 }; einlMerk = new Map(); }
module.exports = { start, reload, setUhr, zeitraum, kategorien, speichereKategorie, ordneZu, suche, einblick, legAb, papierkorb, korbAktion, einladungen, antworte, onAction, fotoDazu, fotoWeg, foto, putzen, korbZeilen, korbVergiss, fotoZeilen, fotoVergiss, datei, schlicht };
