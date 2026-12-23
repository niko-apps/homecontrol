// Home Control – © 2026 Niko.T (github.com/niko-apps) · MIT-Lizenz
// Wand-Tablet: derselbe Startbildschirm wie im Web (start.js), aber mit den Rechten der Person dieses Tablets.
// Brücke zur App: window.HCTablet.listen() / .stopListening() / .activity()   ← App ruft:  hcVoice({state, heard, reply}),
// hcSleep(true|false), hcConfig() (neu laden), hcHint(text). Ohne App (im Browser zum Ausprobieren) geht alles außer Sprache.
"use strict";
(() => {
  const Q = new URLSearchParams(location.hash.slice(1)), TOKEN = Q.get("token") || "", DEV = Q.get("id") || "";
  const $ = (s) => document.querySelector(s), $$ = (s) => [...document.querySelectorAll(s)], bridge = window.HCTablet || null;
  async function api(path, body) {
    const r = await fetch(path, { method: body ? "POST" : "GET", headers: { "x-homecontrol-token": TOKEN, "x-homecontrol-phone": DEV, ...(body ? { "content-type": "application/json" } : {}) }, body: body ? JSON.stringify(body) : undefined });
    const j = await r.json().catch(() => ({})); if (!r.ok) throw new Error(j.detail || j.error || "Fehler " + r.status); return j;
  }
  const mit = (u) => u + (u.includes("?") ? "&" : "?") + "token=" + encodeURIComponent(TOKEN) + "&phone=" + encodeURIComponent(DEV);
  const cam = (id) => mit("camera/" + encodeURIComponent(id) + "?t=" + Math.floor(Date.now() / 1000));
  let H = null, CFG = null, WX = null, KAL = null, letzte = Date.now();
  const touch = () => { letzte = Date.now(); bridge?.activity?.(); };

  // ---------- Seiten ----------
  function seite(n) {
    window.HCOrdnen?.stopp();
    for (const s of ["start", "kameras", "wetter", "kalender"]) $("#" + s).hidden = s !== n; $$("#tabs [data-seite]").forEach((b) => b.classList.toggle("on", b.dataset.seite === n)); scrollTo(0, 0);
    if (n === "kameras") HCHome.kameras($("#kamseite"), { list: (H?.S.d?.devices || []).filter((d) => d.kind === "camera"), cam, admin: false, cams: H?.S.d?.cams, anzeige: H?.S.d?.anzeige, sichern: async (b) => { await api("view", b); H.S.d = await api("home"); return H.S.d.cams; } });
    if (n === "wetter") (WX ||= wxPage($("#wxseite"), { load: () => api("wx"), post: null })).show();
    if (n === "kalender") (KAL ||= HCKal.seite($("#kalseite"), { get: api, post: api, admin: false, neu: () => H?.kalNeu() })).zeig();
  }
  $$("#tabs [data-ic]").forEach((i) => (i.innerHTML = HCHome.ic(i.dataset.ic)));
  $$("#tabs [data-seite]").forEach((b) => (b.onclick = () => { if (b.dataset.seite === "start" && !$("#start").hidden) H?.geh(CFG?.room || ""); seite(b.dataset.seite); }));

  // „Mehr“: die Seiten noch einmal groß, die App-Einstellungen und Abmelden. Am Handy immer da, auf Tablets mit eingeschaltetem Abmelden (body.mitraus)
  function mehr(auf) {
    const b = $("#mehr"), I = HCHome.ic; $("[data-mehr]").classList.toggle("offen", auf); b.hidden = !auf; if (!auf) return;
    b.innerHTML = `<div class="blatt g" role="dialog" aria-label="Mehr"><div class="licht"></div><div class="bkopf"><img src="logo.svg" alt=""><div><b data-noi18n>Home Control</b></div><button class="auf zu" aria-label="Schließen">${I("x")}</button></div><div class="kacheln">${[["wetter", "Wetter", "sun"], ["kalender", "Kalender", "kalender"], ["kameras", "Kameras", "camera"]].filter(([s]) => !$(`[data-seite="${s}"]`).hidden).map(([s, t, i]) => `<button data-geh="${s}">${I(i)}<span>${t}</span></button>`).join("")}${window.HCApp ? `<button data-app>${I("phone")}<span>Diese App</span></button>` : ""}${HCKonto.kachel()}</div><p class="vonwem" data-noi18n>by Niko.T · <a href="https://github.com/niko-apps" target="_blank" rel="noopener">@niko-apps</a></p></div>`;
    b.onclick = (e) => { const x = e.target.closest("button"); if (e.target !== b && !x) return; mehr(false); if (x?.dataset.geh) seite(x.dataset.geh); else if (x && "app" in x.dataset) HCApp.settings(); else if (x && "raus" in x.dataset) HCKonto.fenster(); };
  }
  $("[data-mehr]").onclick = () => mehr($("#mehr").hidden); addEventListener("keydown", (e) => { if (e.key === "Escape" && !$("#mehr").hidden) mehr(false); });

  let flashT; const flash = (m, ms = 4500) => { const e = $("#err"); e.textContent = m; e.hidden = false; clearTimeout(flashT); if (ms) flashT = setTimeout(() => (e.hidden = true), ms); };
  let aus = 0;
  function start() {
    H = HCHome.mount({
      root: $("#start"), admin: false, room: CFG?.room || "", get: api, post: api, art: mit, cam, fehler: flash,
      onWeather: () => seite("wetter"), onCalendar: (x) => { seite("kalender"); KAL?.geh(x); }, kalDa: (da) => { $('[data-seite="kalender"]').hidden = !da; }, onCameras: () => seite("kameras"),
      offline: () => { if (++aus > 1) flash("Keine Verbindung – ich versuche es weiter …", 0); }, ok: () => { if (aus > 1) $("#err").hidden = true; aus = 0; const d = H?.S.d; if (!d) return; $('[data-seite="kameras"]').hidden = !d.devices.some((x) => x.kind === "camera");},
    });
  }
  async function config() {
    try {
      const alt = CFG; CFG = await api("tablet/config"); bridge?.setConfig?.(JSON.stringify(CFG));
      if (alt && H && alt.room !== CFG.room) H.geh(CFG.room || ""); if (alt && alt.personId !== CFG.personId) { H?.laden(); H?.musikLaden(); }
      hinweis();
    } catch (e) { if (/nicht als Tablet/.test(e.message)) flash("Noch nicht eingerichtet – in Home Control unter Einstellungen → Wand-Tablets", 0); }
  }
  let HINT = "";
  function hinweis() { const b = $("#hinweis"), t = CFG?.blocked ? "Gesperrt" : HINT ? "Aktivierungswort aus – antippen" : ""; b.hidden = !t; b.textContent = t; b.classList.toggle("rot", !!CFG?.blocked); b.onclick = () => !CFG?.blocked && flash(HINT, 9000); }

  // ---------- Sprache (die App hört zu, wir zeigen es an) ----------
  window.hcVoice = (v) => {
    const box = $("#voice"); box.hidden = v.state === "idle"; box.dataset.state = v.state; $("#mic").classList.toggle("rec", v.state !== "idle");
    if (v.heard != null) $("#heard").textContent = v.heard ? "„" + v.heard + "“" : ""; if (v.reply != null) $("#reply").textContent = v.reply;
    if (v.state === "listening" && !v.heard) { $("#heard").textContent = "Ich höre …"; $("#reply").textContent = ""; } if (v.state === "done") setTimeout(() => H?.laden(), 600);
  };
  window.hcSleep = (on) => { $("#sleep").hidden = !on; };
  window.hcHint = (t) => { HINT = t || ""; hinweis(); };   // leer = Hinweis weg (Sprachpaket da)
  window.hcConfig = () => config().then(() => H?.laden());
  $("#mic").onclick = () => { touch(); if (!bridge) return flash("Sprechen geht nur in der App „Home Control Tablet“."); $("#mic").classList.contains("rec") ? bridge.stopListening() : bridge.listen(); };
  $("#voiceClose").onclick = () => { bridge?.stopListening?.(); window.hcVoice({ state: "idle" }); };
  $("#sleep").onclick = touch; document.addEventListener("pointerdown", touch, true); addEventListener("contextmenu", (e) => e.preventDefault());

  const konto = () => HCKonto.start({ get: api, post: api, weg: () => location.reload(), wieder: () => { H?.laden(); H?.musikLaden(); } });
  if (window.HCApp) { start(); konto(); setInterval(() => { if (!document.hidden && !$("#wetter").hidden) WX?.show(); }, 60000); return; }   // iPhone-App: kein Wand-Tablet, keine Rückkehr zum Raum
  config().then(start).then(konto); setInterval(() => config().then(() => HCKonto.laden()), 30000);   // alle 30 s: Einstellungen aus Home Control (auch „Einstellungen am Tablet öffnen“)
  // Nach 3 Minuten Ruhe zurück auf den Raum des Tablets, damit an der Wand immer das Richtige steht
  setInterval(() => { if (Date.now() - letzte < 180000 || !H) return; if ($("#start").hidden) seite("start"); if (H.raum() !== (CFG?.room || "")) H.geh(CFG?.room || ""); }, 20000);
  setInterval(() => { if (!document.hidden && !$("#wetter").hidden) WX?.show(); }, 60000);
})();
