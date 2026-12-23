// Home Control – © 2026 Niko.T (github.com/niko-apps) · MIT-Lizenz
// Home Control – Geräte nach Räumen (Kärtchen statt langer Listen) und der Hausplan zum Anordnen.
// Nutzt die Helfer aus app.js ($, $$, h, api, post, save, flash, D, ENT).
"use strict";

const ICONS = { light: "💡", switch: "🔌", climate: "🌡️", fan: "🌀", media_player: "🔊", cover: "🪟", lock: "🔒", camera: "📷",
  vacuum: "🧹", input_boolean: "🔘", scene: "🎬", script: "📜", sensor: "📟", alarm_control_panel: "🛡️", valve: "🚰", humidifier: "💧", water_heater: "♨️" };
const BS_ICONS = { door: "🚪", garage_door: "🚪", window: "🪟", opening: "🚪", motion: "🏃", occupancy: "🧍", presence: "🧍", smoke: "🔥",
  gas: "⚠️", moisture: "💧", carbon_monoxide: "⚠️", vibration: "📳", tamper: "⚠️", sound: "🔊" };
function iconOf(e) {
  const d = e.id.split(".")[0];
  if (d === "binary_sensor") return BS_ICONS[e.deviceClass] || "📍";
  return ICONS[d] || "•";
}
const roomOfEnt = (e) => e.map?.area || e.area || "";
const nameOfEnt = (e) => e.map?.name || e.name;

// Geräte als Kärtchen, gruppiert nach Räumen. Ein Tipp schaltet „ausgewählt“ an/aus.
// opts: isOn(e) → bool, onChange(list of {e,on}) → Promise, empty: Text bei leerer Liste
function roomPicker(box, items, opts) {
  // Einstellungs-Einträge (Überblenden, Loudness, Zigbee-Kopplung …) nie anbieten.
  items = items.filter((e) => !e.technical);
  box.innerHTML = "";
  box.classList.add("picker");
  const state = box._state || (box._state = { q: "", only: false, open: {} });
  const search = h("input", { type: "search", placeholder: "Gerät oder Raum suchen …", value: state.q });
  const only = h("input", { type: "checkbox", checked: state.only });
  const counter = h("span", { class: "muted" });
  const grid = h("div", { class: "rooms" });
  box.append(h("div", { class: "filters" }, search, h("label", { class: "chk" }, only, "nur ausgewählte"), counter), grid);

  const draw = () => {
    grid.innerHTML = "";
    const q = state.q.toLowerCase();
    const groups = new Map();
    for (const e of items) {
      const room = roomOfEnt(e) || "Ohne Raum";
      if (q && !(nameOfEnt(e) + " " + e.id + " " + room).toLowerCase().includes(q)) continue;
      if (state.only && !opts.isOn(e)) continue;
      if (!groups.has(room)) groups.set(room, []);
      groups.get(room).push(e);
    }
    const names = [...groups.keys()].sort((a, b) => (a === "Ohne Raum") - (b === "Ohne Raum") || a.localeCompare(b, "de"));
    let total = 0, sel = 0;
    for (const e of items) { total++; if (opts.isOn(e)) sel++; }
    counter.textContent = `${sel} von ${total} ausgewählt`;
    if (!names.length) grid.append(h("p", { class: "muted" }, items.length ? "Nichts gefunden." : (opts.empty || "Keine Geräte.")));
    for (const room of names) {
      const list = groups.get(room).sort((a, b) => nameOfEnt(a).localeCompare(nameOfEnt(b), "de"));
      const n = list.filter(opts.isOn).length;
      const badge = h("span", { class: "badge" + (n ? " on" : "") }, `${n}/${list.length}`);
      const chips = h("div", { class: "chips" });
      const paint = () => { const k = list.filter(opts.isOn).length; badge.textContent = `${k}/${list.length}`; badge.classList.toggle("on", k > 0); };
      for (const e of list) {
        const c = h("button", { class: "chip" + (opts.isOn(e) ? " on" : ""), title: e.id },
          h("span", { class: "ic" }, iconOf(e)), h("span", { class: "nm" }, nameOfEnt(e)),
          e.state && opts.showState ? h("span", { class: "st" + (["on", "open", "playing"].includes(e.state) ? " live" : "") }, e.state) : null);
        c.onclick = async () => {
          const on = !opts.isOn(e);
          await opts.onChange([{ e, on }]);
          c.classList.toggle("on", opts.isOn(e)); paint(); draw.counter();
        };
        chips.append(c);
      }
      const all = h("button", { class: "sec small" }, "Alle");
      const none = h("button", { class: "sec small" }, "Keine");
      all.onclick = async () => { await opts.onChange(list.filter((e) => !opts.isOn(e)).map((e) => ({ e, on: true }))); draw(); };
      none.onclick = async () => { await opts.onChange(list.filter(opts.isOn).map((e) => ({ e, on: false }))); draw(); };
      grid.append(h("div", { class: "roomcard" }, h("div", { class: "rhead" }, h("b", {}, room), badge, h("span", { class: "grow" }), all, none), chips));
    }
  };
  draw.counter = () => { let s = 0; for (const e of items) if (opts.isOn(e)) s++; counter.textContent = `${s} von ${items.length} ausgewählt`; };
  search.oninput = () => { state.q = search.value; draw(); };
  only.onchange = () => { state.only = only.checked; draw(); };
  draw();
}

