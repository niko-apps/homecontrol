// Home Control – © 2026 Niko.T (github.com/niko-apps) · MIT-Lizenz
// Home Control – Einstellungsseite (läuft in der Home-Assistant-Seitenleiste oder direkt im Browser).
"use strict";
const $ = (s, el = document) => el.querySelector(s);
const $$ = (s, el = document) => [...el.querySelectorAll(s)];
const h = (tag, attrs = {}, ...kids) => {
  const e = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs)) {
    if (k === "class") e.className = v; else if (k.startsWith("on")) e[k] = v;
    else if (k === "checked" || k === "disabled" || k === "selected" || k === "value") e[k] = v;
    else if (v !== null && v !== undefined && v !== false) e.setAttribute(k, v);
  }
  for (const k of kids.flat()) if (k !== null && k !== undefined && k !== false) e.append(k.nodeType ? k : document.createTextNode(String(k)));
  return e;
};
const VOICES = ["Kore", "Puck", "Charon", "Fenrir", "Aoede", "Leda", "Orus", "Zephyr", "Sulafat", "Achird", "Gacrux", "Vindemiatrix"];

let token = sessionStorage.getItem("hc_token") || "";
// Kennung dieses Browsers: nur damit jedes Gerät seine eigene Anzeige behält (Startkarten, Kameras). Keine Anmeldung.
const GERAET_ID = (() => { let g = ""; try { g = localStorage.getItem("hc_geraet") || ""; if (!/^[a-z0-9]{8,32}$/.test(g)) { g = [...crypto.getRandomValues(new Uint8Array(8))].map((b) => b.toString(16).padStart(2, "0")).join(""); localStorage.setItem("hc_geraet", g); } } catch {} return g; })();
let D = null;          // Übersicht vom Server
let ENT = null;        // alle Geräte aus Home Assistant (Haus-Karte)

async function api(path, opts = {}) {
  const headers = { "content-type": "application/json" };
  if (token) headers["x-homecontrol-token"] = token;
  headers["x-homecontrol-geraet"] = GERAET_ID;
  const r = await fetch(path, { ...opts, headers: { ...headers, ...(opts.headers || {}) } });
  if (r.status === 401) throw Object.assign(new Error("401"), { status: 401 });
  const j = await r.json().catch(() => ({}));
  if (!r.ok) throw new Error(j.detail || j.error || r.status);
  return j;
}
const post = (path, body) => api(path, { method: "POST", body: JSON.stringify(body) });
// „✓ Gespeichert“ erscheint direkt rechts neben dem Feld, das gerade geändert wurde.
let lastEdited = null;
for (const ev of ["change", "click"]) document.addEventListener(ev, (e) => {
  const el = e.target.closest?.("input, select, textarea, button");
  if (el && !el.closest("nav")) lastEdited = { el, at: Date.now() };
}, true);
function flash() {
  const src = lastEdited && Date.now() - lastEdited.at < 8000 && lastEdited.el.isConnected ? lastEdited.el : null;
  if (!src) { const s = $("#saved"); s.classList.add("on"); clearTimeout(flash.t); flash.t = setTimeout(() => s.classList.remove("on"), 1800); return; }
  document.querySelectorAll(".savedInline").forEach((x) => x.remove());
  const tag = h("span", { class: "savedInline" }, "✓ Gespeichert");
  // Direkt neben dem geänderten Feld (davor, damit es auch auf schmalen Bildschirmen sichtbar bleibt).
  src.insertAdjacentElement("beforebegin", tag);
  requestAnimationFrame(() => tag.classList.add("on"));
  setTimeout(() => { tag.classList.remove("on"); setTimeout(() => tag.remove(), 300); }, 1800);
}
// Alles speichert sofort (kein Speicher-Knopf nötig). Danach den Stand frisch vom Server holen,
// damit beim Zurückwechseln auf einen Reiter die gespeicherten Werte angezeigt werden.
async function save(path, body) {
  try {
    const r = await post(path, body); flash();
    api("api/admin/overview").then((d) => { D = d; }).catch(() => {});
    return r;
  } catch (e) { alert("Fehler: " + e.message); throw e; }
}

// ---------- Navigation ----------
// „Geräte“ fasst Licht, Klima und die Geräte-Auswahl zusammen (Leiste oben auf der Seite)
const DEV_TABS = [["lights", "💡", "Licht"], ["climate", "❄️", "Klima"], ["map", "📋", "Alle Geräte & Auswahl"]];
function devSubbar(name) {
  $("#devSub")?.remove();
  if (!DEV_TABS.some(([t]) => t === name)) return;
  const bar = h("div", { id: "devSub", class: "subtabs" }, ...DEV_TABS.map(([t, i, l]) => h("button", { class: t === name ? "on" : "", onclick: () => { localStorage.setItem("hc_devtab", t); showTab(t); } }, i + " " + l)));
  $(`section[data-page="${name}"]`).prepend(bar);
}
// Seiten: jede hat einen Titel; TAB merkt sich die offene Seite (nicht jede hat einen Knopf in der Leiste)
let TAB = "overview", VORHER = "overview";   // VORHER = Seite davor (für den Zurück-Knopf im 3D-Haus)
const TITEL = { looks: "Räume und Bilder", house3d: "3D-Haus", editor: "Räume bauen", lights: "Geräte", climate: "Geräte", map: "Geräte", automations: "Automationen", music: "Musik", people: "Personen", guard: "Home Guard", calls: "Anrufe", tasks: "Aufgaben und Gedächtnis", settings: "Einstellungen", seiten: "Öffentliche Seiten", log: "Protokoll", plan: "Hausplan", weather: "Wetter", calendar: "Kalender" };
function showTab(name) {
  if (name === "dev") name = localStorage.getItem("hc_devtab") || "lights";
  if (!$(`section[data-page="${name}"]`) || (HCHaus.aus() && (name === "house3d" || name === "editor")) || (name === "seiten" && !HCSeiten.an())) name = "overview";
  if (name !== TAB) { window.HCOrdnen?.stopp(); scrollTo(0, 0); VORHER = TAB; }
  TAB = name; menueBlatt();
  HCMenue.an(name);
  $$("main section[data-page]").forEach((s) => (s.hidden = s.dataset.page !== name));
  const t = $("#ptitel"); t.hidden = !TITEL[name]; t.textContent = TITEL[name] || "";
  devSubbar(name); hintergrund();
  location.hash = name;
  if (name === "map" || name === "guard" || name === "calls" || name === "people") loadEntities().catch(() => {}).then(() => renderTab(name));
  else renderTab(name);
  if (name === "log") loadLog();
}
HCMenue.bau();
$("#h3dBack").onclick = () => showTab(VORHER === "house3d" ? "overview" : VORHER);
$("#tabs [data-blatt=mehr]").onclick = () => menueBlatt("mehr");
$$("#tabs [data-ic]").forEach((i) => (i.innerHTML = HCHome.ic(i.dataset.ic)));

async function load() {
  try {
    D = await api("api/admin/overview"); HCMenue.setze(D.menue);
    $("#login").hidden = true; $("#tabs").hidden = false; $("#app").hidden = false; document.body.classList.add("drin"); hintergrund();
    HCKonto.start({ get: api, post, weg: () => { token = ""; sessionStorage.removeItem("hc_token"); location.reload(); } });
    renderAll();
  } catch (e) {
    if (e.status === 401) { $("#login").hidden = false; $("#tabs").hidden = true; $("#app").hidden = true; document.body.classList.remove("drin"); $("#loginerr").textContent = token ? "Falsches Passwort." : ""; }
    else { $("#sub").textContent = "Server nicht erreichbar: " + e.message; }
  }
}
$("#signin").onclick = () => { token = $("#pw").value.trim(); sessionStorage.setItem("hc_token", token); load(); };
$("#pw").onkeydown = (e) => { if (e.key === "Enter") $("#signin").click(); };

async function loadEntities(force = false) {
  if (ENT && !force) return;
  try { ENT = await api("api/admin/entities"); } catch (e) { ENT = null; return; }
  const dl = $("#areas"); dl.innerHTML = ""; for (const a of ENT.areas) dl.append(h("option", { value: a }));
}
const entName = (id) => ENT?.entities.find((e) => e.id === id)?.name || id;
const entOf = (prefix) => (ENT?.entities || []).filter((e) => e.id.startsWith(prefix));
function options(sel, list, value, empty = "– keine –") {
  sel.innerHTML = "";
  if (empty !== null) sel.append(h("option", { value: "" }, empty));
  for (const [v, label] of list) sel.append(h("option", { value: v, selected: v === value }, label));
  if (value && !list.some(([v]) => v === value)) sel.append(h("option", { value, selected: true }, value));
}

function renderAll() { HCHaus.zeige(); renderTab(TAB); }
function renderTab(name) {
  if (!D) return;
  ({ seiten: () => HCSeiten.zeig(), overview: () => renderOverview(), cameras: () => renderCameras(), looks: () => renderLooks(), weather: () => renderWxPage(), calendar: () => renderCalendar(), map: renderMap, plan: renderPlan, editor: renderEditor, house3d: render3d, lights: renderLights, climate: renderClimate, people: renderPeople, automations: () => renderAutomations(), music: () => renderMusicPage(), calls: renderCalls, guard: () => { renderGuard(); renderAccess(); }, tasks: renderTasks, settings: () => { renderTheme(); renderSettings(); renderWallTabs(); }, log: () => {} })[name]?.();
}

// ---------- Übersicht ----------
// Warnung oben in der Übersicht, wenn der Schlüssel der gewählten KI abgelehnt wird (sonst scheitern Chat und Anrufe still).
function keyWarning() {
  const name = { gemini: "geminiKey", claude: "anthropicKey", openai: "openaiKey" }[D.aiProvider];
  const ks = name && (D.keyStatus || {})[name];
  const voice = (D.keyStatus || {}).geminiKey;
  const bad = [];
  if (ks && ks.ok === false) bad.push(`Der ${{ geminiKey: "Gemini", anthropicKey: "Claude", openaiKey: "OpenAI" }[name]}-Schlüssel wird abgelehnt: ${ks.error.replace(/\.$/, "")}. Chat und Fragen funktionieren so nicht.`);
  if (name !== "geminiKey" && voice && voice.ok === false) bad.push(`Der Gemini-Schlüssel wird abgelehnt: ${voice.error.replace(/\.$/, "")}. Anrufe brauchen Gemini – ohne gültigen Schlüssel bleibt es beim Abheben still.`);
  else if (name === "geminiKey" && ks && ks.ok === false) bad[0] += " Auch Anrufe bleiben beim Abheben still.";
  if (D.settings && !D.settings.geminiKeySet) bad.push("Es ist kein Gemini-Schlüssel eingetragen. Anrufe brauchen Gemini.");
  let box = $("#ovKeyWarn");
  if (!bad.length) { if (box) box.remove(); return; }
  if (!box) { box = h("div", { id: "ovKeyWarn", class: "card keywarn" }); $("#start").before(box); }
  box.innerHTML = "";
  box.append(h("b", {}, "⚠️ KI-Schlüssel prüfen"), ...bad.map((t) => h("p", {}, t)),
    h("button", { class: "sec", onclick: () => showTab("settings") }, "Zu den Einstellungen"));
}

