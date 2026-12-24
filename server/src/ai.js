// Home Control – © 2026 Niko.T (github.com/niko-apps) · MIT-Lizenz
// Text-Chat mit Werkzeugen (Gemini, Claude oder OpenAI) und Bildbeschreibung (Kamera).
"use strict";
const { settings, log } = require("./core");
const tools = require("./tools");

async function post(url, headers, body, timeout = 60000) {
  const res = await fetch(url, {
    method: "POST", headers: { "content-type": "application/json", ...headers },
    body: JSON.stringify(body), signal: AbortSignal.timeout(timeout),
  });
  const json = await res.json().catch(() => ({}));
  if (!res.ok) {
    const msg = json.error?.message || JSON.stringify(json).slice(0, 300);
    throw new Error(`KI-Anbieter antwortet ${res.status}: ${msg}`);
  }
  return json;
}

// Verlauf aus der App: [{role: "user"|"assistant", text}] → höchstens 12, abwechselnd, beginnt mit user.
function cleanHistory(raw) {
  const out = [];
  for (const item of (Array.isArray(raw) ? raw : []).slice(-12)) {
    const role = item?.role, text = String(item?.text || "").trim().slice(0, 2000);
    if (!text || (role !== "user" && role !== "assistant")) continue;
    if (out.length && out[out.length - 1].role === role) out[out.length - 1].text += "\n" + text;
    else out.push({ role, text });
  }
  while (out.length && out[0].role === "assistant") out.shift();
  if (out.length && out[out.length - 1].role === "user") out.pop();
  return out;
}

function provider() {
  const s = settings();
  const wanted = s.aiProvider;
  const has = { gemini: !!s.geminiKey, claude: !!s.anthropicKey, openai: !!s.openaiKey, local: !!(s.localUrl && s.localModel) };
  if (has[wanted]) return wanted;
  return ["gemini", "claude", "openai", "local"].find((p) => has[p]) || null;
}

const toolDefs = () => tools.ALL;

async function chatClaude(message, history, ctx) {
  const s = settings();
  const messages = history.map((h) => ({ role: h.role, content: h.text }));
  messages.push({ role: "user", content: message });
  const defs = toolDefs().map((t) => ({ name: t.name, description: t.description, input_schema: tools.schema(t) }));
  for (let i = 0; i < 8; i++) {
    const resp = await post("https://api.anthropic.com/v1/messages",
      { "x-api-key": s.anthropicKey, "anthropic-version": "2023-06-01" },
      { model: s.claudeModel, max_tokens: 700, system: tools.systemPrompt(ctx), tools: defs, messages });
    messages.push({ role: "assistant", content: resp.content });
    if (resp.stop_reason !== "tool_use") return resp.content.filter((b) => b.type === "text").map((b) => b.text).join("\n");
    const results = [];
    for (const b of resp.content.filter((x) => x.type === "tool_use")) {
      const out = await tools.run(b.name, b.input || {}, ctx);
      results.push({ type: "tool_result", tool_use_id: b.id, content: JSON.stringify(out) });
    }
    messages.push({ role: "user", content: results });
  }
  throw new Error("Zu viele Werkzeug-Schritte");
}

// Lokale KI (Ollama, LM Studio, LocalAI, vLLM …): spricht dieselbe Schnittstelle wie OpenAI.
// Adresse z. B. http://192.168.1.20:11434/v1 (Ollama) oder http://192.168.1.20:1234/v1 (LM Studio).
function localEndpoint() {
  const s = settings();
  const base = String(s.localUrl || "").trim().replace(/\/+$/, "");
  return { url: (/\/v1$/.test(base) ? base : base + "/v1") + "/chat/completions",
    headers: s.localKey ? { authorization: "Bearer " + s.localKey } : {}, model: s.localModel };
}

async function chatOpenAI(message, history, ctx, local = false) {
  const s = settings();
  const ep = local ? localEndpoint() : { url: "https://api.openai.com/v1/chat/completions", headers: { authorization: "Bearer " + s.openaiKey }, model: s.openaiModel };
  const messages = [{ role: "system", content: tools.systemPrompt(ctx) }, ...history.map((h) => ({ role: h.role, content: h.text })),
    { role: "user", content: message }];
  const defs = toolDefs().map((t) => ({ type: "function", function: { name: t.name, description: t.description, parameters: tools.schema(t) } }));
  for (let i = 0; i < 8; i++) {
    // Lokale Modelle sind langsamer → mehr Zeit lassen.
    const resp = await post(ep.url, ep.headers, { model: ep.model, messages, tools: defs }, local ? 180000 : 60000);
    const msg = resp.choices?.[0]?.message || {};
    messages.push(msg);
    if (!msg.tool_calls?.length) return msg.content || "";
    for (const c of msg.tool_calls) {
      let args = {}; try { args = JSON.parse(c.function.arguments || "{}"); } catch {}
      const out = await tools.run(c.function.name, args, ctx);
      messages.push({ role: "tool", tool_call_id: c.id, content: JSON.stringify(out) });
    }
  }
  throw new Error("Zu viele Werkzeug-Schritte");
}

