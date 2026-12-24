// Home Control – © 2026 Niko.T (github.com/niko-apps) · MIT-Lizenz
// Startseite der Weboberfläche: verbindet den Startbildschirm (start.js) mit der Verwaltung und liefert die unteren Karten:
// Home Guard, Personen, Automationen, Haus, Heute, Durchsage, App verbinden. Dazu Menü-Blatt (Räume, Mehr), Kamera- und Wetter-Seite.
"use strict";

// ---------- Kopfzeile kleiner Karten (nutzen auch die Musik-Konten) ----------
const OVI = {
  people: '<circle cx="9" cy="8" r="3.5"/><path d="M2.5 20c.8-3.5 3.4-5.5 6.5-5.5s5.7 2 6.5 5.5"/><circle cx="17" cy="9" r="2.5"/><path d="M16 14.5c2.6 0 4.6 1.6 5.5 4.5"/>',
  arrow: '<path d="M9 5l7 7-7 7"/>',
};
const ovIco = (n, cls = "") => { const s = document.createElementNS("http://www.w3.org/2000/svg", "svg"); s.setAttribute("viewBox", "0 0 24 24"); s.setAttribute("class", "ovi " + cls); s.innerHTML = OVI[n] || ""; return s; };
const ovHead = (icon, title, tab) => h("div", { class: "ovw-h" }, h("span", { class: "ovw-ic" }, ovIco(icon)), h("span", { class: "ovw-t" }, title),
  tab ? h("button", { class: "ovw-go", title: "Öffnen", onclick: () => showTab(tab) }, ovIco("arrow")) : null);

let HOME = null;                                      // laufender Startbildschirm
const OVX = { st: null, autos: null, at: 0 };         // Zustand für die unteren Karten
const mitToken = (u) => (token ? u + (u.includes("?") ? "&" : "?") + "token=" + encodeURIComponent(token) : u);
const kamBild = (id) => mitToken("camera/" + encodeURIComponent(id) + "?t=" + Math.floor(Date.now() / 1000));

