// Home Control – © 2026 Niko.T (github.com/niko-apps) · MIT-Lizenz
// Karten bewegen und wieder festsetzen (Startseite und Kameras).
//   HCOrdnen.an({ raster, karten: () => [Elemente], hinweis, anzeige, fertig(fuer), zuruecksetzen(fuer), zurueck(), groesse?, weg?(karte), dazu?() })
// Solange „bewegen“ an ist, liegt über jeder Karte eine Deckfläche: Nichts wird aus Versehen geschaltet.
// Ziehen: Maus überall auf der Karte, Finger am Griff sofort, sonst nach kurzem Halten. Kanten ziehen ändert die Größe (nur mit groesse).
"use strict";

// ---------- Inhalt einer Karte an ihre Größe anpassen ----------
// Breite Karte („quer“): Bild links, Bedienung rechts, Knöpfe brechen untereinander um. Hohe Karte („hochk“): Bild in der Mitte, Knöpfe nebeneinander darunter.
// Schrift und Knöpfe werden mit --z größer oder kleiner. Reicht der Platz trotzdem nicht, fällt das Unwichtigste zuerst weg (Klasse „wegk“).
window.HCMasse = (() => {
  const WEG = [".alben", ".hinw", ".boxen", ".temp small", ".zeit", ".chips:not(.vier)", ".unten .chips", ".laut", ".reg", ".ak", ".vier", ".temp", ".unten", ".titel small"], RAND = ["canvas", "licht", "streif", "eigenbild", "zdeck"];
  const istBild = (e) => e.tagName === "CANVAS" || e.classList.contains("eigenbild"), kern = (c) => [...c.children].filter((e) => !istBild(e) && !RAND.some((k) => e.classList.contains(k)));
  const grenz = (v, a, b) => Math.min(b, Math.max(a, v)), sicht = (e) => e.offsetHeight > 0;
  function frei(c) { if (!c.dataset.mass) return; delete c.dataset.mass; c.classList.remove("mass", "quer", "hochk", "mitbild", "ohnebild"); for (const v of ["--z", "--zk", "--bb", "--bt", "--bh", "--khh"]) c.style.removeProperty(v); c.querySelectorAll(".wegk").forEach((e) => e.classList.remove("wegk")); c.querySelectorAll(".re1").forEach((e) => e.classList.remove("re1")); }
  function passe(c, hoehe) {
    if (hoehe) { c.classList.add("mass"); c.style.setProperty("--khh", hoehe + "px"); }
    const w = c.clientWidth, h = c.clientHeight; if (!w || !h) return; const K = kern(c), key = [w, h, ...K.map((e) => +e.hidden), c.querySelectorAll("[hidden]").length, c.querySelectorAll("button").length].join(); if (c.dataset.mass === key) return; c.dataset.mass = key; c.classList.add("misst");   // ohne weiche Übergänge messen, sonst zählt die alte Größe
    c.querySelectorAll(".wegk").forEach((e) => e.classList.remove("wegk")); c.querySelectorAll(".re1").forEach((e) => e.classList.remove("re1"));
    const kam = c.classList.contains("kamera"), bild = [...c.children].find(istBild), quer = w / h >= 1.22, gross = c.classList.contains("h2"), fit = +(bild?.dataset.fit || 1), ohne = !bild || (kam && (!quer || w < 330)) || (quer && w < 190);
    c.classList.toggle("quer", quer); c.classList.toggle("hochk", !quer); c.classList.toggle("mitbild", !ohne); c.classList.toggle("ohnebild", !!bild && ohne);
    if (!ohne && quer) c.style.setProperty("--bb", Math.round(grenz(h * fit * .84, w * .26, w * (gross || fit > 1.2 ? .46 : .42))) + "px");
    const [gw, gh] = c.classList.contains("musik") ? (quer ? [760, 228] : [380, 420]) : quer ? (gross ? [560, 228] : [400, 228]) : gross ? [400, 472] : bild ? [250, 300] : [300, 228], kopf = K.filter((e) => e.matches(".titel,.ak,.kwer")), rest = K.filter((e) => !kopf.includes(e));
    const zmax = grenz(Math.min(w / gw, h / gh), .7, 1.6), rand = () => parseFloat(getComputedStyle(c).paddingBottom) || 0;
    const luecke = () => { const u = Math.max(0, ...kopf.filter(sicht).map((e) => e.offsetTop + e.offsetHeight)), r = rest.find(sicht); return [u, (r ? r.offsetTop : h - rand()) - u]; };
    // Knöpfe gleichmäßig auf Reihen verteilen: fünf auf zwei Reihen werden 3 + 2, nicht 4 + 1
    const reihen = () => { for (const e of c.querySelectorAll(".chips")) { const n = [...e.children].filter(sicht).length, s = getComputedStyle(e), g = parseFloat(s.columnGap) || 7, m = parseFloat(s.getPropertyValue("--cm")) || 70, zk = parseFloat(s.getPropertyValue("--zk")) || 1; if (n) e.style.setProperty("--cs", Math.ceil(n / Math.ceil(n / Math.max(1, Math.floor((e.clientWidth + g) / (m * zk + g)))))); } };
    // 2 = alles passt, 1 = nur eine Liste muss rollen, 0 = zu eng
    const passt = (z) => {
      reihen(); const u = h - rand() + 1.5; for (const e of K) if (sicht(e) && e.offsetTop + e.offsetHeight > u) return 0;
      for (const e of c.querySelectorAll(".chips,.temp,.oben,.reg,.laut")) if (sicht(e) && e.scrollWidth > e.clientWidth + 2) return 0;
      for (const e of c.querySelectorAll(".in")) if (e.scrollHeight > e.clientHeight + 2) return 0;
      const t = c.querySelector(".titel b"); if (t && t.scrollWidth > t.clientWidth + 2 && z > .75) return 0;
      if (!ohne && !quer && luecke()[1] < h * (rest.some(sicht) ? .27 : .4)) return 0;
      return [...c.querySelectorAll(".szn,.moden,.gesichter,.lage")].some((e) => e.scrollHeight > e.clientHeight + 3) ? 1 : 2;
    };
    const re = () => { c.querySelectorAll(".re1").forEach((e) => e.classList.remove("re1")); rest.find(sicht)?.classList.add("re1"); };
    const setz = (z) => { c.style.setProperty("--z", z.toFixed(3)); c.style.setProperty("--zk", grenz(z, .74, 1.3).toFixed(3)); };
    aussen: for (let s = 0; s <= WEG.length; s++) {
      if (s) { const l = [...c.querySelectorAll(WEG[s - 1])].filter(sicht); if (!l.length) continue; l.forEach((e) => e.classList.add("wegk")); }
      re(); for (let z = zmax; ; z = Math.max(.7, z - .08)) { setz(z); const p = passt(z); if (p === 2 || (p && z <= .7)) break aussen; if (z <= .7) break; }
    }
    if (!ohne && !quer) { const [o, g] = luecke(); c.style.setProperty("--bt", Math.round(o + 2) + "px"); c.style.setProperty("--bh", Math.max(40, Math.round(g + (gross ? 10 : 4))) + "px"); }
    void c.offsetHeight; c.classList.remove("misst");
  }
  return { passe, frei };
})();

