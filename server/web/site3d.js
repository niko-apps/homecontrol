// Home Control – © 2026 Niko.T (github.com/niko-apps) · MIT-Lizenz
// Home Control – Grundstück und Gebäudehülle für den 3D-Hausplan (Stil wie ein Architektur-Modell auf einer Platte).
// Alles aus Grundkörpern und selbst gezeichneten Oberflächen (Klinker, Dachziegel, Holz, Rasen) – keine Dateien aus dem Netz.
// Koordinaten wie im Hausmodell: x = Hauslänge, y (Plan) = Tiefe → z in 3D, Höhe = y in 3D. Boden (Gelände) = 0.
import * as THREE from "./vendor/three-0.187/three.module.js";
import { wandMat, dachMat, baueDach, MIT_GAUBE, FLACH_DECKUNG, DECKUNG } from "./bau3d.js";
import { MEHR, VARIANTEN, AUTOS, baue, bodenFuer } from "./garten3d.js";
export { WALLS, DECKUNG, FLACH_DECKUNG, DACHFORMEN, MIT_GAUBE, setFotos, wandFarbe } from "./bau3d.js";

export const H = {
  EG: 0.9,           // Oberkante EG-Boden über dem Gelände (Sockel; laut Niko ca. 90 cm = 5 Stufen)
  WALL: 2.4,         // Wandhöhe in einem Stockwerk
  SLAB: 0.3,         // Decke
  KG_WALL: 2.1,
  BASE: 2.75,        // Tiefe der Grundplatte unter dem Gelände
};
// Sockelhöhe je Haus einstellbar (building.base) → alle anderen Höhen richten sich danach
function hoehen(eg) {
  H.EG = eg; H.KG = H.EG - H.SLAB - H.KG_WALL - 0.05;   // KG-Boden (unter dem Gelände)
  H.OG = H.EG + H.WALL + H.SLAB;                        // OG-Boden
  H.EAVE = H.OG + 2.55;                                 // Traufe
}
hoehen(H.EG);

// ---------- Oberflächen (einmal gezeichnet, geteilt) ----------
const TEX = {};
function canvasTex(name, size, draw, repeat = 1) {
  if (TEX[name]) return TEX[name];
  const c = document.createElement("canvas"); c.width = c.height = size;
  const g = c.getContext("2d"); draw(g, size);
  const t = new THREE.CanvasTexture(c);
  t.wrapS = t.wrapT = THREE.RepeatWrapping; t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4;
  t.repeat.set(repeat, repeat);
  return (TEX[name] = t);
}
const rnd = (() => { let s = 7; return () => ((s = (s * 16807) % 2147483647) / 2147483647); })();
// Klinker wie am Haus: grau-blau-braun gemischt, helle Fugen. Bild = 1 m × 1 m.
const brickTex = () => canvasTex("brick", 512, (g, n) => {
  g.fillStyle = "#6f6a64"; g.fillRect(0, 0, n, n);
  const rows = 14, bh = n / rows, bw = n / 4.2;
  for (let r = 0; r < rows; r++) for (let x = (r % 2) * -bw / 2; x < n; x += bw) {
    const v = rnd(), base = v < 0.25 ? [62, 64, 72] : v < 0.55 ? [96, 92, 88] : v < 0.8 ? [122, 116, 108] : [78, 70, 64];
    const j = (rnd() - 0.5) * 18;
    g.fillStyle = `rgb(${base[0] + j | 0},${base[1] + j | 0},${base[2] + j | 0})`;
    g.fillRect(x + 2, r * bh + 2, bw - 4, bh - 4);
  }
});
const roofTex = () => canvasTex("roof", 256, (g, n) => {
  g.fillStyle = "#24262b"; g.fillRect(0, 0, n, n);
  const rows = 8, rh = n / rows;
  for (let r = 0; r < rows; r++) {
    g.fillStyle = "#30333a"; g.fillRect(0, r * rh, n, rh * 0.55);
    g.fillStyle = "#17181c"; g.fillRect(0, r * rh + rh - 3, n, 3);
    for (let x = (r % 2) * 16; x < n; x += 32) { g.fillStyle = "#1b1c20"; g.fillRect(x, r * rh, 2, rh); }
  }
});
const woodTex = () => canvasTex("wood", 512, (g, n) => {
  g.fillStyle = "#3d2a1d"; g.fillRect(0, 0, n, n);
  const planks = 8, pw = n / planks;
  for (let i = 0; i < planks; i++) {
    for (let y = -(i * 97 % n); y < n; y += n * 0.75) {
      const v = 50 + rnd() * 22;
      g.fillStyle = `rgb(${v + 22 | 0},${v | 0},${v * 0.62 | 0})`;
      g.fillRect(i * pw + 1, y + 1, pw - 2, n * 0.75 - 2);
      g.globalAlpha = 0.18;
      for (let k = 0; k < 6; k++) { g.fillStyle = rnd() < 0.5 ? "#1c120b" : "#7a5638"; g.fillRect(i * pw + 2 + rnd() * (pw - 4), y, 1.2, n * 0.75); }
      g.globalAlpha = 1;
    }
  }
}, 0.5);
const tileTex = () => canvasTex("tile", 256, (g, n) => {
  g.fillStyle = "#9c9fa3"; g.fillRect(0, 0, n, n);
  const k = 4, s = n / k;
  for (let i = 0; i < k; i++) for (let j = 0; j < k; j++) { const v = 196 + rnd() * 14; g.fillStyle = `rgb(${v | 0},${v | 0},${v + 3 | 0})`; g.fillRect(i * s + 2, j * s + 2, s - 4, s - 4); }
}, 1.2);
const concreteTex = () => canvasTex("concrete", 256, (g, n) => {
  g.fillStyle = "#4c4d50"; g.fillRect(0, 0, n, n);
  for (let i = 0; i < 2500; i++) { const v = 60 + rnd() * 30; g.fillStyle = `rgba(${v | 0},${v | 0},${v | 0},.35)`; g.fillRect(rnd() * n, rnd() * n, 2, 2); }
}, 0.5);
const lawnTex = () => canvasTex("lawn", 256, (g, n) => {
  g.fillStyle = "#3d5230"; g.fillRect(0, 0, n, n);
  for (let i = 0; i < 6000; i++) { const v = rnd(); g.fillStyle = v < 0.5 ? "rgba(78,100,56,.6)" : v < 0.8 ? "rgba(46,62,34,.7)" : "rgba(104,124,70,.5)"; g.fillRect(rnd() * n, rnd() * n, 1.5, 3); }
}, 0.35);
const paveTex = () => canvasTex("pave", 256, (g, n) => {
  g.fillStyle = "#2b2a29"; g.fillRect(0, 0, n, n);
  const k = 8, s = n / k;
  for (let i = 0; i < k; i++) for (let j = 0; j < k; j++) { const v = 70 + rnd() * 16; g.fillStyle = `rgb(${v | 0},${v - 2 | 0},${v - 5 | 0})`; g.fillRect(i * s + 1.5 + (j % 2) * s / 2, j * s + 1.5, s - 3, s - 3); }
}, 0.5);
const deckTex = () => canvasTex("deck", 256, (g, n) => {
  g.fillStyle = "#2a1d14"; g.fillRect(0, 0, n, n);
  for (let j = 0; j < 10; j++) { const v = 70 + rnd() * 18; g.fillStyle = `rgb(${v + 14 | 0},${v | 0},${v * 0.7 | 0})`; g.fillRect(0, j * n / 10 + 1.5, n, n / 10 - 3); }
}, 0.6);

// Sektionaltor: waagerechte Paneele (Bild = 1 m)
const garageDoorTex = () => canvasTex("garageDoor", 128, (g, n) => {
  g.fillStyle = "#d4d2cc"; g.fillRect(0, 0, n, n);
  for (let k = 0; k < 2; k++) { g.fillStyle = "#a9a6a0"; g.fillRect(0, k * n / 2 + n / 2 - 3, n, 3); g.fillStyle = "#ecebe7"; g.fillRect(0, k * n / 2, n, 2); }
});

// Großformat-Fliese in grauer Steinoptik, 1,20 × 1,20 m (Bild = eine Fliese, Fläche in Metern → repeat 1/1,2)
const stoneTileTex = () => canvasTex("stoneTile", 512, (g, n) => {
  g.fillStyle = "#8d8b87"; g.fillRect(0, 0, n, n);
  for (let i = 0; i < 9000; i++) { const v = 120 + rnd() * 50; g.fillStyle = `rgba(${v | 0},${v | 0},${v - 4 | 0},.25)`; g.fillRect(rnd() * n, rnd() * n, 2 + rnd() * 3, 2 + rnd() * 3); }
  g.globalAlpha = 0.18; g.strokeStyle = "#e4e2dc"; g.lineWidth = 1.2;
  for (let k = 0; k < 5; k++) { g.beginPath(); let x = rnd() * n, y = 0; g.moveTo(x, y); while (y < n) { x += (rnd() - 0.5) * 40; y += 20 + rnd() * 30; g.lineTo(x, y); } g.stroke(); }
  g.globalAlpha = 1; g.fillStyle = "#5f5d59"; g.fillRect(0, 0, n, 3); g.fillRect(0, 0, 3, n);
}, 1 / 1.2);