// ---------- Klima: jede Klimaanlage als Kachel (an/aus, Betriebsart, Temperatur ±) ----------
const MODE_ICON = { cool: "❄️", heat: "🔥", auto: "🔄", heat_cool: "🔄", dry: "💧", fan_only: "🌀", off: "⏻" };
let climTimer = null;
async function renderClimate() {
  clearTimeout(climTimer);
  const list = $("#climList");
  let r;
  try { r = await api("api/admin/climate"); } catch (e) { list.textContent = "Fehler: " + e.message; return; }
  const devs = r.devices.sort((a, b) => (a.area || a.name).localeCompare(b.area || b.name, "de"));
  const on = devs.filter((d) => d.on).length;
  $("#climHint").textContent = devs.length
    ? `${devs.length} Klimaanlagen · ${on} an. Antippen = an/aus, ± = Temperatur, darunter die Betriebsart.`
    : "Noch keine Klimaanlage in Home Assistant. Sobald du die Daikin-Anlagen einbindest (Integration „Daikin AC“), erscheinen sie hier automatisch – jede mit Raum, Temperatur und Betriebsart.";
  list.innerHTML = "";
  if (devs.length) {
    const temps = devs.map((d) => d.room).filter((v) => v != null);
    const avg = temps.length ? (temps.reduce((a, b) => a + b, 0) / temps.length).toFixed(1).replace(".", ",") : null;
    list.append(h("div", { class: "climhero" },
      h("div", {}, h("div", { class: "big" }, avg ? avg + "°" : "–"), h("div", { class: "muted" }, "im Haus (Durchschnitt)")),
      h("div", {}, h("div", { class: "big" }, `${on}/${devs.length}`), h("div", { class: "muted" }, "Geräte an")),
      h("span", { class: "grow" }),
      on ? h("button", { class: "sec", onclick: async () => { for (const d of devs.filter((x) => x.on)) await post("api/admin/climate", { entity_id: d.id, action: "power", value: false }).catch(() => {}); setTimeout(renderClimate, 900); } }, "⏻ Alle aus") : null));
  }
  const byRoom = new Map();
  for (const d of devs) { const k = d.area || "Ohne Raum"; if (!byRoom.has(k)) byRoom.set(k, []); byRoom.get(k).push(d); }
  const grid = h("div", { class: "tiles climtiles" });
  list.append(grid);
  const send = async (d, action, value) => {
    try { await post("api/admin/climate", { entity_id: d.id, action, value }); } catch (e) { return alert(e.message); }
    setTimeout(renderClimate, 900);
  };
  for (const d of devs) {
    const fmtT = (v) => (v == null ? "–" : String(v).replace(".", ","));
    grid.append(h("div", { class: "tile clim" + (d.on ? " on" : "") + (d.available ? "" : " off") },
      h("div", { class: "chead" }, (() => { const a = devArt("climate", { on: d.on, mode: d.mode, image: d.image }); devPhotoPicker(a, d.id, !!d.image, () => renderClimate()); return a; })(),
        h("div", { class: "grow" }, h("b", {}, d.area || d.name), d.area && byRoom.get(d.area).length > 1 ? h("small", { class: "muted" }, " " + d.name) : null, h("span", {}, d.available ? [h("span", {}, d.modeText), d.room != null ? h("span", {}, ` · Raum ${fmtT(d.room)}°`) : null] : "nicht erreichbar")),
        (() => { const s = glowSwitch(d.on, (v) => send(d, "power", v)); s.disabled = !d.available; s.title = d.on ? "Ausschalten" : "Einschalten"; return s; })()),
      h("div", { class: "ctemp" }, h("button", { class: "sec", disabled: !d.available, onclick: () => send(d, "temp", (d.target ?? 22) - d.step) }, "–"),
        h("span", { class: "stat" }, fmtT(d.target), h("small", {}, "°")),
        h("button", { class: "sec", disabled: !d.available, onclick: () => send(d, "temp", (d.target ?? 22) + d.step) }, "+")),
      h("div", { class: "cmodes" }, ...d.modes.filter((m) => m.id !== "off").map((m) => h("button", { class: "sec small" + (d.mode === m.id ? " on" : ""), disabled: !d.available, onclick: () => send(d, "mode", m.id) }, (MODE_ICON[m.id] || "") + " " + m.name)))));
  }
  climTimer = setTimeout(() => { if (!$('[data-page="climate"]').hidden) renderClimate(); }, 20000);
}
// Klimagerät hinzufügen: Klimaanlagen kommen über eine Integration in Home Assistant und erscheinen dann hier von selbst
$("#climAdd").onclick = () => {
  const box = $("#climAddBox"); box.hidden = !box.hidden; if (box.hidden) return;
  const inHA = /hassio_ingress|\/api\/hassio/.test(location.pathname);
  const ha = inHA ? location.origin : (D.settings?.haUrl || "").replace(/\/$/, "");
  box.innerHTML = ""; const L = h("div", { class: "kh-liste" }), such = h("input", { type: "search", class: "lksuche", placeholder: "Hersteller suchen, zum Beispiel Samsung", "aria-label": "Hersteller suchen" }), err = h("p", { class: "ka-fehler", role: "alert" }); let stand = null, uhr;
  // Einrichten öffnet Home Assistant an der richtigen Stelle. Was über HACS kommt, wird zuerst dort geladen.
  const adresse = (m) => !ha ? "" : !m.domain ? `${ha}/config/integrations/dashboard` : m.repo && !m.bereit ? `${ha}/_my_redirect/hacs_repository?owner=${m.repo.split("/")[0]}&repository=${m.repo.split("/")[1]}&category=integration` : `${ha}/config/integrations/dashboard/add?domain=${encodeURIComponent(m.domain)}`;
  const knopf = (m) => h("span", { class: "kh" + (m.da ? " da" : "") }, h(ha ? "a" : "span", { class: "navbtn", ...(ha ? { target: "_blank", rel: "noopener", href: adresse(m) } : {}) }, h("b", { "data-noi18n": "" }, m.name), m.da ? h("small", {}, "✓ eingerichtet") : m.repo && !m.bereit ? h("small", {}, "über HACS") : null),
    m.eigen ? h("button", { class: "sec small", title: "Entfernen", "aria-label": "Entfernen", onclick: () => senden({ action: "remove", name: m.name }) }, "✕") : null);
  const senden = async (b) => { err.textContent = ""; try { stand = await post("api/admin/climate-makers", b); such.value = ""; mal(); return true; } catch (e) { err.textContent = e.message; return false; } };
  const mal = () => {
    const q = such.value.trim().toLowerCase(), hat = (m) => !q || (m.name + " " + m.domain).toLowerCase().includes(q), A = [["Deine Hersteller", stand.eigene.filter(hat)], ["Bekannte Hersteller", stand.liste.filter(hat)], ["Weitere aus Home Assistant", q.length > 1 ? stand.treffer : []]].filter(([, l]) => l.length);
    L.replaceChildren(...A.flatMap(([t, l]) => [h("h4", {}, t), h("div", { class: "chips" }, ...l.map(knopf))])); if (!A.length) L.append(h("p", { class: "muted" }, "Kein Hersteller gefunden. Trage ihn unten selbst ein."));
  };
  const laden = async () => { try { stand = await api("api/admin/climate-makers?q=" + encodeURIComponent(such.value.trim())); mal(); } catch (e) { err.textContent = e.message; } };
  such.oninput = () => { if (stand) mal(); clearTimeout(uhr); uhr = setTimeout(laden, 300); };
  const name = h("input", { placeholder: "Name, zum Beispiel Klima Keller", "aria-label": "Name des Herstellers" }), dom = h("input", { placeholder: "Kennung in Home Assistant (freiwillig)", "aria-label": "Kennung in Home Assistant", autocapitalize: "off", spellcheck: "false" });
  box.append(h("p", {}, h("b", {}, "Home Control bedient jedes Klimagerät, das in Home Assistant angelegt ist, egal von welchem Hersteller.")),
    h("ol", {}, h("li", {}, "Hersteller suchen und antippen. Home Assistant öffnet sich an der richtigen Stelle."), h("li", {}, "Dort anmelden und dem Gerät einen Raum geben, zum Beispiel Wohnzimmer."), h("li", {}, "Fertig. Das Gerät erscheint hier von selbst. Damit auch die Sprache es kennt, setze unter Mehr → Geräte → Alle Geräte das Häkchen.")),
    such, L, h("details", {}, h("summary", {}, "Eigenen Hersteller eintragen"), h("p", { class: "muted small" }, "Die Kennung steht in der Anleitung der Erweiterung, zum Beispiel midea_ac_lan. Ohne Kennung öffnet der Knopf die Liste der Integrationen in Home Assistant."), h("div", { class: "kh-neu" }, name, dom, h("button", { onclick: async () => { if (await senden({ action: "add", name: name.value, domain: dom.value })) { name.value = ""; dom.value = ""; } } }, "Eintragen"))), err,
    h("p", { class: "muted small" }, "„Über HACS“ heißt: Diese Erweiterung kommt aus dem Zusatz-Verzeichnis HACS und wird dort zuerst geladen."),
    ...(ha ? [] : [h("p", { class: "muted small" }, "Tipp: Öffne Home Control über die Home-Assistant-Seitenleiste, dann führen die Knöpfe direkt hin.")]));
  laden();
};

// ---------- Home Guard: Zugang (Anmeldungen, Sperren, abgelehnte Versuche) ----------
const ACC = { login: ["✅", "angemeldet"], denied: ["⛔", "abgelehnt"], failed: ["🔑", "falsches Passwort"], lockout: ["🚫", "Adresse gesperrt"], block: ["⛔", "gesperrt"], unblock: ["✓", "freigegeben"] };
async function renderAccess() {
  const box = $("#guardAccess"), bl = $("#guardBlocked"); if (!box) return;
  const name = (id) => D.persons.find((p) => p.id === id)?.name || (id ? id.replace(/^person\./, "") : "Unbekannt");
  bl.innerHTML = "";
  const blocked = D.persons.filter((p) => { const b = D.permissions.persons[p.id]?.block; return b && (b.until == null || Date.parse(b.until) > Date.now()); });
  bl.append(blocked.length ? h("div", { class: "chips" }, ...blocked.map((p) => h("button", { class: "chip warnc", title: "Antippen = wieder freigeben",
    onclick: () => save("api/admin/block", { person: p.id, minutes: "off" }).then(reload) }, "⛔ " + p.name + " · freigeben")))
    : h("p", { class: "muted" }, "Niemand gesperrt. Sperren geht unter „Personen“ mit einem Tipp."));
  const lb = $("#guardLockBox");
  if (lb) {
    bindInputs(lb, "data-set", D.settings, (p) => save("api/admin/settings", p).then((r) => (D.settings = r.settings)));
    const ll = $("#guardLocks");
    api("api/admin/lockouts").then((x) => {
      ll.innerHTML = "";
      if (!x.list.length) { ll.append(h("p", { class: "muted small" }, "Gerade ist kein Gerät gesperrt.")); return; }
      const un = (ip) => save("api/admin/unlock", { ip }).then(renderAccess);
      ll.append(h("div", { class: "chips" }, ...x.list.map((l) => h("button", { class: "chip warnc", title: "Antippen = entsperren", onclick: () => un(l.ip) },
        "🚫 " + l.ip + (l.ip === x.mine ? " (dieses Gerät)" : "") + " · bis " + new Date(l.until).toLocaleTimeString("de-DE", { hour: "2-digit", minute: "2-digit" }) + " · entsperren")),
        x.list.length > 1 ? h("button", { class: "chip", onclick: () => un("all") }, "Alle entsperren") : ""));
    }).catch(() => {});
  }
  let r; try { r = await api("api/admin/access"); } catch (e) { box.textContent = e.message; return; }
  box.innerHTML = "";
  if (!r.log.length) box.append(h("p", { class: "muted" }, "Noch keine Einträge."));
  for (const e of r.log.slice(0, 40)) {
    const [ic, word] = ACC[e.kind] || ["•", e.kind];
    box.append(h("div", { class: "aline " + e.kind }, h("span", {}, ic),
      h("div", { class: "grow" }, h("b", {}, e.person ? name(e.person) : e.kind === "login" ? "Admin" : "Unbekannt"), " ", word, e.detail ? h("div", { class: "muted" }, e.detail) : null),
      h("span", { class: "muted" }, new Date(e.at).toLocaleString("de-DE", { weekday: "short", day: "2-digit", month: "2-digit", hour: "2-digit", minute: "2-digit" }))));
  }
}

// Hell / Dunkel / wie das Gerät (merkt sich der Browser)
function renderTheme() {
  const ls = $("#langSel");
  if (ls && !ls.options.length) {
    for (const [c, n] of HC_LANGS) ls.append(h("option", { value: c, selected: c === HC_LANG }, n));
    ls.onchange = () => hcSetLang(ls.value);
  }
  backdropControls();
  const box = $("#themeSeg"); if (!box) return;
  const cur = localStorage.getItem("hc_theme") || "auto";
  box.innerHTML = "";
  for (const [v, n] of [["auto", "🌓 Wie das Gerät"], ["light", "☀️ Hell"], ["dark", "🌙 Dunkel"]]) {
    box.append(h("label", { class: cur === v ? "on" : "", onclick: () => {
      localStorage.setItem("hc_theme", v);
      if (v === "auto") delete document.documentElement.dataset.theme; else document.documentElement.dataset.theme = v;
      renderTheme();
    } }, n));
  }
}

// Raumansicht öffnen (eigenes Modul, wird erst beim ersten Mal geladen)
async function openRoomView(id) {
  try {
    const mod = await import("./roomview.js");
    await mod.openRoomView(id, { api, post, token, onNav: (tab) => { if (tab && $(`section[data-page="${tab}"]`)) showTab(tab); else renderAll(); } });
  } catch (e) { alert("Raumansicht konnte nicht geöffnet werden: " + e.message); }
}

// ---------- Haus-Karte ----------
const KINDS = [["light", "💡 Licht", ["light"]], ["switch", "🔌 Schalter", ["switch", "input_boolean"]], ["cover", "🪟 Rollos & Tore", ["cover", "valve"]],
  ["climate", "❄️ Klima", ["climate", "fan", "humidifier", "water_heater"]], ["media", "🔊 Medien", ["media_player", "remote"]], ["lock", "🔒 Schlösser & Alarm", ["lock", "alarm_control_panel"]],
  ["camera", "📷 Kameras", ["camera"]], ["bs", "🚪 Melder (Tür, Bewegung)", ["binary_sensor"]], ["sensor", "📟 Messwerte", ["sensor"]], ["scene", "🎬 Szenen & Skripte", ["scene", "script"]]];
const kindOf = (e) => (KINDS.find(([, , d]) => d.includes(e.id.split(".")[0])) || ["other"])[0];
let mapKind = "", mapOpen = new Set();
function renderMap() {
  const autoNew = $("#autoAllowNew");
  if (autoNew) { autoNew.checked = !!D.settings.autoAllowNew; autoNew.onchange = () => save("api/admin/settings", { autoAllowNew: autoNew.checked }).then((r) => (D.settings = r.settings)); }
  if (!ENT) { $("#mapList").textContent = "Geräte werden geladen … (Home Assistant nicht erreichbar?)"; return; }
  const areaSel = $("#mapArea");
  if (areaSel.options.length <= 1) for (const a of ENT.areas) areaSel.append(h("option", { value: a }, a));
  const q = $("#mapSearch").value.toLowerCase().trim(), area = areaSel.value, only = $("#mapOnly").checked, tech = $("#mapTech").checked;
  const base = ENT.entities.filter((e) => (!e.technical || e.inMap || tech) && (!only || e.inMap) && (!area || roomOfEnt(e) === area)
    && (!q || (nameOfEnt(e) + " " + e.name + " " + e.id + " " + roomOfEnt(e)).toLowerCase().includes(q)));
  // Arten als Chips mit Anzahl
  const kb = $("#mapKinds"); kb.innerHTML = "";
  const count = (k) => base.filter((e) => kindOf(e) === k).length;
  kb.append(h("button", { class: "chip" + (!mapKind ? " on" : ""), onclick: () => { mapKind = ""; renderMap(); } }, `Alle ${base.length}`));
  for (const [k, l] of [...KINDS, ["other", "▫️ Sonstiges"]]) { const n = count(k); if (n) kb.append(h("button", { class: "chip" + (mapKind === k ? " on" : ""), onclick: () => { mapKind = mapKind === k ? "" : k; renderMap(); } }, h("span", {}, l), h("em", {}, " " + n))); }
  const list = base.filter((e) => !mapKind || kindOf(e) === mapKind);
  $("#mapCount").textContent = `${ENT.entities.filter((e) => e.inMap).length} von ${ENT.entities.length} Geräten haben ein Häkchen · ${list.length} angezeigt`;
  // nach Räumen gruppiert, aufklappbar
  const byRoom = new Map();
  for (const e of list) { const r = roomOfEnt(e) || "Ohne Raum"; if (!byRoom.has(r)) byRoom.set(r, []); byRoom.get(r).push(e); }
  const rooms = [...byRoom.keys()].sort((a, b) => (a === "Ohne Raum") - (b === "Ohne Raum") || a.localeCompare(b, "de"));
  const box = $("#mapList"); box.innerHTML = "";
  const auto = q || area || rooms.length <= 2;
  for (const r of rooms) {
    const items = byRoom.get(r).sort((a, b) => (b.inMap - a.inMap) || KINDS.findIndex(([k]) => k === kindOf(a)) - KINDS.findIndex(([k]) => k === kindOf(b)) || nameOfEnt(a).localeCompare(nameOfEnt(b), "de"));
    const sel = items.filter((e) => e.inMap).length;
    const icons = [...new Set([...items].sort((a, b) => b.inMap - a.inMap).map((e) => (HCGlas.hat(e.icon) ? e.icon : HCGlas.fuer(e))))].slice(0, 8).map((n) => h("img", { class: "glasb", src: HCGlas.bild(n), alt: "", loading: "lazy" }));
    const d = h("details", { class: "maproom", open: auto || mapOpen.has(r) });
    d.ontoggle = () => { d.open ? mapOpen.add(r) : mapOpen.delete(r); if (d.open && !d.dataset.drawn) fill(); };
    const all = h("button", { class: "sec small", title: "Alle in diesem Raum an-/abhaken" }, sel === items.length ? "Alle abwählen" : "Alle auswählen");
    all.onclick = async (ev) => { ev.preventDefault(); const on = sel !== items.length;
      await save("api/admin/housemap/bulk", { items: items.map((e) => on ? { id: e.id, name: nameOfEnt(e), area: roomOfEnt(e) } : { id: e.id, include: false }) });
      for (const e of items) { e.inMap = on; e.map = on ? { ...(e.map || {}), name: nameOfEnt(e), area: roomOfEnt(e) } : null; } renderMap(); };
    d.append(h("summary", {}, h("b", {}, r), h("span", { class: "badge" + (sel ? " on" : "") }, `${sel}/${items.length}`), h("span", { class: "muted small grow gl-zeile" }, ...icons), all));
    const fill = () => { d.dataset.drawn = 1; const inner = h("div", { class: "mapitems" }); for (const e of items.slice(0, 400)) inner.append(mapItem(e)); d.append(inner); };
    if (d.open) fill();
    box.append(d);
  }
  if (!rooms.length) box.append(h("p", { class: "muted" }, "Nichts gefunden."));
}
function mapItem(e) {
  const thumb = h("button", { class: "thumb", title: "Symbol oder Bild wählen", "aria-label": "Symbol oder Bild wählen" }, HCGlas.klein(e));
  thumb.onclick = () => pickSymbol(e, thumb);
  const chk = h("input", { type: "checkbox", checked: e.inMap });
  const name = h("input", { value: e.map?.name || e.name, disabled: !e.inMap, placeholder: "Name" });
  const area = h("input", { value: e.map?.area || e.area, disabled: !e.inMap, placeholder: "Raum", list: "areas" });
  const note = h("input", { value: e.map?.note || "", disabled: !e.inMap, placeholder: "Hinweis für die KI (optional)" });
  chk.onchange = async () => {
    await save("api/admin/housemap", chk.checked ? { id: e.id, name: name.value, area: area.value } : { id: e.id, include: false });
    e.inMap = chk.checked; e.map = chk.checked ? { name: name.value, area: area.value } : null;
    for (const x of [name, area, note]) x.disabled = !chk.checked;
  };
  const upd = () => save("api/admin/housemap", { id: e.id, name: name.value, area: area.value, note: note.value }).then(() => { e.map = { ...(e.map || {}), name: name.value, area: area.value, note: note.value }; });
  name.onchange = area.onchange = note.onchange = upd;
  return h("div", { class: "item" }, chk, thumb,
    h("div", { class: "meta" }, name, h("div", { class: "row2" }, area, note), h("div", { class: "id" }, e.id)),
    h("div", { class: "side" }, h("span", { class: "state" + (["on", "open", "home", "playing", "unlocked"].includes(e.state) ? " on" : "") }, e.state)));
}
// Kleines Bild vor dem Gerät: Glas-Symbol aus der Sammlung, eigenes Bild oder automatisch nach dem Namen
function pickSymbol(e, thumb) {
  const neu = () => thumb.replaceChildren(HCGlas.klein(e)), looks = (b) => save("api/admin/looks", b), g = (n) => "g_" + n.replace(/-/g, "_"), kann = e.inMap && ["light", "switch", "input_boolean", "cover", "climate", "lock", "camera", "vacuum", "lawn_mower", "fan", "humidifier", "valve"].includes(e.id.split(".")[0]);
  HCGlas.waehlen({ titel: nameOfEnt(e), jetzt: e.icon, auto: HCGlas.fuer(e), zeig: () => HCGlas.klein(e),
    setz: async (n) => { const icon = n || (e.map?.image ? "auto" : ""); await looks({ action: "icon", id: e.id, icon }); e.icon = icon; neu(); },
    eigenes: e.inMap ? async (f) => { await ladeBild(e, f); await looks({ action: "icon", id: e.id, icon: "" }); e.icon = ""; neu(); } : null,
    karte: kann ? { an: /^g_/.test(e.art || ""), setz: async (an, n) => { e.art = an ? g(n) : ""; await looks({ action: "device", id: e.id, art: e.art }); HOME?.laden?.(); } } : null });
}
async function ladeBild(e, f) {
    if (f.size > 4_000_000) throw new Error("Das Bild ist zu groß (höchstens 4 MB)");
    const headers = { "content-type": f.type }; if (token) headers["x-homecontrol-token"] = token;
    const r = await fetch(`api/admin/image?key=${encodeURIComponent(e.id)}&entity=${encodeURIComponent(e.id)}`, { method: "POST", headers, body: f });
    const j = await r.json();
    if (!r.ok) throw new Error(j.detail || j.error || "Hochladen hat nicht geklappt");
    e.map = { ...(e.map || {}), image: j.image }; e.imageV = Date.now();
}
$("#mapSearch").oninput = $("#mapArea").onchange = $("#mapOnly").onchange = $("#mapTech").onchange = () => renderMap();

