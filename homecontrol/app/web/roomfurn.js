// Home Control – © 2026 Niko.T (github.com/niko-apps) · MIT-Lizenz
// Möbel für die Raumansicht: jedes Stück ist verstellbar (Breite w, Höhe h, Tiefe d in Metern).
// Ein Stück steht mit der Mitte seiner Grundfläche im Ursprung, die Rückseite zeigt nach −Z, die Breite liegt auf X.
// Wandstücke (Fernseher, Vitrine, Bild, Wandboard) haben zusätzlich e = Höhe der Unterkante über dem Boden.
// Gespeichert im Hausmodell unter furniture["raum-id:r…"] = { kind, x, y, rot, w, h, d, l2?, e?, v?, side?, color?, entity? }.
import * as THREE from "./vendor/three-0.187/three.module.js";
import { RoundedBoxGeometry } from "./vendor/three-0.187/RoundedBoxGeometry.js";
import { GLTFLoader } from "./vendor/three-0.187/GLTFLoader.js";

const A = "assets3d/";
const H2 = Math.PI / 2;
const TL = new THREE.TextureLoader();
const texCache = new Map();
export function tex(name, rx = 1, ry = rx, srgb = false) {
  const key = `${name}|${rx}|${ry}`;
  if (texCache.has(key)) return texCache.get(key);
  const t = TL.load(A + name);
  t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(rx, ry); t.anisotropy = 8;
  if (srgb) t.colorSpace = THREE.SRGBColorSpace;
  texCache.set(key, t);
  return t;
}
const col = (c, fb) => new THREE.Color(c || fb);

// ---------- Materialien ----------
const MAT = {
  gloss: (c) => new THREE.MeshPhysicalMaterial({ color: col(c, 0xf5f5f3), roughness: 0.12, clearcoat: 1, clearcoatRoughness: 0.08 }),
  matt: (c) => new THREE.MeshStandardMaterial({ color: col(c, 0xf1efea), roughness: 0.6 }),
  steel: () => new THREE.MeshStandardMaterial({ color: 0xb8bcc0, metalness: 0.9, roughness: 0.25 }),
  dark: () => new THREE.MeshStandardMaterial({ color: 0x141518, roughness: 0.5 }),
  wood: (c) => new THREE.MeshStandardMaterial({ color: col(c, 0xe2b878), roughness: 0.55, map: tex("laminate_floor_02_diff_1k.jpg", 0.35, 0.35, true) }),
  woodD: (c) => new THREE.MeshStandardMaterial({ color: col(c, 0x8a6a4c), roughness: 0.7 }),
  walnut: (c) => new THREE.MeshStandardMaterial({ color: col(c, 0x4a382b), roughness: 0.45, map: tex("laminate_floor_02_diff_1k.jpg", 0.5, 0.5, true) }),
  leather: (c) => new THREE.MeshPhysicalMaterial({ color: col(c, 0x86837f), roughness: 0.5, normalMap: tex("fabric_leather_02_nor_gl_512.jpg", 2), normalScale: new THREE.Vector2(0.7, 0.7), clearcoat: 0.25, clearcoatRoughness: 0.5, sheen: 0.3, sheenColor: new THREE.Color(0xaaaaaa) }),
  fabric: (c) => new THREE.MeshStandardMaterial({ color: col(c, 0x4b4e53), roughness: 0.95, normalMap: tex("velour_velvet_nor_gl_512.jpg", 2) }),
  wool: (c) => new THREE.MeshStandardMaterial({ color: col(c, 0x9c9182), roughness: 1, normalMap: tex("wool_boucle_nor_gl_512.jpg", 3), normalScale: new THREE.Vector2(1.5, 1.5) }),
  linen: (c) => new THREE.MeshStandardMaterial({ color: col(c, 0xf1eee8), roughness: 0.95, normalMap: tex("rough_linen_nor_gl_512.jpg", 3) }),
  ceramic: (c) => new THREE.MeshPhysicalMaterial({ color: col(c, 0xfafafa), roughness: 0.15, clearcoat: 0.6 }),
};

function mesh(geo, m, x = 0, y = 0, z = 0, g) {
  const o = new THREE.Mesh(geo, m); o.position.set(x, y, z); o.castShadow = o.receiveShadow = true; if (g) g.add(o); return o;
}
const box = (g, w, h, d, m, x, y, z) => mesh(new THREE.BoxGeometry(w, h, d), m, x, y, z, g);
const rbox = (g, w, h, d, r, m, x, y, z) => mesh(new RoundedBoxGeometry(w, h, d, 4, Math.min(r, w / 2 - 0.001, h / 2 - 0.001, d / 2 - 0.001)), m, x, y, z, g);
const cyl = (g, r1, r2, h, m, x, y, z, seg = 16) => mesh(new THREE.CylinderGeometry(r1, r2, h, seg), m, x, y, z, g);

// ---------- Leinwand-Texturen ----------
function canvasTex(w, h, draw) { const c = document.createElement("canvas"); c.width = w; c.height = h; draw(c.getContext("2d"), w, h); const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t; }
const rugTexture = (v, base) => canvasTex(512, 720, (x) => {
  const b = new THREE.Color(base || 0xdcdad6), hex = (k) => "#" + b.clone().multiplyScalar(k).getHexString();
  x.fillStyle = hex(1); x.fillRect(0, 0, 512, 720);
  if (v === 1) { x.strokeStyle = hex(0.86); x.lineWidth = 14; x.strokeRect(24, 24, 464, 672); return; }
  x.lineWidth = 28;
  for (let i = -10; i < 14; i++) { x.strokeStyle = [hex(0.74), hex(0.9), hex(1.07), hex(0.83)][(i + 20) % 4]; x.beginPath(); x.moveTo(i * 64, 0); x.lineTo(i * 64 + 380, 720); x.stroke(); }
  x.strokeStyle = hex(0.86); x.lineWidth = 12; x.strokeRect(10, 10, 492, 700);
});
let tvTex = null;
const tvScreen = () => tvTex || (tvTex = canvasTex(640, 360, (x) => {
  const g = x.createLinearGradient(0, 0, 0, 360); g.addColorStop(0, "#8fb4d8"); g.addColorStop(0.5, "#5a6f9a"); g.addColorStop(1, "#1a2238");
  x.fillStyle = g; x.fillRect(0, 0, 640, 360); x.fillStyle = "#e8eef6"; x.beginPath(); x.arc(430, 140, 30, 0, 7); x.fill();
  x.fillStyle = "#232c44"; x.beginPath(); x.moveTo(0, 280); x.lineTo(120, 170); x.lineTo(220, 240); x.lineTo(340, 140); x.lineTo(480, 250); x.lineTo(640, 180); x.lineTo(640, 360); x.lineTo(0, 360); x.fill();
}));

// ---------- Pflanzen (Poly Haven, CC0) ----------
const GL = new GLTFLoader();
const plantCache = new Map();
function loadPlant(v) {
  const n = v === 4 ? "potted_plant_04" : "potted_plant_02";
  if (!plantCache.has(n)) plantCache.set(n, new Promise((res) => GL.load(`${A}${n}/${n}_1k.gltf`, (g) => res(g.scene), undefined, () => res(null))));
  return plantCache.get(n);
}

