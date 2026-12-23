// Home Control – © 2026 Niko.T (github.com/niko-apps) · MIT-Lizenz
// Modell-Listen der KI-Anbieter: mit dem eingetragenen Schlüssel beim Anbieter abfragen (kostet nichts) und merken.
// Beim Anzeigen werden die Listen sortiert (neueste oben), je Zweck ein Modell als „empfohlen“ markiert
// und jedes Modell bekommt eine kurze Erklärung auf Deutsch (Stärken / wofür).
"use strict";
const { settings, readJSON, writeJSON, log } = require("./core");

const FILE = "models.json";
const get = async (url, headers) => {
  const res = await fetch(url, { headers, signal: AbortSignal.timeout(15000) });
  const j = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(j.error?.message || `Anbieter antwortet ${res.status}`);
  return j;
};
const ts = (x) => { const t = typeof x === "number" ? x * 1000 : Date.parse(x || ""); return Number.isFinite(t) ? t : 0; };

const FETCH = {
  async claude(s) {
    if (!s.anthropicKey) throw new Error("Kein Claude-Schlüssel eingetragen.");
    const j = await get("https://api.anthropic.com/v1/models?limit=100", { "x-api-key": s.anthropicKey, "anthropic-version": "2023-06-01" });
    return { claude: (j.data || []).map((m) => ({ id: m.id, name: m.display_name || m.id, created: ts(m.created_at) })) };
  },
  async gemini(s) {
    if (!s.geminiKey) throw new Error("Kein Gemini-Schlüssel eingetragen.");
    const j = await get("https://generativelanguage.googleapis.com/v1beta/models?pageSize=1000", { "x-goog-api-key": s.geminiKey });
    const all = (j.models || []).map((m) => ({ id: String(m.name || "").replace(/^models\//, ""), name: m.displayName || m.name, ways: m.supportedGenerationMethods || [] }))
      .filter((m) => /gemini/i.test(m.id));
    const pick = ({ id, name }) => ({ id, name });
    return {
      gemini: all.filter((m) => m.ways.includes("generateContent") && !/tts|live|embedding|image|native-audio|translat/i.test(m.id)).map(pick),
      geminiLive: all.filter((m) => m.ways.includes("bidiGenerateContent") || /live|native-audio/i.test(m.id)).map((m) => ({ id: "models/" + m.id, name: m.name })),
      geminiTts: all.filter((m) => /tts/i.test(m.id)).map(pick),
    };
  },
  async openai(s) {
    if (!s.openaiKey) throw new Error("Kein OpenAI-Schlüssel eingetragen.");
    const j = await get("https://api.openai.com/v1/models", { authorization: "Bearer " + s.openaiKey });
    return { openai: (j.data || []).filter((m) => /^(gpt|o\d|chatgpt)/i.test(m.id) && !/audio|realtime|tts|transcribe|image|search|embedding|instruct/i.test(m.id))
      .map((m) => ({ id: m.id, name: m.id, created: ts(m.created) })) };
  },
};

// ---------- Sortieren, Empfehlung, Erklärung ----------
// Versionsnummer aus dem Namen: „claude-opus-5-5“ → 5.5, „gemini-3.8-flash“ → 3.8, „gpt-5.2-mini“ → 5.2
function version(id) {
  const m = String(id).toLowerCase().replace(/^models\//, "")
    .match(/(?:claude-(?:[a-z]+-)?|gemini-|gpt-|^o)(\d+)(?:[.-](\d{1,2})(?!\d))?/);
  return m ? Number(m[1]) + (m[2] ? Number(m[2]) / 100 : 0) : 0;
}
const dated = (id) => /\d{8}|\d{4}-\d{2}-\d{2}|-\d{2}-\d{4}|preview|exp/i.test(id);

function tier(id) {
  const x = id.toLowerCase();
  if (/mythos|fable/.test(x)) return 4;
  if (/opus|pro(?!.*lite)|ultra/.test(x)) return 3;
  if (/sonnet|flash(?!-lite)|(^|-)mini/.test(x) && !/flash-lite|nano/.test(x)) return /mini/.test(x) ? 1 : 2;
  if (/haiku|flash-lite|lite|nano/.test(x)) return 0;
  return 2;
}

function describe(kind, id) {
  const x = id.toLowerCase();
  const pre = /preview|exp/.test(x) ? "Vorschau-Version: neu, kann sich noch ändern oder verschwinden. " : "";
  const latest = /latest/.test(x) ? "Zeigt automatisch immer auf die neueste Version dieser Reihe – du musst nie umstellen. " : "";
  if (kind === "claude") {
    if (/mythos/.test(x)) return pre + "Claude Mythos: stärkstes Claude-Modell, nur für freigeschaltete Konten. Sehr teuer – für den Alltag nicht nötig.";
    if (/fable/.test(x)) return pre + "Claude Fable: das stärkste allgemein verfügbare Claude-Modell. Für die schwierigsten Aufgaben, langsamer und deutlich teurer (etwa doppelt so teuer wie Opus). Für Smart-Home-Alltag meist übertrieben.";
    if (/opus/.test(x)) return pre + "Claude Opus: sehr klug und gründlich, ideal für Automationen und knifflige Wünsche. Mittlerer Preis, etwas langsamer als Sonnet.";
    if (/sonnet/.test(x)) return pre + "Claude Sonnet: schnell und gut – guter Allrounder für den Chat. Günstiger als Opus.";
    if (/haiku/.test(x)) return pre + "Claude Haiku: am schnellsten und günstigsten, gut für einfache Fragen, bei schwierigen Aufgaben schwächer.";
    return pre + "Claude-Modell.";
  }
  if (kind === "openai") {
    if (/nano/.test(x)) return pre + "Kleinstes OpenAI-Modell: sehr schnell und billig, nur für einfache Aufgaben.";
    if (/mini/.test(x)) return pre + "Kleines OpenAI-Modell: schnell und günstig, für den Alltag meist ausreichend.";
    if (/^o\d/.test(x)) return pre + "OpenAI-Denkmodell: denkt länger nach, gut für knifflige Aufgaben, dafür langsamer.";
    if (/pro/.test(x)) return pre + "OpenAI Pro: sehr stark, aber teuer und langsam.";
    return pre + "OpenAI-Hauptmodell: stark und vielseitig.";
  }
  if (kind === "geminiLive") {
    if (/translat/.test(x)) return pre + "Dolmetscher-Modell: übersetzt live von einer Sprache in eine andere. NICHT fürs Telefonieren mit Home Control geeignet.";
    if (/native-audio/.test(x)) return pre + latest + "Echtzeit-Gespräch mit natürlicher Stimme (hört und spricht direkt). Gut fürs Telefon.";
    return pre + latest + "Echtzeit-Gespräch fürs Telefon: hört zu und antwortet sofort mit Stimme.";
  }
  if (kind === "geminiTts") return pre + latest + (/pro/.test(x) ? "Sprachausgabe in bester Qualität, etwas langsamer." : "Sprachausgabe für Durchsagen: schnell, klingt natürlich.");
  // Gemini Chat
  if (/flash-lite/.test(x)) return pre + latest + "Gemini Flash-Lite: am schnellsten und günstigsten, für einfache Fragen.";
  if (/flash/.test(x)) return pre + latest + "Gemini Flash: schnell und günstig, guter Allrounder für den Chat.";
  if (/pro/.test(x)) return pre + latest + "Gemini Pro: am klügsten, für schwierige Aufgaben – langsamer und teurer als Flash.";
  if (/gemma/.test(x)) return pre + "Gemma: kleines offenes Modell, für Home Control eher ungeeignet.";
  return pre + latest + "Gemini-Modell.";
}

// Welches Modell je Zweck empfohlen wird (Feld in den Einstellungen → Liste + Bevorzugung)
const PURPOSE = {
  claudeModel: { list: "claude", want: (id) => /sonnet/.test(id) },
  claudeAutoModel: { list: "claude", want: (id) => /opus/.test(id) },
  geminiModel: { list: "gemini", want: (id) => /flash/.test(id) && !/lite/.test(id) },
  geminiLiveModel: { list: "geminiLive", want: (id) => !/translat/.test(id) },
  ttsModel: { list: "geminiTts", want: (id) => /flash/.test(id) },
  openaiModel: { list: "openai", want: (id) => /mini/.test(id) },
};

function sortList(list) {
  return list.slice().sort((a, b) =>
    (/latest/.test(b.id) - /latest/.test(a.id)) ||           // „…-latest“ ganz oben
    (version(b.id) - version(a.id)) ||                         // höhere Version zuerst
    ((b.created || 0) - (a.created || 0)) ||                   // dann nach Erscheinungsdatum
    (dated(a.id) - dated(b.id)) ||                             // feste Versionen vor Vorschau/Datum
    (tier(b.id) - tier(a.id)) || a.id.localeCompare(b.id));
}

function decorate(raw) {
  const out = { at: raw.at };
  for (const kind of ["claude", "gemini", "geminiLive", "geminiTts", "openai"]) {
    if (!Array.isArray(raw[kind])) continue;
    out[kind] = sortList(raw[kind]).map((m) => ({ id: m.id, name: m.name, desc: describe(kind, m.id), preview: /preview|exp/i.test(m.id) }));
  }
  out.recommended = {};
  for (const [field, p] of Object.entries(PURPOSE)) {
    const list = out[p.list] || [];
    const best = list.find((m) => p.want(m.id.toLowerCase()) && !m.preview) || list.find((m) => p.want(m.id.toLowerCase())) || list[0];
    if (best) out.recommended[field] = best.id;
  }
  return out;
}

function view() { return decorate(readJSON(FILE, {})); }

// provider: "claude" | "gemini" | "openai" | "all" (alle mit Schlüssel)
async function refresh(provider = "all") {
  const s = settings(), cur = readJSON(FILE, {}), errors = {};
  const want = provider === "all" ? Object.keys(FETCH).filter((p) => ({ claude: s.anthropicKey, gemini: s.geminiKey, openai: s.openaiKey })[p]) : [provider];
  for (const p of want) {
    if (!FETCH[p]) continue;
    try { Object.assign(cur, await FETCH[p](s)); cur.at = new Date().toISOString(); }
    catch (e) { errors[p] = e.message; log(`[KI] Modelle ${p}: ${e.message}`); }
  }
  writeJSON(FILE, cur);
  return { ...decorate(cur), errors, missing: ["claude", "gemini", "openai"].filter((p) => !want.includes(p)) };
}

// Lokale KI (Ollama, LM Studio …): welche Modelle sind dort installiert?
// Erst die OpenAI-Schnittstelle (/v1/models), bei Ollama ersatzweise /api/tags.
async function local(url, key) {
  const s = settings();
  const base = String(url || s.localUrl || "").trim().replace(/\/+$/, "");
  if (!/^https?:\/\//.test(base)) throw new Error("Bitte zuerst die Adresse eintragen, z. B. http://192.168.1.20:11434/v1");
  const headers = (key || s.localKey) ? { authorization: "Bearer " + (key || s.localKey) } : {};
  const v1 = /\/v1$/.test(base) ? base : base + "/v1";
  try {
    const j = await get(v1 + "/models", headers);
    const list = (j.data || j.models || []).map((m) => ({ id: m.id || m.name, name: m.id || m.name })).filter((m) => m.id);
    if (list.length) return list.sort((a, b) => a.id.localeCompare(b.id));
  } catch (e) { /* weiter mit Ollama */ }
  try {
    const j = await get(base.replace(/\/v1$/, "") + "/api/tags", headers);
    return (j.models || []).map((m) => ({ id: m.name, name: m.name + (m.details?.parameter_size ? " · " + m.details.parameter_size : "") }))
      .sort((a, b) => a.id.localeCompare(b.id));
  } catch (e) {
    throw new Error("Unter dieser Adresse antwortet keine KI (" + e.message + "). Läuft Ollama/LM Studio und ist die Adresse richtig?");
  }
}

module.exports = { view, refresh, local, FETCH, decorate, version, describe };
