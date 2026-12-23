// Home Control – © 2026 Niko.T (github.com/niko-apps) · MIT-Lizenz
// Home Control – einfache Möbel für den 3D-Hausplan, je nach Raumart (aus Name und HA-Bereich erkannt).
// Alles aus Grundkörpern gebaut (keine Modelldateien), Maße in Metern. Möbel stehen an der langen Wand des Raums.
import * as THREE from "./vendor/three-0.187/three.module.js";

const M = {};   // Materialien einmal anlegen und teilen
function mat(name, color, extra = {}) {
  if (!M[name]) { M[name] = new THREE.MeshStandardMaterial({ color, roughness: 0.7, ...extra }); M[name].userData.keep = true; M[name].userData.part = name; }
  return M[name];
}
const wood = () => mat("wood", 0x7a5536, { roughness: 0.65 });
const darkWood = () => mat("darkWood", 0x4a3424);
const white = () => mat("white", 0xe9e6df, { roughness: 0.5 });
const fabric = () => mat("fabric", 0x5d6a80, { roughness: 0.95 });
const fabric2 = () => mat("fabric2", 0x8a5a44, { roughness: 0.95 });
const linen = () => mat("linen", 0xd9d3c7, { roughness: 0.9 });
const black = () => mat("black", 0x141416, { roughness: 0.35, metalness: 0.2 });
const metal = () => mat("metal", 0x9aa0a8, { roughness: 0.35, metalness: 0.6 });
const green = () => mat("green", 0x3f7a45, { roughness: 0.9 });
const rugMat = () => mat("rug", 0x6b4f3f, { roughness: 1 });
const screen = () => mat("screen", 0x1d3b6e, { emissive: 0x16305c, emissiveIntensity: 0.6, roughness: 0.3 });

// Raumart aus Name + HA-Bereichen
export function roomType(r) {
  if (r.kind === "stairs") return "stairs";
  if (r.kind !== "room") return "none";
  if (r.type) return r.type;                       // fest gewählte Raumart (gilt in jeder Sprache)
  const t = `${r.name} ${(r.haAreas || []).join(" ")}`.toLowerCase();
  const rules = [
    ["laundry", /wasch|hauswirtschaft/], ["bath", /bad|wc|dusch|toilette/], ["kitchen", /küche|kueche|kuche|kitchen/],
    ["bedroom", /schlaf|eltern/], ["living", /wohn|living|salon/], ["office", /büro|buero|buro|arbeit|office/],
    ["wardrobe", /umkleide|ankleide|garderobe/], ["hall", /flur|diele|gang|eingang/], ["hobby", /hobby|werk|bastel/],
    ["storage", /lager|keller|abstell|vorrat/], ["kidroom", /kind|zimmer/],
  ];
  for (const [type, re] of rules) if (re.test(t)) return type;
  return "none";
}

// Größtes achsenparalleles Rechteck innerhalb einer Fläche (für L-Formen); Ecken liegen auf den Eckpunkt-Koordinaten.
export function largestRect(shape, inside) {
  const xs = [...new Set(shape.map((p) => p[0]))].sort((a, b) => a - b);
  const ys = [...new Set(shape.map((p) => p[1]))].sort((a, b) => a - b);
  let best = null;
  for (let i = 0; i < xs.length; i++) for (let j = i + 1; j < xs.length; j++)
    for (let k = 0; k < ys.length; k++) for (let l = k + 1; l < ys.length; l++) {
      let ok = true;
      for (let a = i; a < j && ok; a++) for (let b = k; b < l && ok; b++) ok = inside([(xs[a] + xs[a + 1]) / 2, (ys[b] + ys[b + 1]) / 2], shape);
      const area = (xs[j] - xs[i]) * (ys[l] - ys[k]);
      if (ok && (!best || area > best.area)) best = { x0: xs[i], x1: xs[j], z0: ys[k], z1: ys[l], area };
    }
  return best;
}

