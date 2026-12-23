// Home Control – © 2026 Niko.T (github.com/niko-apps) · MIT-Lizenz
// Home Control – „Home Automation“: eigene, einfache Automationen.
// Jede Automation ist eine eigene Spalte (Karte): WANN · NUR WENN · WAS PASSIERT. Sortiert nach Räumen.
// Kopieren → anderer Uhrzeit oder anderem Raum einfügen (Geräte werden passend zum neuen Raum getauscht).
// Nutzt die Helfer aus app.js ($, h, api, post, save, ENT, loadEntities, timePick, DAYS, entName).
"use strict";

let AU = [];                      // alle Automationen
let auClip = null;                // kopierte Automation
let auOpen = null;                // gerade bearbeitete Automation (Kopie)
const AU_DO = {
  light: [["on", "an"], ["off", "aus"], ["brightness", "Helligkeit"], ["toggle", "umschalten"]],
  cover: [["position", "auf Position"], ["on", "ganz öffnen"], ["off", "ganz schließen"]],
  climate: [["heat", "Heizen auf"], ["temperature", "Temperatur"], ["on", "an"], ["off", "aus"]],
  media_player: [["music", "Musik abspielen"], ["play", "weiterspielen"], ["pause", "Pause"], ["on", "an"], ["off", "aus"]],
  scene: [["scene", "aktivieren"]], script: [["on", "starten"]],
};
const auDos = (id) => AU_DO[id.split(".")[0]] || [["on", "an"], ["off", "aus"], ["toggle", "umschalten"]];
const AU_DOMAINS = /^(light|switch|cover|climate|fan|media_player|scene|script|input_boolean|humidifier|vacuum|valve|water_heater)\./;
const auRoomOf = (id) => { const e = (ENT?.entities || []).find((x) => x.id === id); return e ? roomOfEnt(e) : ""; };
const auIcon = (id) => { const e = (ENT?.entities || []).find((x) => x.id === id); return e ? iconOf(e) : "•"; };
const dayText = (d) => (!d || !d.length || d.length === 7 ? "jeden Tag" : d.length === 5 && [1, 2, 3, 4, 5].every((x) => d.includes(x)) ? "Mo–Fr"
  : d.length === 2 && d.includes(0) && d.includes(6) ? "Sa+So" : DAYS.filter(([x]) => d.includes(Number(x))).map(([, n]) => n).join(", "));
function trigText(t) {
  if (t.type === "time") return `🕐 um ${t.at} Uhr · ${dayText(t.days)}`;
  if (t.type === "sun") return `${t.event === "sunset" ? "🌇 Sonnenuntergang" : "🌅 Sonnenaufgang"}${t.offset ? ` ${t.offset > 0 ? "+" : "−"}${Math.abs(t.offset)} Min` : ""} · ${dayText(t.days)}`;
  if (t.type === "state") return `🔔 wenn ${entName(t.entity)}${t.to ? " → " + stateWord(t.to) : " sich ändert"}`;
  return "👆 per Knopf";
}
const STATES = [["on", "an"], ["off", "aus"], ["open", "offen"], ["closed", "zu"], ["home", "zu Hause"], ["not_home", "weg"], ["playing", "spielt"], ["", "egal (jede Änderung)"]];
const stateWord = (s) => STATES.find(([v]) => v === s)?.[1] || s;
function actText(a) {
  const w = auDos(a.entity).find(([v]) => v === a.do)?.[1] || a.do;
  if (a.do === "music") return `🎵 „${a.title || "Musik"}“ · Lautstärke ${a.value} %`;
  const val = a.do === "brightness" || a.do === "position" ? ` ${a.value} %` : a.do === "temperature" || a.do === "heat" ? ` ${String(a.value).replace(".", ",")} °C` : "";
  return `${w}${val}`;
}