// Aussehen des Hauses (Farbe der Fensterrahmen, Fassade …), gesetzt über setLook(model), bevor gebaut wird
export const LOOK = { glas: "", frame: "", door: "", wall: null, oben: null };
const MAT = {};
export function mat(name, make) { if (!MAT[name]) { MAT[name] = make(); MAT[name].userData.keep = true; } return MAT[name]; }
export const M = {
  brick: () => mat("brick", () => new THREE.MeshStandardMaterial({ map: brickTex(), roughness: 0.95, color: 0xb9b2aa })),
  plinthTop: () => mat("plinthTop", () => new THREE.MeshStandardMaterial({ color: 0x3a3029, roughness: 1 })),
  plinthSide: () => mat("plinthSide", () => new THREE.MeshStandardMaterial({ color: 0x1e1814, roughness: 1 })),
  socket: () => mat("socket", () => new THREE.MeshStandardMaterial({ color: 0x2d2b2a, roughness: 0.9 })),
  roof: () => mat("roof", () => new THREE.MeshStandardMaterial({ map: roofTex(), roughness: 0.8, metalness: 0.1 })),
  zinc: () => mat("zinc", () => new THREE.MeshStandardMaterial({ color: 0x3a3e45, roughness: 0.5, metalness: 0.4 })),
  frame: () => (LOOK.frame ? mat("frame" + LOOK.frame, () => new THREE.MeshStandardMaterial({ color: new THREE.Color(LOOK.frame), roughness: 0.6 })) : mat("frame", () => new THREE.MeshStandardMaterial({ color: 0xcdc2a6, roughness: 0.7 }))),
  glass: () => (LOOK.glas ? mat("glass" + LOOK.glas, () => new THREE.MeshStandardMaterial({ color: new THREE.Color(LOOK.glas), roughness: 0.15, metalness: 0.45, transparent: true, opacity: 0.88 })) : mat("glass", () => new THREE.MeshStandardMaterial({ color: 0x1a2230, roughness: 0.15, metalness: 0.6, transparent: true, opacity: 0.85 }))),
  glassLit: () => mat("glassLit", () => new THREE.MeshStandardMaterial({ color: 0xffc98a, emissive: 0xffa24d, emissiveIntensity: 1.1, roughness: 0.3 })),
  solar: () => mat("solar", () => new THREE.MeshStandardMaterial({ color: 0x141a2a, roughness: 0.25, metalness: 0.7 })),
  door: () => mat("door", () => new THREE.MeshStandardMaterial({ color: 0x1c1d21, roughness: 0.6 })),
  haustuer: () => (LOOK.door ? mat("tuer" + LOOK.door, () => new THREE.MeshStandardMaterial({ color: new THREE.Color(LOOK.door), roughness: 0.55 })) : M.door()),
  wall: (oben) => (oben ? LOOK.oben : LOOK.wall) || M.brick(),   // Fassade des Hauses (oben = ab dem ersten Obergeschoss)
  wood: () => mat("floorWood", () => new THREE.MeshStandardMaterial({ map: woodTex(), roughness: 0.7 })),
  tile: () => mat("floorTile", () => new THREE.MeshStandardMaterial({ map: tileTex(), roughness: 0.4 })),
  concrete: () => mat("floorConcrete", () => new THREE.MeshStandardMaterial({ map: concreteTex(), roughness: 0.95 })),
  stoneTile: () => mat("floorStoneTile", () => new THREE.MeshStandardMaterial({ map: stoneTileTex(), roughness: 0.55 })),
  stair: () => mat("stairStone", () => new THREE.MeshStandardMaterial({ color: 0xbdb6aa, roughness: 0.6 })),
  stone: () => mat("floorStone", () => new THREE.MeshStandardMaterial({ color: 0x4a4744, roughness: 0.8 })),
  lawn: () => mat("lawn", () => new THREE.MeshStandardMaterial({ map: lawnTex(), roughness: 1 })),
  pave: () => mat("pave", () => new THREE.MeshStandardMaterial({ map: paveTex(), roughness: 0.95 })),
  deck: () => mat("deck", () => new THREE.MeshStandardMaterial({ map: deckTex(), roughness: 0.85 })),
  street: () => mat("street", () => new THREE.MeshStandardMaterial({ color: 0x3a3836, roughness: 1 })),
  fence: () => mat("fence", () => new THREE.MeshStandardMaterial({ color: 0x23332b, roughness: 0.6, metalness: 0.3 })),
  privacy: () => mat("privacy", () => new THREE.MeshStandardMaterial({ color: 0x1f2c25, roughness: 0.7 })),
  leaf: () => mat("leaf", () => new THREE.MeshStandardMaterial({ color: 0x456b3d, roughness: 0.9, flatShading: true })),
  leafRed: () => mat("leafRed", () => new THREE.MeshStandardMaterial({ color: 0x5a2a2a, roughness: 0.9, flatShading: true })),
  trunk: () => mat("trunk", () => new THREE.MeshStandardMaterial({ color: 0x3a2b20, roughness: 1 })),
  bollard: () => mat("bollard", () => new THREE.MeshStandardMaterial({ color: 0x1d1e21, roughness: 0.5, metalness: 0.4 })),
  glow: () => mat("glow", () => new THREE.MeshStandardMaterial({ color: 0xffe2b0, emissive: 0xffb860, emissiveIntensity: 2.2 })),
  car1: () => mat("car1", () => new THREE.MeshStandardMaterial({ color: 0xd9d9dc, roughness: 0.35, metalness: 0.4 })),
  car2: () => mat("car2", () => new THREE.MeshStandardMaterial({ color: 0x141518, roughness: 0.3, metalness: 0.6 })),
  carGlass: () => mat("carGlass", () => new THREE.MeshStandardMaterial({ color: 0x0b0d12, roughness: 0.1, metalness: 0.8 })),
  bin: () => mat("bin", () => new THREE.MeshStandardMaterial({ color: 0x1f2326, roughness: 0.8 })),
  garage: () => mat("garage", () => new THREE.MeshStandardMaterial({ color: 0xb8b2a8, roughness: 0.95 })),
  roofRed: () => mat("roofRed", () => new THREE.MeshStandardMaterial({ color: 0x8c4632, roughness: 0.85 })),
  garageDoor: () => mat("garageDoor", () => new THREE.MeshStandardMaterial({ map: garageDoorTex(), roughness: 0.5, metalness: 0.3 })),
  rented: () => mat("rented", () => new THREE.MeshStandardMaterial({ color: 0x18181b, roughness: 1 })),
};
// Glanzpunkt für Leuchten (weicher runder Schein, immer zur Kamera)
export function glowSprite(size = 1.2, color = 0xffb35c, opacity = 0.55) {
  const t = canvasTex("glowDot", 128, (g, n) => {
    const r = g.createRadialGradient(n / 2, n / 2, 0, n / 2, n / 2, n / 2);
    r.addColorStop(0, "rgba(255,255,255,1)"); r.addColorStop(0.25, "rgba(255,255,255,.45)"); r.addColorStop(1, "rgba(255,255,255,0)");
    g.fillStyle = r; g.fillRect(0, 0, n, n);
  });
  const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: t, color, transparent: true, opacity, depthWrite: false, blending: THREE.AdditiveBlending }));
  s.scale.set(size, size, 1);
  return s;
}

// Quader mit Oberflächen-Maßstab in Metern (Klinker-Fugen bleiben gleich groß, egal wie groß die Wand ist)
export function box(w, h, d, material, x, y, z, { scale = 1, shadow = true } = {}) {
  const geo = new THREE.BoxGeometry(w, h, d);
  const uv = geo.attributes.uv;
  const dims = [[d, h], [d, h], [w, d], [w, d], [w, h], [w, h]];          // px nx py ny pz nz
  for (let f = 0; f < 6; f++) for (let k = 0; k < 4; k++) {
    const i = f * 4 + k; uv.setXY(i, uv.getX(i) * dims[f][0] / scale, uv.getY(i) * dims[f][1] / scale);
  }
  const m = new THREE.Mesh(geo, material);
  m.position.set(x, y, z);
  if (shadow) { m.castShadow = true; m.receiveShadow = true; }
  return m;
}
// Fläche aus einem Plan-Vieleck (liegt flach auf Höhe y)
export function flat(shape, material, y, thick = 0.02, holes = []) {
  const s = new THREE.Shape(shape.map(([x, z]) => new THREE.Vector2(x, z)));
  for (const h of holes) s.holes.push(new THREE.Path(h.map(([x, z]) => new THREE.Vector2(x, z))));
  const geo = new THREE.ExtrudeGeometry(s, { depth: thick, bevelEnabled: false });
  geo.rotateX(Math.PI / 2); geo.translate(0, y + thick, 0);
  const m = new THREE.Mesh(geo, material); m.receiveShadow = true;
  return m;
}

// ---------- Außenwand mit Öffnungen (Fenster, Türen) ----------
// side: back (y=0) · front (y=D) · left (x=0) · right (x=W). Öffnungen: { a, b, bottom, top, kind: "win"|"door", lit }
export function facade(group, { W, D, side, y0, y1, t = 0.24, openings = [], facadeTag = true, oben = false }) {
  const along = side === "back" || side === "front";
  const len = along ? W : D;
  const pos = (u, h, th) => {      // u entlang der Wand, h Höhe, th Mittelpunkt in Wanddicke
    if (side === "back") return [u, h, th];
    if (side === "front") return [u, h, D - th];
    if (side === "left") return [th, h, u];
    return [W - th, h, u];
  };
  const wand = M.wall(oben), versatz = wand !== M.brick();
  const add = (u0, u1, h0, h1, material = wand, thick = t, inset = 0) => {
    if (u1 - u0 < 0.01 || h1 - h0 < 0.01) return null;
    const [x, y, z] = pos((u0 + u1) / 2, (h0 + h1) / 2, thick / 2 + inset);
    const m = along ? box(u1 - u0, h1 - h0, thick, material, x, y, z) : box(thick, h1 - h0, u1 - u0, material, x, y, z);
    if (versatz && material === wand) { const uv = m.geometry.attributes.uv; for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) + u0, uv.getY(i) + h0); }   // Muster läuft über die ganze Wand durch
    if (facadeTag) m.userData.facade = true;
    group.add(m); return m;
  };
  const ops = openings.map((o) => ({ ...o, a: Math.max(0.05, o.a), b: Math.min(len - 0.05, o.b), bottom: Math.max(y0, o.bottom), top: Math.min(y1, o.top) }))
    .filter((o) => o.b > o.a && o.top > o.bottom).sort((p, q) => p.a - q.a);
  let u = 0;
  for (const o of ops) {
    add(u, o.a, y0, y1);
    add(o.a, o.b, y0, o.bottom);
    add(o.a, o.b, o.top, y1);
    // Rahmen (heller Putz wie am Haus) und Glas / Tür
    const fr = 0.07;
    add(o.a - fr, o.a, o.bottom, o.top, M.frame(), 0.03, -0.015);
    add(o.b, o.b + fr, o.bottom, o.top, M.frame(), 0.03, -0.015);
    add(o.a - fr, o.b + fr, o.top, o.top + fr, M.frame(), 0.03, -0.015);
    if (o.kind !== "door") add(o.a - fr, o.b + fr, o.bottom - fr, o.bottom, M.frame(), 0.05, -0.03);
    const pane = add(o.a, o.b, o.bottom, o.top, o.kind === "door" ? M.haustuer() : o.lit ? M.glassLit() : M.glass(), 0.04, t * 0.45);
    if (pane) { pane.castShadow = false; pane.userData.pane = o.kind !== "door"; pane.userData.pt = o.pt || null; pane.userData.facade = false; }
    u = o.b;
  }
  add(u, len, y0, y1);
}

// Fenster/Türen aus dem Hausmodell einer Wandseite zuordnen
export function openingsFor(floor, side, W, D) {
  const out = [];
  for (const w of floor.windows || []) {
    const s = w.dir === "h" ? (w.y < D / 2 ? "back" : "front") : (w.x < W / 2 ? "left" : "right");
    if (s !== side) continue;
    const c = w.dir === "h" ? w.x : w.y;
    out.push({ a: c - w.len / 2, b: c + w.len / 2, bottom: w.sill, top: w.sill + w.h, kind: "win",
      pt: w.dir === "h" ? [w.x, w.y < D / 2 ? 0.7 : D - 0.7] : [w.x < W / 2 ? 0.7 : W - 0.7, w.y] });
  }
  for (const d of floor.doors || []) {
    const outer = d.dir === "h" ? (d.y < 0.3 || d.y > D - 0.3) : (d.x < 0.3 || d.x > W - 0.3);
    if (!outer) continue;
    const s = d.dir === "h" ? (d.y < D / 2 ? "back" : "front") : (d.x < W / 2 ? "left" : "right");
    if (s !== side) continue;
    const c = d.dir === "h" ? d.x : d.y;
    out.push({ a: c - d.len / 2, b: c + d.len / 2, bottom: 0, top: d.h || 2.1, kind: "door" });
  }
  return out;
}