// ---------- Anrufe & Regeln: Geräte bei Abwesenheit prüfen ----------
function renderWatchPicker() {
  const def = new Set(["light", "climate", "fan"]);
  const items = (ENT?.entities || []).filter((x) => x.inMap && /^(light|climate|fan|switch|media_player)\./.test(x.id));
  const isOn = (e) => D.rules.watchOn.includes(e.id) || (!D.rules.watchOff.includes(e.id) && def.has(e.id.split(".")[0]));
  roomPicker($("#watchList"), items, {
    isOn, showState: true, empty: "Noch keine Geräte freigegeben (Menü „Geräte“).",
    onChange: async (changes) => {
      if (!changes.length) return;
      const wOn = new Set(D.rules.watchOn), wOff = new Set(D.rules.watchOff);
      for (const { e, on } of changes) {
        wOn.delete(e.id); wOff.delete(e.id);
        if (on !== def.has(e.id.split(".")[0])) (on ? wOn : wOff).add(e.id);
      }
      D.rules.watchOn = [...wOn]; D.rules.watchOff = [...wOff];
      const r = await save("api/admin/rules", { watchOn: D.rules.watchOn, watchOff: D.rules.watchOff });
      D.rules = r.rules;
    },
  });
}

// ---------- Home Guard: Zonen links, Sensoren nach Räumen rechts (zum Antippen) ----------
let guardZone = "away";
function renderGuardZones() {
  const s = D.guard;
  s.sensors.vacation = s.sensors.vacation || [];
  const lists = { away: s.sensors.away, night: s.sensors.night, vacation: s.sensors.vacation, always: s.always };
  const labels = { away: ["🚗", "Abwesend", "löst aus, wenn scharf (abwesend)"], night: ["🌙", "Nacht", "löst aus, wenn scharf (Nacht)"],
    vacation: ["🧳", "Urlaub", "löst aus, wenn scharf (Urlaub) – am besten alle Türen, Fenster und Bewegungsmelder"], always: ["🔥", "Immer", "Rauch, Wasser, Gas – auch unscharf"] };
  const box = $("#guardSensors"); box.innerHTML = "";
  const zones = h("div", { class: "zones" });
  for (const z of Object.keys(lists)) {
    const b = h("button", { class: "zone" + (z === guardZone ? " on" : "") },
      h("span", {}, labels[z][0] + " " + labels[z][1]), h("span", { class: "badge" + (lists[z].length ? " on" : "") }, String(lists[z].length)));
    b.onclick = () => { guardZone = z; renderGuardZones(); };
    zones.append(b);
  }
  const picker = h("div");
  const right = h("div", { class: "zonebody" }, h("p", { class: "muted" }, `Zone „${HC_I18N.t(labels[guardZone][1])}“: ${HC_I18N.t(labels[guardZone][2])}. Tippe Sensoren an, um sie hinzuzufügen.`), picker);
  box.append(h("div", { class: "zonewrap" }, zones, right));
  const list = lists[guardZone];
  roomPicker(picker, entOf("binary_sensor."), {
    isOn: (e) => list.includes(e.id), showState: true, empty: "Keine Sensoren in Home Assistant gefunden.",
    onChange: async (changes) => {
      if (!changes.length) return;
      const set = new Set(list);
      for (const { e, on } of changes) on ? set.add(e.id) : set.delete(e.id);
      list.splice(0, list.length, ...set);
      await save("api/admin/guard", { sensors: s.sensors, always: s.always });
      zones.querySelectorAll(".badge")[Object.keys(lists).indexOf(guardZone)].textContent = String(list.length);
      renderGuardCameras();
    },
  });
  renderGuardCameras();
  renderGuardSimulate();
}
// Urlaub: welche Lichter abends zufällig geschaltet werden.
function renderGuardSimulate() {
  const s = D.guard, box = $("#guardSimulate"); if (!box) return;
  s.simulate = s.simulate || [];
  roomPicker(box, [...entOf("light."), ...entOf("switch.")], {
    isOn: (e) => s.simulate.includes(e.id), showState: false, empty: "Keine Lichter gefunden.",
    onChange: async (changes) => {
      const set = new Set(s.simulate);
      for (const { e, on } of changes) on ? set.add(e.id) : set.delete(e.id);
      s.simulate = [...set];
      await save("api/admin/guard", { simulate: s.simulate });
    },
  });
}
// Kamera pro Sensor – nur für Sensoren, die in einer Zone sind.
function renderGuardCameras() {
  const s = D.guard, box = $("#guardCameras"); if (!box) return;
  box.innerHTML = "";
  const used = [...new Set([...s.sensors.away, ...s.sensors.night, ...(s.sensors.vacation || []), ...s.always])];
  if (!used.length) { box.append(h("p", { class: "muted" }, "Erst Sensoren in eine Zone legen.")); return; }
  const cams = entOf("camera.").map((e) => [e.id, e.name]);
  for (const id of used) {
    const cam = h("select", {}); options(cam, cams, s.cameras[id] || "", "– keine Kamera –");
    cam.onchange = () => { if (cam.value) s.cameras[id] = cam.value; else delete s.cameras[id]; save("api/admin/guard", { cameras: s.cameras }); };
    box.append(h("label", { class: "row" }, h("span", { class: "grow" }, entName(id)), cam));
  }
}

