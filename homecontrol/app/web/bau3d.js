// Home Control – © 2026 Niko.T (github.com/niko-apps) · MIT-Lizenz
// Baustoffe und Dächer für das 3D-Haus: Fassaden (Klinker, Putz, Holz, Stein, Fachwerk, Schiefer, eigenes Foto),
// Dachdeckungen (Ziegel, Pfannen, Biberschwanz, Schiefer, Blech, Gründach, Kies, Reet, eigenes Foto) und Dachformen.
// Alle Oberflächen werden hier selbst gezeichnet; nur eigene Fotos kommen vom Home-Control-Server.
import * as THREE from "./vendor/three-0.187/three.module.js";

const TEX = {}, MAT = {};
const keep = (k, make) => { if (!MAT[k]) { MAT[k] = make(); MAT[k].userData.keep = true; } return MAT[k]; };
const zufall = (s) => () => ((s = (s * 16807) % 2147483647) / 2147483647);
const rgb = (hex) => { const n = parseInt(String(hex).slice(1), 16); return [(n >> 16) & 255, (n >> 8) & 255, n & 255]; };
const hell = (c, k, j = 0) => `rgb(${c.map((v) => Math.max(0, Math.min(255, v * k + j)) | 0).join(",")})`;
// Bild zeichnen: metre = so viele Meter deckt ein Bild ab
function bild(key, size, metre, draw) {
  if (TEX[key]) return TEX[key];
  const c = document.createElement("canvas"); c.width = c.height = size; draw(c.getContext("2d"), size);
  const t = new THREE.CanvasTexture(c); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; t.repeat.set(1 / metre, 1 / metre);
  return (TEX[key] = t);
}