async function ovxLaden(jetzt) {
  if (!jetzt && Date.now() - OVX.at < 8000) return; OVX.at = Date.now();
  const [st, au] = await Promise.all([api("status").catch(() => null), api("api/admin/automations").catch(() => null)]);
  if (st) OVX.st = st; if (au) OVX.autos = au.list || []; HOME?.S.karten.forEach((k) => k.unten && k.zeig());
}
const OVK = (() => {
  const H = HCHome, q = (c, s) => c.querySelector(s), qa = (c, s) => [...c.querySelectorAll(s)], X = H.ic("pfeil");
  const auf = (t) => `<button class="auf" data-tab="${t}" aria-label="Öffnen">${X}</button>`;
  const fertig = (el, zeig, weg) => { qa(el, "[data-tab]").forEach((b) => (b.onclick = () => showTab(b.dataset.tab))); return { el, zeig, weg, unten: true }; };
  const bildG = () => { const l = HOME?.S.d?.guard?.look; return l && HCFilm.hat(l) ? l : "stahl"; }, alarmG = () => !!HOME?.S.d?.guard?.alarm, FG = { off: "#8a9a97", away: "#3ef2d0", night: "#9a6bff", vacation: "#ffb02e" };
  window.guardBild = bildG; window.guardAlarm = alarmG;
  const guard = () => {
    const c = H.karte("sirene", `<div class="titel"><div><b>Home Guard</b><small></small></div><button class="auf bildw" aria-label="Anderes Bild wählen" title="Anderes Bild wählen">${H.ic("image")}</button>${auf("guard")}</div><div class="chips vier"><button class="chip" data-m="off">Aus</button><button class="chip" data-m="away">Weg</button><button class="chip" data-m="night">Nacht</button><button class="chip" data-m="vacation">Urlaub</button></div>`, bildG(), () => ({ on: (D.guard?.mode || "off") !== "off", mode: D.guard?.mode || "off", alarm: alarmG() })); q(c, ".bildw").onclick = () => { looksZeigen("guard"); };
    qa(c, ".chip").forEach((b) => (b.onclick = async () => { const alt = D.guard.mode; D.guard.mode = b.dataset.m; zeig(); try { await post("api/admin/guard", { mode: b.dataset.m }); HOME?.laden(); } catch (e) { D.guard.mode = alt; zeig(); alert(e.message); } }));
    function zeig() { const m = D.guard?.mode || "off"; const al = alarmG(); H.txt(q(c, "small"), al ? "Alarm! Bitte nachsehen" : { off: "Ist aus", away: "Wacht, keiner da", night: "Wacht in der Nacht", vacation: "Wacht im Urlaub" }[m] || "Wacht"); qa(c, ".chip").forEach((b) => b.classList.toggle("on", b.dataset.m === m)); H.schein(c, al ? "#ff3425" : FG[m] || FG.away, al ? 1 : m === "off" ? .12 : .7, al ? 1 : 0); }
    return fertig(c, zeig);
  };
  const leute = () => {
    const c = H.karte("personen", `<div class="titel"><div><b>Personen</b><small></small></div>${auf("people")}</div><div class="gesichter"></div>`, null), G = q(c, ".gesichter"); dragBand(G);
    function zeig() {
      const l = D.persons?.length ? D.persons : (OVX.st?.personen || []).map((n) => ({ name: n, home: true })), da = l.filter((p) => p.home).length, k = JSON.stringify(l.map((p) => [p.name, p.home, p.avatar])); H.txt(q(c, "small"), da ? String(da) : "", da ? " zu Hause" : "Niemand zu Hause"); H.schein(c, "#ffab45", da ? .5 : .12);
      if (G.dataset.k === k) return; G.dataset.k = k; const F = [["#ffb066", "#c2551f"], ["#5fe9d0", "#13806e"], ["#f08fa8", "#99364f"], ["#8fb4ff", "#37539c"], ["#d6b2ff", "#6b429c"], ["#b5e08a", "#4b7a2a"]];
      G.innerHTML = l.map((p, i) => `<div class="gesicht${p.home ? "" : " weg"}"><i style="--p1:${F[i % 6][0]};--p2:${F[i % 6][1]}">${p.avatar ? `<img src="${H.esc(avatarSrc(p))}" alt="" draggable="false">` : H.esc((p.name || "?").slice(0, 1))}</i><span data-noi18n>${H.esc((p.name || "").split(" ")[0])}</span><small>${p.home ? "Zuhause" : "Unterwegs"}</small></div>`).join("") || `<small class="leis">Noch niemand angelegt. Tippe oben auf den Pfeil.</small>`;
    }
    return fertig(c, zeig);
  };
  const autos = () => {
    const c = H.karte("autok", `<div class="titel"><div><b>Automationen</b><small></small></div><button class="auf ki" aria-label="Mit Claude per Sprache erstellen" title="Mit Claude per Sprache erstellen">${H.ic("mic")}</button>${auf("automations")}</div><div class="laeufe"></div>`, null), L = q(c, ".laeufe");
    q(c, ".ki").onclick = () => { showTab("automations"); setTimeout(() => window.auAiFocus?.(), 300); };
    function zeig() {
      const l = (OVX.autos || []).filter((a) => a.enabled), k = JSON.stringify(l.map((a) => [a.id, a.name])); H.txt(q(c, "small"), OVX.autos ? String(l.length) : "", OVX.autos ? " aktiv" : "lädt …"); H.schein(c, "#b48bff", l.length ? .4 : .12); if (L.dataset.k === k) return; L.dataset.k = k;
      L.innerHTML = l.map((a) => `<button data-id="${H.esc(a.id)}">${H.ic("zap")}<span>${H.esc(a.name)}</span><em>Starten</em></button>`).join("") || (OVX.autos ? `<small class="leis">Noch keine. Tippe auf das Mikrofon und sag einfach, was passieren soll.</small>` : "");
      qa(L, "[data-id]").forEach((b) => (b.onclick = async () => { const e = q(b, "em"); b.disabled = true; try { const r = await post("api/admin/automations", { action: "run", id: b.dataset.id }); H.txt(e, r.ok ? "Läuft" : "Ging nicht"); b.classList.add(r.ok ? "gut" : "bad"); } catch (x) { alert(x.message); } setTimeout(() => { b.disabled = false; b.classList.remove("gut", "bad"); H.txt(e, "Starten"); }, 2500); }));
    }
    return fertig(c, zeig);
  };
  const haus = () => {
    const c = H.karte("hausk", `<div class="titel"><div><b>Haus</b><small></small></div></div><div class="lage"></div>`, null), L = q(c, ".lage");
    function zeig() {
      const s = OVX.st || {}, Z = [["window", s.fenster_tueren_offen, "Fenster und Türen zu", " offen", "lights"], ["lock", s.nicht_verschlossen, "Alles verschlossen", " nicht verschlossen", null], ["plug", s.nicht_erreichbar, "Alle Geräte erreichbar", " nicht erreichbar", "map"], ["check", (D.tasks || []).map((t) => t.text || t.title || ""), "Keine offenen Aufgaben", " Aufgaben offen", "tasks"]], k = JSON.stringify([!!OVX.st, Z.map((z) => z[1])]); if (L.dataset.k === k) return; L.dataset.k = k;
      const warn = Z.slice(0, 2).some((z) => z[1]?.length); H.txt(q(c, "small"), !OVX.st ? "lädt …" : warn ? "Bitte nachsehen" : "Alles in Ordnung"); H.schein(c, warn ? "#ff8a3c" : "#5fe0a6", .45);
      L.innerHTML = Z.map(([i, l, gut, mehr, tab], n) => { const x = (l || []).length, a = x && n < 3; return `<button class="${a ? "warn" : ""}"${tab ? ` data-tab="${tab}"` : ""}>${H.ic(i)}<span><b>${x ? `<span>${x}</span><span>${mehr}</span>` : gut}</b>${x ? `<small>${H.esc(l.slice(0, 3).join(", "))}${x > 3 ? " …" : ""}</small>` : ""}</span><em></em></button>`; }).join(""); qa(L, "[data-tab]").forEach((b) => (b.onclick = () => showTab(b.dataset.tab)));
    }
    return fertig(c, zeig);
  };
  const heute = () => {
    const c = H.karte("heutek", `<div class="titel"><div><b>Heute</b><small></small></div>${auf("calls")}</div><div class="zahlen"><div><b class="z1"></b><small>Anrufe</small></div><div><b class="z2"></b><small>Minuten</small></div><div><b class="z3"></b><small>Mitteilungen</small></div></div><div class="chips"><button class="chip an">${H.ic("call")}<span>Testanruf</span></button><button class="chip mi">${H.ic("bell")}<span>Testmitteilung</span></button></div>`, null);
    const test = (b, pfad, gut) => async () => { const s = q(c, ".titel small"); H.txt(s, "…"); try { const r = await post(pfad, {}); H.txt(s, r.sent ? gut : "Nicht gesendet: ", r.sent ? "" : r.reason || ""); } catch (e) { H.txt(s, "Fehler: ", e.message); } c.dataset.halt = Date.now() + 9000; };
    q(c, ".an").onclick = test(0, "api/admin/test-call", "Anruf gesendet."); q(c, ".mi").onclick = test(0, "api/admin/test-notify", "Mitteilung gesendet.");
    function zeig() { const t = D.today || {}; q(c, ".z1").textContent = t.calls ?? 0; q(c, ".z2").textContent = t.voiceMinutes ?? 0; q(c, ".z3").textContent = t.notifications ?? 0; if (Date.now() > (+c.dataset.halt || 0)) H.txt(q(c, ".titel small"), D.ha?.live ? "Mit Home Assistant verbunden" : D.ha?.configured ? "Home Assistant verbindet …" : "Home Assistant fehlt noch"); H.schein(c, "#58c8ff", .42); }
    return fertig(c, zeig);
  };
  const durchsage = () => {
    let bis = 0; const c = H.karte("sagk", `<div class="titel"><div><b>Durchsage</b><small></small></div></div><div class="sagen"><input placeholder="z. B. Essen ist fertig!" aria-label="Text für die Durchsage"><button class="chip on">${H.ic("megaphone")}<span>Sprechen</span></button></div>`, "speaker", () => ({ on: Date.now() < bis, vol: .8 }), .74), s = q(c, ".titel small"), i = q(c, "input");
    const los = async () => { if (!i.value.trim()) return i.focus(); H.txt(s, "Einen Moment …"); try { const r = await post("api/admin/announce", { text: i.value }); if (r.ok) { bis = Date.now() + 5000; i.value = ""; H.txt(s, "Gesprochen über ", String(r.via)); } else H.txt(s, String(r.error)); } catch (e) { H.txt(s, "Fehler: ", e.message); } c.dataset.halt = Date.now() + 9000; };
    q(c, ".chip").onclick = los; i.onkeydown = (e) => e.key === "Enter" && los();
    function zeig() { if (Date.now() > (+c.dataset.halt || 0)) H.txt(s, "Spricht über deine Lautsprecher"); H.schein(c, "#ff9c55", .5); }
    return fertig(c, zeig);
  };
  const app = () => {
    const c = H.karte("appk", `<div class="titel"><div><b>App verbinden</b><small>In der App unter Einstellungen → Server eintragen</small></div></div><div class="zugang"><label><small>Adresse</small><code data-noi18n></code></label><label class="fern" hidden><small>Unterwegs</small><code data-noi18n></code></label><label><small>Passwort</small><button class="chip pw">Anzeigen</button></label></div>`, "phone", () => ({}), .74);
    q(c, ".pw").onclick = async (e) => { const b = e.currentTarget; try { const r = await api("api/admin/secret"), k = document.createElement("code"); k.dataset.noi18n = ""; k.textContent = r.apiSecret; b.replaceWith(k); setTimeout(() => k.isConnected && k.replaceWith(b), 60000); } catch (x) { alert(x.message); } };
    function zeig() { q(c, "code").textContent = (D.settings.publicUrl || location.origin.replace(/:\d+$/, "") + ":" + D.settings.port).replace(/\/api\/hassio_ingress.*$/, ""); const f = q(c, ".fern"), r = D.settings.remoteUrl; f.hidden = !r; q(f, "code").textContent = r || ""; H.schein(c, "#3ef2d0", .45); }
    return fertig(c, zeig);
  };
  return () => {
  return [["u:guard:" + bildG(), guard], ["u:leute", leute], ["u:auto", autos], ["u:haus", haus], ["u:heute", heute], ["u:sagen", durchsage], ["u:app", app]].map(([key, bau]) => ({ key, bau }));
};
})();