// ---------- Grundplatte mit Gelände ----------
// Ringplatte ums Haus (das Haus selbst sitzt im Loch → Keller lässt sich „im Boden“ zeigen), Außenflächen obendrauf.
export function buildSite(model) {
  const g = new THREE.Group(); g.name = "site";
  const W = model.width, D = model.depth;
  const zones = (model.outdoor || []).filter((o) => o.shapes?.length);
  const { x0, x1, y0, y1 } = siteBounds(model);
  const stairs = zones.find((o) => o.kind === "stairs");
  const st = stairs ? bbox(stairs.shapes[0]) : null;

  // Platte: Außenkante + Loch (Haus, bei Kelleraußentreppe mit Ausbuchtung)
  const outer = new THREE.Shape([[x0, y0], [x1, y0], [x1, y1], [x0, y1]].map(([x, y]) => new THREE.Vector2(x, y)));
  let hole = [[0, 0], [W, 0], [W, D], [0, D]];
  if (st && st.y1 <= 0.01) hole = [[0, 0], [st.x0, 0], [st.x0, st.y0], [st.x1, st.y0], [st.x1, 0], [W, 0], [W, D], [0, D]];
  outer.holes.push(new THREE.Path(hole.slice().reverse().map(([x, y]) => new THREE.Vector2(x, y))));
  const geo = new THREE.ExtrudeGeometry(outer, { depth: H.BASE, bevelEnabled: false });
  geo.rotateX(Math.PI / 2);
  const plate = new THREE.Mesh(geo, [M.plinthTop(), M.plinthSide()]);
  plate.receiveShadow = true; plate.userData.drop = "site"; g.add(plate);
  // feine helle Kante oben (wie bei einem Modell)
  const edge = new THREE.LineSegments(new THREE.EdgesGeometry(new THREE.BoxGeometry(x1 - x0, H.BASE, y1 - y0)),
    new THREE.LineBasicMaterial({ color: 0x5a4a3c, transparent: true, opacity: 0.35 }));
  edge.position.set((x0 + x1) / 2, -H.BASE / 2, (y0 + y1) / 2); g.add(edge);

  // Grund des Grundstücks (Rasen, Erde oder Kies), wenn das Grundstück selbst eingestellt ist
  if (model.plot?.ground && model.plot.ground !== "keiner") {
    const gm = { rasen: M.lawn, kies: M.concrete, erde: M.plinthTop }[model.plot.ground] || M.lawn;
    const m = flat([[x0, y0], [x1, y0], [x1, y1], [x0, y1]], gm(), 0, 0.012, [hole]); m.userData.drop = "site"; g.add(m);
  }
  // Plattenweg ringsum am Haus (kein Rasen direkt an der Hauswand)
  if (model.paving?.w > 0) {
    const w = model.paving.w, pm = model.paving.mat === "kies" ? M.concrete() : M.pave();
    const rects = [[-w, -w, W + w, 0], [-w, D, W + w, D + w], [-w, 0, 0, D], [W, 0, W + w, D]];
    for (let [a0, b0, a1, b1] of rects) {
      const pieces = [[a0, a1]];
      if (st && st.y1 <= 0.01 && b1 <= 0.01) { pieces.length = 0; if (st.x0 - 0.15 > a0) pieces.push([a0, st.x0 - 0.15]); if (st.x1 + 0.15 < a1) pieces.push([st.x1 + 0.15, a1]); }
      for (const [p0, p1] of pieces) { const m = flat([[p0, b0], [p1, b0], [p1, b1], [p0, b1]], pm, 0.02, 0.02); m.userData.drop = "site"; g.add(m); }
    }
  }
  const surf = { garden: M.lawn, parking: M.pave, path: M.pave, terrace: M.deck, street: M.street };
  for (const z of zones) {
    if (!surf[z.kind]) continue;
    for (const sh of z.shapes) { const m = flat(sh, surf[z.kind](), 0, 0.02); m.userData.drop = "site"; m.userData.zone = z.id; g.add(m); }
  }
  if (st) buildCellarStairs(g, st);
  const gar = zones.filter((o) => o.kind === "garage");
  if (gar.length) buildGarages(g, bbox(gar.flatMap((z) => z.shapes.flat())), gar);
  decorate(g, model, { x0, x1, y0, y1 }, zones);
  g.add(buildFences(Array.isArray(model.fences) ? model.fences : defaultFences(model)));
  g.add(buildItems(Array.isArray(model.items) ? model.items : defaultItems(model), model.itemStates || {}));
  return { group: g, bounds: { x0, x1, y0, y1 } };
}
export function siteBounds(model) {
  const W = model.width, D = model.depth;
  if (model.plot) return { x0: -model.plot.left, x1: W + model.plot.right, y0: -model.plot.back, y1: D + model.plot.front };
  const pts = (model.outdoor || []).filter((o) => o.shapes?.length).flatMap((o) => o.shapes.flat());
  return { x0: Math.min(-2, ...pts.map((p) => p[0])), x1: Math.max(W + 2, ...pts.map((p) => p[0])),
    y0: Math.min(-2, ...pts.map((p) => p[1])), y1: Math.max(D + 2, ...pts.map((p) => p[1])) };
}
function bbox(sh) { const xs = sh.map((p) => p[0]), ys = sh.map((p) => p[1]); return { x0: Math.min(...xs), x1: Math.max(...xs), y0: Math.min(...ys), y1: Math.max(...ys) }; }

// Kelleraußentreppe: Stufen hinunter, Absatz unten, Geländer oben, Kellertür.
function buildCellarStairs(g, st) {
  const w = st.y1 - st.y0, zc = (st.y0 + st.y1) / 2;
  const run = Math.min(2.4, (st.x1 - st.x0) * 0.4), steps = 13;
  const total = -H.KG;                                    // vom Gelände bis KG-Boden
  for (let i = 0; i < steps; i++) {
    const top = -total * (i + 1) / steps, x = st.x0 + run * i / steps;
    g.add(box(run / steps + 0.01, total + top + 0.02 + 0.0001, w, M.stone(), x + run / steps / 2, (top - total) / 2 + 0.0, zc));
  }
  const land = box(st.x1 - st.x0 - run, 0.12, w, M.concrete(), (st.x0 + run + st.x1) / 2, -total - 0.06, zc);
  land.userData.drop = "site"; g.add(land);
  // Hauswand im Schacht (Kellerwand außen) mit Tür
  const wall = box(st.x1 - st.x0, total, 0.05, M.wall(), (st.x0 + st.x1) / 2, -total / 2, -0.025);
  wall.userData.facade = true; g.add(wall);
  g.add(box(0.9, 2.0, 0.04, M.door(), st.x1 - 1.0, -total + 1.0, -0.07));
  // Geländer oben: als Zaun-Objekt (defaultFences), damit es sich bearbeiten lässt
}

// Garagenreihe: je Garage ca. 3 m breit, rotes Pultdach aus Ziegeln, Leuchte über jedem Tor.
// Schmale, tiefe Fläche (quer zum Haus) → Garagen liegen entlang der Tiefe, Tore zeigen zum Parkplatz (kleineres x);
// sonst liegen sie entlang der Hauslänge und die Tore zeigen zum Haus (größeres y).
// Alle Garagen-Flächen zusammen bilden eine Reihe; jede Fläche bleibt antippbar (eigener Bereich, z. B. „Garage 2“).
function buildGarages(g, b, zones) {
  const across = b.x1 - b.x0 < b.y1 - b.y0;
  const len = across ? b.y1 - b.y0 : b.x1 - b.x0, depth = across ? b.x1 - b.x0 : b.y1 - b.y0;
  for (const z of zones) for (const sh of z.shapes) {
    const base = flat(sh, M.concrete(), 0, 0.03); base.userData.drop = "site"; base.userData.zone = z.id; g.add(base);
  }
  // in eigenem Rahmen bauen: Reihe entlang x (0..len), Tiefe z (0..depth), Tore bei z = depth
  const r = new THREE.Group();
  if (across) { r.rotation.y = -Math.PI / 2; r.position.set(b.x1, 0, b.y0); } else r.position.set(b.x0, 0, b.y0);
  const n = zones.length > 1 ? zones.length : Math.max(1, Math.round(len / 3)), w = len / n, h = 2.5, t = 0.2;
  const add = (m) => { m.userData.facade = true; r.add(m); return m; };
  const fall = 0.6;                                                                                       // Pultdach: hinten hoch, vorne (Tore) tief
  add(box(len, h + fall, t, M.garage(), len / 2, (h + fall) / 2, t / 2));                                 // Rückwand
  for (let i = 0; i <= n; i++) {                                                                          // Seitenwände mit schräger Oberkante
    const x = Math.min(len - t / 2, Math.max(t / 2, i * w));
    add(box(t, h, depth, M.garage(), x, h / 2, depth / 2));
    const tri = new THREE.Shape([new THREE.Vector2(0, 0), new THREE.Vector2(depth, 0), new THREE.Vector2(0, fall)]);
    const geo = new THREE.ExtrudeGeometry(tri, { depth: t, bevelEnabled: false });
    const m = new THREE.Mesh(geo, M.garage()); m.rotation.y = -Math.PI / 2; m.position.set(x + t / 2, h, 0); add(m);
  }
  const pitch = Math.atan2(fall, depth);
  const roof = add(box(len + 0.4, 0.14, depth / Math.cos(pitch) + 0.45, M.roofRed(), len / 2, h + fall / 2 + 0.08, depth / 2 + 0.1, { scale: 0.6 }));
  roof.rotation.x = pitch;                                                                               // fällt zum Tor hin ab
  const gutter = new THREE.Mesh(new THREE.CylinderGeometry(0.07, 0.07, len + 0.4, 12, 1, true), M.zinc());   // Rinne vorne
  gutter.rotation.z = Math.PI / 2; gutter.position.set(len / 2, h - 0.02, depth + 0.33); r.add(gutter);
  add(box(0.08, h, 0.08, M.zinc(), len + 0.15, h / 2, depth + 0.33));                                       // Fallrohr
  for (let i = 0; i < n; i++) {
    const cx = (i + 0.5) * w;
    add(box(w - t, 0.3, t, M.garage(), cx, h - 0.15, depth - t / 2));                                   // Sturz
    add(box(w - t - 0.1, h - 0.35, 0.06, M.garageDoor(), cx, (h - 0.35) / 2, depth - 0.1));
    r.add(box(0.22, 0.08, 0.12, M.glow(), cx, h - 0.06, depth + 0.06));
    const s = glowSprite(1.1, 0xffb35c, 0.5); s.position.set(cx, h - 0.1, depth + 0.25); r.add(s);
  }
  g.add(r);
}

