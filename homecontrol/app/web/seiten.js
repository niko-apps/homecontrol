// Home Control – © 2026 Niko.T (github.com/niko-apps) · MIT-Lizenz
// Seite „Öffentliche Seiten“: Angaben für Datenschutz, Hilfe und Impressum eintragen, ansehen und auf GitHub veröffentlichen (Server: src/seiten.js).
// Zu sehen nur, wenn in den Einstellungen ein GitHub-Projekt steht (seitenRepo) – andere Haushalte brauchen die Seite nicht.
"use strict";
window.HCSeiten = (() => {
  const NAMEN = [["privacy", "Datenschutz"], ["support", "Hilfe"], ["impressum", "Impressum"]];
  const STAND = { ok: ["okc", "Im Internet, neuester Stand"], alt: ["muted", "Im Internet, noch der vorige Stand"], fehlt: ["muted", "Noch nicht im Internet"], aus: ["warnc", "Keine Antwort"] };
  const FELD = [["name", "Name", "Vor- und Nachname", "name"], ["strasse", "Straße und Hausnummer", "", "street-address"], ["ort", "PLZ und Ort", "", "off"], ["land", "Land", "Deutschland", "country-name"], ["mail", "E-Mail", "", "email"], ["telefon", "Telefon", "", "tel"]];
  let I = null, online = {}, wartet = Promise.resolve(), uhr = 0;
  const an = () => !D || !!D.settings.seitenRepo, tag = (x) => new Date(x).toLocaleDateString(document.documentElement.lang || "de", { day: "numeric", month: "long", year: "numeric" });
  const zeit = (x) => new Date(x).toLocaleString(document.documentElement.lang || "de", { day: "numeric", month: "long", year: "numeric", hour: "2-digit", minute: "2-digit" });

  async function zeig() {
    const B = $("#seitenBox"); if (!B || !an()) return;
    try { I = await api("api/admin/seiten"); } catch (e) { B.innerHTML = ""; B.append(h("div", { class: "card" }, h("p", { class: "warnc" }, e.message))); return; }
    B.innerHTML = ""; B.append(angaben(), veroeffentlichen(), schluessel()); decorateHelp(B); pruefen();
  }
  const kopf = (t, hilfe) => h("h2", {}, t, hilfe ? h("button", { "data-help": hilfe }) : null);

  function angaben() {
    const meld = h("p", { class: "warnc", role: "alert", hidden: true });
    const sichern = (k, e) => { wartet = wartet.then(() => post("api/admin/seiten", { [k]: e.value })).then((r) => { I = r; meld.hidden = true; e.value = r.daten[k]; flash(); stand(); }, (x) => { meld.textContent = x.message; meld.hidden = false; }); };
    const feld = ([k, n, ph, auto]) => { const e = h("input", { value: I.daten[k], placeholder: ph, autocomplete: auto, inputmode: k === "mail" ? "email" : k === "telefon" ? "tel" : null, autocapitalize: k === "mail" ? "none" : null }); e.onchange = () => sichern(k, e); return h("label", { class: "row" }, h("span", { class: "grow" }, n), e); };
    const lang = (k, n) => { const e = h("textarea", { rows: 3 }); e.value = I.daten[k]; e.onchange = () => sichern(k, e); return h("label", { class: "seitlang" }, h("span", {}, n), e); };
    return h("div", { class: "card" }, kopf("👤 Deine Angaben", "seiten"),
      h("p", { class: "muted" }, "Sie stehen später auf den Seiten Impressum und Datenschutz. Alles ist freiwillig, leere Felder erscheinen dort nicht."), FELD.map(feld), meld,
      h("details", { class: "capsule" }, h("summary", {}, "Zusatz fürs Impressum"), lang("zusatzDe", "Auf Deutsch"), lang("zusatzEn", "Auf Englisch")));
  }

  function veroeffentlichen() {
    const los = h("button", { id: "seitLos", onclick: hoch }, "Jetzt veröffentlichen");
    return h("div", { class: "card", id: "seitHoch" }, kopf("📖 Veröffentlichen"), h("div", { class: "seitliste" }, NAMEN.map(([k, n]) => h("div", { class: "row" }, h("span", { class: "grow" }, n, h("br"), h("small", { class: "muted", "data-sst": k }, "Prüfe …")), h("a", { class: "seitlink", href: I.adressen[k], target: "_blank", rel: "noopener" }, "Öffnen ↗")))),
      h("p", { class: "muted", id: "seitStand", role: "status" }), h("div", { class: "row2", style: "gap:8px;flex-wrap:wrap" }, los, h("button", { class: "sec", onclick: vorschau }, "Vorschau")));
  }
  // Zeile unter den drei Seiten: was ist zu tun?
  function stand(text, klasse = "muted") {
    const s = $("#seitStand"), b = $("#seitLos"); if (!s) return; b.disabled = !I.schluessel; s.className = klasse; s.innerHTML = "";
    if (text) s.textContent = text; else if (!I.schluessel) s.textContent = "Zum Veröffentlichen fehlt noch der GitHub-Schlüssel.";
    else if (I.geaendert) s.textContent = "Deine Änderungen sind noch nicht veröffentlicht."; else if (I.am) s.append(h("span", {}, "Zuletzt veröffentlicht:"), " ", h("span", { "data-noi18n": "" }, zeit(I.am)));
  }

  function schluessel() {
    const e = h("input", { type: "password", autocomplete: "off", placeholder: I.schluessel ? "neuen Schlüssel einfügen" : "github_pat_…" }), meld = h("p", { class: "muted", role: "status" }), [wer] = I.repo.split("/");
    const zeigen = () => { meld.className = "muted"; meld.innerHTML = ""; if (!I.schluessel) return void (meld.textContent = "Noch kein Schlüssel eingetragen."); const bald = I.schluesselBis && Date.parse(I.schluesselBis) - Date.now() < 14 * 864e5; if (bald) meld.className = "warnc";
      if (I.schluesselBis) meld.append(h("span", {}, bald ? "Der Schlüssel läuft bald ab:" : "Der Schlüssel gilt bis:"), " ", h("span", { "data-noi18n": "" }, tag(I.schluesselBis))); else meld.textContent = "Der Schlüssel ist gespeichert."; };
    const setze = async (w) => { e.disabled = true; meld.className = "muted"; meld.textContent = "GitHub prüft den Schlüssel …"; try { I = await post("api/admin/seiten/schluessel", { schluessel: w }); e.value = ""; weg.hidden = !I.schluessel; zeigen(); stand(); } catch (x) { meld.className = "warnc"; meld.textContent = x.message; } e.disabled = false; };
    e.onchange = () => e.value.trim() && setze(e.value);
    const weg = h("button", { class: "sec", hidden: !I.schluessel, onclick: () => confirm("GitHub-Schlüssel hier entfernen? Die Seiten bleiben im Internet.") && setze("") }, "Schlüssel entfernen"); zeigen();
    const link = "https://github.com/settings/personal-access-tokens/new?" + new URLSearchParams({ name: "Home Control Seiten", description: "Datenschutz, Hilfe und Impressum aus Home Control veröffentlichen", target_name: wer, expires_in: "366", contents: "write" });
    return h("div", { class: "card" }, kopf("🔑 GitHub-Schlüssel", "seiten_key"), h("p", { class: "muted" }, "Damit darf Home Control die Seiten für dich hochladen. Du brauchst ihn nur einmal im Jahr."),
      h("ol", { class: "seitwege" }, h("li", {}, h("a", { class: "seitlink", href: link, target: "_blank", rel: "noopener" }, "GitHub öffnen ↗"), " ", h("span", {}, "Fast alles ist dort schon ausgefüllt.")), h("li", {}, h("span", {}, "Bei „Repository access“ den Punkt „Only select repositories“ wählen und dieses Projekt anklicken:"), " ", h("b", { "data-noi18n": "" }, I.repo)), h("li", {}, "Unten auf „Generate token“ tippen, den Schlüssel kopieren und hier einfügen.")),
      h("label", { class: "row" }, h("span", { class: "grow" }, "Schlüssel"), e), meld, weg);
  }

  async function hoch() {
    await wartet; if (!confirm("Seiten jetzt veröffentlichen? Danach kann sie jeder im Internet lesen, auch deine Angaben.")) return;
    const b = $("#seitLos"); b.disabled = true; stand("Wird hochgeladen …"); b.disabled = true;
    try { I = await post("api/admin/seiten/hoch"); stand("Hochgeladen. GitHub stellt die Seiten jetzt um, das dauert meist ein bis zwei Minuten."); pruefen(30); } catch (e) { stand(e.message, "warnc"); }
  }
  // Fragt nach, bis alle drei Seiten den neuen Stand zeigen (höchstens „mal“ Versuche, alle sechs Sekunden)
  async function pruefen(mal = 1) {
    const nr = ++uhr; try { online = (await post("api/admin/seiten/pruefen")).online; } catch { online = {}; } if (nr !== uhr || !$("#seitHoch")) return;
    for (const [k] of NAMEN) { const e = $(`[data-sst="${k}"]`), [c, t] = STAND[online[k]] || STAND.aus; e.className = c; e.textContent = t; }
    if (NAMEN.every(([k]) => online[k] === "ok") || mal <= 1) return stand(mal <= 1 && NAMEN.some(([k]) => online[k] !== "ok") && I.am && Date.now() - Date.parse(I.am) < 6e5 ? "GitHub braucht noch etwas. Schau in ein paar Minuten noch einmal nach." : "");
    setTimeout(() => nr === uhr && TAB === "seiten" && pruefen(mal - 1), 6000);
  }

  async function vorschau() {
    await wartet; let S; try { S = (await post("api/admin/seiten/vorschau")).seiten; } catch (e) { return stand(e.message, "warnc"); }
    const w = HCHome.blatt("Vorschau", "So sehen die Seiten aus. Noch ist nichts veröffentlicht.", `<div class="chips">${NAMEN.map(([k, n]) => `<button class="chip" data-v="${k}">${n}</button>`).join("")}</div><iframe class="seitbild" sandbox="allow-scripts" title="Vorschau"></iframe>`); w.classList.add("seitblatt");
    const nimm = (k) => { $$("[data-v]", w).forEach((b) => b.classList.toggle("on", b.dataset.v === k)); $("iframe", w).srcdoc = S[k + ".html"].replace("<head>", '<head><base target="_blank">'); };   // Links öffnen in der Vorschau nichts
    $$("[data-v]", w).forEach((b) => (b.onclick = () => nimm(b.dataset.v))); nimm("privacy");
  }
  return { an, zeig };
})();
