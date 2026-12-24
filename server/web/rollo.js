// Home Control – © 2026 Niko.T (github.com/niko-apps) · MIT-Lizenz
// Rollladen einstellen, in drei Schritten: Endpunkte am Schalter lernen, Laufzeit messen, wirkliche Mitte festlegen.
// Gefahren wird nur, wenn man hier auf einen Knopf tippt. Server: src/rollo.js.   HCRollo.zeig(gerät, { nachher })
"use strict";
window.HCRollo = (() => {
  const H = HCHome, ic = H.ic, esc = H.esc, $ = (q, r = document) => r.querySelector(q), $$ = (q, r = document) => [...r.querySelectorAll(q)];
  const sek = (v) => v.toLocaleString("de-DE", { minimumFractionDigits: 1, maximumFractionDigits: 1 }) + " s";
  // Schritte aus der Anleitung des Herstellers, wo wir das Modell kennen
  const HILFE = {
    aqara_h2: `<p>Dein Schalter lernt das selbst. Das machst du direkt an der Wand:</p><ul><li><b>Lernen:</b> zweimal kurz auf Hoch drücken, dann zweimal kurz auf Runter. Der Rollladen fährt ganz hoch und ganz runter und merkt sich den Weg.</li><li><b>Fährt er falsch herum?</b> Fünfmal auf Hoch drücken.</li><li><b>Neu anfangen:</b> fünfmal auf Runter drücken. Danach noch einmal lernen lassen.</li></ul><p>Vorher müssen die Endpunkte am Motor eingestellt sein. Das hat meistens der Rollladenbauer gemacht.</p>`,
    "": `<p>Die meisten Rollladen-Schalter müssen einmal lernen, wo oben und unten ist. Wie das geht, steht in der Anleitung deines Schalters, meistens unter „Kalibrieren“. Mach das zuerst, sonst stimmen die Prozente nicht.</p>`,
  };
  async function zeig(d, { nachher } = {}) {
    let A; try { A = await api("api/admin/rollo?id=" + encodeURIComponent(d.id)); } catch (e) { return alert(e.message); }
    let W = A.werte || {}, uhr = 0, t0 = 0, lauf = "", roh = W.mitte ?? 50, faehrt = false;
    const w = H.blatt("Rollladen einstellen", d.name, `<ol class="schritte rolls"><li><b>Endpunkte lernen</b>${A.modell ? `<small class="rmod"><span>Dein Schalter:</span> <span data-noi18n>${esc(A.modell)}</span></small>` : ""}${HILFE[A.hilfe] || HILFE[""]}</li>
      <li><b>Laufzeit messen</b><p>Danach fährt das Bild genauso schnell wie dein Rollladen. Stell dich davor und achte darauf, dass nichts im Weg ist.</p><div class="rlz" data-l></div></li>
      <li><b>Mitte festlegen</b><p>Bei „50 %“ sind viele Rollläden nicht halb offen. Hier zeigst du Home Control, wo die Mitte wirklich ist.</p><div class="rlz" data-m></div></li></ol>`, () => { clearInterval(uhr); if (faehrt) fahr("stop_cover").catch(() => {}); nachher?.(); });
    $(".lkblatt [role=dialog] .bkopf small")?.setAttribute("data-noi18n", "");
    const L = $("[data-l]", w), M = $("[data-m]", w), post2 = (b) => post("api/admin/rollo", { id: d.id, ...b }), fahr = (service, position) => post2({ fahr: { service, position } });
    const tu = (f) => async (e) => { const b = e.currentTarget; b.disabled = true; try { await f(); } catch (x) { alert(x.message); b.disabled = false; } };
    const sichern = async (b) => { W = (await post2(b)).werte; };
    // Laufzeit: erst ganz hoch, dann runter und wieder hoch, jedes Mal tippen, wenn er angekommen ist
    const SCHRITT = { oben: ["Er fährt jetzt ganz hoch.", "Ist ganz oben"], ab: ["Er fährt jetzt runter.", "Ist ganz unten"], auf: ["Er fährt jetzt wieder hoch.", "Ist ganz oben"] };
    function laufzeit() {
      clearInterval(uhr); const da = W.auf && W.ab;
      if (!lauf) { L.innerHTML = `${da ? `<p class="rwert">${ic("check")}<span>Nach unten</span> <b>${sek(W.ab)}</b> <span>Nach oben</span> <b>${sek(W.auf)}</b></p>` : ""}<div class="chips"><button class="chip${da ? "" : " on"}" data-start>${da ? "Neu messen" : "Messen starten"}</button>${da ? `<button class="chip" data-weg>Löschen</button>` : ""}</div>`;
        $("[data-start]", L).onclick = tu(() => los("oben")); if (da) $("[data-weg]", L).onclick = tu(async () => { await sichern({ auf: null, ab: null }); laufzeit(); }); return; }
      const [text, knopf] = SCHRITT[lauf]; L.innerHTML = `<p class="ruhr"><span>${text}</span><output></output></p><div class="chips"><button class="chip on" data-da>${knopf}</button><button class="chip" data-halt>Abbrechen</button></div>`;
      const o = $("output", L), z = () => (o.textContent = lauf === "oben" ? "" : sek((performance.now() - t0) / 1000)); z(); uhr = setInterval(z, 100);
      $("[data-da]", L).onclick = tu(async () => { const s = (performance.now() - t0) / 1000; faehrt = false; if (lauf === "oben") return los("ab"); if (s < 2) throw new Error("Das war zu kurz. Tippe erst, wenn der Rollladen steht."); const war = lauf; await sichern({ [war]: s }); if (war === "ab") return los("auf"); lauf = ""; laufzeit(); });
      $("[data-halt]", L).onclick = tu(async () => { lauf = ""; faehrt = false; await fahr("stop_cover"); laufzeit(); });
    }
    async function los(s) { await fahr(s === "ab" ? "close_cover" : "open_cover"); lauf = s; faehrt = true; t0 = performance.now(); laufzeit(); }
    // Mitte: hinfahren und so lange nachstellen, bis er wirklich halb offen ist
    let pruef = false;
    function mitte() {
      if (!d.canPos) { M.innerHTML = `<p class="rwert"><span>Dein Schalter kennt nur ganz auf und ganz zu. Eine Mitte gibt es bei ihm nicht.</span></p>`; return; }
      if (!pruef) { M.innerHTML = `${W.mitte != null ? `<p class="rwert">${ic("check")}<span>Die Mitte ist eingestellt.</span></p>` : ""}<div class="chips"><button class="chip${W.mitte != null ? "" : " on"}" data-hin>Zur Mitte fahren</button>${W.mitte != null ? `<button class="chip" data-weg>Zurücksetzen</button>` : ""}</div>`;
        $("[data-hin]", M).onclick = tu(async () => { roh = W.mitte ?? 50; await fahr("set_cover_position", roh); pruef = true; mitte(); }); if (W.mitte != null) $("[data-weg]", M).onclick = tu(async () => { await sichern({ mitte: null }); mitte(); }); return; }
      M.innerHTML = `<p class="rwert"><span>Warte, bis er steht. Ist er jetzt genau halb offen?</span></p><div class="chips"><button class="chip" data-n="4">${ic("auf")}<span>Etwas höher</span></button><button class="chip" data-n="-4">${ic("ab")}<span>Etwas tiefer</span></button><button class="chip on" data-ok>Ja, das ist die Mitte</button></div>`;
      $$("[data-n]", M).forEach((b) => (b.onclick = tu(async () => { roh = Math.max(10, Math.min(90, roh + +b.dataset.n)); await fahr("set_cover_position", roh); b.disabled = false; })));
      $("[data-ok]", M).onclick = tu(async () => { await sichern({ mitte: roh }); pruef = false; mitte(); });
    }
    laufzeit(); mitte();
  }
  return { zeig };
})();
