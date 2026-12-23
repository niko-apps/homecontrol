// Home Control – © 2026 Niko.T (github.com/niko-apps) · MIT-Lizenz
// Telefonat: Brücke Handy ⇄ Gemini Live.
// Handy → Server: binär = PCM16 mono 16 kHz (Mikrofon) · Text = JSON {"type":"hangup"} / {"type":"text","text":…}
// Server → Handy: binär = PCM16 mono 24 kHz (Stimme) · Text = JSON ready/interrupted/turn_complete/transcript/tool/end/error
"use strict";
const WebSocket = require("ws");
const { settings, log, dailyCount, dailyAdd } = require("./core");
const tools = require("./tools");
const events = require("./events");

const HOST = "generativelanguage.googleapis.com";
const PATH = "/ws/google.ai.generativelanguage.v1beta.GenerativeService.BidiGenerateContent";
const SPEECH_LEVEL = 1000;

const REASON = {
  away_check: "Die Person hat das Haus verlassen, aber es laufen noch Geräte: {details}. Sag kurz, was noch an ist, und frag, ob du es ausschalten sollst.",
  door_person: "Jemand ist an der Haustür. {details}. Sag das kurz und frag, ob du eine Durchsage machen sollst.",
  guard: "ALARM: {details}. Sag das ruhig, aber deutlich, und frag, ob alles in Ordnung ist.",
  task: "Du rufst wegen einer Aufgabe an: {details}. Sag das kurz.",
  calendar: "Du rufst an, um an einen Termin zu erinnern: {details}. Sag das freundlich in ein bis zwei kurzen Sätzen und frag, ob du noch etwas tun kannst.",
  on_request: "Die Person hat dich gerade selbst angerufen (z. B. über Siri). Begrüße kurz mit Namen und frag, was du tun kannst.",
  test_call: "Das ist ein Testanruf. Begrüße kurz und frag, ob du helfen kannst.",
};

// Für diese Anlässe gibt es eine Ersatz-Mitteilung, wenn das Gespräch nicht zustande kommt.
const FALLBACK_ACTIONS = {
  away_check: [{ action: "HC_AWAY_ALL_OFF", title: "Alles ausschalten" }],
  door_person: [{ action: "HC_DOOR_ANNOUNCE", title: "Durchsage: Komme gleich" }],
  guard: [{ action: "HC_GUARD_SIREN_OFF", title: "Sirene aus" }, { action: "HC_GUARD_OK", title: "Alles gut" }],
  task: [], calendar: [],
};

function loudness(buf) {
  const n = Math.floor(buf.length / 2);
  if (!n) return 0;
  let sum = 0;
  for (let i = 0; i < n; i++) { const v = buf.readInt16LE(i * 2); sum += v * v; }
  return Math.sqrt(sum / n);
}

class VoiceCall {
  constructor(phone, { kind = "", details = "", phoneId = null, personId = null, personName = null }) {
    Object.assign(this, { phone, kind, details, phoneId, personId, personName });
    this.ended = false; this.ready = false; this.started = Date.now();
    this.lastActivity = Date.now(); this.lastAudioAt = 0; this.audioPlaysUntil = Date.now();
    this.hangupAt = null; this.idlePrompted = false;
    this.bytesTo = 0; this.bytesFrom = 0; this.firstAudio = null;
    this.ctx = { personId, personName, channel: "voice" };
  }

  sendPhone(obj) { if (this.phone.readyState === WebSocket.OPEN) this.phone.send(JSON.stringify(obj)); }
  sendGemini(obj) {
    if (this.ended || !this.gemini || this.gemini.readyState !== WebSocket.OPEN) return;
    this.gemini.send(JSON.stringify(obj), (err) => { if (err) this.fail("Senden an Gemini: " + err.message); });
  }

