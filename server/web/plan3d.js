// Home Control – © 2026 Niko.T (github.com/niko-apps) · MIT-Lizenz
// Home Control – 3D-Haus wie ein Architektur-Modell: das ganze Gebäude auf seinem Grundstück. Antippen öffnet
// Erdgeschoss, Keller oder Außenbereich (das Obere hebt sich weg). Räume mit Licht leuchten warm, Schilder zeigen
// Temperatur/Feuchte. Geräte lassen sich per Ziehen & Ablegen innen und außen platzieren. Läuft komplett lokal (three.js).
// Benutzung:  const v = await (await import("./plan3d.js")).mount(el, { load, onRoom, onToggle, onPlace, onUnplace });
import * as THREE from "./vendor/three-0.187/three.module.js";
import { OrbitControls } from "./vendor/three-0.187/OrbitControls.js";
import { furnish, largestRect, roomType, FURN_CATALOG, FURN_COLORS, makePiece, applyLook, furnName } from "./furniture3d.js";
import { H, M, box, flat, facade, openingsFor, buildSite, buildUpper, glowSprite, buildFences, defaultFences, fenceLengths, fenceAt, FENCE_TYPES, buildItems, defaultItems, defaultBins, itemDefaults, ITEM_TYPES, ROOF_COLORS, ROOF_ITEMS, SHUTTER_COLORS, FRAME_COLORS, GLASS_COLORS, DOOR_COLORS, WALLS, DECKUNG, FLACH_DECKUNG, DACHFORMEN, MIT_GAUBE, setFotos, wandFarbe, setLook, echteOG, buildNachbarn, buildingOf, defaultRoofItems, siteBounds } from "./site3d.js";

const WALL_T = 0.1;
const LIFT = 18;                 // so weit hebt sich ein Stockwerk beim Öffnen
const C = { lamp: 0xffa955, person: 0xe0894d, inner: 0x34363d, innerTop: 0x8d8f97 };
const ICON = { light: "💡", switch: "🔌", cover: "🪟", media_player: "🔊", fan: "🌀", climate: "❄️", camera: "📷", lock: "🔒",
  binary_sensor: "📡", sensor: "🌡️", vacuum: "🧹", alarm_control_panel: "🛡️", input_boolean: "🔘", siren: "🚨", button: "🔘", valve: "🚰" };
const SWITCHABLE = /^(light|switch|fan|input_boolean|cover|media_player)$/;
const ON = ["on", "open", "playing", "heat", "cool", "auto", "dry", "fan_only", "heat_cool", "unlocked", "recording", "streaming"];
export const iconFor = (domain) => ICON[domain] || "•";