// ---------- Personen & Rechte ----------
// ---------- Personen & Rechte: frei benennbare Gruppen + schnelle Sperre je Person ----------
const DAYS = [["1", "Mo"], ["2", "Di"], ["3", "Mi"], ["4", "Do"], ["5", "Fr"], ["6", "Sa"], ["0", "So"]];
const MAY_NAMES = { tasks: "Aufgaben anlegen („Ruf mich an, wenn …“)", automations: "Automationen anlegen und ändern", delete: "Fremde Aufgaben/Automationen löschen",
  locks: "Türen & Alarm (nur mit Face ID)", cameras: "Kameras ansehen", password: "Das eigene Passwort ändern" };
const OHNE = { id: "-", name: "Ohne Gruppe", icon: "🔑", base: "none", categories: {}, may: {}, rules: [] };   // Person ohne Gruppe: Es gilt nur, was bei ihr eingestellt ist
const groupById = (id) => id === OHNE.id ? OHNE : D.permissions.groups.find((g) => g.id === id) || D.permissions.groups.find((g) => g.id === D.permissions.default);
let openGroup = null;
// Nach dem Speichern immer frisch zeichnen – sonst arbeitet die Seite mit alten Daten weiter (Uhrzeiten gingen verloren)
function saveGroups(redraw = true) { return save("api/admin/permissions", { groups: D.permissions.groups }).then((r) => { D.permissions = r.permissions; if (redraw) renderPeople(); }); }
// Uhrzeit als zwei Auswahlfelder (Stunde, Minute) – zuverlässiger als das Uhrzeit-Feld auf Tablets
function timePick(value, onChange) {
  const [hh, mm] = String(value || "00:00").split(":");
  const hs = h("select", { class: "tp" }, ...Array.from({ length: 24 }, (_, i) => String(i).padStart(2, "0")).map((v) => h("option", { value: v, selected: v === hh }, v)));
  const mins = [...new Set([...Array.from({ length: 12 }, (_, i) => String(i * 5).padStart(2, "0")), mm])].sort();
  const ms = h("select", { class: "tp" }, ...mins.map((v) => h("option", { value: v, selected: v === mm }, v)));
  hs.onchange = ms.onchange = () => onChange(`${hs.value}:${ms.value}`);
  return h("span", { class: "tpick" }, hs, h("b", {}, ":"), ms, h("span", { class: "muted" }, " Uhr"));
}
// Sperrzeiten bearbeiten: „Was“ + Tage + von/bis
function rulesEditor(rules, onChange) {
  const box = h("div", { class: "rules" });
  const ruleText = (ru) => `${ru.cat === "*" ? "Alles" : CAT_NAMES[ru.cat][1]} gesperrt · ${ru.days.length && ru.days.length < 7 ? DAYS.filter(([d]) => ru.days.includes(Number(d))).map(([, n]) => n).join(", ") : "jeden Tag"} · ${ru.from === ru.to ? "ganztägig" : ru.from + "–" + ru.to + " Uhr"}`;
  const draw = () => {
    box.innerHTML = "";
    if (!rules.length) box.append(h("p", { class: "muted" }, "Keine Sperrzeiten – erlaubt ist erlaubt, rund um die Uhr."));
    rules.forEach((ru, i) => {
      const title = h("b", { class: "grow" }, ruleText(ru));
      const changed = () => { title.textContent = ruleText(ru); onChange(); };
      const what = h("select", {}); options(what, [["*", "Alles"], ...Object.entries(CAT_NAMES).map(([k, [ic, n]]) => [k, ic + " " + n])], ru.cat, null);
      what.onchange = () => { ru.cat = what.value; changed(); };
      const days = h("div", { class: "days" }, ...DAYS.map(([d, n]) => {
        const b = h("button", { class: "day" + (ru.days.includes(Number(d)) ? " on" : ""), title: "Tag an/aus" }, n);
        b.onclick = () => { const k = Number(d); ru.days = ru.days.includes(k) ? ru.days.filter((x) => x !== k) : [...ru.days, k]; b.classList.toggle("on"); changed(); };
        return b;
      }));
      const allDay = h("button", { class: "sec small" }, "Ganzer Tag");
      allDay.onclick = () => { ru.from = "00:00"; ru.to = "00:00"; onChange(); draw(); };
      box.append(h("div", { class: "rule" },
        h("div", { class: "rtop" }, h("span", {}, "⏰"), title, h("button", { class: "sec small danger", onclick: () => { if (confirm("Diese Sperrzeit löschen?")) { rules.splice(i, 1); onChange(); draw(); } } }, "🗑 Sperrzeit löschen")),
        h("div", { class: "rrow" }, h("span", { class: "muted" }, "Was sperren"), what),
        h("div", { class: "rrow" }, h("span", { class: "muted" }, "An welchen Tagen"), days, h("span", { class: "muted small" }, "(keiner = jeden Tag)")),
        h("div", { class: "rrow" }, h("span", { class: "muted" }, "Gesperrt von"), timePick(ru.from, (v) => { ru.from = v; changed(); }),
          h("span", { class: "muted" }, "bis"), timePick(ru.to, (v) => { ru.to = v; changed(); }), allDay)));
    });
    const quick = (label, r) => h("button", { class: "sec small", onclick: () => { rules.push(r); onChange(); draw(); } }, label);
    box.append(h("div", { class: "btns" }, quick("＋ Neue Sperrzeit anlegen", { cat: "*", days: [], from: "22:00", to: "07:00" }),
      quick("＋ Vorlage: Türen am Wochenende sperren", { cat: "lock", days: [6, 0], from: "00:00", to: "00:00" }), quick("＋ Vorlage: Nachts alles sperren (22–6 Uhr)", { cat: "*", days: [], from: "22:00", to: "06:00" })));
  };
  draw();
  return box;
}
function groupsCard() {
  const gs = D.permissions.groups;
  const card = h("div", { class: "card" }, h("h2", {}, "👥 Gruppen"),
    h("p", { class: "muted" }, "Gruppen benennst du selbst (z. B. Familie, Teenager, Pflegedienst). Home Guard prüft bei jedem Schalten Gruppe, Sperrzeiten und Sperren."),
    h("p", { class: "muted" }, "In derselben Gruppe darf trotzdem jeder etwas anderes dürfen, zum Beispiel ein Kind in der Familie weniger als die Mutter. Das stellst du unten bei der Person ein. Eine Person kann auch ganz ohne Gruppe sein. Dann gilt nur, was bei ihr eingestellt ist."));
  const row = h("div", { class: "tiles groups" });
  for (const g of gs) {
    const n = D.persons.filter((p) => (D.permissions.persons[p.id]?.role || D.permissions.default) === g.id).length;
    row.append(h("button", { class: "tile" + (openGroup === g.id ? " on" : ""), onclick: () => { openGroup = openGroup === g.id ? null : g.id; renderPeople(); } },
      h("i", {}, g.icon || "👤"), h("b", {}, g.name), h("span", {}, `${n} ${n === 1 ? "Person" : "Personen"}${g.admin ? " · darf alles" : g.rules.length ? ` · ${g.rules.length} Sperrzeit${g.rules.length > 1 ? "en" : ""}` : ""}`)));
  }
  row.append(h("button", { class: "tile add", onclick: async () => {
    const name = prompt("Name der neuen Gruppe (z. B. Teenager, Pflegedienst):"); if (!name) return;
    D.permissions.groups.push({ name, icon: "👤", base: "none", categories: { light: true }, may: {}, rules: [] });
    await saveGroups(); openGroup = D.permissions.groups[D.permissions.groups.length - 1].id; renderPeople();
  } }, h("i", {}, "＋"), h("b", {}, "Neue Gruppe"), h("span", {}, "frei benennen")));
  card.append(row);
  const g = gs.find((x) => x.id === openGroup);
  if (g) card.append(groupEditor(g));
  const def = h("select", {}); options(def, gs.filter((x) => !x.admin).map((x) => [x.id, x.icon + " " + x.name]), D.permissions.default, null);
  def.onchange = () => save("api/admin/permissions", { default: def.value }).then(reload);
  card.append(h("label", { class: "row" }, h("span", { class: "grow" }, "Unbekannte Personen und neue Handys gehören zu"), def));
  return card;
}
function groupEditor(g) {
  const box = h("div", { class: "geditor" });
  const G = () => D.permissions.groups.find((x) => x.id === g.id) || g;   // immer die aktuelle Gruppe ändern
  const name = h("input", { value: g.name, disabled: g.admin && false }); name.onchange = () => { G().name = name.value.trim() || G().name; saveGroups(); };
  const icon = h("input", { value: g.icon, class: "icon", maxlength: 4 }); icon.onchange = () => { G().icon = icon.value || "👤"; saveGroups(); };
  box.append(h("div", { class: "row2" }, icon, name,
    g.admin ? null : h("button", { class: "sec", onclick: async () => {
      if (!confirm(`Gruppe „${g.name}“ löschen? Personen darin kommen in die Standard-Gruppe.`)) return;
      D.permissions.groups = D.permissions.groups.filter((x) => x.id !== g.id); openGroup = null; await saveGroups(false); reload();
    } }, "🗑 Gruppe löschen")));
  if (g.admin) { box.append(h("p", { class: "help" }, "👑 Admins dürfen immer alles und werden nie gesperrt – so kannst du dich nicht aussperren.")); return box; }
  const base = h("div", { class: "seg" }); base.id = "base_" + g.id;
  radios(base, [["all", "Grundsätzlich alles erlaubt"], ["none", "Nur was eingeschaltet ist"]], g.base, (v) => { G().base = v; saveGroups(); });
  box.append(h("p", { class: "muted" }, "Grundregel"), base, h("p", { class: "muted" }, "Was die Gruppe in welchem Raum darf (antippen = umschalten)"), rightsEditor({ group: g.id, name: g.name }), h("p", { class: "muted" }, "Darf außerdem"));
  const may = h("div", { class: "checks" });
  for (const [k, n] of Object.entries(MAY_NAMES)) {
    const i = h("input", { type: "checkbox", checked: !!g.may[k] }); i.onchange = () => { G().may[k] = i.checked; saveGroups(false); };
    may.append(h("label", {}, i, n));
  }
  const myRules = g.rules.map((x) => ({ ...x, days: [...x.days] }));
  box.append(may, h("p", { class: "muted" }, "⏰ Sperrzeiten – in diesen Zeiten blockt Home Guard"), rulesEditor(myRules, () => {
    const cur = G();
    cur.rules = myRules.map((x) => ({ ...x, days: [...x.days] })); saveGroups(false);
  }));
  return box;
}
function blockButtons(p, r) {
  const g = groupById(r.role);
  if (g?.admin) return h("span", { class: "muted" }, "👑 Admin – wird nie gesperrt");
  const b = r.block && (r.block.until == null || Date.parse(r.block.until) > Date.now()) ? r.block : null;
  const set = (m) => save("api/admin/block", { person: p.id, minutes: m }).then(reload);
  const tomorrow = () => { const t = new Date(); t.setDate(t.getDate() + 1); t.setHours(7, 0, 0, 0); return Math.round((t - Date.now()) / 60000); };
  return h("div", { class: "block" + (b ? " on" : "") },
    b ? h("b", {}, "⛔ Gesperrt " + (b.until ? "bis " + new Date(b.until).toLocaleString("de-DE", { weekday: "short", hour: "2-digit", minute: "2-digit" }) : "bis du es aufhebst")) : h("span", { class: "muted" }, `${p.name} sofort komplett sperren:`),
    b ? h("button", { onclick: () => set("off") }, `✓ ${p.name} wieder freigeben`) : null,
    b ? null : h("button", { class: "sec small", onclick: () => set(60) }, "⛔ für 1 Stunde"),
    b ? null : h("button", { class: "sec small", onclick: () => set(tomorrow()) }, "⛔ bis morgen 7 Uhr"),
    b ? null : h("button", { class: "sec small", onclick: () => set(null) }, "⛔ bis ich es wieder freigebe"));
}
// Auf welchen Geräten einer Person es klingelt (Home-Control-App) und wohin Mitteilungen gehen (Home-Assistant-App) – mehrere möglich
function deviceTargets(p) {
  const box = h("div", { class: "devtargets" });
  const mine = new Set([].concat(D.notifyTargets[p.id] || []));
  box.append(h("p", { class: "muted" }, "📞 Anrufe klingeln auf (Geräte mit der App, die angemeldet sind):"));
  if (!D.phones.length) box.append(h("p", { class: "muted small" }, "Noch kein Gerät mit der App angemeldet."));
  for (const ph of D.phones) {
    const other = ph.personId && ph.personId !== p.id ? D.persons.find((x) => x.id === ph.personId)?.name : null;
    const c = h("input", { type: "checkbox", checked: ph.personId === p.id });
    c.onchange = () => save("api/admin/phone", { id: ph.id, personId: c.checked ? p.id : null }).then(reload);
    box.append(h("label", { class: "row" }, c, h("span", { class: "grow" }, `${ph.platform === "android" ? "🤖" : "📱"} ${ph.name}`, other ? h("small", { class: "muted" }, ` · gehört gerade zu ${other}`) : null),
      h("button", { class: "sec small", onclick: (e) => { e.preventDefault(); post("api/admin/test-call", { phone: ph.id }).then((r) => alert(r.sent ? "Testanruf gesendet." : r.reason)); } }, "Testanruf")));
  }
  box.append(h("p", { class: "muted" }, "📲 Mitteilungen gehen an (Geräte mit der Home-Assistant-App, auch Uhr/Tablet):"));
  const devs = D.notifyDevices || [];
  if (!devs.length) box.append(h("p", { class: "muted small" }, "Keine gefunden. In Home Assistant muss auf dem Gerät die Home-Assistant-App angemeldet sein."));
  for (const d of devs) {
    const c = h("input", { type: "checkbox", checked: mine.has(d.id) });
    c.onchange = () => { c.checked ? mine.add(d.id) : mine.delete(d.id); save("api/admin/notify-target", { person: p.id, services: [...mine] }).then((x) => { D.notifyTargets = x.targets; }); };
    const ren = h("button", { class: "sec small", title: "Eigenen Namen geben, z. B. „Niko iPhone“" }, "✏️ Umbenennen");
    ren.onclick = async (e) => { e.preventDefault(); const n = prompt("Name für dieses Gerät (leer = automatisch):", d.own ? d.name : ""); if (n === null) return; await save("api/admin/notify-name", { id: d.id, name: n }); reload(); };
    const test = h("button", { class: "sec small" }, "Test");
    test.onclick = async (e) => { e.preventDefault(); const r = await post("api/admin/test-notify", { service: d.id, label: d.name }); alert(r.sent ? `Gesendet an „${d.name}“ – schau, auf welchem Gerät sie ankommt, und gib ihm dann einen eigenen Namen.` : r.reason); };
    box.append(h("label", { class: "row" }, c, h("span", { class: "grow" }, d.name, d.unsure ? h("small", { class: "warnc" }, " · gleicher Name wie ein anderes Gerät – „Test“ drücken und umbenennen") : null), test, ren));
  }
  return box;
}
// Meldungen an die Admins: Tür geöffnet / blockierter Versuch; Mitteilung oder Anruf; Ruhefenster
function alertsEditor(p, r) {
  const a = { unlock: false, denied: false, how: "notify", quiet: [], ...(r.alerts || {}) };
  a.quiet = (a.quiet || []).map((q) => ({ ...q, days: [...q.days] }));
  const box = h("div", { class: "alerts" });
  const persist = () => save("api/admin/permissions", { person: p.id, rights: { alerts: a } }).then((x) => { D.permissions = x.permissions; });
  const chk = (k, label) => { const i = h("input", { type: "checkbox", checked: !!a[k] }); i.onchange = () => { a[k] = i.checked; persist(); }; return h("label", { class: "row" }, h("span", { class: "grow" }, label), i); };
  const how = h("div", { class: "seg" }); how.id = "how_" + p.id.replace(/\W/g, "_");
  radios(how, [["notify", "📲 Mitteilung aufs Handy"], ["call", "📞 Anruf"]], a.how, (v) => { a.how = v; persist(); });
  const qBox = h("div");
  const drawQ = () => {
    qBox.innerHTML = "";
    a.quiet.forEach((q, i) => {
      const mode = h("select", {}, h("option", { value: "notify", selected: q.mode !== "silent" }, "nur Mitteilung (kein Anruf)"), h("option", { value: "silent", selected: q.mode === "silent" }, "ganz still (nichts melden)"));
      mode.onchange = () => { q.mode = mode.value; persist(); };
      const days = h("div", { class: "days" }, ...DAYS.map(([d, n]) => { const b = h("button", { class: "day" + (q.days.includes(Number(d)) ? " on" : "") }, n);
        b.onclick = () => { const k = Number(d); q.days = q.days.includes(k) ? q.days.filter((x) => x !== k) : [...q.days, k]; b.classList.toggle("on"); persist(); }; return b; }));
      qBox.append(h("div", { class: "rule" },
        h("div", { class: "rtop" }, h("span", {}, "🌙"), h("b", { class: "grow" }, "Ruhezeit für Meldungen"), h("button", { class: "sec small danger", onclick: () => { a.quiet.splice(i, 1); persist(); drawQ(); } }, "🗑 Ruhezeit löschen")),
        h("div", { class: "rrow" }, h("span", { class: "muted" }, "Dann"), mode),
        h("div", { class: "rrow" }, h("span", { class: "muted" }, "An welchen Tagen"), days, h("span", { class: "muted small" }, "(keiner = jeden Tag)")),
        h("div", { class: "rrow" }, h("span", { class: "muted" }, "Von"), timePick(q.from, (v) => { q.from = v; persist(); }), h("span", { class: "muted" }, "bis"), timePick(q.to, (v) => { q.to = v; persist(); }))));
    });
    qBox.append(h("div", { class: "btns" }, h("button", { class: "sec small", onclick: () => { a.quiet.push({ days: [], from: "22:00", to: "07:00", mode: "notify" }); persist(); drawQ(); } }, "＋ Ruhezeit für Meldungen anlegen")));
  };
  drawQ();
  box.append(h("p", { class: "muted" }, `Du (Admin) bekommst Bescheid, wenn ${p.name} …`),
    chk("unlock", `🔓 eine Tür / ein Schloss öffnet`), chk("denied", `🛡️ etwas versucht, das gerade nicht erlaubt ist (außerhalb der Zeit oder gesperrt)`),
    h("p", { class: "muted" }, "Wie?"), how,
    h("p", { class: "muted" }, "Ruhezeiten: In diesen Zeiten kommt statt eines Anrufs nur eine Mitteilung – oder gar nichts."), qBox);
  return box;
}
// „Was Emil darf“: zugeklappt eine Kurzfassung, aufgeklappt die Tabelle Raum × Geräteart (rights.js)
const rightsOpen = new Set();
function personRights(p, g) {
  const kurz = h("small", { class: "muted rkurz" }), vgl = h("p", { class: "muted rvgl" }), d = h("details", { class: "rdet", open: rightsOpen.has(p.id) }, h("summary", {}, h("b", {}, "Rechte: Räume und Geräte"), kurz), rightsEditor({ person: p.id, name: p.name }, (T) => { kurz.replaceChildren(...rightsShort(T)); vgl.replaceChildren(...rightsVergleich(T)); }));
  d.ontoggle = () => (d.open ? rightsOpen.add(p.id) : rightsOpen.delete(p.id)); return h("div", {}, vgl, d);
}
// Was die Person außer Schalten darf: eigene Häkchen gehen vor der Gruppe. Gleich wie die Gruppe = nichts Eigenes gespeichert.
const mayOpen = new Set();
function mayBox(p, g, k, label) {
  const own = () => (D.permissions.persons[p.id] || {})[k], gr = !!g?.may?.[k], i = h("input", { type: "checkbox", checked: own() ?? gr });
  i.onchange = () => save("api/admin/permissions", { person: p.id, rights: { [k]: i.checked === gr ? null : i.checked } }).then((x) => { D.permissions = x.permissions; }).catch(() => { i.checked = own() ?? gr; });
  return h("label", {}, i, label);
}
function personMay(p, g) {
  const d = h("details", { open: mayOpen.has(p.id) }, h("summary", {}, "✓ Darf außerdem"), h("div", { class: "checks" }, ...Object.entries(MAY_NAMES).filter(([k]) => k !== "password").map(([k, n]) => mayBox(p, g, k, n))));
  d.ontoggle = () => (d.open ? mayOpen.add(p.id) : mayOpen.delete(p.id)); return d;
}
// Gruppe wechseln: Beim Herauslösen bleiben die bisherigen Rechte als eigene Rechte stehen, beim Zurückgehen gilt wieder die Gruppe.
function gruppeWechseln(p, r, sel) {
  const v = sel.value, n = groupById(v)?.name;
  const frage = v === OHNE.id ? `${p.name} aus der Gruppe nehmen? Die bisherigen Rechte bleiben erst einmal gleich, danach stellst du sie einzeln ein.` : r.role === OHNE.id ? `${p.name} in die Gruppe „${n}“ aufnehmen? Dann gelten die Rechte der Gruppe, die einzeln eingestellten werden gelöscht.` : "";
  if (frage && !confirm(frage)) { sel.value = r.role; return; }
  if (v === OHNE.id) rightsOpen.add(p.id); save("api/admin/permissions", { person: p.id, rights: { role: v } }).then(reload);
}
// Eigenes Passwort einer Person für die App. Danach meldet sie sich dort mit ihrem Namen und diesem Passwort an.
const pwOpen = new Set();
function personPassword(p) {
  const inp = h("input", { type: "text", autocomplete: "off", autocapitalize: "off", spellcheck: "false", placeholder: "Neues Passwort (mindestens 6 Zeichen)", "aria-label": "Neues Passwort" }), err = h("p", { class: "err" });
  const send = async (password) => { try { await post("api/admin/person-password", { person: p.id, password }); pwOpen.delete(p.id); await reload(); } catch (e) { err.textContent = e.message; } };
  const d = h("details", { class: "pwdet", open: pwOpen.has(p.id) }, h("summary", {}, h("b", {}, "Passwort für die App"), h("small", { class: "muted" }, p.hasPassword ? "eigenes Passwort gesetzt" : "noch kein eigenes")),
    h("p", { class: "muted" }, "Damit meldet sich diese Person in der iPhone-App an und sieht nur, was sie darf."),
    h("div", { class: "btns" }, inp, h("button", { onclick: () => send(inp.value.trim()) }, p.hasPassword ? "Passwort ändern" : "Passwort speichern"),
      p.hasPassword ? h("button", { class: "sec", onclick: () => confirm("Eigenes Passwort entfernen? Die Handys dieser Person werden abgemeldet.") && send(null) }, "Entfernen") : null),
    err, h("div", { class: "checks" }, groupById((D.permissions.persons[p.id] || {}).role)?.admin ? h("p", { class: "muted small" }, "Admins dürfen ihr Passwort immer selbst ändern.") : mayBox(p, groupById((D.permissions.persons[p.id] || {}).role), "password", "Darf das eigene Passwort selbst ändern")),
    h("p", { class: "muted small" }, "Zum Ändern tippt die Person auf den roten Abmelden-Knopf und dann auf „Passwort ändern“."), p.hasPassword ? h("p", { class: "muted small" }, "Nach dem Ändern muss sich die Person auf ihrem Handy neu anmelden.") : null);
  d.ontoggle = () => (d.open ? pwOpen.add(p.id) : pwOpen.delete(p.id)); return d;
}
// Handys, die noch niemandem gehören: ohne Person gibt es dort keine Rechte und keine Anrufe „wer zuletzt gegangen ist“
function loosePhones() {
  const l = D.phones.filter((x) => !x.personId && x.kind !== "tablet"); if (!l.length) return null;
  return h("div", { class: "card loose" }, h("h2", {}, "Wem gehört dieses Handy?"), h("p", { class: "muted" }, "Ohne Person hat ein Handy keine Rechte und wird nicht angerufen, wenn jemand zuletzt geht."),
    ...l.map((ph) => { const s = h("select", { "aria-label": "Person" }); options(s, [["", "– bitte wählen –"], ...D.persons.map((x) => [x.id, x.name])], "", null);
      s.onchange = () => s.value && save("api/admin/phone", { id: ph.id, personId: s.value }).then(reload); return h("label", { class: "row" }, h("span", { class: "grow" }, "📱 " + ph.name), s); }));
}
function renderPeople() {
  const box = $("#personList"); box.innerHTML = "";
  box.append(...[loosePhones()].filter(Boolean), groupsCard());
  for (const p of D.persons) {
    const r = { ...(D.permissions.persons[p.id] || {}) };
    r.role = r.role || D.permissions.default;
    const g = groupById(r.role);
    const roleSel = h("select", {}); options(roleSel, [...D.permissions.groups, OHNE].map((x) => [x.id, x.icon + " " + x.name]), r.role, null);
    roleSel.onchange = () => gruppeWechseln(p, r, roleSel);
    const ownRules = (r.rules || []).map((x) => ({ ...x }));
    box.append(h("div", { class: "card person" },
      h("div", { class: "head" }, avatarSrc(p) ? h("img", { src: avatarSrc(p), class: "pava" }) : h("span", { class: "avatar" }, (p.name || "?").slice(0, 1)), h("span", { class: "dot" + (p.home ? " on" : "") }), h("b", {}, p.name),
        h("span", { class: "muted" }, p.local ? "eigener Benutzer" : p.home ? "zu Hause" : p.state === "not_home" ? "unterwegs" : p.state),
        h("span", { class: "grow" }), personPhotoButtons(p, reload), roleSel,
        p.local ? h("button", { class: "sec small", onclick: async () => { if (confirm(`Benutzer „${p.name}“ löschen?`)) { await save("api/admin/person-remove", { id: p.id }); reload(); } } }, "🗑 Benutzer löschen") : null),
      blockButtons(p, r),
      personPassword(p),
      g?.admin ? null : personRights(p, g),
      g?.admin ? null : personMay(p, g),
      g?.admin ? null : h("details", {}, h("summary", {}, g?.id === OHNE.id ? `⏰ Eigene Sperrzeiten für ${p.name} (${ownRules.length})` : `⏰ Eigene Sperrzeiten für ${p.name} (${ownRules.length}) – zusätzlich zu denen der Gruppe`),
        rulesEditor(ownRules, () => save("api/admin/permissions", { person: p.id, rights: { rules: ownRules } }).then((x) => { D.permissions = x.permissions; }))),
      g?.admin ? null : h("details", {}, h("summary", {}, `🔔 Mich benachrichtigen, wenn ${p.name} … ${r.alerts && (r.alerts.unlock || r.alerts.denied) ? "(an)" : "(aus)"}`), alertsEditor(p, r)),
      h("details", {}, h("summary", {}, `📱 Geräte von ${p.name}: ${D.phones.filter((x) => x.personId === p.id).length} für Anrufe, ${[].concat(D.notifyTargets[p.id] || []).length} für Mitteilungen`), deviceTargets(p))));
  }
  box.append(addPersonCard());
  const pl = $("#phoneList"); pl.innerHTML = "";
  if (!D.phones.length) pl.append(h("p", { class: "muted" }, "Noch kein Handy angemeldet. Öffne die App und trage Adresse und Passwort ein."));
  const alt = (p) => !p.lastSeen || Date.now() - new Date(p.lastSeen) > 3 * 864e5, zeit = (p) => (p.lastSeen ? +new Date(p.lastSeen) : 0);
  if (D.phones.some(alt)) pl.append(h("p", { class: "muted" }, "Blass = schon länger nicht geöffnet, oft ein alter Eintrag von einer früheren Installation. Den kannst du entfernen. Wird die App dort wieder geöffnet, erscheint das Handy neu in der Liste."));
  for (const ph of [...D.phones].sort((a, b) => zeit(b) - zeit(a))) {
    const name = h("input", { value: ph.name }); name.onchange = () => save("api/admin/phone", { id: ph.id, name: name.value });
    const call = h("input", { type: "checkbox", checked: ph.call !== false }); call.onchange = () => save("api/admin/phone", { id: ph.id, call: call.checked });
    pl.append(h("div", { class: "item" + (alt(ph) ? " alt" : "") }, h("span", {}, "📱"), h("span", {}),
      h("div", { class: "meta" }, name, h("div", { class: "id" }, (ph.platform === "android" ? "Android" : "iPhone") + " · ", h("span", {}, ({ relay: "Anrufe über Relay", own_key: "eigener Schlüssel", android: "Android-Push", none: "noch keine Anruf-Adresse" })[ph.push]), " ", h("span", {}, "· zuletzt"), " " + (ph.lastSeen ? new Date(ph.lastSeen).toLocaleString("de-DE") : "–"))),
      h("div", { class: "side" }, h("label", { class: "chk" }, call, "Anrufe"),
        h("button", { class: "sec small", onclick: () => post("api/admin/test-call", { phone: ph.id }).then((r) => alert(r.sent ? "Anruf gesendet." : r.reason)) }, "Test"),
        h("button", { class: "sec small", onclick: () => confirm(`„${ph.name}“ entfernen?`) && save("api/admin/phone", { id: ph.id, delete: true }).then(reload) }, "Entfernen"))));
  }
}

