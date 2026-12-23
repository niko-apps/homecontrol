// Home Control – © 2026 Niko.T (github.com/niko-apps) · MIT-Lizenz
// Home Control – Raum-Editor: Hausmodell in Metern. Räume umbenennen, zusammenlegen, ein-/ausblenden,
// mit Home-Assistant-Bereichen verknüpfen und Geräte hineinziehen (oder antippen, wenn ein Raum gewählt ist).
// Nutzt die Helfer aus app.js ($, h, api, post, flash) und iconOf aus rooms.js.
"use strict";

let MODEL = null;
const ED = { floor: 0, sel: [], multi: false, q: "" };
const KIND_NAMES = { room: "Raum", stairs: "Treppe", passage: "Durchgang", corridor: "Gang", shared: "Gemeinschaftsraum", rented: "Vermietet" };
const SVGNS = "http://www.w3.org/2000/svg";
const sv = (tag, attrs = {}, ...kids) => {
  const e = document.createElementNS(SVGNS, tag);
  for (const [k, v] of Object.entries(attrs)) if (v !== null && v !== undefined) e.setAttribute(k, v);
  for (const k of kids) if (k) e.append(k.nodeType ? k : document.createTextNode(String(k)));
  return e;
};

async function renderEditor() {
  try { MODEL = await api("api/admin/house-model"); } catch (e) { $("#edPlan").textContent = "Fehler: " + e.message; return; }
  const ids = new Set(allPlaces().map((p) => p.id));
  ED.sel = ED.sel.filter((id) => ids.has(id));
  if (ED.floor > MODEL.floors.length) ED.floor = 0;
  drawEditor();
}
// Alle Räume + Außenbereiche als flache Liste.
const allPlaces = () => [...MODEL.floors.flatMap((f) => f.rooms), ...MODEL.outdoor];
const placeById = (id) => allPlaces().find((p) => p.id === id);
const outdoorTab = () => ED.floor === MODEL.floors.length;

async function edAction(body, quiet) {
  try { const r = await post("api/admin/house-model", body); if (!quiet) flash(); await renderEditor(); return r; }
  catch (e) { alert("Fehler: " + e.message); }
}

function drawEditor() {
  const y = window.scrollY;
  drawEditorInner();
  window.scrollTo(0, y);
}
function drawEditorInner() {
  const empty = !MODEL.floors.length;
  // Stockwerk-Auswahl
  const seg = $("#edFloors"); seg.innerHTML = "";
  [...MODEL.floors.map((f) => f.name), ...(empty ? [] : ["Außen"])].forEach((name, i) => {
    const l = h("label", { class: ED.floor === i ? "on" : "" }, name);
    l.onclick = () => { ED.floor = i; ED.sel = []; drawEditor(); };
    seg.append(l);
  });
  $("#edExport").hidden = empty;
  $("#edHint").replaceChildren(...(empty   // einzelne Textstücke, damit jedes übersetzt wird
    ? ["Noch kein Haus. Mit „Haus anlegen“ steht es in ein paar Schritten da, danach kannst du hier alles anpassen."]
    : ["Raum antippen = auswählen. Geräte von unten auf einen Raum ziehen – oder Raum wählen und Gerät antippen. ",
      "Zum Zusammenlegen „Mehrere wählen“ einschalten (oder Umschalttaste halten)."]));
  const plan = $("#edPlan"); plan.innerHTML = "";
  if (empty) { $("#edSide").innerHTML = ""; $("#edTray").innerHTML = ""; HCBau.leiste(); return; }
  if (outdoorTab()) drawOutdoor(plan); else drawFloor(plan, MODEL.floors[ED.floor]);
  HCBau.leiste();
  if (outdoorTab() || !HCBau.aktiv()) drawSide();
  drawTray();
}

