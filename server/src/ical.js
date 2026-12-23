// Home Control – © 2026 Niko.T (github.com/niko-apps) · MIT-Lizenz
// Kalender-Dateien (iCalendar, „.ics“) lesen und schreiben, Wiederholungen auflösen, Zeitzonen umrechnen.
// Rein rechnend: kein Netz, keine Dateien. Was wir nicht verstehen (Erinnerungen, Teilnehmer, X-…), bleibt beim Ändern Wort für Wort erhalten.
//
// Zeiten gibt es hier in zwei Formen (beides Millisekunden):
//   „utc“   = echter Zeitpunkt
//   „lokal“ = Wanduhr-Zeit in der Zeitzone des Termins, abgelegt so, als wäre sie UTC. Damit wird bei Wiederholungen gerechnet –
//             so bleibt „jeden Montag 18:00“ auch nach der Zeitumstellung 18:00.
"use strict";
const crypto = require("crypto");

const MIN = 60_000, HOUR = 60 * MIN, DAY = 24 * HOUR;
const p2 = (n) => String(n).padStart(2, "0"), p4 = (n) => String(n).padStart(4, "0");
const mod = (a, b) => ((a % b) + b) % b;
const floorDay = (t) => t - mod(t, DAY);
const WD = ["SU", "MO", "TU", "WE", "TH", "FR", "SA"];
const dow = (t) => mod(Math.floor(t / DAY) + 4, 7);           // 0 = Sonntag (1.1.1970 war ein Donnerstag)

