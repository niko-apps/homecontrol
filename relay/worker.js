// Home Control – © 2026 Niko.T (github.com/niko-apps) · MIT-Lizenz
// Home Control Push-Relay – Cloudflare Worker (eine Datei, keine Zusatzpakete).
//
// Wofür? Die App Store-Version der App gehört dem Herausgeber. Nur er hat den Apple-Push-Schlüssel (.p8)
// für diese App. Damit trotzdem JEDER seinen eigenen Server betreiben kann, ohne den Schlüssel zu kennen,
// reicht der Server Anrufe über dieses Relay weiter. Das Relay speichert pro iPhone nur:
//   Geräte-ID (zufällig), Apple-Push-Token, Prüfwert (SHA-256) des Geräte-Geheimnisses, Sandbox ja/nein, Zeitstempel.
// Inhalte von Anrufen werden weder gespeichert noch protokolliert.
//
// Einstellungen im Cloudflare-Dashboard (Worker → Settings → Variables and Secrets / Bindings):
//   APNS_KEY      (Secret)    Inhalt der AuthKey_XXXXXXXXXX.p8 (komplett, mit BEGIN/END-Zeilen)
//   APNS_KEY_ID   (Variable)  10-stellige Key ID
//   APNS_TEAM_ID  (Variable)  10-stellige Team ID
//   BUNDLE_ID     (Variable)  Bundle ID der App Store-App, z. B. com.example.HomeControl
//   DEVICES       (KV-Namespace-Binding)
//   CONTACT       (Variable, optional) Kontakt-E-Mail für die Datenschutz-Seite
//   ADMIN_TOKEN   (Secret, optional)   Verwaltungs-Schlüssel für die Relay-Seite im Server (mind. 32 Zeichen)
//   CALLS         (Analytics-Engine-Binding, optional, Dataset „homecontrol_calls“) – Statistik ohne Speichervorgänge
//   CF_ACCOUNT_ID (Variable, optional) + CF_API_TOKEN (Secret, optional, Recht „Account Analytics: Read“)
//                 – damit das Relay die Statistik für den Server abfragen kann
//
// Schnittstelle:
//   POST /v1/register   {token, secret, sandbox, device_id?, platform?: "android"}            -> {device_id}
//   POST /v1/push       Authorization: Bearer <secret>
//                       {device_id, kind, details}                      -> {status, reason?, notice?}
//   POST /v1/unregister Authorization: Bearer <secret> {device_id}      -> {ok}
//   GET  /v1/admin/config           Authorization: Bearer <ADMIN_TOKEN> -> Einstellungen + Geräte
//   POST /v1/admin/config  {…}      Authorization: Bearer <ADMIN_TOKEN> -> Einstellungen ändern
//   GET  /v1/admin/stats            Authorization: Bearer <ADMIN_TOKEN> -> Anrufe je Gerät (1/7/30 Tage)
//   GET  /privacy       Datenschutzerklärung (für App Store Connect)
//   GET  /health        {ok, version}

const VERSION = "54";
const DEVICE_TTL_SECONDS = 400 * 24 * 3600; // ungenutzte Einträge verschwinden nach ~13 Monaten
const DEFAULTS = { paused: false, closed: false, max_per_hour: 30, max_per_day: 100, notice: "", devices: {} };

export default {
  async fetch(request, env) {
    const url = new URL(request.url);
    try {
      if (request.method === "GET" && url.pathname === "/health") return json({ ok: true, version: VERSION });
      if (request.method === "GET" && (url.pathname === "/privacy" || url.pathname === "/datenschutz")) return privacyPage(env);
      if (request.method === "GET" && url.pathname === "/") {
        return new Response(appName(env) + " Push-Relay. Datenschutz: /privacy\n", { headers: { "content-type": "text/plain; charset=utf-8" } });
      }
      if (url.pathname.startsWith("/v1/admin/")) return await admin(request, url, env);
      if (request.method !== "POST") return json({ error: "not_found" }, 404);

      const body = await readJSON(request);
      if (url.pathname === "/v1/register") return await register(body, env);
      if (url.pathname === "/v1/push") return await push(body, bearer(request), env);
      if (url.pathname === "/v1/unregister") return await unregister(body, bearer(request), env);
      return json({ error: "not_found" }, 404);
    } catch (err) {
      return json({ error: "server_error", detail: String(err && err.message || err) }, 500);
    }
  },
};