window.HCOrdnen = (() => {
  const I = (n) => HCHome.ic(n); let lauf = null;

  function an(o) {
    if (lauf) lauf.ende(false);
    const R = o.raster, decken = new Map(), A = o.anzeige || {}; let zug = null, geaendert = false, raf = 0, maus = null, fuer = A.ich ? "geraet" : "alle";
    R.classList.add("ordnet"); document.body.classList.add("ordnet");
    const leiste = HCHome.el(`<div class="hc2 zleiste g" role="toolbar" aria-label="${o.hinweis}"><span class="zinfo">${I("hoch")}<span>${o.hinweis}</span></span>${A.alle && A.ich ? `<div class="chips zfuer" role="group" aria-label="Gilt für"><button class="chip on" data-f="geraet">Nur dieses Gerät</button><button class="chip" data-f="alle">Für alle</button></div>` : ""}<div class="chips">${o.dazu ? `<button class="chip" data-z="dazu" aria-label="Karte dazunehmen">${I("plus")}<span>Karte dazunehmen</span></button>` : ""}<button class="chip" data-z="neu">Zurücksetzen</button><button class="chip" data-z="ab">Abbrechen</button><button class="chip on" data-z="fest">${I("lock")}<span>Festsetzen</span></button></div></div>`);
    document.body.append(leiste); const Z = (n) => leiste.querySelector(`[data-z=${n}]`), sperr = (an) => leiste.querySelectorAll("button").forEach((b) => (b.disabled = an));
    Z("fest").onclick = () => ende(true); Z("ab").onclick = () => ende(false); if (o.dazu) Z("dazu").onclick = () => o.dazu();
    Z("neu").onclick = async () => { sperr(true); try { await o.zuruecksetzen(fuer); raus(); } catch (e) { sperr(false); alert(e.message); } };
    leiste.querySelectorAll("[data-f]").forEach((b) => (b.onclick = () => { fuer = b.dataset.f; geaendert = true; leiste.querySelectorAll("[data-f]").forEach((x) => x.classList.toggle("on", x === b)); }));

    function neu() {
      for (const [k, d] of decken) if (!k.isConnected) { d.remove(); decken.delete(k); }
      for (const k of o.karten()) {
        if (decken.has(k)) continue;
        const d = HCHome.el(`<div class="zdeck" tabindex="0" role="button" aria-label="Karte verschieben"><span class="zgriff">${I("hoch")}</span><button class="zvorn" title="Ganz nach vorne">${I("vorn")}<span>Ganz nach vorne</span></button>${o.weg ? `<button class="zweg" aria-label="Entfernen">${I("x")}</button>` : ""}${o.groesse ? `<i class="zk r" data-k="r"></i><i class="zk l" data-k="l"></i><i class="zk u" data-k="u"></i><i class="zk ru" data-k="ru"></i>` : ""}</div>`);
        k.append(d); decken.set(k, d);
        d.addEventListener("click", (e) => { e.stopPropagation(); e.preventDefault(); if (e.target.closest(".zweg")) { geaendert = true; o.weg(k); } else if (e.target.closest(".zvorn")) { const a = o.karten()[0]; if (a === k) return; geaendert = true; gleiten(() => a.before(k)); k.scrollIntoView({ block: "center", behavior: "smooth" }); d.focus({ preventScroll: true }); } });
        d.addEventListener("pointerdown", (e) => runter(e, k, d));
        d.addEventListener("touchmove", (e) => { if (zug?.los) e.preventDefault(); }, { passive: false });
        d.addEventListener("keydown", (e) => {
          const s = { ArrowLeft: -1, ArrowUp: -1, ArrowRight: 1, ArrowDown: 1 }[e.key]; if (!s) return; e.preventDefault();
          if (o.groesse && e.shiftKey) { const b = e.key === "ArrowLeft" || e.key === "ArrowRight"; gleiten(() => o.groesse.taste(k, b ? s : 0, b ? 0 : s)); geaendert = true; return; }
          const l = o.karten(), z = l[l.indexOf(k) + s]; if (!z) return; gleiten(() => (s > 0 ? z.after(k) : z.before(k))); geaendert = true; d.focus();
        });
      }
    }

    // Andere Karten rutschen weich an ihren neuen Platz
    function gleiten(tun) {
      const l = o.karten().filter((x) => x !== zug?.k), alt = new Map(l.map((x) => [x, x.getBoundingClientRect()])); tun(); o.packen?.();
      for (const x of l) { const a = alt.get(x), n = x.getBoundingClientRect(), dx = a.left - n.left, dy = a.top - n.top; if (Math.abs(dx) + Math.abs(dy) < 1) continue; x.animate([{ translate: `${dx}px ${dy}px` }, { translate: "0 0" }], { duration: 260, easing: "cubic-bezier(.2,.8,.2,1)" }); }
    }
    function runter(e, k, d) {
      if (zug || e.target.closest(".zweg,.zvorn") || (e.pointerType === "mouse" && e.button)) return;
      const kante = e.target.closest(".zk")?.dataset.k, griff = e.target.closest(".zgriff"); maus = { x: e.clientX, y: e.clientY };
      zug = { k, d, id: e.pointerId, kante, x0: e.clientX, y0: e.clientY, los: false, letzte: null, zeit: 0 };
      const los = () => {
        if (!zug || zug.los) return; zug.los = true; try { d.setPointerCapture(zug.id); } catch {}
        if (kante) { zug.start = o.groesse.start(k); k.classList.add("zieht"); return; }
        const r = k.getBoundingClientRect(); zug.dx = maus.x - r.left; zug.dy = maus.y - r.top; k.classList.add("hebt"); rollen();
      };
      if (kante || griff) los(); else if (e.pointerType !== "mouse") zug.warte = setTimeout(los, 230);
      d.onpointermove = (ev) => {
        if (!zug || ev.pointerId !== zug.id) return; maus = { x: ev.clientX, y: ev.clientY };
        if (!zug.los) { if (Math.hypot(ev.clientX - zug.x0, ev.clientY - zug.y0) < 6) return; if (ev.pointerType !== "mouse") return hoch(); los(); }   // Finger wischt nur: Seite rollt wie immer
        ev.preventDefault(); if (kante) { gleiten(() => o.groesse.zieh(k, zug.start, kante, ev.clientX - zug.x0, ev.clientY - zug.y0)); geaendert = true; } else mit();
      };
      d.onpointerup = d.onpointercancel = hoch;
    }
    // Karte folgt dem Finger; liegt er über einer anderen Karte, tauschen sie den Platz
    function mit() {
      const { k } = zug, setz = () => { k.style.translate = ""; const r = k.getBoundingClientRect(); k.style.translate = `${maus.x - zug.dx - r.left}px ${maus.y - zug.dy - r.top}px`; }; setz();
      const l = o.karten(), ziel = l.find((c) => { if (c === k) return false; const q = c.getBoundingClientRect(); return maus.x > q.left && maus.x < q.right && maus.y > q.top && maus.y < q.bottom; }), jetzt = performance.now();
      if (!ziel) { zug.letzte = null; return; } if (ziel === zug.letzte && jetzt - zug.zeit < 420) return;
      zug.letzte = ziel; zug.zeit = jetzt; const nach = l.indexOf(ziel) > l.indexOf(k); k.style.translate = ""; gleiten(() => (nach ? ziel.after(k) : ziel.before(k))); geaendert = true; setz();
    }
    // Am oberen oder unteren Rand rollt die Seite mit
    function rollen() { cancelAnimationFrame(raf); const t = () => { if (!zug?.los || zug.kante) return; const h = innerHeight, v = maus.y < 90 ? (maus.y - 90) / 7 : maus.y > h - 130 ? (maus.y - h + 130) / 7 : 0; if (v) { const y = scrollY; scrollBy(0, v); if (scrollY !== y) mit(); } raf = requestAnimationFrame(t); }; raf = requestAnimationFrame(t); }
    function hoch() {
      if (!zug) return; const { k, d, warte } = zug, a = k.style.translate; clearTimeout(warte); cancelAnimationFrame(raf); zug = null; d.onpointermove = d.onpointerup = d.onpointercancel = null; k.classList.remove("zieht");
      if (k.classList.contains("hebt")) { k.style.translate = ""; k.classList.remove("hebt"); if (a) k.animate([{ translate: a }, { translate: "0 0" }], { duration: 220, easing: "cubic-bezier(.2,.8,.2,1)" }); } o.packen?.();
    }
    const taste = (e) => { if (e.key === "Escape" && !document.querySelector(".lkblatt")) ende(false); }; addEventListener("keydown", taste);
    function raus() { hoch(); for (const [k, d] of decken) { d.remove(); k.classList.remove("hebt", "zieht"); k.style.translate = ""; } leiste.remove(); R.classList.remove("ordnet"); document.body.classList.remove("ordnet"); removeEventListener("keydown", taste); lauf = null; }
    async function ende(speichern) {
      if (speichern && geaendert) { sperr(true); try { await o.fertig(fuer); } catch (e) { sperr(false); alert(e.message); return; } raus(); } else { raus(); o.zurueck(); }
    }
    neu(); o.packen?.(); lauf = { ende, neu: () => { geaendert = true; neu(); } }; return lauf;
  }
  return { an, laeuft: () => !!lauf, neu: () => lauf?.neu(), stopp: () => lauf?.ende(false) };
})();
