// Home Control – © 2026 Niko.T (github.com/niko-apps) · MIT-Lizenz
// CalDAV-Client: Kalender bei iCloud, GMX, WEB.DE, Nextcloud, Synology oder der eigenen Domain finden, abgleichen und beschreiben.
// Dazu ein kleiner XML-Leser (jede Vorsilbe, Standard-Namensräume, CDATA, Sonderzeichen), den auch caldavserver.js benutzt.
// Zugangsdaten gehen nur an die eingetragene Adresse und deren eigene Unter-Adressen (iCloud leitet auf pNN-caldav.icloud.com weiter).
"use strict";
const crypto = require("crypto");
const { VERSION } = require("./core");
const I = require("./ical");

const DAV = "DAV:", CAL = "urn:ietf:params:xml:ns:caldav", CS = "http://calendarserver.org/ns/", APPLE = "http://apple.com/ns/ical/";
const MB = 1024 * 1024;

// ---------- XML ----------
const ENT = { lt: "<", gt: ">", amp: "&", quot: '"', apos: "'" };
const plain = (s) => (s.includes("&") ? s.replace(/&(#x[0-9a-f]+|#\d+|\w+);/gi, (m, e) => {
  if (e[0] !== "#") return ENT[e] ?? m;
  const n = e[1] === "x" || e[1] === "X" ? parseInt(e.slice(2), 16) : parseInt(e.slice(1), 10); return n > 0 && n <= 0x10ffff && !(n >= 0xd800 && n <= 0xdfff) ? String.fromCodePoint(n) : "";
}) : s);
// Text → { ns, name, attrs, children, text }. Fremde Verweise (DOCTYPE, eigene Entities) werden nie aufgelöst.
function parseXml(src) {
  const s = String(src).replace(/^\uFEFF/, ""), top = { ns: "", name: "", attrs: {}, children: [], text: "", map: { xml: "http://www.w3.org/XML/1998/namespace" } }, stack = [top];
  let i = 0; const bad = () => { throw new Error("Die Antwort ist kein gültiges XML."); };
  while (i < s.length) {
    const lt = s.indexOf("<", i), cur = stack[stack.length - 1];
    if (lt < 0) { cur.text += plain(s.slice(i)); break; }
    if (lt > i) cur.text += plain(s.slice(i, lt));
    if (s.startsWith("<!--", lt)) { const e = s.indexOf("-->", lt + 4); if (e < 0) bad(); i = e + 3; continue; }
    if (s.startsWith("<![CDATA[", lt)) { const e = s.indexOf("]]>", lt + 9); if (e < 0) bad(); cur.text += s.slice(lt + 9, e); i = e + 3; continue; }
    if (s[lt + 1] === "?") { const e = s.indexOf("?>", lt); if (e < 0) bad(); i = e + 2; continue; }
    if (s[lt + 1] === "!") { let d = 0, e = lt; for (; e < s.length; e++) { if (s[e] === "[") d++; else if (s[e] === "]") d--; else if (s[e] === ">" && d <= 0) break; } i = e + 1; continue; }
    let e = lt + 1, q = ""; for (; e < s.length; e++) { const c = s[e]; if (q) { if (c === q) q = ""; } else if (c === '"' || c === "'") q = c; else if (c === ">") break; }
    if (e >= s.length || e - lt > 20_000) bad();
    let tag = s.slice(lt + 1, e); i = e + 1;
    if (tag[0] === "/") { const n = tag.slice(1).trim(); if (stack.length < 2 || cur.raw !== n) bad(); stack.pop(); continue; }
    const closed = tag.endsWith("/"); if (closed) tag = tag.slice(0, -1);
    const raw = /^[^\s/]+/.exec(tag)?.[0]; if (!raw) bad();
    const attrs = {}, map = Object.create(cur.map);
    const rest = tag.slice(raw.length), re = /\s*([^\s=]+)\s*=\s*("([^"]*)"|'([^']*)')/y;      // „y“: von vorn der Reihe nach, sonst dauert ein absichtlich kaputter Text Minuten
    for (let m; (m = re.exec(rest));) {
      const v = plain(m[3] ?? m[4]);
      if (m[1] === "xmlns") map[""] = v; else if (m[1].startsWith("xmlns:")) map[m[1].slice(6)] = v; else attrs[m[1].replace(/^.*:/, "")] = v;
    }
    const c = raw.indexOf(":"), node = { ns: map[c < 0 ? "" : raw.slice(0, c)] || "", name: c < 0 ? raw : raw.slice(c + 1), attrs, children: [], text: "", map, raw };
    cur.children.push(node);
    if (!closed) { stack.push(node); if (stack.length > 100) bad(); }
  }
  if (stack.length !== 1 || !top.children.length) bad();
  return top.children[0];
}
const kid = (n, ns, name) => n?.children.find((c) => c.name === name && c.ns === ns) || null;
const kids = (n, ns, name) => (n ? n.children.filter((c) => c.name === name && c.ns === ns) : []);
const textIn = (n) => (n ? n.text.trim() : "");
const xml = (s) => String(s ?? "").replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f\ufffe\uffff]/g, "").replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;").replace(/\r/g, "&#13;");

