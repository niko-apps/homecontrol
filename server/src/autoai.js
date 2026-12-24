// Home Control – © 2026 Niko.T (github.com/niko-apps) · MIT-Lizenz
// Automation per Sprache/Text: Claude (oder Gemini) macht aus einem Satz einen Automations-Entwurf.
// Der Entwurf wird mit automations.clean() geprüft und NICHT gespeichert – das macht erst der Mensch mit „Speichern“.
"use strict";
const { settings, log } = require("./core");
const house = require("./house");
const ha = require("./ha");
const A = require("./automations");
const ai = require("./ai");

const FORBIDDEN = /^(lock|alarm_control_panel)\./;
const USEFUL = /^(light|switch|cover|climate|media_player|scene|script|fan|input_boolean|binary_sensor|sensor|person|button|vacuum|humidifier|water_heater)\./;

async function deviceList() {
  const areaOf = {};
  try { for (const a of await ha.areas()) for (const e of a.entities || []) areaOf[e] = a.name; } catch {}
  return house.all().filter((e) => USEFUL.test(e.id) && !FORBIDDEN.test(e.id)).slice(0, 400)
    .map((e) => ({ id: e.id, name: e.name || e.id, room: areaOf[e.id] || "" }));
}

const SCHEMA = (ids) => ({
  type: "object", additionalProperties: false,
  required: ["ok", "reply", "automation"],
  properties: {
    ok: { type: "boolean", description: "false, wenn der Wunsch unklar ist oder Geräte fehlen" },
    reply: { type: "string", description: "Kurze, freundliche Erklärung auf Deutsch (1–3 Sätze), was die Automation tut oder was fehlt" },
    automation: {
      type: "object", additionalProperties: false,
      required: ["name", "room", "triggers", "presence", "actions", "phrases"],
      properties: {
        name: { type: "string" }, room: { type: "string" },
        triggers: { type: "array", items: { type: "object", additionalProperties: false, required: ["type"], properties: {
          type: { type: "string", enum: ["time", "sun", "state", "manual"] },
          at: { type: "string", description: "HH:MM bei type=time" },
          days: { type: "array", items: { type: "integer" }, description: "0=So … 6=Sa; leer = jeden Tag" },
          event: { type: "string", enum: ["sunrise", "sunset"] },
          offset: { type: "integer", description: "Minuten vor (-) / nach (+) Sonnenereignis" },
          entity: { type: "string", enum: ids }, to: { type: "string" } } } },
        presence: { type: "string", enum: ["any", "home", "away"] },
        from: { type: "string", description: "optional HH:MM, nur in diesem Zeitfenster" },
        to: { type: "string", description: "optional HH:MM" },
        actions: { type: "array", items: { type: "object", additionalProperties: false, required: ["entity", "do"], properties: {
          entity: { type: "string", enum: ids },
          do: { type: "string", enum: ["on", "off", "toggle", "brightness", "position", "temperature", "scene", "play", "pause"] },
          value: { type: "number", description: "brightness/position 0–100, temperature in °C" } } } },
        phrases: { type: "array", items: { type: "string" }, description: "2–4 kurze Sprachbefehle zum Starten" },
      },
    },
  },
});

function system(devs) {
  return "Du baust Automationen für ein Smart Home (Home Control). Antworte nur im verlangten JSON. " +
    "Nutze ausschließlich Geräte aus der Liste. Schlösser und Alarmanlagen sind verboten. " +
    "Wochentage: 0=Sonntag … 6=Samstag. Wenn nur „per Sprache/Knopf“ gestartet werden soll, nimm Trigger type=manual. " +
    "Wenn etwas unklar ist (z. B. welches Licht), setze ok=false und frage in reply kurz nach; baue trotzdem den besten Entwurf. " +
    "Name kurz und deutsch, z. B. „Videoabend Wohnzimmer“.\n\nGeräte (id | Name | Raum):\n" +
    devs.map((d) => `${d.id} | ${d.name} | ${d.room}`).join("\n");
}