  start() {
    this.phone.on("close", () => this.finish("phone_closed"));
    this.phone.on("message", (data, isBinary) => isBinary ? this.fromPhoneAudio(data) : this.fromPhoneText(String(data)));

    const r = events.rules();
    const usedToday = dailyCount("voiceSeconds");
    const remaining = Math.max(0, r.maxDayMinutes * 60 - usedToday);
    if (!remaining) return this.fail(`Tageslimit für Telefonate erreicht (${r.maxDayMinutes} Min).`);
    const budget = Math.min(r.maxCallMinutes * 60, remaining);
    const key = settings().geminiKey;
    if (!key) return this.fail("Gemini-Schlüssel fehlt (Einstellungen → KI)");

    // Schlüssel in der Adresse wie bisher (so hat es mit Gemini Live zuverlässig funktioniert).
    this.gemini = new WebSocket(`${process.env.HOMECONTROL_GEMINI_WS || "wss://" + HOST}${PATH}?key=${encodeURIComponent(key)}`, { maxPayload: 16 * 1024 * 1024 });
    const setupTimer = setTimeout(() => { if (!this.ready) this.fail("Gemini-Setup: keine Antwort (Zeitüberschreitung)"); }, 10000);
    this.gemini.on("open", () => this.sendGemini(this.setupMessage()));
    this.gemini.on("error", (e) => this.fail("Gemini: " + e.message));
    this.gemini.on("close", (code, reason) => { if (!this.ended) this.finish(this.ready ? "gemini_closed" : `gemini_closed_${code}${reason ? " " + reason : ""}`); });
    this.gemini.on("message", (raw) => {
      let msg; try { msg = JSON.parse(String(raw)); } catch { return; }
      if (!this.ready) {
        clearTimeout(setupTimer);
        if (!msg.setupComplete) return this.fail("Gemini-Setup fehlgeschlagen: " + JSON.stringify(msg).slice(0, 300));
        this.ready = true; this.readyAfter = (Date.now() - this.started) / 1000;
        this.sendPhone({ type: "ready", budget_seconds: budget });
        this.sendGemini({ clientContent: { turns: [{ role: "user", parts: [{ text: this.openingPrompt() }] }], turnComplete: true } });
        this.budgetTimer = setTimeout(() => this.finish("budget"), budget * 1000);
        this.watchdog = setInterval(() => this.tick(), 500);
        this.lastActivity = Date.now();
        return;
      }
      this.fromGemini(msg).catch((e) => log("[TELEFON] Fehler: " + e.message));
      if (msg.goAway) this.finish("gemini_goaway");
    });
  }

  tick() {
    if (this.ended) return;
    const now = Date.now();
    const r = events.rules();
    if (this.hangupAt) {
      const quiet = now - this.lastAudioAt > 1200 && now > this.audioPlaysUntil + 600;
      if (quiet || now - this.hangupAt > 12000) this.finish("goodbye");
      return;
    }
    const idle = now - Math.max(this.lastActivity, this.audioPlaysUntil);
    if (!this.idlePrompted && idle > r.idleSeconds * 1000) {
      this.idlePrompted = true; this.lastActivity = now;
      log(`[TELEFON] ${r.idleSeconds} s Stille – frage nach`);
      this.sendGemini({ clientContent: { turns: [{ role: "user", parts: [{ text:
        "(Hinweis vom System: Die Person sagt schon länger nichts. Frag in einem kurzen Satz, ob sie noch etwas braucht, und warte. Rufe „auflegen“ jetzt noch NICHT auf.)" }] }], turnComplete: true } });
    } else if (this.idlePrompted && idle > r.hangupSeconds * 1000) {
      log("[TELEFON] Weiter Stille – verabschiede mich");
      this.sendGemini({ clientContent: { turns: [{ role: "user", parts: [{ text: "(Hinweis vom System: Keine Antwort. Verabschiede dich jetzt in einem kurzen Satz.)" }] }], turnComplete: true } });
      this.hangupAt = now; this.lastAudioAt = now + 1500;
    }
  }

