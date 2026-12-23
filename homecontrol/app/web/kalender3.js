// Home Control – © 2026 Niko.T (github.com/niko-apps) · MIT-Lizenz
// Kalender, Teil 3: zu einem Datum springen, weitere Ansichten, Suche, Erinnerungen zum Abhaken, Einladungen,
// Kalendereinblick (was war wann, wie viele Stunden), Kategorien, Papierkorb, mehrere Termine auswählen.
// Gehört zu kalender.js (dort liegt die Seite), Teilen/Drucken/Karten/Fotos stehen in kalender4.js.
"use strict";
Object.assign(GLYPH_PATHS, {
  haken: "m5 12.500 4.500 4.500L19 7.500", suche: "M10.5 4a6.500 6.500 0 1 0 0 13 6.500 6.500 0 0 0 0-13z|m15.500 15.500 5 5", punkte: "M5.500 12h.01|M12 12h.01|M18.500 12h.01", teilen: "M12 3v12|m7.500 7.500 4.500-4.500 4.500 4.500|M6 11H5v10h14V11h-1",
  drucker: "M7 9V3h10v6|M7 17H4V9h16v8h-3|M7 14h10v7H7z", weblink: "M10 14a4.500 4.500 0 0 0 6.400 0l3-3A4.500 4.500 0 0 0 13 4.600l-1 1|M14 10a4.500 4.500 0 0 0-6.400 0l-3 3a4.500 4.500 0 0 0 6.400 6.400l1-1", saeulen: "M5 20V11|M12 20V4|M19 20v-6", brief: "M3 6h18v13H3z|m3.500 6.500 8.500 7 8.500-7",
  kopie: "M9 9h11v11H9z|M15 9V4H4v11h5", auswahl: "M4 5h6v6H4z|m5.500 8 1 1 2-2|M4 14h6v6H4z|M13.500 8H21|M13.500 17H21", route: "M6 20a2.500 2.500 0 1 0 0-5 2.500 2.500 0 0 0 0 5z|M18 9a2.500 2.500 0 1 0 0-5 2.500 2.500 0 0 0 0 5z|M8.500 17.500H15a3.500 3.500 0 0 0 0-7H9a3.500 3.500 0 0 1 0-7h6.500",
  antag: "M5 4h14v16H5z|M5 9h14", antage: "M4 4h16v16H4z|M9.300 4v16|M14.700 4v16", anwoche: "M3 5h18v14H3z|M3 9.500h18|M7.500 9.500V19|M12 9.500V19|M16.500 9.500V19", anwochen: "M3 5h18v14H3z|M3 9.700h18|M3 14.300h18", anmini: "M3 4h9v9H3z|M3 7.500h9|M16 5h5|M16 10h5|M3 17h18|M3 20.500h18", angross: "M3 3h18v18H3z|M3 8h18|M3 14.500h18|M9 8v13|M15 8v13", anjahr: "M4 4h4v4H4z|M10 4h4v4h-4z|M16 4h4v4h-4z|M4 10h4v4H4z|M10 10h4v4h-4z|M16 10h4v4h-4z|M4 16h4v4H4z|M10 16h4v4h-4z|M16 16h4v4h-4z",
});
window.HCKalX = (c) => {
  const { st, o, root, H, esc, el, ic, blatt, schliess, $, $$, HK } = c, { iso, dat, heute, plus, abst, lies, kurzTag, langTag, wann, richte, farbe, kf, merk, pad, WD, AUFG, lang } = HK;
  const ANS = { liste: "Liste", tag: "Ein Tag", tage: "Mehrere Tage", arbeit: "Arbeitswoche", woche: "Woche", wochen: "Mehrere Wochen", mini: "Minimonat", monat: "Monat", gross: "Großer Monat", jahr: "Jahr" };
  const FARBEN = ["#4C8DDE", "#3FA9A5", "#4FA36B", "#C9A227", "#E0884A", "#D9605F", "#C7689B", "#B26BC7", "#7C83DB", "#8A97A8"];
  const T = (s) => (typeof HC_I18N === "object" ? HC_I18N.t(s) : s), q = (x) => new URLSearchParams(Object.entries(x).filter(([, v]) => v !== "" && v != null)).toString(), personen = () => st.d?.personen || [], kal = (id) => st.d.calendars.find((k) => k.id === id);
  const X = {}, kurz = (t) => lies(t, { day: "numeric", month: "short", year: "numeric" });
  // Fenster mit Zurück-Pfeil: Der Weg dorthin, wo man herkam, bleibt immer sichtbar
  function zurueckKnopf(w, fn) { if (!fn) return; const b = el(`<button class="rnd ka-zur" aria-label="Zurück">${ic("ab")}</button>`); $(".bkopf", w).prepend(b); b.onclick = fn; }
  function bl(titel, unter, inhalt, zurueck) { const w = blatt(titel, unter, `<div class="ka-ansicht">${inhalt}<p class="ka-fehler" role="alert"></p></div>`); zurueckKnopf(w, zurueck); return w; }
  const sag = (w, x) => { const f = $(".ka-fehler", w); if (f) { f.textContent = x?.message || x || ""; f.scrollIntoView({ block: "nearest" }); } };
  const chips = (name, l, an) => `<div class="ka-ks" role="group">${l.map(([v, t, noi, f]) => `<button type="button" class="pille ka-k${v === an ? " an" : ""}" data-${name}="${esc(v)}" aria-pressed="${v === an}"${f ? ` style="--kf:${esc(f)}"` : ""}>${f ? "<i></i>" : ""}<span${noi ? " data-noi18n" : ""}>${esc(t)}</span></button>`).join("")}</div>`;
  const seg = (name, l, an) => `<div class="ka-seg gross" role="tablist">${l.map(([v, t, n]) => `<button type="button" role="tab" aria-selected="${v === an}" data-${name}="${v}"><span>${t}</span>${n ? `<em>${n}</em>` : ""}</button>`).join("")}</div>`;
  const schalter = (name, t, an, hin) => `<div class="ka-zeile"><span>${t}${hin ? `<small>${hin}</small>` : ""}</span><button type="button" class="sw${an ? " on" : ""}" role="switch" aria-checked="${!!an}" aria-label="${t}" data-${name}></button></div>`;
  const zeitraumFelder = (S) => `<div class="ka-zz"><label class="ka-f"><small>Von</small><input type="date" name="von" value="${esc(S.von || "")}"></label><label class="ka-f"><small>Bis</small><input type="date" name="bis" value="${esc(S.bis || "")}"></label></div>`;

  // ---------- Zu einem Datum springen ----------
  function datum() {
    let t = st.tag; const w = bl("Zu einem Datum springen", "Jahr und Monat wählen, dann den Tag antippen", `<div class="ka-ds"></div>`), B = $(".ka-ds", w);
    const hin = (x) => { schliess(); st.rolle = null; st.tag = x; if (st.sicht === "jahr") c.setzSicht("tag"); else c.geh(x); if (c.schmal()) setTimeout(() => $(".ka-tagk", root)?.scrollIntoView({ block: "start", behavior: "smooth" }), 80); };
    function mal() {
      const j = +t.slice(0, 4), m = +t.slice(5, 7); B.innerHTML = `<div class="ka-dj"><button class="rnd" data-j="-1" aria-label="Ein Jahr zurück">${ic("ab")}</button><input type="number" name="jahr" min="1900" max="2100" inputmode="numeric" value="${j}" aria-label="Jahr"><button class="rnd" data-j="1" aria-label="Ein Jahr weiter">${ic("ab")}</button></div>
        <div class="ka-dm">${Array.from({ length: 12 }, (_, i) => `<button class="pille${i + 1 === m ? " an" : ""}" data-m="${i + 1}" aria-pressed="${i + 1 === m}">${esc(lies(`${j}-${pad(i + 1)}-01`, { month: "short" }).replace(/\.$/, ""))}</button>`).join("")}</div>${c.miniMonat(t.slice(0, 8) + "01", null)}<div class="ka-fuss"><button class="pille ka-p gut" data-h><span>Heute</span></button></div>`;
      const setz = (y, mo) => { t = `${String(Math.min(2100, Math.max(1900, y))).padStart(4, "0")}-${pad(mo)}-01`; mal(); };
      $$("[data-j]", B).forEach((b) => (b.onclick = () => setz(j + +b.dataset.j, m))); $$("[data-m]", B).forEach((b) => (b.onclick = () => setz(j, +b.dataset.m))); $("[name=jahr]", B).onchange = (e) => setz(Math.round(+e.target.value) || j, m);
      $$("[data-t]", B).forEach((b) => (b.onclick = () => hin(b.dataset.t))); $("[data-h]", B).onclick = () => hin(heute());
    }
    mal();
  }

  // ---------- Weitere Ansichten ----------
  function ansichten() {
    const L = [["liste", "liste", "Alles untereinander"], ["tag", "antag", "Stunde für Stunde"], ["tage", "antage", "Wie viele Tage?"], ["arbeit", "koffer", "Montag bis Freitag"], ["woche", "anwoche", "Montag bis Sonntag"], ["wochen", "anwochen", "Wie viele Wochen?"], ["mini", "anmini", "Kleiner Monat und Liste"], ["monat", "kalender", "Mit dem gewählten Tag"], ["gross", "angross", "Mit mehr Terminen je Tag"], ["jahr", "anjahr", "Zwölf Monate auf einen Blick"]];
    const w = bl("Ansicht", "So zeigt dieses Gerät den Kalender", `<div class="ka-an">${L.map(([k, g, u]) => `<div class="g${st.sicht === k ? " an" : ""}"><button data-s="${k}" aria-pressed="${st.sicht === k}"><i>${ic(g)}</i><b>${ANS[k]}</b><small>${u}</small></button>${k === "tage" || k === "wochen" ? `<div class="ka-zahl" role="group" aria-label="${u}">${(k === "tage" ? [2, 3, 4, 5, 6] : [2, 3, 4, 5]).map((n) => `<button data-n="${k}|${n}" class="${(k === "tage" ? st.n : st.w) === n ? "on" : ""}" aria-pressed="${(k === "tage" ? st.n : st.w) === n}">${n}</button>`).join("")}</div>` : ""}</div>`).join("")}</div>`);
    $$("[data-s]", w).forEach((b) => (b.onclick = () => { schliess(); c.setzSicht(b.dataset.s); }));
    $$("[data-n]", w).forEach((b) => (b.onclick = () => { const [k, n] = b.dataset.n.split("|"); if (k === "tage") { st.n = +n; merk("hc_kal_n", n); } else { st.w = +n; merk("hc_kal_w", n); } schliess(); c.setzSicht(k); }));
  }

  // ---------- Menü ----------
  function menue() {
    const n = st.d?.einladungen || 0, auf = (st.d?.aufgaben || []).filter((x) => x.ueber).length;
    const L = [["aufgaben", "check", "Erinnerungen", "Zum Abhaken, mit oder ohne Datum", auf], ["einladungen", "brief", "Einladungen", "Erhalten, gesendet, selbst erstellt", n], ["einblick", "saeulen", "Kalendereinblick", "Wie viele Termine und Stunden wofür"], ["papierkorb", "trash", "Papierkorb", "Gelöschtes ansehen und zurückholen"], ["auswahl", "auswahl", "Mehrere auswählen", "Zusammen löschen, teilen, drucken"], ["drucken", "drucker", "Drucken", "Als Liste oder Monatsblatt"], ...(o.admin ? [["einrichten", "gear", "Einrichten", "Kalender, Konten, Feiertage"]] : [])];
    const w = bl("Kalender", "Weitere Funktionen", `<div class="ka-an breit">${L.map(([k, g, t, u, z]) => `<div class="g"><button data-f="${k}"><i>${ic(g)}</i><b>${t}</b><small>${u}</small>${z ? `<em>${z}</em>` : ""}</button></div>`).join("")}</div>`);
    const kopf = $(".bkopf b", w); if (kopf && typeof decorateHelp === "function") { const i = document.createElement("button"); i.dataset.help = "kalender_mehr"; kopf.append(" ", i); decorateHelp(w); }
    $$("[data-f]", w).forEach((b) => (b.onclick = () => { const f = b.dataset.f; schliess(); if (f === "einrichten") c.einrichten(); else if (f === "drucken") X.drucken(null); else X[f](f === "auswahl" ? undefined : menue); }));
  }

  // ---------- Zeile mit Datum (Suche, Einblick, Papierkorb) ----------
  const zeitKurz = (e) => (e.allDay ? (e.b > e.a ? `<small>${esc(lies(e.b, { day: "numeric", month: "short" }))}</small>` : "") : `<small>${e.von}</small>`);
  const zeileD = (e, mehr = "", f = farbe(st.d.calendars, e)) => `<button class="ka-z dat" data-e="${esc(e.id)}" style="--kf:${esc(f)}"><span class="zt">${esc(kurz(e.a))}${zeitKurz(e)}</span><i class="${e.birthday ? "fest" : ""}">${e.birthday ? ic("torte") : ""}</i><span class="tx"><b data-noi18n>${esc(e.title)}</b>${e.place ? `<small data-noi18n>${esc(e.place)}</small>` : ""}</span>${mehr}</button>`;

  // ---------- Suche ----------
  const SU = { q: "", zeit: "alle", wer: "", kat: "", cal: "", von: "", bis: "", auf: false }; let suNr = 0;
  const ZEIT = [["alle", "Alles"], ["heute", "Heute"], ["7tage", "Letzte 7 Tage"], ["30tage", "Letzte 30 Tage"], ["jahr", "Dieses Jahr"], ["5jahre", "Letzte 5 Jahre"], ["kommend", "Kommende"], ["frei", "Eigener Zeitraum"]];
  function suche() {
    const w = bl("Termin suchen", "Titel, Ort, Notiz oder Gäste", `<div class="ka-su"><label>${ic("suche")}<input type="search" name="q" placeholder="Wonach suchst du?" aria-label="Wonach suchst du?" autocomplete="off" enterkeyhint="search"></label><button class="rnd" data-rad aria-label="Suche eingrenzen" title="Suche eingrenzen">${ic("gear")}</button></div><p class="ka-hin ka-was"></p><div class="ka-sf"></div><div class="ka-tr" aria-live="polite"></div>`), I = $("[name=q]", w), F = $(".ka-sf", w), Z = $(".ka-tr", w); let t = null, da = new Map();
    const filter = () => {
      const p = personen().find((x) => x.id === SU.wer), k = (st.d.kategorien || []).find((x) => x.id === SU.kat), g = kal(SU.cal);
      $(".ka-was", w).innerHTML = `<span>${SU.zeit === "frei" && SU.von ? `${esc(kurz(SU.von))} – ${esc(kurz(SU.bis || SU.von))}` : ZEIT.find(([v]) => v === SU.zeit)[1]}</span> · ${p ? `<span data-noi18n>${esc(p.name)}</span>` : `<span>Alle Personen</span>`}${k ? ` · <span>${esc(k.name)}</span>` : ""}${g ? ` · <span data-noi18n>${esc(g.name)}</span>` : ""}`;
      $("[data-rad]", w).classList.toggle("an", SU.auf); F.hidden = !SU.auf; if (!SU.auf) return;
      F.innerHTML = `<h4>Zeitraum</h4>${chips("zeit", ZEIT, SU.zeit)}${SU.zeit === "frei" ? zeitraumFelder(SU) : ""}${personen().length > 1 ? `<h4>Person</h4>${chips("wer", [["", "Alle"], ...personen().map((x) => [x.id, x.name, 1, x.color])], SU.wer)}` : ""}<h4>Kategorie</h4>${chips("kat", [["", "Alle"], ...(st.d.kategorien || []).map((x) => [x.id, x.name, 0, x.color])], SU.kat)}${st.d.calendars.length > 1 ? `<h4>Kalender</h4>${chips("cal", [["", "Alle"], ...st.d.calendars.filter((x) => x.type !== "einladung").map((x) => [x.id, x.name, 1, x.color])], SU.cal)}` : ""}`;
      for (const n of ["zeit", "wer", "kat", "cal"]) $$(`[data-${n}]`, F).forEach((b) => (b.onclick = () => { SU[n] = b.dataset[n]; if (SU.zeit === "frei" && !SU.von) { SU.von = plus(heute(), -30); SU.bis = heute(); } filter(); los(0); }));
      for (const n of ["von", "bis"]) { const i = $(`[name=${n}]`, F); if (i) i.onchange = () => { SU[n] = i.value; filter(); los(0); }; }
    };
    const los = (ms = 280) => { clearTimeout(t); t = setTimeout(async () => {
      SU.q = I.value.trim(); if (SU.q.length < 2 && !SU.wer && !SU.kat) { Z.innerHTML = `<p class="ka-hin">Gib mindestens zwei Buchstaben ein.</p>`; return; } const nr = ++suNr; Z.classList.add("laedt");
      try { const r = await o.get("calendar/suche?" + q({ q: SU.q, zeit: SU.zeit, wer: SU.wer, kat: SU.kat, cal: SU.cal, ...(SU.zeit === "frei" ? { von: SU.von, bis: SU.bis } : {}) })); if (nr !== suNr || !w.isConnected) return; sag(w, "");
        const teil = (h, l) => (l.length ? `<section><h4>${h}</h4><div class="ka-zeilen">${l.map((e) => { da.set(e.id, e); return zeileD(e); }).join("")}</div></section>` : ""), auf = r.aufgaben.map((x) => ({ ...HK.ausAufgabe({ ...x, tag: (x.due || iso(new Date(x.doneAt || Date.now()))).slice(0, 10), due: x.due || heute() }) })); da = new Map();
        Z.innerHTML = teil("Kommt noch", r.kommt.map(richte)) + teil("War schon", r.war.map(richte)) + teil("Erinnerungen", auf) || `<p class="ka-hin">Nichts gefunden. Über das Zahnrad kannst du Zeitraum und Person ändern.</p>`;
        $$("[data-e]", Z).forEach((b) => (b.onclick = () => { const e = da.get(b.dataset.e); e.aufgabe ? aufgabe(r.aufgaben.find((x) => "auf~" + x.id === e.id), suche) : c.zeigTermin(e, suche); }));
      } catch (e) { if (nr === suNr) { Z.innerHTML = ""; sag(w, e); } } finally { Z.classList.remove("laedt"); } }, ms); };
    I.value = SU.q; I.oninput = () => los(); $("[data-rad]", w).onclick = () => { SU.auf = !SU.auf; filter(); }; filter(); if (SU.q || SU.wer || SU.kat) los(0); if (!SU.q) I.focus();
  }

  // ---------- Erinnerungen zum Abhaken ----------
  const RF = [["", "Nie"], ["daily", "Täglich"], ["weekly", "Wöchentlich"], ["monthly", "Monatlich"], ["yearly", "Jährlich"]], RE = { daily: "Tage", weekly: "Wochen", monthly: "Monate", yearly: "Jahre" };
  const rWort = (r) => (!r ? "" : r.interval > 1 ? `Alle ${r.interval} ${RE[r.freq]}` : RF.find(([k]) => k === r.freq)[1]), namen = (l) => l.map((i) => personen().find((p) => p.id === i)?.name).filter(Boolean).join(", ");
  const faelligT = (x) => { if (!x.due) return ""; const t = x.due.slice(0, 10), u = x.due.slice(11, 16); return `${wann(t) ? `<span>${wann(t)}</span>` : esc(lies(t, { weekday: "short", day: "numeric", month: "short", ...(t.slice(0, 4) !== heute().slice(0, 4) ? { year: "numeric" } : {}) }))}${u ? `, ${u}` : ""}`; };
  const zeileA = (x) => `<div class="ka-az${x.done ? " fertig" : ""}"><button class="ka-ck${x.done ? " on" : ""}" data-ck="${x.id}" role="checkbox" aria-checked="${x.done}" aria-label="Erledigt"${x.darf ? "" : " disabled"}>${ic("haken")}</button><button class="tx" data-a="${x.id}"><b><span data-noi18n>${esc(x.title)}</span>${x.wichtig ? `<em title="Wichtig">!</em>` : ""}</b><small>${[x.done ? `<span>Erledigt</span> ${esc(kurz(iso(new Date(x.doneAt))))}${x.doneBy ? ` · <span data-noi18n>${esc(namen([x.doneBy]))}</span>` : ""}` : x.ueber ? `<span class="ka-spaet">Überfällig:</span> ${faelligT(x)}` : faelligT(x), x.repeat ? `<span>${rWort(x.repeat)}</span>` : "", !x.done && x.fuer.length && !(x.fuer.length === 1 && x.fuer[0] === st.d.ich) ? `<span data-noi18n>${esc(namen(x.fuer))}</span>` : ""].filter(Boolean).join(" · ")}</small></button></div>`;
  async function hake(x, an = !x.done) { try { await o.post("calendar/aufgabe/erledigt", { id: x.id, an }); } catch (e) { alert(T(e.message)); } c.laden(true); }
  let alteAuf = false;
  async function aufgaben(zurueck) {
    const w = bl("Erinnerungen", "Antippen zum Ändern, Kreis zum Abhaken", `<p class="ka-hin">lädt …</p>`, zurueck), B = $(".ka-ansicht", w); let d; try { d = await o.get("calendar/aufgaben"); } catch (e) { return sag(w, e); } if (!w.isConnected) return;
    const h = heute(), tag = (x) => (x.due || "").slice(0, 10), G = [["Überfällig", d.offen.filter((x) => x.ueber)], ["Heute", d.offen.filter((x) => !x.ueber && tag(x) === h)], ["Kommt noch", d.offen.filter((x) => tag(x) > h)], ["Ohne Datum", d.offen.filter((x) => !x.due)]].filter(([, l]) => l.length), wieder = () => aufgaben(zurueck);
    B.innerHTML = `<button class="pille ka-p gut breit" data-neu>${ic("plus")}<span>Neue Erinnerung</span></button>${G.map(([t, l]) => `<section><h4>${t}</h4>${l.map(zeileA).join("")}</section>`).join("") || `<p class="ka-hin">Nichts offen. Gut gemacht!</p>`}${d.erledigt.length ? `<section><button class="ka-kl" data-alt aria-expanded="${alteAuf}"><h4>Erledigt</h4><em>${d.erledigt.length}</em>${ic("ab")}</button><div ${alteAuf ? "" : "hidden"} class="ka-alt">${d.erledigt.map(zeileA).join("")}<button class="pille ka-p rot" data-weg><span>Erledigte löschen</span></button></div></section>` : ""}<p class="ka-fehler" role="alert"></p>`;
    const alle = new Map([...d.offen, ...d.erledigt].map((x) => [x.id, x])); $("[data-neu]", B).onclick = () => aufgabe(null, wieder);
    $$("[data-ck]", B).forEach((b) => (b.onclick = async () => { b.classList.toggle("on"); b.disabled = true; await hake(alle.get(b.dataset.ck)); setTimeout(() => { if (w.isConnected) wieder(); }, 350); })); $$("[data-a]", B).forEach((b) => (b.onclick = () => aufgabe(alle.get(b.dataset.a), wieder)));
    const a = $("[data-alt]", B), g = $("[data-weg]", B); if (a) a.onclick = () => { alteAuf = !alteAuf; a.setAttribute("aria-expanded", alteAuf); $(".ka-alt", B).hidden = !alteAuf; };
    if (g) g.onclick = async () => { if (!confirm(T("Alle erledigten Erinnerungen in den Papierkorb legen?"))) return; try { await o.post("calendar/aufgabe/loeschen", { ids: d.erledigt.filter((x) => x.darf).map((x) => x.id) }); c.laden(true); wieder(); } catch (e) { sag(w, e); } };
  }
  function aufgabe(x, zurueck, vor = {}) {
    const v = { title: "", note: "", datum: vor.datum || "", um: "", rep: null, fuer: st.d.ich ? [st.d.ich] : [], remind: null, wichtig: false, ...(x ? { title: x.title, note: x.note, datum: (x.due || "").slice(0, 10), um: (x.due || "").slice(11, 16), rep: x.repeat && { ...x.repeat }, fuer: [...x.fuer], remind: x.remind, wichtig: x.wichtig } : {}) };
    const w = blatt(x ? "Erinnerung ändern" : "Neue Erinnerung", "Steht auch im Kalender, wenn sie ein Datum hat", `<form class="ka-form"></form>`), F = $("form", w); zurueckKnopf(w, zurueck); const fertig = () => { c.laden(true); if (zurueck) zurueck(); else schliess(); };
    function mal() {
      const ganz = !v.um, std = ganz ? [{ how: "notify", days: 0, at: "09:00" }] : [{ how: "notify", min: 0 }];
      F.innerHTML = `<input class="ka-titel" name="titel" maxlength="200" placeholder="Woran erinnern?" aria-label="Woran erinnern?" autocomplete="off" enterkeyhint="done">
        ${schalter("dat", "An einem Tag fällig", !!v.datum)}${v.datum ? `<div class="ka-zz"><label class="ka-f"><small>Datum</small><input type="date" name="datum" value="${v.datum}" required></label><label class="ka-f"><small>Uhrzeit (freiwillig)</small><span class="ka-dz"><input type="time" name="um" value="${v.um}">${v.um ? `<button type="button" class="rnd" data-ohne aria-label="Uhrzeit entfernen">${ic("x")}</button>` : ""}</span></label></div>
        <div class="ka-block"><h4>Wiederholung</h4>${seg("fr", RF, v.rep?.freq || "")}${v.rep ? `<div class="ka-rep"><label><span>Alle</span><input type="number" name="int" min="1" max="99" value="${v.rep.interval || 1}" aria-label="Abstand"><span>${RE[v.rep.freq]}</span></label></div>` : ""}</div>
        <div class="ka-block"><h4>Erinnern</h4>${seg("er", [["std", "Zur Fälligkeit"], ["eig", "Eigene"]], v.remind ? "eig" : "std")}${v.remind ? `<div class="ka-stb"></div>` : `<div class="ka-stz">${HK.stufenText(std, ganz)}</div>`}</div>` : ""}
        ${personen().length > 1 ? `<div class="ka-block"><h4>Für wen?</h4><div class="ka-ks">${personen().map((p) => `<button type="button" class="pille ka-k${v.fuer.includes(p.id) ? " an" : ""}" style="--kf:${esc(p.color)}" data-p="${esc(p.id)}" aria-pressed="${v.fuer.includes(p.id)}"><i></i><span data-noi18n>${esc(p.name)}</span></button>`).join("")}</div></div>` : ""}
        ${schalter("wi", "Wichtig", v.wichtig)}<label class="ka-f"><small>Notiz</small><textarea name="notiz" rows="2" maxlength="4000"></textarea></label>
        <p class="ka-fehler" role="alert"></p><div class="ka-fuss">${!x || x.darf ? `<button type="submit" class="pille ka-p gut">${ic("check")}<span>Speichern</span></button>` : ""}${x?.darf ? `<button type="button" class="pille ka-p" data-fertig><span>${x.done ? "Wieder offen" : "Erledigt"}</span></button><button type="button" class="pille ka-p rot" data-lo>${ic("trash")}<span>Löschen</span></button>` : ""}</div>`;
      const N = (n) => $(`[name=${n}]`, F), um = (f) => () => { f(); mal(); }; N("titel").value = v.title; N("notiz").value = v.note; N("titel").oninput = () => (v.title = N("titel").value); N("notiz").oninput = () => (v.note = N("notiz").value);
      $("[data-dat]", F).onclick = um(() => { v.datum = v.datum ? "" : heute(); if (!v.datum) { v.um = ""; v.rep = null; v.remind = null; } }); $("[data-wi]", F).onclick = um(() => (v.wichtig = !v.wichtig));
      if (N("datum")) N("datum").onchange = () => { v.datum = N("datum").value || v.datum; }; if (N("um")) N("um").onchange = um(() => { if (!!N("um").value !== !!v.um) v.remind = null; v.um = N("um").value; }); const oh = $("[data-ohne]", F); if (oh) oh.onclick = um(() => { v.um = ""; v.remind = null; });
      $$("[data-fr]", F).forEach((b) => (b.onclick = um(() => (v.rep = b.dataset.fr ? { freq: b.dataset.fr, interval: 1 } : null)))); if (N("int")) N("int").onchange = () => (v.rep.interval = Math.min(99, Math.max(1, Math.round(+N("int").value) || 1)));
      $$("[data-er]", F).forEach((b) => (b.onclick = um(() => (v.remind = b.dataset.er === "eig" ? v.remind || std.map((s) => ({ ...s })) : null)))); if (v.remind && $(".ka-stb", F)) HK.stufen($(".ka-stb", F), v.remind, ganz, (l) => (v.remind = l));
      $$("[data-p]", F).forEach((b) => (b.onclick = um(() => { const p = b.dataset.p; v.fuer = v.fuer.includes(p) ? v.fuer.filter((y) => y !== p) : [...v.fuer, p]; })));
      const fe = $("[data-fertig]", F), lo = $("[data-lo]", F); if (fe) fe.onclick = async () => { await hake(x); fertig(); }; if (lo) lo.onclick = async () => { if (!confirm(T("Diese Erinnerung in den Papierkorb legen?"))) return; try { await o.post("calendar/aufgabe/loeschen", { id: x.id }); fertig(); } catch (e) { sag(w, e); } };
    }
    F.onsubmit = async (ev) => { ev.preventDefault(); if (!v.title.trim()) return sag(w, "Bitte eingeben, woran erinnert werden soll."); const b = $("[type=submit]", F); b.disabled = true;
      try { const alt = x && JSON.stringify([...x.fuer].sort()) === JSON.stringify([...v.fuer].sort()); await o.post("calendar/aufgabe", { ...(x ? { id: x.id } : {}), title: v.title.trim(), note: v.note, due: v.datum ? v.datum + (v.um ? "T" + v.um : "") : null, repeat: v.rep, remind: v.remind, wichtig: v.wichtig, ...(alt || (!x && !v.fuer.length) ? {} : { fuer: v.fuer }) }); fertig(); } catch (e) { sag(w, e); b.disabled = false; } };
    mal(); if (!x && !c.schmal()) $("[name=titel]", F).focus();
  }

  // ---------- Einladungen ----------
  const ST = { ja: ["Zugesagt", "gut"], nein: ["Abgesagt", "rot"], vielleicht: ["Vielleicht", "gelb"], offen: ["Noch keine Antwort", ""] }, stand = (s) => `<em class="ka-stand ${ST[s]?.[1] || ""}">${ST[s]?.[0] || ST.offen[0]}</em>`;
  const antwort = (s) => `<div class="ka-fuss ka-aw">${[["ja", "Zusagen"], ["vielleicht", "Vielleicht"], ["nein", "Absagen"]].map(([k, t]) => `<button class="pille ka-p${s === k ? " gut" : ""}" data-aw="${k}" aria-pressed="${s === k}"><span>${t}</span></button>`).join("")}</div>`;
  let einTab = "erhalten";
  async function einladungen(zurueck) {
    const w = bl("Einladungen", "Aus der Familie und von außen", `<p class="ka-hin">lädt …</p>`, zurueck), B = $(".ka-ansicht", w); let d; try { d = await o.get("calendar/einladungen"); } catch (e) { return sag(w, e); } if (!w.isConnected) return;
    const L = (a) => d.items.filter((i) => i.art === a), hin = { erhalten: "Du hast keine Einladungen.", gesendet: "Du hast niemanden eingeladen. Das geht beim Anlegen eines Termins unter „Wer ist dabei?“.", selbst: "Hier stehen Termine mit Gästen, deren Einladung du selbst weitergibst." };
    function mal() {
      const l = L(einTab), block = (i) => { const e = richte(i.event), leute = [...(e.familie || []).map((f) => [personen().find((p) => p.id === f.person)?.name || "?", f.st]), ...(e.gaeste || []).map((g) => [g.name || g.mail, g.st])]; return `<article class="ka-ei" data-i="${d.items.indexOf(i)}">${zeileD(e)}${i.art === "erhalten" ? `<p class="ka-hin">${i.vonName || i.von ? `<span>Von</span> <span data-noi18n>${esc(i.vonName || personen().find((p) => p.id === i.von)?.name || "")}</span> · ` : ""}${stand(i.st)}</p>${i.vorbei ? "" : antwort(i.st)}` : `<ul class="ka-leute">${leute.map(([n, s]) => `<li><span data-noi18n>${esc(n)}</span>${stand(s)}</li>`).join("")}</ul>${i.teilen ? `<button class="pille ka-p" data-te>${ic("teilen")}<span>Einladung weitergeben</span></button>` : ""}`}</article>`; };
      B.innerHTML = `${seg("tab", [["erhalten", "Erhalten", d.offen], ["gesendet", "Gesendet"], ["selbst", "Selbst erstellt"]], einTab)}${[["", l.filter((i) => !i.vorbei)], ["Schon vorbei", l.filter((i) => i.vorbei)]].map(([t, x]) => (x.length ? `<section>${t ? `<h4>${t}</h4>` : ""}${x.map(block).join("")}</section>` : "")).join("") || `<p class="ka-hin">${hin[einTab]}</p>`}<p class="ka-fehler" role="alert"></p>`;
      $$("[data-tab]", B).forEach((b) => (b.onclick = () => { einTab = b.dataset.tab; mal(); }));
      $$(".ka-ei", B).forEach((a) => { const i = d.items[+a.dataset.i], e = richte(i.event); $("[data-e]", a).onclick = () => c.zeigTermin(e, () => einladungen(zurueck)); $$("[data-aw]", a).forEach((b) => (b.onclick = async () => { try { await o.post("calendar/einladung", { id: e.id, st: b.dataset.aw }); c.laden(true); einladungen(zurueck); } catch (x) { sag(w, x); } })); const t = $("[data-te]", a); if (t) t.onclick = () => X.teilen([e]); });
    }
    mal();
  }

  // ---------- Kategorien ----------
  function kategorien(zurueck) {
    const w = bl("Kategorien", "Namen und Farben ändern oder eigene anlegen", `<div class="ka-kats"></div>`, zurueck), B = $(".ka-kats", w); let auf = null;
    const tu = async (b) => { try { const r = await o.post("calendar/kategorien", b); st.d.kategorien = r.kategorien; auf = null; mal(); c.laden(true); } catch (e) { sag(w, e); } };
    const farb = (f) => `<div class="ka-farben">${FARBEN.map((x) => `<button type="button" class="${x.toLowerCase() === f.toLowerCase() ? "on" : ""}" style="--kf:${x}" data-c="${x}" aria-label="Farbe"></button>`).join("")}</div>`;
    function mal() {
      sag(w, ""); B.innerHTML = `${(st.d.kategorien || []).map((k) => `<div class="ka-kat" data-k="${esc(k.id)}" style="--kf:${esc(k.color)}"><button class="kn" data-auf aria-expanded="${auf === k.id}"><i></i><b${k.umbenannt ? " data-noi18n" : ""}>${esc(k.name)}</b>${ic("pencil")}</button>${auf === k.id ? `<div class="ka-ke"><input name="n" maxlength="40" value="${esc(k.umbenannt ? k.name : T(k.name))}" aria-label="Name der Kategorie">${farb(k.color)}<div class="ka-fuss"><button class="pille ka-p gut" data-ok><span>Speichern</span></button>${k.eigen ? `<button class="pille ka-p rot" data-lo>${ic("trash")}<span>Löschen</span></button>` : k.umbenannt ? `<button class="pille ka-p" data-lo><span>Zurücksetzen</span></button>` : ""}</div></div>` : ""}</div>`).join("")}
        ${auf === "neu" ? `<div class="ka-kat" data-k=""><div class="ka-ke"><input name="n" maxlength="40" placeholder="Name der Kategorie" aria-label="Name der Kategorie">${farb(FARBEN[(st.d.kategorien || []).length % FARBEN.length])}<div class="ka-fuss"><button class="pille ka-p gut" data-ok><span>Anlegen</span></button></div></div></div>` : `<button class="pille ka-p" data-neu>${ic("plus")}<span>Neue Kategorie</span></button>`}`;
      $$("[data-auf]", B).forEach((b) => (b.onclick = () => { const id = b.closest(".ka-kat").dataset.k; auf = auf === id ? null : id; mal(); })); const n = $("[data-neu]", B); if (n) n.onclick = () => { auf = "neu"; mal(); $("[name=n]", B).focus(); };
      $$(".ka-ke", B).forEach((z) => { const id = z.closest(".ka-kat").dataset.k, k = (st.d.kategorien || []).find((x) => x.id === id); let f = $(".on", z)?.dataset.c || k?.color; $$("[data-c]", z).forEach((b) => (b.onclick = () => { f = b.dataset.c; $$("[data-c]", z).forEach((x) => x.classList.toggle("on", x === b)); }));
        $("[data-ok]", z).onclick = () => { const name = $("[name=n]", z).value.trim(); tu({ ...(id ? { id } : {}), color: f, ...(k && !k.umbenannt && name === T(k.name) ? {} : { name }) }); }; const l = $("[data-lo]", z); if (l) l.onclick = () => { if (!k.eigen || confirm(T("Diese Kategorie löschen? Die Termine bleiben und werden wieder automatisch zugeordnet."))) tu({ id, delete: true }); }; });
    }
    mal();
  }
  // Einem oder mehreren Terminen eine Kategorie geben
  function katWahl(l, zurueck, fertig) {
    const e = l[0], serie = l.length === 1 && !!e.instance; let k = l.every((x) => x.kat === e.kat) ? e.kat : null, alle = false, nur = false;
    const w = bl("Kategorie", l.length === 1 ? e.title : `${l.length} Termine`, `<div class="ka-kw1"></div>`, zurueck), B = $(".ka-kw1", w); if (l.length === 1) $(".bkopf small", w).dataset.noi18n = "";
    function mal() {
      B.innerHTML = `${chips("k", (st.d.kategorien || []).map((x) => [x.id, x.name, x.umbenannt, x.color]), k)}<div class="ka-neuk"><input name="neu" maxlength="40" placeholder="Neue Kategorie" aria-label="Neue Kategorie"><button class="rnd" data-dazu aria-label="Anlegen">${ic("plus")}</button></div>${schalter("alle", "Für alle Termine mit diesem Namen", alle, "auch für künftige")}${serie ? schalter("nur", "Nur für dieses eine Mal", nur, "die anderen Termine der Serie bleiben, wie sie sind") : ""}<div class="ka-fuss"><button class="pille ka-p gut" data-ok${k ? "" : " disabled"}><span>Speichern</span></button><button class="pille ka-p" data-auto><span>Automatisch</span></button></div>`;
      $$("[data-k]", B).forEach((b) => (b.onclick = () => { k = b.dataset.k; mal(); })); $("[data-alle]", B).onclick = () => { alle = !alle; if (alle) nur = false; mal(); }; const n = $("[data-nur]", B); if (n) n.onclick = () => { nur = !nur; if (nur) alle = false; mal(); };
      const tu = async (x) => { try { await o.post("calendar/kategorie", { ids: l.map((y) => y.id), alle, nur, kat: x }); c.laden(true); if (fertig) fertig(x); else schliess(); } catch (y) { sag(w, y); } }; $("[data-ok]", B).onclick = () => tu(k); $("[data-auto]", B).onclick = () => tu(null);
      $("[data-dazu]", B).onclick = async () => { const name = $("[name=neu]", B).value.trim(); if (!name) return; try { const r = await o.post("calendar/kategorien", { name, color: FARBEN[(st.d.kategorien || []).length % FARBEN.length] }); st.d.kategorien = r.kategorien; k = r.id; mal(); } catch (y) { sag(w, y); } };
    }
    mal();
  }

  // ---------- Kalendereinblick ----------
  const EI = { zeit: "diesesjahr", wer: "", von: "", bis: "", auf: null }, EZ = [["heute", "Heute"], ["diesewoche", "Diese Woche"], ["letztewoche", "Letzte Woche"], ["diesermonat", "Dieser Monat"], ["letztermonat", "Letzter Monat"], ["diesesjahr", "Dieses Jahr"], ["letztesjahr", "Letztes Jahr"], ["frei", "Eigener Zeitraum"]];
  const std = (min) => (min < 60 ? `<span>${min} Min.</span>` : `<span>${(min / 60).toLocaleString(lang(), { maximumFractionDigits: min < 6000 ? 1 : 0 })} Std.</span>`), menge = (x) => [x.min || !x.tage ? std(x.min) : "", x.tage ? `<span>${x.tage === 1 ? "1 Tag" : `${x.tage} Tage`}</span>` : ""].filter(Boolean).join(" + "), anz = (n) => `<span>${n === 1 ? "1 Termin" : `${n} Termine`}</span>`;
  async function einblick(zurueck) {
    const w = bl("Kalendereinblick", "Was war los, und wofür ging die Zeit drauf?", `<div class="ka-ezw"></div><div class="ka-eb"><p class="ka-hin">lädt …</p></div>`, zurueck), K = $(".ka-ezw", w), B = $(".ka-eb", w); let nr = 0;
    const kopf = () => { K.innerHTML = `${chips("z", EZ, EI.zeit)}${EI.zeit === "frei" ? zeitraumFelder(EI) : ""}${personen().length > 1 ? chips("w", [["", "Alle"], ...personen().map((x) => [x.id, x.name, 1, x.color])], EI.wer) : ""}`;
      $$("[data-z]", K).forEach((b) => (b.onclick = () => { EI.zeit = b.dataset.z; if (EI.zeit === "frei" && !EI.von) { EI.von = heute().slice(0, 4) + "-01-01"; EI.bis = heute(); } kopf(); los(); })); $$("[data-w]", K).forEach((b) => (b.onclick = () => { EI.wer = b.dataset.w; kopf(); los(); })); for (const n of ["von", "bis"]) { const i = $(`[name=${n}]`, K); if (i) i.onchange = () => { EI[n] = i.value; los(); }; } };
    async function los() {
      const m = ++nr; B.classList.add("laedt"); let r; try { r = await o.get("calendar/einblick?" + q({ zeit: EI.zeit, wer: EI.wer, ...(EI.zeit === "frei" ? { von: EI.von, bis: EI.bis } : {}) })); sag(w, ""); } catch (e) { if (m === nr) { B.innerHTML = ""; sag(w, e); } return; } finally { B.classList.remove("laedt"); }
      if (m !== nr || !w.isConnected) return; const gew = (x) => x.min + x.tage * 480, sum = r.kategorien.reduce((s, x) => s + gew(x), 0) || 1, ev = r.events.map(richte);
      const mal = () => { B.innerHTML = `<p class="ka-esum"><b>${anz(r.gesamt.n)}</b><small>${menge(r.gesamt)} · ${esc(r.von === r.bis ? kurz(r.von) : `${kurz(r.von)} – ${kurz(r.bis)}`)}</small></p>${r.kategorien.length ? `<div class="ka-balken" aria-hidden="true">${r.kategorien.map((x) => `<i style="--kf:${esc(x.color)};flex:${Math.max(.012, gew(x) / sum)}"></i>`).join("")}</div>` : ""}
        ${r.kategorien.map((x) => `<section class="ka-ek" style="--kf:${esc(x.color)}"><button data-ek="${esc(x.id)}" aria-expanded="${EI.auf === x.id}"><i></i><b${x.umbenannt ? " data-noi18n" : ""}>${esc(x.name)}</b><span>${anz(x.n)}<small>${menge(x)}</small></span>${ic("ab")}</button>${EI.auf === x.id ? `<div class="ka-zeilen">${ev.filter((e) => e.kat === x.id).map((e) => `<div class="ka-ez">${zeileD(e)}${e.canEdit || kal(e.cal)?.canEdit ? `<button class="rnd" data-kat="${esc(e.id)}" aria-label="Kategorie ändern" title="Kategorie ändern">${ic("tag")}</button>` : ""}</div>`).join("")}</div>` : ""}</section>`).join("") || `<p class="ka-hin">In diesem Zeitraum war nichts eingetragen.</p>`}
        ${r.erledigt.length ? `<section class="ka-ek" style="--kf:${AUFG}"><button data-ek="_e" aria-expanded="${EI.auf === "_e"}"><i></i><b>Erledigte Erinnerungen</b><span>${r.erledigt.length}</span>${ic("ab")}</button>${EI.auf === "_e" ? r.erledigt.map((x) => `<p class="ka-hin">${esc(kurz(iso(new Date(x.doneAt))))} · <span data-noi18n>${esc(x.title)}</span></p>`).join("") : ""}</section>` : ""}
        ${r.mehr ? `<p class="ka-hin">Es sind sehr viele Termine. Die ältesten fehlen in den Listen, gezählt sind alle.</p>` : ""}<div class="ka-fuss"><button class="pille ka-p" data-kats>${ic("pencil")}<span>Kategorien bearbeiten</span></button>${ev.length ? `<button class="pille ka-p" data-dr>${ic("drucker")}<span>Drucken</span></button>` : ""}</div>`;
        $$("[data-ek]", B).forEach((b) => (b.onclick = () => { EI.auf = EI.auf === b.dataset.ek ? null : b.dataset.ek; mal(); })); const wieder = () => einblick(zurueck), hol = (id) => ev.find((e) => e.id === id);
        $$("[data-e]", B).forEach((b) => (b.onclick = async () => { try { const d = await o.get("calendar/termin?" + q({ id: b.dataset.e })); c.zeigTermin(richte({ ...d.event, cals: hol(b.dataset.e).cals }), wieder); } catch (e) { sag(w, e); } })); $$("[data-kat]", B).forEach((b) => (b.onclick = () => katWahl([hol(b.dataset.kat)], wieder, wieder)));
        $("[data-kats]", B).onclick = () => kategorien(wieder); const d = $("[data-dr]", B); if (d) d.onclick = () => X.drucken(ev, wieder); };
      mal();
    }
    kopf(); los();
  }

  // ---------- Papierkorb ----------
  let korbArt = "";
  async function papierkorb(zurueck) {
    const w = bl("Papierkorb", "Gelöschte Termine und Erinnerungen", `<p class="ka-hin">lädt …</p>`, zurueck), B = $(".ka-ansicht", w), an = new Set(); let d; try { d = await o.get("calendar/papierkorb"); } catch (e) { return sag(w, e); } if (!w.isConnected) return;
    function mal() {
      const l = d.items.filter((i) => !korbArt || i.art === korbArt), offen = l.filter((i) => i.darf);
      B.innerHTML = `${seg("art", [["", "Alles"], ["termin", "Termine"], ["erinnerung", "Erinnerungen"]], korbArt)}${l.length ? `<p class="ka-hin">Antippen zum Auswählen. Nach ${Math.round(d.tage / 30)} Monaten löscht Home Control den Eintrag von selbst.</p><div class="ka-zeilen">${l.map((i) => { const t = i.art === "termin" ? richte({ ...i, id: i.id, place: i.place || "" }) : null; return `<button class="ka-z dat ka-pk${an.has(i.id) ? " gew" : ""}" data-i="${i.id}" aria-pressed="${an.has(i.id)}" style="--kf:${esc(i.color || AUFG)}"${i.darf ? "" : " disabled"}><span class="zt">${t ? `${esc(kurz(t.a))}${zeitKurz(t)}` : i.due ? esc(kurz(i.due.slice(0, 10))) : "–"}</span><i>${an.has(i.id) ? ic("haken") : ""}</i><span class="tx"><b data-noi18n>${esc(i.title)}</b><small>${i.art === "erinnerung" ? `<span>Erinnerung</span>` : `<span data-noi18n>${esc(i.calName || "")}</span>${i.one ? ` · <span>einzelner Termin einer Serie</span>` : i.repeatText ? ` · <span>ganze Serie</span>` : ""}`} · <span>gelöscht</span> ${esc(kurz(iso(new Date(i.at))))}</small></span></button>`; }).join("")}</div>` : `<p class="ka-hin">Der Papierkorb ist leer.</p>`}<p class="ka-fehler" role="alert"></p>
        ${offen.length ? `<div class="ka-fuss ka-fest"><button class="pille ka-p" data-alle><span>${an.size === offen.length ? "Keine auswählen" : "Alle auswählen"}</span></button><button class="pille ka-p gut" data-z${an.size ? "" : " disabled"}>${ic("refresh")}<span>Zurückholen</span></button><button class="pille ka-p rot" data-w${an.size ? "" : " disabled"}>${ic("trash")}<span>Endgültig löschen</span></button></div>` : ""}`;
      $$("[data-art]", B).forEach((b) => (b.onclick = () => { korbArt = b.dataset.art; an.clear(); mal(); })); $$("[data-i]", B).forEach((b) => (b.onclick = () => { const i = b.dataset.i; an.has(i) ? an.delete(i) : an.add(i); const y = $(".ka-ansicht", w).parentNode.scrollTop; mal(); $(".ka-ansicht", w).parentNode.scrollTop = y; }));
      const tu = async (was) => { if (was === "weg" && !confirm(T(an.size === 1 ? "Diesen Eintrag endgültig löschen? Das lässt sich nicht rückgängig machen." : `${an.size} Einträge endgültig löschen? Das lässt sich nicht rückgängig machen.`))) return; $$(".ka-fest button", B).forEach((b) => (b.disabled = true)); let f = ""; try { const r = await o.post("calendar/papierkorb", { ids: [...an], was }); f = r.fehler.join(" "); } catch (e) { f = e.message; } an.clear(); c.laden(true); try { d = await o.get("calendar/papierkorb"); } catch { /* gleich noch einmal */ } mal(); if (f) sag(w, f); };
      const a = $("[data-alle]", B), z = $("[data-z]", B), g = $("[data-w]", B); if (a) { a.onclick = () => { const voll = an.size === offen.length; an.clear(); if (!voll) offen.forEach((i) => an.add(i.id)); mal(); }; z.onclick = () => tu("zurueck"); g.onclick = () => tu("weg"); }
    }
    mal();
  }

  // ---------- Mehrere auswählen ----------
  function auswahl() { if (st.sicht === "jahr") { st.sicht = "liste"; merk("hc_kal_sicht", "liste"); } st.wahl = new Map(); c.geh(st.tag); }
  const ende = () => { st.wahl = null; c.mal(); };
  function waehle(e) { st.wahl.has(e.id) ? st.wahl.delete(e.id) : st.wahl.set(e.id, e); c.mal(); }
  function leiste() {
    let L = $(".ka-leiste", root); if (!st.wahl) { L?.remove(); return; } const n = st.wahl.size, l = [...st.wahl.values()], ev = l.filter((e) => !e.aufgabe);
    if (!L) { L = el(`<div class="ka-leiste hc2 g" role="toolbar" aria-label="Ausgewählte Termine"></div>`); root.append(L); }
    L.innerHTML = `<b>${n === 0 ? "Termine antippen" : `${n} ausgewählt`}</b><div><button class="pille ka-p" data-w="alle"><span>Alle hier</span></button><button class="rnd" data-w="teilen" aria-label="Teilen" title="Teilen"${n ? "" : " disabled"}>${ic("teilen")}</button><button class="rnd" data-w="kat" aria-label="Kategorie ändern" title="Kategorie ändern"${ev.length ? "" : " disabled"}>${ic("tag")}</button><button class="rnd" data-w="drucken" aria-label="Drucken" title="Drucken"${n ? "" : " disabled"}>${ic("drucker")}</button><button class="rnd rot" data-w="weg" aria-label="Löschen" title="Löschen"${n ? "" : " disabled"}>${ic("trash")}</button><button class="rnd" data-w="zu" aria-label="Auswahl beenden" title="Auswahl beenden">${ic("x")}</button></div>`;
    $$("[data-w]", L).forEach((b) => (b.onclick = () => { const f = b.dataset.w; if (f === "zu") ende(); else if (f === "alle") { const [a, z] = c.bereich(), hier = c.termine().filter((e) => e.a <= z && e.b >= a); if (hier.every((e) => st.wahl.has(e.id))) hier.forEach((e) => st.wahl.delete(e.id)); else hier.forEach((e) => st.wahl.set(e.id, e)); c.mal(); } else if (f === "teilen") X.teilen(l); else if (f === "drucken") X.drucken(l); else if (f === "kat") katWahl(ev, null, () => { schliess(); ende(); }); else alleWeg(l); }));
  }
  function alleWeg(l) {
    const auf = l.filter((e) => e.aufgabe?.darf), ev = l.filter((e) => !e.aufgabe && e.canDelete), nicht = l.length - auf.length - ev.length, serie = ev.some((e) => e.instance);
    const w = bl("Ausgewählte löschen", `${l.length} ausgewählt`, `${nicht ? `<p class="ka-hin ka-warn">${nicht === 1 ? "Einen davon darfst du nicht löschen, der bleibt." : `${nicht} davon darfst du nicht löschen, die bleiben.`}</p>` : ""}${serie ? `<p>Darunter sind Termine, die sich wiederholen.</p>` : ""}<p class="ka-hin">Gelöschtes liegt danach noch im Papierkorb und lässt sich zurückholen.</p><div class="ka-fuss">${ev.length + auf.length ? (serie ? `<button class="pille ka-p rot" data-s="one"><span>Nur die ausgewählten Tage</span></button><button class="pille ka-p rot" data-s="all"><span>Die ganzen Serien</span></button>` : `<button class="pille ka-p rot" data-s="one"><span>Ja, löschen</span></button>`) : ""}<button class="pille ka-p" data-nein><span>Abbrechen</span></button></div>`);
    $("[data-nein]", w).onclick = schliess; $$("[data-s]", w).forEach((b) => (b.onclick = async () => { $$("button", w).forEach((x) => (x.disabled = true)); try { let f = []; if (ev.length) f = (await o.post("calendar/event/delete", { ids: ev.map((e) => e.id), scope: b.dataset.s })).fehler || []; if (auf.length) await o.post("calendar/aufgabe/loeschen", { ids: auf.map((e) => e.aufgabe.id) }); schliess(); ende(); c.frisch(); if (f.length) alert(T(f[0])); } catch (e) { sag(w, e); $$("button", w).forEach((x) => (x.disabled = false)); c.laden(true); } }));
  }

  Object.assign(X, { ANS, T, q, bl, sag, chips, seg, schalter, kurz, personen, kal, stand, antwort, zeitraumFelder, zurueckKnopf, datum, ansichten, menue, suche, aufgaben, aufgabe, hake, einladungen, kategorien, katWahl, einblick, papierkorb, auswahl, waehle, leiste, ende });
  return Object.assign(X, HCKalY(c, X));
};