// Möbel in ein Rechteck stellen. Lokale Achsen: u entlang der langen Seite (0…L), v quer (0…S), v=0 ist die „Rückwand“.
// moved = von Hand verschobene Möbel { "raum:nr": { x, y, rot } | { hidden } } (Nummer = Reihenfolge des Aufstellens)
export function furnish(group, r, rect, floorY, moved = {}) {
  const type = roomType(r);
  if (type === "none" || !rect) return;
  const W = rect.x1 - rect.x0, D = rect.z1 - rect.z0;
  const along = W >= D, L = Math.max(W, D), S = Math.min(W, D);
  if (L < 1 || S < 0.8) return;
  const g = new THREE.Group();
  // Objekt bei (u, v) mit Drehung rot (Grad, 0 = Rückseite zur Wand v=0) in Raumkoordinaten setzen
  let n = 0;
  const put = (obj, u, v, rot = 0) => {
    const key = `${r.id}:${n++}`, mv = moved[key];
    if (mv?.hidden) return;
    const x = along ? rect.x0 + u : rect.x0 + v, z = along ? rect.z0 + v : rect.z1 - u;
    obj.position.set(x, floorY, z);
    obj.rotation.y = THREE.MathUtils.degToRad(rot) + (along ? 0 : Math.PI / 2);
    if (mv && mv.x != null) { obj.position.set(mv.x, floorY, mv.y); obj.rotation.y = THREE.MathUtils.degToRad(mv.rot || 0); }
    if (mv) applyLook(obj, mv);
    obj.userData.furn = key;
    g.add(obj);
  };
  const m = 0.12;   // Abstand zur Wand
  const P = PIECES;
  const later = [];
  // Esstisch ohne Stühle; Stühle als eigene Möbel, Sitzfläche zum Tisch, halb darunter geschoben
  const dining = (u, v, w = 1.6, d = 0.9, chairs = 4) => {
    put(P.diningTable(w, d, 0), u, v);
    const z = d / 2 + 0.12;
    const spots = chairs === 2 ? [[0, -z, 0], [0, z, 180]] : [[-w / 4, -z, 0], [w / 4, -z, 0], [-w / 4, z, 180], [w / 4, z, 180]];
    for (const [x, dz, r] of spots) later.push(() => put(P.chair(), u + x, v + dz, r));
  };
  switch (type) {
    case "bedroom": {
      const bw = Math.min(1.8, S * 0.5), bl = Math.min(2.05, L * 0.6);
      put(P.bed(bw, bl), L / 2, m + bl / 2, 0);
      if (L > bw + 1.3) { put(P.nightstand(), L / 2 - bw / 2 - 0.3, m + 0.22); put(P.nightstand(), L / 2 + bw / 2 + 0.3, m + 0.22); }
      if (S > bl + 1.1) put(P.wardrobe(Math.min(2.4, L * 0.6)), L / 2, S - m - 0.3, 180);
      put(P.plant(), L - m - 0.2, S - m - 0.2);
      break;
    }
    case "kidroom": {
      const bl = Math.min(2.0, L * 0.5);
      put(P.bed(0.95, bl, fabric2()), m + bl / 2, m + 0.5, 90);           // längs an der Rückwand, Kopfende in der Ecke
      put(P.desk(Math.min(1.3, L * 0.35)), L - m - 0.7, m + 0.35);
      put(P.chair(), L - m - 0.7, m + 0.85, 180);
      if (S > 2.6) put(P.shelf(Math.min(1.4, L * 0.35)), L - m - 0.75, S - m - 0.2, 180);
      put(P.rug(Math.min(1.8, L * 0.4), Math.min(1.3, S * 0.4), mat("rugKid", 0x4f6e8c, { roughness: 1 })), L * 0.55, S * 0.55);
      break;
    }
    case "dining": {
      const tw = Math.min(2, L - 1.6), gross = tw >= 1.3;
      put(P.rug(Math.min(tw + 1.2, L - 0.5), Math.min(2.2, S - 0.6)), L / 2, S / 2);
      dining(L / 2, S / 2, Math.max(0.9, tw), 0.9, gross ? 4 : 2);
      put(P.plant(), m + 0.25, m + 0.25);
      break;
    }
    case "living": {
      const sl = Math.min(2.6, L * 0.4);
      put(P.rug(Math.min(3, L * 0.45), Math.min(2.2, S * 0.5)), L * 0.42, S * 0.55);
      put(P.sofa(sl), L * 0.42, S - m - 0.45, 180);
      put(P.coffeeTable(), L * 0.42, S * 0.55);
      put(P.tvBoard(Math.min(2, L * 0.3)), L * 0.42, m + 0.22);
      put(P.armchair(), L * 0.42 - sl / 2 - 0.7, S * 0.55, 90);
      if (L > 6) dining(L * 0.82, S * 0.5);
      put(P.plant(), m + 0.25, m + 0.25);
      put(P.plant(), L - m - 0.25, S - m - 0.25);
      put(P.floorLamp(), L * 0.42 + sl / 2 + 0.35, S - m - 0.3);
      break;
    }
    case "office": {
      const dl = Math.min(1.8, L * 0.5);
      put(P.desk(dl, true), L / 2, m + 0.4);
      put(P.chair(), L / 2, m + 1.0, 180);
      put(P.shelf(Math.min(2, L * 0.6)), L / 2, S - m - 0.2, 180);
      put(P.plant(), L - m - 0.25, m + 0.25);
      break;
    }
    case "kitchen": {
      const run = L - 2 * m;
      put(P.counter(run - 0.7), m + (run - 0.7) / 2, m + 0.3);
      put(P.fridge(), L - m - 0.35, m + 0.33);
      if (S > 2.2) dining(L / 2, S - m - 0.7, 0.9, 0.9, 2);
      break;
    }
    case "bath": {
      if (L >= 2.4) put(P.tub(Math.min(1.7, L - 0.9)), m + Math.min(1.7, L - 0.9) / 2, m + 0.38);
      put(P.toilet(), L - m - 0.3, S - m - 0.3, 180);
      put(P.sink(), L - m - 0.35, m + 0.25);
      break;
    }
    case "wardrobe":
      put(P.wardrobe(L - 2 * m - 0.1), L / 2, m + 0.3);
      if (S > 1.8) put(P.wardrobe(Math.min(L - 1, 1.8)), L / 2, S - m - 0.3, 180);
      put(P.rug(Math.min(1.6, L * 0.5), 0.8, rugMat()), L / 2, S / 2);
      break;
    case "hall":
      put(P.bench(Math.min(1.2, L * 0.35)), L * 0.3, m + 0.2);
      put(P.plant(), L - m - 0.25, m + 0.25);
      break;
    case "laundry":
      put(P.washer(), m + 0.35, m + 0.33); put(P.washer(), m + 1.05, m + 0.33);
      if (S > 1.6) put(P.shelf(Math.min(1.6, L * 0.5)), L - m - 0.85, S - m - 0.2, 180);
      break;
    case "hobby":
      put(P.workbench(Math.min(2, L * 0.5)), L / 2, m + 0.35);
      put(P.shelf(Math.min(2, L * 0.5)), L / 2, S - m - 0.2, 180);
      put(P.chair(), L / 2, m + 0.95, 180);
      break;
    case "storage":
      put(P.shelf(L - 2 * m - 0.2), L / 2, m + 0.2);
      if (S > 1.8) put(P.shelf(L - 2 * m - 0.2), L / 2, S - m - 0.2, 180);
      break;
    case "stairs":
      put(P.stairs(Math.min(1.1, S * 0.45), Math.min(L - 0.4, 3.2)), L / 2, m + Math.min(1.1, S * 0.45) / 2, 0);
      break;
  }
  for (const f of later) f();               // einzelne Stühle zum Schluss → alte Möbel behalten ihre Nummer
  g.traverse((o) => { if (o.isMesh) { o.castShadow = true; o.receiveShadow = true; } });
  group.add(g);
}

