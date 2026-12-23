// Home Control – © 2026 Niko.T (github.com/niko-apps) · MIT-Lizenz
// Home Control – „Mit Claude erstellen“: Automation per Sprache oder Text.
// Sprechen (Mikrofon) oder tippen → Claude baut einen Entwurf → lesbare Vorschau → Speichern / Anpassen / Nachbessern.
"use strict";

const AI = { hist: [], draft: null, busy: false, rec: null };
const AI_DAYS = ["So", "Mo", "Di", "Mi", "Do", "Fr", "Sa"];
const AI_EX = ["Jeden Abend bei Sonnenuntergang die Rollos im Wohnzimmer runter", "Werktags um 6:30 Licht in der Küche auf 40 %",
  "Videoabend: Wohnzimmer Licht 20 %, Rollos zu, Fernseher an", "Wenn niemand zu Hause ist, alle Lichter aus"];

function aiDays(d) {
  if (!d || !d.length || d.length === 7) return "täglich";
  const s = d.join(",");
  if (s === "1,2,3,4,5") return "werktags"; if (s === "0,6") return "am Wochenende";
  return d.map((x) => AI_DAYS[x]).join(", ");
}
function aiTrig(t, names) {
  if (t.type === "time") return `🕒 um ${t.at} Uhr, ${aiDays(t.days)}`;
  if (t.type === "sun") { const ev = t.event === "sunrise" ? "Sonnenaufgang" : "Sonnenuntergang"; const o = t.offset ? ` ${Math.abs(t.offset)} Min ${t.offset < 0 ? "vor" : "nach"}` : " bei"; return `🌅${o} ${ev}, ${aiDays(t.days)}`; }
  if (t.type === "state") return `📡 wenn „${names[t.entity] || t.entity}“${t.to ? " → " + t.to : " sich ändert"}`;
  return "🗣 per Knopf oder Sprache";
}
function aiAct(a, names) {
  const n = names[a.entity] || (typeof entName === "function" ? entName(a.entity) : a.entity);
  const m = { on: "an", off: "aus", toggle: "umschalten", play: "abspielen", pause: "Pause", scene: "Szene starten",
    brightness: `auf ${a.value} % Helligkeit`, position: `auf ${a.value} % öffnen`, temperature: `auf ${a.value} °C`, heat: `auf ${a.value} °C` }[a.do] || a.do;
  if (a.entity.startsWith("cover.") && a.do === "on") return `${n} öffnen`;
  if (a.entity.startsWith("cover.") && a.do === "off") return `${n} schließen`;
  return `${n} ${m}`;
}

function drawAiCard() {
  const sec = $('[data-page="automations"]'); if (!sec) return;
  let card = $("#auAi");
  if (!card) { card = h("div", { class: "card auai", id: "auAi" }); sec.insertBefore(card, sec.querySelector(".card")); }
  const getippt = $("#auAiText")?.value || ""; card.innerHTML = "";
  const ta = h("textarea", { id: "auAiText", rows: 2, placeholder: "Sag oder schreib, was passieren soll … z. B. „Jeden Morgen um 7 die Rollos im Schlafzimmer hoch“" });
  ta.value = getippt;
  ta.onkeydown = (e) => { if (e.key === "Enter" && !e.shiftKey) { e.preventDefault(); aiSend(); } };
  const mic = h("button", { class: "auai-mic" + (AI.rec ? " rec" : ""), title: "Sprechen", onclick: aiMic }, h("span", { class: "auai-wave" }), "🎤");
  card.append(
    h("div", { class: "auai-h" },
      h("div", { class: "auai-orb" }),
      h("div", { class: "grow" }, h("h2", {}, "Automation mit Claude"), h("p", { class: "muted small" }, "Einfach sagen, was passieren soll. Claude baut die Automation – du prüfst und speicherst."))),
    h("div", { class: "auai-in" }, mic, ta, h("button", { class: "auai-go", disabled: AI.busy, onclick: () => aiSend() }, AI.busy ? "…" : "Erstellen")),
    AI.hinweis || AI.rec ? h("p", { class: "muted small", role: "status" }, AI.rec ? "Ich höre zu. Nach einer kurzen Pause geht es von selbst weiter." : AI.hinweis) : "",
    AI.hist.length || AI.draft ? "" : h("div", { class: "auai-ex" }, ...AI_EX.map((x) => h("button", { class: "chipbtn", onclick: () => { ta.value = x; aiSend(); } }, x))),
    h("div", { id: "auAiOut" }));
  if (!(D?.keyStatus || {}).anthropicKey && !(D?.settings || {}).useHaAi) card.append(h("p", { class: "muted small" }, "Tipp: Unter Einstellungen → KI „Claude von Home Assistant mitbenutzen“ anhaken oder den Claude-Schlüssel eintragen. Sonst nutzt Home Control Gemini."));
  aiDrawOut();
}

