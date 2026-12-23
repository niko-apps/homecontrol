// Home Control – © 2026 Niko.T (github.com/niko-apps) · MIT-Lizenz
// Karte „Musik-Konten“: für jede Person ein Konto in Music Assistant – mit Rolle, erlaubten Boxen,
// eigenem Spotify und der einfachen Frage, wer es mitbenutzen darf.
let MACC = null, accOpen = null, accWait = null;

async function drawAccounts() {
  const box = $("#muAccounts"); if (!box) return;
  if (!MACC) { box.innerHTML = ""; box.classList.add("acccard"); box.append(ovHead("people", "Musik-Konten"), h("p", { class: "ovw-sub" }, "lädt …")); }
  try { MACC = await post("api/admin/music", { action: "accView" }); }
  catch (e) { box.innerHTML = ""; box.append(ovHead("people", "Musik-Konten"), h("p", { class: "ovw-sub" }, e.message)); return; }
  paintAccounts();
}

function paintAccounts() {
  const box = $("#muAccounts"); if (!box || !MACC) return;
  box.innerHTML = ""; box.classList.add("acccard");
  const head = ovHead("people", "Musik-Konten");
  head.append(h("button", { "data-help": "music_accounts" }));   // ⓘ: Anleitung Konten + Spotify (Soloist)
  box.append(head);
  const note = accNoteBox(); if (note) box.append(note);
  if (!MACC.tokenSet) { box.append(h("p", { class: "ovw-sub" }, "Dafür braucht Home Control einmal den Schlüssel aus Music Assistant (Karte „Klang“ → Qualität).")); return; }
  const n = MACC.people.filter((p) => p.user).length;
  box.append(h("div", { class: "ovw-big" }, h("b", {}, String(n)), h("span", {}, "von " + MACC.people.length + " mit eigenem Konto")));
  // Personen als Glas-Kacheln (wie „Wer hört?“) – antippen öffnet die Einstellungen darunter
  const grid = h("div", { class: "whogrid accgrid" + (localStorage.hc_who_pulse === "0" ? "" : " pulse") });
  for (const p of MACC.people) grid.append(accCard(p));
  box.append(h("div", { class: "whowrap" }, grid));
  const p = MACC.people.find((x) => x.id === accOpen);
  if (p) box.append(accEditor(p));
  // Spotify-Konten ohne Besitzer (z. B. früher direkt in Music Assistant angelegt)
  const loose = MACC.spotify.filter((s) => !s.owner);
  for (const s of loose) box.append(h("div", { class: "accpanel accsp" },
    h("div", { class: "accsp-h" }, h("span", { class: "accsp-dot" }), h("b", {}, s.name), h("span", { class: "accsp-st" }, "noch ohne Besitzer")),
    h("p", { class: "ovw-sub" }, "Wem gehört dieses Spotify-Konto?"), accOwnerPick(s)));
  if (MACC.others.length) box.append(h("p", { class: "ovw-sub" }, "Weitere Konten in Music Assistant: " + MACC.others.map((u) => u.name + " (" + accRoleName(u.role) + ")").join(", ")));
  box.append(accTokenBox());
  if (typeof decorateHelp === "function") decorateHelp(box);
}

const accRoleName = (r) => ({ user: "Benutzer", admin: "Admin", guest: "Gast" })[r] || r;
const ACC_ROLES = [["user", "🎧", "Benutzer", "Eigenes Spotify voll nutzen: hören, suchen, Playlists anlegen, abspielen, was man will"], ["guest", "👂", "Gast", "Für Besuch: nur zuhören und sehen, was läuft"], ["admin", "🛡️", "Admin", "Wie Benutzer – und zusätzlich die Einstellungen von Music Assistant ändern"]];

function accCard(p) {
  const u = p.user;
  const face = h("span", { class: "whoface" }, p.avatar ? h("img", { src: p.avatar + "&token=" + encodeURIComponent(token), alt: "" }) : h("span", { class: "whoemoji" }, (p.name || "?")[0]), h("span", { class: "whocheck" }, "✓"));
  const sp = MACC.spotify.some((s) => u && s.owner === u.id);
  const status = !u ? "noch kein Konto" : accRoleName(u.role) + (sp ? " · Spotify ✓" : "");
  return h("button", { class: "whocard" + (accOpen === p.id ? " sel" : "") + (u ? "" : " away"), onclick: () => { accOpen = accOpen === p.id ? null : p.id; paintAccounts(); } },
    face, h("b", {}, p.name), h("small", {}, status));
}