async function renderAutomations() {
  await loadEntities();
  try { AU = (await api("api/admin/automations")).list; } catch (e) { $("#auList").textContent = "Fehler: " + e.message; return; }
  drawAutomations();
}
function drawAutomations() {
  const box = $("#auList"); box.innerHTML = "";
  const q = ($("#auSearch").value || "").toLowerCase().trim();
  const rooms = [...new Set([...(ENT?.areas || []), ...AU.map((a) => a.room)])].filter(Boolean).sort((a, b) => a.localeCompare(b, "de"));
  const sel = $("#auRoom"), cur = sel.value; sel.innerHTML = "";
  sel.append(h("option", { value: "" }, "Alle Räume"), ...rooms.map((r) => h("option", { value: r, selected: r === cur }, r)));
  const shown = AU.filter((a) => (!sel.value || a.room === sel.value) && (!q || (a.name + " " + a.room + " " + a.actions.map((x) => entName(x.entity)).join(" ")).toLowerCase().includes(q)));
  $("#auCount").textContent = `${AU.length} Automation${AU.length === 1 ? "" : "en"}${auClip ? ` · 📋 „${auClip.name}“ kopiert – in einem Raum auf „Einfügen“ tippen` : ""}`;
  if (!AU.length) box.append(h("div", { class: "auempty" }, h("div", { class: "big" }, "⚡"), h("p", {}, "Noch keine Automation."),
    h("p", { class: "muted" }, "Beispiel: „Videoabend“ im Wohnzimmer – Licht auf 20 %, Rollos zu, Fernseher an. Starten per Knopf oder „Starte Videoabend“."),
    h("button", { onclick: () => auEdit(null, sel.value) }, "＋ Erste Automation anlegen")));
  const groups = new Map();
  for (const a of shown) { const k = a.room || ""; if (!groups.has(k)) groups.set(k, []); groups.get(k).push(a); }
  const order = [...groups.keys()].sort((a, b) => (a === "") - (b === "") || a.localeCompare(b, "de"));
  if (auClip && sel.value && !groups.has(sel.value)) { order.push(sel.value); groups.set(sel.value, []); }
  for (const room of order) {
    const list = groups.get(room).sort((a, b) => auSortKey(a).localeCompare(auSortKey(b)));
    const sec = h("details", { class: "auroom", open: true },
      h("summary", {}, h("b", {}, room || "Ohne Raum"), h("span", { class: "badge" }, list.length),
        h("span", { class: "grow" }),
        auClip ? h("button", { class: "sec small", onclick: (e) => { e.preventDefault(); auPaste(room); } }, `📋 „${auClip.name}“ hier einfügen`) : null,
        h("button", { class: "sec small", onclick: (e) => { e.preventDefault(); auEdit(null, room); } }, "＋ Neu")));
    const row = h("div", { class: "aucols" });
    for (const a of list) row.append(auCard(a));
    sec.append(row); box.append(sec);
  }
}
const auSortKey = (a) => { const t = a.triggers.find((x) => x.type === "time"); return (t ? t.at : a.triggers.some((x) => x.type === "sun") ? "50" : "99") + a.name; };

