// Home Control – © 2026 Niko.T (github.com/niko-apps) · MIT-Lizenz
// Home Control – Musik pro Person: Wer hört? (Familie), Playlists zuordnen, Farbe, Verknüpfung mit der Person aus Home Assistant.
// Ersetzt drawProfiles() und profileEditor() aus music.js.
"use strict";
const MU_COLORS = ["#3ef2d0", "#ff9f2e", "#ff5c8a", "#7c9cff", "#b57cff", "#ffd84a", "#4cd964", "#ff6b4a"];

// eslint-disable-next-line no-global-assign
drawProfiles = function () {
  const box = $("#muProfiles"); if (!box) return; box.innerHTML = "";
  const ps = MU?.profiles || [];
  const pick = (id) => { muLib.profile = id; localStorage.setItem("hc_mu_profile", id); drawProfiles(); drawLibrary(); if (typeof drawMusic === "function") drawMusic(); };
  // Glas-Kacheln: rundes Foto der Person (aus Home Assistant) auf Schwarz, gewählte Person türkis mit Haken
  const pulse = localStorage.getItem("hc_who_pulse") !== "0";   // Schimmer pulsiert (Standard an, abschaltbar)
  const cards = h("div", { class: "whogrid" + (pulse ? " pulse" : "") });
  const people = (typeof D !== "undefined" && D?.persons) || [];
  const personOf = (p) => people.find((x) => x.id === p.personId) || people.find((x) => (x.name || "").split(" ")[0].toLowerCase() === p.name.split(" ")[0].toLowerCase());
  const card = (p) => {
    const sel = muLib.profile === (p?.id || "");
    const person = p ? personOf(p) : null;
    const emoji = () => h("span", { class: "whoemoji" }, p ? p.icon : "🏠");
    const src = person && avatarSrc(person) && p.personId ? avatarSrc(person)
      : p?.photo ? "api/admin/music/photo?id=" + p.id + "&v=" + p.photo + "&token=" + encodeURIComponent(token) : avatarSrc(person);
    const pic = src ? h("img", { src, alt: "" }) : null;
    if (pic) pic.onerror = () => pic.replaceWith(emoji());
    const status = !p ? "ganze Bibliothek" : person ? (person.home ? "zu Hause" : "unterwegs") + (p.playlists.length ? " · " + p.playlists.length + " ♪" : "") : (p.playlists.length ? p.playlists.length + " Playlists" : "noch keine Playlists");
    return h("button", { class: "whocard" + (sel ? " sel" : "") + (person && !person.home ? " away" : ""), style: p?.color ? `--pc:${p.color}` : "", onclick: () => pick(p?.id || "") },
      h("span", { class: "whoface" }, pic || emoji(), h("span", { class: "whocheck" }, "✓")), h("b", {}, p ? p.name : "Alle"), h("small", {}, status));
  };
  cards.append(card(null), ...ps.map(card));
  const add = h("button", { class: "whocard add", title: "Neue Person, z. B. ein Kind mit eigenem Spotify" }, h("span", { class: "whoface" }, h("span", { class: "whoemoji" }, "＋")), h("b", {}, "Person"), h("small", {}, "hinzufügen"));
  add.onclick = () => profileEditor(null);
  cards.append(add);
  const cur = curProfile();
  // Schnellstart: aus den Personen in Home Assistant Profile machen
  const haPeople = (typeof D !== "undefined" && D?.persons || []).filter((x) => !ps.some((p) => p.personId === x.id));
  const quick = !ps.length && haPeople.length ? h("div", { class: "muquick" },
    h("p", {}, "Tipp: Lege für jede Person ein Musik-Profil an – dann hat jeder seine eigenen Playlists, und in Szenen wählst du „von wem“."),
    h("button", { onclick: async () => {
      let r; for (const [i, x] of haPeople.entries()) r = await post("api/admin/music", { action: "profile", profile: { name: x.name, icon: "🎧", personId: x.id, color: MU_COLORS[i % MU_COLORS.length], playlists: [] } });
      MU.profiles = r.profiles; drawProfiles();
    } }, `👨‍👩‍👧‍👦 ${haPeople.length} Personen aus Home Assistant übernehmen`)) : "";
  const pulseBtn = h("button", { class: "sec small" + (pulse ? " on" : ""), title: "Grünen Schimmer um die Karten pulsieren lassen" }, pulse ? "✨ Pulsieren an" : "✨ Pulsieren aus");
  pulseBtn.onclick = () => { localStorage.setItem("hc_who_pulse", pulse ? "0" : "1"); drawProfiles(); };
  box.append(h("div", { class: "rhead" }, h("h2", { class: "grow" }, "👥 Wer hört?"), pulseBtn,
      cur ? h("button", { class: "sec small", onclick: () => profileEditor(cur) }, "✏️ " + cur.name + " bearbeiten") : ""),
    h("div", { class: "whowrap" }, cards), quick,
    h("p", { class: "muted small" }, cur ? `Unter „Meine Musik“ stehen jetzt die Playlists von ${cur.name} oben. Mit ☆ fügst du weitere hinzu – oder unter ✏️ alle auf einmal ankreuzen.`
      : "Tippe eine Person an: Dann stehen ihre Playlists oben. Jede Person kann ihr eigenes Spotify-Konto haben (in Music Assistant angemeldet)."));
};