function accEditor(p) {
  const u = p.user;
  let role = u?.role || "user";
  let all = !u || !u.players.length;
  const sel = new Set(u?.players || []);
  const ed = h("div", { class: "accpanel" });
  ed.append(h("div", { class: "acctitle" }, h("b", {}, p.name), h("span", {}, u ? "Konto in Music Assistant" : "Noch kein Konto – so wird es angelegt:")));
  // Rolle als Glas-Kacheln (wie Home Guard)
  const roles = h("div", { class: "ovw-modes accmodes" });
  const hint = h("p", { class: "ovw-sub" });
  const paintRoles = () => { roles.querySelectorAll("button").forEach((b) => b.classList.toggle("on", b.dataset.r === role)); hint.textContent = ACC_ROLES.find((r) => r[0] === role)[3]; };
  for (const [r, i, l] of ACC_ROLES) roles.append(h("button", { class: "ovw-mode", "data-r": r, onclick: () => { role = r; paintRoles(); } }, h("i", {}, i), h("span", {}, l)));
  // Boxen: alle oder Auswahl (Zimmer-Chips wie in der Musik-Karte)
  const chips = h("div", { class: "ovw-chips accchips" });
  const allBtn = h("div", { class: "ovw-modes accmodes" },
    h("button", { class: "ovw-mode", "data-a": "1", onclick: () => { all = true; paintBoxes(); } }, h("i", {}, "🏠"), h("span", {}, "Alle Boxen")),
    h("button", { class: "ovw-mode", "data-a": "0", onclick: () => { all = false; paintBoxes(); } }, h("i", {}, "🔈"), h("span", {}, "Nur ausgewählte")));
  const paintBoxes = () => {
    allBtn.querySelectorAll("button").forEach((b) => b.classList.toggle("on", (b.dataset.a === "1") === all));
    chips.hidden = all;
    chips.querySelectorAll("button").forEach((b) => b.classList.toggle("on", sel.has(b.dataset.id)));
  };
  for (const pl of MACC.players) chips.append(h("button", { class: "ovw-chip room", "data-id": pl.id, title: pl.via, onclick: () => { sel.has(pl.id) ? sel.delete(pl.id) : sel.add(pl.id); paintBoxes(); } },
    pl.name, pl.via && pl.via !== "Sonos" ? h("small", {}, " · " + pl.via) : ""));
  const msg = h("p", { class: "ovw-sub accmsg" });
  const save = h("button", { class: "accgo" }, u ? "Speichern" : "＋ Konto anlegen");
  save.onclick = async () => {
    if (!all && !sel.size) { msg.textContent = "Bitte mindestens eine Box auswählen – oder „Alle Boxen“."; return; }
    save.disabled = true; msg.textContent = u ? "Speichert …" : "Legt an …";
    try {
      const players = all ? [] : [...sel];
      MACC = await post("api/admin/music", u ? { action: "accUpdate", userId: u.id, personId: p.id, role, players } : { action: "accCreate", personId: p.id, role, players });
      paintAccounts(); flash();
    } catch (e) { msg.textContent = e.message; save.disabled = false; }
  };
  ed.append(h("div", { class: "ovw-t acclbl" }, "Rolle"), roles, hint, h("div", { class: "ovw-t acclbl" }, "Erlaubte Boxen"), allBtn, chips, h("div", { class: "accrow" }, save, msg));
  paintRoles(); paintBoxes();
  if (!u) return ed;
  // Spotify
  ed.append(h("div", { class: "ovw-t acclbl" }, "Spotify"));
  const own = MACC.spotify.filter((s) => s.owner === u.id);
  for (const s of own) ed.append(h("div", { class: "accsp" }, h("div", { class: "accsp-h" }, h("span", { class: "accsp-dot" }), h("b", {}, s.name), h("span", { class: "accsp-st" }, "verbunden")), accShare(s)));
  if (accWait && accWait.userId === u.id) ed.append(accWaiting());
  else if (own.length) ed.append(h("button", { class: "acclink", onclick: () => accSpotify(u) }, "＋ Weiteres Spotify-Konto verbinden (nur wenn die Person ein zweites hat)"));
  else ed.append(h("button", { class: "accspotify", onclick: () => accSpotify(u) }, h("span", { class: "accsp-dot" }), "Spotify verbinden"));
  // Löschen
  const del = h("button", { class: "acclink" }, "Konto löschen");
  del.onclick = async () => {
    if (!confirm(`Konto von ${p.name} in Music Assistant löschen? Playlists bei Spotify bleiben erhalten.`)) return;
    try { MACC = await post("api/admin/music", { action: "accRemove", userId: u.id, personId: p.id }); accOpen = null; paintAccounts(); } catch (e) { accNote(e.message); }
  };
  ed.append(h("div", { class: "accfoot" }, del));
  return ed;
}

