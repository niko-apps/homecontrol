// Home Control – © 2026 Niko.T (github.com/niko-apps) · MIT-Lizenz
// Sprachen der Weboberfläche. Die Oberfläche ist auf Deutsch geschrieben; für andere Sprachen übersetzt dieser Baustein
// jeden sichtbaren Text beim Erscheinen (auch was später per JavaScript dazukommt). Übersetzungen: lang/<code>.js
// → HC_LANG_DATA = { ui: { "deutscher Text": "Übersetzung" }, help: { thema: [Titel, Text] } }.
// Texte mit Platzhaltern ({0}, {1} …) passen auf Texte mit wechselnden Teilen (Namen, Zahlen).
"use strict";

const HC_LANGS = [
  ["de", "Deutsch"], ["en", "English"], ["fr", "Français"], ["es", "Español"], ["it", "Italiano"], ["pt", "Português"],
  ["nl", "Nederlands"], ["da", "Dansk"], ["sv", "Svenska"], ["no", "Norsk"], ["fi", "Suomi"], ["pl", "Polski"],
  ["cs", "Čeština"], ["hu", "Magyar"], ["ro", "Română"], ["bg", "Български"], ["hr", "Hrvatski"], ["sr", "Српски"],
  ["el", "Ελληνικά"], ["ru", "Русский"], ["uk", "Українська"], ["tr", "Türkçe"], ["ar", "العربية"], ["hi", "हिन्दी"],
  ["th", "ไทย"], ["ja", "日本語"], ["ko", "한국어"], ["zh", "中文"], ["id", "Bahasa Indonesia"], ["vi", "Tiếng Việt"],
];

const HC_LANG = (() => {
  const ok = (c) => HC_LANGS.some(([k]) => k === c);
  try {
    const saved = localStorage.getItem("hc_lang");
    if (saved && ok(saved)) return saved;
  } catch {}
  for (const l of navigator.languages || [navigator.language || "de"]) {
    const c = String(l).slice(0, 2).toLowerCase().replace("nb", "no").replace("nn", "no");
    if (ok(c)) return c;
  }
  return "de";
})();
document.documentElement.lang = HC_LANG;

// Datum, Uhrzeit und Zahlen immer in der gewählten Sprache (nicht in der des Geräts), mit gewohnten Ziffern und 24-Stunden-Uhr.
const HC_LOC = (HC_LANG === "en" ? "en-GB" : HC_LANG) + "-u-hc-h23-nu-latn";
for (const [P, k] of [[Date.prototype, "toLocaleString"], [Date.prototype, "toLocaleDateString"], [Date.prototype, "toLocaleTimeString"], [Number.prototype, "toLocaleString"]]) {
  const orig = P[k];
  P[k] = function (loc, opt) { return orig.call(this, !loc || !loc.length || loc === "de-DE" || loc === HC_LANG ? HC_LOC : loc, opt); };
}

// Übersetzungsdatei laden, bevor die übrigen Skripte laufen (blockiert kurz, dafür kein Flackern).
if (HC_LANG !== "de") document.write(`<script src="lang/${HC_LANG}.js"></` + "script>");

function hcSetLang(code) {
  try { localStorage.setItem("hc_lang", code); } catch {}
  location.reload();
}