function aiDrawOut() {
  const out = $("#auAiOut"); if (!out) return; out.innerHTML = "";
  for (const m of AI.hist) out.append(h("div", { class: "auai-msg " + m.role }, m.text));
  if (AI.busy) out.append(h("div", { class: "auai-msg assistant think" }, h("span", { class: "dots" }, h("i"), h("i"), h("i")), " Claude denkt nach …"));
  const d = AI.draft; if (!d || AI.busy) return;
  const it = d.item;
  const prev = h("div", { class: "auai-prev" + (d.ok ? "" : " unsure") },
    h("div", { class: "auai-prev-h" }, h("b", {}, it.name), it.room ? h("span", { class: "badge" }, it.room) : null, h("span", { class: "muted small grow", style: "text-align:right" }, d.engine === "ha" ? "Claude (über Home Assistant)" : d.engine === "claude" ? "Claude" : "Gemini")),
    h("div", { class: "auai-cols" },
      h("div", {}, h("div", { class: "aulabel" }, "Wann"), ...(it.triggers.length ? it.triggers : [{ type: "manual" }]).map((t) => h("div", { class: "auai-li" }, aiTrig(t, d.names)))),
      h("div", {}, h("div", { class: "aulabel" }, "Nur wenn"), h("div", { class: "auai-li" }, { any: "immer", home: "🏠 jemand zu Hause", away: "🚪 niemand zu Hause" }[it.conditions.presence]),
        it.conditions.from ? h("div", { class: "auai-li" }, `zwischen ${it.conditions.from} und ${it.conditions.to}`) : null),
      h("div", {}, h("div", { class: "aulabel" }, "Was passiert"), ...(it.actions.length ? it.actions.map((a) => h("div", { class: "auai-li" }, "• " + aiAct(a, d.names))) : [h("div", { class: "auai-li muted" }, "noch nichts")]))),
    it.phrases.length ? h("p", { class: "muted small" }, "Sprachbefehl: " + it.phrases.map((p) => `„${p}“`).join(" · ")) : null,
    h("div", { class: "auai-btns" },
      h("button", { disabled: !it.actions.length, onclick: aiSave }, "✓ Speichern"),
      h("button", { class: "sec", onclick: () => auEdit(it, it.room) }, "✏️ Im Editor anpassen"),
      h("button", { class: "sec", onclick: () => { AI.hist = []; AI.draft = null; drawAiCard(); } }, "Neu anfangen")),
    h("p", { class: "muted small" }, "Nicht ganz richtig? Sag einfach, was anders sein soll – z. B. „nur werktags“ oder „20 Minuten früher“."));
  out.append(prev);
}

async function aiSend(audio) {
  const ta = $("#auAiText"); const text = (ta?.value || "").trim();
  if (!text && !audio) return ta?.focus();
  AI.busy = true; AI.hinweis = ""; if (ta) ta.value = "";
  if (text) AI.hist.push({ role: "user", text });
  drawAiCard();
  try {
    const body = { action: "ai", text, history: AI.hist.slice(0, text ? -1 : undefined).map((m) => ({ role: m.role, text: m.json ? m.text + "\nEntwurf: " + m.json : m.text })) };
    if (audio) Object.assign(body, audio);
    const r = await post("api/admin/automations", body);
    if (!text && r.heard) AI.hist.push({ role: "user", text: r.heard });
    AI.draft = r;
    AI.hist.push({ role: "assistant", text: r.reply || (r.ok ? "Hier ist der Entwurf." : "Ich brauche noch eine Angabe."), json: JSON.stringify(r.item) });
  } catch (e) { AI.hist.push({ role: "assistant", text: "⚠️ " + e.message }); }
  AI.busy = false; drawAiCard();
  setTimeout(() => $("#auAiText")?.focus(), 50);
}