function geminiUrl(model, method) {
  const m = String(model).replace(/^models\//, "");
  return `https://generativelanguage.googleapis.com/v1beta/models/${m}:${method}`;
}
function geminiDecls() {
  return toolDefs().map((t) => {
    const d = { name: t.name, description: t.description };
    if (Object.keys(t.properties).length) d.parameters = tools.schema(t);
    return d;
  });
}

async function chatGemini(message, history, ctx) {
  const s = settings();
  const contents = history.map((h) => ({ role: h.role === "assistant" ? "model" : "user", parts: [{ text: h.text }] }));
  contents.push({ role: "user", parts: [{ text: message }] });
  for (let i = 0; i < 8; i++) {
    const resp = await post(geminiUrl(s.geminiModel, "generateContent"), { "x-goog-api-key": s.geminiKey }, {
      systemInstruction: { parts: [{ text: tools.systemPrompt(ctx) }] },
      contents, tools: [{ functionDeclarations: geminiDecls() }],
    });
    const content = resp.candidates?.[0]?.content || { role: "model", parts: [] };
    contents.push({ role: "model", parts: content.parts || [] });
    const calls = (content.parts || []).filter((p) => p.functionCall);
    if (!calls.length) return (content.parts || []).filter((p) => p.text).map((p) => p.text).join("").trim();
    const parts = [];
    for (const c of calls) {
      const out = await tools.run(c.functionCall.name, c.functionCall.args || {}, ctx);
      parts.push({ functionResponse: { name: c.functionCall.name, response: { result: out } } });
    }
    contents.push({ role: "user", parts });
  }
  throw new Error("Zu viele Werkzeug-Schritte");
}

// ctx: {personId, personName, channel, images: []} – images füllt camera_snapshot (für die App).
async function chat(message, rawHistory, ctx = {}) {
  // Eigene Automation per Sprachbefehl: genauer Treffer → sofort, ohne KI (geht auch ganz ohne KI-Schlüssel)
  const au = require("./automations").matchText(message, ctx.room || null);
  if (au) {
    const out = await tools.run("run_automation", { name: au.name, room: au.room }, ctx);
    ctx.fromMemory = true;
    if (out && out.error) return out.error;
    return out && out.ok ? `${au.name}${au.room ? " (" + au.room + ")" : ""} läuft.` : `${au.name}: nicht alles hat geklappt – ${(out?.errors || []).join(", ")}`;
  }
  const p = provider();
  if (!p) throw new Error("Keine KI eingerichtet (Einstellungen → KI: Schlüssel oder lokale KI eintragen).");
  const history = cleanHistory(rawHistory);
  ctx.images = ctx.images || [];
  const fn = { gemini: chatGemini, claude: chatClaude, openai: chatOpenAI, local: (m, h, c) => chatOpenAI(m, h, c, true) }[p];
  // Gedächtnis: bekannte Schalt-Befehle direkt ausführen, ohne KI
  const brain = require("./brain");
  const known = await brain.tryRecall(message, ctx, tools.run).catch(() => null);
  if (known) { ctx.fromMemory = true; try { brain.remember({ by: ctx.personName || ctx.personId, text: message, reply: known, memory: true }); } catch {} return known; }
  ctx.toolLog = [];
  let reply;
  try { reply = await fn(String(message).slice(0, 4000), history, ctx); }
  catch (e) { try { brain.remember({ by: ctx.personName || ctx.personId, text: message, reply: "Fehler: " + e.message, failed: true }); } catch {} throw e; }
  try {
    brain.observe(message, ctx.toolLog, reply, ctx.personId);
    brain.remember({ by: ctx.personName || ctx.personId, text: message, reply, tools: ctx.toolLog.length, failed: ctx.toolLog.some((t) => !t.ok) });
  } catch (e) { log("[GEDÄCHTNIS] " + e.message); }
  return reply;
}

// Bild beschreiben (Kamera, Türklingel). img = {type, data: Buffer}
async function describeImage(img, question) {
  const s = settings();
  const b64 = img.data.toString("base64");
  const p = s.geminiKey ? "gemini" : s.anthropicKey ? "claude" : s.openaiKey ? "openai" : null;
  if (!p) return "(Keine KI für Bilder eingerichtet)";
  const prompt = question + " Antworte in ein bis zwei kurzen Sätzen auf Deutsch.";
  if (p === "gemini") {
    const r = await post(geminiUrl(s.geminiModel, "generateContent"), { "x-goog-api-key": s.geminiKey },
      { contents: [{ role: "user", parts: [{ inlineData: { mimeType: img.type, data: b64 } }, { text: prompt }] }] }, 30000);
    return (r.candidates?.[0]?.content?.parts || []).map((x) => x.text || "").join("").trim();
  }
  if (p === "claude") {
    const r = await post("https://api.anthropic.com/v1/messages", { "x-api-key": s.anthropicKey, "anthropic-version": "2023-06-01" },
      { model: s.claudeModel, max_tokens: 200, messages: [{ role: "user", content: [
        { type: "image", source: { type: "base64", media_type: img.type, data: b64 } }, { type: "text", text: prompt }] }] }, 30000);
    return r.content.filter((b) => b.type === "text").map((b) => b.text).join(" ");
  }
  const r = await post("https://api.openai.com/v1/chat/completions", { authorization: "Bearer " + s.openaiKey },
    { model: s.openaiModel, messages: [{ role: "user", content: [
      { type: "image_url", image_url: { url: `data:${img.type};base64,${b64}` } }, { type: "text", text: prompt }] }] }, 30000);
  return r.choices?.[0]?.message?.content || "";
}

// Gesprochenes in Text umwandeln (Wandtablet / Browser-Mikrofon). Braucht den Gemini-Schlüssel.
async function transcribe(buf, mime) {
  const s = settings();
  if (!s.geminiKey) throw new Error("Für Sprachbefehle im Browser braucht es den Gemini-Schlüssel (Einstellungen → KI).");
  const r = await post(geminiUrl(s.geminiModel, "generateContent"), { "x-goog-api-key": s.geminiKey }, {
    contents: [{ role: "user", parts: [{ inlineData: { mimeType: String(mime || "audio/webm").split(";")[0], data: buf.toString("base64") } },
      { text: "Schreibe wörtlich auf, was in dieser Aufnahme gesagt wird (meist Deutsch). Nur den gesprochenen Text, ohne Erklärung. Wenn nichts verständlich ist, antworte mit einem leeren Text." }] }],
  }, Math.min(120000, 30000 + buf.length / 50));   // lange Aufnahmen brauchen länger
  return (r.candidates?.[0]?.content?.parts || []).map((x) => x.text || "").join("").trim().replace(/^["„“]|["“”]$/g, "");
}

// ---------- Schlüssel prüfen ----------
// Fragt beim Anbieter nur die Modell-Liste ab (kostet nichts). ok: true = gültig, false = abgelehnt, null = Prüfung nicht möglich.
const keyStatus = {};
const KEY_CHECKS = {
  geminiKey: (k) => ({ url: "https://generativelanguage.googleapis.com/v1beta/models?pageSize=1", headers: { "x-goog-api-key": k } }),
  anthropicKey: (k) => ({ url: "https://api.anthropic.com/v1/models?limit=1", headers: { "x-api-key": k, "anthropic-version": "2023-06-01" } }),
  openaiKey: (k) => ({ url: "https://api.openai.com/v1/models", headers: { authorization: "Bearer " + k } }),
};
const KEY_NAMES = { geminiKey: "Gemini", anthropicKey: "Claude", openaiKey: "OpenAI" };

async function checkKey(name, fetchFn = fetch) {
  const key = settings()[name];
  const before = keyStatus[name]?.ok;
  if (!key) { delete keyStatus[name]; return null; }
  const { url, headers } = KEY_CHECKS[name](key);
  let st;
  try {
    const res = await fetchFn(url, { headers, signal: AbortSignal.timeout(15000) });
    const j = res.ok ? {} : await res.json().catch(() => ({}));
    const msg = j.error?.message || j.error?.type || "";
    if (res.ok) st = { ok: true };
    else if (res.status === 429) st = { ok: false, error: "Kontingent oder Guthaben aufgebraucht" + (msg ? " (" + msg + ")" : "") };
    else if ([400, 401, 403].includes(res.status)) st = { ok: false, error: msg || "abgelehnt (" + res.status + ")" };
    else st = { ok: null, error: "Prüfung gerade nicht möglich (Antwort " + res.status + ")" };
  } catch (e) { st = { ok: null, error: "Prüfung gerade nicht möglich (" + e.message + ")" }; }
  keyStatus[name] = { ...st, at: Date.now() };
  if (st.ok === false && before !== false) log(`[KI] ${KEY_NAMES[name]}-Schlüssel wird abgelehnt: ${st.error}`);
  if (st.ok === true && before === false) log(`[KI] ${KEY_NAMES[name]}-Schlüssel ist wieder gültig`);
  return keyStatus[name];
}
async function checkKeys(fetchFn) { for (const n of Object.keys(KEY_CHECKS)) await checkKey(n, fetchFn); return keyStatus; }
const keysStatus = () => keyStatus;
function startKeyChecks() {
  setTimeout(() => checkKeys().catch(() => {}), 5000);
  setInterval(() => checkKeys().catch(() => {}), 6 * 3600 * 1000);
}

module.exports = { chat, describeImage, transcribe, provider, cleanHistory, geminiUrl, post,
  checkKey, checkKeys, keysStatus, startKeyChecks, KEY_CHECKS };