export async function mount(el, { load, onRoom, onToggle, onPlace, onUnplace, onFurniture, onFences, onItems, onLock, onHouse, onFloorMat, onStart, onPhoto, photoUrl } = {}) {
  el.classList.add("p3d");
  el.innerHTML = "";
  const canvasBox = div("p3d-canvas"), labels = div("p3d-labels"), rail = div("p3d-rail"), hint = div("p3d-hint");
  el.append(canvasBox, labels, rail, hint);

  const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.55;
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  canvasBox.append(renderer.domElement);

  setFotos(photoUrl || null, null);
  const scene = new THREE.Scene();
  scene.fog = new THREE.Fog(0x22272d, 70, 160);
  const camera = new THREE.PerspectiveCamera(28, 1, 0.4, 900);
  const controls = new OrbitControls(camera, renderer.domElement);
  controls.enableDamping = true; controls.dampingFactor = 0.08;
  controls.minPolarAngle = 0.12; controls.maxPolarAngle = 1.32;
  controls.screenSpacePanning = true;
  // Touchpad: mit zwei Fingern wischen = Karte verschieben, Zusammenziehen (Strg/Pinch) = zoomen; Mausrad zoomt weiter
  el.addEventListener("wheel", (e) => {
    const pad = !e.ctrlKey && e.deltaMode === 0 && (Math.abs(e.deltaX) > 0.5 || Math.abs(e.deltaY) < 40);
    if (!pad) return;
    e.preventDefault(); e.stopPropagation();
    const dist = camera.position.distanceTo(controls.target), k = dist * 0.0012;
    const right = new THREE.Vector3().setFromMatrixColumn(camera.matrix, 0), up = new THREE.Vector3().setFromMatrixColumn(camera.matrix, 1);
    const move = right.multiplyScalar(e.deltaX * k).add(up.multiplyScalar(-e.deltaY * k));
    camera.position.add(move); controls.target.add(move);
  }, { capture: true, passive: false });

  // Abendstimmung: kühles Himmelslicht, warmes Licht aus dem Haus
  scene.add(new THREE.HemisphereLight(0xc4cbe6, 0x4a3524, 1.7));
  const moon = new THREE.DirectionalLight(0xfff1de, 1.9);
  moon.castShadow = true; moon.shadow.mapSize.set(2048, 2048); moon.shadow.bias = -0.0004; moon.shadow.normalBias = 0.02;
  scene.add(moon, moon.target);
  const warm = new THREE.DirectionalLight(0xffb070, 0.7); warm.position.set(20, 8, 25); scene.add(warm);

  let model = null, mode = "haus", root = null, site = null, upper = null, nachbarn = null, floors = {}, dynamic = null, bounds = null;
  let treppen = [], pickRooms = [], labelEls = [], pins = [], sel = null, panes = [];
  let showFurniture = localStorage.getItem("hv3d_furniture") !== "0", RF = null;   // RF = realistische Möbel (roomfurn.js), erst laden, wenn sie gebraucht werden
  let editing = false;
  const W = () => model?.width || 18, D = () => model?.depth || 9;
  const floorY = (f) => (f.level < 0 ? H.KG : H.EG + f.level * (H.WALL + H.SLAB));
  const wallH = (f) => (f.level < 0 ? H.KG_WALL : f.attic ? 1.25 : H.WALL);     // Dachgeschoss: niedrige Wände, sonst verdecken sie den Blick
  const curFloor = () => model?.floors.find((f) => f.id === mode) || null;
  const short = (f) => ({ eg: "EG", kg: "KG", og: "OG", dg: "DG" })[f.id] || (/^og\d$/.test(f.id) ? f.id.toUpperCase() : f.name.slice(0, 3));

  // ---------- Statisches Modell ----------
  function buildStatic(keep = false) {
    if (root) { scene.remove(root); disposeTree(root); }
    setLook(model);
    root = new THREE.Group(); root.position.set(-W() / 2, 0, -D() / 2);
    pickRooms = []; panes = []; floors = {}; treppen = [];
    const s = buildSite(model); site = s.group; bounds = s.bounds; root.add(site);
    for (const f of model.floors) { const g = buildFloorGroup(f); floors[f.id] = g; root.add(g); }
    const eg = model.floors.find((f) => f.level === 0) || model.floors[0];
    upper = buildUpper(model, eg); root.add(upper);
    nachbarn = buildNachbarn(model); root.add(nachbarn);
    for (const f of model.floors) for (const t of f.stairs || []) {
      const lower = model.floors.filter((x) => x.level < f.level).sort((a, b) => b.level - a.level)[0];
      if (t.from != null) floors[f.id].add(innerStairs(t, t.from, t.to || 0));          // Podest/kurze Treppe: gehört zu diesem Geschoss
      else if (lower) {
        const tr = innerStairs({ ...t, door: false }, floorY(lower), floorY(f) + (t.to || 0)); tr.userData.von = lower.level; treppen.push(tr); root.add(tr);
        if (t.door) floors[f.id].add(innerStairs({ ...t, onlyDoor: true }, t.to || 0, t.to || 0));   // Tür oben gehört zum Geschoss darüber
      }
    }
    for (const g of [upper, ...Object.values(floors)]) { g.userData.base = g.position.y; g.userData.lift = 0; }
    root.traverse((o) => { if (o.userData.pane) panes.push(o); });
    scene.add(root);
    const span = Math.max(bounds.x1 - bounds.x0, bounds.y1 - bounds.y0) * 0.62;
    Object.assign(moon.shadow.camera, { left: -span, right: span, top: span, bottom: -span, near: 1, far: Math.max(120, span * 5) });
    moon.shadow.normalBias = 0.02 * Math.max(1, Math.min(6, (span / 14) ** 3));            // große Grundstücke: gröberes Schattenbild, sonst Streifen auf hellen Wänden
    scene.fog.near = Math.max(70, span * 4.2); scene.fog.far = scene.fog.near * 2.3;       // große Grundstücke verschwinden nicht im Dunst
    moon.shadow.camera.updateProjectionMatrix();
    moon.position.set(-span * 0.5, span * 1.5, span * 0.9);
    applyMode(true, keep);
  }

  // Raum, in dem eine echte Treppe aus dem Modell liegt (dann keine Deko-Treppe als Möbel)
  function touchesStairs(r) {
    const pts = r.shapes.flat(), x0 = Math.min(...pts.map((p) => p[0])), x1 = Math.max(...pts.map((p) => p[0]));
    const z0 = Math.min(...pts.map((p) => p[1])), z1 = Math.max(...pts.map((p) => p[1]));
    return model.floors.some((f) => (f.stairs || []).some((t) => t.x0 < x1 && t.x1 > x0 && t.y0 < z1 && t.y1 > z0));
  }
  // Realistische Möbel (die der Raumansicht, auch aus Fotos erkannte) statt der einfachen; nur wenn eingeschaltet
  const echt = () => !!(RF && model.building?.real), moebelLaden = async (m = model) => { if (m?.building?.real && !RF) RF = await import("./roomfurn.js"); };
  function echteMoebel(g, r, platz) {
    const eigen = Object.entries(model.furniture || {}).filter(([k, p]) => k.startsWith(r.id + ":r") && p.kind).map(([, p]) => p), L = eigen.length ? eigen : RF.suggest(roomType(r), platz ? { x0: platz.x0, x1: platz.x1, y0: platz.z0, y1: platz.z1 } : null);
    for (const p of L) { const o = RF.makePiece(p); o.position.set(p.x, 0.03, p.y); o.rotation.y = THREE.MathUtils.degToRad(p.rot || 0); o.userData.roomId = r.id; o.traverse((m) => { if (m.isLight) m.visible = false; }); g.add(o); }
  }
  function buildFloorGroup(f) {
    const g = new THREE.Group(); g.name = f.id; g.userData.floor = f.id;
    const y = floorY(f), wh = wallH(f), w = W(), d = D(), below = f.level < 0;
    g.position.y = y;
    const inner = new THREE.MeshStandardMaterial({ color: C.inner, roughness: 0.9 });
    const innerTop = new THREE.MeshStandardMaterial({ color: C.innerTop, roughness: 0.7 });
    // Bodenplatte; im EG zusätzlich der Sockel bis ins Gelände (deckt den Keller ab)
    const holes = (f.stairs || []).map((t) => [[t.x0, t.y0], [t.x1, t.y0], [t.x1, t.y1], [t.x0, t.y1]]);
    const outline = [[0, 0], [w, 0], [w, d], [0, d]], decke = f.level > 0 ? M.wall(true) : M.socket();
    if (holes.length) {
      g.add(flat(outline, decke, -H.SLAB, H.SLAB, holes));
      if (f.level === 0) { const s = flat(outline, M.socket(), -1.0, 0.7, holes); s.userData.facade = true; g.add(s); }
    } else {
      g.add(box(w, H.SLAB, d, decke, w / 2, -H.SLAB / 2, d / 2));
      if (f.level === 0) { const s = box(w, 0.7, d, M.socket(), w / 2, -0.65, d / 2); s.userData.facade = true; g.add(s); }
    }
    for (const r of f.rooms) {
      if (!r.visible) {          // fremde/vermietete Räume: geschlossener dunkler Block
        for (const sh of r.shapes) {
          const geo = new THREE.ExtrudeGeometry(new THREE.Shape(sh.map(([x, z]) => new THREE.Vector2(x, z))), { depth: wh * 0.92, bevelEnabled: false });
          geo.rotateX(Math.PI / 2); geo.translate(0, wh * 0.92, 0);
          const m = new THREE.Mesh(geo, M.rented()); m.receiveShadow = true; g.add(m);
        }
        continue;
      }
      const type = roomType(r);
      const FLOOR = { wood: M.wood, tile: M.tile, stone: M.stoneTile, concrete: M.concrete };
      const fm = FLOOR[r.floor] ? FLOOR[r.floor]() : type === "bath" || type === "laundry" ? M.tile() : below && type !== "hobby" ? M.concrete()
        : r.kind === "stairs" ? M.stone() : M.wood();
      for (const sh of r.shapes) {
        const inHole = holes.filter((hl) => pointIn(bboxCenter(hl), sh));
        const m = flat(sh, fm, 0, 0.03, inHole);
        m.userData.roomId = r.id; m.userData.drop = f.id;
        g.add(m); pickRooms.push(m);
      }
      for (const { seg, thick } of wallSegments(r, f, w, d)) addWall(g, seg, thick, wh, inner, innerTop);
      for (const l of lintels(f, w, d)) addLintel(g, l, wh, inner);
      if (showFurniture) {
        const big = r.shapes.reduce((a, b) => (Math.abs(signedArea(b)) > Math.abs(signedArea(a)) ? b : a));
        if (!(r.kind === "stairs" && touchesStairs(r))) { const platz = besideStairs(largestRect(big, pointIn), f.stairs || []); if (echt()) echteMoebel(g, r, platz); else furnish(g, r, platz, 0.03, model.furniture || {}); }
      }
    }
    // selbst hinzugefügte Möbel dieses Stockwerks („stockwerk:n…“)
    if (showFurniture) for (const [key, sp] of Object.entries(model.furniture || {})) {
      if (!key.startsWith(f.id + ":n") || sp.hidden || !sp.kind) continue;
      const o = makePiece(sp.kind); if (!o) continue;
      o.position.set(sp.x, 0.03, sp.y); o.rotation.y = THREE.MathUtils.degToRad(sp.rot || 0); applyLook(o, sp);
      o.userData.furn = key; g.add(o);
    }
    for (const t of f.stairs || []) stairRailing(g, t);
    // Haustür, die auf ein tieferes Podest führt: Türblatt bis aufs Podest verlängern
    for (const t of f.stairs || []) {
      if (t.from == null || t.from !== t.to || t.y1 < d - 0.5) continue;
      for (const dr of f.doors || []) {
        if (dr.dir !== "h" || dr.y < d - 0.3 || dr.x < t.x0 || dr.x > t.x1) continue;
        g.add(box(dr.len, -t.from, 0.3, M.door(), dr.x, t.from / 2, d - 0.12));
      }
    }
    // Außenwände mit Fenstern und Türen
    for (const side of ["back", "front", "left", "right"]) {
      const ops = (buildingOf(model).neighbors?.[side] ? [] : openingsFor(f, side, w, d)).map((o) => ({ ...o, top: Math.min(o.top, wh - 0.05) }));
      facade(g, { W: w, D: d, side, y0: 0, y1: wh, t: below ? 0.3 : 0.24, openings: ops, facadeTag: !below, oben: f.level > 0 });
    }
    return g;
  }

  // ---------- Ansicht wechseln (Haus · Stockwerk · Außen) ----------
  function applyMode(instant = false, keep = false) {
    const cur = curFloor();
    for (const f of model.floors) {
      const g = floors[f.id];
      let lift = 0, show = true;
      if (cur) { lift = f.level > cur.level ? LIFT : 0; show = (f.level >= cur.level || f.level >= 0) && (!f.attic || f === cur); }   // offenes Obergeschoss: das Haus darunter bleibt stehen
      else { show = f.level >= 0 && !f.attic; if (mode === "aussen" && f.level > 0) lift = LIFT; }   // ausgebautes Dach steckt unter dem Dach
      g.userData.lift = lift; g.userData.want = show;
      if (show && !g.visible) g.visible = true;
      if (!show) g.visible = false;
    }
    upper.userData.lift = cur || mode === "aussen" ? LIFT : 0; upper.userData.want = true;   // außen: Dach weg, Grundstück frei
    if (!upper.visible) upper.visible = true;
    if (instant) for (const g of [upper, ...Object.values(floors)]) { g.position.y = g.userData.base + g.userData.lift; g.visible = g.userData.want && g.userData.lift === 0; }
    renderRail();
    buildDynamic();
    if (nachbarn) nachbarn.visible = !cur;
    for (const t of treppen) t.visible = !cur || t.userData.von <= cur.level;                 // Treppen der oberen Geschosse schweben sonst in der Luft
    if (!keep) flyTo(preset(), instant);
    if (!fenceMode) hint.textContent = mode === "haus" ? "Haus antippen zum Öffnen" : mode === "aussen" ? "Außenbereich" : (cur?.name || "");
  }
  function setMode(m) {
    if (m === mode) return;
    if (fenceMode) setFenceMode(false);
    mode = m; sel = null; onRoom?.(null); chooser?.remove(); if (!curFloor()) setFurnMode(false); applyMode();
  }

  // ---------- Wechselnde Teile: Licht, Figuren, Schilder, Geräte ----------
  const litRooms = new Map();
  function buildDynamic() {
    if (dynamic) { root.remove(dynamic); disposeTree(dynamic); }
    dynamic = new THREE.Group(); root.add(dynamic);
    labels.innerHTML = ""; labelEls = []; pins = [];
    litRooms.clear();
    for (const f of model.floors) for (const r of f.rooms) if (r.visible && r.lightsOn > 0) litRooms.set(r.id, { r, f });
    // Fenster leuchten, wenn dahinter Licht an ist (auch von außen sichtbar)
    for (const p of panes) {
      const pt = p.userData.pt, f = floorOf(p);
      const lit = pt && f && f.rooms.some((r) => r.visible && r.lightsOn > 0 && r.shapes.some((sh) => pointIn(pt, sh)));
      p.material = lit ? M.glassLit() : M.glass();
    }
    const cur = curFloor();
    // Raumlicht: im offenen Stockwerk als Lampe im Raum, sonst nur die Fenster
    let lamps = 0;
    for (const { r, f } of litRooms.values()) {
      if (!cur || f.id !== cur.id) continue;
      const c = roomCenter(r), y = floorY(f);
      if (lamps++ < 10) {
        const lamp = new THREE.PointLight(C.lamp, 5 + Math.min(r.lightsOn, 4) * 2, Math.sqrt(Math.max(4, r.area || 10)) * 2.6, 1.4);
        lamp.position.set(c.x, y + 1.9, c.z); dynamic.add(lamp);
      }
      for (const sh of r.shapes) {
        const m = flat(sh, new THREE.MeshBasicMaterial({ color: C.lamp, transparent: true, opacity: 0.16, depthWrite: false }), y + 0.035, 0.001);
        m.receiveShadow = false; dynamic.add(m);
      }
    }
    if (cur) {
      for (const r of cur.rooms.filter((x) => x.visible)) {
        const c = roomCenter(r), y = floorY(cur);
        if (r.occupied) { const p = person(c.x + 0.4, c.z + 0.35); p.position.y += y; dynamic.add(p); }
        labelEls.push({ el: label(r), pos: new THREE.Vector3(c.x, y + wallH(cur) + 0.35, c.z), id: r.id });
      }
    } else if (mode === "aussen") {
      for (const o of model.outdoor.filter((x) => x.shapes?.length && x.kind !== "street")) {
        const c = roomCenter(o);
        labelEls.push({ el: label(o), pos: new THREE.Vector3(c.x, 0.6, c.z), id: o.id, occlude: true });
      }
    }
    // Platzierte Geräte + Geräte aus den HA-Bereichen, die noch keinen eigenen Platz haben (stehen automatisch im Raum)
    let glow = 0;
    // Rollos: Fenster im Raum zeigen, wie weit sie unten sind (auf 1 % genau)
    shutters();
    for (const p of model.placements || []) {
      const fl = p.floor === "site" ? null : model.floors.find((f) => f.id === p.floor);
      if (fl && (!cur || fl.id !== cur.id)) continue;
      if (!fl && cur && cur.level < 0 && p.h > 0.3) continue;      // Hauswand ist im Keller-Blick weggehoben
      const y = fl ? floorY(fl) + 0.04 : p.h;
      const on = ON.includes(p.state);
      const puck = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.14, 0.05, 20), on ? M.glow() : M.bollard());
      puck.position.set(p.x, y + 0.03, p.y); dynamic.add(puck);
      if ((p.domain === "light" || p.licht) && on && glow++ < 12) {
        const L = new THREE.PointLight(0xffb062, fl ? 4 : 6, fl ? 4 : 6.5, 1.5); L.position.set(p.x, y + (fl ? 1.6 : 0.4), p.y); dynamic.add(L);
        const s = glowSprite(fl ? 1.4 : 2.2, 0xffb35c, 0.6); s.position.set(p.x, y + 0.2, p.y); dynamic.add(s);
      }
      pins.push({ el: pin(p), pos: new THREE.Vector3(p.x, y + (fl ? 0.9 : 0.55), p.y), dev: p, occlude: !fl });
    }
    placeLabels(true);
  }
  // Rollo-Panzer: Lamellen-Streifen in der Hausfarbe (Standard Quarzgrau)
  const shutterMats = new Map();
  let slatTex = null;
  function shutterMat(hex, hgt) {
    if (!slatTex) {
      const c = document.createElement("canvas"); c.width = 8; c.height = 32; const g = c.getContext("2d");
      g.fillStyle = "#fff"; g.fillRect(0, 0, 8, 32); g.fillStyle = "#9a9a9a"; for (let y = 0; y < 32; y += 8) g.fillRect(0, y + 6, 8, 2);
      slatTex = new THREE.CanvasTexture(c); slatTex.wrapS = slatTex.wrapT = THREE.RepeatWrapping; slatTex.colorSpace = THREE.SRGBColorSpace;
    }
    const k = hex + ":" + Math.round(hgt * 10);
    if (!shutterMats.has(k)) { const t = slatTex.clone(); t.needsUpdate = true; t.repeat.set(1, Math.max(1, hgt / 0.16)); shutterMats.set(k, new THREE.MeshStandardMaterial({ color: hex, map: t, roughness: 0.6, metalness: 0.15 })); }
    return shutterMats.get(k);
  }
  function shutters() {
    const tmp = new THREE.Box3(); root.updateMatrixWorld(true);
    const byRoom = new Map();
    for (const p of panes) {
      const pt = p.userData.pt, f = floorOf(p);
      if (!pt || !f) continue;
      const r = f.rooms.find((x) => x.shapes?.some((sh) => pointIn(pt, sh)));
      const covers = (r?.devices || []).filter((d) => d && d.domain === "cover" && !/garage|tor\b|gate/i.test(d.id + " " + d.name));
      if (!covers.length) continue;
      const n = byRoom.get(r.id) || 0; byRoom.set(r.id, n + 1);
      const d = covers[Math.min(n, covers.length - 1)];
      const open = Number.isFinite(d.position) ? d.position : d.state === "closed" ? 0 : d.state === "open" ? 100 : null;
      if (open == null || open >= 99) continue;
      tmp.setFromObject(p);
      const lo = root.worldToLocal(tmp.min.clone()), hi = root.worldToLocal(tmp.max.clone());
      const sx = Math.abs(hi.x - lo.x), sz = Math.abs(hi.z - lo.z), hh = Math.abs(hi.y - lo.y);
      const down = hh * (1 - open / 100);
      const thin = 0.035, wx = sx < sz ? thin : sx + 0.04, wz = sz <= sx ? thin : sz + 0.04;
      const m = new THREE.Mesh(new THREE.BoxGeometry(wx, down, wz), shutterMat(buildingOf(model).shutterColor, down));
      const top = Math.max(lo.y, hi.y);
      // außen vor die Scheibe: weg vom Raum-Punkt
      const cx = (lo.x + hi.x) / 2, cz = (lo.z + hi.z) / 2, px = pt[0], pz = pt[1], off = 0.09;
      const ox = sx < sz ? Math.sign(cx - px) * off : 0, oz = sz <= sx ? Math.sign(cz - pz) * off : 0;
      m.position.set(cx + ox, top - down / 2, cz + oz);
      m.userData.shutter = d.id; dynamic.add(m);
    }
  }
  function floorOf(obj) { let o = obj; while (o && !o.userData.floor) o = o.parent; return o ? model.floors.find((f) => f.id === o.userData.floor) : null; }

  // Schild: Name, Temperatur, Feuchte und Geräte-Knöpfe
  function label(r) {
    const facts = [];
    if (r.temp != null) facts.push(`<b>${fmt(r.temp)}°C</b>`);
    if (r.humidity != null) facts.push(`<span class="hum">💧 ${r.humidity}%</span>`);
    const el = document.createElement("div");
    el.className = "p3d-pill" + ((r.area || 99) < 6 ? " small" : "") + (r.occupied ? " occ" : "") + (r.lightsOn ? " on" : "") + (sel === r.id ? " sel" : "");
    el.innerHTML = `<span class="nm">${r.occupied ? '<i class="dot"></i>' : ""}${esc(r.name)}</span>${facts.length ? `<span class="facts">${facts.join(" ")}</span>` : ""}`;
    el.onclick = (ev) => { ev.stopPropagation(); select(r.id); };
    const nDev = (r.devices || []).filter((d) => d && typeof d === "object").length;
    if (nDev) { const c2 = document.createElement("span"); c2.className = "devcount"; c2.textContent = `${nDev} Geräte`; el.append(c2); }
    labels.append(el);
    return el;
  }
  function devButton(d, cls) {
    const on = ON.includes(d.state);
    const b = document.createElement("button");
    b.className = cls + (on ? " on" : "") + (onToggle && SWITCHABLE.test(d.domain) ? "" : " ro");
    const word = d.domain === "cover" ? (on ? "offen" : "zu") : d.domain === "media_player" ? (on ? "spielt" : "aus") : on ? "an" : (d.state === "unavailable" ? "nicht erreichbar" : "aus");
    b.title = `${d.name} · ${word}`;
    b.textContent = iconFor(d.domain);
    b.onclick = async (ev) => {
      ev.stopPropagation();
      if (editing && cls.startsWith("p3d-pin")) return;
      if (!onToggle || !SWITCHABLE.test(d.domain) || b.disabled) return;
      b.disabled = true; b.classList.add("busy");
      try { await onToggle(d); } finally { b.disabled = false; b.classList.remove("busy"); }
    };
    return b;
  }
  function pin(p) {
    const b = devButton(p, "p3d-pin" + (p.auto ? " auto" : ""));
    b.dataset.name = p.name;
    b.addEventListener("pointerdown", (e) => { if (editing) { e.preventDefault(); e.stopPropagation(); startDrag(e, p, true); } });
    labels.append(b);
    return b;
  }
  function select(id) {
    sel = id;
    for (const l of labelEls) l.el.classList.toggle("sel", l.id === id);
    const all = [...model.floors.flatMap((f) => f.rooms), ...model.outdoor];
    const hit = all.find((x) => x.id === id) || null;
    if (hit?.shapes?.length) focus(hit);
    onRoom?.(hit);
  }
  // Kamera sanft an den gewählten Raum heranfahren (gleiche Blickrichtung, näher dran)
  function focus(r) {
    const f = model.floors.find((x) => x.rooms.includes(r));
    const pts = r.shapes.flat(), xs = pts.map((p) => p[0]), zs = pts.map((p) => p[1]);
    const size = Math.max(Math.max(...xs) - Math.min(...xs), Math.max(...zs) - Math.min(...zs), 3);
    const c = roomCenter(r);
    const target = new THREE.Vector3(c.x - W() / 2, f ? floorY(f) : 0, c.z - D() / 2);
    const dir = camera.position.clone().sub(controls.target).normalize();
    if (dir.y < 0.55) { dir.y = 0.55; dir.normalize(); }
    const dist = size / (2 * Math.tan((camera.fov * Math.PI) / 360)) * Math.max(1, 1.4 / camera.aspect) * 2.2;
    flyTo({ pos: target.clone().add(dir.multiplyScalar(dist)), target });
  }

  // Schilder/Pins an die Bildschirmposition setzen; verdeckte (hinter dem Haus) ausblenden
  const tmp = new THREE.Vector3(), occRay = new THREE.Raycaster(), toL = new THREE.Vector3();
  let frame = 0;
  const blockers = () => [upper, ...Object.values(floors)].filter((g) => g.visible);
  function occluded(pos) {
    const wp = root.localToWorld(pos.clone());
    toL.copy(wp).sub(camera.position); const dist = toL.length();
    occRay.set(camera.position, toL.normalize()); occRay.far = dist - 0.3;
    return occRay.intersectObjects(blockers(), true).length > 0;
  }
  function placeLabels(force) {
    const w = canvasBox.clientWidth, h = canvasBox.clientHeight;
    const check = force || frame++ % 8 === 0;
    for (const l of [...labelEls, ...pins]) {
      if (check) l.hidden = l.occlude ? occluded(l.pos) : false;
      tmp.copy(l.pos); root.localToWorld(tmp); tmp.project(camera);
      const vis = !l.hidden && tmp.z < 1 && Math.abs(tmp.x) < 1.1 && Math.abs(tmp.y) < 1.1;
      l.el.style.display = vis ? "" : "none";
      if (vis) l.el.style.transform = `translate(-50%, -100%) translate(${(tmp.x + 1) / 2 * w}px, ${(1 - tmp.y) / 2 * h}px)`;
    }
  }

  // ---------- Leiste links: Haus · Stockwerke · Außen · Möbel · Geräte ----------
  function renderRail() {
    rail.innerHTML = ""; rail.classList.toggle("viel", model.floors.length > 3);
    const add = (id, icon, text, title) => {
      const b = document.createElement("button");
      b.className = "rb" + (mode === id ? " on" : ""); b.title = title;
      b.innerHTML = `<span class="ri">${icon}</span><span class="rt">${text}</span>`;
      b.onclick = () => setMode(id);
      rail.append(b);
    };
    add("haus", "🏠", "Haus", "Ganzes Haus");
    for (const f of [...model.floors].sort((a, b) => b.level - a.level)) add(f.id, short(f), f.level < 0 ? "Keller" : f.name.replace(/geschoss$/i, "").slice(0, 8), f.name);
    add("aussen", "🌳", "Außen", "Garten, Parkplatz, Hauswand");
    const sep = div("rsep"); rail.append(sep);
    const furn = document.createElement("button");
    furn.className = "rb small" + (showFurniture ? " on" : ""); furn.title = "Möbel zeigen";
    furn.innerHTML = `<span class="ri">🛋</span><span class="rt">Möbel</span>`;
    furn.onclick = () => { showFurniture = !showFurniture; localStorage.setItem("hv3d_furniture", showFurniture ? "1" : "0"); setFurnMode(false); buildStatic(); renderRail(); };
    rail.append(furn);
    if (onFurniture && showFurniture && curFloor()) {
      const mv = document.createElement("button");
      mv.className = "rb" + (furnMode ? " on" : ""); mv.title = "Möbel und Böden in diesem Stockwerk bearbeiten";
      mv.innerHTML = `<span class="ri">${model.locked ? "🔒" : "✏️"}</span><span class="rt">Bearbeiten</span>`;
      mv.onclick = () => { if (unlocked()) setFurnMode(!furnMode); };
      rail.append(mv);
    }
    if (onFences && mode === "aussen") {
      const fz = document.createElement("button");
      fz.className = "rb" + (fenceMode ? " on" : ""); fz.title = model.locked ? "Gesperrt – antippen zum Entsperren" : "Außen bearbeiten: Autos, Tonnen, Bäume verschieben/drehen/größer, Zäune, Straße & Einfahrt";
      fz.innerHTML = `<span class="ri">${model.locked ? "🔒" : "✏️"}</span><span class="rt">Bearbeiten</span>`;
      fz.onclick = () => { if (unlocked()) setFenceMode(!fenceMode); };
      rail.append(fz);
    }
    if (onPlace) {
      const ed = document.createElement("button");
      ed.className = "rb" + (editing ? " on" : ""); ed.title = "Geräte platzieren (ziehen & ablegen)";
      ed.innerHTML = `<span class="ri">📍</span><span class="rt">Geräte</span>`;
      ed.onclick = () => { if (unlocked()) setEditing(!editing); };
      rail.append(ed);
    }
    const rv = document.createElement("button");
    rv.className = "rb small"; rv.title = "Ansicht zurücksetzen"; rv.innerHTML = `<span class="ri">⟲</span><span class="rt">Ansicht</span>`;
    rv.onclick = () => flyTo(preset());
    rail.append(rv);
    // Sofort sichtbare Hinweise (der Browser-Hinweis kommt erst nach ~1 s)
    for (const b of rail.querySelectorAll("button[title]")) { b.dataset.tip = b.title; b.setAttribute("aria-label", b.title); b.removeAttribute("title"); }
  }

  // Sperre: gesperrter Hausplan lässt sich erst nach Rückfrage bearbeiten
  function unlocked() {
    if (!model.locked) return true;
    if (!confirm("Der Hausplan ist gesperrt. Entsperren und bearbeiten?")) return false;
    model.locked = false; onLock?.(false); renderRail(); return true;
  }
  // Auswahl beim Antippen des Hauses
  let chooser = null;
  function openChooser(x, y) {
    chooser?.remove();
    chooser = div("p3d-choose");
    chooser.style.left = x + "px"; chooser.style.top = y + "px";
    const opts = [...[...model.floors].sort((a, b) => b.level - a.level).map((f) => [f.id, f.name]), ["aussen", "Außenbereich"]];
    for (const [id, name] of opts) {
      const b = document.createElement("button"); b.textContent = name;
      b.onclick = (e) => { e.stopPropagation(); chooser.remove(); chooser = null; setMode(id); };
      chooser.append(b);
    }
    // direkt zu einem Außenbereich springen (Garten, Terrasse, Parkplatz)
    const zones = (model.outdoor || []).filter((o) => ["garden", "terrace", "parking"].includes(o.kind) && o.shapes?.length);
    if (zones.length) {
      const row = div("p3d-chips");
      for (const z of zones) {
        const b = document.createElement("button"); b.textContent = z.name;
        b.onclick = (e) => { e.stopPropagation(); chooser.remove(); chooser = null; setMode("aussen"); select(z.id); };
        row.append(b);
      }
      chooser.append(row);
    }
    el.append(chooser);
  }

  // ---------- Kamera ----------
  function preset() {
    const cur = curFloor();
    const sw = bounds.x1 - bounds.x0, sd = bounds.y1 - bounds.y0;
    const fit = (span) => span / (2 * Math.tan((camera.fov * Math.PI) / 360)) * Math.max(1, 1.6 / camera.aspect);
    if (!cur) {
      const hoch = Math.max(0, buildingOf(model).upper - 2);          // hohe Häuser: weiter weg, Blick höher
      const far = mode === "aussen" ? (Math.max(sw, sd) > 34 ? 1.12 : 1.0) : 1.02;
      const dir = mode === "aussen" ? new THREE.Vector3(-0.3, 1.9, 0.85).normalize() : new THREE.Vector3(-0.62, 0.72, 1).normalize();
      const ctr = new THREE.Vector3((bounds.x0 + bounds.x1) / 2 - W() / 2, mode === "aussen" ? 0 : 2.2 + hoch * 1.35, (bounds.y0 + bounds.y1) / 2 - D() / 2 + (mode === "aussen" ? -1.2 : 0.5));
      return { pos: ctr.clone().add(dir.multiplyScalar(fit(Math.max(sw, sd, mode === "aussen" ? 0 : hoch * 5 + 14)) * far)), target: ctr };
    }
    const y = floorY(cur);
    const dir = new THREE.Vector3(-0.38, cur.level < 0 ? 1.45 : 1.25, 1).normalize();
    const ctr = new THREE.Vector3(0, y, 0.4);
    return { pos: ctr.clone().add(dir.multiplyScalar(fit(Math.max(W(), D()) * 1.05))), target: ctr };
  }
  let fly = null;
  function flyTo(p, instant) {
    if (instant) { camera.position.copy(p.pos); controls.target.copy(p.target); controls.update(); fly = null; return; }
    fly = { t: 0, p0: camera.position.clone(), t0: controls.target.clone(), p };
  }
  const span = () => Math.max(bounds.x1 - bounds.x0, bounds.y1 - bounds.y0);

  // ---------- Antippen: Haus öffnen, Raum wählen ----------
  const ray = new THREE.Raycaster(), ptr = new THREE.Vector2();
  function rayAt(cx, cy) {
    const b = renderer.domElement.getBoundingClientRect();
    ptr.set((cx - b.left) / b.width * 2 - 1, -((cy - b.top) / b.height) * 2 + 1);
    ray.setFromCamera(ptr, camera);
    return b;
  }
  let down = null, lastTap = 0;
  renderer.domElement.addEventListener("pointerdown", (e) => { down = [e.clientX, e.clientY]; });
  renderer.domElement.addEventListener("pointerup", (e) => {
    if (!bounds) return;                                  // noch kein Haus da
    if (!down || Math.hypot(e.clientX - down[0], e.clientY - down[1]) > 6) return;
    if (furnMode) return;
    if (fenceMode) return fenceTap(e.clientX, e.clientY);
    const b = rayAt(e.clientX, e.clientY);
    chooser?.remove(); chooser = null;
    if (mode === "haus") {
      const hit = ray.intersectObjects([upper, ...Object.values(floors).filter((g) => g.visible)], true)[0];
      const now = Date.now(), dbl = hit && now - lastTap < 350; lastTap = now;
      if (dbl) { const eg = model.floors.find((f) => f.level === 0) || model.floors[0]; setMode(eg.id); return; }
      if (hit) openChooser(e.clientX - b.left, e.clientY - b.top);
      else { const z = ray.intersectObject(site, true)[0]; if (z?.object.userData.zone) { setMode("aussen"); select(z.object.userData.zone); } }
      return;
    }
    if (mode === "aussen") {
      const z = ray.intersectObject(site, true).find((h) => h.object.userData.zone);
      select(z ? z.object.userData.zone : null); return;
    }
    const cur = curFloor();
    const hit = ray.intersectObjects(pickRooms.filter((m) => floorOf(m)?.id === cur.id))[0];
    select(hit ? hit.object.userData.roomId : null);
  });

  // ---------- Möbel verschieben (Ziehen, Drehen, Entfernen) ----------
  let furnMode = false, furnSel = null, furnBox = null, furnTools = null, fdrag = null, furnRoom = null, furnClip = null;
  const fplane = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0), fhit = new THREE.Vector3();
  // Möbel: antippen, ziehen, Größe/Breite/Farbe, Drehen, Doppeln, Entfernen, ＋ aus dem Katalog, Rückgängig beliebig oft
  let furnCat = false, furnKey = null;
  const fhist = { u: [], r: [] };
  const furnMap = () => model.furniture || {};
  function furnRemember() { fhist.u.push(clone(furnMap())); if (fhist.u.length > 100) fhist.u.shift(); fhist.r = []; }
  function furnSaveAll() { onFurniture?.("*", clone(furnMap())); }
  function setFurnMode(on) {
    furnMode = !!on; el.classList.toggle("furn", furnMode);
    if (!furnMode) { pickFurn(null); furnCat = false; }
    else { fhist.u = []; fhist.r = []; }
    furnTools?.remove(); furnTools = null;
    if (furnMode) {
      furnTools = div("p3d-ftools fz");
      furnTools.onclick = (e) => { const b = e.target.closest("button"); if (b?.dataset.a) furnAction(b.dataset.a, b.dataset.v); };
      const inp = (e, done) => furnInput(e.target, done);
      furnTools.addEventListener("pointerdown", (e) => { if (e.target.matches("input")) furnRemember(); });
      furnTools.addEventListener("input", (e) => inp(e, false));
      furnTools.addEventListener("change", (e) => inp(e, true));
      el.append(furnTools); renderFurnTools();
    }
    renderRail();
  }
  function findFurn(key) { let hit = null; const g = floors[curFloor()?.id]; g?.traverse((o) => { if (!hit && o.userData.furn === key) hit = o; }); return hit; }
  function pickFurn(obj) {
    furnSel = obj; furnKey = obj?.userData.furn || null;
    if (furnBox) { scene.remove(furnBox); furnBox.geometry.dispose(); furnBox = null; }
    if (obj) { furnBox = new THREE.BoxHelper(obj, 0x72e5cf); scene.add(furnBox); }
    renderFurnTools();
  }
  function rebuildFurn() { const k = furnKey; buildStatic(); pickFurn(k ? findFurn(k) : null); }
  function spotOf(obj) {
    const key = obj.userData.furn, old = furnMap()[key] || {};
    return { ...old, x: +obj.position.x.toFixed(3), y: +obj.position.z.toFixed(3), rot: ((Math.round(THREE.MathUtils.radToDeg(obj.rotation.y)) % 360) + 360) % 360 };
  }
  function saveFurn(obj) {
    const key = obj.userData.furn, spot = spotOf(obj);
    model.furniture = { ...furnMap(), [key]: spot };
    onFurniture?.(key, spot);
  }
  function renderFurnTools() {
    if (!furnTools) return;
    const top = `<div class="fb top"><span class="fm" style="margin:0">🛋 Möbel</span><span class="grow"></span>`
      + `<button data-a="undo" title="Rückgängig" ${fhist.u.length ? "" : "disabled"}>↶</button><button data-a="redo" title="Wiederholen" ${fhist.r.length ? "" : "disabled"}>↷</button>`
      + `<button data-a="done" class="ok">Fertig</button></div>`;
    if (furnCat) {
      const groups = {};
      for (const [k, t] of Object.entries(FURN_CATALOG)) (groups[t.group] ||= []).push([k, t]);
      furnTools.innerHTML = top + `<p class="fm">Was möchtest du hinstellen? Es erscheint in der Bildmitte – dann mit dem Finger hinziehen.</p>`
        + Object.entries(groups).map(([g, list]) => `<div class="cg"><span>${g}</span>${list.map(([k, t]) => `<button data-a="add" data-v="${k}" class="cat"><i>${t.icon}</i>${esc(t.name)}</button>`).join("")}</div>`).join("")
        + `<div class="fb"><button data-a="cat">Zurück</button></div>`;
      return;
    }
    if (!furnSel) {
      const room = furnRoom && curFloor()?.rooms.find((r) => r.id === furnRoom);
      const FL = [["", "Automatisch"], ["wood", "🪵 Holz"], ["tile", "⬜ Fliesen"], ["stone", "🪨 Stein"], ["concrete", "◻️ Beton"]];
      furnTools.innerHTML = top + `<p class="fm">Möbel antippen und mit dem Finger verschieben – oder neu hinzufügen. Auf einen freien Boden tippen = Boden dieses Raums ändern.</p>`
        + `<div class="fb"><button data-a="cat">＋ Möbel hinzufügen</button>${furnClip ? `<button data-a="paste">📋 Einfügen (${esc(FURN_CATALOG[furnClip.kind]?.name || "Möbel")})</button>` : ""}</div>`
        + (onHouse ? `<div class="fb"><span class="sl0">Aussehen der Möbel</span><button data-a="echt" data-v="" class="${echt() ? "" : "on"}">Einfach</button><button data-a="echt" data-v="1" class="${echt() ? "on" : ""}">Realistisch</button></div>${echt() ? `<p class="fm">Realistische Möbel stellst du in der Raumansicht um: Raum antippen, dann „Raumansicht“.</p>` : ""}` : "")
        + (room && onFloorMat ? `<div class="fb"><span class="sl0">Boden ${esc(room.name)}</span>${FL.map(([v, n]) => `<button data-a="floor" data-v="${v}" class="${(room.floor || "") === v ? "on" : ""}">${n}</button>`).join("")}</div>` : "");
      return;
    }
    const sp = furnMap()[furnKey] || {}, own = /:n/.test(furnKey), sl = (k, label, min, max, stp, val, txt) =>
      `<label class="sl"><span>${label}</span><input type="range" data-k="${k}" min="${min}" max="${max}" step="${stp}" value="${val}"><b>${txt}</b></label>`;
    furnTools.innerHTML = top + `<p class="fm"><b>${esc(furnName(furnSel))}</b></p>`
      + swatches("color", FURN_COLORS, sp.color)
      + `<div class="sls">` + sl("s", "Größe", 30, 200, 5, Math.round((sp.s || 1) * 100), `${Math.round((sp.s || 1) * 100)} %`)
      + sl("sx", "Breite", 30, 300, 5, Math.round((sp.sx || 1) * 100), `${Math.round((sp.sx || 1) * 100)} %`)
      + sl("rot", "Drehen", 0, 359, 1, sp.rot ?? Math.round(((THREE.MathUtils.radToDeg(furnSel.rotation.y) % 360) + 360) % 360), `${sp.rot ?? Math.round(((THREE.MathUtils.radToDeg(furnSel.rotation.y) % 360) + 360) % 360)}°`) + `</div>`
      + `<div class="fb"><button data-a="rot">⟳ 45°</button><button data-a="dup">⧉ Doppeln</button><button data-a="copy">📄 Kopieren</button><button data-a="hide">🗑 Entfernen</button>`
      + (own ? "" : `<button data-a="back">Wie vorher</button>`) + `<button data-a="none">Auswahl aufheben</button></div>`
      + `<div class="fb"><button data-a="cat">＋ Hinzufügen</button>${furnClip ? `<button data-a="paste">📋 Einfügen</button>` : ""}</div>`;
  }
  function furnInput(t, done) {
    if (!furnSel) return;
    const k = t.dataset?.k; if (!k) return;
    const spot = spotOf(furnSel);
    if (k === "color") spot.color = t.value;
    else if (k === "rot") { spot.rot = Number(t.value); furnSel.rotation.y = THREE.MathUtils.degToRad(spot.rot); }
    else spot[k] = Number(t.value) / 100;
    model.furniture = { ...furnMap(), [furnKey]: spot };
    applyLook(furnSel, spot); furnBox?.update();
    const b = t.closest("label")?.querySelector("b"); if (b) b.textContent = k === "rot" ? `${t.value}°` : `${t.value} %`;
    if (done) { onFurniture?.(furnKey, spot); if (k === "color") renderFurnTools(); }
  }
  function centerSpot() {
    const g = floors[curFloor()?.id]; if (!g) return { x: W() / 2, y: D() / 2 };
    const wp = new THREE.Vector3(); g.getWorldPosition(wp); fplane.constant = -wp.y;
    const r = renderer.domElement.getBoundingClientRect(); rayAt(r.left + r.width * 0.45, r.top + r.height / 2);
    if (!ray.ray.intersectPlane(fplane, fhit)) return { x: W() / 2, y: D() / 2 };
    const l = g.worldToLocal(fhit.clone());
    return { x: Math.max(0.5, Math.min(W() - 0.5, l.x)), y: Math.max(0.5, Math.min(D() - 0.5, l.z)) };
  }
  function furnAction(a, v) {
    if (a === "done") return setFurnMode(false);
    if (a === "cat") { furnCat = !furnCat; return renderFurnTools(); }
    if (a === "echt") { model.building = { ...buildingOf(model), real: !!v }; if (!v) delete model.building.real; onHouse({ building: model.building }); return void moebelLaden().then(() => { buildStatic(true); renderFurnTools(); }); }
    if (a === "none") return pickFurn(null);
    if (a === "undo" || a === "redo") {
      const from = a === "undo" ? fhist.u : fhist.r, to = a === "undo" ? fhist.r : fhist.u;
      if (!from.length) return;
      to.push(clone(furnMap())); model.furniture = from.pop(); furnSaveAll();
      if (furnKey && !findFurnIn(furnKey)) furnKey = null;
      return rebuildFurn();
    }
    if (a === "floor") {
      const room = curFloor()?.rooms.find((r) => r.id === furnRoom); if (!room) return;
      room.floor = v || undefined; buildStatic(); pickFurn(furnKey ? findFurn(furnKey) : null);
      return onFloorMat?.(room.id, v || null);
    }
    if (a === "paste") {
      if (!furnClip) return;
      furnRemember();
      const c = centerSpot(), key = `${curFloor().id}:n${Math.random().toString(36).slice(2, 8)}`;
      const sp = { ...furnClip, x: +c.x.toFixed(2), y: +c.y.toFixed(2) };
      model.furniture = { ...furnMap(), [key]: sp }; onFurniture?.(key, sp); furnKey = key; return rebuildFurn();
    }
    if (a === "add") {
      furnRemember();
      const c = centerSpot(), key = `${curFloor().id}:n${Math.random().toString(36).slice(2, 8)}`;
      model.furniture = { ...furnMap(), [key]: { kind: v, x: +c.x.toFixed(2), y: +c.y.toFixed(2), rot: 0 } };
      onFurniture?.(key, model.furniture[key]); furnCat = false; furnKey = key; return rebuildFurn();
    }
    if (!furnSel) return;
    const key = furnKey;
    furnRemember();
    if (a === "rot") { furnSel.rotation.y += Math.PI / 4; furnBox?.update(); saveFurn(furnSel); return renderFurnTools(); }
    if (a === "color") { const spot = { ...spotOf(furnSel), color: v }; model.furniture = { ...furnMap(), [key]: spot }; applyLook(furnSel, spot); onFurniture?.(key, spot); return renderFurnTools(); }
    if (a === "copy") {
      fhist.u.pop();
      const kind = furnSel.userData.cat || Object.entries(FURN_CATALOG).find(([, c]) => c.make().userData.kind === furnSel.userData.kind)?.[0];
      if (!kind) return alert("Dieses Möbel lässt sich nicht kopieren.");
      const { x, y, ...rest } = spotOf(furnSel); furnClip = { ...rest, kind };
      return renderFurnTools();
    }
    if (a === "dup") {
      const sp = spotOf(furnSel), nk = `${curFloor().id}:n${Math.random().toString(36).slice(2, 8)}`;
      const kind = furnSel.userData.cat || Object.entries(FURN_CATALOG).find(([, c]) => c.make().userData.kind === furnSel.userData.kind)?.[0];
      if (!kind) { fhist.u.pop(); return alert("Dieses Möbel lässt sich nicht doppeln."); }
      const copy = { ...sp, kind, x: Math.min(W() - 0.4, sp.x + 0.6), y: Math.min(D() - 0.4, sp.y + 0.6) };
      model.furniture = { ...furnMap(), [nk]: copy }; onFurniture?.(nk, copy); furnKey = nk; return rebuildFurn();
    }
    if (a === "hide") {
      const m2 = { ...furnMap() };
      if (/:n/.test(key)) { delete m2[key]; onFurniture?.(key, null); } else { m2[key] = { hidden: true }; onFurniture?.(key, { hidden: true }); }
      model.furniture = m2; furnKey = null; return rebuildFurn();
    }
    if (a === "back") { const m2 = { ...furnMap() }; delete m2[key]; model.furniture = m2; onFurniture?.(key, null); return rebuildFurn(); }
  }
  document.addEventListener("keydown", (e) => {
    if (!furnMode || !(e.metaKey || e.ctrlKey) || e.target.matches?.("input,textarea,select")) return;
    const k = e.key.toLowerCase();
    if (k === "c" && furnSel) { e.preventDefault(); furnAction("copy"); }
    else if (k === "v" && furnClip) { e.preventDefault(); furnAction("paste"); }
    else if (k === "z") { e.preventDefault(); furnAction(e.shiftKey ? "redo" : "undo"); }
  });
  function findFurnIn(key) { const sp = furnMap()[key]; return sp ? !sp.hidden : !/:n/.test(key); }
  function furnAt(cx, cy) {
    rayAt(cx, cy);
    const g = floors[curFloor()?.id]; if (!g) return null;
    for (const h of ray.intersectObject(g, true)) {
      let o = h.object;
      while (o && !o.userData.furn) o = o.parent;
      if (o) return { obj: o, point: h.point };
      if (h.object.userData.roomId) break;        // Boden getroffen, kein Möbel davor
    }
    return null;
  }
  el.addEventListener("pointerdown", (e) => {
    if (!furnMode || e.target !== renderer.domElement) return;
    const hit = furnAt(e.clientX, e.clientY);
    if (!hit) {
      rayAt(e.clientX, e.clientY);
      const g = floors[curFloor()?.id];
      const fl = g && ray.intersectObject(g, true).find((h) => h.object.userData.roomId);
      if (fl) furnRoom = fl.object.userData.roomId;
    }
    if ((hit?.obj || null) !== furnSel) pickFurn(hit?.obj || null);
    else if (!hit) renderFurnTools();
    if (!hit) return;
    e.stopPropagation(); e.preventDefault();
    controls.enabled = false;
    const wp = new THREE.Vector3(); hit.obj.getWorldPosition(wp);
    fplane.constant = -wp.y;
    rayAt(e.clientX, e.clientY); ray.ray.intersectPlane(fplane, fhit);
    const local = hit.obj.parent.worldToLocal(fhit.clone());
    fdrag = { obj: hit.obj, dx: hit.obj.position.x - local.x, dz: hit.obj.position.z - local.z, moved: false, id: e.pointerId, snap: clone(furnMap()) };
  }, { capture: true });
  el.addEventListener("pointermove", (e) => {
    if (!fdrag || e.pointerId !== fdrag.id) return;
    rayAt(e.clientX, e.clientY);
    if (!ray.ray.intersectPlane(fplane, fhit)) return;
    const local = fdrag.obj.parent.worldToLocal(fhit.clone());
    const nx = Math.max(0.3, Math.min(W() - 0.3, local.x + fdrag.dx)), nz = Math.max(0.3, Math.min(D() - 0.3, local.z + fdrag.dz));
    // flacher Blickwinkel: ein Strahl fast parallel zum Boden lässt das Möbel weit wegspringen → solche Sprünge ignorieren
    if (Math.hypot(nx - fdrag.obj.position.x, nz - fdrag.obj.position.z) > 2.5) return;
    fdrag.obj.position.x = nx; fdrag.obj.position.z = nz;
    fdrag.moved = true; furnBox?.update();
  });
  const endFurn = (e) => {
    if (!fdrag || e.pointerId !== fdrag.id) return;
    const d = fdrag; fdrag = null; controls.enabled = true;
    if (d.moved) { fhist.u.push(d.snap); if (fhist.u.length > 100) fhist.u.shift(); fhist.r = []; saveFurn(d.obj); renderFurnTools(); }
  };
  el.addEventListener("pointerup", endFurn);
  el.addEventListener("pointercancel", endFurn);

  // ---------- Außen bearbeiten (Baukasten): Objekte aus dem Katalog und Zäune ----------
  // Objekte: antippen = wählen, mit dem Finger ziehen, Größe/Drehen/Farbe per Regler, ＋ aus dem Katalog, mehrere auf einmal.
  // Zäune: runde Griffe an den Ecken (ziehen), „＋“ zwischen zwei Ecken (ziehen = neue Ecke), Tür-Griff (entlang schieben).
  // Rückgängig (↶) und Wiederholen (↷) beliebig oft – gilt für Objekte und Zäune zusammen.
  let fenceMode = false, fences = null, fsel = null, fdraw = null, ftools = null, fhandles = null, fmark = null, fsaveT = 0, fwhole = true, fpend = 0;
  let items = null, isel = [], imulti = false, etool = "items", icat = false, ibox = [], idrag = null, sent = { f: "", i: "", h: "" };
  let house = null, rsel = null, rbox = null, htab = "dach", hoben = false;
  const houseOf = (m) => ({ building: m.building || null, roofItems: m.roofItems || null, plot: m.plot || null, paving: m.paving || null });
  const hist = { u: [], r: [] };
  const fground = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0), fgp = new THREE.Vector3();
  const clone = (x) => JSON.parse(JSON.stringify(x));
  const newId = () => "z" + Math.random().toString(36).slice(2, 8);
  const curF = () => fences?.find((f) => f.id === fsel?.id) || null;
  function setFenceMode(on) {
    if (on && !site) return;
    fenceMode = !!on; el.classList.toggle("fence", fenceMode);
    ftools?.remove(); ftools = null; fhandles?.remove(); fhandles = null; fsel = null; fdraw = null;
    if (fenceMode) {
      fences = clone(Array.isArray(model.fences) ? model.fences : defaultFences(model));
      items = clone(Array.isArray(model.items) ? model.items : defaultItems(model));
      house = clone(houseOf(model)); gebaut = huelle(model);
      hist.u = []; hist.r = []; isel = []; icat = false; rsel = null;
      sent = { f: JSON.stringify(model.fences ?? null), i: JSON.stringify(model.items ?? null), h: JSON.stringify(house) };
      ftools = div("p3d-ftools fz"); ftools.onclick = (e) => { const b = e.target.closest("button"); if (b && !b.disabled) fenceAction(b.dataset.a, b.dataset.v); };
      ftools.addEventListener("pointerdown", (e) => { if (e.target.matches("input, select")) remember(); });
      ftools.addEventListener("input", (e) => (etool === "items" ? itemInput : houseInput)(e.target, false));
      ftools.addEventListener("change", (e) => (etool === "items" ? itemInput : houseInput)(e.target, true));
      fhandles = div("p3d-fhandles");
      el.append(fhandles, ftools);
      hint.textContent = "Außen bearbeiten";
    } else if (mode === "aussen") hint.textContent = "Außenbereich";
    resize(); showRoof(); redrawFences(); renderRail();
  }
  // Handy: die Werkzeuge liegen unten, das Haus rückt darüber
  function schmal() { return fenceMode && el.clientWidth < 620; }
  function fenceGroup() { return site?.getObjectByName("fences"); }
  function redrawFences() {
    if (!site) return;
    const old = fenceGroup(); if (old) { site.remove(old); disposeTree(old); }
    if (fmark) { site.remove(fmark); disposeTree(fmark); fmark = null; }
    site.add(buildFences(fenceMode ? fences : (Array.isArray(model.fences) ? model.fences : defaultFences(model))));
    redrawItems();
    if (fenceMode) {
      // Markierung: gewählter Zaun leuchtet am Boden, gewähltes Stück heller; beim Zeichnen die neue Linie
      fmark = new THREE.Group(); fmark.renderOrder = 20;
      const line = (pts, color, op, wd) => {
        for (let i = 0; i < pts.length - 1; i++) {
          const [ax, ay] = pts[i], [bx, by] = pts[i + 1], l = Math.hypot(bx - ax, by - ay); if (l < 0.01) continue;
          const m = new THREE.Mesh(new THREE.BoxGeometry(l, 0.04, wd), new THREE.MeshBasicMaterial({ color, transparent: true, opacity: op, depthTest: false }));
          m.position.set((ax + bx) / 2, 0.06, (ay + by) / 2); m.rotation.y = -Math.atan2(by - ay, bx - ax); m.renderOrder = 20; fmark.add(m);
        }
      };
      const f = curF();
      if (f) { line(f.pts, 0x72e5cf, 0.55, 0.14); if (fsel.gate == null && fsel.seg != null) line(f.pts.slice(fsel.seg, fsel.seg + 2), 0x72e5cf, 0.95, 0.24); }
      if (fdraw) line(fdraw.pts, 0xffc477, 0.9, 0.16);
      site.add(fmark);
    }
    renderFenceTools(); placeFenceHandles(true);
  }
  // Bildschirm → Punkt auf dem Gelände (Plan-Koordinaten in Metern)
  function groundAt(cx, cy) {
    rayAt(cx, cy);
    if (!ray.ray.intersectPlane(fground, fgp)) return null;
    const l = site.worldToLocal(fgp.clone());
    return [l.x, l.z];
  }
  const near = (p, pts) => {             // nächster Punkt auf einer Linie: { d, t (Meter ab Anfang), seg }
    const acc = fenceLengths(pts); let best = { d: Infinity, t: 0, seg: 0 };
    for (let i = 0; i < pts.length - 1; i++) {
      const [ax, ay] = pts[i], [bx, by] = pts[i + 1], l = acc[i + 1] - acc[i] || 1e-6;
      const k = Math.max(0, Math.min(1, ((p[0] - ax) * (bx - ax) + (p[1] - ay) * (by - ay)) / (l * l)));
      const d = Math.hypot(ax + (bx - ax) * k - p[0], ay + (by - ay) * k - p[1]);
      if (d < best.d) best = { d, t: acc[i] + k * l, seg: i };
    }
    return best;
  };
  // Einrasten: an Ecken anderer Zäune, an die Hauswände, gerade zum Nachbarpunkt, sonst auf 5 cm
  function snap(p, skip = null, neighbors = []) {
    let [x, y] = p;
    for (const f of fences) for (const [i, q] of f.pts.entries()) {
      if (skip && skip.id === f.id && skip.i === i) continue;
      if (Math.hypot(q[0] - x, q[1] - y) < 0.35) return [q[0], q[1]];
    }
    const Wd = W(), Dd = D();
    if (y > -0.4 && y < Dd + 0.4) for (const wx of [0, Wd]) if (Math.abs(x - wx) < 0.25) x = wx;
    if (x > -0.4 && x < Wd + 0.4) for (const wy of [0, Dd]) if (Math.abs(y - wy) < 0.25) y = wy;
    for (const q of neighbors) { if (!q) continue; if (Math.abs(q[0] - x) < 0.3) x = q[0]; if (Math.abs(q[1] - y) < 0.3) y = q[1]; }
    const r = (v) => Math.round(v * 20) / 20;
    return [r(x), r(y)];
  }
  function remember() { hist.u.push(clone({ fences, items, house })); if (hist.u.length > 100) hist.u.shift(); hist.r = []; }
  function saveFences() {
    model.fences = clone(fences); model.items = clone(items); Object.assign(model, clone(house));
    clearTimeout(fsaveT); fsaveT = setTimeout(() => {
      const f = JSON.stringify(model.fences), i = JSON.stringify(model.items), hh = JSON.stringify(house);
      if (hh !== sent.h) { sent.h = hh; onHouse?.(clone(house)); }
      if (f !== sent.f) { sent.f = f; onFences?.(clone(model.fences)); }
      if (i !== sent.i) { sent.i = i; onItems?.(clone(model.items)); }
    }, 300);
  }
  function step(from, to) {
    if (!from.length) return;
    const before = JSON.stringify(house);
    to.push(clone({ fences, items, house })); const s0 = from.pop(); fences = s0.fences; items = s0.items; house = s0.house;
    if (!curF()) fsel = null; isel = isel.filter((id) => items.some((it) => it.id === id));
    saveFences(); if (JSON.stringify(house) !== before) rebuildShell(); else redrawFences();
  }
  // Teil eines Zauns zwischen t0 und t1 (Meter ab Anfang); Türen darin wandern mit
  function slice(f, t0, t1, extra = {}) {
    const acc = fenceLengths(f.pts), a = fenceAt(f.pts, t0), b = fenceAt(f.pts, t1);
    const pts = [[a.x, a.y], ...f.pts.filter((_, i) => acc[i] > t0 + 0.01 && acc[i] < t1 - 0.01), [b.x, b.y]].map(([x, y]) => [Math.round(x * 100) / 100, Math.round(y * 100) / 100]);
    const gates = (f.gates || []).filter((q) => q.at >= t0 && q.at <= t1).map((q) => ({ ...q, at: Math.round((q.at - t0) * 100) / 100 }));
    return { id: newId(), type: f.type, pts, gates, ...extra };
  }
  const total = (f) => { const a = fenceLengths(f.pts); return a[a.length - 1]; };
  const replaceF = (f, parts) => { const i = fences.indexOf(f); fences.splice(i, 1, ...parts.filter((p) => total(p) > 0.2)); };
  // Türen nach dem Verändern der Ecken wieder auf die Linie legen
  function keepGates(f, oldPts) {
    for (const q of f.gates || []) { const p = fenceAt(oldPts, q.at); q.at = Math.round(near([p.x, p.y], f.pts).t * 100) / 100; }
    const L = total(f); f.gates = (f.gates || []).filter((q) => q.w < L).map((q) => ({ ...q, at: Math.max(q.w / 2, Math.min(L - q.w / 2, q.at)) }));
  }
  function fenceAction(a, v) {
    const f = curF();
    if (a === "done") { if (fdraw) finishDraw(); return setFenceMode(false); }
    if (a === "undo") return step(hist.u, hist.r);
    if (a === "redo") return step(hist.r, hist.u);
    if (a === "tool") { etool = v; fsel = null; fdraw = null; isel = []; icat = false; rsel = null; showRoof(); return redrawFences(); }
    if (a === "lock") { if (!confirm("Hausplan sperren? Dann kann niemand mehr aus Versehen etwas verschieben.")) return; model.locked = true; onLock?.(true); return setFenceMode(false); }
    if (a === "reset") {
      const what = etool === "fences" ? "Alle Zäune" : "Alle Objekte (Bäume, Autos, Leuchten …)";
      if (!confirm(`${what} wieder so wie im Vorschlag? (Mit „Rückgängig“ holst du deine Version zurück.)`)) return;
      remember();
      if (etool === "fences") fences = defaultFences(model); else { items = defaultItems(model); isel = []; }
      fsel = null; saveFences(); return redrawFences();
    }
    if (etool === "items") return itemAction(a, v);
    if (etool === "house" || etool === "plot") return houseAction(a, v);
    if (a === "new") { fsel = null; fdraw = { pts: [], type: f?.type || "bars" }; return redrawFences(); }
    if (a === "drawback") { fdraw?.pts.pop(); return redrawFences(); }
    if (a === "drawok") return finishDraw();
    if (a === "drawcancel") { fdraw = null; return redrawFences(); }
    if (a === "whole") { fwhole = v === "1"; return renderFenceTools(); }
    if (a === "type") {
      if (fdraw) { fdraw.type = v; return renderFenceTools(); }
      if (!f || f.type === v) return;
      remember();
      if (fwhole || f.pts.length === 2 || fsel.seg == null) f.type = v;
      else {          // nur dieses Stück: Zaun teilen
        const acc = fenceLengths(f.pts), s = fsel.seg, mid = slice(f, acc[s], acc[s + 1], { type: v });
        replaceF(f, [slice(f, 0, acc[s]), mid, slice(f, acc[s + 1], acc[acc.length - 1])]);
        fsel = { id: mid.id, seg: 0, at: fsel.at - acc[s], gate: null };
      }
      saveFences(); return redrawFences();
    }
    if (!f) return;
    if (a === "door" || a === "gate") {
      const w = a === "gate" ? 3.0 : 1.0, L = total(f);
      if (L < w + 0.1) return alert(`Der Zaun ist zu kurz für ${a === "gate" ? "ein Tor (3 m)" : "eine Tür (1 m)"}. Erst verlängern.`);
      remember();
      const at = Math.max(w / 2, Math.min(L - w / 2, fsel.at ?? L / 2));
      f.gates = [...(f.gates || []).filter((q) => Math.abs(q.at - at) > (q.w + w) / 2), { at: Math.round(at * 100) / 100, w, kind: a }];
      fsel = { ...fsel, gate: f.gates.length - 1 };
      saveFences(); return redrawFences();
    }
    if (a === "gatekind" || a === "wider" || a === "narrower" || a === "gatedel") {
      const q = f.gates?.[fsel.gate]; if (!q) return;
      remember();
      if (a === "gatedel") { f.gates.splice(fsel.gate, 1); fsel = { ...fsel, gate: null }; }
      else {
        if (a === "gatekind") { q.kind = q.kind === "gate" ? "door" : "gate"; q.w = q.kind === "gate" ? Math.max(q.w, 2.5) : Math.min(q.w, 1.2); }
        if (a === "wider") q.w = Math.min(6, Math.round((q.w + 0.25) * 100) / 100);
        if (a === "narrower") q.w = Math.max(0.6, Math.round((q.w - 0.25) * 100) / 100);
        const L = total(f); q.w = Math.min(q.w, L - 0.1); q.at = Math.max(q.w / 2, Math.min(L - q.w / 2, q.at));
      }
      saveFences(); return redrawFences();
    }
    if (a === "segdel") {
      if (fsel.seg == null) return;
      remember();
      const acc = fenceLengths(f.pts), s = fsel.seg;
      replaceF(f, [slice(f, 0, acc[s]), slice(f, acc[s + 1], acc[acc.length - 1])]);
      fsel = null; saveFences(); return redrawFences();
    }
    if (a === "del") {
      if (!confirm("Diesen ganzen Zaun löschen?")) return;
      remember(); fences = fences.filter((x) => x !== f); fsel = null; saveFences(); return redrawFences();
    }
    if (a === "extend") {          // 1 m am näheren Ende verlängern (gleiche Richtung)
      remember();
      const L = total(f), atStart = (fsel.at ?? L) < L / 2, n = f.pts.length;
      const [p, q] = atStart ? [f.pts[0], f.pts[1]] : [f.pts[n - 1], f.pts[n - 2]];
      const l = Math.hypot(p[0] - q[0], p[1] - q[1]) || 1, np = [Math.round((p[0] + (p[0] - q[0]) / l) * 100) / 100, Math.round((p[1] + (p[1] - q[1]) / l) * 100) / 100];
      if (atStart) { f.pts.unshift(np); for (const g of f.gates || []) g.at = Math.round((g.at + 1) * 100) / 100; fsel = { ...fsel, seg: 0, at: 0.5, gate: null }; }
      else { f.pts.push(np); fsel = { ...fsel, seg: f.pts.length - 2, at: L + 0.5, gate: null }; }
      saveFences(); return redrawFences();
    }
  }
  function finishDraw() {
    const d = fdraw; fdraw = null;
    if (d && d.pts.length >= 2) {
      remember();
      const f = { id: newId(), type: d.type, pts: d.pts, gates: [] };
      if (total(f) > 0.2) { fences.push(f); fsel = { id: f.id, seg: 0, at: 0, gate: null }; saveFences(); }
    }
    redrawFences();
  }
  function renderFenceTools() {
    if (!ftools) return;
    const top = `<div class="fb top"><span class="sw"><button data-a="tool" data-v="items" class="${etool === "items" ? "on" : ""}"><i>🌳</i> Objekte</button><button data-a="tool" data-v="fences" class="${etool === "fences" ? "on" : ""}"><i>🚧</i> Zäune</button><button data-a="tool" data-v="house" class="${etool === "house" ? "on" : ""}"><i>🏠</i> Haus</button><button data-a="tool" data-v="plot" class="${etool === "plot" ? "on" : ""}"><i>📐</i> Grund</button></span>`
      + `<button data-a="undo" title="Rückgängig" ${hist.u.length ? "" : "disabled"}>↶</button><button data-a="redo" title="Wiederholen" ${hist.r.length ? "" : "disabled"}>↷</button>`
      + `<button data-a="lock" title="Hausplan sperren">🔒</button><button data-a="done" class="ok">Fertig</button></div>`;
    if (etool === "items") { ftools.innerHTML = top + itemTools(); return; }
    if (etool === "house") { ftools.innerHTML = top + houseTools(); return; }
    if (etool === "plot") { ftools.innerHTML = top + plotTools(); return; }
    const f = curF(), q = f && fsel.gate != null ? f.gates?.[fsel.gate] : null;
    const type = fdraw ? fdraw.type : f?.type;
    const chips = Object.entries(FENCE_TYPES).map(([k, t]) => `<button data-a="type" data-v="${k}" class="${type === k ? "on" : ""}" ${!f && !fdraw ? "disabled" : ""}>${t.name}</button>`).join("");
    
    let msg, rows;
    if (fdraw) {
      msg = fdraw.pts.length ? `Weiter tippen: Punkt ${fdraw.pts.length + 1} setzen. Zum Schluss „Fertig zeichnen“.` : "Tippe auf den Boden: Hier beginnt der neue Zaun.";
      rows = [chips, `<button data-a="drawback" ${fdraw.pts.length ? "" : "disabled"}>⌫ Letzten Punkt weg</button><button data-a="drawcancel">Abbrechen</button><button data-a="drawok" class="ok" ${fdraw.pts.length >= 2 ? "" : "disabled"}>Fertig zeichnen</button>`];
    } else if (q) {
      msg = `${q.kind === "gate" ? "Tor" : "Gartentür"} · ${fmt(q.w.toFixed(2))} m breit – am runden Griff entlang schieben.`;
      rows = [`<button data-a="gatekind">${q.kind === "gate" ? "→ Gartentür" : "→ Tor (2 Flügel)"}</button><button data-a="narrower">− schmaler</button><button data-a="wider">＋ breiter</button><button data-a="gatedel">Entfernen</button>`];
    } else if (f) {
      msg = `${FENCE_TYPES[f.type]?.name || "Zaun"} · ${fmt(total(f).toFixed(1))} m – Ecken ziehen, „＋“ ziehen = neue Ecke.`;
      rows = [chips + (f.pts.length > 2 ? `<span class="sw"><button data-a="whole" data-v="1" class="${fwhole ? "on" : ""}">ganze Linie</button><button data-a="whole" data-v="0" class="${fwhole ? "" : "on"}">nur dieses Stück</button></span>` : ""),
        `<button data-a="door">🚪 Tür hier</button><button data-a="gate">Tor hier</button><button data-a="extend">↔ Verlängern</button><button data-a="segdel">✂ Stück löschen</button><button data-a="del">🗑 Ganzer Zaun</button>`,
        `<button data-a="new">＋ Neuer Zaun</button>`];
    } else {
      msg = "Zaun oder Geländer antippen zum Bearbeiten – oder einen neuen zeichnen.";
      rows = [`<button data-a="new">＋ Neuer Zaun</button><button data-a="reset">Vorschlag wiederherstellen</button>`];
    }
    ftools.innerHTML = top + `<p class="fm">${msg}</p>` + rows.map((r) => `<div class="fb">${r}</div>`).join("");
  }
  // runde Griffe (HTML über dem Bild, gut mit dem Finger zu treffen)
  let fhList = [];
  function placeFenceHandles(rebuild) {
    if (!fhandles) return;
    const f = curF();
    if (rebuild) {
      fhandles.innerHTML = ""; fhList = [];
      const mk = (cls, txt, data) => { const h = div("fh " + cls); h.textContent = txt; Object.assign(h.dataset, data); fhandles.append(h); return h; };
      if (f && fsel.gate == null) {
        f.pts.forEach((p, i) => fhList.push({ el: mk("pt", "", { k: "pt", i }), p: () => f.pts[i] }));
        for (let i = 0; i < f.pts.length - 1; i++) fhList.push({ el: mk("mid", "＋", { k: "mid", i }), p: () => [(f.pts[i][0] + f.pts[i + 1][0]) / 2, (f.pts[i][1] + f.pts[i + 1][1]) / 2] });
      }
      if (f) (f.gates || []).forEach((q, gi) => fhList.push({ el: mk("gt" + (fsel.gate === gi ? " on" : ""), q.kind === "gate" ? "Tor" : "Tür", { k: "gate", i: gi }), p: () => { const a = fenceAt(f.pts, q.at); return [a.x, a.y]; } }));
      if (fdraw) fdraw.pts.forEach((p) => fhList.push({ el: mk("pt draw", "", {}), p: () => p }));
    }
    const b = renderer.domElement.getBoundingClientRect(), v = new THREE.Vector3();
    for (const h of fhList) {
      const [x, y] = h.p(); v.set(x, 0.05, y); site.localToWorld(v); v.project(camera);
      const vis = v.z < 1 && Math.abs(v.x) < 1.2 && Math.abs(v.y) < 1.2;
      h.el.style.display = vis ? "" : "none";
      if (vis) h.el.style.transform = `translate(${(v.x + 1) / 2 * b.width}px, ${(1 - v.y) / 2 * b.height}px) translate(-50%, -50%)`;
    }
  }
  // Griff ziehen
  let fhDrag = null;
  el.addEventListener("pointerdown", (e) => {
    if (!fenceMode) return;
    const h = e.target.closest?.(".fh"); if (!h || !h.dataset.k) return;
    e.preventDefault(); e.stopPropagation();
    const f = curF(); if (!f) return;
    const k = h.dataset.k, i = +h.dataset.i;
    remember();
    if (k === "mid") {                      // neue Ecke einfügen und gleich ziehen
      const old = clone(f.pts);
      f.pts.splice(i + 1, 0, [(f.pts[i][0] + f.pts[i + 1][0]) / 2, (f.pts[i][1] + f.pts[i + 1][1]) / 2]);
      keepGates(f, old);
      fhDrag = { k: "pt", i: i + 1, f, id: e.pointerId, moved: false };
    } else fhDrag = { k, i, f, id: e.pointerId, moved: false };
    if (fhDrag.k === "pt") fhDrag.old = clone(f.pts);
    if (k === "gate") { fsel = { ...fsel, gate: i }; renderFenceTools(); placeFenceHandles(true); }
    controls.enabled = false;
    try { el.setPointerCapture(e.pointerId); } catch { /* egal */ }
    if (k === "mid") redrawFences();
  }, { capture: true });
  el.addEventListener("pointermove", (e) => {
    if (!fhDrag || e.pointerId !== fhDrag.id) return;
    const p = groundAt(e.clientX, e.clientY); if (!p) return;
    const d = fhDrag, f = d.f;
    if (d.k === "pt") {
      const np = snap(p, { id: f.id, i: d.i }, [f.pts[d.i - 1], f.pts[d.i + 1]]);
      if (Math.hypot(np[0] - f.pts[d.i][0], np[1] - f.pts[d.i][1]) > 6) return;     // Sprung bei flachem Blick ignorieren
      f.pts[d.i] = np;
    } else if (d.k === "gate") {
      const q = f.gates[d.i], L = total(f);
      q.at = Math.round(Math.max(q.w / 2, Math.min(L - q.w / 2, near(p, f.pts).t)) * 20) / 20;
    }
    d.moved = true;
    if (!fpend) fpend = requestAnimationFrame(() => {
      fpend = 0; if (!fhDrag) return;
      if (fhDrag.k === "pt") { const o = clone(fhDrag.old); keepGates(fhDrag.f, o); fhDrag.old = clone(fhDrag.f.pts); }
      redrawFences();
    });
  });
  const endFh = (e) => {
    if (!fhDrag || e.pointerId !== fhDrag.id) return;
    const d = fhDrag; fhDrag = null; controls.enabled = true;
    if (!d.moved) hist.u.pop();                      // nur angetippt → nichts geändert
    else { const f = d.f; if (f.pts.length > 2) {   // doppelte Ecken (aufeinander gezogen) zusammenfassen
      const old = clone(f.pts); f.pts = f.pts.filter((p, i) => i === 0 || Math.hypot(p[0] - f.pts[i - 1][0], p[1] - f.pts[i - 1][1]) > 0.05); if (f.pts.length !== old.length) keepGates(f, old);
    } saveFences(); }
    redrawFences();
  };
  el.addEventListener("pointerup", endFh, { capture: true });
  el.addEventListener("pointercancel", endFh, { capture: true });
  // nächster Zaun zum Finger, gemessen auf dem Bildschirm (Linie in halber Zaunhöhe), höchstens 30 px
  function nearOnScreen(cx, cy) {
    const b = renderer.domElement.getBoundingClientRect(), v = new THREE.Vector3();
    const scr = ([x, y], h) => { v.set(x, h, y); site.localToWorld(v); v.project(camera); return v.z < 1 ? [(v.x + 1) / 2 * b.width + b.left, (1 - v.y) / 2 * b.height + b.top] : null; };
    let best = null;
    for (const f of fences) {
      const h = (FENCE_TYPES[f.type] || FENCE_TYPES.bars).h / 2, acc = fenceLengths(f.pts);
      for (let i = 0; i < f.pts.length - 1; i++) {
        const A = scr(f.pts[i], h), B = scr(f.pts[i + 1], h); if (!A || !B) continue;
        const ex = B[0] - A[0], ey = B[1] - A[1], l2 = ex * ex + ey * ey || 1;
        const k = Math.max(0, Math.min(1, ((cx - A[0]) * ex + (cy - A[1]) * ey) / l2));
        const d = Math.hypot(A[0] + ex * k - cx, A[1] + ey * k - cy);
        if (d < 30 && (!best || d < best.d)) best = { f, d, seg: i, t: acc[i] + k * (acc[i + 1] - acc[i]) };
      }
    }
    return best;
  }
  // Antippen im Bild: Zaun wählen bzw. beim Zeichnen Punkt setzen
  function fenceTap(cx, cy) {
    if (etool === "items") return itemTap(cx, cy);
    if (etool === "house") return roofTap(cx, cy);
    if (etool === "plot") return;
    const p = groundAt(cx, cy);
    if (fdraw) {
      if (!p) return;
      const last = fdraw.pts[fdraw.pts.length - 1];
      fdraw.pts.push(snap(p, null, last ? [last] : []));
      return redrawFences();
    }
    rayAt(cx, cy);
    const g = fenceGroup(); let hit = null;
    for (const h of g ? ray.intersectObject(g, true) : []) {
      let o = h.object; while (o && !o.userData.fence && !o.userData.gate) o = o.parent;
      if (o) { hit = { ...o.userData, point: site.worldToLocal(h.point.clone()) }; break; }
    }
    if (hit?.gate) { const f = fences.find((x) => x.id === hit.gate.id); fsel = { id: hit.gate.id, seg: null, at: f?.gates[hit.gate.gi]?.at, gate: hit.gate.gi }; return redrawFences(); }
    let best = null;
    if (hit?.fence) { const f = fences.find((x) => x.id === hit.fence.id); if (f) best = { f, ...near([hit.point.x, hit.point.z], f.pts) }; }
    else best = nearOnScreen(cx, cy);   // knapp daneben zählt auch (in Bildschirm-Pixeln, gut für Finger)
    fsel = best ? { id: best.f.id, seg: best.seg, at: best.t, gate: null } : null;
    redrawFences();
  }


  // ----- Objekte (Katalog) -----
  const curI = () => isel.length === 1 ? items.find((it) => it.id === isel[0]) : null;
  function redrawItems() {
    if (!site) return;
    const old = site.getObjectByName("items"); if (old) { site.remove(old); disposeTree(old); }
    const g = buildItems(fenceMode ? items : (Array.isArray(model.items) ? model.items : defaultItems(model)), model.itemStates || {});
    site.add(g);
    for (const b of ibox) { scene.remove(b); b.geometry.dispose(); }
    ibox = [];
    if (fenceMode && etool === "items") for (const o of g.children) if (isel.includes(o.userData.item)) { const b = new THREE.BoxHelper(o, 0x72e5cf); scene.add(b); ibox.push(b); }
  }
  function itemAt(cx, cy) {
    rayAt(cx, cy);
    const g = site?.getObjectByName("items"); if (!g) return null;
    for (const h of ray.intersectObject(g, true)) {
      let o = h.object; while (o && !o.userData.item) o = o.parent;
      if (o && !h.object.userData.glow) return o;
    }
    return null;
  }
  function itemTap(cx, cy) {
    const o = itemAt(cx, cy), id = o?.userData.item;
    icat = false;
    if (!id) isel = imulti ? isel : [];
    else if (imulti) isel = isel.includes(id) ? isel.filter((x) => x !== id) : [...isel, id];
    else isel = [id];
    redrawFences();
  }
  // an die Hauswand rücken (Wandleuchten, Briefkästen …): nächste Wand bis 1,2 m, Vorderseite zeigt nach außen
  function toWall(it, x, y) {
    const Wd = W(), Dd = D();
    const opts = [[Math.abs(y - Dd), x, Dd, 0], [Math.abs(y), x, 0, 180], [Math.abs(x), 0, y, 270], [Math.abs(x - Wd), Wd, y, 90]]
      .filter((o) => (o[3] % 180 === 0 ? x > -0.2 && x < Wd + 0.2 : y > -0.2 && y < Dd + 0.2)).sort((p, q) => p[0] - q[0]);
    if (opts[0] && opts[0][0] < 1.2) { it.x = opts[0][1]; it.y = opts[0][2]; it.rot = opts[0][3]; } else { it.x = x; it.y = y; }
  }
  // Ziehen mit dem Finger (alle gewählten Objekte zusammen)
  el.addEventListener("pointerdown", (e) => {
    if (!fenceMode || etool !== "items" || e.target !== renderer.domElement) return;
    const o = itemAt(e.clientX, e.clientY); if (!o) return;
    const id = o.userData.item;
    if (!isel.includes(id)) { isel = imulti ? [...isel, id] : [id]; }
    const p = groundAt(e.clientX, e.clientY); if (!p) return;
    e.stopPropagation(); e.preventDefault(); controls.enabled = false;
    idrag = { id: e.pointerId, p0: p, start: clone(items.filter((it) => isel.includes(it.id))), moved: false, snap: clone({ fences, items, house }) };
    redrawFences();
  }, { capture: true });
  el.addEventListener("pointermove", (e) => {
    if (!idrag || e.pointerId !== idrag.id) return;
    const p = groundAt(e.clientX, e.clientY); if (!p) return;
    const dx = p[0] - idrag.p0[0], dy = p[1] - idrag.p0[1];
    if (!idrag.moved && Math.hypot(dx, dy) < 0.05) return;
    if (Math.hypot(dx, dy) > 60) return;
    idrag.moved = true;
    for (const s0 of idrag.start) {
      const it = items.find((x) => x.id === s0.id); if (!it) continue;
      const nx = Math.round((s0.x + dx) * 20) / 20, ny = Math.round((s0.y + dy) * 20) / 20;
      if (ITEM_TYPES[it.kind]?.wall && idrag.start.length === 1) toWall(it, nx, ny); else { it.x = nx; it.y = ny; }
    }
    if (!fpend) fpend = requestAnimationFrame(() => { fpend = 0; redrawItems(); });
  });
  const endI = (e) => {
    if (!idrag || e.pointerId !== idrag.id) return;
    const d = idrag; idrag = null; controls.enabled = true;
    if (d.moved) { hist.u.push(d.snap); hist.r = []; saveFences(); }
    redrawFences();
  };
  el.addEventListener("pointerup", endI);
  el.addEventListener("pointercancel", endI);

  function addItem(kind) {
    const b = renderer.domElement.getBoundingClientRect();
    const p = groundAt(b.left + b.width / 2, b.top + b.height * (schmal() ? 0.3 : 0.45)) || [W() / 2, D() + 2];
    remember();
    const it = { id: "o" + Math.random().toString(36).slice(2, 8), kind, ...itemDefaults(kind), x: Math.round(p[0] * 20) / 20, y: Math.round(p[1] * 20) / 20 };
    if (ITEM_TYPES[kind].wall) toWall(it, it.x, it.y);
    items.push(it); isel = [it.id]; icat = false;
    saveFences(); redrawFences();
  }
  function itemAction(a, v) {
    if (a === "cat") { icat = !icat; return renderFenceTools(); }
    if (a === "add") return addItem(v);
    if (a === "multi") { imulti = !imulti; return renderFenceTools(); }
    if (a === "none") { isel = []; return redrawFences(); }
    if (!isel.length) return;
    const sel = items.filter((it) => isel.includes(it.id));
    remember();
    if (a === "del") { items = items.filter((it) => !isel.includes(it.id)); isel = []; }
    if (a === "dup") {
      const copies = sel.map((it) => ({ ...clone(it), id: "o" + Math.random().toString(36).slice(2, 8), x: it.x + 1, y: it.y + 1 }));
      items.push(...copies); isel = copies.map((c) => c.id);
    }
    if (a === "rotl" || a === "rotr") {     // mehrere: um die gemeinsame Mitte drehen
      const d = a === "rotl" ? -45 : 45, cx = sel.reduce((s, it) => s + it.x, 0) / sel.length, cy = sel.reduce((s, it) => s + it.y, 0) / sel.length;
      const r = THREE.MathUtils.degToRad(d), co = Math.cos(r), si = Math.sin(r);
      for (const it of sel) {
        if (sel.length > 1) { const x = it.x - cx, y = it.y - cy; it.x = Math.round((cx + x * co + y * si) * 100) / 100; it.y = Math.round((cy - x * si + y * co) * 100) / 100; }
        it.rot = ((it.rot || 0) + d + 360) % 360;
      }
    }
    if (a === "color" || a === "color2" || a === "v" || a === "light") for (const it of sel) if (a !== "v" || ITEM_TYPES[it.kind].variants) it[a] = v;
    saveFences(); redrawFences();
  }
  // Regler und Farbwähler: beim Schieben sofort zeigen, beim Loslassen speichern
  function itemInput(t, done) {
    const k = t.dataset?.k; if (!k || !isel.length) return;
    const val = t.type === "range" ? Number(t.value) : t.value;
    for (const it of items.filter((x) => isel.includes(x.id))) {
      if (k === "s") it.s = val / 100;
      else if (k === "rot") it.rot = val;
      else if (k === "w" || k === "h" || k === "d") it[k] = val;
      else if (k === "entity") { if (val) it.entity = val; else delete it.entity; }
      else if (k === "color" || k === "color2") it[k] = val;
    }
    const lbl = t.closest("label")?.querySelector("b");
    if (lbl) lbl.textContent = k === "s" ? `${val} %` : k === "rot" ? `${val}°` : `${fmt(Number(val).toFixed(2))} m`;
    if (done || t.tagName === "SELECT") { saveFences(); redrawFences(); }
    else if (!fpend) fpend = requestAnimationFrame(() => { fpend = 0; redrawItems(); });
  }
  function itemTools() {
    const groups = {};
    for (const [k, t] of Object.entries(ITEM_TYPES)) (groups[t.group] ||= []).push([k, t]);
    if (icat) return `<p class="fm">Was möchtest du hinstellen? Es erscheint in der Bildmitte – dann mit dem Finger an die richtige Stelle ziehen.</p>`
      + Object.entries(groups).map(([g, list]) => `<div class="cg"><span>${g}</span>${list.map(([k, t]) => `<button data-a="add" data-v="${k}" class="cat"><i>${t.icon}</i>${esc(t.name)}</button>`).join("")}</div>`).join("")
      + `<div class="fb"><button data-a="cat">Zurück</button></div>`;
    const base = `<button data-a="cat">＋ Hinzufügen</button><button data-a="multi" class="${imulti ? "on" : ""}">☑︎ Mehrere wählen</button>`;
    if (!isel.length) return `<p class="fm">Auto, Tonne, Baum, Stellplatz … antippen und mit dem Finger/der Maus verschieben. Danach erscheinen Drehen, Größe und Farbe. Straße, Einfahrt und Stellplätze findest du unter „＋ Hinzufügen“.</p><div class="fb">${base}<button data-a="reset">Vorschlag wiederherstellen</button></div>`;
    const sel = items.filter((it) => isel.includes(it.id));
    const acts = `<div class="fb"><button data-a="rotl">⟲ 45°</button><button data-a="rotr">⟳ 45°</button><button data-a="dup">⧉ Doppeln</button><button data-a="copy">📄 Kopieren</button><button data-a="del">🗑 Löschen</button><button data-a="none">Auswahl aufheben</button></div>`;
    if (sel.length > 1) {
      const kinds = new Set(sel.map((it) => it.kind)), t = ITEM_TYPES[sel[0].kind];
      return `<p class="fm">${sel.length} Objekte gewählt – zusammen ziehen, drehen, löschen.</p>` + (kinds.size === 1 && t.colors ? swatches("color", t.colors, sel[0].color) : "") + acts + `<div class="fb">${base}</div>`;
    }
    const it = sel[0], t = ITEM_TYPES[it.kind];
    const slider = (k, label, min, max, stp, val, unit) => `<label class="sl"><span>${label}</span><input type="range" data-k="${k}" min="${min}" max="${max}" step="${stp}" value="${val}"><b>${unit(val)}</b></label>`;
    let h = `<p class="fm"><i class="ic">${t.icon}</i> ${esc(t.name)}</p>`;
    if (t.variants) h += `<div class="fb">${t.variants.map(([k, n]) => `<button data-a="v" data-v="${k}" class="${it.v === k ? "on" : ""}">${n}</button>`).join("")}</div>`;
    if (t.colors) h += swatches("color", t.colors, it.color, t.colors2 ? "Korpus" : "Farbe");
    if (t.colors2) h += swatches("color2", t.colors2, it.color2, "Deckel");
    h += `<div class="sls">` + slider("s", "Größe", 20, 300, 5, Math.round((it.s || 1) * 100), (v) => `${v} %`) + slider("rot", "Drehen", 0, 359, 1, it.rot || 0, (v) => `${v}°`);
    if (t.len) h += slider("w", t.wide ? "Breite" : "Länge", 0.5, 30, 0.1, it.w || t.w || 3, (v) => `${fmt(Number(v).toFixed(2))} m`);
    if (t.wide) h += slider("d", "Länge", 1, 60, 0.1, it.d || t.d, (v) => `${fmt(Number(v).toFixed(2))} m`);
    if (t.wall) h += slider("h", "Höhe", 0, 8, 0.05, it.h ?? t.h, (v) => `${fmt(Number(v).toFixed(2))} m`);
    h += `</div>`;
    if (t.lamp) {
      const devs = (model.devices || []).filter((d) => ["light", "switch"].includes(d.domain));
      h += `<div class="fb"><button data-a="light" data-v="warm" class="${it.light !== "weiss" ? "on" : ""}">Warmweiß</button><button data-a="light" data-v="weiss" class="${it.light === "weiss" ? "on" : ""}">Weiß</button>`
        + `<label class="dev">Gerät: <select data-k="entity"><option value="">– leuchtet immer (Deko) –</option>${devs.map((d) => `<option value="${esc(d.id)}" ${it.entity === d.id ? "selected" : ""}>${esc(d.name)}</option>`).join("")}</select></label></div>`;
    }
    return h + acts + `<div class="fb">${base}</div>`;
  }
  function swatches(k, list, cur, label = "Farbe", farbe = cur) {
    const custom = cur && !list.some(([c]) => c === cur);
    return `<div class="fb sws"><span class="sl0">${label}</span>${list.map(([c, n]) => `<button data-a="${k}" data-v="${c}" title="${n}" class="sw0 ${cur === c ? "on" : ""}" style="background:${c || "linear-gradient(135deg,#8a7468,#5b544f 55%,#9a8c80)"}"></button>`).join("")}`
      + `<label class="sw0 own ${custom ? "on" : ""}" title="Eigene Farbe"><input type="color" data-k="${k}" value="${farbe || "#888888"}">🎨</label></div>`;
  }

  // ----- Haus & Dach, Grundstück -----
  // Dach zeigen, solange „Haus & Dach“ offen ist (im Außen-Blick ist es sonst weggehoben)
  function showRoof() {
    if (!upper) return;
    const want = fenceMode && etool === "house" ? 0 : (curFloor() || mode === "aussen" ? LIFT : 0);
    upper.userData.lift = want; upper.userData.want = true; upper.visible = true;
    if (rbox) { scene.remove(rbox); rbox.geometry.dispose(); rbox = null; }
    if (fenceMode && etool === "house" && rsel) {
      const parts = []; upper.traverse((o) => { if (o.isMesh && o.userData.roofItem === rsel) parts.push(o); });
      if (parts.length) { const b3 = new THREE.Box3(); for (const q of parts) b3.expandByObject(q); rbox = new THREE.Box3Helper(b3, 0x72e5cf); scene.add(rbox); }
    }
  }
  // Haus-Hülle und Grundstück neu bauen (ohne die Ansicht zu verändern)
  let shellPend = 0, gebaut = "";
  const huelle = (m) => { const b = buildingOf(m); return JSON.stringify([b.wall, b.wallUp, b.frameColor, b.glassColor, b.doorColor, b.shutterColor, b.base, b.neighbors, b.upper]); };
  function rebuildShell() {
    if (shellPend) return;
    shellPend = requestAnimationFrame(() => {
      shellPend = 0;
      Object.assign(model, clone(house));
      if (huelle(model) !== gebaut) { gebaut = huelle(model); buildStatic(true); redrawFences(); return showRoof(); }   // Wände, Rahmen, Türen, Sockel: ganzes Haus neu
      const ud = upper.userData, py = upper.position.y;
      root.remove(upper); disposeTree(upper);
      const eg = model.floors.find((f) => f.level === 0) || model.floors[0];
      upper = buildUpper(model, eg); upper.userData = ud; upper.position.y = py; root.add(upper);
      root.remove(site); disposeTree(site);
      const s2 = buildSite(model); site = s2.group; bounds = s2.bounds; root.add(site);
      root.updateMatrixWorld(true);
      panes = []; root.traverse((o) => { if (o.userData.pane) panes.push(o); });
      redrawFences(); showRoof(); buildDynamic();
    });
  }
  const roofList = () => house.roofItems || defaultRoofItems(model);
  const roofLen = (B) => (B.first === "quer" ? model.depth : model.width);     // Länge am First
  // eigenes Foto: verkleinern (dabei fallen Ort und Datum weg), hochladen, auf Dach oder Wand legen
  async function hausFoto(t) {
    const f = t.files?.[0], ziel = t.dataset.foto; if (!f || !onPhoto) return;
    const u = URL.createObjectURL(f);
    try {
      const i = new Image(); i.src = u; await i.decode();
      const k = Math.min(1, 1024 / Math.max(i.width, i.height)), c = document.createElement("canvas"); c.width = Math.round(i.width * k); c.height = Math.round(i.height * k); c.getContext("2d").drawImage(i, 0, 0, c.width, c.height);
      const id = await onPhoto(c.toDataURL("image/jpeg", 0.82)), B = buildingOf(house); remember();
      if (ziel === "dach") house.building = { ...B, roofMat: "foto", roofPhoto: id, roofSize: B.roofSize || 2 };
      else { const key = hoben ? "wallUp" : "wall"; house.building = { ...B, [key]: { mat: "foto", photo: id, size: B[key]?.size || 2.5 } }; }
      saveFences(); renderFenceTools(); rebuildShell();
    } catch (e) { alert("Das Foto ging nicht: " + (e?.message || "Bitte ein anderes Bild nehmen.")); } finally { URL.revokeObjectURL(u); }
  }
  function roofTap(cx, cy) {
    rayAt(cx, cy);
    const h = ray.intersectObject(upper, true).find((x) => x.object.userData.roofItem);
    rsel = h ? h.object.userData.roofItem : null;
    renderFenceTools(); showRoof();
  }
  function houseAction(a, v) {
    if (a === "newform") return onStart?.();
    if (a === "rsel") { rsel = v; renderFenceTools(); return showRoof(); }
    if (a === "htab") { htab = v; rsel = null; renderFenceTools(); return showRoof(); }
    if (a === "hoben") { hoben = v === "1"; return renderFenceTools(); }
    remember();
    const B = buildingOf(house);
    const bau = (p) => { house.building = { ...B, ...p }; for (const [k, x] of Object.entries(house.building)) if (x == null || x === "") delete house.building[k]; };
    const wand = (p) => { const k = hoben ? "wallUp" : "wall", w = { mat: "klinker", ...(B[k] || B.wall || {}), ...p }; if (!w.color) delete w.color; bau({ [k]: w }); };
    if (a === "htab" || a === "hoben") return;
    if (a === "upper") bau({ upper: Number(v) });
    if (a === "roof") bau({ roof: v, ...(v === "pult" && B.pitch > 25 ? { pitch: 12 } : v !== "pult" && v !== "flach" && v !== "ohne" && B.pitch < 15 ? { pitch: 38 } : {}), ...(v === "flach" && !FLACH_DECKUNG.includes(B.roofMat) ? { roofMat: null } : {}) });
    if (a === "first") bau({ first: v }); if (a === "dreh") bau({ dreh: B.dreh ? null : true });
    if (a === "roofMat") bau({ roofMat: v });
    if (["roofColor", "shutterColor", "frameColor", "glassColor", "doorColor"].includes(a)) bau({ [a]: v });
    if (a === "wmat") wand({ mat: v, color: v === "foto" ? null : WALLS[v].colors[0][0] });
    if (a === "wcolor") wand({ color: v });
    if (a === "wgleich") { hoben = false; bau({ wallUp: null }); }
    if (a === "btype") bau({ type: v, neighbors: v === "reihen" ? { left: true, right: true } : v === "doppel" ? { left: false, right: true } : null });
    if (a === "nb") bau({ neighbors: { ...(B.neighbors || {}), [v]: !B.neighbors?.[v] } });
    if (a === "radd") {
      const W = roofLen(B), list = roofList(), id = v + "_" + Math.random().toString(36).slice(2, 6);
      const it = { id, kind: v, side: "front", x: W / 2, ...{ pv: { w: Math.min(5, W / 3), rows: 2 }, gaube: { w: 2.2 }, dachfenster: { w: 1.1, u: 0.5 }, sat: { w: 1, u: 0.75, side: "back" }, kamin: { side: "back", w: 0.6, u: 0.8 } }[v] };
      house.roofItems = [...list, it]; rsel = id;
    }
    if (a === "rdel") { house.roofItems = roofList().filter((r) => r.id !== rsel); rsel = null; }
    if (a === "rside") house.roofItems = roofList().map((r) => (r.id === rsel ? { ...r, side: v } : r));
    if (a === "rdup") { const r0 = roofList().find((r) => r.id === rsel); if (r0) { const c = { ...r0, id: r0.kind + "_" + Math.random().toString(36).slice(2, 6), x: Math.min(roofLen(buildingOf(house)) - 0.5, r0.x + r0.w + 0.5) }; house.roofItems = [...roofList(), c]; rsel = c.id; } }
    if (a === "rreset") { house.roofItems = null; rsel = null; }
    if (a === "ground") house.plot = { ...plotNow(), ground: v };
    if (a === "pave") house.paving = Number(v) > 0 ? { w: Number(v), mat: house.paving?.mat || "platten" } : null;
    if (a === "pavemat") house.paving = { w: house.paving?.w || 0.6, mat: v };
    if (a === "plotreset") house.plot = null;
    saveFences(); rebuildShell();
  }
  function plotNow() {
    if (house.plot) return house.plot;
    const b = siteBounds({ ...model, plot: null }), W = model.width, D = model.depth, r = (x) => Math.round(x * 10) / 10;
    return { left: r(-b.x0), right: r(b.x1 - W), front: r(b.y1 - D), back: r(-b.y0), ground: "keiner" };
  }
  function houseInput(t, done) {
    if (t.dataset?.foto) { if (done) hausFoto(t); return; }
    const k = t.dataset?.k; if (!k) return;
    const val = Number(t.value), B = buildingOf(house);
    if (k === "pitch") house.building = { ...B, pitch: val };
    else if (k === "roofColor") house.building = { ...B, roofColor: t.value };
    else if (["shutterColor", "frameColor", "glassColor", "doorColor"].includes(k)) house.building = { ...B, [k]: t.value };
    else if (k === "wcolor" || k === "wsize") { const key = hoben ? "wallUp" : "wall"; house.building = { ...B, [key]: { mat: "klinker", ...(B[key] || B.wall || {}), ...(k === "wsize" ? { size: val } : { color: t.value }) } }; }
    else if (k === "base" || k === "roofSize") house.building = { ...B, [k]: val };
    else if (["left", "right", "front", "back"].includes(k)) house.plot = { ...plotNow(), [k]: val };
    else if (rsel) house.roofItems = roofList().map((r) => (r.id === rsel ? { ...r, [k]: val } : r));
    const lbl = t.closest("label")?.querySelector("b");
    if (lbl) lbl.textContent = k === "pitch" ? `${val}°` : k === "base" ? `${Math.round(val * 100)} cm` : k === "rows" ? `${val}` : k === "u" ? `${Math.round(val * 100)} %` : `${fmt(val.toFixed(1))} m`;
    if (etool === "plot") { const P = plotNow(), w = model.width + P.left + P.right, d = model.depth + P.front + P.back; const z = ftools.querySelector(".psize"); if (z) z.textContent = `Grundstück ${fmt(w.toFixed(1))} × ${fmt(d.toFixed(1))} m = ${Math.round(w * d)} m²`; }
    if (done) saveFences();
    rebuildShell();
  }
  const slider = (k, label, min, max, stp, val, txt) => `<label class="sl"><span>${label}</span><input type="range" data-k="${k}" min="${min}" max="${max}" step="${stp}" value="${val}"><b>${txt}</b></label>`;
  function houseTools() {
    const B = buildingOf(house), W = model.width;
    const chips = (a, list, cur) => list.map(([v, n]) => `<button data-a="${a}" data-v="${v}" class="${String(cur) === String(v) ? "on" : ""}">${n}</button>`).join("");
    const tab = (v, n) => `<button data-a="htab" data-v="${v}" class="${htab === v ? "on" : ""}">${n}</button>`, L = roofLen(B);
    const fotoWahl = (ziel, da) => (onPhoto ? `<div class="fb"><label class="fw">📷 ${da ? "Anderes Foto" : "Foto auswählen"}<input type="file" accept="image/*" data-foto="${ziel}"></label></div>` : "");
    let h = `<div class="fb"><span class="sw">${tab("dach", "Dach")}${tab("wand", "Fassade")}${tab("farbe", "Farben")}${tab("form", "Haus")}</span></div>`;
    if (htab === "wand") {
      const w = (hoben ? B.wallUp : null) || B.wall || { mat: "klinker" }, t = WALLS[w.mat];
      if (B.upper > 0) h += `<div class="fb"><span class="sl0">Bereich</span>${chips("hoben", [[0, B.wallUp ? "Erdgeschoss" : "Ganzes Haus"], [1, "Oben anders"]], hoben ? 1 : 0)}${B.wallUp ? `<button data-a="wgleich">Überall gleich</button>` : ""}</div>`;
      h += `<div class="fb">${chips("wmat", Object.entries(WALLS).map(([k, x]) => [k, x.name]), w.mat)}</div>`;
      if (w.mat === "foto") h += `<p class="fm small">Fotografiere ein Stück deiner Wand gerade von vorn, ohne Fenster und Schatten. Es wird über das ganze Haus gelegt.</p>` + fotoWahl("wand", w.photo) + `<div class="sls">${slider("wsize", "Breite", 0.3, 12, 0.1, w.size || 2.5, `${fmt((w.size || 2.5).toFixed(1))} m`)}</div><p class="fm small">Breite: So viele Meter Wand sind auf dem Foto zu sehen.</p>`;
      else h += swatches("wcolor", t.colors, w.color || t.colors[0][0], "Farbe", wandFarbe(w));
      return h;
    }
    if (htab === "farbe") return h + swatches("frameColor", FRAME_COLORS, B.frameColor || "", "Fensterrahmen") + swatches("glassColor", GLASS_COLORS, B.glassColor || "", "Fensterglas") + swatches("shutterColor", SHUTTER_COLORS, B.shutterColor, "Rollos") + swatches("doorColor", DOOR_COLORS, B.doorColor || "#1c1d21", "Haustür");
    if (htab === "form") {
      const n = echteOG(model), base = B.base ?? 0.9;
      h += `<div class="fb"><span class="sl0">Haustyp</span>${chips("btype", [["efh", "Einfamilienhaus"], ["doppel", "Doppelhaus"], ["reihen", "Reihenhaus"], ["mfh", "Mehrfamilienhaus"], ["wohnung", "Wohnung"]], B.type || "")}</div>`;
      h += `<div class="fb"><span class="sl0">Nachbar angebaut</span><button data-a="nb" data-v="left" class="${B.neighbors?.left ? "on" : ""}">links</button><button data-a="nb" data-v="right" class="${B.neighbors?.right ? "on" : ""}">rechts</button></div>`;
      h += `<div class="fb"><span class="sl0">Geschosse</span>${chips("upper", [[0, "nur EG"], [1, "+1"], [2, "+2"], [3, "+3"], [4, "+4"], [5, "+5"], [6, "+6"]].filter(([k]) => k >= n), B.upper)}</div>`;
      h += `<div class="sls">${slider("base", "Sockel", 0.1, 1.5, 0.05, base, `${Math.round(base * 100)} cm`)}</div><p class="fm small">Sockel: So hoch liegt der Boden im Erdgeschoss über dem Garten.</p>`;
      return h + (onStart ? `<div class="fb"><button data-a="newform">🏗 Neues Haus anlegen …</button></div>` : "");
    }
    h += `<div class="fb">${chips("roof", Object.entries(DACHFORMEN), B.roof)}</div>`;
    if (B.roof === "ohne") return h + `<p class="fm small">Ohne Dach sieht man von oben direkt in die Räume, gut für eine Wohnung.</p>`;
    const flachd = B.roof === "flach";
    if (!flachd) h += `<div class="fb">${["zelt", "tonne"].includes(B.roof) ? "" : `<span class="sl0">First</span>${chips("first", [["", "längs"], ["quer", "quer"]], B.first || "")}`}${B.roof === "pult" ? `<button data-a="dreh">⇄ Seite tauschen</button>` : ""}</div><div class="sls">${slider("pitch", "Neigung", B.roof === "pult" ? 3 : 10, B.roof === "pult" ? 45 : 60, 1, B.pitch, `${B.pitch}°`)}</div>`;
    h += `<div class="fb"><span class="sl0">Deckung</span>${chips("roofMat", [...(flachd ? [["", "Bitumen"]] : []), ...Object.entries(DECKUNG).filter(([k]) => !flachd || FLACH_DECKUNG.includes(k)).map(([k, x]) => [k === "ziegel" ? "" : k, x.name])], B.roofMat || "")}</div>`;
    if (B.roofMat === "foto") h += `<p class="fm small">Fotografiere ein Stück deines Dachs möglichst gerade von vorn.</p>` + fotoWahl("dach", B.roofPhoto) + `<div class="sls">${slider("roofSize", "Breite", 0.3, 12, 0.1, B.roofSize || 2, `${fmt((B.roofSize || 2).toFixed(1))} m`)}</div>`;
    else if (!flachd || B.roofMat) h += swatches("roofColor", ROOF_COLORS, B.roofColor, "Farbe");
    const list = roofList(), r = list.find((x) => x.id === rsel);
    h += `<div class="fb"><span class="sl0">Aufs Dach</span>${Object.entries(ROOF_ITEMS).filter(([k]) => k !== "gaube" || MIT_GAUBE.includes(B.roof)).map(([k, t]) => `<button data-a="radd" data-v="${k}">＋ ${t.icon} ${t.name}</button>`).join("")}</div>`;
    h += `<div class="fb chipsr">${list.map((x) => `<button data-a="rsel" data-v="${x.id}" class="${x.id === rsel ? "on" : ""}">${ROOF_ITEMS[x.kind].icon} ${ROOF_ITEMS[x.kind].name} ${x.side === "back" ? "hinten" : "vorne"}</button>`).join("")}</div>`;
    if (r) {
      h += `<div class="fb"><span class="sl0">Seite</span>${chips("rside", [["front", "vorne"], ["back", "hinten"]], r.side)}</div><div class="sls">`
        + slider("x", "Position", 0, L, 0.1, Math.min(L, r.x), `${fmt(r.x.toFixed(1))} m`) + (r.kind === "sat" ? "" : slider("w", "Breite", 0.3, L, 0.1, r.w, `${fmt(r.w.toFixed(1))} m`))
        + (r.kind === "pv" ? slider("rows", "Reihen", 1, 6, 1, r.rows || 3, `${r.rows || 3}`) : "")
        + (["kamin", "dachfenster", "sat"].includes(r.kind) ? slider("u", "Höhe", 0, 1, 0.05, r.u ?? 0.8, `${Math.round((r.u ?? 0.8) * 100)} %`) : "")
        + `</div><div class="fb"><button data-a="rdup">⧉ Doppeln</button><button data-a="rdel">🗑 Löschen</button></div>`;
    }
    h += `<div class="fb"><button data-a="rreset">Dach-Teile wie im Vorschlag</button></div>`;
    return h;
  }
  function plotTools() {
    const P = plotNow(), w = model.width + P.left + P.right, d = model.depth + P.front + P.back;
    const chips = (a, list, cur) => list.map(([v, n]) => `<button data-a="${a}" data-v="${v}" class="${String(cur) === String(v) ? "on" : ""}">${n}</button>`).join("");
    return `<p class="fm psize">Grundstück ${fmt(w.toFixed(1))} × ${fmt(d.toFixed(1))} m = ${Math.round(w * d)} m²</p>`
      + `<p class="fm small">Abstand von der Hauswand bis zur Grundstücksgrenze:</p><div class="sls">`
      + slider("left", "links", 0, 60, 0.1, P.left, `${fmt(P.left.toFixed(1))} m`) + slider("right", "rechts", 0, 60, 0.1, P.right, `${fmt(P.right.toFixed(1))} m`)
      + slider("front", "vorne", 0, 60, 0.1, P.front, `${fmt(P.front.toFixed(1))} m`) + slider("back", "hinten", 0, 60, 0.1, P.back, `${fmt(P.back.toFixed(1))} m`) + `</div>`
      + `<div class="fb"><span class="sl0">Boden</span>${chips("ground", [["rasen", "Rasen"], ["kies", "Kies"], ["erde", "Erde"], ["keiner", "wie bisher"]], house.plot?.ground || "keiner")}</div>`
      + `<div class="fb"><span class="sl0">Weg ums Haus</span>${chips("pave", [[0, "aus"], [0.4, "40 cm"], [0.6, "60 cm"], [0.8, "80 cm"], [1, "1 m"]], house.paving?.w || 0)}</div>`
      + (house.paving ? `<div class="fb"><span class="sl0">aus</span>${chips("pavemat", [["platten", "Platten"], ["kies", "Kies"]], house.paving.mat)}</div>` : "")
      + `<div class="fb"><button data-a="plotreset">Grundstück wie vorher</button></div>`;
  }

  // ---------- Geräte platzieren (Ziehen & Ablegen) ----------
  let drawer = null, drag = null;
  const marker = new THREE.Mesh(new THREE.RingGeometry(0.22, 0.34, 32), new THREE.MeshBasicMaterial({ color: 0x72e5cf, transparent: true, opacity: 0.9, side: THREE.DoubleSide, depthTest: false }));
  marker.rotation.x = -Math.PI / 2; marker.renderOrder = 10; marker.visible = false; scene.add(marker);
  function setEditing(on) {
    editing = on; renderRail();
    el.classList.toggle("editing", on);
    if (!on) { drawer?.remove(); drawer = null; return; }
    drawer = div("p3d-drawer");
    drawer.innerHTML = `<div class="dh"><b>Geräte platzieren</b><button class="x" title="Schließen">×</button></div>
      <p class="dm">Gerät auf den Plan ziehen – in einen Raum, in den Garten oder an die Hauswand. Zum Entfernen hierher zurückziehen.</p>
      <input class="ds" placeholder="Suchen …"><div class="dl"></div>`;
    $(".x", drawer).onclick = () => setEditing(false);
    $(".ds", drawer).oninput = fillDrawer;
    el.append(drawer); fillDrawer();
  }
  function fillDrawer() {
    if (!drawer) return;
    const q = $(".ds", drawer).value.trim().toLowerCase();
    const placed = new Set((model.placements || []).map((p) => p.id));
    const list = (model.devices || []).filter((d) => d.domain in ICON && (!q || (d.name + " " + d.id).toLowerCase().includes(q)))
      .sort((a, b) => placed.has(a.id) - placed.has(b.id) || a.name.localeCompare(b.name, "de"));
    const box2 = $(".dl", drawer); box2.innerHTML = "";
    if (!list.length) box2.innerHTML = `<p class="dm">Keine Geräte. Geräte erscheinen hier, wenn sie unter „Geräte“ freigegeben sind.</p>`;
    const roomName = (id) => [...model.floors.flatMap((f) => f.rooms), ...model.outdoor].find((r) => r.id === id)?.name;
    for (const d of list) {
      const it = div("di" + (placed.has(d.id) ? " placed" : ""));
      it.innerHTML = `<span class="ic">${iconFor(d.domain)}</span><span class="tx"><b>${esc(d.name)}</b><small>${placed.has(d.id) ? "📍 " : ""}${esc(roomName(d.room) || "ohne Raum")}</small></span>`;
      it.addEventListener("pointerdown", (e) => { e.preventDefault(); startDrag(e, d, false); });
      box2.append(it);
    }
  }
  function startDrag(e, dev, fromPin) {
    const ghost = div("p3d-ghost"); ghost.innerHTML = `<span>${iconFor(dev.domain)}</span>${esc(dev.name)}`;
    document.body.append(ghost);
    drag = { dev, fromPin, ghost, spot: null };
    controls.enabled = false;
    moveDrag(e);
    window.addEventListener("pointermove", moveDrag);
    window.addEventListener("pointerup", endDrag, { once: true });
  }
  function moveDrag(e) {
    if (!drag) return;
    drag.ghost.style.transform = `translate(${e.clientX + 12}px, ${e.clientY + 12}px)`;
    const r = renderer.domElement.getBoundingClientRect();
    const over = e.clientX >= r.left && e.clientX <= r.right && e.clientY >= r.top && e.clientY <= r.bottom && !(drawer && drawer.contains(document.elementFromPoint(e.clientX, e.clientY)));
    drag.spot = over ? dropAt(e.clientX, e.clientY) : null;
    marker.visible = !!drag.spot;
    if (drag.spot) { marker.position.copy(drag.spot.world); if (drag.spot.normal) marker.lookAt(drag.spot.world.clone().add(drag.spot.normal)); else marker.rotation.set(-Math.PI / 2, 0, 0); }
    drag.ghost.classList.toggle("ok", !!drag.spot);
    drawer?.classList.toggle("trash", !over && drag.fromPin);
  }
  async function endDrag(e) {
    window.removeEventListener("pointermove", moveDrag);
    const d = drag; drag = null; marker.visible = false; controls.enabled = true;
    d?.ghost.remove(); drawer?.classList.remove("trash");
    if (!d) return;
    const overDrawer = drawer && drawer.contains(document.elementFromPoint(e.clientX, e.clientY));
    try {
      if (d.spot) await onPlace?.(d.dev, d.spot.place);
      else if (overDrawer && d.fromPin) await onUnplace?.(d.dev);
    } catch (err) { alert(err.message); }
  }
  // Wohin fällt das Gerät? Böden des offenen Stockwerks, Gelände, Hauswand
  function dropAt(cx, cy) {
    rayAt(cx, cy);
    const cur = curFloor();
    const targets = [];
    if (cur) floors[cur.id].traverse((o) => { if (o.userData.drop === cur.id) targets.push(o); });
    site.traverse((o) => { if (o.userData.drop === "site" || (!cur && o.userData.facade)) targets.push(o); });
    if (!cur) for (const g of [upper, ...Object.values(floors)]) if (g.visible) g.traverse((o) => { if (o.userData.facade) targets.push(o); });
    const hit = ray.intersectObjects(targets, false)[0];
    if (!hit) return null;
    const world = hit.point.clone();
    const local = root.worldToLocal(hit.point.clone());
    const fl = hit.object.userData.drop && hit.object.userData.drop !== "site" ? hit.object.userData.drop : null;
    if (hit.object.userData.facade) {
      const n = hit.face.normal.clone().transformDirection(hit.object.matrixWorld);
      const out = local.clone().add(n.clone().multiplyScalar(0.12));
      world.add(n.clone().multiplyScalar(0.03));
      return { world, normal: n, place: { floor: "site", x: r2(out.x), y: r2(out.z), h: r2(Math.max(0.2, out.y)) } };
    }
    world.y += 0.03;
    if (fl) { const f = model.floors.find((x) => x.id === fl); return { world, place: { floor: fl, x: r2(local.x), y: r2(local.z), h: 0 }, f }; }
    return { world, place: { floor: "site", x: r2(local.x), y: r2(local.z), h: r2(Math.min(0, local.y)) } };
  }

  // ---------- Größe, Zeichnen, Animation ----------
  let raf = 0, alive = true, last = performance.now();
  const resize = () => {
    const w = canvasBox.clientWidth, h = canvasBox.clientHeight;
    if (!w || !h) return;
    renderer.setSize(w, h, false);
    camera.aspect = w / h; if (schmal()) camera.setViewOffset(w, h, 0, h * 0.24, w, h); else camera.clearViewOffset();
    camera.updateProjectionMatrix();
  };
  const ro = new ResizeObserver(resize); ro.observe(canvasBox);
  const ease = (t) => 1 - Math.pow(1 - t, 3);
  const loop = (now) => {
    if (!alive) return;
    raf = requestAnimationFrame(loop);
    if (!el.isConnected || !el.getClientRects().length) return;      // versteckt (anderer Reiter) → nicht zeichnen
    const dt = Math.min(0.05, (now - last) / 1000); last = now;
    // Stockwerke heben/senken
    for (const g of [upper, ...Object.values(floors)]) {
      if (!g) continue;
      const target = g.userData.base + g.userData.lift, cur = g.position.y;
      if (Math.abs(target - cur) > 0.01) { g.position.y += (target - cur) * Math.min(1, dt * 5); if (g.userData.want) g.visible = true; }
      else { g.position.y = target; g.visible = g.userData.want && g.userData.lift === 0; }
    }
    if (fly) {
      fly.t = Math.min(1, fly.t + dt / 1.1); const k = ease(fly.t);
      camera.position.lerpVectors(fly.p0, fly.p.pos, k); controls.target.lerpVectors(fly.t0, fly.p.target, k);
      if (fly.t >= 1) fly = null;
    }
    controls.update();
    renderer.render(scene, camera);
    placeLabels(false);
    if (fenceMode) placeFenceHandles(false);
  };

  // Einmalige Anpassung gespeicherter Außen-Objekte: 10 Tonnen statt 8, eigenes Auto (Sport-SUV in Kreide)
  function migrateItems(m) {
    if (!Array.isArray(m.items)) return;
    let ch = false;
    const bins = m.items.filter((it) => it.kind === "tonne");
    if (bins.length === 8 && !bins.some((it) => it.color === "#e3c21a")) {
      const p = { x0: Math.min(...bins.map((b) => b.x)) - 0.6, x1: Math.max(...bins.map((b) => b.x)) + 0.5, y0: Math.min(...bins.map((b) => b.y)) - 0.5, y1: Math.max(...bins.map((b) => b.y)) + 1.6 };
      m.items = m.items.filter((it) => it.kind !== "tonne");
      defaultBins(p).forEach((t, i) => m.items.push({ id: "tonne_n" + i, kind: "tonne", ...itemDefaults("tonne"), x: Math.round(t.x * 100) / 100, y: Math.round(t.y * 100) / 100, ...t.o }));
      ch = true;
    }
    const suv = m.items.find((it) => it.kind === "auto" && it.v === "suv");
    if (suv && !m.items.some((it) => it.kind === "auto" && it.v === "macan")) { suv.v = "macan"; suv.color = "#c9c6bb"; ch = true; }
    if (ch) onItems?.(clone(m.items));
  }
  // Noch kein Haus: nichts zeichnen (ein Grundstück von 0 × 0 Metern lässt sich nicht bauen), sondern zum Anlegen einladen
  let leer = null;
  const hatHaus = (m) => m?.floors?.length > 0 && m.width > 0 && m.depth > 0;
  function zeigLeer(m) {
    model = m; mode = "haus"; sel = null; onRoom?.(null);
    if (furnMode) setFurnMode(false);
    if (fenceMode) setFenceMode(false);
    if (editing) setEditing(false);
    if (root) { scene.remove(root); disposeTree(root); }
    root = site = upper = nachbarn = dynamic = bounds = null; floors = {}; panes = []; pickRooms = []; pins = []; labelEls = [];
    labels.innerHTML = ""; rail.innerHTML = ""; hint.textContent = ""; el.classList.add("ohnehaus");
    if (leer) return;
    leer = div("p3d-leer");
    leer.innerHTML = `<b>Hier entsteht dein Haus</b><p>Wohnung, Einfamilienhaus, Reihenhaus oder Mehrfamilienhaus: In ein paar Schritten steht es in 3D da. Räume, Türen, Fenster und Möbel passt du danach an.</p>${onStart ? `<button class="ok">Haus anlegen</button>` : ""}`;
    if (onStart) $("button", leer).onclick = () => onStart();
    el.append(leer);
  }
  function update(m, { keepView = true } = {}) {
    if (!hatHaus(m)) return zeigLeer(m);
    if (leer) { leer.remove(); leer = null; el.classList.remove("ohnehaus"); model = null; keepView = false; }
    migrateItems(m);
    const geoKey = (x) => JSON.stringify([x.width, x.depth, x.floors.map((f) => [f.level, f.attic, f.rooms.map((r) => [r.id, r.shapes, r.visible, r.kind, r.floor]), f.doors, f.windows, f.stairs]), x.outdoor.map((o) => o.shapes), x.building?.real ? Object.entries(x.furniture || {}).filter(([k]) => k.includes(":r")) : 0]);
    const hausKey = (x) => { const b = buildingOf(x); return JSON.stringify([Object.keys(b).sort().map((k) => [k, b[k]]), x.roofItems, x.plot, x.paving]); };
    const changed = !model || geoKey(model) !== geoKey(m), aussen = !changed && hausKey(model) !== hausKey(m);
    model = m; if (m.building?.real && !RF) moebelLaden().then(() => { if (alive && bounds && echt()) buildStatic(true); }).catch(() => {});
    if (mode !== "haus" && mode !== "aussen" && !curFloor()) mode = "haus";
    if ((changed || aussen) && !furnMode && !fenceMode) buildStatic(aussen); else { buildDynamic(); if (!fenceMode) redrawItems(); }
    for (const l of labelEls) l.el.classList.toggle("sel", l.id === sel);   // nur markieren, Karte nicht neu öffnen
    fillDrawer();
    if (!keepView) { controls.maxDistance = span() * 3; flyTo(preset(), true); }
  }

  resize();
  if (load) { const m = await load(); await moebelLaden(m).catch(() => {}); update(m); }
  controls.minDistance = 4; controls.maxDistance = bounds ? span() * 3 : 120;
  requestAnimationFrame(loop);

  return {
    update, setMode: (m) => { if (bounds) setMode(m); }, resetView: () => { if (bounds) flyTo(preset()); },
    clearSelection: () => { sel = null; for (const l of labelEls) l.el.classList.remove("sel"); },
    setFloor: (i) => setMode(i < 0 ? "haus" : model.floors[i]?.id || "haus"),
    setFurniture: (on) => { showFurniture = !!on; localStorage.setItem("hv3d_furniture", on ? "1" : "0"); if (bounds) buildStatic(); },
    get furniture() { return showFurniture; },
    get mode() { return mode; },
    get floor() { return model.floors.findIndex((f) => f.id === mode); },
    dispose() {
      alive = false; cancelAnimationFrame(raf); ro.disconnect(); controls.dispose();
      if (root) disposeTree(root);
      renderer.dispose(); el.innerHTML = "";
    },
  };
}

