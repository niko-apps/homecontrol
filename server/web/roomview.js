// Home Control – © 2026 Niko.T (github.com/niko-apps) · MIT-Lizenz
// Raumansicht: ein Raum aus dem Hausmodell als 3D-Bild mit Glas-Karten für seine Geräte.
// Öffnen: (await import("./roomview.js")).openRoomView(raumId, { api, post, token, onNav })
import * as THREE from "./vendor/three-0.187/three.module.js";
import { OrbitControls } from "./vendor/three-0.187/OrbitControls.js";
import { RoomEnvironment } from "./vendor/three-0.187/RoomEnvironment.js";
import { makePiece, CATALOG, COLORS, full, footprint, suggest, tex } from "./roomfurn.js";
import { roomType, largestRect } from "./furniture3d.js";

const esc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]);
const fmt = (v, d = 1) => (Math.round(Number(v) * 10 ** d) / 10 ** d).toString().replace(".", ",");
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const H2 = Math.PI / 2, WH = 2.5, T = 0.16;
const LAMP_RE = /licht|lampe|leuchte|light|lamp|strahler|spot/i;
const ON = (d) => ["on", "open", "playing", "heat", "cool", "auto", "heat_cool", "dry", "fan_only"].includes(d?.state);

let RV = null;   // die offene Raumansicht
// sichtbare Fläche (auf Handys ohne die Browser-Leisten)
const VW = () => document.getElementById("rv")?.clientWidth || window.innerWidth;
const VH = () => document.getElementById("rv")?.clientHeight || window.innerHeight;

const ICONS = `<svg width="0" height="0" style="position:absolute"><defs>
<symbol id="rv-home" viewBox="0 0 24 24"><path d="M3 11l9-7 9 7"/><path d="M5 10v10h14V10"/></symbol>
<symbol id="rv-sofa" viewBox="0 0 24 24"><path d="M5 11V8a2 2 0 012-2h10a2 2 0 012 2v3"/><path d="M3 13a2 2 0 014 0v2h10v-2a2 2 0 014 0v5H3z"/></symbol>
<symbol id="rv-cam" viewBox="0 0 24 24"><rect x="3" y="7" width="13" height="10" rx="2"/><path d="M16 11l5-3v8l-5-3"/></symbol>
<symbol id="rv-therm" viewBox="0 0 24 24"><path d="M14 14.8V4a2 2 0 00-4 0v10.8a4 4 0 104 0z"/></symbol>
<symbol id="rv-spark" viewBox="0 0 24 24"><path d="M12 3l1.8 5.2L19 10l-5.2 1.8L12 17l-1.8-5.2L5 10l5.2-1.8z"/><path d="M19 15l.7 2 2 .7-2 .7-.7 2-.7-2-2-.7 2-.7z"/></symbol>
<symbol id="rv-shield" viewBox="0 0 24 24"><path d="M12 3l7 3v6c0 4.5-3 7.7-7 9-4-1.3-7-4.5-7-9V6z"/></symbol>
<symbol id="rv-gear" viewBox="0 0 24 24"><circle cx="12" cy="12" r="3"/><path d="M12 2v3M12 19v3M2 12h3M19 12h3M4.9 4.9l2.1 2.1M17 17l2.1 2.1M4.9 19.1L7 17M17 7l2.1-2.1"/></symbol>
<symbol id="rv-logout" viewBox="0 0 24 24"><path d="M15 4h3a2 2 0 012 2v12a2 2 0 01-2 2h-3"/><path d="M10 17l-5-5 5-5M5 12h11"/></symbol>
<symbol id="rv-back" viewBox="0 0 24 24"><path d="M15 5l-7 7 7 7"/></symbol>
<symbol id="rv-bulb" viewBox="0 0 24 24"><path d="M9 18h6M10 21h4M12 3a6 6 0 00-4 10.5c.7.7 1 1.5 1 2.5h6c0-1 .3-1.8 1-2.5A6 6 0 0012 3z"/></symbol>
<symbol id="rv-blind" viewBox="0 0 24 24"><path d="M4 4h16M5 4v12h14V4M5 8h14M5 12h14M12 16v4"/></symbol>
<symbol id="rv-run" viewBox="0 0 24 24"><circle cx="14" cy="4.5" r="1.8"/><path d="M8 21l3-6 3 3v5M6 12l3-4h5l3 4M11 15l1-7"/></symbol>
<symbol id="rv-fan" viewBox="0 0 24 24"><circle cx="12" cy="12" r="1.6"/><path d="M12 10.4c0-3 .5-6 3-6s2.5 3 0 4.5M13.6 12c3 0 6 .5 6 3s-3 2.5-4.5 0M12 13.6c0 3-.5 6-3 6s-2.5-3 0-4.5M10.4 12c-3 0-6-.5-6-3s3-2.5 4.5 0"/></symbol>
<symbol id="rv-spk" viewBox="0 0 24 24"><rect x="6" y="3" width="12" height="18" rx="6"/><circle cx="12" cy="14" r="3"/><circle cx="12" cy="7" r=".8"/></symbol>
<symbol id="rv-tv" viewBox="0 0 24 24"><rect x="3" y="5" width="18" height="12" rx="2"/><path d="M8 21h8"/></symbol>
<symbol id="rv-plug" viewBox="0 0 24 24"><path d="M9 3v5M15 3v5M6 8h12v3a6 6 0 01-12 0zM12 17v4"/></symbol>
<symbol id="rv-chair" viewBox="0 0 24 24"><path d="M7 3v9h10V3M5 12h14M7 12v9M17 12v9"/></symbol>
<radialGradient id="wSun" cx=".4" cy=".35"><stop offset="0" stop-color="#fff7b0"/><stop offset=".55" stop-color="#ffd21e"/><stop offset="1" stop-color="#f5a400"/></radialGradient>
<linearGradient id="wRay" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#ffe45c"/><stop offset="1" stop-color="#f7b500"/></linearGradient>
<linearGradient id="wCl" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#ffffff"/><stop offset="1" stop-color="#cfd6de"/></linearGradient>
<linearGradient id="wCl2" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#e9edf1"/><stop offset="1" stop-color="#a9b2bc"/></linearGradient>
<linearGradient id="wCl3" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#b8c0c9"/><stop offset="1" stop-color="#6c7580"/></linearGradient>
<linearGradient id="wDrop" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#bfe3ff"/><stop offset="1" stop-color="#3a95f0"/></linearGradient>
<linearGradient id="wMoon" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#f6f3e6"/><stop offset="1" stop-color="#c9c5b5"/></linearGradient>
<linearGradient id="wBolt" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#fff07a"/><stop offset="1" stop-color="#ffb300"/></linearGradient>
</defs></svg>`;
const ico = (n) => `<svg class="i"><use href="#rv-${n}"/></svg>`;

// ---------- Wetterbilder (eigene SVGs) ----------
const DROP = '<svg width="11" height="14" viewBox="0 0 10 14" style="vertical-align:-1px;margin-right:4px"><path d="M5 0C5 0 0 6.5 0 9a5 5 0 0 0 10 0C10 6.5 5 0 5 0z" fill="#5fb0ff"/></svg>';
const SUNI = '<svg width="13" height="13" viewBox="0 0 64 64" style="vertical-align:-1px;margin-right:4px"><circle cx="32" cy="32" r="14" fill="#ffd21e"/><g stroke="#ffd21e" stroke-width="6" stroke-linecap="round"><path d="M32 4v8M32 52v8M4 32h8M52 32h8M12 12l6 6M46 46l6 6M12 52l6-6M46 18l6-6"/></g></svg>';
const sunG = (x, y, r) => { let pts = ""; for (let i = 0; i < 24; i++) { const a = (i / 24) * Math.PI * 2, R = i % 2 ? r * 1.05 : r * 1.75; pts += `${(x + Math.cos(a) * R).toFixed(1)},${(y + Math.sin(a) * R).toFixed(1)} `; } return `<polygon points="${pts}" fill="url(#wRay)"/><circle cx="${x}" cy="${y}" r="${r}" fill="url(#wSun)"/>`; };
const moonG = (x, y, r) => `<path d="M${x + r * 0.35} ${y - r} A${r} ${r} 0 1 0 ${x + r} ${y + r * 0.45} A${r * 0.8} ${r * 0.8} 0 0 1 ${x + r * 0.35} ${y - r}Z" fill="url(#wMoon)"/>`;
const cloudG = (x, y, k, g) => `<g transform="translate(${x} ${y}) scale(${k})" fill="url(#${g || "wCl"})"><circle cx="-10" cy="2" r="9"/><circle cx="2" cy="-4" r="12.5"/><circle cx="13" cy="3" r="8"/><rect x="-18" y="2" width="38" height="10" rx="5"/></g>`;
const dropsG = (n, big) => [...Array(n)].map((_, i) => { const x = 18 + i * (28 / Math.max(1, n - 1)) + (n === 1 ? 6 : 0), y = 47 + (i % 2) * 6; return `<path d="M${x} ${y} q-4 8 0 10.5 q4 -2.5 0 -10.5z" transform="rotate(20 ${x} ${y})" fill="url(#wDrop)" ${big ? 'stroke="#2f7fd6" stroke-width=".4"' : ""}/>`; }).join("");
function icn(c, n, z = 34) {
  const body = c === 10 ? cloudG(32, 26, 1.1, "wCl2") + `<g stroke="#dfe6ee" stroke-width="3" stroke-linecap="round"><path d="M12 46h40M16 54h32"/></g>`
    : n && c <= 2 ? (c === 0 ? moonG(32, 30, 14) : moonG(22, 24, 11) + cloudG(36, 40, c === 1 ? 0.85 : 1.05))
    : c === 0 ? sunG(32, 32, 12) : c === 1 ? sunG(26, 26, 10) + cloudG(38, 42, 0.8) : c === 2 ? sunG(24, 24, 10) + cloudG(36, 40, 1.05) : c === 3 ? cloudG(24, 26, 0.75, "wCl2") + cloudG(34, 36, 1.15)
    : c === 4 ? (n ? moonG(18, 18, 9) : sunG(22, 20, 8)) + cloudG(34, 32, 1.05) + dropsG(2) : c === 5 ? cloudG(32, 30, 1.2, "wCl2") + dropsG(3) : c === 7 ? cloudG(32, 28, 1.25, "wCl3") + dropsG(5, 1)
    : c === 6 ? cloudG(32, 30, 1.2) + [22, 32, 42].map((x, i) => `<text x="${x}" y="${56 + (i % 2) * 4}" font-size="10" fill="#fff" text-anchor="middle">❄</text>`).join("")
    : c === 8 ? cloudG(32, 28, 1.25, "wCl3") + `<polygon points="34,40 26,52 32,52 28,62 40,48 34,48 38,40" fill="url(#wBolt)"/>` + dropsG(2)
    : (n ? moonG(18, 18, 9) : sunG(22, 20, 8)) + cloudG(32, 30, 0.95) + `<g fill="none" stroke="#e8f1ff" stroke-width="2.2" stroke-linecap="round"><path d="M10 48 h30 q6 0 6 -4"/><path d="M14 55 h34 q6 0 6 4"/></g>`;
  return `<svg class="wic" width="${z}" height="${z}" viewBox="0 0 64 64">${body}</svg>`;
}
const arr = (d, z = 24) => `<svg width="${z}" height="${z}" viewBox="0 0 26 26" style="vertical-align:middle;flex:none"><circle cx="13" cy="13" r="11" fill="none" stroke="rgba(255,255,255,.4)" stroke-width="2" stroke-dasharray="5 3"/><polygon points="13,3 18,20 13,16 8,20" fill="#fff" transform="rotate(${(d + 180) % 360} 13 13)"/></svg>`;
const pad = (h) => String(h).padStart(2, "0");

// ---------- Hilfen für Grundriss-Flächen ----------
function inPoly(x, y, sh) { let c = false; for (let i = 0, j = sh.length - 1; i < sh.length; j = i++) { const [xi, yi] = sh[i], [xj, yj] = sh[j]; if ((yi > y) !== (yj > y) && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi) c = !c; } return c; }
const area = (sh) => { let s = 0; for (let i = 0; i < sh.length; i++) { const [a, b] = sh[i], [c, d] = sh[(i + 1) % sh.length]; s += a * d - c * b; } return s / 2; };