// ---------- Einstellungen (vom Herausgeber im Server änderbar) ----------
// Liegen als ein einziger Eintrag „cfg“ im KV-Speicher. Gelesen wird höchstens alle 30 Sekunden.

let cfgCache = null;
let cfgCachedAt = 0;

async function loadConfig(env, fresh = false) {
  if (!fresh && cfgCache && Date.now() - cfgCachedAt < 30000) return cfgCache;
  let stored = {};
  try { stored = JSON.parse(await env.DEVICES.get("cfg") || "{}"); } catch { stored = {}; }
  const cfg = { ...DEFAULTS, ...stored };
  if (!stored.max_per_hour && env.MAX_PUSH_PER_HOUR) cfg.max_per_hour = parseInt(env.MAX_PUSH_PER_HOUR, 10) || DEFAULTS.max_per_hour;
  if (!stored.max_per_day && env.MAX_PUSH_PER_DAY) cfg.max_per_day = parseInt(env.MAX_PUSH_PER_DAY, 10) || DEFAULTS.max_per_day;
  if (env.RELAY_PAUSED === "true") cfg.paused = true;   // Notschalter direkt im Dashboard
  cfg.devices = cfg.devices && typeof cfg.devices === "object" ? cfg.devices : {};
  cfgCache = cfg; cfgCachedAt = Date.now();
  return cfg;
}

function clampInt(v, min, max, fallback) {
  const n = parseInt(v, 10);
  return Number.isFinite(n) ? Math.min(max, Math.max(min, n)) : fallback;
}

function cleanText(v, max) { return String(v ?? "").replace(/[\u0000-\u001f]/g, " ").trim().slice(0, max); }

// ---------- Zählen ohne Speichervorgänge ----------
// Bevorzugt im Cloudflare-Cache (kostenlos, je Rechenzentrum – genau genug gegen Missbrauch).
// Funktioniert der Cache nicht (z. B. auf manchen workers.dev-Adressen), wird automatisch der KV-Speicher genommen.

let counterMode = null; // "cache" | "kv"

async function detectCounterMode() {
  if (counterMode) return counterMode;
  try {
    const probe = new Request("https://relay.counter/probe/" + randomHex(8));
    await caches.default.put(probe, new Response("1", { headers: { "cache-control": "max-age=60" } }));
    const back = await caches.default.match(probe);
    counterMode = back && (await back.text()) === "1" ? "cache" : "kv";
    if (back) await caches.default.delete(probe);
  } catch { counterMode = "kv"; }
  return counterMode;
}

async function bump(env, key, ttl) {
  if (await detectCounterMode() === "cache") {
    const req = new Request("https://relay.counter/" + key);
    const hit = await caches.default.match(req);
    const n = (hit ? parseInt(await hit.text(), 10) || 0 : 0) + 1;
    await caches.default.put(req, new Response(String(n), { headers: { "cache-control": "max-age=" + ttl } }));
    return n;
  }
  const n = parseInt(await env.DEVICES.get("rl:" + key) || "0", 10) + 1;
  await env.DEVICES.put("rl:" + key, String(n), { expirationTtl: Math.max(60, ttl) });
  return n;
}

// Zählt einen Anruf und liefert die Anzahl in dieser Stunde und an diesem Tag.
// Im KV-Rückfall genügt ein einziger Schreibvorgang (Stunde und Tag in einem Eintrag).
async function countCall(env, id) {
  const hour = Math.floor(Date.now() / 3600000), day = Math.floor(Date.now() / 86400000);
  if (await detectCounterMode() === "cache") {
    return { inHour: await bump(env, id + ":h:" + hour, 3700), inDay: await bump(env, id + ":d:" + day, 90000) };
  }
  const key = "rl:" + id + ":" + day;
  let c = {};
  try { c = JSON.parse(await env.DEVICES.get(key) || "{}"); } catch { c = {}; }
  const next = { day: (c.day || 0) + 1, hour, inHour: c.hour === hour ? (c.inHour || 0) + 1 : 1 };
  await env.DEVICES.put(key, JSON.stringify(next), { expirationTtl: 90000 });
  return { inHour: next.inHour, inDay: next.day };
}