async function askClaude(text, devs, history) {
  const s = settings();
  const messages = [...history.map((x) => ({ role: x.role, content: x.text })), { role: "user", content: text }];
  const res = await fetch("https://api.anthropic.com/v1/messages", {
    method: "POST", signal: AbortSignal.timeout(120000),
    headers: { "content-type": "application/json", "x-api-key": s.anthropicKey, "anthropic-version": "2023-06-01", "anthropic-beta": "server-side-fallback-2026-07-01" },
    body: JSON.stringify({
      model: s.claudeAutoModel || "claude-opus-5-5", max_tokens: 8000,
      thinking: { type: "adaptive" },
      output_config: { effort: "medium", format: { type: "json_schema", schema: SCHEMA(devs.map((d) => d.id)) } },
      fallbacks: "default",
      system: system(devs), messages,
    }),
  });
  const j = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(`Claude antwortet ${res.status}: ${j.error?.message || "unbekannter Fehler"}`);
  if (j.stop_reason === "refusal") throw new Error("Claude hat diese Anfrage abgelehnt.");
  if (j.stop_reason === "max_tokens") throw new Error("Antwort zu lang – bitte kürzer beschreiben.");
  const txt = (j.content || []).filter((b) => b.type === "text").map((b) => b.text).join("");
  return { data: JSON.parse(txt), usage: j.usage };
}

// KI-Aufgaben in Home Assistant (z. B. „Claude AI Task“ der Anthropic-Integration). Home Control sieht dabei nie den Schlüssel –
// es bittet Home Assistant, die Frage mit dessen eigener KI zu beantworten.
async function haTasks() {
  try {
    const raw = await ha.template("{{ states.ai_task | map(attribute='entity_id') | list | tojson }}");
    const ids = JSON.parse(raw || "[]");
    const names = JSON.parse(await ha.template("{{ states.ai_task | map(attribute='name') | list | tojson }}") || "[]");
    return ids.map((id, i) => ({ id, name: names[i] || id }));
  } catch { return []; }
}
async function haEntity() {
  const s = settings(), list = await haTasks();
  if (s.haAiEntity && list.some((x) => x.id === s.haAiEntity)) return s.haAiEntity;
  return (list.find((x) => /claude|anthropic/i.test(x.id + x.name)) || list[0] || {}).id || "";
}
function parseJson(txt) {
  if (txt && typeof txt === "object") return txt;
  const t = String(txt || "").replace(/^```(?:json)?\s*/i, "").replace(/```\s*$/, "");
  const a = t.indexOf("{"), b = t.lastIndexOf("}");
  if (a < 0 || b < a) throw new Error("Die KI hat keinen lesbaren Entwurf geliefert.");
  return JSON.parse(t.slice(a, b + 1));
}
const FORM = "{\"ok\": true|false, \"reply\": \"…\", \"automation\": {\"name\": \"…\", \"room\": \"…\", " +
  "\"triggers\": [{\"type\": \"time|sun|state|manual\", \"at\": \"HH:MM\", \"days\": [0-6], \"event\": \"sunrise|sunset\", \"offset\": Minuten, \"entity\": \"id\", \"to\": \"Zustand\"}], " +
  "\"presence\": \"any|home|away\", \"from\": \"HH:MM\", \"to\": \"HH:MM\", " +
  "\"actions\": [{\"entity\": \"id aus der Liste\", \"do\": \"on|off|toggle|brightness|position|temperature|scene|play|pause\", \"value\": Zahl}], \"phrases\": [\"…\"]}}";

async function askHa(text, devs, history, entity) {
  const talk = history.length ? "\n\nBisheriges Gespräch:\n" + history.map((x) => (x.role === "user" ? "Mensch: " : "Du: ") + x.text).join("\n") : "";
  const instructions = system(devs) + "\n\nAntworte NUR mit genau einem JSON-Objekt (kein Markdown, kein Text davor oder danach) in dieser Form:\n" + FORM +
    talk + "\n\nNeuer Wunsch: " + text;
  const r = await ha.request("/services/ai_task/generate_data?return_response", {
    method: "POST", timeout: 120000, body: { entity_id: entity, task_name: "Home Control Automation", instructions } });
  return { data: parseJson(r?.service_response?.data) };
}

