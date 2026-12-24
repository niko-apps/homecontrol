// Home Control – © 2026 Niko.T (github.com/niko-apps) · MIT-Lizenz
// Adressen dieses Servers: lokal (zu Hause) und remote (unterwegs, z. B. über Tailscale).
"use strict";
const http = require("http"), https = require("https");
const { settings } = require("./core");

const TAILSCALE = /^100\.(6[4-9]|[7-9]\d|1[01]\d|12[0-7])\.\d+\.\d+$/;
let gesehen = "";   // zuletzt so von unterwegs erreicht (nur angemeldete Handys)

// „192.168.1.5“ → „http://192.168.1.5:8000“. Leer bleibt leer, Unbrauchbares ergibt null.
function normal(wert, port = settings().port) {
  const t = String(wert ?? "").trim();
  if (!t) return "";
  let u;
  try { u = new URL(/^[a-z][a-z0-9+.-]*:\/\//i.test(t) ? t : "http://" + t); } catch { return null; }
  if (!/^https?:$/.test(u.protocol) || !u.hostname || u.username || u.password || !/^[a-z0-9.:[\]-]+$/i.test(u.hostname)) return null;
  const ohnePort = !/:\d+$/.test(t.replace(/^[a-z]+:\/\//i, "").split(/[/?#]/)[0]);
  return `${u.protocol}//${u.hostname}${u.port ? ":" + u.port : ohnePort && u.protocol === "http:" ? ":" + port : ""}`;
}

function merke(host) {
  const h = String(host || "").toLowerCase(), name = h.replace(/:\d+$/, "");
  if (TAILSCALE.test(name) || /^[a-z0-9-]+(\.[a-z0-9-]+)*\.ts\.net$/.test(name)) gesehen = "http://" + h;
}

// Was die iPhone-App übernehmen kann: gleicher Port wie zu Hause, ohne https
function fuerApp() {
  const r = normal(settings().remoteUrl);
  if (!r) return null;
  const u = new URL(r);
  return { host: u.hostname, port: Number(u.port || (u.protocol === "https:" ? 443 : 80)), https: u.protocol === "https:" };
}

// Sichere Seite, selbst eingetragen (Tailscale, Proxy-Manager): so, wie sie im Browser steht, auch mit Pfad. Leer bleibt leer, ohne https ergibt null.
function sichereSeite(wert) {
  const t = String(wert ?? "").trim(); if (!t) return ""; let u; try { u = new URL(/^[a-z][a-z0-9+.-]*:\/\//i.test(t) ? t : "https://" + t); } catch { return null; }
  if (u.protocol !== "https:" || u.username || u.password || !/^[a-z0-9.:[\]-]+$/i.test(u.hostname) || !/^[\w\-./]*$/.test(u.pathname)) return null;
  return u.origin + u.pathname.replace(/\/+$/, "");
}

async function info() {
  const s = settings(), a = fuerApp();
  return { lokal: normal(s.publicUrl) || "", automatisch: await require("./tts").baseUrl({ auto: true }).catch(() => ""), remote: normal(s.remoteUrl) || "", sicher: sichereSeite(s.sicherUrl) || "", sicherAuto: await sicher(undefined, true), gesehen,
    app: !a || (!a.https && a.port === Number(s.port)) };
}

// Fragt die Adresse ab: ok, zertifikat (abgelaufen oder ungültig), anders (ein anderes Gerät antwortet), aus (keine Antwort)
function pruefe(wert, ms = 5000) {
  const ziel = normal(wert);
  if (!ziel) return Promise.resolve({ stand: "ungueltig" });
  return new Promise((fertig) => {
    const r = (ziel.startsWith("https:") ? https : http).get(ziel + "/health", { timeout: ms, agent: false }, (x) => {
      let t = "";
      x.setEncoding("utf8");
      x.on("data", (c) => { t += c; if (t.length > 4000) r.destroy(); });
      x.on("end", () => {
        let j = null;
        try { j = JSON.parse(t); } catch {}
        fertig(j?.ok === true && j.engine === "node" && j.app ? { stand: "ok", version: String(j.version || "") } : { stand: "anders" });
      });
      x.on("error", () => fertig({ stand: "anders" }));
    });
    r.on("timeout", () => r.destroy(new Error("Zeit abgelaufen")));
    r.on("error", (e) => fertig({ stand: /CERT|SELF_SIGNED|UNABLE_TO|ALTNAME/.test(e.code || "") ? (e.code === "CERT_HAS_EXPIRED" ? "abgelaufen" : "zertifikat") : "aus" }));
    r.on("close", () => fertig({ stand: "aus" }));
  });
}

// Sichere Adresse (https) dieser Oberfläche: über Home Assistant (Home-Assistant-Cloud oder eigene https-Adresse).
// Nur dort geben Browser das Mikrofon frei. Leer, wenn es keine gibt oder Home Control nicht als Add-on läuft.
let sicherMerk = { at: 0, url: "" };
async function sicher(ha = require("./ha"), nurAuto = false) {
  const eigen = !nurAuto && sichereSeite(settings().sicherUrl); if (eigen) return eigen;
  if (Date.now() - sicherMerk.at < 300_000) return sicherMerk.url;
  let url = "";
  try {
    const [netz, seiten] = await Promise.all([ha.wsCall("network/url"), ha.wsCall("get_panels")]);
    const basis = [netz?.cloud, netz?.external].find((u) => /^https:\/\/[^/]+/.test(String(u || "")));
    const seite = Object.values(seiten || {}).find((p) => /(^|_)homecontrol$/.test(String(p?.config?.addon || "")));
    if (basis && seite && /^[\w-]+$/.test(seite.url_path)) url = basis.replace(/\/+$/, "") + "/" + seite.url_path;
  } catch { return ""; }   // Home Assistant gerade nicht erreichbar: beim nächsten Mal wieder fragen
  sicherMerk = { at: Date.now(), url };
  return url;
}

module.exports = { normal, sichereSeite, merke, info, pruefe, fuerApp, sicher, _vergiss: () => (sicherMerk = { at: 0, url: "" }) };
