// Home Control – © 2026 Niko.T (github.com/niko-apps) · MIT-Lizenz
// Klimageräte aller Hersteller: bekannte Marken, Suche in der ganzen Liste von Home Assistant, eigene Einträge.
// Home Control bedient jedes Gerät, das in Home Assistant als Klimagerät auftaucht – egal von wem es ist.
"use strict";
const ha = require("./ha");
const { settings, saveSettings } = require("./core");

// [Name, Kennung der Integration, bei HACS zusätzlich die Quelle]. Geprüft am 23.12.2026 an den Listen von Home Assistant und HACS.
const BEKANNT = [
  ["Daikin", "daikin"], ["Daikin Onecta", "daikin_onecta", "jwillemsen/daikin_onecta"], ["Mitsubishi Electric (MELCloud)", "melcloud"], ["Mitsubishi Electric (MELCloud Home)", "melcloud_home"],
  ["Mitsubishi Heavy Industries", "mitsubishi_wf_rac", "blues-sechseck/Mitsubishi-WF-RAC-Integration"], ["Midea", "midea"], ["Midea (im Heimnetz)", "midea_ac_lan", "wuwentao/midea_ac_lan"],
  ["LG", "lg_thinq"], ["Samsung", "smartthings"], ["Panasonic", "panasonic_cc", "sockless-coding/panasonic_cc"], ["Toshiba", "toshiba_ac", "h4de5/home-assistant-toshiba_ac"], ["Fujitsu", "fujitsu_fglair"],
  ["Gree", "gree"], ["Haier, Candy, Hoover", "hon", "gvigroux/hon"], ["Hisense, Gorenje", "connectlife", "oyvindwe/connectlife-ha"], ["Hitachi, Atlantic, Somfy", "overkiz"], ["Electrolux, AEG", "electrolux"], ["Whirlpool", "whirlpool"],
  ["TCL", "tcl_home_unofficial", "nemesa/ha-tcl-home-unofficial-integration"], ["AUX", "aux_cloud", "maeek/ha-aux-cloud"], ["Bosch", "bosch_homecom", "serbanb11/bosch-homecom-hass"], ["Vaillant", "mypyllant", "signalkraft/mypyllant-component"], ["Viessmann", "vicare"],
  ["tado°", "tado"], ["Sensibo", "sensibo"], ["Airzone", "airzone_cloud"], ["AirTouch", "airtouch5"], ["CoolMaster", "coolmaster"], ["Tuya, Smart Life", "tuya"], ["SwitchBot", "switchbot_cloud"], ["Broadlink", "broadlink"],
  ["Netatmo", "netatmo"], ["Google Nest", "nest"], ["ecobee", "ecobee"], ["Honeywell", "evohome"], ["Homematic IP", "homematicip_cloud"], ["Shelly", "shelly"], ["Matter", "matter"], ["KNX", "knx"], ["ESPHome", "esphome"], ["MQTT", "mqtt"],
];
const KENNUNG = /^[a-z][a-z0-9_]{1,60}$/;
let katalog = { at: 0, liste: [] };
// Alles, was Home Assistant kennt (auch selbst installierte Erweiterungen); eine Stunde gemerkt
async function alle() {
  if (Date.now() - katalog.at < 3600_000) return katalog.liste;
  const r = await ha.wsCall("integration/descriptions"), m = new Map();
  const dazu = (d, name, x, marke) => { if (KENNUNG.test(d) && typeof name === "string" && x?.config_flow !== false && !m.has(d)) m.set(d, { domain: d, name: marke && !name.toLowerCase().includes(marke.toLowerCase()) ? `${marke} – ${name}` : name }); };
  for (const teil of [r?.custom, r?.core]) for (const [d, x] of Object.entries(teil?.integration || {})) {
    if (x?.integrations) for (const [u, y] of Object.entries(x.integrations)) dazu(u, y?.name || x.name, y, x.name);
    else if (x?.supported_by && KENNUNG.test(x.supported_by)) { if (!m.has(d)) m.set(d, { domain: x.supported_by, name: x.name, marke: true }); } else dazu(d, x?.name || d, x);
  }
  if (m.size) katalog = { at: Date.now(), liste: [...m.values()] };
  return [...m.values()];
}
const eigene = () => (Array.isArray(settings().climateMakers) ? settings().climateMakers : []);
async function view(q) {
  const such = String(q || "").trim().toLowerCase().slice(0, 40);
  const [cfg, kat] = await Promise.all([ha.wsCall("config_entries/get").catch(() => []), alle().catch(() => [])]), da = new Set((cfg || []).map((e) => e.domain));
  const mach = (name, domain, repo, eigen) => ({ name, domain, ...(repo ? { repo } : {}), ...(eigen ? { eigen: true } : {}), da: !!domain && da.has(domain), bereit: !repo || kat.some((k) => k.domain === domain) });
  let treffer = [];
  if (such.length >= 2) { const bek = new Set(BEKANNT.map((b) => b[1])); treffer = kat.filter((k) => (k.marke || !bek.has(k.domain)) && (k.name.toLowerCase().includes(such) || k.domain.includes(such))).sort((a, b) => a.name.toLowerCase().indexOf(such) - b.name.toLowerCase().indexOf(such) || a.name.localeCompare(b.name)).slice(0, 24).map((k) => mach(k.name, k.domain)); }
  return { liste: BEKANNT.map(([n, d, repo]) => mach(n, d, repo)), eigene: eigene().map((e) => mach(e.name, e.domain || "", null, true)), treffer, katalog: kat.length };
}
function dazu({ name, domain }) {
  const n = String(name || "").trim().slice(0, 40), d = String(domain || "").trim().toLowerCase(); if (n.length < 2) throw new Error("Bitte einen Namen eintragen");
  if (d && !KENNUNG.test(d)) throw new Error("Die Kennung besteht nur aus kleinen Buchstaben, Ziffern und _, zum Beispiel midea_ac_lan");
  const l = eigene().filter((e) => e.name.toLowerCase() !== n.toLowerCase()); if (l.length >= 40) throw new Error("Es sind schon 40 eigene Hersteller eingetragen"); saveSettings({ climateMakers: [...l, { name: n, ...(d ? { domain: d } : {}) }] });
}
function weg(name) { saveSettings({ climateMakers: eigene().filter((e) => e.name !== String(name)) }); }
module.exports = { view, dazu, weg, BEKANNT, _leer: () => { katalog = { at: 0, liste: [] }; } };