function renderOverview() {
  keyWarning(); if (!HOME) hintergrund();
  if (!HOME) {
    HOME = HCHome.mount({ aktiv: () => TAB === "overview",
      root: $("#start"), admin: true, get: api, post, art: mitToken, cam: kamBild, unten: () => OVK(), onDevices: () => showTab("map"), onLooks: () => looksZeigen(), onCards: (raum) => (raum ? raumKartenZeigen(raum) : looksZeigen("start")), onScene: (raum, name) => { showTab("automations"); setTimeout(() => window.auNeu?.(raum, name), 350); },
      paths: { home: "api/admin/home", control: "api/admin/control", climate: "api/admin/climate", music: "api/admin/music", wx: "api/admin/wx", view: "api/admin/view" },
      onWeather: () => showTab("weather"), onCalendar: (x) => { showTab("calendar"); KALS?.geh(x); }, onGuard: () => showTab("guard"), onPeople: () => showTab("people"), onLight: () => showTab("lights"), onCameras: (id) => { KAM = id; showTab("cameras"); }, onMusicAll: (box) => { if (box) { muSel = box.id; localStorage.setItem("hc_music_speaker", muSel); } showTab("music"); },
      profile: () => (HOME?.S.mu?.profiles || []).find((p) => p.id === muLib.profile) || null,
      offline: (t) => verbindung(t), ok: () => verbindung(""),
    });
    setInterval(() => { if (!document.hidden && !$('[data-page="overview"]').hidden) ovxLaden(); }, 9000);
  } else { HOME.laden(); HOME.musikLaden(); }
  ovxLaden(true);
}
// Kurzer Hinweis oben, solange der Server nicht antwortet (z. B. während eines Updates)
function verbindung(t) { let b = $("#offline"); if (!t) { b?.remove(); verbindung.n = 0; return; } verbindung.n = (verbindung.n || 0) + 1; if (verbindung.n < 2) return; if (!b) { b = h("div", { id: "offline", class: "g" }); document.body.append(b); } b.textContent = /Home Assistant ist nicht verbunden/.test(t) ? "Home Assistant antwortet gerade nicht – ich versuche es weiter …" : "Keine Verbindung zu Home Control – ich versuche es weiter …"; }
// Hintergrund hinter dem Glas: je Raum wählbar (hintergrund.js), sonst eigenes Foto oder das gezeichnete Zimmer
function hintergrund() { if (HOME?.S.d) { HOME.S.d.backdrop = D.backdrop; HOME.hinten(); } else if (window.HCBg) HCBg.zeig("", D?.backdrop ? mitToken("backdrop?v=" + D.backdrop) : ""); }
function backdropControls() {
  window.tonRegler?.();
  const box = $("#backdropBox"); if (!box) return; box.innerHTML = ""; const inp = h("input", { type: "file", accept: "image/*", hidden: true });
  inp.onchange = async () => { const f = inp.files[0]; if (!f) return; try { const im = await createImageBitmap(f); let k = Math.min(1, 1920 / Math.max(im.width, im.height)), q = .82, u; do { const c = document.createElement("canvas"); c.width = Math.round(im.width * k); c.height = Math.round(im.height * k); c.getContext("2d").drawImage(im, 0, 0, c.width, c.height); u = c.toDataURL("image/jpeg", q); q -= .12; if (q < .4) { q = .8; k *= .75; } } while (u.length > 900_000); const r = await save("api/admin/backdrop", { data: u }); D.backdrop = r.stamp; hintergrund(); backdropControls(); } catch (e) { alert(e.message); } };
  box.append(inp, h("button", { class: "sec small", onclick: () => looksZeigen("zuhause") }, "Auswahl und Stärke"), h("button", { class: "sec small", onclick: () => inp.click() }, D.backdrop ? "Anderes Foto" : "Foto wählen"), D.backdrop ? h("button", { class: "sec small", onclick: async () => { await save("api/admin/backdrop", { data: null }); D.backdrop = 0; hintergrund(); backdropControls(); } }, "Entfernen") : "");
}