// ---------- Anrufe & Regeln ----------
function bindInputs(root, attr, source, onSave) {
  $$(`[${attr}]`, root).forEach((el) => {
    const key = el.getAttribute(attr);
    const v = source[key];
    if (el.type === "checkbox") el.checked = !!v; else el.value = v ?? "";
    el.onchange = () => onSave({ [key]: el.type === "checkbox" ? el.checked : el.type === "number" ? Number(el.value) : el.value });
  });
}
function radios(box, items, value, onChange) {
  box.innerHTML = "";
  for (const [v, label] of items) {
    const i = h("input", { type: "radio", name: box.id, value: v, checked: v === value });
    const l = h("label", { class: v === value ? "on" : "" }, i, label);
    i.onchange = () => { $$("label", box).forEach((x) => x.classList.remove("on")); l.classList.add("on"); onChange(v); };
    box.append(l);
  }
}
function personChecks(box, key, source, path) {
  box.innerHTML = "";
  for (const p of D.persons) {
    const i = h("input", { type: "checkbox", checked: (source[key] || []).includes(p.id) });
    i.onchange = () => { const s = new Set(source[key] || []); i.checked ? s.add(p.id) : s.delete(p.id); source[key] = [...s]; save(path, { [key]: source[key] }); };
    box.append(h("label", {}, i, p.name));
  }
}
function renderCalls() {
  const sec = $('[data-page="calls"]');
  if (ENT) {
    options($("#doorCamera"), entOf("camera.").map((e) => [e.id, e.name]), D.rules.doorCamera);
    options($("#doorSpeaker"), entOf("media_player.").map((e) => [e.id, e.name]), D.rules.doorSpeaker || "");
  }
  bindInputs(sec, "data-rule", D.rules, (p) => save("api/admin/rules", p).then((r) => (D.rules = r.rules)));
  bindInputs(sec, "data-set", D.settings, (p) => save("api/admin/settings", p).then((r) => (D.settings = r.settings)));
  radios($("#presenceMode"), [["all", "Wenn niemand zu Hause ist"], ["people", "Wenn die angehakten Personen weg sind"], ["ha", "Home Assistant entscheidet"]],
    D.rules.presenceMode, (v) => save("api/admin/rules", { presenceMode: v }).then((r) => { D.rules = r.rules; renderCalls(); }));
  $("#awayPersons").hidden = D.rules.presenceMode !== "people";
  personChecks($("#awayPersons"), "awayPersons", D.rules, "api/admin/rules");
  radios($("#awayCallMode"), [["last", "Wer zuletzt gegangen ist"], ["all", "Alle mit Häkchen „Anrufe“"]], D.rules.awayCallMode,
    (v) => save("api/admin/rules", { awayCallMode: v }));
  personChecks($("#awayFallback"), "awayFallback", D.rules, "api/admin/rules");
  personChecks($("#awayAlso"), "awayAlso", D.rules, "api/admin/rules");
  const ev = $("#eventList"); ev.innerHTML = "";
  for (const [kind, e] of Object.entries(D.events)) {
    const on = h("input", { type: "checkbox", checked: e.enabled !== false });
    const lbl = h("input", { value: e.label || "", placeholder: D.builtinLabels[kind] || kind });
    const upd = () => save("api/admin/events", { [kind]: { label: lbl.value, enabled: on.checked } });
    on.onchange = lbl.onchange = upd;
    const own = !D.builtinLabels[kind];
    const del = own ? h("button", { class: "sec small", title: "Ereignis löschen", onclick: () => confirm(`Ereignis „${e.label || kind}“ löschen?`) &&
      save("api/admin/events", { [kind]: null }).then((r) => { D.events = r.events; renderCalls(); }) }, "Löschen") : h("span", {});
    ev.append(h("div", { class: "item" }, on, h("span", {}), h("div", { class: "meta" }, lbl, h("div", { class: "id" }, kind)), del));
  }
  $("#btnAddEvent").onclick = async () => {
    const kind = $("#newEventKind").value.trim().toLowerCase().replace(/[^a-z0-9_]+/g, "_").replace(/^_+|_+$/g, "");
    if (!kind) return alert("Bitte einen kurzen Namen eintragen, z. B. waschmaschine_fertig");
    if (D.events[kind]) return alert("Dieses Ereignis gibt es schon.");
    const r = await save("api/admin/events", { [kind]: { label: $("#newEventLabel").value.trim(), enabled: true } });
    D.events = r.events; $("#newEventKind").value = ""; $("#newEventLabel").value = ""; renderCalls();
  };
  // Ruhezeit: welche Ereignisse als Mitteilung kommen dürfen
  const nk = $("#notifyKinds"); nk.innerHTML = "";
  const kinds = [...new Set([...Object.keys(D.events), "guard", "task"])];
  for (const kind of kinds) {
    const onNow = (D.rules.notifyKinds || []).includes(kind);
    nk.append(h("button", { class: "chip" + (onNow ? " on" : ""), onclick: () => {
      const set = new Set(D.rules.notifyKinds || []); onNow ? set.delete(kind) : set.add(kind);
      save("api/admin/rules", { notifyKinds: [...set] }).then((r) => { D.rules = r.rules; renderCalls(); });
    } }, ((D.events[kind] && D.events[kind].label) || D.builtinLabels[kind] || kind)));
  }
  renderWatchPicker();
}

