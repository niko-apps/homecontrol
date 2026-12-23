// Home Control – © 2026 Niko.T (github.com/niko-apps) · MIT-Lizenz
// „Gedächtnis“: Befehle, die immer gleich ausgehen („Licht im Flur an“), lernt Home Control nach dem zweiten Mal.
// Beim nächsten Mal schaltet es direkt – ohne KI-Anfrage. Das spart Zeit und KI-Kosten (Tokens).
// Gelernt wird nur Schalten (keine Schlösser, keine Alarmanlage, keine Aufgaben) und nie bei Sätzen mit „es/das/wieder …“,
// weil die sich auf vorher Gesagtes beziehen. Die Rechte (Gruppe, Sperrzeiten, Sperre) prüft Home Guard bei jedem Mal neu.
"use strict";
const { readJSON, writeJSON, log, settings } = require("./core");

const MAX_GESPRAECHE = 5000;                  // danach fällt das älteste Gespräch weg
const LEARN_AFTER = 2;                        // so oft muss ein Satz gleich ausgehen
const TOKENS_PER_CALL = 1800;                 // grob geschätzt: was eine KI-Anfrage mit Werkzeugen kostet
const SAFE_DOMAINS = new Set(["light", "switch", "cover", "climate", "fan", "media_player", "scene", "script", "input_boolean", "humidifier", "vacuum"]);
const CONTEXT_WORDS = /\b(es|das|den|die|ihn|sie|dort|da|hier|wieder|nochmal|noch mal|auch|ebenfalls|dasselbe|genauso|so)\b/;