// ---------- Fassaden ----------
export const WALLS = {
  klinker: { name: "Klinker", colors: [["", "Grau-bunt"], ["#7c4a3c", "Rot"], ["#5f3a2e", "Rotbraun"], ["#b98d5c", "Gelb"], ["#d8d2c6", "Weiß"], ["#4a4b4e", "Anthrazit"], ["#7c5a44", "Braun"]] },
  putz: { name: "Putz", colors: [["#ece8df", "Weiß"], ["#e6d9b8", "Creme"], ["#e3c77f", "Gelb"], ["#c98f6b", "Terrakotta"], ["#a9a9a6", "Grau"], ["#54575b", "Anthrazit"], ["#a7bccb", "Hellblau"], ["#a9b89a", "Salbeigrün"], ["#b4604e", "Rot"]] },
  holz: { name: "Holz quer", colors: [["#a87443", "Lärche"], ["#c79a63", "Fichte"], ["#6d4529", "Dunkel"], ["#8b8a85", "Verwittert"], ["#7a2c22", "Schwedenrot"], ["#33373a", "Schwarz"], ["#e8e4da", "Weiß"]] },
  holzv: { name: "Holz senkrecht", colors: [["#a87443", "Lärche"], ["#c79a63", "Fichte"], ["#6d4529", "Dunkel"], ["#8b8a85", "Verwittert"], ["#7a2c22", "Schwedenrot"], ["#33373a", "Schwarz"], ["#e8e4da", "Weiß"]] },
  stein: { name: "Naturstein", colors: [["#a39a88", "Sandstein"], ["#8b8b88", "Grau"], ["#6f6458", "Braun"], ["#c9bfa6", "Hell"]] },
  fachwerk: { name: "Fachwerk", colors: [["#ece6d6", "Weiß"], ["#e3cf9c", "Gelb"], ["#c98f6b", "Terrakotta"], ["#b9c4c0", "Graugrün"]] },
  schiefer: { name: "Schiefer", colors: [["#4b5158", "Schiefergrau"], ["#5f6a63", "Grüngrau"], ["#6a5752", "Rotgrau"]] },
  beton: { name: "Sichtbeton", colors: [["#a5a5a1", "Grau"], ["#c5c3bc", "Hell"], ["#6f7072", "Dunkel"]] },
  foto: { name: "Eigenes Foto", colors: [] },
};
function wandBild(art, hex) {
  const c = rgb(hex), r = zufall(art.length * 97 + c[0] * 3 + c[1]);
  if (art === "klinker") return bild("w_klinker" + hex, 512, 1, (g, n) => {
    g.fillStyle = hell(c, .62, 34); g.fillRect(0, 0, n, n); const rows = 14, bh = n / rows, bw = n / 4;
    for (let y = 0; y < rows; y++) for (let x = (y % 2) * -bw / 2; x < n; x += bw) { g.fillStyle = hell(c, .78 + r() * .42, (r() - .5) * 14); g.fillRect(x + 2, y * bh + 2, bw - 4, bh - 4); }
  });
  if (art === "holz" || art === "holzv") return bild("w_" + art + hex, 512, 1.12, (g, n) => {
    if (art === "holzv") { g.translate(n, 0); g.rotate(Math.PI / 2); } const k = 8, h = n / k;
    for (let i = 0; i < k; i++) { g.fillStyle = hell(c, .88 + r() * .2); g.fillRect(0, i * h, n, h); for (let q = 0; q < 16; q++) { g.globalAlpha = .1 + r() * .12; g.fillStyle = r() < .6 ? hell(c, .5) : hell(c, 1.25); g.fillRect(0, i * h + r() * h, n, .8 + r() * 1.6); } g.globalAlpha = 1; g.fillStyle = hell(c, .34); g.fillRect(0, i * h + h - 4, n, 4); g.fillStyle = hell(c, 1.18); g.globalAlpha = .4; g.fillRect(0, i * h, n, 2); g.globalAlpha = 1; }
  });
  if (art === "stein") return bild("w_stein" + hex, 512, 2, (g, n) => {
    g.fillStyle = hell(c, .5, 22); g.fillRect(0, 0, n, n); const rows = 8, h = n / rows;
    for (let y = 0; y < rows; y++) { let x = -r() * 60; while (x < n) { const w = 50 + r() * 90; g.fillStyle = hell(c, .72 + r() * .45, (r() - .5) * 16); g.beginPath(); g.roundRect(x + 3, y * h + 3, w - 6, h - 6, 9); g.fill(); g.globalAlpha = .14; for (let q = 0; q < 14; q++) { g.fillStyle = r() < .5 ? "#000" : "#fff"; g.fillRect(x + 6 + r() * (w - 14), y * h + 6 + r() * (h - 14), 2 + r() * 9, 1 + r() * 4); } g.globalAlpha = 1; x += w; } }
  });
  if (art === "fachwerk") return bild("w_fachwerk" + hex, 512, 2.7, (g, n) => {
    g.fillStyle = hell(c, 1); g.fillRect(0, 0, n, n); g.globalAlpha = .06; for (let i = 0; i < 1500; i++) { g.fillStyle = r() < .5 ? "#000" : "#fff"; g.fillRect(r() * n, r() * n, 2, 2); } g.globalAlpha = 1;
    const b = 34, balken = (x, y, w, h) => { g.fillStyle = "#3b2618"; g.fillRect(x, y, w, h); g.globalAlpha = .3; g.fillStyle = "#6a4a33"; for (let i = 0; i < 4; i++) w > h ? g.fillRect(x, y + r() * h, w, 1.5) : g.fillRect(x + r() * w, y, 1.5, h); g.globalAlpha = 1; };
    g.strokeStyle = "#3b2618"; g.lineWidth = b * .8; g.beginPath(); g.moveTo(b / 2, n * .5); g.lineTo(n / 2, n - b / 2); g.moveTo(n - b / 2, n * .5); g.lineTo(n / 2 + b, n - b / 2); g.stroke();
    balken(0, 0, n, b * .7); balken(0, n - b * .7, n, b * .7); balken(0, n * .48, n, b * .8); balken(0, 0, b * .55, n); balken(n - b * .55, 0, b * .55, n); balken(n / 2 - b * .5, 0, b, n);
  });
  if (art === "schiefer") return schieferBild("w_schiefer" + hex, c, r, 1.2);
  const fein = art === "beton";   // Putz und Beton: feine Körnung
  return bild("w_" + art + hex, 512, fein ? 2.4 : 1.4, (g, n) => {
    g.fillStyle = hell(c, 1); g.fillRect(0, 0, n, n); for (let i = 0; i < 9000; i++) { g.globalAlpha = .05 + r() * .07; g.fillStyle = r() < .5 ? hell(c, .55) : hell(c, 1.3); const s = 1 + r() * 2.6; g.fillRect(r() * n, r() * n, s, s); } g.globalAlpha = 1;
    if (fein) { g.strokeStyle = hell(c, .7); g.lineWidth = 2.5; g.strokeRect(1, 1, n - 2, n - 2); g.beginPath(); g.moveTo(n / 2, 0); g.lineTo(n / 2, n); g.stroke(); g.fillStyle = hell(c, .5); for (const x of [.12, .38, .62, .88]) for (const y of [.2, .8]) { g.beginPath(); g.arc(x * n, y * n, 4, 0, 7); g.fill(); } }
  });
}
function schieferBild(key, c, r, metre) {
  return bild(key, 512, metre, (g, n) => { g.fillStyle = hell(c, .5); g.fillRect(0, 0, n, n); const rows = 8, h = n / rows, k = 6, w = n / k; for (let y = 0; y < rows; y++) for (let x = -1; x <= k; x++) { const x0 = (x + (y % 2) / 2) * w; g.fillStyle = hell(c, .75 + r() * .5, (r() - .5) * 10); g.beginPath(); g.moveTo(x0 + 1.5, y * h); g.lineTo(x0 + w - 1.5, y * h); g.lineTo(x0 + w - 1.5, y * h + h - 8); g.lineTo(x0 + w - 12, y * h + h - 2); g.lineTo(x0 + 12, y * h + h - 2); g.lineTo(x0 + 1.5, y * h + h - 8); g.fill(); } });
}
// Eigenes Foto als Oberfläche: wird vom Server geladen, bis dahin gilt eine neutrale Farbe. metre = Breite, die das Foto in echt zeigt
let fotoUrl = null, fertig = null;
export function setFotos(url, ready) { fotoUrl = url; fertig = ready; }
function foto(id, metre) {
  const k = `foto${id}_${metre}`; if (TEX[k] || !fotoUrl) return TEX[k] || null;
  const t = TEX[k] = new THREE.TextureLoader().load(fotoUrl(id), (x) => { const b = x.image; x.repeat.set(1 / metre, b.width / b.height / metre); x.needsUpdate = true; fertig?.(); });
  t.wrapS = t.wrapT = THREE.RepeatWrapping; t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; t.repeat.set(1 / metre, 1 / metre); return t;
}
export const wandFarbe = (w) => w?.color || WALLS[w?.mat]?.colors[0]?.[0] || "#cfcabf";
// w = { mat, color?, photo?, size? } · klinker ohne Farbe = der ursprüngliche graubunte Klinker (null zurück)
export function wandMat(w) {
  if (!w?.mat || !WALLS[w.mat] || (w.mat === "klinker" && !w.color)) return null;
  if (w.mat === "foto") { const m = w.size || 2.5, t = w.photo && foto(w.photo, m); return keep(`wand_foto${w.photo}_${m}`, () => new THREE.MeshStandardMaterial({ color: t ? 0xffffff : 0xcfcabf, map: t || null, roughness: .92 })); }
  const hex = wandFarbe(w); return keep("wand_" + w.mat + hex, () => new THREE.MeshStandardMaterial({ map: wandBild(w.mat, hex), roughness: w.mat === "schiefer" ? .6 : .93, color: 0xd9d6d0 }));
}

