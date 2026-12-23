// Home Control – © 2026 Niko.T (github.com/niko-apps) · MIT-Lizenz
// Personen → Rechte: Tabelle Raum × Geräteart zum Antippen, einzelne Geräte, Grenzen für Lautstärke und Temperatur.
// Stufen: off = sieht es nicht · see = sieht es nur · use = darf schalten. Gespeichert wird sofort.
"use strict";

const RI = {
  cat: { light: ["bulb", "Licht"], climate: ["thermo", "Klima"], cover: ["window", "Rollläden"], lock: ["lock", "Türen"], camera: ["camera", "Kameras"], media: ["music", "Musik"], switch: ["plug", "Schalter"] },
  lv: { off: ["Nichts", "off"], see: ["Nur sehen", "see"], use: ["Schalten", "use"] },
  next: { off: "see", see: "use", use: "off" },
  svg: { off: '<path d="M6 12h12"/>', see: '<path d="M2.5 12S6 5.5 12 5.5 21.500 12 21.500 12 18 18.500 12 18.500 2.500 12 2.500 12z"/><circle cx="12" cy="12" r="2.800"/>', use: '<path d="m5 12.500 4.500 4.500L19 7.500"/>' },
};
const riIcon = (l) => { const s = document.createElementNS("http://www.w3.org/2000/svg", "svg"); s.setAttribute("viewBox", "0 0 24 24"); s.setAttribute("class", "i"); s.innerHTML = RI.svg[l]; return s; };
const riOpen = {};   // welcher Raum gerade aufgeklappt ist, je Person/Gruppe

