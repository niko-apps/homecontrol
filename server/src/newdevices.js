// Home Control – © 2026 Niko.T (github.com/niko-apps) · MIT-Lizenz
// Neue Geräte aus Home Assistant automatisch freigeben (Einstellung „autoAllowNew“, Seite Geräte).
// Merkt sich alle schon gesehenen Geräte – so kommen nur wirklich neue dazu, und selbst entfernte Häkchen bleiben weg.
"use strict";
const { readJSON, writeJSON, settings, log } = require("./core");
const ha = require("./ha");
const house = require("./house");

// Schlösser und Alarm nie automatisch – die gibt man bewusst frei.
const DOMAINS = new Set(["light", "switch", "cover", "climate", "fan", "media_player"]);

async function check({ states, areas, technical } = {}) {
  states = states || await ha.states();
  const ids = states.map((s) => s.entity_id).filter((id) => DOMAINS.has(id.split(".")[0]));
  const seen = readJSON("seen_entities.json", null);
  if (!Array.isArray(seen)) { writeJSON("seen_entities.json", ids); return []; }   // erster Lauf: nur merken
  const known = new Set(seen);
  const fresh = ids.filter((id) => !known.has(id));
  if (!fresh.length) return [];
  writeJSON("seen_entities.json", [...known, ...fresh]);
  if (!settings().autoAllowNew) return [];
  areas = areas || await ha.areas().catch(() => []);
  technical = technical || await ha.technicalIds().catch(() => new Set());
  const areaOf = new Map();
  for (const a of areas) for (const id of a.entities || []) areaOf.set(id, a.name);
  const byId = new Map(states.map((s) => [s.entity_id, s]));
  const added = [];
  for (const id of fresh) {
    if (technical.has(id) || house.find(id)) continue;
    const name = byId.get(id)?.attributes?.friendly_name || id;
    house.setEntity(id, { name, area: areaOf.get(id) || "" });
    added.push(name);
  }
  if (added.length) log(`[GERÄTE] ${added.length} neue Geräte automatisch freigegeben: ${added.join(", ")}`);
  return added;
}

function start() {
  setTimeout(() => check().catch((e) => log("[GERÄTE] Neue Geräte prüfen: " + e.message)), 20000);
  setInterval(() => check().catch(() => {}), 10 * 60 * 1000);
}

module.exports = { check, start, DOMAINS };