// Feste Kulisse, die zum Haus gehört (Türstufen, Bordstein, Tür im Garagenspalt).
// Bäume, Hecken, Autos, Tonnen, Leuchten usw. sind bearbeitbare Objekte (siehe ITEM_TYPES / defaultItems).
function decorate(g, model, b, zones) {
  const W = model.width, D = model.depth;
  const by = (k) => zones.filter((z) => z.kind === k).map((z) => bbox(z.shapes[0]));
  const parking = by("parking")[0];
  // Tür im Spalt zwischen Garagen und Hauswand
  const gar = zones.filter((z) => z.kind === "garage").map((z) => bbox(z.shapes[0]));
  if (parking && gar.length) {
    const gy = Math.max(...gar.map((q) => q.y1)), gxe = Math.min(...gar.map((q) => q.x0));
    if (gy < -0.3) {
      g.add(box(0.12, 2.3, -gy, M.garage(), gxe - 0.06, 1.15, gy / 2));
      g.add(box(0.14, 1.95, -gy - 0.15, M.door(), gxe - 0.06, 0.98, gy / 2));
    }
  }
  // Außentüren des EG: Stufen von der Türschwelle hinunter ins Gelände (ca. 18 cm hoch, 27 cm Auftritt).
  // Liegt hinter der Tür ein tieferes Podest (Treppenhaus), beginnt die Treppe auf dessen Höhe.
  const eg = model.floors.find((f) => f.level === 0);
  for (const d of eg?.doors || []) {
    const v = d.dir === "v", outer = v ? d.x < 0.3 || d.x > W - 0.3 : d.y < 0.3 || d.y > D - 0.3;
    if (!outer) continue;
    const land = (eg.stairs || []).find((t) => t.from != null && t.from === t.to && (v ? d.y >= t.y0 && d.y <= t.y1 : d.x >= t.x0 && d.x <= t.x1)
      && (v ? Math.min(Math.abs(t.x0 - d.x), Math.abs(t.x1 - d.x)) < 0.4 : Math.min(Math.abs(t.y0 - d.y), Math.abs(t.y1 - d.y)) < 0.4));
    const sill = H.EG + (land ? land.from : 0);
    if (sill < 0.05) continue;
    const n = Math.max(1, Math.round(sill / 0.18)), rise = sill / n, run = 0.27;
    const out = v ? (d.x < W / 2 ? -1 : 1) : (d.y < D / 2 ? -1 : 1), edge = v ? (out < 0 ? 0 : W) : (out < 0 ? 0 : D);
    for (let i = 0; i < n; i++) {
      const hgt = sill - rise * i, c = edge + out * (run * i + run / 2);
      g.add(v ? box(run, hgt, d.len + 0.4, M.stone(), c, hgt / 2, d.y) : box(d.len + 0.4, hgt, run, M.stone(), d.x, hgt / 2, c));
    }
  }
  // Gehweg-Bordstein
  const street = by("street")[0];
  if (street) g.add(box(street.x1 - street.x0, 0.12, 0.15, M.stone(), (street.x0 + street.x1) / 2, 0.06, street.y0));
}

// ---------- Außen-Objekte (Katalog) ----------
// Objekt = { id, kind, x, y, rot (Grad), s (Größe, 1 = normal), w? (Länge, Hecke), h? (Höhe an der Wand), v? (Variante),
//            color?, color2?, light? ("warm"|"weiss"), entity? (HA-Gerät: leuchtet, wenn es an ist) }
// Alles steht im eigenen Rahmen: Mitte auf dem Boden, Vorderseite zeigt nach +z (vom Haus weg, wenn rot = 0 an der Vorderwand).
const C_LEAF = [["#456b3d", "Grün"], ["#6b8f45", "Hellgrün"], ["#5a2a2a", "Blutrot"], ["#b5702a", "Herbst"]];
const C_CAR = [["#c9c6bb", "Kreide"], ["#e6e6e8", "Weiß"], ["#141518", "Schwarz"], ["#6b6e73", "Grau"], ["#9ea3a8", "Silber"], ["#1f3a63", "Blau"], ["#8a1f1f", "Rot"], ["#2f4a3a", "Grün"], ["#5b4636", "Braun"]];
const C_BIN = [["#1f2326", "Schwarz"], ["#e3c21a", "Gelb"], ["#1f4fa3", "Blau"], ["#6b4a2b", "Braun"], ["#2f6b3a", "Grün"], ["#8c4632", "Rot"], ["#8d9096", "Grau"]];
const C_METAL = [["#1d1e21", "Anthrazit"], ["#b9bcc0", "Edelstahl"], ["#e6e6e8", "Weiß"]];
export const ITEM_TYPES = {
  baum: { name: "Laubbaum", group: "Pflanzen", icon: "🌳", colors: C_LEAF },
  nadelbaum: { name: "Nadelbaum", group: "Pflanzen", icon: "🌲", colors: [["#2f4f2f", "Dunkelgrün"], ["#456b3d", "Grün"]] },
  strauch: { name: "Strauch", group: "Pflanzen", icon: "🌿", colors: C_LEAF },
  hecke: { name: "Hecke", group: "Pflanzen", icon: "🌱", colors: C_LEAF, len: true },
  auto: { name: "Auto", group: "Fahrzeuge", icon: "🚗", colors: C_CAR, variants: [["macan", "Sport-SUV (Porsche Macan GTS)"], ["suv", "SUV"], ["limousine", "Limousine"], ["kombi", "Kombi"], ["transporter", "Transporter"], ...AUTOS] },
  strasse: { name: "Straße", group: "Wege & Parken", icon: "🛣", colors: [["#3a3836", "Asphalt"], ["#55524e", "Asphalt hell"]], len: true, wide: true, w: 5.5, d: 14 },
  einfahrt: { name: "Einfahrt / Hofzufahrt", group: "Wege & Parken", icon: "↘️", colors: [["#8d8a84", "Pflaster grau"], ["#a8865e", "Pflaster sand"], ["#3a3836", "Asphalt"], ["#b9b2a5", "Kies"]], len: true, wide: true, w: 4, d: 10 },
  stellplatz: { name: "Stellplatz", group: "Wege & Parken", icon: "🅿️", colors: [["#f2f2f0", "Linien weiß"], ["#e3c21a", "Linien gelb"]], len: true, wide: true, w: 2.6, d: 5.2 },
  weg: { name: "Gehweg / Pfad", group: "Wege & Parken", icon: "🚶", colors: [["#8d8a84", "Platten"], ["#b9b2a5", "Kies"], ["#7a5a3c", "Holz"]], len: true, wide: true, w: 1.2, d: 6 },
  tonne: { name: "Mülltonne", group: "Garten", icon: "🗑", colors: C_BIN, colors2: C_BIN },
  gartentisch: { name: "Gartentisch + 4 Stühle", group: "Garten", icon: "🪑", colors: [["#3a2b20", "Holz dunkel"], ["#8a6a48", "Holz hell"], ["#e6e6e8", "Weiß"], ["#1d1e21", "Anthrazit"]] },
  trampolin: { name: "Trampolin", group: "Garten", icon: "⭕", colors: [["#23332b", "Grün"], ["#1d1e21", "Schwarz"], ["#1f3a63", "Blau"]] },
  poller: { name: "Wegeleuchte (Poller)", group: "Licht", icon: "🕯", colors: C_METAL, lamp: true },
  wandleuchte: { name: "Wandleuchte Up/Down", group: "Licht", icon: "💡", colors: C_METAL, lamp: true, wall: true, h: 1.9 },
  garagenleuchte: { name: "Garagen-/Außenleuchte", group: "Licht", icon: "🔦", colors: C_METAL, lamp: true, wall: true, h: 2.3 },
  steckdose: { name: "Außensteckdose", group: "Licht", icon: "🔌", colors: [["#d8d8d6", "Grau"], ["#1d1e21", "Anthrazit"]], wall: true, h: 0.4 },
  briefkasten: { name: "Briefkästen (6er)", group: "Haus", icon: "📬", colors: C_METAL, wall: true, h: 0.45 },
  klingel: { name: "Klingel", group: "Haus", icon: "🔔", colors: C_METAL, wall: true, h: 0.85 },
};
Object.assign(ITEM_TYPES, MEHR);
for (const [k, v] of Object.entries(VARIANTEN)) ITEM_TYPES[k].variants = v;
export const LIGHT_COLORS = { warm: 0xffb35c, weiss: 0xe9f1ff };
const matCache = {};
const colMat = (hex, extra = {}) => { const k = hex + JSON.stringify(extra); return matCache[k] || (matCache[k] = mat("item" + k, () => new THREE.MeshStandardMaterial({ color: new THREE.Color(hex), roughness: 0.7, ...extra }))); };
export function itemDefaults(kind) {
  const t = ITEM_TYPES[kind] || {};
  return { s: 1, rot: 0, ...(t.colors ? { color: t.colors[0][0] } : {}), ...(t.colors2 ? { color2: (t.colors2[1] || t.colors2[0])[0] } : {}), ...(t.len ? { w: t.w || 3 } : {}), ...(t.wide ? { d: t.d } : {}),
    ...(t.wall ? { h: t.h } : {}), ...(t.variants ? { v: t.variants[0][0] } : {}), ...(t.lamp ? { light: "warm" } : {}) };
}
// Mülltonnen: 2 schwarze (Rest), 2 grüne (Bio), 6 gelbe (Verpackung) – zwei Reihen à 5
export const BIN_SET = ["#1f2326", "#1f2326", "#2f6b3a", "#2f6b3a", "#e3c21a", "#e3c21a", "#e3c21a", "#e3c21a", "#e3c21a", "#e3c21a"];
export function defaultBins(p) {
  const n = BIN_SET.length / 2, step = Math.min(0.72, (p.y1 - p.y0 - 0.4) / n);
  return BIN_SET.map((c, i) => ({ x: i % 2 ? p.x1 - 0.5 : p.x0 + 0.6, y: p.y0 + 0.5 + Math.floor(i / 2) * step, o: { color: c, color2: c, rot: 90 } }));
}
// Vorschlag (so wie das Haus bisher aussah)
export function defaultItems(model) {
  const W = model.width, D = model.depth, out = [];
  const zones = (model.outdoor || []).filter((o) => o.shapes?.length);
  const box1 = (z) => bbox(z.shapes.flat()), one = (k) => { const z = zones.find((o) => o.kind === k); return z ? box1(z) : null; };
  const gz = zones.find((z) => z.id === "garten"), garden = gz ? box1(gz) : null;
  const path = one("path"), terrace = one("terrace"), parking = one("parking");
  const r2 = (v) => Math.round(v * 100) / 100;
  const add = (kind, x, y, o = {}) => out.push({ id: kind + "_" + (out.length + 1), kind, ...itemDefaults(kind), x: r2(x), y: r2(y), ...o });
  if (terrace) {
    const tz = (terrace.y0 + terrace.y1) / 2;
    add("gartentisch", (terrace.x0 + terrace.x1) / 2 - 1, tz);
    add("trampolin", terrace.x1 - 2, tz - 0.3);
  }
  if (garden) { add("baum", garden.x1 - 2.2, D + 2.2, { s: 0.9 }); add("baum", 3.8, D + 1.7, { s: 1.15, color: "#5a2a2a" }); }
  if (path) {
    const h1 = [0.6, path.x0 - 0.6], h2 = [path.x1 + 0.6, terrace ? terrace.x0 - 0.4 : W - 0.6];
    for (const [a, c] of [h1, h2]) if (c - a > 0.5) add("hecke", (a + c) / 2, D + 0.45, { w: r2(c - a) });
    for (let z = D + 0.9; z < path.y1 - 0.3; z += 1.3) for (const x of [path.x0 - 0.15, path.x1 + 0.15]) add("poller", x, z);
  }
  if (parking) {
    const gar = zones.filter((z) => z.kind === "garage").map(box1);
    const gx = gar.length ? Math.min(...gar.map((q) => q.x0)) : parking.x1;
    add("auto", Math.min(gx - 3.2, 15.2), parking.y0 + 3.4, { v: "transporter", color: "#e6e6e8" });
    add("auto", Math.min(gx - 6.2, 11.4), parking.y0 + 3.6, { v: "macan", color: "#c9c6bb" });
  }
  const bins = zones.find((z) => z.id === "muelltonnen");
  if (bins) {
    for (const t of defaultBins(box1(bins))) add("tonne", t.x, t.y, t.o);
  }
  const front = (model.floors.find((f) => f.id === "eg")?.doors || []).find((d) => d.dir === "h" && d.y > D - 0.3 && d.h);
  if (front) {
    const xe = front.x + front.len / 2, base = H.EG - 0.75;
    add("klingel", xe + 0.22, D, { h: r2(base + 1.35 - 0.21), color: "#b9bcc0" });
    add("briefkasten", xe + 0.82, D, { h: r2(base + 1.2 - 0.38), color: "#b9bcc0" });
  }
  return out;
}