// Wer darf dieses Spotify-Konto mitbenutzen?
function accShare(s) {
  const wrap = h("div", { class: "accshare" });
  const owner = MACC.people.find((p) => p.user && p.user.id === s.owner);
  const mode = s.sharing === "everyone" ? "members" : s.sharing;
  const seg = h("div", { class: "ovw-modes accmodes" });
  const pick = h("div", { class: "ovw-chips accchips" });
  const chosen = new Set(s.shared);
  const others = MACC.people.filter((p) => p.user && p.user.id !== s.owner);
  const send = async (m) => {
    try { MACC = await post("api/admin/music", { action: "accShare", instanceId: s.id, owner: s.owner, sharing: m, users: [...chosen] }); paintAccounts(); flash(); }
    catch (e) { accNote(e.message); }
  };
  const opts = [["private", "🔒", owner ? "Nur für " + owner.name : "Nur Besitzer"], ["selected", "👥", "Ausgewählte Personen"], ["members", "🏠", "Ganze Familie"]];
  if (!s.owner) opts.shift();
  for (const [m, i, l] of opts) seg.append(h("button", { class: "ovw-mode" + (m === mode ? " on" : ""), "data-m": m, onclick: () => {
    if (m === "selected") { pick.hidden = false; seg.querySelectorAll("button").forEach((b) => b.classList.toggle("on", b.dataset.m === m)); return; }
    send(m);
  } }, h("i", {}, i), h("span", {}, l)));
  pick.hidden = mode !== "selected";
  for (const p of others) pick.append(h("button", { class: "ovw-chip room" + (chosen.has(p.user.id) ? " on" : ""), onclick: (ev) => {
    chosen.has(p.user.id) ? chosen.delete(p.user.id) : chosen.add(p.user.id); ev.currentTarget.classList.toggle("on");
  } }, p.name));
  if (!others.length) pick.append(h("span", { class: "ovw-sub" }, "Erst für weitere Personen ein Konto anlegen."));
  else pick.append(h("button", { class: "accgo small", onclick: () => send("selected") }, "Übernehmen"));
  wrap.append(seg, pick);
  return wrap;
}

// Besitzer für ein Spotify-Konto ohne Besitzer festlegen
function accOwnerPick(s) {
  const row = h("div", { class: "ovw-chips accchips" });
  const set = async (owner) => { try { MACC = await post("api/admin/music", owner ? { action: "accShare", instanceId: s.id, owner, sharing: "private", users: [] } : { action: "accShare", instanceId: s.id, owner: null, sharing: "members", users: [] }); paintAccounts(); flash(); } catch (e) { accNote(e.message); } };
  for (const p of MACC.people.filter((x) => x.user)) row.append(h("button", { class: "ovw-chip room", onclick: () => set(p.user.id) }, p.name));
  row.append(h("button", { class: "ovw-chip room", onclick: () => set(null) }, "🏠 Ganze Familie"));
  return row;
}

