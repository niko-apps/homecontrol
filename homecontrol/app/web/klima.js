// Home Control – © 2026 Niko.T (github.com/niko-apps) · MIT-Lizenz
// Home Control – Klima-Karte (eigene Seite, gut fürs Tablet). Erkennt jede Klimaanlage (climate.*) aus Home Assistant.
// Ist noch keine eingebunden, läuft eine Vorschau mit simulierten Anlagen (schaltet nichts).
"use strict";
const $ = (s, el = document) => el.querySelector(s);
let token = sessionStorage.getItem("hc_token") || "";
let devices = [];          // Klimaanlagen vom Server (oder Vorschau)
let demo = false;
let current = localStorage.getItem("hc_klima_sel") || "";
let open = false;
const pending = {};        // Zieltemperatur, die gerade eingestellt wird (wartet kurz, dann senden)

async function api(path, opts = {}) {
  const headers = { "content-type": "application/json" };
  if (token) headers["x-homecontrol-token"] = token;
  const r = await fetch(path, { ...opts, headers });
  if (r.status === 401) throw Object.assign(new Error("401"), { status: 401 });
  const j = await r.json().catch(() => ({}));
  if (!r.ok) throw new Error(j.detail || j.error || r.status);
  return j;
}

const DEMO = [
  { id: "demo.schlafzimmer", name: "Klima", area: "Schlafzimmer", on: false, available: true, mode: "off", modeText: "Aus", target: 22, room: 21.4, humidity: 48,
    modes: ["off", "cool", "heat", "dry", "fan_only", "auto"], fan: "auto", fanModes: ["auto", "low", "medium", "high"], min: 16, max: 30, step: 0.5 },
  { id: "demo.wohnzimmer", name: "Klima", area: "Wohnzimmer", on: false, available: true, mode: "off", modeText: "Aus", target: 23, room: 22.1, humidity: 45,
    modes: ["off", "cool", "heat", "dry", "fan_only", "auto"], fan: "auto", fanModes: ["auto", "low", "medium", "high"], min: 16, max: 30, step: 0.5 },
];
const MODE_DE = { off: "Aus", cool: "Kühlen", heat: "Heizen", auto: "Automatik", heat_cool: "Heizen/Kühlen", dry: "Entfeuchten", fan_only: "Lüften" };
const FAN_DE = { auto: "Auto", low: "Leise", medium: "Mittel", middle: "Mittel", high: "Stark", quiet: "Flüster", turbo: "Turbo" };
const de = (n, d = 1) => n == null ? "–" : n.toLocaleString("de-DE", { minimumFractionDigits: d % 1 || n % 1 ? 1 : 0, maximumFractionDigits: 1 });

async function load() {
  try {
    const r = await api("api/admin/climate");
    $("#login").hidden = true;
    if (r.devices.length) {
      demo = false;
      devices = r.devices.map((d) => ({ ...d, modes: d.modes.map((m) => m.id), target: pending[d.id] ?? d.target }));
    } else if (!demo) { demo = true; devices = structuredClone(DEMO); }
    render();
  } catch (e) {
    if (e.status === 401) { $("#login").hidden = false; $("#cards").innerHTML = ""; $("#loginerr").textContent = token ? "Falsches Passwort." : ""; }
    else if (!devices.length) { demo = true; devices = structuredClone(DEMO); render(); }
  }
}
$("#signin").onclick = () => { token = $("#pw").value.trim(); sessionStorage.setItem("hc_token", token); load(); };
$("#pw").onkeydown = (e) => { if (e.key === "Enter") $("#signin").click(); };

async function send(d, action, value) {
  if (demo) {                                  // Vorschau: nur auf dem Bildschirm
    if (action === "power") { d.on = value; d.mode = value ? (d.lastMode || "cool") : "off"; }
    if (action === "mode") { d.mode = value; d.on = value !== "off"; if (d.on) d.lastMode = value; }
    if (action === "temp") d.target = value;
    if (action === "fan") d.fan = value;
    d.modeText = MODE_DE[d.mode] || d.mode;
    return render();
  }
  try { await api("api/admin/climate", { method: "POST", body: JSON.stringify({ entity_id: d.id, action, value }) }); }
  catch (e) { alert("Klimaanlage: " + e.message); }
  setTimeout(load, 700);
}

