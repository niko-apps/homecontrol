// Home Control – © 2026 Niko.T (github.com/niko-apps) · MIT-Lizenz
// Wetter-Seite: jetzt, die nächsten 24 Stunden, 16 Tage und jeder Tag Stunde für Stunde (Daten: Open-Meteo über /wx).
// Läuft in der Weboberfläche und auf dem Wand-Tablet:  wxPage(kasten, { load, post })   post fehlt = Orte nur ansehen
"use strict";
(() => {
  const esc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]);
  const de = (n, d = 1) => (n == null ? "–" : Number(n).toLocaleString("de-DE", { maximumFractionDigits: d }));
  const pad = (n) => String(n).padStart(2, "0");
  const T = (s) => (typeof HC_I18N === "object" ? HC_I18N.t(s) : s);
  const lang = () => document.documentElement.lang || "de";

  // ---------- Wetterbilder: vorgerechnete Teile (Ordner wetter/), hier zusammengesetzt und bewegt ----------
  const DEFS = `<svg width="0" height="0" style="position:absolute" aria-hidden="true"><defs>
  <radialGradient id="xSun"><stop offset="0" stop-color="#ffd84a" stop-opacity=".95"/><stop offset=".4" stop-color="#ffae2b" stop-opacity=".5"/><stop offset=".7" stop-color="#ff8a1c" stop-opacity=".16"/><stop offset="1" stop-color="#ff7a10" stop-opacity="0"/></radialGradient>
  <linearGradient id="xRay" x1="0" y1="0" x2="1" y2="0"><stop offset="0" stop-color="#ffd65a" stop-opacity="0"/><stop offset=".25" stop-color="#ffd65a" stop-opacity=".85"/><stop offset="1" stop-color="#ff9a1f" stop-opacity="0"/></linearGradient>
  <radialGradient id="xMo"><stop offset="0" stop-color="#cfdcff" stop-opacity=".5"/><stop offset="1" stop-color="#9db4ff" stop-opacity="0"/></radialGradient>
  <radialGradient id="xBl"><stop offset="0" stop-color="#ffe27a" stop-opacity=".75"/><stop offset="1" stop-color="#ffb300" stop-opacity="0"/></radialGradient>
  <linearGradient id="xDrop" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#d6f0ff"/><stop offset=".5" stop-color="#6fc0ff"/><stop offset="1" stop-color="#2a86ee"/></linearGradient></defs></svg>`;
  const teil = (n, x, y, w, k = "") => `<image class="${k}" href="wetter/${n}.webp" x="${x - w / 2}" y="${y - w / 2}" width="${w}" height="${w}"/>`;
  const sun = (x, y, r) => `<circle class="wx-gl" cx="${x}" cy="${y}" r="${r * 2.5}" fill="url(#xSun)"/><g class="wx-ray" style="transform-origin:${x}px ${y}px">${Array.from({ length: 12 }, (_, i) => `<path d="M${r * .9} 0 L${r * (i % 2 ? 1.75 : 2.2)} -.01 L${r * .9} ${r * .3}z" transform="translate(${x} ${y}) rotate(${i * 30})" fill="url(#xRay)"/>`).join("")}</g>${teil("sonne", x, y, r * 3.9)}`;
  const moon = (x, y, r) => `<circle cx="${x}" cy="${y}" r="${r * 1.9}" fill="url(#xMo)"/>${teil("mond", x, y, r * 2.75)}`;
  const cloud = (x, y, k, g = "wolke", lauf = "") => `<g class="wx-cl ${lauf}">${teil(g, x, y, 54 * k)}</g>`;
  const TR = "M0 0C-1.1 3.2-3 5-3 7.4a3 3 0 0 0 6 0C3 5 1.1 3.2 0 0z";
  const drops = (n, k = 1) => Array.from({ length: n }, (_, i) => { const x = 32 + (i - (n - 1) / 2) * (n > 4 ? 6.2 : 8.5) + 1, y = 41 + (i % 2) * 4; return `<g class="wx-dr" style="animation-delay:${-i * .37}s"><path d="${TR}" transform="translate(${x} ${y}) rotate(14) scale(${k})" fill="url(#xDrop)"/></g>`; }).join("");
  const flakes = [20, 32, 44].map((x, i) => `<g class="wx-dr sn" style="animation-delay:${-i * .8}s">${teil("flocke", x, 49 + (i % 2) * 5, 11)}</g>`).join("");
  function icon(c, n, z = 40, still) {
    const himmel = (x, y, r) => (n ? moon(x, y, r) : sun(x, y, r));
    const b = c === 0 ? himmel(32, 32, n ? 19 : 14) : c === 1 ? himmel(27, 26, n ? 15 : 12) + cloud(41, 43, .72) : c === 2 ? himmel(22, 21, n ? 13 : 10.5) + cloud(36, 38, 1.02)
      : c === 3 ? cloud(23, 25, .8, "wolke_grau", "rw") + cloud(35, 37, 1.06) : c === 4 ? himmel(20, 18, n ? 11 : 9) + cloud(35, 28, .98) + drops(3)
      : c === 5 ? cloud(32, 27, 1.1, "wolke_grau") + drops(3) : c === 7 ? cloud(24, 21, .8, "wolke_grau", "rw") + cloud(33, 27, 1.1, "wolke_dunkel") + drops(5, 1.05)
      : c === 6 ? cloud(32, 26, 1.1) + flakes : c === 8 ? cloud(24, 20, .82, "wolke_grau", "rw") + cloud(33, 26, 1.1, "wolke_dunkel") + `<g class="wx-bolt"><circle cx="33" cy="47" r="15" fill="url(#xBl)"/>${teil("blitz", 33, 47, 29)}</g>` + drops(2).replace(/translate\((\S+) /g, (_, x) => `translate(${+x < 32 ? +x - 9 : +x + 9} `)
      : c === 10 ? cloud(32, 24, .9, "wolke_grau") + `<g class="wx-nb">${teil("nebel", 30, 42, 54)}</g><g class="wx-nb rw">${teil("nebel", 35, 51, 48)}</g>`
      : himmel(20, 18, n ? 11 : 9) + cloud(36, 28, .95) + `<g class="wx-wi" fill="none" stroke="#eaf3ff" stroke-width="2.4" stroke-linecap="round"><path d="M8 46h33q6 0 6-4.5t-5-4"/><path d="M14 53h36q6 0 6 4.5t-5 4"/></g>`;
    return `<svg class="wx-i${still ? " ruhig" : ""}" width="${z}" height="${z}" viewBox="0 0 64 64" aria-hidden="true">${b}</svg>`;
  }
  // kleine Zeichen vor den Werten
  const klein = { regen: `<path d="M12 2.5C9.5 7.5 5.5 10.5 5.5 15a6.5 6.5 0 0 0 13 0c0-4.5-4-7.5-6.5-12.5z" fill="url(#xDrop)"/>`, mm: `<path d="M6 4h12l-1.3 15.2a2 2 0 0 1-2 1.8H9.3a2 2 0 0 1-2-1.8z" fill="rgba(255,255,255,.14)" stroke="#d9ecff" stroke-width="1.5"/><path d="M6.9 12c2-1.400 3.400 1 5.1 0s3-1 5.1 0l-.7 7a1.3 1.3 0 0 1-1.3 1.2H8.9A1.3 1.3 0 0 1 7.600 19z" fill="url(#xDrop)"/>`, sonne: `<image href="wetter/sonne.webp" x="-6" y="-6" width="36" height="36"/>`, wind: `<g fill="none" stroke="#d5f3ec" stroke-width="1.9" stroke-linecap="round"><path d="M3 9h11.5a3 3 0 1 0-3-3"/><path d="M3 13h16a3 3 0 1 1-3 3"/><path d="M3 17h8a2.5 2.5 0 1 1-2.5 2.5"/></g>`, feucht: `<path d="M9 3C7 7 4 9.5 4 13a5 5 0 0 0 10 0C14 9.5 11 7 9 3z" fill="url(#xDrop)"/><path d="M17 10c-1.3 2.7-3 4.1-3 6.3a3 3 0 0 0 6 0c0-2.2-1.7-3.600-3-6.3z" fill="#9fd6ff"/>`, blume: `<g fill="#ffd76a">${[0, 60, 120, 180, 240, 300].map((a) => `<ellipse cx="12" cy="6" rx="2.9" ry="4" transform="rotate(${a} 12 12)"/>`).join("")}</g><circle cx="12" cy="12" r="3" fill="#ff9a3c"/>`, luft: `<image href="wetter/wolke.webp" x="-2" y="-1" width="28" height="28"/>` };
  const zch = (n, z = 22) => `<svg class="wx-k" width="${z}" height="${z}" viewBox="0 0 24 24" aria-hidden="true">${klein[n]}</svg>`;
  const arrow = (d, z = 20) => `<svg class="wx-ar" width="${z}" height="${z}" viewBox="0 0 26 26" aria-hidden="true"><circle cx="13" cy="13" r="11.5" fill="none" stroke="rgba(255,255,255,.28)" stroke-width="1.5"/><polygon points="13,4 17.5,19 13,15.5 8.5,19" fill="#fff" transform="rotate(${(d + 180) % 360} 13 13)"/></svg>`;
  const WIND = ["Nord", "Nordost", "Ost", "Südost", "Süd", "Südwest", "West", "Nordwest"], wdir = (d) => WIND[Math.round(d / 45) % 8];
  const COND = ["sunny", "sunny", "partlycloudy", "cloudy", "rainy", "rainy", "snowy", "pouring", "lightning-rainy", "windy", "fog"];
  const LICHT = ["#ffb84d", "#ffb84d", "#ffc98a", "#a9b8c9", "#6fb9ff", "#6fb9ff", "#d8ecff", "#4c9dff", "#a48bff", "#8fe0d6", "#c3ccd4"];

  // Ein kurzer Satz, was man heute wissen muss (Regen, Frost, Hitze, Sturm) – aus den Zahlen gerechnet
  function tip(o) {
    const n = o.now, D = o.days[0]; if (!n || !D) return "";
    const h0 = +n.time.slice(11, 13), rest = [...D.hrs.slice(h0), ...(o.days[1]?.hrs.slice(0, Math.max(0, h0 - 12)) || [])].slice(0, 12), at = (f) => { const i = rest.findIndex(f); return i < 0 ? null : (h0 + i) % 24; };
    const storm = at((x) => x.g >= 62), snow = at((x) => x.c === 6), rain = at((x) => x.mm >= .2 && x.rp >= 45), wet = n.mm > 0 || [4, 5, 7, 8].includes(n.c);
    if (storm != null) return `Ab ${pad(storm)} Uhr stürmisch – Lose Sachen reinholen.`;
    if (n.c === 6 || snow != null) return n.c === 6 ? "Es schneit – zieh warme Schuhe an." : `Ab ${pad(snow)} Uhr Schnee.`;
    if (wet) return "Nimm einen Schirm mit.";
    if (rain != null) return `Ab ${pad(rain)} Uhr Regen – denk an den Schirm.`;
    if (n.feel <= 0 || Math.min(...rest.map((x) => x.t)) <= 0) return "Es wird frostig – zieh dich warm an.";
    if (D.hi >= 30) return "Heute wird es heiß – trink genug.";
    if (D.uv >= 6 && h0 < 17) return "Starke Sonne – denk an Sonnencreme.";
    return n.night ? "Eine ruhige Nacht." : D.sun >= 5 ? "Ein schöner Tag für draußen." : "Trocken – kein Schirm nötig.";
  }

  const pr = (v) => (v == null ? "–" : v + " %"), tage = (d) => (typeof d === "string" ? new Date(d) : d);
  function hours(list, sel) {   // Stunden-Band
    return `<div class="wx-band"><div class="wx-hrs">
      ${list.map((x, i) => `<button class="wx-h${sel === i ? " on" : ""}" data-h="${i}"><small>${x.lbl || pad(+x.time.slice(11, 13)) + ":00"}</small>${icon(x.c, x.night, 56, 1)}<b>${x.t}°</b><span class="r${x.rp >= 30 ? " an" : ""}">${zch("regen", 13)}${pr(x.rp)}</span><span class="m${x.mm ? " an" : ""}">${x.mm ? de(x.mm) + " mm" : "–"}</span><span class="w">${arrow(x.dir, 16)} ${x.ws}</span></button>`).join("")}</div></div>`;
  }
  const tile = (l, v, c = "", z = "") => `<div class="wx-t ${c}">${z ? zch(z, 26) : ""}<small>${l}</small><b>${v}</b></div>`;
  const hourTiles = (x) => `<div class="wx-ts">${tile("Temperatur", x.t + " °C", "s") + tile("Gefühlt", x.feel + " °C") + tile("Regenrisiko", pr(x.rp), "r", "regen") + tile("Niederschlag", de(x.mm) + " mm", "r", "mm") + tile("Sonne", x.sm + " min", "s", "sonne") + tile("Wind", `${arrow(x.dir, 22)} ${x.ws} km/h`, "", "wind") + tile("Böen", x.g + " km/h", "", "wind") + tile("Luftfeuchte", x.hu + " %", "", "feucht") + tile("Bewölkung", x.cl + " %", "", "luft") + tile("Taupunkt", x.dew + " °C") + tile("Luftdruck", de(x.p, 0) + " hPa")}</div>`;
  // Warnungen (Deutscher Wetterdienst), Pollen und Luft
  const wzeit = (s) => (s ? tage(s).toLocaleString(lang(), { weekday: "short", hour: "2-digit", minute: "2-digit" }) : "");
  // Der Wetterdienst liefert Warnungen auf Deutsch und Englisch
  const warn = (L) => (L || []).map((w) => (HC_LANG === "de" || !w.titleEn ? w : { ...w, title: w.titleEn, text: w.textEn || w.text, tip: w.tipEn || w.tip })).map((w) => `<details class="wx-warn w${w.level}"><summary><i>${typeof HCHome === "object" ? HCHome.ic("alert") : "!"}</i><span><b>${esc(w.title)}</b><small>${w.from ? `${wzeit(w.from)}${w.to ? " – " + wzeit(w.to) : ""}` : ""}</small></span><em></em></summary><p>${esc(w.text)}</p>${w.tip ? `<p>${esc(w.tip)}</p>` : ""}<small>Deutscher Wetterdienst</small></details>`).join("");
  const PST = ["keine", "schwach", "mittel", "stark"], AQ = (q) => (q == null ? null : q < 20 ? ["Sehr gut", 0] : q < 40 ? ["Gut", 0] : q < 60 ? ["Mäßig", 1] : q < 80 ? ["Schlecht", 2] : ["Sehr schlecht", 3]);
  const pollen = (d) => { const L = d.pollen; if (!L?.length) return `<p class="wx-stand">Für diesen Tag gibt es noch keine Pollen-Vorhersage (nur für die nächsten Tage).</p>`; const da = L.filter((x) => x.level).sort((a, b) => b.level - a.level), ruhe = L.filter((x) => !x.level); return `<div class="wx-pol">${da.map((x) => `<div class="wx-p p${x.level}">${zch("blume", 26)}<b>${esc(x.name)}</b><span>${PST[x.level]}</span><i>${"<u></u>".repeat(3)}</i></div>`).join("") || `<div class="wx-p">${zch("blume", 26)}<b>Keine Pollen</b><span>Allergiker können durchatmen.</span></div>`}</div>${da.length && ruhe.length ? `<p class="wx-stand"><span>Keine Belastung:</span> ${ruhe.map((x) => esc(T(x.name))).join(", ")}</p>` : ""}`; };
  const luft = (d) => { const a = AQ(d.aqi); return a ? tile("Luftqualität", `<span class="wx-aq a${a[1]}">${a[0]}</span>`, "", "luft") : ""; };

  window.wxTip = tip; window.wxIcon = icon; window.wxDefs = () => { if (!document.getElementById("xSun")) document.body.insertAdjacentHTML("beforeend", DEFS); };
  window.wxLicht = (c) => LICHT[c] || LICHT[3];
  window.wxPage = function (root, { load, post } = {}) {
    wxDefs();
    const st = { d: null, fav: false, pl: 0, day: -1, hour: -1, nh: 0, at: 0 };
    const dn = (s, long) => new Date(s + "T12:00").toLocaleDateString(lang(), long ? { weekday: "long", day: "numeric", month: "long" } : { weekday: "short", day: "numeric", month: "numeric" });
    function draw() {
      const P = st.d?.places || [], TX = st.d?.texts || []; if (st.pl >= P.length) st.pl = 0;
      const o = P[st.pl];
      const I = (n) => (typeof HCHome === "object" ? HCHome.ic(n) : ""), L = P.filter((p) => !p.home);
      const tabs = `<div class="wx-orte g" role="tablist" aria-label="Ort wählen">${P.map((p, i) => `<button class="pille${i === st.pl ? " on" : ""}" role="tab" aria-selected="${i === st.pl}" data-pl="${i}">${p.now ? icon(p.now.c, p.now.night, 26, 1) : ""}<span>${esc(p.home ? T(p.name) : p.name)}</span>${p.now ? `<em>${Math.round(p.now.t)}°</em>` : ""}</button>`).join("")}${post ? `<button class="pille plus${st.fav ? " an" : ""}${L.length ? " hat" : ""}" data-add aria-label="Lieblingsorte bearbeiten" aria-expanded="${!!st.fav}">${I("star")}<span>${L.length ? "Lieblingsorte" : "Ort hinzufügen"}</span></button>` : ""}</div>${post && st.fav ? `<article class="g wx-karte wx-fav"><div class="wx-fk"><h3>Lieblingsorte</h3><button class="rnd" data-favzu aria-label="Schließen">${I("x")}</button></div>
        <input type="search" placeholder="Ort suchen, z. B. Köln oder Thessaloniki" aria-label="Ort suchen" autocomplete="off" enterkeyhint="search"><div class="wx-res" aria-live="polite"></div>
        <div class="lkliste">${L.map((p, i) => `<div class="lkz g" data-ort="${esc(p.id)}"><i>${p.now ? icon(p.now.c, p.now.night, 34, 1) : ""}</i><div><b>${esc(p.name)}</b><small>${esc(p.region)}</small></div>${p.now ? `<em>${Math.round(p.now.t)}°</em>` : ""}<button class="rnd" data-r="-1" aria-label="Nach oben"${i ? "" : " disabled"}>${I("auf")}</button><button class="rnd" data-r="1" aria-label="Nach unten"${i < L.length - 1 ? "" : " disabled"}>${I("ab")}</button><button class="rnd" data-weg aria-label="Entfernen">${I("x")}</button></div>`).join("") || `<p class="wx-stand">Noch kein Lieblingsort gespeichert. Suche oben einen Ort und tippe ihn an.</p>`}</div></article>` : ""}`;
      if (!o || o.error || !o.days?.length) { root.innerHTML = tabs + `<article class="g wx-karte"><p>${!st.d ? "Wetter wird geladen …" : o ? esc(o.name) + ": " + esc(o.error || "keine Daten") : "Für „Zuhause“ fehlt in Home Assistant der Standort (Einstellungen → System → Allgemein)."}</p></article>`; return wire(); }
      const D = o.days, n = o.now, h0 = n ? +n.time.slice(11, 13) : new Date().getHours(), d0 = n ? Math.max(0, D.findIndex((x) => x.date === n.time.slice(0, 10))) : 0;
      const cur = n || { ...D[d0].hrs[h0], time: D[d0].date + "T" + pad(h0) + ":00" }, hr = D[d0].hrs[h0], today = D[d0];
      const next = D.slice(d0, d0 + 3).flatMap((x) => x.hrs).slice(h0, h0 + 25).map((x, i) => ({ ...x, ...(i === 0 && n ? { t: Math.round(n.t), c: n.c, night: n.night, lbl: T("Jetzt") } : {}) })); st.next = next;
      const days = D.slice(d0), pw = (x) => Math.max(0, ...(x.pollen || []).map((q) => q.level));
      const txt = cur.night && cur.c <= 1 ? "Klar" : TX[cur.c];
      root.innerHTML = tabs + warn(o.warn) + `
      <article class="g wx-karte wx-jetzt" data-c="${COND[cur.c]}"><div class="licht"></div>${o.home ? "" : `<h2 class="wx-ort">${esc(o.name)}<small>${esc(o.region)}${o.region ? " · " : ""}<span>Ortszeit</span> ${uhr(o.tz)}</small></h2>`}
        <div class="wx-gross"><div class="wx-gr">${de(cur.t)}<sup>°</sup></div>${icon(cur.c, cur.night, 210)}<div class="wx-was"><b>${txt}</b><span><em>Gefühlt</em> ${cur.feel}°</span><span>Heute ${today.lo}° bis ${today.hi}°</span><p class="wx-tipp">${tip(o)}</p></div></div>
        <div class="wx-ts">${tile("Regenrisiko", pr(today.rp), "r", "regen")}${tile("Niederschlag", de(today.mm) + " mm", "r", "mm")}${tile("Sonne heute", de(today.sun) + " h", "s", "sonne")}${tile("Wind", `${arrow(cur.dir, 22)} ${cur.ws} km/h`, "", "wind")}${tile("Böen", cur.g + " km/h", "", "wind")}${tile("Luftfeuchte", cur.hu + " %", "", "feucht")}${tile("Bewölkung", cur.cl + " %", "", "luft")}${luft(today)}${tile("UV-Index", today.uv, "s", "sonne")}${tile("Luftdruck", de(cur.p, 0) + " hPa")}${tile("Sonnenaufgang", today.rise, "s")}${tile("Sonnenuntergang", today.set, "s")}</div>
        <p class="wx-stand"><span>Gemessen und berechnet für</span> ${esc(o.home ? T(o.name) : o.name)} · <span>Stand</span> ${cur.time.slice(11, 16)} · Open-Meteo</p></article>
      ${st.d.hours === "oben" ? `<article class="g wx-karte"><h3>Die nächsten 24 Stunden</h3>${hours(next, st.nh)}${hourTiles(next[st.nh] || next[0])}</article>` : ""}
      <h3 class="wx-h3">${days.length} Tage im Voraus<small>Tag antippen: Stunden und alle Werte</small></h3>
      <div class="wx-gitter">${days.map((x, i) => `<button class="wx-tk g${st.day === i ? " offen" : ""}" data-day="${i}" aria-expanded="${st.day === i}"><b>${i === 0 ? "Heute" : i === 1 ? "Morgen" : dn(x.date)}</b>${icon(x.c, 0, 104)}<span class="gr"><strong>${x.hi}°</strong><em>${x.lo}°</em></span><span class="z r${x.rp >= 30 || x.mm >= 1 ? " an" : ""}">${zch("regen", 19)}${pr(x.rp)}<small>${x.mm ? de(x.mm) + " mm" : "trocken"}</small></span><span class="z s">${zch("sonne", 19)}${de(x.sun)} h<small>Sonne</small></span><span class="z w">${zch("wind", 19)}${x.wind}<small>km/h</small></span>${pw(x) > 1 ? `<span class="wx-pz p${pw(x)}">${zch("blume", 15)}Pollen</span>` : ""}</button>`).join("")}</div>
      <article class="g wx-karte"><h3>Pollen heute</h3>${pollen(today)}<p class="wx-stand">Vorhersage: Copernicus über Open-Meteo</p></article>
      ${post ? `<article class="g wx-karte wx-takt"><h3>Wetter aktualisieren</h3><div class="wx-min">${[1, 5, 10, 15, 30, 60].map((m) => `<button class="pille g${m === st.d.every ? " on" : ""}" data-min="${m}">${m} min</button>`).join("")}<label class="pille g${[1, 5, 10, 15, 30, 60].includes(st.d.every) ? "" : " on"}"><input type="number" min="1" max="1440" inputmode="numeric" value="${st.d.every}" aria-label="Eigene Minuten"><span>min</span></label></div><p class="wx-stand">Neue Messwerte liefert der Wetterdienst etwa alle 15 Minuten. Vorhersage und Warnungen können sich auch dazwischen ändern.</p></article>
      <article class="g wx-karte wx-takt"><h3>Wo sollen die nächsten 24 Stunden stehen?</h3><div class="wx-min">${[["tag", "Beim Antippen eines Tages"], ["oben", "Immer oben"]].map(([k, n]) => `<button class="pille g${st.d.hours === k ? " on" : ""}" data-wo="${k}">${n}</button>`).join("")}</div></article>` : ""}`;
      const j = root.querySelector(".wx-jetzt"); j.style.setProperty("--lc", LICHT[cur.c]); j.style.setProperty("--lo", cur.night ? .45 : .8);
      if (typeof weatherFx === "function") weatherFx(j, cur.night && cur.c <= 1 ? "clear-night" : COND[cur.c]);
      if (st.day >= 0 && days[st.day]) { const G = root.querySelector(".wx-gitter"), K = [...G.children], sp = getComputedStyle(G).gridTemplateColumns.split(" ").length, e = document.createElement("div"); e.innerHTML = dayBox(days[st.day], st.day, TX, next); const m = e.firstElementChild; m.style.setProperty("--pf", ((st.day % sp + .5) / sp) * 100 + "%"); K[Math.min(K.length, (Math.floor(st.day / sp) + 1) * sp) - 1].after(m); st.sp = sp; }
      wire();
    }
    function dayBox(x, i, TX, next) {   // Heute: die nächsten 24 Stunden ab jetzt, sonst der ganze Tag
      const L = i ? x.hrs : next, H = x.hrs, part = (t, a, b) => { const l = H.slice(a, b), m = l[Math.floor(l.length / 2)], w = l.reduce((q, y) => ([4, 5, 6, 7, 8].includes(y.c) && y.c > (q?.c ?? 0) ? y : q), null) || m, rp = l.map((y) => y.rp).filter((y) => y != null); return `<div class="wx-teil"><small>${t}</small>${icon(w.c, m.night, 84)}<b>${Math.min(...l.map((y) => y.t))}° / ${Math.max(...l.map((y) => y.t))}°</b><span class="r">${zch("regen", 15)}${rp.length ? Math.max(...rp) + " %" : "–"} · ${de(l.reduce((q, y) => q + y.mm, 0))} mm</span><span class="w">${zch("wind", 15)}${Math.max(...l.map((y) => y.ws))} km/h</span></div>`; };
      return `<section class="wx-mehr" aria-label="${dn(x.date, 1)}"><div class="wx-mk">${icon(x.c, 0, 92)}<div><h4>${dn(x.date, 1)}</h4><p>${TX[x.c]} · ${x.lo}° / ${x.hi}°</p></div><button class="rnd" data-zu aria-label="Schließen">✕</button></div><h5>${i ? "Stunde für Stunde" : "Die nächsten 24 Stunden"}</h5>${hours(L, st.hour)}${L[st.hour] ? hourTiles(L[st.hour]) : `<p class="wx-stand">Eine Stunde antippen zeigt alle Werte.</p>`}<h5>Der Tag im Überblick</h5><div class="wx-teile">${part("Nacht", 0, 6)}${part("Vormittag", 6, 12)}${part("Nachmittag", 12, 18)}${part("Abend", 18, 24)}</div>
        <div class="wx-ts">${tile("Regenrisiko", pr(x.rp), "r", "regen")}${tile("Niederschlag", de(x.mm) + " mm", "r", "mm")}${tile("Sonne", de(x.sun) + " h", "s", "sonne")}${tile("Wind", `${arrow(x.dir, 22)} ${x.wind} km/h`, "", "wind")}${tile("Böen", x.gust + " km/h", "", "wind")}${tile("Luftfeuchte", x.hum + " %", "", "feucht")}${tile("UV-Index", x.uv, "s", "sonne")}${luft(x)}${tile("Sonnenaufgang", x.rise, "s")}${tile("Sonnenuntergang", x.set, "s")}</div>
        ${x.pollen?.length ? `<h5>Pollen</h5>${pollen(x)}` : ""}</section>`;
    }
    const uhr = (z) => { try { return new Date().toLocaleTimeString("de-DE", { timeZone: z, hour: "2-digit", minute: "2-digit" }); } catch { return ""; } };
    const keep = (f) => { const y = scrollY, l = [...root.querySelectorAll(".wx-band")].map((b) => b.scrollLeft); f(); root.querySelectorAll(".wx-band").forEach((b, i) => { if (l[i]) b.scrollLeft = l[i]; }); scrollTo(0, y); };
    function wire() {
      root.querySelectorAll(".wx-band,.wx-orte").forEach((b) => dragBand(b));
      root.querySelectorAll("[data-pl]").forEach((b) => (b.onclick = () => { st.pl = +b.dataset.pl; st.day = st.hour = -1; st.nh = 0; st.fav = false; draw(); scrollTo(0, 0); }));
      root.querySelectorAll("[data-day]").forEach((b) => (b.onclick = () => { const d = +b.dataset.day; st.day = st.day === d ? -1 : d; st.hour = -1; const y = b.getBoundingClientRect().top; keep(draw); const nb = root.querySelector(`[data-day="${d}"]`); scrollBy(0, nb.getBoundingClientRect().top - y); }));
      root.querySelectorAll("[data-h]").forEach((b) => (b.onclick = () => { if (b.closest(".wx-mehr")) st.hour = +b.dataset.h; else st.nh = +b.dataset.h; keep(draw); }));
      const zu = root.querySelector("[data-zu]"); if (zu) zu.onclick = () => { st.day = st.hour = -1; keep(draw); };
      const takt = async (m) => { try { const r = await post({ action: "every", minutes: m }); st.d.every = r.every; keep(draw); } catch (e) { alert(e.message); } };
      root.querySelectorAll("[data-wo]").forEach((b) => (b.onclick = async () => { try { st.d.hours = (await post({ action: "hours", where: b.dataset.wo })).hours; st.nh = 0; const y = b.getBoundingClientRect().top; keep(draw); scrollBy(0, root.querySelector(`[data-wo="${b.dataset.wo}"]`).getBoundingClientRect().top - y); } catch (e) { alert(e.message); } }));
      root.querySelectorAll("[data-min]").forEach((b) => (b.onclick = () => takt(+b.dataset.min))); const eig = root.querySelector(".wx-min input"); if (eig) eig.onchange = () => takt(eig.value);
      const on = root.querySelector(".wx-orte .on"), leiste = on?.parentElement; if (on && (on.offsetLeft < leiste.scrollLeft || on.offsetLeft + on.offsetWidth > leiste.scrollLeft + leiste.clientWidth)) leiste.scrollLeft = on.offsetLeft - 40;
      const add = root.querySelector("[data-add]"), box = root.querySelector(".wx-fav"); if (!add) return;
      const fertig = () => { st.fav = false; keep(draw); }; add.onclick = () => { if (st.fav) return fertig(); st.fav = true; draw(); scrollTo(0, 0); root.querySelector(".wx-fav input").focus(); };
      if (!box) return; const inp = box.querySelector("input"), res = box.querySelector(".wx-res"), sag = (t) => { res.textContent = T(t); }; let t, nr = 0; box.querySelector("[data-favzu]").onclick = fertig;
      const neu = async (id) => { const d = await load(); st.d = d; st.at = Date.now(); st.pl = Math.max(0, d.places.findIndex((p) => p.id === id)); st.day = st.hour = -1; st.nh = 0; draw(); };
      const jetzt = () => st.d.places[st.pl]?.id, tu = (f) => async () => { try { await f(); } catch (e) { sag(e.message); } };
      box.querySelectorAll("[data-ort]").forEach((z) => { const id = z.dataset.ort;
        z.querySelector("[data-weg]").onclick = tu(async () => { const a = jetzt(); await post({ action: "remove", id }); await neu(a === id ? "home" : a); });
        z.querySelectorAll("[data-r]").forEach((b) => (b.onclick = tu(async () => { const f = [...box.querySelectorAll("[data-ort]")].map((x) => x.dataset.ort), i = f.indexOf(id), k = i + +b.dataset.r; [f[i], f[k]] = [f[k], f[i]]; await post({ action: "order", ids: f }); await neu(jetzt()); }))); });
      const such = async () => { const q = inp.value.trim(), n = ++nr; if (q.length < 2) return sag(""); try { const r = await post({ action: "search", q }); if (n !== nr) return; res.innerHTML = "";
        for (const x of r.results) { const b = document.createElement("button"); b.innerHTML = `<b>${esc(x.name)}</b> <small>${esc(x.region)}</small>`; b.onclick = tu(async () => { const a = await post({ action: "add", ...x }); await neu(a.places[a.places.length - 1].id); }); res.append(b); }
        if (!r.results.length) sag("Nichts gefunden. Gib den Namen des Ortes ein, z. B. Zandvoort."); } catch (e) { if (n === nr) sag(e.message); } };
      inp.oninput = () => { clearTimeout(t); t = setTimeout(such, 350); }; inp.onkeydown = (e) => { if (e.key === "Enter") { clearTimeout(t); such(); } };
    }
    async function refresh() { try { st.d = await load(); st.at = Date.now(); } catch (e) { if (!st.d) { root.innerHTML = `<article class="g wx-karte"><p>${esc(e.message)}</p></article>`; return; } } if (!root.querySelector(".wx-fav input:focus,.wx-min input:focus")) { const auf = [...root.querySelectorAll(".wx-warn")].map((x) => x.open); keep(draw); root.querySelectorAll(".wx-warn").forEach((x, i) => (x.open = !!auf[i])); } }
    if (!st.d) draw(); addEventListener("resize", () => { const G = root.querySelector(".wx-gitter"); if (st.day >= 0 && G?.offsetWidth && getComputedStyle(G).gridTemplateColumns.split(" ").length !== st.sp) keep(draw); });
    return { refresh, show: () => { if (Date.now() - st.at > (st.d?.every || 5) * 60_000 - 3000) refresh(); }, stale: () => Date.now() - st.at > (st.d?.every || 5) * 60_000 - 3000 };
  };
})();