export async function openRoomView(roomId, opts = {}) {
  if (RV) RV.close();
  const { api, post } = opts;
  if (!document.querySelector('link[href="roomview.css"]')) document.head.append(Object.assign(document.createElement("link"), { rel: "stylesheet", href: "roomview.css" }));
  const root = document.createElement("div");
  root.id = "rv";
  root.innerHTML = `${ICONS}<canvas class="bgc"></canvas><canvas class="gl"></canvas>
  <div class="nav lg">
    <div class="logo teal"><img src="logo.svg" alt=""></div>
    <button class="nb keep" data-nav="close" title="Zurück zum Haus">${ico("home")}</button>
    <button class="nb on" title="Raum">${ico("sofa")}</button>
    <button class="rgear keep" data-nav="cfg" title="Raum anpassen: Karten zeigen, verschieben, Größe">${ico("gear")}</button>
    <button class="nb" data-nav="tab:automations" title="Automationen">${ico("spark")}</button>
    <button class="nb" data-nav="tab:guard" title="Home Guard">${ico("shield")}</button>
    <div class="nav-sp"></div>
    <button class="nb" data-nav="tab:settings" title="Einstellungen">${ico("gear")}</button>
    <div class="ava keep" title="Angemeldet"></div>
    <button class="out keep" data-nav="logout">${ico("logout")}Abmelden</button>
  </div>
  <div class="clock"><b class="time">--:--</b><span class="wxline"></span></div>
  <div class="rooms"><button class="rarr l" title="Zurück">‹</button><div class="rlist"></div><button class="rarr r" title="Weiter">›</button></div>
  <div class="right"></div>
  <div class="strip"></div>
  <div class="hot"></div>
  <div class="pop lg" style="display:none"></div>
  <div class="fe lg"></div>
  <div class="toast lg"></div>
  <div class="back"></div>
  <div class="lg modal" data-m="light"></div><div class="lg modal" data-m="scn"></div><div class="lg modal" data-m="cfg"></div><div class="lg editbar"><span>Karten mit der Maus oder dem Finger an eine andere Stelle ziehen</span><button class="pill teal" data-done>✓ Fertig</button></div><div class="lg modal" data-m="clim"></div><div class="lg modal" data-m="mus"></div>
  <div class="lg modal" data-m="wx" style="width:min(900px,calc(100% - 24px))"></div><div class="lg modal" data-m="cam" style="width:min(900px,calc(100% - 24px))"></div>`;
  document.body.append(root);
  document.documentElement.style.overflow = "hidden";
  const $ = (s) => root.querySelector(s), $$ = (s) => [...root.querySelectorAll(s)];

  // ---------- 3D ----------
  const cv = $(".gl"), bg = $(".bgc"), bx = bg.getContext("2d");
  const R = new THREE.WebGLRenderer({ canvas: cv, antialias: true, alpha: true, preserveDrawingBuffer: true });
  R.setPixelRatio(Math.min(devicePixelRatio, 2)); R.setSize(VW(), VH(), false);
  R.toneMapping = THREE.ACESFilmicToneMapping; R.toneMappingExposure = 1.12; R.outputColorSpace = THREE.SRGBColorSpace;
  R.shadowMap.enabled = true; R.shadowMap.type = THREE.PCFSoftShadowMap;
  const S = new THREE.Scene();
  const pm = new THREE.PMREMGenerator(R); S.environment = pm.fromScene(new RoomEnvironment(), 0.04).texture; S.environmentIntensity = 0.3;
  const cam = new THREE.PerspectiveCamera(30, VW() / VH(), 0.1, 200);
  const ctl = new OrbitControls(cam, cv);
  ctl.enableDamping = true; ctl.dampingFactor = 0.08; ctl.minPolarAngle = 0.35; ctl.maxPolarAngle = 1.2; ctl.enablePan = false;
  S.add(new THREE.HemisphereLight(0xf2f4f8, 0x2a2c30, 0.6));
  const key = new THREE.DirectionalLight(0xfff6ec, 0.75); key.castShadow = true; key.shadow.mapSize.set(2048, 2048); key.shadow.bias = -0.0005; key.shadow.radius = 4; S.add(key, key.target);
  let G = null;           // alles vom aktuellen Raum
  const st = { model: null, room: null, floor: null, cx: 0, cy: 0, pieces: [], saved: false, walls: [], lights: [], rollos: [], hot: [], flick: [],
    clim: [], music: null, wx: null, sel: null, popFor: null, furn: false, dirty: false, hidden: new Set(), byId: new Map() };
  const P = (x, y) => [x - st.cx, y - st.cy];         // Plan-Meter → Welt (X, Z)

  function disposeTree(o) { o.traverse((m) => { if (m.isMesh) { m.geometry.dispose(); (Array.isArray(m.material) ? m.material : [m.material]).forEach((x) => x.dispose()); } }); }
  const day = () => { const h = new Date().getHours(); return h >= 8 && h < 17; };
  function outsideTex() {
    const c = document.createElement("canvas"); c.width = 512; c.height = 420; const x = c.getContext("2d");
    let sd = 7; const rnd = () => ((sd = (sd * 16807) % 2147483647) / 2147483647);
    if (day()) {
      const g = x.createLinearGradient(0, 0, 0, 420); g.addColorStop(0, "#9cc6ee"); g.addColorStop(0.7, "#d6e8f6"); g.addColorStop(1, "#b7c9a8"); x.fillStyle = g; x.fillRect(0, 0, 512, 420);
      x.fillStyle = "rgba(255,255,255,.75)"; for (let i = 0; i < 9; i++) { x.beginPath(); x.ellipse(rnd() * 512, 40 + rnd() * 140, 40 + rnd() * 50, 12 + rnd() * 10, 0, 0, 7); x.fill(); }
      x.fillStyle = "#6d8a5c"; for (let i = 0; i < 14; i++) { x.beginPath(); x.arc(rnd() * 512, 400 - rnd() * 40, 30 + rnd() * 30, 0, 7); x.fill(); }
    } else {
      const g = x.createLinearGradient(0, 0, 0, 420); g.addColorStop(0, "#0b1630"); g.addColorStop(0.6, "#1d3460"); g.addColorStop(1, "#3a4e7a"); x.fillStyle = g; x.fillRect(0, 0, 512, 420);
      for (let i = 0; i < 60; i++) { const px = rnd() * 512, py = 230 + rnd() * 190, r = 2 + rnd() * 7, gg = x.createRadialGradient(px, py, 0, px, py, r * 2.5), cc = rnd() < 0.5 ? "255,226,180" : "170,210,255"; gg.addColorStop(0, `rgba(${cc},.85)`); gg.addColorStop(1, `rgba(${cc},0)`); x.fillStyle = gg; x.beginPath(); x.arc(px, py, r * 2.5, 0, 7); x.fill(); }
      x.fillStyle = "#0a0f1c"; for (let px = 0; px < 512; px += 38) { const hh = 40 + rnd() * 120; x.fillRect(px, 420 - hh, 30, hh); }
    }
    const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t;
  }
  let laceT = null;
  function lace() {
    if (laceT) return laceT;
    const c = document.createElement("canvas"); c.width = c.height = 256; const x = c.getContext("2d");
    x.fillStyle = "#f6f5f2"; x.fillRect(0, 0, 256, 256); x.strokeStyle = "rgba(150,150,145,.55)"; x.lineWidth = 2; let q = 5; const r = () => ((q = (q * 16807) % 2147483647) / 2147483647);
    for (let i = 0; i < 26; i++) { const cx = r() * 256, cy = r() * 256, Rr = 8 + r() * 22; x.beginPath(); for (let k = 0; k < 6; k++) { const a = (k / 6) * 7; x.moveTo(cx, cy); x.quadraticCurveTo(cx + Math.cos(a + 0.5) * Rr, cy + Math.sin(a + 0.5) * Rr, cx + Math.cos(a) * Rr, cy + Math.sin(a) * Rr); } x.stroke(); }
    laceT = new THREE.CanvasTexture(c); laceT.colorSpace = THREE.SRGBColorSpace; laceT.wrapS = laceT.wrapT = THREE.RepeatWrapping; laceT.repeat.set(3, 2); return laceT;
  }
  function tileTex() {
    const c = document.createElement("canvas"); c.width = c.height = 256; const x = c.getContext("2d");
    x.fillStyle = "#d9d8d4"; x.fillRect(0, 0, 256, 256); x.fillStyle = "#e9e8e4"; for (let i = 0; i < 4; i++) for (let k = 0; k < 4; k++) x.fillRect(i * 64 + 1.5, k * 64 + 1.5, 61, 61);
    const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(0.8, 0.8); return t;
  }

  // Raum bauen: Boden, Wände mit Öffnungen, Fenster mit Rollo, Möbel, Lichter
  function buildRoom() {
    if (G) { S.remove(G); disposeTree(G); }
    G = new THREE.Group(); S.add(G);
    st.walls = []; st.lights = []; st.rollos = []; st.flick = [];
    const r = st.room, f = st.floor, shapes = r.shapes || [];
    const xs = shapes.flat().map((p) => p[0]), ys = shapes.flat().map((p) => p[1]);
    st.cx = (Math.min(...xs) + Math.max(...xs)) / 2; st.cy = (Math.min(...ys) + Math.max(...ys)) / 2;
    st.size = Math.max(Math.max(...xs) - Math.min(...xs), Math.max(...ys) - Math.min(...ys), 3);
    const inside = (x, y) => shapes.some((sh) => inPoly(x, y, sh));
    const type = roomType(r), wet = type === "bath" || type === "laundry";
    const floorM = wet ? new THREE.MeshStandardMaterial({ map: tileTex(), roughness: 0.35 })
      : new THREE.MeshStandardMaterial({ map: tex("laminate_floor_02_diff_1k.jpg", 0.45, 0.45, true), normalMap: tex("laminate_floor_02_nor_gl_1k.jpg", 0.45), roughnessMap: tex("laminate_floor_02_rough_1k.jpg", 0.45), color: 0xf0e6da });
    const baseM = new THREE.MeshStandardMaterial({ color: 0x1b1d21, roughness: 0.6 });
    for (const sh of shapes) {
      const shp = new THREE.Shape(sh.map(([x, y]) => { const [X, Z] = P(x, y); return new THREE.Vector2(X, -Z); }));
      const fl = new THREE.Mesh(new THREE.ExtrudeGeometry(shp, { depth: 0.06, bevelEnabled: false }), floorM); fl.rotation.x = -H2; fl.position.y = -0.06; fl.receiveShadow = true; G.add(fl);
      const base = new THREE.Mesh(new THREE.ExtrudeGeometry(shp, { depth: 0.3, bevelEnabled: false }), baseM); base.rotation.x = -H2; base.position.y = -0.37; G.add(base);
      G.add(new THREE.LineLoop(new THREE.BufferGeometry().setFromPoints(sh.map(([x, y]) => { const [X, Z] = P(x, y); return new THREE.Vector3(X, -0.065, Z); })), new THREE.LineBasicMaterial({ color: 0x4ef0d2 })));
    }
    const wallM = new THREE.MeshStandardMaterial({ map: tex("plastered_wall_04_diff_1k.jpg", 1, 1, true), normalMap: tex("plastered_wall_04_nor_gl_1k.jpg", 1), color: wet ? 0xeef0f0 : 0xf1eee9, roughness: 0.95 });
    const capM = new THREE.MeshStandardMaterial({ color: 0x2a2c30, roughness: 0.7 });
    const frM = new THREE.MeshStandardMaterial({ color: 0x2a2d31, roughness: 0.4, metalness: 0.3 });
    const outT = outsideTex();
    const rolloM = new THREE.MeshStandardMaterial({ map: lace(), color: 0xf2efe9, roughness: 0.9, normalMap: tex("rough_linen_nor_gl_512.jpg", 3), side: THREE.DoubleSide, transparent: true, opacity: 0.94 });
    const radT = (() => { const c = document.createElement("canvas"); c.width = 256; c.height = 64; const x = c.getContext("2d"); x.fillStyle = "#f3f3f1"; x.fillRect(0, 0, 256, 64); x.fillStyle = "#d4d4d0"; for (let i = 0; i < 256; i += 8) x.fillRect(i, 0, 2, 64); const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t; })();
    const hasCover = (r.devices || []).some((d) => d.domain === "cover");
    const ops = [...(f.doors || []).map((d) => ({ ...d, h: d.open ? 2.1 : 2.05, door: !d.open })), ...(f.windows || []).map((w) => ({ ...w, sill: w.sill ?? 0.9, h: w.h ?? 1.4, win: true }))];
    let winN = 0;
    for (const sh of shapes) {
      const ccw = area(sh) > 0, n = sh.length;
      const convex = (i) => { const a = sh[(i - 1 + n) % n], b = sh[i], c = sh[(i + 1) % n]; const cr = (b[0] - a[0]) * (c[1] - b[1]) - (b[1] - a[1]) * (c[0] - b[0]); return ccw ? cr > 0 : cr < 0; };
      for (let i = 0; i < n; i++) {
        const A = sh[i], B = sh[(i + 1) % n], L = Math.hypot(B[0] - A[0], B[1] - A[1]); if (L < 0.05) continue;
        const ux = (B[0] - A[0]) / L, uy = (B[1] - A[1]) / L, mx = (A[0] + B[0]) / 2, my = (A[1] + B[1]) / 2;
        let nx = -uy, ny = ux; if (inside(mx + nx * 0.06, my + ny * 0.06)) { nx = -nx; ny = -ny; }
        if (inside(mx + nx * 0.06, my + ny * 0.06)) continue;          // Kante zwischen zwei Teilflächen
        const hz = Math.abs(uy) < 1e-3, vt = Math.abs(ux) < 1e-3;
        const list = ops.filter((o) => (hz && o.dir === "h" && Math.abs(o.y - A[1]) < 0.35) || (vt && o.dir === "v" && Math.abs(o.x - A[0]) < 0.35))
          .map((o) => { const c = hz ? (o.x - A[0]) * ux : (o.y - A[1]) * uy; return { ...o, t0: Math.max(0, c - o.len / 2), t1: Math.min(L, c + o.len / 2) }; })
          .filter((o) => o.t1 - o.t0 > 0.1).sort((a, b) => a.t0 - b.t0);
        const e0 = convex(i) ? T : 0, e1 = convex((i + 1) % n) ? T : 0;
        const ang = Math.atan2(-uy, ux) + ((-uy * nx + ux * ny) < 0 ? Math.PI : 0);   // lokale +Z zeigt nach außen
        const at = (t, off) => P(A[0] + ux * t + nx * off, A[1] + uy * t + ny * off);
        const fullG = new THREE.Group(), stubG = new THREE.Group();
        const slab = (g, t0, t1, y0, y1, mat) => {
          const a0 = t0 < 0.01 ? -e0 : 0, a1 = t1 > L - 0.01 ? e1 : 0, len = t1 + a1 - t0 - a0; if (len < 0.01 || y1 - y0 < 0.01) return;
          const [X, Z] = at((t0 + a0 + t1 + a1) / 2, T / 2);
          const m = new THREE.Mesh(new THREE.BoxGeometry(len, y1 - y0, T), [mat, mat, capM, mat, mat, mat]); m.position.set(X, (y0 + y1) / 2, Z); m.rotation.y = ang; m.castShadow = m.receiveShadow = true; g.add(m);
        };
        for (const [g, Hh] of [[fullG, WH], [stubG, 0.22]]) {
          let c = 0;
          for (const o of list) { const bot = o.sill || 0, top = Math.min(Hh, bot + o.h); slab(g, c, o.t0, 0, Hh, wallM); slab(g, o.t0, o.t1, 0, bot, wallM); slab(g, o.t0, o.t1, top, Hh, wallM); c = o.t1; }
          slab(g, c, L, 0, Hh, wallM);
        }
        for (const o of list) {
          const tm = (o.t0 + o.t1) / 2, w = o.t1 - o.t0, bot = o.sill || 0, top = Math.min(WH, bot + o.h), ym = (bot + top) / 2, hh = top - bot;
          const wg = new THREE.Group(); const [X, Z] = at(tm, 0); wg.position.set(X, 0, Z); wg.rotation.y = ang; fullG.add(wg);
          if (o.door) { const d = new THREE.Mesh(new THREE.BoxGeometry(w - 0.04, top - 0.02, 0.04), new THREE.MeshStandardMaterial({ color: 0xf4f2ee, roughness: 0.5 })); d.position.set(0, top / 2, T * 0.5); d.castShadow = true; wg.add(d); }
          if (!o.win) continue;
          for (const [x, y, ww, h] of [[-w / 2, ym, 0.05, hh], [w / 2, ym, 0.05, hh], [0, ym, 0.04, hh], [0, bot, w, 0.05], [0, top, w, 0.05]]) { const m = new THREE.Mesh(new THREE.BoxGeometry(ww, h, 0.08), frM); m.position.set(x, y, 0.04); wg.add(m); }
          const gl = new THREE.Mesh(new THREE.PlaneGeometry(w, hh), new THREE.MeshBasicMaterial({ map: outT })); gl.position.set(0, ym, 0.12); gl.rotation.y = Math.PI; wg.add(gl);
          if (bot >= 0.6) { const rad = new THREE.Mesh(new THREE.BoxGeometry(Math.min(1.5, w * 0.85), 0.55, 0.08), new THREE.MeshStandardMaterial({ map: radT, roughness: 0.5 })); rad.position.set(0, Math.min(0.43, bot - 0.3), -0.09); rad.castShadow = true; wg.add(rad); }
          if (hasCover) {
            const bx2 = new THREE.Mesh(new THREE.BoxGeometry(w + 0.3, 0.17, 0.2), new THREE.MeshStandardMaterial({ color: 0xf4f3f0, roughness: 0.6 })); bx2.position.set(0, Math.min(WH - 0.09, top + 0.15), -0.1); wg.add(bx2);
            const ro = new THREE.Mesh(new THREE.PlaneGeometry(w + 0.06, 1), rolloM); ro.castShadow = true; wg.add(ro);
            const rail = new THREE.Mesh(new THREE.BoxGeometry(w + 0.06, 0.03, 0.025), new THREE.MeshStandardMaterial({ color: 0xd6d2cb, roughness: 0.5 })); wg.add(rail);
            st.rollos.push({ ro, rail, bot, top, n: winN, now: 100, want: 100, hot: new THREE.Vector3(X, ym, Z).add(new THREE.Vector3(-nx, 0, -ny).multiplyScalar(0.3)) });
          }
          winN++;
        }
        G.add(fullG, stubG);
        st.walls.push({ nx, ny, fullG, stubG });
      }
    }
    // Licht
    key.position.set(6, 10, -7); key.target.position.set(0, 0, 0);
    Object.assign(key.shadow.camera, { left: -st.size, right: st.size, top: st.size, bottom: -st.size }); key.shadow.camera.updateProjectionMatrix();
    key.intensity = day() ? 1.1 : 0.75; R.toneMappingExposure = day() ? 1.2 : 1.12;
    buildFurniture();
    buildDeviceLights();
    fitCamera(true);
  }

  // ---------- Möbel ----------
  const gF = new THREE.Group(), gL = new THREE.Group();
  function roomPieces() {
    const own = Object.entries(st.model.furniture || {}).filter(([k, p]) => k.startsWith(st.room.id + ":r") && p.kind);
    st.saved = own.length > 0;
    if (own.length) return own.map(([key, p]) => ({ key, ...p }));
    const big = st.room.shapes.reduce((a, b) => (Math.abs(area(b)) > Math.abs(area(a)) ? b : a));
    const rc = largestRect(big, (pt, sh) => inPoly(pt[0], pt[1], sh));
    const rect = rc ? { x0: rc.x0, x1: rc.x1, y0: rc.z0, y1: rc.z1 } : null;
    return suggest(roomType(st.room), rect).map((p, i) => ({ key: `${st.room.id}:r${i}`, ...p }));
  }
  function placePiece(o, p) { const [X, Z] = P(p.x, p.y); o.position.set(X, 0, Z); o.rotation.y = THREE.MathUtils.degToRad(p.rot || 0); }
  function buildFurniture() {
    G.remove(gF); disposeTree(gF); gF.clear(); G.add(gF); st.flick = [];
    st.pieces = roomPieces();
    for (const p of st.pieces) addPieceObj(p);
  }
  function addPieceObj(p) {
    const o = makePiece(p); o.userData.key = p.key; placePiece(o, p); gF.add(o);
    if (o.userData.flicker) st.flick.push(o.userData.flicker);
    return o;
  }
  const objOf = (key) => gF.children.find((o) => o.userData.key === key);

  // ---------- Geräte: Lichter im Raum, Hotspots ----------
  const devs = () => (st.room?.devices || []).filter((d) => d && typeof d === "object");
  const isLight = (d) => d.domain === "light" || (d.domain === "switch" && LAMP_RE.test(d.id + " " + d.name));
  function placementOf(id) { const p = (st.model.placements || []).find((x) => x.id === id && x.floor === st.floor.id); return p && st.room.shapes.some((sh) => inPoly(p.x, p.y, sh)) ? p : null; }
  const HEIGHT = { light: 2.3, switch: 1.1, media_player: 1.1, climate: 2.15, binary_sensor: 2.2, camera: 2.2, sensor: 1.6, fan: 2.2, cover: 1.6 };
  function buildDeviceLights() {
    G.remove(gL); disposeTree(gL); gL.clear(); G.add(gL); st.lights = [];
    const L = devs().filter(isLight);
    const big = st.room.shapes.reduce((a, b) => (Math.abs(area(b)) > Math.abs(area(a)) ? b : a)), rc = largestRect(big, (pt, sh) => inPoly(pt[0], pt[1], sh));
    let free = 0; const unbound = L.filter((d) => !st.pieces.some((p) => p.entity === d.id) && !placementOf(d.id));
    for (const d of L) {
      const objs = st.pieces.filter((p) => p.entity === d.id).map((p) => objOf(p.key)).filter((o) => o?.userData.apply);
      if (objs.length) { const o0 = objs[0]; st.lights.push({ id: d.id, apply: (...a) => objs.forEach((o) => o.userData.apply(...a)), pos: () => o0.localToWorld(o0.userData.hot.clone()) }); continue; }
      let x, y; const pl = placementOf(d.id);
      if (pl) { x = pl.x; y = pl.y; }
      else if (rc) { const k = unbound.length, i = free++, cols = Math.ceil(Math.sqrt(k)), rows = Math.ceil(k / cols); x = rc.x0 + ((rc.x1 - rc.x0) * ((i % cols) + 0.5)) / cols; y = rc.z0 + ((rc.z1 - rc.z0) * (Math.floor(i / cols) + 0.5)) / rows; }
      else { x = st.cx; y = st.cy; }
      const [X, Z] = P(x, y), pl2 = new THREE.PointLight(0xffe6c8, 5, 6, 1.7); pl2.position.set(X, 2.3, Z);
      if (st.lights.filter((l) => l.pl?.castShadow).length < 1) { pl2.castShadow = true; pl2.shadow.mapSize.set(1024, 1024); pl2.shadow.bias = -0.002; }
      const spot = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.05, 0.02, 20), new THREE.MeshStandardMaterial({ color: 0x222, emissive: 0xffe6c4, emissiveIntensity: 1 })); spot.position.set(X, 2.49, Z);
      gL.add(pl2, spot);
      st.lights.push({ id: d.id, pl: pl2, apply: (on, pct = 100, rgb) => { pl2.intensity = on ? (9 * pct) / 100 : 0; pl2.color.set(rgb ? `rgb(${rgb.join(",")})` : 0xffe6c8); spot.material.emissiveIntensity = on ? 1.4 : 0.02; }, pos: () => new THREE.Vector3(X, 2.2, Z) });
    }
    // Stücke mit Licht, aber ohne Gerät: leuchten gedämpft, damit der Raum lebt
    for (const o of gF.children) if (o.userData.apply && !st.lights.some((l) => l.id === o.userData.piece.entity) && o.userData.piece.kind !== "tv") o.userData.apply(o.userData.piece.kind === "vitrine", 40);
    makeHotspots();
    applyStates();
  }
  function makeHotspots() {
    const hot = $(".hot"); hot.innerHTML = ""; st.hot = [];
    const add = (d, pos) => { const el = document.createElement("div"); el.className = "hs"; el.title = d.name; el.onclick = (e) => { e.stopPropagation(); openPop(st.popFor === d.id ? null : d.id); }; hot.append(el); st.hot.push({ id: d.id, el, pos }); };
    for (const d of devs()) {
      const l = st.lights.find((x) => x.id === d.id); if (l) { add(d, l.pos); continue; }
      const piece = st.pieces.find((p) => p.entity === d.id), obj = piece && objOf(piece.key);
      if (obj) { add(d, () => obj.localToWorld(obj.userData.hot.clone())); continue; }
      if (d.domain === "cover") { const ro = st.rollos.find((r) => r.n === covers().indexOf(d)) || st.rollos[0]; if (ro) { add(d, () => ro.hot); continue; } }
      const pl = placementOf(d.id);
      if (pl) { const [X, Z] = P(pl.x, pl.y); const v = new THREE.Vector3(X, HEIGHT[d.domain] ?? 1.5, Z); add(d, () => v); }
    }
  }
  const covers = () => devs().filter((d) => d.domain === "cover").sort((a, b) => a.name.localeCompare(b.name, "de"));
  function applyStates() {
    st.byId = new Map(devs().map((d) => [d.id, d]));
    for (const l of st.lights) { const d = st.byId.get(l.id); if (d) l.apply(d.state === "on", d.brightness ?? 100, d.rgb); }
    const cv2 = covers();
    for (const r of st.rollos) { const d = cv2.length === 1 ? cv2[0] : cv2[r.n]; r.want = d ? (d.position ?? (d.state === "closed" ? 0 : 100)) : 100; }
    for (const o of gF.children) { const e = o.userData.piece.entity; if (e && /^(tv|klima|laufband|heimtrainer|waschmaschine|trockner)$/.test(o.userData.piece.kind) && o.userData.apply) o.userData.apply(ON(st.byId.get(e))); }
    for (const h of st.hot) { const d = st.byId.get(h.id); h.el.classList.toggle("off", !ON(d) && !/sensor|camera/.test(d?.domain)); h.el.classList.toggle("na", d?.state === "unavailable"); }
  }
  function setRollo(r, open) { const hh = r.top - r.bot, h = Math.max(0.02, hh * (1 - open / 100)); r.ro.scale.y = h; r.ro.position.set(0, r.top - h / 2, -0.06); r.rail.position.set(0, r.top - h, -0.06); }

  // ---------- Kamera ----------
  let dist = 18;
  // freie Fläche für den Raum: links Navigation (bzw. Möbel-Feld), rechts Karten, oben Uhr, unten Kartenleiste
  function frame0() {
    const narrow = VW() < 900;
    if (narrow) return st.furn ? [10, 10, 130, VH() * 0.47] : [10, 10, 130, 180];
    return st.furn ? [120, 340, 100, 40] : [120, 340, 100, 190];
  }
  function layout() {
    root.classList.toggle("narrow", VW() < 900);
    const [l, rr, t, b] = frame0();
    cam.aspect = VW() / VH();
    cam.setViewOffset(VW(), VH(), (rr - l) / 2, (b - t) / 2, VW(), VH());
    cam.updateProjectionMatrix();
    return Math.min((VW() - l - rr) / VW(), (VH() - t - b) / VH());
  }
  // Abstand so wählen, dass der ganze Raum in die freie Fläche zwischen den Karten passt
  function fitCamera(reset) {
    layout();
    const [l, rr, t, b] = frame0();
    const box = { x0: (l / VW()) * 2 - 1, x1: 1 - (rr / VW()) * 2, y0: -1 + (b / VH()) * 2, y1: 1 - (t / VH()) * 2 };
    const pts = []; for (const sh of st.room.shapes) for (const [x, y] of sh) { const [X, Z] = P(x, y); pts.push(new THREE.Vector3(X, 0, Z), new THREE.Vector3(X, WH, Z)); }
    const dir = reset ? new THREE.Vector3(10.6, 9.7, -11.5).normalize() : cam.position.clone().sub(ctl.target).normalize();
    const fits = (dd) => { cam.position.copy(ctl.target).addScaledVector(dir, dd); cam.lookAt(ctl.target); cam.updateMatrixWorld(); return pts.every((p) => { const v = p.clone().project(cam); return v.x >= box.x0 && v.x <= box.x1 && v.y >= box.y0 && v.y <= box.y1; }); };
    if (reset) ctl.target.set(0, 0.2, 0);
    let lo = 2, hi = 120; for (let i = 0; i < 30; i++) { const m = (lo + hi) / 2; if (fits(m)) hi = m; else lo = m; }
    dist = hi * 1.03;
    ctl.minDistance = dist * 0.45; ctl.maxDistance = dist * 1.8;
    if (reset) { cam.position.copy(ctl.target).addScaledVector(dir, dist); ctl.update(); }
    else { const cur = cam.position.distanceTo(ctl.target); cam.position.copy(ctl.target).addScaledVector(dir, clamp(cur, ctl.minDistance, ctl.maxDistance)); }
  }

  // ---------- Daten ----------
  async function loadModel() {
    st.model = await api("api/admin/house-model");
    for (const f of st.model.floors) { const r = f.rooms.find((x) => x.id === (st.room?.id || roomId)); if (r) { st.room = r; st.floor = f; } }
    if (!st.room) throw new Error("Raum nicht gefunden");
  }
  async function refresh() {
    try {
      const m = await api("api/admin/house-model");
      st.model.placements = m.placements;
      for (const f of m.floors) { const r = f.rooms.find((x) => x.id === st.room.id); if (r) st.room.devices = r.devices, Object.assign(st.room, { temp: r.temp, humidity: r.humidity, occupied: r.occupied, lightsOn: r.lightsOn }); }
      applyStates(); renderCards(); if (st.popFor) openPop(st.popFor, true);
    } catch { /* kurz weg – beim nächsten Mal */ }
  }
  async function loadExtras() {
    const ids = new Set(devs().map((d) => d.id));
    const [c, m] = await Promise.all([devs().some((d) => d.domain === "climate") ? api("api/admin/climate").catch(() => ({ devices: [] })) : { devices: [] },
      devs().some((d) => d.domain === "media_player") ? api("api/admin/music").catch(() => null) : null]);
    st.clim = (c.devices || []).filter((x) => ids.has(x.id)); st.music = m;
    renderCards(); if ($('[data-m="clim"]').style.display === "block") drawClim(); if ($('[data-m="mus"]').style.display === "block") drawMus();
  }
  async function loadWx() { try { st.wx = await api("api/admin/wx"); } catch (e) { st.wx = { error: e.message, places: [] }; } wxLine(); }

  const ctl2 = (d, service, extra = {}) => post("api/admin/control", { entity_id: d.id, service, ...extra });
  const soon = () => { clearTimeout(st.rt); st.rt = setTimeout(refresh, 700); };
  function toast(t) { const el = $(".toast"); el.textContent = t; el.style.display = "block"; clearTimeout(st.tt); st.tt = setTimeout(() => (el.style.display = "none"), 3500); }
  const fail = (e) => toast("Ging nicht: " + (e?.message || e));
  function setLocal(d, patch) { Object.assign(d, patch); applyStates(); renderCards(); }
  async function toggle(d) {
    const on = ON(d), svc = d.domain === "cover" ? (on ? "close_cover" : "open_cover") : d.domain === "media_player" ? "media_play_pause" : "toggle";
    setLocal(d, d.domain === "media_player" ? { state: on ? "paused" : "playing" } : d.domain === "cover" ? { state: on ? "closed" : "open", position: on ? 0 : 100 } : { state: on ? "off" : "on" });
    try { await ctl2(d, svc); } catch (e) { fail(e); } soon();
  }
  const bright = async (d, v) => { setLocal(d, { brightness: v, state: v > 0 ? "on" : "off" }); try { await post("api/admin/lights", { entity_id: d.id, brightness: v }); } catch (e) { fail(e); } soon(); };
  const coverTo = async (d, v) => { setLocal(d, { position: v }); try { await ctl2(d, "set_cover_position", { position: v }); } catch (e) { fail(e); } soon(); };

  // ---------- Kopfzeile, Raum-Pille ----------
  function tick() { $(".time").textContent = new Date().toLocaleTimeString("de-DE", { hour: "2-digit", minute: "2-digit" }); }
  function wxLine() {
    const d = new Date().toLocaleDateString("de-DE", { weekday: "long", day: "numeric", month: "long" });
    const home = st.wx?.places?.[0], now = home?.days?.[0]?.hrs?.[new Date().getHours()];
    $(".wxline").innerHTML = `<i>${esc(d)}</i><i>${now ? `${now.t}° ${esc(st.wx.texts[now.c])} ›` : "Wetter ›"}</i>`;
  }
  const roomOk = (r) => r.visible !== false && r.kind === "room" && r.shapes?.length;
  function renderRooms() {
    const box = $(".rlist"); box.innerHTML = "";
    const floors = st.model.floors.filter((f) => f.rooms.some(roomOk));
    for (const f of floors) {
      if (floors.length > 1) { const t = document.createElement("span"); t.className = "rfl"; t.textContent = f.name; box.append(t); }
      for (const r of f.rooms.filter(roomOk)) {
        const b = document.createElement("button"); b.className = "lg rp" + (r.id === st.room.id ? " teal on" : ""); b.textContent = r.name;
        b.onclick = () => { if (!roomsDrag.moved) switchRoom(r.id); }; box.append(b);
      }
    }
    const plus = document.createElement("button"); plus.className = "lg rp plus"; plus.title = "Räume bearbeiten"; plus.textContent = "+"; plus.onclick = () => { if (!roomsDrag.moved) nav("tab:editor"); }; box.append(plus);
    const on = box.querySelector(".on"); if (on) box.scrollLeft = on.offsetLeft - box.clientWidth / 2 + on.offsetWidth / 2;
    root.scrollLeft = root.scrollTop = 0;
    requestAnimationFrame(roomArrows);
  }
  // Raumleiste: mit Maus/Finger ziehen, Mausrad, Pfeile
  const roomsDrag = { x: 0, s: 0, on: false, moved: false };
  function roomArrows() { const b = $(".rlist"), more = b.scrollWidth > b.clientWidth + 4; $(".rarr.l").classList.toggle("off", !more || b.scrollLeft < 4); $(".rarr.r").classList.toggle("off", !more || b.scrollLeft > b.scrollWidth - b.clientWidth - 4); }
  {
    const b = $(".rlist");
    b.addEventListener("pointerdown", (e) => { if (e.pointerType === "touch") return; roomsDrag.on = true; roomsDrag.moved = false; roomsDrag.x = e.clientX; roomsDrag.s = b.scrollLeft; });
    addEventListener("pointermove", (e) => { if (!roomsDrag.on) return; const dx = e.clientX - roomsDrag.x; if (Math.abs(dx) > 5) { roomsDrag.moved = true; b.classList.add("drag"); } if (roomsDrag.moved) b.scrollLeft = roomsDrag.s - dx; });
    addEventListener("pointerup", () => { if (!roomsDrag.on) return; roomsDrag.on = false; b.classList.remove("drag"); setTimeout(() => (roomsDrag.moved = false), 0); });
    b.addEventListener("wheel", (e) => { if (Math.abs(e.deltaY) > Math.abs(e.deltaX)) { b.scrollLeft += e.deltaY; e.preventDefault(); } }, { passive: false });
    b.addEventListener("scroll", roomArrows);
    $(".rarr.l").onclick = () => b.scrollBy({ left: -b.clientWidth * 0.6, behavior: "smooth" });
    $(".rarr.r").onclick = () => b.scrollBy({ left: b.clientWidth * 0.6, behavior: "smooth" });
  }
  async function switchRoom(id) {
    if (st.furn) await setFurn(false);
    openPop(null);
    for (const f of st.model.floors) { const r = f.rooms.find((x) => x.id === id); if (r) { st.room = r; st.floor = f; } }
    st.scene = null; loadHidden();
    buildRoom(); renderRooms(); renderCards(); loadExtras(); loadScenes();
  }

  // ---------- Karten ----------
  const hiddenKey = () => "hc_rv_cards_" + st.room.id;
  function loadHidden() {
    st.hidden = new Set(); st.shown = new Set();
    try { const v = JSON.parse(localStorage.getItem(hiddenKey()) || "[]"); if (Array.isArray(v)) st.hidden = new Set(v); else { st.hidden = new Set(v.h || []); st.shown = new Set(v.s || []); } } catch { /* leer */ }
  }
  const saveHidden = () => localStorage.setItem(hiddenKey(), JSON.stringify({ h: [...st.hidden], s: [...st.shown] }));
  // Technische Einträge (Sonos-Einstellungen, doppelte Player) sind anfangs ausgeblendet – über „+ Karte“ wieder da
  const SETTING_RE = /crossfade|loudness|autoplay|ungroup|_alarm|alarm_\d|surround|night_sound|speech_enhance|subwoofer|touch_control|status_light|equalizer|überblenden|gruppierung|alarm \d/i;
  const TV_RE = /fernseher|\btv\b|_tv\b|television/i;
  function defaultHidden(id) {
    const [kind, ...rest] = id.split(":"), eid = rest.join(":"), d = st.byId.get(eid);
    if (kind === "sw") return SETTING_RE.test(eid + " " + (d?.name || ""));
    if (kind === "media") {
      const spk = st.music?.speakers || [], me = spk.find((x) => x.id === eid);
      if (me) { // gleichnamige Boxen im Raum (Sonos + Music Assistant): nur eine Karte, die spielende zuerst
        const same = spk.filter((x) => x.name === me.name && st.byId.has(x.id)).sort((a, b) => (b.playing - a.playing) || (b.canGroup - a.canGroup));
        return same[0].id !== eid;
      }
      const boundTv = st.pieces.find((p) => p.kind === "tv" && p.entity)?.entity;
      if (boundTv) return eid !== boundTv;
      return !(d?.dc === "tv" || TV_RE.test(eid + " " + (d?.name || "")));
    }
    return false;
  }
  const isHidden = (id) => st.hidden.has(id) || (defaultHidden(id) && !st.shown.has(id));
  function card(id, cls, html, onclick, rel = true) {
    const el = document.createElement("div"); el.className = `lg ${rel ? "rel " : ""}${cls}`; el.dataset.card = id; el.innerHTML = html;
    const sz = loadSizes()[id]; if (sz && sz !== "m") el.classList.add("sz-" + sz);
    if (onclick) { el.classList.add("click"); el.addEventListener("click", (e) => { if (root.classList.contains("cards-edit") || e.target.closest(".sw,button,input")) return; onclick(e); }); }
    return el;
  }
  const cardList = () => {
    const r = st.room, D = devs(), out = [];
    const lights = D.filter(isLight), lit = lights.filter((d) => d.state === "on"), cv = covers();
    if (r.temp != null || r.humidity != null) out.push({ id: "temp", right: true, el: () => card("temp", "card", `<div class="row"><span class="ic">${ico("therm")}</span><div><div class="mono">${esc(r.name)}</div><div class="big">${r.temp != null ? fmt(r.temp) : "–"}<small> °C${r.humidity != null ? " · " + r.humidity + " %" : ""}</small></div></div></div>`) });
    if (lights.length) out.push({ id: "light", right: true, el: () => { const c = card("light", "card", `<div class="row"><span class="ic" style="color:#ffcc66">${ico("bulb")}</span><div style="flex:1;min-width:0"><div class="mono">Licht · ${lit.length} an</div><div class="dots" style="margin-top:7px">${lights.slice(0, 12).map((d) => `<i class="${d.state === "on" ? "on" : ""}"></i>`).join("")}</div></div><span class="sw ${lit.length ? "on" : ""}"></span></div>`, () => showLight());
      c.querySelector(".sw").onclick = async (e) => { e.stopPropagation(); const off = lit.length > 0; for (const d of off ? lit : lights) setLocal(d, { state: off ? "off" : "on" }); try { await post("api/admin/scene", { scene: off ? "aus" : "hell", entities: lights.map((d) => d.id) }); } catch (er) { fail(er); } soon(); }; return c; } });
    if (cv.length) { const pos = Math.round(cv.reduce((a, d) => a + (d.position ?? (d.state === "closed" ? 0 : 100)), 0) / cv.length);
      out.push({ id: "cover", right: true, el: () => card("cover", "card", `<div class="row"><span class="ic">${ico("blind")}</span><div style="flex:1"><div class="mono">${cv.length > 1 ? "Rollos" : "Rollo"}</div><div class="t" style="margin-top:3px">${pos} % offen</div></div></div><div class="bar"><i style="width:${pos}%"></i></div>`, () => openPop(cv[0].id)) }); }
    const motion = D.filter((d) => d.domain === "binary_sensor" && /motion|occupancy|presence/.test(d.dc || ""));
    if (motion.length) { const now = motion.some((d) => d.state === "on");
      out.push({ id: "motion", right: true, el: () => card("motion", "card", `<div class="row"><span class="ic" style="color:${now ? "#5dffb1" : "inherit"}">${ico("run")}</span><div style="flex:1"><div class="mono">Bewegung</div><div class="t" style="margin-top:3px">${now ? "Jemand ist da" : "Keine Bewegung"}</div><div class="s">${esc(motion.map((d) => d.name).join(", "))}</div></div></div>`) }); }
    for (const c of st.clim) out.push({ id: "clim:" + c.id, el: () => { const el = card("clim:" + c.id, "", `<div class="row"><span class="ic">${ico("fan")}</span><div style="flex:1;min-width:0"><div class="t ell">${esc(c.name)}</div><div class="s">${c.target != null ? fmt(c.target) + " °C" : ""}${c.room != null ? " · Raum " + fmt(c.room) + "°" : ""}</div></div><span class="sw ${c.on ? "on" : ""}"></span></div><div class="seg" style="justify-content:space-between"><span class="${c.on ? "teal on" : ""}">${esc(c.modeText)}</span>${c.fan ? `<span>Lüfter ${esc(fanName(c.fan))}</span>` : ""}${c.swing ? `<span>${esc(swingName(c.swing))}</span>` : ""}</div>`, () => showClim(c.id), false);
      el.querySelector(".sw").onclick = async (e) => { e.stopPropagation(); c.on = !c.on; renderCards(); try { await post("api/admin/climate", { entity_id: c.id, action: "power", value: c.on }); } catch (er) { fail(er); } setTimeout(loadExtras, 1500); }; return el; } });
    const spk = st.music?.speakers || [];
    for (const d of D.filter((x) => x.domain === "media_player")) {
      const s = spk.find((x) => x.id === d.id);
      if (s) out.push({ id: "media:" + d.id, el: () => { const el = card("media:" + d.id, "", `<div class="row"><span class="cover" ${s.art ? `style="background-image:url('${esc(s.art)}')"` : ""}></span><div style="min-width:0"><div class="t ell">${esc(s.title || d.name)}</div><div class="s ell">${esc(s.artist || (s.playing ? "spielt" : "bereit") + " · " + d.name)}</div></div></div><div class="pl"><button data-a="prev">⏮</button><button class="pp" data-a="toggle">${s.playing ? "❚❚" : "▶"}</button><button data-a="next">⏭</button><span class="s">🔊 ${s.volume ?? "–"}</span></div>`, () => showMus(d.id), false);
        el.querySelectorAll("[data-a]").forEach((b) => (b.onclick = async (e) => { e.stopPropagation(); if (b.dataset.a === "toggle") s.playing = !s.playing, renderCards(); try { await post("api/admin/music", { action: b.dataset.a, entity: d.id }); } catch (er) { fail(er); } setTimeout(loadExtras, 1200); })); return el; } });
      else out.push({ id: "media:" + d.id, el: () => { const el = card("media:" + d.id, "", `<div class="row"><span class="ic">${ico("tv")}</span><div style="min-width:0"><div class="t ell">${esc(d.name)}</div><div class="s">${esc(stateText(d))}</div></div><span class="sw ${ON(d) || d.state === "on" || d.state === "idle" ? "on" : ""}" style="margin-left:auto"></span></div>`, () => openPop(d.id), false);
        el.querySelector(".sw").onclick = async (e) => { e.stopPropagation(); const on = d.state !== "off"; setLocal(d, { state: on ? "off" : "on" }); try { await ctl2(d, on ? "turn_off" : "turn_on"); } catch (er) { fail(er); } soon(); }; return el; } });
    }
    for (const d of D.filter((x) => /^(switch|fan|input_boolean)$/.test(x.domain) && !isLight(x))) out.push({ id: "sw:" + d.id, el: () => { const el = card("sw:" + d.id, "", `<div class="row"><span class="ic">${ico(d.domain === "fan" ? "fan" : "plug")}</span><span class="sw ${d.state === "on" ? "on" : ""}" style="margin-left:auto"></span></div><div><div class="t ell">${esc(d.name)}</div><div class="s">${esc(stateText(d))}</div></div>`, null, false); el.querySelector(".sw").onclick = (e) => { e.stopPropagation(); toggle(d); }; return el; } });
    for (const d of D.filter((x) => x.domain === "camera")) out.push({ id: "cam:" + d.id, el: () => card("cam:" + d.id, "", `<div class="row"><span class="ic">${ico("cam")}</span><div style="min-width:0"><div class="t ell">${esc(d.name)}</div><div class="s">Antippen für groß</div></div></div><div class="camimg" style="height:70px;margin-top:6px;background-image:url('${camUrl(d.id)}')"></div>`, () => showCam(d), false) });
    out.push({ id: "scenes", right: true, el: () => { const edit = root.classList.contains("cards-edit");
      const c = card("scenes", "card scncard", `<div class="row"><div class="mono">Szenen</div></div><div class="scn">${[["kino", "🎬", "Kino"], ["gemuetlich", "🕯", "Gemütlich"], ["hell", "☀", "Hell"], ["aus", "⏻", "Alles aus"]].map(([k, i, n]) => `<button data-s="${k}" class="${st.scene === k ? "teal" : ""}"><b>${i}</b>${n}</button>`).join("")}${(st.scenes || []).map((x) => `<button data-c="${esc(x.id)}" class="${st.scene === x.id ? "teal" : ""}"><b>${esc(x.icon)}</b><span class="ell" style="max-width:100%">${esc(x.name)}</span></button>`).join("")}<button class="sadd" data-add><b>＋</b>Szene</button></div>`, null);
      c.querySelectorAll("[data-s]").forEach((b) => (b.onclick = () => scene(b.dataset.s, b)));
      c.querySelectorAll("[data-c]").forEach((b) => (b.onclick = () => { if (edit) return; runScene(b.dataset.c, b); }));
      c.querySelector("[data-add]").onclick = () => showSceneEditor(null); return c; } });
    return out;
  };
  const camUrl = (id) => `camera/${encodeURIComponent(id)}?${opts.token ? "token=" + encodeURIComponent(opts.token) + "&" : ""}t=${Math.floor(Date.now() / 10000)}`;
  // Reihenfolge der Karten (per Ziehen geändert) pro Raum: { right: [ids], strip: [ids] }
  const orderKey = () => "hc_rv_order_" + st.room.id;
  const loadOrder = () => { try { return JSON.parse(localStorage.getItem(orderKey()) || "null"); } catch { return null; } };
  function renderCards() {
    if (st.cardDrag) return;
    const right = $(".right"), strip = $(".strip"), narrow = root.classList.contains("narrow"), edit = root.classList.contains("cards-edit");
    right.innerHTML = ""; strip.innerHTML = "";
    const all = cardList(), shown = all.filter((c) => !isHidden(c.id)), ord = loadOrder();
    const place = (c) => (ord?.right?.includes(c.id) ? "right" : ord?.strip?.includes(c.id) ? "strip" : c.right ? "right" : "strip");
    const idx = (c) => { const l = ord?.[place(c)] || []; const i = l.indexOf(c.id); return i < 0 ? 999 : i; };
    const sorted = shown.map((c, i) => ({ c, i })).sort((a, b) => (narrow ? (place(a.c) === "right" ? 0 : 1) - (place(b.c) === "right" ? 0 : 1) : 0) || idx(a.c) - idx(b.c) || a.i - b.i).map((x) => x.c);
    for (const c of sorted) { const el = c.el(); if (place(c) === "right" && !narrow) { el.classList.add("rel", "card"); right.append(el); } else { el.classList.remove("rel"); el.classList.remove("card"); strip.append(el); } }
    root.classList.toggle("editing", edit);

  }
  const cardName = (id) => ({ temp: "Temperatur", light: "Licht", cover: "Rollos", motion: "Bewegung" })[id] || (() => { const eid = id.split(":").slice(1).join(":"), d = st.byId.get(eid); return d ? `${d.name} · ${eid.split(".")[1]}` : id; })();
  // ---------- Karten verschieben (im Modus „Karten anpassen“, oder lange drücken) ----------
  function saveOrder() {
    const ids = (box) => [...box.children].map((x) => x.dataset.card).filter(Boolean);
    const narrow = root.classList.contains("narrow"), old = loadOrder() || {};
    localStorage.setItem(orderKey(), JSON.stringify(narrow ? { right: old.right || [], strip: ids($(".strip")) } : { right: ids($(".right")), strip: ids($(".strip")) }));
  }
  {
    let d = null, lp = 0;
    const start = (e) => {
      const el = e.target.closest("[data-card]"); if (!el || e.button > 0) return;
      if (e.target.closest("input,select,.sw,.hide,.edit,[data-del]")) return;
      const edit = root.classList.contains("cards-edit");
      d = { el, x: e.clientX, y: e.clientY, id: e.pointerId, active: false, edit };
      clearTimeout(lp);
      const scb = e.target.closest("[data-c]");
      const eat = () => root.addEventListener("click", (ev) => { ev.stopPropagation(); ev.preventDefault(); }, { capture: true, once: true });
      if (!edit) lp = setTimeout(() => {
        if (!d || d.active) return;
        d = null; eat();
        if (scb) return showSceneEditor(st.scenes.find((x) => x.id === scb.dataset.c));   // eigene Szene lange drücken = ändern
        root.classList.add("cards-edit"); renderCards();
      }, 650);
    };
    const move = (e) => {
      if (!d) return;
      const dist = Math.hypot(e.clientX - d.x, e.clientY - d.y);
      if (!d.active) { if (dist > 6) clearTimeout(lp); if (!d.edit || dist < 6) return; begin(e); }
      e.preventDefault();
      d.ghost.style.transform = `translate(${e.clientX - d.ox}px,${e.clientY - d.oy}px)`;
      const right = $(".right"), strip = $(".strip"), inBox = (b) => { const r = b.getBoundingClientRect(); return e.clientX > r.left - 30 && e.clientX < r.right + 30 && e.clientY > r.top - 30 && e.clientY < r.bottom + 30; };
      const box = !root.classList.contains("narrow") && inBox(right) ? right : inBox(strip) ? strip : null; if (!box) return;
      const vert = box === right, kids = [...box.children].filter((k) => k !== d.ph && k.dataset.card);
      const after = kids.find((k) => { const r = k.getBoundingClientRect(); return vert ? e.clientY < r.top + r.height / 2 : e.clientX < r.left + r.width / 2; });
      d.ph.className = vert ? "lg card ph" : "lg ph"; d.ph.style.height = vert ? d.h + "px" : ""; d.ph.style.width = vert ? "" : d.w + "px";
      if (after) box.insertBefore(d.ph, after); else box.insertBefore(d.ph, box.querySelector(".addc") || null);
    };
    const begin = (e) => {
      const r = d.el.getBoundingClientRect(); d.active = true; st.cardDrag = true; d.w = r.width; d.h = r.height;
      d.ox = e.clientX - r.left; d.oy = e.clientY - r.top;
      d.ghost = d.el.cloneNode(true); d.ghost.classList.add("ghost"); Object.assign(d.ghost.style, { width: r.width + "px", height: r.height + "px", left: "0px", top: "0px" });
      root.append(d.ghost);
      d.ph = document.createElement("div"); d.el.replaceWith(d.ph); d.ph.className = "lg ph";
      try { root.setPointerCapture?.(d.id); } catch {}
    };
    const end = () => {
      clearTimeout(lp); if (!d) return;
      if (d.active) {
        d.ghost.remove(); const box = d.ph.parentElement;
        if (box === $(".right")) d.el.classList.add("rel", "card"); else d.el.classList.remove("rel", "card");
        d.ph.replaceWith(d.el); st.cardDrag = false; saveOrder(); renderCards();
        d.el.addEventListener("click", (ev) => ev.stopPropagation(), { capture: true, once: true });
      }
      d = null;
    };
    root.addEventListener("pointerdown", (e) => { if (e.target.closest(".right,.strip")) start(e); });
    root.addEventListener("pointermove", move, { passive: false });
    root.addEventListener("pointerup", end); root.addEventListener("pointercancel", end);
  }

  // ---------- Raum anpassen (Zahnrad links) ----------
  const sizeKey = () => "hc_rv_size_" + st.room.id;
  function loadSizes() { try { return JSON.parse(localStorage.getItem(sizeKey()) || "{}"); } catch { return {}; } }
  function showCfg() {
    const m = $('[data-m="cfg"]'), narrow = root.classList.contains("narrow");
    const all = cardList(), ord = loadOrder() || {}, sizes = loadSizes();
    const place = (c) => (ord.right?.includes(c.id) ? "right" : ord.strip?.includes(c.id) ? "strip" : c.right ? "right" : "strip");
    const pos = (c) => { const l = ord[place(c)] || []; const i = l.indexOf(c.id); return i < 0 ? 999 : i; };
    const groups = { right: [], strip: [] };
    all.filter((c) => !isHidden(c.id)).map((c, i) => ({ c, i })).sort((a, b) => pos(a.c) - pos(b.c) || a.i - b.i).forEach(({ c }) => groups[place(c)].push(c));
    const hid = all.filter((c) => isHidden(c.id));
    const row = (c, where, i, n) => { const vis = !isHidden(c.id), sz = sizes[c.id] || "m";
      return `<div class="cfgr${vis ? "" : " offr"}" data-id="${esc(c.id)}"><span class="sw ${vis ? "on" : ""}" data-vis title="Zeigen oder ausblenden"></span><b class="ell">${esc(c.id === "scenes" ? "Szenen" : cardName(c.id))}</b>
        <div class="opt seg">${[["s", "Klein"], ["m", "Mittel"], ["l", "Groß"]].map(([k, t]) => `<button data-sz="${k}" class="${sz === k ? "on" : ""}">${t}</button>`).join("")}</div>
        ${narrow ? "" : `<button class="pill" data-mv="${where === "right" ? "strip" : "right"}" title="Ort wechseln">${where === "right" ? "↙ nach unten" : "↗ nach rechts"}</button>`}
        <button class="pill" data-up ${i ? "" : "disabled"} title="Nach vorne">▲</button><button class="pill" data-dn ${i < n - 1 ? "" : "disabled"} title="Nach hinten">▼</button></div>`; };
    const sec = (where, title) => groups[where].length ? `<div class="lbl">${title}</div>${groups[where].map((c, i) => row(c, where, i, groups[where].length)).join("")}` : "";
    const tabs = `<div class="opt one cfgtabs"><button data-tab="cards" class="${st.cfgTab !== "furn" ? "on" : ""}">▦ Karten</button><button data-tab="furn" class="${st.cfgTab === "furn" ? "on" : ""}">🛋 Möbel</button></div>`;
    if (st.cfgTab === "furn") return showCfgFurn(m, tabs);
    m.innerHTML = topRow(ico("gear"), `Raum anpassen · ${esc(st.room.name)}`, "Karten zeigen, verschieben und Größe ändern – nur für dieses Gerät") + tabs
      + (narrow ? sec("right", "Karten") + sec("strip", "") : sec("right", "Rechte Spalte") + sec("strip", "Untere Reihe"))
      + (hid.length ? `<div class="lbl">Ausgeblendet – antippen zum Zeigen</div><div class="opt">${hid.map((c) => `<button data-show="${esc(c.id)}">＋ ${esc(cardName(c.id))}</button>`).join("")}</div>` : "")
      + `<div class="btnrow" style="margin-top:16px;display:flex;gap:8px;flex-wrap:wrap"><button class="pill teal" data-drag>✥ Karten mit der Hand verschieben</button><button class="pill" data-scn>＋ Neue Szene</button><button class="pill" data-reset style="margin-left:auto">Zurücksetzen</button></div>`;
    wireX(m);
    const save = (o) => { localStorage.setItem(orderKey(), JSON.stringify(o)); renderCards(); showCfg(); };
    const cur = () => ({ right: groups.right.map((c) => c.id), strip: groups.strip.map((c) => c.id) });
    m.querySelectorAll(".cfgr").forEach((r) => {
      const id = r.dataset.id, where = groups.right.some((c) => c.id === id) ? "right" : "strip";
      r.querySelector("[data-vis]").onclick = () => { if (isHidden(id)) { st.hidden.delete(id); st.shown.add(id); } else { st.hidden.add(id); st.shown.delete(id); } saveHidden(); renderCards(); showCfg(); };
      r.querySelectorAll("[data-sz]").forEach((b) => (b.onclick = () => { const z = loadSizes(); z[id] = b.dataset.sz; localStorage.setItem(sizeKey(), JSON.stringify(z)); renderCards(); showCfg(); }));
      const o = cur(), l = o[where], i = l.indexOf(id);
      r.querySelector("[data-up]").onclick = () => { if (i > 0) { [l[i - 1], l[i]] = [l[i], l[i - 1]]; save(o); } };
      r.querySelector("[data-dn]").onclick = () => { if (i < l.length - 1) { [l[i + 1], l[i]] = [l[i], l[i + 1]]; save(o); } };
      r.querySelector("[data-mv]")?.addEventListener("click", (e) => { const to = e.target.dataset.mv; l.splice(i, 1); o[to].push(id); save(o); });
    });
    m.querySelectorAll("[data-show]").forEach((b) => (b.onclick = () => { st.hidden.delete(b.dataset.show); st.shown.add(b.dataset.show); saveHidden(); renderCards(); showCfg(); }));
    m.querySelector("[data-drag]").onclick = () => { showM(null); root.classList.add("cards-edit"); renderCards(); };
    m.querySelector("[data-scn]").onclick = () => showSceneEditor(null);
    wireTabs(m);
    m.querySelector("[data-reset]").onclick = () => { if (!confirm("Karten dieses Raums wieder wie am Anfang?")) return; for (const k of [orderKey(), sizeKey(), hiddenKey()]) localStorage.removeItem(k); loadHidden(); renderCards(); showCfg(); };
    showM("cfg");
  }
  const wireTabs = (m) => m.querySelectorAll("[data-tab]").forEach((b) => (b.onclick = () => { st.cfgTab = b.dataset.tab; showCfg(); }));
  function showCfgFurn(m, tabs) {
    const list = (st.pieces || []).map((p) => ({ p, n: CATALOG[p.kind]?.name || p.kind, g: CATALOG[p.kind]?.group || "Sonstiges" }));
    const groups = [...new Set(list.map((x) => x.g))];
    m.innerHTML = topRow(ico("gear"), `Raum anpassen · ${esc(st.room.name)}`, "Möbel hinzufügen, verschieben, drehen, größer/kleiner machen, kopieren oder entfernen") + tabs
      + `<div class="btnrow" style="margin:14px 0 4px;display:flex;gap:8px;flex-wrap:wrap"><button class="pill teal" data-edit>✥ Möbel im Raum bearbeiten</button><button class="pill" data-new>＋ Möbel hinzufügen</button></div>`
      + `<div class="s" style="margin:6px 0 2px">Tipp: Ein Möbelstück antippen – dann kannst du es mit der Maus oder dem Finger ziehen, drehen, die Größe ändern, kopieren oder entfernen.</div>`
      + (list.length ? groups.map((g) => `<div class="lbl">${esc(g)}</div><div class="opt">${list.filter((x) => x.g === g).map((x) => `<button data-k="${esc(x.p.key)}">${esc(x.n)}${x.p.entity ? " ·  ⚡" : ""}</button>`).join("")}</div>`).join("") : `<div class="s" style="margin-top:12px">In diesem Raum stehen noch keine Möbel.</div>`);
    wireX(m); wireTabs(m);
    const go = async (key) => { showM(null); if (!st.furn) await setFurn(true); if (key) select(key); };
    m.querySelector("[data-edit]").onclick = () => go(null);
    m.querySelector("[data-new]").onclick = async () => { await go(null); fe.querySelector("[data-add]")?.click(); };
    m.querySelectorAll("[data-k]").forEach((b) => (b.onclick = () => go(b.dataset.k)));
    showM("cfg");
  }
  $(".editbar [data-done]").onclick = () => { root.classList.remove("cards-edit"); renderCards(); };
  // eigene Szenen ändern/löschen: lange auf die Szene drücken
  root.addEventListener("contextmenu", (e) => { if (e.target.closest("[data-card]")) e.preventDefault(); });

  // ---------- Eigene Szenen ----------
  async function loadScenes() { try { st.scenes = (await post("api/admin/scene", { action: "list", room: st.room.id })).scenes || []; } catch { st.scenes = []; } renderCards(); }
  async function runScene(id, b) {
    b?.classList.add("busy"); st.scene = id;
    const sc = st.scenes.find((x) => x.id === id);
    for (const [eid, v] of Object.entries(sc?.entities || {})) { const d = st.byId.get(eid); if (d) setLocal(d, d.domain === "cover" ? { position: v.position } : { state: v.state, ...(v.brightness ? { brightness: v.brightness } : {}) }); }
    try { await post("api/admin/scene", { action: "run", room: st.room.id, id }); } catch (e) { fail(e); }
    soon();
  }
  const SCN_ICONS = ["✨", "🎬", "🕯", "☀", "🌙", "📖", "🍽", "🎉", "🧘", "💤", "🎮", "🌅", "🏃", "🎵"];
  function showSceneEditor(sc) {
    const m = $('[data-m="scn"]'), D = devs().filter((d) => isLight(d) || d.domain === "cover" || /^(fan|input_boolean)$/.test(d.domain));
    const cur = (d) => sc?.entities?.[d.id] || (d.domain === "cover" ? { position: d.position ?? (d.state === "closed" ? 0 : 100) } : { state: d.state === "on" ? "on" : "off", brightness: d.brightness });
    let icon = sc?.icon || "✨";
    m.innerHTML = topRow("✨", sc ? "Szene ändern" : "Neue Szene", `für ${esc(st.room.name)} · stell die Geräte so ein, wie die Szene sein soll`)
      + `<div class="lbl">Name</div><input class="sname" maxlength="30" placeholder="z. B. Lesen, Essen, Party" value="${esc(sc?.name || "")}">`
      + `<div class="lbl">Bild</div><div class="opt sicons">${SCN_ICONS.map((i) => `<button data-i="${i}" class="${i === icon ? "on" : ""}">${i}</button>`).join("")}</div>`
      + `<div class="lbl">Geräte (Haken = gehört zur Szene)</div><div class="sdev">${D.length ? "" : `<div class="s">In diesem Raum gibt es keine Lampen oder Rollos.</div>`}</div>`
      + `<div class="btnrow" style="margin-top:14px;display:flex;gap:8px;justify-content:flex-end">${sc ? `<button class="pill" data-delsc style="margin-right:auto;color:#ff9a8a">Szene löschen</button>` : ""}<button class="pill" data-x>Abbrechen</button><button class="pill teal" data-save>✓ Speichern</button></div>`;
    const box = m.querySelector(".sdev");
    for (const d of D) {
      const v = cur(d), inc = sc ? !!sc.entities[d.id] : true, cov = d.domain === "cover", dim = d.domain === "light";
      const r = document.createElement("div"); r.className = "vrow" + (inc ? "" : " offr"); r.dataset.id = d.id; r.style.gridTemplateColumns = "170px 1fr 52px 44px";
      r.innerHTML = `<div class="chk ell"><i>${inc ? "✓" : ""}</i>${esc(d.name)}</div>${cov || dim ? `<input type="range" min="${cov ? 0 : 1}" max="100" value="${cov ? v.position : v.brightness || 60}">` : "<span></span>"}<b>${cov ? v.position + " %" : dim ? (v.brightness || 60) + " %" : ""}</b>${cov ? "<span></span>" : `<span class="sw ${v.state === "on" ? "on" : ""}"></span>`}`;
      r.querySelector(".chk").onclick = () => { r.classList.toggle("offr"); r.querySelector(".chk i").textContent = r.classList.contains("offr") ? "" : "✓"; };
      const sl = r.querySelector("input"); if (sl) sl.oninput = () => (r.querySelector("b").textContent = sl.value + " %");
      r.querySelector(".sw")?.addEventListener("click", (e) => e.target.classList.toggle("on"));
      box.append(r);
    }
    m.querySelectorAll(".sicons button").forEach((b) => (b.onclick = () => { icon = b.dataset.i; m.querySelectorAll(".sicons button").forEach((x) => x.classList.toggle("on", x === b)); }));
    wireX(m);
    m.querySelector("[data-delsc]")?.addEventListener("click", async () => {
      if (!confirm(`Szene „${sc.name}“ löschen?`)) return;
      try { st.scenes = (await post("api/admin/scene", { action: "delete", room: st.room.id, id: sc.id })).scenes; showM(null); renderCards(); toast("Szene gelöscht"); } catch (e) { fail(e); }
    });
    m.querySelector("[data-save]").onclick = async () => {
      const entities = {};
      for (const r of box.querySelectorAll(".vrow:not(.offr)")) {
        const d = st.byId.get(r.dataset.id), sl = r.querySelector("input");
        entities[d.id] = d.domain === "cover" ? { position: +sl.value } : { state: r.querySelector(".sw.on") ? "on" : "off", ...(sl ? { brightness: +sl.value } : {}) };
      }
      try { st.scenes = (await post("api/admin/scene", { action: "save", room: st.room.id, scene: { id: sc?.id, name: m.querySelector(".sname").value, icon, entities } })).scenes; showM(null); renderCards(); toast("Szene gespeichert"); }
      catch (e) { fail(e); }
    };
    showM("scn"); m.querySelector(".sname").focus();
  }

  async function scene(k, b) {
    b?.classList.add("busy"); st.scene = k;
    const ids = devs().filter((d) => isLight(d) || (k === "aus" && /^(media_player|switch)$/.test(d.domain))).map((d) => d.id);
    for (const d of devs().filter(isLight)) setLocal(d, k === "aus" ? { state: "off" } : { state: "on", brightness: { kino: 10, gemuetlich: 45, hell: 100 }[k] });
    try { await post("api/admin/scene", { scene: k, entities: ids }); } catch (e) { fail(e); }
    soon();
  }

  // ---------- Fenster (Modals) ----------
  function showM(name) {
    $$(".modal").forEach((m) => (m.style.display = m.dataset.m === name ? "block" : "none"));
    $(".back").style.display = name ? "block" : "none"; if (name) openPop(null);
    if (!name) clearInterval(st.camT);
  }
  $(".back").onclick = () => showM(null);
  const topRow = (icon, title, sub, extra = "") => `<div class="top"><span class="ic">${icon}</span><div style="flex:1;min-width:0"><div class="t" style="font-size:18px">${title}</div><div class="s">${sub}</div></div>${extra}<span class="x" data-x>✕</span></div>`;
  const wireX = (m) => m.querySelectorAll("[data-x]").forEach((x) => (x.onclick = () => showM(null)));
  function showPick(title, items, onpick) {
    const m = $('[data-m="light"]'); m.innerHTML = topRow("＋", esc(title), "Antippen zum Zeigen") + `<div class="opt" style="margin-top:14px">${items.map(([id, n]) => `<button data-id="${esc(id)}">${esc(n)}</button>`).join("")}</div>`;
    wireX(m); m.querySelectorAll("[data-id]").forEach((b) => (b.onclick = () => { onpick(b.dataset.id); showM(null); })); showM("light");
  }
  function showLight() {
    const m = $('[data-m="light"]'), L = devs().filter(isLight);
    m.innerHTML = topRow(`<span style="color:#ffcc66">${ico("bulb")}</span>`, `Licht · ${esc(st.room.name)}`, "Jede Lampe einzeln") + `<div class="lbl">Lampen</div><div class="ll"></div>`;
    const box = m.querySelector(".ll");
    for (const d of L) {
      const dim = d.domain === "light", on = d.state === "on", v = d.brightness ?? (on ? 100 : 0);
      const r = document.createElement("div"); r.className = "vrow" + (on ? "" : " offr"); r.style.gridTemplateColumns = "150px 1fr 44px 44px";
      r.innerHTML = `<div class="chk ell">${esc(d.name)}</div>${dim ? `<input type="range" min="1" max="100" value="${v || 50}">` : "<span></span>"}<b>${dim && on ? v + " %" : on ? "an" : "aus"}</b><span class="sw ${on ? "on" : ""}"></span>`;
      const sl = r.querySelector("input"); if (sl) { sl.oninput = () => (r.querySelector("b").textContent = sl.value + " %"); sl.onchange = () => bright(d, +sl.value); }
      r.querySelector(".sw").onclick = (e) => { e.target.classList.toggle("on"); r.classList.toggle("offr"); toggle(d); };
      box.append(r);
    }
    wireX(m); showM("light");
  }
  // Klima: alles, was die Anlage über Home Assistant anbietet
  const FAN = { auto: "Auto", silence: "Flüster", quiet: "Flüster", low: "1", "1": "1", "2": "2", "3": "3", "4": "4", "5": "5", medium: "Mittel", high: "Hoch", middle: "Mittel", level1: "1", level2: "2", level3: "3", level4: "4", level5: "5" };
  const fanName = (f) => FAN[String(f).toLowerCase()] || f;
  const SWING = { off: "Fest", vertical: "↕ Hoch/Runter", horizontal: "↔ Links/Rechts", both: "3D", "3d": "3D", on: "Schwenken" };
  const swingName = (s) => SWING[String(s).toLowerCase()] || s;
  const PRESET = { none: "Normal", eco: "🌿 Econo", boost: "⚡ Powerful", away: "Abwesend", comfort: "🍃 Komfort", sleep: "Schlafen", home: "Zuhause", activity: "Aktiv" };
  const presetName = (s) => PRESET[String(s).toLowerCase()] || s;
  const MODEI = { cool: "❄ ", heat: "☀ ", dry: "💧 ", fan_only: "🌀 ", auto: "", heat_cool: "", off: "⏻ " };
  let climId = null, climT = null;
  function showClim(id) { climId = id; drawClim(); showM("clim"); }
  function drawClim() {
    const c = st.clim.find((x) => x.id === climId), m = $('[data-m="clim"]'); if (!c) return;
    const send = async (action, value) => { try { await post("api/admin/climate", { entity_id: c.id, action, value }); } catch (e) { fail(e); } setTimeout(loadExtras, 1500); };
    const chips = (list, cur, name, action) => list.length ? `<div class="opt one" data-act="${action}">${list.map((v) => `<button data-v="${esc(v.id ?? v)}" class="${(v.id ?? v) === cur ? "on" : ""}">${esc(name(v))}</button>`).join("")}</div>` : `<div class="s">Wird von dieser Anlage nicht angeboten</div>`;
    m.innerHTML = topRow(ico("fan"), esc(c.name), `${c.area ? esc(c.area) + " · " : ""}${c.room != null ? "Raum " + fmt(c.room) + " °C" : ""}${c.humidity != null ? " · Luftfeuchte " + c.humidity + " %" : ""}`, `<span class="sw ${c.on ? "on" : ""}" data-pw></span>`)
      + `<div class="bigt"><button class="pm" data-d="-1">−</button><div class="deg">${c.target != null ? fmt(c.target) : "–"}<small> °C</small></div><button class="pm" data-d="1">+</button></div>`
      + `<div class="lbl">Modus</div>${chips(c.modes.filter((x) => x.id !== "off"), c.mode, (v) => (MODEI[v.id] ?? "") + v.name, "mode")}`
      + `<div class="cols"><div><div class="lbl">Lüfter</div>${chips(c.fanModes, c.fan, fanName, "fan").replaceAll(">Auto<", " data-noi18n>Auto<")}</div><div><div class="lbl">Lamellen</div>${chips(c.swingModes, c.swing, swingName, "swing")}</div></div>`
      + `<div class="lbl">Sonderfunktionen</div>${chips(c.presetModes, c.preset, presetName, "preset")}`
      + `<div class="foot"><span>${c.action ? "Gerade: " + esc({ cooling: "kühlt", heating: "heizt", idle: "wartet", drying: "entfeuchtet", fan: "lüftet", off: "aus" }[c.action] || c.action) : ""}</span><span>Timer und Wochenplan folgen mit den Automationen</span></div>`;
    wireX(m);
    m.querySelector("[data-pw]").onclick = (e) => { c.on = !c.on; e.target.classList.toggle("on", c.on); send("power", c.on); };
    m.querySelectorAll(".pm").forEach((b) => (b.onclick = () => { if (c.target == null) return; c.target = clamp(Math.round((c.target + +b.dataset.d * c.step) * 10) / 10, c.min, c.max); m.querySelector(".deg").innerHTML = fmt(c.target) + "<small> °C</small>"; clearTimeout(climT); climT = setTimeout(() => send("temp", c.target), 700); }));
    m.querySelectorAll("[data-act]").forEach((o) => o.querySelectorAll("button").forEach((b) => (b.onclick = () => { o.querySelectorAll("button").forEach((x) => x.classList.toggle("on", x === b)); c[{ mode: "mode", fan: "fan", swing: "swing", preset: "preset" }[o.dataset.act]] = b.dataset.v; send(o.dataset.act, b.dataset.v); })));
  }
  // Musik wie bei Sonos: Boxen wählen, jede eigene Lautstärke, „Alle zusammen“ verschiebt alle gleich weit
  let musId = null;
  function showMus(id) { musId = id; drawMus(); showM("mus"); }
  function drawMus() {
    const spk = st.music?.speakers || [], main = spk.find((s) => s.id === musId), m = $('[data-m="mus"]'); if (!main) return;
    const members = new Set([main.id, ...(main.group || [])]);
    m.innerHTML = `<div class="top"><span class="cover" style="width:54px;height:54px;border-radius:14px;${main.art ? `background-image:url('${esc(main.art)}')` : ""}"></span><div style="flex:1;min-width:0"><div class="t ell" style="font-size:18px">${esc(main.title || "Nichts läuft")}</div><div class="s ell">${esc(main.artist || "")}${main.artist ? " · " : ""}Läuft in ${members.size === 1 ? "1 Raum" : members.size + " Räumen"}</div></div><div class="pl" style="gap:14px"><button data-a="prev">⏮</button><button class="pp" data-a="toggle">${main.playing ? "❚❚" : "▶"}</button><button data-a="next">⏭</button></div><span class="x" data-x>✕</span></div>
      <div class="lbl">Wo soll Musik laufen? – Lautstärke</div>${main.canGroup ? "" : `<div class="s" style="margin-bottom:6px">Diese Box kann keine Gruppen bilden – nur Lautstärke.</div>`}
      <div class="vrow master"><div class="chk">🔊 Alle zusammen</div><input type="range" min="0" max="100" class="mm"><b class="mv"></b></div><div class="sl2"></div>
      <div class="foot"><span>${st.music.musicAssistant ? "Music Assistant verbunden" : ""}</span><span class="pill" data-tab>Mehr im Reiter „Musik“ ›</span></div>`;
    wireX(m);
    m.querySelector("[data-tab]").onclick = () => nav("tab:music");
    m.querySelectorAll("[data-a]").forEach((b) => (b.onclick = async () => { try { await post("api/admin/music", { action: b.dataset.a, entity: main.id }); } catch (e) { fail(e); } setTimeout(loadExtras, 1000); }));
    const list = [main, ...spk.filter((s) => s.id !== main.id)], box = m.querySelector(".sl2"), mm = m.querySelector(".mm"), mv = m.querySelector(".mv");
    let last = 0; const act = () => list.filter((s) => members.has(s.id));
    const master = () => { const a = act(); last = a.length ? Math.round(a.reduce((q, s) => q + (s.volume ?? 0), 0) / a.length) : 0; mm.value = last; mv.textContent = last; };
    const vol = (s, v) => { clearTimeout(s._t); s._t = setTimeout(() => post("api/admin/music", { action: "volume", entity: s.id, value: v }).catch(fail), 250); };
    for (const s of list) {
      const r = document.createElement("div"), on = members.has(s.id); r.className = "vrow" + (on ? "" : " offr");
      r.innerHTML = `<div class="chk ell"><i>${on ? "✓" : ""}</i>${esc(s.name)}</div><input type="range" min="0" max="100" value="${s.volume ?? 0}"><b>${s.volume ?? "–"}</b>`;
      r.querySelector(".chk").onclick = async () => {
        if (s.id === main.id || !main.canGroup) return;
        if (members.has(s.id)) members.delete(s.id); else members.add(s.id);
        main.group = [...members]; drawMus();
        try { await post("api/admin/music", { action: "group", entity: main.id, value: [...members].filter((x) => x !== main.id) }); } catch (e) { fail(e); } setTimeout(loadExtras, 1500);
      };
      const sl = r.querySelector("input"); sl.oninput = () => { s.volume = +sl.value; r.querySelector("b").textContent = s.volume; master(); vol(s, s.volume); };
      box.append(r);
    }
    master();
    mm.oninput = () => { const d = +mm.value - last; for (const s of act()) { s.volume = clamp((s.volume ?? 0) + d, 0, 100); vol(s, s.volume); } last = +mm.value; mv.textContent = last;
      [...box.children].forEach((r, i) => { const s = list[i]; if (members.has(s.id)) { r.querySelector("input").value = s.volume; r.querySelector("b").textContent = s.volume; } }); };
    mm.onchange = master;
  }
  function showCam(d) {
    const m = $('[data-m="cam"]');
    m.innerHTML = topRow(ico("cam"), esc(d.name), "Bild alle 2 Sekunden neu") + `<div class="camimg" style="height:min(60vh,520px);margin-top:14px"></div>`;
    wireX(m); const im = m.querySelector(".camimg"), upd = () => (im.style.backgroundImage = `url('${camUrl(d.id)}&r=${Date.now()}')`); upd();
    clearInterval(st.camT); st.camT = setInterval(upd, 2000); showM("cam");
  }

  // ---------- Wetter (Open-Meteo) ----------
  const W = { lvl: 0, pl: 0, day: 0, hour: 0, n: 7 };
  const dname = (s, long) => new Date(s + "T12:00").toLocaleDateString("de-DE", long ? { weekday: "long", day: "numeric", month: "long" } : { weekday: "short", day: "numeric", month: "numeric" });
  function overview(o) {
    const TX = st.wx.texts, nh = new Date().getHours(), D = o.days, c = D[0].hrs[nh];
    return `<div class="wnow"><div><div class="s">Aktuell ${pad(nh)}:00</div><div style="display:flex;align-items:center;gap:16px;margin-top:4px"><span style="font-size:62px;font-weight:200;line-height:1">${c.t}°</span>${icn(c.c, c.night, 86)}<div style="min-width:0"><div class="t ell" style="font-size:20px">${esc(o.name)}${o.home ? "" : `<button class="wdel" data-del="${esc(o.id)}">entfernen</button>`}</div><div class="s">${o.home ? "Zuhause" : esc(o.region || "Lieblingsort")} · ${TX[c.c]}</div></div></div></div>
      <div class="wkv"><span>Gefühlt</span><span>${c.feel} °C</span><span>Taupunkt</span><span>${c.dew} °C</span><span>Rel. Feuchte</span><span>${c.hu} %</span><span>Luftdruck</span><span>${fmt(c.p)} hPa</span><span>Niederschlag</span><span>${fmt(c.mm)} mm/h</span><span>Wind</span><span>${arr(c.dir, 18)} ${c.ws} km/h · Böen ${c.g}</span></div></div>
      <div class="w4">${[1, 7, 13, 19].map((h) => { const x = D[0].hrs[h]; return `<div><span class="s">${pad(h)}:00</span><span style="grid-row:span 2;text-align:right">${icn(x.c, x.night, 60)}</span><span style="color:#7fc7ff">${DROP}${fmt(x.mm)} mm</span><b style="font-size:20px;font-weight:400">${x.t}°</b></div>`; }).join("")}</div>
      <div class="wl">${D.slice(0, W.n).map((x, i) => `<div class="wr" data-day="${i}"><span><b>${i === 0 ? "Heute" : dname(x.date)}</b></span><span>${icn(x.c, 0, 56)}</span><span style="font-size:15px"><span style="opacity:.7">${x.lo}°</span>&nbsp;&nbsp;<b style="color:#ffd27f;font-size:17px">${x.hi}°</b></span><span style="color:#ffd27f">${SUNI}${fmt(x.sun)} h</span><span style="color:#7fc7ff">${DROP}${x.rp} %</span><span>${x.mm ? fmt(x.mm) + " mm" : "–"}</span><span style="display:flex;align-items:center;gap:6px">${arr(x.dir)} ${x.wind} km/h</span><span>💧 ${x.hum} %</span><span class="chev">›</span></div>`).join("")}</div>`;
  }
  function dayV(o) {
    const x = o.days[W.day], Hh = x.hrs, avg = (a, b, k) => Math.round(Hh.slice(a, b).reduce((q, y) => q + y[k], 0) / (b - a)), sum = (a, b) => Hh.slice(a, b).reduce((q, y) => q + y.mm, 0);
    const nb = (t, a, b) => `<div class="wblk"><div class="s">${t}</div><div>${icn(Hh[a + 2].c, 1, 64)}</div><b style="font-size:22px;font-weight:400">${Math.min(...Hh.slice(a, b).map((y) => y.t))}°</b><div style="color:#7fc7ff;font-size:13px">${DROP}${avg(a, b, "rp")} % · ${fmt(sum(a, b))} mm</div></div>`;
    const s0 = W.day === 0 ? new Date().getHours() : 0;
    return `<div class="wback" data-back>‹ Zurück</div><div class="t" style="font-size:19px;margin:6px 0 10px">${esc(o.name)} · ${dname(x.date, 1)}</div>
      <div class="w3">${nb("Nacht", 0, 7)}<div class="wblk tag"><div class="s">Tag</div><div style="display:flex;align-items:center;justify-content:center;gap:18px">${icn(x.c, 0, 78)}<div style="text-align:left">${arr(x.dir, 34)} <b>${x.wind} km/h</b><div class="s">Böen ${x.gust} km/h</div></div></div>
      <div style="display:flex;justify-content:center;gap:18px;align-items:baseline"><b style="font-size:30px;font-weight:300;color:#ffd27f">${x.hi}°</b><span style="color:#ffd27f">UV ${x.uv} · ${SUNI}${fmt(x.sun)} h</span></div><div style="font-size:13px"><span style="color:#7fc7ff">${DROP}${x.rp} % · ${x.mm ? fmt(x.mm) : "0"} mm</span> · 🌅 ${x.rise} · 🌇 ${x.set}</div></div>${nb("Nacht", 18, 24)}</div>
      <div class="wl" style="max-height:330px">${Hh.slice(s0).map((y, i) => { const h = s0 + i; return `<div class="wr wh" data-hour="${h}"><span>${pad(h)}:00 – <b style="color:#ffd27f">${pad((h + 1) % 24)}:00</b></span><span>${icn(y.c, y.night, 52)}</span><b style="font-size:17px;font-weight:400">${y.t}°</b><span style="color:#ffd27f">${SUNI}${y.sm} min</span><span style="color:#7fc7ff">${DROP}${y.rp} %</span><span>${fmt(y.mm)} mm</span><span style="display:flex;align-items:center;gap:6px">${arr(y.dir)} ${y.ws} km/h</span><span class="chev">›</span></div>`; }).join("")}</div>`;
  }
  function hourV(o) {
    const x = o.days[W.day], y = x.hrs[W.hour], tile = (l, v, c) => `<div class="wtile"><div class="s">${l}</div><b style="color:${c || "#fff"}">${v}</b></div>`;
    return `<div class="wback" data-back>‹ Zurück</div><div class="t" style="font-size:19px;margin:6px 0 14px">${esc(o.name)} · ${dname(x.date, 1)}, ${pad(W.hour)}:00 – ${pad((W.hour + 1) % 24)}:00</div>
      <div class="whr"><div style="text-align:center"><div>${icn(y.c, y.night, 130)}</div><div class="t">${st.wx.texts[y.c]}</div></div>
      <div><div style="display:flex;align-items:center;gap:14px">${arr(y.dir, 62)}<div><b style="font-size:26px;font-weight:400">${y.ws} km/h</b><div class="s">Böen ${y.g} km/h</div></div></div>
      <div style="margin-top:14px;font-size:22px"><span style="color:#ffd27f">Temperatur ${y.t} °C</span><div class="s" style="font-size:15px">Gefühlt ${y.feel} °C · Taupunkt ${y.dew} °C</div></div></div></div>
      <div class="wtiles">${tile("Bedeckung", y.cl + " %")}${tile("Sonnenschein", y.sm + " min", "#ffd27f")}${tile("Niederschlag 1 h", fmt(y.mm) + " mm", "#7fc7ff")}${tile("Niederschlagswahrsch.", y.rp + " %", "#7fc7ff")}${tile("Luftdruck", fmt(y.p) + " hPa")}${tile("Rel. Feuchte", y.hu + " %")}</div>`;
  }
  async function showWx() {
    const m = $('[data-m="wx"]');
    m.innerHTML = topRow("☁", "Wetter", "Wischen für deine Lieblingsorte · Daten: Open-Meteo", `<div class="opt one wlen"><button data-n="7" class="${W.n === 7 ? "on" : ""}">7 Tage</button><button data-n="14" class="${W.n === 14 ? "on" : ""}">14 Tage</button></div><div class="nav2" style="margin-left:12px"><button data-l>‹</button><button data-r>›</button></div>`) + `<div class="wxs"></div><div class="dotsN"></div>`;
    wireX(m); showM("wx");
    const wxs = m.querySelector(".wxs"), dots = m.querySelector(".dotsN");
    if (!st.wx || st.wx.error) { wxs.innerHTML = `<div class="wxp"><div class="wadd">Wetter wird geladen …</div></div>`; await loadWx(); }
    const draw = () => {
      wxs.innerHTML = ""; const deep = W.lvl > 0;
      for (const sel of [".wlen", ".nav2", ".dotsN"]) m.querySelector(sel).style.visibility = deep ? "hidden" : "visible";
      if (st.wx.error) { wxs.innerHTML = `<div class="wxp"><div class="wadd">Wetter nicht erreichbar: ${esc(st.wx.error)}</div></div>`; return; }
      if (!st.wx.places.length) wxs.innerHTML = `<div class="wxp"><div class="wadd">Für „Zuhause“ fehlt in Home Assistant der Standort (Einstellungen → System → Allgemein).</div></div>`;
      st.wx.places.forEach((o, k) => {
        if (deep && k !== W.pl) return;
        const pg = document.createElement("div"); pg.className = "wxp";
        pg.innerHTML = o.error || !o.days?.length ? `<div class="wadd">${esc(o.name)}: ${esc(o.error || "keine Daten")}</div>` : W.lvl === 0 ? overview(o) : W.lvl === 1 ? dayV(o) : hourV(o);
        wxs.append(pg);
      });
      if (!deep) {
        const add = document.createElement("div"); add.className = "wxp";
        add.innerHTML = `<div class="wadd"><div style="font-size:30px">＋</div><div class="t">Ort hinzufügen</div><div class="s">z. B. Urlaubsort oder Familie</div><input placeholder="Ort suchen, z. B. Bonn"><div class="wres"></div></div>`;
        const inp = add.querySelector("input"), res = add.querySelector(".wres"); let t;
        inp.oninput = () => { clearTimeout(t); t = setTimeout(async () => {
          try { const r = await post("api/admin/wx", { action: "search", q: inp.value }); res.innerHTML = ""; for (const x of r.results) { const b = document.createElement("button"); b.innerHTML = `<b>${esc(x.name)}</b> <span class="s">${esc(x.region)}</span>`; b.onclick = async () => { try { await post("api/admin/wx", { action: "add", ...x }); W.pl = st.wx.places.length; await loadWx(); draw(); } catch (e) { fail(e); } }; res.append(b); } }
          catch (e) { res.textContent = e.message; } }, 400); };
        wxs.append(add);
        dots.innerHTML = [...wxs.children].map(() => "<i></i>").join(""); requestAnimationFrame(() => { wxs.scrollLeft = W.pl * wxs.clientWidth; dotUpd(); });
      }
    };
    const dotUpd = () => { const i = Math.round(wxs.scrollLeft / Math.max(1, wxs.clientWidth)); [...dots.children].forEach((d, k) => d.classList.toggle("on", k === i)); };
    wxs.onscroll = () => { if (!W.lvl) dotUpd(); };
    wxs.onclick = async (e) => {
      const b = e.target.closest("[data-back]"), dy = e.target.closest("[data-day]"), hr = e.target.closest("[data-hour]"), del = e.target.closest("[data-del]");
      if (del) { try { await post("api/admin/wx", { action: "remove", id: del.dataset.del }); W.pl = 0; await loadWx(); draw(); } catch (er) { fail(er); } return; }
      if (b) { W.lvl--; draw(); return; }
      if (dy) { W.pl = Math.round(wxs.scrollLeft / wxs.clientWidth); W.day = +dy.dataset.day; W.lvl = 1; draw(); return; }
      if (hr) { W.hour = +hr.dataset.hour; W.lvl = 2; draw(); }
    };
    m.querySelector("[data-l]").onclick = () => wxs.scrollBy({ left: -wxs.clientWidth, behavior: "smooth" });
    m.querySelector("[data-r]").onclick = () => wxs.scrollBy({ left: wxs.clientWidth, behavior: "smooth" });
    m.querySelectorAll(".wlen button").forEach((b) => (b.onclick = () => { W.n = +b.dataset.n; W.pl = Math.round(wxs.scrollLeft / wxs.clientWidth); m.querySelectorAll(".wlen button").forEach((x) => x.classList.toggle("on", x === b)); draw(); }));
    W.lvl = 0; draw();
  }
  $(".wxline").onclick = () => showWx();

  // ---------- Geräte-Fenster am Hotspot ----------
  const stateText = (d) => {
    if (!d) return "";
    if (d.state === "unavailable") return "nicht erreichbar";
    if (d.domain === "light") return d.state === "on" ? (d.brightness != null ? `an · ${d.brightness} %` : "an") : "aus";
    if (d.domain === "cover") return d.position != null ? `${d.position} % offen` : ({ open: "offen", closed: "zu", opening: "öffnet …", closing: "schließt …" })[d.state] || d.state;
    if (d.domain === "media_player") return ({ playing: "spielt", paused: "Pause", off: "aus", idle: "bereit", on: "an", standby: "Standby" })[d.state] || d.state;
    if (d.domain === "binary_sensor") return d.state === "on" ? ({ door: "offen", window: "offen", motion: "Bewegung", occupancy: "belegt" })[d.dc] || "an" : ({ door: "zu", window: "zu", motion: "keine Bewegung" })[d.dc] || "aus";
    if (d.domain === "sensor") return `${fmt(d.state)}${d.unit ? " " + d.unit : ""}`;
    if (d.domain === "climate") return ({ off: "aus", cool: "kühlt", heat: "heizt", auto: "Automatik", dry: "entfeuchtet", fan_only: "lüftet" })[d.state] || d.state;
    return ({ on: "an", off: "aus" })[d.state] || d.state;
  };
  const ICON_OF = { light: "bulb", switch: "plug", cover: "blind", media_player: "spk", climate: "fan", fan: "fan", binary_sensor: "run", camera: "cam", sensor: "therm" };
  function openPop(id, keep) {
    const pop = $(".pop"); st.popFor = id;
    st.hot.forEach((h) => h.el.classList.toggle("sel", h.id === id));
    if (!id) { pop.style.display = "none"; return; }
    const d = st.byId.get(id); if (!d) { pop.style.display = "none"; return; }
    if (keep && pop.contains(document.activeElement)) return;
    let h = `<div class="row"><span class="ic" style="color:${isLight(d) ? "#ffcc66" : d.domain === "binary_sensor" ? "#5dffb1" : "inherit"}">${ico(ICON_OF[d.domain] || "plug")}</span><div style="flex:1;min-width:0"><div class="t ell">${esc(d.name)}</div><div class="s">${esc(stateText(d))}</div></div>${/^(light|switch|fan|input_boolean)$/.test(d.domain) ? `<span class="sw ${d.state === "on" ? "on" : ""}"></span>` : ""}</div>`;
    if (d.domain === "light") h += `<input type="range" min="1" max="100" value="${d.brightness ?? (d.state === "on" ? 100 : 50)}">`;
    if (d.domain === "cover") h += `<input type="range" min="0" max="100" value="${d.position ?? (d.state === "closed" ? 0 : 100)}"><div class="btns"><button data-s="open_cover">▲ Auf</button><button data-s="stop_cover">■ Stopp</button><button data-s="close_cover">▼ Zu</button></div>`;
    if (d.domain === "media_player") h += `<div class="btns"><button data-s="media_play_pause">${d.state === "playing" ? "❚❚ Pause" : "▶ Abspielen"}</button>${st.music?.speakers?.some((s) => s.id === d.id) ? `<button data-mus>🔊 Lautstärke</button>` : `<button data-s="${d.state === "off" ? "turn_on" : "turn_off"}">⏻ ${d.state === "off" ? "Ein" : "Aus"}</button>`}</div>`;
    if (d.domain === "climate") h += `<div class="btns"><button data-clim>Klima öffnen ›</button></div>`;
    if (d.domain === "camera") h += `<div class="camimg" style="background-image:url('${camUrl(d.id)}')"></div>`;
    pop.innerHTML = h; pop.style.display = "block";
    pop.querySelector(".sw")?.addEventListener("click", () => toggle(d));
    const sl = pop.querySelector("input"); if (sl) sl.onchange = () => (d.domain === "light" ? bright(d, +sl.value) : coverTo(d, +sl.value));
    pop.querySelectorAll("[data-s]").forEach((b) => (b.onclick = async () => { try { await ctl2(d, b.dataset.s); } catch (e) { fail(e); } soon(); }));
    pop.querySelector("[data-mus]")?.addEventListener("click", () => showMus(d.id));
    pop.querySelector("[data-clim]")?.addEventListener("click", () => showClim(d.id));
    pop.querySelector(".camimg")?.addEventListener("click", () => showCam(d));
  }
  cv.addEventListener("click", (e) => { if (!st.furn && !st.dragged) openPop(null); });

  // ---------- Möbel bearbeiten ----------
  const fe = $(".fe"), selBox = new THREE.BoxHelper(new THREE.Object3D(), 0x4ef0d2); selBox.visible = false; S.add(selBox);
  // Möbel-Editor: Verlauf (Rückgängig/Wiederholen), Zwischenablage, Mehrfachauswahl, Speichern, Stände
  const SNAPS = [[0.05, "5 cm"], [0.01, "1 cm"], [0.25, "25 cm"], [0, "frei"]];
  st.snap = +(localStorage.getItem("hc_rv_snap") ?? 0.05);
  st.auto = localStorage.getItem("hc_rv_autosave") !== "0";
  st.multi = new Set(); st.hist = []; st.hi = 0; st.savedJson = null; st.top = false;
  const snapV = (v) => (st.snap ? Math.round(v / st.snap) * st.snap : v);
  const r2 = (v) => +(+v).toFixed(2);
  const snapshot = () => JSON.stringify(st.pieces);
  const isDirty = () => snapshot() !== st.savedJson;
  const pieceOf = (k) => st.pieces.find((x) => x.key === k);
  const nameOf = (p) => p.label || CATALOG[p.kind]?.name || p.kind;
  const selList = () => [...st.multi].map(pieceOf).filter(Boolean);
  function commit(label) {
    const j = snapshot(); if (st.hist[st.hi]?.json === j) return status();
    st.hist = st.hist.slice(0, st.hi + 1); st.hist.push({ label, json: j, at: Date.now() });
    if (st.hist.length > 80) st.hist.shift(); st.hi = st.hist.length - 1;
    if (st.auto) saveFurn(); status();
  }
  function rebuildAll() {
    for (const o of [...gF.children]) { gF.remove(o); disposeTree(o); }
    st.flick = []; for (const p of st.pieces) addPieceObj(p); buildDeviceLights();
  }
  function jump(i) {
    if (i < 0 || i >= st.hist.length || i === st.hi) return;
    st.hi = i; st.pieces = JSON.parse(st.hist[i].json); rebuildAll();
    for (const k of [...st.multi]) if (!pieceOf(k)) st.multi.delete(k);
    if (st.sel && !pieceOf(st.sel)) st.sel = null;
    if (st.auto) saveFurn(); select(st.sel); toast(`Stand: ${st.hist[i].label}`);
  }
  const undo = () => (st.hi > 0 ? jump(st.hi - 1) : toast("Nichts mehr rückgängig zu machen"));
  const redo = () => (st.hi < st.hist.length - 1 ? jump(st.hi + 1) : toast("Nichts zum Wiederholen"));
  function status() {
    const el = fe.querySelector(".fst"); if (!el) return;
    const d = isDirty();
    el.className = "fst" + (d ? " dirty" : "");
    el.textContent = !st.saved && st.savedJson == null ? "Vorschlag – noch nicht gespeichert" : d ? (st.auto ? "Speichert …" : "Nicht gespeichert") : "✓ Gespeichert";
    fe.querySelector("[data-undo]")?.toggleAttribute("disabled", st.hi <= 0);
    fe.querySelector("[data-redo]")?.toggleAttribute("disabled", st.hi >= st.hist.length - 1);
  }

  const TOUCH = matchMedia("(pointer: coarse)").matches;
  async function setFurn(on) {
    if (!on && st.furn && isDirty() && !st.auto && st.savedJson != null) {
      if (confirm("Du hast Änderungen, die noch nicht gespeichert sind. Jetzt speichern?\n\nOK = speichern · Abbrechen = Änderungen verwerfen")) await saveFurn(true);
      else { st.pieces = JSON.parse(st.savedJson); rebuildAll(); }
    }
    st.furn = on; root.classList.toggle("furn", on); $('[data-nav="cfg"]').classList.toggle("on", on); openPop(null);
    if (!on) { st.top = false; ctl.minPolarAngle = 0.35; }
    fitCamera(true);
    if (!on) { st.multiTap = false; if (st.auto) await saveFurn(true); st.multi.clear(); select(null); return; }
    st.hist = [{ label: "Beginn", json: snapshot(), at: Date.now() }]; st.hi = 0;
    st.savedJson = st.saved ? snapshot() : null;
    st.multi.clear(); select(null);
  }
  let kn = 0;
  function newKey() { return `${st.room.id}:r${(Date.now() % 2e9).toString(36)}${(kn++ % 1296).toString(36)}`; }
  function saveFurn(now) {
    clearTimeout(st.sv);
    const go = async () => {
      if (!st.saved) { // Vorschlag wird zur eigenen Einrichtung: neue Schlüssel
        const map = {};
        for (const p of st.pieces) { const o = objOf(p.key), nk = newKey(); map[p.key] = nk; if (o) o.userData.key = nk; p.key = nk; }
        if (st.sel) st.sel = map[st.sel] || st.sel; st.multi = new Set([...st.multi].map((k) => map[k] || k));
        for (const h of st.hist) h.json = JSON.stringify(JSON.parse(h.json).map((p) => ({ ...p, key: map[p.key] || p.key })));
        st.saved = true;
      }
      const j = snapshot();
      const pieces = Object.fromEntries(st.pieces.map(({ key: k, ...p }) => [k, p]));
      try {
        const r = await post("api/admin/house-model", { action: "room-furniture", room: st.room.id, pieces });
        st.model.furniture = Object.fromEntries([...Object.entries(st.model.furniture || {}).filter(([k]) => !k.startsWith(st.room.id + ":r")), ...Object.entries(r.furniture)]);
        st.savedJson = j; status();
      } catch (e) { fail(e); status(); }
    };
    if (now) return go(); st.sv = setTimeout(go, 700);
  }
  // nur Bild auffrischen (z. B. beim Schieben eines Reglers) – ohne Verlaufseintrag
  function look(p, rebuild) {
    const o = objOf(p.key);
    if (rebuild) { if (o) { gF.remove(o); disposeTree(o); } addPieceObj(p); } else if (o) placePiece(o, p);
    if (st.sel === p.key || st.multi.has(p.key)) { const s = objOf(st.sel); if (s) selBox.setFromObject(s); }
  }
  function changed(p, rebuild, label = `${nameOf(p)} geändert`) { look(p, rebuild); if (rebuild) buildDeviceLights(); select(p.key, true); commit(label); }
  function select(k, keepPanel, add) {
    if (add && k) { if (st.multi.has(k)) { st.multi.delete(k); k = [...st.multi].pop() || null; } else st.multi.add(k); }
    else { st.multi.clear(); if (k) st.multi.add(k); }
    st.sel = k; const o = k && objOf(k);
    if (o) { selBox.setFromObject(o); selBox.visible = true; } else selBox.visible = false;
    markMulti([...st.multi]);
    if (!keepPanel || !k || add) drawFe();
    else status();
  }
  function clearMarks() { for (const x of gF.children) { x.userData.multiMark?.removeFromParent(); delete x.userData.multiMark; } }

  // ---------- Zwischenablage (auch zwischen Räumen) ----------
  const CLIP = "hc_rv_clip";
  const clip = () => { try { return JSON.parse(localStorage.getItem(CLIP) || "null"); } catch { return null; } };
  function copySel(cut) {
    const L = selList(); if (!L.length) return toast("Erst ein Möbelstück antippen");
    localStorage.setItem(CLIP, JSON.stringify(L.map(({ key, ...p }) => p)));
    if (cut) { removeSel(`${L.length > 1 ? L.length + " Möbel" : nameOf(L[0])} ausgeschnitten`); toast("Ausgeschnitten – mit „Einfügen“ wieder ablegen"); }
    else { toast(L.length > 1 ? `${L.length} Möbel kopiert` : `${nameOf(L[0])} kopiert`); drawFe(); }
  }
  function paste(list = clip(), label = "Eingefügt", off = 0.3) {
    if (!list?.length) return toast("Die Zwischenablage ist leer");
    const cx = list.reduce((a, p) => a + p.x, 0) / list.length, cy = list.reduce((a, p) => a + p.y, 0) / list.length;
    const here = [ctl.target.x + st.cx, ctl.target.z + st.cy];   // aus anderem Raum: in die Mitte der Ansicht
    const fromOther = list.some((p) => !inRoom(p.x, p.y));
    const keys = [];
    for (const p of list) {
      const n = { ...p, key: newKey() }; delete n._same;
      if (fromOther && here) { n.x = r2(here[0] + (p.x - cx)); n.y = r2(here[1] + (p.y - cy)); } else { n.x = r2(p.x + off); n.y = r2(p.y + off); }
      delete n.lock; st.pieces.push(n); addPieceObj(n); keys.push(n.key);
    }
    buildDeviceLights();
    st.sel = keys[keys.length - 1]; const so = objOf(st.sel); if (so) { selBox.setFromObject(so); selBox.visible = true; } markMulti(keys);
    commit(`${label}: ${keys.length > 1 ? keys.length + " Möbel" : nameOf(pieceOf(keys[0]))}`); drawFe();
  }
  function markMulti(keys) { st.multi = new Set(keys); clearMarks(); if (keys.length > 1) selBox.visible = false; if (keys.length > 1) for (const key of keys) { const ob = objOf(key); if (!ob) continue; const b = new THREE.BoxHelper(ob, 0xffcc66); ob.userData.multiMark = b; S.add(b); } }
  const duplicate = () => { const L = selList(); if (!L.length) return toast("Erst ein Möbelstück antippen"); paste(L.map(({ key, ...p }) => ({ ...p, _same: 1 })), "Dupliziert"); };
  function removeSel(label) {
    const L = selList(); if (!L.length) return;
    const locked = L.filter((p) => p.lock); if (locked.length === L.length) return toast("Gesperrt – erst entsperren");
    for (const p of L) { if (p.lock) continue; const o = objOf(p.key); if (o) { o.userData.multiMark?.removeFromParent(); gF.remove(o); disposeTree(o); } }
    st.pieces = st.pieces.filter((x) => !(st.multi.has(x.key) && !x.lock));
    buildDeviceLights(); select(null); commit(label || `${L.length > 1 ? L.length + " Möbel" : nameOf(L[0])} entfernt`);
  }
  function inRoom(x, y) { return st.room.shapes.some((sh) => inPoly(x, y, sh)); }
  function moveSel(dx, dy) {
    const L = selList().filter((p) => !p.lock); if (!L.length) return;
    for (const p of L) { p.x = r2(p.x + dx); p.y = r2(p.y + dy); look(p); }
    clearTimeout(st.mvT); st.mvT = setTimeout(() => commit(`${L.length > 1 ? L.length + " Möbel" : nameOf(L[0])} verschoben`), 400);
    if (fe.querySelector("[data-px]")) { const p = pieceOf(st.sel); fe.querySelector("[data-px]").value = fmt(p.x - minX(), 2); fe.querySelector("[data-py]").value = fmt(p.y - minY(), 2); }
  }
  function rotSel(deg) {
    const L = selList().filter((p) => !p.lock); if (!L.length) return;
    for (const p of L) { p.rot = (((p.rot || 0) + deg) % 360 + 360) % 360; look(p); }
    commit(`${L.length > 1 ? L.length + " Möbel" : nameOf(L[0])} gedreht`); if (L.length === 1) drawFe();
  }
  const minX = () => Math.min(...st.room.shapes.flat().map((q) => q[0])), minY = () => Math.min(...st.room.shapes.flat().map((q) => q[1]));
  // An die nächste Wand rücken: Rücken zur Wand, Front in den Raum
  function toWall(p) {
    const q = full(p); let best = null;
    for (const sh of st.room.shapes) for (let i = 0; i < sh.length; i++) {
      const A = sh[i], B = sh[(i + 1) % sh.length], ux = B[0] - A[0], uy = B[1] - A[1], L = Math.hypot(ux, uy); if (L < 0.3) continue;
      const t = Math.max(0.05, Math.min(L - 0.05, ((p.x - A[0]) * ux + (p.y - A[1]) * uy) / L));
      const fx = A[0] + (ux / L) * t, fy = A[1] + (uy / L) * t, dist = Math.hypot(p.x - fx, p.y - fy);
      let nx = -uy / L, ny = ux / L; if (!inRoom(fx + nx * 0.05, fy + ny * 0.05)) { nx = -nx; ny = -ny; }
      if (!inRoom(fx + nx * 0.05, fy + ny * 0.05)) continue;
      if (!best || dist < best.dist) best = { dist, fx, fy, nx, ny };
    }
    if (!best) return toast("Keine Wand gefunden");
    const depth = p.kind === "ecksofa" ? q.d : q.d ?? 0.4;
    p.rot = ((Math.round((Math.atan2(best.nx, best.ny) * 180) / Math.PI) % 360) + 360) % 360;
    p.x = r2(best.fx + best.nx * (depth / 2 + 0.01)); p.y = r2(best.fy + best.ny * (depth / 2 + 0.01));
    changed(p, false, `${nameOf(p)} an die Wand gerückt`); drawFe();
  }
  function align(how) {
    const L = selList().filter((p) => !p.lock); if (L.length < 2) return;
    const v = { l: Math.min(...L.map((p) => p.x)), r: Math.max(...L.map((p) => p.x)), o: Math.min(...L.map((p) => p.y)), u: Math.max(...L.map((p) => p.y)) };
    const mx = L.reduce((a, p) => a + p.x, 0) / L.length, my = L.reduce((a, p) => a + p.y, 0) / L.length;
    for (const p of L) { if (how === "l") p.x = v.l; if (how === "r") p.x = v.r; if (how === "o") p.y = v.o; if (how === "u") p.y = v.u; if (how === "mx") p.x = r2(mx); if (how === "my") p.y = r2(my); look(p); }
    if (how === "vx" || how === "vy") { const k = how === "vx" ? "x" : "y", s = [...L].sort((a, b) => a[k] - b[k]), a0 = s[0][k], a1 = s[s.length - 1][k]; s.forEach((p, i) => { p[k] = r2(a0 + ((a1 - a0) * i) / (s.length - 1)); look(p); }); }
    markMulti([...st.multi]); commit(`${L.length} Möbel ausgerichtet`);
  }
  function setView(top) {
    st.top = top;
    if (top) { const d = cam.position.distanceTo(ctl.target); ctl.minPolarAngle = 0; cam.position.set(ctl.target.x, ctl.target.y + d * 1.05, ctl.target.z + 0.001); ctl.update(); }
    else { ctl.minPolarAngle = 0.35; fitCamera(true); }
    drawFe();
  }
  async function savesPanel(box) {
    box.innerHTML = `<div class="s">lädt …</div>`;
    let saves = [];
    try { saves = (await post("api/admin/house-model", { action: "room-saves", room: st.room.id })).saves || []; } catch (e) { box.innerHTML = `<div class="s">${esc(e.message)}</div>`; return; }
    box.innerHTML = `<div class="fsv"><input class="fin" data-sname maxlength="40" placeholder="Name, z. B. Weihnachten"><button class="teal" data-sadd>＋ Stand sichern</button></div>`
      + (saves.length ? saves.map((v) => `<div class="fsr"><span class="ell"><b>${esc(v.name)}</b><i>${new Date(v.at).toLocaleString("de-DE", { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" })} · ${Object.keys(v.pieces).length} Möbel</i></span><button data-load="${esc(v.id)}">Laden</button><button class="dang" data-sdel="${esc(v.id)}">✕</button></div>`).join("") : `<div class="s" style="margin-top:6px">Noch keine gesicherten Stände. So kannst du verschiedene Einrichtungen ausprobieren und zurückholen.</div>`);
    box.querySelector("[data-sadd]").onclick = async () => {
      if (!st.saved) await saveFurn(true);
      try { await post("api/admin/house-model", { action: "room-saves", room: st.room.id, op: "add", name: box.querySelector("[data-sname]").value, pieces: Object.fromEntries(st.pieces.map(({ key: k, ...p }) => [k, p])) }); toast("Stand gesichert"); savesPanel(box); } catch (e) { fail(e); }
    };
    box.querySelectorAll("[data-load]").forEach((b) => (b.onclick = () => {
      const v = saves.find((x) => x.id === b.dataset.load); if (!v) return;
      st.pieces = Object.entries(v.pieces).map(([key, p]) => ({ key, ...p })); st.saved = true; rebuildAll(); select(null); commit(`Stand „${v.name}“ geladen`);
    }));
    box.querySelectorAll("[data-sdel]").forEach((b) => (b.onclick = async () => { if (!confirm("Diesen gesicherten Stand löschen?")) return; try { await post("api/admin/house-model", { action: "room-saves", room: st.room.id, op: "delete", id: b.dataset.sdel }); savesPanel(box); } catch (e) { fail(e); } }));
  }
  function catPicker(box, onpick, title) {
    const groups = {}; for (const [k, c] of Object.entries(CATALOG)) (groups[c.group] ||= []).push([k, c.name]);
    box.innerHTML = `<div class="lbl">${title}</div>` + Object.entries(groups).map(([g, l]) => `<div class="lbl" style="margin-top:8px;opacity:.45">${g}</div><div class="cat">${l.map(([k, n]) => `<button data-k="${k}">${n}</button>`).join("")}</div>`).join("");
    box.querySelectorAll("[data-k]").forEach((b) => (b.onclick = () => onpick(b.dataset.k)));
  }
  const KEYS = [["Strg/⌘ + Z", "Rückgängig"], ["Strg/⌘ + ⇧ + Z oder Strg + Y", "Wiederholen"], ["Strg/⌘ + C / X / V", "Kopieren / Ausschneiden / Einfügen"], ["Strg/⌘ + D", "Duplizieren"], ["Strg/⌘ + A", "Alles auswählen"], ["Strg/⌘ + S", "Speichern"], ["Entf / ⌫", "Entfernen"], ["Pfeiltasten", "Verschieben (⇧ = 25 cm, Alt = 1 cm)"], ["R / ⇧ + R", "Drehen 15° / 90°"], ["W", "An die Wand rücken"], ["L", "Sperren / Entsperren"], ["⇧ + Klick", "Mehrere auswählen"], ["Esc", "Auswahl aufheben / Fertig"]];
  const bar = () => `<div class="ftool"><button data-undo title="Rückgängig (Strg+Z)">↶</button><button data-redo title="Wiederholen (Strg+Y)">↷</button><button data-hist title="Verlauf: mehrere Schritte zurück">🕘 Verlauf</button><button class="teal" data-save title="Speichern (Strg+S)">💾 Speichern</button></div><div class="fst"></div><div class="fhist"></div>`;
  function wireBar() {
    fe.querySelector("[data-undo]").onclick = undo; fe.querySelector("[data-redo]").onclick = redo;
    fe.querySelector("[data-save]").onclick = async () => { await saveFurn(true); toast("Gespeichert"); };
    fe.querySelector("[data-hist]").onclick = () => {
      const h = fe.querySelector(".fhist"); if (h.innerHTML) { h.innerHTML = ""; return; }
      h.innerHTML = st.hist.map((x, i) => ({ x, i })).reverse().slice(0, 25).map(({ x, i }) => `<button data-j="${i}" class="${i === st.hi ? "on" : i > st.hi ? "fut" : ""}"><b>${i === st.hi ? "●" : i > st.hi ? "↷" : "↶"}</b><span class="ell">${esc(x.label)}</span><i>${new Date(x.at).toLocaleTimeString("de-DE", { hour: "2-digit", minute: "2-digit", second: "2-digit" })}</i></button>`).join("");
      h.querySelectorAll("[data-j]").forEach((b) => (b.onclick = () => { jump(+b.dataset.j); }));
    };
    status();
  }

  function drawFe() {
    const L = selList();
    if (L.length > 1) {
      fe.innerHTML = `<div class="row" style="justify-content:space-between"><div class="t" style="font-size:17px">${L.length} Möbel ausgewählt</div><span class="x" data-close>✕</span></div>${bar()}
        <div class="s" style="margin:8px 0">Ziehen verschiebt alle zusammen. ${TOUCH && st.multiTap ? "Antippen nimmt eins dazu oder wieder weg." : "⇧ + Klick nimmt eins dazu oder wieder weg."}</div>
        <div class="lbl">Drehen</div><div class="btnrow"><button data-r="-90">⟲ 90°</button><button data-r="-15">−15°</button><button data-r="15">+15°</button><button data-r="90">⟳ 90°</button></div>
        <div class="lbl">Ausrichten</div><div class="btnrow"><button data-al="l">⇤ links</button><button data-al="r">rechts ⇥</button><button data-al="o">⤒ oben</button><button data-al="u">unten ⤓</button><button data-al="mx">Mitte ↕</button><button data-al="my">Mitte ↔</button>${L.length > 2 ? `<button data-al="vx">gleiche Abstände ↔</button><button data-al="vy">gleiche Abstände ↕</button>` : ""}</div>
        <div class="lbl">Bearbeiten</div><div class="btnrow"><button data-copy>⧉ Kopieren</button><button data-cut>✂ Ausschneiden</button><button data-dup>⧉＋ Duplizieren</button><button data-lockall>🔒 Sperren</button><button data-unlockall>🔓 Entsperren</button><button class="dang" data-del>🗑 Entfernen</button></div>`;
      wireBar();
      fe.querySelector("[data-close]").onclick = () => { clearMarks(); select(null); };
      fe.querySelectorAll("[data-r]").forEach((b) => (b.onclick = () => rotSel(+b.dataset.r)));
      fe.querySelectorAll("[data-al]").forEach((b) => (b.onclick = () => align(b.dataset.al)));
      fe.querySelector("[data-copy]").onclick = () => copySel(false); fe.querySelector("[data-cut]").onclick = () => copySel(true);
      fe.querySelector("[data-dup]").onclick = duplicate; fe.querySelector("[data-del]").onclick = () => removeSel();
      fe.querySelector("[data-lockall]").onclick = () => { L.forEach((p) => (p.lock = true)); commit(`${L.length} Möbel gesperrt`); toast("Gesperrt"); };
      fe.querySelector("[data-unlockall]").onclick = () => { L.forEach((p) => delete p.lock); commit(`${L.length} Möbel entsperrt`); toast("Entsperrt"); };
      return;
    }
    const p = pieceOf(st.sel);
    if (!p) {
      const cl = clip();
      fe.innerHTML = `<div class="row" style="justify-content:space-between"><div class="t" style="font-size:17px">Einrichtung · ${esc(st.room.name)}</div><span class="x" data-done title="Fertig">✕</span></div>${bar()}
        <div class="s" style="margin-top:6px">${st.saved ? "Deine eigene Einrichtung." : "Das ist ein Vorschlag. Sobald du etwas änderst, wird er deine Einrichtung."} Möbel antippen zum Ändern, ziehen zum Verschieben${TOUCH ? ", „Mehrere antippen“ für mehrere auf einmal" : ", ⇧ + Klick für mehrere"}.</div>
        <div class="btnrow"><button class="teal" data-add>＋ Möbel</button>${cl?.length ? `<button data-paste>📋 Einfügen (${cl.length})</button>` : ""}<button data-mt class="${st.multiTap ? "on" : ""}">${st.multiTap ? "☑" : "☐"} Mehrere antippen</button><button data-all>Alles auswählen</button><button data-view>${st.top ? "◇ Schräg ansehen" : "⬚ Von oben ansehen"}</button></div>
        <div class="lbl">Einstellungen</div>
        <div class="sl"><span>Raster</span><div class="opt" data-snap>${SNAPS.map(([v, n]) => `<button data-val="${v}" class="${st.snap === v ? "on" : ""}">${n}</button>`).join("")}</div></div>
        <div class="sl"><span>Speichern</span><div class="opt" data-auto><button data-val="1" class="${st.auto ? "on" : ""}">automatisch</button><button data-val="0" class="${st.auto ? "" : "on"}">nur mit 💾</button></div></div>
        <details class="fdet"><summary>💾 Gesicherte Stände (Einrichtungen merken und zurückholen)</summary><div class="fsaves"></div></details>
        ${TOUCH ? "" : `<details class="fdet"><summary>⌨ Tastenkürzel</summary><div class="fkeys">${KEYS.map(([k, t]) => `<kbd>${k}</kbd><span>${t}</span>`).join("")}</div></details>`}
        <div class="btnrow" style="margin-top:12px">${!isDirty() || st.savedJson == null ? "" : `<button data-discard>↺ Ungespeichertes verwerfen</button>`}${st.saved ? `<button class="dang" data-reset>Vorschlag zeigen</button>` : ""}${st.pieces.length ? `<button class="dang" data-clear>Raum leer räumen</button>` : ""}<button class="teal" data-done2>✓ Fertig</button></div><div class="catbox"></div>`;
      wireBar();
      fe.querySelector("[data-done]").onclick = () => setFurn(false); fe.querySelector("[data-done2]").onclick = () => setFurn(false);
      fe.querySelector("[data-view]").onclick = () => setView(!st.top);
      fe.querySelector("[data-paste]")?.addEventListener("click", () => paste());
      fe.querySelector("[data-all]").onclick = () => selectAll();
      fe.querySelector("[data-mt]").onclick = () => { st.multiTap = !st.multiTap; toast(st.multiTap ? "Jetzt mehrere Möbel antippen" : "Einzeln auswählen"); drawFe(); };
      fe.querySelectorAll("[data-snap] button").forEach((b) => (b.onclick = () => { st.snap = +b.dataset.val; localStorage.setItem("hc_rv_snap", st.snap); drawFe(); }));
      fe.querySelectorAll("[data-auto] button").forEach((b) => (b.onclick = () => { st.auto = b.dataset.val === "1"; localStorage.setItem("hc_rv_autosave", st.auto ? "1" : "0"); if (st.auto && isDirty()) saveFurn(true); drawFe(); }));
      const det = fe.querySelector(".fdet"); det.addEventListener("toggle", () => { if (det.open) savesPanel(fe.querySelector(".fsaves")); });
      fe.querySelector("[data-discard]")?.addEventListener("click", () => { st.pieces = JSON.parse(st.savedJson); rebuildAll(); commit("Ungespeichertes verworfen"); drawFe(); });
      fe.querySelector("[data-clear]")?.addEventListener("click", () => { if (!confirm("Alle Möbel aus diesem Raum entfernen? (Mit ↶ kannst du es zurückholen.)")) return; st.multi = new Set(st.pieces.filter((x) => !x.lock).map((x) => x.key)); removeSel("Raum leer geräumt"); });
      fe.querySelector("[data-reset]")?.addEventListener("click", async () => { if (!confirm("Eigene Einrichtung dieses Raums löschen und wieder den Vorschlag zeigen? Tipp: vorher unter „Gesicherte Stände“ sichern.")) return; try { await post("api/admin/house-model", { action: "room-furniture", room: st.room.id, pieces: {} }); st.model.furniture = Object.fromEntries(Object.entries(st.model.furniture || {}).filter(([k]) => !k.startsWith(st.room.id + ":r"))); buildRoom(); st.hist = [{ label: "Vorschlag", json: snapshot(), at: Date.now() }]; st.hi = 0; st.savedJson = null; drawFe(); } catch (e) { fail(e); } });
      fe.querySelector("[data-add]").onclick = () => catPicker(fe.querySelector(".catbox"), (k) => {
        const n = { key: newKey(), kind: k, x: r2(snapV(ctl.target.x + st.cx)), y: r2(snapV(ctl.target.z + st.cy)), rot: 0 };
        st.pieces.push(n); addPieceObj(n); buildDeviceLights(); select(n.key); commit(`${CATALOG[k].name} hinzugefügt`);
      }, "Was möchtest du hinzufügen?");
      return;
    }
    const q = full(p), c = CATALOG[p.kind], lk = !!p.lock;
    const sl = (k, label, min, max, step, unit = "m") => `<div class="sl"><span>${label}</span><input type="range" data-k="${k}" min="${min}" max="${max}" step="${step}" value="${q[k] ?? 0}" ${lk ? "disabled" : ""}><input class="fnum" data-n="${k}" value="${unit === "m" ? fmt(q[k] ?? 0, 2) : q[k] ?? 0}" ${lk ? "disabled" : ""}>${unit === "m" ? "<i>m</i>" : "<i></i>"}</div>`;
    const lightKinds = { stehlampe: ["light", "switch"], deckenlampe: ["light", "switch"], vitrine: ["light"], tv: ["media_player"], klima: ["climate", "switch"], laufband: ["switch", "sensor", "binary_sensor"], heimtrainer: ["switch", "sensor", "binary_sensor"], waschmaschine: ["switch", "sensor", "binary_sensor"], trockner: ["switch", "sensor", "binary_sensor"] }[p.kind];
    const devOpts = lightKinds ? devs().filter((d) => lightKinds.includes(d.domain)) : [];
    fe.innerHTML = `<div class="row" style="justify-content:space-between;gap:8px"><input class="fin ftitle" data-label maxlength="30" value="${esc(p.label || "")}" placeholder="${esc(c.name)}" title="Eigener Name"><button class="flock ${lk ? "on" : ""}" data-lock title="${lk ? "Entsperren (L)" : "Sperren, damit es nicht verrutscht (L)"}">${lk ? "🔒" : "🔓"}</button><span class="x" data-close>✕</span></div>${bar()}
      ${lk ? `<div class="s" style="margin:8px 0;color:#ffcc66">Gesperrt – kann nicht verschoben oder geändert werden.</div>` : ""}
      <div class="lbl">Position (Meter ab linker / oberer Raumecke)</div>
      <div class="fpos"><span>↔</span><button data-mv="-1,0">‹</button><input class="fnum" data-px value="${fmt(p.x - minX(), 2)}" ${lk ? "disabled" : ""}><button data-mv="1,0">›</button><span>↕</span><button data-mv="0,-1">‹</button><input class="fnum" data-py value="${fmt(p.y - minY(), 2)}" ${lk ? "disabled" : ""}><button data-mv="0,1">›</button></div>
      <div class="btnrow"><button data-wall ${lk ? "disabled" : ""}>⇲ An die Wand rücken</button><button data-center ${lk ? "disabled" : ""}>◎ In die Mitte der Ansicht</button></div>
      <div class="lbl">Größe</div>${sl("w", p.kind === "ecksofa" ? "Lange Seite" : "Breite", 0.2, 6, 0.05)}${p.kind === "ecksofa" ? sl("l2", "Kurze Seite", 1.2, 5, 0.05) : ""}${sl("d", p.kind === "ecksofa" ? "Sitztiefe" : "Tiefe", 0.02, 3, 0.01)}${sl("h", "Höhe", 0.02, 2.5, 0.01)}${c.wall || p.kind === "pflanze" || p.kind === "kerzen" ? sl("e", "über Boden", 0, 2.4, 0.01) : ""}
      ${p.kind === "esstisch" ? sl("v", "Stühle", 0, 8, 1, "n") : ""}
      <div class="btnrow"><button data-std ${lk ? "disabled" : ""}>↺ Standardgröße</button><button data-big="1.1" ${lk ? "disabled" : ""}>＋10 %</button><button data-big="0.9" ${lk ? "disabled" : ""}>−10 %</button></div>
      ${p.kind === "teppich" ? `<div class="sl"><span>Muster</span><div class="opt" data-v><button data-val="0" class="${(q.v | 0) === 0 ? "on" : ""}">Streifen</button><button data-val="1" class="${q.v === 1 ? "on" : ""}">Schlicht</button></div></div>` : ""}
      ${p.kind === "pflanze" ? `<div class="sl"><span>Pflanze</span><div class="opt" data-v><button data-val="2" class="${q.v !== 4 ? "on" : ""}">Groß</button><button data-val="4" class="${q.v === 4 ? "on" : ""}">Buschig</button></div></div>` : ""}
      ${p.kind === "bild" ? `<div class="sl"><span>Motiv</span><div class="opt" data-v><button data-val="0" class="${(q.v | 0) === 0 ? "on" : ""}">Kranz</button><button data-val="1" class="${q.v === 1 ? "on" : ""}">Kreise</button></div></div>` : ""}
      ${p.kind === "ecksofa" ? `<div class="sl"><span>Ecke</span><div class="opt" data-side><button data-val="l" class="${q.side === "l" ? "on" : ""}">links</button><button data-val="r" class="${q.side !== "l" ? "on" : ""}">rechts</button></div></div>` : ""}
      <div class="lbl">Drehen</div><div class="btnrow"><button data-rot="-90">⟲ 90°</button><button data-rot="-15">−15°</button><button data-rot="15">+15°</button><button data-rot="90">⟳ 90°</button><button data-rot="180">↻ 180°</button><input class="fnum" data-deg value="${p.rot || 0}" title="Winkel in Grad" ${lk ? "disabled" : ""}><i>°</i></div>
      ${c.color || p.color ? `<div class="lbl">Farbe</div><div class="sw8">${COLORS.map(([hx, n]) => `<button title="${n}" data-c="${hx}" style="background:${hx}" class="${(p.color || c.color) === hx ? "on" : ""}"></button>`).join("")}<input type="color" data-cc value="${p.color || c.color || "#ffffff"}" title="Eigene Farbe"></div>` : ""}
      ${lightKinds ? `<div class="lbl">Gerät verknüpfen</div><select data-ent><option value="">– kein Gerät –</option>${devOpts.map((d) => `<option value="${esc(d.id)}" ${p.entity === d.id ? "selected" : ""}>${esc(d.name)}</option>`).join("")}</select>${devOpts.length ? "" : `<div class="s" style="margin-top:4px">In diesem Raum gibt es kein passendes Gerät.</div>`}` : ""}
      <div class="lbl">Bearbeiten</div>
      <div class="btnrow"><button data-copy>⧉ Kopieren</button><button data-cut ${lk ? "disabled" : ""}>✂ Ausschneiden</button>${clip()?.length ? `<button data-paste>📋 Einfügen</button>` : ""}<button data-dup>⧉＋ Duplizieren</button><button data-swap ${lk ? "disabled" : ""}>⇄ Austauschen</button><button class="dang" data-del ${lk ? "disabled" : ""}>🗑 Entfernen</button></div><div class="catbox"></div>`;
    wireBar();
    const dis = lk ? () => toast("Gesperrt – erst 🔓 entsperren") : null;
    fe.querySelector("[data-close]").onclick = () => select(null);
    fe.querySelector("[data-label]").onchange = (e) => { p.label = e.target.value.trim() || undefined; if (!p.label) delete p.label; commit(`Name: ${nameOf(p)}`); };
    fe.querySelector("[data-lock]").onclick = () => { if (p.lock) delete p.lock; else p.lock = true; commit(`${nameOf(p)} ${p.lock ? "gesperrt" : "entsperrt"}`); drawFe(); };
    fe.querySelectorAll("input[type=range]").forEach((inp) => {
      inp.oninput = () => { const k = inp.dataset.k; p[k] = k === "v" ? +inp.value : r2(inp.value); fe.querySelector(`[data-n="${k}"]`).value = k === "v" ? p[k] : fmt(p[k], 2); clearTimeout(st.rb); st.rb = setTimeout(() => look(p, true), 50); };
      inp.onchange = () => { clearTimeout(st.rb); look(p, true); buildDeviceLights(); commit(`${nameOf(p)}: Größe geändert`); };
    });
    fe.querySelectorAll("[data-n]").forEach((inp) => (inp.onchange = () => { const k = inp.dataset.n, v = parseFloat(inp.value.replace(",", ".")); if (!isFinite(v)) return drawFe(); p[k] = k === "v" ? Math.round(v) : r2(Math.max(0.01, v)); changed(p, true, `${nameOf(p)}: Größe geändert`); drawFe(); }));
    const posIn = () => { const vx = parseFloat(fe.querySelector("[data-px]").value.replace(",", ".")), vy = parseFloat(fe.querySelector("[data-py]").value.replace(",", ".")); if (isFinite(vx)) p.x = r2(minX() + vx); if (isFinite(vy)) p.y = r2(minY() + vy); changed(p, false, `${nameOf(p)} verschoben`); };
    fe.querySelector("[data-px]").onchange = posIn; fe.querySelector("[data-py]").onchange = posIn;
    fe.querySelectorAll("[data-mv]").forEach((b) => (b.onclick = () => { if (dis) return dis(); const [a, d] = b.dataset.mv.split(",").map(Number), s = st.snap || 0.05; moveSel(a * s, d * s); }));
    fe.querySelector("[data-wall]").onclick = () => toWall(p);
    fe.querySelector("[data-center]").onclick = () => { p.x = r2(ctl.target.x + st.cx); p.y = r2(ctl.target.z + st.cy); changed(p, false, `${nameOf(p)} in die Mitte`); drawFe(); };
    fe.querySelector("[data-std]").onclick = () => { for (const k of ["w", "h", "d", "l2", "e"]) delete p[k]; changed(p, true, `${nameOf(p)}: Standardgröße`); drawFe(); };
    fe.querySelectorAll("[data-big]").forEach((b) => (b.onclick = () => { const f = +b.dataset.big; for (const k of ["w", "h", "d", "l2"]) if (q[k] != null) p[k] = r2(q[k] * f); changed(p, true, `${nameOf(p)}: ${f > 1 ? "größer" : "kleiner"}`); drawFe(); }));
    fe.querySelectorAll("[data-v] button").forEach((b) => (b.onclick = () => { if (dis) return dis(); p.v = +b.dataset.val; changed(p, true); drawFe(); }));
    fe.querySelectorAll("[data-side] button").forEach((b) => (b.onclick = () => { if (dis) return dis(); p.side = b.dataset.val; changed(p, true, `${nameOf(p)} gespiegelt`); drawFe(); }));
    fe.querySelectorAll("[data-rot]").forEach((b) => (b.onclick = () => { if (dis) return dis(); rotSel(+b.dataset.rot); }));
    fe.querySelector("[data-deg]").onchange = (e) => { const v = parseFloat(e.target.value); if (!isFinite(v)) return; p.rot = ((Math.round(v) % 360) + 360) % 360; changed(p, false, `${nameOf(p)} gedreht`); };
    fe.querySelectorAll("[data-c]").forEach((b) => (b.onclick = () => { if (dis) return dis(); p.color = b.dataset.c; changed(p, true, `${nameOf(p)}: Farbe`); drawFe(); }));
    fe.querySelector("[data-cc]")?.addEventListener("change", (e) => { if (dis) return dis(); p.color = e.target.value; changed(p, true, `${nameOf(p)}: Farbe`); drawFe(); });
    fe.querySelector("[data-ent]")?.addEventListener("change", (e) => { p.entity = e.target.value || undefined; if (!p.entity) delete p.entity; changed(p, true, `${nameOf(p)}: Gerät`); });
    fe.querySelector("[data-copy]").onclick = () => copySel(false);
    fe.querySelector("[data-cut]").onclick = () => copySel(true);
    fe.querySelector("[data-paste]")?.addEventListener("click", () => paste());
    fe.querySelector("[data-dup]").onclick = duplicate;
    fe.querySelector("[data-swap]").onclick = () => catPicker(fe.querySelector(".catbox"), (k) => {
      const keep = { key: p.key, kind: k, x: p.x, y: p.y, rot: p.rot || 0, ...(p.label ? {} : {}) };
      Object.keys(p).forEach((x) => delete p[x]); Object.assign(p, keep); changed(p, true, `Ausgetauscht gegen ${CATALOG[k].name}`); drawFe();
    }, "Austauschen gegen …");
    fe.querySelector("[data-del]").onclick = () => removeSel();
  }
  function selectAll() { const keys = st.pieces.map((x) => x.key); if (!keys.length) return; st.sel = keys[keys.length - 1]; const o = objOf(st.sel); if (o) { selBox.setFromObject(o); selBox.visible = true; } markMulti(keys); drawFe(); }

  // ---------- Maus / Finger im 3D-Raum ----------
  const ray = new THREE.Raycaster(), ndc = new THREE.Vector2(), floorP = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0);
  const toNdc = (e) => { const b = cv.getBoundingClientRect(); ndc.set(((e.clientX - b.left) / b.width) * 2 - 1, -((e.clientY - b.top) / b.height) * 2 + 1); ray.setFromCamera(ndc, cam); };
  const pickAt = (e) => { toNdc(e); const hit = ray.intersectObjects(gF.children.filter((o) => o.visible), true)[0]; let o = hit?.object; while (o && !o.userData.key) o = o.parent; return o || null; };
  cv.addEventListener("pointerdown", (e) => {
    st.dragged = false; st.downAt = [e.clientX, e.clientY]; if (!st.furn) return;
    const o = pickAt(e); if (!o) return;
    const k = o.userData.key, add = e.shiftKey || e.metaKey || e.ctrlKey || st.multiTap;
    if (add) { select(k, false, true); markMulti([...st.multi]); return; }
    if (!st.multi.has(k)) { clearMarks(); select(k); }
    const pt = new THREE.Vector3(); ray.ray.intersectPlane(floorP, pt);
    const L = selList(); if (L.some((p) => p.lock)) { toast("Gesperrt – erst 🔓 entsperren"); return; }
    st.drag = { list: L.map((p) => ({ p, ox: p.x, oy: p.y })), sx: pt.x, sz: pt.z }; ctl.enabled = false; cv.setPointerCapture(e.pointerId);
  });
  cv.addEventListener("pointermove", (e) => {
    if (!st.drag) return; toNdc(e); const pt = new THREE.Vector3(); if (!ray.ray.intersectPlane(floorP, pt)) return;
    const dx = snapV(pt.x - st.drag.sx), dz = snapV(pt.z - st.drag.sz);
    for (const { p, ox, oy } of st.drag.list) { p.x = r2(ox + dx); p.y = r2(oy + dz); placePiece(objOf(p.key), p); objOf(p.key)?.userData.multiMark?.update(); }
    const s = objOf(st.sel); if (s) selBox.setFromObject(s); st.dragged = true;
    const px = fe.querySelector("[data-px]"); if (px) { const p = pieceOf(st.sel); px.value = fmt(p.x - minX(), 2); fe.querySelector("[data-py]").value = fmt(p.y - minY(), 2); }
  });
  const endDrag = (e) => {
    if (!st.drag) {   // Klick ins Leere im Bearbeiten-Modus: Auswahl aufheben
      if (st.furn && e?.type === "pointerup" && st.downAt && Math.hypot(e.clientX - st.downAt[0], e.clientY - st.downAt[1]) < 5 && !pickAt(e) && st.multi.size) { clearMarks(); select(null); }
      return;
    }
    ctl.enabled = true;
    if (st.dragged) { const L = st.drag.list; buildDeviceLights(); commit(`${L.length > 1 ? L.length + " Möbel" : nameOf(L[0].p)} verschoben`); }
    st.drag = null; setTimeout(() => (st.dragged = false), 0);
  };
  cv.addEventListener("pointerup", endDrag); cv.addEventListener("pointercancel", endDrag);
  // Tastenkürzel im Bearbeiten-Modus
  function furnKey(e) {
    if (!st.furn || e.target.closest?.("input,select,textarea")) return false;
    const m = e.metaKey || e.ctrlKey, k = e.key.toLowerCase();
    const hit = (f) => { e.preventDefault(); f(); return true; };
    if (m && k === "z") return hit(e.shiftKey ? redo : undo);
    if (m && k === "y") return hit(redo);
    if (m && k === "c") return hit(() => copySel(false));
    if (m && k === "x") return hit(() => copySel(true));
    if (m && k === "v") return hit(() => paste());
    if (m && k === "d") return hit(duplicate);
    if (m && k === "a") return hit(selectAll);
    if (m && k === "s") return hit(async () => { await saveFurn(true); toast("Gespeichert"); });
    if (m) return false;
    if (k === "delete" || k === "backspace") return hit(() => removeSel());
    const step = e.shiftKey ? 0.25 : e.altKey ? 0.01 : st.snap || 0.05;
    if (k === "arrowleft") return hit(() => moveSel(-step, 0));
    if (k === "arrowright") return hit(() => moveSel(step, 0));
    if (k === "arrowup") return hit(() => moveSel(0, -step));
    if (k === "arrowdown") return hit(() => moveSel(0, step));
    if (k === "r") return hit(() => rotSel(e.shiftKey ? 90 : 15));
    if (k === "w" && st.sel) return hit(() => toWall(pieceOf(st.sel)));
    if (k === "l" && st.multi.size) return hit(() => { const L = selList(), on = !L.every((p) => p.lock); L.forEach((p) => (on ? (p.lock = true) : delete p.lock)); commit(`${L.length > 1 ? L.length + " Möbel" : nameOf(L[0])} ${on ? "gesperrt" : "entsperrt"}`); drawFe(); });
    if (k === "escape" && st.multi.size) return hit(() => { clearMarks(); select(null); });
    return false;
  }

  // Profilbild in der linken Leiste (Bild der HA-Person, sonst Anfangsbuchstabe)
  async function loadMe() {
    const av = $(".ava");
    try {
      const me = await api("api/admin/me");
      av.textContent = (me.name || "").trim().charAt(0).toUpperCase(); av.title = me.name ? "Angemeldet: " + me.name : "Angemeldet";
      if (me.picture) {
        const r = await fetch(me.picture, { headers: opts.token ? { "x-homecontrol-token": opts.token } : {} });
        if (r.ok) { av.style.backgroundImage = `url('${URL.createObjectURL(await r.blob())}')`; av.textContent = ""; av.classList.add("img"); }
      }
    } catch { av.textContent = ""; }
    if (!av.textContent && !av.classList.contains("img")) av.innerHTML = `<svg viewBox="0 0 24 24" width="22" height="22" fill="currentColor" opacity=".85"><circle cx="12" cy="8.5" r="4"/><path d="M4 20c.8-4 4-6 8-6s7.2 2 8 6z"/></svg>`;
  }

  // ---------- Navigation ----------
  async function nav(where) {
    if (where === "furn") return setFurn(!st.furn);
    if (where === "cfg") return showCfg();
    if (st.furn) await saveFurn(true);
    close();
    if (where === "logout") {
      if (sessionStorage.getItem("hc_token")) { sessionStorage.removeItem("hc_token"); location.reload(); return; }
      // In Home Assistant (Seitenleiste): Abmelden geht über dein HA-Profil
      try { window.top.location.href = "/profile/general"; } catch { location.href = "/profile/general"; }
      return;
    }
    opts.onNav?.(where.startsWith("tab:") ? where.slice(4) : null);
  }
  $$("[data-nav]").forEach((b) => (b.onclick = () => nav(b.dataset.nav)));
  const onKey = (e) => { if (furnKey(e)) return; if (e.key === "Escape") { if ($(".back").style.display === "block") showM(null); else if (st.furn) setFurn(false); else nav("close"); } };
  addEventListener("keydown", onKey);

  // ---------- Schleife ----------
  let frame = 0, raf = 0, alive = true;
  function loop(t) {
    if (!alive) return;
    ctl.update();
    const dx = cam.position.x - ctl.target.x, dz = cam.position.z - ctl.target.z, l = Math.hypot(dx, dz) || 1;
    for (const w of st.walls) { const full = (w.nx * dx + w.ny * dz) / l < 0.15; w.fullG.visible = full; w.stubG.visible = !full; }
    // Wandgeräte (Fernseher, Klima, Bilder …) an einer weggeschnittenen Wand nicht in der Luft schweben lassen
    for (const o of gF.children) {
      const k = o.userData.piece?.kind; if (!k || !CATALOG[k]?.wall || k === "deckenlampe") continue;
      const a = o.rotation.y; o.visible = st.furn || (-Math.sin(a) * dx - Math.cos(a) * dz) / l < 0.15;
    }
    // hohe Schränke mit dem Rücken zur Kamera (an einer weggeschnittenen Wand) durchsichtig, damit sie den Raum nicht verdecken
    for (const o of gF.children) {
      const pc = o.userData.piece; if (!pc || CATALOG[pc.kind]?.wall) continue;
      const tall = (pc.h ?? CATALOG[pc.kind]?.h ?? 0) > 1.15, a = o.rotation.y;
      const ghost = tall && (Math.sin(a) * dx + Math.cos(a) * dz) / l < -0.35 && !(st.furn && (st.sel === pc.key || st.multi?.has(pc.key)));
      if (!!o.userData.ghost === ghost) continue;
      o.userData.ghost = ghost;
      o.traverse((m) => { if (!m.isMesh) return; const ms = Array.isArray(m.material) ? m.material : [m.material];
        for (const x of ms) { if (x.userData.op == null) x.userData.op = x.opacity; x.transparent = ghost || x.userData.op < 1; x.opacity = ghost ? 0.18 : x.userData.op; x.depthWrite = !ghost; x.needsUpdate = true; }
        m.castShadow = !ghost; });
    }
    for (const r of st.rollos) { r.now += (r.want - r.now) * 0.06; setRollo(r, r.now); }
    for (const f of st.flick) f(t);
    if (st.sel) { const o = objOf(st.sel); if (o) selBox.setFromObject(o); }
    R.render(S, cam);
    const W2 = VW(), H = VH();
    for (const h of st.hot) { const v = h.pos().project(cam); h.el.style.left = ((v.x + 1) / 2) * W2 + "px"; h.el.style.top = ((1 - v.y) / 2) * H + "px"; h.x = ((v.x + 1) / 2) * W2; h.y = ((1 - v.y) / 2) * H; }
    if (st.popFor) { const h = st.hot.find((x) => x.id === st.popFor), pop = $(".pop"); if (h) { pop.style.left = h.x + "px"; pop.style.top = h.y + "px"; pop.classList.toggle("flip", h.x > W2 - 680); } else { pop.style.left = W2 / 2 + "px"; pop.style.top = H / 2 + "px"; } }
    if (frame++ % 4 === 0) { bg.width = W2 / 4; bg.height = H / 4; bx.drawImage(cv, cv.width * 0.2, cv.height * 0.2, cv.width * 0.55, cv.height * 0.55, 0, 0, bg.width, bg.height); }
    raf = requestAnimationFrame(loop);
  }
  const onResize = () => { R.setSize(VW(), VH(), false); fitCamera(false); renderCards(); };
  addEventListener("resize", onResize);
  function close() {
    if (!alive) return; alive = false; cancelAnimationFrame(raf);
    clearInterval(st.it); clearInterval(st.ck); clearInterval(st.camT); clearTimeout(st.rt);
    removeEventListener("resize", onResize); removeEventListener("keydown", onKey);
    if (G) disposeTree(G); ctl.dispose(); pm.dispose(); R.dispose(); R.forceContextLoss?.();
    root.remove(); document.documentElement.style.overflow = ""; RV = null;
  }

  // ---------- Start ----------
  try { await loadModel(); }
  catch (e) { root.querySelector(".rooms").innerHTML = `<span style="padding:0 18px">Raum nicht verfügbar: ${esc(e.message)}</span>`; RV = { close }; return RV; }
  loadHidden(); buildRoom(); renderRooms(); renderCards(); tick(); wxLine();
  st.ck = setInterval(tick, 10000); st.it = setInterval(() => { if (!st.furn && !st.drag) refresh(); }, 10000);
  loadExtras(); loadWx(); loadScenes(); loadMe();
  raf = requestAnimationFrame(loop);
  RV = { close, room: () => st.room?.id, state: st, scene: S, showWx, showClim, showMus, showLight, setFurn, openPop };
  window.__rv = RV;
  return RV;
}
export const closeRoomView = () => RV?.close();
