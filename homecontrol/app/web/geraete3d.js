// Home Control – © 2026 Niko.T (github.com/niko-apps) · MIT-Lizenz
// Gerechnete 3D-Geräte für die Karten. Ein Zeichner (WebGL) malt nacheinander in viele kleine Bilder.
//   start() · attach(bild, art, zustand) · detachAll(kasten) · frame() je Bildschirmbild aufrufen
// Schwache Geräte (Wand-Tablets): frame() misst, wie lange ein Bild dauert, und zeichnet dann seltener statt zu ruckeln.
import * as THREE from "./vendor/three-0.187/three.module.js";
import { RoundedBoxGeometry } from "./vendor/three-0.187/RoundedBoxGeometry.js";
import { mehr } from "./bilder3d.js";
const PI = Math.PI, lerp = (a, b, k) => a + (b - a) * k, clamp = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v));
let R, ENV, SIZE = 1024;

function cv(w, h, f) { const c = document.createElement("canvas"); c.width = w; c.height = h; f(c.getContext("2d"), w, h); return c; }
function tex(w, h, f, srgb = true) { const t = new THREE.CanvasTexture(cv(w, h, f)); if (srgb) t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; return t; }
const phys = (o) => new THREE.MeshPhysicalMaterial(o);
const glowMat = (o) => new THREE.MeshBasicMaterial({ toneMapped: false, ...o });
let GLOW;
// Runder Verlauf, Punkt für Punkt gerechnet: Safari (iPad, iPhone) streut in gezeichnete Verläufe bunte Pünktchen
function schein(grau, stufen, n = 256) {
  const a = new Uint8Array(n * n * 4);
  for (let i = 0; i < n * n; i++) {
    const r = Math.hypot(i % n + .5 - n / 2, Math.floor(i / n) + .5 - n / 2) / (n / 2); let v = 0;
    for (let k = 1; k < stufen.length; k++) if (r <= stufen[k][0]) { const [x0, y0] = stufen[k - 1], [x1, y1] = stufen[k]; v = y0 + (y1 - y0) * (r - x0) / (x1 - x0); break; }
    a[i * 4] = a[i * 4 + 1] = a[i * 4 + 2] = grau; a[i * 4 + 3] = Math.round(v * 255);
  }
  const t = new THREE.DataTexture(a, n, n); t.colorSpace = THREE.SRGBColorSpace; t.magFilter = t.minFilter = THREE.LinearFilter; t.needsUpdate = true; return t;
}
function glow(color, size, op = 1) {
  GLOW ||= schein(255, [[0, 1], [.22, .5], [.55, .12], [1, 0]]);
  const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: GLOW, color, transparent: true, opacity: op, depthWrite: false, depthTest: false, toneMapped: false })); s.scale.setScalar(size); return s;
}
let SHADOW;
function shadow(w, d, op = .55) {
  SHADOW ||= schein(0, [[0, 1], [.45, .6], [1, 0]]);
  const m = new THREE.Mesh(new THREE.PlaneGeometry(w, d), new THREE.MeshBasicMaterial({ map: SHADOW, transparent: true, opacity: op, depthWrite: false })); m.rotation.x = -PI / 2; m.renderOrder = -5; return m;
}
const box = (w, h, d, r, m, seg = 5) => new THREE.Mesh(new RoundedBoxGeometry(w, h, d, seg, r), m);
const lathe = (pts, m, seg = 96) => new THREE.Mesh(new THREE.LatheGeometry((pts[0][1] > pts[pts.length - 1][1] ? [...pts].reverse() : pts).map((p) => new THREE.Vector2(p[0], p[1])), seg), m);
function smooth(pts, n = 60) { return new THREE.SplineCurve(pts.map((p) => new THREE.Vector2(p[0], p[1]))).getPoints(n).map((p) => [Math.max(p.x, 0), p.y]); }

// Fotostudio: große weiche Lampen spiegeln sich in den Geräten (neutral, nur ein Hauch warm von rechts)
function studio() {
  const s = new THREE.Scene(), add = (w, h, x, y, z, c, i) => { const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshBasicMaterial({ color: new THREE.Color(c).multiplyScalar(i), side: 2 })); m.position.set(x, y, z); m.lookAt(0, 0, 0); s.add(m); };
  s.background = new THREE.Color(0x222223).multiplyScalar(.75);
  add(7, 3, -3, 7, 3.5, 0xffffff, 7); add(2.2, 7, 8, 1.5, 2, 0xffeedd, 7); add(1.4, 7, -8, 1, 1.5, 0xf0f6fa, 5.5);
  add(5, 1.2, 1, 2.4, 9, 0xffffff, 2.6); add(12, 12, 0, -8, 0, 0x55555a, .7);
  const p = new THREE.PMREMGenerator(R), t = p.fromScene(s, .025).texture; p.dispose(); return t;
}
export function start(size = 1024) {
  SIZE = size; R = new THREE.WebGLRenderer({ antialias: true, alpha: true, powerPreference: "high-performance", preserveDrawingBuffer: true });
  R.setSize(SIZE, SIZE, false); R.setPixelRatio(1); R.toneMapping = THREE.ACESFilmicToneMapping; R.toneMappingExposure = 1.05; R.localClippingEnabled = true; R.setClearColor(0, 0); ENV = studio();
}
function stage(cam, look = [0, 0, 0], fov = 26) {
  const s = new THREE.Scene(); s.environment = ENV; const c = new THREE.PerspectiveCamera(fov, 1, .1, 60); c.position.set(...cam); c.lookAt(...look); c.userData = { cam, look };
  const k = new THREE.DirectionalLight(0xffffff, 1.6); k.position.set(-3, 6, 5); s.add(k); return { s, c };
}