function auCard(a) {
  const run = h("button", { class: "small", title: "Jetzt ausführen" }, "▶ Start");
  run.onclick = async () => { run.disabled = true; try { const r = await post("api/admin/automations", { action: "run", id: a.id }); AU = r.list; if (!r.ok) alert("Teilweise fehlgeschlagen:\n" + r.errors.join("\n")); } catch (e) { alert(e.message); } drawAutomations(); };
  const tog = h("input", { type: "checkbox", checked: a.enabled, title: "Automation an/aus" });
  tog.onchange = () => auSave({ ...a, enabled: tog.checked });
  const sect = (title, ...kids) => h("div", { class: "ausec" }, h("div", { class: "aulabel" }, title), ...kids);
  const c = a.conditions || {};
  const cond = [c.presence === "home" ? "🏠 jemand zu Hause" : c.presence === "away" ? "🚶 niemand zu Hause" : null, c.from ? `🕐 zwischen ${c.from} und ${c.to}` : null].filter(Boolean);
  return h("div", { class: "aucard" + (a.enabled ? "" : " off") },
    h("div", { class: "auhead" }, h("label", { class: "chk" }, tog), h("b", { class: "grow", onclick: () => auEdit(a) }, a.name), run),
    sect("Wann", ...a.triggers.map((t) => h("div", { class: "auline" }, trigText(t))),
      h("div", { class: "auline" }, "🗣 " + [a.name, ...(a.phrases || [])].map((p) => `„${p}“`).join(" · "))),
    cond.length ? sect("Nur wenn", ...cond.map((x) => h("div", { class: "auline" }, x))) : null,
    sect("Was passiert", ...(a.actions.length ? a.actions.map((x) => h("div", { class: "auline" }, h("span", {}, auIcon(x.entity) + " " + entName(x.entity)),
      h("span", { class: "muted" }, " · " + actText(x)), auRoomOf(x.entity) && auRoomOf(x.entity) !== a.room ? h("small", { class: "muted" }, ` (${auRoomOf(x.entity)})`) : null))
      : [h("div", { class: "muted" }, "Noch keine Geräte")])),
    a.lastError ? h("div", { class: "auerr" }, "⚠️ " + a.lastError) : a.lastRun ? h("div", { class: "muted small" }, "Zuletzt: " + new Date(a.lastRun).toLocaleString("de-DE", { weekday: "short", hour: "2-digit", minute: "2-digit" })) : null,
    h("div", { class: "aufoot" },
      h("button", { class: "sec small", onclick: () => auEdit(a) }, "✏️ Ändern"),
      h("button", { class: "sec small", onclick: () => { auClip = JSON.parse(JSON.stringify(a)); drawAutomations(); } }, "📋 Kopieren"),
      h("button", { class: "sec small", onclick: () => auDuplicate(a) }, "⧉ Für andere Zeit"),
      /beend|aus$|schlafen/i.test(a.name) ? null : h("button", { class: "sec small", title: "Gegenstück anlegen: macht alles wieder aus (z. B. „Videoabend beenden“, „schlafen“)", onclick: () => auEnding(a) }, "⏹ Beenden-Automation"),
      h("button", { class: "sec small danger", onclick: async () => { if (!confirm(`„${a.name}“ löschen?`)) return; AU = (await save("api/admin/automations", { action: "delete", id: a.id })).list; drawAutomations(); } }, "🗑")));
}
async function auSave(item) {
  try { const r = await save("api/admin/automations", { action: "save", item }); AU = r.list; drawAutomations(); return r.item; } catch { return null; }
}
// Gleiche Automation für eine andere Uhrzeit (z. B. morgens → abends)
function auDuplicate(a) {
  const c = JSON.parse(JSON.stringify(a)); delete c.id; delete c.lastRun; delete c.lastError;
  c.name = a.name + " (Kopie)";
  auEdit(c, a.room, "Kopie – Uhrzeit und Namen anpassen, dann speichern.");
}
// Gegenstück: alles, was angeht, wieder ausschalten; Rollos zu. Sprachbefehle „… beenden“, „… aus“.
function auEnding(a) {
  const c = { name: a.name + " beenden", room: a.room, enabled: true, triggers: [], conditions: { presence: "any" },
    phrases: [`${a.name} aus`, `${a.name} stoppen`, ...(a.phrases || []).map((p) => p + " beenden")],
    actions: a.actions.filter((x) => !/^(scene|script)\./.test(x.entity)).map((x) => ({ entity: x.entity, do: "off" })) };
  auEdit(c, a.room, "Gegenstück zu „" + a.name + "“: schaltet die Geräte wieder aus und fährt Rollos zu. Passe an, was beim Beenden passieren soll – z. B. Lattenrost-Rückenteil runter, Licht aus – und füge eigene Sprachbefehle wie „schlafen“ oder „gute Nacht“ hinzu.");
}
// Einfügen in einen Raum: Geräte aus dem alten Raum gegen passende im neuen Raum tauschen
function auPaste(room) {
  const src = auClip, c = JSON.parse(JSON.stringify(src)); delete c.id; delete c.lastRun; delete c.lastError;
  const notes = [];
  if (room !== src.room) {
    c.name = src.room && src.name.includes(src.room) ? src.name.replace(src.room, room || "") : src.name;
    c.room = room;
    const inRoom = (ENT?.entities || []).filter((e) => roomOfEnt(e) === room && AU_DOMAINS.test(e.id));
    const used = new Set(); const out = [];
    for (const x of c.actions) {
      if (auRoomOf(x.entity) !== src.room) { out.push(x); continue; }                 // Geräte aus anderen Räumen bleiben
      const dom = x.entity.split(".")[0];
      const strip = (n) => n.toLowerCase().replace((src.room || "#").toLowerCase(), "").replace(room.toLowerCase(), "").trim();
      const want = strip(entName(x.entity));
      const cand = inRoom.filter((e) => e.id.startsWith(dom + ".") && !used.has(e.id));
      const best = cand.find((e) => strip(nameOfEnt(e)) === want) || cand.find((e) => strip(nameOfEnt(e)).includes(want.split(" ")[0])) || cand[0];
      if (best) { used.add(best.id); out.push({ ...x, entity: best.id }); }
      else notes.push(`${entName(x.entity)} – im Raum „${room}“ gibt es kein passendes Gerät`);
    }
    c.actions = out;
  }
  auEdit(c, room, notes.length ? "Bitte prüfen – nicht übernommen:\n• " + notes.join("\n• ") : "Geräte wurden für diesen Raum getauscht – bitte kurz prüfen und speichern.");
}

