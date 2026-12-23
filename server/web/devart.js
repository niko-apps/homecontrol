// Home Control – © 2026 Niko.T (github.com/niko-apps) · MIT-Lizenz
// Gezeichnete, animierte Gerätebilder („echte Geräte statt Symbole“) und die leuchtenden Bedienelemente dazu.
//   devArt(kind, st)   → <div class="devart"> mit SVG. kind: light, climate, vacuum, camera, speaker, vinyl, cover, weather, generic
//                         st: { on, level (0..1), mode ("cool"/"heat"/…), color, condition (HA-Wetter), image (eigenes Foto) }
//   dotBar(pct, onSet, opts) → Punkte-Regler (antippen oder ziehen), leuchtet orange (Licht) oder in opts.color
//   glowSwitch(on, onToggle) → leuchtender Schalter
//   weatherFx(el, condition) → Regen / Schnee / Gewitter als Animation über ein Element legen
"use strict";
let DEVART_N = 0;

function devArt(kind, st = {}) {
  const box = document.createElement("div");
  box.className = "devart da-" + kind + (st.on ? " on" : "");
  // Eigenes Foto: freigestellt wirkt es mit weichem Schatten und Leuchten passend zum Zustand
  if (st.image) {
    box.classList.add("photo");
    const glow = document.createElement("i"); glow.className = "daglow";
    glow.style.opacity = st.on ? String(0.25 + 0.75 * (st.level ?? 1)) : "0";
    if (st.color) glow.style.setProperty("--gc", st.color);
    const img = document.createElement("img"); img.src = st.image.startsWith("http") || st.image.startsWith("/") ? st.image : "images/" + st.image; img.alt = ""; img.loading = "lazy";
    box.append(glow, img);
    if (kind === "climate" && st.on) box.append(airWaves(st.mode));
    return box;
  }
  const u = "da" + ++DEVART_N, lvl = Math.max(0, Math.min(1, st.level ?? (st.on ? 1 : 0)));
  const svg = (inner, vb = "0 0 80 80") => `<svg viewBox="${vb}" aria-hidden="true">${inner}</svg>`;
  const A = {
    light: () => {
      const g = st.on ? 0.15 + 0.95 * lvl : 0, c = st.color || "#ff9f2e";
      return svg(`<defs>
        <radialGradient id="${u}g"><stop offset="0" stop-color="#ffe2a8"/><stop offset=".25" stop-color="${c}" stop-opacity=".8"/><stop offset="1" stop-color="${c}" stop-opacity="0"/></radialGradient>
        <linearGradient id="${u}s" x1="0" x2="1"><stop offset="0" stop-color="#0c0b0b"/><stop offset=".4" stop-color="#3b3735"/><stop offset=".55" stop-color="#4a4542"/><stop offset="1" stop-color="#0c0b0b"/></linearGradient>
        <radialGradient id="${u}b" cx="50%" cy="40%"><stop offset="0" stop-color="#fff6dc"/><stop offset=".5" stop-color="${st.on ? "#ffc35a" : "#6b6259"}"/><stop offset="1" stop-color="${st.on ? "#c46b00" : "#2a2622"}"/></radialGradient></defs>
        <line x1="40" y1="-6" x2="40" y2="20" stroke="#2c2826" stroke-width="2"/>
        <ellipse cx="40" cy="56" rx="42" ry="36" fill="url(#${u}g)" opacity="${g.toFixed(2)}" class="daflick"/>
        <path d="M12 46 Q14 20 40 18 Q66 20 68 46Z" fill="url(#${u}s)"/><ellipse cx="40" cy="46" rx="28" ry="4.5" fill="#100e0d"/>
        <ellipse cx="40" cy="50" rx="8" ry="7" fill="url(#${u}b)"/>
        <path d="M22 38 Q26 26 36 22" stroke="rgba(255,255,255,.22)" stroke-width="2" fill="none"/>`);
    },
    climate: () => svg(`<defs>
        <linearGradient id="${u}a" x1="0" x2="0" y1="0" y2="1"><stop offset="0" stop-color="#fdfdfc"/><stop offset=".65" stop-color="#e3e5e6"/><stop offset="1" stop-color="#a9aeb1"/></linearGradient>
        <linearGradient id="${u}f" x1="0" x2="0" y1="0" y2="1"><stop offset="0" stop-color="#cfd3d5"/><stop offset="1" stop-color="#868c90"/></linearGradient></defs>
        <path d="M3 26 Q3 20 10 20 H70 Q77 20 77 26 V40 Q77 47 68 48 H12 Q3 47 3 40Z" fill="url(#${u}a)"/>
        <path d="M5 24 Q8 21 14 21 H66 Q72 21 75 24" stroke="#fff" stroke-width="2" fill="none" opacity=".9"/>
        <path d="M9 44 Q40 51 71 44 L69 50 Q40 56 11 50Z" fill="url(#${u}f)"/>
        <rect x="58" y="27" width="12" height="4" rx="2" fill="#1d2a33"/>
        <circle cx="64" cy="37" r="1.4" fill="${st.on ? (st.mode === "heat" ? "#ff8a3d" : "#39c2ff") : "#8a9095"}"${st.on ? ' class="dablink"' : ""}/>
        <text x="8" y="31" font-size="4.2" font-family="Helvetica,Arial,sans-serif" font-weight="700" fill="#1f5fa8" letter-spacing=".3">DAIKIN</text>`),
    vacuum: () => svg(`<defs>
        <radialGradient id="${u}v" cx="40%" cy="30%"><stop offset="0" stop-color="#4b4744"/><stop offset=".7" stop-color="#151312"/><stop offset="1" stop-color="#050404"/></radialGradient>
        <linearGradient id="${u}r" x1="0" x2="0" y1="0" y2="1"><stop offset="0" stop-color="#5c5653"/><stop offset="1" stop-color="#121010"/></linearGradient></defs>
        <ellipse cx="40" cy="54" rx="34" ry="11" fill="#000" opacity=".45"/>
        <ellipse cx="40" cy="46" rx="34" ry="13" fill="url(#${u}r)"/><ellipse cx="40" cy="42" rx="34" ry="13" fill="url(#${u}v)"/>
        <rect x="31" y="31" width="18" height="5" rx="2.5" fill="#2a2725"/><ellipse cx="40" cy="31" rx="9" ry="3.5" fill="#3d3936"/>
        <circle cx="40" cy="46" r="1.6" fill="${st.on ? "#3ef2d0" : "#5b5552"}"/>
        <g class="${st.on ? "daspin" : ""}" style="transform-box:fill-box;transform-origin:center" opacity=".55"><path d="M13 45V59M6 52H20M8 47L18 57M18 47L8 57" stroke="#bbb" stroke-width=".8"/></g>`),
    camera: () => svg(`<defs>
        <radialGradient id="${u}d" cx="40%" cy="30%"><stop offset="0" stop-color="#5a5654"/><stop offset=".6" stop-color="#1c1a19"/><stop offset="1" stop-color="#090808"/></radialGradient>
        <radialGradient id="${u}l" cx="35%" cy="35%"><stop offset="0" stop-color="#6aa0ff"/><stop offset=".35" stop-color="#14243f"/><stop offset="1" stop-color="#000"/></radialGradient></defs>
        <ellipse cx="40" cy="20" rx="30" ry="7" fill="#22201f"/><rect x="10" y="15" width="60" height="7" rx="3" fill="#1b1817"/>
        <path d="M14 21 Q14 62 40 62 Q66 62 66 21Z" fill="url(#${u}d)"/>
        <ellipse cx="40" cy="41" rx="11" ry="10" fill="#050505"/><circle cx="40" cy="41" r="7" fill="url(#${u}l)"/><circle cx="37" cy="38" r="1.8" fill="#cfe1ff" opacity=".9"/>
        ${st.on ? '<circle cx="54" cy="31" r="1.6" fill="#ff3b30" class="dablink"/>' : ""}
        <path d="M20 25 Q22 49 34 57" stroke="rgba(255,255,255,.18)" stroke-width="2" fill="none"/>`),
    speaker: () => svg(`<defs>
        <linearGradient id="${u}p" x1="0" x2="1"><stop offset="0" stop-color="#d9d9d7"/><stop offset=".35" stop-color="#ffffff"/><stop offset=".7" stop-color="#f1f1ef"/><stop offset="1" stop-color="#bdbdbb"/></linearGradient>
</defs>
        <ellipse cx="40" cy="74" rx="20" ry="3.5" fill="#000" opacity=".45"/>
        <rect x="21" y="6" width="38" height="68" rx="10" fill="url(#${u}p)"/>
        <rect x="23" y="18" width="34" height="52" rx="7" fill="#f4f4f2"/>
        <g stroke="#a2a2a0" stroke-width="1.25" stroke-linecap="round" stroke-dasharray="0 2.6">${Array.from({ length: 19 }, (_, i) => `<path d="M26.3 ${20.6 + i * 2.6}H54"/>`).join("")}</g>
        <rect x="21" y="6" width="38" height="11" rx="8" fill="#fafaf9"/>
        <circle cx="40" cy="11.5" r="1.4" fill="${st.on ? "#3ef2d0" : "#c9c9c7"}"/><path d="M33 11.5h3M44 11.5h3" stroke="#bdbdbb" stroke-width="1"/>
        <path d="M25 20 V66" stroke="rgba(255,255,255,.7)" stroke-width="2"/>
        ${st.on ? `<g class="dawaves" fill="none" stroke="#3ef2d0" stroke-width="1.4" stroke-linecap="round"><path d="M64 34 Q68 40 64 46"/><path d="M68 30 Q74 40 68 50"/></g>` : ""}`),
    vinyl: () => svg(`<defs>
        <radialGradient id="${u}g"><stop offset="0" stop-color="#1a1a1a"/><stop offset="1" stop-color="#050505"/></radialGradient>
        <linearGradient id="${u}s" x1="0" x2="1" y1="0" y2="1"><stop offset="0" stop-color="rgba(255,255,255,0)"/><stop offset=".45" stop-color="rgba(255,255,255,.22)"/><stop offset=".55" stop-color="rgba(255,255,255,0)"/></linearGradient></defs>
        <g class="${st.on ? "daspin slow" : ""}" style="transform-box:fill-box;transform-origin:center">
        <circle cx="40" cy="40" r="36" fill="url(#${u}g)"/>
        <g fill="none" stroke="#262626" stroke-width=".6"><circle cx="40" cy="40" r="32"/><circle cx="40" cy="40" r="28"/><circle cx="40" cy="40" r="24"/><circle cx="40" cy="40" r="20"/><circle cx="40" cy="40" r="16"/></g>
        <circle cx="40" cy="40" r="11" fill="${st.color || "#e0392b"}"/><circle cx="34" cy="37" r="2" fill="#fff" opacity=".35"/><circle cx="40" cy="40" r="2" fill="#0d0b0a"/></g>
        <circle cx="40" cy="40" r="36" fill="url(#${u}s)"/>`),
    cover: () => {
      const open = lvl;
      return svg(`<rect x="10" y="8" width="60" height="64" rx="4" fill="#2a2522"/><rect x="14" y="12" width="52" height="56" rx="2" fill="#7fb6e6"/>
        <rect x="14" y="12" width="52" height="56" fill="url(#${u}sky)"/><defs><linearGradient id="${u}sky" x1="0" x2="0" y1="0" y2="1"><stop offset="0" stop-color="#9fd0ff"/><stop offset="1" stop-color="#ffd9a0"/></linearGradient></defs>
        <g>${Array.from({ length: Math.round(14 * (1 - open)) }, (_, i) => `<rect x="14" y="${12 + i * 4}" width="52" height="3.6" rx="1" fill="#cfcac4"/><rect x="14" y="${12 + i * 4 + 3}" width="52" height=".6" fill="#8e8882"/>`).join("")}</g>
        <rect x="10" y="6" width="60" height="7" rx="3" fill="#d8d3cd"/>`);
    },
    weather: () => {
      const c = st.condition || "";
      if (/night/.test(c)) return svg(`<defs><radialGradient id="${u}m" cx="40%" cy="35%"><stop offset="0" stop-color="#fffbe8"/><stop offset="1" stop-color="#c9c3a8"/></radialGradient></defs>
        <circle cx="40" cy="38" r="30" fill="#fff8d0" opacity=".12"/><circle cx="40" cy="38" r="20" fill="url(#${u}m)"/><circle cx="33" cy="33" r="3.5" fill="#b8b196" opacity=".6"/><circle cx="46" cy="44" r="2.5" fill="#b8b196" opacity=".5"/>`);
      if (/sunny/.test(c)) return svg(`<defs><radialGradient id="${u}s"><stop offset="0" stop-color="#fff3b0"/><stop offset=".55" stop-color="#ffc23a"/><stop offset="1" stop-color="#ff9a1f"/></radialGradient></defs>
        <g class="daspin slow" style="transform-box:fill-box;transform-origin:center"><circle cx="40" cy="40" r="34" fill="none" stroke="#ffcf5a" stroke-width="3" stroke-dasharray="4 7" opacity=".7"/></g><circle cx="40" cy="40" r="20" fill="url(#${u}s)"/>`);
      const sun = /partly/.test(c) ? `<circle cx="54" cy="26" r="13" fill="#ffc23a"/>` : "";
      const dark = /lightning|pouring/.test(c);
      return svg(`<defs><radialGradient id="${u}c" cx="45%" cy="30%"><stop offset="0" stop-color="${dark ? "#a9b1ba" : "#e3e8ec"}"/><stop offset="1" stop-color="${dark ? "#3f464d" : "#79828b"}"/></radialGradient></defs>${sun}
        <path d="M18 56 Q4 56 6 43 Q8 32 20 33 Q22 17 39 17 Q54 17 58 31 Q74 30 74 44 Q74 56 60 56Z" fill="url(#${u}c)"/>
        ${/lightning/.test(c) ? '<path d="M42 54 L34 68 H41 L36 80 L50 63 H43 L48 54Z" fill="#ffd84a" class="dablink"/>' : ""}`);
    },
    generic: () => svg(`<rect x="14" y="14" width="52" height="52" rx="14" fill="#2b2724"/><circle cx="40" cy="40" r="8" fill="${st.on ? "#3ef2d0" : "#5b5552"}"/>`),
  };
  box.innerHTML = (A[kind] || A.generic)();
  if (kind === "climate" && st.on) box.append(airWaves(st.mode));
  return box;
}

