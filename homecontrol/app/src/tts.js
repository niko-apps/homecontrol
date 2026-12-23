// Home Control – © 2026 Niko.T (github.com/niko-apps) · MIT-Lizenz
// Durchsagen über Lautsprecher im Haus: Stimme von Gemini (gleiche Stimme wie am Telefon),
// sonst die Sprachausgabe von Home Assistant (tts.speak).
"use strict";
const fs = require("fs");
const path = require("path");
const { settings, log, dataPath, randomId, IS_ADDON } = require("./core");
const ha = require("./ha");
const house = require("./house");

const DIR = dataPath("tts");
fs.mkdirSync(DIR, { recursive: true });

function wav(pcm, rate = 24000) {
  const h = Buffer.alloc(44);
  h.write("RIFF", 0); h.writeUInt32LE(36 + pcm.length, 4); h.write("WAVE", 8); h.write("fmt ", 12);
  h.writeUInt32LE(16, 16); h.writeUInt16LE(1, 20); h.writeUInt16LE(1, 22); h.writeUInt32LE(rate, 24);
  h.writeUInt32LE(rate * 2, 28); h.writeUInt16LE(2, 32); h.writeUInt16LE(16, 34); h.write("data", 36); h.writeUInt32LE(pcm.length, 40);
  return Buffer.concat([h, pcm]);
}

// Google liefert je nach Stimm-Modell reinen Ton (PCM) oder eine fertige WAV-Datei. In der WAV-Datei hängen hinter dem Ton
// noch Zusatzdaten (Herkunfts-Nachweis). Als Ton abgespielt, knirscht das am Ende → hier nur den echten Ton herausholen.
function pcmOf(buf, rate = 24000) {
  const tag = (p) => buf.toString("latin1", p, p + 4);
  if (buf.length < 12 || tag(0) !== "RIFF" || tag(8) !== "WAVE") return { pcm: buf.subarray(0, buf.length - (buf.length % 2)), rate };
  for (let p = 12; p + 8 <= buf.length;) {
    const id = tag(p), len = buf.readUInt32LE(p + 4), from = p + 8;
    if (id === "fmt ") rate = buf.readUInt32LE(from + 4);
    if (id === "data") { const end = Math.min(from + len, buf.length); return { pcm: buf.subarray(from, end - ((end - from) % 2)), rate }; }
    p = from + len + (len % 2);
  }
  throw new Error("Gemini lieferte eine Tondatei ohne Ton");
}
// Die letzten 12 ms sanft ausblenden: Endet der Ton mitten in einer Schwingung, knackt es sonst.
function fadeEnd(pcm, rate) {
  const out = Buffer.from(pcm), n = out.length / 2, f = Math.min(n, Math.round(rate * 0.012));
  for (let i = 0; i < f; i++) { const at = (n - 1 - i) * 2; out.writeInt16LE(Math.round(out.readInt16LE(at) * (i / f)), at); }
  return out;
}

async function geminiSpeech(text, voice) {
  const s = settings();
  const { geminiUrl, post } = require("./ai");
  const r = await post(geminiUrl(s.ttsModel, "generateContent"), { "x-goog-api-key": s.geminiKey }, {
    contents: [{ role: "user", parts: [{ text }] }],
    generationConfig: { responseModalities: ["AUDIO"], speechConfig: { voiceConfig: { prebuiltVoiceConfig: { voiceName: voice || s.ttsVoice } } } },
  }, 45000);
  const part = (r.candidates?.[0]?.content?.parts || []).find((p) => p.inlineData);
  if (!part) throw new Error("Gemini lieferte keinen Ton");
  const rate = Number(/rate=(\d+)/.exec(part.inlineData.mimeType || "")?.[1] || 24000);
  const t = pcmOf(Buffer.from(part.inlineData.data, "base64"), rate);
  return wav(fadeEnd(t.pcm, t.rate), t.rate);
}

let hostUrl = "";
async function baseUrl() {
  const s = settings();
  const own = String(s.publicUrl || "").trim().replace(/\/+$/, "");
  if (own) return /^https?:\/\//i.test(own) ? own : "http://" + own;   // ohne http:// davor kann kein Lautsprecher die Datei laden
  if (hostUrl) return hostUrl;
  if (IS_ADDON) {
    try {
      const r = await fetch("http://supervisor/network/info", { headers: { authorization: "Bearer " + process.env.SUPERVISOR_TOKEN } });
      const j = await r.json();
      const iface = (j.data?.interfaces || []).find((i) => i.primary) || j.data?.interfaces?.[0];
      const ip = String(iface?.ipv4?.address?.[0] || "").split("/")[0];
      if (ip) hostUrl = `http://${ip}:${s.port}`;
    } catch {}
  }
  return hostUrl;
}
function rememberHost(h) { if (!hostUrl && h && /^\d+\.\d+\.\d+\.\d+(:\d+)?$/.test(h)) hostUrl = "http://" + h; }

function cleanup() {
  const now = Date.now();
  for (const f of fs.readdirSync(DIR)) {
    const p = path.join(DIR, f);
    try { if (now - fs.statSync(p).mtimeMs > 3600_000) fs.unlinkSync(p); } catch {}
  }
}

async function announce(text, player, personId = null) {
  text = String(text || "").trim().slice(0, 600);
  if (!text) return { error: "Kein Text" };
  const s = settings();
  const target = player || s.ttsPlayer;
  if (!target) return { error: "Kein Lautsprecher eingestellt (Einstellungen → Durchsagen)" };
  if (player && !house.canSee(personId, player)) return { error: "Lautsprecher nicht freigegeben: " + player };
  cleanup();
  if (s.geminiKey) {
    try {
      const base = await baseUrl();
      if (!base) throw new Error("Adresse des Servers unbekannt (Einstellungen → Öffentliche Adresse)");
      const name = randomId(12) + ".wav";
      fs.writeFileSync(path.join(DIR, name), await geminiSpeech(text));
      await ha.callService("media_player", "play_media", {
        entity_id: target, media_content_id: `${base}/tts/${name}`, media_content_type: "music", announce: true,
      });
      log(`[DURCHSAGE] ${target}: ${text}`);
      return { ok: true, via: "gemini" };
    } catch (e) { log("[DURCHSAGE] Gemini-Stimme ging nicht: " + e.message + " – nehme Home Assistant"); }
  }
  const all = await ha.states();
  const engine = s.ttsEngine || all.find((x) => x.entity_id.startsWith("tts."))?.entity_id;
  if (!engine) return { error: "Keine Sprachausgabe gefunden" };
  await ha.callService("tts", "speak", { entity_id: engine, media_player_entity_id: target, message: text, language: s.language });
  log(`[DURCHSAGE] ${target} (${engine}): ${text}`);
  return { ok: true, via: engine };
}

function file(name) {
  const p = path.join(DIR, path.basename(String(name)));
  return /^[a-f0-9]{12}\.wav$/.test(path.basename(p)) && fs.existsSync(p) ? p : null;
}

module.exports = { announce, file, rememberHost, baseUrl, speech: geminiSpeech, wav, pcmOf, fadeEnd };