// ---------- Grundriss eines Stockwerks als SVG (1 Einheit = 1 Meter) ----------
function drawFloor(box, floor) {
  const pad = 0.4, W = MODEL.width || 20, D = MODEL.depth || 10;
  const svg = sv("svg", { viewBox: `${-pad} ${-pad - 0.5} ${W + 2 * pad} ${D + 2 * pad + 1}`, class: "edsvg" });
  svg.append(sv("text", { x: W / 2, y: -0.25, class: "edside-lbl" }, "Rückseite"), sv("text", { x: W / 2, y: D + 0.6, class: "edside-lbl" }, "Vorderseite"));
  svg.append(sv("rect", { x: 0, y: 0, width: W, height: D, class: "edhouse" }));
  for (const r of floor.rooms) {
    const g = sv("g", { class: `edroom k-${r.kind}` + (r.visible ? "" : " hid") + (ED.sel.includes(r.id) ? " sel" : "") + (r.lightsOn ? " lit" : "") + (r.occupied ? " occ" : ""), "data-id": r.id });
    // Erst die Umrisse, dann die Flächen ohne Rand darüber: so verschwinden Linien zwischen zusammengelegten Flächen.
    const pts = r.shapes.map((sh) => sh.map((p) => p.join(",")).join(" "));
    for (const p of pts) g.append(sv("polygon", { points: p, class: "edl" }));
    for (const p of pts) g.append(sv("polygon", { points: p, class: "edf" }));
    // Schild in die Mitte der größten Fläche
    const big = r.shapes.reduce((a, b) => (bboxArea(b) > bboxArea(a) ? b : a));
    const bb = bbox(big), cx = (bb.x0 + bb.x1) / 2, cy = (bb.y0 + bb.y1) / 2;
    const fs = Math.max(0.18, Math.min(0.36, (bb.x1 - bb.x0) / (r.name.length * 0.62)));
    g.append(sv("text", { x: cx, y: cy - 0.05, "font-size": fs, class: "edname" }, r.name));
    const facts = [r.temp != null ? `${String(r.temp).replace(".", ",")}°` : null, r.humidity != null ? `${r.humidity}%` : null,
      r.devices.length ? `${r.devices.length} Ger.` : null, r.occupied ? "🧍" : null].filter(Boolean).join(" · ");
    if (facts) g.append(sv("text", { x: cx, y: cy + fs * 1.05, "font-size": fs * 0.72, class: "edfacts" }, facts));
    g.onclick = (ev) => { if (!HCBau.aktiv()) pick(r.id, ev.shiftKey || ev.metaKey || ev.ctrlKey); };
    dropTarget(g, r.id);
    svg.append(g);
  }
  for (const d of floor.doors || []) {
    const half = d.len / 2;
    svg.append(sv("line", d.dir === "h" ? { x1: d.x - half, y1: d.y, x2: d.x + half, y2: d.y, class: "eddoor" } : { x1: d.x, y1: d.y - half, x2: d.x, y2: d.y + half, class: "eddoor" }));
  }
  box.append(svg);
  HCBau.flaeche(svg, floor);
}
const bbox = (sh) => ({ x0: Math.min(...sh.map((p) => p[0])), x1: Math.max(...sh.map((p) => p[0])), y0: Math.min(...sh.map((p) => p[1])), y1: Math.max(...sh.map((p) => p[1])) });
const bboxArea = (sh) => { const b = bbox(sh); return (b.x1 - b.x0) * (b.y1 - b.y0); };

// ---------- Außenbereiche als Kacheln ----------
const SIDE_NAMES = { front: "Vorderseite", back: "Rückseite", left: "links", right: "rechts", around: "rund ums Haus" };
function drawOutdoor(box) {
  const grid = h("div", { class: "edout" });
  for (const o of MODEL.outdoor) {
    const el = h("div", { class: "edtile" + (ED.sel.includes(o.id) ? " sel" : "") + (o.lightsOn ? " lit" : "") },
      h("b", {}, o.name), h("span", { class: "muted" }, SIDE_NAMES[o.side] || ""),
      h("span", { class: "muted" }, [o.temp != null ? `${o.temp}°` : null, `${o.devices.length} ${o.devices.length === 1 ? "Gerät" : "Geräte"}`, o.occupied ? "🧍 Bewegung" : null].filter(Boolean).join(" · ")));
    el.onclick = () => pick(o.id, false);
    dropTarget(el, o.id);
    grid.append(el);
  }
  box.append(grid);
}

function pick(id, add) {
  if (add || ED.multi) ED.sel = ED.sel.includes(id) ? ED.sel.filter((x) => x !== id) : [...ED.sel, id];
  else ED.sel = ED.sel.length === 1 && ED.sel[0] === id ? [] : [id];
  drawEditor();
}