// ---------- Innentreppe (Öffnung im Boden) ----------
// Stufen von yLow bis yHigh; top = Seite der obersten Stufe. yLow = yHigh → Podest (ebene Fläche).
function innerStairs(t, yLow, yHigh) {
  const g = new THREE.Group();
  const mat = t.material === "stone" ? M.stair() : M.wood();
  const alongY = t.top === "y0" || t.top === "y1", len = alongY ? t.y1 - t.y0 : t.x1 - t.x0;
  const rise = yHigh - yLow;
  if (t.onlyDoor) { /* nur die Tür */ } else if (rise < 0.02) {   // Podest
    g.add(box(t.x1 - t.x0, 0.25, t.y1 - t.y0, mat, (t.x0 + t.x1) / 2, yHigh - 0.125, (t.y0 + t.y1) / 2));
  } else {
    const n = t.steps || Math.max(8, Math.round(rise / 0.18)), run = len / n;
    for (let i = 0; i < n; i++) {
      const top = yLow + rise * (i + 1) / n;                       // i = 0 unterste Stufe
      const s0 = (n - 1 - i) * run;                                // Abstand der Stufe von der oberen Kante
      let cx, cz, sx, sz;
      if (alongY) { sx = t.x1 - t.x0; sz = run; cx = (t.x0 + t.x1) / 2; cz = t.top === "y1" ? t.y1 - s0 - run / 2 : t.y0 + s0 + run / 2; }
      else { sz = t.y1 - t.y0; sx = run; cz = (t.y0 + t.y1) / 2; cx = t.top === "x1" ? t.x1 - s0 - run / 2 : t.x0 + s0 + run / 2; }
      const foot = Math.min(top - yLow, 0.6);                      // keine Klötze bis ganz unten, eher Stufenplatten
      g.add(box(sx, foot, sz, mat, cx, top - foot / 2, cz));
    }
  }
  if (t.door) {                                                   // Tür an der obersten Stufe (geschlossen, mit Zarge)
    const across = alongY ? t.x1 - t.x0 : t.y1 - t.y0, dh = 2.0;
    const ex = t.top === "x0" ? t.x0 : t.top === "x1" ? t.x1 : (t.x0 + t.x1) / 2;
    const ez = t.top === "y0" ? t.y0 : t.top === "y1" ? t.y1 : (t.y0 + t.y1) / 2;
    const add = (w, h, d, m, y) => g.add(alongY ? box(w, h, d, m, ex, y, ez) : box(d, h, w, m, ex, y, ez));
    add(across - 0.1, dh - 0.03, 0.05, M.door(), yHigh + dh / 2);
    add(across, 0.05, 0.1, M.frame(), yHigh + dh + 0.025);
    for (const s of [-1, 1]) {
      const off = s * (across / 2 - 0.025);
      g.add(alongY ? box(0.05, dh, 0.1, M.frame(), ex + off, yHigh + dh / 2, ez) : box(0.1, dh, 0.05, M.frame(), ex, yHigh + dh / 2, ez + off));
    }
  }
  return g;
}
// Geländer: ohne Angabe an der Längsseite zur Raummitte und an der unteren Stirnseite (oben ca. 90 cm Zugang frei);
// mit t.rails nur an den genannten Kanten, über die ganze Länge.
function stairRailing(g, t) {
  const alongY = t.top === "y0" || t.top === "y1";
  const mat = M.fence(), gap = 0.9;
  const rail = (ax, az, bx, bz) => {
    const len = Math.hypot(bx - ax, bz - az); if (len < 0.2) return;
    const m = box(len, 0.05, 0.05, mat, (ax + bx) / 2, 0.95, (az + bz) / 2); m.rotation.y = -Math.atan2(bz - az, bx - ax); g.add(m);
    const k = Math.max(1, Math.round(len / 0.9));
    for (let i = 0; i <= k; i++) g.add(box(0.04, 1.2, 0.04, mat, ax + (bx - ax) * i / k, 0.35, az + (bz - az) * i / k));
  };
  if (Array.isArray(t.rails)) {
    for (const e of t.rails) {
      if (e === "x0" || e === "x1") { const x = e === "x0" ? t.x0 - 0.03 : t.x1 + 0.03; rail(x, t.y0, x, t.y1); }
      else { const z = e === "y0" ? t.y0 - 0.03 : t.y1 + 0.03; rail(t.x0, z, t.x1, z); }
    }
    return;
  }
  if (alongY) {
    const x = t.x0 - 0.03;
    if (t.top === "y0") { rail(x, t.y0 + gap, x, t.y1 + 0.03); rail(x, t.y1 + 0.03, t.x1, t.y1 + 0.03); }
    else { rail(x, t.y0 - 0.03, x, t.y1 - gap); rail(x, t.y0 - 0.03, t.x1, t.y0 - 0.03); }
  } else {
    const z = t.y0 - 0.03;
    if (t.top === "x0") { rail(t.x0 + gap, z, t.x1 + 0.03, z); rail(t.x1 + 0.03, z, t.x1 + 0.03, t.y1); }
    else { rail(t.x0 - 0.03, z, t.x1 - gap, z); rail(t.x0 - 0.03, z, t.x0 - 0.03, t.y1); }
  }
}
// Möbel-Rechteck so verkleinern, dass nichts auf der Treppe steht
function besideStairs(rect, stairs) {
  if (!rect) return rect;
  let r = { ...rect };
  for (const t of stairs) {
    if (t.x1 <= r.x0 || t.x0 >= r.x1 || t.y1 <= r.z0 || t.y0 >= r.z1) continue;
    const opts = [{ ...r, x1: Math.min(r.x1, t.x0 - 0.1) }, { ...r, x0: Math.max(r.x0, t.x1 + 0.1) },
      { ...r, z1: Math.min(r.z1, t.y0 - 0.1) }, { ...r, z0: Math.max(r.z0, t.y1 + 0.1) }];
    r = opts.reduce((a, b) => ((b.x1 - b.x0) * (b.z1 - b.z0) > (a.x1 - a.x0) * (a.z1 - a.z0) ? b : a));
  }
  r.area = (r.x1 - r.x0) * (r.z1 - r.z0);
  return r;
}

