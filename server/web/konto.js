// Home Control – © 2026 Niko.T (github.com/niko-apps) · MIT-Lizenz
// Roter Abmelden-Knopf über dem Mikrofon, eigenes Passwort ändern, Passwort-Feld für abgemeldete Wand-Tablets.
// Ein- und ausblenden: Einstellungen → Abmelden und Personenbilder (logoutPhone, logoutTablet).
"use strict";
window.HCKonto = (() => {
  const $ = (s, e = document) => e.querySelector(s); let K = null, F = null;
  // f = { get(pfad), post(pfad, daten), weg() = im Browser abmelden, wieder() = Tablet ist wieder angemeldet }
  const start = (f) => { F = f; return laden(); };
  async function laden() { try { K = await F.get("konto"); } catch { return; } knopf(); if (K.abgemeldet) sperre(); else entsperren(); }
  // Am Handy ist die Leiste unten zu schmal: Dort schwebt der Knopf über dem Mikrofon, sonst steht er in der Leiste
  const schmal = matchMedia("(max-width:700px)"), ort = () => { const b = $("#raus"), N = $("#tabs"); if (!b || !N) return; b.classList.toggle("frei", schmal.matches); if (schmal.matches) document.body.append(b); else N.insertBefore(b, $(".mic", N)); };
  schmal.addEventListener("change", ort);
  function knopf() {
    const N = $("#tabs"), m = N && $(".mic", N); let b = $("#raus"); if (!m) return; if (!K.knopf) { b?.remove(); return; } if (b) return;
    b = document.createElement("button"); b.id = "raus"; b.className = "raus"; b.title = "Abmelden"; b.setAttribute("aria-label", "Abmelden"); b.innerHTML = `<i>${HCHome.ic("abmelden")}</i>`; b.onclick = fenster; N.insertBefore(b, m); ort();
  }
  function fenster() {
    const { esc, blatt, schliess, ic } = HCHome, w = blatt("Abmelden", K.tablet ? "Danach zeigt dieses Tablet nur noch das Passwort-Feld." : "Danach braucht dieses Gerät wieder ein Passwort.", `<div class="kt-wer">${ic("users")}<div>${K.name ? `<small>Angemeldet als</small><b data-noi18n>${esc(K.name)}</b>` : `<small>Angemeldet mit</small><b>App-Passwort</b>`}</div></div><div class="kt-knopf"><button class="kt-raus">${ic("abmelden")}<span>Abmelden</span></button>${K.passwort ? `<button class="chip kt-pw">${ic("lock")}<span>Passwort ändern</span></button>` : ""}</div><form class="kt-form" hidden><input type="password" name="alt" autocomplete="current-password" placeholder="Bisheriges Passwort" aria-label="Bisheriges Passwort"><input type="password" name="neu" autocomplete="new-password" placeholder="Neues Passwort" aria-label="Neues Passwort"><input type="password" name="noch" autocomplete="new-password" placeholder="Neues Passwort noch einmal" aria-label="Neues Passwort noch einmal"><button class="chip on" type="submit"><span>Passwort speichern</span></button><p class="lkhin">Mindestens 6 Zeichen. Auf deinen anderen Geräten meldest du dich danach neu an.</p></form><p class="ka-fehler" role="alert"></p>`), err = $(".ka-fehler", w), f = $(".kt-form", w);
    $(".kt-raus", w).onclick = async (e) => {
      const b = e.currentTarget; b.disabled = true; err.textContent = "";
      try {
        if (window.HCApp && !HCApp.signOut) { schliess(); HCApp.settings(); return; }   // ältere iPhone-App: Abmelden steht dort in den Einstellungen
        await F.post("konto/abmelden", {}); schliess(); if (window.HCApp) HCApp.signOut(); else if (K.tablet) { K.abgemeldet = true; sperre(); } else F.weg?.();
      } catch (x) { err.textContent = x.message; b.disabled = false; }
    };
    if (K.passwort) $(".kt-pw", w).onclick = () => { f.hidden = !f.hidden; if (!f.hidden) f.elements.alt.focus(); };
    f.onsubmit = async (e) => {
      e.preventDefault(); const v = (n) => f.elements[n].value.trim(); err.className = "ka-fehler"; err.textContent = "";
      if (v("neu") !== v("noch")) { err.textContent = "Die beiden neuen Passwörter sind nicht gleich."; return; }
      try { await F.post("konto/passwort", { alt: v("alt"), neu: v("neu") }); f.reset(); f.hidden = true; err.className = "ka-fehler gut"; err.textContent = "Dein neues Passwort ist gespeichert."; } catch (x) { err.textContent = x.message; }
    };
  }
  // ---------- Abgemeldetes Wand-Tablet: nur noch das Passwort-Feld ----------
  function sperre() {
    if ($("#ktsperre")) return; const s = document.createElement("div"); s.id = "ktsperre"; s.className = "hc2"; document.body.classList.add("abgemeldet");
    s.innerHTML = `<form class="kt-sperre g"><img src="logo.svg" alt=""><b>Abgemeldet</b>${K.name ? `<small data-noi18n>${HCHome.esc(K.name)}</small>` : ""}<input type="password" autocomplete="current-password" placeholder="Passwort oder Tablet-PIN" aria-label="Passwort oder Tablet-PIN"><button class="chip on" type="submit"><span>Anmelden</span></button><p class="ka-fehler" role="alert"></p></form>`;
    document.body.append(s); $("form", s).onsubmit = async (e) => { e.preventDefault(); const i = $("input", s), p = $(".ka-fehler", s); p.textContent = ""; try { await F.post("konto/anmelden", { passwort: i.value }); K.abgemeldet = false; entsperren(); F.wieder?.(); } catch (x) { p.textContent = x.message; i.value = ""; i.focus(); } };
  }
  function entsperren() { $("#ktsperre")?.remove(); document.body.classList.remove("abgemeldet"); }
  return { start, laden, get stand() { return K; } };
})();