// Gerät per Ziehen (Maus) auf Raum oder Kachel fallen lassen.
function dropTarget(el, roomId) {
  el.addEventListener("dragover", (ev) => { if (ev.dataTransfer.types.includes("text/x-entity")) { ev.preventDefault(); el.classList.add("drop"); } });
  el.addEventListener("dragleave", () => el.classList.remove("drop"));
  el.addEventListener("drop", (ev) => {
    ev.preventDefault(); el.classList.remove("drop");
    const id = ev.dataTransfer.getData("text/x-entity");
    if (id) edAction({ action: "assign", entity_id: id, room: roomId });
  });
}
function devChip(d, extra) {
  const c = h("span", { class: "chip edchip" + (d.fixed ? " fixed" : ""), draggable: "true", title: `${d.id} · ${d.state}` },
    h("span", { class: "ic" }, iconOf({ id: d.id })), h("span", { class: "nm" }, d.name),
    h("span", { class: "st" + (["on", "open", "playing"].includes(d.state) ? " live" : "") }, d.state), extra || null);
  c.addEventListener("dragstart", (ev) => { ev.dataTransfer.setData("text/x-entity", d.id); ev.dataTransfer.effectAllowed = "move"; });
  return c;
}

// ---------- Seitenleiste: gewählter Raum (oder mehrere zum Zusammenlegen) ----------
function drawSide() {
  const side = $("#edSide"); side.innerHTML = "";
  const multi = h("label", { class: "chk" }, h("input", { type: "checkbox", checked: ED.multi, onchange: (e) => { ED.multi = e.target.checked; } }), "Mehrere wählen");
  side.append(multi);
  if (!ED.sel.length) { side.append(h("p", { class: "muted" }, "Kein Raum gewählt. Tippe im Plan auf einen Raum.")); return; }

  if (ED.sel.length > 1) {
    const rooms = ED.sel.map(placeById);
    const name = h("input", { value: rooms[0].name, placeholder: "Name des neuen Raums" });
    side.append(h("h3", {}, `${rooms.length} Räume gewählt`),
      h("p", { class: "muted" }, rooms.map((r) => r.name).join(" + ")),
      h("label", { class: "row" }, h("span", { class: "grow" }, "Neuer Name"), name),
      h("div", { class: "btns" },
        h("button", { onclick: async () => {
          if (!confirm(`${rooms.map((r) => r.name).join(", ")} zu einem Raum „${name.value}“ zusammenlegen?\n\nGeräte und Home-Assistant-Bereiche bleiben erhalten.`)) return;
          const r = await edAction({ action: "merge", ids: ED.sel, name: name.value });
          if (r?.room) ED.sel = [r.room.id], drawEditor();
        } }, "🔗 Zusammenlegen"),
        h("button", { class: "sec", onclick: () => { ED.sel = []; drawEditor(); } }, "Abbrechen")));
    return;
  }

  const r = placeById(ED.sel[0]);
  const isOutdoor = MODEL.outdoor.includes(r);
  const name = h("input", { value: r.name });
  name.onchange = () => edAction({ action: "rename", id: r.id, name: name.value });
  side.append(h("h3", {}, r.name),
    h("p", { class: "muted" }, [isOutdoor ? "Außenbereich" : KIND_NAMES[r.kind], r.area ? `${String(r.area).replace(".", ",")} m²` : null,
      r.temp != null ? `${String(r.temp).replace(".", ",")} °C` : null, r.humidity != null ? `${r.humidity} % Feuchte` : null].filter(Boolean).join(" · ")),
    h("label", { class: "row" }, h("span", { class: "grow" }, "Name"), name));
  if (!isOutdoor) {
    side.append(h("label", { class: "row" }, h("span", { class: "grow" }, "In Apps zeigen"),
      h("input", { type: "checkbox", checked: r.visible, onchange: (e) => edAction({ action: "visible", id: r.id, visible: e.target.checked }) })));
  }

  HCBau.raumExtra(side, r);

  // Home-Assistant-Bereiche
  const owner = new Map();
  for (const p of allPlaces()) for (const a of p.haAreas || []) owner.set(a, p);
  const chips = h("div", { class: "chips" });
  (r.haAreas || []).forEach((a, i) => chips.append(h("span", { class: "chip" }, "🏠 ", r.areaNames[i] || a,
    h("button", { class: "x", title: "Bereich lösen", onclick: () => edAction({ action: "set-areas", id: r.id, haAreas: r.haAreas.filter((x) => x !== a) }) }, "×"))));
  const add = h("select", {}, h("option", { value: "" }, "＋ Bereich hinzufügen …"),
    ...(MODEL.areas || []).filter((a) => !(r.haAreas || []).includes(a.id)).sort((a, b) => a.name.localeCompare(b.name, "de"))
      .map((a) => h("option", { value: a.id }, a.name + (owner.get(a.id) ? ` (jetzt: ${owner.get(a.id).name})` : ""))));
  add.onchange = () => { if (add.value) edAction({ action: "set-areas", id: r.id, haAreas: [...(r.haAreas || []), add.value] }); };
  side.append(h("h4", {}, "Bereiche in Home Assistant"),
    h("p", { class: "muted" }, "Alle Geräte dieser Bereiche gehören automatisch zum Raum."), chips, add);

  // Geräte im Raum
  const list = h("div", { class: "chips" });
  for (const d of [...r.devices].sort((a, b) => a.name.localeCompare(b.name, "de"))) {
    list.append(devChip(d, d.fixed ? h("button", { class: "x", title: "Feste Zuordnung lösen (wieder automatisch über den Bereich)",
      onclick: () => edAction({ action: "assign", entity_id: d.id, room: null }) }, "📌×") : null));
  }
  side.append(h("h4", {}, `Geräte (${r.devices.length})`),
    h("p", { class: "muted" }, "📌 = fest zugeordnet. Geräte lassen sich auf einen anderen Raum im Plan ziehen."),
    r.devices.length ? list : h("p", { class: "muted" }, "Noch keine Geräte."));
}