// ---------- Kameras und Wetter ----------
let KAM = null, WXP = null;
async function renderCameras() {
  let d = HOME?.S.d; if (!d) try { d = await api("api/admin/home"); } catch (e) { $("#kamseite").textContent = e.message; return; }
  // In Home Assistant vorhandene, hier noch nicht freigegebene Kameras: mit einem Tipp dazu
  await loadEntities(true); const neu = entOf("camera.").filter((e) => !e.inMap && !e.technical).map((e) => ({ id: e.id, name: e.name }));
  const frisch = async () => { const f = await api("api/admin/home"); if (HOME) HOME.S.d = f; return f; };
  const dazu = async (k, raum) => { if (k) await post("api/admin/housemap", { id: k.id, name: k.name, area: raum || null }); await frisch(); (await renderCameras())?.hinzu(); };
  return HCHome.kameras($("#kamseite"), { list: d.devices.filter((x) => x.kind === "camera"), cam: kamBild, admin: true, start: KAM, neu, dazu, raeume: ENT?.areas || [], onDevices: () => showTab("map"), cams: d.cams, anzeige: d.anzeige,
    sichern: async (b) => { await post("api/admin/view", b); return (await frisch()).cams; } });
}
function renderWxPage() {
  const root = $("#wxseite"); if (!WXP) { root.classList.add("hc2"); WXP = wxPage(root, { load: () => api("api/admin/wx"), post: (b) => post("api/admin/wx", b) }); setInterval(() => { if (!document.hidden && !$('[data-page="weather"]').hidden) WXP.show(); }, 60000); }
  WXP.show();
}
let KALS = null;
function renderCalendar() {
  KALS ||= HCKal.seite($("#kalseite"), { get: api, post, admin: true, personen: () => D?.persons || [], neu: () => HOME?.kalNeu() }); KALS.zeig();
}