// ---------- Personen: Gerätegruppen wie auf einer Personal-Seite ----------
const CAT_NAMES = { light: ["💡", "Licht"], climate: ["🌡️", "Klima"], cover: ["🪟", "Rollläden"], lock: ["🔒", "Tür"], camera: ["📷", "Kamera"], media: ["🔊", "Musik"], switch: ["🔌", "Schalter"] };
const CAT_DOMAINS = { light: ["light"], climate: ["climate", "fan", "humidifier", "water_heater"], cover: ["cover", "valve"], lock: ["lock", "alarm_control_panel"],
  camera: ["camera"], media: ["media_player"], switch: ["switch", "input_boolean", "vacuum", "lawn_mower", "button", "number", "select", "scene", "script"] };
function categoryChips(p, r) {
  const g = groupById(r.role), admin = !!g?.admin, restricted = g?.base === "none";
  const mapIds = (ENT?.entities || []).filter((e) => e.inMap);
  const wrap = h("div", { class: "cats" });
  const cats = { ...(r.categories || {}) };
  for (const [cat, [ic, label]] of Object.entries(CAT_NAMES)) {
    const count = mapIds.filter((e) => CAT_DOMAINS[cat].includes(e.id.split(".")[0])).length;
    if (!count) continue;
    const effective = () => {
      if (admin) return true;
      const lk = r.locks !== undefined ? r.locks : g?.may?.locks, cm = r.cameras !== undefined ? r.cameras : g?.may?.cameras;
      if (cat === "lock" && lk === false) return false;
      if (cat === "camera" && cm === false) return false;
      if (cats[cat] !== undefined) return cats[cat];
      if (g?.categories?.[cat] !== undefined) return g.categories[cat];
      return !restricted;
    };
    const b = h("button", { class: "cat" + (effective() ? " on" : ""), disabled: admin, title: admin ? "Admins dürfen alles" : "" },
      ic + " " + label, h("span", { class: "n" }, String(count)));
    b.onclick = async () => {
      const on = !effective();
      cats[cat] = on;
      const rights = { categories: cats };
      if (cat === "lock") rights.locks = on;
      if (cat === "camera") rights.cameras = on;
      await save("api/admin/permissions", { person: p.id, rights });
      r.categories = cats; if (cat === "lock") r.locks = on; if (cat === "camera") r.cameras = on;
      b.classList.toggle("on", effective());
    };
    wrap.append(b);
  }
  if (!wrap.children.length) wrap.append(h("span", { class: "muted" }, "Erst unter „Geräte“ Geräte auswählen."));
  return wrap;
}
// Einzelne Geräte zusätzlich erlauben oder sperren – nach Räumen.
// Einzelne Geräte je Person: jedes Gerät hat drei Zustände – wie die Gruppe / ✅ erlaubt / ⛔ gesperrt.
function personDevicePicker(p, r) {
  const box = h("div", { class: "pdp" });
  const items = (ENT?.entities || []).filter((e) => e.inMap && !e.technical);
  const st = { q: "", show: "all", mode: "deny" };
  const allow = new Set(r.allow || []), deny = new Set(r.deny || []);
  const stateOf = (id) => (allow.has(id) ? "allow" : deny.has(id) ? "deny" : "");
  let pending = null;
  const persist = () => { clearTimeout(pending); pending = setTimeout(() => save("api/admin/permissions", { person: p.id, rights: { allow: [...allow], deny: [...deny] } }).then((x) => { D.permissions = x.permissions; }), 300); };
  const setState = (id, v) => { allow.delete(id); deny.delete(id); if (v === "allow") allow.add(id); if (v === "deny") deny.add(id); };
  const summary = h("div", { class: "pdsum" });
  const grid = h("div", { class: "rooms" });
  const search = h("input", { type: "search", placeholder: "Gerät oder Raum suchen …" });
  const show = h("div", { class: "seg" }); show.id = "pdshow_" + p.id.replace(/\W/g, "_");
  const mode = h("div", { class: "seg" }); mode.id = "pdmode_" + p.id.replace(/\W/g, "_");
  const drawSummary = () => {
    summary.innerHTML = "";
    const chipList = (set, cls, label) => h("div", { class: "pdline" }, h("span", { class: "muted" }, label),
      ...(set.size ? [...set].map((id) => h("button", { class: "chip " + cls, title: "Antippen = wieder wie die Gruppe", onclick: () => { set.delete(id); persist(); drawSummary(); draw(); } },
        nameOfEnt(items.find((e) => e.id === id) || { id }), h("span", { class: "x" }, " ×"))) : [h("span", { class: "muted" }, "– keine –")]));
    summary.append(chipList(allow, "allow", `✅ Für ${p.name} zusätzlich erlaubt:`), chipList(deny, "deny", `⛔ Für ${p.name} gesperrt:`));
  };
  const draw = () => {
    radios(show, [["all", "Alle Geräte zeigen"], ["set", "Nur geänderte zeigen"]], st.show, (v) => { st.show = v; draw(); });
    radios(mode, [["deny", "⛔ Antippen = sperren"], ["allow", "✅ Antippen = erlauben"]], st.mode, (v) => { st.mode = v; });
    grid.innerHTML = "";
    const q = st.q.toLowerCase(), groups = new Map();
    for (const e of items) {
      const room = roomOfEnt(e) || "Ohne Raum";
      if (q && !(nameOfEnt(e) + " " + e.id + " " + room).toLowerCase().includes(q)) continue;
      if (st.show === "set" && !stateOf(e.id)) continue;
      if (!groups.has(room)) groups.set(room, []);
      groups.get(room).push(e);
    }
    if (!groups.size) grid.append(h("p", { class: "muted" }, st.show === "set" ? "Noch nichts geändert. Oben „Alle Geräte zeigen“ wählen und Geräte antippen." : "Nichts gefunden."));
    for (const room of [...groups.keys()].sort((a, b) => (a === "Ohne Raum") - (b === "Ohne Raum") || a.localeCompare(b, "de"))) {
      const list = groups.get(room).sort((a, b) => nameOfEnt(a).localeCompare(nameOfEnt(b), "de"));
      const chips = h("div", { class: "chips" });
      for (const e of list) {
        const v = stateOf(e.id);
        const c = h("button", { class: "chip tri " + v, title: v === "allow" ? "zusätzlich erlaubt" : v === "deny" ? "gesperrt" : "wie die Gruppe" },
          h("span", { class: "ic" }, v === "allow" ? "✅" : v === "deny" ? "⛔" : iconOf(e)), h("span", { class: "nm" }, nameOfEnt(e)));
        c.onclick = () => { setState(e.id, v === st.mode ? "" : st.mode); persist(); drawSummary(); draw(); };
        chips.append(c);
      }
      const bulk = (label, v) => h("button", { class: "sec small", onclick: () => { list.forEach((e) => setState(e.id, v)); persist(); drawSummary(); draw(); } }, label);
      grid.append(h("div", { class: "roomcard" }, h("div", { class: "rhead" }, h("b", {}, room), h("span", { class: "grow" }),
        bulk("⛔ Alle hier sperren", "deny"), bulk("✅ Alle erlauben", "allow"), bulk("↺ Wie Gruppe", "")), chips));
    }
  };
  search.oninput = () => { st.q = search.value; draw(); };
  const allOff = h("button", { class: "sec small danger", onclick: () => { if (!confirm(`Wirklich alle Geräte für ${p.name} sperren?`)) return; items.forEach((e) => setState(e.id, "deny")); persist(); drawSummary(); draw(); } }, "⛔ Alle Geräte sperren");
  const reset = h("button", { class: "sec small", onclick: () => { if (!confirm(`Alle Einzel-Ausnahmen für ${p.name} entfernen? Dann gilt wieder nur die Gruppe.`)) return; allow.clear(); deny.clear(); persist(); drawSummary(); draw(); } }, "↺ Alles wie die Gruppe");
  box.append(h("p", { class: "muted" }, "Ausnahmen nur für diese Person. Oben wählen, was Antippen macht – nochmal antippen nimmt es zurück."),
    summary, h("div", { class: "filters" }, mode, show), h("div", { class: "filters" }, search, allOff, reset), grid);
  drawSummary(); draw();
  return box;
}
function addPersonCard() {
  const name = h("input", { placeholder: "Name, z. B. Oma, Babysitter, Gast" });
  const btn = h("button", {}, "Benutzer anlegen");
  btn.onclick = async () => {
    if (!name.value.trim()) return name.focus();
    await save("api/admin/person-add", { name: name.value });
    name.value = ""; reload();
  };
  return h("div", { class: "card" }, h("h2", {}, "Benutzer hinzufügen"),
    h("p", { class: "muted" }, "Für Menschen ohne eigene Person in Home Assistant. Neue Benutzer starten in der Gruppe „Gäste“ – Gruppe, Rechte und Passwort darunter anpassen. In der App wählt die Person beim Start ihren Namen aus."),
    h("div", { class: "row2" }, name, btn));
}