function setTemp(d, delta) {
  const base = pending[d.id] ?? d.target ?? 22;
  const v = Math.round(Math.min(d.max, Math.max(d.min, base + delta * d.step)) * 10) / 10;
  pending[d.id] = v; d.target = v; render();
  clearTimeout(setTemp[d.id]);
  setTemp[d.id] = setTimeout(async () => { await send(d, "temp", v); delete pending[d.id]; }, 650);
}

const ICON = `<svg viewBox="0 0 32 32" fill="none"><g class="fan" stroke="#e9e8e4" stroke-width="2.2" stroke-linecap="round">
  <path d="M16 11c0-5 4-6 5.5-4S19 11 16 11zM16 11c5 0 6 4 4 5.5S16 14 16 11zM16 11c0 5-4 6-5.5 4S13 11 16 11zM16 11c-5 0-6-4-4-5.5S16 8 16 11z" fill="#e9e8e4"/></g>
  <text x="16" y="29" text-anchor="middle" font-family="ui-monospace,Menlo,monospace" font-size="7.5" font-weight="700" fill="#e9e8e4">A/C</text></svg>`;
const ARROW = `<svg viewBox="0 0 24 24" fill="none" stroke="#e9e8e4" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M7 17 17 7M9 7h8v8"/></svg>`;
// Glänzendes Wandgerät (gezeichnet, kein Foto).
const UNIT = `<svg viewBox="0 0 400 128" aria-hidden="true"><defs>
  <linearGradient id="bd" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#2c2c30"/><stop offset=".12" stop-color="#151518"/><stop offset=".6" stop-color="#09090b"/><stop offset="1" stop-color="#202024"/></linearGradient>
  <linearGradient id="gl" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#f4f4f6" stop-opacity=".62"/><stop offset=".55" stop-color="#cfcfd4" stop-opacity=".22"/><stop offset="1" stop-color="#fff" stop-opacity="0"/></linearGradient>
  <linearGradient id="glx" x1="0" y1="0" x2="1" y2="0"><stop offset="0" stop-color="#fff" stop-opacity=".95"/><stop offset=".5" stop-color="#fff" stop-opacity=".8"/><stop offset=".7" stop-color="#fff" stop-opacity=".45"/></linearGradient>
  <mask id="mk"><rect width="400" height="128" fill="url(#glx)"/></mask>
  <linearGradient id="cap" x1="0" y1="0" x2="1" y2="0"><stop offset="0" stop-color="#6c6c72"/><stop offset=".35" stop-color="#e9e9ee"/><stop offset="1" stop-color="#58585e"/></linearGradient>
  <linearGradient id="vent" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#030304"/><stop offset="1" stop-color="#151517"/></linearGradient>
  <clipPath id="cl"><rect x="13" y="8" width="374" height="100" rx="18"/></clipPath></defs>
  <rect x="5" y="7" width="390" height="102" rx="22" fill="url(#cap)"/>
  <rect x="13" y="8" width="374" height="100" rx="18" fill="url(#bd)"/>
  <g clip-path="url(#cl)"><path d="M10 8H262C238 10 222 26 204 34C188 41 170 44 150 44H10Z" fill="url(#gl)" mask="url(#mk)"/>
    <path d="M262 8C238 10 222 26 204 34" stroke="#fff" stroke-opacity=".35" stroke-width="1" fill="none"/>
    <rect x="13" y="98" width="374" height="10" fill="#000" opacity=".35"/></g>
  <rect x="30" y="20" width="340" height="1.6" rx=".8" fill="#e6e6ea" opacity=".6"/>
  <path d="M30 84H370L364 104H36Z" fill="url(#vent)"/>
  <path d="M120 86v16M200 86v16M280 86v16" stroke="#26262a" stroke-width="1.2"/>
  <g class="flap"><rect x="38" y="99" width="324" height="5" rx="2.5" fill="#2b2b30"/></g>
  <circle class="led" cx="352" cy="72" r="2.6"/></svg>`;