function normalize(text) {
  return String(text || "").toLowerCase().normalize("NFC").replace(/[.!?,;:"'„“”()]+/g, " ").replace(/\s+/g, " ").trim().slice(0, 200);
}
const keepOk = (m) => Number.isInteger(m) && m >= 0 && m <= 60;   // Monate, frei wählbar; 0 = für immer
const DAY = 86400000;
// Laden + Altes vergessen: was länger als „keepMonths“ nicht benutzt/gesagt wurde, fällt raus.
function load() {
  const b = readJSON("brain.json", { enabled: true, items: [] });
  if (!Array.isArray(b.items)) b.items = [];
  if (!Array.isArray(b.history)) b.history = [];
  if (!keepOk(b.keepMonths)) b.keepMonths = 3;
  if (b.keepMonths) {
    const cut = Date.now() - b.keepMonths * 30 * DAY;
    const fresh = (iso) => !iso || Date.parse(iso) >= cut;
    const n = b.items.length + b.history.length;
    b.items = b.items.filter((x) => fresh(x.lastUsed || x.at));
    b.history = b.history.filter((x) => fresh(x.at));
    if (b.items.length + b.history.length !== n) { log(`[GEDÄCHTNIS] ${n - b.items.length - b.history.length} alte Einträge vergessen (älter als ${b.keepMonths} Monate)`); writeJSON("brain.json", b); }
  }
  return b;
}
function save(b) { writeJSON("brain.json", b); }
function enabled() { return load().enabled !== false && settings().brainEnabled !== false; }

// Lernbar? Nur einfache Schalt-Befehle ohne Bezug auf vorher Gesagtes.
function learnable(phrase, toolLog) {
  if (!phrase || phrase.length < 4 || CONTEXT_WORDS.test(phrase)) return false;
  if (!toolLog.length || toolLog.length > 6) return false;
  return toolLog.every((t) => t.name === "control" && t.ok && SAFE_DOMAINS.has(String(t.args.entity_id || "").split(".")[0]));
}
const sameActions = (a, b) => JSON.stringify(a) === JSON.stringify(b);

// Nach einer KI-Antwort: mitzählen und ab dem zweiten gleichen Mal merken.
function observe(message, toolLog, reply, personId) {
  if (!enabled()) return;
  const phrase = normalize(message);
  if (!learnable(phrase, toolLog)) return;
  const actions = toolLog.map((t) => ({ name: "control", args: t.args }));
  const b = load();
  let it = b.items.find((x) => x.phrase === phrase);
  if (!it) { it = { phrase, actions, reply: String(reply || "").slice(0, 300), seen: 0, learned: false, uses: 0, enabled: true, by: personId || null, at: new Date().toISOString() }; b.items.unshift(it); }
  if (!sameActions(it.actions, actions)) { it.actions = actions; it.seen = 0; it.learned = false; }
  it.seen++; it.reply = String(reply || it.reply).slice(0, 300);
  if (!it.learned && it.seen >= LEARN_AFTER) { it.learned = true; log(`[GEDÄCHTNIS] gelernt: „${phrase}“ → ${actions.map((a) => a.args.entity_id + " " + a.args.service).join(", ")}`); }
  if (b.items.length > 300) b.items = b.items.filter((x) => x.learned).concat(b.items.filter((x) => !x.learned).slice(0, 100)).slice(0, 300);
  save(b);
}

// Vor der KI: kennen wir den Satz schon? → direkt schalten. runTool = tools.run (prüft die Rechte).
async function tryRecall(message, ctx, runTool) {
  if (!enabled() || (ctx.images && ctx.images.length)) return null;
  const phrase = normalize(message);
  const b = load();
  const it = b.items.find((x) => x.phrase === phrase && x.learned && x.enabled !== false);
  if (!it) return null;
  for (const a of it.actions) {
    const r = await runTool(a.name, a.args, ctx);
    if (r?.error) {                            // nicht erlaubt oder Gerät weg → lieber die KI fragen
      it.fails = (it.fails || 0) + 1; it.lastError = String(r.error).slice(0, 200); it.lastErrorAt = new Date().toISOString(); save(b);
      return null;
    }
  }
  it.uses = (it.uses || 0) + 1; it.lastUsed = new Date().toISOString();
  save(b);
  log(`[GEDÄCHTNIS] „${phrase}“ ohne KI erledigt (${it.uses}×)`);
  return it.reply || "Erledigt.";
}

// Gesprächs-Verlauf (nur kurz: Satz, Antwort, ob es geklappt hat) – zum Nachsehen und Löschen einzelner Zeilen.
function remember(entry) {
  const b = load();
  if (b.enabled === false || b.history === null) return;
  b.history.unshift({ id: Date.now().toString(36) + Math.random().toString(36).slice(2, 6), at: new Date().toISOString(),
    by: entry.by || null, text: String(entry.text || "").slice(0, 300), reply: String(entry.reply || "").slice(0, 300),
    memory: !!entry.memory, tools: entry.tools || 0, failed: !!entry.failed });
  b.history = b.history.slice(0, MAX_GESPRAECHE);
  save(b);
}

function view() {
  const b = load();
  const learned = b.items.filter((x) => x.learned);
  const uses = learned.reduce((s, x) => s + (x.uses || 0), 0);
  return { enabled: b.enabled !== false, learnAfter: LEARN_AFTER, keepMonths: b.keepMonths,
    items: learned, pending: b.items.filter((x) => !x.learned).slice(0, 50), history: b.history.slice(0, 200), historyCount: b.history.length,
    uses, tokensSaved: uses * TOKENS_PER_CALL };
}
// Nur Admin (Weboberfläche). Gelöscht wird nur, was ausgewählt ist.
function update({ enabled: on, phrase, itemEnabled, remove, removePhrases, removeHistory, keepMonths } = {}) {
  const b = load();
  if (typeof on === "boolean") b.enabled = on;
  if (keepOk(Number(keepMonths)) && keepMonths !== undefined && keepMonths !== null && keepMonths !== "") b.keepMonths = Number(keepMonths);
  if (phrase) {
    const it = b.items.find((x) => x.phrase === phrase);
    if (it && remove) b.items = b.items.filter((x) => x !== it);
    else if (it && typeof itemEnabled === "boolean") it.enabled = itemEnabled;
  }
  if (Array.isArray(removePhrases)) { const del = new Set(removePhrases.map(String)); b.items = b.items.filter((x) => !del.has(x.phrase)); }
  if (Array.isArray(removeHistory)) { const del = new Set(removeHistory.map(String)); b.history = b.history.filter((x) => !del.has(x.id)); }
  save(b);
  if (keepMonths !== undefined) load();          // gleich aufräumen
  return view();
}

module.exports = { normalize, learnable, observe, tryRecall, remember, view, update, LEARN_AFTER };