export function buildItems(list, states = {}) {
  const g = new THREE.Group(); g.name = "items";
  for (const it of list || []) {
    const t = ITEM_TYPES[it.kind]; if (!t) continue;
    const o = new THREE.Group(); o.userData.item = it.id;
    buildItem(o, it, t, states);
    o.position.set(it.x, t.wall ? (it.h ?? t.h) : 0, it.y);
    o.rotation.y = THREE.MathUtils.degToRad(it.rot || 0);
    o.scale.setScalar(it.s || 1);
    g.add(o);
  }
  return g;
}
function buildItem(o, it, t, states) {
  const c = it.color || t.colors?.[0]?.[0] || "#777777", m = colMat(c), add = (x) => { o.add(x); return x; };
  const sphere = (r, mm, x, y, z, detail = 1) => { const s = new THREE.Mesh(new THREE.IcosahedronGeometry(r, detail), mm); s.position.set(x, y, z); s.castShadow = true; return add(s); };
  const lit = !it.entity || ["on", "open", "home"].includes(states[it.entity]);
  const lc = LIGHT_COLORS[it.light] || LIGHT_COLORS.warm;
  const glow = (w, h, d, x, y, z, size = 0.9, op = 0.45) => {
    const gm = lit ? colMat(it.light === "weiss" ? "#f2f6ff" : "#ffe2b0", { emissive: new THREE.Color(lc), emissiveIntensity: 2.2 }) : colMat("#3a3a3a");
    add(box(w, h, d, gm, x, y, z)).userData.glow = true;
    if (lit) { const s = glowSprite(size, lc, op); s.position.set(x, y, z); s.userData.glow = true; add(s); }
  };
  if (baue({ o, it, t, c, m, add, box, sphere, glow, colMat, mat, M, flat })) return o.traverse((x) => { if (x.isMesh) x.userData.itemPart = true; });
  switch (it.kind) {
    case "baum":
      add(box(0.18, 1.6, 0.18, M.trunk(), 0, 0.8, 0));
      for (const [dx, dy, dz, r] of [[0, 2.2, 0, 1.0], [0.5, 1.9, 0.3, 0.7], [-0.45, 2.0, -0.25, 0.75], [0.1, 2.7, -0.1, 0.6]]) sphere(r, colMat(c, { flatShading: true, roughness: 0.9 }), dx, dy, dz);
      break;
    case "nadelbaum": {
      add(box(0.16, 0.8, 0.16, M.trunk(), 0, 0.4, 0));
      for (const [y, r, h] of [[1.2, 1.0, 1.4], [2.0, 0.8, 1.2], [2.7, 0.55, 1.0]]) { const k = new THREE.Mesh(new THREE.ConeGeometry(r, h, 9), colMat(c, { flatShading: true })); k.position.y = y; k.castShadow = true; add(k); }
      break;
    }
    case "strauch": sphere(0.45, colMat(c, { flatShading: true, roughness: 0.9 }), 0, 0.38, 0, 0); sphere(0.3, colMat(c, { flatShading: true }), 0.25, 0.5, 0.1, 0); break;
    case "hecke": {
      const w = it.w || 3, n = Math.max(1, Math.round(w / 0.55)); let sd = 11;
      const rr = () => ((sd = (sd * 16807) % 2147483647) / 2147483647);
      for (let i = 0; i < n; i++) sphere(0.32 + rr() * 0.12, colMat(c, { flatShading: true, roughness: 0.9 }), -w / 2 + (i + 0.5) * w / n, 0.28, (rr() - 0.5) * 0.1, 0);
      break;
    }
    case "auto": {
      const v = it.v || "suv", van = v === "transporter";
      if (v === "macan") {             // flacher Sport-SUV mit abfallendem Dach, breite Spur, große Räder
        const len = 4.75, wid = 1.93, body = colMat(c, { roughness: 0.25, metalness: 0.55 }), dark = M.bin();
        add(box(wid, 0.62, len, body, 0, 0.58, 0));                                   // Unterbau
        add(box(wid * 0.98, 0.12, len * 0.98, dark, 0, 0.3, 0));                     // Schweller
        add(box(wid * 0.88, 0.42, len * 0.42, body, 0, 1.1, 0.25));                  // Kabine
        const roofF = box(wid * 0.86, 0.06, 0.95, M.carGlass(), 0, 1.06, -0.28); roofF.rotation.x = -0.5; add(roofF);   // Frontscheibe
        const roofR = box(wid * 0.84, 0.06, 1.15, M.carGlass(), 0, 1.05, 1.0); roofR.rotation.x = 0.42; add(roofR);     // abfallende Heckscheibe
        for (const sd of [-1, 1]) add(box(0.02, 0.3, len * 0.5, M.carGlass(), sd * wid * 0.441, 1.12, 0.3));
        for (const dx of [-wid / 2 + 0.06, wid / 2 - 0.06]) for (const dz of [-len * 0.33, len * 0.31]) {
          const wh = new THREE.Mesh(new THREE.CylinderGeometry(0.37, 0.37, 0.26, 22), dark); wh.rotation.z = Math.PI / 2; wh.position.set(dx, 0.37, dz); add(wh);
          const rim = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.24, 0.27, 14), colMat("#3a3c40", { metalness: 0.8, roughness: 0.3 })); rim.rotation.z = Math.PI / 2; rim.position.set(dx, 0.37, dz); add(rim);
        }
        add(box(wid * 0.8, 0.05, 0.04, colMat("#c2262e", { emissive: new THREE.Color("#7a0c10") }), 0, 0.78, len / 2 + 0.01));   // Leuchtband hinten
        for (const sd of [-1, 1]) glow(0.32, 0.07, 0.04, sd * wid * 0.33, 0.78, -len / 2 - 0.01, 0.5, 0.25);
        break;
      }
      const len = van ? 5.2 : v === "limousine" ? 4.7 : v === "kombi" ? 4.8 : 4.7, wid = van ? 2.0 : 1.9, h = van ? 2.2 : v === "suv" ? 1.65 : 1.45;
      const body = colMat(c, { roughness: 0.3, metalness: 0.5 });
      add(box(wid, h * 0.5, len, body, 0, 0.25 + h * 0.25, 0));
      const cabin = van ? 0.8 : v === "kombi" ? 0.62 : 0.5;
      add(box(wid * 0.92, h * 0.42, len * cabin, body, 0, 0.25 + h * 0.71, van ? 0.35 : v === "kombi" ? 0.35 : 0.15));
      add(box(wid * 0.94, h * 0.32, 0.06, M.carGlass(), 0, 0.25 + h * 0.66, (van ? 0.35 : v === "kombi" ? 0.35 : 0.15) - len * cabin / 2 - 0.01));
      for (const s of [-1, 1]) add(box(0.02, h * 0.28, len * cabin * 0.85, M.carGlass(), s * wid * 0.465, 0.25 + h * 0.72, van ? 0.35 : 0.2));
      for (const dx of [-wid / 2 + 0.05, wid / 2 - 0.05]) for (const dz of [-len * 0.32, len * 0.32]) {
        const wh = new THREE.Mesh(new THREE.CylinderGeometry(0.34, 0.34, 0.24, 18), M.bin()); wh.rotation.z = Math.PI / 2; wh.position.set(dx, 0.34, dz); add(wh);
      }
      for (const s of [-1, 1]) glow(0.3, 0.08, 0.04, s * wid * 0.32, 0.25 + h * 0.38, -len / 2 - 0.01, 0.5, 0.25);   // Scheinwerfer
      break;
    }
    case "strasse": case "einfahrt": case "weg": {          // flache Fläche: w = Breite (quer), d = Länge
      const w = it.w || t.w, d = it.d || t.d;
      add(box(w, 0.04, d, colMat(c, { roughness: 1 }), 0, 0.02 + (it.kind === "strasse" ? 0 : 0.005), 0));
      if (it.kind === "strasse") { for (let z = -d / 2 + 1; z < d / 2 - 0.5; z += 3) add(box(0.12, 0.005, 1.5, colMat("#f2f2f0", { roughness: 0.8 }), 0, 0.045, z + 0.75)); }
      break;
    }
    case "stellplatz": {                                    // nur Linien, damit der Boden darunter sichtbar bleibt
      const w = it.w || t.w, d = it.d || t.d, lm = colMat(c, { roughness: 0.8 });
      for (const sx of [-1, 1]) add(box(0.1, 0.012, d, lm, sx * (w / 2 - 0.05), 0.05, 0));
      add(box(w, 0.012, 0.1, lm, 0, 0.05, d / 2 - 0.05));
      const pick = box(w, 0.02, d, new THREE.MeshBasicMaterial({ transparent: true, opacity: 0, depthWrite: false }), 0, 0.04, 0); add(pick);   // zum Antippen
      break;
    }
    case "tonne":
      add(box(0.6, 1.0, 0.7, m, 0, 0.5, 0));
      add(box(0.64, 0.05, 0.74, colMat(it.color2 || "#1f2326"), 0, 1.02, 0));
      break;
    case "gartentisch": {
      add(box(1.6, 0.05, 0.9, m, 0, 0.74, 0));
      for (const [dx, dz] of [[-0.7, -0.35], [0.7, -0.35], [-0.7, 0.35], [0.7, 0.35]]) add(box(0.05, 0.72, 0.05, M.bollard(), dx, 0.36, dz));
      for (const dx of [-0.5, 0.5]) for (const dz of [-0.8, 0.8]) { add(box(0.45, 0.05, 0.45, m, dx, 0.45, dz)); add(box(0.45, 0.45, 0.05, m, dx, 0.7, dz + Math.sign(dz) * 0.2)); for (const ex of [-0.2, 0.2]) add(box(0.04, 0.45, 0.04, M.bollard(), dx + ex, 0.22, dz)); }
      break;
    }
    case "trampolin": {
      const tr = new THREE.Mesh(new THREE.TorusGeometry(1.4, 0.05, 8, 40), m); tr.rotation.x = Math.PI / 2; tr.position.y = 0.75; add(tr);
      const net = new THREE.Mesh(new THREE.CircleGeometry(1.35, 40), M.bin()); net.rotation.x = -Math.PI / 2; net.position.y = 0.6; add(net);
      for (let i = 0; i < 6; i++) { const a = i / 6 * Math.PI * 2; add(box(0.05, 0.75, 0.05, m, Math.cos(a) * 1.4, 0.37, Math.sin(a) * 1.4)); }
      break;
    }
    case "poller":
      add(box(0.1, 0.5, 0.1, m, 0, 0.25, 0));
      glow(0.11, 0.06, 0.11, 0, 0.47, 0, 0.9, 0.45);
      break;
    case "wandleuchte":
      add(box(0.09, 0.3, 0.09, m, 0, 0, 0.06));
      glow(0.07, 0.02, 0.07, 0, 0.16, 0.06, 0.5, 0.35); glow(0.07, 0.02, 0.07, 0, -0.16, 0.06, 0.5, 0.35);
      if (lit) for (const s of [1, -1]) {      // Lichtkegel an der Wand nach oben und unten
        const cone = new THREE.Mesh(new THREE.ConeGeometry(0.28, 1.1, 18, 1, true), new THREE.MeshBasicMaterial({ color: lc, transparent: true, opacity: 0.12, depthWrite: false, side: THREE.DoubleSide }));
        cone.rotation.x = s > 0 ? Math.PI : 0; cone.position.set(0, s * 0.7, 0.07); cone.userData.glow = true; add(cone);
      }
      break;
    case "garagenleuchte":
      add(box(0.25, 0.12, 0.14, m, 0, 0, 0.07));
      glow(0.2, 0.03, 0.1, 0, -0.07, 0.08, 1.0, 0.5);
      break;
    case "steckdose":
      add(box(0.12, 0.12, 0.04, m, 0, 0, 0.02));
      add(box(0.08, 0.08, 0.02, colMat("#9a9a98"), 0, 0, 0.045));
      break;
    case "briefkasten": {
      const steel = colMat(c, { roughness: 0.35, metalness: 0.8 });
      add(box(0.74, 0.76, 0.02, M.door(), 0, 0.38, 0.005));
      for (let r = 0; r < 3; r++) for (let k = 0; k < 2; k++) {
        add(box(0.33, 0.22, 0.02, steel, -0.18 + k * 0.36, 0.63 - r * 0.245, 0.015));
        add(box(0.2, 0.025, 0.01, M.door(), -0.18 + k * 0.36, 0.69 - r * 0.245, 0.03));
      }
      break;
    }
    case "klingel": {
      add(box(0.16, 0.42, 0.03, colMat(c, { roughness: 0.35, metalness: 0.8 }), 0, 0.21, 0.01));
      for (let i = 0; i < 6; i++) add(box(0.1, 0.035, 0.01, M.door(), 0, 0.36 - i * 0.055, 0.03));
      break;
    }
  }
  o.traverse((x) => { if (x.isMesh) x.userData.itemPart = true; });
}

