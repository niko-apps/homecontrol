// Home Control – © 2026 Niko.T (github.com/niko-apps) · MIT-Lizenz
// CalDAV-Server unter /dav/: iPhone, Mac und Android (DAVx5) binden damit die eigenen Kalender aus Home Control ein.
// Anmeldung mit dem Namen der Person und ihrem eigenen App-Passwort (Einstellungen → Personen), nie mit dem Haupt-Passwort.
// Es gibt hier nur eigene („local“) Kalender, und jede Person sieht nur, was für sie freigegeben ist. Ab Werk ausgeschaltet.
"use strict";
const crypto = require("crypto");
const { settings, safeEqual, log } = require("./core");
const logins = require("./logins");
const cal = require("./calendar");
const I = require("./ical");
const { DAV, CAL, CS, APPLE, parseXml, kid, kids, textIn, xml } = require("./caldav");

const PRE = { [DAV]: "d", [CAL]: "c", [CS]: "cs", [APPLE]: "ic" };
const NS = Object.entries(PRE).map(([u, p]) => `xmlns:${p}="${u}"`).join(" ");
const HEAD = { dav: "1, 3, calendar-access", allow: "OPTIONS, GET, HEAD, PUT, DELETE, MOVE, PROPFIND, PROPPATCH, REPORT" };
const MAX_BODY = 1_500_000, MAX_EVENT = 1_000_000, MAX_EVENTS = 20_000;

// Gehört diese Anfrage hierher? (/dav/…, dazu die Such-Adressen, die Handys von sich aus probieren)
function wants(method, path) {
  return path === "/dav" || path.startsWith("/dav/") || path === "/.well-known/caldav" || ((method === "PROPFIND" || method === "OPTIONS") && (path === "/" || path === "/principals" || path === "/principals/"));
}

// ---------- Anmeldung ----------
const okCache = new Map();                 // Prüfsumme der Anmeldung → { person, stamp, until }: Das Prüfen ist absichtlich langsam, Handys fragen aber oft
const norm = (s) => String(s || "").normalize("NFC").trim().toLowerCase();
function basic(req) {
  const m = /^Basic\s+([A-Za-z0-9+/=]+)\s*$/i.exec(req.headers.authorization || ""); if (!m) return null;
  const raw = Buffer.from(m[1], "base64"); let t; try { t = new TextDecoder("utf-8", { fatal: true }).decode(raw); } catch { t = raw.toString("latin1"); }
  const i = t.indexOf(":"); return i < 0 ? null : { user: t.slice(0, i), pass: t.slice(i + 1) };
}
function login({ user, pass }, persons) {
  if (!user || !pass || safeEqual(pass, settings().apiSecret)) return null;
  const key = crypto.createHash("sha256").update(user + "\0" + pass).digest("hex"), c = okCache.get(key);
  if (c && c.until > Date.now() && c.stamp && c.stamp === logins.stamp(c.person)) return c.person;
  okCache.delete(key);
  const hit = persons.filter((p) => p.id === user.trim() || norm(p.name) === norm(user)).find((p) => logins.check(p.id, pass) || logins.check(p.id, pass.trim()));
  if (!hit) return null;
  if (okCache.size > 200) okCache.clear();
  okCache.set(key, { person: hit.id, stamp: logins.stamp(hit.id), until: Date.now() + 10 * 60_000 });
  return hit.id;
}