// who: { person: id, name } oder { group: id, name }
function rightsEditor(who, onChange) {
  const box = h("div", { class: "rechte" }, h("p", { class: "muted" }, "lädt …")), key = who.person || "g:" + who.group; let T = null;
  const raw = () => (who.group ? D.permissions.groups.find((g) => g.id === who.group) : D.permissions.persons[who.person]) || {};
  const laden = async () => { try { T = await api("api/admin/rights?" + (who.group ? "group=" + encodeURIComponent(who.group) : "person=" + encodeURIComponent(who.person))); mal(); onChange?.(T); } catch (e) { box.replaceChildren(h("p", { class: "muted" }, "Konnte nicht laden: " + e.message)); } };
  let kette = Promise.resolve();
  const sichern = (ch) => (kette = kette.then(async () => {
    try {
      let r;
      if (who.group) { Object.assign(raw(), ch); r = await save("api/admin/permissions", { groups: D.permissions.groups }); } else r = await save("api/admin/permissions", { person: who.person, rights: ch });
      D.permissions = r.permissions; await laden();
    } catch (e) { alert(e.message); await laden(); }
  }));
  // Ein Gerät, das einzeln eingestellt war, folgt wieder dem Raum, sobald man den Raum ändert
  const ohneGeraete = (f) => { if (who.group) return {}; const weg = new Set(T.devices.filter(f).map((d) => d.id)), r = raw(); return { devices: Object.fromEntries(Object.entries(r.devices || {}).filter(([id]) => !weg.has(id))), allow: (r.allow || []).filter((id) => !weg.has(id)), deny: (r.deny || []).filter((id) => !weg.has(id)) }; };
  const setzen = (room, cat, v) => {
    const rooms = JSON.parse(JSON.stringify(raw().rooms || {})), k = room || "*";
    if (cat === "*") rooms[k] = { "*": v }; else rooms[k] = { ...(rooms[k] || {}), [cat]: v };
    return sichern({ rooms, ...ohneGeraete((d) => (room ? d.room === room : !d.room) && (cat === "*" || d.cat === cat)) });
  };
  const spalte = (cat, v) => { const rooms = JSON.parse(JSON.stringify(raw().rooms || {})); for (const z of T.rows) { const k = z.room || "*"; rooms[k] = { ...(rooms[k] || {}), [cat]: v }; } return sichern({ rooms, ...ohneGeraete((d) => d.cat === cat) }); };
  const geraet = (id, v) => { const r = raw(); return sichern({ devices: { ...(r.devices || {}), [id]: v }, allow: (r.allow || []).filter((x) => x !== id), deny: (r.deny || []).filter((x) => x !== id) }); };
  const alleGleich = (v) => sichern({ rooms: { "*": { "*": v } }, ...ohneGeraete(() => true) });
  const nurRaum = (room) => sichern({ rooms: { [room]: { "*": "use" }, "*": { "*": "off" } }, ...ohneGeraete(() => true) });
  const wieGruppe = () => sichern({ rooms: {}, devices: {}, allow: [], deny: [], limits: {}, categories: null, locks: null, cameras: null, tasks: null, automations: null, delete: null }).then(() => renderPeople());

  const stufe = (l, name, onclick, own) => h("button", { class: "rz " + l + (own ? " eigen" : ""), "aria-label": name + ": " + HC_I18N.t(RI.lv[l][0]), title: RI.lv[l][0], onclick }, riIcon(l));
  // Gesamtstufe einer Zeile: gleich in allen Arten → diese, sonst gemischt
  const gesamt = (z) => { const v = [...new Set(Object.values(z.cats))]; return v.length === 1 ? v[0] : null; };
  function mal() {
    box.replaceChildren();
    if (T.admin) { box.append(h("p", { class: "muted" }, "Admins dürfen immer alles.")); return; }
    const raum = h("select", { class: "rraum" }); raum.append(h("option", { value: "" }, "Nur ein Zimmer …"), ...T.rows.filter((z) => z.room).map((z) => h("option", { value: z.room }, z.room))); raum.onchange = () => raum.value && nurRaum(raum.value);
    box.append(h("div", { class: "rvor" }, h("span", { class: "muted" }, "Schnell:"), h("button", { class: "sec small", onclick: () => alleGleich("use") }, "Alles schalten"), h("button", { class: "sec small", onclick: () => alleGleich("see") }, "Alles nur sehen"), h("button", { class: "sec small", onclick: () => alleGleich("off") }, "Nichts"), raum,
      who.group || T.group.id === "-" ? null : h("button", { class: "sec small", onclick: () => confirm(`Eigene Einstellungen von ${who.name} löschen? Dann gilt nur noch die Gruppe „${T.group.name}“.`) && wieGruppe() }, "Wie die Gruppe")));
    box.append(h("div", { class: "rleg" }, ...["off", "see", "use"].map((l) => h("span", {}, h("i", { class: "rz " + l }, riIcon(l)), h("span", {}, RI.lv[l][0])))));
    const n = T.cats.length, tab = h("div", { class: "rtab", style: `--n:${n + 1}` });
    tab.append(h("div", { class: "rzeile rkopf" }, h("span", { class: "rname" }), h("span", { class: "rk" }, h("small", {}, "Alles")), ...T.cats.map((c) => { const g = [...new Set(T.rows.filter((z) => c in z.cats).map((z) => z.cats[c]))]; return h("button", { class: "rk", title: "Für alle Räume umschalten", onclick: () => spalte(c, g.length === 1 ? RI.next[g[0]] : "use") }, icoOf(RI.cat[c][0]), h("small", {}, RI.cat[c][1])); })));
    for (const z of T.rows) {
      const auf = riOpen[key] === (z.room || "*"), g = gesamt(z), ds = T.devices.filter((d) => d.room === z.room), abw = ds.filter((d) => d.own).length;
      tab.append(h("div", { class: "rzeile" + (auf ? " auf" : "") + (z.room ? "" : " rest") },
        h("button", { class: "rname", "aria-expanded": String(auf), onclick: () => { riOpen[key] = auf ? null : z.room || "*"; mal(); } }, h("b", { ...(z.room ? { "data-noi18n": "" } : {}) }, z.room || "Alle anderen Räume"), h("small", {}, ds.length || z.room ? h("span", {}, String(ds.length)) : null, ds.length || z.room ? h("span", {}, ds.length === 1 ? " Gerät" : " Geräte") : null, abw ? h("em", {}, " · einzeln angepasst") : null)),
        g ? stufe(g, z.room + " " + HC_I18N.t("alles"), () => setzen(z.room, "*", RI.next[g]), !!z.own["*"]) : h("button", { class: "rz mix", title: "Gemischt", "aria-label": z.room + " " + HC_I18N.t("gemischt"), onclick: () => setzen(z.room, "*", "use") }, h("i", {}), h("i", {}), h("i", {})),
        ...T.cats.map((c) => (c in z.cats ? stufe(z.cats[c], z.room + " " + HC_I18N.t(RI.cat[c][1]), () => setzen(z.room, c, RI.next[z.cats[c]]), !!z.own[c]) : h("span", { class: "rleer" })))));
      if (auf) tab.append(h("div", { class: "rdev" }, ds.length ? null : h("p", { class: "muted" }, "Gilt für Räume, die hier nicht stehen, und für Geräte, die später dazukommen."), ...ds.sort((a, b) => T.cats.indexOf(a.cat) - T.cats.indexOf(b.cat) || a.name.localeCompare(b.name, "de")).map((d) => h("div", { class: "rd" }, icoOf(RI.cat[d.cat][0]), h("span", { class: "grow", "data-noi18n": "" }, d.name),
        who.group ? h("small", { class: "muted" }, RI.lv[d.level][0]) : h("div", { class: "rseg" }, ...["off", "see", "use"].map((l) => h("button", { class: l + (d.level === l ? " on" : ""), onclick: () => d.level !== l && geraet(d.id, l) }, RI.lv[l][0])))))));
    }
    box.append(tab);
    // Grenzen
    const L = { ...T.ownLimits }, wahl = (k, leer, werte, eh) => { const s = h("select", {}); s.append(h("option", { value: "" }, leer), ...werte.map((v) => h("option", { value: v }, v + eh))); s.value = L[k] ?? ""; s.onchange = () => { if (s.value === "") delete L[k]; else L[k] = Number(s.value); sichern({ limits: L }); }; return s; };
    const grad = Array.from({ length: 15 }, (_, i) => 16 + i);
    box.append(h("div", { class: "rgr" }, h("label", {}, h("span", {}, "Musik höchstens so laut"), wahl("volumeMax", "keine Grenze", [10, 20, 30, 40, 50, 60, 70, 80, 90], " %")), h("label", {}, h("span", {}, "Klima mindestens"), wahl("tempMin", "keine Grenze", grad, " °C")), h("label", {}, h("span", {}, "Klima höchstens"), wahl("tempMax", "keine Grenze", grad, " °C"))),
      h("p", { class: "muted" }, "Türen gehen auch mit „Schalten“ nur mit Face ID auf. Ein Tablet an der Wand bekommt genau die Rechte der Person, die du ihm gibst."));
  }
  laden(); return box;
}
const icoOf = (n) => { const s = document.createElement("span"); s.className = "ri"; s.innerHTML = HCHome.ic(n); return s; };
// Kurzfassung für die zugeklappte Zeile: „3 Räume · 2 nur sehen · Musik bis 40 %“
function rightsShort(T) { const n = (l) => T.devices.filter((d) => d.level === l).length, p = []; for (const [l, w] of [["use", " schalten"], ["see", " nur sehen"], ["off", " unsichtbar"]]) if (n(l)) p.push(h("span", {}, h("b", {}, String(n(l))), h("span", {}, w))); return p; }
// Vergleich mit der Gruppe, damit man sofort sieht, wer weniger darf als die anderen
function rightsVergleich(T) {
  if (T.admin) return []; if (T.group.id === "-") return [h("span", {}, "Ohne Gruppe: Es gilt nur, was hier eingestellt ist.")]; const v = T.vergleich || {}, z = (n, eins, viele) => [h("b", {}, String(n)), h("span", {}, n === 1 ? eins : viele)];
  if (!v.weniger && !v.mehr) return [h("span", {}, "Darf genau so viel wie die Gruppe"), " ", h("b", { "data-noi18n": "" }, T.group.name)];
  return [h("span", {}, "Gruppe"), " ", h("b", { "data-noi18n": "" }, T.group.name), " · ", ...(v.weniger ? z(v.weniger, " Gerät weniger erlaubt", " Geräte weniger erlaubt") : []), v.weniger && v.mehr ? " · " : "", ...(v.mehr ? z(v.mehr, " Gerät mehr erlaubt", " Geräte mehr erlaubt") : [])];
}