function render() {
  const box = $("#cards");
  if (!devices.length) { box.innerHTML = `<div class="empty"><b>Keine Klimaanlage gefunden</b>Sobald eine in Home Assistant eingebunden ist, erscheint sie hier.</div>`; return; }
  let d = devices.find((x) => x.id === current) || devices[0];
  current = d.id;
  const heat = d.mode === "heat" || (d.mode === "auto" && d.room != null && d.target != null && d.room < d.target);
  const status = !d.available ? "Nicht erreichbar" : d.on ? (MODE_DE[d.mode] || d.modeText || "An") : "Aus";
  const card = document.createElement("section");
  card.className = "ac" + (d.on ? " on" : "") + (heat ? " heat" : "") + (open ? " open" : "") + (!d.available ? " off-line" : "");
  card.innerHTML = `${demo ? '<span class="demo">VORSCHAU · SIMULIERT</span>' : ""}
    <div class="hd"><div class="ico">${ICON}</div>
      <div class="ttl"><b>Klima</b><span><i></i>${esc(status)}</span></div>
      <button class="more" title="Betriebsart und Lüfter">${ARROW}</button></div>
    <div class="unit" title="Antippen zum Ein- und Ausschalten">${UNIT}<div class="air">${Array.from({ length: 12 }, (_, i) =>
      `<b style="left:${4 + i * 8.2}%;animation-delay:${(i * 0.37) % 1.8}s"></b>`).join("")}</div></div>
    <div class="hint">${d.on ? "zum ausschalten tippen" : "zum einschalten tippen"}</div>
    <div class="temp"><button class="minus" aria-label="Kälter">−</button>
      <div class="val"><div class="n">${d.target == null ? "–" : de(d.target)}<sup>°C</sup></div>
        <small>raum ${d.room == null ? "–" : de(d.room) + "°"}${d.humidity != null ? " · " + Math.round(d.humidity) + "%" : ""}</small></div>
      <button class="plus" aria-label="Wärmer">+</button></div>
    <div class="details"><div>
      <h4>Betriebsart</h4><div class="chips modes">${d.modes.filter((m) => m !== "off").map((m) =>
        `<button data-m="${m}" class="${d.on && d.mode === m ? "on" : ""}">${MODE_DE[m] || m}</button>`).join("")}</div>
      ${d.fanModes.length ? `<h4>Lüfter</h4><div class="chips fans">${d.fanModes.map((f) =>
        `<button data-f="${esc(f)}" class="${d.fan === f ? "on" : ""}">${FAN_DE[f] || f}</button>`).join("")}</div>` : ""}
    </div></div>
    ${devices.length > 1 ? `<div class="seg">${devices.map((x) => `<button data-id="${x.id}" class="${x.id === d.id ? "on" : ""}">${esc(x.area || x.name)}</button>`).join("")}</div>` : ""}`;
  box.replaceChildren(card);
  $(".unit", card).onclick = () => d.available && send(d, "power", !d.on);
  $(".minus", card).onclick = () => setTemp(d, -1);
  $(".plus", card).onclick = () => setTemp(d, +1);
  $(".more", card).onclick = () => { open = !open; card.classList.toggle("open", open); };
  card.querySelectorAll("[data-m]").forEach((b) => (b.onclick = () => send(d, "mode", b.dataset.m)));
  card.querySelectorAll("[data-f]").forEach((b) => (b.onclick = () => send(d, "fan", b.dataset.f)));
  card.querySelectorAll(".seg button").forEach((b) => (b.onclick = () => { current = b.dataset.id; localStorage.setItem("hc_klima_sel", current); render(); }));
}
function esc(s) { return String(s ?? "").replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]); }

load();
setInterval(() => { if (!demo && !document.hidden && !Object.keys(pending).length) load(); }, 5000);