// ---------- Text → Bausteine ----------
// Bytes → Text. Manche Programme trennen lange Zeilen mitten in einem Umlaut: darum erst die Zeilen zusammensetzen, dann übersetzen.
function decode(buf) {
  if (typeof buf === "string") return buf;
  const joined = Buffer.from(Buffer.from(buf).toString("latin1").replace(/\r?\n[ \t]/g, ""), "latin1");
  try { return new TextDecoder("utf-8", { fatal: true }).decode(joined); } catch { return new TextDecoder("windows-1252").decode(joined); }
}
// Bytes → Text zum Aufheben: Gültiges UTF-8 bleibt, wie es ist. Sonst (Umlaut auf zwei Zeilen verteilt, alter Zeichensatz) wird die Datei neu geschrieben.
function keepText(buf) {
  try { return new TextDecoder("utf-8", { fatal: true, ignoreBOM: true }).decode(buf); } catch { try { return serialize(parse(buf)); } catch { return Buffer.from(buf).toString("utf8"); } }
}
function lines(text) {
  return String(text).replace(/^\uFEFF/, "").replace(/\r\n?/g, "\n").replace(/\n[ \t]/g, "").split("\n");
}
// Eine Zeile: NAME;PARAM=wert;PARAM="wert mit : und ;":Inhalt
function parseLine(raw, quotes = true) {
  let i = 0, q = false;
  const parts = []; let from = 0;
  for (; i < raw.length; i++) {
    const c = raw[i];
    if (c === '"') q = quotes && !q;
    else if (!q && (c === ";" || c === ":")) { parts.push(raw.slice(from, i)); from = i + 1; if (c === ":") break; }
  }
  if (i >= raw.length) return q ? parseLine(raw, false) : null;      // ein einzelnes Anführungszeichen: ohne Rücksicht darauf lesen, damit die Zeile nicht verloren geht
  const params = {};
  for (const s of parts.slice(1)) {
    const eq = s.indexOf("="); if (eq < 1) continue;
    const v = s.slice(eq + 1).replace(/"/g, "").replace(/\^(n|'|\^)/g, (_, x) => (x === "n" ? "\n" : x === "'" ? '"' : "^"));
    params[s.slice(0, eq).toUpperCase()] = v;
  }
  return { name: parts[0].trim().toUpperCase(), params, value: raw.slice(i + 1), raw };
}
const comp = (name, props = [], comps = []) => ({ name, props, comps });

// Ganze Datei lesen → Baum. Stehen mehrere Kalender in einer Datei, werden sie zusammengelegt.
function parse(input) {
  const root = comp("VCALENDAR"); let seen = false, again = false;
  const stack = [];
  for (const raw of lines(decode(input))) {
    if (!raw.trim()) continue;
    const p = parseLine(raw); if (!p) continue;
    if (p.name === "BEGIN") {
      const n = p.value.trim().toUpperCase();
      if (n === "VCALENDAR" && !stack.length) { stack.push(root); again = seen; seen = true; continue; }
      if (!stack.length) continue;
      if (stack.length > 20) throw new Error("Die Kalender-Datei ist beschädigt (zu tief verschachtelt).");
      const c = comp(n); stack[stack.length - 1].comps.push(c); stack.push(c);
    } else if (p.name === "END") {
      const n = p.value.trim().toUpperCase(), at = stack.map((c) => c.name).lastIndexOf(n);
      if (at >= 0) stack.length = at;
    } else if (stack.length) {
      const c = stack[stack.length - 1];
      if (again && c === root && root.props.some((x) => x.name === p.name)) continue;      // zweiter Kalender in derselben Datei
      c.props.push(p);
    }
  }
  if (!seen) throw new Error("Das ist keine Kalender-Datei (iCalendar).");
  return root;
}

// ---------- Bausteine → Text ----------
// Zeilen höchstens 75 Bytes lang, ohne ein Zeichen (Umlaut, Emoji) zu zerteilen.
function fold(line) {
  if (Buffer.byteLength(line) <= 75) return line;
  let out = "", n = 0;
  for (const ch of line) {
    const b = Buffer.byteLength(ch);
    if (n + b > 75) { out += "\r\n "; n = 1; }
    out += ch; n += b;
  }
  return out;
}
const paramText = (v) => { const s = String(v).replace(/\^/g, "^^").replace(/\n/g, "^n").replace(/"/g, "^'"); return /[:;,]/.test(s) ? `"${s}"` : s; };
function lineOf(p) {
  if (p.raw != null) return p.raw;
  return p.name + Object.entries(p.params || {}).map(([k, v]) => `;${k}=${paramText(v)}`).join("") + ":" + p.value;
}
function write(c, out) {
  out.push("BEGIN:" + c.name);
  for (const p of c.props) out.push(fold(lineOf(p)));
  for (const k of c.comps) write(k, out);
  out.push("END:" + c.name);
  return out;
}
const serialize = (root) => write(root, []).join("\r\n") + "\r\n";
const clone = (c) => ({ name: c.name, props: c.props.map((p) => ({ ...p, params: { ...p.params } })), comps: c.comps.map(clone) });

const esc = (s) => String(s).replace(/\\/g, "\\\\").replace(/\r\n?|\n/g, "\\n").replace(/([;,])/g, "\\$1");
const unesc = (s) => String(s).replace(/\\([\s\S])/g, (_, c) => (c === "n" || c === "N" ? "\n" : c));

const prop = (c, name) => c.props.find((p) => p.name === name) || null;
const propsOf = (c, name) => c.props.filter((p) => p.name === name);
const text = (c, name) => { const p = prop(c, name); return p ? unesc(p.value).trim() : ""; };
const value = (c, name) => prop(c, name)?.value.trim() || "";
// Eine Eigenschaft an ihrer Stelle ersetzen (oder anhängen); null = entfernen.
function setProp(c, name, val, params = {}) {
  const at = c.props.findIndex((p) => p.name === name);
  const rest = c.props.filter((p, i) => p.name !== name || i === at);
  if (val == null) { c.props = rest.filter((p) => p.name !== name); return; }
  const n = { name, params, value: String(val) };
  if (at < 0) rest.push(n); else rest[rest.findIndex((p) => p.name === name)] = n;
  c.props = rest;
}

// ---------- Zeitzonen ----------
// Windows-/Outlook-Namen → übliche Namen (Unicode CLDR „windowsZones“)
const WINDOWS = Object.fromEntries(`Dateline Standard Time=Etc/GMT+12|UTC-11=Etc/GMT+11|Aleutian Standard Time=America/Adak|Hawaiian Standard Time=Pacific/Honolulu|Marquesas Standard Time=Pacific/Marquesas|Alaskan Standard Time=America/Anchorage|UTC-09=Etc/GMT+9|Pacific Standard Time (Mexico)=America/Tijuana|UTC-08=Etc/GMT+8|Pacific Standard Time=America/Los_Angeles|US Mountain Standard Time=America/Phoenix|Mountain Standard Time (Mexico)=America/Mazatlan|Mountain Standard Time=America/Denver|Yukon Standard Time=America/Whitehorse|Central America Standard Time=America/Guatemala|Central Standard Time=America/Chicago|Easter Island Standard Time=Pacific/Easter|Central Standard Time (Mexico)=America/Mexico_City|Canada Central Standard Time=America/Regina|SA Pacific Standard Time=America/Bogota|Eastern Standard Time (Mexico)=America/Cancun|Eastern Standard Time=America/New_York|Haiti Standard Time=America/Port-au-Prince|Cuba Standard Time=America/Havana|US Eastern Standard Time=America/Indiana/Indianapolis|Turks And Caicos Standard Time=America/Grand_Turk|Paraguay Standard Time=America/Asuncion|Atlantic Standard Time=America/Halifax|Venezuela Standard Time=America/Caracas|Central Brazilian Standard Time=America/Cuiaba|SA Western Standard Time=America/La_Paz|Pacific SA Standard Time=America/Santiago|Newfoundland Standard Time=America/St_Johns|Tocantins Standard Time=America/Araguaina|E. South America Standard Time=America/Sao_Paulo|SA Eastern Standard Time=America/Cayenne|Argentina Standard Time=America/Argentina/Buenos_Aires|Greenland Standard Time=America/Nuuk|Montevideo Standard Time=America/Montevideo|Magallanes Standard Time=America/Punta_Arenas|Saint Pierre Standard Time=America/Miquelon|Bahia Standard Time=America/Bahia|UTC-02=Etc/GMT+2|Azores Standard Time=Atlantic/Azores|Cape Verde Standard Time=Atlantic/Cape_Verde|UTC=UTC|Coordinated Universal Time=UTC|GMT Standard Time=Europe/London|Greenwich Standard Time=Atlantic/Reykjavik|Sao Tome Standard Time=Africa/Sao_Tome|Morocco Standard Time=Africa/Casablanca|W. Europe Standard Time=Europe/Berlin|Central Europe Standard Time=Europe/Budapest|Romance Standard Time=Europe/Paris|Central European Standard Time=Europe/Warsaw|W. Central Africa Standard Time=Africa/Lagos|Jordan Standard Time=Asia/Amman|GTB Standard Time=Europe/Bucharest|Middle East Standard Time=Asia/Beirut|Egypt Standard Time=Africa/Cairo|E. Europe Standard Time=Europe/Chisinau|Syria Standard Time=Asia/Damascus|West Bank Standard Time=Asia/Hebron|South Africa Standard Time=Africa/Johannesburg|FLE Standard Time=Europe/Kiev|Israel Standard Time=Asia/Jerusalem|South Sudan Standard Time=Africa/Juba|Kaliningrad Standard Time=Europe/Kaliningrad|Sudan Standard Time=Africa/Khartoum|Libya Standard Time=Africa/Tripoli|Namibia Standard Time=Africa/Windhoek|Arabic Standard Time=Asia/Baghdad|Turkey Standard Time=Europe/Istanbul|Arab Standard Time=Asia/Riyadh|Belarus Standard Time=Europe/Minsk|Russian Standard Time=Europe/Moscow|E. Africa Standard Time=Africa/Nairobi|Iran Standard Time=Asia/Tehran|Arabian Standard Time=Asia/Dubai|Astrakhan Standard Time=Europe/Astrakhan|Azerbaijan Standard Time=Asia/Baku|Russia Time Zone 3=Europe/Samara|Mauritius Standard Time=Indian/Mauritius|Saratov Standard Time=Europe/Saratov|Georgian Standard Time=Asia/Tbilisi|Volgograd Standard Time=Europe/Volgograd|Caucasus Standard Time=Asia/Yerevan|Afghanistan Standard Time=Asia/Kabul|West Asia Standard Time=Asia/Tashkent|Qyzylorda Standard Time=Asia/Qyzylorda|Ekaterinburg Standard Time=Asia/Yekaterinburg|Pakistan Standard Time=Asia/Karachi|India Standard Time=Asia/Kolkata|Sri Lanka Standard Time=Asia/Colombo|Nepal Standard Time=Asia/Kathmandu|Central Asia Standard Time=Asia/Bishkek|Bangladesh Standard Time=Asia/Dhaka|Omsk Standard Time=Asia/Omsk|Myanmar Standard Time=Asia/Yangon|SE Asia Standard Time=Asia/Bangkok|Altai Standard Time=Asia/Barnaul|W. Mongolia Standard Time=Asia/Hovd|North Asia Standard Time=Asia/Krasnoyarsk|N. Central Asia Standard Time=Asia/Novosibirsk|Tomsk Standard Time=Asia/Tomsk|China Standard Time=Asia/Shanghai|North Asia East Standard Time=Asia/Irkutsk|Singapore Standard Time=Asia/Singapore|W. Australia Standard Time=Australia/Perth|Taipei Standard Time=Asia/Taipei|Ulaanbaatar Standard Time=Asia/Ulaanbaatar|Aus Central W. Standard Time=Australia/Eucla|Transbaikal Standard Time=Asia/Chita|Tokyo Standard Time=Asia/Tokyo|North Korea Standard Time=Asia/Pyongyang|Korea Standard Time=Asia/Seoul|Yakutsk Standard Time=Asia/Yakutsk|Cen. Australia Standard Time=Australia/Adelaide|AUS Central Standard Time=Australia/Darwin|E. Australia Standard Time=Australia/Brisbane|AUS Eastern Standard Time=Australia/Sydney|West Pacific Standard Time=Pacific/Port_Moresby|Tasmania Standard Time=Australia/Hobart|Vladivostok Standard Time=Asia/Vladivostok|Lord Howe Standard Time=Australia/Lord_Howe|Bougainville Standard Time=Pacific/Bougainville|Russia Time Zone 10=Asia/Srednekolymsk|Magadan Standard Time=Asia/Magadan|Norfolk Standard Time=Pacific/Norfolk|Sakhalin Standard Time=Asia/Sakhalin|Central Pacific Standard Time=Pacific/Guadalcanal|Russia Time Zone 11=Asia/Kamchatka|New Zealand Standard Time=Pacific/Auckland|UTC+12=Etc/GMT-12|Fiji Standard Time=Pacific/Fiji|Chatham Islands Standard Time=Pacific/Chatham|UTC+13=Etc/GMT-13|Tonga Standard Time=Pacific/Tongatapu|Samoa Standard Time=Pacific/Apia|Line Islands Standard Time=Pacific/Kiritimati`
  .split("|").map((x) => { const i = x.indexOf("="); return [x.slice(0, i).toLowerCase(), x.slice(i + 1)]; }));

const UTC = { id: "UTC", offset: () => 0 };
const zoneCache = new Map();

// Zeitzone nach üblichem Namen („Europe/Berlin“), berechnet aus den Daten in Node. Unbekannt → null.
function iana(name) {
  const n = String(name || "").trim();
  if (!/^[A-Za-z][A-Za-z0-9_+\-/]{1,60}$/.test(n)) return null;
  if (/^(utc|gmt|z|etc\/(utc|gmt|zulu|universal)|zulu)$/i.test(n)) return UTC;
  if (zoneCache.has(n)) return zoneCache.get(n);
  let z = null;
  try {
    const f = new Intl.DateTimeFormat("en-US", { timeZone: n, hourCycle: "h23", year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit", second: "2-digit" });
    const raw = (utc) => { const m = f.format(utc).match(/\d+/g).map(Number); return Date.UTC(m[2], m[0] - 1, m[1], m[3], m[4], m[5]) - Math.floor(utc / 1000) * 1000; };
    raw(Date.now());
    z = tableZone(f.resolvedOptions().timeZone, (y) => {
      const list = [], end = Date.UTC(y + 1, 0, 2);
      let t = Date.UTC(y - 1, 11, 31), off = raw(t);
      list.push({ from: -Infinity, off });
      while (t < end) {                                         // alle 10 Tage nachsehen, einen Wechsel dann genau eingrenzen
        const n2 = Math.min(end, t + 10 * DAY), o2 = raw(n2);
        if (o2 !== off) { let lo = t, hi = n2; while (hi - lo > 1000) { const m = Math.floor((lo + hi) / 2000) * 1000; if (raw(m) === off) lo = m; else hi = m; } list.push({ from: hi, off: o2 }); off = o2; }
        t = n2;
      }
      return list;
    });
  } catch { z = null; }
  zoneCache.set(n, z);
  return z;
}
// Zeitzone aus einer Jahres-Tabelle der Umstellungen
function tableZone(id, build) {
  const years = new Map();
  return { id, offset(utc) {
    const y = Math.max(1000, Math.min(3000, new Date(utc).getUTCFullYear() || 1970));
    let list = years.get(y);
    if (!list) { list = build(y); years.set(y, list); }
    let off = list[0].off;
    for (const e of list) { if (e.from <= utc) off = e.off; else break; }
    return off;
  } };
}
const offsetOf = (s) => { const m = /^([+-])(\d{2})(\d{2})(\d{2})?$/.exec(String(s).trim()); return m ? (m[1] === "-" ? -1 : 1) * (m[2] * HOUR + m[3] * MIN + (m[4] || 0) * 1000) : null; };
// Zeitzone aus der mitgelieferten Beschreibung (VTIMEZONE)
function definedZone(tz) {
  const obs = tz.comps.filter((c) => c.name === "STANDARD" || c.name === "DAYLIGHT").map((c) => {
    const at = parseTime(value(c, "DTSTART")), to = offsetOf(value(c, "TZOFFSETTO")), from = offsetOf(value(c, "TZOFFSETFROM"));
    if (!at || to == null) return null;
    const rule = parseRule(value(c, "RRULE"));
    if (rule?.until) { const u = parseTime(rule.until); rule.untilLocal = u ? (u.utc ? u.local + (from ?? to) : u.local) : Infinity; }
    return { start: at.local, from: from ?? to, to, rule, dates: propsOf(c, "RDATE").flatMap((p) => p.value.split(",")).map((v) => parseTime(v)?.local).filter((v) => v != null) };
  }).filter(Boolean);
  if (!obs.length) return null;
  const first = obs.reduce((a, b) => (b.start < a.start ? b : a));
  return tableZone(value(tz, "TZID") || "eigene", (y) => {
    const a = Date.UTC(y - 2, 0, 1), b = Date.UTC(y + 1, 11, 31), on = [];
    for (const o of obs) for (const t of [...(o.rule ? ruleTimes(o.rule, o.start, a, b) : [o.start]), ...o.dates]) if (t <= b) on.push({ from: t - o.from, off: o.to });
    on.sort((x, z) => x.from - z.from);
    return [{ from: -Infinity, off: first.from }, ...on];
  });
}
// Zeitzone eines Termins: bekannter Name → Windows-Name → langer Pfad („/…/Europe/Berlin“) → Beschreibung in der Datei → Zeitzone des Hauses
const zonesOfFile = new WeakMap();
function zoneFor(tzid, root) {
  if (!tzid) return null;
  let m = root && zonesOfFile.get(root); if (root && !m) zonesOfFile.set(root, m = new Map());
  if (m?.has(tzid)) return m.get(tzid);
  const id = String(tzid).trim(), seg = id.split("/").filter(Boolean);
  let z = iana(id) || iana(WINDOWS[id.toLowerCase()]);
  for (let n = 3; !z && n >= 2; n--) if (seg.length > n - 1 && id.startsWith("/")) z = iana(seg.slice(-n).join("/"));
  if (!z && root) {
    const tz = root.comps.find((c) => c.name === "VTIMEZONE" && value(c, "TZID") === id);
    if (tz) z = iana(value(tz, "X-LIC-LOCATION")) || definedZone(tz);
  }
  z = z || houseZone();
  m?.set(tzid, z);
  return z;
}
let houseCache = { key: null, at: 0, zone: UTC };
function houseZone() {
  const key = process.env.TZ || "";
  if (houseCache.key !== key || Date.now() - houseCache.at > 10 * MIN) houseCache = { key, at: Date.now(), zone: iana(Intl.DateTimeFormat().resolvedOptions().timeZone) || UTC };
  return houseCache.zone;
}

const toLocal = (zone, utc) => utc + zone.offset(utc);
// Wanduhr → Zeitpunkt. Doppelte Stunde (Herbst): die erste. Fehlende Stunde (Frühjahr): eine Stunde weiter – so will es die Norm (RFC 5545).
function toUtc(zone, local) {
  const before = zone.offset(local - zone.offset(local) - DAY), after = zone.offset(local - zone.offset(local) + DAY);
  if (before === after && zone.offset(local - before) === before) return local - before;
  if (zone.offset(local - before) === before) return local - before;
  if (zone.offset(local - after) === after) return local - after;
  return local - before;
}

// ---------- Zeitangaben ----------
// "20261224" · "20261224T180000" · "20261224T180000Z" → { date, utc, local }
function parseTime(v) {
  const m = /^(\d{4})(\d{2})(\d{2})(?:T(\d{2})(\d{2})(\d{2})?(Z)?)?$/i.exec(String(v || "").trim());
  if (!m) return null;
  const [, y, mo, d, h, mi, s, z] = m;
  if (mo < 1 || mo > 12 || d < 1 || d > 31 || h > 24 || mi > 59) return null;
  const dt = new Date(0); dt.setUTCFullYear(+y, mo - 1, +d); dt.setUTCHours(+(h || 0), +(mi || 0), Math.min(59, +(s || 0)));
  if (Number.isNaN(dt.getTime())) return null;
  return { date: h === undefined, utc: !!z, local: dt.getTime() };
}
const ymd = (t) => { const d = new Date(t); return p4(d.getUTCFullYear()) + p2(d.getUTCMonth() + 1) + p2(d.getUTCDate()); };
const dateStr = (t) => { const s = ymd(t); return `${s.slice(0, 4)}-${s.slice(4, 6)}-${s.slice(6)}`; };
const compact = (t) => { const d = new Date(t); return `${ymd(t)}T${p2(d.getUTCHours())}${p2(d.getUTCMinutes())}${p2(d.getUTCSeconds())}`; };
const stamp = (utc) => compact(utc) + "Z";
// Zeitpunkt als ISO-Text mit dem Zeitabstand des Hauses: 2026-12-24T18:00:00+01:00
function isoIn(zone, utc) {
  const off = zone.offset(utc), l = new Date(utc + off).toISOString().slice(0, 19), a = Math.abs(off) / MIN;
  return `${l}${off < 0 ? "-" : "+"}${p2(Math.floor(a / 60))}:${p2(Math.round(a % 60))}`;
}
// Dauer „P1DT2H“ → { days, ms }
function parseDuration(v) {
  const m = /^([+-])?P(?:(\d+)W)?(?:(\d+)D)?(?:T(?:(\d+)H)?(?:(\d+)M)?(?:(\d+)S)?)?$/i.exec(String(v || "").trim());
  if (!m) return null;
  const n = (i) => Number(m[i] || 0), sign = m[1] === "-" ? -1 : 1;
  return sign * (n(2) * 7 * DAY + n(3) * DAY + n(4) * HOUR + n(5) * MIN + n(6) * 1000);
}
// Zeit-Eigenschaft (DTSTART …) → { allDay, zone, local, utc, form: "date"|"utc"|"tz"|"float" }
function timeOf(p, root, val = p?.value) {
  const t = p && parseTime(val); if (!t) return null;
  if (t.date) return { allDay: true, zone: null, local: t.local, utc: null, form: "date" };
  if (t.utc) return { allDay: false, zone: UTC, local: t.local, utc: t.local, form: "utc" };
  const zone = zoneFor(p.params.TZID, root) || houseZone();
  return { allDay: false, zone, local: t.local, utc: toUtc(zone, t.local), form: p.params.TZID ? "tz" : "float" };
}

// ---------- Wiederholungen ----------
function parseRule(v) {
  if (!v) return null;
  const o = {}; for (const part of String(v).toUpperCase().split(";")) { const [k, x] = part.split("="); if (k && x != null) o[k.trim()] = x.trim(); }
  if (!/^(DAILY|WEEKLY|MONTHLY|YEARLY)$/.test(o.FREQ || "")) return o.FREQ ? { freq: o.FREQ, unknown: true } : null;
  const nums = (s, lo, hi) => (s ? s.split(",").map(Number).filter((n) => Number.isInteger(n) && n !== 0 && n >= lo && n <= hi) : []);
  const pos = (s, hi) => (s ? s.split(",").map(Number).filter((n) => Number.isInteger(n) && n >= 0 && n <= hi) : []);
  return {
    freq: o.FREQ, interval: Math.max(1, Math.min(10000, parseInt(o.INTERVAL, 10) || 1)), count: o.COUNT ? Math.max(1, parseInt(o.COUNT, 10) || 1) : null, until: o.UNTIL || null,
    byday: (o.BYDAY || "").split(",").map((x) => /^([+-]?\d{1,2})?(SU|MO|TU|WE|TH|FR|SA)$/.exec(x)).filter(Boolean).map((m) => ({ n: Number(m[1] || 0), d: WD.indexOf(m[2]) })),
    bymonthday: nums(o.BYMONTHDAY, -31, 31), bymonth: nums(o.BYMONTH, 1, 12), byyearday: nums(o.BYYEARDAY, -366, 366), byweekno: nums(o.BYWEEKNO, -53, 53), bysetpos: nums(o.BYSETPOS, -366, 366),
    byhour: pos(o.BYHOUR, 23), byminute: pos(o.BYMINUTE, 59), wkst: Math.max(0, WD.indexOf(o.WKST || "MO")),
  };
}
const monthLen = (y, m) => new Date(Date.UTC(y, m + 1, 0)).getUTCDate();
const dayMs = (y, m, d) => Date.UTC(y, m, d);
function nth(first, len, { n, d }) {                             // „zweiter Montag“ / „letzter Freitag“ / alle Montage ab „first“ über „len“ Tage
  const a = first + mod(d - dow(first), 7) * DAY, z = first + len * DAY, all = [];
  for (let t = a; t < z; t += 7 * DAY) all.push(t);
  if (!n) return all;
  const x = n > 0 ? all[n - 1] : all[all.length + n]; return x === undefined ? [] : [x];
}
function monthDays(r, y, m, day) {
  const len = monthLen(y, m), first = dayMs(y, m, 1);
  const byDay = r.byday.length ? [...new Set(r.byday.flatMap((b) => nth(first, len, b)))] : null;
  if (r.bymonthday.length) {
    const list = [...new Set(r.bymonthday.map((n) => (n > 0 ? n : len + n + 1)).filter((n) => n >= 1 && n <= len))].map((n) => first + (n - 1) * DAY);
    return byDay ? list.filter((t) => byDay.includes(t)) : list;
  }
  return byDay || (day <= len ? [first + (day - 1) * DAY] : []);
}
// Tage eines Zeitabschnitts (Nummer k) → { from: Beginn des Abschnitts, days: [...] }
function period(r, start, k) {
  const day0 = floorDay(start), s = new Date(day0), y0 = s.getUTCFullYear(), m0 = s.getUTCMonth(), d0 = s.getUTCDate();
  const inMonth = (t) => !r.bymonth.length || r.bymonth.includes(new Date(t).getUTCMonth() + 1);
  const isDay = (t) => !r.byday.length || r.byday.some((b) => b.d === dow(t));
  const isMonthday = (t) => { if (!r.bymonthday.length) return true; const d = new Date(t), len = monthLen(d.getUTCFullYear(), d.getUTCMonth()); return r.bymonthday.some((n) => (n > 0 ? n : len + n + 1) === d.getUTCDate()); };
  if (r.freq === "DAILY") { const t = day0 + k * r.interval * DAY; return { from: t, days: inMonth(t) && isMonthday(t) && isDay(t) ? [t] : [] }; }
  if (r.freq === "WEEKLY") {
    const w = day0 - mod(dow(day0) - r.wkst, 7) * DAY + k * r.interval * 7 * DAY;
    const ds = r.byday.length ? [...new Set(r.byday.map((b) => b.d))] : [dow(day0)];
    return { from: w, days: ds.map((d) => w + mod(d - r.wkst, 7) * DAY).filter(inMonth) };
  }
  if (r.freq === "MONTHLY") {
    const i = y0 * 12 + m0 + k * r.interval, y = Math.floor(i / 12), m = mod(i, 12);
    return { from: dayMs(y, m, 1), days: !r.bymonth.length || r.bymonth.includes(m + 1) ? monthDays(r, y, m, d0) : [] };
  }
  const y = y0 + k * r.interval, first = dayMs(y, 0, 1), len = (dayMs(y + 1, 0, 1) - first) / DAY;
  let days;
  if (r.byyearday.length) days = r.byyearday.map((n) => (n > 0 ? n : len + n + 1)).filter((n) => n >= 1 && n <= len).map((n) => first + (n - 1) * DAY).filter((t) => inMonth(t) && isMonthday(t) && isDay(t));
  else if (r.byweekno.length) {
    const wk1 = (yy) => { const j4 = dayMs(yy, 0, 4); return j4 - mod(dow(j4) - r.wkst, 7) * DAY; }, w1 = wk1(y), n = Math.round((wk1(y + 1) - w1) / (7 * DAY));
    const ds = r.byday.length ? r.byday.map((b) => b.d) : [dow(day0)];
    days = r.byweekno.map((x) => (x > 0 ? x : n + x + 1)).filter((x) => x >= 1 && x <= n).flatMap((x) => ds.map((d) => w1 + (x - 1) * 7 * DAY + mod(d - r.wkst, 7) * DAY)).filter(inMonth);
  } else if (r.bymonth.length) days = r.bymonth.flatMap((m) => monthDays(r, y, m - 1, d0));
  else if (r.bymonthday.length) days = Array.from({ length: 12 }, (_, m) => monthDays(r, y, m, d0)).flat();
  else if (r.byday.length) days = r.byday.flatMap((b) => nth(first, len, b));
  else days = d0 <= monthLen(y, m0) ? [dayMs(y, m0, d0)] : [];
  return { from: r.byweekno.length ? first - 7 * DAY : first, days };
}
// Alle Beginn-Zeiten (lokal) einer Regel zwischen from und to. Ohne COUNT wird direkt in die Nähe von „from“ gesprungen – auch eine
// tägliche Serie von 2005 ist sofort fertig. Der erste Termin (start) zählt immer mit. Feste Obergrenze gegen Endlos-Schleifen.
let work = 0;                                                       // geprüfte Möglichkeiten dieser Datei: Eine böswillige Regel darf den Server nicht aufhalten
const WORK_RULE = 200_000, WORK_FILE = 3_000_000;
function ruleTimes(r, start, from, to) {
  const until = Math.min(r.untilLocal ?? Infinity, to), out = [];
  if (start > to || start > (r.untilLocal ?? Infinity)) return start >= from && start <= to ? [start] : [];
  if (start >= from) out.push(start);
  if (r.unknown) return out;
  const tod = mod(start, DAY), step = { DAILY: DAY, WEEKLY: 7 * DAY, MONTHLY: 31 * DAY, YEARLY: 366 * DAY }[r.freq] * r.interval;
  const hours = r.byhour.length ? r.byhour : [Math.floor(tod / HOUR)], mins = r.byminute.length ? r.byminute : [Math.floor((tod % HOUR) / MIN)], sec = tod % MIN;
  const times = r.byhour.length || r.byminute.length ? hours.flatMap((h) => mins.map((m) => h * HOUR + m * MIN + sec)) : [tod];
  let n = 1, done = 0, k = r.count ? 0 : Math.max(0, Math.floor((from - start) / step) - 1);
  for (let i = 0; i < 200_000; i++, k++) {
    const p = period(r, start, k);
    if (p.from > until) break;
    const w = 1 + p.days.length * times.length; done += w; work += w; if (done > WORK_RULE || work > WORK_FILE) break;
    let set = p.days.length ? [...new Set(p.days.flatMap((d) => times.map((t) => d + t)))].sort((a, b) => a - b) : [];
    if (r.bysetpos.length && set.length) set = [...new Set(r.bysetpos.map((x) => (x > 0 ? set[x - 1] : set[set.length + x])))].filter((x) => x !== undefined).sort((a, b) => a - b);
    for (const t of set) {
      if (t <= start) continue;
      if (t > until) return out;
      if (r.count && ++n > r.count) return out;
      if (t >= from) { out.push(t); if (out.length >= 20_000) return out; }
    }
  }
  return out;
}

// ---------- Termine einer Datei ----------
// Zusammengehörige Teile je Kennung (UID): Serie + geänderte einzelne Vorkommen.
const STAMPS = ["DTSTAMP", "LAST-MODIFIED", "CREATED", "SEQUENCE"];      // ändern sich bei manchen Abos mit jedem Abruf
const groupCache = new WeakMap();
function groups(root) {
  let g = groupCache.get(root); if (g) return g;
  g = new Map();
  for (const ev of root.comps) {
    if (ev.name !== "VEVENT") continue;
    const uid = value(ev, "UID") || "ohne-" + crypto.createHash("sha1").update(serialize({ ...ev, props: ev.props.filter((p) => !STAMPS.includes(p.name)) })).digest("hex").slice(0, 20);
    let x = g.get(uid); if (!x) g.set(uid, x = { uid, masters: [], overrides: [] });
    (prop(ev, "RECURRENCE-ID") ? x.overrides : x.masters).push(ev);
  }
  groupCache.set(root, g);
  return g;
}
const cancelled = (ev) => value(ev, "STATUS").toUpperCase() === "CANCELLED";
// Zeiten eines Termins. dur = Dauer; bei gleicher Zeitzone für Anfang und Ende nach Wanduhr (Nachtschicht 22–6 Uhr bleibt 22–6 Uhr).
function span(ev, root) {
  const s = timeOf(prop(ev, "DTSTART"), root); if (!s) return null;
  const e = timeOf(prop(ev, "DTEND"), root), d = parseDuration(value(ev, "DURATION"));
  let dur, exact = false;
  if (e && e.allDay === s.allDay) { if (s.allDay || e.zone.id === s.zone.id) dur = e.local - s.local; else { dur = e.utc - s.utc; exact = true; } }
  else if (d != null) dur = d;
  else dur = s.allDay ? DAY : 0;
  if (s.allDay) dur = Math.max(DAY, Math.round(dur / DAY) * DAY);
  return { ...s, dur: Math.max(0, dur), exact };
}
const endOf = (s, local, utc) => { if (s.allDay) return local + s.dur; if (s.exact) return utc + s.dur; const e = toUtc(s.zone, local + s.dur); return e < utc ? utc + s.dur : e; };
const keyOf = (s, local) => (s.allDay ? ymd(local) : stamp(toUtc(s.zone, local)));
function ruleOf(ev, s) {
  const r = parseRule(value(ev, "RRULE")); if (!r || !r.until) return r;
  const u = parseTime(r.until);
  r.untilLocal = !u ? Infinity : u.date ? u.local + DAY - 1 : u.utc && !s.allDay ? toLocal(s.zone, u.local) : s.allDay ? floorDay(u.local) + DAY - 1 : u.local;
  return r;
}
const listTimes = (ev, name, root) => propsOf(ev, name).flatMap((p) => p.value.split(",").map((v) => {
  const [a, b] = v.trim().split("/"), t = timeOf(p, root, a); if (!t) return null;
  if (b) { const d = parseDuration(b), e = timeOf(p, root, b); t.dur = d ?? (e ? e.local - t.local : null); }
  return t;
}).filter(Boolean));
// Zeitangabe einer Ausnahme (EXDATE, RECURRENCE-ID) → Wanduhr-Zeit der Serie s. Fehlt die Zeitzone, ist die der Serie gemeint;
// steht nur ein Datum da, gilt die Uhrzeit der Serie.
const slotOf = (s, t) => (s.allDay ? floorDay(t.local) : t.allDay ? t.local + mod(s.local, DAY) : t.form === "float" ? t.local : toLocal(s.zone, t.utc));
const sameSlot = (s, local, t) => (s.allDay || t.allDay ? floorDay(slotOf(s, t)) === floorDay(local) : toUtc(s.zone, slotOf(s, t)) === toUtc(s.zone, local));
const slotKey = (s, t) => (s ? keyOf(s, slotOf(s, t)) : t.allDay ? ymd(t.local) : stamp(t.utc));
const isSeries = (ev) => !!(prop(ev, "RRULE") || prop(ev, "RDATE"));

// Vorkommen aller Termine zwischen zwei Zeitpunkten (from einschließlich, to ausschließlich).
// → [{ uid, ev, master, root, key, series, allDay, start, end }] · start/end: bei Ganztags lokale Tage, sonst utc
function occurrences(root, from, to, { only = null, zone = houseZone() } = {}) {
  work = 0; const out = [], dayFrom = toLocal(zone, from), dayTo = toLocal(zone, to);
  const hit = (allDay, a, b) => (allDay ? a < dayTo && b > dayFrom : a < to && (b > from || (a === b && a >= from)));
  for (const g of groups(root).values()) {
    if (only && g.uid !== only) continue;
    const many = g.masters.length > 1;      // fehlerhafte Abos: viele einzelne Termine mit derselben Kennung
    for (const ev of g.masters) {
      if (cancelled(ev)) continue;
      const s = span(ev, root); if (!s) continue;
      const push = (local, key, dur) => {
        const utc = s.allDay ? null : toUtc(s.zone, local), a = s.allDay ? local : utc, b = endOf(dur == null ? s : { ...s, dur }, local, utc);
        if (hit(s.allDay, a, b)) out.push({ uid: many ? `${g.uid}#${keyOf(s, s.local)}` : g.uid, ev, master: ev, root, key, series: key != null, allDay: s.allDay, start: a, end: b });
      };
      if (!isSeries(ev)) { push(s.local, null); continue; }
      const a = (s.allDay ? dayFrom : from) - s.dur - 2 * DAY, b = (s.allDay ? dayTo : to) + 2 * DAY, rule = ruleOf(ev, s);
      const times = new Map((rule ? ruleTimes(rule, s.local, a, b) : s.local >= a && s.local <= b ? [s.local] : []).map((t) => [t, null]));
      for (const t of listTimes(ev, "RDATE", root)) { const l = slotOf(s, t); if (l >= a && l <= b && !times.has(l)) times.set(l, t.dur ?? null); }
      const skip = [...listTimes(ev, "EXDATE", root), ...g.overrides.map((o) => timeOf(prop(o, "RECURRENCE-ID"), root)).filter(Boolean)];
      const skipDays = new Set(), skipUtc = new Set();
      for (const t of skip) if (s.allDay || t.allDay) skipDays.add(floorDay(slotOf(s, t))); else skipUtc.add(toUtc(s.zone, slotOf(s, t)));
      for (const [local, dur] of [...times].sort((x, y) => x[0] - y[0])) {
        if (skipDays.has(floorDay(local)) || (!s.allDay && skipUtc.has(toUtc(s.zone, local)))) continue;
        push(local, keyOf(s, local), dur);
      }
    }
    const ms = g.overrides.length && g.masters[0] ? span(g.masters[0], root) : null;
    for (const ev of g.overrides) {
      if (cancelled(ev)) continue;
      const s = span(ev, root), rid = timeOf(prop(ev, "RECURRENCE-ID"), root); if (!s || !rid) continue;
      const a = s.allDay ? s.local : s.utc, b = endOf(s, s.local, s.utc), master = g.masters[0] || null;
      if (hit(s.allDay, a, b)) out.push({ uid: g.uid, ev, master, root, key: slotKey(ms, rid), series: true, allDay: s.allDay, start: a, end: b });
    }
  }
  return out;
}
// Frühester Beginn und spätestes Ende (utc, null = ohne Ende) – damit man beim Suchen nicht jede Datei öffnen muss.
function bounds(root) {
  let lo = Infinity, hi = -Infinity;
  for (const g of groups(root).values()) for (const ev of [...g.masters, ...g.overrides]) {
    const s = span(ev, root); if (!s) continue;
    const a = s.allDay ? s.local : s.utc; lo = Math.min(lo, a - DAY);
    if (!isSeries(ev)) { hi = Math.max(hi, endOf(s, s.local, s.utc) + DAY); continue; }
    const r = ruleOf(ev, s), rd = listTimes(ev, "RDATE", root);
    for (const t of rd) { hi = Math.max(hi, t.local + s.dur + 2 * DAY); lo = Math.min(lo, t.local - 2 * DAY); }
    hi = !r ? Math.max(hi, a + s.dur + DAY) : r.untilLocal != null && r.untilLocal !== Infinity ? Math.max(hi, r.untilLocal + s.dur + 2 * DAY) : r.count ? Math.max(hi, lastOf(r, s) + s.dur + 2 * DAY) : Infinity;
  }
  return lo === Infinity ? null : [lo, hi === Infinity ? null : hi];
}
const lastOf = (r, s) => { const l = ruleTimes(r, s.local, s.local, s.local + 60 * 366 * DAY); return r.unknown || l.length >= r.count ? l[l.length - 1] : Infinity; };

// ---------- Wiederholung für die Oberfläche ----------
// → null · { freq, interval, days, until, count } · "custom" (gibt es, lässt sich hier aber nicht einfach darstellen)
function repeatOf(ev, root) {
  if (!ev || !isSeries(ev)) return null;
  const s = span(ev, root), r = s && ruleOf(ev, s);
  if (!r || r.unknown || propsOf(ev, "RRULE").length > 1 || prop(ev, "RDATE") || prop(ev, "EXRULE")) return "custom";
  if (r.byyearday.length || r.byweekno.length || r.bysetpos.length || r.byhour.length || r.byminute.length || r.byday.some((b) => b.n)) return "custom";
  const d = new Date(s.local), only = (l, v) => !l.length || (l.length === 1 && l[0] === v);
  let freq = r.freq.toLowerCase(), days = [];
  const week = () => ["MO", "TU", "WE", "TH", "FR", "SA", "SU"].filter((x) => r.byday.some((b) => WD[b.d] === x));
  if (r.freq === "DAILY") { if (r.bymonth.length || r.bymonthday.length || (r.byday.length && r.interval > 1)) return "custom"; if (r.byday.length) { freq = "weekly"; days = week(); } }
  else if (r.freq === "WEEKLY") { if (r.bymonth.length || (r.wkst !== 1 && r.interval > 1 && r.byday.length > 1)) return "custom"; days = r.byday.length ? week() : [WD[dow(s.local)]]; }
  else if (r.freq === "MONTHLY") { if (r.byday.length || r.bymonth.length || !only(r.bymonthday, d.getUTCDate())) return "custom"; }
  else if (r.byday.length || !only(r.bymonth, d.getUTCMonth() + 1) || !only(r.bymonthday, d.getUTCDate())) return "custom";
  let until = null;
  if (r.untilLocal != null && r.untilLocal !== Infinity) until = dateStr(!s.allDay && mod(r.untilLocal, DAY) < mod(s.local, DAY) ? r.untilLocal - DAY : r.untilLocal);
  return { freq, interval: r.interval, days, until, count: r.count };
}
const sameRepeat = (a, b) => a && b && a !== "custom" && b !== "custom" && a.freq === b.freq && Number(a.interval || 1) === Number(b.interval || 1) && (a.until || null) === (b.until || null) && (Number(a.count) || null) === (Number(b.count) || null)
  && (a.freq !== "weekly" || JSON.stringify([...(a.days || [])].sort()) === JSON.stringify([...(b.days || [])].sort()));

const DE_DAY = ["Sonntag", "Montag", "Dienstag", "Mittwoch", "Donnerstag", "Freitag", "Samstag"], DE_MONTH = ["Januar", "Februar", "März", "April", "Mai", "Juni", "Juli", "August", "September", "Oktober", "November", "Dezember"];
const und = (l) => (l.length < 2 ? l.join("") : l.slice(0, -1).join(", ") + " und " + l[l.length - 1]);
const ordinal = (n) => (n === -1 ? "letzten" : n === -2 ? "vorletzten" : n < 0 ? `${-n}.-letzten` : ["", "ersten", "zweiten", "dritten", "vierten", "fünften"][n] || n + ".");
function repeatText(ev, root) {
  if (!ev || !isSeries(ev)) return "";
  const s = span(ev, root), r = s && ruleOf(ev, s); if (!r) return "An mehreren einzelnen Tagen";
  if (r.unknown) return "Eigene Wiederholung";
  const every = { DAILY: ["Jeden Tag", "Tage"], WEEKLY: ["Jede Woche", "Wochen"], MONTHLY: ["Jeden Monat", "Monate"], YEARLY: ["Jedes Jahr", "Jahre"] }[r.freq];
  let t = r.interval === 1 ? every[0] : `Alle ${r.interval} ${every[1]}`;
  const sorted = [...r.byday].sort((a, b) => mod(a.d - 1, 7) - mod(b.d - 1, 7)), d = new Date(s.local);
  const workdays = sorted.length === 5 && sorted.every((b) => !b.n && b.d >= 1 && b.d <= 5);
  if (r.bysetpos.length && r.byday.length) t += workdays ? ` am ${und(r.bysetpos.map(ordinal))} Werktag` : ` am ${und(r.bysetpos.map(ordinal))} ${und(sorted.map((b) => DE_DAY[b.d]))}`;
  else if (workdays) t = r.interval === 1 ? "Jeden Werktag" : t + " an Werktagen";
  else if (r.byday.length) t += " am " + und(sorted.map((b) => (b.n ? ordinal(b.n) + " " : "") + DE_DAY[b.d]));
  else if (r.freq === "WEEKLY") t += " am " + DE_DAY[dow(s.local)];
  if (r.bymonthday.length) t += " am " + und(r.bymonthday.map((n) => (n > 0 ? n + "." : n === -1 ? "letzten Tag" : `${-n}.-letzten Tag`)));
  else if (r.freq === "MONTHLY" && !r.byday.length) t += ` am ${d.getUTCDate()}.`;
  if (r.freq === "YEARLY" && !r.byday.length && !r.bymonthday.length && !r.byyearday.length && !r.byweekno.length) t += ` am ${d.getUTCDate()}. ${DE_MONTH[(r.bymonth[0] || d.getUTCMonth() + 1) - 1]}`;
  else if (r.bymonth.length) t += ` im ${und(r.bymonth.map((m) => DE_MONTH[m - 1]))}`;
  const x = repeatOf(ev, root), until = x && x !== "custom" ? x.until : r.untilLocal != null && r.untilLocal !== Infinity ? dateStr(r.untilLocal) : null;
  if (until) t += `, bis ${until.slice(8)}.${until.slice(5, 7)}.${until.slice(0, 4)}`;
  if (r.count) t += `, ${r.count}-mal`;
  return t;
}
// Eingabe aus der Oberfläche prüfen → sauberes Objekt oder null
function cleanRepeat(r) {
  if (r == null || r === "") return null;
  if (r === "custom") return "custom";
  if (!["daily", "weekly", "monthly", "yearly"].includes(r.freq)) throw new Error("Diese Wiederholung kenne ich nicht.");
  const until = r.until ? String(r.until).slice(0, 10) : null;
  if (until && dayOf(until) == null) throw new Error("Das Enddatum der Wiederholung ist ungültig.");
  return { freq: r.freq, interval: Math.max(1, Math.min(400, Math.round(Number(r.interval) || 1))), days: r.freq === "weekly" ? [...new Set((Array.isArray(r.days) ? r.days : []).map((d) => String(d).toUpperCase()).filter((d) => WD.includes(d)))] : [],
    until, count: until || !r.count ? null : Math.max(1, Math.min(100_000, Math.round(Number(r.count) || 1))) };
}
const dayOf = (s) => { const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(String(s || "")); const t = m && parseTime(m[1] + m[2] + m[3]); return t && dateStr(t.local) === s ? t.local : null; };
function ruleText(r, s) {
  const p = ["FREQ=" + r.freq.toUpperCase()]; if (r.interval > 1) p.push("INTERVAL=" + r.interval);
  if (r.days?.length) p.push("BYDAY=" + r.days.join(","));
  if (r.until) { const d = dayOf(r.until); if (d < floorDay(s.local)) throw new Error("Die Wiederholung endet vor dem ersten Termin."); p.push("UNTIL=" + (s.allDay ? ymd(d) : stamp(toUtc(s.zone, d + DAY - 1000)))); }
  else if (r.count) p.push("COUNT=" + r.count);
  return p.join(";");
}

// ---------- Termine anlegen und ändern ----------
// Zeit-Angabe der Änderung: { allDay: true, day } (lokaler Tag) oder { allDay: false, utc }
function timeProp(s) {
  if (s.allDay) return { value: ymd(s.local), params: { VALUE: "DATE" } };
  if (s.form === "utc" || s.zone === UTC) return { value: compact(s.local) + "Z", params: {} };
  if (s.form === "float") return { value: compact(s.local), params: {} };
  return { value: compact(s.local), params: { TZID: s.tzid || s.zone.id } };
}
const setTime = (ev, name, s) => { const t = timeProp(s); setProp(ev, name, t.value, t.params); };
function bump(ev, now) {
  setProp(ev, "DTSTAMP", stamp(now)); setProp(ev, "LAST-MODIFIED", stamp(now));
  setProp(ev, "SEQUENCE", String((parseInt(value(ev, "SEQUENCE"), 10) || 0) + 1));
}
// Beschreibung der Zeitzone (VTIMEZONE) für die Datei erzeugen, wenn sie fehlt
function ensureZone(root, zone, tzid, at) {
  if (!tzid || zone === UTC || root.comps.some((c) => c.name === "VTIMEZONE" && value(c, "TZID") === tzid)) return;
  const y = new Date(at).getUTCFullYear() - 1, off = (o) => { const a = Math.abs(o) / MIN; return (o < 0 ? "-" : "+") + p2(Math.floor(a / 60)) + p2(a % 60); };
  const changes = (yy) => { const l = []; let o = zone.offset(Date.UTC(yy, 0, 1)); for (let t = Date.UTC(yy, 0, 1); t < Date.UTC(yy + 1, 0, 1); t += HOUR) { const n = zone.offset(t); if (n !== o) { l.push({ utc: t, from: o, to: n, local: t + o }); o = n; } } return l; };
  const tz = comp("VTIMEZONE", [{ name: "TZID", params: {}, value: tzid }]), list = changes(y);
  const part = (name, c, rule) => comp(name, [{ name: "DTSTART", params: {}, value: compact(c.local) }, { name: "TZOFFSETFROM", params: {}, value: off(c.from) }, { name: "TZOFFSETTO", params: {}, value: off(c.to) }, ...(rule ? [{ name: "RRULE", params: {}, value: rule }] : [])]);
  if (!list.length) { const o = zone.offset(at); tz.comps.push(part("STANDARD", { local: Date.UTC(1970, 0, 1), from: o, to: o })); }
  else {
    const low = Math.min(...list.map((c) => c.to)), later = Array.from({ length: 6 }, (_, i) => changes(y + i + 1));
    for (const [i, c] of list.entries()) {
      const d = new Date(c.local), m = d.getUTCMonth(), len = monthLen(d.getUTCFullYear(), m), wd = dow(c.local), n = Math.ceil(d.getUTCDate() / 7);
      const rules = [...(d.getUTCDate() > len - 7 ? [-1] : []), n].map((k) => parseRule(`FREQ=YEARLY;BYMONTH=${m + 1};BYDAY=${k}${WD[wd]}`));
      const fits = rules.find((r) => later.every((l, j) => l[i] && l.length === list.length && period(r, c.local, j + 1).days[0] + mod(c.local, DAY) === l[i].local));
      const name = c.to === low ? "STANDARD" : "DAYLIGHT";
      if (fits) tz.comps.push(part(name, c, `FREQ=YEARLY;BYMONTH=${m + 1};BYDAY=${fits.byday[0].n}${WD[wd]}`));
      else for (const x of [c, ...later.map((l) => l[i]).filter(Boolean)]) tz.comps.push(part(x.to === low ? "STANDARD" : "DAYLIGHT", x));
    }
  }
  root.comps.unshift(tz);
}
// Neue Zeiten in der Zeitzone des Termins (oder des Hauses) → { allDay, zone, form, tzid, local, dur }
function target(change, base, house) {
  const allDay = change.start.allDay, end = change.end;
  if (allDay) { const a = change.start.day, b = end?.allDay ? end.day : null; return { allDay, zone: null, form: "date", local: a, dur: Math.max(DAY, b != null ? b - a : DAY) }; }
  const keep = base && !base.allDay, zone = keep ? base.zone : house, form = keep ? base.form : zone === UTC ? "utc" : "tz", tzid = keep ? base.tzid : zone.id;
  const a = toLocal(zone, change.start.utc), b = end && !end.allDay ? toLocal(zone, end.utc) : a + HOUR;
  if (b < a) throw new Error("Das Ende liegt vor dem Anfang.");
  return { allDay, zone, form, tzid, local: a, dur: b - a };
}
function setSpan(ev, s) { setTime(ev, "DTSTART", s); setProp(ev, "DURATION", null); setTime(ev, "DTEND", { ...s, local: s.local + s.dur }); }
function firstDay(s, days) {                                      // „jeden Dienstag“, Beginn an einem Montag → der erste Termin ist am Dienstag
  if (!days?.length) return s;
  let l = s.local; for (let i = 0; i < 7 && !days.includes(WD[dow(l)]); i++) l += DAY;
  return { ...s, local: l };
}
function setTexts(ev, ch, old = null) {
  const put = (field, name, extra) => {
    if (ch[field] === undefined) return;
    const now = text(ev, name), neu = String(ch[field] ?? "").trim();
    if (now === neu || (old && now !== old[field])) return;        // gleich geblieben – oder dieses einzelne Vorkommen hat bewusst einen eigenen Text
    setProp(ev, name, neu ? esc(neu) : null); if (extra) setProp(ev, extra, null);
  };
  put("title", "SUMMARY"); put("place", "LOCATION", "X-APPLE-STRUCTURED-LOCATION"); put("note", "DESCRIPTION", "X-ALT-DESC");
  if (ch.birthYear !== undefined) setProp(ev, "X-HC-BIRTHYEAR", ch.birthYear ? String(ch.birthYear) : null);
  // Weitere Angaben: Link, „beschäftigt“, Wegezeit (so, wie Apple sie schreibt), Gäste. Ein einzelnes Vorkommen mit eigener Angabe behält sie.
  const own = (read, k) => old && JSON.stringify(read(ev)) !== JSON.stringify(old[k]);
  if (ch.url !== undefined && !own(urlOf, "url")) setProp(ev, "URL", ch.url || null, { VALUE: "URI" });
  if (ch.busy !== undefined && !own(busyOf, "busy")) setProp(ev, "TRANSP", ch.busy ? "OPAQUE" : "TRANSPARENT");
  if (ch.travel !== undefined && !own(travelOf, "travel")) { setProp(ev, TRAVEL, ch.travel ? `PT${ch.travel}M` : null, { VALUE: "DURATION" }); if (!ch.travel) for (const n of ["X-APPLE-TRAVEL-START", "X-APPLE-TRAVEL-ADVISORY-BEHAVIOR"]) setProp(ev, n, null); }
  if (ch.guests !== undefined && !own((e) => guestsOf(e).map((g) => g.mail), "guests")) setGuests(ev, ch.guests, ch.orga);
}
const TRAVEL = "X-APPLE-TRAVEL-DURATION";
const urlOf = (ev) => value(ev, "URL");
const busyOf = (ev) => value(ev, "TRANSP").toUpperCase() !== "TRANSPARENT";
const travelOf = (ev) => { const d = parseDuration(value(ev, TRAVEL)); return d > 0 ? Math.min(1440, Math.round(d / MIN)) : 0; };
const mailOf = (p) => { const m = /^mailto:(.+)$/i.exec(p?.value.trim() || ""); let s = m ? m[1] : p?.params.EMAIL || ""; try { s = decodeURIComponent(s); } catch { /* so lassen */ } return s.trim().toLowerCase(); };
const PART = { ACCEPTED: "ja", DECLINED: "nein", TENTATIVE: "vielleicht" }, PARTS = { ja: "ACCEPTED", nein: "DECLINED", vielleicht: "TENTATIVE" };
const personOf = (p) => ({ name: String(p.params.CN || "").replace(/^"|"$/g, ""), mail: mailOf(p), st: PART[String(p.params.PARTSTAT || "").toUpperCase()] || "offen" });
const orgaOf = (ev) => { const p = prop(ev, "ORGANIZER"); return p ? personOf(p) : null; };
// Gäste ohne die Person, die einlädt
const guestsOf = (ev) => { const o = orgaOf(ev)?.mail; return propsOf(ev, "ATTENDEE").map(personOf).filter((g) => (g.mail || g.name) && g.mail !== o); };
function setGuests(ev, list, orga) {
  const had = new Map(propsOf(ev, "ATTENDEE").map((p) => [mailOf(p), p])), me = orgaOf(ev)?.mail || orga?.mail || null; ev.props = ev.props.filter((p) => p.name !== "ATTENDEE");
  if (!list.length) { setProp(ev, "ORGANIZER", null); return; }
  const cn = (n) => (n ? { CN: n } : {}), line = (g, x) => ({ name: "ATTENDEE", params: { ...cn(g.name), CUTYPE: "INDIVIDUAL", ...x }, value: "mailto:" + g.mail });
  if (me) { if (!prop(ev, "ORGANIZER")) setProp(ev, "ORGANIZER", "mailto:" + me, cn(orga?.name)); ev.props.push(had.get(me) || line({ name: orga?.name, mail: me }, { ROLE: "CHAIR", PARTSTAT: "ACCEPTED" })); }
  for (const g of list) if (g.mail !== me) ev.props.push(had.get(g.mail) || line(g, { ROLE: "REQ-PARTICIPANT", PARTSTAT: "NEEDS-ACTION", RSVP: "TRUE" }));
}
// Auf eine erhaltene Einladung antworten: st = ja | nein | vielleicht, mails = eigene Adressen
function answer(rootIn, uid, mails, st, { now = Date.now() } = {}) {
  const root = clone(rootIn), g = group(root, uid); let n = 0;
  for (const ev of [...g.masters, ...g.overrides]) for (const p of propsOf(ev, "ATTENDEE")) if (mails.includes(mailOf(p))) { p.params.PARTSTAT = PARTS[st]; delete p.params.RSVP; delete p.raw; n++; setProp(ev, "DTSTAMP", stamp(now)); }
  return n ? done(root) : null;
}
// Gelöschtes Vorkommen einer Serie zurückholen: Ausnahme streichen, ein eigener Eintrag (own = Text) kommt wieder dazu. → null, wenn es die Serie so nicht mehr gibt
function restoreOne(rootIn, uid, key, own = null, { now = Date.now() } = {}) {
  const root = clone(rootIn), g = groups(root).get(uid), master = g?.masters[0]; if (!master || !isSeries(master)) return null;
  const s = baseOf(master, root), local = localOfKey(s, key); let n = 0;
  master.props = master.props.flatMap((p) => {
    if (p.name !== "EXDATE") return [p];
    const left = p.value.split(",").filter((v) => { const t = timeOf(p, root, v), hit = !!t && sameSlot(s, local, t); if (hit) n++; return !hit; });
    return left.length ? [{ name: p.name, params: p.params, value: left.join(",") }] : [];
  });
  if (!n) return null;
  if (own) { try { const r = parse(own), ev = overrideAt({ overrides: r.comps.filter((c) => c.name === "VEVENT" && value(c, "UID") === uid && prop(c, "RECURRENCE-ID")) }, r, s, local); if (ev) root.comps.splice(root.comps.lastIndexOf(master) + 1, 0, ev); } catch { /* dann eben das Vorkommen aus der Serie */ } }
  bump(master, now); return done(root);
}
function create(ch, { zone = houseZone(), now = Date.now(), uid = crypto.randomUUID() } = {}) {
  const root = comp("VCALENDAR", [["VERSION", "2.0"], ["PRODID", "-//Home Control//Kalender//DE"], ["CALSCALE", "GREGORIAN"]].map(([name, v]) => ({ name, params: {}, value: v })));
  const repeat = cleanRepeat(ch.repeat), s = firstDay(target(ch, null, zone), repeat && repeat !== "custom" ? repeat.days : null);
  const ev = comp("VEVENT", [["UID", uid], ["DTSTAMP", stamp(now)], ["CREATED", stamp(now)], ["LAST-MODIFIED", stamp(now)]].map(([name, v]) => ({ name, params: {}, value: v })));
  setSpan(ev, s); setTexts(ev, ch);
  if (repeat && repeat !== "custom") setProp(ev, "RRULE", ruleText(repeat, s));
  if (s.allDay && ch.busy === undefined) setProp(ev, "TRANSP", "TRANSPARENT");
  if (!s.allDay) ensureZone(root, zone, s.form === "tz" ? s.tzid : null, toUtc(zone, s.local));
  root.comps.push(ev);
  return { root, uid };
}
// Nach jeder Änderung: gemerkte Zuordnungen vergessen
const done = (root) => { groupCache.delete(root); zonesOfFile.delete(root); return root; };
function group(root, uid) {
  const g = groups(root).get(uid); if (!g) throw new Error("Diesen Termin gibt es nicht mehr.");
  return g;
}
const baseOf = (ev, root) => { const s = span(ev, root); return s && { ...s, tzid: prop(ev, "DTSTART").params.TZID }; };
const localOfKey = (s, key) => { const t = parseTime(key); if (!t) throw new Error("Dieses Vorkommen gibt es nicht."); return s.allDay ? floorDay(t.local) : t.date ? t.local + mod(s.local, DAY) : toLocal(s.zone, t.local); };
const overrideAt = (g, root, s, local) => g.overrides.find((o) => { const t = timeOf(prop(o, "RECURRENCE-ID"), root); return t && sameSlot(s, local, t); });

// Nur ein Vorkommen einer Serie ändern: Die Serie bleibt, dieses eine bekommt einen eigenen Eintrag (RECURRENCE-ID).
function editOne(rootIn, uid, key, ch, { zone = houseZone(), now = Date.now() } = {}) {
  const root = clone(rootIn), g = group(root, uid), master = g.masters[0];
  if (!key || !master || !isSeries(master)) return editAll(rootIn, uid, key, ch, { zone, now });
  const s = baseOf(master, root), local = localOfKey(s, key);
  let ev = overrideAt(g, root, s, local);
  if (!ev) {
    ev = clone(master); ev.props = ev.props.filter((p) => !["RRULE", "RDATE", "EXDATE", "EXRULE"].includes(p.name));
    setSpan(ev, { ...s, local, ...(s.exact ? { dur: 0 } : {}) });
    if (s.exact) { const e = prop(master, "DTEND"), z = timeOf(e, root); setProp(ev, "DTEND", z.form === "utc" ? stamp(toUtc(s.zone, local) + s.dur) : compact(toLocal(z.zone, toUtc(s.zone, local) + s.dur)), { ...e.params }); }
    const t = timeProp({ ...s, local }); setProp(ev, "RECURRENCE-ID", t.value, t.params);
    root.comps.splice(root.comps.lastIndexOf(master) + 1 + g.overrides.length, 0, ev);
  }
  applyTimes(root, ev, ch, zone); setTexts(ev, ch); bump(ev, now);
  return done(root);
}
// Zeiten eines einzelnen Eintrags setzen, aber nur, wenn sie wirklich anders sind (sonst bleibt die Original-Zeile stehen)
function applyTimes(root, ev, ch, zone) {
  if (!ch.start) return;
  const b = baseOf(ev, root), n = target(ch, b, zone);
  if (sameSpan(b, n)) return;
  setSpan(ev, n); if (!n.allDay && n.form === "tz") ensureZone(root, n.zone, n.tzid, toUtc(n.zone, n.local));
}
const sameSpan = (b, n) => !!b && b.allDay === n.allDay && b.local === n.local && (b.exact ? toUtc(n.zone, n.local + n.dur) - toUtc(n.zone, n.local) === b.dur : b.dur === n.dur);

// Ganzen Termin / ganze Serie ändern. key = das Vorkommen, das gerade offen war: Verschiebungen gelten von dort aus für alle.
function editAll(rootIn, uid, key, ch, { zone = houseZone(), now = Date.now() } = {}) {
  const root = clone(rootIn), g = group(root, uid), master = g.masters[0];
  if (!master) { const ev = g.overrides.find((o) => { const t = timeOf(prop(o, "RECURRENCE-ID"), root); return !key || (t && (t.allDay ? ymd(t.local) : stamp(t.utc)) === key); }) || g.overrides[0]; applyTimes(root, ev, ch, zone); setTexts(ev, ch); bump(ev, now); return done(root); }
  const old = { title: text(master, "SUMMARY"), place: text(master, "LOCATION"), note: text(master, "DESCRIPTION"), url: urlOf(master), busy: busyOf(master), travel: travelOf(master), guests: guestsOf(master).map((g) => g.mail) };
  const s = baseOf(master, root); if (!s) throw new Error("Dieser Termin hat keinen gültigen Beginn.");
  const was = repeatOf(master, root), want = ch.repeat === undefined ? undefined : cleanRepeat(ch.repeat);
  const keepRule = want === undefined || want === "custom" || sameRepeat(was, want);
  const dropRule = !keepRule && want === null;

  if (!isSeries(master) || dropRule) {
    if (dropRule) {
      const local = key ? localOfKey(s, key) : null, ov = key ? overrideAt(g, root, s, local) : null;
      if (ov) { master.props = ov.props.filter((p) => p.name !== "RECURRENCE-ID"); master.comps = ov.comps; }      // offen war ein verschobener Termin: Genau der bleibt übrig, mit seiner Zeit und seinen Texten
      for (const n of ["RRULE", "RDATE", "EXDATE", "EXRULE"]) setProp(master, n, null); root.comps = root.comps.filter((c) => !g.overrides.includes(c)); if (!ov && !ch.start && key) setSpan(master, { ...s, local });
    }
    applyTimes(root, master, ch, zone);
    if (want && want !== "custom") {
      let b = baseOf(master, root);                                 // steht der Termin in Weltzeit, wäre die Serie ab der Zeitumstellung eine Stunde verschoben → Zeit am Haus
      if (!b.allDay && b.form === "utc" && zone !== UTC) { const u = toUtc(b.zone, b.local); b = { allDay: false, zone, form: "tz", tzid: zone.id, local: toLocal(zone, u), dur: toLocal(zone, u + b.dur) - toLocal(zone, u) }; setSpan(master, b); ensureZone(root, zone, zone.id, u); }
      const n = firstDay(b, want.days); if (n.local !== b.local) setSpan(master, n); setProp(master, "RRULE", ruleText(want, n));
    }
    setTexts(master, ch); bump(master, now);
    return done(root);
  }

  // Serie: Wie weit wurde das offene Vorkommen verschoben? (Wanduhr)
  let n = s, delta = 0;
  const local = key ? localOfKey(s, key) : s.local, ov = key ? overrideAt(g, root, s, local) : null;
  if (ch.start) {
    const t = target(ch, s, zone), open = ov ? baseOf(ov, root) : { ...s, local };
    if (!sameSpan(open, t)) { delta = t.local - local; n = { ...t, local: s.allDay && !t.allDay ? floorDay(s.local) + delta : t.allDay ? floorDay(s.local + delta) : s.local + delta }; }
  }
  const moved = n !== s, dayShift = moved ? Math.round((floorDay(n.local) - floorDay(s.local)) / DAY) : 0;
  let rule = want;
  if (keepRule) {
    rule = null;
    if (moved) {
      const r = was !== "custom" ? was : null;
      if (dayShift && !r) throw new Error("Diese Serie hat eine besondere Wiederholung. Uhrzeit und Texte lassen sich hier ändern, der Tag bitte im ursprünglichen Kalender.");
      if (r) rule = { ...r, days: r.days.map((d) => WD[mod(WD.indexOf(d) + dayShift, 7)]), until: r.until ? dateStr(dayOf(r.until) + dayShift * DAY) : null };
      else {                                                       // besondere Regel: nur das Ende auf den ganzen Tag ausdehnen, damit der letzte Termin nicht verloren geht
        const p = prop(master, "RRULE"), q = ruleOf(master, s);
        if (p && q?.until && q.untilLocal !== Infinity) { const d = floorDay(q.untilLocal); setProp(master, "RRULE", p.value.replace(/UNTIL=[^;]*/i, "UNTIL=" + (n.allDay ? ymd(d) : stamp(toUtc(n.zone, d + DAY - 1000))))); }
      }
    }
  } else n = firstDay(n, rule.days);
  if (rule) setProp(master, "RRULE", ruleText(rule, n));

  // Ausnahmen (gelöschte und geänderte Vorkommen) wandern mit
  if (n !== s) {
    const shift = n.local - s.local, map = (l) => (n.allDay ? floorDay(l + shift) : l + shift);
    for (const name of ["EXDATE", "RDATE"]) {
      const l = listTimes(master, name, root); if (!l.length) continue;
      const v = [...new Set(l.map((t) => timeProp({ ...n, local: map(slotOf(s, t)) }).value))]; setProp(master, name, v.join(","), timeProp(n).params);
    }
    for (const o of g.overrides) {
      const rid = timeOf(prop(o, "RECURRENCE-ID"), root); if (!rid) continue;
      const l = slotOf(s, rid), b = baseOf(o, root), untouched = b && b.allDay === s.allDay && b.dur === s.dur && (b.allDay ? b.local === l : b.utc === toUtc(s.zone, l));
      setTime(o, "RECURRENCE-ID", { ...n, local: map(l) });
      if (untouched) setSpan(o, { ...n, local: map(l) });
    }
    setSpan(master, n);
    if (!n.allDay && n.form === "tz") ensureZone(root, n.zone, n.tzid, toUtc(n.zone, n.local));
  }
  if (!keepRule) {                                                 // neue Regel: Ausnahmen, die auf keinen Termin mehr passen, fallen weg
    const q = ruleOf(master, n), fits = (t) => { const l = slotOf(n, t); return ruleTimes(q, n.local, l, l).includes(l); };
    const ex = listTimes(master, "EXDATE", root).filter(fits);
    setProp(master, "EXDATE", ex.length ? ex.map((t) => timeProp({ ...n, local: slotOf(n, t) }).value).join(",") : null, timeProp(n).params);
    setProp(master, "RDATE", null);
    root.comps = root.comps.filter((c) => !g.overrides.includes(c) || fits(timeOf(prop(c, "RECURRENCE-ID"), root)));
  }
  setTexts(master, ch); bump(master, now);
  for (const o of g.overrides) if (root.comps.includes(o)) { const before = serialize(o); setTexts(o, ch, old); if (serialize(o) !== before) bump(o, now); }
  return done(root);
}
// Ein Vorkommen löschen. → null, wenn danach nichts mehr übrig ist (dann die ganze Datei löschen)
function removeOne(rootIn, uid, key, { now = Date.now() } = {}) {
  const root = clone(rootIn), g = group(root, uid), master = g.masters[0];
  if (!master) { root.comps = root.comps.filter((c) => { if (!g.overrides.includes(c)) return true; const t = timeOf(prop(c, "RECURRENCE-ID"), root); return (t.allDay ? ymd(t.local) : stamp(t.utc)) !== key; }); done(root); return root.comps.some((c) => c.name === "VEVENT") ? root : null; }
  if (!key || !isSeries(master)) return null;
  const s = baseOf(master, root), local = localOfKey(s, key), ov = overrideAt(g, root, s, local);
  if (ov) root.comps = root.comps.filter((c) => c !== ov);
  const t = timeProp({ ...s, local }); master.props.push({ name: "EXDATE", params: t.params, value: t.value }); bump(master, now); done(root);
  const r = ruleOf(master, s);
  if (!r || r.count || (r.untilLocal != null && r.untilLocal !== Infinity)) { const b = bounds(root); if (b && b[1] != null && !occurrences(root, b[0] - DAY, b[1] + DAY, { only: uid }).length) return null; }
  return root;
}

module.exports = {
  parse, serialize, decode, keepText, sameRepeat, propsOf, clone, fold, esc, unesc, prop, text, value, setProp, comp, parseTime, parseDuration, parseRule, ruleTimes, iana, zoneFor, houseZone, toLocal, toUtc, isoIn, UTC,
  groups, span, timeOf, occurrences, bounds, repeatOf, repeatText, cleanRepeat, create, editOne, editAll, removeOne, restoreOne, answer, urlOf, busyOf, travelOf, guestsOf, orgaOf, dayOf, dateStr, ymd, stamp, floorDay, isSeries, DAY, HOUR, MIN,
};
