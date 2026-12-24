// Home Control – © 2026 Niko.T (github.com/niko-apps) · MIT-Lizenz
// Produktsuche für die Bildersammlung. Fragt erst auf Klick im Internet nach, kostet nichts und braucht keinen Schlüssel:
//   z = Geräteliste von Zigbee2MQTT (Zigbee, auch viele Hue-, IKEA-, Aqara-Geräte), t = Tasmota-Liste (WLAN-Geräte).
//   Beide Listen werden einmal geladen, 30 Tage im Datenordner behalten und dann hier zu Hause durchsucht.
//   Dazu: Bilder aus dem Link einer Produktseite lesen (für Matter, Thread und alles andere).
// Schutz: nur http/https auf üblichen Anschlüssen, keine Adressen aus dem Heimnetz, Größe und Zeit begrenzt.
"use strict";
const http = require("http"), https = require("https"), dns = require("dns"), net = require("net"), zlib = require("zlib");
const { readJSON, writeJSON, log } = require("./core");

const FILE = "produktliste.json", TAGE = 30, Z = "https://www.zigbee2mqtt.io", T = "https://templates.blakadder.com", AGENT = "Mozilla/5.0 (compatible; HomeControl)";

// ---------- sicher laden ----------
const SPERRE = new net.BlockList();
for (const [a, n] of [["0.0.0.0", 8], ["10.0.0.0", 8], ["100.64.0.0", 10], ["127.0.0.0", 8], ["169.254.0.0", 16], ["172.16.0.0", 12], ["192.0.0.0", 24], ["192.168.0.0", 16], ["198.18.0.0", 15], ["224.0.0.0", 3]]) SPERRE.addSubnet(a, n, "ipv4");
function oeffentlich(ip) {
  if (net.isIPv4(ip)) return !SPERRE.check(ip, "ipv4");
  if (!net.isIPv6(ip)) return false;
  const v4 = /^::(?:ffff:)?(\d+\.\d+\.\d+\.\d+)$/i.exec(ip); if (v4) return oeffentlich(v4[1]);
  return /^[23][0-9a-f]{3}:/i.test(ip) && !/^2002:/i.test(ip) && !/^2001:0{0,3}:/i.test(ip);   // nur das öffentliche Netz (2000::/3), ohne Tunnel zu alten Adressen
}
// Die Adresse wird genau dort geprüft, wo die Verbindung entsteht. So hilft auch ein Name nicht, der plötzlich ins Heimnetz zeigt
function nachsehen(host, opt, cb) {
  dns.lookup(host, { all: true, family: opt.family || 0 }, (e, l) => {
    if (e) return cb(e); const gut = l.filter((x) => oeffentlich(x.address)); if (!gut.length || gut.length !== l.length) return cb(new Error("Diese Adresse ist nicht erlaubt"));
    if (opt.all) cb(null, gut); else cb(null, gut[0].address, gut[0].family);
  });
}
function adresse(u, basis) {
  let x; try { x = new URL(String(u), basis); } catch { throw new Error("Das ist kein gültiger Link"); }
  if (!/^https?:$/.test(x.protocol) || x.username || x.password || (x.port && !["80", "443"].includes(x.port))) throw new Error("Diese Adresse ist nicht erlaubt");
  const h = x.hostname.replace(/^\[|\]$/g, ""); if ((net.isIP(h) && !oeffentlich(h)) || /(^|\.)(localhost|local|lan|home|internal|fritz\.box)$/i.test(h) || !/[.:]/.test(h)) throw new Error("Diese Adresse ist nicht erlaubt");
  return x;
}
function einmal(u, { max, ms, accept }) {
  return new Promise((ja, nein) => {
    const ende = (f, v) => { clearTimeout(uhr); f(v); }, r = (u.protocol === "https:" ? https : http).get(u, { lookup: nachsehen, headers: { "user-agent": AGENT, accept, "accept-language": "de,en;q=0.8", "accept-encoding": "gzip, deflate, br" } }, (a) => {
      if (a.statusCode >= 300 && a.statusCode < 400 && a.headers.location) { a.resume(); return ende(ja, { weiter: a.headers.location }); }
      if (a.statusCode !== 200) { a.resume(); return ende(nein, Object.assign(new Error("Die Seite antwortet nicht (" + a.statusCode + ")"), { status: a.statusCode })); }
      const art = String(a.headers["content-encoding"] || "").toLowerCase(), s = art === "gzip" ? a.pipe(zlib.createGunzip()) : art === "br" ? a.pipe(zlib.createBrotliDecompress()) : art === "deflate" ? a.pipe(zlib.createInflate()) : a, teile = []; let n = 0;
      s.on("data", (c) => { n += c.length; if (n > max) { r.destroy(); return ende(nein, new Error("Die Datei ist zu groß")); } teile.push(c); }); s.on("end", () => ende(ja, { data: Buffer.concat(teile), type: String(a.headers["content-type"] || "") })); s.on("error", (e) => ende(nein, e)); a.on("error", (e) => ende(nein, e));
    });
    const uhr = setTimeout(() => { r.destroy(); nein(new Error("Die Seite braucht zu lange")); }, ms); r.on("error", (e) => ende(nein, e));
  });
}
async function hole(u, { max = 3_000_000, ms = 15_000, accept = "*/*" } = {}) {
  let x = adresse(u); for (let i = 0; i < 6; i++) { const r = await einmal(x, { max, ms, accept }); if (!r.weiter) return { ...r, url: x.href }; x = adresse(r.weiter, x); }
  throw new Error("Die Seite leitet zu oft weiter");
}
const web = { hole };   // für die Tests austauschbar