// ---------- Bearbeiten (Fenster) ----------
function auEdit(a, room = "", hint = "") {
  auOpen = a ? JSON.parse(JSON.stringify(a)) : { name: "", room, enabled: true, triggers: [], phrases: [], conditions: { presence: "any" }, actions: [] };
  if (!auOpen.room) auOpen.room = room;
  const dlg = $("#auDlg"); dlg.innerHTML = "";
  const body = h("div", { class: "audlg" });
  dlg.append(body); auDrawEditor(body, hint);
  if (!dlg.open) dlg.showModal();
}
function auDrawEditor(body, hint = "") {
  const A = auOpen; body.innerHTML = "";
  const rooms = [...new Set([...(ENT?.areas || []), ...AU.map((x) => x.room)])].filter(Boolean).sort((x, y) => x.localeCompare(y, "de"));
  const name = h("input", { value: A.name, placeholder: "z. B. Videoabend", class: "grow" }); name.oninput = () => { A.name = name.value; }; name.onchange = () => auDrawEditor(body);
  const room = h("select", {}, h("option", { value: "" }, "– ohne Raum –"), ...rooms.map((r) => h("option", { value: r, selected: r === A.room }, r)));
  room.onchange = () => { A.room = room.value; auDrawEditor(body); };
  body.append(h("div", { class: "rhead" }, h("h2", { class: "grow" }, A.id ? "Automation ändern" : "Neue Automation"), h("button", { class: "sec", onclick: () => $("#auDlg").close() }, "✕")));
  if (hint) body.append(h("p", { class: "help" }, ...hint.split("\n").flatMap((l, i) => (i ? [h("br"), l] : [l]))));
  body.append(h("div", { class: "aurow2" }, h("label", { class: "grow" }, h("span", { class: "aulabel" }, "Name"), name), h("label", {}, h("span", { class: "aulabel" }, "Raum"), room)));

  // WANN
  const when = h("div", { class: "ausec" }, h("div", { class: "aulabel" }, "1 · Wann? Per Sprache und/oder zu bestimmten Zeiten"));
  A.triggers.forEach((t, i) => when.append(trigEditor(t, () => auDrawEditor(body), () => { A.triggers.splice(i, 1); auDrawEditor(body); })));
  when.append(h("div", { class: "chips" },
    h("button", { class: "sec small", onclick: () => { A.triggers.push({ type: "time", at: "07:00", days: [1, 2, 3, 4, 5] }); auDrawEditor(body); } }, "＋ 🕐 Uhrzeit"),
    h("button", { class: "sec small", onclick: () => { A.triggers.push({ type: "sun", event: "sunset", offset: 0, days: [] }); auDrawEditor(body); } }, "＋ 🌇 Sonne"),
    h("button", { class: "sec small", onclick: () => { A.triggers.push({ type: "state", entity: "", to: "on" }); auDrawEditor(body); } }, "＋ 🔔 Wenn ein Gerät …"),
    h("span", { class: "muted small" }, A.triggers.length ? "" : " Ohne Auslöser: nur per ▶ Start oder Sprache („Starte " + (A.name || "…") + "“)")));
  body.append(when);

  // Sprachbefehle
  A.phrases = A.phrases || [];
  const ph = h("input", { placeholder: "weiteren Sprachbefehl eingeben, z. B. Kinoabend", class: "grow" });
  const addPh = () => { const v = ph.value.trim(); if (v && !A.phrases.includes(v)) A.phrases.push(v); auDrawEditor(body); };
  ph.onkeydown = (e) => { if (e.key === "Enter") { e.preventDefault(); addPh(); } };
  when.append(h("div", { class: "autrig" }, h("span", {}, "🗣 Per Sprache:"),
    h("span", { class: "chips" }, h("span", { class: "chip on" }, `„${A.name || "Name"}“`), ...A.phrases.map((p, i) => h("span", { class: "chip" }, `„${p}“`,
      h("button", { class: "x", title: "Entfernen", onclick: () => { A.phrases.splice(i, 1); auDrawEditor(body); } }, "×")))),
    ph, h("button", { class: "sec small", onclick: addPh }, "＋")));
  when.append(h("p", { class: "muted small" }, `So klappt es: „${A.name || "Videoabend"}“, „Starte ${A.name || "Videoabend"}“, „${A.name || "Videoabend"} starten“ oder mit Raum „… im ${A.room || "Schlafzimmer"}“. `
    + `Sprichst du in eine Sprachbox oder das Tablet in diesem Raum, reicht der Name – der Raum wird erkannt. Geht immer, auch wenn Uhrzeiten eingestellt sind.`));

  // NUR WENN
  const c = A.conditions || (A.conditions = { presence: "any" });
  const pres = h("select", {}, ...[["any", "egal"], ["home", "jemand zu Hause ist"], ["away", "niemand zu Hause ist"]].map(([v, l]) => h("option", { value: v, selected: c.presence === v }, l)));
  pres.onchange = () => { c.presence = pres.value; };
  const win = h("input", { type: "checkbox", checked: !!c.from });
  win.onchange = () => { if (win.checked) { c.from = "18:00"; c.to = "23:00"; } else { delete c.from; delete c.to; } auDrawEditor(body); };
  body.append(h("div", { class: "ausec" }, h("div", { class: "aulabel" }, "2 · Nur wenn … (freiwillig)"),
    h("label", { class: "row" }, h("span", { class: "grow" }, "Nur wenn"), pres),
    h("label", { class: "row" }, win, h("span", { class: "grow" }, "Nur in einem Zeitfenster"),
      c.from ? h("span", {}, timePick(c.from, (v) => { c.from = v; }), " bis ", timePick(c.to, (v) => { c.to = v; })) : null)));

  // WAS PASSIERT
  const what = h("div", { class: "ausec" }, h("div", { class: "aulabel" }, "3 · Was passiert? (Geräte antippen zum Hinzufügen)"));
  A.actions.forEach((x, i) => what.append(actEditor(x, () => { A.actions.splice(i, 1); auDrawEditor(body); })));
  what.append(devicePicker(A, () => auDrawEditor(body)));
  body.append(what);

  const del = A.id ? h("button", { class: "sec danger", onclick: async () => { if (!confirm(`„${A.name}“ löschen?`)) return; AU = (await save("api/admin/automations", { action: "delete", id: A.id })).list; $("#auDlg").close(); drawAutomations(); } }, "🗑 Löschen") : null;
  const ok = h("button", {}, "💾 Speichern");
  ok.onclick = async () => {
    if (!A.name.trim()) return alert("Bitte einen Namen eingeben.");
    if (A.triggers.some((t) => t.type === "state" && !t.entity)) return alert("Bei „Wenn ein Gerät …“ bitte ein Gerät auswählen.");
    if (A.actions.some((x) => x.do === "music" && !x.uri)) return alert("Bei „Musik abspielen“ bitte eine Playlist wählen.");
    const saved = await auSave(A); if (saved) $("#auDlg").close();
  };
  body.append(h("div", { class: "aufoot end" }, del, h("span", { class: "grow" }), h("button", { class: "sec", onclick: () => $("#auDlg").close() }, "Abbrechen"), ok));
}
function dayChips(t, redraw) {
  return h("span", { class: "chips" }, ...DAYS.map(([d, n]) => {
    const on = !t.days.length || t.days.includes(Number(d));
    return h("button", { class: "chip" + (on ? " on" : ""), onclick: () => {
      let s = t.days.length ? [...t.days] : [0, 1, 2, 3, 4, 5, 6]; const x = Number(d);
      s = s.includes(x) ? s.filter((y) => y !== x) : [...s, x];
      t.days = s.length === 7 ? [] : s; redraw();
    } }, n);
  }));
}
function trigEditor(t, redraw, remove) {
  const rm = h("button", { class: "sec small", title: "Entfernen", onclick: remove }, "✕");
  if (t.type === "time") return h("div", { class: "autrig" }, h("span", {}, "🕐 Um"), timePick(t.at, (v) => { t.at = v; }), dayChips(t, redraw), rm);
  if (t.type === "sun") {
    const ev = h("select", {}, h("option", { value: "sunset", selected: t.event === "sunset" }, "Sonnenuntergang"), h("option", { value: "sunrise", selected: t.event === "sunrise" }, "Sonnenaufgang"));
    ev.onchange = () => { t.event = ev.value; };
    const off = h("select", {}, ...[-60, -45, -30, -15, 0, 15, 30, 45, 60].map((m) => h("option", { value: m, selected: m === t.offset }, m === 0 ? "genau" : m < 0 ? `${-m} Min vorher` : `${m} Min danach`)));
    off.onchange = () => { t.offset = Number(off.value); };
    return h("div", { class: "autrig" }, h("span", {}, "🌇"), ev, off, dayChips(t, redraw), rm);
  }
  if (t.type === "state") {
    const ents = (ENT?.entities || []).filter((e) => !e.technical).sort((a, b) => (roomOfEnt(a) + nameOfEnt(a)).localeCompare(roomOfEnt(b) + nameOfEnt(b), "de"));
    const en = h("select", {}, h("option", { value: "" }, "– Gerät wählen –"), ...ents.map((e) => h("option", { value: e.id, selected: e.id === t.entity }, `${roomOfEnt(e) ? roomOfEnt(e) + " · " : ""}${iconOf(e)} ${nameOfEnt(e)}`)));
    en.onchange = () => { t.entity = en.value; };
    const to = h("select", {}, ...STATES.map(([v, l]) => h("option", { value: v, selected: v === (t.to || "") }, l)));
    to.onchange = () => { t.to = to.value; };
    return h("div", { class: "autrig" }, h("span", {}, "🔔 Wenn"), en, h("span", {}, "wird"), to, rm);
  }
  return h("div", { class: "autrig" }, "👆 per Knopf", rm);
}
function actEditor(x, remove) {
  const dos = auDos(x.entity);
  if (!dos.some(([v]) => v === x.do)) x.do = dos[0][0];
  const sel = h("select", {}, ...dos.map(([v, l]) => h("option", { value: v, selected: v === x.do }, l)));
  const val = h("span", {});
  const drawVal = () => {
    val.innerHTML = "";
    if (x.do === "brightness" || x.do === "position") {
      if (x.value == null) x.value = x.do === "brightness" ? 50 : 0;
      const out = h("b", {}, x.value + " %");
      const r = h("input", { type: "range", min: 0, max: 100, step: 1, value: x.value }); r.oninput = () => { x.value = Number(r.value); out.textContent = r.value + " %"; };
      val.append(r, out);
    } else if (x.do === "music") {
      if (x.value == null) x.value = 12;
      const pick = h("button", { class: "sec small" }, x.uri ? "🎵 " + (x.title || "Playlist") : "🎵 Playlist wählen …");
      pick.onclick = (e) => { e.preventDefault(); musicPicker((it) => { x.uri = it.uri; x.title = it.name; x.mtype = it.type; pick.textContent = "🎵 " + it.name; }); };
      const out = h("b", {}, x.value + " %");
      const r = h("input", { type: "range", min: 0, max: 60, step: 1, value: x.value, title: "Lautstärke" }); r.oninput = () => { x.value = Number(r.value); out.textContent = r.value + " %"; };
      const sh = h("input", { type: "checkbox", checked: !!x.shuffle }); sh.onchange = () => { x.shuffle = sh.checked; };
      val.append(pick, h("span", { class: "muted small" }, " 🔈"), r, out, h("label", { class: "chk small" }, sh, "Zufall"));
    } else if (x.do === "temperature" || x.do === "heat") {
      if (x.value == null) x.value = 21;
      const n = h("input", { type: "number", min: 5, max: 35, step: 0.5, value: x.value }); n.onchange = () => { x.value = Number(n.value); };
      val.append(n, " °C");
    }
  };
  sel.onchange = () => { x.do = sel.value; x.value = null; drawVal(); };
  drawVal();
  return h("div", { class: "auact" }, h("span", { class: "grow" }, auIcon(x.entity) + " " + entName(x.entity), auRoomOf(x.entity) ? h("small", { class: "muted" }, " · " + auRoomOf(x.entity)) : null), sel, val,
    h("button", { class: "sec small", title: "Entfernen", onclick: remove }, "✕"));
}
// Geräte zum Hinzufügen: erst der eigene Raum, dann (aufklappbar) alle anderen, mit Suche
function devicePicker(A, redraw) {
  const have = new Set(A.actions.map((x) => x.entity));
  const all = (ENT?.entities || []).filter((e) => AU_DOMAINS.test(e.id) && !e.technical && !have.has(e.id));
  const wrap = h("div", { class: "aupick" });
  const q = h("input", { type: "search", placeholder: "Gerät suchen …" });
  const list = h("div", {});
  const add = (e) => { A.actions.push({ entity: e.id, do: auDos(e.id)[0][0], value: null }); redraw(); };
  const chip = (e) => h("button", { class: "chip", onclick: () => add(e) }, iconOf(e) + " " + nameOfEnt(e));
  const draw = () => {
    list.innerHTML = "";
    const s = q.value.toLowerCase().trim();
    const hits = all.filter((e) => !s || (nameOfEnt(e) + " " + e.id + " " + roomOfEnt(e)).toLowerCase().includes(s));
    const byRoom = new Map();
    for (const e of hits) { const r = roomOfEnt(e) || "Ohne Raum"; if (!byRoom.has(r)) byRoom.set(r, []); byRoom.get(r).push(e); }
    const mine = byRoom.get(A.room); if (mine) { list.append(h("div", { class: "aulabel" }, "Im Raum " + A.room), h("div", { class: "chips" }, ...mine.map(chip))); byRoom.delete(A.room); }
    const rest = [...byRoom.keys()].sort((a, b) => a.localeCompare(b, "de"));
    if (rest.length) {
      const d = h("details", { open: !!s || !mine }, h("summary", {}, `Andere Räume (${rest.reduce((n, r) => n + byRoom.get(r).length, 0)} Geräte)`));
      for (const r of rest) d.append(h("div", { class: "aulabel" }, r), h("div", { class: "chips" }, ...byRoom.get(r).map(chip)));
      list.append(d);
    }
    if (!hits.length) list.append(h("p", { class: "muted" }, ENT ? "Nichts gefunden." : "Geräte werden geladen …"));
  };
  q.oninput = draw; draw();
  wrap.append(q, list);
  return wrap;
}

window.auNeu = async (raum, name = "") => { await renderAutomations(); auEdit(name ? { name, room: raum || "", enabled: true, triggers: [], phrases: [], conditions: { presence: "any" }, actions: [] } : null, raum || "", raum ? `Neue Szene für „${raum}“: ${name ? "Wähle" : "Gib ihr einen Namen (zum Beispiel Kinoabend) und wähle"} unten bei 3, was passieren soll. Danach erscheint sie als Knopf im Raum.` : ""); };
$("#auNew").onclick = () => auEdit(null, $("#auRoom").value);
$("#auSearch").oninput = () => drawAutomations();
$("#auRoom").onchange = () => drawAutomations();