// ---------- Dachdeckung ----------
export const DECKUNG = {
  ziegel: { name: "Ziegel glatt" }, pfanne: { name: "Dachpfannen" }, biber: { name: "Biberschwanz" }, schiefer: { name: "Schiefer" }, blech: { name: "Blech (Stehfalz)" },
  gruen: { name: "Gründach", color: "#5d7a3c" }, kies: { name: "Kies", color: "#a39f97" }, reet: { name: "Reet", color: "#8d7750" }, foto: { name: "Eigenes Foto" },
};
export const FLACH_DECKUNG = ["blech", "gruen", "kies", "foto"];
// UV der Dachflächen zählt in 1,2-m-Schritten (wie beim ersten Dach) → repeat entsprechend
const E = 1.2;
export function dachMat(art, hex, photo, size) {
  if (!art || art === "ziegel" || !DECKUNG[art]) return null;
  if (art === "foto") { const m = size || 2, t = photo && foto("" + photo, m / E); return keep(`dach_foto${photo}_${m}`, () => new THREE.MeshStandardMaterial({ color: t ? 0xffffff : 0x777777, map: t || null, roughness: .85 })); }
  const farbe = DECKUNG[art].color && (!hex || hex === "#2a2c31") ? DECKUNG[art].color : hex || "#2a2c31", c = rgb(farbe);
  return keep("dach_" + art + farbe, () => new THREE.MeshStandardMaterial({ map: dachBild(art, farbe, c), roughness: art === "blech" ? .42 : art === "schiefer" ? .6 : .85, metalness: art === "blech" ? .55 : .05 }));
}
function dachBild(art, hex, c) {
  const r = zufall(c[0] * 7 + c[1] * 3 + art.length), key = "d_" + art + hex;
  if (art === "pfanne") return bild(key, 512, 1, (g, n) => {   // gewellte Pfannen: 4 breit, 4 Reihen je 1,2 m
    const k = 4, w = n / k, h = n / 4;
    for (let y = 0; y < 4; y++) for (let x = 0; x < k; x++) { const v = .92 + r() * .16, q = g.createLinearGradient(x * w, 0, (x + 1) * w, 0); q.addColorStop(0, hell(c, .5 * v)); q.addColorStop(.12, hell(c, .8 * v)); q.addColorStop(.34, hell(c, 1.28 * v, 8)); q.addColorStop(.56, hell(c, .9 * v)); q.addColorStop(.78, hell(c, .68 * v)); q.addColorStop(1, hell(c, .84 * v)); g.fillStyle = q; g.fillRect(x * w, y * h, w, h); const s = g.createLinearGradient(0, y * h, 0, (y + 1) * h); s.addColorStop(0, "rgba(0,0,0,.42)"); s.addColorStop(.16, "rgba(0,0,0,0)"); s.addColorStop(.9, "rgba(255,255,255,.05)"); s.addColorStop(1, "rgba(0,0,0,.6)"); g.fillStyle = s; g.fillRect(x * w, y * h, w + 1, h); }
  });
  if (art === "biber") return bild(key, 512, 1, (g, n) => { g.fillStyle = hell(c, .45); g.fillRect(0, 0, n, n); const k = 7, w = n / k, h = n / 8; for (let y = 8; y >= 0; y--) for (let x = -1; x <= k; x++) { const x0 = (x + (y % 2) / 2) * w, y0 = (y - 1) * h; g.fillStyle = hell(c, .82 + r() * .34); g.beginPath(); g.moveTo(x0 + 1.5, y0 - h); g.lineTo(x0 + w - 1.5, y0 - h); g.lineTo(x0 + w - 1.5, y0 + h * .55); g.quadraticCurveTo(x0 + w / 2, y0 + h * 1.42, x0 + 1.5, y0 + h * .55); g.fill(); g.strokeStyle = hell(c, .4); g.lineWidth = 2; g.stroke(); } });
  if (art === "schiefer") return schieferBild(key, c, r, 1);
  if (art === "blech") return bild(key, 256, 1, (g, n) => { g.fillStyle = hell(c, 1); g.fillRect(0, 0, n, n); for (let i = 0; i < 2; i++) { const x = i * n / 2; g.fillStyle = hell(c, 1.5, 14); g.fillRect(x + 3, 0, 4, n); g.fillStyle = hell(c, .5); g.fillRect(x + 8, 0, 6, n); g.globalAlpha = .07; g.fillStyle = "#fff"; g.fillRect(x + 30, 0, 40, n); g.globalAlpha = 1; } });
  if (art === "reet") return bild(key, 512, 1.4, (g, n) => { g.fillStyle = hell(c, .85); g.fillRect(0, 0, n, n); for (let i = 0; i < 7000; i++) { g.globalAlpha = .3; g.fillStyle = hell(c, .55 + r() * .8); g.fillRect(r() * n, r() * n, 1.4, 14 + r() * 46); } g.globalAlpha = 1; });
  return bild(key, 512, art === "kies" ? 1 : 1.6, (g, n) => { g.fillStyle = hell(c, .7); g.fillRect(0, 0, n, n); for (let i = 0; i < 6500; i++) { g.fillStyle = hell(c, .6 + r() * .75, (r() - .5) * 18); g.beginPath(); g.ellipse(r() * n, r() * n, art === "kies" ? 2 + r() * 4 : 1.2 + r() * 2.5, art === "kies" ? 2 + r() * 3 : 3 + r() * 5, r() * 3, 0, 7); g.fill(); } });
}