// ---------- Geräte ohne Raum ----------
function drawTray() {
  const box = $("#edTray"); box.innerHTML = "";
  const all = MODEL.unplaced || [];
  const q = h("input", { type: "search", placeholder: "Gerät suchen …", value: ED.q });
  const grid = h("div", { class: "chips" });
  const fill = () => {
    grid.innerHTML = "";
    const s = ED.q.toLowerCase();
    const list = all.filter((d) => !s || (d.name + " " + d.id).toLowerCase().includes(s)).sort((a, b) => a.name.localeCompare(b.name, "de"));
    const target = ED.sel.length === 1 ? placeById(ED.sel[0]) : null;
    for (const d of list.slice(0, 300)) {
      const c = devChip(d);
      if (target) { c.classList.add("tap"); c.title = `Antippen: in „${target.name}“ legen`; c.onclick = () => edAction({ action: "assign", entity_id: d.id, room: target.id }); }
      grid.append(c);
    }
    if (!list.length) grid.append(h("p", { class: "muted" }, all.length ? "Nichts gefunden." : "Alle Geräte haben einen Raum. 👍"));
  };
  q.oninput = () => { ED.q = q.value; fill(); };
  box.append(h("h4", {}, `Geräte ohne Raum (${all.length})`), h("div", { class: "filters" }, q), grid);
  fill();
}