// ---------- Home Guard (Alarm) ----------
// Handy und kleines Tablet: immer nur ein Bereich, umschalten per Tipp oben oder durch Wischen nach links/rechts
let GTEIL = "alarm";
function guardTeil(name) {
  GTEIL = name || GTEIL;
  $$("#guardTeile [data-gt]").forEach((b) => b.classList.toggle("on", b.dataset.gt === GTEIL)); $$(".guardgrid [data-teil]").forEach((c) => c.classList.toggle("da", c.dataset.teil === GTEIL));
}
$$("#guardTeile [data-gt]").forEach((b) => (b.onclick = () => guardTeil(b.dataset.gt)));
{ const g = $(".guardgrid"), reihe = $$("#guardTeile [data-gt]").map((b) => b.dataset.gt); let s = null;
  g.addEventListener("touchstart", (e) => { const t = e.touches[0]; s = e.touches.length > 1 || e.target.closest("input:not([type=checkbox]),select,textarea") ? null : [t.clientX, t.clientY]; }, { passive: true });
  g.addEventListener("touchend", (e) => { if (!s || !matchMedia("(max-width:1120px)").matches) return; const t = e.changedTouches[0], dx = t.clientX - s[0], dy = t.clientY - s[1]; s = null;
    if (Math.abs(dx) < 60 || Math.abs(dy) > Math.abs(dx) * .6) return; const n = reihe[reihe.indexOf(GTEIL) + (dx < 0 ? 1 : -1)]; if (n) guardTeil(n); }, { passive: true }); }
guardTeil();
function renderGuard() {
  const s = D.guard;
  $("#guardState").textContent = { off: "Unscharf", away: "Scharf – abwesend", night: "Scharf – Nacht", vacation: "Scharf – Urlaub" }[s.mode] || s.mode;
  $("#guardState").closest(".card").classList.toggle("armed", s.mode !== "off");
  const gk = $("#guardState").closest(".card"), gs = $(".gshield"); gk.dataset.modus = s.mode;
  if (window.HCFilm && !gs.querySelector("canvas")) { gs.innerHTML = '<canvas aria-hidden="true"></canvas>'; gs.firstChild.dataset.mv = (typeof HOME !== "undefined" && HOME?.bewegt?.("u:guard")) || 50; HCHome.drei(gs.firstChild, guardBild(), () => ({ on: D.guard?.mode !== "off", mode: D.guard?.mode || "off", alarm: guardAlarm() })); }
  $$("[data-arm]").forEach((b) => b.classList.toggle("on", b.dataset.arm === s.mode));
  $$("[data-arm]").forEach((b) => (b.onclick = async () => { await save("api/admin/guard", { mode: b.dataset.arm }); reload(); }));
  if (ENT) options($("#sentSiren"), [...entOf("siren."), ...entOf("switch."), ...entOf("light.")].map((e) => [e.id, e.name]), s.siren);
  $$("[data-sent]").forEach((el) => {
    const key = el.dataset.sent;
    if (el.type === "checkbox") el.checked = !!s[key]; else el.value = s[key] || "";
    el.onchange = () => save("api/admin/guard", { [key]: el.type === "checkbox" ? el.checked : el.value });
  });
  drawGuardHistory();
  renderGuardZones();
}


// Alarm-Verlauf: wie lange behalten, einzelne Einträge oder alles löschen
let guardMehr = 20;
function drawGuardHistory() {
  const s = D.guard, box = $("#guardHistory"), now = s.historyDays ?? 90, n = s.history.length; box.innerHTML = "";
  const tu = async (p) => { try { D.guard = (await post("api/admin/guard", p)).guard; } catch (e) { alert(e.message); } drawGuardHistory(); };
  const steps = [[7, "1 Woche"], [30, "1 Monat"], [90, "3 Monate"], [180, "6 Monate"], [365, "1 Jahr"], [0, "Für immer"]];
  if (!steps.some(([d]) => d === now)) steps.splice(steps.findIndex(([d]) => d > now || d === 0), 0, [now, now + " Tage"]);
  box.append(h("div", { class: "keeprow" }, h("span", {}, h("b", {}, "Wie lange behalten?"), h("small", { class: "muted", style: "display:block" }, "Ältere Einträge löscht Home Control von selbst.")),
    h("div", { class: "seg keepseg" }, ...steps.map(([d, t]) => h("button", { class: d === now ? "on" : "", onclick: () => { if (d === now) return; if (d && (!now || d < now) && s.history.some((x) => Date.now() - new Date(x.at) > d * 864e5) && !confirm(`Einträge, die älter als ${t} sind, werden jetzt gelöscht. Weiter?`)) return; tu({ historyDays: d }); } }, t)))));
  if (!n) { box.append(h("p", { class: "muted" }, "Noch nichts passiert.")); return; }
  const L = h("div", { class: "gverlauf" });
  for (const x of s.history.slice(0, guardMehr)) L.append(h("div", {}, h("time", {}, new Date(x.at).toLocaleString(document.documentElement.lang || "de", { day: "2-digit", month: "2-digit", year: "2-digit", hour: "2-digit", minute: "2-digit" })), h("span", {}, x.text), h("button", { class: "x", title: "Eintrag löschen", "aria-label": "Eintrag löschen", onclick: () => tu({ clearHistory: x.at }) }, "×")));
  box.append(L, h("div", { class: "chips" }, n > guardMehr ? h("button", { class: "sec small", onclick: () => { guardMehr += 50; drawGuardHistory(); } }, "Mehr anzeigen") : null,
    h("button", { class: "sec small", onclick: () => { if (confirm("Den ganzen Alarm-Verlauf löschen? Das lässt sich nicht rückgängig machen.")) tu({ clearHistory: true }); } }, "Alles löschen"), h("span", { class: "muted small" }, n + (n === 1 ? " Eintrag" : " Einträge"))));
}