// Kalt- bzw. Warmluft, die aus der Klimaanlage strömt
function airWaves(mode) {
  const w = document.createElement("div"); w.className = "daair" + (mode === "heat" ? " heat" : "");
  for (let i = 0; i < 4; i++) { const s = document.createElement("i"); s.style.animationDelay = i * 0.6 + "s"; w.append(s); }
  return w;
}

// Punkte-Regler: pct 0..100. Antippen oder ziehen; onSet(neuer Wert) beim Loslassen.
function dotBar(pct, onSet, opts = {}) {
  const n = opts.dots || 20, bar = document.createElement("div");
  bar.className = "dotbar"; bar.setAttribute("role", "slider"); bar.tabIndex = 0;
  if (opts.color) bar.style.setProperty("--dc", opts.color);
  const dots = Array.from({ length: n }, () => { const s = document.createElement("span"); bar.append(s); return s; });
  let val = Math.round(pct);
  const draw = (v) => { const k = Math.round((v / 100) * n); dots.forEach((d, i) => d.classList.toggle("on", i < k)); bar.setAttribute("aria-valuenow", v); opts.onInput && opts.onInput(v); };
  const at = (x) => { const r = bar.getBoundingClientRect(); return Math.max(0, Math.min(100, Math.round(((x - r.left) / r.width) * n) * (100 / n))); };
  let drag = false;
  bar.onpointerdown = (e) => { drag = true; bar.setPointerCapture(e.pointerId); val = at(e.clientX); draw(val); };
  bar.onpointermove = (e) => { if (drag) { val = at(e.clientX); draw(val); } };
  bar.onpointerup = () => { if (!drag) return; drag = false; onSet && onSet(val); };
  bar.onkeydown = (e) => { if (e.key === "ArrowRight" || e.key === "ArrowLeft") { val = Math.max(0, Math.min(100, val + (e.key === "ArrowRight" ? 5 : -5))); draw(val); onSet && onSet(val); } };
  draw(val);
  return bar;
}