// Statistik: ein Datenpunkt pro Anruf in Analytics Engine (kein KV, kostenlos im Rahmen des Gratis-Tarifs).
// Gespeichert werden nur zufällige Geräte-ID und Ergebnis (ok, Grenze, gesperrt …) – kein Anlass, kein Inhalt.
function record(env, deviceId, outcome, apnsStatus = 0) {
  try {
    if (env.CALLS && env.CALLS.writeDataPoint) {
      env.CALLS.writeDataPoint({ indexes: [deviceId.slice(0, 32)], blobs: [deviceId, outcome], doubles: [1, apnsStatus] });
    }
  } catch { /* Statistik darf Anrufe nie aufhalten */ }
}

// ---------- Endpunkte ----------

async function register(body, env) {
  // iPhone: VoIP-Token (hex). Android: Firebase-Token (Buchstaben, Ziffern, : _ -).
  const android = body.platform === "android";
  const token = android ? String(body.token || "") : String(body.token || "").toLowerCase();
  const secret = String(body.secret || "");
  if (android ? !/^[A-Za-z0-9:_-]{100,400}$/.test(token) : !/^[0-9a-f]{64,200}$/.test(token)) return json({ error: "invalid_token" }, 400);
  if (secret.length < 32 || secret.length > 128) return json({ error: "invalid_secret" }, 400);
  const secretHash = await sha256(secret);

  // Bestehendes Gerät aktualisieren (neues Push-Token) – nur mit dem passenden Geheimnis.
  let deviceId = String(body.device_id || "");
  if (deviceId) {
    const existing = await loadDevice(env, deviceId);
    if (!existing || existing.secret_hash !== secretHash) deviceId = "";
  }
  if (!deviceId) {
    const cfg = await loadConfig(env);
    if (cfg.closed) return json({ error: "relay_closed", notice: cfg.notice || "Das Relay nimmt keine neuen iPhones mehr an." }, 403);
    deviceId = randomHex(16);
  }

  const now = Math.floor(Date.now() / 1000);
  await env.DEVICES.put("dev:" + deviceId, JSON.stringify({
    token, secret_hash: secretHash, sandbox: body.sandbox === true, platform: android ? "android" : "ios", updated: now,
  }), { expirationTtl: DEVICE_TTL_SECONDS, metadata: { updated: now, sandbox: body.sandbox === true, platform: android ? "android" : "ios" } });
  return json({ device_id: deviceId });
}