// ---------- Aufgaben ----------
// ---------- Gedächtnis (nur Admin): Liste, einzeln auswählen und löschen, Aufbewahrungsdauer ----------
let brainOnlyErr = false;
// Speicher: wie viel Platz braucht was, wie weit reicht es zurück – und einen frei wählbaren Zeitraum löschen
const SPEICHER = { gespraeche: ["Gespräche im Chat", "Was gefragt und geantwortet wurde"], befehle: ["Gelernte Befehle", "Zeitpunkt: zuletzt benutzt"], termine: ["Vergangene Termine", "Nur aus Kalendern, die in Home Control liegen. Laufende Serien und Geburtstage bleiben."], erinnerungen: ["Erledigte Erinnerungen", "Offene bleiben"], papierkorb: ["Papierkorb des Kalenders", "Danach nicht mehr zurückzuholen"], fotos: ["Fotos an Terminen", "Nur die Fotos, nicht die Termine"], alarm: ["Verlauf von Home Guard", "Alarme und Meldungen"], zugriffe: ["Anmelde-Protokoll", "Wer sich wann angemeldet hat"], protokoll: ["Server-Protokoll", "Technische Meldungen"], kopien: ["Kopien verbundener Kalender", "Kommen von selbst wieder"], bilder: ["Bilder von Räumen und Geräten", "Änderst du bei den Räumen und Geräten"], rest: ["Einstellungen und Rest", "Braucht Home Control zum Arbeiten"] };
const groesse = (b) => { const [n, e] = b < 1000 ? [b, "Byte"] : b < 1e6 ? [b / 1000, "KB"] : b < 1e9 ? [b / 1e6, "MB"] : [b / 1e9, "GB"]; return n.toLocaleString(document.documentElement.lang || "de", { maximumFractionDigits: n < 10 && b >= 1000 ? 1 : 0 }) + " " + e; };
async function renderSpeicher() {
  const box = $("#speicherBox"); if (!box) return; let s; try { s = await api("api/admin/speicher"); } catch (e) { box.textContent = e.message; return; }
  const tag = (x) => (x ? new Date(x).toLocaleDateString(document.documentElement.lang || "de", { day: "numeric", month: "short", year: "numeric" }) : "–"), an = new Set(), kasten = [], tagvor = (jahre) => { const d = new Date(); d.setFullYear(d.getFullYear() - jahre); return localDay(d); };
  const localDay = (d) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`, alt = s.bereiche.map((b) => b.von).filter(Boolean).sort()[0];
  const von = h("input", { type: "date" }), bis = h("input", { type: "date" }), meld = h("p", { class: "muted", role: "status" }), los = h("button", { class: "sec danger", disabled: true }, "Löschen");
  const zeile = (id, bytes, n, vonT, wahl) => { const [t, u] = SPEICHER[id], c = wahl ? h("input", { type: "checkbox", disabled: !n, "aria-label": t }) : null; if (c) { kasten.push(c); c.onchange = () => { c.checked ? an.add(id) : an.delete(id); neu(); } ; }
    return h("label", { class: "spz" + (wahl ? "" : " fest") }, c || h("span", {}), h("span", { class: "grow" }, h("b", {}, t), h("small", { class: "muted" }, u)), h("span", { class: "spg" }, h("b", {}, groesse(bytes)), n == null ? null : h("small", { class: "muted" }, n === 1 ? "1 Eintrag" : `${n} Einträge`), vonT ? h("small", { class: "muted" }, `seit ${tag(vonT)}`) : null)); };
  let nr = 0, letzte = null; const neu = async () => { const m = ++nr; los.disabled = true; los.textContent = "Löschen"; letzte = null; if (!an.size) return (meld.textContent = "Hake oben an, was du löschen möchtest."); if (!bis.value) return (meld.textContent = "Wähle dazu einen Zeitraum."); if (von.value && von.value > bis.value) return (meld.textContent = "Das Ende liegt vor dem Anfang.");
    try { const r = await post("api/admin/speicher", { bereiche: [...an], von: von.value, bis: bis.value, probe: true }); if (m !== nr) return; letzte = r; meld.textContent = r.n ? `${r.n === 1 ? "1 Eintrag" : `${r.n} Einträge`} in diesem Zeitraum, zusammen ${groesse(r.bytes)}.` : "In diesem Zeitraum gibt es nichts zu löschen."; los.disabled = !r.n; los.textContent = r.n ? "Endgültig löschen" : "Löschen"; } catch (e) { if (m === nr) meld.textContent = e.message; } };
  von.onchange = bis.onchange = () => { knopf.forEach((b) => b.classList.remove("on")); neu(); };
  const knopf = [["Älter als 1 Jahr", 1], ["Älter als 2 Jahre", 2], ["Älter als 3 Jahre", 3], ["Älter als 5 Jahre", 5], ["Alles bis heute", 0]].map(([t, j]) => { const b = h("button", { onclick: () => { von.value = ""; bis.value = tagvor(j); knopf.forEach((x) => x.classList.toggle("on", x === b)); neu(); } }, t); return b; });
  los.onclick = async () => { if (!letzte || !confirm(`${letzte.n === 1 ? "1 Eintrag" : `${letzte.n} Einträge`} endgültig löschen? Das lässt sich nicht rückgängig machen.`)) return; los.disabled = true; try { const r = await post("api/admin/speicher", { bereiche: [...an], von: von.value, bis: bis.value, probe: false }); await renderSpeicher(); $("#speicherBox [role=status]").textContent = `Gelöscht: ${r.n === 1 ? "1 Eintrag" : `${r.n} Einträge`}, ${groesse(r.bytes)} frei geworden.`; renderBrain(); } catch (e) { meld.textContent = e.message; } };
  const groesste = Math.max(1, s.gesamt); box.replaceChildren(
    h("div", { class: "tiles brainstats" }, h("div", { class: "tile" }, h("span", {}, "Belegt"), h("b", { class: "stat" }, groesse(s.gesamt))), h("div", { class: "tile" }, h("span", {}, "Noch frei"), h("b", { class: "stat" }, s.frei == null ? "–" : groesse(s.frei))), h("div", { class: "tile" }, h("span", {}, "Reicht zurück bis"), h("b", { class: "stat" }, tag(alt)))),
    h("div", { class: "spl" }, ...s.bereiche.map((b) => zeile(b.id, b.bytes, b.n, b.von, true)), ...s.sonst.map((b) => zeile(b.id, b.bytes, null, null, false))),
    h("div", { class: "keeprow" }, h("span", {}, h("b", {}, "Zeitraum löschen"), h("small", { class: "muted", style: "display:block" }, "Oben anhaken, was weg soll, dann den Zeitraum wählen. „Von“ darf leer bleiben, dann zählt alles ab dem Anfang.")), h("div", { class: "seg keepseg" }, ...knopf), h("div", { class: "spd" }, h("label", {}, h("small", {}, "Von"), von), h("label", {}, h("small", {}, "Bis"), bis)), meld, los));
  neu();
}
async function renderBrain() {
  const box = $("#brainBox"); if (!box) return;
  let b; try { b = await api("api/admin/brain"); } catch (e) { box.textContent = e.message; return; }
  box.innerHTML = "";
  const upd = (p) => save("api/admin/brain", p).then(renderBrain);
  const tog = h("input", { type: "checkbox", checked: b.enabled });
  tog.onchange = () => upd({ enabled: tog.checked });
  // Wie lange behalten? Ein Tipp genügt; kürzer als bisher fragt nach, weil dann etwas vergessen wird
  const now = b.keepMonths || 0, steps = [[1, "1 Monat"], [3, "3 Monate"], [6, "6 Monate"], [12, "1 Jahr"], [24, "2 Jahre"], [60, "5 Jahre"], [0, "Für immer"]];
  if (!steps.some(([m]) => m === now)) steps.splice(steps.findIndex(([m]) => m > now || m === 0), 0, [now, now + " Monate"]);
  const keep = h("div", { class: "seg keepseg" }, ...steps.map(([m, n]) => h("button", { class: m === now ? "on" : "", onclick: () => { if (m === now) return; if (m && (!now || m < now) && !confirm(`Alles, was älter als ${n} ist (und seitdem nicht benutzt wurde), wird jetzt vergessen. Weiter?`)) return; upd({ keepMonths: m }); } }, n)));
  box.append(h("label", { class: "row" }, h("span", { class: "grow" }, `Befehle lernen (nach dem ${b.learnAfter}. gleichen Mal)`), tog),
    h("div", { class: "keeprow" }, h("span", {}, h("b", {}, "Wie lange behalten?"), h("small", { class: "muted", style: "display:block" }, "Älteres, das nicht mehr benutzt wurde, vergisst Home Control von selbst.")), keep),
    h("div", { class: "tiles brainstats" },
      h("div", { class: "tile" }, h("span", {}, "Gelernt"), h("b", { class: "stat" }, String(b.items.length))),
      h("div", { class: "tile" }, h("span", {}, "Ohne KI erledigt"), h("b", { class: "stat" }, String(b.uses), h("small", {}, "×"))),
      h("div", { class: "tile" }, h("span", {}, "Gespart (geschätzt)"), h("b", { class: "stat" }, b.tokensSaved >= 1000 ? (b.tokensSaved / 1000).toFixed(0) + "k" : String(b.tokensSaved), h("small", {}, "Tokens")))));

  // Liste mit Auswahl-Kästchen + „Ausgewählte löschen“
  const listBox = (title, hint, rows, keyOf, render, del, extra) => {
    const chosen = new Set();
    const btn = h("button", { class: "sec small danger", disabled: true }, "Ausgewählte löschen");
    const all = h("input", { type: "checkbox", title: "Alle auswählen" });
    const boxes = [];
    const sync = () => { btn.disabled = !chosen.size; btn.textContent = chosen.size ? `${chosen.size} löschen` : "Ausgewählte löschen"; all.checked = rows.length && chosen.size === rows.length; };
    all.onchange = () => { boxes.forEach(([c, k]) => { c.checked = all.checked; all.checked ? chosen.add(k) : chosen.delete(k); }); sync(); };
    btn.onclick = () => { if (confirm(`${chosen.size} Einträge endgültig löschen?`)) del([...chosen]); };
    const wrap = h("div", { class: "bsec" }, h("div", { class: "rhead" }, rows.length ? h("label", { class: "chk", title: "Alle auswählen" }, all) : null, h("h3", { class: "grow" }, title), extra || null, rows.length ? btn : null));
    if (hint) wrap.append(h("p", { class: "muted" }, hint));
    if (!rows.length) wrap.append(h("p", { class: "muted" }, "Noch leer – sobald hier etwas steht, kannst du es mit Häkchen auswählen und löschen."));
    for (const r of rows) {
      const k = keyOf(r), c = h("input", { type: "checkbox" });
      c.onchange = () => { c.checked ? chosen.add(k) : chosen.delete(k); sync(); };
      boxes.push([c, k]);
      wrap.append(render(r, c));
    }
    return wrap;
  };
  const when = (iso) => iso ? new Date(iso).toLocaleString("de-DE", { day: "2-digit", month: "2-digit", year: "2-digit", hour: "2-digit", minute: "2-digit" }) : "";
  const act = (it) => it.actions.map((a) => `${entName(a.args.entity_id)} → ${({ turn_on: "an", turn_off: "aus", toggle: "umschalten", open_cover: "auf", close_cover: "zu" })[a.args.service] || a.args.service}`).join(", ");

  box.append(listBox("💬 Gelernte Befehle", b.items.length ? null : "Noch nichts gelernt. Sag z. B. zweimal „Licht im Flur an“ – ab dem dritten Mal geht es ohne KI. Schlösser, Alarm und Sätze wie „mach es wieder an“ lernt es nie.",
    b.items, (it) => it.phrase, (it, c) => {
      const t = h("input", { type: "checkbox", checked: it.enabled !== false });
      t.onchange = () => save("api/admin/brain", { phrase: it.phrase, itemEnabled: t.checked });
      return h("div", { class: "bline" + (it.fails ? " bad" : "") }, h("label", { class: "chk" }, c),
        h("div", { class: "meta" }, h("div", {}, h("b", {}, "„" + it.phrase + "“")),
          h("div", { class: "id" }, `${act(it)} · ${it.uses || 0}× benutzt · gelernt ${when(it.at)}${it.lastUsed ? " · zuletzt " + when(it.lastUsed) : ""}`),
          it.fails ? h("div", { class: "berr" }, `⚠️ ${it.fails}× Fehler, zuletzt: ${it.lastError}`) : null),
        h("label", { class: "chk" }, t, "aktiv"));
    }, (keys) => upd({ removePhrases: keys })));

  if (b.pending.length) box.append(listBox("⏳ Wird gerade gelernt", "Einmal gehört – beim nächsten gleichen Mal ist es gelernt.", b.pending, (it) => it.phrase,
    (it, c) => h("div", { class: "bline" }, h("label", { class: "chk" }, c), h("div", { class: "meta" }, h("div", {}, "„" + it.phrase + "“"), h("div", { class: "id" }, act(it) + " · " + when(it.at)))),
    (keys) => upd({ removePhrases: keys })));

  const errBtn = h("button", { class: "chip" + (brainOnlyErr ? " on" : ""), onclick: () => { brainOnlyErr = !brainOnlyErr; renderBrain(); } }, "nur Fehler");
  const hist = b.history.filter((x) => !brainOnlyErr || x.failed);
  box.append(listBox(`🗂️ Gespräche (${b.historyCount})`, "Was im Chat gesagt wurde und was Home Control geantwortet hat. Rot = dabei ging etwas schief, ⚡ = aus dem Gedächtnis ohne KI.",
    hist, (x) => x.id, (x, c) => h("div", { class: "bline" + (x.failed ? " bad" : "") }, h("label", { class: "chk" }, c),
      h("div", { class: "meta" }, h("div", {}, x.memory ? "⚡ " : "", h("b", {}, x.text)), h("div", { class: "id" }, `${when(x.at)}${x.by ? " · " + x.by : ""}`), h("div", { class: "brep" }, "→ " + x.reply))),
    (keys) => upd({ removeHistory: keys }), errBtn));
}
function renderTasks() {
  renderBrain(); renderSpeicher();
  const box = $("#taskList"); box.innerHTML = "";
  if (!D.tasks.length) box.append(h("p", { class: "muted" }, "Keine offenen Aufgaben. Sag im Chat z. B. „Erinnere mich um 18 Uhr an die Wäsche“."));
  for (const t of D.tasks) {
    box.append(h("div", { class: "item" }, h("span", {}, t.repeat ? "🔁" : "⏱"), h("span", {}),
      h("div", { class: "meta" }, h("div", {}, t.label), h("div", { class: "id" },
        [t.personName, t.repeat === "daily" ? "täglich" : t.repeat === "weekdays" ? "werktags" : null,
          t.expiresAt ? "verfällt " + new Date(t.expiresAt).toLocaleString("de-DE") : null].filter(Boolean).join(" · "))),
      h("button", { class: "sec small", onclick: () => save("api/admin/task-cancel", { id: t.id }).then(reload) }, "Löschen")));
  }
}

// ---------- Einstellungen ----------
// Modell-Auswahl: Listen kommen vom Anbieter („Neueste Modelle laden“), die aktuelle Wahl bleibt immer in der Liste.
let MODELS = null;
const MODEL_OWNER = { gemini: "Gemini", geminiLive: "Gemini", geminiTts: "Gemini", claude: "Claude", openai: "OpenAI" };
function fillModelSelects(root) {
  $$("select[data-models]", root || document).forEach((sel) => {
    const key = sel.getAttribute("data-set"), cur = D.settings[key] || "", kind = sel.dataset.models;
    const full = ((MODELS || {})[kind] || []).slice(), rec = ((MODELS || {}).recommended || {})[key];
    const list = full.slice();
    if (cur && !list.some((m) => m.id === cur)) list.unshift({ id: cur, name: cur });
    sel.innerHTML = "";
    if (!list.length) sel.append(h("option", { value: "" }, "– erst „Neueste Modelle laden“ –"));
    for (const m of list) {
      const label = (m.id === rec ? "★ " : "") + (m.name && m.name !== m.id ? m.name : m.id.replace(/^models\//, ""))
        + (m.preview ? " · Vorschau" : "");
      sel.append(h("option", { value: m.id, selected: m.id === cur, title: m.desc || "" }, label));
    }
    sel.value = cur;
    // Erklärung unter der Auswahl: was das gewählte Modell kann
    const row = sel.closest("label");
    let info = row.nextElementSibling;
    if (!info || !info.classList.contains("mdesc")) { info = h("small", { class: "mdesc muted" }); row.after(info); }
    const show = () => {
      const m = list.find((x) => x.id === sel.value);
      let t = (m && m.desc ? m.desc : "") + (m && m.name && m.name !== m.id ? ` (Kennung: ${m.id.replace(/^models\//, "")})` : "");
      if (sel.value && sel.value === rec) t = "★ Empfehlung für diesen Zweck. " + t;
      else if (rec) t += (t ? " " : "") + "Empfohlen wäre: " + rec.replace(/^models\//, "") + ".";
      if (!full.length) t = `Nur das eingestellte Modell ist bekannt. Für die ganze Liste ${MODEL_OWNER[kind]}-Schlüssel eintragen und „Neueste Modelle laden“ drücken.`;
      info.textContent = t;
      sel.title = t;
    };
    sel.addEventListener("change", show);
    show();
  });
}
// Hörprobe: Beispielsatz wählen oder eigenen Text schreiben, dann mit der gewählten Stimme abspielen
const VOICE_SAMPLES = [
  ["Begrüßung", "Hallo, ich bin Home Control. Wie kann ich dir helfen?"],
  ["Wetter", "Guten Morgen! Draußen sind es gerade 4 Grad, später kommt etwas Sonne raus."],
  ["Durchsage", "Achtung: Das Essen ist fertig. Bitte alle in die Küche kommen."],
  ["Haus", "Im Wohnzimmer sind es 21 Grad. Soll ich das Licht etwas dimmen?"],
  ["Gute Nacht", "Gute Nacht! Alle Türen sind zu, die Lichter sind aus und Home Guard ist an."],
];
function bindVoiceTests(root) {
  $$(".vtest", root).forEach((box) => {
    const sel = $(".vpreset", box), txt = $(".vtext", box), btn = $(".vplay", box), st = $(".vstate", box);
    if (!sel.options.length) {
      for (const [n, t] of VOICE_SAMPLES) sel.append(h("option", { value: t }, n));
      sel.append(h("option", { value: "" }, "✏️ Eigener Text"));
      txt.value = VOICE_SAMPLES[0][1];
    }
    sel.onchange = () => { if (sel.value) txt.value = sel.value; else { txt.value = ""; txt.focus(); } };
    btn.onclick = async () => {
      const voice = D.settings[box.dataset.voice] || "Kore";
      btn.disabled = true; st.className = "vstate muted"; st.textContent = "Stimme " + voice + " wird erzeugt …";
      try {
        const r = await save("api/admin/voicetest", { text: txt.value, voice });
        const a = new Audio("data:audio/wav;base64," + r.audio);
        await a.play();
        st.textContent = "▶ " + voice;
        a.onended = () => { st.textContent = ""; };
      } catch (e) { st.className = "vstate warnc"; st.textContent = e.message; } finally { btn.disabled = false; }
    };
  });
}
// Lokale KI: Modell-Auswahl (die aktuelle Wahl bleibt immer in der Liste)
let LOCAL_MODELS = [];
function fillLocalModels() {
  const sel = $("#localModelSel"); if (!sel) return;
  const cur = D.settings.localModel || "", list = LOCAL_MODELS.slice();
  if (cur && !list.some((m) => m.id === cur)) list.unshift({ id: cur, name: cur });
  sel.innerHTML = "";
  if (!list.length) sel.append(h("option", { value: "" }, "– erst „Modelle abrufen“ –"));
  for (const m of list) sel.append(h("option", { value: m.id }, m.name || m.id));
  sel.append(h("option", { value: "__own" }, "✏️ Anderen Namen eingeben …"));
  sel.value = cur;
}
// Karte „Adressen“: lokal und remote an einer Stelle, mit Prüfung
const ADR_TEXT = { ok: ["okc", "Home Control antwortet"], abgelaufen: ["warnc", "Das Zertifikat ist abgelaufen. Meist gehört die Adresse dann zu einem anderen Gerät."], zertifikat: ["warnc", "Das Zertifikat passt nicht zu dieser Adresse."],
  anders: ["warnc", "Hier antwortet ein anderes Gerät, nicht Home Control."], aus: ["warnc", "Keine Antwort"], ungueltig: ["warnc", "Das ist keine gültige Adresse."] };
function renderAdressen() {
  const k = $("#adrKarte"), F = (n) => $(`[data-adr="${n}"]`, k), st = (n, c, t) => { const e = $(`[data-st="${n}"]`, k); e.className = c || "muted"; e.textContent = t; }; let A = {};
  const zeig = (r) => {
    A = r; if (r.settings) D.settings = r.settings;
    for (const n of ["lokal", "remote", "sicher"]) { if (document.activeElement !== F(n)) F(n).value = r[n]; st(n, "", ""); }
    if (!r.sicher && r.sicherAuto) st("sicher", "okc", "Schon da: Home Assistant hat eine sichere Adresse.");
    if (!r.app) st("remote", "warnc", "Die iPhone-App kann diese Adresse nicht benutzen. Sie braucht http:// und denselben Port wie zu Hause.");
    const g = $("#adrGesehen"), neu = r.gesehen && r.gesehen !== r.remote; g.hidden = !neu; g.innerHTML = "";
    if (neu) g.append(h("span", {}, "Zuletzt von unterwegs benutzt:"), " ", h("b", { "data-noi18n": "" }, r.gesehen), " ", h("button", { class: "sec small", onclick: () => sichern("remote", r.gesehen) }, "Übernehmen"));
  };
  const sichern = async (n, v) => { try { zeig(await post("api/admin/adressen", { [n]: v })); F(n).value = A[n]; } catch (e) { st(n, "warnc", e.message); } };
  for (const n of ["lokal", "remote", "sicher"]) F(n).onchange = () => sichern(n, F(n).value);
  // Antwortet der Server sich selbst nicht (Tailscale im Container), fragt zusätzlich dieser Browser
  const frage = async (adresse) => {
    const r = await post("api/admin/adressen/pruefen", { adresse });
    if (r.stand !== "aus") return r;
    try { const x = await (await fetch(adresse + "/health", { signal: AbortSignal.timeout(5000) })).json(); if (x.ok && x.engine === "node") return { stand: "ok" }; } catch {}
    return r;
  };
  $("#adrPruefen").onclick = async (e) => {
    const b = e.currentTarget; b.disabled = true;
    await Promise.all(["lokal", "remote"].map(async (n) => {
      const a = A[n] || (n === "lokal" ? A.automatisch : ""); if (!a) return;
      st(n, "", "Prüfe …"); try { const [c, t] = ADR_TEXT[(await frage(a)).stand] || ADR_TEXT.aus; st(n, c, t); } catch (x) { st(n, "warnc", x.message); }
    }));
    b.disabled = false;
  };
  api("api/admin/adressen").then(zeig).catch((e) => st("lokal", "warnc", e.message));
}
function renderSettings() {
  const sec = $('[data-page="settings"]');
  renderAdressen();
  $$("select.voices", sec).forEach((s) => { if (!s.options.length) for (const v of VOICES) s.append(h("option", { value: v }, v)); });
  if (ENT) options($("#ttsPlayer"), entOf("media_player.").map((e) => [e.id, e.name]), D.settings.ttsPlayer);
  else loadEntities().then(() => options($("#ttsPlayer"), entOf("media_player.").map((e) => [e.id, e.name]), D.settings.ttsPlayer));
  fillModelSelects(sec);
  fillLocalModels();
  bindInputs(sec, "data-set", D.settings, (p) => save("api/admin/settings", p).then((r) => { D.settings = r.settings; if (/logout|personPics/.test(Object.keys(p)[0])) { HCKonto.laden(); HOME?.laden?.(); } }));
  if (!MODELS) api("api/admin/models").then((m) => { MODELS = m; fillModelSelects(sec); }).catch(() => {});
  bindVoiceTests(sec);
  const lsel = $("#localModelSel");
  if (lsel) lsel.addEventListener("change", async () => {
    if (lsel.value !== "__own") return;
    const name = (prompt("Name des Modells (wie in Ollama/LM Studio), z. B. qwen3:8b", D.settings.localModel || "") || "").trim();
    if (name) { const r = await save("api/admin/settings", { localModel: name }); D.settings = r.settings; }
    fillLocalModels();
  });
  const bl = $("#btnLocalModels");
  if (bl) bl.onclick = async () => {
    const st = $("#localModelsState"); bl.disabled = true; st.className = "muted"; st.textContent = "frage nach …";
    try {
      const r = await save("api/admin/localmodels", { url: D.settings.localUrl });
      LOCAL_MODELS = r.list || [];
      st.className = LOCAL_MODELS.length ? "okc" : "warnc";
      st.textContent = LOCAL_MODELS.length ? `✅ ${LOCAL_MODELS.length} Modelle gefunden – unten auswählen` : "Dort ist noch kein Modell installiert.";
      fillLocalModels();
      if (!D.settings.localModel && LOCAL_MODELS[0]) { const r2 = await save("api/admin/settings", { localModel: LOCAL_MODELS[0].id }); D.settings = r2.settings; fillLocalModels(); }
    } catch (e) { st.className = "warnc"; st.textContent = e.message; } finally { bl.disabled = false; }
  };
  const bm = $("#btnModels");
  if (bm) bm.onclick = async () => {
    bm.disabled = true; const st = $("#modelsState"); st.className = ""; st.textContent = "lade …";
    try {
      MODELS = await save("api/admin/models", { provider: "all" });
      const errs = Object.entries(MODELS.errors || {});
      const n = ["claude", "gemini", "openai"].reduce((a, k) => a + ((MODELS[k] || []).length), 0);
      st.className = errs.length ? "warnc" : "okc";
      st.textContent = n ? `✅ ${n} Modelle geladen` + (errs.length ? " · " + errs.map(([k, v]) => k + ": " + v).join(" · ") : "")
        : "Keine Modelle – bitte zuerst einen Schlüssel eintragen.";
      fillModelSelects(sec);
    } catch (e) { st.className = "warnc"; st.textContent = e.message; } finally { bm.disabled = false; }
  };
  $$("[data-secret]", sec).forEach((el) => {
    el.value = "";
    el.onchange = async () => { if (!el.value) return; await save("api/admin/settings", { [el.dataset.secret]: el.value }); el.value = ""; reload(); };
  });
  for (const k of ["geminiKey", "anthropicKey", "openaiKey", "haToken", "localKey"]) {
    const st = $("#" + k + "State"); if (!st) continue;
    const ks = (D.keyStatus || {})[k];
    st.className = "";
    const has = (x) => !!D.settings[x + "Set"];
    if (!D.settings[k + "Set"]) {
      st.textContent = "– fehlt";
      if (k === "openaiKey" && (has("anthropicKey") || has("geminiKey"))) { st.textContent = "– nicht nötig, Claude oder Gemini ist schon eingerichtet"; st.className = "muted"; }
      else if (k === "anthropicKey" && D.settings.useHaAi) { st.textContent = "– für Automationen nicht nötig (Claude von Home Assistant)"; st.className = "muted"; }
      else if (k === "localKey") { st.textContent = "– meist nicht nötig"; st.className = "muted"; }
    }
    else if (ks && ks.ok === true) { st.textContent = "✅ gültig"; st.className = "okc"; }
    else if (ks && ks.ok === false) { st.textContent = "❌ ungültig – " + ks.error; st.className = "warnc"; }
    else st.textContent = ks ? "✓ gesetzt (" + ks.error + ")" : "✓ gesetzt";
  }
  const hst = $("#haAiState");
  if (hst) api("api/admin/haai").then((r) => {
    const cur = (r.list || []).find((x) => x.id === r.use);
    hst.className = cur ? "okc" : "";
    hst.textContent = cur ? "✅ " + cur.name : "– in Home Assistant keine KI gefunden";
  }).catch(() => { hst.textContent = ""; });
  const chk = $("#btnCheckKeys");
  if (chk) chk.onclick = async () => {
    chk.disabled = true; chk.textContent = "Prüfe …";
    try { const r = await save("api/admin/checkKeys", {}); D.keyStatus = r.keyStatus; } finally { chk.disabled = false; chk.textContent = "Schlüssel jetzt prüfen"; }
    renderSettings();
  };
  radios($("#aiProvider"), [["gemini", "Gemini"], ["claude", "Claude"], ["openai", "OpenAI"], ["local", "Lokal"]], D.settings.aiProvider,
    (v) => save("api/admin/settings", { aiProvider: v }).then(reload));
  $("#haInfo").textContent = D.addon && !D.settings.haUrl ? "Als Add-on automatisch verbunden – hier nichts nötig." : (D.ha.live ? "✓ verbunden" : "Adresse und langlebigen Token eintragen (Profil → Sicherheit → Langlebige Zugangs-Token).");
  $("#haFields").hidden = D.addon && !D.settings.haUrl;
  $("#btnShowSecret").onclick = async (ev) => { const r = await api("api/admin/secret"); ev.target.replaceWith(h("span", { class: "secret" }, r.apiSecret)); };
}

// ---------- Protokoll ----------
// ---------- Protokoll: farbig, mit Suche und Filter ----------
let LOG = [], logKind = "all";
const LOG_KINDS = [["all", "Alles"], ["err", "⚠️ Fehler"], ["guard", "🛡️ Home Guard"], ["call", "📞 Anrufe"], ["ctl", "💡 Schalten"], ["ai", "🧠 KI"]];
function logKindOf(line) {
  if (/fehler|error|failed|nicht erreichbar|abgelehnt/i.test(line)) return "err";
  if (/\[(HOME GUARD|WACH|ALARM)/.test(line)) return "guard";
  if (/\[(TELEFON|ANRUF|PUSH|MITTEILUNG)/.test(line)) return "call";
  if (/\[(STEUERN|SCHLOSS|LICHT|KLIMA)/.test(line)) return "ctl";
  if (/\[(CHAT|KI|GEDÄCHTNIS|AUFGABE)/.test(line)) return "ai";
  return "other";
}
function drawLog() {
  const box = $("#log"), q = ($("#logSearch").value || "").toLowerCase();
  box.innerHTML = "";
  const lines = LOG.filter((l) => (logKind === "all" || logKindOf(l) === logKind) && (!q || l.toLowerCase().includes(q)));
  if (!lines.length) box.append(h("p", { class: "muted" }, "Keine passenden Einträge."));
  for (const l of lines) {
    const m = l.match(/^(\d{4}-\d\d-\d\d) (\d\d:\d\d:\d\d) (\[[^\]]+\])?\s*(.*)$/);
    box.append(h("div", { class: "lline " + logKindOf(l) }, h("span", { class: "lt" }, m ? m[2] : ""), m?.[3] ? h("span", { class: "lk" }, m[3].slice(1, -1)) : null, h("span", { class: "lm" }, m ? m[4] : l)));
  }
}
async function loadLog() {
  try { LOG = (await api("api/admin/log")).log.slice().reverse(); } catch (e) { LOG = ["Fehler: " + e.message]; }
  radios($("#logKind"), LOG_KINDS, logKind, (v) => { logKind = v; drawLog(); });
  drawLog();
}
$("#btnLog").onclick = loadLog;
$("#logSearch").oninput = drawLog;

async function reload() { D = await api("api/admin/overview"); renderAll(); }
document.body.append(h("datalist", { id: "areas" }));
load().then(() => { const t = location.hash.slice(1); if (t && $(`section[data-page="${t}"]`)) showTab(t); });
setInterval(() => { if (!document.hidden && D && TAB === "overview" && !document.activeElement.matches("input,select")) reload(); }, 20000);


// ---------- Mikrofon im Browser ----------
// Browser geben das Mikrofon nur auf sicheren Seiten (https) frei. Zu Hause läuft Home Control meistens über http: Dann zeigt dieses Fenster, was trotzdem geht.
const mikroDa = () => !!(window.isSecureContext && navigator.mediaDevices?.getUserMedia && window.MediaRecorder);
function mikroHilfe(feld, gesperrt = false) {
  const ua = navigator.userAgent, handy = /iPhone|iPad|Android/.test(ua) || (/Mac/.test(ua) && navigator.maxTouchPoints > 1);
  const wie = handy ? "Tippe in das Textfeld und dann auf der Tastatur auf das Mikrofon." : /Windows/.test(ua) ? "Klicke in das Textfeld und drücke die Windows-Taste und H." : /Mac/.test(ua) ? "Klicke in das Textfeld und drücke die Mikrofon-Taste (F5)." : "";
  const zeile = (i, t, u) => `<i>${HCHome.ic(i)}</i><div><b>${t}</b><small>${u}</small></div>`;
  const w = HCHome.blatt("Sprechen statt tippen", gesperrt ? "Das Mikrofon ist gesperrt. Klicke neben der Adresse auf das Symbol und erlaube es für diese Seite." : "Der Browser gibt das Mikrofon nur auf einer sicheren Seite frei. Deine Adresse beginnt mit http.",
    `<div class="lkliste kmenue">${wie ? `<button class="lkz g" data-feld>${zeile("mic", "Mit der Tastatur diktieren", wie)}</button>` : ""}<a class="lkz g" data-sicher target="_blank" rel="noopener" hidden>${zeile("lock", "Sichere Seite öffnen", "Dort geht das Mikrofon direkt. Beim ersten Mal meldest du dich dort an.")}</a>${gesperrt || window.HCApp ? "" : `<button class="lkz g" data-weg>${zeile("book", "Sichere Seite einrichten", "Über Nabu Casa, Tailscale oder einen Proxy-Manager im Heimnetz. So geht es Schritt für Schritt.")}</button>`}</div>`);
  const n = w.querySelector("[data-weg]"); if (n) n.onclick = () => { HCHome.schliess(); showHelp("mikrofon"); };
  const k = w.querySelector("[data-feld]"), s = w.querySelector("[data-sicher]"); if (k) k.onclick = () => { HCHome.schliess(); feld?.focus(); };
  if (!gesperrt && !window.HCApp) api("api/admin/sicher").then((r) => { if (/^https:\/\//.test(r?.url || "")) { s.href = r.url; s.hidden = false; } }).catch(() => {});
}
const aufnahme = (stream) => { const type = ["audio/webm;codecs=opus", "audio/ogg;codecs=opus", "audio/mp4"].find((t) => MediaRecorder.isTypeSupported?.(t)); return new MediaRecorder(stream, { audioBitsPerSecond: 32000, ...(type ? { mimeType: type } : {}) }); };
// Hört mit, bis nach dem Sprechen kurz Ruhe ist (oder spätestens nach 15 s), und ruft dann „ende“
let mikroTon = null;
function bisStille(stream, laeuft, ende) {
  try {
    mikroTon = mikroTon || new AudioContext(); mikroTon.resume?.(); const an = mikroTon.createAnalyser(); mikroTon.createMediaStreamSource(stream).connect(an);
    const buf = new Uint8Array(an.fftSize), t0 = Date.now(); let ruhe = 0, sprach = false;
    const tick = () => {
      if (!laeuft()) return;
      an.getByteTimeDomainData(buf); let laut = 0; for (const v of buf) laut = Math.max(laut, Math.abs(v - 128));
      const jetzt = Date.now(); if (laut > 12) { sprach = true; ruhe = 0; } else if (sprach && !ruhe) ruhe = jetzt;
      if ((sprach && ruhe && jetzt - ruhe > 1300) || jetzt - t0 > 15000) return ende();
      requestAnimationFrame(tick);
    };
    tick();
  } catch { setTimeout(() => laeuft() && ende(), 8000); }
}

// ---------- Sprechen & Schreiben (für Wandtablet / Browser) ----------
(() => {
  const root = $("#talk"); if (!root) return;
  const panel = $("#talkPanel"), logBox = $("#talkLog"), mic = $("#talkMic"), txt = $("#talkText"), spk = $("#talkSpeak");
  let rec = null, chunks = [], hist = [], busy = false;
  spk.checked = localStorage.getItem("hc_talk_speak") !== "0";
  spk.onchange = () => localStorage.setItem("hc_talk_speak", spk.checked ? "1" : "0");
  const roomSel = $("#talkRoom");
  const fillRooms = () => { if (roomSel.options.length > 1) return; loadEntities().then(() => { for (const a of ENT?.areas || []) roomSel.append(h("option", { value: a, selected: a === localStorage.getItem("hc_talk_room") }, a)); }).catch(() => {}); };
  roomSel.onfocus = fillRooms; setTimeout(fillRooms, 3000);
  roomSel.onchange = () => localStorage.setItem("hc_talk_room", roomSel.value);
  const say = (who, text, cls = "") => { if (logBox.querySelector("p.muted")) logBox.innerHTML = ""; logBox.append(h("div", { class: "tl " + who + " " + cls }, text)); logBox.scrollTop = 1e9; };
  const open = () => { panel.hidden = false; root.classList.add("open"); };
  const close = () => { panel.hidden = true; root.classList.remove("open"); };
  $("#talkClose").onclick = close;
  // Beim Wechsel auf einen anderen Reiter geht der Chat zu (sonst bleibt das Fensterchen überall stehen)
  window.addEventListener("hashchange", () => { if (!busy && !(rec && rec.state === "recording")) close(); });
  async function send(payload) {
    busy = true; mic.classList.add("busy"); const wait = h("div", { class: "tl hv wait" }, "…"); logBox.append(wait);
    try {
      const r = await post("api/admin/voice-command", { ...payload, history: hist.slice(-8), speak: spk.checked, room: localStorage.getItem("hc_talk_room") || null });
      wait.remove();
      if (r.heard && payload.audio) say("me", r.heard);
      say("hv", (r.fromMemory ? "⚡ " : "") + r.reply);
      if (r.heard) hist.push({ role: "user", text: r.heard }, { role: "assistant", text: r.reply });
      if (r.audio) { const a = new Audio("data:audio/wav;base64," + r.audio); a.play().catch(() => {}); }
    } catch (e) { wait.remove(); say("hv", "Fehler: " + e.message, "err"); }
    busy = false; mic.classList.remove("busy");
  }
  const sendText = () => { const t = txt.value.trim(); if (!t || busy) return; txt.value = ""; say("me", t); send({ text: t }); };
  $("#talkSend").onclick = sendText;
  txt.onkeydown = (e) => { if (e.key === "Enter") sendText(); };
  function stop() { if (rec && rec.state === "recording") rec.stop(); }
  async function start() {
    let stream;
    try { stream = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: true, noiseSuppression: true } }); }
    catch (e) { return e.name === "NotFoundError" ? say("hv", "Kein Mikrofon gefunden.", "err") : mikroHilfe(txt, true); }
    chunks = [];
    rec = aufnahme(stream);
    rec.ondataavailable = (e) => e.data.size && chunks.push(e.data);
    rec.onstop = async () => {
      stream.getTracks().forEach((t) => t.stop()); mic.classList.remove("rec");
      const blob = new Blob(chunks, { type: rec.mimeType || "audio/webm" });
      if (blob.size < 1500) return say("hv", "Das war zu kurz – nochmal bitte.", "err");
      const b64 = await new Promise((res) => { const fr = new FileReader(); fr.onload = () => res(String(fr.result).split(",")[1]); fr.readAsDataURL(blob); });
      send({ audio: b64, type: blob.type });
    };
    rec.start(); mic.classList.add("rec");
    bisStille(stream, () => rec?.state === "recording", stop);
  }
  mic.onclick = () => {
    open();
    if (busy) return;
    if (rec && rec.state === "recording") return stop();
    if (!mikroDa()) return mikroHilfe(txt);
    start();
  };
  // nur zeigen, wenn man angemeldet ist (Hauptbereich sichtbar)
  const app = $("#app"), sync = () => (root.hidden = !app || app.hidden);
  sync(); if (app) new MutationObserver(sync).observe(app, { attributes: true, attributeFilter: ["hidden"] });
})();

// Neue Version eingespielt? Dann lädt sich die offene Seite von selbst neu (sonst läuft bis zum Neuladen der alte Stand).
(() => {
  const mine = (document.getElementById("sub")?.textContent || "").replace(/^Version\s*/, "").trim();
  if (!mine) return;
  const busy = () => document.querySelector("dialog[open]") || /^(INPUT|TEXTAREA|SELECT)$/.test(document.activeElement?.tagName || "");
  const check = async () => {
    if (document.hidden) return;
    try {
      const v = (await (await fetch("health", { cache: "no-store" })).json()).version;
      if (v && v !== mine) { if (busy()) return; location.reload(); }
    } catch { /* Server startet gerade neu – später nochmal */ }
  };
  setInterval(check, 60000);
  document.addEventListener("visibilitychange", () => { if (!document.hidden) check(); });
})();

// ---------- Fotos von Personen (ein Foto pro Person, überall genutzt) ----------
// Bild-Adresse mit Login-Schlüssel – oder "" wenn die Person kein Bild hat
function avatarSrc(p) { return p?.avatar ? p.avatar + "&token=" + encodeURIComponent(token) : ""; }
// Bild quadratisch aus der Mitte schneiden, auf 512 px verkleinern, als JPEG
function toJpeg(file) {
  return new Promise((ok, bad) => {
    const img = new Image(); const u = URL.createObjectURL(file);
    img.onload = () => {
      const s = Math.min(img.naturalWidth, img.naturalHeight), c = document.createElement("canvas"); c.width = c.height = 512;
      c.getContext("2d").drawImage(img, (img.naturalWidth - s) / 2, (img.naturalHeight - s) / 2, s, s, 0, 0, 512, 512);
      URL.revokeObjectURL(u); ok(c.toDataURL("image/jpeg", 0.85));
    };
    img.onerror = () => { URL.revokeObjectURL(u); bad(new Error("Dieses Bild kann ich nicht öffnen.")); }; img.src = u;
  });
}
// Kamera (capture) oder Fotoauswahl öffnen → JPEG als data-URL
function pickPhoto(capture) {
  return new Promise((ok) => {
    const inp = document.createElement("input"); inp.type = "file"; inp.accept = "image/*"; if (capture) inp.setAttribute("capture", "user");
    inp.onchange = async () => { if (!inp.files[0]) return ok(null); try { ok(await toJpeg(inp.files[0])); } catch (e) { alert(e.message); ok(null); } };
    inp.click();
  });
}
// Foto-Knöpfe für eine Person (Personen-Seite)
function personPhotoButtons(p, done) {
  const up = async (data) => { if (data === null && !confirm(`Foto von ${p.name} entfernen?`)) return; try { await post("api/admin/person/photo", { id: p.id, data }); done(); } catch (e) { alert(e.message); } };
  return h("span", { class: "pphoto" },
    h("button", { class: "sec small", title: "Am Handy/Tablet öffnet sich die Kamera", onclick: async () => { const d = await pickPhoto(true); if (d) up(d); } }, "📷 Foto machen"),
    h("button", { class: "sec small", onclick: async () => { const d = await pickPhoto(false); if (d) up(d); } }, "🖼️ Bild wählen"),
    p.avatar ? h("button", { class: "sec small", title: "Eigenes Foto entfernen", onclick: () => up(null) }, "✕") : "");
}

// ---------- Regler, der sich am Handy gut fassen lässt ----------
// Große Fläche statt kleinem Punkt. Mit dem Finger verschiebt man den Wert vom jetzigen Stand aus (kein Sprung auf laut),
// senkrechtes Wischen scrollt weiter die Seite. Mit der Maus wie gewohnt: klicken springt, ziehen regelt.
function easyRange(input) {
  const w = h("span", { class: "easyr" }, input);
  const min = Number(input.min || 0), max = Number(input.max || 100), step = Number(input.step) || 1;
  const fire = (type) => input.dispatchEvent(new Event(type));
  const set = (v) => { v = Math.max(min, Math.min(max, min + Math.round((v - min) / step) * step)); if (Number(input.value) !== v) { input.value = v; fire("input"); return true; } return false; };
  let id = null, x0 = 0, v0 = 0, moved = false, changed = false, touch = false;
  const at = (e) => { const r = w.getBoundingClientRect(); return min + Math.max(0, Math.min(1, (e.clientX - r.left) / r.width)) * (max - min); };
  w.addEventListener("pointerdown", (e) => {
    if (input.disabled || e.button > 0) return;
    e.stopPropagation(); id = e.pointerId; x0 = e.clientX; v0 = Number(input.value); moved = changed = false; touch = e.pointerType === "touch";
    try { w.setPointerCapture(id); } catch {}
    input.dispatchEvent(new PointerEvent("pointerdown")); w.classList.add("drag");
    if (!touch) { moved = true; changed = set(at(e)); e.preventDefault(); input.focus({ preventScroll: true }); }
  });
  w.addEventListener("pointermove", (e) => {
    if (e.pointerId !== id) return;
    if (!moved && Math.abs(e.clientX - x0) < 4) return;
    moved = true;
    changed = set(touch ? v0 + ((e.clientX - x0) / w.getBoundingClientRect().width) * (max - min) : at(e)) || changed;
  });
  const end = (e) => {
    if (e.pointerId !== id) return; id = null; w.classList.remove("drag");
    if (e.type === "pointerup" && !moved) { const t = at(e), lim = (max - min) * 0.05; changed = set(v0 + Math.max(-lim, Math.min(lim, t - v0))); }   // kurzer Tipp = kleiner Schritt
    if (e.type === "pointercancel" && !moved) return;
    if (changed) fire("change");
  };
  w.addEventListener("pointerup", end); w.addEventListener("pointercancel", end);
  w.addEventListener("click", (e) => e.stopPropagation());
  w.addEventListener("dblclick", () => { if (!touch) fire("dblclick"); });
  return w;
}

// ---------- Hauptregler für eine Gruppe (wie bei Sonos) ----------
// Zeigt den Durchschnitt der Zimmer. Ziehen verschiebt alle Zimmer um denselben Betrag – vom Stand beim Anfassen aus,
// die Abstände zwischen den Zimmern bleiben. Ganz nach links = alle aus. Sendet schon beim Ziehen (alle 200 ms).
// input: <input type=range min=0 max=1000>, members: [{id, volume}], onPaint(stufe), hold(): Neuzeichnen kurz aussetzen
// onBoxes({ box: stufe }): die Regler der einzelnen Zimmer laufen sofort mit
function groupVolume(input, entity, members, { onPaint, hold, onBoxes } = {}) {
  const toVol = (p) => Math.round(p / 10), toPos = (v) => Math.round(Math.max(0, v) * 10);
  const list = members.filter((m) => m.volume != null), wish = (m) => m.wish ?? m.volume;   // wish: Stufe, die eine Box hätte, wenn sie nicht bei 0/100 anstieße
  const avg = (l) => (l.length ? Math.round(l.reduce((a, m) => a + m.volume, 0) / l.length) : 0);
  const clamp = (v) => Math.max(0, Math.min(100, Math.round(v)));
  let base = null, baseAvg = avg(list), timer = null, lastSent = null;
  input.value = toPos(baseAvg);
  const paint = () => { input.style.setProperty("--v", input.value / 10 + "%"); onPaint?.(toVol(input.value), input.value / 1000); };
  const grab = () => { if (!base) { base = Object.fromEntries(list.map((m) => [m.id, wish(m)])); baseAvg = avg(list); } };
  const now = () => { const delta = toVol(input.value) - baseAvg, zero = Number(input.value) === 0; return { delta, zero, lv: (id) => (zero ? 0 : clamp(base[id] + delta)) }; };
  const boxes = () => { if (base && onBoxes) { const n = now(); onBoxes(Object.fromEntries(list.map((m) => [m.id, n.lv(m.id)]))); } };
  const apply = () => {
    if (!base) return;
    const { delta, zero } = now();
    const key = delta + "|" + zero; if (key === lastSent) return; lastSent = key;
    post("api/admin/music", { entity, action: "groupVolume", value: delta, base, zero }).catch((e) => alert(e.message));
  };
  const settle = () => { if (!base) return; const n = now(); for (const m of list) { const w = base[m.id] + n.delta, l = n.lv(m.id); m.volume = l; if (w !== l) m.wish = w; else delete m.wish; } };
  input.addEventListener("pointerdown", (ev) => { ev.stopPropagation(); grab(); hold?.(); });
  input.addEventListener("input", () => { grab(); hold?.(); paint(); boxes(); clearTimeout(timer); timer = setTimeout(apply, 200); });
  input.addEventListener("change", () => { clearTimeout(timer); apply(); settle(); hold?.(); base = null; lastSent = null; });
  paint();
  return { avg: baseAvg };
}