function glowSwitch(on, onToggle) {
  const s = document.createElement("button");
  s.className = "gsw" + (on ? " on" : ""); s.type = "button"; s.setAttribute("aria-pressed", on ? "true" : "false");
  s.onclick = (e) => { e.stopPropagation(); s.classList.toggle("on"); s.setAttribute("aria-pressed", s.classList.contains("on")); onToggle && onToggle(s.classList.contains("on")); };
  return s;
}

// Akku-Anzeige in Grün (5 Striche)
function batteryChip(pct) {
  const b = document.createElement("span"); b.className = "dabat" + (pct < 20 ? " low" : "");
  const i = document.createElement("i");
  for (let k = 0; k < 5; k++) { const e = document.createElement("em"); if (k >= Math.ceil(pct / 20)) e.className = "off"; i.append(e); }
  b.append(i, document.createTextNode(" " + Math.round(pct) + " %"));
  return b;
}

// Wetter-Animation über ein Element legen (Regen, Schnee, Gewitter). Vorherige Animation wird ersetzt.
function weatherFx(el, condition) {
  el.querySelector(":scope > .wfx")?.remove();
  const c = String(condition || "");
  const rain = /rain|pouring|lightning/.test(c), snow = /snow/.test(c);
  if (!rain && !snow) return;
  const fx = document.createElement("div"); fx.className = "wfx" + (/lightning/.test(c) ? " storm" : "");
  const n = snow ? 34 : /pouring/.test(c) ? 70 : 44;
  for (let i = 0; i < n; i++) {
    const d = document.createElement("i");
    const isSnow = snow && (!/rainy/.test(c) || i % 2);
    d.className = isSnow ? "flake" : "drop";
    d.style.left = Math.random() * 100 + "%";
    if (isSnow) { const s = 2 + Math.random() * 4; d.style.width = d.style.height = s + "px"; d.style.animationDuration = 3 + Math.random() * 3 + "s"; d.style.animationDelay = -Math.random() * 5 + "s"; }
    else { d.style.animationDuration = 0.55 + Math.random() * 0.4 + "s"; d.style.animationDelay = -Math.random() + "s"; d.style.opacity = 0.45 + Math.random() * 0.5; }
    fx.append(d);
  }
  if (getComputedStyle(el).position === "static") el.style.position = "relative";
  el.prepend(fx);
}