async function push(body, secret, env) {
  const id = String(body.device_id || "");
  const device = await authorizedDevice(env, id, secret);
  if (!device) return json({ error: "unauthorized" }, 401);

  const kind = String(body.kind || "").slice(0, 40);
  const cfg = await loadConfig(env);
  const own = cfg.devices[id] || {};
  const notice = cleanText(own.message || cfg.notice || "", 300) || undefined;

  if (cfg.paused) { record(env, id, "paused"); return json({ error: "relay_paused", notice: notice || "Das Relay ist gerade pausiert." }, 503); }
  if (own.blocked) { record(env, id, "blocked"); return json({ error: "device_blocked", notice: notice || "Anrufe für dieses iPhone sind gesperrt." }, 403); }

  // Schutz vor Missbrauch: Grenze pro Stunde und pro Tag (je iPhone einstellbar).
  const perHour = clampInt(own.max_per_hour ?? cfg.max_per_hour, 1, 10000, DEFAULTS.max_per_hour);
  const perDay = clampInt(own.max_per_day ?? cfg.max_per_day, 1, 100000, DEFAULTS.max_per_day);
  const { inHour, inDay } = await countCall(env, id);
  if (inHour > perHour || inDay > perDay) {
    record(env, id, "rate_limited");
    const which = inHour > perHour ? `${perHour} Anrufe pro Stunde` : `${perDay} Anrufe pro Tag`;
    return json({ error: "rate_limited", limit_hour: perHour, limit_day: perDay,
                  notice: notice || `Grenze des Relays erreicht (${which}). Weitere Anrufe gehen später wieder.` }, 429);
  }

  const details = String(body.details || kind || appName(env)).slice(0, 160);
  if (device.platform === "android") return await pushAndroid(env, id, device, kind, details, { notice, inHour, perHour, inDay, perDay });
  const payload = { aps: { alert: details }, kind, details };

  const host = device.sandbox ? "https://api.sandbox.push.apple.com" : "https://api.push.apple.com";
  const resp = await fetch(host + "/3/device/" + device.token, {
    method: "POST",
    headers: {
      authorization: "bearer " + await providerToken(env),
      "apns-topic": env.BUNDLE_ID + ".voip",
      "apns-push-type": "voip",
      "apns-priority": "10",
      "apns-expiration": "0",
    },
    body: JSON.stringify(payload),
  });
  let reason;
  if (resp.status !== 200) {
    try { reason = (await resp.json()).reason; } catch { reason = undefined; }
    // App gelöscht → Eintrag entfernen.
    if (resp.status === 410) await env.DEVICES.delete("dev:" + id);
  }
  record(env, id, resp.status === 200 ? "ok" : "apns_error", resp.status);
  return json({ status: resp.status, reason, notice, used_hour: inHour, limit_hour: perHour, used_day: inDay, limit_day: perDay });
}

// Android: Firebase Cloud Messaging (HTTP v1), Daten-Nachricht mit hoher Priorität → App klingelt.
async function pushAndroid(env, id, device, kind, details, lim) {
  let resp;
  try {
    const sa = fcmAccount(env);
    resp = await fetch(`https://fcm.googleapis.com/v1/projects/${sa.project_id}/messages:send`, {
      method: "POST",
      headers: { authorization: "Bearer " + await fcmAccessToken(env), "content-type": "application/json" },
      body: JSON.stringify({ message: { token: device.token, data: { kind, details }, android: { priority: "high", ttl: "30s" } } }),
    });
  } catch (e) {
    record(env, id, "fcm_error", 0);
    return json({ status: 500, reason: "fcm_not_configured" });
  }
  let reason;
  if (resp.status !== 200) {
    try { reason = (await resp.json()).error?.status; } catch { reason = undefined; }
    // App gelöscht oder Token abgelaufen → Eintrag entfernen.
    if (resp.status === 404 || reason === "UNREGISTERED") await env.DEVICES.delete("dev:" + id);
  }
  record(env, id, resp.status === 200 ? "ok" : "fcm_error", resp.status);
  return json({ status: resp.status, reason, notice: lim.notice, used_hour: lim.inHour, limit_hour: lim.perHour, used_day: lim.inDay, limit_day: lim.perDay });
}

function fcmAccount(env) {
  const sa = JSON.parse(String(env.FCM_SERVICE_ACCOUNT || "{}"));
  if (!sa.project_id || !sa.private_key || !sa.client_email) throw new Error("FCM_SERVICE_ACCOUNT fehlt");
  return sa;
}