// ---------- Katalog ----------
// def: Name, Standardmaße, ob Wandstück (e), Gruppe für die Auswahl
export const CATALOG = {
  ecksofa: { name: "Ecksofa", group: "Wohnen", w: 3.45, h: 0.8, d: 1.0, l2: 2.7, side: "r", color: "#86837f" },
  sofa: { name: "Sofa", group: "Wohnen", w: 2.3, h: 0.8, d: 0.98, color: "#86837f" },
  sessel: { name: "Sessel", group: "Wohnen", w: 0.85, h: 0.8, d: 0.85, color: "#9a9590" },
  couchtisch: { name: "Couchtisch", group: "Wohnen", w: 1.3, h: 0.44, d: 0.66, color: "#e2b878" },
  teppich: { name: "Teppich", group: "Wohnen", w: 2.9, h: 0.02, d: 2.1, v: 0, color: "#dcdad6" },
  lowboard: { name: "Lowboard", group: "Wohnen", w: 3.25, h: 0.46, d: 0.4, color: "#f5f5f3" },
  tv: { name: "Fernseher", group: "Wohnen", w: 1.72, h: 0.99, d: 0.05, e: 0.785, wall: true },
  wandboard: { name: "Wandboard", group: "Wohnen", w: 1.25, h: 0.03, d: 0.22, e: 1.97, wall: true, color: "#f5f5f3" },
  vitrine: { name: "Hängevitrine", group: "Wohnen", w: 0.4, h: 1.05, d: 0.32, e: 1.0, wall: true, color: "#f5f5f3" },
  klima: { name: "Klimagerät (Wand)", group: "Technik", w: 0.8, h: 0.29, d: 0.22, e: 2.05, wall: true, color: "#f5f5f3" },
  laufband: { name: "Laufband", group: "Technik", w: 0.75, h: 1.35, d: 1.75, color: "#2a2c30" },
  sideboard: { name: "Sideboard", group: "Wohnen", w: 0.8, h: 0.85, d: 0.4, color: "#f5f5f3" },
  regal: { name: "Regal", group: "Wohnen", w: 0.8, h: 1.8, d: 0.35, color: "#f1efea" },
  stehlampe: { name: "Stehlampe", group: "Licht", w: 0.48, h: 1.73, d: 0.48 },
  deckenlampe: { name: "Deckenlampe", group: "Licht", w: 0.5, h: 0.4, d: 0.5, wall: true, e: 2.1 },
  pflanze: { name: "Pflanze", group: "Deko", w: 0.6, h: 1.4, d: 0.6, v: 2, s: 1 },
  bild: { name: "Bild", group: "Deko", w: 0.98, h: 1.3, d: 0.04, e: 1.07, v: 0, wall: true, color: "#d9cfc1" },
  kerzen: { name: "Kerzen-Schale", group: "Deko", w: 0.72, h: 0.18, d: 0.3, e: 0, color: "#8a6a4c" },
  esstisch: { name: "Esstisch", group: "Essen", w: 1.6, h: 0.77, d: 0.9, v: 4, color: "#4a382b" },
  stuhl: { name: "Stuhl", group: "Essen", w: 0.46, h: 0.9, d: 0.5, color: "#4b4e53" },
  bett: { name: "Bett", group: "Schlafen", w: 1.8, h: 1.0, d: 2.1, color: "#b9b4ac" },
  nachttisch: { name: "Nachttisch", group: "Schlafen", w: 0.45, h: 0.45, d: 0.4, color: "#f5f5f3" },
  kleiderschrank: { name: "Kleiderschrank", group: "Schlafen", w: 2.0, h: 2.2, d: 0.6, color: "#f5f5f3" },
  kommode: { name: "Kommode", group: "Schlafen", w: 1.2, h: 0.8, d: 0.45, color: "#f5f5f3" },
  schreibtisch: { name: "Schreibtisch", group: "Arbeiten", w: 1.4, h: 0.75, d: 0.7, color: "#e2b878" },
  buerostuhl: { name: "Bürostuhl", group: "Arbeiten", w: 0.6, h: 1.1, d: 0.6, color: "#2a2c30" },
  kueche: { name: "Küchenzeile", group: "Küche & Bad", w: 2.4, h: 0.9, d: 0.62, color: "#f5f5f3" },
  kuehlschrank: { name: "Kühlschrank", group: "Küche & Bad", w: 0.6, h: 1.85, d: 0.65, color: "#e8e9ea" },
  wanne: { name: "Badewanne", group: "Küche & Bad", w: 1.7, h: 0.58, d: 0.75 },
  dusche: { name: "Dusche", group: "Küche & Bad", w: 0.9, h: 2.0, d: 0.9 },
  wc: { name: "WC", group: "Küche & Bad", w: 0.38, h: 0.8, d: 0.6 },
  waschtisch: { name: "Waschtisch", group: "Küche & Bad", w: 0.8, h: 0.85, d: 0.48, color: "#f5f5f3" },
  handtuchheizung: { name: "Handtuch-Heizkörper", group: "Küche & Bad", w: 0.5, h: 1.2, d: 0.08, e: 0.25, wall: true, color: "#f5f5f3" },
  waschmaschine: { name: "Waschmaschine", group: "Technik", w: 0.6, h: 0.85, d: 0.6, color: "#f2f3f4" },
  trockner: { name: "Trockner", group: "Technik", w: 0.6, h: 0.85, d: 0.6, color: "#f2f3f4" },
  heimtrainer: { name: "Heimtrainer", group: "Technik", w: 0.55, h: 1.3, d: 1.1, color: "#2a2c30" },
  garderobe: { name: "Garderobe", group: "Flur", w: 1.0, h: 1.9, d: 0.35, color: "#f5f5f3" },
  schuhschrank: { name: "Schuhschrank", group: "Flur", w: 0.9, h: 1.0, d: 0.3, color: "#f5f5f3" },
  werkbank: { name: "Werkbank", group: "Keller", w: 1.6, h: 0.9, d: 0.7, color: "#a87a4d" },
  lagerregal: { name: "Lagerregal", group: "Keller", w: 1.0, h: 1.8, d: 0.45, color: "#9aa0a6" },
};
export const KIND_LIST = Object.keys(CATALOG);
export const COLORS = [["#f5f5f3", "Weiß"], ["#e2b878", "Buche"], ["#a87a4d", "Eiche"], ["#4a382b", "Nussbaum"], ["#86837f", "Grau"], ["#4b4e53", "Anthrazit"],
  ["#1c1c1e", "Schwarz"], ["#c9b79c", "Sand"], ["#7c8b74", "Salbei"], ["#6f87a3", "Taubenblau"], ["#9a4a3f", "Rost"], ["#dcdad6", "Hellgrau"]];
export const full = (p) => ({ ...CATALOG[p.kind], ...Object.fromEntries(Object.entries(p).filter(([, v]) => v != null)) });

// Licht eines Stücks (Stehlampe, Deckenlampe, Vitrine, Fernseher, Kerzen) – so kann ein Gerät es an/aus schalten
function hook(g, f) { g.userData.apply = f; }