// ---------- Adressen ----------
const enc = encodeURIComponent;
const U = { root: "/dav/", me: (p) => `/dav/principals/${enc(p)}/`, home: (p) => `/dav/calendars/${enc(p)}/`, cal: (p, c) => `/dav/calendars/${enc(p)}/${c.id}/`, obj: (p, c, n) => `/dav/calendars/${enc(p)}/${c.id}/${enc(n)}` };
const calendars = (who) => cal.load().calendars.filter((c) => cal.typeOf(c) === "local" && cal.sees(c, who));
// Adresse → { kind: root | me | home | cal | obj, cal, name }. Fremde oder nicht freigegebene Kalender gibt es für diese Person nicht.
function target(path, who) {
  const s = path.split("/").filter(Boolean).map((x) => { try { return decodeURIComponent(x); } catch { return x; } });
  if (s[0] !== "dav") return { kind: "root" };
  if (s.length === 1 || (s.length === 2 && (s[1] === "principals" || s[1] === "calendars"))) return { kind: "root" };
  if (s[2] !== who) return null;
  if (s[1] === "principals" && s.length === 3) return { kind: "me" };
  if (s[1] !== "calendars") return null;
  if (s.length === 3) return { kind: "home" };
  const c = calendars(who).find((x) => x.id === s[3]); if (!c) return s.length === 4 ? { kind: "nocal" } : null;
  if (s.length === 4) return { kind: "cal", cal: c };
  return s.length === 5 && s[4].length <= 200 && s[4] !== "__proto__" ? { kind: "obj", cal: c, name: s[4] } : null;
}

// ---------- Eigenschaften ----------
const objAt = (c, name) => { const o = cal.objsOf(c); return Object.hasOwn(o, name) ? o[name] : null; };      // „constructor“ & Co. sind keine Termine
const token = (c) => `urn:homecontrol:${c.id}:${cal.localBox(c.id).rev}`;
const tag = (ns, name, inner = "") => { const p = PRE[ns]; const n = p ? `${p}:${name}` : `x:${name} xmlns:x="${xml(ns)}"`, e = p ? `${p}:${name}` : `x:${name}`; return inner ? `<${n}>${inner}</${e}>` : `<${n}/>`; };
const href = (u) => `<d:href>${xml(u)}</d:href>`;
const privs = (l) => l.map((x) => `<d:privilege><d:${x}/></d:privilege>`).join("");
function props(t, who, names) {
  const c = t.cal, o = t.kind === "obj" ? objAt(c, t.name) : null, edit = c && cal.edits(c, who), D = {}, me = names.get(who) || who;
  const put = (ns, name, fn) => { D[ns + " " + name] = fn; };
  put(DAV, "current-user-principal", () => href(U.me(who)));
  put(DAV, "principal-collection-set", () => href("/dav/principals/"));
  put(DAV, "owner", () => href(U.me(who)));
  put(DAV, "current-user-privilege-set", () => privs(["read", "read-current-user-privilege-set", ...(edit ? ["write", "write-content", "write-properties", "bind", "unbind"] : [])]));
  if (t.kind === "root") { put(DAV, "resourcetype", () => "<d:collection/>"); put(DAV, "displayname", () => "Home Control"); }
  if (t.kind === "root" || t.kind === "me") { put(CAL, "calendar-home-set", () => href(U.home(who))); }
  if (t.kind === "me") {
    put(DAV, "resourcetype", () => "<d:collection/><d:principal/>"); put(DAV, "displayname", () => xml(me)); put(DAV, "principal-URL", () => href(U.me(who)));
    put(CAL, "calendar-user-address-set", () => href(U.me(who)));
  }
  if (t.kind === "home") { put(DAV, "resourcetype", () => "<d:collection/>"); put(DAV, "displayname", () => xml("Kalender von " + me)); }
  if (c && !o) {
    put(DAV, "resourcetype", () => "<d:collection/><c:calendar/>"); put(DAV, "displayname", () => xml(c.name));
    put(CAL, "supported-calendar-component-set", () => '<c:comp name="VEVENT"/>'); put(CAL, "supported-calendar-data", () => '<c:calendar-data content-type="text/calendar" version="2.0"/>');
    put(CAL, "max-resource-size", () => String(MAX_EVENT)); put(CAL, "calendar-description", () => xml(c.name));
    put(APPLE, "calendar-color", () => c.color + "FF"); put(APPLE, "calendar-order", () => String(cal.load().calendars.indexOf(c) + 1));
    put(CS, "getctag", () => xml(token(c))); put(DAV, "sync-token", () => xml(token(c)));
    put(DAV, "supported-report-set", () => ["c:calendar-query", "c:calendar-multiget", "d:sync-collection"].map((r) => `<d:supported-report><d:report><${r}/></d:report></d:supported-report>`).join(""));
  }
  if (o) {
    put(DAV, "resourcetype", () => ""); put(DAV, "getetag", () => xml(o.etag)); put(DAV, "getcontenttype", () => "text/calendar; charset=utf-8; component=VEVENT"); put(DAV, "getcontentlength", () => String(Buffer.byteLength(o.ics)));
    put(CAL, "calendar-data", () => xml(o.ics));
  }
  return D;
}
// want = [[ns, name], …] oder null = „alle üblichen“
function response(url, D, want) {
  const ok = [], no = [];
  for (const [ns, name] of want || Object.keys(D).filter((k) => k !== CAL + " calendar-data").map((k) => k.split(" "))) { const f = D[ns + " " + name]; if (f) ok.push(tag(ns, name, f())); else no.push(tag(ns, name)); }
  const st = (l, s) => (l.length ? `<d:propstat><d:prop>${l.join("")}</d:prop><d:status>HTTP/1.1 ${s}</d:status></d:propstat>` : "");
  return `<d:response>${href(url)}${st(ok, "200 OK")}${st(no, "404 Not Found")}${ok.length || no.length ? "" : "<d:status>HTTP/1.1 200 OK</d:status>"}</d:response>`;
}
const missing = (url) => `<d:response>${href(url)}<d:status>HTTP/1.1 404 Not Found</d:status></d:response>`;
const wanted = (n) => { const p = kid(n, DAV, "prop"); return p ? p.children.map((c) => [c.ns, c.name]) : null; };