// Google-Zugangstoken aus dem Dienstkonto (RS256-JWT), 1 Stunde gültig → 50 Minuten zwischenspeichern.
let fcmToken = null, fcmAt = 0;
async function fcmAccessToken(env) {
  const now = Math.floor(Date.now() / 1000);
  if (fcmToken && now - fcmAt < 50 * 60) return fcmToken;
  const sa = fcmAccount(env);
  const pem = sa.private_key.replace(/-----[^-]+-----/g, "").replace(/\s+/g, "");
  const der = Uint8Array.from(atob(pem), c => c.charCodeAt(0));
  const key = await crypto.subtle.importKey("pkcs8", der, { name: "RSASSA-PKCS1-v1_5", hash: "SHA-256" }, false, ["sign"]);
  const enc = new TextEncoder();
  const head = b64url(enc.encode(JSON.stringify({ alg: "RS256", typ: "JWT" })));
  const claims = b64url(enc.encode(JSON.stringify({ iss: sa.client_email, scope: "https://www.googleapis.com/auth/firebase.messaging",
    aud: "https://oauth2.googleapis.com/token", iat: now, exp: now + 3600 })));
  const sig = await crypto.subtle.sign("RSASSA-PKCS1-v1_5", key, enc.encode(head + "." + claims));
  const jwt = head + "." + claims + "." + b64url(new Uint8Array(sig));
  const r = await fetch("https://oauth2.googleapis.com/token", {
    method: "POST", headers: { "content-type": "application/x-www-form-urlencoded" },
    body: "grant_type=urn%3Aietf%3Aparams%3Aoauth%3Agrant-type%3Ajwt-bearer&assertion=" + jwt,
  });
  const d = await r.json();
  if (!d.access_token) throw new Error("Google-Anmeldung fehlgeschlagen");
  fcmToken = d.access_token; fcmAt = now;
  return fcmToken;
}

async function unregister(body, secret, env) {
  const id = String(body.device_id || "");
  if (!await authorizedDevice(env, id, secret)) return json({ error: "unauthorized" }, 401);
  await env.DEVICES.delete("dev:" + id);
  return json({ ok: true });
}

// ---------- Verwaltung (nur für den Herausgeber, über den Server) ----------

async function admin(request, url, env) {
  const expected = String(env.ADMIN_TOKEN || "");
  if (expected.length < 32) return json({ error: "admin_disabled", detail: "ADMIN_TOKEN (mind. 32 Zeichen) als Secret anlegen" }, 403);
  if (!timingSafeEqual(await sha256(bearer(request)), await sha256(expected))) return json({ error: "unauthorized" }, 401);

  if (url.pathname === "/v1/admin/config" && request.method === "GET") {
    const cfg = await loadConfig(env, true);
    return json({ version: VERSION, counter_mode: await detectCounterMode(), stats_ready: !!(env.CALLS && env.CF_ACCOUNT_ID && env.CF_API_TOKEN),
                  config: cfg, devices: await listDevices(env) });
  }
  if (url.pathname === "/v1/admin/config" && request.method === "POST") {
    const patch = await readJSON(request);
    const cur = await loadConfig(env, true);
    const next = { ...cur, devices: { ...cur.devices } };
    if ("paused" in patch) next.paused = patch.paused === true;
    if ("closed" in patch) next.closed = patch.closed === true;
    if ("max_per_hour" in patch) next.max_per_hour = clampInt(patch.max_per_hour, 1, 10000, cur.max_per_hour);
    if ("max_per_day" in patch) next.max_per_day = clampInt(patch.max_per_day, 1, 100000, cur.max_per_day);
    if ("notice" in patch) next.notice = cleanText(patch.notice, 300);
    if (patch.devices && typeof patch.devices === "object") {
      for (const [id, v] of Object.entries(patch.devices)) {
        if (!/^[0-9a-f]{32}$/.test(id)) continue;
        if (v === null) { delete next.devices[id]; continue; }
        const d = {};
        if (v.blocked === true) d.blocked = true;
        if (v.max_per_hour != null && v.max_per_hour !== "") d.max_per_hour = clampInt(v.max_per_hour, 1, 10000, next.max_per_hour);
        if (v.max_per_day != null && v.max_per_day !== "") d.max_per_day = clampInt(v.max_per_day, 1, 100000, next.max_per_day);
        if (v.message) d.message = cleanText(v.message, 300);
        if (v.label) d.label = cleanText(v.label, 40);
        if (Object.keys(d).length) next.devices[id] = d; else delete next.devices[id];
      }
    }
    await env.DEVICES.put("cfg", JSON.stringify(next));
    cfgCache = next; cfgCachedAt = Date.now();
    return json({ ok: true, config: next });
  }
  if (url.pathname === "/v1/admin/stats" && request.method === "GET") return await stats(env);
  return json({ error: "not_found" }, 404);
}