  finish(reason) {
    if (this.ended) return;
    this.ended = true;
    clearTimeout(this.budgetTimer); clearInterval(this.watchdog);
    try { this.gemini && this.gemini.close(); } catch {}
    if (this.phone.readyState === WebSocket.OPEN) { this.sendPhone({ type: "end", reason }); this.phone.close(); }
    const secs = Math.round((Date.now() - this.started) / 1000);
    const used = dailyAdd("voiceSeconds", secs);
    const spoke = (this.bytesTo / 48000).toFixed(1), mic = (this.bytesFrom / 32000).toFixed(1);
    log(`[TELEFON STATS] Stimme ${spoke} s (erster Ton ${this.firstAudio != null ? "nach " + this.firstAudio.toFixed(1) + " s" : "nie"}, KI bereit ${this.readyAfter != null ? "nach " + this.readyAfter.toFixed(1) + " s" : "nie"}${this.interrupts ? ", unterbrochen " + this.interrupts + "×" : ""}), Mikrofon vom Handy: ${mic} s`);
    if (this.bytesTo > 0 && this.bytesFrom === 0) log("[TELEFON STATS] Hinweis: vom Handy kam kein Ton – Mikrofon in der App lief nicht.");
    else if (this.bytesTo === 0) log("[TELEFON STATS] Hinweis: Es kam keine Stimme – Verbindung zu Gemini prüfen.");
    log(`[TELEFON ENDE] ${reason} – heute genutzt: ${used} s`);
    if (!this.ready && /^(gemini|error)/.test(reason)) this.fallbackNotify(reason).catch((e) => log("[TELEFON] Ersatz-Mitteilung: " + e.message));
    this.onEnd && this.onEnd();
  }

  // Die Stimme kam nicht zustande (z. B. KI-Schlüssel ungültig) → wenigstens als Mitteilung sagen, worum es ging.
  async fallbackNotify(reason) {
    const actions = FALLBACK_ACTIONS[this.kind];
    if (!actions) return;
    const phones = require("./phones");
    const title = `${settings().assistantName} – ${events.label(this.kind)}`;
    const why = /key|schlüssel/i.test(reason) ? "der KI-Schlüssel wird abgelehnt" : "die Verbindung zur KI hat nicht geklappt";
    const text = `${this.details || events.label(this.kind)}\n(Anruf ohne Stimme: ${why}.)`;
    const note = await phones.notify(this.personId ? [this.personId] : null, title, text, { actions, tag: "homecontrol-" + this.kind });
    if (note.sent) dailyAdd("notifications");
    log(`[TELEFON] Ersatz-Mitteilung „${this.kind}“ → ${note.sent ? "raus" : note.reason}`);
  }

  fail(message) {
    log("[TELEFON FEHLER] " + message);
    this.sendPhone({ type: "error", error: message });
    this.finish("error");
  }

  fromPhoneAudio(buf) {
    this.bytesFrom += buf.length;
    if (Date.now() > this.audioPlaysUntil && loudness(buf) > SPEECH_LEVEL) { this.lastActivity = Date.now(); this.idlePrompted = false; }
    if (!this.ready || this.ended) return;
    this.sendGemini({ realtimeInput: { audio: { data: buf.toString("base64"), mimeType: "audio/pcm;rate=16000" } } });
  }

  fromPhoneText(text) {
    let d; try { d = JSON.parse(text); } catch { return; }
    if (d.type === "hangup") this.finish("hangup");
    else if (d.type === "app_audio") this.appAudio(d);
    else if (d.type === "text" && this.ready && d.text) this.sendGemini({ clientContent: { turns: [{ role: "user", parts: [{ text: String(d.text) }] }], turnComplete: true } });
  }

  // Bericht der App: Wie viel Ton kam an, wie viel kam wirklich aus dem Lautsprecher? (nur fürs Protokoll)
  appAudio(d) {
    const num = (v) => (Number.isFinite(Number(v)) ? Number(v) : 0), txt = (v) => String(v ?? "").replace(/[^\w+äöüÄÖÜ -]/g, "").slice(0, 60);
    this.app = { event: txt(d.event), route: txt(d.route), volume: num(d.volume), received: num(d.received), played: num(d.played), audible: num(d.audible), repairs: num(d.repairs), restarts: num(d.restarts) };
    const a = this.app; if ((this.appReports = (this.appReports || 0) + 1) > 40) return;
    log(`[TELEFON APP] ${a.event}: angekommen ${a.received} s, abgespielt ${a.played} s, hörbar ${a.audible} s · Weg ${a.route || "?"} · Lautstärke ${a.volume} %${a.repairs || a.restarts ? ` · Reparaturen ${a.repairs}, Neustarts ${a.restarts}` : ""}`);
  }

