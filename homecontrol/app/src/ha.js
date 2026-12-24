// Home Control – © 2026 Niko.T (github.com/niko-apps) · MIT-Lizenz
// Verbindung zu Home Assistant: REST für Abfragen/Schalten, WebSocket für Live-Änderungen.
// Als Add-on automatisch über den Supervisor (kein Schlüssel nötig), sonst mit URL + Token.
"use strict";
const { settings, log, IS_ADDON } = require("./core");
const rollo = require("./rollo");

function normalize(raw) {
  let s = String(raw || "").trim().replace(/\/+$/, "");
  if (!s) return "";
  if (!/^https?:\/\//i.test(s)) s = "http://" + s;
  return s;
}

function endpoints() {
  if (IS_ADDON && !settings().haUrl) {
    return { bases: ["http://supervisor/core"], token: process.env.SUPERVISOR_TOKEN };
  }
  const s = settings();
  const bases = [...new Set([normalize(s.haUrl), normalize(s.haUrl2)].filter(Boolean))];
  return { bases, token: s.haToken };
}

let preferred = "", preferredAt = 0;

async function request(pathname, { method = "GET", body, raw = false, timeout = 8000 } = {}) {
  const { bases, token } = endpoints();
  if (!bases.length || !token) throw new Error("Home Assistant ist nicht verbunden (Adresse oder Token fehlt).");
  let list = bases;
  if (list.length === 2 && list[1] === preferred && Date.now() - preferredAt < 300_000) list = [list[1], list[0]];
  let lastErr;
  for (let i = 0; i < list.length; i++) {
    const ctrl = new AbortController();
    const t = setTimeout(() => ctrl.abort(), list.length > 1 && i === 0 ? Math.min(timeout, 4000) : timeout);
    try {
      const res = await fetch(list[i] + "/api" + pathname, {
        method, signal: ctrl.signal,
        headers: { authorization: "Bearer " + token, "content-type": "application/json" },
        body: body === undefined ? undefined : JSON.stringify(body),
      });
      preferred = list[i]; preferredAt = Date.now();
      if (!res.ok) throw Object.assign(new Error(`Home Assistant antwortet ${res.status} für ${pathname}`), { status: res.status });
      if (raw) return res;
      const text = await res.text();
      return text ? JSON.parse(text) : {};
    } catch (e) {
      lastErr = e;
      if (e.status) throw e; // HA hat geantwortet – nicht die zweite Adresse probieren
    } finally { clearTimeout(t); }
  }
  throw lastErr || new Error("Home Assistant nicht erreichbar");
}

// Rollläden: Öffnung immer in „wirklich offen“ (rollo.js rechnet um, wenn die Mitte eingestellt ist)
const states = async () => { const l = await request("/states"); return Array.isArray(l) ? l.map(rollo.lesen) : l; };
const state = async (id) => rollo.lesen(await request("/states/" + encodeURIComponent(id)));
async function callService(domain, service, data = {}, returnResponse = false, { roh = false } = {}) {
  if (service === "set_cover_position" && !roh) { const l = rollo.schreiben(data); if (l.length > 1) return (await Promise.all(l.map((d) => callService(domain, service, d, returnResponse, { roh: true })))).flat(); data = l[0]; }
  return request(`/services/${domain}/${service}${returnResponse ? "?return_response" : ""}`, { method: "POST", body: data });
}
async function template(tpl) {
  const res = await request("/template", { method: "POST", body: { template: tpl }, raw: true });
  return res.text();
}
async function cameraImage(entityId) {
  const res = await request("/camera_proxy/" + encodeURIComponent(entityId), { raw: true, timeout: 12000 });
  return { type: res.headers.get("content-type") || "image/jpeg", data: Buffer.from(await res.arrayBuffer()) };
}
async function logbook(entityId, hours = 24) {
  const since = new Date(Date.now() - hours * 3600_000).toISOString();
  return request(`/logbook/${encodeURIComponent(since)}?entity=${encodeURIComponent(entityId)}`);
}
async function history(entityId, hours = 24) {
  const since = new Date(Date.now() - hours * 3600_000).toISOString();
  return request(`/history/period/${encodeURIComponent(since)}?filter_entity_id=${encodeURIComponent(entityId)}&minimal_response`);
}

// Bereiche (Räume) mit ihren Geräten – über eine Vorlage, ohne WebSocket.
async function areas() {
  const txt = await template(
    "{% set ns = namespace(out=[]) %}{% for a in areas() %}"
    + "{% set ns.out = ns.out + [{'id': a, 'name': area_name(a), 'entities': area_entities(a)}] %}"
    + "{% endfor %}{{ ns.out | tojson }}");
  try { const list = JSON.parse(txt); try { require("./house").setAreaIndex(list); } catch {} return list; } catch { return []; }
}

async function persons() {
  const all = await states();
  return all.filter((s) => s.entity_id.startsWith("person.")).map((s) => ({
    id: s.entity_id,
    name: s.attributes.friendly_name || s.entity_id,
    state: s.state,
    home: s.state === "home",
    lastChanged: s.last_changed,
    userId: s.attributes.user_id || null,
    latitude: s.attributes.latitude, longitude: s.attributes.longitude,
    picture: s.attributes.entity_picture || null,
  })).sort((a, b) => a.name.localeCompare(b.name));
}

// ---------- Live-Verbindung (WebSocket) ----------
const listeners = new Set();
let ws = null, wsId = 1, wsTimer = null, wsConnected = false;
const pending = new Map();

// Einzelne Anfrage über die Live-Verbindung (z. B. Geräteregister).
function wsCall(type, extra = {}, timeout = 10000) {
  return new Promise((resolve, reject) => {
    if (!wsConnected) return reject(new Error("Live-Verbindung fehlt"));
    const id = wsId++;
    const t = setTimeout(() => { pending.delete(id); reject(new Error("Zeitüberschreitung")); }, timeout);
    pending.set(id, { resolve, reject, t });
    ws.send(JSON.stringify({ id, type, ...extra }));
  });
}

// Einstellungs- und Diagnose-Einträge (z. B. „Überblenden“ eines Lautsprechers) sind keine Geräte.
let hiddenCache = { at: 0, ids: new Set() };
async function technicalIds() {
  if (Date.now() - hiddenCache.at < 600_000) return hiddenCache.ids;
  try {
    const r = await wsCall("config/entity_registry/list_for_display");
    // Dazu Technik-Schalter, die Integrationen nicht als Einstellung markieren (z. B. Zigbee-Kopplung).
    const TECH = /permit_join|_identify$|_restart$|_reboot$/;
    const ids = new Set((r.entities || []).filter((e) => e.ec != null || e.hb || TECH.test(e.ei)).map((e) => e.ei));
    hiddenCache = { at: Date.now(), ids };
  } catch { /* ohne Live-Verbindung: nichts ausblenden */ }
  return hiddenCache.ids;
}

function wsUrl() {
  const { bases } = endpoints();
  if (!bases.length) return null;
  return bases[0].replace(/^http/, "ws") + "/api/websocket";
}

function connectLive() {
  clearTimeout(wsTimer);
  const url = wsUrl();
  const { token } = endpoints();
  if (!url || !token) { wsTimer = setTimeout(connectLive, 15000); return; }
  try { ws = new WebSocket(url); } catch (e) { wsTimer = setTimeout(connectLive, 15000); return; }
  ws.onmessage = (ev) => {
    let msg; try { msg = JSON.parse(ev.data); } catch { return; }
    if (msg.type === "auth_required") ws.send(JSON.stringify({ type: "auth", access_token: token }));
    else if (msg.type === "auth_ok") {
      wsConnected = true;
      log("[HA] Live-Verbindung steht");
      ws.send(JSON.stringify({ id: wsId++, type: "subscribe_events", event_type: "state_changed" }));
      ws.send(JSON.stringify({ id: wsId++, type: "subscribe_events", event_type: "homecontrol_event" }));
      ws.send(JSON.stringify({ id: wsId++, type: "subscribe_events", event_type: "homecontrol_voice" }));
      ws.send(JSON.stringify({ id: wsId++, type: "subscribe_events", event_type: "mobile_app_notification_action" }));
    } else if (msg.type === "auth_invalid") log("[HA] Live-Verbindung: Token ungültig");
    else if (msg.type === "result" && pending.has(msg.id)) {
      const p = pending.get(msg.id); pending.delete(msg.id); clearTimeout(p.t);
      msg.success ? p.resolve(msg.result) : p.reject(new Error(msg.error?.message || "Fehler"));
    } else if (msg.type === "event") {
      for (const fn of listeners) { try { fn(msg.event); } catch (e) { log("[HA] Fehler im Ereignis: " + e.message); } }
    }
  };
  ws.onclose = () => {
    if (wsConnected) log("[HA] Live-Verbindung getrennt – neuer Versuch in 10 s");
    wsConnected = false;
    wsTimer = setTimeout(connectLive, 10000);
  };
  ws.onerror = () => { /* onclose folgt */ };
}
function reconnectLive() { try { ws && ws.close(); } catch {} connectLive(); }
function onEvent(fn) { listeners.add(fn); return () => listeners.delete(fn); }
const liveConnected = () => wsConnected;
const configured = () => { const { bases, token } = endpoints(); return bases.length > 0 && !!token; };

module.exports = {
  request, states, state, callService, template, cameraImage, logbook, history, areas, persons,
  connectLive, reconnectLive, onEvent, wsCall, technicalIds, liveConnected, configured, normalize,
};