function washer(g, p, dryer) {
  const W = p.w, H = p.h, D = p.d, m = MAT.gloss(p.color);
  rbox(g, W, H, D, 0.02, m, 0, H / 2, 0);
  box(g, W - 0.02, 0.12, 0.01, MAT.matt(0xdfe1e3), 0, H - 0.08, D / 2 + 0.003);
  const knob = cyl(g, 0.03, 0.03, 0.02, MAT.steel(), W / 2 - 0.1, H - 0.08, D / 2 + 0.01, 16); knob.rotation.x = H2;
  const ring = mesh(new THREE.TorusGeometry(0.17, 0.025, 10, 32), MAT.steel(), 0, H * 0.45, D / 2 + 0.012, g); ring.castShadow = false;
  const glass = mesh(new THREE.CircleGeometry(0.16, 32), new THREE.MeshPhysicalMaterial({ color: dryer ? 0x3a3d42 : 0x2a4a63, roughness: 0.05, metalness: 0.2 }), 0, H * 0.45, D / 2 + 0.008, g); glass.castShadow = false;
  const led = new THREE.MeshBasicMaterial({ color: 0x3a3d42 }); mesh(new THREE.BoxGeometry(0.06, 0.012, 0.004), led, -W / 2 + 0.12, H - 0.08, D / 2 + 0.006, g).castShadow = false;
  g.userData.hot = new THREE.Vector3(0, H + 0.05, 0);
  hook(g, (on) => led.color.set(on ? 0x5dffb1 : 0x3a3d42));
}
const BUILD = {
  ecksofa(g, p) {
    const m = MAT.leather(p.color), W = p.w, L = Math.max(p.l2, p.d + 0.4), D = p.d, H = p.h, sy = 0.45, bt = 0.22;
    const x0 = -W / 2, x1 = W / 2, z0 = -L / 2, z1 = L / 2;
    rbox(g, W, 0.22, D, 0.06, m, 0, 0.19, z0 + D / 2);
    rbox(g, D, 0.22, L - D, 0.06, m, x1 - D / 2, 0.19, z0 + D + (L - D) / 2);
    rbox(g, W, H - 0.3, bt, 0.07, m, 0, 0.3 + (H - 0.3) / 2, z0 + bt / 2);
    rbox(g, bt, H - 0.3, L, 0.07, m, x1 - bt / 2, 0.3 + (H - 0.3) / 2, 0);
    const n = Math.max(1, Math.round((W - bt) / 0.9)), aw = (W - bt) / n;
    for (let i = 0; i < n; i++) rbox(g, aw - 0.02, 0.15, D - bt - 0.02, 0.07, m, x0 + aw * (i + 0.5), 0.375, z0 + bt + (D - bt) / 2);
    const bl = L - D, k = Math.max(1, Math.round(bl / 0.9));
    for (let i = 0; i < k; i++) rbox(g, D - bt - 0.02, 0.15, bl / k - 0.02, 0.07, m, x1 - bt - (D - bt) / 2, 0.375, z0 + D + (bl / k) * (i + 0.5));
    const hr = Math.max(1, Math.round((W - D) / 1.05));
    for (let i = 0; i < hr; i++) { const o = rbox(g, 0.92 * Math.min(1, (W - D) / hr / 1.0), 0.26, 0.14, 0.06, m, x0 + ((W - D) / hr) * (i + 0.5), H + 0.13, z0 + 0.17); o.rotation.x = -0.12; }
    const hs = Math.max(1, Math.round((L - D) / 1.05));
    for (let i = 0; i < hs; i++) { const o = rbox(g, 0.14, 0.26, 0.92 * Math.min(1, (L - D) / hs / 1.0), 0.06, m, x1 - 0.17, H + 0.13, z0 + D + ((L - D) / hs) * (i + 0.5)); o.rotation.z = 0.12; }
    const dk = MAT.dark();
    for (const [x, z] of [[x0 + 0.08, z0 + 0.08], [x0 + 0.08, z0 + D - 0.08], [x1 - 0.08, z0 + 0.08], [x1 - 0.08, z1 - 0.08], [x1 - D + 0.08, z1 - 0.08], [x1 - D + 0.08, z0 + D]]) cyl(g, 0.02, 0.015, 0.08, dk, x, 0.04, z, 10);
    const fur = MAT.wool(0x9c9182);
    const sk = mesh(new THREE.SphereGeometry(1, 32, 12), fur, x0 + W * 0.49, sy + 0.01, z0 + 0.6, g); sk.scale.set(0.75, 0.03, 0.42); sk.rotation.y = 0.15; sk.castShadow = false;
    const sk2 = mesh(new THREE.SphereGeometry(1, 32, 12), fur, x1 - 0.55, sy + 0.01, z0 + D + 0.35, g); sk2.scale.set(0.42, 0.03, 0.7); sk2.castShadow = false;
    const pil = (x, z, c, ry) => { const o = rbox(g, 0.44, 0.42, 0.13, 0.06, MAT.fabric(c), x, 0.66, z); o.rotation.set(-0.25, ry, 0); };
    pil(x0 + 0.4, z0 + 0.32, 0xf4f2ee, 0); pil(x0 + W * 0.53, z0 + 0.32, 0xe9e6e0, 0.1); pil(x1 - D - 0.05, z0 + 0.32, 0x8d9196, -0.1);
    pil(x1 - 0.32, z0 + D + bl * 0.55, 0xf4f2ee, -H2); pil(x1 - 0.32, z0 + D + bl * 0.25, 0xcfcac2, -H2 + 0.1);
  },
  sofa(g, p) {
    const m = MAT.leather(p.color), W = p.w, D = p.d, H = p.h, bt = 0.22, aw = 0.18;
    rbox(g, W, 0.22, D, 0.06, m, 0, 0.19, 0);
    rbox(g, W, H - 0.3, bt, 0.07, m, 0, 0.3 + (H - 0.3) / 2, -D / 2 + bt / 2);
    for (const s of [-1, 1]) rbox(g, aw, 0.32, D, 0.07, m, s * (W / 2 - aw / 2), 0.46, 0);
    const n = Math.max(1, Math.round((W - 2 * aw) / 0.75)), cw = (W - 2 * aw) / n;
    for (let i = 0; i < n; i++) rbox(g, cw - 0.02, 0.15, D - bt - 0.02, 0.07, m, -W / 2 + aw + cw * (i + 0.5), 0.375, -D / 2 + bt + (D - bt) / 2);
    for (const s of [-1, 1]) { const o = rbox(g, 0.44, 0.42, 0.13, 0.06, MAT.fabric(s < 0 ? 0xf4f2ee : 0x8d9196), s * (W / 2 - aw - 0.3), 0.66, -D / 2 + 0.32); o.rotation.x = -0.25; }
    const dk = MAT.dark(); for (const sx of [-1, 1]) for (const sz of [-1, 1]) cyl(g, 0.02, 0.015, 0.08, dk, sx * (W / 2 - 0.08), 0.04, sz * (D / 2 - 0.08), 10);
  },
  sessel(g, p) {
    const m = MAT.fabric(p.color), W = p.w, D = p.d, H = p.h;
    rbox(g, W - 0.24, 0.14, D - 0.16, 0.06, m, 0, 0.4, 0.06);
    rbox(g, W, 0.2, D, 0.05, m, 0, 0.24, 0);
    rbox(g, W, H - 0.3, 0.16, 0.06, m, 0, 0.3 + (H - 0.3) / 2, -D / 2 + 0.08).rotation.x = -0.1;
    for (const s of [-1, 1]) rbox(g, 0.12, 0.3, D, 0.05, m, s * (W / 2 - 0.06), 0.5, 0);
    const wd = MAT.woodD(); for (const sx of [-1, 1]) for (const sz of [-1, 1]) cyl(g, 0.02, 0.014, 0.14, wd, sx * (W / 2 - 0.1), 0.07, sz * (D / 2 - 0.1), 10);
  },
  couchtisch(g, p) {
    const m = MAT.wood(p.color), W = p.w, D = p.d, h = p.h;
    box(g, W, 0.03, D, m, 0, h - 0.015, 0); box(g, W, 0.025, D, m, 0, 0.085, 0);
    for (const k of [-1, 1]) box(g, 0.025, h - 0.1, D, m, k * (W / 2 - 0.012), 0.085 + (h - 0.1) / 2, 0);
    for (const x of [-W * 0.15, W * 0.17]) box(g, 0.02, h - 0.1, D, m, x, 0.085 + (h - 0.1) / 2, 0);
    box(g, 0.28, 0.12, 0.2, new THREE.MeshStandardMaterial({ color: 0x55585c, roughness: 0.8 }), 0, 0.16, 0.05);
    const dk = MAT.dark();
    for (const [x, z] of [[-W / 2 + 0.05, -D / 2 + 0.06], [W / 2 - 0.05, -D / 2 + 0.06], [-W / 2 + 0.05, D / 2 - 0.06], [W / 2 - 0.05, D / 2 - 0.06]]) { const r = cyl(g, 0.035, 0.035, 0.03, dk, x, 0.04, z); r.rotation.x = H2; }
    const wd = MAT.woodD(); cyl(g, 0.24, 0.17, 0.07, wd, -0.15, h + 0.035, 0, 32);
    const moss = mesh(new THREE.SphereGeometry(0.2, 20, 10), new THREE.MeshStandardMaterial({ color: 0x4f6b3a, roughness: 1 }), -0.15, h + 0.075, 0, g); moss.scale.y = 0.18;
    mesh(new THREE.ConeGeometry(0.1, 0.36, 24), MAT.wool(0xf3f1ec), -0.15, h + 0.26, 0, g);
    box(g, 0.62, 0.012, 0.22, MAT.linen(0xf1ede4), 0.3, h + 0.006, 0);
  },
  teppich(g, p) {
    const o = rbox(g, p.w, 0.02, p.d, 0.008, new THREE.MeshStandardMaterial({ map: rugTexture(p.v | 0, p.color), normalMap: tex("wool_boucle_nor_gl_512.jpg", 4, 5), roughness: 1 }), 0, 0.011, 0);
    o.castShadow = false; o.material.map.rotation = H2; o.material.map.center.set(0.5, 0.5);
  },
  lowboard(g, p) {
    const m = MAT.gloss(p.color), st = MAT.steel(), dk = MAT.dark(), W = p.w, D = p.d, H = p.h;
    box(g, W - 0.05, 0.04, D - 0.04, dk, 0, 0.02, 0);
    box(g, W, H - 0.04, D - 0.02, m, 0, 0.04 + (H - 0.04) / 2, -0.01);
    const fz = D / 2 + 0.002, fr = (xa, xb, ya, yb) => box(g, xb - xa - 0.012, yb - ya - 0.012, 0.02, m, (xa + xb) / 2, (ya + yb) / 2, fz);
    const hd = (x, y, l) => box(g, l, 0.014, 0.02, st, x, y, fz + 0.02);
    const a = -W / 2, b = W / 2, s1 = a + W * 0.34, s2 = b - W * 0.34, top = H, mid = 0.04 + (H - 0.04) * 0.62;
    fr(a, s1, 0.04, top); hd((a + s1) / 2, top - 0.09, (s1 - a) * 0.7);
    fr(s2, b, 0.04, top); hd((s2 + b) / 2, top - 0.09, (b - s2) * 0.7);
    box(g, s2 - s1 - 0.02, top - mid - 0.03, 0.02, dk, (s1 + s2) / 2, (top + mid) / 2, fz - 0.01);
    const mm = (s1 + s2) / 2; fr(s1, mm, 0.04, mid); fr(mm, s2, 0.04, mid);
    hd((s1 + mm) / 2, mid - 0.08, 0.18); hd((mm + s2) / 2, mid - 0.08, 0.18);
  },
  tv(g, p) {
    const W = p.w, H = p.h, e = p.e;
    box(g, W, H, 0.04, new THREE.MeshStandardMaterial({ color: 0x0c0d10, roughness: 0.25, metalness: 0.4 }), 0, e + H / 2, -p.d / 2 + 0.02);
    const scr = new THREE.MeshBasicMaterial({ map: tvScreen() });
    mesh(new THREE.PlaneGeometry(W - 0.04, H - 0.04), scr, 0, e + H / 2, -p.d / 2 + 0.041, g).castShadow = false;
    const l = new THREE.PointLight(0x9fb8ff, 1, 3, 2); l.position.set(0, e + H / 2, 0.45); g.add(l);
    g.userData.hot = new THREE.Vector3(0, e + H / 2, 0.1);
    hook(g, (on) => { scr.color.set(on ? 0xffffff : 0x050505); l.intensity = on ? 1 : 0; });
  },
  wandboard(g, p) {
    const m = MAT.gloss(p.color), e = p.e;
    box(g, p.w, p.h, p.d, m, 0, e + p.h / 2, 0);
    const wd = MAT.woodD(); [[-0.2, 0.24], [-0.08, 0.16]].forEach(([x, h]) => mesh(new THREE.ConeGeometry(0.05, h, 16), wd, x * p.w / 1.25, e + p.h + h / 2, 0, g));
  },
  vitrine(g, p) {
    const m = MAT.gloss(p.color), W = p.w, H = p.h, D = p.d, e = p.e;
    box(g, W, H, D, m, 0, e + H / 2, 0);
    const iy = e + H * 0.47, ih = H * 0.32;
    const inner = box(g, W - 0.04, ih, D - 0.04, new THREE.MeshStandardMaterial({ color: 0xe4ecef, roughness: 0.6 }), 0, iy, 0.012); inner.castShadow = false;
    box(g, W - 0.06, ih, 0.01, new THREE.MeshPhysicalMaterial({ color: 0xcfe6ee, roughness: 0.05, transparent: true, opacity: 0.35, metalness: 0.1 }), 0, iy, D / 2 + 0.005).castShadow = false;
    const led = new THREE.MeshBasicMaterial({ color: 0x6fd8ff });
    mesh(new THREE.BoxGeometry(W - 0.12, 0.01, D - 0.06), led, 0, iy - ih / 2 + 0.005, 0, g).castShadow = false;
    const l = new THREE.PointLight(0x4fb3ff, 1.4, 1.6, 2); l.position.set(0, iy - 0.05, D / 2 + 0.3); g.add(l);
    g.userData.hot = new THREE.Vector3(0, iy, D / 2);
    hook(g, (on, pct = 60, rgb) => { const c = rgb ? new THREE.Color(`rgb(${rgb.join(",")})`) : new THREE.Color(0x6fd8ff); led.color.copy(on ? c : new THREE.Color(0x222222)); l.color.copy(c); l.intensity = on ? 2.4 * pct / 100 : 0; });
  },
  // Wand-Klimagerät (Split-Innengerät): runder Korpus, Lamellenschlitz, kleine Anzeige; Rücken an der Wand
  klima(g, p) {
    const W = p.w, H = p.h, D = p.d, e = p.e, m = MAT.gloss(p.color);
    rbox(g, W, H, D, 0.07, m, 0, e + H / 2, 0);
    const slot = box(g, W - 0.08, 0.035, 0.02, MAT.matt(0x3a3d42), 0, e + 0.05, D / 2 - 0.02); slot.rotation.x = 0.5; slot.castShadow = false;
    const flap = box(g, W - 0.1, 0.012, 0.07, MAT.matt(0xe9e9e6), 0, e + 0.02, D / 2 - 0.02); flap.rotation.x = -0.35;
    const led = new THREE.MeshBasicMaterial({ color: 0x3a3d42 });
    mesh(new THREE.BoxGeometry(0.05, 0.012, 0.004), led, W / 2 - 0.1, e + H * 0.45, D / 2 + 0.002, g).castShadow = false;
    g.userData.hot = new THREE.Vector3(0, e + H / 2, D / 2 + 0.05);
    hook(g, (on) => led.color.set(on ? 0x5dffb1 : 0x3a3d42));
  },
  // Laufband: Lauffläche mit Band, zwei Holme und Konsole vorne (vorne = −Z, also zur „Rückwand“)
  laufband(g, p) {
    const W = p.w, D = p.d, H = p.h, dk = MAT.dark(), m = MAT.matt(p.color), st = MAT.steel();
    rbox(g, W, 0.16, D, 0.04, m, 0, 0.1, 0);
    box(g, W - 0.2, 0.012, D - 0.2, MAT.matt(0x151618), 0, 0.185, 0.04).castShadow = false;
    for (const s of [-1, 1]) {
      const post = cyl(g, 0.03, 0.03, H - 0.15, st, s * (W / 2 - 0.06), 0.15 + (H - 0.15) / 2, -D / 2 + 0.16, 10); post.rotation.x = 0.18;
      box(g, 0.05, 0.05, 0.42, dk, s * (W / 2 - 0.06), H - 0.32, -D / 2 + 0.38);
    }
    const con = rbox(g, W - 0.08, 0.3, 0.14, 0.03, dk, 0, H - 0.08, -D / 2 + 0.2); con.rotation.x = -0.5;
    const scr = mesh(new THREE.PlaneGeometry(W * 0.4, 0.13), new THREE.MeshBasicMaterial({ color: 0x0f2a30 }), 0, H - 0.06, -D / 2 + 0.27, g); scr.rotation.x = -0.5; scr.castShadow = false;
    g.userData.hot = new THREE.Vector3(0, H - 0.05, -D / 2 + 0.25);
    hook(g, (on) => scr.material.color.set(on ? 0x2fd3b6 : 0x0f2a30));
  },
  sideboard(g, p) {
    const m = MAT.gloss(p.color), st = MAT.steel(), W = p.w, H = p.h, D = p.d;
    box(g, W, H - 0.06, D, m, 0, 0.06 + (H - 0.06) / 2, 0);
    cyl(g, 0.012, 0.012, 0.06, st, -W / 2 + 0.06, 0.03, 0); cyl(g, 0.012, 0.012, 0.06, st, W / 2 - 0.06, 0.03, 0);
    box(g, 0.004, H - 0.08, 0.005, MAT.matt(0xd8d8d4), 0, 0.06 + (H - 0.06) / 2, D / 2 + 0.002);
    for (const s of [-1, 1]) box(g, 0.012, 0.18, 0.02, st, s * 0.04, H * 0.62, D / 2 + 0.012);
  },
  regal(g, p) {
    const m = MAT.matt(p.color), W = p.w, H = p.h, D = p.d, n = Math.max(2, Math.round(H / 0.36));
    for (const s of [-1, 1]) box(g, 0.025, H, D, m, s * (W / 2 - 0.0125), H / 2, 0);
    box(g, W, H, 0.01, m, 0, H / 2, -D / 2 + 0.005);
    const bc = [0x8b4a3a, 0x3f5a6e, 0xd9c9a3, 0x4e6b4a, 0x2d2f33, 0xb8a27a];
    for (let i = 0; i <= n; i++) {
      const y = (H - 0.025) * (i / n) + 0.0125; box(g, W - 0.05, 0.025, D, m, 0, y, 0);
      if (i < n && i % 2 === 0) { let x = -W / 2 + 0.06; for (let k = 0; x < W / 2 - 0.2 && k < 12; k++) { const bw = 0.03 + ((i * 7 + k * 3) % 4) * 0.008, bh = 0.2 + ((k * 5 + i) % 4) * 0.025; box(g, bw, bh, D * 0.7, MAT.matt(bc[(i + k) % bc.length]), x + bw / 2, y + 0.0125 + bh / 2, 0); x += bw + 0.004; } }
      if (i < n && i % 2 === 1) cyl(g, 0.07, 0.05, 0.16, MAT.ceramic(0xe8e2d8), W * 0.15, y + 0.09, 0, 24);
    }
  },
  stehlampe(g, p) {
    const dk = MAT.dark(), H = p.h, s = p.w;
    box(g, s * 0.55, 0.03, s * 0.55, dk, 0, 0.015, 0); box(g, 0.022, H - 0.36, 0.022, dk, 0, (H - 0.36) / 2, 0);
    const shade = new THREE.MeshStandardMaterial({ color: 0xf4f0e8, emissive: 0xffe6c4, emissiveIntensity: 1.2, roughness: 0.9, side: THREE.DoubleSide });
    const sh = mesh(new THREE.CylinderGeometry(s / 2, s / 2, 0.36, 4, 1, true), shade, 0, H - 0.18, 0, g); sh.rotation.y = Math.PI / 4;
    const l = new THREE.PointLight(0xffe2c0, 9, 7, 1.6); l.position.set(0, H - 0.23, 0); l.castShadow = true; l.shadow.mapSize.set(1024, 1024); l.shadow.bias = -0.002; g.add(l);
    g.userData.hot = new THREE.Vector3(0, H - 0.15, 0);
    hook(g, (on, pct = 70) => { const v = on ? pct / 100 : 0; l.intensity = 13 * v; shade.emissiveIntensity = 0.05 + 1.7 * v; });
  },
  deckenlampe(g, p) {
    const e = p.e, W = p.w;
    cyl(g, 0.006, 0.006, Math.max(0.01, 2.5 - e - p.h), MAT.dark(), 0, e + p.h + (2.5 - e - p.h) / 2, 0, 8);
    const shade = new THREE.MeshStandardMaterial({ color: 0xf4f0e8, emissive: 0xffe6c4, emissiveIntensity: 1, roughness: 0.8, side: THREE.DoubleSide });
    mesh(new THREE.ConeGeometry(W / 2, p.h, 32, 1, true), shade, 0, e + p.h / 2, 0, g).castShadow = false;
    const l = new THREE.PointLight(0xffe6c8, 6, 7, 1.6); l.position.set(0, e - 0.05, 0); l.castShadow = true; l.shadow.mapSize.set(1024, 1024); l.shadow.bias = -0.002; g.add(l);
    g.userData.hot = new THREE.Vector3(0, e + p.h / 2, 0);
    hook(g, (on, pct = 70) => { const v = on ? pct / 100 : 0; l.intensity = 10 * v; shade.emissiveIntensity = 0.05 + 1.4 * v; });
  },
  pflanze(g, p) {
    const e = p.e || 0;
    loadPlant(p.v === 4 ? 4 : 2).then((src) => {
      if (!src) { mesh(new THREE.ConeGeometry(p.w / 2, p.h, 12), new THREE.MeshStandardMaterial({ color: 0x4f6b3a }), 0, e + p.h / 2, 0, g); return; }
      const o = src.clone(true), b = new THREE.Box3().setFromObject(o), sz = b.getSize(new THREE.Vector3()), c = b.getCenter(new THREE.Vector3());
      const k = p.h / Math.max(0.01, sz.y); o.scale.setScalar(k); o.position.set(-c.x * k, e - b.min.y * k, -c.z * k);
      o.traverse((m) => { if (m.isMesh) { m.castShadow = true; m.receiveShadow = true; } });
      g.add(o);
    });
  },
  bild(g, p) {
    const W = p.w, H = p.h, e = p.e, z = -p.d / 2;
    box(g, W, H, 0.04, MAT.matt(p.color), 0, e + H / 2, z + 0.02);
    box(g, W - 0.14, H - 0.14, 0.045, MAT.matt(0xeeebe5), 0, e + H / 2, z + 0.023);
    const cy = e + H * 0.55, r = Math.min(W, H) * 0.2;
    if ((p.v | 0) === 0) {
      mesh(new THREE.TorusGeometry(r, 0.01, 8, 48), new THREE.MeshStandardMaterial({ color: 0x6d7a55 }), 0, cy, z + 0.06, g);
      [0xf4efe6, 0xe8d5c8, 0xf8f4ee, 0xd9c3a8, 0x8fa176].forEach((c, i) => { for (let k = 0; k < 3; k++) { const a = Math.PI * (1.05 + (i * 3 + k) * 0.065); mesh(new THREE.SphereGeometry(r * (0.17 + 0.075 * ((i + k) % 2)), 12, 8), MAT.matt(c), Math.cos(a) * r, cy + Math.sin(a) * r, z + 0.075, g); } });
    } else {
      [[0xd9a066, -0.15, 0.08, 0.3], [0x6f87a3, 0.12, -0.05, 0.36], [0x2d2f33, 0.02, 0.16, 0.12]].forEach(([c, x, y, s]) => mesh(new THREE.CircleGeometry(s * Math.min(W, H) / 1.0, 40), MAT.matt(c), x * W, e + H / 2 + y * H, z + 0.047, g));
    }
  },
  kerzen(g, p) {
    const e = p.e || 0, wd = MAT.woodD(p.color);
    const d = mesh(new THREE.SphereGeometry(1, 24, 12), wd, 0, e + 0.02, 0, g); d.scale.set(p.w / 2, 0.05, p.d / 2);
    const fl = [];
    [[-0.1, 0.12], [0, 0.16], [0.11, 0.1]].forEach(([x, h]) => {
      cyl(g, 0.035, 0.035, h, new THREE.MeshStandardMaterial({ color: 0xf5ecdc, roughness: 0.7, emissive: 0xffb060, emissiveIntensity: 0.08 }), x * p.w / 0.72, e + 0.04 + h / 2, 0, 20);
      const f = mesh(new THREE.SphereGeometry(0.012, 8, 8), new THREE.MeshBasicMaterial({ color: 0xffe0a0 }), x * p.w / 0.72, e + 0.04 + h + 0.02, 0, g); f.scale.y = 1.8; f.castShadow = false; fl.push(f);
    });
    const l = new THREE.PointLight(0xffd29a, 0.5, 2.2, 2); l.position.set(0, e + 0.3, 0.15); g.add(l);
    g.userData.flicker = (t) => { l.intensity = 0.6 + Math.sin(t * 0.013) * 0.08 + Math.sin(t * 0.031) * 0.05; };
  },
  esstisch(g, p) {
    const m = MAT.walnut(p.color), W = p.w, D = p.d, H = p.h, n = Math.max(0, Math.min(8, p.v ?? 4));
    box(g, W, 0.045, D, m, 0, H - 0.02, 0);
    for (const [sx, sz] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) box(g, 0.07, H - 0.04, 0.07, m, sx * (W / 2 - 0.08), (H - 0.04) / 2, sz * (D / 2 - 0.08));
    const per = Math.ceil(n / 2);
    for (let i = 0; i < n; i++) {
      const side = i < per ? -1 : 1, k = side < 0 ? i : i - per, cnt = side < 0 ? per : n - per;
      const x = -W / 2 + (W / cnt) * (k + 0.5), c = new THREE.Group(); BUILD.stuhl(c, { ...CATALOG.stuhl });
      c.position.set(x, 0, side * (D / 2 + 0.02)); c.rotation.y = side < 0 ? 0 : Math.PI; g.add(c);
    }
  },
  stuhl(g, p) {
    const fab = MAT.fabric(p.color), dk = MAT.dark(), W = p.w;
    rbox(g, W, 0.09, W, 0.03, fab, 0, 0.47, 0);
    rbox(g, W, 0.52, 0.08, 0.03, fab, 0, 0.78, -W / 2 + 0.02).rotation.x = -0.08;
    for (const [a, b] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) cyl(g, 0.013, 0.011, 0.43, dk, a * (W / 2 - 0.04), 0.215, b * (W / 2 - 0.04), 8);
  },
  bett(g, p) {
    const W = p.w, D = p.d, fr = MAT.fabric(p.color);
    rbox(g, W + 0.08, 0.3, D, 0.04, fr, 0, 0.2, 0);
    rbox(g, W + 0.08, p.h, 0.1, 0.05, fr, 0, p.h / 2, -D / 2 + 0.05);
    rbox(g, W - 0.04, 0.2, D - 0.16, 0.06, MAT.linen(0xf6f4f0), 0, 0.45, 0.04);
    rbox(g, W - 0.02, 0.07, D * 0.62, 0.035, MAT.linen(0xe9e4dc), 0, 0.57, D * 0.17).castShadow = false;
    const n = W > 1.3 ? 2 : 1; for (let i = 0; i < n; i++) { const o = rbox(g, n === 2 ? W / 2 - 0.12 : W - 0.25, 0.14, 0.4, 0.06, MAT.linen(0xfbfaf7), n === 2 ? (i ? 1 : -1) * W / 4 : 0, 0.62, -D / 2 + 0.36); o.rotation.x = -0.25; }
    const dk = MAT.dark(); for (const [a, b] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) cyl(g, 0.025, 0.02, 0.05, dk, a * (W / 2 - 0.02), 0.025, b * (D / 2 - 0.08), 10);
  },
  nachttisch(g, p) {
    const m = MAT.gloss(p.color), st = MAT.steel();
    box(g, p.w, p.h - 0.1, p.d, m, 0, 0.1 + (p.h - 0.1) / 2, 0);
    for (const [a, b] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) cyl(g, 0.01, 0.01, 0.1, st, a * (p.w / 2 - 0.04), 0.05, b * (p.d / 2 - 0.04), 8);
    box(g, p.w - 0.02, 0.005, 0.005, MAT.matt(0xd8d8d4), 0, 0.1 + (p.h - 0.1) * 0.55, p.d / 2 + 0.003); box(g, 0.12, 0.012, 0.02, st, 0, 0.1 + (p.h - 0.1) * 0.78, p.d / 2 + 0.01);
  },
  kleiderschrank(g, p) {
    const m = MAT.gloss(p.color), st = MAT.steel(), n = Math.max(2, Math.round(p.w / 0.5));
    box(g, p.w, p.h - 0.06, p.d, m, 0, 0.06 + (p.h - 0.06) / 2, 0); box(g, p.w - 0.04, 0.06, p.d - 0.06, MAT.dark(), 0, 0.03, -0.02);
    for (let i = 1; i < n; i++) box(g, 0.004, p.h - 0.08, 0.005, MAT.matt(0xd8d8d4), -p.w / 2 + (p.w / n) * i, 0.06 + (p.h - 0.06) / 2, p.d / 2 + 0.002);
    for (let i = 0; i < n; i++) box(g, 0.012, 0.3, 0.02, st, -p.w / 2 + (p.w / n) * (i + (i % 2 ? 0.12 : 0.88)), 1.05, p.d / 2 + 0.012);
  },
  kommode(g, p) {
    const m = MAT.gloss(p.color), st = MAT.steel(), n = 3;
    box(g, p.w, p.h - 0.08, p.d, m, 0, 0.08 + (p.h - 0.08) / 2, 0);
    for (const [a, b] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) cyl(g, 0.012, 0.012, 0.08, st, a * (p.w / 2 - 0.05), 0.04, b * (p.d / 2 - 0.05), 8);
    for (let i = 1; i < n; i++) box(g, p.w - 0.02, 0.004, 0.005, MAT.matt(0xd8d8d4), 0, 0.08 + ((p.h - 0.08) / n) * i, p.d / 2 + 0.002);
    for (let i = 0; i < n; i++) box(g, 0.2, 0.012, 0.02, st, 0, 0.08 + ((p.h - 0.08) / n) * (i + 0.7), p.d / 2 + 0.012);
  },
  schreibtisch(g, p) {
    const m = MAT.wood(p.color), st = MAT.dark();
    box(g, p.w, 0.03, p.d, m, 0, p.h - 0.015, 0);
    for (const s of [-1, 1]) { box(g, 0.04, p.h - 0.03, 0.04, st, s * (p.w / 2 - 0.06), (p.h - 0.03) / 2, -p.d / 2 + 0.08); box(g, 0.04, p.h - 0.03, 0.04, st, s * (p.w / 2 - 0.06), (p.h - 0.03) / 2, p.d / 2 - 0.08); }
    box(g, 0.6, 0.36, 0.025, new THREE.MeshStandardMaterial({ color: 0x0c0d10, roughness: 0.3 }), 0, p.h + 0.3, -p.d / 2 + 0.14);
    mesh(new THREE.PlaneGeometry(0.57, 0.33), new THREE.MeshBasicMaterial({ map: tvScreen() }), 0, p.h + 0.3, -p.d / 2 + 0.153, g).castShadow = false;
    box(g, 0.05, 0.12, 0.05, st, 0, p.h + 0.06, -p.d / 2 + 0.12); box(g, 0.42, 0.015, 0.14, MAT.matt(0xe8e8e6), 0, p.h + 0.008, 0.05);
  },
  buerostuhl(g, p) {
    const m = MAT.fabric(p.color), dk = MAT.dark();
    rbox(g, 0.5, 0.08, 0.48, 0.03, m, 0, 0.48, 0); rbox(g, 0.46, 0.55, 0.07, 0.03, m, 0, 0.85, -0.22).rotation.x = -0.1;
    cyl(g, 0.025, 0.025, 0.36, dk, 0, 0.26, 0, 10);
    for (let i = 0; i < 5; i++) { const a = (i / 5) * Math.PI * 2, o = box(g, 0.3, 0.025, 0.04, dk, Math.cos(a) * 0.15, 0.06, Math.sin(a) * 0.15); o.rotation.y = -a; }
  },
  kueche(g, p) {
    const m = MAT.gloss(p.color), st = MAT.steel(), dk = MAT.dark(), W = p.w, D = p.d, H = p.h, n = Math.max(2, Math.round(W / 0.6));
    box(g, W, H - 0.14, D - 0.04, m, 0, 0.1 + (H - 0.14) / 2, -0.02); box(g, W - 0.02, 0.1, D - 0.1, dk, 0, 0.05, -0.05);
    box(g, W + 0.02, 0.04, D + 0.02, MAT.walnut(0x5a4636), 0, H - 0.02, 0);
    for (let i = 1; i < n; i++) box(g, 0.004, H - 0.16, 0.005, MAT.matt(0xd8d8d4), -W / 2 + (W / n) * i, 0.1 + (H - 0.14) / 2, D / 2 - 0.038);
    for (let i = 0; i < n; i++) box(g, (W / n) * 0.6, 0.012, 0.02, st, -W / 2 + (W / n) * (i + 0.5), H - 0.2, D / 2 - 0.03);
    box(g, 0.5, 0.012, 0.4, st, -W / 4, H + 0.001, 0.02); cyl(g, 0.012, 0.012, 0.25, st, -W / 4, H + 0.13, -D / 2 + 0.1, 8);
    box(g, 0.6, 0.008, 0.5, new THREE.MeshPhysicalMaterial({ color: 0x0b0b0c, roughness: 0.1, clearcoat: 1 }), W / 4, H + 0.004, 0);
    box(g, W, 0.7, 0.35, m, 0, 1.55 + 0.35, -D / 2 + 0.175);
  },
  waschmaschine(g, p) { washer(g, p, false); },
  handtuchheizung(g, p) {
    const m = MAT.gloss(p.color), W = p.w, H = p.h, n = Math.round(H / 0.09);
    for (const s of [-1, 1]) cyl(g, 0.018, 0.018, H, m, s * (W / 2 - 0.02), H / 2, 0, 10);
    for (let i = 0; i < n; i++) { const r = cyl(g, 0.011, 0.011, W - 0.04, m, 0, 0.05 + i * (H - 0.1) / (n - 1), 0, 8); r.rotation.z = H2; }
    box(g, W * 0.7, H * 0.4, 0.03, MAT.linen("#c9d6dc"), 0, H * 0.55, 0.035);
  },
  trockner(g, p) { washer(g, p, true); },
  heimtrainer(g, p) {
    const W = p.w, D = p.d, H = p.h, dk = MAT.dark(), m = MAT.matt(p.color), st = MAT.steel();
    box(g, W, 0.05, 0.08, dk, 0, 0.025, -D / 2 + 0.06); box(g, W, 0.05, 0.08, dk, 0, 0.025, D / 2 - 0.06);
    box(g, 0.08, 0.06, D - 0.1, m, 0, 0.06, 0);
    const fw = cyl(g, 0.2, 0.2, 0.1, MAT.matt(0x2f6fb0), 0, 0.3, -D / 2 + 0.25, 24); fw.rotation.z = H2;
    const post = box(g, 0.07, 0.75, 0.07, m, 0, 0.45, 0.12); post.rotation.x = -0.25;
    rbox(g, 0.22, 0.06, 0.3, 0.03, dk, 0, 0.86, 0.2);
    const bar = box(g, 0.06, H - 0.3, 0.06, m, 0, (H - 0.3) / 2 + 0.1, -D / 2 + 0.32); bar.rotation.x = 0.2;
    box(g, W * 0.9, 0.03, 0.03, st, 0, H - 0.12, -D / 2 + 0.2);
    const scr = box(g, 0.2, 0.13, 0.02, MAT.matt(0x0f2a30), 0, H - 0.05, -D / 2 + 0.24); scr.rotation.x = -0.4;
    hook(g, (on) => scr.material.color.set(on ? 0x2fd3b6 : 0x0f2a30));
  },
  garderobe(g, p) {
    const W = p.w, H = p.h, D = p.d, m = MAT.gloss(p.color), wd = MAT.wood(), st = MAT.steel();
    box(g, W, H - 0.45, 0.025, m, 0, 0.45 + (H - 0.45) / 2, -D / 2 + 0.0125);
    box(g, W, 0.025, D, m, 0, H - 0.0125, 0);
    for (let i = 0; i < 5; i++) { const k = cyl(g, 0.012, 0.012, 0.09, st, -W / 2 + (W / 6) * (i + 1), H - 0.28, -D / 2 + 0.06, 8); k.rotation.x = H2; }
    box(g, W, 0.42, D, wd, 0, 0.21, 0);
    const coat = [0x5a6b7d, 0x8a6a4c, 0x3c3f44];
    for (let i = 0; i < 3; i++) box(g, 0.28, 0.8, 0.12, MAT.fabric("#" + new THREE.Color(coat[i]).getHexString()), -W / 2 + (W / 6) * (i * 2 + 1), H - 0.75, -D / 2 + 0.11);
  },
  schuhschrank(g, p) {
    const m = MAT.gloss(p.color), st = MAT.steel();
    box(g, p.w, p.h, p.d, m, 0, p.h / 2, 0);
    for (let i = 1; i < 3; i++) box(g, p.w - 0.02, 0.004, 0.005, MAT.matt(0xd8d8d4), 0, (p.h / 3) * i, p.d / 2 + 0.002);
    for (let i = 0; i < 3; i++) box(g, 0.18, 0.012, 0.02, st, 0, (p.h / 3) * (i + 0.8), p.d / 2 + 0.012);
  },
  werkbank(g, p) {
    const W = p.w, D = p.d, H = p.h, top = MAT.wood(p.color), fr = MAT.matt(0x3c4f63), st = MAT.steel();
    box(g, W, 0.05, D, top, 0, H - 0.025, 0);
    for (const a of [-1, 1]) for (const b of [-1, 1]) box(g, 0.05, H - 0.05, 0.05, fr, a * (W / 2 - 0.05), (H - 0.05) / 2, b * (D / 2 - 0.05));
    box(g, W - 0.1, 0.03, D - 0.1, fr, 0, 0.18, 0);
    box(g, W, 0.9, 0.02, MAT.matt(0xc9b79c), 0, H + 0.5, -D / 2 + 0.01);
    for (let i = 0; i < 6; i++) box(g, 0.03, 0.22, 0.03, st, -W / 2 + 0.2 + i * (W - 0.4) / 5, H + 0.55, -D / 2 + 0.04);
    box(g, 0.45, 0.2, 0.25, MAT.matt(0xb03a2e), W / 2 - 0.35, H + 0.1, 0.05);
  },
  lagerregal(g, p) {
    const W = p.w, H = p.h, D = p.d, m = MAT.steel(), sh = MAT.matt(p.color), n = Math.max(3, Math.round(H / 0.45));
    for (const a of [-1, 1]) for (const b of [-1, 1]) box(g, 0.03, H, 0.03, m, a * (W / 2 - 0.015), H / 2, b * (D / 2 - 0.015));
    const bx = [0xc9a26b, 0x6f87a3, 0xd9d4c7, 0x7c8b74];
    for (let i = 0; i <= n; i++) {
      const y = 0.08 + ((H - 0.1) / n) * i; box(g, W, 0.02, D, sh, 0, y, 0);
      if (i < n) for (let j = 0; j < 2; j++) if ((i + j) % 3 !== 2) box(g, W * 0.38, 0.22, D * 0.8, MAT.matt(bx[(i + j) % 4]), -W / 4 + j * (W / 2), y + 0.12, 0);
    }
  },
  kuehlschrank(g, p) {
    const m = MAT.gloss(p.color), st = MAT.steel();
    box(g, p.w, p.h, p.d, m, 0, p.h / 2, 0); box(g, p.w - 0.01, 0.004, 0.005, MAT.matt(0xc8c8c4), 0, p.h * 0.62, p.d / 2 + 0.002);
    box(g, 0.02, 0.4, 0.03, st, p.w / 2 - 0.06, p.h * 0.8, p.d / 2 + 0.015); box(g, 0.02, 0.3, 0.03, st, p.w / 2 - 0.06, p.h * 0.48, p.d / 2 + 0.015);
  },
  wanne(g, p) {
    const c = MAT.ceramic(), W = p.w, D = p.d, H = p.h, t = 0.07;
    // Schürze + Rand ringsum, innen hohl
    rbox(g, W, H - 0.04, D, 0.03, MAT.ceramic(0xf4f4f2), 0, (H - 0.04) / 2, 0);
    for (const s of [-1, 1]) { rbox(g, W, 0.05, t, 0.02, c, 0, H - 0.025, s * (D / 2 - t / 2)); rbox(g, t, 0.05, D, 0.02, c, s * (W / 2 - t / 2), H - 0.025, 0); }
    const inner = new THREE.MeshPhysicalMaterial({ color: 0xffffff, roughness: 0.12, clearcoat: 0.8 });
    const bowl = mesh(new RoundedBoxGeometry(W - 2 * t, 0.02, D - 2 * t, 4, 0.01), inner, 0, H - 0.04, 0, g); bowl.castShadow = false;
    const water = mesh(new THREE.PlaneGeometry(W - 2 * t - 0.04, D - 2 * t - 0.04), new THREE.MeshPhysicalMaterial({ color: 0x9fd4ea, roughness: 0.02, transparent: true, opacity: 0.45 }), 0, H - 0.025, 0, g);
    water.rotation.x = -H2; water.castShadow = false;
    const st = MAT.steel(); cyl(g, 0.018, 0.018, 0.16, st, -W / 2 + 0.035, H + 0.08, 0, 10);
    const sp = cyl(g, 0.014, 0.014, 0.1, st, -W / 2 + 0.08, H + 0.15, 0, 8); sp.rotation.z = H2;
  },
  dusche(g, p) {
    box(g, p.w, 0.04, p.d, MAT.ceramic(), 0, 0.02, 0);
    const gl = new THREE.MeshPhysicalMaterial({ color: 0xdff2f8, roughness: 0.05, transparent: true, opacity: 0.25 });
    box(g, p.w, p.h, 0.01, gl, 0, p.h / 2, p.d / 2).castShadow = false; box(g, 0.01, p.h, p.d, gl, p.w / 2, p.h / 2, 0).castShadow = false;
    cyl(g, 0.12, 0.12, 0.01, MAT.steel(), 0, p.h - 0.1, -p.d / 2 + 0.25, 24); cyl(g, 0.01, 0.01, 0.3, MAT.steel(), 0, p.h - 0.08, -p.d / 2 + 0.1, 8).rotation.x = H2;
  },
  wc(g, p) {
    const c = MAT.ceramic(), W = p.w, D = p.d;
    // wandhängend: Spülkasten-Platte an der Wand, Schüssel schwebend
    box(g, W + 0.1, p.h, 0.12, MAT.matt(0xe9e8e4), 0, p.h / 2, -D / 2 + 0.06);
    box(g, 0.22, 0.14, 0.01, MAT.matt(0xffffff), 0, p.h - 0.2, -D / 2 + 0.125);
    const bowl = mesh(new THREE.CylinderGeometry(W / 2, W / 2 - 0.04, 0.3, 24), c, 0, 0.27, 0.03, g); bowl.scale.z = (D - 0.12) / W;
    box(g, W - 0.06, 0.3, 0.12, c, 0, 0.27, -D / 2 + 0.17);
    const seat = mesh(new THREE.CylinderGeometry(W / 2 + 0.005, W / 2 + 0.005, 0.03, 24), MAT.ceramic(0xfdfdfd), 0, 0.435, 0.03, g); seat.scale.z = (D - 0.12) / W;
  },
  waschtisch(g, p) {
    const m = MAT.gloss(p.color), c = MAT.ceramic(), W = p.w, D = p.d, H = p.h;
    box(g, W, 0.45, D - 0.02, m, 0, H - 0.3, -0.01);
    box(g, W - 0.02, 0.004, 0.005, MAT.matt(0xd8d8d4), 0, H - 0.3, D / 2 - 0.018);
    rbox(g, W, 0.06, D, 0.02, c, 0, H - 0.03, 0);
    const sink = mesh(new RoundedBoxGeometry(W * 0.6, 0.012, D * 0.55, 3, 0.005), MAT.ceramic(0xeef3f5), 0, H + 0.0, 0.03, g); sink.castShadow = false;
    const st = MAT.steel(); cyl(g, 0.014, 0.014, 0.18, st, 0, H + 0.09, -D / 2 + 0.07, 10);
    const sp = cyl(g, 0.01, 0.01, 0.1, st, 0, H + 0.17, -D / 2 + 0.11, 8); sp.rotation.x = H2;
    // Spiegel mit Lichtleiste
    box(g, W * 0.9, 0.7, 0.02, new THREE.MeshPhysicalMaterial({ color: 0xdde6ea, roughness: 0.02, metalness: 0.9 }), 0, H + 0.6, -D / 2 + 0.01);
    box(g, W * 0.9, 0.025, 0.03, new THREE.MeshBasicMaterial({ color: 0xfff4dd }), 0, H + 0.97, -D / 2 + 0.02).castShadow = false;
  },
};