async function listDevices(env) {
  const out = [];
  let cursor;
  for (let page = 0; page < 10; page++) {
    const res = await env.DEVICES.list({ prefix: "dev:", cursor, limit: 1000 });
    for (const k of res.keys) out.push({ id: k.name.slice(4), updated: k.metadata?.updated ?? null, sandbox: k.metadata?.sandbox ?? null });
    if (res.list_complete) break;
    cursor = res.cursor;
  }
  return out;
}

// Anrufe je Gerät und Ergebnis – direkt aus Cloudflares Statistik (Analytics Engine SQL).
async function stats(env) {
  if (!env.CF_ACCOUNT_ID || !env.CF_API_TOKEN) return json({ error: "stats_not_configured" }, 400);
  const out = {};
  for (const days of [1, 7, 30]) {
    const sql = `SELECT blob1 AS device, blob2 AS outcome, SUM(_sample_interval) AS n FROM homecontrol_calls ` +
                `WHERE timestamp > NOW() - INTERVAL '${days}' DAY GROUP BY device, outcome FORMAT JSON`;
    const resp = await fetch(`https://api.cloudflare.com/client/v4/accounts/${env.CF_ACCOUNT_ID}/analytics_engine/sql`, {
      method: "POST", headers: { authorization: "Bearer " + env.CF_API_TOKEN }, body: sql,
    });
    if (!resp.ok) return json({ error: "stats_failed", status: resp.status, detail: (await resp.text()).slice(0, 300) }, 502);
    const data = await resp.json();
    out["d" + days] = (data.data || []).map(r => ({ device: r.device, outcome: r.outcome, n: Number(r.n) || 0 }));
  }
  return json(out);
}

// ---------- Hilfen ----------

async function authorizedDevice(env, id, secret) {
  if (!/^[0-9a-f]{32}$/.test(id) || !secret) return null;
  const device = await loadDevice(env, id);
  if (!device) return null;
  return timingSafeEqual(device.secret_hash, await sha256(secret)) ? device : null;
}

async function loadDevice(env, id) {
  const raw = await env.DEVICES.get("dev:" + id);
  return raw ? JSON.parse(raw) : null;
}

function bearer(request) {
  const h = request.headers.get("authorization") || "";
  return h.toLowerCase().startsWith("bearer ") ? h.slice(7).trim() : "";
}

async function readJSON(request) {
  const text = await request.text();
  if (text.length > 4096) throw new Error("body too large");
  try { return text ? JSON.parse(text) : {}; } catch { return {}; }
}

function json(obj, status = 200) {
  return new Response(JSON.stringify(obj), { status, headers: { "content-type": "application/json" } });
}

function randomHex(bytes) {
  const a = new Uint8Array(bytes);
  crypto.getRandomValues(a);
  return [...a].map(b => b.toString(16).padStart(2, "0")).join("");
}

async function sha256(text) {
  const d = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(text));
  return [...new Uint8Array(d)].map(b => b.toString(16).padStart(2, "0")).join("");
}

function timingSafeEqual(a, b) {
  if (a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i++) diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return diff === 0;
}

function b64url(bytes) {
  let s = "";
  for (const b of bytes) s += String.fromCharCode(b);
  return btoa(s).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}

// Apple erlaubt einen neuen Anmelde-Token höchstens alle 20 Minuten; gültig ist er 60 Minuten.
let cachedJWT = null;
let cachedAt = 0;

async function providerToken(env) {
  const now = Math.floor(Date.now() / 1000);
  if (cachedJWT && now - cachedAt < 45 * 60) return cachedJWT;
  const pem = String(env.APNS_KEY || "").replace(/-----[^-]+-----/g, "").replace(/\s+/g, "");
  if (!pem) throw new Error("APNS_KEY fehlt");
  const der = Uint8Array.from(atob(pem), c => c.charCodeAt(0));
  const key = await crypto.subtle.importKey("pkcs8", der, { name: "ECDSA", namedCurve: "P-256" }, false, ["sign"]);
  const enc = new TextEncoder();
  const head = b64url(enc.encode(JSON.stringify({ alg: "ES256", kid: env.APNS_KEY_ID })));
  const claims = b64url(enc.encode(JSON.stringify({ iss: env.APNS_TEAM_ID, iat: now })));
  // WebCrypto liefert die Signatur bereits im JWT-Format (r||s, 64 Bytes).
  const sig = await crypto.subtle.sign({ name: "ECDSA", hash: "SHA-256" }, key, enc.encode(head + "." + claims));
  cachedJWT = head + "." + claims + "." + b64url(new Uint8Array(sig));
  cachedAt = now;
  return cachedJWT;
}