// Welches Bild passt zu welchem Gerät?
function devKind(id, deviceClass) {
  const d = String(id).split(".")[0];
  if (d === "light") return "light";
  if (d === "climate" || d === "fan") return "climate";
  if (d === "vacuum") return "vacuum";
  if (d === "camera") return "camera";
  if (d === "media_player") return "speaker";
  if (d === "cover") return "cover";
  if (d === "weather") return "weather";
  return "generic";
}

// Eigenes Foto für ein Gerät: Bild antippen → Foto wählen (oder entfernen). Tipp: Auf dem iPhone das Gerät im Foto
// lange drücken → „Motiv kopieren/teilen“, dann ist der Hintergrund schon weg und es wirkt wie ein echtes Produktbild.
function devPhotoPicker(art, entityId, hasImage, onDone) {
  art.classList.add("pickable");
  art.title = hasImage ? "Antippen: eigenes Foto ändern oder entfernen" : "Antippen: eigenes Foto für dieses Gerät";
  art.onclick = async (ev) => {
    ev.stopPropagation();
    const headers = {}; if (typeof token !== "undefined" && token) headers["x-homecontrol-token"] = token;
    if (hasImage && confirm("Eigenes Foto entfernen und wieder das gezeichnete Bild zeigen?\n(Abbrechen = neues Foto wählen)")) {
      await fetch("api/admin/image/remove", { method: "POST", headers: { ...headers, "content-type": "application/json" }, body: JSON.stringify({ entity: entityId }) });
      return onDone && onDone();
    }
    const input = document.createElement("input"); input.type = "file"; input.accept = "image/png,image/jpeg,image/webp";
    input.onchange = async () => {
      const f = input.files[0]; if (!f) return;
      if (f.size > 4_000_000) return alert("Bild zu groß (max. 4 MB)");
      const r = await fetch(`api/admin/image?key=${encodeURIComponent("dev_" + entityId)}&entity=${encodeURIComponent(entityId)}`, { method: "POST", headers: { ...headers, "content-type": f.type }, body: f });
      if (!r.ok) { const j = await r.json().catch(() => ({})); return alert(j.detail || "Das Gerät muss zuerst unter „Alle Geräte & Auswahl“ ein Häkchen haben."); }
      onDone && onDone();
    };
    input.click();
  };
}