let lampNr = 0;
// Bewegungsstärke des Bildes, das gerade gemalt wird (0 = aus, 50 = normal, 100 = stark): MV = Ausschlag, MT = Tempo, MA = Ausschlag mit Obergrenze
let MV = 1, MT = 1, MA = 1;
function bewegung(v) { MV = v <= 50 ? v / 50 : 1 + (v - 50) / 25; MT = v <= 50 ? v / 50 : 1 + (v - 50) / 62; MA = Math.min(1.35, MV); }
// Wie dicht getöntes Fensterglas wirkt: helles Milchglas fast undurchsichtig, Farbtöne durchscheinend
const glasDicht = (hex) => { const c = new THREE.Color(hex), l = .3 * c.r + .6 * c.g + .1 * c.b; return l > .7 ? .82 : .58; };
const MAKE = {
  // Klimagerät: schwarz glänzend mit silbernen Kanten (vorgerechnet: zu und offen), davor strömt die Luft in der Farbe der Betriebsart
  ac() {
    const { s, c } = stage([0, -.42, 7.6], [0, -.42, 0], 23), g = new THREE.Group(); s.add(g);
    let da = 0; const platte = (n, z) => { const m = new THREE.Mesh(new THREE.PlaneGeometry(3.86, 3.86), new THREE.MeshBasicMaterial({ transparent: true, depthWrite: false, toneMapped: false })); m.visible = false; let mal = 0;
      const lade = () => new THREE.TextureLoader().load("filme/klima_" + n + ".webp" + (mal ? "?n=" + mal : ""), (t) => { t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; m.material.map = t; m.material.needsUpdate = true; m.visible = true; da++; }, undefined, () => { if (mal++ < 20) setTimeout(lade, Math.min(8000, 600 * mal)); }); lade(); /* langsames WLAN: neu versuchen */ m.position.set(0, .3, z); m.renderOrder = z > .005 ? 2 : 1; g.add(m); return m; };
    const offen = platte("auf", 0), zu = platte("zu", .01);
    let last = "";
    const dot = new THREE.Mesh(new THREE.SphereGeometry(.022, 16, 12), glowMat({ color: 0xffffff })); dot.position.set(-1.6, .13, .06); dot.renderOrder = 3; g.add(dot); const dg = glow(0xffffff, .34, .8); dg.position.copy(dot.position).z += .03; g.add(dg);
    const air = [], sh = (seed) => new THREE.ShaderMaterial({ transparent: true, depthWrite: false, side: 2, uniforms: { t: { value: 0 }, c2: { value: new THREE.Color(0xffffff) }, c: { value: new THREE.Color() }, a: { value: 0 }, seed: { value: seed } },
      vertexShader: "varying vec2 u;uniform float t,seed;void main(){u=uv;vec3 p=position;float d=1.-uv.y;p.x*=1.+d*.22;p.z+=sin(d*5.-t*2.6+seed)*.07*d;p.y+=sin(uv.x*7.+t*1.4+seed)*.05*d;gl_Position=projectionMatrix*modelViewMatrix*vec4(p,1.);}",
      fragmentShader: `varying vec2 u;uniform float t,a,seed;uniform vec3 c,c2;
        float h(vec2 p){return fract(sin(dot(p,vec2(41.3,289.1)))*43758.5);} float n(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(h(i),h(i+vec2(1,0)),f.x),mix(h(i+vec2(0,1)),h(i+1.),f.x),f.y);}
        void main(){float d=1.-u.y;float w=n(vec2(u.x*3.+seed+sin(d*3.+t*.6)*.3,d*2.-t*1.1))*.6+n(vec2(u.x*16.+seed*3.+d*1.2,d*2.6-t*2.1))*.55;
        float e=smoothstep(0.,.16,u.x)*smoothstep(1.,.84,u.x)*smoothstep(0.,.05,d)*pow(1.-d,1.35);float k=smoothstep(.26,.92,w)*e*a;gl_FragColor=vec4(mix(c,c2,.45*k*k),k);
        #include <colorspace_fragment>
        }` });
    for (let i = 0; i < 4; i++) { const q = new THREE.PlaneGeometry(2.72, 2.5, 30, 30), P = q.attributes.position; for (let j = 0; j < P.count; j++) { const d = 1 - (P.getY(j) + 1.25) / 2.5; P.setY(j, -d * (1.75 + i * .2)); P.setZ(j, Math.sin(d * 1.35) * (1.15 - i * .22)); } const m = new THREE.Mesh(q, sh(i * 2.7)); m.position.set(0, -.22, .08); m.renderOrder = 5 + i; g.add(m); air.push(m); }
    const spill = glow(0xffffff, 3.6, 0); spill.scale.set(5.2, 1.7, 1); spill.position.set(0, -.6, .05); spill.renderOrder = 4; g.add(spill);
    let o = 0, tt = 0; const col = new THREE.Color("#58c8ff");
    return { s, c, up(t, dt, st) {
      const on = !!st.on, tg = new THREE.Color(st.color || "#58c8ff"); col.lerp(tg, clamp(dt * 5)); o = lerp(o, on ? 1 : 0, clamp(dt * 3.2)); const sp = .55 + (st.speed ?? .5) * 1.7; tt += dt * sp * MT;
      const sw = st.swing ? Math.sin(t * .9) * .28 * MA : 0; offen.material.opacity = clamp(o * 2.2); zu.material.opacity = 1 - clamp(o * 2.2 - 1.1);
      dot.visible = dg.visible = da > 1; if (da < 2) o = 0;   // erst das Gerät, dann die Luft
      air.forEach((m, i) => { m.material.uniforms.t.value = tt; m.material.uniforms.c.value.copy(col); m.material.uniforms.c2.value.set(col.r > .8 && col.b < .3 ? 0xffb36b : 0xffffff); m.material.uniforms.a.value = o * (.5 + (st.speed ?? .5) * .5) * (1 - i * .1); m.rotation.x = sw * -.8; m.position.x = st.swingH ? Math.sin(t * .7 + i * .2) * .16 * MA : 0; m.rotation.y = st.swingH ? Math.sin(t * .7) * .16 * MA : 0; });
      spill.material.color.copy(col); spill.material.opacity = o * .42; dot.material.color.copy(on ? col : tg.set(0x553333)); dg.material.color.copy(col); dg.material.opacity = o * (.65 + .25 * MA * Math.sin(t * 2.2));
    } };
  },
  // Hängelampe: Licht wird mit dem Regler heller. Jede Lampe pendelt anders: links–rechts, vor–zurück, schräg, im Kreis
  lamp() {
    const ART = [[1, 0, .9, 0], [0, 1, .74, 1.3], [-1, .25, .82, 2.6], [.35, -1, .67, .7], [.8, .8, .78, 3.4], [-.7, .75, .93, 4.5]][lampNr++ % 6], start = Math.random() * 6;
    const { s, c } = stage([0, -.55, 7], [0, -.18, 0], 25), g = new THREE.Group(); g.position.y = 1.75; s.add(g); const h = new THREE.Group(), y = -1.65; h.scale.setScalar(.7); h.position.y = -.8; g.add(h);   // g = Aufhängung an der Decke, h = Lampenschirm
    const black = phys({ color: 0x1a1a1b, roughness: .42, clearcoat: .55, clearcoatRoughness: .3, envMapIntensity: 1.25 }), out = smooth([[.05, .98], [.22, .96], [.62, .8], [.95, .46], [1.1, .02]], 50);
    const dome = lathe(out, black); dome.position.y = y; h.add(dome);
    const inn = lathe(out.map(([a, b]) => [a * .975, b * .97 - .004]), new THREE.MeshStandardMaterial({ color: 0xffd9a0, roughness: .55, side: THREE.BackSide, emissive: 0xff8a1c, emissiveIntensity: 0 })); inn.position.y = y; h.add(inn);
    const rim = new THREE.Mesh(new THREE.TorusGeometry(1.09, .018, 12, 120), black); rim.rotation.x = PI / 2; rim.position.y = y + .02; h.add(rim);
    const cap = lathe([[0, .2], [.09, .2], [.11, .12], [.11, 0]], phys({ color: 0xc08a4a, metalness: 1, roughness: .28 })); cap.position.y = y + .96; h.add(cap);
    const cab = new THREE.Mesh(new THREE.CylinderGeometry(.013, .013, 1.2, 10), phys({ color: 0x9b9792, roughness: .6 })); cab.position.y = -.56; g.add(cab);
    const bulb = new THREE.Mesh(new THREE.SphereGeometry(.27, 40, 28), glowMat({ color: 0xffffff })); bulb.position.y = y + .08; h.add(bulb);
    const l = new THREE.PointLight(0xffa04a, 0, 6, 1.4); l.position.y = y + .1; h.add(l);
    const g1 = glow(0xffb45a, 2.6, 0), g2 = glow(0xff8a22, 5, 0); g1.position.set(0, y - .05, .6); g2.position.set(0, y - .5, .2); g2.scale.set(4.4, 3.8, 1); h.add(g2, g1);
    const cone = new THREE.Mesh(new THREE.CylinderGeometry(1.02, 1.95, 1.75, 80, 1, true), new THREE.ShaderMaterial({ transparent: true, depthWrite: false, side: 2, uniforms: { a: { value: 0 } }, vertexShader: "varying vec2 u;void main(){u=uv;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}", fragmentShader: "varying vec2 u;uniform float a;uniform vec3 f;void main(){gl_FragColor=vec4(f,a*pow(u.y,2.2)*.34);}" })); cone.position.y = y - .87; h.add(cone);
    let b = 0, kw = 0; const dunkel = new THREE.Color(0x4a4038), hell = new THREE.Color(0xfff0cf), licht = new THREE.Color(0xff8a1c), ziel = new THREE.Color(), WARM = new THREE.Color(0xff8a1c), KALT = new THREE.Color(0xbfd4ff), WEISS = new THREE.Color(0xfff0cf), NEUTRAL = new THREE.Color(0xffe2b0); cone.material.uniforms.f = { value: new THREE.Vector3(1, .64, .26) };
    return { s, c, up(t, dt, st) { b = lerp(b, st.on ? .12 + .88 * (st.b ?? .6) : 0, clamp(dt * 5)); const f = b * (1 + Math.sin(t * 7.3) * .006 * MA);
      kw = lerp(kw, clamp(((st.k || 2700) - 2900) / 3600), clamp(dt * 4)); if (st.color) { ziel.set(st.color); licht.lerp(ziel, clamp(dt * 4)); hell.lerp(ziel.lerp(WEISS, .35), clamp(dt * 4)); } else { if (kw < .45) ziel.copy(WARM).lerp(NEUTRAL, kw / .45); else ziel.copy(NEUTRAL).lerp(KALT, (kw - .45) / .55); licht.lerp(ziel, clamp(dt * 4)); hell.lerp(WEISS, clamp(dt * 4)); }
      inn.material.emissive.copy(licht); l.color.copy(licht); g1.material.color.copy(licht).lerp(WEISS, .3); g2.material.color.copy(licht); cone.material.uniforms.f.value.set(licht.r * .35 + .65 * Math.max(licht.r, .3), licht.g * .7 + .2, licht.b * .8 + .14); inn.material.emissiveIntensity = f * 1.7; bulb.material.color.copy(dunkel).lerp(hell, clamp(f * 1.6)); l.intensity = f * 6; g1.material.opacity = f * .95; g2.material.opacity = f * .62; cone.material.uniforms.a.value = f; const u = t * .75 * ART[2] + ART[3] + start; g.rotation.z = Math.sin(u) * .013 * MV * ART[0]; g.rotation.x = Math.sin(u * (lampNr % 2 ? 1 : .97) + (ART[0] && ART[1] ? .9 : 0)) * .028 * MV * ART[1]; } };
  },
  // Deckenkamera: Auge schwenkt, roter Punkt blinkt
  cam() {
    const { s, c } = stage([.9, -1.6, 6.4], [0, -.12, 0], 24), g = new THREE.Group(); g.position.y = .62; s.add(g);
    const black = phys({ color: 0x1d1b1a, roughness: .34, clearcoat: .8, clearcoatRoughness: .2, envMapIntensity: 1.25 });
    g.add(lathe([[0, .34], [1.12, .34], [1.22, .3], [1.25, .22], [1.25, .06], [1.2, 0], [1.06, -.04], [0, -.04]], black));
    const ring = new THREE.Mesh(new THREE.TorusGeometry(1.03, .035, 14, 120), phys({ color: 0x6d6661, metalness: 1, roughness: .25 })); ring.rotation.x = PI / 2; ring.position.y = -.05; g.add(ring);
    const eye = new THREE.Group(); eye.position.y = -.12; g.add(eye);
    const ball = new THREE.Mesh(new THREE.SphereGeometry(.74, 64, 48), phys({ color: 0x0b0b0c, roughness: .4, clearcoat: .5 })); eye.add(ball);
    const L = new THREE.Group(); L.rotation.x = .62; eye.add(L);
    const tube = new THREE.Mesh(new THREE.CylinderGeometry(.36, .4, .2, 64), black); tube.rotation.x = PI / 2; tube.position.z = .68; L.add(tube);
    const mr = new THREE.Mesh(new THREE.TorusGeometry(.34, .026, 14, 80), phys({ color: 0xb9b2ac, metalness: 1, roughness: .2 })); mr.position.z = .79; L.add(mr);
    const lens = new THREE.Mesh(new THREE.SphereGeometry(.31, 48, 32), phys({ color: 0x0a1a3a, roughness: .04, clearcoat: 1, envMapIntensity: 2.2, emissive: 0x0b2a66, emissiveIntensity: .5 })); lens.scale.z = .5; lens.position.z = .73; L.add(lens);
    const pup = new THREE.Mesh(new THREE.CircleGeometry(.12, 40), glowMat({ color: 0x010205 })); pup.position.z = .888; L.add(pup); const hl = glow(0xbfe0ff, .16, .95); hl.position.set(-.1, .11, .93); L.add(hl);
    for (let i = 0; i < 10; i++) { const a = i / 10 * PI * 2, d = new THREE.Mesh(new THREE.SphereGeometry(.022, 10, 8), glowMat({ color: 0x3b1216 })); d.position.set(Math.cos(a) * .46, Math.sin(a) * .46, .6); L.add(d); }
    const dome = new THREE.Mesh(new THREE.SphereGeometry(1, 72, 40, 0, PI * 2, PI / 2, PI / 2), phys({ color: 0x3a3a40, roughness: .03, transparent: true, opacity: .2, clearcoat: 1, envMapIntensity: 1.7, depthWrite: false })); dome.position.y = -.05; dome.renderOrder = 3; g.add(dome);
    const red = new THREE.Mesh(new THREE.SphereGeometry(.05, 20, 16), glowMat({ color: 0xff3528 })); red.position.set(.62, .16, 1.09); g.add(red); const rg = glow(0xff2a1e, 1.25, 1); rg.position.copy(red.position).z += .12; g.add(rg);
    const an = new THREE.Color(0xff4a3c), aus = new THREE.Color(0x3a1512);
    return { s, c, up(t, dt, st) { const k = st.on ? !MV ? .85 : Math.pow(.5 + .5 * Math.cos((t % 1.5) / 1.5 * PI * 2), 2.4) : 0; red.material.color.copy(aus).lerp(an, k); rg.material.opacity = k; eye.rotation.y = lerp(eye.rotation.y, st.on ? Math.sin(t * .55) * .75 * Math.min(1, MV) : 0, clamp(dt * 3)); lens.material.emissiveIntensity = st.on ? .6 : .05; } };
  },
  // Saugroboter von schräg oben: Bürsten drehen, Krümel verschwinden unter ihm
  vac() {
    const { s, c } = stage([0, 6.1, 5.2], [0, 0, .12], 24), w = new THREE.Group(); s.add(w); const g = new THREE.Group(); w.add(g); const sh = shadow(3.3, 3.3, .75); w.add(sh);
    const dark = phys({ color: 0x232120, roughness: .36, clearcoat: .8, clearcoatRoughness: .22, envMapIntensity: 1.2 }), top = phys({ color: 0x2a2725, roughness: .2, clearcoat: 1, clearcoatRoughness: .06, envMapIntensity: 1.35 });
    g.add(lathe([[0, .02], [1.1, .02], [1.2, .08], [1.22, .18], [1.2, .28], [1.13, .345], [1.06, .36], [0, .36]], dark)); const tp = lathe([[1.045, .362], [1.0, .375], [0, .378]], top); g.add(tp);
    const seam = new THREE.Mesh(new THREE.TorusGeometry(1.205, .012, 8, 140), phys({ color: 0x050505, roughness: 1 })); seam.rotation.x = PI / 2; seam.position.y = .14; g.add(seam);
    const bump = new THREE.Mesh(new THREE.TorusGeometry(1.2, .05, 14, 90, PI), phys({ color: 0x3a3634, roughness: .5, clearcoat: .4 })); bump.rotation.x = PI / 2; bump.position.y = .19; g.add(bump);
    const tw = new THREE.Group(); tw.position.set(0, .37, -.28); g.add(tw); tw.add(lathe([[0, .19], [.27, .19], [.32, .16], [.33, .1], [.33, 0]], dark)); const slit = box(.5, .035, .67, .01, glowMat({ color: 0x05211c })); slit.position.y = .1; tw.add(slit);
    const ring = new THREE.Mesh(new THREE.TorusGeometry(.4, .017, 12, 100), glowMat({ color: 0x3ef2d0 })); ring.rotation.x = PI / 2; ring.position.set(0, .385, -.28); g.add(ring); const rg = glow(0x3ef2d0, 1.5, .5); rg.position.set(0, .5, -.28); g.add(rg);
    for (const x of [-.13, .13]) { const b = lathe([[0, .025], [.07, .025], [.085, 0]], phys({ color: 0x8b8581, metalness: .8, roughness: .3 }), 32); b.position.set(x, .378, .5); g.add(b); }
    const eye = box(.44, .07, .05, .025, phys({ color: 0x05070a, roughness: .05, clearcoat: 1 })); eye.position.set(0, .22, 1.235); g.add(eye);
    const br = []; for (const x of [-.86, .86]) { const b = new THREE.Group(); b.position.set(x, .045, .93); const hub = lathe([[0, .05], [.07, .05], [.09, 0]], phys({ color: 0x2ad4b5, roughness: .4 }), 24); b.add(hub); for (let i = 0; i < 6; i++) { const a = i / 6 * PI * 2; for (let k = -1; k <= 1; k++) { const m = new THREE.Mesh(new THREE.CylinderGeometry(.008, .011, .5, 6), phys({ color: 0x3ef2d0, roughness: .5, emissive: 0x15a58b, emissiveIntensity: .7 })); m.rotation.z = PI / 2; m.position.x = .29; const p = new THREE.Group(); p.rotation.y = a + k * .1; p.add(m); b.add(p); } } w.add(b); br.push(b); g.add(b); }
    const dust = []; for (let i = 0; i < 34; i++) { const d = new THREE.Mesh(new THREE.SphereGeometry(.018 + Math.random() * .026, 8, 6), new THREE.MeshBasicMaterial({ color: [0xcdb79a, 0xe8d9c2, 0x9c8468][i % 3], transparent: true })); d.userData = { x: (Math.random() - .5) * 2.5, z: 1.1 + Math.random() * 1.7 }; d.position.y = .02; w.add(d); dust.push(d); }
    let sp = 0, a = 0, m = 0;
    return { s, c, up(t, dt, st) { sp = lerp(sp, st.on ? 1 : 0, clamp(dt * 2.4)); a += dt * sp * 9 * MT; m += dt * sp * MT; br[0].rotation.y = -a; br[1].rotation.y = a; tw.rotation.y = a * .8; g.rotation.y = Math.sin(m * .8) * .3 * MA; g.position.x = Math.sin(m * .8) * .16 * MA; g.position.z = Math.sin(m * 1.6) * .05 * MA; sh.position.x = g.position.x; const pu = st.on ? .75 + .25 * Math.min(1, MV) * Math.sin(t * 3) : .35 + .3 * Math.min(1, MV) * Math.sin(t * 1.2); ring.material.color.setRGB(.06 * pu, .95 * pu, .76 * pu); rg.material.opacity = pu * .5;
      dust.forEach((d) => { const u = d.userData; u.z -= dt * sp * .75 * MT; const near = Math.hypot(u.x - g.position.x, u.z) < 1.18; if (near) { u.k = (u.k ?? 1) - dt * 4; } else u.k = Math.min(1, (u.k ?? 0) + dt * 2); if (u.z < -.2 || (u.k <= 0 && near)) { u.z = 2.1 + Math.random() * .6; u.x = (Math.random() - .5) * 2.5; u.k = 0; } d.position.x = u.x; d.position.z = u.z; d.material.opacity = clamp(u.k) * (st.on ? .95 : .5) * clamp((2.6 - u.z) * 1.6); }); } };
  },
  // Heizkörper mit Thermostat (reine Heizungen): warme Luft steigt auf, solange geheizt wird
  heizk() {
    const { s, c } = stage([.9, .5, 8], [0, -.05, 0], 23), g = new THREE.Group(); s.add(g); g.rotation.y = -.16;
    const w = phys({ color: 0xf2f1ee, roughness: .34, clearcoat: .55, clearcoatRoughness: .3, envMapIntensity: .85 }), ch = phys({ color: 0xc9ccd0, metalness: .9, roughness: .24 }), N = 10, B = 2.7, H = 1.62;
    for (let i = 0; i < N; i++) { const r = box(B / N * .8, H, .2, .085, w); r.position.set(-B / 2 + (i + .5) * B / N, -.28, 0); g.add(r); }
    for (const y of [H / 2 - .4, -H / 2 - .16]) { const r = box(B - .1, .15, .15, .07, w); r.position.set(0, y, -.04); g.add(r); }
    const rohr = new THREE.Mesh(new THREE.CylinderGeometry(.05, .05, .5, 24), ch); rohr.position.set(B / 2 + .16, H / 2 - .62, 0); g.add(rohr); const quer = new THREE.Mesh(new THREE.CylinderGeometry(.05, .05, .3, 24), ch); quer.rotation.z = PI / 2; quer.position.set(B / 2 + .04, H / 2 - .4, 0); g.add(quer);
    const kopf = new THREE.Group(); kopf.position.set(B / 2 + .3, H / 2 - .4, .06); g.add(kopf); const k = lathe(smooth([[0, .3], [.15, .3], [.2, .24], [.2, -.2], [.16, -.28], [0, -.28]]), w); k.rotation.z = -PI / 2; kopf.add(k); const ring = new THREE.Mesh(new THREE.TorusGeometry(.2, .02, 16, 60), glowMat({ color: 0x555555 })); ring.rotation.y = PI / 2; ring.position.x = .12; kopf.add(ring);
    const sch = shadow(3.9, 1.2, .5); sch.position.set(0, -1.32, .1); g.add(sch); const warm = glow(0xff6a35, 4.6, 0); warm.position.set(0, -.2, -.5); g.add(warm); const D = [];
    for (let i = 0; i < 14; i++) { const d = glow(0xff9a55, .9, 0); d.userData = { x: -B / 2 + B * ((i * .618) % 1), p: (i * .37) % 1, v: .16 + (i % 5) * .03 }; g.add(d); D.push(d); } let o = 0, tt = 0;
    return { s, c, up(t, dt, st) { o = lerp(o, st.on ? 1 : 0, clamp(dt * 2)); tt += dt * MT; warm.material.opacity = o * (.34 + .05 * Math.sin(t * 1.4) * MA); ring.material.color.set(o > .5 ? 0xff7a3c : 0x6a6a6a); D.forEach((d) => { const u = d.userData, z = (u.p + tt * u.v) % 1; d.position.set(u.x + Math.sin(tt * 1.2 + u.p * 9) * .07 * MA, .5 + z * 1.15, .1); d.scale.set(.5 + z * .5, .9 + z * .6, 1); d.material.opacity = o * .24 * Math.sin(z * PI); }); } };
  },
  // Standgerät (mobile Klimaanlage oder Truhe): Luft kommt oben heraus
  standk() {
    const { s, c } = stage([1.5, .55, 8.2], [0, -.05, 0], 23), g = new THREE.Group(); s.add(g); g.rotation.y = -.22;
    const w = phys({ color: 0xf1f1ef, roughness: .36, clearcoat: .5, envMapIntensity: .85 }), du = phys({ color: 0x24262a, roughness: .4, clearcoat: .3 }), k = box(1.35, 2.15, 1.05, .2, w, 8); k.position.y = -.25; g.add(k); const f = box(1.02, .62, .04, .05, du); f.position.set(0, -.72, .53); g.add(f);
    for (let i = 0; i < 6; i++) { const l = box(.94, .035, .05, .015, w); l.position.set(0, -.95 + i * .09, .555); g.add(l); } const bl = box(1.0, .05, .42, .02, du); bl.position.set(0, .83, .14); g.add(bl); const kl = box(1.0, .035, .3, .015, w); kl.position.set(0, .93, .02); kl.rotation.x = .55; g.add(kl);
    const an = box(.5, .2, .03, .03, du); an.position.set(0, .4, .53); g.add(an); const pt = new THREE.Mesh(new THREE.CircleGeometry(.035, 24), glowMat({ color: 0x777777 })); pt.position.set(0, .4, .552); g.add(pt); for (const x of [-.5, .5]) for (const z of [-.35, .35]) { const r = new THREE.Mesh(new THREE.SphereGeometry(.07, 20, 14), du); r.position.set(x, -1.35, z); g.add(r); }
    const sch = shadow(2.6, 1.9, .55); sch.position.set(0, -1.41, 0); g.add(sch); const D = [], col = new THREE.Color("#58c8ff"); for (let i = 0; i < 16; i++) { const d = glow(0xffffff, .8, 0); d.userData = { x: -.42 + .84 * ((i * .618) % 1), p: (i * .37) % 1, v: .3 + (i % 4) * .05 }; g.add(d); D.push(d); } const hof = glow(0xffffff, 3.6, 0); hof.position.set(0, 1, .2); g.add(hof); let o = 0, tt = 0;
    return { s, c, up(t, dt, st) { col.lerp(new THREE.Color(st.color || "#58c8ff"), clamp(dt * 5)); o = lerp(o, st.on ? 1 : 0, clamp(dt * 2.5)); tt += dt * MT * (.6 + (st.speed ?? .5)); hof.material.color.copy(col); hof.material.opacity = o * .3; pt.material.color.copy(o > .5 ? col : new THREE.Color(0x666666)); D.forEach((d) => { const u = d.userData, z = (u.p + tt * u.v) % 1; d.material.color.copy(col); d.position.set(u.x * (1 + z * .8), .95 + z * .75, .25 + z * .9); d.scale.setScalar(.35 + z * .75); d.material.opacity = o * .3 * Math.sin(z * PI); }); } };
  },
  // Rollladen: Lamellen fahren wirklich auf und ab, dahinter Abendhimmel
  shutter() {
    const { s, c } = stage([1.15, .25, 8.2], [0, .02, 0], 24), g = new THREE.Group(); s.add(g); const W = 2.36, H = 2.5, N = 16, h = H / N;
    const wh = phys({ color: 0xf1f1f0, roughness: .38, clearcoat: .4, envMapIntensity: .8 }), qg = phys({ color: 0x6c6960, roughness: .42, metalness: .25, clearcoat: .35, envMapIntensity: .95 });
    const sky = new THREE.Mesh(new THREE.PlaneGeometry(W, H), new THREE.MeshBasicMaterial({ toneMapped: false, map: tex(768, 812, (x, w, q) => { const r = x.createLinearGradient(0, 0, 0, q); r.addColorStop(0, "#15264a"); r.addColorStop(.42, "#3f5688"); r.addColorStop(.66, "#d98a5b"); r.addColorStop(.8, "#ffbf72"); r.addColorStop(1, "#5b3a2c"); x.fillStyle = r; x.fillRect(0, 0, w, q); for (let i = 0; i < 40; i++) { x.fillStyle = `rgba(255,255,255,${Math.random() * .7})`; x.beginPath(); x.arc(Math.random() * w, Math.random() * q * .35, Math.random() * 1.7, 0, 7); x.fill(); } const m = x.createRadialGradient(560, 170, 0, 560, 170, 130); m.addColorStop(0, "rgba(255,250,225,.9)"); m.addColorStop(.25, "rgba(255,245,210,.35)"); m.addColorStop(1, "rgba(255,240,200,0)"); x.fillStyle = m; x.fillRect(400, 0, 368, 330); x.fillStyle = "#fff8e2"; x.beginPath(); x.arc(560, 170, 30, 0, 7); x.fill(); x.fillStyle = "#1c1a22"; x.beginPath(); x.moveTo(0, q); let y = 660; x.lineTo(0, y); for (let i = 0; i <= w; i += 24) x.lineTo(i, 640 + Math.sin(i * .013) * 22 + Math.sin(i * .11) * 9 + Math.random() * 9); x.lineTo(w, q); x.fill(); for (let i = 0; i < 26; i++) { x.fillStyle = ["#ffcf7a", "#ffb04d", "#ffe6b0"][i % 3]; x.globalAlpha = .5 + Math.random() * .5; x.fillRect(Math.random() * w, 700 + Math.random() * 90, 5, 6); } x.globalAlpha = 1; }) })); sky.position.z = -.12; g.add(sky);
    const gl = new THREE.Mesh(new THREE.PlaneGeometry(W, H), phys({ color: 0xffffff, transparent: true, opacity: .1, roughness: .03, envMapIntensity: 2 })); gl.position.z = -.05; g.add(gl);
    const gf = new THREE.Mesh(new THREE.PlaneGeometry(W, H), new THREE.MeshBasicMaterial({ toneMapped: false, transparent: true, opacity: 0 })); gf.position.z = -.055; gf.visible = false; g.add(gf);   // getöntes Glas oder Milchglas; klar = nichts davor
    const bar = (w, q, x, y, z = 0, d = .26, m = wh) => { const b = box(w, q, d, .045, m); b.position.set(x, y, z); g.add(b); };
    bar(.13, H + .2, -W / 2 - .01, 0, -.04, .16); bar(.13, H + .2, W / 2 + .01, 0, -.04, .16); bar(.12, H + .24, -W / 2 - .1, 0, .04, .3, qg); bar(.12, H + .24, W / 2 + .1, 0, .04, .3, qg); bar(W + .26, .16, 0, -H / 2 - .05); bar(.09, H, 0, 0, -.03, .1); bar(W + .56, .1, 0, -H / 2 - .17, .12, .5);
    const kasten = box(W + .42, .42, .52, .1, qg); kasten.position.set(0, H / 2 + .22, .1); g.add(kasten);
    const clip = new THREE.Plane(new THREE.Vector3(0, -1, 0), H / 2 + .04), sm = phys({ color: 0x6c6960, roughness: .4, metalness: .3, clearcoat: .3, clippingPlanes: [clip], envMapIntensity: 1.05 }), gap = phys({ color: 0x1c1c1b, roughness: .8, clippingPlanes: [clip] }), cur = new THREE.Group(); g.add(cur);
    for (let i = 0; i < N; i++) { const l = box(W, h * .9, .075, .032, sm, 4); l.position.set(0, H / 2 - h * (i + .5), .06); cur.add(l); const q = box(W, h * .2, .03, .01, gap, 2); q.position.set(0, H / 2 - h * (i + 1), .045); cur.add(q); }
    const end = box(W + .02, .085, .11, .03, phys({ color: 0x4f4d47, metalness: .5, roughness: .35, clippingPlanes: [clip] })); end.position.set(0, -H / 2 + .03, .06); cur.add(end);
    const licht = glow(0xffb469, 4, 0); licht.position.set(0, -.5, .5); g.add(licht); let p = null, v = 0, fa = "", ra = "", gt = ""; const ziel = (st) => clamp((st.p ?? 50) / 100);
    // eilig: fährt gerade, bekommt beim Zeichnen Vorrang (frame). Laufzeit in Sekunden für die ganze Strecke: st.auf und st.ab, sonst 3,4
    return { s, c, eilig: (st) => p != null && Math.abs(ziel(st) - p) > .0015, up(t, dt, st) { if (st.farbe && st.farbe !== fa) { fa = st.farbe; for (const m of [sm, qg]) m.color.set(fa); end.material.color.set(fa).multiplyScalar(.72); } if (st.rahmen && st.rahmen !== ra) { ra = st.rahmen; wh.color.set(ra); } if ((st.glas || "") !== gt) { gt = st.glas || ""; gf.visible = !!gt; if (gt) { gf.material.color.set(gt); gf.material.opacity = glasDicht(gt); } } const z = ziel(st); if (p == null) p = z;
      for (let n = Math.max(1, Math.ceil(dt / .012)), h = dt / n; n--;) {   // sanft anfahren, gleichmäßig fahren, sanft bremsen
        const d = z - p, voll = 1 / Math.max(2, (d > 0 ? st.auf : st.ab) || 3.4), zug = voll / .5, will = Math.sign(d) * Math.min(voll, Math.sqrt(2 * zug * Math.abs(d)));
        v += Math.max(-zug * 1.6 * h, Math.min(zug * 1.6 * h, will - v)); if (Math.abs(d) < .0015 && Math.abs(v) < voll * .25) { p = z; v = 0; break; } p = clamp(p + v * h);
      }
      st.now = Math.round(p * 100); st.moving = p !== z; cur.position.y = p * (H - .1); licht.material.opacity = .04 + p * .1; } };
  },
  // Plattenspieler
  vinyl() {
    const { s, c } = stage([0, 5.4, 5.6], [0, 0, .05], 24), g = new THREE.Group(); s.add(g); s.add(shadow(3.4, 3.4, .7));
    const disc = new THREE.Group(); disc.position.y = .1; g.add(disc);
    const rill = tex(1024, 1024, (x) => { x.fillStyle = "#0b0a0a"; x.fillRect(0, 0, 1024, 1024); for (let r = 205; r < 505; r += 2.6) { x.strokeStyle = `rgba(255,255,255,${.035 + Math.random() * .075})`; x.lineWidth = 1; x.beginPath(); x.arc(512, 512, r, 0, 7); x.stroke(); } for (const r of [285, 372, 448]) { x.strokeStyle = "rgba(0,0,0,.9)"; x.lineWidth = 5; x.beginPath(); x.arc(512, 512, r, 0, 7); x.stroke(); } });
    const pl = new THREE.Mesh(new THREE.CylinderGeometry(1.3, 1.3, .045, 140), [phys({ color: 0x0a0a0a, roughness: .3 }), phys({ map: rill, roughness: .34, clearcoat: .5 }), phys({ color: 0 })]); disc.add(pl);
    const lab = new THREE.Mesh(new THREE.CircleGeometry(.5, 80), new THREE.MeshStandardMaterial({ roughness: .6 })); lab.rotation.x = -PI / 2; lab.position.y = .026; disc.add(lab);
    const lab0 = lab.material.map = tex(512, 512, (x) => { const q = x.createLinearGradient(0, 0, 512, 512); q.addColorStop(0, "#ffb066"); q.addColorStop(.5, "#c9522a"); q.addColorStop(1, "#1c7d6f"); x.fillStyle = q; x.fillRect(0, 0, 512, 512); x.strokeStyle = "rgba(255,255,255,.28)"; x.lineWidth = 3; for (const r of [120, 170, 232]) { x.beginPath(); x.arc(256, 256, r, 0, 7); x.stroke(); } });
    const shine = new THREE.Mesh(new THREE.RingGeometry(.52, 1.28, 140), new THREE.MeshBasicMaterial({ transparent: true, depthWrite: false, toneMapped: false, map: tex(1024, 1024, (x) => { const q = x.createConicGradient(.5, 512, 512); [[0, 0], [.06, .5], [.13, 0], [.3, 0], [.38, .22], [.46, 0], [.56, 0], [.63, .42], [.7, 0], [.86, 0], [.9, .16], [.96, 0], [1, 0]].forEach(([a, b]) => q.addColorStop(a, `rgba(255,250,244,${b})`)); x.fillStyle = q; x.fillRect(0, 0, 1024, 1024); }) })); shine.rotation.x = -PI / 2; shine.position.y = .127; g.add(shine);
    const pin = new THREE.Mesh(new THREE.CylinderGeometry(.03, .035, .12, 20), phys({ color: 0xe6e0da, metalness: 1, roughness: .2 })); pin.position.y = .16; g.add(pin);
    const arm = new THREE.Group(); arm.position.set(1.42, .22, -1.02); g.add(arm); const me = phys({ color: 0xd9d2cb, metalness: 1, roughness: .22 }); arm.add(lathe([[0, .12], [.14, .12], [.17, .06], [.17, -.16]], me, 48)); const ro = new THREE.Mesh(new THREE.CylinderGeometry(.022, .022, 1.62, 16), me); ro.rotation.x = PI / 2; ro.position.set(0, .07, .8); arm.add(ro); const kopf = box(.11, .06, .26, .02, phys({ color: 0x171514, roughness: .4 })); kopf.position.set(0, .03, 1.62); arm.add(kopf);
    let sp = 0, ar = 0, key = null;
    return { s, c, up(t, dt, st) { if (!st.cover && key) { key = null; lab.material.map = lab0; lab.material.needsUpdate = true; } if (st.cover && st.cover !== key) { key = st.cover; const m = new THREE.CanvasTexture(st.cover); m.colorSpace = THREE.SRGBColorSpace; m.anisotropy = 8; lab.material.map = m; lab.material.needsUpdate = true; } sp = lerp(sp, st.on ? 1 : 0, clamp(dt * 1.8)); disc.rotation.y -= dt * sp * 2.2 * MT; ar = lerp(ar, st.on ? .52 + (st.pos ?? .3) * .22 : .06, clamp(dt * 2)); arm.rotation.y = -ar; arm.position.y = .22 + (st.on ? Math.sin(t * 5) * .003 * MA : .03); } };
  },
  // Türschloss: Knauf dreht, Ring grün oder rot
  lock() {
    const { s, c } = stage([1.5, .3, 6.4], [0, 0, 0], 23), g = new THREE.Group(); s.add(g);
    const al = phys({ color: 0x2b2826, metalness: .75, roughness: .32, clearcoat: .5 }), k = box(1.16, 2.3, .42, .2, al, 8); g.add(k); const gl = box(1.0, 2.14, .05, .025, phys({ color: 0x0b0a0a, roughness: .06, clearcoat: 1, envMapIntensity: 1.3 }), 5); gl.position.z = .2; g.add(gl);
    const kn = new THREE.Group(); kn.position.set(0, -.42, .24); g.add(kn); const m = lathe([[0, .38], [.36, .38], [.42, .34], [.44, .26], [.44, 0]], phys({ color: 0x8f8882, metalness: 1, roughness: .24 })); m.rotation.x = PI / 2; kn.add(m); const gr = box(.12, .72, .14, .05, phys({ color: 0xd9d3cc, metalness: 1, roughness: .18 })); gr.position.z = .42; kn.add(gr);
    const ring = new THREE.Mesh(new THREE.TorusGeometry(.5, .02, 12, 100), glowMat({})); ring.position.set(0, -.42, .245); g.add(ring); const rg = glow(0xffffff, 1.9, .6); rg.position.set(0, -.42, .3); g.add(rg);
    const led = new THREE.Mesh(new THREE.PlaneGeometry(.42, .42), glowMat({ transparent: true, map: tex(128, 128, (x) => { x.strokeStyle = "#fff"; x.lineWidth = 9; x.lineCap = "round"; x.beginPath(); x.roundRect(30, 58, 68, 50, 12); x.moveTo(44, 58); x.lineTo(44, 42); x.arc(64, 42, 20, PI, 0); x.lineTo(84, 58); x.stroke(); }) })); led.position.set(0, .6, .235); g.add(led); let r = 0; const col = new THREE.Color();
    return { s, c, up(t, dt, st) { r = lerp(r, st.locked ? 0 : 1, clamp(dt * 4)); kn.rotation.z = r * PI / 2; col.set(0x3ef2d0).lerp(new THREE.Color(0xff5a4a), r); ring.material.color.copy(col); led.material.color.copy(col); rg.material.color.copy(col); rg.material.opacity = .4 + .22 * MA * Math.sin(t * 1.8); } };
  },
  // Weißer Lautsprecher, pulsiert mit der Musik
  speaker() {
    const { s, c } = stage([1.7, .75, 6.6], [0, -.02, 0], 23), g = new THREE.Group(); s.add(g); const sh = shadow(3, 2.2, .7); sh.position.y = -1.2; s.add(sh);
    g.add(box(1.5, 2.36, 1.25, .22, phys({ color: 0xf0efec, roughness: .4, clearcoat: .4, envMapIntensity: .82 }), 8)); const t1 = tex(512, 840, (x, w, h) => { x.fillStyle = "#d9d7d2"; x.fillRect(0, 0, w, h); x.fillStyle = "#77736d"; for (let a = 5; a < h; a += 10) for (let b = (a / 10 & 1) ? 5 : 10; b < w; b += 10) { x.beginPath(); x.arc(b, a, 2.7, 0, 7); x.fill(); } });
    const gr = box(1.32, 2.0, .06, .028, phys({ map: t1, roughness: .7 }), 4); gr.position.set(0, -.04, .62); g.add(gr); const ringe = [0, 1, 2].map(() => { const m = new THREE.Mesh(new THREE.TorusGeometry(.5, .012, 10, 90), glowMat({ color: 0x3ef2d0, transparent: true })); m.position.set(0, -.3, .7); g.add(m); return m; }); const l = glow(0xffffff, .18, .9); l.position.set(0, 1.03, .68); g.add(l);
    return { s, c, up(t, dt, st) { ringe.forEach((m, i) => { const k = ((t * .55 + i / 3) % 1); m.scale.setScalar(.5 + k * 1.7); m.material.opacity = st.on ? (1 - k) * .7 * (st.vol ?? .5) * 1.6 * Math.min(1, MV) : 0; }); g.scale.setScalar(1 + (st.on ? Math.max(0, Math.sin(t * 6)) * .008 * MA : 0)); } };
  },
  // Home Guard: Glaskuppel mit kreisendem Licht (türkis = wacht, rot = Alarm, dunkel = aus)
  siren() {
    const { s, c } = stage([2.2, 1.9, 6.4], [0, -.05, 0], 25), g = new THREE.Group(); s.add(g); const sh = shadow(3.6, 3, .7); sh.position.y = -1.12; s.add(sh);
    const weiss = phys({ color: 0xf0ede8, roughness: .3, clearcoat: .7, envMapIntensity: .85 }); g.add(lathe(smooth([[0, -.4], [1.0, -.4], [1.16, -.5], [1.24, -.78], [1.24, -1.0], [1.12, -1.08], [0, -1.08]]), weiss));
    const ring = new THREE.Mesh(new THREE.TorusGeometry(1.06, .035, 14, 120), glowMat({ color: 0x3ef2d0 })); ring.rotation.x = PI / 2; ring.position.y = -.42; g.add(ring);
    const kern = new THREE.Group(); kern.position.y = -.4; g.add(kern); const metall = phys({ color: 0xd8dde0, metalness: 1, roughness: .16 }), fuss = new THREE.Mesh(new THREE.CylinderGeometry(.2, .3, .3, 40), metall); fuss.position.y = .14; kern.add(fuss);
    const sp = new THREE.Mesh(new THREE.SphereGeometry(.42, 40, 24, 0, PI), metall.clone()); sp.material.side = THREE.DoubleSide; sp.position.y = .52; kern.add(sp); const birne = new THREE.Mesh(new THREE.SphereGeometry(.17, 28, 20), glowMat({ color: 0x3ef2d0 })); birne.position.set(0, .52, .12); kern.add(birne);
    const strahl = [0, 1].map((i) => { const m = new THREE.Mesh(new THREE.PlaneGeometry(4.6, 2.2), glowMat({ transparent: true, opacity: 0, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending, map: tex(256, 128, (x) => { const q = x.createLinearGradient(0, 0, 256, 0); q.addColorStop(0, "rgba(255,255,255,.95)"); q.addColorStop(1, "rgba(255,255,255,0)"); x.fillStyle = q; x.beginPath(); x.moveTo(0, 60); x.lineTo(256, 4); x.lineTo(256, 124); x.lineTo(0, 68); x.fill(); }) })); m.position.x = 2.3; const h = new THREE.Group(); h.rotation.y = -PI / 2 + (i ? .05 : -.05); h.position.y = .52; h.add(m); kern.add(h); return m; });
    const glas = new THREE.Mesh(new THREE.SphereGeometry(1.02, 64, 40, 0, PI * 2, 0, PI * .56), phys({ color: 0x9ff5e6, transparent: true, opacity: .2, roughness: .05, clearcoat: 1, envMapIntensity: 1.7, side: THREE.DoubleSide, depthWrite: false })); glas.scale.y = 1.16; glas.position.y = -.28; g.add(glas);
    const gl = glow("#3ef2d0", 5, 0); gl.position.set(0, .2, .4); s.add(gl); let a = 0, w = 0; const T = new THREE.Color(0x3ef2d0), RO = new THREE.Color(0xff3b2c), D = new THREE.Color(0x35403d), col = new THREE.Color();
    return { s, c, up(t, dt, st) { a = lerp(a, st.on ? 1 : 0, clamp(dt * 3)); w += dt * (st.alarm ? 7 : 1.5) * a * MT; kern.rotation.y = w; col.copy(st.alarm ? RO : T); gl.material.color.copy(col); glas.material.color.copy(D).lerp(col, .25 + a * .6); birne.material.color.copy(D).lerp(col, a); ring.material.color.copy(D).lerp(col, a * (.8 + .2 * Math.sin(t * 2))); const v = .5 + .5 * Math.cos(w); gl.material.opacity = a * (.2 + .5 * v * v); strahl.forEach((m) => { m.material.color.copy(col); m.material.opacity = a * .34; }); } };
  },
  // Handy: Ringe laufen über den Bildschirm wie bei einem Anruf
  phone() {
    const { s, c } = stage([-1.9, .5, 6.6], [0, -.02, 0], 24), g = new THREE.Group(); s.add(g); const sh = shadow(2.6, 1.8, .6); sh.position.y = -1.42; s.add(sh);
    g.add(box(1.36, 2.76, .15, .07, phys({ color: 0x8f8a85, metalness: 1, roughness: .22 }), 8)); const x2 = cv(300, 620, () => {}), q = x2.getContext("2d"), map = new THREE.CanvasTexture(x2); map.colorSpace = THREE.SRGBColorSpace;
    const bild = new THREE.Mesh(new THREE.PlaneGeometry(1.26, 2.62), glowMat({ map })); bild.position.z = .078; g.add(bild); const glas = new THREE.Mesh(new THREE.PlaneGeometry(1.26, 2.62), phys({ color: 0, transparent: true, opacity: .13, roughness: .04, clearcoat: 1, envMapIntensity: 1.4 })); glas.position.z = .082; g.add(glas); const gl = glow("#3ef2d0", 5, .25); gl.position.z = -.6; s.add(gl); let z = 0;
    const mal = (t) => { const h = q.createLinearGradient(0, 0, 300, 620); h.addColorStop(0, "#3a2417"); h.addColorStop(.5, "#241711"); h.addColorStop(1, "#0f3a34"); q.fillStyle = h; q.fillRect(0, 0, 300, 620); q.lineWidth = 3; for (let i = 0; i < 3; i++) { const k = (t * .42 + i / 3) % 1; q.strokeStyle = `rgba(62,242,208,${(1 - k) * .75})`; q.beginPath(); q.arc(150, 250, 48 + k * 110, 0, 7); q.stroke(); } const m = q.createLinearGradient(100, 200, 200, 300); m.addColorStop(0, "#8dffeb"); m.addColorStop(1, "#1fc7ab"); q.fillStyle = m; q.beginPath(); q.arc(150, 250, 48, 0, 7); q.fill(); q.strokeStyle = "#07211c"; q.lineWidth = 7; q.lineCap = q.lineJoin = "round"; q.beginPath(); q.moveTo(127, 252); q.lineTo(150, 230); q.lineTo(173, 252); q.moveTo(134, 248); q.lineTo(134, 272); q.lineTo(166, 272); q.lineTo(166, 248); q.stroke(); q.fillStyle = "rgba(255,255,255,.9)"; q.beginPath(); q.roundRect(80, 428, 140, 12, 6); q.fill(); q.fillStyle = "rgba(255,255,255,.4)"; q.beginPath(); q.roundRect(105, 454, 90, 9, 5); q.fill(); q.fillStyle = "#000"; q.beginPath(); q.roundRect(108, 18, 84, 22, 11); q.fill(); map.needsUpdate = true; };
    return { s, c, up(t) { if (t - z > .05) { z = t; mal(MV ? t : 0); } g.rotation.y = .1 + Math.sin(t * .5) * .1 * MA; g.rotation.z = -.05; } };
  },
  // Fernseher: flacher Schirm, Bild leuchtet und wechselt langsam die Farbe
  tv() {
    const { s, c } = stage([1.5, .5, 7.4], [0, -.05, 0], 27), g = new THREE.Group(); s.add(g); const sh = shadow(4.2, 1.8, .6); sh.position.y = -1.36; s.add(sh);
    g.add(box(3.7, 2.14, .09, .035, phys({ color: 0x121314, roughness: .28, clearcoat: .9, envMapIntensity: .9 }))); const mat = new THREE.ShaderMaterial({ uniforms: { t: { value: 0 }, a: { value: 0 } }, vertexShader: "varying vec2 v; void main(){ v = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }",
      fragmentShader: "varying vec2 v; uniform float t, a; void main(){ vec3 A = mix(vec3(.05,.32,.42), vec3(.62,.24,.12), .5+.5*sin(t*.21)), B = mix(vec3(.95,.62,.3), vec3(.2,.85,.75), .5+.5*sin(t*.17+1.4)); float w = .5+.5*sin(v.x*5.+t*.6+sin(v.y*4.-t*.4)*1.6); vec3 c = mix(A, B, w*smoothstep(0.,1.,v.y*.8+.1)); float h = smoothstep(.36,.34,v.y+.05*sin(v.x*9.)+.03*sin(v.x*21.)); c = mix(c, vec3(.03,.05,.06), h*.85); gl_FragColor = vec4(mix(vec3(.012,.014,.016), c, a), 1.); }" });
    const bild = new THREE.Mesh(new THREE.PlaneGeometry(3.54, 1.98), mat); bild.position.z = .048; g.add(bild); const glas = new THREE.Mesh(new THREE.PlaneGeometry(3.54, 1.98), phys({ color: 0, transparent: true, opacity: .16, roughness: .06, clearcoat: 1, envMapIntensity: 1.3 })); glas.position.z = .052; g.add(glas);
    const metall = phys({ color: 0x55585b, metalness: .9, roughness: .35 }); for (const x of [-1.05, 1.05]) { const f = box(.09, .3, .5, .03, metall); f.position.set(x, -1.2, 0); g.add(f); } const gl = glow("#5fd8d0", 6.4, 0); gl.position.z = -.5; s.add(gl); let a = 0;
    return { s, c, up(t, dt, st) { a = lerp(a, st.on ? 1 : 0, clamp(dt * 3)); mat.uniforms.t.value += dt * MT; mat.uniforms.a.value = a; gl.material.opacity = a * .5; g.rotation.y = Math.sin(t * .35) * .05 * MA; } };
  },
  // Tischkalender: Blatt mit dem heutigen Datum. Das Blatt hebt sich leicht, am Tageswechsel blättert es um.
  kal() {
    const { s, c } = stage([1.7, .75, 6.6], [0, -.05, 0], 26), g = new THREE.Group(); s.add(g); const sh = shadow(3.4, 2.2, .6); sh.position.y = -1.32; s.add(sh);
    const dunkel = phys({ color: 0x232527, roughness: .34, clearcoat: .8, envMapIntensity: .95 }), papier = phys({ color: 0xf3efe8, roughness: .82, envMapIntensity: .7 }), silber = phys({ color: 0xd9dcde, metalness: 1, roughness: .22 });
    const fuss = box(2.34, .16, 1.3, .06, dunkel); fuss.position.set(0, -1.24, -.2); g.add(fuss); const wand = box(2.3, 2.5, .12, .06, dunkel); wand.position.set(0, -.02, -.2); g.add(wand);
    const block = box(2.06, 2.02, .22, .03, papier); block.position.set(0, -.2, -.05); g.add(block); for (let i = 0; i < 3; i++) { const k = box(2.05 - i * .012, 2 - i * .01, .012, .004, papier, 2); k.position.set((i - 1) * .012, -.215 - i * .012, .064 + i * .012); g.add(k); }
    const kopf = box(2.12, .5, .3, .07, phys({ color: 0x1fb9a1, roughness: .3, clearcoat: 1, envMapIntensity: 1 })); kopf.position.set(0, .98, -.03); g.add(kopf);
    for (const x of [-.62, .62]) { const r = new THREE.Mesh(new THREE.TorusGeometry(.17, .034, 14, 48), silber); r.rotation.y = PI / 2; r.position.set(x, 1.24, -.03); g.add(r); const l = new THREE.Mesh(new THREE.CylinderGeometry(.062, .062, .03, 24), dunkel); l.rotation.x = PI / 2; l.position.set(x, 1.08, .115); g.add(l); }
    const bild = cv(620, 620, () => {}), X = bild.getContext("2d"), t = new THREE.CanvasTexture(bild); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8;
    const mal = (z) => { X.fillStyle = "#f7f3ec"; X.fillRect(0, 0, 620, 620); const v = X.createLinearGradient(0, 0, 0, 620); v.addColorStop(0, "rgba(120,100,80,.16)"); v.addColorStop(.16, "rgba(255,255,255,0)"); X.fillStyle = v; X.fillRect(0, 0, 620, 620); X.textAlign = "center"; const F = '-apple-system,BlinkMacSystemFont,"Segoe UI",Roboto,sans-serif', passt = (txt, gr, st, y, f) => { let n = gr; do { X.font = `${st} ${n}px ${F}`; n -= 4; } while (X.measureText(txt).width > 560 && n > 24); X.fillStyle = f; X.fillText(txt, 310, y); };
      passt(z.wt || "", 66, 600, 112, z.fest ? "#d06a1c" : "#128a78"); passt(z.tag || "", 356, 300, 432, "#24272a"); passt(z.mon || "", 58, 500, 548, "#6b6660"); t.needsUpdate = true; };
    const N = 18, geo = new THREE.PlaneGeometry(2.03, 1.94, 1, N), pos = geo.attributes.position, blatt = new THREE.Mesh(geo, phys({ map: t, roughness: .8, side: THREE.DoubleSide, envMapIntensity: .6 })); blatt.position.set(0, .755, .112); g.add(blatt);
    // Das Blatt hängt oben fest und biegt sich nach unten hin nach vorn (w = Winkel am unteren Rand)
    const biege = (w) => { let y = 0, z = 0; for (let i = 0; i <= N; i++) { const a = w * (i / N) ** 1.4; if (i) { y -= Math.cos(a) * 1.94 / N; z += Math.sin(a) * 1.94 / N; } for (const j of [0, 1]) pos.setXYZ(i * 2 + j, j ? 1.015 : -1.015, y, z); } pos.needsUpdate = true; geo.computeVertexNormals(); };
    const gl = glow("#ffab45", 3.2, 0); gl.position.set(0, .05, -.6); gl.material.depthTest = true; s.add(gl); let sig = "", um = 0, an = 0;
    return { s, c, up(tt, dt, st) {
      const k = [st.wt, st.tag, st.mon, st.fest].join("|"); if (k !== sig) { if (sig && MV) um = 1; else mal(st); sig = k; }
      let w = .05 + (.035 + .03 * Math.sin(tt * .8)) * Math.max(0, Math.sin(tt * .23)) * MA * 2; if (um > 0) { const v = um; um = Math.max(0, um - dt * 1.3); if (v > .5 && um <= .5) mal(st); w = um > .5 ? .05 + (1 - um) * 2 * 2.7 : .05 + um * 2 * .5; } biege(w);
      an = lerp(an, st.fest ? 1 : st.on ? .45 : 0, clamp(dt * 3)); gl.material.opacity = an * .8; g.rotation.y = -.1 + Math.sin(tt * .32) * .05 * MA; } };
  },
  // Steckdose mit Leuchtring
  plug() {
    const { s, c } = stage([1.5, .6, 6.2], [0, 0, 0], 25), g = new THREE.Group(); s.add(g); const w = phys({ color: 0xf2f0ec, roughness: .32, clearcoat: .6, envMapIntensity: .85 }); g.add(box(2.1, 2.1, .2, .1, w, 7));
    const rand = new THREE.Mesh(new THREE.TorusGeometry(.76, .05, 18, 90), w); rand.position.z = .12; g.add(rand); const topf = lathe([[0, 0], [.7, 0], [.72, .04], [.72, .16]], phys({ color: 0xdedbd5, roughness: .5, side: THREE.DoubleSide })); topf.rotation.x = PI / 2; topf.position.z = -.02; g.add(topf);
    const dk = phys({ color: 0x17181a, roughness: .6 }); for (const x of [-.27, .27]) { const l = new THREE.Mesh(new THREE.CylinderGeometry(.085, .085, .06, 28), dk); l.rotation.x = PI / 2; l.position.set(x, 0, .1); g.add(l); } const mm = phys({ color: 0xc9b27a, metalness: 1, roughness: .3 }); for (const y of [-.6, .6]) { const m = box(.2, .09, .12, .02, mm); m.position.set(0, y, .1); g.add(m); }
    const rm = glowMat({ color: 0x3ef2d0, transparent: true, opacity: 0 }), ring = new THREE.Mesh(new THREE.TorusGeometry(.88, .028, 12, 110), rm); ring.position.z = .115; g.add(ring); const gl = glow("#3ef2d0", 4.6, 0); gl.position.z = .2; s.add(gl); const sh = shadow(2.6, 1.4, .5); sh.position.y = -1.3; s.add(sh); let a = 0;
    return { s, c, up(t, dt, st) { a = lerp(a, st.on ? 1 : 0, clamp(dt * 4)); rm.opacity = a * (.86 + .14 * Math.min(1, MV) * Math.sin(t * 2.2)); gl.material.opacity = a * .34; g.rotation.y = -.12 + Math.sin(t * .4) * .06 * MA; } };
  },
  // Bett mit Motor-Lattenrost: Kopf- und Fußteil heben sich beim Fahren
  bed() {
    const { s, c } = stage([3.9, 2.5, 6.2], [0, -.1, 0], 27), g = new THREE.Group(); s.add(g); const sh = shadow(5, 3.4, .7); sh.position.y = -.9; s.add(sh); const holz = phys({ color: 0x6b4a33, roughness: .55, clearcoat: .25 }), weiss = phys({ color: 0xece7df, roughness: .85, sheen: .6 }), decke = phys({ color: 0x2f8f80, roughness: .9, sheen: .8 });
    const ra = box(3.7, .3, 1.9, .08, holz); ra.position.y = -.55; g.add(ra); const kb = box(.16, 1.2, 1.95, .07, holz); kb.position.set(-1.86, -.15, 0); g.add(kb); const kopf = new THREE.Group(); kopf.position.set(-.55, -.32, 0); g.add(kopf); const k1 = box(1.25, .26, 1.78, .11, weiss); k1.position.x = -.6; kopf.add(k1); const ki = box(.5, .2, 1.3, .1, weiss); ki.position.set(-.88, .2, 0); kopf.add(ki);
    const mi = box(1.1, .26, 1.78, .11, weiss); mi.position.set(0, -.32, 0); g.add(mi); const fu = new THREE.Group(); fu.position.set(.5, -.32, 0); g.add(fu); const f1 = box(1.3, .26, 1.78, .11, weiss); f1.position.x = .62; fu.add(f1); const d1 = box(1.36, .3, 1.84, .13, decke); d1.position.set(.6, .06, 0); fu.add(d1); const d2 = box(1.1, .3, 1.84, .13, decke); d2.position.set(.02, -.26, 0); g.add(d2); let h = .5;
    return { s, c, up(t, dt, st) { const z = st.dir ? (st.dir > 0 ? 1 : 0) : st.p != null ? st.p / 100 : .45; h = lerp(h, z, clamp(dt * .9)); kopf.rotation.z = -h * .85; fu.rotation.z = h * .3; g.rotation.y = Math.sin(t * .3) * .05 * MA; } };
  },
};
const MEHR = mehr({ THREE, PI, lerp, clamp, tex, phys, glowMat, glow, shadow, box, lathe, smooth, stage, B: { get V() { return MV; }, get T() { return MT; }, get A() { return MA; } } }); Object.assign(MAKE, MEHR.arten);   // weitere Bilder: bilder3d.js
const live = new Map(), pool = {};
export const KINDS = Object.keys(MAKE);
// Bild anmelden: <canvas> + Art + Funktion, die den Zustand liefert. Fertige Modelle werden wiederverwendet (sonst wächst der Speicher).
export function attach(cv2, kind, state) { release(cv2); const d = pool[kind]?.pop() || MAKE[kind](); live.set(cv2, { d, kind, state, x: cv2.getContext("2d"), w: 0 }); }
// Bilder aus der Sammlung: jeder Eintrag wird zur Art „f_<id>“. Ändert er sich, zeichnen laufende Karten gleich den neuen Stand
const SAMML = new Map(), TEX = new Map(), LADER = new THREE.TextureLoader();
function textur(q) { let t = TEX.get(q); if (!t) { t = typeof q === "string" ? LADER.load(q) : new THREE.CanvasTexture(q); t.premultiplyAlpha = true; t.anisotropy = 8; TEX.set(q, t); } return t; }
export function sammlung(liste) {
  const da = new Set(liste.map((e) => "f_" + e.id)); for (const [k] of SAMML) if (!da.has(k)) { SAMML.delete(k); weg(k); delete MAKE[k]; }
  for (const e of liste) { const k = "f_" + e.id; if (SAMML.get(k)?.v === e.v) continue; SAMML.set(k, e); weg(k); MAKE[k] = () => MEHR.foto(e, textur(e.quelle)); for (const [c, x] of live) if (x.kind === k) { frei(x.d); x.d = MAKE[k](); x.sig = ""; } }
  const q = new Set([...SAMML.values()].map((e) => e.quelle)); for (const [k, t] of TEX) if (!q.has(k)) { TEX.delete(k); t.dispose(); }
}
const frei = (d) => d.s.traverse((o) => { o.geometry?.dispose(); for (const m of [].concat(o.material || [])) { if (!o.isSprite && m.map && m.map !== SHADOW) m.map.dispose(); m.dispose(); } });
const weg = (k) => { for (const d of pool[k] || []) frei(d); delete pool[k]; };
function release(c) { const e = live.get(c); if (!e) return; live.delete(c); if (e.kind !== "shutter") (pool[e.kind] ||= []).push(e.d); else e.d.s.traverse((o) => { o.geometry?.dispose(); for (const m of [].concat(o.material || [])) { m.map?.dispose(); m.dispose(); } }); }
export const stand = (c) => live.get(c)?.state();   // Zustand eines Bildes (für die Prüfung)
export function detachAll(root) { for (const c of [...live.keys()]) if (!root || root.contains(c)) release(c); }
let T0 = performance.now(), cost = 0, due = 0, bildtakt = 16, vorher = 0, platz = 0, rest = 0, reihe = 0;
export function frame() {
  const now = performance.now(), ab = now - vorher; vorher = now; if (ab < 200) bildtakt += (ab - bildtakt) * .12; if (!live.size || R.getContext().isContextLost()) return;
  const t = (now - T0) / 1000, da = []; let n = 0;
  for (const [c, e] of live) {
    if (!c.isConnected) { release(c); continue; }
    const r = c.getBoundingClientRect(); if (!r.width || r.bottom < -40 || r.top > innerHeight + 40) continue; da.push([c, e]);
  }
  // Fährt ein Rollladen, wird er in jedem Bild gemalt. Die anderen Karten kommen reihum dran, so viele, wie das Gerät flüssig schafft.
  const eilig = da.filter(([, e]) => e.d.eilig?.(e.state())); let L = da;
  if (eilig.length) {
    const andere = da.filter((x) => !eilig.includes(x)); if (!rest) platz = Math.min(andere.length, 2); platz = bildtakt > 20 ? Math.max(.25, platz * .94) : Math.min(andere.length, platz + .04);
    rest += platz; const m = Math.min(andere.length, Math.floor(rest)); rest = Math.max(.001, rest - Math.floor(rest)); L = [...eilig]; for (let i = 0; i < m; i++) L.push(andere[(reihe + i) % andere.length]); reihe += m;
  } else { rest = 0; if (now < due) return; }
  for (const [c, e] of L) {
    const dt = Math.min(.12, t - (e.t ?? t)); e.t = t;
    const { d } = e, q = Math.min(cost > 14 ? 1.25 : 2, devicePixelRatio || 1), w = Math.min(SIZE, Math.round(c.clientWidth * q)), h = Math.min(SIZE, Math.round(c.clientHeight * q)); if (!w || !h) continue; if (c.width !== w || c.height !== h) { c.width = w; c.height = h; }
    const a = w / h; d.c.aspect = a; const B = d.c.userData.base ||= d.c.fov, want = +(c.dataset.fit || 1); d.c.fov = a >= want ? B : 2 * Math.atan(Math.tan(B * PI / 360) * want / a) * 180 / PI; d.c.updateProjectionMatrix();
    const st = e.state(), mv = +(c.dataset.mv ?? 50); bewegung(mv);
    if (!mv) {   // Bewegung aus: nach einem Zustandswechsel noch fertig malen, danach nur einmal pro Sekunde – das schont Tablets
      let k = w + "," + h; for (const n in st) if (n !== "pos") k += "," + (typeof st[n] === "object" ? !!st[n] : st[n]); if (k !== e.sig) { e.sig = k; e.seit = now; } else if (now - e.seit > 5000 && now - e.zuletzt < 1000) continue; e.zuletzt = now; }
    d.up(t, dt, st); R.setViewport(0, 0, w, h); R.setScissor(0, 0, w, h); R.setScissorTest(true); R.clear(); R.render(d.s, d.c); e.x.clearRect(0, 0, w, h); e.x.drawImage(R.domElement, 0, SIZE - h, w, h, 0, 0, w, h); n++;
  }
  const ms = performance.now() - now; if (n && !eilig.length) cost = cost ? cost * .92 + ms * .08 : ms; due = now + (cost > 30 ? cost * 3 : cost > 9 ? 40 : cost > 5 ? 25 : 0);
}