// ---------- Obere Hülle: Obergeschosse + Dach (wird beim Öffnen weggehoben) ----------
// model.building = { upper: Zahl der Obergeschosse (0–4), roof: "sattel"|"flach", roofColor, pitch (Grad) }
// model.roofItems = [{ id, kind: "pv"|"gaube"|"kamin", side: "front"|"back", x (Mitte entlang der Hauslänge), w (Breite), rows?, u? }]
export const ROOF_COLORS = [["#2a2c31", "Schwarz"], ["#3e4248", "Anthrazit"], ["#8c3a2a", "Rot"], ["#6b3d2a", "Braun"], ["#5b6066", "Grau"], ["#2f4a3a", "Grün"]];
export const ROOF_ITEMS = { pv: { name: "Photovoltaik", icon: "☀️" }, gaube: { name: "Gaube", icon: "🏠" }, dachfenster: { name: "Dachfenster", icon: "🪟" }, kamin: { name: "Kamin", icon: "🧱" }, sat: { name: "Satellitenschüssel", icon: "📡" } };
export const SHUTTER_COLORS = [["#6c6960", "Quarzgrau"], ["#383e42", "Anthrazit"], ["#a5a8a6", "Silber"], ["#f1f0ea", "Weiß"], ["#5a3a29", "Braun"], ["#222426", "Schwarz"]];
// Echte Obergeschosse aus dem Hausmodell (mit eigenen Räumen); ein ausgebautes Dachgeschoss (attic) zählt nicht dazu
export const echteOG = (model) => Math.max(0, ...(model.floors || []).filter((f) => !f.attic && f.level > 0).map((f) => f.level));
export function buildingOf(model) { const b = { upper: 1, roof: "sattel", roofColor: "#2a2c31", pitch: 43, shutterColor: "#6c6960", ...(model.building || {}) }; b.upper = Math.max(b.upper, echteOG(model)); return b; }
export const GLASS_COLORS = [["", "Klar"], ["#5b6168", "Grau"], ["#6b4a2c", "Bronze"], ["#2f5f86", "Blau"], ["#3a6e58", "Grün"], ["#eef1f2", "Milchglas"]];
export const FRAME_COLORS = [["#f1f1f0", "Weiß"], ["#cdc2a6", "Creme"], ["#a5a8a6", "Silber"], ["#383e42", "Anthrazit"], ["#222426", "Schwarz"], ["#a87b4f", "Holz hell"], ["#6e4326", "Holz dunkel"], ["#35513f", "Grün"]];
export function setLook(model) { const B = buildingOf(model); LOOK.frame = B.frameColor || ""; LOOK.glas = B.glassColor || ""; LOOK.door = B.doorColor || ""; LOOK.wall = wandMat(B.wall); LOOK.oben = B.wallUp ? wandMat(B.wallUp) || M.brick() : LOOK.wall; hoehen(B.base ?? 0.9); return B; }
export const DOOR_COLORS = [["#1c1d21", "Anthrazit"], ["#e8e6e0", "Weiß"], ["#6e4326", "Holz dunkel"], ["#a87b4f", "Holz hell"], ["#7a1f1f", "Rot"], ["#1f3a63", "Blau"], ["#35513f", "Grün"]];
export function defaultRoofItems(model) {
  const W = model.width, r = (v) => Math.round(v * 100) / 100;
  return [
    { id: "gaube_1", kind: "gaube", side: "front", x: r(W * 0.445), w: r(W * 0.15) },
    { id: "gaube_2", kind: "gaube", side: "front", x: r(W * 0.665), w: r(W * 0.13) },
    { id: "gaube_3", kind: "gaube", side: "back", x: r(W * 0.74), w: r(W * 0.24) },
    { id: "pv_1", kind: "pv", side: "front", x: r((0.4 + W * 0.36) / 2), w: r(W * 0.36 - 0.4), rows: 3 },
    { id: "pv_2", kind: "pv", side: "front", x: r((W * 0.74 + W - 0.4) / 2), w: r(W * 0.26 - 0.4), rows: 3 },
    { id: "kamin_1", kind: "kamin", side: "back", x: r(W * 0.42), w: 0.6, u: 0.8 },
  ];
}
const roofMats = {};
function roofMat(hex) {
  if (roofMats[hex]) return roofMats[hex];
  const c = new THREE.Color(hex), t = canvasTex("roof" + hex, 256, (g, n) => {
    const sh = (k) => `rgb(${Math.min(255, c.r * 255 * k) | 0},${Math.min(255, c.g * 255 * k) | 0},${Math.min(255, c.b * 255 * k) | 0})`;
    g.fillStyle = sh(0.85); g.fillRect(0, 0, n, n);
    const rows = 8, rh = n / rows;
    for (let r = 0; r < rows; r++) {
      g.fillStyle = sh(1.08); g.fillRect(0, r * rh, n, rh * 0.55);
      g.fillStyle = sh(0.55); g.fillRect(0, r * rh + rh - 3, n, 3);
      for (let x = (r % 2) * 16; x < n; x += 32) { g.fillStyle = sh(0.65); g.fillRect(x, r * rh, 2, rh); }
    }
  });
  return (roofMats[hex] = mat("roofMat" + hex, () => new THREE.MeshStandardMaterial({ map: t, roughness: 0.8, metalness: 0.1 })));
}
export function roofGeom(model) {     // Maße des Dachs für Bauteile und das Antippen
  const B = buildingOf(model), D = model.depth;
  const top = B.upper === 0 ? H.OG : H.OG + (B.upper - 1) * (H.WALL + H.SLAB) + 2.55;   // Traufe
  const ov = 0.45, half = D / 2 + ov, rise = Math.tan(THREE.MathUtils.degToRad(Math.max(15, Math.min(60, B.pitch)))) * D / 2;
  return { B, top, ov, half, rise, len: Math.hypot(half, rise), ang: Math.atan2(rise, half) };
}
export function buildUpper(model, eg) {
  const g = new THREE.Group(); g.name = "upper";
  const W = model.width, D = model.depth, R = roofGeom(model), B = R.B, top = R.top;
  if (B.roof === "ohne") return g;                        // Wohnung: oben offen
  // Decke über dem obersten echten Geschoss; liegt das Dach gleich darauf, schließt ein Streifen Fassade die Lücke zur Traufe
  const n = echteOG(model), deck = H.EG + n * (H.WALL + H.SLAB) + H.WALL;
  if (n > 0 && B.upper === n) { const s = box(W, top - deck, D, M.wall(true), W / 2, (top + deck) / 2, D / 2); s.userData.facade = true; g.add(s); }
  else g.add(box(W, H.SLAB, D, LOOK.oben ? M.wall(true) : M.socket(), W / 2, deck + H.SLAB / 2, D / 2));
  // Obergeschosse mit Fenstern (wie im EG, Haustür → Treppenhausfenster)
  for (let k = n; k < B.upper; k++) {
    const base = H.OG + k * (H.WALL + H.SLAB), y1 = k === B.upper - 1 ? top : base + H.WALL + H.SLAB;
    for (const side of ["back", "front", "left", "right"]) {
      let ops = B.neighbors?.[side] ? [] : openingsFor(eg, side, W, D).map((o) => o.kind === "door"
        ? { a: o.a + 0.3, b: o.b + 0.6, bottom: -1.6, top: 1.9, kind: "win" }
        : { ...o, lit: false });
      ops = ops.map((o) => ({ ...o, bottom: base + Math.max(0.1, o.bottom), top: base + o.top }));
      facade(g, { W, D, side, y0: base, y1, openings: ops, oben: true });
    }
  }
  const items = Array.isArray(model.roofItems) ? model.roofItems : defaultRoofItems(model);
  const tag = (m, id) => { m.userData.roofItem = id; return m; };
  const deckung = dachMat(B.roofMat, B.roofColor, B.roofPhoto, B.roofSize);
  if (B.roof === "flach") {
    if (deckung && FLACH_DECKUNG.includes(B.roofMat)) g.add(box(W - 0.05, 0.08, D - 0.05, deckung, W / 2, top + 0.27, D / 2, { scale: 1.2 }));
    g.add(box(W + 0.2, 0.25, D + 0.2, M.zinc(), W / 2, top + 0.12, D / 2));
    for (const [x, z, w, d] of [[W / 2, -0.05, W + 0.3, 0.12], [W / 2, D + 0.05, W + 0.3, 0.12], [-0.05, D / 2, 0.12, D + 0.3], [W + 0.05, D / 2, 0.12, D + 0.3]]) g.add(box(w, 0.5, d, M.zinc(), x, top + 0.4, z));
    for (const it of items) {
      if (it.kind === "pv") {
        const rows = it.rows || 2, zc = it.side === "front" ? D * 0.72 : D * 0.28;
        for (let r = 0; r < rows; r++) for (let x = it.x - it.w / 2; x < it.x + it.w / 2 - 0.95; x += 1.05) {
          const p = tag(box(1.0, 0.04, 1.65, M.solar(), x + 0.5, top + 0.55, zc + (r - (rows - 1) / 2) * 2.1, { shadow: false }), it.id);
          p.rotation.x = it.side === "front" ? -0.3 : 0.3; g.add(p);
        }
      } else if (it.kind === "kamin") g.add(tag(box(0.6, 1.4, 0.6, M.zinc(), it.x, top + 0.95, it.side === "front" ? D * 0.65 : D * 0.35), it.id));
    }
    return g;
  }
  const rm = deckung || roofMat(B.roofColor || "#2a2c31");
  if (B.roof !== "sattel" || B.first === "quer") {        // alle anderen Dachformen; „quer“ = First läuft über die kurze Seite
    const quer = B.first === "quer", L = quer ? D : W, Q = quer ? W : D;
    const dach = baueDach({ L, Q, top, form: B.roof, pitch: B.pitch, mat: rm, wand: M.wall(true), glas: M.glass(), dreh: B.dreh === true });
    if (quer) { dach.group.rotation.y = Math.PI / 2; dach.group.position.z = L; }
    dachTeile(dach.group, items, { Q, top, punkt: dach.punkt, lang: dach.lang, L, gaube: MIT_GAUBE.includes(B.roof) });
    g.add(dach.group); return g;
  }
  // Satteldach, First entlang der Hauslänge
  const ovx = 0.35;
  for (const s of [-1, 1]) {
    const p = box(W + ovx * 2, 0.2, R.len, rm, W / 2, top + R.rise / 2, D / 2 + s * R.half / 2, { scale: 1.2 });
    p.rotation.x = s * R.ang; p.userData.roof = s > 0 ? "front" : "back";
    g.add(p);
  }
  // Giebeldreiecke (Klinker) mit zwei kleinen Fenstern
  const tri = new THREE.Shape([new THREE.Vector2(0, 0), new THREE.Vector2(D, 0), new THREE.Vector2(D / 2, R.rise - 0.15)]);
  for (const x of [0.12, W - 0.12]) {
    const geo = new THREE.ExtrudeGeometry(tri, { depth: 0.24, bevelEnabled: false });
    geo.rotateY(-Math.PI / 2); geo.translate(x + 0.12, top, 0);
    const m = new THREE.Mesh(geo, M.wall(true)); m.castShadow = true; m.userData.facade = true; g.add(m);
    if (R.rise > 2) for (const dz of [D / 2 - 1.2, D / 2 + 0.6]) g.add(box(0.06, 0.95, 0.6, M.glass(), x < 1 ? -0.01 : W + 0.01, top + 1.2, dz + 0.3));
  }
  // Punkt auf der Dachfläche: e = Abstand von der Traufe (schräg gemessen)
  const punkt = (side, a, e) => { const front = side !== "back", k = e / R.len; return { a, y: top + k * R.rise + 0.13, b: front ? D + R.ov - k * R.half : -R.ov + k * R.half, ang: front ? R.ang : -R.ang }; };
  dachTeile(g, items, { Q: D, top, punkt, L: W, gaube: true, lang: () => R.len });
  return g;
}
// Gauben, Photovoltaik, Dachfenster, Kamin … auf ein Dach setzen. d = { Q (Tiefe), L (Länge), top, punkt(side, a, e), lang(side) = Meter von der Traufe bis zum First, gaube }
function dachTeile(g, items, d) {
  const tag = (m, id) => { m.userData.roofItem = id; g.add(m); return m; };
  for (const it of items) {
    const front = it.side !== "back", side = front ? "front" : "back", x = Math.min(d.L, it.x), x0 = x - it.w / 2, x1 = x + it.w / 2;
    if (it.kind === "gaube") {
      if (!d.gaube) continue;
      const zF = front ? d.Q - 0.35 : 0.35, dz = front ? -1.2 : 1.2, gg = new THREE.Group(); gg.userData.roofItem = it.id;
      gg.add(box(it.w, 1.55, 2.4, M.zinc(), x, d.top + 0.78, zF + dz));
      gg.add(box(it.w + 0.2, 0.12, 2.6, M.zinc(), x, d.top + 1.6, zF + dz));
      const n = Math.max(1, Math.round(it.w / 1.3));
      for (let i = 0; i < n; i++) gg.add(box(0.75, 0.7, 0.05, M.glass(), x0 + it.w * (i + 0.5) / n, d.top + 1.08, zF + (front ? 0.02 : -0.02)));
      gg.traverse((o) => { o.userData.roofItem = it.id; });
      g.add(gg);
    } else if (it.kind === "pv") {
      for (let r = 0; r < (it.rows || 3); r++) for (let u = x0; u < x1 - 0.95; u += 1.05) {
        const q = d.punkt(side, u, 0.9 + r * 1.75);
        tag(box(1.0, 0.04, 1.65, M.solar(), u + 0.5, q.y, q.b, { shadow: false }), it.id).rotation.x = q.ang;
      }
    } else {
      const q = d.punkt(side, x, (it.kind === "dachfenster" ? 0.12 + (it.u ?? 0.5) * 0.68 : it.u ?? 0.8) * d.lang(side));
      if (it.kind === "kamin") tag(box(it.w || 0.6, 1.6, it.w || 0.6, M.zinc(), x, q.y + 0.5, q.b), it.id);
      else if (it.kind === "dachfenster") { const n = Math.max(1, Math.round(it.w / 1.1)); for (let i = 0; i < n; i++) { const u = x + (i - (n - 1) / 2) * 1.05; tag(box(0.92, 0.09, 1.3, M.zinc(), u, q.y + 0.02, q.b), it.id).rotation.x = q.ang; const p = tag(box(0.76, 0.04, 1.12, M.glass(), u, q.y + 0.02, q.b, { shadow: false }), it.id); p.rotation.x = q.ang; p.translateY(0.05); } }
      else if (it.kind === "sat") { tag(box(0.05, 1.3, 0.05, M.bollard(), x, q.y + 0.55, q.b), it.id); const s = tag(new THREE.Mesh(new THREE.SphereGeometry(0.55, 24, 10, 0, Math.PI * 2, 0, 0.85), mat("satspiegel", () => new THREE.MeshStandardMaterial({ color: 0xc9cbcc, roughness: 0.6, side: THREE.DoubleSide }))), it.id); s.rotation.x = front ? -Math.PI / 2 - 0.35 : Math.PI / 2 + 0.35; s.position.set(x, q.y + 1.05, q.b + (front ? -0.25 : 0.25)); s.castShadow = true; }
    }
  }
}
// Nachbarhäuser (Reihen- und Doppelhaus): neutraler Block an der gemeinsamen Wand, wie abgeschnitten
export function buildNachbarn(model) {
  const g = new THREE.Group(), B = buildingOf(model), D = model.depth, w = 3.4, alt = { ...LOOK }; g.name = "nachbarn";
  if (!B.neighbors?.left && !B.neighbors?.right) return g;
  LOOK.wall = LOOK.oben = wandMat({ mat: "putz", color: "#8b8a87" }); LOOK.frame = "#a5a4a0"; LOOK.door = "#3a3b3e";
  try {
    for (const side of ["left", "right"]) if (B.neighbors[side]) {
      const eg = { level: 0, doors: [], windows: [{ x: w / 2, y: 0, len: 1.6, dir: "h", sill: 0.9, h: 1.3 }, { x: w / 2, y: D, len: 1.4, dir: "h", sill: 0.9, h: 1.3 }] };
      const m = { width: w, depth: D, floors: [eg], roofItems: [], building: { ...B, first: "", roof: ["flach", "pult"].includes(B.roof) ? B.roof : "sattel", roofMat: "", roofColor: "#4b4e53", neighbors: { left: true, right: true } } }, n = buildUpper(m, eg);
      for (const s of ["back", "front"]) facade(n, { W: w, D, side: s, y0: H.EG, y1: H.EG + H.WALL, openings: openingsFor(eg, s, w, D).map((o) => ({ ...o, bottom: o.bottom + H.EG, top: o.top + H.EG })) });
      n.add(box(w, H.EG, D, M.socket(), w / 2, H.EG / 2, D / 2)); n.add(box(w - 0.5, H.WALL, D - 0.5, M.rented(), w / 2, H.EG + H.WALL / 2, D / 2));
      n.position.set(side === "left" ? -w - 0.02 : model.width + 0.02, -0.05, 0); n.traverse((o) => { o.userData = {}; }); g.add(n);
    }
  } finally { Object.assign(LOOK, alt); }
  return g;
}