  async fromGemini(m) {
    const sc = m.serverContent;
    if (sc) {
      for (const part of sc.modelTurn?.parts || []) {
        if (!part.inlineData?.data) continue;
        const audio = Buffer.from(part.inlineData.data, "base64");
        if (this.phone.readyState === WebSocket.OPEN) this.phone.send(audio, { binary: true });
        this.bytesTo += audio.length;
        if (this.firstAudio == null) this.firstAudio = (Date.now() - this.started) / 1000;
        const now = Date.now();
        this.audioPlaysUntil = Math.max(this.audioPlaysUntil, now) + (audio.length / 48000) * 1000;
        this.lastAudioAt = now; this.lastActivity = now;
      }
      if (sc.interrupted) { this.interrupts = (this.interrupts || 0) + 1; this.sendPhone({ type: "interrupted" }); }
      for (const [key, who] of [["inputTranscription", "Du"], ["outputTranscription", settings().assistantName]]) {
        const t = sc[key]?.text;
        if (t) { this.lastActivity = Date.now(); if (who === "Du") this.idlePrompted = false; this.sendPhone({ type: "transcript", who, text: t }); }
      }
      if (sc.turnComplete) this.sendPhone({ type: "turn_complete" });
    }
    if (m.toolCall) {
      const responses = [];
      for (const fc of m.toolCall.functionCalls || []) {
        if (fc.name === tools.HANGUP.name) {
          if (!this.hangupAt) log("[TELEFON] Lege auf (Verabschiedung)");
          this.hangupAt = Date.now();
          continue; // bewusst keine Antwort – sonst verabschiedet sie sich zweimal
        }
        this.lastActivity = Date.now();
        const out = await tools.run(fc.name, fc.args || {}, this.ctx);
        this.lastActivity = Date.now();
        log(`[TELEFON WERKZEUG] ${fc.name} ${JSON.stringify(fc.args || {})} → ${JSON.stringify(out).slice(0, 300)}`);
        this.sendPhone({ type: "tool", name: fc.name, args: fc.args || {} });
        responses.push({ id: fc.id, name: fc.name, response: { result: out } });
      }
      if (responses.length) this.sendGemini({ toolResponse: { functionResponses: responses } });
    }
  }

  setupMessage() {
    const s = settings();
    let model = s.geminiLiveModel || "models/gemini-4-live";
    if (!model.startsWith("models/")) model = "models/" + model;
    const system = tools.systemPrompt(this.ctx)
      + "\n\nDu telefonierst gerade. Antworte gesprochen, kurz und natürlich, ohne Aufzählungen oder Markdown. "
      + "Wenn sich die Person verabschiedet oder nichts mehr braucht: verabschiede dich mit einem kurzen Satz und rufe danach sofort „auflegen“ auf.";
    const decls = [...tools.ALL, tools.HANGUP].map((t) => {
      const d = { name: t.name, description: t.description };
      if (Object.keys(t.properties).length) d.parameters = tools.schema(t);
      return d;
    });
    return { setup: {
      model,
      generationConfig: { responseModalities: ["AUDIO"], speechConfig: {
        voiceConfig: { prebuiltVoiceConfig: { voiceName: s.geminiVoice || "Kore" } }, languageCode: s.language === "en" ? "en-US" : "de-DE" } },
      systemInstruction: { parts: [{ text: system }] },
      tools: [{ functionDeclarations: decls }],
      inputAudioTranscription: {}, outputAudioTranscription: {},
    } };
  }

  openingPrompt() {
    const tpl = REASON[this.kind];
    if (tpl) return tpl.replace("{details}", this.details || "unbekannt");
    if (this.details) return `Anlass des Anrufs: ${this.details}. Sprich die Person kurz darauf an.`;
    return "Die Person hat angerufen oder abgenommen. Begrüße sie kurz" + (this.personName ? ` mit Namen (${this.personName})` : "") + ".";
  }
}

module.exports = { FALLBACK_ACTIONS, VoiceCall, loudness };