// ---------- Hausplan: Räume und Geräte per Ziehen anordnen ----------
let PLAN = null, planEdit = false, planTimer = null;
async function renderPlan() {
  try { PLAN = await api("api/admin/floorplan"); } catch (e) { $("#planBox").textContent = "Fehler: " + e.message; return; }
  drawPlan();
  clearInterval(planTimer);
  planTimer = setInterval(async () => {
    if (planEdit || $('[data-page="plan"]').hidden) return;
    try { PLAN = await api("api/admin/floorplan"); drawPlan(); } catch {}
  }, 5000);
}
function drawPlan() {
  const box = $("#planBox"); box.innerHTML = "";
  const stage = h("div", { class: "stage" + (planEdit ? " edit" : "") });
  stage.style.aspectRatio = `${PLAN.w} / ${PLAN.h}`;
  if (PLAN.bg) stage.style.backgroundImage = `url(images/${PLAN.bg})`;
  const pct = (v, total) => (v / total * 100) + "%";
  for (const r of PLAN.rooms) {
    const el = h("div", { class: "proom" + (r.occupied ? " occ" : "") + (r.on ? " lit" : "") },
      h("div", { class: "pname" }, r.name, r.temp ? h("span", { class: "ptemp" }, r.temp) : null, r.occupied ? h("span", { title: "Jemand ist im Raum" }, " 🧍") : null));
    Object.assign(el.style, { left: pct(r.x, PLAN.w), top: pct(r.y, PLAN.h), width: pct(r.w, PLAN.w), height: pct(r.h, PLAN.h) });
    if (planEdit) {
      const grip = h("div", { class: "grip", title: "Größe ändern" });
      el.append(grip, h("button", { class: "rdel", title: "Raum entfernen", onclick: async (ev) => { ev.stopPropagation(); if (confirm(`Raum „${r.name}“ vom Plan nehmen?`)) { await post("api/admin/floorplan", { action: "remove-room", id: r.id }); renderPlan(); } } }, "×"));
      const mine = () => PLAN.devices.filter((d) => d.room === r.id && d.x !== null);
      dragger(el, stage, (dx, dy) => {
        const ox = r.x, oy = r.y;
        r.x = clampN(r.x + dx, 0, PLAN.w - r.w); r.y = clampN(r.y + dy, 0, PLAN.h - r.h); place(el, r);
        for (const d of mine()) { d.x += r.x - ox; d.y += r.y - oy; const de = stage.querySelector(`[data-id="${CSS.escape(d.id)}"]`); if (de) { de.style.left = pct(d.x, PLAN.w); de.style.top = pct(d.y, PLAN.h); } }
      }, () => save("api/admin/floorplan", { id: "room:" + r.id, x: r.x, y: r.y, devices: mine().map((d) => ({ id: d.id, x: d.x, y: d.y })) }));
      dragger(grip, stage, (dx, dy) => { r.w = clampN(r.w + dx, 60, PLAN.w - r.x); r.h = clampN(r.h + dy, 50, PLAN.h - r.y); place(el, r); },
        () => save("api/admin/floorplan", { id: "room:" + r.id, w: r.w, h: r.h, x: r.x, y: r.y }), true);
    }
    stage.append(el);
  }
  const tray = h("div", { class: "tray" });
  for (const d of PLAN.devices) {
    const el = h("div", { class: "pdev" + (d.on ? " on" : "") + (d.canControl && !planEdit ? " tap" : ""), "data-id": d.id, title: `${d.name} · ${d.state}` },
      h("span", { class: "ic" }, d.image ? h("img", { src: "images/" + d.image }) : iconOf({ id: d.id, deviceClass: d.deviceClass })),
      h("span", { class: "lbl" }, d.name));
    if (d.x === null) { tray.append(el); el.classList.add("loose"); }
    else { el.style.left = pct(d.x, PLAN.w); el.style.top = pct(d.y, PLAN.h); stage.append(el); }
    if (planEdit) {
      dragger(el, stage, (dx, dy, abs) => {
        if (el.parentElement !== stage) { stage.append(el); el.classList.remove("loose"); }
        d.x = clampN(abs.x, 0, PLAN.w); d.y = clampN(abs.y, 0, PLAN.h);
        el.style.left = pct(d.x, PLAN.w); el.style.top = pct(d.y, PLAN.h);
      }, () => save("api/admin/floorplan", { id: d.id, x: d.x, y: d.y }));
    } else if (d.canControl && /^(light|switch|fan|input_boolean|cover|media_player)$/.test(d.domain)) {
      el.onclick = async () => {
        el.classList.add("busy");
        try { await post("api/admin/control", { entity_id: d.id, service: d.domain === "media_player" ? "media_play_pause" : "toggle" }); } catch (e) { alert(e.message); }
        setTimeout(renderPlan, 700);
      };
    }
  }
  box.append(stage);
  if (planEdit && tray.children.length) box.append(h("p", { class: "muted" }, "Ohne Raum – auf den Plan ziehen:"), tray);
  $("#planHint").textContent = planEdit
    ? "Bearbeiten: Räume an der Fläche verschieben, unten rechts an der Ecke vergrößern. Geräte an ihren Platz ziehen. Alles speichert sofort."
    : "Tippe ein Gerät an, um es zu schalten. Grün = an, ein leuchtender Raum = dort ist etwas an, 🧍 = jemand ist im Raum.";
  $("#planEditBtn").textContent = planEdit ? "✓ Fertig" : "✏️ Bearbeiten";
}
const clampN = (v, lo, hi) => Math.max(lo, Math.min(hi, Math.round(v)));
function place(el, r) {
  Object.assign(el.style, { left: r.x / PLAN.w * 100 + "%", top: r.y / PLAN.h * 100 + "%", width: r.w / PLAN.w * 100 + "%", height: r.h / PLAN.h * 100 + "%" });
}
// Ziehen mit Maus und Finger (Pointer-Events). move(dx, dy, abs) in Plan-Einheiten, done() beim Loslassen.
function dragger(el, stage, move, done, stop) {
  el.style.touchAction = "none";
  el.onpointerdown = (ev) => {
    if (ev.target.closest(".rdel")) return;
    if (!stop && ev.target.classList.contains("grip") && ev.currentTarget !== ev.target) return;
    ev.preventDefault(); ev.stopPropagation();
    el.setPointerCapture(ev.pointerId);
    const rect = stage.getBoundingClientRect();
    const sx = PLAN.w / rect.width, sy = PLAN.h / rect.height;
    let lx = ev.clientX, ly = ev.clientY, moved = false;
    el.classList.add("dragging");
    el.onpointermove = (e) => {
      const dx = (e.clientX - lx) * sx, dy = (e.clientY - ly) * sy;
      if (Math.abs(dx) + Math.abs(dy) < 0.5) return;
      moved = true; lx = e.clientX; ly = e.clientY;
      const r2 = stage.getBoundingClientRect();
      move(dx, dy, { x: (e.clientX - r2.left) * sx, y: (e.clientY - r2.top) * sy });
    };
    el.onpointerup = () => { el.onpointermove = el.onpointerup = null; el.classList.remove("dragging"); if (moved) done(); };
  };
}
function initPlanControls() {
  $("#planEditBtn").onclick = () => { planEdit = !planEdit; drawPlan(); };
  $("#planAddRoom").onclick = async () => {
    const n = prompt("Name des Raums (gleich wie in Home Assistant, dann landen die Geräte automatisch darin):");
    if (n) { await save("api/admin/floorplan", { action: "add-room", name: n }); planEdit = true; renderPlan(); }
  };
  $("#planBg").onclick = () => {
    const input = h("input", { type: "file", accept: "image/png,image/jpeg,image/webp,image/svg+xml" });
    input.onchange = async () => {
      const f = input.files[0]; if (!f) return;
      if (f.size > 4_000_000) return alert("Bild zu groß (max. 4 MB)");
      const headers = { "content-type": f.type }; if (token) headers["x-homecontrol-token"] = token;
      const r = await fetch("api/admin/image?key=grundriss&floorplan=1", { method: "POST", headers, body: f });
      if (!r.ok) return alert("Fehler beim Hochladen");
      flash(); renderPlan();
    };
    input.click();
  };
  $("#planBgClear").onclick = async () => { await save("api/admin/floorplan", { action: "clear-bg" }); renderPlan(); };
  $("#planReset").onclick = async () => {
    if (!confirm("Alle Räume und Geräte wieder automatisch anordnen? Deine Anordnung geht verloren.")) return;
    await save("api/admin/floorplan", { action: "reset" }); renderPlan();
  };
}
initPlanControls();