// ---------- Zäune und Geländer (eigene Objekte im Hausmodell, im Außen-Modus bearbeitbar) ----------
// Zaun = { id, type: "bars" (Stabgitter) | "privacy" (Sichtschutz) | "rail" (Geländer), pts: [[x,y], …], gates: [{ at, w, kind }] }
// at = Mitte der Tür in Metern ab dem ersten Punkt (entlang der Linie), kind: "door" (Gartentür) | "gate" (zweiflügeliges Tor)
export const FENCE_TYPES = {
  bars: { name: "Stabgitter", h: 1.2, post: 2.0 },
  privacy: { name: "Sichtschutz", h: 1.8, post: 1.8 },
  rail: { name: "Geländer", h: 1.0, post: 1.2 },
};
// Vorschlag (so wie das Haus bisher gezeichnet war) – gilt, bis Niko selbst etwas ändert
export function defaultFences(model) {
  const D = model.depth, out = [];
  const zones = (model.outdoor || []).filter((o) => o.shapes?.length);
  const b = siteBounds(model), r2 = (v) => Math.round(v * 100) / 100;
  const box1 = (z) => bbox(z.shapes.flat());
  const one = (k) => { const z = zones.find((o) => o.kind === k); return z ? box1(z) : null; };
  const gz = zones.find((z) => z.id === "garten"), garden = gz ? box1(gz) : null;
  const path = one("path"), terrace = one("terrace"), st = one("stairs");
  const add = (id, type, pts, gates = []) => out.push({ id, type, pts: pts.map(([x, y]) => [r2(x), r2(y)]), gates });
  const xL = b.x0 + 0.1;
  if (garden) {
    if (path) { add("garten_links", "bars", [[xL, 0], [xL, garden.y1], [path.x0, garden.y1]]); add("garten_rechts", "bars", [[path.x1, garden.y1], [garden.x1, garden.y1]]); }
    else add("garten_links", "bars", [[xL, 0], [xL, garden.y1], [garden.x1, garden.y1]]);
  }
  if (terrace) {   // Seitenzaun läuft bis an die Rückwand der Garagen (Spalt mit Tür liegt davor)
    const gb = zones.filter((z) => z.kind === "garage").map(box1).filter((q) => Math.abs(q.x1 - terrace.x1) < 0.3);
    const zEnd = gb.length ? Math.max(...gb.map((q) => q.y1)) : 0;
    add("terrasse", "privacy", [[terrace.x0, terrace.y1], [terrace.x1, terrace.y1], [terrace.x1, zEnd]]);
  }
  if (path) {      // links und rechts am Weg zur Haustür, rechts mit Gartentür
    add("weg_links", "bars", [[path.x0 - 0.4, D + 1.0], [path.x0 - 0.4, path.y1]]);
    add("weg_rechts", "bars", [[path.x1 + 0.4, D + 1.0], [path.x1 + 0.4, path.y1]], [{ at: 0.8, w: 1.0, kind: "door" }]);
  }
  const bins = zones.find((z) => z.id === "muelltonnen");
  if (bins) { const p = box1(bins); add("muelltonnen", "bars", [[xL, p.y1], [p.x1 - 0.05, p.y1]]); }
  if (st && st.y1 <= 0.01) add("kellertreppe", "rail", [[st.x0 - 0.12, st.y0 - 0.12], [st.x1 + 0.12, st.y0 - 0.12], [st.x1 + 0.12, 0]]);
  return out;
}
// Länge bis zu jedem Punkt
export function fenceLengths(pts) {
  const acc = [0];
  for (let i = 1; i < pts.length; i++) acc.push(acc[i - 1] + Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1]));
  return acc;
}
// Punkt + Richtung an Position t (Meter ab Anfang)
export function fenceAt(pts, t) {
  const acc = fenceLengths(pts);
  let i = 1; while (i < pts.length - 1 && acc[i] < t) i++;
  const [ax, ay] = pts[i - 1], [bx, by] = pts[i], l = acc[i] - acc[i - 1] || 1, k = Math.max(0, Math.min(1, (t - acc[i - 1]) / l));
  return { x: ax + (bx - ax) * k, y: ay + (by - ay) * k, dx: (bx - ax) / l, dy: (by - ay) / l, seg: i - 1 };
}