// ---------- Anbieter ----------
const PRESETS = {
  icloud: { name: "iCloud", url: "https://caldav.icloud.com/" },
  gmx: { name: "GMX", url: "https://caldav.gmx.net/" },
  webde: { name: "WEB.DE", url: "https://caldav.web.de/" },
  own: { name: "Kalender", url: "" },
};
// Steht hinter der E-Mail-Adresse eine andere GMX-Endung, gehört dazu ein anderer Server.
function presetUrl(preset, user = "") {
  if (preset === "gmx") { const m = /@gmx\.(com|de|co\.uk|es|fr)$/i.exec(String(user).trim()); if (m) return `https://caldav.gmx.${m[1].toLowerCase()}/`; }
  return PRESETS[preset]?.url || "";
}
const HELP_401 = {
  icloud: "iCloud hat die Anmeldung abgelehnt. Dein normales Apple-Passwort geht hier nicht – iCloud verlangt ein app-spezifisches Passwort. So bekommst du es: account.apple.com öffnen → „Anmelden und Sicherheit“ → „App-spezifische Passwörter“ → neues Passwort erstellen und hier einfügen. Als Benutzername gehört hier die E-Mail-Adresse deines Apple Accounts hin.",
  gmx: "GMX hat die Anmeldung abgelehnt. Benutzername ist deine ganze GMX-Adresse. Ist bei GMX die Zwei-Faktor-Anmeldung an (oder klappt das normale Passwort nicht), brauchst du ein anwendungsspezifisches Passwort: auf gmx.net anmelden → oben rechts auf das Profil-Symbol → Sicherheits-Einstellungen → „Anwendungsspezifische Passwörter“ → neues Passwort erstellen und hier einfügen.",
  webde: "WEB.DE hat die Anmeldung abgelehnt. Benutzername ist deine ganze WEB.DE-Adresse. Als Passwort brauchst du ein anwendungsspezifisches Passwort: auf web.de anmelden → oben rechts auf das Profil-Symbol → Sicherheits-Einstellungen → „Anwendungsspezifische Passwörter“ → neues Passwort nur für Home Control erstellen und hier einfügen.",
};
class DavError extends Error { constructor(msg, status = 0) { super(msg); this.status = status; } }
function explain(status, acc = {}) {
  if (status === 401) return HELP_401[acc.preset] || "Benutzername oder Passwort stimmt nicht. Hat das Konto eine Zwei-Faktor-Anmeldung, brauchst du meist ein eigenes App-Passwort (beim Anbieter unter „Sicherheit“).";
  if (status === 403) return "Der Anbieter erlaubt das nicht (keine Berechtigung für diesen Kalender).";
  if (status === 404 || status === 410) return "Diesen Kalender oder Termin gibt es beim Anbieter nicht mehr.";
  if (status === 412) return "Der Termin wurde inzwischen an einem anderen Gerät geändert. Home Control hat ihn neu geladen – bitte noch einmal ansehen und ändern.";
  if (status === 413) return "Der Termin ist für den Anbieter zu groß.";
  if (status === 429) return "Der Anbieter bremst gerade (zu viele Anfragen). Home Control versucht es später noch einmal.";
  if (status === 507) return "Der Speicher beim Anbieter ist voll.";
  if (status >= 500) return `Der Kalender-Server hat gerade eine Störung (Antwort ${status}). Home Control versucht es später noch einmal.`;
  return `Der Kalender-Server hat unerwartet geantwortet (${status}).`;
}
function netError(e) {
  const c = e?.cause?.code || e?.code || "";
  if (e?.name === "TimeoutError" || e?.name === "AbortError" || /TIMEOUT/.test(c)) return "Der Kalender-Server antwortet nicht (Zeitüberschreitung).";
  if (c === "ENOTFOUND" || c === "EAI_AGAIN") return "Diese Adresse gibt es nicht oder das Internet ist gerade weg. Bitte die Adresse prüfen.";
  if (c === "ECONNREFUSED" || c === "EHOSTUNREACH" || c === "ENETUNREACH") return "Unter dieser Adresse läuft kein Kalender-Server (Verbindung abgelehnt). Stimmen Adresse und Port?";
  if (/CERT|SELF_SIGNED|ALTNAME|ISSUER/.test(c)) return "Das Sicherheits-Zertifikat dieser Adresse ist ungültig oder selbst erstellt. Home Control schickt dorthin kein Passwort.";
  if (/SSL|TLS|EPROTO/.test(c)) return "Die sichere Verbindung klappt nicht. Vielleicht gehört vorne „http://“ statt „https://“ hin?";
  return "Der Kalender-Server ist nicht erreichbar.";
}