async function aiSave() {
  try { await post("api/admin/automations", { action: "save", item: AI.draft.item }); }
  catch (e) { return alert(e.message); }
  AI.hist = []; AI.draft = null; drawAiCard();
  const c = $("#auAi"); c.classList.add("saved"); setTimeout(() => c.classList.remove("saved"), 1600);
  renderAutomations();
}

// Mikrofon: erst die Spracherkennung des Browsers, sonst Aufnahme → Server (Gemini schreibt mit)
async function aiMic() {
  if (AI.rec) { AI.rec.stop(); return; }
  AI.hinweis = ""; if (!mikroDa()) return mikroHilfe($("#auAiText"));
  // Firefox kennt die Spracherkennung dem Namen nach, meldet sich nach dem Start aber nie. Dort nimmt Home Control gleich selbst auf.
  const SR = !/Firefox\//.test(navigator.userAgent) && (window.SpeechRecognition || window.webkitSpeechRecognition);
  if (SR && !AI.ohneSR) {
    const r = new SR(); r.lang = "de-DE"; r.interimResults = true; r.continuous = false;
    AI.rec = r; drawAiCard();
    let final = "", fehler = "";
    r.onresult = (e) => { let t = ""; for (const x of e.results) t += x[0].transcript; final = t; const ta = $("#auAiText"); if (ta) ta.value = t; };
    let stumm; const wache = () => { stumm = setTimeout(async () => {   // meldet sich gar nicht: selbst aufnehmen. Solange der Browser noch nach der Erlaubnis fragt, warten.
      const p = await navigator.permissions?.query({ name: "microphone" }).catch(() => null); if (!stumm) return; if (p?.state === "prompt") return wache();
      r.onend = r.onerror = r.onresult = null; try { r.abort(); } catch { /* läuft gar nicht */ } AI.rec = null; AI.ohneSR = true; aiMic();
    }, 3000); }, da = () => { clearTimeout(stumm); stumm = 0; };
    r.onstart = r.onaudiostart = da;
    r.onerror = (e) => { da(); fehler = e.error || "unbekannt"; };
    r.onend = () => {
      da(); AI.rec = null; if (!final.trim()) AI.hinweis = fehler === "audio-capture" ? "Kein Mikrofon gefunden." : fehler === "aborted" ? "" : "Ich habe nichts gehört. Versuche es noch einmal.";
      drawAiCard(); const ta = $("#auAiText"); if (ta && final) ta.value = final; if (final.trim()) return aiSend();
      if (fehler === "not-allowed") { AI.hinweis = ""; drawAiCard(); mikroHilfe($("#auAiText"), true); }
      else if (fehler && !/^(no-speech|audio-capture|aborted)$/.test(fehler)) { AI.ohneSR = true; aiMic(); }   // die Erkennung des Browsers fehlt oder streikt: selbst aufnehmen
    };
    try { wache(); r.start(); return; } catch { da(); AI.rec = null; }
  }
  let stream;
  try { stream = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: true, noiseSuppression: true } }); }
  catch (e) { if (e.name !== "NotFoundError") return mikroHilfe($("#auAiText"), true); AI.hinweis = "Kein Mikrofon gefunden."; return drawAiCard(); }
  const mr = aufnahme(stream), parts = [];
  mr.ondataavailable = (e) => parts.push(e.data);
  mr.onstop = async () => {
    stream.getTracks().forEach((t) => t.stop()); AI.rec = null;
    const blob = new Blob(parts, { type: mr.mimeType || parts[0]?.type || "audio/webm" }); if (blob.size < 1500) { AI.hinweis = "Ich habe nichts gehört. Versuche es noch einmal."; return drawAiCard(); }
    const b64 = await new Promise((ok) => { const fr = new FileReader(); fr.onload = () => ok(String(fr.result).split(",")[1]); fr.readAsDataURL(blob); });
    aiSend({ audio: b64, type: blob.type });
  };
  AI.rec = { stop: () => mr.stop() }; mr.start(); drawAiCard();
  bisStille(stream, () => mr.state === "recording", () => mr.stop());
}

window.auAiFocus = () => { drawAiCard(); $("#auAiText")?.focus(); $("#auAi")?.scrollIntoView({ behavior: "smooth", block: "start" }); };
const _renderAutomations = renderAutomations;
// eslint-disable-next-line no-global-assign
renderAutomations = async function () { drawAiCard(); return _renderAutomations(); };