// Übersetzer – wird erst aktiv, wenn lang/<code>.js geladen ist.
const HC_I18N = (() => {
  let dict = null, patterns = [];
  const fremd = new Set();      // Texte ohne Übersetzung (Namen, Zahlen) – nicht jedes Mal alle Muster probieren
  const done = new WeakMap();   // Textknoten → zuletzt gesetzte Übersetzung (damit nichts doppelt übersetzt wird)
  const SKIP = new Set(["SCRIPT", "STYLE", "CODE", "TEXTAREA", "INPUT"]);

  function init() {
    if (dict || typeof HC_LANG_DATA !== "object") return !!dict;
    dict = new Map(Object.entries(HC_LANG_DATA.ui || {}));
    for (const [de, tr] of dict) {
      if (!/\{\d\}/.test(de)) continue;
      const names = [];
      const rx = de.split(/(\{\d\})/).map((part) => {
        if (/^\{\d\}$/.test(part)) { names.push(part); return "(.+?)"; }
        return part.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
      }).join("");
      patterns.push({ rx: new RegExp("^" + rx + "$"), names, tr, n: de.replace(/\{\d\}/g, "").length });
    }
    patterns.sort((a, b) => b.n - a.n);   // genauere Muster zuerst („{0} von {1} Geräten …“ vor „{0} von {1}“)
    if (typeof HELP_TEXTS === "object" && HC_LANG_DATA.help) HELP_TEXTS[HC_LANG] = HC_LANG_DATA.help;
    return true;
  }

  // Einen Text übersetzen (Leerzeichen am Rand bleiben erhalten). Unbekannte Texte bleiben, wie sie sind.
  function t(text) {
    if (!dict || text == null) return text;
    const s = String(text), core = s.trim();
    if (!core || core.includes("\u2067")) return s;
    let out = dict.get(core);
    if (out === undefined) {
      const norm = core.replace(/\s+/g, " ");
      out = dict.get(norm);
      if (out === undefined && !fremd.has(norm)) {
        for (const p of patterns) {
          const m = norm.match(p.rx);
          // Auch der wechselnde Teil kann ein bekannter Text sein („unscharf durch Einstellungsseite“)
          if (m) { out = p.tr; p.names.forEach((n, i) => { out = out.split(n).join(dict.get(m[i + 1]) ?? m[i + 1]); }); break; }
        }
      }
    }
    if (out === undefined && !fremd.has(core)) {
      // „🏠 Familie“, „· an“: Zeichen davor stehen lassen, nur das Wort übersetzen
      const z = core.match(/^([^\p{L}\p{N}„"“(]+)(.+)$/su);
      if (z) { const r = t(z[2]); if (r !== z[2]) out = z[1] + r; }
    }
    if (out === undefined) { if (fremd.size > 4000) fremd.clear(); fremd.add(core.replace(/\s+/g, " ")); return s; }
    const lead = s.match(/^\s*/)[0], trail = s.match(/\s*$/)[0];
    // Arabisch liest von rechts: Text als eigene Leserichtung kennzeichnen, sonst verrutschen „3D“, Zahlen und Satzzeichen
    if (HC_LANG === "ar" && /[\u0600-\u06ff]/.test(out) && !out.includes("\u2067")) out = out.replace(/^([^\p{L}\p{N}«(]*)(.+)$/su, "$1\u2067$2\u2069");   // Symbol am Anfang bleibt vorn
    return lead + out + trail;
  }

  function textNode(n) {
    const v = n.nodeValue;
    if (done.get(n) === v) return;
    const p = n.parentElement;
    if (!p || SKIP.has(p.tagName) || p.closest("[data-noi18n]")) return;
    const out = t(v);
    if (out !== v) n.nodeValue = out;
    done.set(n, n.nodeValue);
  }
  function element(el) {
    if (el.closest && el.closest("[data-noi18n]")) return;
    for (const a of ["placeholder", "title", "aria-label"]) {
      const v = el.getAttribute && el.getAttribute(a);
      if (v) { const out = t(v); if (out !== v) el.setAttribute(a, out); }
    }
  }
  function walk(root) {
    if (root.nodeType === 3) return textNode(root);
    if (root.nodeType !== 1 || SKIP.has(root.tagName) && root.tagName !== "INPUT" && root.tagName !== "TEXTAREA") return;
    element(root);
    const it = document.createTreeWalker(root, NodeFilter.SHOW_ELEMENT | NodeFilter.SHOW_TEXT);
    let n;
    while ((n = it.nextNode())) n.nodeType === 3 ? textNode(n) : element(n);
  }

  function start() {
    if (!init()) return;
    walk(document.body);
    new MutationObserver((list) => {
      for (const m of list) {
        if (m.type === "characterData") textNode(m.target);
        else if (m.type === "attributes") element(m.target);
        else m.addedNodes.forEach(walk);
      }
    }).observe(document.body, { subtree: true, childList: true, characterData: true, attributes: true, attributeFilter: ["placeholder", "title", "aria-label"] });
    // Meldefenster (alert/confirm/prompt) auch übersetzen
    for (const k of ["alert", "confirm", "prompt"]) {
      const orig = window[k].bind(window);
      window[k] = (msg, ...rest) => orig(t(msg), ...rest);
    }
    document.title = t(document.title);
  }

  return { t, start, walk, offen: () => [...fremd] };   // offen: Texte ohne Übersetzung (für den Sprachtest)
})();

document.addEventListener("DOMContentLoaded", () => HC_I18N.start());
