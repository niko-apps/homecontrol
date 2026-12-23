// Home Control – © 2026 Niko.T (github.com/niko-apps) · MIT-Lizenz
// Angemeldete Handys, Anrufe (VoIP-Push über das Relay oder eigenen Schlüssel) und Mitteilungen
// (über die Home-Assistant-App der Person, mit Knöpfen und Kamerabild).
"use strict";
const crypto = require("crypto");
const http2 = require("http2");
const fs = require("fs");
const { readJSON, writeJSON, settings, log, dataPath } = require("./core");
const ha = require("./ha");

// ---------- Handys (phones.json) ----------
// {id, name, platform, personId, relay: {url, deviceId, secret}, voipToken, call, notify, lastSeen}
function list() { return readJSON("phones.json", []); }
function save(l) { writeJSON("phones.json", l); }
function get(id) { return list().find((p) => p.id === id) || null; }

function register(body) {
  const id = String(body.phone_id || "");
  if (!/^[0-9a-zA-Z-]{8,64}$/.test(id)) throw new Error("phone_id fehlt oder ist ungültig");
  const l = list();
  let p = l.find((x) => x.id === id);
  const isNew = !p;
  const tablet = body.kind === "tablet";
  if (!p) { p = { id, name: "", call: !tablet, notify: !tablet }; l.push(p); }
  if (tablet) p.kind = "tablet";
  const name = String(body.phone_name || "").trim().slice(0, 40);
  if (name && name !== p.sentName) p.name = name;
  if (!p.name) p.name = name || "Handy";
  p.sentName = name;
  p.platform = body.platform === "android" ? "android" : "ios";
  const altRelay = p.relay;
  if (body.relay && typeof body.relay === "object") {
    const r = body.relay;
    const url = String(r.url || ""), deviceId = String(r.device_id || ""), secret = String(r.secret || "");
    if (url.startsWith("https://") && /^[0-9a-f]{32}$/.test(deviceId) && secret.length >= 32) {
      p.relay = { url: url.replace(/\/+$/, ""), deviceId, secret };
    }
  }
  if (typeof body.token === "string" && /^[0-9a-f]{32,200}$/.test(body.token)) p.voipToken = body.token;
  if (typeof body.fcm_token === "string" && body.fcm_token.length > 20) p.fcmToken = body.fcm_token.slice(0, 400);
  // Die Person eines Wand-Tablets legt nur die Weboberfläche fest (sonst könnte sich ein Kinder-Tablet selbst mehr Rechte geben)
  if (p.kind !== "tablet" && typeof body.person_id === "string" && body.person_id.startsWith("person.")) {
    p.personId = body.person_id;   // eine Person darf mehrere Geräte haben – bei Anrufen klingeln alle mit Häkchen
  }
  p.lastSeen = new Date().toISOString();
  // App neu installiert → neue Kennung, aber dasselbe Handy (gleiches Geheimnis oder gleiche Anruf-Adresse): alten Eintrag übernehmen
  const same = (o) => o.id !== id && o.kind !== "tablet" && p.kind !== "tablet" && ((p.relay && o.relay?.secret === p.relay.secret) || (p.voipToken && o.voipToken === p.voipToken));
  for (const o of l.filter(same)) { if (!p.personId && o.personId) p.personId = o.personId; if (isNew) for (const k of ["call", "notify", "notifyService"]) if (k in o) p[k] = o[k]; }
  const weg = l.filter(same); save(l.filter((o) => !same(o))); if (altRelay) weg.push({ relay: altRelay }); for (const o of weg) relayWeg(o.relay);
  return p;
}

function update(id, fields) {
  const l = list();
  const p = l.find((x) => x.id === id);
  if (!p) return null;
  for (const k of ["name", "call", "notify", "personId", "notifyService", "tablet", "tabletStatus", "openSetup", "abgemeldet"]) if (k in fields) p[k] = fields[k];
  save(l);
  return p;
}
function remove(id) { const weg = list().filter((p) => p.id === id); save(list().filter((p) => p.id !== id)); for (const p of weg) relayWeg(p.relay); }
// Entfernte Handys auch beim Relay löschen, sonst bliebe ihre Push-Kennung dort bis zu 400 Tage stehen (steht so in der Datenschutzerklärung)
function relayWeg(r) {
  if (!r || list().some((p) => p.relay?.deviceId === r.deviceId)) return;
  fetch(r.url + "/v1/unregister", { method: "POST", headers: { authorization: "Bearer " + r.secret, "content-type": "application/json" }, body: JSON.stringify({ device_id: r.deviceId }), signal: AbortSignal.timeout(15000) })
    .then((a) => log(a.ok || a.status === 401 ? "[RELAY] Handy abgemeldet" : "[RELAY] Abmelden nicht möglich: " + a.status), (e) => log("[RELAY] Abmelden nicht möglich: " + e.message));
}
function ofPerson(personId) { return list().find((p) => p.personId === personId) || null; }
// Alle Handys einer Person, bei denen es klingeln darf (eine Person kann mehrere Geräte haben)
function phonesOf(personId) { return list().filter((p) => p.personId === personId && p.call !== false && p.kind !== "tablet"); }