// ---------- Vorlage laden / sichern ----------
$("#edImport").onclick = () => {
  const inp = h("input", { type: "file", accept: "application/json,.json" });
  inp.onchange = async () => {
    const f = inp.files[0]; if (!f) return;
    let data;
    try { data = JSON.parse(await f.text()); } catch { alert("Die Datei ist kein gültiges JSON."); return; }
    if (MODEL.floors.length && !confirm("Das jetzige Hausmodell wird ersetzt. Vorher mit „💾 Sichern“ eine Kopie speichern?\n\nOK = ersetzen")) return;
    ED.floor = 0; ED.sel = [];
    await edAction({ action: "import", model: data });
  };
  inp.click();
};
function exportModel() {
  const strip = (r) => ({ id: r.id, name: r.name, haAreas: r.haAreas, kind: r.kind, visible: r.visible, shapes: r.shapes, devices: r.fixedIds, ...(r.floor ? { floor: r.floor } : {}) });
  const out = {
    name: MODEL.name, width: MODEL.width, depth: MODEL.depth,
    floors: MODEL.floors.map((f) => ({ id: f.id, name: f.name, level: f.level, height: f.height, doors: f.doors, windows: f.windows || [], stairs: f.stairs || [], rooms: f.rooms.map(strip) })),
    outdoor: MODEL.outdoor.map((o) => ({ id: o.id, name: o.name, haAreas: o.haAreas, side: o.side, kind: o.kind, shapes: o.shapes || [], devices: o.fixedIds })),
    placements: Object.fromEntries((MODEL.placements || []).map((p) => [p.id, { floor: p.floor, x: p.x, y: p.y, h: p.h }])),
    furniture: MODEL.furniture || {},
    ...(Array.isArray(MODEL.fences) ? { fences: MODEL.fences } : {}),
    ...(Array.isArray(MODEL.items) ? { items: MODEL.items } : {}),
    ...(MODEL.locked ? { locked: true } : {}),
    ...Object.fromEntries(["building", "roofItems", "plot", "paving"].filter((k) => MODEL[k]).map((k) => [k, MODEL[k]])),
  };
  return out;
}
$("#edExport").onclick = () => {
  const out = exportModel();
  const a = h("a", { href: URL.createObjectURL(new Blob([JSON.stringify(out, null, 1)], { type: "application/json" })), download: "hausmodell.json" });
  document.body.append(a); a.click(); a.remove();
};