// Ein Möbelstück bauen. p = gespeicherte Werte (werden mit den Standardmaßen ergänzt).
export function makePiece(p) {
  const q = full(p), g = new THREE.Group(), inner = new THREE.Group();
  g.add(inner);
  (BUILD[q.kind] || BUILD.sideboard)(inner, q);
  if (q.kind === "ecksofa" && q.side === "l") inner.scale.x = -1;
  if (inner.userData.apply) g.userData.apply = inner.userData.apply;
  if (inner.userData.flicker) g.userData.flicker = inner.userData.flicker;
  g.userData.hot = inner.userData.hot || new THREE.Vector3(0, (q.e || 0) + Math.min(q.h, 1.4) * 0.8, 0);
  if (inner.scale.x < 0) g.userData.hot.x *= -1;
  g.userData.piece = q;
  return g;
}
// Grundfläche (für Auswahlrahmen): Breite × Tiefe, beim Ecksofa die L-Hülle
export const footprint = (p) => { const q = full(p); return { w: q.w, d: q.kind === "ecksofa" ? q.l2 : q.d, h: (q.e || 0) + q.h, e: q.e || 0 }; };

// ---------- Vorschlag: so wird ein Raum ohne eigene Einrichtung möbliert ----------
// rect = größtes Rechteck im Raum (Plan-Meter: x0..x1, y0..y1); type = Raumart
export function suggest(type, rect) {
  if (!rect) return [];
  const W = rect.x1 - rect.x0, D = rect.y1 - rect.y0, out = [];
  if (W < 1.2 || D < 1.2) return out;
  const along = W >= D, L = Math.max(W, D), S = Math.min(W, D), m = 0.05;
  // u = entlang der langen Seite, v = quer dazu (0 = „hintere“ lange Wand); Drehung so, dass die Rückseite an der Wand steht
  const put = (kind, u, v, back, extra = {}) => {
    const x = along ? rect.x0 + u : rect.x0 + v, y = along ? rect.y0 + v : rect.y1 - u;
    const rotA = { v0: 0, v1: 180, u0: 90, u1: 270 }, rotB = { v0: 90, v1: 270, u0: 180, u1: 0 };
    out.push({ kind, x: +x.toFixed(2), y: +y.toFixed(2), rot: (along ? rotA : rotB)[back] ?? 0, ...extra });
  };
  const c = (k) => CATALOG[k];
  switch (type) {
    case "living": {
      const sw = Math.min(3.0, L * 0.55);
      put("sofa", L / 2, S - m - c("sofa").d / 2, "v1", { w: +sw.toFixed(2) });
      put("lowboard", L / 2, m + c("lowboard").d / 2, "v0", { w: +Math.min(2.4, L * 0.5).toFixed(2) });
      put("tv", L / 2, 0.03, "v0", { w: 1.45, h: 0.84 });
      put("teppich", L / 2, S / 2 + 0.15, "v0", { w: +Math.min(2.6, L * 0.5).toFixed(2), d: +Math.min(1.9, S * 0.45).toFixed(2) });
      put("couchtisch", L / 2, S / 2 + 0.2, "v0");
      put("pflanze", m + 0.3, m + 0.3, "v0", { h: 1.3 });
      put("stehlampe", L / 2 + sw / 2 + 0.4, S - m - 0.3, "v1");
      if (L > 5.4) { put("esstisch", L - 1.1, S / 2, "u1", { w: 1.4, d: 0.85 }); }
      break;
    }
    case "bedroom": case "kidroom": {
      const kid = type === "kidroom", bw = kid ? 0.9 : Math.min(1.8, L * 0.5), bl = 2.05;
      put("bett", L / 2, m + bl / 2, "v0", { w: bw, d: bl });
      if (!kid) { put("nachttisch", L / 2 - bw / 2 - 0.32, m + 0.22, "v0"); put("nachttisch", L / 2 + bw / 2 + 0.32, m + 0.22, "v0"); }
      if (S > bl + 1.2) put("kleiderschrank", L / 2, S - m - 0.3, "v1", { w: +Math.min(2.4, L * 0.55).toFixed(2) });
      if (kid) { put("schreibtisch", L - m - 0.35, S / 2, "u1", { w: 1.2 }); put("regal", m + 0.18, S / 2, "u0"); }
      put("teppich", L / 2, m + bl + 0.55, "v0", { w: 1.6, d: 1.0, v: 1 });
      put("pflanze", L - m - 0.3, m + 0.3, "v0", { v: 4, h: 0.9 });
      break;
    }
    case "office": {
      put("schreibtisch", L / 2, m + 0.35, "v0"); put("buerostuhl", L / 2, m + 1.0, "v1");
      put("regal", L - m - 0.18, S / 2, "u1", { w: 1.0 });
      if (L > 2.8 && S > 2.4) put("heimtrainer", m + 0.45, S - m - 0.6, "u0"); else put("pflanze", m + 0.3, S - m - 0.3, "v0", { h: 1.1 });
      break;
    }
    case "dining": {
      const tw = Math.max(0.9, Math.min(2.2, L - 1.7));
      put("teppich", L / 2, S / 2, "v0", { w: +Math.min(tw + 1.2, L - 0.4).toFixed(2), d: +Math.min(2.3, S - 0.4).toFixed(2) });
      put("esstisch", L / 2, S / 2, "v0", { w: +tw.toFixed(2), v: tw > 1.8 ? 6 : tw > 1.2 ? 4 : 2 });
      if (S > 3) put("sideboard", L / 2, m + c("sideboard").d / 2, "v0", { w: +Math.min(1.8, L * 0.5).toFixed(2) });
      put("pflanze", m + 0.3, S - m - 0.3, "v1", { h: 1.2 });
      break;
    }
    case "kitchen": {
      const kw = Math.min(L - 0.7, 3.2);
      put("kueche", m + kw / 2, m + 0.31, "v0", { w: +kw.toFixed(2) });
      put("kuehlschrank", m + kw + 0.34, m + 0.33, "v0");
      if (S > 2.4) put("esstisch", L / 2, S - m - 0.75, "v1", { w: 1.2, d: 0.8, v: 4 });
      break;
    }
    case "bath": {
      const tw = Math.min(1.7, L - 0.95);
      if (tw >= 1.4) put("wanne", m + tw / 2, m + 0.37, "v0", { w: +tw.toFixed(2), d: 0.72 });
      else put("dusche", m + 0.45, m + 0.45, "v0");
      // Waschtisch an die Stirnwand neben der Wanne, WC und Handtuch-Heizkörper an die lange Wand dahinter
      if (S - 0.8 >= 0.75) put("waschtisch", m + 0.25, Math.min(S - m - 0.4, 0.8 + 0.4), "u0", { w: 0.7 });
      else put("waschtisch", L - m - 0.4, S - m - 0.24, "v1", { w: 0.7 });
      const wcU = Math.max(L - m - 0.25, m + tw + 0.3); put("wc", wcU, m + 0.3, "v0", { w: 0.38, d: 0.55 });
      if (wcU - 0.25 - (m + tw) > 0.55) put("handtuchheizung", (m + tw + wcU - 0.2) / 2, 0.05, "v0", { w: 0.5 });
      if (L > 2.4) put("pflanze", L / 2 + 0.2, S - m - 0.25, "v0", { h: 0.6, v: 4 });
      break;
    }
    case "laundry": {
      put("waschmaschine", m + 0.32, m + 0.32, "v0"); put("trockner", m + 0.96, m + 0.32, "v0");
      if (L > 2.4) put("lagerregal", L - m - 0.55, m + 0.24, "v0", { w: 1.0 });
      if (S > 2) put("kommode", L / 2, S - m - 0.25, "v1", { w: 1.0, h: 0.9 });
      break;
    }
    case "hall": {
      put("garderobe", m + 0.55, m + 0.18, "v0", { w: Math.min(1.1, L * 0.4) });
      if (L > 2.2) put("schuhschrank", Math.min(L - m - 0.5, 1.7), m + 0.16, "v0");
      if (L > 3.5 && S > 1.5) put("pflanze", L - m - 0.3, S - m - 0.3, "v0", { h: 1.0, v: 4 });
      break;
    }
    case "wardrobe": {
      put("kleiderschrank", L / 2, m + 0.3, "v0", { w: +Math.min(2.8, L - 0.3).toFixed(2) });
      if (S > 1.9) put("kommode", L / 2, S - m - 0.22, "v1", { w: Math.min(1.2, L * 0.5) });
      break;
    }
    case "storage": {
      put("lagerregal", m + 0.55, m + 0.24, "v0", { w: 1.0 });
      if (L > 2.4) put("lagerregal", m + 1.65, m + 0.24, "v0", { w: 1.0 });
      if (S > 2.2) put("lagerregal", L - m - 0.55, S - m - 0.24, "v1", { w: 1.0 });
      break;
    }
    case "hobby": {
      put("werkbank", L / 2, m + 0.36, "v0", { w: Math.min(1.8, L - 0.6) });
      put("lagerregal", L - m - 0.24, S / 2 + 0.3, "u1", { w: 1.0 });
      if (S > 2.2) put("stuhl", L / 2, m + 1.1, "v1");
      break;
    }
    default: if (S > 1.6) put("pflanze", m + 0.3, m + 0.3, "v0", { h: 1.0 });
  }
  return out;
}