// ---------- Antworten ----------
function reply(res, status, body = "", type = "application/xml; charset=utf-8", extra = {}) {
  const b = Buffer.from(body); res.writeHead(status, { ...HEAD, "cache-control": "no-store", ...(b.length ? { "content-type": type } : {}), ...(status === 204 ? {} : { "content-length": b.length }), ...extra });
  res.end(res.req?.method === "HEAD" ? undefined : b);
}
const multi = (res, parts, tail = "") => reply(res, 207, `<?xml version="1.0" encoding="utf-8"?>\n<d:multistatus ${NS}>${parts.join("")}${tail}</d:multistatus>`);
const fault = (res, status, what, text = "") => reply(res, status, `<?xml version="1.0" encoding="utf-8"?>\n<d:error ${NS}><${what}/>${text ? `<d:responsedescription>${xml(text)}</d:responsedescription>` : ""}</d:error>`);

// Passt ein Termin zum Filter einer Abfrage? (Art, Zeitraum, Kennung – mehr brauchen Handys nicht)
function filterOf(q) {
  const vc = kid(kid(q, CAL, "filter"), CAL, "comp-filter"), parts = kids(vc, CAL, "comp-filter"); if (!parts.length) return () => true;
  const ev = parts.find((p) => /^VEVENT$/i.test(p.attrs.name || "")); if (!ev) return () => false;
  const tr = kid(ev, CAL, "time-range"), a = tr?.attrs.start ? I.parseTime(tr.attrs.start)?.local : null, b = tr?.attrs.end ? I.parseTime(tr.attrs.end)?.local : null;
  const uid = kids(ev, CAL, "prop-filter").find((p) => /^UID$/i.test(p.attrs.name || "")), u = textIn(kid(uid, CAL, "text-match"));
  return (o, root) => {
    if (u && o.u !== u) return false; if (!tr) return true;
    const lo = a ?? o.b[0], hi = b ?? Math.max(o.b[1] ?? lo + 800 * I.DAY, lo + I.DAY); if (o.b[0] > hi || (o.b[1] != null && o.b[1] < lo)) return false;
    const r = root(); return !r || I.occurrences(r, lo, hi).length > 0;
  };
}
function report(res, t, who, names, body, depth) {
  const q = body.length ? parseXml(body.toString("utf8")) : null; if (!q) return fault(res, 400, "d:invalid-request");
  const want = wanted(q), c = t.cal, one = (n) => response(U.obj(who, c, n), props({ kind: "obj", cal: c, name: n }, who, names), want);
  if (!c) return fault(res, 403, "d:supported-report");
  const objs = cal.objsOf(c);
  if (q.ns === CAL && q.name === "calendar-multiget") {
    return multi(res, kids(q, DAV, "href").slice(0, 5000).map((h) => { const u = textIn(h); let p = u; try { p = new URL(u, "http://x").pathname; } catch {} const x = target(p, who); return x?.kind === "obj" && x.cal === c && objAt(c, x.name) ? one(x.name) : missing(u); }));
  }
  if (q.ns === CAL && q.name === "calendar-query") {
    const fits = filterOf(q), only = t.kind === "obj" ? [t.name] : Object.keys(objs);
    return multi(res, only.filter((n) => objAt(c, n) && fits(objs[n], () => cal.rootOf(c, n, objs[n]))).map(one));
  }
  if (q.ns === DAV && q.name === "sync-collection") {
    const box = cal.localBox(c.id), old = textIn(kid(q, DAV, "sync-token")), m = /^urn:homecontrol:([\w-]+):(\d+)$/.exec(old), since = old ? Number(m?.[2]) : 0;
    if (old && (!m || m[1] !== c.id || since < box.floor || since > box.rev)) return fault(res, 403, "d:valid-sync-token");
    const parts = Object.keys(objs).filter((n) => !old || objs[n].rev > since).map(one);
    if (old) for (const [n, r] of Object.entries(box.gone)) if (r > since) parts.push(missing(U.obj(who, c, n)));
    return multi(res, parts, `<d:sync-token>${xml(token(c))}</d:sync-token>`);
  }
  return fault(res, 403, "d:supported-report");
}

