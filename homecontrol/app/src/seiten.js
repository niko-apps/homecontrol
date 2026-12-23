// Home Control – © 2026 Niko.T (github.com/niko-apps) · MIT-Lizenz
// Öffentliche Seiten: Datenschutz, Hilfe und Impressum als fertige HTML-Dateien (deutsch und englisch) bauen und auf GitHub Pages stellen.
// Sie liegen im eigenen Zweig „gh-pages“. Jeder Upload ersetzt ihn ganz, damit frühere Angaben nicht im Verlauf stehen bleiben.
"use strict";
const fs = require("fs"), path = require("path"), crypto = require("crypto");
const { settings, saveSettings, readJSON, writeJSON, log } = require("./core");
const { TEXTE } = require("./seitentexte");

const DATEI = "seiten.json", ZWEIG = "gh-pages";
const FELDER = { name: 80, strasse: 80, ort: 80, land: 60, mail: 120, telefon: 40, zusatzDe: 1500, zusatzEn: 1500 };
const SEITEN = [["privacy", "Datenschutz", "Privacy"], ["support", "Hilfe", "Help"], ["impressum", "Impressum", "Legal notice"]];
const LAND_EN = { deutschland: "Germany", "österreich": "Austria", schweiz: "Switzerland" };
const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
const verhuellt = (s) => [...String(s)].map((c) => `&#${c.codePointAt(0)};`).join("");   // E-Mail und Telefon: für Menschen normal lesbar, für einfache Adress-Sammler nicht
const repo = () => (/^[\w.-]+\/[\w.-]+$/.test(settings().seitenRepo) ? settings().seitenRepo : "");
const adresse = (r = repo()) => { const [wer, was] = r.split("/"); return process.env.HOMECONTROL_SEITEN_URL || `https://${wer.toLowerCase()}.github.io/${was}`; };
const daten = () => { const d = readJSON(DATEI, {}).daten || {}; return Object.fromEntries(Object.keys(FELDER).map((k) => [k, String(d[k] || "")])); };