// ---------- Anrufe ----------
function b64url(buf) { return Buffer.from(buf).toString("base64url"); }

// Eigener Apple-Schlüssel (nur für selbst gebaute Apps; die App-Store-App geht übers Relay).
function ownKeyJwt() {
  const s = settings();
  if (!s.apnsKeyId || !s.apnsTeamId) return null;
  const keyFile = dataPath("apns_key.p8");
  if (!fs.existsSync(keyFile)) return null;
  const header = b64url(JSON.stringify({ alg: "ES256", kid: s.apnsKeyId }));
  const claims = b64url(JSON.stringify({ iss: s.apnsTeamId, iat: Math.floor(Date.now() / 1000) }));
  const sig = crypto.sign("sha256", Buffer.from(header + "." + claims),
    { key: fs.readFileSync(keyFile, "utf8"), dsaEncoding: "ieee-p1363" });
  return header + "." + claims + "." + b64url(sig);
}

function apnsSend(token, payload, { sandbox, topic }) {
  return new Promise((resolve) => {
    const jwt = ownKeyJwt();
    if (!jwt) return resolve({ status: 0, body: "Kein eigener Apple-Schlüssel eingerichtet" });
    const client = http2.connect(sandbox ? "https://api.sandbox.push.apple.com" : "https://api.push.apple.com");
    client.on("error", (e) => resolve({ status: 0, body: e.message }));
    const req = client.request({
      ":method": "POST", ":path": "/3/device/" + token,
      authorization: "bearer " + jwt, "apns-topic": topic, "apns-push-type": "voip",
      "apns-priority": "10", "apns-expiration": "0",
    });
    let status = 0, body = "";
    req.on("response", (h) => { status = h[":status"]; });
    req.on("data", (c) => { body += c; });
    req.on("end", () => { client.close(); resolve({ status, body }); });
    req.on("error", (e) => { client.close(); resolve({ status: 0, body: e.message }); });
    req.setTimeout(10000, () => req.close());
    req.end(JSON.stringify(payload));
  });
}

async function relayPush(p, kind, details) {
  try {
    const res = await fetch(p.relay.url + "/v1/push", {
      method: "POST",
      headers: { authorization: "Bearer " + p.relay.secret, "content-type": "application/json" },
      body: JSON.stringify({ device_id: p.relay.deviceId, kind, details }),
      signal: AbortSignal.timeout(15000),
    });
    const json = await res.json().catch(() => ({}));
    const status = json.status ?? res.status;
    if (res.status === 401 || status === 410) { // Gerät beim Relay unbekannt / App gelöscht
      const l = list(); const x = l.find((o) => o.id === p.id); if (x) delete x.relay; save(l);
    }
    if (json.notice) log("[RELAY] " + json.notice);
    return { via: "relay", phone: p.name, status, error: json.error };
  } catch (e) {
    return { via: "relay", phone: p.name, status: 0, error: e.message };
  }
}

// Ruft Handys an. targets = Liste von Handys oder null für alle mit Häkchen „Anrufe“.
async function call(kind, details, targets = null) {
  const text = String(details || kind).slice(0, 160);
  let phones = (targets || list()).filter((p) => p.call !== false);
  if (!phones.length) return { sent: false, reason: targets ? "Für diese Person ist kein Handy für Anrufe angemeldet" : "Noch kein Handy angemeldet (App öffnen)" };
  const results = [];
  for (const p of phones) {
    if (p.relay) results.push(await relayPush(p, kind, text));
    else if (p.voipToken) {
      const s = settings();
      const r = await apnsSend(p.voipToken, { aps: { alert: text }, kind, details: text },
        { sandbox: s.apnsSandbox !== false, topic: (s.iosBundleId || "") + ".voip" });
      results.push({ via: "own_key", phone: p.name, ...r });
    } else results.push({ via: "none", phone: p.name, status: 0, error: "Handy hat keine Anruf-Adresse" });
  }
  const sent = results.some((r) => r.status === 200);
  return { sent, results, reason: sent ? undefined : results.map((r) => `${r.phone}: ${r.error || r.body || r.status}`).join(" · ") };
}