// ---------- Einzelne Möbel (Ursprung = Mitte unten, Rückseite zeigt nach -z) ----------
function box(w, h, d, material, x = 0, y = 0, z = 0) {
  const b = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), material);
  b.position.set(x, y + h / 2, z);
  return b;
}
function cyl(r, h, material, x = 0, y = 0, z = 0, seg = 20) {
  const c = new THREE.Mesh(new THREE.CylinderGeometry(r, r, h, seg), material);
  c.position.set(x, y + h / 2, z);
  return c;
}
const grp = (...kids) => { const g = new THREE.Group(); g.add(...kids); return g; };

const PIECES = {
  bed(w, l, blanket = fabric()) {
    return grp(
      box(w + 0.08, 0.28, l, darkWood(), 0, 0, 0),
      box(w + 0.08, 0.55, 0.08, darkWood(), 0, 0, -l / 2 + 0.04),           // Kopfteil
      box(w, 0.16, l - 0.1, white(), 0, 0.28, 0.03),                         // Matratze
      box(w + 0.02, 0.06, l * 0.62, blanket, 0, 0.42, l * 0.18),            // Decke
      box(w * (w > 1.2 ? 0.42 : 0.8), 0.1, 0.32, linen(), w > 1.2 ? -w * 0.24 : 0, 0.44, -l / 2 + 0.3),
      ...(w > 1.2 ? [box(w * 0.42, 0.1, 0.32, linen(), w * 0.24, 0.44, -l / 2 + 0.3)] : []),
    );
  },
  nightstand: () => grp(box(0.45, 0.45, 0.4, wood()), cyl(0.08, 0.04, white(), 0, 0.45, 0), cyl(0.012, 0.25, metal(), 0, 0.49, 0)),
  wardrobe: (w) => grp(box(w, 1.05, 0.6, white()), ...Array.from({ length: Math.max(1, Math.round(w / 0.5)) - 1 }, (_, i) =>
    box(0.012, 1.0, 0.01, darkWood(), -w / 2 + (i + 1) * (w / Math.round(w / 0.5)), 0.02, 0.305))),
  sofa(l) {
    return grp(
      box(l, 0.42, 0.9, fabric()),
      box(l, 0.42, 0.2, fabric(), 0, 0.42, -0.35),                           // Lehne
      box(0.18, 0.22, 0.9, fabric(), -l / 2 + 0.09, 0.42, 0), box(0.18, 0.22, 0.9, fabric(), l / 2 - 0.09, 0.42, 0),
      box(l / 2 - 0.22, 0.1, 0.62, mat("cushion", 0x6d7b93, { roughness: 1 }), -l / 4 + 0.02, 0.42, 0.08),
      box(l / 2 - 0.22, 0.1, 0.62, mat("cushion", 0x6d7b93, { roughness: 1 }), l / 4 - 0.02, 0.42, 0.08),
    );
  },
  armchair: () => grp(box(0.85, 0.4, 0.85, fabric2()), box(0.85, 0.38, 0.18, fabric2(), 0, 0.4, -0.33), box(0.14, 0.2, 0.85, fabric2(), -0.35, 0.4, 0), box(0.14, 0.2, 0.85, fabric2(), 0.35, 0.4, 0)),
  coffeeTable: () => grp(box(1.1, 0.06, 0.6, wood(), 0, 0.34, 0), ...[[-0.5, -0.25], [0.5, -0.25], [-0.5, 0.25], [0.5, 0.25]].map(([x, z]) => box(0.05, 0.34, 0.05, darkWood(), x, 0, z))),
  tvBoard: (w) => grp(box(w, 0.45, 0.42, darkWood()), box(Math.min(1.45, w * 0.8), 0.78, 0.05, black(), 0, 0.5, -0.1), box(Math.min(1.35, w * 0.74), 0.7, 0.01, screen(), 0, 0.54, -0.07)),
  rug: (w, d, m2 = rugMat()) => box(w, 0.015, d, m2),
  diningTable(w = 1.6, d = 0.9, chairs = 4) {
    const t = grp(box(w, 0.05, d, wood(), 0, 0.72, 0), ...[[-1, -1], [1, -1], [-1, 1], [1, 1]].map(([a, b]) => box(0.06, 0.72, 0.06, darkWood(), a * (w / 2 - 0.08), 0, b * (d / 2 - 0.08))));
    const spots = chairs === 2 ? [[0, -d / 2 - 0.3, 0], [0, d / 2 + 0.3, 180]] : [[-w / 4, -d / 2 - 0.3, 0], [w / 4, -d / 2 - 0.3, 0], [-w / 4, d / 2 + 0.3, 180], [w / 4, d / 2 + 0.3, 180]];
    for (const [x, z, r] of chairs ? spots : []) { const c = PIECES.chair(); c.position.set(x, 0, z * 0.75); c.rotation.y = THREE.MathUtils.degToRad(r); t.add(c); }
    return t;
  },
  chair: () => grp(box(0.44, 0.05, 0.44, darkWood(), 0, 0.45, 0), box(0.44, 0.45, 0.05, darkWood(), 0, 0.5, -0.2), ...[[-1, -1], [1, -1], [-1, 1], [1, 1]].map(([a, b]) => box(0.04, 0.45, 0.04, darkWood(), a * 0.19, 0, b * 0.19))),
  desk(w, monitor = false) {
    return grp(
      box(w, 0.04, 0.7, wood(), 0, 0.72, 0), box(0.04, 0.72, 0.66, metal(), -w / 2 + 0.05, 0, 0), box(0.04, 0.72, 0.66, metal(), w / 2 - 0.05, 0, 0),
      ...(monitor ? [box(0.7, 0.42, 0.03, black(), 0, 0.92, -0.2), box(0.66, 0.38, 0.01, screen(), 0, 0.94, -0.18), box(0.06, 0.18, 0.06, metal(), 0, 0.76, -0.22)] : [box(0.34, 0.02, 0.24, black(), 0, 0.76, 0)]),
    );
  },
  shelf: (w) => grp(box(w, 1.0, 0.35, wood()), ...[0.25, 0.5, 0.75].map((y) => box(w - 0.06, 0.02, 0.36, darkWood(), 0, y, 0.005)),
    ...Array.from({ length: Math.floor(w / 0.35) }, (_, i) => box(0.22, 0.18, 0.25, i % 2 ? linen() : fabric2(), -w / 2 + 0.2 + i * 0.35, 0.27 + (i % 3) * 0.25, 0.02))),
  counter(w) {
    return grp(box(w, 0.86, 0.6, white()), box(w + 0.02, 0.04, 0.62, mat("stone", 0x3a3a3e, { roughness: 0.3 }), 0, 0.86, 0),
      box(0.5, 0.01, 0.4, metal(), -w / 4, 0.9, 0), box(0.6, 0.01, 0.5, black(), w / 4, 0.9, 0));
  },
  fridge: () => grp(box(0.65, 1.1, 0.65, metal()), box(0.02, 0.4, 0.02, black(), 0.25, 0.55, 0.33)),
  tub: (l) => grp(box(l, 0.55, 0.75, white()), box(l - 0.14, 0.02, 0.6, mat("water", 0x9cc4dc, { roughness: 0.1 }), 0, 0.5, 0)),
  toilet: () => grp(box(0.38, 0.4, 0.5, white(), 0, 0, 0.05), box(0.4, 0.38, 0.18, white(), 0, 0.3, -0.2)),
  sink: () => grp(box(0.6, 0.82, 0.45, white()), box(0.5, 0.42, 0.02, mat("mirror", 0xb8c8d8, { roughness: 0.05, metalness: 0.8 }), 0, 0.98, -0.21)),
  bench: (w) => grp(box(w, 0.45, 0.38, wood()), box(w, 1.0, 0.03, darkWood(), 0, 0.5, -0.18)),
  washer: () => grp(box(0.6, 0.85, 0.6, white()), cyl(0.2, 0.02, black(), 0, 0.42, 0.31).rotateX(Math.PI / 2)),
  workbench: (w) => grp(box(w, 0.06, 0.7, wood(), 0, 0.85, 0), box(w, 0.04, 0.6, darkWood(), 0, 0.2, 0), box(0.06, 0.85, 0.66, darkWood(), -w / 2 + 0.05, 0, 0), box(0.06, 0.85, 0.66, darkWood(), w / 2 - 0.05, 0, 0)),
  dresser: (w = 1.0) => grp(box(w, 0.85, 0.45, white()), ...[0.08, 0.35, 0.62].flatMap((y) => [box(w - 0.06, 0.24, 0.01, white(), 0, y, 0.226),
    box(0.16, 0.02, 0.02, metal(), 0, y + 0.11, 0.24)])),
  plant: () => grp(cyl(0.15, 0.3, mat("pot", 0xc8b8a4)), new THREE.Mesh(new THREE.SphereGeometry(0.26, 14, 10), green()).translateY(0.55)),
  floorLamp: () => grp(cyl(0.14, 0.03, black()), cyl(0.015, 1.3, metal()), new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.2, 0.25, 18, 1, true),
    mat("shade", 0xffe3b8, { emissive: 0xffb067, emissiveIntensity: 0.5, side: THREE.DoubleSide })).translateY(1.35)),
  stairs(w, run) {
    const g = new THREE.Group(), n = 12, h = 2.3;
    for (let i = 0; i < n; i++) g.add(box(run / n + 0.01, ((i + 1) * h) / n * 0.45, w, mat("step", 0x5a5d66), -run / 2 + (i + 0.5) * (run / n), 0, 0));
    return g;
  },
};