// ---------- Dachformen ----------
export const DACHFORMEN = { sattel: "Satteldach", walm: "Walmdach", krueppel: "Krüppelwalm", zelt: "Zeltdach", pult: "Pultdach", mansard: "Mansarddach", tonne: "Tonnendach", flach: "Flachdach", ohne: "Ohne Dach" };
export const MIT_GAUBE = ["sattel", "walm", "krueppel", "mansard"];
// Eine ebene, konvexe Dachfläche mit 18 cm Dicke. p = Eckpunkte [a (längs), y, b (quer)], die erste Kante liegt an der Traufe
function flaeche(p, mat, dicke = .18) {
  let v = p.map((q) => new THREE.Vector3(...q)); const u = v[1].clone().sub(v[0]).normalize(); let nn = new THREE.Vector3(); for (let i = 1; i < v.length - 1 && nn.length() < 1e-6; i++) nn = v[i].clone().sub(v[0]).cross(v[i + 1].clone().sub(v[0]));
  nn.normalize(); if (nn.y < 0) { nn.negate(); v = [...v].reverse(); } const w = nn.clone().cross(u), o = new THREE.Vector3(...p[0]); if (w.y < 0) w.negate();
  const pos = [], uv = [], tri = (...q) => q.forEach((x) => { pos.push(x.x, x.y, x.z); const d = x.clone().sub(o); uv.push(d.dot(u) / E, d.dot(w) / E); }), t = v, b = v.map((x) => x.clone().addScaledVector(nn, -dicke));
  for (let i = 1; i < t.length - 1; i++) { tri(t[0], t[i], t[i + 1]); tri(b[0], b[i + 1], b[i]); }
  for (let i = 0; i < t.length; i++) { const j = (i + 1) % t.length; tri(t[i], b[i], b[j]); tri(t[i], b[j], t[j]); }
  const g = new THREE.BufferGeometry(); g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute("uv", new THREE.Float32BufferAttribute(uv, 2)); g.computeVertexNormals();
  const m = new THREE.Mesh(g, mat); m.castShadow = m.receiveShadow = true; return m;
}
// Senkrechte Wand unter dem Dach (Giebel): p = [b, y], liegt bei a = x0 … x0 + dick; UV in Metern
function giebel(p, x0, dick, mat) {
  const g = new THREE.ExtrudeGeometry(new THREE.Shape(p.map((q) => new THREE.Vector2(q[0], q[1]))), { depth: dick, bevelEnabled: false }); g.rotateY(-Math.PI / 2); g.translate(x0 + dick, 0, 0);
  const m = new THREE.Mesh(g, mat); m.castShadow = true; m.userData.facade = true; return m;
}
const mische = (p, q, k) => p.map((v, i) => v + (q[i] - v) * k);
// c = { L (Länge am First), Q (Tiefe quer), top (Traufe), form, pitch, mat, wand, glas } → { group, punkt(side, a, e), rise }
// punkt(): Stelle auf der Dachfläche, e = Meter von der Traufe schräg nach oben; { y, b, ang } (ang = Neigung, Vorzeichen wie rotation.x)
export function baueDach(c) {
  const g = new THREE.Group(), { L, Q, top, form, mat, wand } = c, ov = .45, og = .35, t = Math.tan(THREE.MathUtils.degToRad(Math.max(form === "pult" ? 3 : 10, Math.min(form === "pult" ? 45 : 60, c.pitch))));
  const plus = (m, s) => { if (s) m.userData.roof = s; g.add(m); return m; }, mitte = Q / 2; let prof, rise = t * Q / 2;
  if (form === "pult") { rise = t * Q; prof = [[-ov, top + rise + t * ov], [Q + ov, top - t * ov]]; if (c.dreh) prof = prof.map(([b, y]) => [Q - b, y]).reverse(); }
  else if (form === "mansard") { const s = 1.15, h1 = 2.35, y1 = top + h1, r2 = Math.tan(THREE.MathUtils.degToRad(Math.min(35, c.pitch * .6))) * (mitte - s); rise = h1 + r2; prof = [[-ov * .7, top - .1], [s, y1], [mitte, top + rise], [Q - s, y1], [Q + ov * .7, top - .1]]; }
  else if (form === "tonne") { const n = 14, h = rise = Math.min(rise, Q / 2.4); prof = Array.from({ length: n + 1 }, (_, i) => { const w = Math.PI * (1 - i / n); return [mitte + Math.cos(w) * (mitte + ov), top + Math.sin(w) * h]; }); }
  else prof = [[-ov, top], [mitte, top + rise], [Q + ov, top]];
  const yBei = (b) => { for (let i = 1; i < prof.length; i++) if (b <= prof[i][0] + 1e-6) { const [p, q] = [prof[i - 1], prof[i]]; return p[1] + (q[1] - p[1]) * (b - p[0]) / (q[0] - p[0]); } return prof[prof.length - 1][1]; };
  const seite = (b) => (b > mitte ? "front" : "back"), H = Math.hypot(1, t);
  if (["walm", "zelt", "krueppel"].includes(form)) {
    const A0 = -ov, A1 = L + ov, B0 = -ov, B1 = Q + ov, hub = mitte + ov, y1 = top + rise;
    if (form === "krueppel") {
      const k = .62, yk = top + rise * k, bk = B0 + hub * k, bl = B1 - hub * k, r0 = -og + hub * (1 - k), r1 = L + og - hub * (1 - k), a0 = -og, a1 = L + og;
      plus(flaeche([[a0, top, B1], [a1, top, B1], [a1, yk, bl], [r1, y1, mitte], [r0, y1, mitte], [a0, yk, bl]], mat), "front"); plus(flaeche([[a0, top, B0], [a1, top, B0], [a1, yk, bk], [r1, y1, mitte], [r0, y1, mitte], [a0, yk, bk]], mat), "back");
      plus(flaeche([[a0, yk, bk], [a0, yk, bl], [r0, y1, mitte]], mat)); plus(flaeche([[a1, yk, bk], [a1, yk, bl], [r1, y1, mitte]], mat));
      for (const x of [0, L - .24]) { plus(giebel([[0, top], [Q, top], [bl, yk - .2], [bk, yk - .2]].map(([b, y]) => [Math.max(0, Math.min(Q, b)), y]), x, .24, wand)); if (rise * k > 1.7) fenster(g, x < 1 ? -.01 : L + .01, mitte, top + rise * k * .5, c.glas, rise * k * .5); }
    } else {
      const m = L / 2, h = form === "zelt" ? m - A0 : Math.min(m - A0, hub), f0 = A0 + h, f1 = A1 - h;   // Firstanfang und -ende
      const oben = f1 - f0 > .02 ? [[f1, y1, mitte], [f0, y1, mitte]] : [[m, y1, mitte]];
      plus(flaeche([[A0, top, B1], [A1, top, B1], ...oben], mat), "front"); plus(flaeche([[A0, top, B0], [A1, top, B0], ...oben], mat), "back");
      plus(flaeche([[A0, top, B0], [A0, top, B1], [f0, y1, mitte]], mat)); plus(flaeche([[A1, top, B0], [A1, top, B1], [f1, y1, mitte]], mat));
    }
  } else {
    for (let i = 1; i < prof.length; i++) { let p = prof[i - 1], q = prof[i]; const s = form === "pult" ? "front" : seite((p[0] + q[0]) / 2); if (p[1] > q[1]) [p, q] = [q, p]; plus(flaeche([[-og, p[1], p[0]], [L + og, p[1], p[0]], [L + og, q[1], q[0]], [-og, q[1], q[0]]], mat), s); }
    const d = .2 * (form === "pult" || form === "tonne" ? 1 : H * .8), innen = prof.filter(([b]) => b > .01 && b < Q - .01).map(([b, y]) => [b, y - d]), y0 = Math.max(top, yBei(0) - d), yQ = Math.max(top, yBei(Q) - d), umriss = [[0, top], [Q, top], ...(yQ > top ? [[Q, yQ]] : []), ...innen.reverse(), ...(y0 > top ? [[0, y0]] : [])];
    if (umriss.length > 2) for (const x of [0, L - .24]) { plus(giebel(umriss, x, .24, wand)); const hoch = yBei(mitte) - top; if (hoch > 1.9) fenster(g, x < 1 ? -.01 : L + .01, form === "pult" ? (c.dreh ? Q * .7 : Q * .3) : mitte, top + Math.min(1.3, hoch * .45), c.glas, 1.1); }
    for (const [y, b] of [[y0, .12], [yQ, Q - .12]]) if (y - top > .05) { const m = wandStueck(L, y - top, wand); m.position.set(L / 2, (top + y) / 2, b); plus(m); }   // Drempel bzw. hohe Wand beim Pultdach
  }
  const linie = (side) => (form === "pult" ? (prof[0][1] < prof[1][1] ? prof : [...prof].reverse()) : side !== "back" ? [...prof].reverse() : prof);   // von der Traufe nach oben
  const lang = (side) => { const P = linie(side); let l = 0; for (let i = 1; i < P.length && P[i][1] > P[i - 1][1]; i++) l += Math.hypot(P[i][0] - P[i - 1][0], P[i][1] - P[i - 1][1]); return l; };
  const punkt = (side, a, e) => {
    const P = linie(side); let rest = Math.min(e, lang(side) - .01);
    for (let i = 1; i < P.length; i++) { const [p, q] = [P[i - 1], P[i]], l = Math.hypot(q[0] - p[0], q[1] - p[1]); if (rest <= l || i === P.length - 1) { const [b, y] = mische(p, q, Math.min(1, rest / l)); return { a, b, y: y + .06, ang: Math.atan2(q[1] - p[1], Math.abs(q[0] - p[0])) * (q[0] < p[0] ? 1 : -1) }; } rest -= l; }
  };
  return { group: g, punkt, lang, rise, ov };
}
function fenster(g, x, b, y, glas, h) { for (const d of [-.62, .62]) { const m = new THREE.Mesh(new THREE.BoxGeometry(.06, Math.min(1, h), .7), glas); m.position.set(x, y, b + d); g.add(m); } }
function wandStueck(w, h, mat) { const geo = new THREE.BoxGeometry(w, h, .24), uv = geo.attributes.uv; for (let i = 0; i < 24; i++) uv.setXY(i, uv.getX(i) * (i < 8 ? .24 : w), uv.getY(i) * h); const m = new THREE.Mesh(geo, mat); m.castShadow = true; m.userData.facade = true; return m; }