// ---------- Licht (wie „Lumen“: großer Kopf mit Stimmungen, Räume als leuchtende Glas-Karten, Lampen als Kacheln) ----------
let lightTimer = null;
async function renderLights() {
  clearTimeout(lightTimer);
  let v;
  try { v = await api("api/admin/lights"); } catch (e) { $("#lightRooms").textContent = "Fehler: " + e.message; return; }
  const hrs = (m) => (m >= 60 ? (m / 60).toFixed(1).replace(".", ",") + " Std." : m + " Min.");
  const pct = v.total ? Math.round((v.on / v.total) * 100) : 0;
  const sendMode = async (b, mode, room) => { b.disabled = true; try { await api("api/admin/lights", { method: "POST", body: JSON.stringify({ mode, room }) }); } catch (e) { alert(e.message); } setTimeout(renderLights, 700); };
  const hero = $("#lightStats"); hero.innerHTML = "";
  hero.append(h("div", { class: "lhero" + (v.on ? " lit" : "") },
    h("div", { class: "lhnum" }, h("b", {}, v.on), h("span", {}, ` von ${v.total} Lichtern an`)),
    h("div", { class: "lhbar" }, h("i", { style: `width:${pct}%` })),
    h("div", { class: "muted" }, `${v.rooms.filter((r) => r.on).length} Räume hell · heute zusammen ${hrs(v.minutesToday)} Licht`)));
  const modes = h("div", { id: "lightModes", class: "lmodes" }, ...v.modes.map((m) => {
    const b = h("button", { class: "lmode" + (m.id === "aus" ? " off" : "") }, h("i", {}, m.icon), h("span", {}, m.name));
    b.onclick = () => sendMode(b, m.id, ""); return b;
  }));
  $("#lightModes").replaceWith(modes);
  const grid = $("#lightRooms"); grid.innerHTML = "";
  if (!v.rooms.length) grid.append(h("p", { class: "muted" }, "Keine Lichter freigegeben. Unter „📋 Alle Geräte & Auswahl“ Lichter mit Häkchen auswählen."));
  const rooms = [...v.rooms].sort((a, b) => (b.on > 0) - (a.on > 0) || a.name.localeCompare(b.name, "de"));
  for (const r of rooms) {
    const allOff = h("button", { class: "lrpow" + (r.on ? " on" : ""), title: r.on ? "Alle in diesem Raum aus" : "Alle in diesem Raum an" }, "⏻");
    allOff.onclick = () => sendMode(allOff, r.on ? "aus" : (v.modes.find((m) => m.id !== "aus") || {}).id, r.name);
    const card = h("div", { class: "lroom" + (r.on ? " lit" : "") },
      h("div", { class: "lroomhead" }, h("div", { class: "grow" }, h("b", {}, r.name), h("div", { class: "muted small" }, r.on ? `${r.on} von ${r.lights.length} an` : "alles aus")), allOff));
    const tiles = h("div", { class: "ltiles" });
    for (const l of r.lights) {
      const t = h("div", { class: "ltile" + (l.on ? " on" : "") + (l.available ? "" : " na"), style: l.on && l.color ? `--lc:${l.color}` : "" });
      const lvl = l.on ? (l.brightness ?? 100) / 100 : 0;
      const art = devArt("light", { on: l.on, level: lvl, color: l.color, image: l.image });
      devPhotoPicker(art, l.id, !!l.image, () => renderLights());
      const stat = h("small", {}, !l.available ? "nicht erreichbar" : l.on ? (l.brightness != null ? l.brightness + " %" : "an") : "aus");
      const toggle = async () => { await api("api/admin/control", { method: "POST", body: JSON.stringify({ entity_id: l.id, service: "toggle" }) }).catch(() => {}); setTimeout(renderLights, 700); };
      const sw = glowSwitch(l.on, () => { t.classList.toggle("on"); toggle(); });
      sw.disabled = !l.available;
      const head = h("div", { class: "lthead" }, art, h("div", { class: "ltinfo" }, h("span", { class: "ltname" }, l.name), stat), sw);
      t.append(head);
      if (l.dimmable && l.available) {
        // Punkte-Regler: beim Ziehen glüht das Lampenbild mit
        const glowEl = () => art.querySelector("ellipse[opacity]") || art.querySelector(".daglow");
        t.append(dotBar(l.on ? l.brightness ?? 100 : 0, async (v) => {
          await api("api/admin/lights", { method: "POST", body: JSON.stringify({ entity_id: l.id, brightness: v }) }).catch((e) => alert(e.message)); setTimeout(renderLights, 700);
        }, { color: l.color || "#ff9f2e", onInput: (v) => { stat.textContent = v ? v + " %" : "aus"; const g = glowEl(); if (g) g.setAttribute("opacity", (0.15 + 0.95 * v / 100).toFixed(2)), g.style.opacity = v ? String(0.25 + 0.75 * v / 100) : "0"; } }));
      }
      if (l.minutesToday) t.append(h("div", { class: "ltmeta" }, "heute " + hrs(l.minutesToday)));
      tiles.append(t);
    }
    card.append(tiles);
    card.append(h("div", { class: "lmodes small" }, ...v.modes.filter((m) => m.id !== "aus").map((m) => { const b = h("button", { class: "lmode" }, h("i", {}, m.icon), h("span", {}, m.name)); b.onclick = () => sendMode(b, m.id, r.name); return b; })));
    grid.append(card);
  }
  lightTimer = setTimeout(() => { if (!$('[data-page="lights"]').hidden) renderLights(); }, 8000);
}