// Jedes Möbelstück weiß, was es ist (für Farbe und Katalog)
for (const [k, f] of Object.entries(PIECES)) PIECES[k] = (...a) => { const o = f(...a); o.userData.kind = k; return o; };

// Katalog zum Hinzufügen: kind → Name, Bild, Gruppe, wie es gebaut wird, welches Teil die Farbe bekommt
export const FURN_CATALOG = {
  bett2: { name: "Doppelbett", icon: "🛏", group: "Schlafen", make: () => PIECES.bed(1.8, 2.05), part: ["fabric", "fabric2"] },
  bett1: { name: "Einzelbett", icon: "🛏", group: "Schlafen", make: () => PIECES.bed(0.95, 2.0), part: ["fabric", "fabric2"] },
  nachttisch: { name: "Nachttisch", icon: "🗄", group: "Schlafen", make: () => PIECES.nightstand(), part: ["wood"] },
  schrank: { name: "Kleiderschrank", icon: "🚪", group: "Schlafen", make: () => PIECES.wardrobe(1.8), part: ["white"] },
  kommode: { name: "Kommode", icon: "🗃", group: "Schlafen", make: () => PIECES.dresser(1.0), part: ["white"] },
  sofa: { name: "Sofa", icon: "🛋", group: "Wohnen", make: () => PIECES.sofa(2.2), part: ["fabric", "cushion"] },
  sessel: { name: "Sessel", icon: "💺", group: "Wohnen", make: () => PIECES.armchair(), part: ["fabric2"] },
  couchtisch: { name: "Couchtisch", icon: "🟫", group: "Wohnen", make: () => PIECES.coffeeTable(), part: ["wood"] },
  tv: { name: "TV-Board", icon: "📺", group: "Wohnen", make: () => PIECES.tvBoard(1.8), part: ["darkWood"] },
  teppich: { name: "Teppich", icon: "🟥", group: "Wohnen", make: () => PIECES.rug(2.0, 1.4), part: ["rug", "rugKid"] },
  regal: { name: "Regal", icon: "📚", group: "Wohnen", make: () => PIECES.shelf(1.2), part: ["wood"] },
  pflanze: { name: "Pflanze", icon: "🪴", group: "Wohnen", make: () => PIECES.plant(), part: ["pot"] },
  stehlampe: { name: "Stehlampe", icon: "💡", group: "Wohnen", make: () => PIECES.floorLamp(), part: ["shade"] },
  esstisch: { name: "Esstisch", icon: "🍽", group: "Essen & Küche", make: () => PIECES.diningTable(1.6, 0.9, 0), part: ["wood"] },
  stuhl: { name: "Stuhl", icon: "🪑", group: "Essen & Küche", make: () => PIECES.chair(), part: ["darkWood"] },
  kueche: { name: "Küchenzeile", icon: "🍳", group: "Essen & Küche", make: () => PIECES.counter(2.4), part: ["white"] },
  kuehlschrank: { name: "Kühlschrank", icon: "🧊", group: "Essen & Küche", make: () => PIECES.fridge(), part: ["metal"] },
  schreibtisch: { name: "Schreibtisch", icon: "🖥", group: "Arbeiten", make: () => PIECES.desk(1.4, true), part: ["wood"] },
  werkbank: { name: "Werkbank", icon: "🔧", group: "Arbeiten", make: () => PIECES.workbench(1.8), part: ["wood"] },
  bank: { name: "Garderobe", icon: "🧥", group: "Arbeiten", make: () => PIECES.bench(1.2), part: ["wood"] },
  wanne: { name: "Badewanne", icon: "🛁", group: "Bad", make: () => PIECES.tub(1.7), part: ["white"] },
  wc: { name: "WC", icon: "🚽", group: "Bad", make: () => PIECES.toilet(), part: ["white"] },
  waschbecken: { name: "Waschbecken", icon: "🚰", group: "Bad", make: () => PIECES.sink(), part: ["white"] },
  waschmaschine: { name: "Waschmaschine", icon: "🧺", group: "Bad", make: () => PIECES.washer(), part: ["white"] },
};
// welches Teil eines automatisch gestellten Möbels die Farbe bekommt
const PART_BY_PIECE = { bed: ["fabric", "fabric2"], nightstand: ["wood"], wardrobe: ["white"], dresser: ["white"], sofa: ["fabric", "cushion"], armchair: ["fabric2"],
  coffeeTable: ["wood"], tvBoard: ["darkWood"], rug: ["rug", "rugKid"], diningTable: ["wood"], chair: ["darkWood"], desk: ["wood"], shelf: ["wood"], counter: ["white"],
  fridge: ["metal"], tub: ["white"], toilet: ["white"], sink: ["white"], bench: ["wood"], washer: ["white"], workbench: ["wood"], plant: ["pot"], floorLamp: ["shade"] };
