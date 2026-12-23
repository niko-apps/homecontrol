// Home Control – © 2026 Niko.T (github.com/niko-apps) · MIT-Lizenz
// Kalender, Teil 4: Navigation zum Ort (Karten-App auswählen), Teilen mit anderen Apps, Drucken, Fotos,
// und die weiteren Felder eines Termins (Wegezeit, wer ist dabei, Kategorie, Link, beschäftigt).
// In der iPhone-App erledigt die App selbst Teilen, Drucken und das Öffnen (window.HCApp), im Browser gibt es einen Ersatz.
"use strict";
window.HCKalY = (c, X) => {
  const { st, o, esc, el, ic, blatt, schliess, $, $$, HK } = c, { iso, heute, plus, montag, lies, kurzTag, langTag, richte, farbe, merk, pad, WD, kw } = HK, { T, q, bl, sag, chips, schalter, kurz, personen, stand, antwort } = X;
  const APP = () => window.HCApp || {}, enc = encodeURIComponent;
  const kopiere = async (t) => { try { await navigator.clipboard.writeText(t); return true; } catch { const a = el(`<textarea style="position:fixed;opacity:0"></textarea>`); a.value = t; document.body.append(a); a.select(); let ok = false; try { ok = document.execCommand("copy"); } catch { /* geht hier nicht */ } a.remove(); return ok; } };
  const istLink = (s) => /^https?:\/\/\S+$/i.test(String(s || "").trim());

  // ---------- Zum Ort navigieren ----------
  // app = Adresse zum Öffnen der App (p = Koordinaten oder null) · web = Ersatz im Browser · braucht = geht nur mit Koordinaten
  const liste2 = (l) => { const s = document.documentElement.lang || "de"; try { return new Intl.ListFormat(s, { type: "conjunction" }).format(l); } catch { return l.join(", "); } };
  const NAV = [
    ["apple", "Apple Karten", { app: (a) => `https://maps.apple.com/?daddr=${enc(a)}&dirflg=d`, web: (a) => `https://maps.apple.com/?daddr=${enc(a)}&dirflg=d` }],
    ["google", "Google Maps", { app: (a) => `comgooglemaps://?daddr=${enc(a)}&directionsmode=driving`, web: (a) => `https://www.google.com/maps/dir/?api=1&destination=${enc(a)}&travelmode=driving` }],
    ["waze", "Waze", { app: (a, p) => (p ? `waze://?ll=${p}&navigate=yes` : `waze://?q=${enc(a)}&navigate=yes`), web: (a) => `https://waze.com/ul?q=${enc(a)}&navigate=yes` }],
    ["tomtomgo", "TomTom GO", { braucht: 1, app: (a, p) => `tomtomgo://x-callback-url/navigate?destination=${p}` }],
    ["osmand", "OsmAnd", { braucht: 1, app: (a, p) => `osmandmaps://navigate?lat=${p.split(",")[0]}&lon=${p.split(",")[1]}&title=${enc(a)}` }],
    ["mapsme", "MAPS.ME", { braucht: 1, app: (a, p) => `mapsme://map?v=1&ll=${p}&n=${enc(a)}` }],
    ["organic", "Organic Maps", { braucht: 1, extra: 1, app: (a, p) => `om://map?v=1&ll=${p}&n=${enc(a)}` }],
    ["here", "HERE WeGo", { braucht: 1, extra: 1, app: (a, p) => `https://share.here.com/r/mylocation/${p},${enc(a)}?m=d` }],
    ["sygic", "Sygic", { braucht: 1, extra: 1, app: (a, p) => `com.sygic.aura://coordinate|${p.split(",")[1]}|${p.split(",")[0]}|drive` }],
  ], NUR_TEXT = [["tomtom", "TomTom"], ["ooono", "OOONO"]];
  const auf = (u) => { if (APP().oeffne) APP().oeffne(u); else window.open(u, "_blank", "noopener"); };
  async function karten(ort, e, immer = true) {
    const a = String(ort).replace(/\s*\n\s*/g, ", ").trim(), std = merk("hc_karte") || ""; let d = null;
    if (immer && std && !APP().karten) { const n = NAV.find(([k]) => k === std); if (n?.[2].web) return auf(n[2].web(a)); }
    if (APP().karten) { try { d = await APP().karten(a); } catch { d = null; } const p = d?.lat != null ? `${d.lat},${d.lon}` : null, n = NAV.find(([k]) => k === std); if (immer && n && d?.apps?.includes(std) && (p || !n[2].braucht)) return auf(n[2].app(a, p)); }
    const nat = !!APP().karten, p = d?.lat != null ? `${d.lat},${d.lon}` : null, da = nat ? NAV.filter(([k, , x]) => (d?.apps || ["apple"]).includes(k) && (p || !x.braucht)) : NAV.filter(([, , x]) => x.web), fehlt = nat ? NAV.filter((n) => !da.includes(n) && !n[2].extra) : [], ohneP = fehlt.filter(([k, , x]) => (d?.apps || []).includes(k) && x.braucht), android = /android/i.test(navigator.userAgent) && !nat;
    let merkeN = !!std; const w = bl("Womit hinfahren?", a, `${android ? `<button class="pille ka-p gut breit" data-geo>${ic("route")}<span>In einer Karten-App öffnen</span></button>` : ""}<div class="ka-nav">${da.map(([k, t]) => `<button class="g" data-n="${k}">${ic("route")}<b>${t}</b>${std === k ? `<small>Deine Auswahl</small>` : ""}</button>`).join("")}</div>${schalter("immer", "Immer diese App nehmen", merkeN, "Gilt für dieses Gerät. Ändern kannst du es beim Termin über „Andere App“.")}
      <div class="ka-block"><h4>Adresse kopieren</h4><p class="ka-hin">${liste2(NUR_TEXT.map(([, t]) => t))} nehmen von anderen Apps kein Ziel an. Kopiere die Adresse und füge sie dort in die Suche ein.</p><div class="ka-fuss"><button class="pille ka-p" data-ko>${ic("kopie")}<span>Adresse kopieren</span></button></div></div>
      ${ohneP.length ? `<p class="ka-hin ka-warn">Diese Adresse habe ich auf der Karte nicht gefunden. ${ohneP.map(([, t]) => t).join(", ")} brauchen sie genauer, am besten mit Straße und Stadt.</p>` : ""}${fehlt.length > ohneP.length ? `<p class="ka-hin"><span>Auf diesem iPhone nicht gefunden:</span> <span data-noi18n>${fehlt.filter((n) => !ohneP.includes(n)).map(([, t]) => esc(t)).join(", ")}</span></p>` : ""}`, e ? () => c.zeigTermin(e) : null);
    $(".bkopf small", w).dataset.noi18n = ""; const g = $("[data-geo]", w); if (g) g.onclick = () => { location.href = `geo:0,0?q=${enc(a)}`; };
    const s = $("[data-immer]", w); s.onclick = () => { merkeN = !merkeN; s.classList.toggle("on", merkeN); s.setAttribute("aria-checked", merkeN); if (!merkeN) merk("hc_karte", ""); };
    $$("[data-n]", w).forEach((b) => (b.onclick = () => { const [k, , x] = NAV.find(([i]) => i === b.dataset.n); merk("hc_karte", merkeN ? k : ""); schliess(); auf(nat ? x.app(a, p) : x.web(a)); }));
    $("[data-ko]", w).onclick = async (ev) => { const ok = await kopiere(a); $("span", ev.currentTarget || w)?.replaceChildren(ok ? "Kopiert" : "Das geht hier leider nicht"); };
  }

  // ---------- Teilen ----------
  const zeitZeile = (e) => (e.aufgabe && !e.aufgabe.due ? "" : e.lang ? (e.a === e.b ? lies(e.a, { weekday: "short", day: "numeric", month: "long", year: "numeric" }) : `${lies(e.a, { day: "numeric", month: "long" })} – ${lies(e.b, { day: "numeric", month: "long", year: "numeric" })}`) : `${lies(e.a, { weekday: "short", day: "numeric", month: "long", year: "numeric" })}, ${e.von}${e.bis !== e.von ? ` – ${e.bis}` : ""}`);
  const alsText = (l) => l.map((e) => [e.title, zeitZeile(e), e.place, ...(l.length === 1 ? [e.url, e.note] : [])].filter(Boolean).join("\n")).join("\n\n");
  function teilen(l) {
    const text = alsText(l), ids = l.filter((e) => !e.aufgabe).map((e) => e.id), titel = l.length === 1 ? l[0].title : `${l.length} ${T("Termine")}`, serie = l.some((e) => e.instance); if (!l.length) return;
    const hol = async (s) => (ids.length ? o.post("calendar/datei", { ids, serie: s }) : null), los = async (s, w) => {
      let d = null; try { d = await hol(s); } catch (x) { if (w) return sag(w, x); }
      if (APP().teilen) { schliess(); return APP().teilen({ text, titel, ics: d?.ics || "", name: d?.name || "" }); }
      const f = d && typeof File === "function" ? new File([d.ics], d.name + ".ics", { type: "text/calendar" }) : null;
      if (navigator.share) { try { await navigator.share(f && navigator.canShare?.({ files: [f] }) ? { title: titel, text, files: [f] } : { title: titel, text }); schliess(); return; } catch (x) { if (x.name === "AbortError") return; } }
      const z = bl("Teilen", titel, `<pre class="ka-text" data-noi18n>${esc(text)}</pre><div class="ka-fuss"><button class="pille ka-p gut" data-k>${ic("kopie")}<span>Text kopieren</span></button>${d ? `<button class="pille ka-p" data-d>${ic("download")}<span>Kalender-Datei speichern</span></button>` : ""}<a class="pille ka-p" href="mailto:?subject=${enc(titel)}&body=${enc(text)}">${ic("brief")}<span>E-Mail</span></a></div>`);
      $(".bkopf small", z).dataset.noi18n = ""; $("[data-k]", z).onclick = async (ev) => { const b = ev.currentTarget, ok = await kopiere(text); $("span", b).textContent = ok ? "Kopiert" : "Das geht hier leider nicht"; }; const b = $("[data-d]", z); if (b) b.onclick = () => { const a = document.createElement("a"), u = URL.createObjectURL(new Blob([d.ics], { type: "text/calendar" })); a.href = u; a.download = d.name + ".ics"; a.click(); setTimeout(() => URL.revokeObjectURL(u), 5000); };
    };
    if (!serie) return los(false);
    const w = bl("Teilen", titel, `<p>${l.length === 1 ? "Dieser Termin wiederholt sich. Was möchtest du teilen?" : "Einige Termine wiederholen sich. Was möchtest du teilen?"}</p><div class="ka-fuss"><button class="pille ka-p gut" data-s=""><span>${l.length === 1 ? "Nur diesen Termin" : "Nur die ausgewählten Tage"}</span></button><button class="pille ka-p" data-s="1"><span>${l.length === 1 ? "Die ganze Serie" : "Die ganzen Serien"}</span></button></div>`);
    $(".bkopf small", w).dataset.noi18n = ""; $$("[data-s]", w).forEach((b) => (b.onclick = () => { $$("[data-s]", w).forEach((x) => (x.disabled = true)); los(!!b.dataset.s, w); }));
  }

  // ---------- Drucken ----------
  const DR = { art: "liste" };
  function drucken(fest, zurueck) {
    const [a0, b0] = c.raster() ? [st.tag.slice(0, 8) + "01", plus(HK.monat(st.tag, 1), -1)] : c.bereich(), S = { von: a0, bis: b0 };
    const w = bl("Drucken", fest ? `${fest.length} ausgewählt` : "Wähle Zeitraum und Aussehen", `${fest ? "" : zeitF(S)}<h4>Aussehen</h4><div class="ka-w1"></div><p class="ka-hin">Gedruckt wird, was du im Kalender gerade eingeblendet hast.</p><div class="ka-fuss"><button class="pille ka-p gut" data-ok>${ic("drucker")}<span>Drucken</span></button></div>`, zurueck), W = $(".ka-w1", w); if (fest) $(".ka-hin", w).remove();
    const mal = () => { W.innerHTML = chips("art", [["liste", "Liste"], ["monat", "Monatsblatt"]], DR.art); $$("[data-art]", W).forEach((b) => (b.onclick = () => { DR.art = b.dataset.art; mal(); })); }; mal(); for (const n of ["von", "bis"]) { const i = $(`[name=${n}]`, w); if (i) i.onchange = () => (S[n] = i.value); }
    $("[data-ok]", w).onclick = async (ev) => {
      const b = ev.currentTarget; b.disabled = true; try {
        let l = fest, von = S.von, bis = S.bis; if (fest) { von = fest.reduce((m, e) => (e.a < m ? e.a : m), fest[0].a); bis = fest.reduce((m, e) => (e.b > m ? e.b : m), fest[0].b); }
        else { if (!von || !bis || bis < von) throw new Error("Bitte Anfang und Ende als Datum angeben."); const alt = st.d; try { st.d = { ...alt, ...(await o.get(`calendar?from=${von}&to=${bis}`)) }; l = c.termine().filter((e) => e.a <= bis && e.b >= von); } finally { st.d = alt; } }
        const quer = DR.art === "monat", html = quer ? monatsblatt(l, von, bis) : liste(l, von, bis), titel = T("Kalender"); schliess();
        if (APP().drucken) return APP().drucken({ html, titel, quer }); const f = el(`<iframe style="position:fixed;width:0;height:0;border:0;opacity:0" aria-hidden="true"></iframe>`); f.srcdoc = html; f.onload = () => { f.contentWindow.focus(); f.contentWindow.print(); setTimeout(() => f.remove(), 60000); }; document.body.append(f);
      } catch (x) { b.disabled = false; sag(w, x); } };
  }
  const zeitF = (S) => X.zeitraumFelder(S);
  const seite = (titel, unter, inhalt, quer) => `<!DOCTYPE html><html lang="${HK.lang()}"><head><meta charset="utf-8"><title>${esc(titel)}</title><style>@page{size:A4 ${quer ? "landscape" : "portrait"};margin:12mm}*{box-sizing:border-box}body{margin:0;font:10.5pt/1.4 -apple-system,"Helvetica Neue",Arial,sans-serif;color:#111;-webkit-print-color-adjust:exact;print-color-adjust:exact}h1{font-size:19pt;font-weight:600;margin:0}header{display:flex;justify-content:space-between;align-items:baseline;border-bottom:1.5pt solid #111;padding-bottom:5pt;margin-bottom:10pt}header small{color:#555;font-size:9.5pt}section{break-inside:avoid;margin:0 0 9pt}h2{font-size:11.5pt;margin:0 0 3pt}table{width:100%;border-collapse:collapse;table-layout:fixed}td,th{text-align:left;vertical-align:top;padding:3pt 5pt}.l td{border-top:.5pt solid #ccc}.l td:first-child{width:32mm;white-space:nowrap}.l i{display:inline-block;width:7pt;height:7pt;border-radius:50%;margin-right:5pt}.l small{display:block;color:#555}.m{margin-bottom:6mm;break-inside:avoid;page-break-inside:avoid}.m+.m{break-before:page}.m th{font-size:9pt;color:#555;font-weight:500}.m th:first-child,.m td:first-child{width:9mm;color:#777;font-size:8.5pt;text-align:center}.m td{border:.5pt solid #bbb;height:26mm;font-size:8.5pt;line-height:1.3;overflow:hidden}.m td b{display:block;font-size:10pt}.m td.f{background:#f4f4f4;color:#999}.m div{white-space:nowrap;overflow:hidden;text-overflow:ellipsis;border-left:2.5pt solid;padding-left:3pt;margin-top:1.5pt}.x{text-decoration:line-through;color:#777}</style></head><body><header><h1>${esc(titel)}</h1><small>${esc(unter)}</small></header>${inhalt}</body></html>`;
  const stempel = () => `Home Control · ${kurz(heute())}`, F = (e) => esc(farbe(st.d.calendars, e));
  function liste(l, a, b) {
    const tage = []; for (let t = a, n = 0; t <= b && n < 2500; t = plus(t, 1), n++) { const x = l.filter((e) => e.a === t || (t === a && e.a < t && e.b >= t)); if (x.length) tage.push([t, x]); }
    return seite(a === b ? kurz(a) : `${kurz(a)} – ${kurz(b)}`, stempel(), tage.map(([t, x]) => `<section><h2>${esc(lies(t, { weekday: "long", day: "numeric", month: "long", year: "numeric" }))}</h2><table class="l">${x.map((e) => `<tr><td>${e.aufgabe ? "☐ " : ""}${e.lang ? (e.b > e.a ? `${esc(T("bis"))} ${esc(lies(e.b, { day: "numeric", month: "short" }))}` : esc(T(e.aufgabe ? "Erinnerung" : "Ganzer Tag"))) : `${e.von}${e.bis !== e.von ? " – " + e.bis : ""}`}</td><td${e.aufgabe?.done ? ' class="x"' : ""}><i style="background:${F(e)}"></i>${esc(e.title)}${e.place ? `<small>${esc(e.place)}</small>` : ""}${e.note ? `<small>${esc(e.note.slice(0, 400))}</small>` : ""}</td></tr>`).join("")}</table></section>`).join("") || `<p>${esc(T("In diesem Zeitraum ist nichts eingetragen."))}</p>`);
  }
  function monatsblatt(l, a, b) {
    const M = []; for (let m = a.slice(0, 8) + "01", n = 0; m <= b && n < 24; m = HK.monat(m, 1), n++) M.push(m);
    return seite(M.length === 1 ? lies(M[0], { month: "long", year: "numeric" }) : `${lies(M[0], { month: "long", year: "numeric" })} – ${lies(M[M.length - 1], { month: "long", year: "numeric" })}`, stempel(), M.map((m) => { const s = montag(m), k = m.slice(0, 7); return `<table class="m">${M.length > 1 ? `<caption style="text-align:left;font-weight:600;font-size:12pt;padding-bottom:3pt">${esc(lies(m, { month: "long", year: "numeric" }))}</caption>` : ""}<tr><th>${esc(T("KW"))}</th>${WD.map((_, i) => `<th>${esc(kurzTag(plus(s, i)))}</th>`).join("")}</tr>${Array.from({ length: 6 }, (_, i) => plus(s, i * 7)).filter((w, i) => i < 5 || w.slice(0, 7) === k).map((w) => `<tr><td>${kw(w)}</td>${WD.map((_, i) => { const t = plus(w, i), x = l.filter((e) => e.a <= t && e.b >= t); return `<td class="${t.slice(0, 7) !== k ? "f" : ""}"><b>${+t.slice(8)}</b>${x.slice(0, x.length > 5 ? 4 : 5).map((e) => `<div style="border-color:${F(e)}">${e.lang ? "" : e.von + " "}${esc(e.title)}</div>`).join("")}${x.length > 5 ? `+${x.length - 4}` : ""}</td>`; }).join("")}</tr>`).join("")}</table>`; }).join(""), true);
  }

  // ---------- Fotos ----------
  async function kleiner(f) {
    const u = URL.createObjectURL(f); try { const i = new Image(); i.src = u; await i.decode(); const mach = (m, g) => { const k = Math.min(1, m / Math.max(i.naturalWidth, i.naturalHeight)), x = document.createElement("canvas"); x.width = Math.max(1, Math.round(i.naturalWidth * k)); x.height = Math.max(1, Math.round(i.naturalHeight * k)); x.getContext("2d").drawImage(i, 0, 0, x.width, x.height); return x.toDataURL("image/jpeg", g); };
      let g = ""; for (const [m, s] of [[1800, .82], [1600, .72], [1200, .66], [1000, .55]]) { g = mach(m, s); if (g.length < 3_000_000) break; } return { bild: g, klein: mach(320, .72) }; } catch { throw new Error("Dieses Bild kann ich nicht lesen. Bitte ein JPG oder PNG nehmen."); } finally { URL.revokeObjectURL(u); }
  }
  const fotoMerk = new Map(), fotoVon = (id, foto, gross) => { const k = foto + (gross ? "g" : ""); if (!fotoMerk.has(k)) { if (fotoMerk.size > 80) fotoMerk.clear(); const p = o.get("calendar/foto?" + q({ id, foto, gross: gross ? 1 : "" })).then((d) => d.bild); p.catch(() => fotoMerk.delete(k)); fotoMerk.set(k, p); } return fotoMerk.get(k); };
  const fotoRaster = (l) => `<div class="ka-fos">${l.map((f) => `<button type="button" class="ka-fo" data-fo="${esc(f)}" aria-label="Foto ansehen"></button>`).join("")}</div>`;
  const fotosLaden = (w, id) => $$("[data-fo]", w).forEach((b) => fotoVon(id, b.dataset.fo).then((u) => (b.style.backgroundImage = `url(${u})`), () => b.classList.add("weg")));
  function fotoGross(id, l, i) { const w = el(`<div class="ka-gross hc2" role="dialog" aria-label="Foto"><img alt=""><button class="rnd" data-zu aria-label="Schließen">${ic("x")}</button>${l.length > 1 ? `<button class="rnd li" data-d="-1" aria-label="Vorheriges Foto">${ic("ab")}</button><button class="rnd re" data-d="1" aria-label="Nächstes Foto">${ic("ab")}</button>` : ""}</div>`), I = $("img", w); const zeig = async () => { I.src = await fotoVon(id, l[i]).catch(() => ""); const n = i, g = await fotoVon(id, l[i], true).catch(() => ""); if (g && n === i) I.src = g; }, zu = () => { w.remove(); removeEventListener("keydown", taste, true); }, blaetter = (d) => { i = (i + d + l.length) % l.length; zeig(); }, taste = (e) => { if (e.key === "Escape") { e.stopPropagation(); zu(); } else if (l.length > 1 && /^Arrow(Left|Right)$/.test(e.key)) blaetter(e.key === "ArrowLeft" ? -1 : 1); };
    addEventListener("keydown", taste, true); w.onclick = (e) => { const b = e.target.closest("[data-d]"); if (b) blaetter(+b.dataset.d); else if (e.target === w || e.target.closest("[data-zu]")) zu(); }; let x0 = null; w.ontouchstart = (e) => (x0 = e.touches[0].clientX); w.ontouchend = (e) => { const d = e.changedTouches[0].clientX - x0; if (l.length > 1 && Math.abs(d) > 60) blaetter(d < 0 ? 1 : -1); }; document.body.append(w); zeig(); }

  // ---------- Termin ansehen: Ort, Wegezeit, Link, Leute, Kategorie, Fotos ----------
  const WEGE = [0, 5, 10, 15, 30, 45, 60, 90, 120], dauer = (m) => (m < 60 ? `${m} Minuten` : m === 60 ? "1 Stunde" : m % 60 ? `${Math.floor(m / 60)} Std. ${m % 60} Min.` : `${m / 60} Stunden`);
  const losUm = (e) => { const [h, m] = e.von.split(":").map(Number), z = ((h * 60 + m - e.travel) % 1440 + 1440) % 1440; return pad(Math.floor(z / 60)) + ":" + pad(z % 60); };
  const angaben = (e) => `${e.place ? (istLink(e.place) ? `<a class="ka-ii ka-ort" href="${esc(e.place.trim())}" target="_blank" rel="noopener">${ic("weblink")}<span data-noi18n>${esc(e.place)}</span></a>` : `<div class="ka-ortz"><button class="ka-ii ka-ort" data-ort>${ic("pin")}<span><span data-noi18n>${esc(e.place)}</span><small>Antippen und losfahren</small></span></button>${merk("hc_karte") ? `<button class="pille ka-p" data-ort2><span>Andere App</span></button>` : ""}</div>`) : ""}${e.travel && e.von ? `<p class="ka-ii">${ic("car")}<span><span>Wegezeit</span> <span>${dauer(e.travel)}</span>, <span>losfahren um ${losUm(e)} Uhr</span></span></p>` : ""}${e.url ? `<a class="ka-ii ka-ort" href="${esc(e.url)}" target="_blank" rel="noopener">${ic("weblink")}<span data-noi18n>${esc(e.url.replace(/^https?:\/\/(www\.)?/, "").replace(/\/$/, ""))}</span></a>` : ""}${e.busy === false && !e.birthday ? `<p class="ka-ii">${ic("user")}<span>Du giltst in dieser Zeit als frei</span></p>` : ""}`;
  function zusatz(e, k) {
    const ka = (st.d.kategorien || []).find((x) => x.id === e.kat), fam = e.familie || [], meine = fam.find((f) => f.person === st.d.ich), leute = [...fam.map((f) => [personen().find((p) => p.id === f.person)?.name || "?", f.st]), ...(e.gaeste || []).map((g) => [g.name || g.mail, g.st])];
    return `${meine ? `<div class="ka-block"><h4>Kommst du mit?</h4>${antwort(meine.st)}</div>` : ""}${leute.length ? `<div class="ka-block"><h4>Wer ist dabei?</h4><ul class="ka-leute">${leute.map(([n, s]) => `<li><span data-noi18n>${esc(n)}</span>${stand(s)}</li>`).join("")}</ul></div>` : ""}${e.fotos?.length ? fotoRaster(e.fotos) : ""}${ka ? `<p class="ka-ii ka-katz" style="--kf:${esc(ka.color)}"><i></i><span${ka.umbenannt ? " data-noi18n" : ""}>${esc(ka.name)}</span>${k.canRemind || e.canEdit ? `<button class="pille ka-p" data-kat><span>Kategorie ändern</span></button>` : ""}</p>` : ""}`;
  }
  const weitergeben = (e) => `<div class="ka-fuss ka-wg"><button class="pille ka-p" data-te>${ic("teilen")}<span>Teilen</span></button><button class="pille ka-p" data-dr>${ic("drucker")}<span>Drucken</span></button><button class="pille ka-p" data-tag>${ic("kalender")}<span>Zum Tag</span></button></div>`;
  function belebe(w, e, k, wieder) {
    const an = (s, f) => { const b = $(s, w); if (b) b.onclick = f; }, hierher = () => c.zeigTermin(e); an("[data-ort]", () => karten(e.place, e)); an("[data-ort2]", () => karten(e.place, e, false)); an("[data-te]", () => teilen([e])); an("[data-dr]", () => drucken([e], wieder)); an("[data-kat]", () => X.katWahl([e], wieder, (x) => { if (x) e.kat = x; schliess(); c.laden(true).then(hierher); }));
    an("[data-tag]", () => { schliess(); st.tag = e.a; if (st.sicht === "jahr") c.setzSicht("tag"); else c.geh(e.a); }); if (e.fotos?.length) { fotosLaden(w, e.id); $$("[data-fo]", w).forEach((b, i) => (b.onclick = () => fotoGross(e.id, e.fotos, i))); }
    $$("[data-aw]", w).forEach((b) => (b.onclick = async () => { try { await o.post("calendar/einladung", { id: e.id, st: b.dataset.aw }); e.familie = e.familie.map((f) => (f.person === st.d.ich ? { ...f, st: b.dataset.aw } : f)); c.laden(true); wieder(); } catch (x) { sag(w, x); } }));
  }

  // ---------- Weitere Felder beim Anlegen und Bearbeiten ----------
  function formular(e, v) {
    const andere = personen().filter((p) => p.id !== st.d.ich), g0 = (e?.gaeste || []).map(({ name, mail }) => ({ name, mail })), f0 = (e?.familie || []).map((f) => f.person), kat0 = e?.kat || "", neu = [], weg = new Set(); let eigen = !!e?.travel && !WEGE.includes(e.travel);
    Object.assign(v, { travel: e?.travel || 0, busy: e ? e.busy !== false : true, url: e?.url || "", familie: [...f0], gaeste: g0.map((g) => ({ ...g })), kat: "" }); const fotos = () => (e?.fotos || []).filter((f) => !weg.has(f));
    const wege = () => (v.ganz ? "" : `<div class="ka-zz"><label class="ka-f"><small>Wegezeit</small><select name="weg">${WEGE.map((m) => `<option value="${m}"${!eigen && m === v.travel ? " selected" : ""}>${m ? dauer(m) : "Ohne Wegezeit"}</option>`).join("")}<option value="x"${eigen ? " selected" : ""}>Eigene Zeit …</option></select></label>${eigen ? `<label class="ka-f"><small>Minuten</small><input type="number" name="wegm" min="1" max="1440" inputmode="numeric" value="${v.travel || 20}"></label>` : ""}</div>${v.travel ? `<p class="ka-hin ka-eng">Erinnerungen zählen dann ab dem Losfahren, nicht ab dem Beginn.</p>` : ""}`);
    function rest(eins, k) {
      const ha = k.type === "ha";
      return `${eins || k.birthdays ? "" : `<div class="ka-block"><h4>Wer ist dabei?</h4>${andere.length ? `<div class="ka-ks">${andere.map((p) => `<button type="button" class="pille ka-k${v.familie.includes(p.id) ? " an" : ""}" style="--kf:${esc(p.color)}" data-fam="${esc(p.id)}" aria-pressed="${v.familie.includes(p.id)}"><i></i><span data-noi18n>${esc(p.name)}</span></button>`).join("")}</div><p class="ka-hin">Angetippte Personen bekommen eine Mitteilung und können zusagen oder absagen.</p>` : ""}
          ${ha ? "" : `${v.gaeste.map((g, i) => `<div class="ka-gast"><span data-noi18n>${esc(g.name || g.mail)}${g.name ? `<small>${esc(g.mail)}</small>` : ""}</span><button type="button" class="rnd" data-gw="${i}" aria-label="Gast entfernen">${ic("x")}</button></div>`).join("")}<div class="ka-gneu"><input name="gname" maxlength="120" placeholder="Name" aria-label="Name des Gastes" autocomplete="off"><input name="gmail" type="email" maxlength="200" placeholder="E-Mail" aria-label="E-Mail des Gastes" autocomplete="off"><button type="button" class="rnd" data-gd aria-label="Gast hinzufügen">${ic("plus")}</button></div><p class="ka-hin">Gästen von außerhalb schickt der Anbieter des Kalenders die Einladung, zum Beispiel iCloud. Home Control selbst verschickt keine E-Mails. Du kannst den Termin nach dem Speichern auch teilen.</p>`}</div>`}
        <div class="ka-block"><h4>Mehr Angaben</h4><div class="ka-zz"><label class="ka-f"><small>Kategorie</small><select name="kat"><option value="">${e ? "Nicht ändern" : "Automatisch"}</option>${(st.d.kategorien || []).map((x) => `<option value="${esc(x.id)}"${(v.kat || "") === x.id ? " selected" : ""}${x.umbenannt ? " data-noi18n" : ""}>${esc(x.name)}${e && x.id === kat0 && !v.kat ? " ✓" : ""}</option>`).join("")}</select></label><label class="ka-f"><small>Link</small><input name="url" type="text" inputmode="url" maxlength="2000" placeholder="www. …" autocomplete="off" autocapitalize="none"></label></div>
          ${schalter("busy", "In der Zeit beschäftigt", v.busy, "So sehen es auch andere, die deinen Kalender abfragen")}
          <div class="ka-fos">${fotos().map((f) => `<span class="ka-fo" data-fo="${esc(f)}"><button type="button" class="rnd" data-fw="${esc(f)}" aria-label="Foto entfernen">${ic("x")}</button></span>`).join("")}${neu.map((f, i) => `<span class="ka-fo" style="background-image:url(${f.klein})"><button type="button" class="rnd" data-fn="${i}" aria-label="Foto entfernen">${ic("x")}</button></span>`).join("")}${fotos().length + neu.length < 8 ? `<label class="ka-fo plus">${ic("image")}<span>Foto dazu</span><input type="file" accept="image/*" multiple></label>` : ""}</div></div>`;
    }
    const gast = (F) => { const n = $("[name=gname]", F), m = $("[name=gmail]", F); if (!m) return; const mail = m.value.trim().toLowerCase(), name = n.value.trim(); if (!mail && !name) return; if (!/^[^\s@,;:"<>]+@[^\s@,;:"<>]+\.[^\s@,;:"<>]+$/.test(mail)) throw new Error("Bitte für den Gast eine gültige E-Mail-Adresse eingeben."); if (!v.gaeste.some((g) => g.mail === mail)) v.gaeste.push({ name, mail }); };
    function mitGast(F, um, f) { return () => { const n = $("[name=gname]", F)?.value || "", m = $("[name=gmail]", F)?.value || ""; um(f)(); const a = $("[name=gname]", F), b = $("[name=gmail]", F); if (a && !v.gaeste.some((g) => g.mail === m.trim().toLowerCase())) { a.value = n; b.value = m; } }; }
    function belebeF(F, um) {
      const N = (n) => $(`[name=${n}]`, F), W = N("weg"), M = N("wegm"), U = N("url"), Ka = N("kat"); if (U) { U.value = v.url; U.oninput = () => (v.url = U.value); } if (Ka) Ka.onchange = () => (v.kat = Ka.value);
      if (W) W.onchange = mitGast(F, um, () => { eigen = W.value === "x"; v.travel = eigen ? v.travel || 20 : +W.value; }); if (M) M.oninput = () => (v.travel = Math.min(1440, Math.max(1, Math.round(+M.value) || 1)));
      const b = $("[data-busy]", F); if (b) b.onclick = () => { v.busy = !v.busy; b.classList.toggle("on", v.busy); b.setAttribute("aria-checked", v.busy); };
      $$("[data-fam]", F).forEach((x) => (x.onclick = () => { const p = x.dataset.fam, an = !v.familie.includes(p); v.familie = an ? [...v.familie, p] : v.familie.filter((y) => y !== p); x.classList.toggle("an", an); x.setAttribute("aria-pressed", an); }));
      const gd = $("[data-gd]", F), sagF = (x) => { $(".ka-fehler", F).textContent = x.message; }; if (gd) gd.onclick = () => { try { gast(F); um(() => {})(); $("[name=gname]", F)?.focus(); } catch (x) { sagF(x); $("[name=gmail]", F).focus(); } }; for (const n of ["gname", "gmail"]) if (N(n)) N(n).onkeydown = (ev) => { if (ev.key === "Enter") { ev.preventDefault(); gd.click(); } };
      $$("[data-gw]", F).forEach((x) => (x.onclick = mitGast(F, um, () => v.gaeste.splice(+x.dataset.gw, 1)))); $$("[data-fw]", F).forEach((x) => (x.onclick = mitGast(F, um, () => weg.add(x.dataset.fw)))); $$("[data-fn]", F).forEach((x) => (x.onclick = mitGast(F, um, () => neu.splice(+x.dataset.fn, 1)))); if (e) fotosLaden(F, e.id);
      const D = $("input[type=file]", F); if (D) D.onchange = async () => { const l = [...D.files].slice(0, 8 - fotos().length - neu.length); D.disabled = true; let f = null; for (const x of l) { try { neu.push(await kleiner(x)); } catch (y) { f = y; } } if (!F.isConnected) return; mitGast(F, um, () => {})(); if (f) sagF(f); };
    }
    const gleich = (a, b) => JSON.stringify(a) === JSON.stringify(b);
    return {
      wege, rest, belebe: belebeF, lies: gast,
      felder: (eins) => ({ url: v.url.trim(), busy: v.busy, travel: v.ganz ? 0 : v.travel, ...(eins ? {} : { ...(gleich([...f0].sort(), [...v.familie].sort()) ? {} : { familie: v.familie }), ...(gleich(g0, v.gaeste) ? {} : { gaeste: v.gaeste }) }) }),
      // Nach dem Speichern: Fotos und Kategorie. Gibt einen Satz zurück, wenn davon etwas nicht geklappt hat.
      danach: async (ev, eins, stand2) => {
        if (!ev?.id) return ""; let f = ""; const tu = async (p, b) => { try { await o.post(p, b); } catch (x) { f = x.message; } };
        for (const x of weg) await tu("calendar/foto/loeschen", { id: ev.id, foto: x }); for (const [i, x] of neu.entries()) { stand2(`Foto ${i + 1} von ${neu.length} wird übertragen …`); await tu("calendar/foto", { id: ev.id, ...x }); } stand2("");
        if (v.kat) await tu("calendar/kategorie", { ids: [ev.id], kat: v.kat, nur: !!eins }); return f ? `${T("Der Termin ist gespeichert, aber etwas hat nicht geklappt:")} ${T(f)}` : "";
      },
    };
  }

  return { karten, teilen, drucken, angaben, zusatz, weitergeben, belebe, formular, monatsblatt, liste };
};