// ---------- Innenwände ----------
// Jede Kante der Raumflächen wird zur Wand (nach außen versetzt). Kanten an der Außenwand entfallen (die baut facade()),
// Kanten zwischen Flächen desselben Raums auch; an Türen bleibt eine Lücke.
function edgesOf(room) {
  const edges = [];
  for (const sh of room.shapes) {
    const ccw = signedArea(sh) > 0;
    for (let i = 0; i < sh.length; i++) {
      const a = sh[i], b = sh[(i + 1) % sh.length];
      const dx = b[0] - a[0], dy = b[1] - a[1], len = Math.hypot(dx, dy);
      if (len < 0.05) continue;
      let nx = dy / len, ny = -dx / len;
      if (!ccw) { nx = -nx; ny = -ny; }
      edges.push({ a, b, nx, ny, shape: sh });
    }
  }
  return edges;
}
function onOutline(e, W, D) {
  const m = 0.45;
  if (Math.abs(e.a[1] - e.b[1]) < 0.01) return (e.ny < 0 && e.a[1] < m) || (e.ny > 0 && e.a[1] > D - m);
  if (Math.abs(e.a[0] - e.b[0]) < 0.01) return (e.nx < 0 && e.a[0] < m) || (e.nx > 0 && e.a[0] > W - m);
  return false;
}
function gapTo(e, others) {
  let best = null;
  for (const f of others) {
    if (!parallel(e, f) || e.nx * f.nx + e.ny * f.ny > -0.9) continue;
    const g = lineDist(e, f.a);
    if (g < 0.02 || g > 0.4) continue;
    const t1 = projT(e, f.a), t2 = projT(e, f.b);
    if (Math.max(t1, t2) <= 0.02 || Math.min(t1, t2) >= 0.98) continue;
    if (best == null || g < best) best = g;
  }
  return best;
}
function wallSegments(room, floor, W, D) {
  const doors = floor.doors || [];
  const edges = edgesOf(room);
  const others = floor.rooms.filter((r) => r !== room).flatMap(edgesOf);
  const out = [];
  for (const e of edges) {
    if (onOutline(e, W, D)) continue;
    let parts = [[0, 1]];
    const along = (p) => projT(e, p);
    for (const f of edges) {
      if (f.shape === e.shape || !parallel(e, f) || e.nx * f.nx + e.ny * f.ny > -0.9) continue;
      if (lineDist(e, f.a) > 0.2) continue;
      parts = subtract(parts, along(f.a), along(f.b));
    }
    for (const d of doors) {
      const horiz = d.dir === "h";
      const eHoriz = Math.abs(e.b[1] - e.a[1]) < 0.01, eVert = Math.abs(e.b[0] - e.a[0]) < 0.01;
      if ((horiz && !eHoriz) || (!horiz && !eVert)) continue;
      if (lineDist(e, [d.x, d.y]) > 0.3) continue;
      const half = d.len / 2;
      const p1 = horiz ? [d.x - half, d.y] : [d.x, d.y - half], p2 = horiz ? [d.x + half, d.y] : [d.x, d.y + half];
      parts = subtract(parts, along(p1), along(p2));
    }
    // Zwischen zwei Räumen nur eine Wand bauen: die Kante mit der kleineren Raum-Kennung gewinnt
    const thick = gapTo(e, others) ?? WALL_T;
    const off = thick / 2;
    for (const [t0, t1] of parts) {
      if ((t1 - t0) * dist(e.a, e.b) < 0.08) continue;
      const p = (t) => [e.a[0] + (e.b[0] - e.a[0]) * t + e.nx * off, e.a[1] + (e.b[1] - e.a[1]) * t + e.ny * off];
      out.push({ seg: [p(t0), p(t1)], thick });
    }
  }
  return out;
}
// Sturz über Innentüren (nicht an der Außenwand)
function lintels(floor, W, D) {
  // Offene Durchgänge gehen bis zur Decke (keine Wand darüber), nur echte Türen bekommen einen Sturz
  return (floor.doors || []).filter((d) => !d.open && !(d.dir === "h" ? d.y < 0.3 || d.y > D - 0.3 : d.x < 0.3 || d.x > W - 0.3)).map((d) => ({ ...d, top: 2.05 }));
}
function addLintel(g, d, wh, mat) {
  if (d.top >= wh - 0.02) return;
  const h = wh - d.top, w = d.len + 0.02;
  const m = d.dir === "h" ? box(w, h, 0.14, mat, d.x, d.top + h / 2, d.y) : box(0.14, h, w, mat, d.x, d.top + h / 2, d.y);
  g.add(m);
}
function addWall(group, [a, b], thick, height, mat, topMat) {
  const len = dist(a, b) + thick;
  const geo = new THREE.BoxGeometry(len, height, thick);
  const m = new THREE.Mesh(geo, [mat, mat, topMat, mat, mat, mat]);
  m.position.set((a[0] + b[0]) / 2, height / 2, (a[1] + b[1]) / 2);
  m.rotation.y = -Math.atan2(b[1] - a[1], b[0] - a[0]);
  m.castShadow = true; m.receiveShadow = true;
  group.add(m);
}
function person(x, z) {
  const g = new THREE.Group();
  const mat = new THREE.MeshStandardMaterial({ color: C.person, roughness: 0.55, emissive: 0x3a1a08 });
  const body = new THREE.Mesh(new THREE.CapsuleGeometry(0.17, 0.75, 6, 14), mat); body.position.y = 0.6;
  const head = new THREE.Mesh(new THREE.SphereGeometry(0.15, 18, 14), mat); head.position.y = 1.2;
  for (const m of [body, head]) { m.castShadow = true; g.add(m); }
  g.position.set(x, 0.03, z);
  return g;
}
function roomCenter(r) {
  const big = r.shapes.reduce((a, b) => (Math.abs(signedArea(b)) > Math.abs(signedArea(a)) ? b : a));
  const c = centroid(big);
  const inside = pointIn(c, big) ? c : bboxCenter(big);
  return { x: inside[0], z: inside[1] };
}
const dist = (a, b) => Math.hypot(b[0] - a[0], b[1] - a[1]);
const r2 = (v) => Math.round(v * 100) / 100;
function signedArea(sh) { let s = 0; for (let i = 0; i < sh.length; i++) { const [x1, y1] = sh[i], [x2, y2] = sh[(i + 1) % sh.length]; s += x1 * y2 - x2 * y1; } return s / 2; }
function centroid(sh) {
  let a = 0, cx = 0, cy = 0;
  for (let i = 0; i < sh.length; i++) { const [x1, y1] = sh[i], [x2, y2] = sh[(i + 1) % sh.length]; const f = x1 * y2 - x2 * y1; a += f; cx += (x1 + x2) * f; cy += (y1 + y2) * f; }
  return a ? [cx / (3 * a), cy / (3 * a)] : bboxCenter(sh);
}
function bboxCenter(sh) { const xs = sh.map((p) => p[0]), ys = sh.map((p) => p[1]); return [(Math.min(...xs) + Math.max(...xs)) / 2, (Math.min(...ys) + Math.max(...ys)) / 2]; }
function pointIn([x, y], sh) {
  let inside = false;
  for (let i = 0, j = sh.length - 1; i < sh.length; j = i++) {
    const [xi, yi] = sh[i], [xj, yj] = sh[j];
    if ((yi > y) !== (yj > y) && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi) inside = !inside;
  }
  return inside;
}
function parallel(e, f) {
  const ex = e.b[0] - e.a[0], ey = e.b[1] - e.a[1], fx = f.b[0] - f.a[0], fy = f.b[1] - f.a[1];
  return Math.abs(ex * fy - ey * fx) / (Math.hypot(ex, ey) * Math.hypot(fx, fy)) < 0.02;
}
function lineDist(e, p) { const ex = e.b[0] - e.a[0], ey = e.b[1] - e.a[1]; return Math.abs(ex * (p[1] - e.a[1]) - ey * (p[0] - e.a[0])) / Math.hypot(ex, ey); }
function projT(e, p) { const ex = e.b[0] - e.a[0], ey = e.b[1] - e.a[1]; return ((p[0] - e.a[0]) * ex + (p[1] - e.a[1]) * ey) / (ex * ex + ey * ey); }
function subtract(parts, t1, t2) {
  const lo = Math.min(t1, t2), hi = Math.max(t1, t2), out = [];
  for (const [a, b] of parts) {
    if (hi <= a || lo >= b) { out.push([a, b]); continue; }
    if (lo > a) out.push([a, lo]);
    if (hi < b) out.push([hi, b]);
  }
  return out;
}
function disposeTree(obj) {
  obj.traverse((o) => {
    o.geometry?.dispose();
    for (const m of [].concat(o.material || [])) if (!m.userData?.keep) m.dispose?.();
  });
}
function div(cls) { const d = document.createElement("div"); d.className = cls; return d; }
const $ = (s, el) => el.querySelector(s);
const fmt = (v) => String(v).replace(".", ",");
const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]);