async function askGemini(text, devs, history) {
  const s = settings();
  const prompt = system(devs) + "\n\nJSON-Form: {ok, reply, automation:{name, room, triggers:[{type,at,days,event,offset,entity,to}], presence, from, to, actions:[{entity,do,value}], phrases}}";
  const contents = [...history.map((x) => ({ role: x.role === "assistant" ? "model" : "user", parts: [{ text: x.text }] })), { role: "user", parts: [{ text }] }];
  const j = await ai.post(ai.geminiUrl(s.geminiModel, "generateContent") + "?key=" + encodeURIComponent(s.geminiKey), {},
    { systemInstruction: { parts: [{ text: prompt }] }, contents, generationConfig: { responseMimeType: "application/json" } }, 90000);
  const txt = j.candidates?.[0]?.content?.parts?.map((p) => p.text || "").join("") || "{}";
  return { data: JSON.parse(txt) };
}

const ENGINE_NAME = { ha: "Claude (über Home Assistant)", claude: "Claude", gemini: "Gemini" };

async function draft({ text, audio, type, history }) {
  const s = settings();
  let heard = String(text || "").trim().slice(0, 8000);
  if (typeof audio === "string") {
    const buf = Buffer.from(audio, "base64");
    if (buf.length < 800) throw new Error("Aufnahme zu kurz");
    heard = (heard + " " + (await ai.transcribe(buf, type))).trim().slice(0, 8000);   // schon Getipptes und Gesprochenes gehören zusammen
  }
  if (!heard) throw new Error("Ich habe nichts verstanden.");
  const haEnt = s.useHaAi ? await haEntity() : "";
  if (s.useHaAi && !haEnt && !s.anthropicKey && !s.geminiKey) throw new Error("In Home Assistant ist keine KI-Aufgabe eingerichtet (z. B. die Anthropic-Integration). Bitte dort einrichten oder unter Einstellungen → KI einen Schlüssel eintragen.");
  if (!haEnt && !s.anthropicKey && !s.geminiKey) throw new Error("Kein KI-Schlüssel. Bitte unter Einstellungen → KI „Claude von Home Assistant mitbenutzen“ anhaken oder den Claude-Schlüssel eintragen.");
  const devs = await deviceList();
  if (!devs.length) throw new Error("Es sind noch keine Geräte freigegeben (Geräte-Seite).");
  const hist = ai.cleanHistory([...(history || []), { role: "user", text: "x" }]);
  const engine = haEnt ? "ha" : s.anthropicKey ? "claude" : "gemini";
  const { data } = engine === "ha" ? await askHa(heard, devs, hist, haEnt)
    : engine === "claude" ? await askClaude(heard, devs, hist) : await askGemini(heard, devs, hist);
  const a = data.automation || {};
  const allowed = new Set(devs.map((d) => d.id));
  const item = A.clean({
    name: a.name || "Neue Automation", room: a.room || "", enabled: true,
    triggers: a.triggers, conditions: { presence: a.presence, from: a.from, to: a.to },
    actions: (a.actions || []).filter((x) => allowed.has(x.entity)), phrases: a.phrases, note: "Mit " + ENGINE_NAME[engine] + " erstellt",
  });
  delete item.id;
  log(`Automation-Entwurf (${engine}): ${item.name}`);
  return { heard, engine, ok: !!data.ok && item.actions.length > 0, reply: String(data.reply || "").slice(0, 600), item,
    names: Object.fromEntries(devs.filter((d) => item.actions.some((x) => x.entity === d.id) || item.triggers.some((t) => t.entity === d.id)).map((d) => [d.id, d.name])) };
}

module.exports = { draft, deviceList, haTasks, haEntity, parseJson };