// ---------- Geräte einer Person zum Auswählen (Kalender: „auf welchen Handys?“) ----------
// Nach außen gehen nur Kennungen: Die echte Handy-Nummer im System ist zugleich der Ausweis der App.
// n = Mitteilungs-Adresse (Home-Assistant-App), t = angemeldetes Handy für Anrufe
const kennung = (art, id) => art + "-" + crypto.createHash("sha1").update(String(id)).digest("hex").slice(0, 12);
async function geraete(personIds) {
  const perms = readJSON("notify_targets.json", {}), namen = new Map((await notifyDevices()).map((d) => [d.id, d.name]));
  return Object.fromEntries(personIds.map((pid) => {
    const n = [].concat(perms[pid] || []).filter(Boolean).map((id) => ({ ids: [kennung("n", id)], name: namen.get(id) || id.replace(/^notify\.(mobile_app_)?/, "").replace(/_/g, " "), art: ["notify"] })), t = phonesOf(pid).map((p) => ({ ids: [kennung("t", p.id)], name: p.name, art: ["call"] }));
    // Dasselbe Handy steht in beiden Listen: gleicher Name, oder es gibt nur eines
    for (const x of [...t]) { const m = n.find((y) => y.art.length < 2 && slug(y.name.replace(/ \(.*\)$/, "")) === slug(x.name)) || (n.length === 1 && t.length === 1 ? n[0] : null); if (m) { m.ids.push(...x.ids); m.art.push("call"); t.splice(t.indexOf(x), 1); } }
    return [pid, [...n, ...t]];
  }));
}

// ---------- Mitteilungen über die Home-Assistant-App ----------
// Jede Person kann einen notify-Dienst haben (z. B. notify.mobile_app_iphone_anna).
async function notifyServices() {
  try {
    const services = await ha.request("/services");
    const notify = services.find((s) => s.domain === "notify");
    return notify ? Object.keys(notify.services).filter((n) => n.startsWith("mobile_app_")).map((n) => "notify." + n) : [];
  } catch { return []; }
}

// Lesbare Namen für die Mitteilungs-Adressen: eigener Name (frei vergeben) oder Gerätename + Modell aus Home Assistant.
// Haben zwei Geräte denselben Namen, stehen beide Modelle dabei – der Test-Knopf zeigt, welches welches ist.
const slug = (t) => String(t || "").toLowerCase().normalize("NFKD").replace(/[\u0300-\u036f]/g, "").replace(/ß/g, "ss").replace(/[^a-z0-9]+/g, "_").replace(/^_|_$/g, "");
const DEV_TPL = `{% set ns = namespace(out=[]) %}{% for d in integration_entities('mobile_app') | map('device_id') | unique | reject('none') %}{% set ns.out = ns.out + [[device_attr(d,'name_by_user') or device_attr(d,'name'), device_attr(d,'model') or '', device_attr(d,'manufacturer') or '']] %}{% endfor %}{{ ns.out | tojson }}`;
async function notifyDevices() {
  const svcs = await notifyServices();
  const own = readJSON("notify_names.json", {});
  let devs = [];
  try { devs = JSON.parse(await ha.template(DEV_TPL)); } catch {}
  return svcs.map((id) => {
    const base = id.replace(/^notify\.mobile_app_/, "").replace(/_\d+$/, "");
    const same = devs.filter(([n]) => slug(n) === base);
    const models = [...new Set(same.map((d) => d[1] || d[2]).filter(Boolean))].join(" oder ");
    const auto = same.length ? `${same[0][0]}${models ? " (" + models + ")" : ""}` : id.replace("notify.mobile_app_", "");
    return { id, name: own[id] || auto, auto, own: !!own[id], unsure: same.length > 1 && !own[id] };
  });
}

// actions: [{action: "HC_LIGHTS_OFF", title: "Alles aus"}] – Antwort kommt als HA-Ereignis zurück.
async function notify(personIds, title, message, { actions = [], image = null, tag = null, critical = false, url = null, ohne = [] } = {}) {
  const perms = readJSON("notify_targets.json", {});
  const alle = (personIds || Object.keys(perms)).flatMap((pid) => [].concat(perms[pid] || [])).filter(Boolean), targets = alle.filter((x) => !ohne.includes(kennung("n", x)));
  if (alle.length && !targets.length) return { sent: false, reason: "Für diese Erinnerung ist kein Handy ausgewählt" };
  if (!targets.length) return { sent: false, reason: "Keine Mitteilungs-Adresse eingestellt (Einstellungen → Personen)" };
  const data = {};
  if (actions.length) data.actions = actions;
  if (image) data.image = image;
  if (tag) data.tag = tag;
  if (url) { data.url = url; data.clickAction = url; }       // Antippen öffnet diese Seite (iPhone: url, Android: clickAction)
  if (critical) data.push = { sound: { name: "default", critical: 1, volume: 0.8 } };
  const results = [];
  for (const svc of [...new Set(targets)]) {
    const [domain, service] = svc.split(".");
    try { await ha.callService(domain, service, { title, message, data }); results.push({ svc, ok: true }); }
    catch (e) { results.push({ svc, ok: false, error: e.message }); }
  }
  return { sent: results.some((r) => r.ok), results };
}

module.exports = { list, get, register, update, remove, ofPerson, phonesOf, call, notify, notifyServices, notifyDevices, geraete, kennung };