const meshTex = () => canvasTex("fenceMesh", 64, (g, n) => {      // Stabgitter: Bild = 20 × 20 cm
  g.clearRect(0, 0, n, n); g.fillStyle = "#fff";
  for (let i = 0; i < 4; i++) g.fillRect(i * n / 4, 0, 3, n);           // senkrechte Stäbe alle 5 cm
  g.fillRect(0, 0, n, 3); g.fillRect(0, 6, n, 3);                       // Doppelstab waagerecht
});
const slatTex = () => canvasTex("fenceSlat", 128, (g, n) => {     // Sichtschutz: waagerechte Lamellen, Bild = 1 × 1 m
  g.fillStyle = "#1b2420"; g.fillRect(0, 0, n, n);
  for (let j = 0; j < 7; j++) { const v = 34 + rnd() * 8; g.fillStyle = `rgb(${v | 0},${v + 8 | 0},${v + 3 | 0})`; g.fillRect(0, j * n / 7 + 2, n, n / 7 - 3); }
});
const FM = {
  mesh: () => mat("fenceMeshMat", () => new THREE.MeshStandardMaterial({ map: meshTex(), color: 0x23332b, roughness: 0.6, metalness: 0.3, alphaTest: 0.5, side: THREE.DoubleSide })),
  slat: () => mat("fenceSlatMat", () => new THREE.MeshStandardMaterial({ map: slatTex(), roughness: 0.75 })),
};
// senkrechte Fläche entlang einer Strecke (Muster in Metern, beidseitig sichtbar)
function panel(len, h, material, scale) {
  const geo = new THREE.PlaneGeometry(len, h), uv = geo.attributes.uv;
  for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) * len / scale, uv.getY(i) * h / scale);
  const m = new THREE.Mesh(geo, material); m.castShadow = true; m.receiveShadow = true;
  return m;
}

export function buildFences(list) {
  const g = new THREE.Group(); g.name = "fences";
  for (const f of list || []) {
    if (!f?.pts || f.pts.length < 2) continue;
    const T = FENCE_TYPES[f.type] || FENCE_TYPES.bars, acc = fenceLengths(f.pts), total = acc[acc.length - 1];
    const gates = (f.gates || []).map((q, gi) => ({ ...q, gi, a: Math.max(0, q.at - q.w / 2), b: Math.min(total, q.at + q.w / 2) })).sort((p, q) => p.a - q.a);
    for (let s = 0; s < f.pts.length - 1; s++) {
      const [ax, ay] = f.pts[s], [bx, by] = f.pts[s + 1], l = acc[s + 1] - acc[s];
      if (l < 0.01) continue;
      const dx = (bx - ax) / l, dy = (by - ay) / l, rot = -Math.atan2(dy, dx);
      // Stücke dieser Strecke ohne Türen
      let parts = [[acc[s], acc[s + 1]]];
      for (const q of gates) parts = parts.flatMap(([u, v]) => (q.b <= u || q.a >= v) ? [[u, v]] : [[u, q.a], [q.b, v]].filter(([p, r]) => r - p > 0.02));
      for (const [u, v] of parts) {
        const pl = v - u, cx = ax + dx * ((u + v) / 2 - acc[s]), cz = ay + dy * ((u + v) / 2 - acc[s]);
        const tag = (m) => { m.userData.fence = { id: f.id, seg: s }; g.add(m); return m; };
        const n = Math.max(1, Math.ceil(pl / T.post - 0.01));
        for (let i = 0; i <= n; i++) {                                       // Pfosten
          const t = u + pl * i / n - acc[s], px = ax + dx * t, pz = ay + dy * t;
          if (f.type === "rail") tag(box(0.04, T.h, 0.04, M.fence(), px, T.h / 2, pz));
          else tag(box(f.type === "privacy" ? 0.09 : 0.06, T.h + 0.05, f.type === "privacy" ? 0.09 : 0.06, f.type === "privacy" ? M.zinc() : M.fence(), px, (T.h + 0.05) / 2, pz));
        }
        if (f.type === "rail") {
          for (const hh of [T.h, 0.55]) { const r = tag(box(pl, 0.04, 0.05, M.fence(), cx, hh, cz)); r.rotation.y = rot; }
        } else if (f.type === "privacy") {
          const p = tag(panel(pl, T.h - 0.05, FM.slat(), 1)); p.position.set(cx, 0.05 + (T.h - 0.05) / 2, cz); p.rotation.y = rot;
          p.material.side = THREE.DoubleSide;
        } else {
          const p = tag(panel(pl, T.h - 0.1, FM.mesh(), 0.2)); p.position.set(cx, 0.08 + (T.h - 0.1) / 2, cz); p.rotation.y = rot;
        }
      }
    }
    // Türen und Tore
    for (const q of gates) {
      const w = q.b - q.a; if (w < 0.3) continue;
      const mid = fenceAt(f.pts, (q.a + q.b) / 2), rot = -Math.atan2(mid.dy, mid.dx), hh = f.type === "privacy" ? T.h : Math.max(1.25, T.h + 0.1);
      const gg = new THREE.Group(); gg.position.set(mid.x, 0, mid.y); gg.rotation.y = rot; gg.userData.gate = { id: f.id, gi: q.gi };
      const tag = (m) => { m.userData.gate = { id: f.id, gi: q.gi }; gg.add(m); return m; };
      for (const u of [-w / 2, w / 2]) tag(box(0.09, hh + 0.1, 0.09, f.type === "privacy" ? M.zinc() : M.fence(), u, (hh + 0.1) / 2, 0));   // Torpfosten
      const wings = q.kind === "gate" ? [[-w / 2 + 0.06, 0], [0, w / 2 - 0.06]] : [[-w / 2 + 0.06, w / 2 - 0.06]];
      for (const [u0, u1] of wings) {
        const ww = u1 - u0 - 0.02, uc = (u0 + u1) / 2;
        if (f.type === "privacy") { const p = tag(panel(ww, hh - 0.12, FM.slat(), 1)); p.position.set(uc, 0.06 + (hh - 0.12) / 2, 0); }
        else {
          for (const y of [0.12, hh - 0.18]) tag(box(ww, 0.05, 0.04, M.fence(), uc, y, 0));
          for (const u of [u0 + 0.03, u1 - 0.03]) tag(box(0.04, hh - 0.25, 0.04, M.fence(), u, 0.12 + (hh - 0.3) / 2, 0));
          const p = tag(panel(ww - 0.06, hh - 0.35, FM.mesh(), 0.2)); p.position.set(uc, 0.15 + (hh - 0.35) / 2, 0);
        }
      }
      tag(box(0.14, 0.04, 0.05, M.zinc(), q.kind === "gate" ? -0.08 : w / 2 - 0.17, 0.95, 0.05));            // Klinke
      g.add(gg);
    }
  }
  return g;
}