// ---------- Adressen ----------
// „Eigentümer-Teil“ einer Adresse: caldav.icloud.com → icloud.com. Zahlen-Adressen und einfache Namen gelten nur genau so.
const TWO = /^(co|com|net|org|gov|edu|ac|gv|or)\.[a-z]{2}$/;
const SHARED = new Set(["synology.me", "myds.me", "duckdns.org", "dyndns.org", "ddns.net", "no-ip.org", "myfritz.net", "selfhost.eu", "spdns.de", "dynv6.net", "ts.net", "github.io", "nohost.me", "noho.st", "i234.me", "goip.de", "hopto.org", "zapto.org", "dnsalias.com", "dyndns.info", "freeddns.org", "mooo.com"]);
function site(host) {
  const h = String(host || "").toLowerCase().replace(/\.$/, ""), l = h.split(".");
  if (l.length < 3 || /^[\d.]+$/.test(h) || h.includes(":")) return h;
  const two = l.slice(-2).join("."); return TWO.test(two) || SHARED.has(two) ? l.slice(-3).join(".") : two;
}
function normUrl(raw) {
  let s = String(raw || "").trim(); if (!s) throw new DavError("Bitte die Adresse des Kalender-Servers eintragen.");
  s = s.replace(/^caldavs?:\/\//i, "https://"); if (!/^https?:\/\//i.test(s)) s = "https://" + s;
  let u; try { u = new URL(s); } catch { throw new DavError("Diese Adresse ist ungültig."); }
  u.hash = ""; const user = decodeURIComponent(u.username || ""), pass = decodeURIComponent(u.password || ""); u.username = ""; u.password = "";
  return { url: u.href, user, pass };
}
// Pfad einheitlich schreiben (Anbieter mischen „%40“ und „@“)
function canon(href, base) {
  try { return new URL(href, base).pathname.split("/").map((x) => { try { return encodeURIComponent(decodeURIComponent(x)); } catch { return x; } }).join("/"); } catch { return String(href); }
}
const sameDir = (a, b) => canon(a, "http://x").replace(/\/+$/, "") === canon(b, "http://x").replace(/\/+$/, "");

// ---------- Anfragen ----------
let transport = (url, opt) => fetch(url, opt);
function setTransport(fn) { transport = fn || ((url, opt) => fetch(url, opt)); }          // nur für Tests
async function readLimited(res, max) {
  const chunks = []; let n = 0;
  if (Number(res.headers.get("content-length")) > max) { try { await res.body?.cancel(); } catch {} throw new DavError("Die Antwort des Kalender-Servers ist zu groß."); }
  if (res.body) for await (const c of res.body) { n += c.length; if (n > max) throw new DavError("Die Antwort des Kalender-Servers ist zu groß."); chunks.push(c); }
  return Buffer.concat(chunks);
}
const digests = new Map();   // Adresse → letzte „Digest“-Aufforderung (z. B. Baïkal)
function digestHeader(acc, method, u, ch) {
  const algo = /sha-256/i.test(ch.algorithm || "") ? "sha256" : "md5", h = (s) => crypto.createHash(algo).update(s).digest("hex");
  const cn = crypto.randomBytes(8).toString("hex"), nc = String(ch.n = (ch.n || 0) + 1).padStart(8, "0"), uri = u.pathname + u.search, qop = /\bauth\b/.test(ch.qop || "") ? "auth" : "";
  let a1 = h(`${acc.user}:${ch.realm}:${acc.pass}`); if (/-sess/i.test(ch.algorithm || "")) a1 = h(`${a1}:${ch.nonce}:${cn}`);
  const r = h([a1, ch.nonce, ...(qop ? [nc, cn, qop] : []), h(`${method}:${uri}`)].join(":"));
  return `Digest username="${acc.user}", realm="${ch.realm}", nonce="${ch.nonce}", uri="${uri}", response="${r}"${ch.algorithm ? `, algorithm=${ch.algorithm}` : ""}${ch.opaque ? `, opaque="${ch.opaque}"` : ""}${qop ? `, qop=${qop}, nc=${nc}, cnonce="${cn}"` : ""}`;
}
// Eine Anfrage, Weiterleitungen von Hand: Zugangsdaten bekommt nur, wer zur eingetragenen Adresse gehört – und nie unverschlüsselt, wenn die Adresse https war.
async function request(acc, method, url, { depth, body, headers = {}, max = 40 * MB, timeout = 30_000 } = {}) {
  const home = new URL(acc.url); let u = new URL(url, acc.url), verb = method, tried = false;
  for (let hop = 0; hop < 8; hop++) {
    if (!/^https?:$/.test(u.protocol)) throw new DavError("Der Kalender-Server leitet auf eine ungültige Adresse weiter.");
    if (home.protocol === "https:" && u.protocol !== "https:") throw new DavError("Der Kalender-Server leitet auf eine unverschlüsselte Adresse (http) weiter. Home Control schickt dorthin kein Passwort.");
    if (site(u.hostname) !== site(home.hostname)) throw new DavError("Der Kalender-Server leitet auf eine fremde Adresse weiter. Home Control schickt dorthin kein Passwort. Bitte die richtige Adresse direkt eintragen.");
    const h = { "user-agent": "HomeControl/" + VERSION, accept: "text/xml, application/xml, text/calendar, */*", ...(acc.user ? { "accept-encoding": "identity" } : {}), ...headers }, ch = digests.get(u.origin + acc.user);
    if (acc.user) h.authorization = ch ? digestHeader(acc, verb, u, ch) : "Basic " + Buffer.from(`${acc.user}:${acc.pass || ""}`).toString("base64");
    if (depth != null) h.depth = String(depth);
    if (body != null && !h["content-type"]) h["content-type"] = "application/xml; charset=utf-8";
    let res, buf;
    try { res = await transport(u.href, { method: verb, headers: h, body: body ?? undefined, redirect: "manual", signal: AbortSignal.timeout(timeout) }); } catch (e) { throw new DavError(netError(e)); }
    if ([301, 302, 303, 307, 308].includes(res.status) && res.headers.get("location")) {
      try { await res.body?.cancel(); } catch {}
      u = new URL(res.headers.get("location"), u); continue;
    }
    if (res.status === 401 && !tried && acc.user) {
      const w = res.headers.get("www-authenticate") || "", m = /\bDigest\s+(.*)/i.exec(w);
      if (m && (ch || !/\bBasic\b/i.test(w))) {
        const c = {}; for (const x of m[1].matchAll(/(\w+)=(?:"([^"]*)"|([^\s,]+))/g)) c[x[1].toLowerCase()] ??= x[2] ?? x[3];
        if (c.nonce && c.realm != null && (!c.algorithm || /^(md5|sha-256)(-sess)?$/i.test(c.algorithm))) { digests.set(u.origin + acc.user, c); tried = true; try { await res.body?.cancel(); } catch {} continue; }
      }
    }
    try { buf = await readLimited(res, max); } catch (e) { throw e instanceof DavError ? e : new DavError(netError(e)); }
    return { status: res.status, headers: res.headers, body: buf, url: u.href };
  }
  throw new DavError("Der Kalender-Server leitet im Kreis weiter.");
}

// Antwort „207 Multi-Status“ → [{ href, status, props: Map("ns name" → Knoten) }] – nur Eigenschaften, die der Server wirklich geliefert hat (200)
const code = (s) => Number(/\b(\d{3})\b/.exec(s || "")?.[1]) || 0;
function multistatus(buf, base) {
  const root = parseXml(Buffer.isBuffer(buf) ? buf.toString("utf8") : buf);
  if (root.name !== "multistatus" || root.ns !== DAV) throw new DavError("Unter dieser Adresse antwortet kein CalDAV-Server.");
  const list = kids(root, DAV, "response").flatMap((r) => {
    const props = new Map(); let st = code(textIn(kid(r, DAV, "status")));
    for (const p of kids(r, DAV, "propstat")) { const c = code(textIn(kid(p, DAV, "status"))) || 200; if (c >= 200 && c < 300) for (const x of kid(p, DAV, "prop")?.children || []) props.set(x.ns + " " + x.name, x); }
    const error = kid(r, DAV, "error")?.children[0]?.name || null;
    return kids(r, DAV, "href").map((h) => ({ href: textIn(h), url: new URL(textIn(h), base).href, status: st || 200, props, error }));
  });
  return { list, token: textIn(kid(root, DAV, "sync-token")) || null };
}
const get = (r, ns, name) => r?.props.get(ns + " " + name) || null;
const NS = `xmlns:d="${DAV}" xmlns:c="${CAL}" xmlns:cs="${CS}" xmlns:ic="${APPLE}"`;
const propfindBody = (...p) => `<?xml version="1.0" encoding="utf-8"?><d:propfind ${NS}><d:prop>${p.map((x) => `<${x}/>`).join("")}</d:prop></d:propfind>`;
async function propfind(acc, url, depth, props) {
  const r = await request(acc, "PROPFIND", url, { depth, body: propfindBody(...props) });
  if (r.status !== 207) throw new DavError(explain(r.status, acc), r.status);
  return { ...multistatus(r.body, r.url), url: r.url };
}

// ---------- Suche: Welche Kalender hat das Konto? ----------
const CAL_PROPS = ["d:resourcetype", "d:displayname", "d:current-user-principal", "d:current-user-privilege-set", "c:calendar-home-set", "c:supported-calendar-component-set", "ic:calendar-color", "cs:getctag", "d:sync-token", "d:owner"];
function color(v) { const m = /^#?([0-9a-f]{6})([0-9a-f]{2})?$/i.exec(String(v || "").trim()); return m ? "#" + m[1].toUpperCase() : null; }
function calendarOf(r) {
  const t = get(r, DAV, "resourcetype"); if (!kid(t, CAL, "calendar")) return null;
  const set = get(r, CAL, "supported-calendar-component-set");
  if (set && set.children.length && !set.children.some((c) => /^VEVENT$/i.test(c.attrs.name || ""))) return null;      // z. B. Erinnerungslisten
  const pr = get(r, DAV, "current-user-privilege-set"), can = pr ? kids(pr, DAV, "privilege").flatMap((p) => p.children.map((x) => x.name)) : null;
  return { href: r.url, name: textIn(get(r, DAV, "displayname")) || "Kalender", color: color(textIn(get(r, APPLE, "calendar-color"))),
    writable: !can || !can.length || can.some((x) => ["all", "write", "write-content", "bind"].includes(x)) };
}
const hrefIn = (n, base) => { const h = textIn(kid(n, DAV, "href")); return h ? new URL(h, base).href : null; };
async function discover(acc) {
  const tried = new Set(), start = new URL(acc.url).href, origin = new URL(acc.url).origin; let first = null, home = null, single = null, me = null;
  const look = async (url) => {
    const key = url.replace(/\/+$/, ""); if (tried.has(key) || home) return; tried.add(key);
    let r; try { r = await propfind(acc, url, 0, CAL_PROPS); } catch (e) { if (e.status === 401 || !e.status) throw e; first = first || e; return; }
    const x = r.list[0]; if (!x) return;
    single = single || calendarOf(x);
    home = home || hrefIn(get(x, CAL, "calendar-home-set"), r.url);
    const p = hrefIn(get(x, DAV, "current-user-principal"), r.url);
    if (p && !home) { me = p; await look(p); }
  };
  // Schreibfehler in der Adresse sollen eine klare Meldung geben, eine Webseite statt CalDAV dagegen nur zum nächsten Versuch führen.
  const soft = async (url) => { try { await look(url); } catch (e) { if (e.status === 401 || (url === start && /antwortet nicht|gibt es nicht|abgelehnt|Zertifikat|sichere Verbindung|fremde Adresse|unverschlüsselte Adresse/.test(e.message))) throw e; first = first || e; } };
  await soft(start);
  if (!single) {
    if (!home) await soft(origin + "/.well-known/caldav");
    const mail = encodeURIComponent(acc.user || "");
    const more = acc.preset === "gmx" || acc.preset === "webde" ? [`/begenda/dav/${mail}/`, `/begenda/dav/${mail}/calendar/`] : acc.preset === "icloud" ? [] : ["/remote.php/dav/", "/dav/", "/caldav/", "/caldav.php/", "/dav.php/", "/"];
    for (const p of more) if (!home && !single) await soft(origin + p);
  }
  let list = [];
  if (home && !(single && !sameDir(single.href, home))) {
    const r = await propfind(acc, home, 1, CAL_PROPS);
    list = r.list.map(calendarOf).filter(Boolean);
  }
  if (!list.length && single) list = [single];
  if (!list.length) {
    if (home) throw new DavError("Die Anmeldung hat geklappt, aber in diesem Konto gibt es keinen Kalender.");
    if (first?.status === 403) throw new DavError(explain(403, acc), 403);
    throw new DavError("Unter dieser Adresse habe ich keinen Kalender-Server (CalDAV) gefunden. Bitte die CalDAV-Adresse beim Anbieter nachsehen, bei Nextcloud z. B. https://…/remote.php/dav/");
  }
  const seen = new Set(); list = list.filter((c) => { const k = canon(c.href); if (seen.has(k)) return false; seen.add(k); return true; });
  return { calendars: list, home, principal: me };
}

// Unter welchen E-Mail-Adressen kennt der Anbieter dieses Konto, und verschickt er Einladungen selbst? (RFC 6638)
async function addresses(acc, url) {
  let mails = [], sendet = false; const at = url || acc.url;
  const r = await propfind(acc, at, 0, ["c:calendar-user-address-set"]), n = get(r.list[0], CAL, "calendar-user-address-set");
  if (n) mails = kids(n, DAV, "href").map((h) => ({ m: /^mailto:(.+)$/i.exec(textIn(h).trim())?.[1], p: /^(1|true)$/i.test(h.attrs?.preferred || "") })).filter((x) => x.m).sort((a, b) => b.p - a.p).map((x) => decodeURIComponent(x.m).toLowerCase());
  try { sendet = /calendar-auto-schedule|calendar-schedule/i.test((await request(acc, "OPTIONS", at)).headers.get("dav") || ""); } catch { /* unbekannt */ }
  return { mails: [...new Set(mails)], sendet };
}

// ---------- Abgleich ----------
const etagOf = (r) => textIn(get(r, DAV, "getetag")) || null;
async function report(acc, url, body, depth = 1) {
  const r = await request(acc, "REPORT", url, { depth, body: `<?xml version="1.0" encoding="utf-8"?>` + body });
  if (r.status !== 207) throw new DavError(explain(r.status, acc), r.status);
  return multistatus(r.body, r.url);
}
// Alle Termine mit ihrem Stand (ETag). Bewusst ohne Zeitraum: WEB.DE/GMX liefern sonst nur etwa zwei Jahre – der Rest sähe wie gelöscht aus.
async function listAll(acc, url) {
  let r;
  try { r = await report(acc, url, `<c:calendar-query ${NS}><d:prop><d:getetag/></d:prop><c:filter><c:comp-filter name="VCALENDAR"><c:comp-filter name="VEVENT"/></c:comp-filter></c:filter></c:calendar-query>`); }
  catch (e) { if (![400, 403, 404, 405, 415, 422, 500, 501].includes(e.status)) throw e; r = await propfind(acc, url, 1, ["d:getetag", "d:resourcetype", "d:getcontenttype"]); }
  const out = new Map();
  for (const x of r.list) {
    if (x.status >= 400 || sameDir(x.href, url) || get(x, DAV, "resourcetype")?.children.some((c) => c.name === "collection")) continue;
    const type = textIn(get(x, DAV, "getcontenttype")); if (type && !/calendar/i.test(type)) continue;
    out.set(canon(x.url), { etag: etagOf(x), path: new URL(x.url).pathname });
  }
  return out;
}
// need = Map(einheitlicher Pfad → Pfad, wie ihn der Server schreibt)
async function fetchObjects(acc, url, need, objs) {
  let skipped = 0, last = null; const hrefs = [...need.keys()], keep = (k, o) => { objs[k] = need.get(k) && need.get(k) !== k ? { ...o, path: need.get(k) } : o; };
  for (let i = 0; i < hrefs.length; i += 40) {
    const part = hrefs.slice(i, i + 40); let got = null;
    try {
      const r = await report(acc, url, `<c:calendar-multiget ${NS}><d:prop><d:getetag/><c:calendar-data/></d:prop>${part.map((h) => `<d:href>${xml(need.get(h) || h)}</d:href>`).join("")}</c:calendar-multiget>`);
      got = new Set();
      for (const x of r.list) { const k = canon(x.url), d = get(x, CAL, "calendar-data"); if (x.status === 404) { delete objs[k]; got.add(k); } else if (d) { keep(k, { etag: etagOf(x), ics: d.text }); got.add(k); } }
    } catch (e) { if (![400, 403, 404, 405, 415, 422, 500, 501].includes(e.status)) throw e; }
    for (const h of part) if (!got?.has(h)) {                     // Server kann „multiget“ nicht oder hat etwas ausgelassen → einzeln holen
      const r = await request(acc, "GET", new URL(need.get(h) || h, url).href, { max: 5 * MB });
      if (r.status === 404 || r.status === 410) delete objs[h];
      else if (r.status === 200) keep(h, { etag: r.headers.get("etag"), ics: I.keepText(r.body) });
      else if (r.status === 401 || r.status === 429) throw new DavError(explain(r.status, acc), r.status);
      else { skipped++; last = r.status; }                          // ein einzelner Termin ist beim Anbieter gerade nicht lesbar: Der alte Stand bleibt, der Rest geht weiter
    }
  }
  if (skipped && skipped === hrefs.length) { if (hrefs.length > 1 || !Object.keys(objs).length) throw new DavError(explain(last, acc), last); }
  return skipped;
}
// prev = { ctag, token, objs } vom letzten Mal → { ctag, token, objs, changed: [Pfade], gone: [Pfade] } oder { same: true }
async function sync(acc, cal, prev = {}) {
  const url = cal.href, head = (await propfind(acc, url, 0, ["cs:getctag", "d:sync-token", "d:resourcetype"])).list[0];
  const ctag = textIn(get(head, CS, "getctag")) || null, token = textIn(get(head, DAV, "sync-token")) || null, old = prev.objs || {};
  if (prev.objs && ctag && prev.ctag === ctag) return { same: true };
  if (prev.objs && !ctag && token && prev.token === token) return { same: true };
  const objs = { ...old }, need = new Map(), gone = [];
  let next = token, full = true;
  if (prev.objs && prev.token) {
    try {
      let t = prev.token;
      for (let i = 0; i < 50; i++) {
        const r = await report(acc, url, `<d:sync-collection ${NS}><d:sync-token>${xml(t)}</d:sync-token><d:sync-level>1</d:sync-level><d:prop><d:getetag/></d:prop></d:sync-collection>`, 0);
        let more = false;
        for (const x of r.list) {
          const k = canon(x.url);
          if (sameDir(x.href, url)) { if (x.status === 507) more = true; continue; }
          if (x.status === 404 || x.status === 410) { if (objs[k]) gone.push(k); delete objs[k]; need.delete(k); } else if (!etagOf(x) || objs[k]?.etag !== etagOf(x)) need.set(k, new URL(x.url).pathname);
        }
        if (!r.token) throw new DavError("Kein neuer Stand", 409);
        const stuck = r.token === t; t = r.token; if (!more || stuck) break;
      }
      next = t; full = false;
    } catch (e) { if (!e.status || e.status === 401 || e.status === 429 || (e.status >= 500 && e.status !== 507 && e.status !== 501)) throw e; for (const k of Object.keys(objs)) delete objs[k]; Object.assign(objs, old); need.clear(); gone.length = 0; }
  }
  if (full) {
    const now = await listAll(acc, url);
    for (const k of Object.keys(objs)) if (!now.has(k)) { delete objs[k]; gone.push(k); }
    for (const [k, e] of now) if (!objs[k] || !e.etag || objs[k].etag !== e.etag) need.set(k, e.path);
  }
  const skipped = await fetchObjects(acc, url, need, objs);
  // Wurde etwas ausgelassen, bleibt der alte Stand gemerkt: Der nächste Abgleich fragt dann noch einmal danach.
  return { ctag: skipped ? prev.ctag ?? null : ctag, token: skipped ? prev.token ?? null : next, objs, changed: [...need.keys()], gone, skipped };
}

// ---------- Schreiben ----------
// etag = bekannter Stand (sonst neu anlegen). Hat sich der Termin beim Anbieter geändert, kommt Status 412.
async function put(acc, url, ics, { etag = null, fresh = false } = {}) {
  const r = await request(acc, "PUT", url, { body: ics, headers: { "content-type": "text/calendar; charset=utf-8", ...(fresh ? { "if-none-match": "*" } : etag ? { "if-match": etag } : {}) } });
  if (![200, 201, 204].includes(r.status)) throw new DavError(explain(r.status, acc), r.status);
  return { etag: r.headers.get("etag") || null, url: r.url };
}
async function fetchOne(acc, url) {
  const r = await request(acc, "GET", url, { max: 5 * MB });
  if (r.status !== 200) throw new DavError(explain(r.status, acc), r.status);
  return { etag: r.headers.get("etag"), ics: I.keepText(r.body) };
}
async function del(acc, url, etag = null) {
  const r = await request(acc, "DELETE", url, { headers: etag ? { "if-match": etag } : {} });
  if (![200, 202, 204, 404, 410].includes(r.status)) throw new DavError(explain(r.status, acc), r.status);
}

module.exports = { DAV, CAL, CS, APPLE, parseXml, kid, kids, textIn, xml, PRESETS, presetUrl, explain, netError, DavError, site, normUrl, canon, color, setTransport, transport: (...a) => transport(...a), readLimited, request, multistatus, discover, addresses, sync, put, del, fetchOne };