// ---------- Menü-Blatt: „Räume“ und „Mehr“ ----------
const MEHR = [["looks", "Räume und Bilder", "image"], ["weather", "Wetter", "sun"], ["calendar", "Kalender", "kalender"], ["climate", "Klima", "snow"], ["lights", "Geräte", "bulb"], ["people", "Personen", "users"], ["calls", "Anrufe", "call"], ["cameras", "Kameras", "camera", 1], ["music", "Musik", "music", 1], ["automations", "Automationen", "zap", 1], ["house3d", "3D-Haus", "cube"], ["editor", "Räume bauen", "ruler"], ["tasks", "Aufgaben und Gedächtnis", "check"], ["settings", "Einstellungen", "gear"], ["seiten", "Öffentliche Seiten", "book"], ["log", "Protokoll", "file"]];
// Unter „Mehr“ steht alles, was es sonst nirgends gibt: abgewählte Einträge kommen vorne dazu. Kameras, Musik und Automationen stehen am PC nur hier, wenn sie in der Leiste fehlen
function mehrListe() {
  const L = MEHR.filter(([t, , , doppelt]) => (!HCHaus.aus() || (t !== "house3d" && t !== "editor")) && !(t === "seiten" && !HCSeiten.an()) && !(doppelt && !HCMenue.schmal() && HCMenue.jetzt().includes(t)));
  return [...HCMenue.fehlt().filter(([t]) => !L.some((x) => x[0] === t)), ...L];
}
function menueBlatt(art) {
  const b = $("#mehr"), auf = !b.hidden && b.dataset.art === art; $$("#tabs [data-blatt]").forEach((x) => x.classList.toggle("offen", !auf && x.dataset.blatt === art)); if (auf || !art) { b.hidden = true; return; }
  b.dataset.art = art; b.hidden = false; const I = HCHome.ic, e = HCHome.esc;
  if (art === "mehr") {
    b.innerHTML = `<div class="blatt g" role="dialog" aria-label="Mehr"><div class="licht"></div><div class="bkopf"><img src="logo.svg" alt=""><div><b data-noi18n>${e(D?.appName || "Home Control")}</b><small data-noi18n>${e($("#sub").textContent)}</small></div><button class="auf zu" aria-label="Schließen">${I("x")}</button></div><div class="kacheln">${mehrListe().map(([t, n, i]) => `<button class="${t === TAB ? "on" : ""}" data-tab="${t}">${I(i)}<span>${n}</span></button>`).join("")}<button data-menue>${I("list")}<span>Menü anpassen</span></button>${window.HCApp ? `<button data-app>${I("phone")}<span>Diese App</span></button>` : ""}${HCKonto.kachel()}</div><p class="vonwem" data-noi18n>by Niko.T · <a href="https://github.com/niko-apps" target="_blank" rel="noopener">@niko-apps</a></p></div>`; $("[data-menue]", b).onclick = () => { menueBlatt(); looksZeigen("menue"); }; const raus = $("[data-raus]", b); if (raus) raus.onclick = () => { menueBlatt(); HCKonto.fenster(); }; if (window.HCApp) $("[data-app]", b).onclick = () => { menueBlatt(); HCApp.settings(); };
  } else {
    const d = HOME?.S.d, z = (n) => (n == null ? "" : `<small>${String(n).replace(".", ",")}°</small>`);
    b.innerHTML = `<div class="blatt g" role="dialog" aria-label="Räume"><div class="licht"></div><div class="bkopf"><div><b>Räume</b><small>In welchen Raum möchtest du?</small></div><button class="auf zu" aria-label="Schließen">${I("x")}</button></div><div class="kacheln">${[{ name: "" }, ...(d?.rooms || [])].map((r) => `<button class="${TAB === "overview" && HOME?.raum() === r.name ? "on" : ""}" data-raum="${e(r.name)}">${I(r.name ? HCHome.raumIcon(r.name, r.icon) : "house")}<span>${r.name ? e(r.name) : "Zuhause"}</span>${z(r.temp)}${r.on ? "<em></em>" : ""}</button>`).join("")}<button class="plus" data-looks>${I("plus")}<span>Räume einrichten</span></button></div></div>`; $("[data-looks]", b).onclick = () => { menueBlatt(); looksZeigen(); };
  }
  $$("[data-tab]", b).forEach((x) => (x.onclick = () => { menueBlatt(); if (x.dataset.tab === "raeume") menueBlatt("raeume"); else showTab(x.dataset.tab); })); $$("[data-raum]", b).forEach((x) => (x.onclick = () => { menueBlatt(); showTab("overview"); HOME.geh(x.dataset.raum); }));
  $(".zu", b).onclick = () => menueBlatt(); b.onclick = (ev) => ev.target === b && menueBlatt();
}
addEventListener("keydown", (e) => { if (e.key === "Escape" && !$("#mehr").hidden) menueBlatt(); });
