// Home Control – © 2026 Niko.T (github.com/niko-apps) · MIT-Lizenz
// Rollläden einstellen: Laufzeit (damit das Bild so schnell fährt wie der echte Rollladen) und die wirkliche Mitte.
// Die meisten Rollladen-Schalter rechnen ihre Stellung aus der Laufzeit aus. „50 %“ ist dann oft nicht halb offen.
// Hier steht, welcher Wert des Schalters wirklich die Mitte ist. Umgerechnet wird an einer Stelle, in ha.js: So stimmen
// Karten, Szenen, Automationen, Sprache und 3D-Haus überein. rollo.json: { "cover.x": { auf: 21.5, ab: 19, mitte: 62 } }
"use strict";
const { readJSON, writeJSON, log } = require("./core");
const FILE = "rollo.json", ID = /^cover\.[a-z0-9_]+$/;
let W = null;
const alle = () => (W ||= readJSON(FILE, {}) || {}), von = (id) => (Object.hasOwn(alle(), id) ? alle()[id] : null);
const rund = (v) => Math.max(0, Math.min(100, Math.round(v)));

// gewünschte Öffnung → Wert für den Schalter, und zurück
function zuGeraet(id, p) { const m = von(id)?.mitte; if (m == null || !Number.isFinite(+p)) return p; return rund(p <= 50 ? (p / 50) * m : m + ((p - 50) / 50) * (100 - m)); }
function vomGeraet(id, g) { const m = von(id)?.mitte; if (m == null || !Number.isFinite(+g)) return g; return rund(g <= m ? (g / m) * 50 : 50 + ((g - m) / (100 - m)) * 50); }
// Zustand aus Home Assistant mit der wirklichen Öffnung (ohne Einstellung unverändert)
function lesen(s) {
  const p = s?.attributes?.current_position; if (p == null || !String(s.entity_id).startsWith("cover.") || von(s.entity_id)?.mitte == null) return s;
  return { ...s, attributes: { ...s.attributes, current_position: vomGeraet(s.entity_id, p) } };
}
function schreiben(data) {   // set_cover_position: mehrere Rollläden können verschiedene Mitten haben → Liste einzelner Aufrufe
  const ids = [].concat(data.entity_id || []); if (!ids.some((id) => von(id)?.mitte != null)) return [data];
  return ids.map((id) => ({ ...data, entity_id: id, position: zuGeraet(id, data.position) }));
}

function setze(id, b) {
  if (!ID.test(String(id))) throw new Error("Unbekannter Rollladen");
  const r = { ...(von(id) || {}) };
  for (const k of ["auf", "ab"]) if (k in b) { if (b[k] == null) { delete r[k]; continue; } const v = Math.round(Number(b[k]) * 10) / 10; if (!(v >= 2 && v <= 300)) throw new Error("Die Laufzeit muss zwischen 2 und 300 Sekunden liegen"); r[k] = v; }
  if ("mitte" in b) { if (b.mitte == null) delete r.mitte; else { const v = Math.round(Number(b.mitte)); if (!(v >= 10 && v <= 90)) throw new Error("Die Mitte muss zwischen 10 und 90 liegen"); if (v === 50) delete r.mitte; else r.mitte = v; } }
  const l = { ...alle() }; if (Object.keys(r).length) l[id] = r; else delete l[id];
  writeJSON(FILE, l); W = l; log(`[ROLLO] ${id}: ${JSON.stringify(r)}`); return r;
}

// Hersteller und Modell aus Home Assistant. Für bekannte Schalter gibt es die Schritte aus der Hersteller-Anleitung (Text in web/rollo.js).
const BEKANNT = [[/DS-K02[DE]|shutter switch h2/i, "aqara_h2"]];
async function geraet(id) {
  const ha = require("./ha");
  try {
    const e = await ha.wsCall("config/entity_registry/get", { entity_id: id }), l = e?.device_id ? await ha.wsCall("config/device_registry/list") : [], d = (Array.isArray(l) ? l : []).find((x) => x.id === e.device_id); if (!d) return { modell: "", hilfe: "" };
    const t = [d.manufacturer, d.model, d.model_id].filter(Boolean).join(" "); return { modell: d.model && String(d.model).startsWith(d.manufacturer || "\u0000") ? d.model : [d.manufacturer, d.model].filter(Boolean).join(" "), hilfe: BEKANNT.find(([r]) => r.test(t))?.[1] || "" };
  } catch { return { modell: "", hilfe: "" }; }
}
async function ansicht(id) { if (!ID.test(String(id))) throw new Error("Unbekannter Rollladen"); return { id, ...(await geraet(id)), werte: von(id) || {} }; }
// Fahren beim Einstellen: hier zählt der Wert des Schalters selbst, ohne Umrechnung
async function fahre(id, b) {
  if (!ID.test(String(id))) throw new Error("Unbekannter Rollladen"); const ha = require("./ha"), s = String(b.service || "");
  if (s === "set_cover_position") { await ha.callService("cover", s, { entity_id: id, position: rund(Number(b.position) || 0) }, false, { roh: true }); return { ok: true }; }
  if (!["open_cover", "close_cover", "stop_cover"].includes(s)) throw new Error("Unbekannte Aktion"); await ha.callService("cover", s, { entity_id: id }); return { ok: true };
}
module.exports = { von, zuGeraet, vomGeraet, lesen, schreiben, setze, ansicht, fahre, _neu: () => { W = null; } };