function putObject(req, res, t, who, body) {
  const c = t.cal, old = objAt(c, t.name);
  if (!cal.edits(c, who)) return fault(res, 403, "d:need-privileges", "In diesem Kalender darfst du nichts ändern.");
  const match = req.headers["if-match"], none = req.headers["if-none-match"], has = (h) => h.split(",").map((x) => x.trim().replace(/^W\//, "")).includes(old?.etag);
  if ((match && (!old || (match.trim() !== "*" && !has(match)))) || (none && old && (none.trim() === "*" || has(none)))) return reply(res, 412);
  if (body.length > MAX_EVENT) return fault(res, 403, "c:max-resource-size");
  let root; const text = I.decode(body); try { root = I.parse(text); } catch { return fault(res, 403, "c:valid-calendar-data"); }
  const evs = root.comps.filter((x) => x.name === "VEVENT"), uids = new Set(evs.map((x) => I.value(x, "UID")));
  if (!evs.length) return fault(res, 403, "c:supported-calendar-component", "Dieser Kalender nimmt nur Termine an, keine Erinnerungslisten.");
  if (uids.size !== 1 || uids.has("") || !I.bounds(root)) return fault(res, 403, "c:valid-calendar-object-resource");
  const uid = [...uids][0], twin = Object.entries(cal.objsOf(c)).find(([n, o]) => n !== t.name && o.u === uid);
  if (twin) return reply(res, 403, `<?xml version="1.0" encoding="utf-8"?>\n<d:error ${NS}><c:no-uid-conflict>${href(U.obj(who, c, twin[0]))}</c:no-uid-conflict></d:error>`);
  if (!old && Object.keys(cal.objsOf(c)).length >= MAX_EVENTS) return reply(res, 507);
  // Unsere eigenen Zusatz-Angaben (Geburtsjahr) wirft manches Handy beim Speichern weg → wieder anfügen. Dann muss das Handy neu laden (kein ETag).
  let ics = I.keepText(body), added = false;
  if (old) { const was = cal.rootOf(c, t.name, old)?.comps.find((x) => x.name === "VEVENT"), now = evs.find((x) => !I.prop(x, "RECURRENCE-ID")) || evs[0]; for (const p of was?.props || []) if (p.name.startsWith("X-HC-") && !I.prop(now, p.name)) { now.props.push(p); added = true; } if (added) ics = I.serialize(root); }
  const o = cal.localPut(c.id, t.name, ics);
  log(`[KALENDER] ${c.name}: Termin vom Handy ${old ? "geändert" : "neu"} (${who})`);
  return reply(res, old ? 204 : 201, "", undefined, added ? {} : { etag: o.etag });
}
function deleteObject(req, res, t, who) {
  const c = t.cal, old = t.name && objAt(c, t.name);
  if (t.kind !== "obj") return fault(res, 403, "d:need-privileges", "Kalender lassen sich nur in Home Control löschen.");
  if (!old) return reply(res, 404);
  if (!cal.edits(c, who)) return fault(res, 403, "d:need-privileges", "In diesem Kalender darfst du nichts ändern.");
  const m = req.headers["if-match"]; if (m && m.trim() !== "*" && !m.split(",").map((x) => x.trim().replace(/^W\//, "")).includes(old.etag)) return reply(res, 412);
  cal.dateiInsPapier(c, t.name, old, who); cal.localDelete(c.id, t.name); log(`[KALENDER] ${c.name}: Termin vom Handy gelöscht (${who})`);
  return reply(res, 204);
}

// Termin am Handy in einen anderen Kalender verschoben: Manche Geräte schicken dafür einen einzigen Befehl statt „neu anlegen, alten löschen“
function moveObject(req, res, t, who) {
  const c = t.cal, old = t.kind === "obj" && objAt(c, t.name); if (!old) return reply(res, 404);
  let p = null; try { p = new URL(req.headers.destination || "", "http://x").pathname; } catch { /* ungültig */ }
  const z = p && target(p, who); if (!z || z.kind !== "obj") return fault(res, z ? 403 : 409, "d:need-privileges");
  if (!cal.edits(c, who) || !cal.edits(z.cal, who)) return fault(res, 403, "d:need-privileges", "In diesem Kalender darfst du nichts ändern.");
  const m = req.headers["if-match"]; if (m && m.trim() !== "*" && !m.split(",").map((x) => x.trim().replace(/^W\//, "")).includes(old.etag)) return reply(res, 412);
  if (z.cal === c && z.name === t.name) return reply(res, 403);
  const there = objAt(z.cal, z.name); if (there && /^F$/i.test(req.headers.overwrite || "")) return reply(res, 412);
  const twin = Object.entries(cal.objsOf(z.cal)).find(([n, o]) => o.u === old.u && n !== z.name && !(z.cal === c && n === t.name));
  if (twin) return reply(res, 403, `<?xml version="1.0" encoding="utf-8"?>\n<d:error ${NS}><c:no-uid-conflict>${href(U.obj(who, z.cal, twin[0]))}</c:no-uid-conflict></d:error>`);
  const o = cal.localPut(z.cal.id, z.name, old.ics); cal.localDelete(c.id, t.name); if (z.cal !== c && old.u) cal.moveStages(c, z.cal, old.u);
  log(`[KALENDER] Termin vom Handy verschoben: ${c.name} → ${z.cal.name} (${who})`);
  return reply(res, there ? 204 : 201, "", undefined, { etag: o.etag });
}

// d = { persons(), unsure(), lockedOut(req), noteFailed(req, wo, was), readBody(req, max), ingress, ownNet }
async function handle(req, res, path, d) {
  const text = (s, m, extra) => reply(res, s, m, "text/plain; charset=utf-8", extra);
  if (!cal.serverOn() || d.ingress) return text(404, "Not Found");
  if (!d.ownNet) return text(403, "Der Kalender-Zugang geht nur im eigenen Netz (zu Hause oder über Tailscale).");
  if (path === "/.well-known/caldav") return reply(res, 301, "", undefined, { location: U.root });
  const locked = () => d.lockedOut(req) && (text(429, "Zu viele falsche Passwörter – bitte später noch einmal versuchen."), true); if (locked()) return;
  // Kaputte Datei: keinesfalls „0 Termine“ antworten, sonst löscht das Handy seine Kopie
  if (cal.isBroken()) return text(503, "Die Kalender-Datei ist beschädigt. Bitte in Home Control nachsehen.", { "retry-after": "3600" });
  const persons = await d.persons(); if (locked()) return;          // in der Zwischenzeit können weitere falsche Versuche dazugekommen sein
  const given = basic(req), who = given && login(given, persons);
  // Home Assistant startet noch und die Personen fehlen: „gleich noch einmal“ statt „falsches Passwort“ – sonst fragt das Handy die Familie nach dem Passwort
  if (given && !who && (!persons.length || (d.unsure?.() && !persons.some((p) => p.id === given.user.trim() || norm(p.name) === norm(given.user))))) return text(503, "Home Control startet gerade. Bitte gleich noch einmal versuchen.", { "retry-after": "60" });
  if (!who) { if (given?.pass) d.noteFailed(req, "Kalender am Handy", given.user + "\0" + given.pass); return text(401, "Bitte mit deinem Namen und deinem eigenen Home-Control-Passwort anmelden.", { "www-authenticate": 'Basic realm="Home Control Kalender", charset="UTF-8"' }); }
  const names = new Map(persons.map((p) => [p.id, p.name])), m = req.method;
  if (m === "OPTIONS") return reply(res, 200);
  const t = target(path, who); if (!t || (t.kind === "nocal" && !["MKCALENDAR", "MKCOL"].includes(m))) return text(404, "Not Found");
  const body = ["PROPFIND", "PROPPATCH", "REPORT", "PUT", "MKCALENDAR", "MKCOL"].includes(m) ? await d.readBody(req, MAX_BODY) : Buffer.alloc(0), depth = String(req.headers.depth ?? (m === "PROPFIND" ? "1" : "0"));
  try {
    if (m === "PROPFIND") {
      const q = body.length ? parseXml(body.toString("utf8")) : null, want = q ? wanted(q) : null, parts = [], add = (u, x) => parts.push(response(u, props(x, who, names), want));
      if (t.kind === "obj" && !objAt(t.cal, t.name)) return text(404, "Not Found");
      add(t.kind === "root" ? (path.startsWith("/dav") ? path.replace(/\/*$/, "/") : U.root) : t.kind === "me" ? U.me(who) : t.kind === "home" ? U.home(who) : t.kind === "cal" ? U.cal(who, t.cal) : U.obj(who, t.cal, t.name), t);
      if (depth !== "0") {
        if (t.kind === "root" && path.startsWith("/dav/principals")) add(U.me(who), { kind: "me" });
        if (t.kind === "root" && path.startsWith("/dav/calendars")) add(U.home(who), { kind: "home" });
        if (t.kind === "home") for (const c of calendars(who)) add(U.cal(who, c), { kind: "cal", cal: c });
        if (t.kind === "cal") for (const n of Object.keys(cal.objsOf(t.cal))) add(U.obj(who, t.cal, n), { kind: "obj", cal: t.cal, name: n });
      }
      return multi(res, parts);
    }
    if (m === "REPORT") return report(res, t, who, names, body, depth);
    if (m === "PROPPATCH") {
      // Farbe, Reihenfolge und Name legt Home Control fest. Freundlich „angenommen“ antworten, sonst zeigt das Handy ständig Fehler.
      const list = ["set", "remove"].flatMap((k) => kids(parseXml(body.toString("utf8")), DAV, k)).flatMap((n) => kid(n, DAV, "prop")?.children || []);
      return multi(res, [`<d:response>${href(path)}<d:propstat><d:prop>${list.map((c) => tag(c.ns, c.name)).join("")}</d:prop><d:status>HTTP/1.1 200 OK</d:status></d:propstat></d:response>`]);
    }
    if (m === "PUT") return t.kind === "obj" ? putObject(req, res, t, who, body) : reply(res, 405);
    if (m === "DELETE") return deleteObject(req, res, t, who);
    if (m === "MOVE") return moveObject(req, res, t, who);
    if (m === "GET" || m === "HEAD") {
      const o = t.kind === "obj" ? objAt(t.cal, t.name) : null; if (t.kind === "obj" && !o) return text(404, "Not Found");
      return o ? reply(res, 200, o.ics, "text/calendar; charset=utf-8", { etag: o.etag }) : text(200, "Home Control Kalender. Diese Adresse gehört in die Kalender-Einstellungen am Handy, nicht in den Browser.");
    }
    if (m === "MKCALENDAR" || m === "MKCOL") return fault(res, 403, "d:need-privileges", "Neue Kalender bitte in Home Control anlegen.");
    return reply(res, 405);
  } catch (e) {
    if (e.status) throw e;
    if (/XML/.test(e.message)) return fault(res, 400, "d:invalid-request");
    throw e;
  }
}

module.exports = { wants, handle };