export const FURN_COLORS = [["#e9e6df", "Weiß"], ["#c9b79c", "Sand"], ["#a87a4d", "Eiche"], ["#5a3d28", "Nussbaum"], ["#1c1c1e", "Schwarz"], ["#7d828a", "Grau"],
  ["#4c6a92", "Blau"], ["#5e7d5a", "Grün"], ["#9a4a3f", "Rot"], ["#c49a3c", "Senf"], ["#d9a5a0", "Rosa"]];
export const makePiece = (kind) => { const c = FURN_CATALOG[kind]; if (!c) return null; const o = c.make(); o.userData.cat = kind; o.traverse((m) => { if (m.isMesh) { m.castShadow = true; m.receiveShadow = true; } }); return o; };
const NAME_BY_PIECE = { bed: "Bett", nightstand: "Nachttisch", wardrobe: "Schrank", dresser: "Kommode", sofa: "Sofa", armchair: "Sessel", coffeeTable: "Couchtisch",
  tvBoard: "TV-Board", rug: "Teppich", diningTable: "Esstisch", chair: "Stuhl", desk: "Schreibtisch", shelf: "Regal", counter: "Küchenzeile", fridge: "Kühlschrank",
  tub: "Badewanne", toilet: "WC", sink: "Waschbecken", bench: "Garderobe", washer: "Waschmaschine", workbench: "Werkbank", plant: "Pflanze", floorLamp: "Stehlampe", stairs: "Treppe" };
export const furnName = (obj) => (obj.userData.cat ? FURN_CATALOG[obj.userData.cat]?.name : NAME_BY_PIECE[obj.userData.kind]) || "Möbel";
// Größe (s), Breite (sx) und Farbe auf ein Möbel anwenden
const tinted = {};
export function applyLook(obj, spot = {}) {
  const s = spot.s || 1, sx = spot.sx || 1;
  obj.scale.set(s * sx, s, s);
  const parts = obj.userData.cat ? FURN_CATALOG[obj.userData.cat]?.part : PART_BY_PIECE[obj.userData.kind];
  obj.traverse((m) => {
    if (!m.isMesh) return;
    if (m.userData.orig) m.material = m.userData.orig;
    if (!spot.color || !parts?.includes(m.material.userData.part)) return;
    const key = m.material.userData.part + spot.color;
    if (!tinted[key]) { tinted[key] = m.material.clone(); tinted[key].color.set(spot.color); tinted[key].userData = { keep: true, part: m.material.userData.part }; }
    m.userData.orig = m.material; m.material = tinted[key];
  });
}
