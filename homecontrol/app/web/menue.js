// Home Control – © 2026 Niko.T (github.com/niko-apps) · MIT-Lizenz
// Menüleiste: welche Einträge dort stehen, bestimmt jedes Gerät selbst (oder die Vorgabe für alle).
// Ein Eintrag ist eine Seite („music“) oder eine einzelne Karte („karte:ki“). „Mehr“ steht immer da. Auswählen: looks.js, Reiter „Menü“.
"use strict";
window.HCMenue = (() => {
  const SEITEN = {
    overview: ["Start", "house"], raeume: ["Räume", "sofa"], cameras: ["Kameras", "camera"], music: ["Musik", "music"], automations: ["Automation", "zap"], guard: ["Guard", "schild"],
    calendar: ["Kalender", "kalender"], weather: ["Wetter", "sun"], climate: ["Klima", "snow"], lights: ["Geräte", "bulb"], people: ["Personen", "users"], calls: ["Anrufe", "call"],
    house3d: ["3D-Haus", "cube"], editor: ["Räume bauen", "ruler"], looks: ["Räume und Bilder", "image"], tasks: ["Aufgaben und Gedächtnis", "check"], settings: ["Einstellungen", "gear"], seiten: ["Öffentliche Seiten", "book"], log: ["Protokoll", "file"],
  };
  const KARTEN = {
    adressen: ["Adressen", "pin", "#adrKarte"], tablets: ["Wand-Tablets", "phone", "#wallTabs"], aussehen: ["Aussehen", "image", "#ausKarte"], farbe: ["Farbe und Helligkeit", "moon", "#tonKarte"], abmelden: ["Abmelden und Personenbilder", "lock", "#kontoKarte"],
    ki: ["KI", "bot", "#kiKarte"], durchsagen: ["Durchsagen", "megaphone", "#ttsKarte"], ha: ["Home Assistant", "house", "#haCard"], app: ["App & Anrufe", "call", "#appKarte"], speicher: ["Speicher", "save", "#speicherBox", "tasks"],
  };
  const FEST = ["overview", "raeume", "cameras", "music", "automations", "guard"], HANDY = ["overview", "raeume", "cameras", "guard"], CACHE = "hc_menue";
  const $ = (s, r = document) => r.querySelector(s), schmal = () => matchMedia("(max-width:700px)").matches, I = (n) => HCHome.ic(n);
  let liste = null, aktiv = "overview";

  const was = (k) => { const c = /^karte:/.test(k) ? KARTEN[k.slice(6)] : null, s = c || SEITEN[k]; return s ? [s[0], c ? "Einzelne Karte" : "Ganze Seite", s[1]] : null; };
  const geht = (k) => !!was(k) && !(typeof HCHaus !== "undefined" && HCHaus.aus() && (k === "house3d" || k === "editor")) && !(k === "seiten" && !HCSeiten.an());
  const jetzt = () => (liste || (schmal() ? HANDY : FEST)).filter(geht);
  const alle = () => [...Object.keys(SEITEN), ...Object.keys(KARTEN).map((k) => "karte:" + k)].filter(geht);

  function karte(k) {
    const [, , ziel, tab = "settings"] = KARTEN[k]; showTab(tab); an("karte:" + k);
    let n = 0; const hin = () => { const e = $(ziel)?.closest(".card"); if (!e || !e.offsetHeight) return ++n < 20 && setTimeout(hin, 100); e.scrollIntoView({ block: "start", behavior: n ? "auto" : "smooth" }); e.classList.add("gezeigt"); setTimeout(() => e.classList.remove("gezeigt"), 1800); };
    setTimeout(hin, 60);
  }
  // Welcher Eintrag leuchtet: die offene Seite, die angetippte Karte, sonst „Mehr“
  function an(k) {
    aktiv = k;
    const B = [...document.querySelectorAll("#tabs [data-k]")], da = B.some((b) => b.dataset.k === k);
    B.forEach((b) => b.classList.toggle("on", b.dataset.k === k)); $("#tabs [data-blatt=mehr]").classList.toggle("on", !da);
    // Lange Leiste: den offenen Eintrag in die Mitte holen
    const L = $("#tabs .tabl"), e = B.find((b) => b.dataset.k === k); if (e && liste) L.scrollTo({ left: e.offsetLeft - L.offsetLeft - (L.clientWidth - e.offsetWidth) / 2, top: e.offsetTop - L.offsetTop - (L.clientHeight - e.offsetHeight) / 2, behavior: "smooth" });
  }
  function bau() {
    const N = $("#tabs"), L = $(".tabl", N), H = HCHome;
    // Ohne eigene Auswahl bleibt alles wie gewohnt: am Handy fehlen Musik und Automation, dafür ist dort weniger Platz
    L.innerHTML = (liste || FEST).filter(geht).map((k) => { const [n, , i] = was(k); return `<button data-k="${k}"${k === "raeume" ? ' data-blatt="raeume"' : k in SEITEN ? ` data-tab="${k}"` : ""}${!liste && !HANDY.includes(k) ? ' class="weg"' : ""}><i>${I(i)}</i><span>${H.esc(n)}</span></button>`; }).join("");
    L.classList.toggle("eigen", !!liste);
    L.querySelectorAll("button").forEach((b) => (b.onclick = () => { const k = b.dataset.k; if (k === "raeume") menueBlatt("raeume"); else if (k in SEITEN) showTab(k); else karte(k.slice(6)); }));
    if (!L.dataset.band) { dragBand(L); L.addEventListener("scroll", () => { L.classList.toggle("fo", L.scrollTop > 4); L.classList.toggle("fu", L.scrollTop + L.clientHeight < L.scrollHeight - 4); }, { passive: true }); } L.dispatchEvent(new Event("scroll")); an(aktiv);
  }
  function setze(neu) {
    const l = Array.isArray(neu) && neu.length ? neu : null; if (JSON.stringify(l) === JSON.stringify(liste) && $("#tabs .tabl").firstChild) return;
    liste = l; try { l ? localStorage.setItem(CACHE, JSON.stringify(l)) : localStorage.removeItem(CACHE); } catch {} bau();
  }
  try { const l = JSON.parse(localStorage.getItem(CACHE) || "null"); if (Array.isArray(l)) liste = l; } catch {}
  addEventListener("resize", () => $("#tabs .tabl")?.dispatchEvent(new Event("scroll")));
  return { schmal, bau, setze, an, was, alle, jetzt, fehlt: () => FEST.filter((k) => !jetzt().includes(k)).map((k) => [k, ...SEITEN[k]]), eigen: () => !!liste };
})();