// Spotify verbinden: Anmeldung bei Spotify öffnen und warten, bis das Konto da ist
async function accSpotify(u) {
  const win = window.open("", "_blank");   // gleich öffnen, sonst blockt der Browser das Fenster
  try {
    const r = await post("api/admin/music", { action: "accSpotify", userId: u.id });
    if (win) win.location.href = r.url; else location.assign(r.url);
    accWait = { userId: u.id, flowId: r.flowId, url: r.url, since: Date.now() };
    paintAccounts(); accPoll();
  } catch (e) { win?.close(); accNote(e.message); }
}
function accWaiting() {
  const st = accWait.step;
  const cancel = h("button", { class: "acclink", onclick: async () => { const f = accWait; accWait = null; paintAccounts(); await post("api/admin/music", { action: "accSpotifyCancel", flowId: f.flowId }).catch(() => {}); } }, "Abbrechen");
  // Music Assistant stellt nach der Anmeldung noch Fragen → hier beantworten
  if (st && st.type === "form") return accForm(st, cancel);
  // Koppeln: Music Assistant wartet, bis die Person in IHRER Spotify-App das Gerät „Music Assistant Pairing“ wählt
  if (st && /pairing/.test(st.id || "")) {
    const who = MACC.people.find((p) => p.user && p.user.id === accWait.userId)?.name || "";
    return h("div", { class: "accsp accwait accpair" }, h("span", { class: "accspin" }),
      h("div", { class: "grow" },
        h("b", {}, h("span", {}, "Jetzt koppeln"), who ? " · " + who : ""),
        h("ol", {},
          h("li", {}, "Auf dem Handy dieser Person die Spotify-App öffnen – mit ihrem eigenen Konto, im WLAN zu Hause."),
          h("li", {}, "Etwas abspielen, dann unten auf das Geräte-Symbol 🔈 tippen."),
          h("li", {}, "„Music Assistant Pairing“ auswählen."),
          h("li", {}, "Fertig – hier geht es dann von selbst weiter.")),
        st.progress ? h("p", { class: "ovw-sub" }, st.progress) : null),
      cancel);
  }
  const text = !st || st.type === "external" ? "Warte auf die Anmeldung bei Spotify … Danach geht es hier von selbst weiter."
    : st.progress || "Music Assistant richtet Spotify ein …";
  const url = st?.type === "external" && st.url ? st.url : accWait.url;
  return h("div", { class: "accsp accwait" }, h("span", { class: "accspin" }), h("span", { class: "grow" }, text),
    st && st.type !== "external" ? null : h("a", { href: url, target: "_blank", rel: "noopener", class: "acclink" }, "Seite erneut öffnen"), cancel);
}
const ACC_STEP = { playback_backend: "Wiedergabe", soloist_terms: "Nutzungsbedingungen", soloist_api_key: "Soloist-Schlüssel",
  playback_auth: "Wiedergabe anmelden", developer_optin: "Fast fertig", developer: "Entwickler-Zugang", playback_browser: "Wiedergabe anmelden" };