function speichere(neu) {
  const d = daten();
  for (const [k, max] of Object.entries(FELDER)) if (k in (neu || {})) d[k] = String(neu[k] ?? "").replace(k.startsWith("zusatz") ? /[^\S\n]+/g : /\s+/g, " ").trim().slice(0, max);
  if (d.mail && !/^[^\s@<>"]+@[^\s@<>"]+\.[^\s@<>".]{2,}$/.test(d.mail)) throw new Error("Das ist keine gültige E-Mail-Adresse.");
  if (d.telefon && !/^\+?[\d ()/.-]{5,}$/.test(d.telefon)) throw new Error("Das ist keine gültige Telefonnummer.");
  writeJSON(DATEI, { ...readJSON(DATEI, {}), daten: d });
}

// ---------- Seiten bauen ----------
function kontakt(d, en, mitZusatz) {
  const zusatz = mitZusatz ? (en ? d.zusatzEn || d.zusatzDe : d.zusatzDe) : "";
  if (![d.name, d.strasse, d.ort, d.mail, d.telefon, zusatz].some(Boolean)) return "";
  const post = [d.name || "Niko.T", d.strasse, d.ort, d.strasse || d.ort ? (en ? LAND_EN[d.land.toLowerCase()] || d.land : d.land) : ""].filter(Boolean).map(esc).join("<br>");
  const wege = [d.mail && `${en ? "Email" : "E-Mail"}: ${mailLink(d)}`, d.telefon && `${en ? "Phone" : "Telefon"}: <a href="tel:${verhuellt(d.telefon.replace(/[^\d+]/g, ""))}">${verhuellt(d.telefon)}</a>`].filter(Boolean).join("<br>");
  return `<address>${post}</address>${wege ? `<p>${wege}</p>` : ""}${zusatz ? `<p>${esc(zusatz).replace(/\n/g, "<br>")}</p>` : ""}`;
}
const mailLink = (d) => (d.mail ? `<a href="${verhuellt("mailto:" + d.mail)}">${verhuellt(d.mail)}</a>` : "");

const CSS = `:root{color-scheme:dark;--g:#101316;--f:#1a1f23;--l:#30373d;--t:#eef2f3;--m:#a9b4b9;--a:#5ef2d1}
*{box-sizing:border-box}html{background:var(--g);-webkit-text-size-adjust:100%}body{margin:0;color:var(--t);font:17px/1.6 -apple-system,BlinkMacSystemFont,"Segoe UI",Roboto,sans-serif}
::selection{background:var(--a);color:#06231c}a{color:var(--a);text-underline-offset:.2em;text-decoration-thickness:1px}a:hover{text-decoration-thickness:2px}
.s{position:absolute;opacity:0;pointer-events:none}header,main,footer{max-width:46rem;margin:0 auto;padding:0 max(20px,env(safe-area-inset-left))}
header{display:flex;flex-wrap:wrap;align-items:center;gap:12px 20px;padding-top:24px;padding-bottom:18px;border-bottom:1px solid var(--l)}
.logo{display:flex;align-items:center;gap:12px;color:var(--t);text-decoration:none;font-weight:650;font-size:1.05rem;margin-right:auto}.logo svg{width:36px;height:36px;border-radius:9px}
.w{display:flex;border:1px solid var(--l);border-radius:99px;padding:3px}.w label{padding:5px 14px;border-radius:99px;font-size:.88rem;color:var(--m);cursor:pointer}.w label:hover{color:var(--t)}
#de:checked~header [for=de],#en:checked~header [for=en]{background:var(--a);color:#06231c;font-weight:600}#de:focus-visible~header [for=de],#en:focus-visible~header [for=en]{outline:2px solid var(--a);outline-offset:3px}
nav{flex-basis:100%;display:flex;flex-wrap:wrap;gap:4px 22px;font-size:.95rem}nav a{color:var(--m);text-decoration:none;padding:6px 0}nav a:hover{color:var(--t)}nav a[aria-current]{color:var(--t);box-shadow:0 2px 0 var(--a)}
#de:checked~* .en,#en:checked~* .de{display:none}h1{font-size:clamp(1.9rem,6vw,2.6rem);line-height:1.15;letter-spacing:-.02em;margin:40px 0 20px;text-wrap:balance}h2{font-size:1.22rem;line-height:1.3;margin:36px 0 8px;text-wrap:balance}
p,ul,ol,address{margin:0 0 14px;font-style:normal}ul,ol{padding-left:1.25em}li{margin:0 0 7px}li::marker{color:var(--a)}article{overflow-wrap:anywhere}
.kurz{background:var(--f);border:1px solid var(--l);border-radius:16px;padding:18px 20px 11px}.kurz b{display:block;margin-bottom:8px}.gross{font-size:1.2rem;line-height:1.5;color:var(--m)}
.wege{list-style:none;padding:0;margin-top:28px;border-top:1px solid var(--l)}.wege li{display:flex;flex-wrap:wrap;gap:2px 16px;justify-content:space-between;padding:15px 0;margin:0;border-bottom:1px solid var(--l)}.wege a{font-weight:600}.wege span{color:var(--m)}
details{border-bottom:1px solid var(--l)}summary{cursor:pointer;padding:13px 0;font-weight:600}summary::marker{color:var(--a)}summary:hover{color:var(--a)}details p{color:#cfd7da}a:focus-visible,summary:focus-visible{outline:2px solid var(--a);outline-offset:3px;border-radius:4px}
footer{margin-top:52px;padding-top:18px;padding-bottom:40px;border-top:1px solid var(--l);color:var(--m);font-size:.9rem;display:flex;flex-wrap:wrap;gap:4px 18px;justify-content:space-between}@media print{:root{--g:#fff;--f:#fff;--l:#ccc;--t:#000;--m:#444;--a:#065f4c}nav,.w{display:none}}`;
// Sprache: aus dem Link (#de/#en), sonst aus dem Browser. Ohne JavaScript bleibt Deutsch gewählt, umschalten geht trotzdem.
const JS = `(function(){var d=document,q=function(i){return d.getElementById(i)},T=__T__;function an(s,l){q(s).checked=true;d.documentElement.lang=s;d.title=T[s];d.querySelectorAll('[data-in]').forEach(function(a){a.href=a.getAttribute('data-in')+'#'+s});if(l)try{history.replaceState(null,'','#'+s)}catch(e){}}
var h=location.hash.slice(1);an(h=='de'||h=='en'?h:/^de/i.test(navigator.language||'de')?'de':'en');['de','en'].forEach(function(s){q(s).onchange=function(){an(s,1)}})})()`;

const LOGO = () => fs.readFileSync(path.join(__dirname, "..", "web", "logo.svg"), "utf8");
function seite(id, d, r, stand, pruef) {
  const t = TEXTE[id], voll = !!(d.name && d.strasse && d.ort), mail = mailLink(d), titel = (s) => (id === "start" ? "Home Control" : `${t[s].titel} · Home Control`), beide = (de, en) => `<span class="de">${de}</span><span class="en" lang="en">${en}</span>`;
  const innen = (s) => t[s].html(id === "privacy" || id === "impressum" ? kontakt(d, s === "en", id === "impressum") : "", r, mail, voll).trim();
  const am = (s) => (stand ? new Date(stand).toLocaleDateString(s === "de" ? "de-DE" : "en-GB", { day: "numeric", month: "long", year: "numeric", timeZone: "Europe/Berlin" }) : "");
  return `<!doctype html>
<html lang="de"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1,viewport-fit=cover">
<title>${titel("de")}</title><meta name="description" content="Home Control by Niko.T: ${esc(t.de.titel)} / ${esc(t.en.titel)}"><meta name="home-control-stand" content="${pruef}"><meta name="theme-color" content="#101316">
<link rel="icon" href="logo.svg"><style>${CSS}</style></head><body>
<input class="s" type="radio" name="s" id="de" checked aria-label="Deutsch"><input class="s" type="radio" name="s" id="en" aria-label="English">
<header><a class="logo" href="index.html" data-in="index.html">${LOGO().replace(/<svg /, '<svg aria-hidden="true" ').trim()}<span>Home Control</span></a><div class="w"><label for="de">Deutsch</label><label for="en">English</label></div>
<nav>${SEITEN.map(([k, de, en]) => `<a href="${k}.html" data-in="${k}.html"${k === id ? ' aria-current="page"' : ""}>${beide(de, en)}</a>`).join("")}<a href="https://github.com/${esc(r)}">GitHub</a></nav></header>
<main>${["de", "en"].map((s) => `<article class="${s}" lang="${s}"><h1>${t[s].titel}</h1>${innen(s)}</article>`).join("\n")}</main>
<footer><span>by Niko.T · <a href="https://github.com/niko-apps">@niko-apps</a></span>${stand ? `<span>${beide("Stand: " + am("de"), "Last updated: " + am("en"))}</span>` : ""}</footer>
<script>${JS.replace("__T__", JSON.stringify({ de: titel("de"), en: titel("en") }))}</script></body></html>
`;
}
// Alle Dateien der Seiten. „pruef“ erkennt später, ob genau dieser Inhalt online steht (ohne Datum gerechnet).
function pruefwert(d) { return crypto.createHash("sha256").update(["start", "privacy", "support", "impressum"].map((id) => seite(id, d, repo(), "", "")).join("\n")).digest("hex").slice(0, 16); }
function baue(d, stand = new Date().toISOString()) {
  const p = pruefwert(d), f = (id) => seite(id, d, repo(), stand, p);
  return { "index.html": f("start"), "privacy.html": f("privacy"), "support.html": f("support"), "impressum.html": f("impressum"), "logo.svg": LOGO(), ".nojekyll": "" };
}

function info() {
  const m = readJSON(DATEI, {}), r = repo();
  return { repo: r, daten: daten(), schluessel: !!settings().ghToken, schluesselBis: settings().ghToken ? m.schluesselBis || "" : "", am: m.hoch?.am || "", geaendert: !!m.hoch && m.hoch.pruef !== pruefwert(daten()),
    adressen: r ? Object.fromEntries(SEITEN.map(([k]) => [k, `${adresse(r)}/${k}.html`])) : {} };
}

// ---------- GitHub ----------
async function github(method, was, body, { ohneFehler = [], token = settings().ghToken } = {}) {
  let a;
  try {
    a = await fetch(`${process.env.HOMECONTROL_GITHUB_API || "https://api.github.com"}/repos/${repo()}${was}`, { method, signal: AbortSignal.timeout(20000), body: body && JSON.stringify(body),
      headers: { authorization: "Bearer " + token, accept: "application/vnd.github+json", "x-github-api-version": "2022-11-28", "user-agent": "HomeControl", ...(body ? { "content-type": "application/json" } : {}) } });
  } catch { throw new Error("GitHub ist gerade nicht erreichbar. Versuche es in ein paar Minuten noch einmal."); }
  const j = await a.json().catch(() => ({}));
  if (a.ok || ohneFehler.includes(a.status)) return { status: a.status, ok: a.ok, bis: a.headers.get("github-authentication-token-expiration") || "", ...j };
  log(`[SEITEN] GitHub antwortet ${a.status} auf ${method} ${was}`);
  throw new Error(a.status === 401 ? "GitHub nimmt den Schlüssel nicht an. Er ist falsch oder abgelaufen." : a.status === 404 ? "GitHub findet das Projekt mit diesem Schlüssel nicht. Wähle beim Erstellen „Only select repositories“ und dort dein Projekt aus."
    : a.status === 403 ? "Der Schlüssel darf nicht hochladen. Er braucht bei „Contents“ das Recht „Read and write“." : `GitHub meldet einen Fehler (${a.status}). Versuche es in ein paar Minuten noch einmal.`);
}
// Erst prüfen, dann speichern. Ein loser Textbaustein („blob“) zeigt, ob der Schlüssel schreiben darf, ohne dass sich im Projekt etwas ändert.
async function setzeSchluessel(wert) {
  const token = String(wert || "").trim();
  if (!token) { saveSettings({ ghToken: "" }); log("[SEITEN] GitHub-Schlüssel entfernt"); return; }
  if (!repo()) throw new Error("Es ist kein GitHub-Projekt eingestellt.");
  if (!/^[A-Za-z0-9_]{30,255}$/.test(token)) throw new Error("Das ist kein GitHub-Schlüssel. Er beginnt mit „github_pat_“.");
  const { bis } = await github("POST", "/git/blobs", { content: "Home Control", encoding: "utf-8" }, { token });
  saveSettings({ ghToken: token });
  const t = Date.parse(bis.replace(/^(\S+) (\S+) (UTC|[+-]\d{4})$/, (_, d, z, o) => `${d}T${z}${o === "UTC" ? "Z" : o}`));
  writeJSON(DATEI, { ...readJSON(DATEI, {}), schluesselBis: Number.isFinite(t) ? new Date(t).toISOString() : "" });
  log("[SEITEN] GitHub-Schlüssel gespeichert");
}

let laeuft = null;
function hoch() { return (laeuft ||= hochladen().finally(() => (laeuft = null))); }
async function hochladen() {
  if (!repo()) throw new Error("Es ist kein GitHub-Projekt eingestellt.");
  if (!settings().ghToken) throw new Error("Trage zuerst den GitHub-Schlüssel ein.");
  const am = new Date().toISOString(), d = daten(), dateien = baue(d, am), P = await github("GET", "");
  // Eigener Absender: sonst schriebe GitHub die private E-Mail-Adresse des Kontos in den öffentlichen Verlauf
  const wer = { name: "Niko.T", email: `${P.owner.id}+${P.owner.login}@users.noreply.github.com`, date: am };
  const baum = await github("POST", "/git/trees", { tree: Object.entries(dateien).map(([p, content]) => ({ path: p, mode: "100644", type: "blob", content })) });
  const stand = await github("POST", "/git/commits", { message: "Öffentliche Seiten aktualisiert", tree: baum.sha, parents: [], author: wer, committer: wer });
  const r = await github("PATCH", `/git/refs/heads/${ZWEIG}`, { sha: stand.sha, force: true }, { ohneFehler: [404, 422] });
  if (!r.ok) await github("POST", "/git/refs", { ref: `refs/heads/${ZWEIG}`, sha: stand.sha });
  writeJSON(DATEI, { ...readJSON(DATEI, {}), hoch: { am, pruef: pruefwert(d) } });
  log("[SEITEN] Öffentliche Seiten hochgeladen");
}
// Steht der letzte Upload schon im Internet? ok = ja, alt = noch der vorige Stand, fehlt = keine Seite, aus = keine Antwort
async function pruefe() {
  if (!repo()) return {}; const p = readJSON(DATEI, {}).hoch?.pruef || pruefwert(daten());
  return Object.fromEntries(await Promise.all(SEITEN.map(async ([k]) => {
    try { const a = await fetch(`${adresse()}/${k}.html?z=${Date.now()}`, { signal: AbortSignal.timeout(10000) }); return [k, a.status === 404 ? "fehlt" : !a.ok ? "aus" : (await a.text()).includes(`content="${p}"`) ? "ok" : "alt"]; } catch { return [k, "aus"]; }
  })));
}

module.exports = { baue, daten, speichere, info, setzeSchluessel, hoch, pruefe, pruefwert, SEITEN };