// ---------- 3D-Haus (Reiter „3D-Haus“) ----------
let V3 = null, V3timer = null;
const refresh3d = async () => {
  try { const fresh = await api("api/admin/house-model"); V3.update(fresh);
    if (V3sel) show3dRoom([...fresh.floors.flatMap((f) => f.rooms), ...fresh.outdoor].find((r) => r.id === V3sel.id) || null); } catch {}
};
async function render3d() {
  const box = $("#h3dView");
  try {
    if (!V3) {
      box.textContent = "3D-Ansicht wird geladen …";
      const mod = await import("./plan3d.js");
      V3 = await mod.mount(box, {
        load: () => api("api/admin/house-model"), onRoom: show3dRoom, onToggle: toggle3d,
        onFloorMat: (id, floor) => post("api/admin/house-model", { action: "floor", id, floor }).catch((e) => alert("Boden speichern ging nicht: " + e.message)),
        onPlace: async (d, spot) => { await post("api/admin/house-model", { action: "place", entity_id: d.id, ...spot }); await refresh3d(); },
        onUnplace: async (d) => { await post("api/admin/house-model", { action: "unplace", entity_id: d.id }); await refresh3d(); },
        onFurniture: (key, spot) => post("api/admin/house-model", key === "*" ? { action: "furniture-all", furniture: spot } : key ? { action: "furniture", key, ...(spot || { reset: true }) } : { action: "furniture-reset" }).catch((e) => alert("Möbel speichern ging nicht: " + e.message)),
        onItems: (list) => post("api/admin/house-model", list ? { action: "items", items: list } : { action: "items", reset: true }).catch((e) => alert("Objekte speichern ging nicht: " + e.message)),
        photoUrl: (id) => mitToken("housephoto?id=" + id), onPhoto: async (data) => (await post("api/admin/house-model", { action: "photo", data })).id,
        onHouse: (hs) => post("api/admin/house-model", { action: "house", ...hs }).catch((e) => alert("Haus speichern ging nicht: " + e.message)),
        onStart: () => HCHaus.start(),
        onLock: (on) => post("api/admin/house-model", { action: "lock", locked: on }).catch((e) => alert("Sperre speichern ging nicht: " + e.message)),
        onFences: (list) => post("api/admin/house-model", list ? { action: "fences", fences: list } : { action: "fences", reset: true }).catch((e) => alert("Zaun speichern ging nicht: " + e.message)),
      });
    } else await refresh3d();
  } catch (e) {
    V3 = null;
    box.innerHTML = "";
    box.append(h("p", { class: "err" }, "3D-Ansicht geht nicht: " + e.message), h("p", { class: "muted" }, "Braucht einen Browser mit WebGL (alle aktuellen Browser, Tablets und Handys)."));
    return;
  }
  clearInterval(V3timer);
  V3timer = setInterval(async () => {
    if ($('[data-page="house3d"]').hidden || document.hidden) return;
    try { const fresh = await api("api/admin/house-model"); V3.update(fresh);
      if (V3sel) show3dRoom([...fresh.floors.flatMap((f) => f.rooms), ...fresh.outdoor].find((r) => r.id === V3sel.id) || null); } catch {}
  }, 8000);
}
let V3sel = null;
// Gerät am 3D-Schild antippen: umschalten, kurz danach neu laden
async function toggle3d(d) {
  try { await post("api/admin/control", { entity_id: d.id, service: d.domain === "media_player" ? "media_play_pause" : "toggle" }); }
  catch (e) { alert(e.message); return; }
  await new Promise((r) => setTimeout(r, 600));
  await refresh3d();
}
// Raum-Karte rechts im 3D-Haus: Messwerte oben, darunter alle Geräte nach Art sortiert, direkt bedienbar.
function show3dRoom(r, o = {}) {
  const side = o.side || $("#h3dSide"), again = o.refresh || refresh3d, view = o.view || V3;
  if (!o.side) V3sel = r;
  const refresh3d_ = again;
  side.hidden = !r; side.innerHTML = "";
  side.className = "card rp";
  if (!r) return;
  const n = (v) => String(v).replace(".", ",");
  const ON = ["on", "open", "playing", "opening", "heat", "cool", "auto"];
  const send = async (d, service, btn) => {
    if (btn) btn.disabled = true;
    try { await post("api/admin/control", { entity_id: d.id, service }); } catch (e) { alert(e.message); }
    setTimeout(refresh3d_, 700);
  };
  const lights = r.devices.filter((d) => d.domain === "light");
  const lit = lights.filter((d) => d.state === "on");
  // Kopf
  side.append(h("div", { class: "rp-head" },
    h("div", {}, h("div", { class: "rp-kicker" }, r.kind === "garage" ? "GARAGE" : r.shapes && !r.area ? "AUSSEN" : "RAUM"), h("h3", {}, r.name)),
    h("button", { class: "rp-x", title: "Schließen", onclick: () => { view?.clearSelection?.(); show3dRoom(null, o); } }, "×")));
  // Messwerte als Kacheln
  const tiles = h("div", { class: "rp-tiles" });
  const tile = (ic, val, lbl) => tiles.append(h("div", { class: "rp-tile" }, h("span", { class: "ic" }, ic), h("b", {}, val), h("small", {}, lbl)));
  if (r.temp != null) tile("🌡️", `${n(r.temp)}°`, "Temperatur");
  if (r.humidity != null) tile("💧", `${r.humidity}%`, "Feuchte");
  tile("💡", lights.length ? `${lit.length}/${lights.length}` : "–", "Lichter an");
  tile(r.occupied ? "🧍" : "·", r.occupied ? "Ja" : "Nein", "Jemand da");
  side.append(tiles);
  if (r.kind === "room" && r.shapes?.length) side.append(h("button", { class: "rp-all on", onclick: () => openRoomView(r.id) }, "🛋️ Raum öffnen"));
  if (lights.length) {
    const allOff = lit.length > 0;
    side.append(h("button", { class: "rp-all" + (allOff ? "" : " on"), onclick: async (e) => {
      e.target.disabled = true;
      for (const d of allOff ? lit : lights) { try { await post("api/admin/control", { entity_id: d.id, service: allOff ? "turn_off" : "turn_on" }); } catch {} }
      setTimeout(refresh3d_, 700);
    } }, allOff ? "Alle Lichter aus" : "Alle Lichter an"));
  }
  // Geräte nach Art
  const GROUPS = [["Licht", (d) => d.domain === "light"], ["Rollos & Tore", (d) => d.domain === "cover"],
    ["Medien", (d) => d.domain === "media_player"], ["Klima", (d) => d.domain === "climate" || d.domain === "fan"],
    ["Schalter & Steckdosen", (d) => /^(switch|input_boolean)$/.test(d.domain)],
    ["Kameras & Sicherheit", (d) => /^(camera|lock|alarm_control_panel|siren)$/.test(d.domain)],
    ["Sensoren", (d) => /^(sensor|binary_sensor)$/.test(d.domain)], ["Sonstiges", () => true]];
  const used = new Set();
  const stateText = (d) => {
    if (d.state === "unavailable") return "nicht erreichbar";
    if (d.domain === "light") return d.state === "on" ? (d.brightness != null ? `an · ${d.brightness} %` : "an") : "aus";
    if (d.domain === "cover") return d.position != null ? `${d.position} % offen` : ({ open: "offen", closed: "zu", opening: "öffnet …", closing: "schließt …" })[d.state] || d.state;
    if (d.domain === "media_player") return ({ playing: "spielt", paused: "Pause", off: "aus", idle: "bereit", on: "an" })[d.state] || d.state;
    if (d.domain === "binary_sensor") return d.state === "on" ? ({ door: "offen", window: "offen", motion: "Bewegung", occupancy: "belegt" })[d.dc] || "an" : ({ door: "zu", window: "zu" })[d.dc] || "aus";
    if (d.domain === "sensor") return `${n(d.state)}${d.unit ? " " + d.unit : ""}`;
    return ({ on: "an", off: "aus" })[d.state] || d.state;
  };
  if (!r.devices.length) side.append(h("p", { class: "muted rp-empty" }, "Noch keine Geräte. Im Reiter „Räume“ einen Home-Assistant-Bereich verknüpfen oder Geräte mit ＋ hierher ziehen."));
  for (const [title, test] of GROUPS) {
    const list = r.devices.filter((d) => !used.has(d.id) && test(d)).sort((a, b) => a.name.localeCompare(b.name, "de"));
    if (!list.length) continue;
    list.forEach((d) => used.add(d.id));
    const box = h("div", { class: "rp-group" }, h("h4", {}, title));
    for (const d of list) {
      const on = ON.includes(d.state);
      let ctl;
      if (d.domain === "cover") {
        const pos = Number.isFinite(d.position) ? d.position : d.state === "closed" ? 0 : 100;
        const out = h("b", { class: "rp-pv" }, pos + " %");
        const rng = h("input", { type: "range", min: 0, max: 100, step: 1, value: pos, class: "rp-range", title: "0 % = ganz zu, 100 % = ganz offen" });
        rng.oninput = () => (out.textContent = rng.value + " %");
        rng.onchange = async () => {
          try { await post("api/admin/control", { entity_id: d.id, service: "set_cover_position", position: Number(rng.value) }); } catch (e) { alert(e.message); }
          setTimeout(refresh3d_, 900);
        };
        box.append(h("div", { class: "rp-row cov" + (pos > 0 ? " on" : "") , title: d.id },
          h("span", { class: "rp-ic" }, "🪟"), h("span", { class: "rp-tx" }, h("b", {}, d.name), h("small", {}, stateText(d))),
          h("span", { class: "rp-cov" },
            h("button", { title: "Ganz auf", onclick: (e) => send(d, "open_cover", e.target) }, "▲"),
            h("button", { title: "Stopp", onclick: (e) => send(d, "stop_cover", e.target) }, "■"),
            h("button", { title: "Ganz zu", onclick: (e) => send(d, "close_cover", e.target) }, "▼")),
          h("div", { class: "rp-slide" }, h("span", {}, "zu"), rng, h("span", {}, "auf"), out)));
        continue;
      } else if (/^(light|switch|fan|input_boolean|media_player)$/.test(d.domain) && d.state !== "unavailable") {
        ctl = h("button", { class: "rp-sw" + (on ? " on" : ""), role: "switch", "aria-checked": on ? "true" : "false", title: on ? "Ausschalten" : "Einschalten",
          onclick: (e) => { e.currentTarget.classList.toggle("on"); send(d, d.domain === "media_player" ? "media_play_pause" : "toggle", e.currentTarget); } }, h("i"));
      } else ctl = h("span", {});
      box.append(h("div", { class: "rp-row" + (on ? " on" : "") + (d.state === "unavailable" ? " off" : ""), title: d.id },
        h("span", { class: "rp-ic" }, iconOf({ id: d.id })),
        h("span", { class: "rp-tx" }, h("b", {}, d.name), h("small", {}, stateText(d))), ctl));
    }
    side.append(box);
  }
}