// ---------- Listen ----------
const wert = (s, n) => { const m = new RegExp(`"${n}":\\s*"((?:[^"\\\\]|\\\\.)*)"`).exec(s); if (!m) return ""; try { return JSON.parse(`"${m[1]}"`).trim(); } catch { return m[1].trim(); } };
// Zigbee2MQTT: [Modell, Hersteller, Beschreibung, Bild]
function liesZ(text) {
  const out = []; for (const b of text.split(/(?="model":\s*")/).slice(1)) { const bild = /images\/devices\/([^"\\/]+)\.png/.exec(b)?.[1], m = wert(b, "model"); if (bild && m) out.push([m, wert(b, "vendor"), wert(b, "description"), bild]); }
  return out;
}
// Tasmota: die Datei ist kein sauberes JSON, darum Eintrag für Eintrag. [Modell, Name, Art, Bild]
function liesT(text) {
  const out = []; for (const b of text.split(/(?="name":\s*")/).slice(1)) { const bild = wert(b, "image"), n = wert(b, "name"); if (n && (/^\/assets\/device_images\/[^/]+\.(webp|png|jpe?g)$/i.test(bild) || /^https:\/\//.test(bild))) out.push([wert(b, "model"), n, wert(b, "type"), bild]); }
  return out;
}
let L = null, laedt = null;
async function neuLaden() {
  const alt = readJSON(FILE, null), [z, t] = await Promise.allSettled([
    (async () => { const s = (await web.hole(Z + "/supported-devices/", { ms: 20_000 })).data.toString("utf8"), j = /assets\/README-[\w-]+\.js/.exec(s)?.[0]; if (!j) throw new Error("Liste nicht gefunden"); const l = liesZ((await web.hole(`${Z}/${j}`, { max: 12_000_000, ms: 60_000 })).data.toString("utf8")); if (l.length < 100) throw new Error("Liste ist leer"); return l; })(),
    (async () => { const l = liesT((await web.hole(T + "/templates.json", { max: 12_000_000, ms: 60_000 })).data.toString("utf8")); if (l.length < 100) throw new Error("Liste ist leer"); return l; })(),
  ]);
  for (const [n, r] of [["Zigbee2MQTT", z], ["Tasmota", t]]) if (r.status === "rejected") log(`[BILDER] Liste ${n}: ${r.reason.message}`);
  if (z.status === "rejected" && t.status === "rejected") { if (alt) return (L = alt); throw new Error("Die Gerätelisten sind gerade nicht erreichbar. Ein Link oder ein eigenes Foto geht trotzdem."); }
  L = { at: z.status === t.status ? Date.now() : Date.now() - (TAGE - 1) * 864e5, z: z.value || alt?.z || [], t: t.value || alt?.t || [] }; writeJSON(FILE, L); log(`[BILDER] Gerätelisten geladen: ${L.z.length} Zigbee, ${L.t.length} WLAN`); return L;
}
async function listen() { L ||= readJSON(FILE, null); if (L && Date.now() - L.at < TAGE * 864e5) return L; laedt ||= neuLaden().finally(() => (laedt = null)); return laedt; }
const glatt = (s) => String(s || "").toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/ß/g, "ss");
// Beide Listen sind englisch: deutsche Wörter für Gerätearten mitsuchen
const AUF_EN = { lampe: "light|lamp|bulb", licht: "light", leuchte: "light|lamp", birne: "bulb", gluhbirne: "bulb", stehlampe: "floor lamp|floor", tischlampe: "table lamp|table", deckenlampe: "ceiling", deckenleuchte: "ceiling", strahler: "spot|downlight", steckdose: "plug|outlet|socket", schalter: "switch", thermostat: "thermostat|radiator", heizung: "radiator|thermostat|heating", rollladen: "shutter|curtain|blind|cover", rollo: "blind|shutter|shade", fenster: "window", tur: "door", bewegung: "motion", bewegungsmelder: "motion|occupancy", temperatur: "temperature", feuchte: "humidity", rauchmelder: "smoke", wasser: "water", ventilator: "fan", taster: "button|switch|remote", fernbedienung: "remote", lichterkette: "string|strip", band: "strip", streifen: "strip", sirene: "siren", kamera: "camera", schloss: "lock", dimmer: "dimmer|dimmable" };
function treffer(l, worte, art) {
  const out = []; for (const e of l) {
    const [m, h, b] = e, mm = glatt(m), hh = glatt(h), alles = `${hh} ${mm} ${glatt(b)}`, dicht = alles.replace(/[\s\-_.]/g, ""); let p = 0;
    for (const w of worte) { const wd = w.replace(/[\s\-_.]/g, ""), en = AUF_EN[w]?.split("|"); if (mm === w) p += 12; else if (hh === w) p += 6; else if (wd && mm.replace(/[\s\-_.]/g, "").startsWith(wd)) p += 7; else if (alles.includes(w)) p += 3; else if (en?.some((x) => alles.includes(x))) p += 3; else if (wd.length > 3 && dicht.includes(wd)) p += 2; else { p = 0; break; } }
    if (p) out.push([p, art, e]);
  }
  return out;
}
const unsinn = /^(the|and|with|mit|und|von|fur|gmbh|inc|ltd|co)$/;
async function suche(q) {
  const worte = [...new Set(glatt(q).split(/[\s,;/()]+/).filter((w) => w && !unsinn.test(w)))].slice(0, 8); if (!worte.length) return { liste: [], genau: true };
  const l = await listen(); let r = [...treffer(l.z, worte, "z"), ...treffer(l.t, worte, "t")], genau = true;
  // Nichts passt ganz: das Wort weglassen, ohne das am meisten übrig bleibt (z. B. ein Farbname im Produktnamen)
  if (!r.length && worte.length > 1) { genau = false; for (const i of worte.keys()) { const o = worte.filter((_, k) => k !== i); r.push(...treffer(l.z, o, "z"), ...treffer(l.t, o, "t")); } const da = new Set(); r = r.sort((a, b) => b[0] - a[0]).filter((x) => !da.has(x[2]) && da.add(x[2])); }
  r.sort((a, b) => b[0] - a[0]);
  return { genau, liste: r.slice(0, 48).map(([, art, [m, h, b, bild]]) => (art === "z" ? { name: glatt(b).startsWith(glatt(h)) || !b ? b || `${h} ${m}` : `${h} ${b}`, text: m, hersteller: h, modell: m, bild: "z:" + bild } : { name: h, text: [b, m].filter(Boolean).join(" · "), hersteller: h.split(" ")[0], modell: m, bild: "t:" + bild })) };
}

// ---------- Bilder ----------
const ART = (b) => (b.length < 60 ? null : b[0] === 0x89 && b.toString("latin1", 1, 4) === "PNG" ? "image/png" : b[0] === 0xff && b[1] === 0xd8 ? "image/jpeg" : b.toString("latin1", 0, 4) === "RIFF" && b.toString("latin1", 8, 12) === "WEBP" ? "image/webp" : /^GIF8/.test(b.toString("latin1", 0, 4)) ? "image/gif" : /^ftyp(avif|avis)/.test(b.toString("latin1", 4, 12)) ? "image/avif" : null);
const merk = new Map(); let platz = 0;   // kleine Merkliste, damit beim Blättern nichts doppelt geladen wird
async function bild(key) {
  const k = String(key || ""), u = /^z:[^/\\]{1,120}$/.test(k) ? `${Z}/images/devices/${encodeURIComponent(k.slice(2))}.png` : /^t:\/assets\/device_images\/[^/\\]{1,160}$/.test(k) ? T + encodeURI(k.slice(2)) : /^[tu]:https?:\/\//.test(k) ? k.slice(2) : ""; if (!u || u.length > 2000) throw new Error("Unbekanntes Bild");
  if (merk.has(k)) return merk.get(k);
  const r = await web.hole(u, { max: 12_000_000, accept: "image/png,image/webp,image/jpeg,image/*;q=0.8" }), type = ART(r.data); if (!type) throw new Error("Unter diesem Link ist kein Bild");
  const e = { data: r.data, type }; platz += r.data.length; merk.set(k, e); for (const [a, b] of merk) { if (platz < 25_000_000 && merk.size < 200) break; merk.delete(a); platz -= b.data.length; } return e;
}
const klar = (s) => String(s || "").replace(/&#x([0-9a-f]+);/gi, (_, h) => String.fromCodePoint(Math.min(0x10ffff, parseInt(h, 16)))).replace(/&#(\d+);/g, (_, d) => String.fromCodePoint(Math.min(0x10ffff, +d))).replace(/&quot;/g, '"').replace(/&apos;/g, "'").replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&nbsp;/g, " ").replace(/&amp;/g, "&").trim();
const attr = (tag, n) => { const m = new RegExp(`\\s${n}\\s*=\\s*(?:"([^"]*)"|'([^']*)'|([^\\s>]+))`, "i").exec(tag); return m ? klar(m[1] ?? m[2] ?? m[3]) : ""; };
// Bilder und Name aus einer Produktseite: was die Seite selbst als Produktbild angibt, zuerst
function ausSeite(html, url) {
  const bilder = [], da = new Set(), dazu = (u) => { if (!u || /^data:|\.svg(\?|$)/i.test(u)) return; try { const x = adresse(u, url).href; if (!da.has(x) && x.length < 1900) { da.add(x); bilder.push(x); } } catch {} };
  const meta = {}; for (const [t] of html.matchAll(/<meta\b[^>]*>/gi)) { const n = (attr(t, "property") || attr(t, "name") || attr(t, "itemprop")).toLowerCase(), c = attr(t, "content"); if (!n || !c) continue; meta[n] ??= c; if (/^(og:image(:secure_url|:url)?|twitter:image(:src)?|image)$/.test(n)) dazu(c); }
  let name = "", marke = ""; const geh = (o, tief = 0) => { if (!o || typeof o !== "object" || tief > 6) return; if (Array.isArray(o)) return o.forEach((x) => geh(x, tief + 1)); if (/product/i.test([].concat(o["@type"] || []).join(" "))) { name ||= klar(o.name); marke ||= klar(typeof o.brand === "string" ? o.brand : o.brand?.name); for (const b of [].concat(o.image || [])) dazu(typeof b === "string" ? b : b?.url || b?.contentUrl); } for (const v of Object.values(o)) if (v && typeof v === "object") geh(v, tief + 1); };
  for (const [, j] of html.matchAll(/<script[^>]*type\s*=\s*["']?application\/ld\+json["']?[^>]*>([\s\S]*?)<\/script>/gi)) try { geh(JSON.parse(j)); } catch {}
  for (const [t] of html.matchAll(/<img\b[^>]*>/gi)) { if (bilder.length >= 24) break; const w = +attr(t, "width") || 0; if (w && w < 200) continue; const set = attr(t, "srcset") || attr(t, "data-srcset"), gross = set.split(/,\s+/).map((x) => x.trim().split(/\s+/)).sort((a, b) => parseFloat(b[1] || 0) - parseFloat(a[1] || 0))[0]?.[0]; dazu(gross || attr(t, "data-src") || attr(t, "src")); }
  return { name: (name || meta["og:title"] || klar(/<title[^>]*>([^<]*)/i.exec(html)?.[1])).slice(0, 120), hersteller: (marke || meta["product:brand"] || meta["og:brand"] || "").slice(0, 60), bilder: bilder.slice(0, 24) };
}
// Links aus der Bildersuche zeigen erst auf die Suchmaschine: das eigentliche Bild steht darin
function auspacken(u) { const x = adresse(u), p = x.searchParams; if (/(^|\.)google\.[a-z.]+$/.test(x.hostname) && (p.get("imgurl") || p.get("url") || p.get("q")?.startsWith("http"))) return p.get("imgurl") || p.get("url") || p.get("q"); if (/(^|\.)bing\.com$/.test(x.hostname) && p.get("mediaurl")) return p.get("mediaurl"); if (/(^|\.)duckduckgo\.com$/.test(x.hostname) && p.get("u")) return p.get("u"); return x.href; }
async function link(u) {
  const ziel = auspacken(String(u || "").trim()); let r;
  try { r = await web.hole(ziel, { max: 12_000_000, accept: "text/html,application/xhtml+xml,image/*;q=0.9,*/*;q=0.5" }); }
  catch (e) { if ([401, 403, 429, 503].includes(e.status)) throw new Error("Diese Seite lässt sich nicht automatisch lesen. Kopiere das Bild dort (Rechtsklick → Bild kopieren) und füge es hier ein."); throw e; }
  if (ART(r.data)) return { name: "", hersteller: "", liste: [{ name: "", text: "", bild: "u:" + r.url }] };
  const s = ausSeite(r.data.subarray(0, 4_000_000).toString("utf8"), r.url); if (!s.bilder.length) throw new Error("Auf dieser Seite wurde kein Bild gefunden. Kopiere das Bild dort (Rechtsklick → Bild kopieren) und füge es hier ein.");
  return { name: s.name, hersteller: s.hersteller, liste: s.bilder.map((b) => ({ name: s.name, text: new URL(b).hostname, hersteller: s.hersteller, modell: "", bild: "u:" + b })) };
}
// Hersteller und Modell, wie Home Assistant sie kennt: damit ist die Suche schon ausgefüllt
async function vorschlag(id) {
  if (!/^[a-z_]+\.[a-z0-9_]+$/.test(String(id || ""))) return "";
  try { const ha = require("./ha"), e = await ha.wsCall("config/entity_registry/get", { entity_id: id }); if (!e?.device_id) return ""; const d = (await ha.wsCall("config/device_registry/list")).find((x) => x.id === e.device_id) || {}, m = String(d.model_id || d.model || "").replace(/\s*\([^)]*\)\s*$/, ""), h = String(d.manufacturer || "").replace(/^Signify Netherlands B\.V\.$/i, "Philips"); return m && glatt(m).startsWith(glatt(h)) ? m : `${h} ${m}`.trim().slice(0, 80); } catch { return ""; }
}
module.exports = { suche, bild, link, vorschlag, _web: web, _test: { oeffentlich, adresse, liesZ, liesT, ausSeite, auspacken, ART, leeren: () => { L = null; merk.clear(); platz = 0; } } };