// eslint-disable-next-line no-global-assign
profileEditor = function (orig) {
  const P = orig ? JSON.parse(JSON.stringify(orig)) : { name: "", icon: "🎧", playlists: [], color: MU_COLORS[(MU?.profiles || []).length % MU_COLORS.length] };
  let dlg = $("#mpDlg"); if (!dlg) { dlg = h("dialog", { id: "mpDlg", class: "audialog wide" }); document.body.append(dlg); }
  dlg.innerHTML = "";
  const name = h("input", { value: P.name, placeholder: "z. B. Mama, Papa, Kind …", class: "grow" });
  const person = h("select", {}, h("option", { value: "" }, "– keine –"), ...((typeof D !== "undefined" && D?.persons) || []).map((x) => h("option", { value: x.id, selected: P.personId === x.id }, x.name)));
  person.onchange = () => { P.personId = person.value || null; if (!name.value.trim() && person.value) name.value = person.selectedOptions[0].textContent; };
  const colors = h("div", { class: "mucolors" }, ...MU_COLORS.map((c) => {
    const b = h("button", { type: "button", class: "mucol" + (P.color === c ? " sel" : ""), style: `--c:${c}` });
    b.onclick = () => { P.color = c; colors.querySelectorAll(".sel").forEach((x) => x.classList.remove("sel")); b.classList.add("sel"); }; return b;
  }));
  // Playlists zuordnen: alle Playlists als Bilder, antippen = gehört dieser Person
  const chosen = new Map(P.playlists.map((x) => [x.uri, x]));
  const cnt = h("b", {}, String(chosen.size));
  const q = h("input", { type: "search", placeholder: "Playlist suchen …", class: "grow" });
  const grid = h("div", { class: "mugrid mupick" }, h("p", { class: "muted" }, "Lädt …"));
  let all = [];
  const fill = () => {
    grid.innerHTML = "";
    const f = q.value.trim().toLowerCase();
    const list = [...all].filter((x) => !f || x.name.toLowerCase().includes(f)).sort((a, b) => chosen.has(b.uri) - chosen.has(a.uri));
    for (const it of list) {
      const on = chosen.has(it.uri);
      const t = h("button", { type: "button", class: "mutile" + (on ? " chosen" : "") },
        it.image ? h("img", { src: it.image, alt: "", loading: "lazy" }) : h("div", { class: "noart" }, "🎵"), h("span", {}, it.name), h("i", { class: "mucheck" }, on ? "✓" : ""));
      t.onclick = () => { on ? chosen.delete(it.uri) : chosen.set(it.uri, { uri: it.uri, name: it.name, image: it.image, type: it.type }); cnt.textContent = chosen.size; fill(); };
      grid.append(t);
    }
    if (!list.length) grid.append(h("p", { class: "muted" }, MU?.musicAssistant ? "Keine Playlists gefunden." : "Dafür braucht es Music Assistant."));
  };
  q.oninput = fill;
  if (MU?.musicAssistant) post("api/admin/music", { action: "library", type: "playlist", limit: 200 }).then((r) => { all = r.items; for (const x of chosen.values()) if (!all.some((a) => a.uri === x.uri)) all.push(x); fill(); }).catch((e) => { grid.textContent = "Konnte nicht laden: " + e.message; });
  else fill();
  // Foto: mit der Kamera aufnehmen oder ein Bild wählen → quadratisch zuschneiden, verkleinern, nach dem Speichern hochladen
  let newPhoto;   // undefined = unverändert, null = entfernen, sonst JPEG als data-URL
  const face = h("span", { class: "whoface big" });
  const showFace = () => {
    face.innerHTML = "";
    const linked = avatarSrc(((typeof D !== "undefined" && D?.persons) || []).find((x) => x.id === P.personId));
    const src = newPhoto || (newPhoto === undefined ? (P.personId && linked ? linked : P.photo ? "api/admin/music/photo?id=" + P.id + "&v=" + P.photo + "&token=" + encodeURIComponent(token) : linked) : "");
    face.append(src ? h("img", { src, alt: "" }) : h("span", { class: "whoemoji" }, P.icon || "🎧"));
  };
  const toJpeg = (file) => new Promise((ok, bad) => {
    const img = new Image(); const u = URL.createObjectURL(file);
    img.onload = () => {
      const s = Math.min(img.naturalWidth, img.naturalHeight), c = document.createElement("canvas"); c.width = c.height = 512;
      c.getContext("2d").drawImage(img, (img.naturalWidth - s) / 2, (img.naturalHeight - s) / 2, s, s, 0, 0, 512, 512);
      URL.revokeObjectURL(u); ok(c.toDataURL("image/jpeg", 0.85));
    };
    img.onerror = () => { URL.revokeObjectURL(u); bad(new Error("Dieses Bild kann ich nicht öffnen.")); }; img.src = u;
  });
  const picker = (capture) => {
    const inp = h("input", { type: "file", accept: "image/*", hidden: true }); if (capture) inp.setAttribute("capture", "user");
    inp.onchange = async () => { if (!inp.files[0]) return; try { newPhoto = await toJpeg(inp.files[0]); showFace(); } catch (e) { alert(e.message); } };
    return inp;
  };
  const cam = picker(true), file = picker(false);
  const photoBox = h("div", { class: "mpphoto" }, face, h("div", { class: "mpphotob" },
    h("button", { type: "button", onclick: () => cam.click() }, "📷 Foto machen"),
    h("button", { type: "button", class: "sec", onclick: () => file.click() }, "🖼️ Bild wählen"),
    h("button", { type: "button", class: "sec small", onclick: () => { newPhoto = null; showFace(); } }, "Foto entfernen"),
    h("small", { class: "muted" }, "Am Handy oder Tablet öffnet sich die Kamera. Das Bild wird rund ausgeschnitten, der Rand dunkel."), cam, file));
  showFace();
  const ok = h("button", {}, "💾 Speichern");
  ok.onclick = async () => {
    P.name = name.value.trim(); if (!P.name) return alert("Bitte einen Namen eingeben.");
    P.playlists = [...chosen.values()];
    try {
      const r = await post("api/admin/music", { action: "profile", profile: P });
      if (newPhoto !== undefined && P.personId) { await post("api/admin/person/photo", { id: P.personId, data: newPhoto }); if (typeof reload === "function") reload(); }
      else if (newPhoto !== undefined) r.profiles = (await post("api/admin/music", { action: "photo", id: r.profile.id, data: newPhoto })).profiles;
      MU.profiles = r.profiles; muLib.profile = r.profile.id; localStorage.setItem("hc_mu_profile", muLib.profile); dlg.close(); drawProfiles(); drawLibrary(); drawScenes();
    } catch (e) { alert(e.message); }
  };
  const del = orig ? h("button", { class: "sec danger", onclick: async () => {
    if (!confirm(`„${orig.name}“ entfernen? (Die Musik selbst bleibt.)`)) return;
    const r = await post("api/admin/music", { action: "profileDelete", id: orig.id }); MU.profiles = r.profiles; muLib.profile = ""; dlg.close(); drawProfiles(); drawLibrary();
  } }, "🗑 Entfernen") : "";
  dlg.append(h("div", { class: "rhead" }, h("h2", { class: "grow" }, orig ? "✏️ " + orig.name : "👤 Neue Person"), h("button", { class: "sec small", onclick: () => dlg.close() }, "✕")),
    h("div", { class: "aulabel" }, "Foto"), photoBox,
    h("div", { class: "mpgrid" },
      h("div", {}, h("div", { class: "aulabel" }, "Name"), h("div", { class: "row" }, name)),
      h("div", {}, h("div", { class: "aulabel" }, "Person in Home Assistant (wenn vorhanden)"), person)),
    h("div", { class: "aulabel" }, "Farbe"), colors,
    h("div", { class: "aulabel" }, "Symbol antippen"), iconGrid(P.icon, (ic) => { P.icon = ic; }),
    h("div", { class: "aulabel" }, "Welche Playlists gehören dazu? (", cnt, " gewählt)"), h("div", { class: "row" }, q), grid,
    h("p", { class: "muted small" }, "Eigenes Spotify-Konto: In Music Assistant für diese Person „Spotify“ noch einmal hinzufügen und dort selbst anmelden. Ihre Playlists erscheinen dann hier zum Ankreuzen."),
    h("div", { class: "aufoot end" }, del, h("span", { class: "grow" }), h("button", { class: "sec", onclick: () => dlg.close() }, "Abbrechen"), ok));
  if (!dlg.open) dlg.showModal(); if (!orig) name.focus();
};