function accForm(st, cancel) {
  const vals = {};
  const box = h("div", { class: "accsp accform" },
    h("div", { class: "accsp-h" }, h("span", { class: "accsp-dot" }), h("b", {}, ACC_STEP[st.id] || st.title || "Spotify einrichten"), h("span", { class: "accsp-st" }, "Frage von Music Assistant")));
  if (st.description) box.append(h("p", { class: "ovw-sub" }, st.description.replace(/[*_`#>]/g, "")));
  box.append(h("p", { class: "ovw-sub" }, "Unsicher? Oben bei „Musik-Konten“ das ⓘ antippen – dort steht jeder Schritt."));
  for (const e of st.entries) {
    if (e.type === "label" || e.type === "alert" || e.type === "divider") { if (e.label) box.append(h("p", { class: "ovw-sub" }, e.label)); continue; }
    box.append(h("div", { class: "ovw-t acclbl" }, e.label));
    if (e.description) box.append(h("p", { class: "ovw-sub" }, e.description.replace(/[*_`#>]/g, "")));
    vals[e.key] = e.value;
    const tiles = (opts) => {
      const row = h("div", { class: "ovw-modes accmodes" });
      const paint = () => row.querySelectorAll("button").forEach((b, k) => b.classList.toggle("on", opts[k].value === vals[e.key]));
      opts.forEach((o) => row.append(h("button", { class: "ovw-mode", onclick: () => { vals[e.key] = o.value; paint(); } }, h("span", {}, o.title))));
      paint(); return row;
    };
    if (e.options && e.options.length) box.append(tiles(e.options));
    else if (e.type === "boolean") { if (vals[e.key] == null) vals[e.key] = false; box.append(tiles([{ value: true, title: "Ja" }, { value: false, title: "Nein" }])); }
    else {
      const inp = h("input", { type: e.type === "secure_string" ? "password" : "text", value: e.value ?? "", autocomplete: "off" });
      inp.oninput = () => { vals[e.key] = inp.value; }; box.append(inp);
    }
    if (st.errors && st.errors[e.key]) box.append(h("p", { class: "ovw-sub accerr" }, String(st.errors[e.key])));
  }
  const go = h("button", { class: "accgo" }, st.last ? "Fertig" : "Weiter");
  go.onclick = async () => {
    const f = accWait; if (!f) return; go.disabled = true;
    f.step = { type: "progress", id: "sending", entries: [], progress: "Wird an Music Assistant geschickt …" }; paintAccounts();
    try { accStep(f, await post("api/admin/music", { action: "accSpotifySubmit", flowId: f.flowId, values: vals })); }
    catch (e) { if (accWait === f) { accWait = null; accNote(e.message); } }
  };
  box.append(h("div", { class: "accrow" }, go, cancel));
  return box;
}
// Meldung oben in der Karte statt eines Fensters (ein Fenster blockiert in Home Assistant die ganze Seite)
let accMsg = null;
function accNote(text, ok) { accMsg = { text: String(text || ""), ok: !!ok, at: Date.now() }; paintAccounts(); }
function accNoteBox() {
  if (!accMsg || Date.now() - accMsg.at > 120_000) return null;
  return h("div", { class: "accsp accnote" + (accMsg.ok ? "" : " bad") }, h("span", { class: "grow" }, accMsg.text),
    h("button", { class: "acclink", onclick: () => { accMsg = null; paintAccounts(); } }, "OK"));
}
// Antwort von Music Assistant auswerten: fertig, nächste Frage oder weiter warten
function accStep(f, r) {
  if (accWait !== f) return;
  if (r.done) { accWait = null; MACC = r.view; accNote("✓ Spotify ist verbunden und gehört nur dieser Person.", true); flash(); return; }
  const before = JSON.stringify(f.step || null);
  f.step = r.step || null;
  if (JSON.stringify(f.step) !== before) paintAccounts();
  if (!f.step || f.step.type !== "form") setTimeout(accPoll, 2000);
}
async function accPoll() {
  const f = accWait; if (!f) return;
  if (Date.now() - f.since > 15 * 60_000) { accWait = null; accNote("Die Spotify-Anmeldung hat zu lange gedauert. Bitte neu starten."); return; }
  try { accStep(f, await post("api/admin/music", { action: "accSpotifyCheck", flowId: f.flowId })); }
  catch (e) {
    if (accWait !== f) return;
    // Netz kurz weg / Server neu gestartet: weiter nachfragen statt abbrechen
    if (!/abgelaufen|abgebrochen|Premium|verbunden|ersetzt|gedauert/.test(e.message) && (f.errs = (f.errs || 0) + 1) < 5) { setTimeout(accPoll, 4000); return; }
    accWait = null; accNote(e.message);
  }
}

// Schlüssel für eine andere App (wird nur einmal angezeigt)
function accTokenBox() {
  const out = h("div", { class: "acctok" });
  const btn = h("button", { class: "acclink" }, "🔑 Schlüssel für eine andere App erzeugen");
  btn.onclick = async () => {
    const name = prompt("Wofür ist der Schlüssel? (z. B. „Handy-App“)", "Andere App"); if (!name) return;
    try {
      const r = await post("api/admin/music", { action: "accToken", name });
      const inp = h("input", { readonly: true, value: r.token, class: "grow" });
      const copy = h("button", { class: "accgo small" }, "Kopieren");
      copy.onclick = async () => { try { await navigator.clipboard.writeText(r.token); } catch { inp.select(); document.execCommand("copy"); } copy.textContent = "✓ Kopiert"; };
      out.innerHTML = ""; out.append(h("p", { class: "ovw-sub" }, "Nur jetzt sichtbar – gleich kopieren. Gilt 1 Jahr."), h("div", { class: "accrow" }, inp, copy));
    } catch (e) { accNote(e.message); }
  };
  out.append(h("p", { class: "ovw-sub" }, "Home Control braucht nur deinen einen Schlüssel. Weitere brauchst du nur für andere Apps."), btn);
  return out;
}