function privacyPage(env) {
  const n = escapeHTML(appName(env));
  const contact = env.CONTACT ? `<p>Kontakt / Contact: <a href="mailto:${escapeHTML(env.CONTACT)}">${escapeHTML(env.CONTACT)}</a></p>` : "";
  const html = `<!doctype html><html lang="de"><head><meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1"><title>${n} – Datenschutz / Privacy</title>
<style>body{font:16px/1.5 -apple-system,system-ui,sans-serif;max-width:720px;margin:2em auto;padding:0 1em;color:#222}h1{font-size:1.6em}h2{font-size:1.2em;margin-top:1.6em}</style>
</head><body>
<h1>${n} – Datenschutzerklärung</h1>
<p>${n} ist ein Smart-Home-Assistent. Die App verbindet sich mit <b>deinem eigenen</b> Server (Home-Assistant-Add-on oder eigener Rechner) in deinem Heimnetz. Chat-Nachrichten, Sprache und Gerätedaten gehen direkt an deinen eigenen Server und von dort an die Dienste, die <b>du</b> dort einrichtest (Home Assistant, Claude oder ChatGPT, Google Gemini). Der Herausgeber der App erhält diese Daten nicht.</p>
<h2>Push-Relay</h2>
<p>Damit dein Server dich anrufen kann, wird ein Anruf-Signal über dieses Relay an Apple weitergeleitet. Dafür speichert das Relay pro iPhone: eine zufällige Geräte-ID, das Apple-Push-Token, einen Prüfwert deines Geräte-Geheimnisses und den Zeitpunkt der letzten Anmeldung. Anrufinhalte (Anlass des Anrufs) werden nur an Apple weitergereicht und nicht gespeichert oder protokolliert. Zum Schutz vor Missbrauch zählt das Relay die Anrufe je zufälliger Geräte-ID (Anzahl und Ergebnis, ohne Inhalt); diese Statistik wird nach spätestens 3 Monaten gelöscht. Einträge werden gelöscht, wenn die App deinstalliert wird oder sie 13 Monate nicht genutzt wurden.</p>
<h2>Auf dem iPhone</h2>
<p>Adresse deines Servers und Einstellungen liegen nur auf deinem iPhone; das Passwort im iOS-Schlüsselbund. Mikrofon wird nur während eines angenommenen Anrufs genutzt, Face ID nur zum Bestätigen von Türschloss-Aktionen (Apple teilt das biometrische Ergebnis nicht mit der App). Es gibt keine Werbung, kein Tracking und keine Analyse-Dienste.</p>
<h1>${n} – Privacy Policy</h1>
<p>${n} connects to <b>your own</b> server (Home Assistant add-on or your own computer). Chat, voice and device data go directly to your server and from there to the services <b>you</b> configure (Home Assistant, Claude or ChatGPT, Google Gemini). The publisher never receives this data.</p>
<p>To let your server call you, a call signal is forwarded to Apple through this relay. The relay stores per iPhone: a random device ID, the Apple push token, a hash of your device secret and the last registration time. Call contents are passed to Apple only and are neither stored nor logged. To prevent abuse, the relay counts calls per random device ID (number and result, no content); these statistics are deleted after 3 months at the latest. Entries are deleted when the app is uninstalled or after 13 months of inactivity.</p>
<p>No ads, no tracking, no analytics.</p>
${contact}
</body></html>`;
  return new Response(html, { headers: { "content-type": "text/html; charset=utf-8" } });
}

function appName(env) {
  return String(env.APP_NAME || "Home Control");
}

function escapeHTML(s) {
  return String(s).replace(/[&<>"]/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
}
