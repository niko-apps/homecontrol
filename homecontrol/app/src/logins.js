// Home Control – © 2026 Niko.T (github.com/niko-apps) · MIT-Lizenz
// Anmeldung in der App: Jede Person kann ihr eigenes Passwort haben. Nach der Anmeldung bekommt das Handy einen eigenen
// Zugangsschlüssel, der fest zu dieser Person gehört. Gespeichert werden nur Prüfsummen (logins.json), nie Passwörter oder Schlüssel.
"use strict";
const crypto = require("crypto");
const { readJSON, writeJSON, log } = require("./core");

const PREFIX = "hcd_", MIN = 6;
const load = () => ({ persons: {}, devices: [], ...readJSON("logins.json", {}) });
const save = (d) => writeJSON("logins.json", d);
const sha = (s) => crypto.createHash("sha256").update(String(s)).digest("hex");
const slow = (pw, salt) => crypto.scryptSync(String(pw), salt, 32);

function hasPassword(personId) { return !!load().persons[personId]; }
// behalte = Zugangsschlüssel des Handys, auf dem die Person ihr Passwort gerade selbst ändert: Das bleibt angemeldet
function setPassword(personId, password, behalte = null) {
  if (!personId) throw new Error("Person fehlt");
  const d = load();
  if (password == null || password === "") delete d.persons[personId];
  else {
    if (String(password).length < MIN) throw new Error(`Das Passwort braucht mindestens ${MIN} Zeichen.`);
    const salt = crypto.randomBytes(12).toString("hex");
    d.persons[personId] = { salt, hash: slow(password, salt).toString("hex"), changed: new Date().toISOString() };
  }
  const hier = behalte ? sha(behalte) : null;
  d.devices = d.devices.filter((x) => x.personId !== personId || (hier && x.hash === hier));   // alle anderen Handys dieser Person müssen sich neu anmelden
  save(d);
  log(`[ANMELDUNG] Passwort ${d.persons[personId] ? "gesetzt" : "entfernt"}: ${personId}`);
}
function check(personId, password) {
  const p = load().persons[personId];
  return !!p && crypto.timingSafeEqual(Buffer.from(p.hash, "hex"), slow(password, p.salt));
}
// Ändert sich bei jedem neuen Passwort (null = keins). Damit gilt eine gemerkte Anmeldung sofort nicht mehr.
function stamp(personId) { const p = load().persons[personId]; return p ? p.salt : null; }
// Neuer Zugangsschlüssel für ein Handy. Ein Handy hat immer nur einen.
function issue(personId, phoneId) {
  const d = load(), token = PREFIX + crypto.randomBytes(32).toString("base64url");
  d.devices = d.devices.filter((x) => x.phoneId !== phoneId);
  d.devices.push({ hash: sha(token), personId, phoneId, at: new Date().toISOString() });
  save(d);
  return token;
}
function session(token) {
  if (!String(token || "").startsWith(PREFIX)) return null;
  const hash = sha(token), x = load().devices.find((e) => e.hash === hash);
  return x ? { personId: x.personId, phoneId: x.phoneId } : null;
}
function dropToken(token) { const d = load(), h = sha(token), n = d.devices.length; d.devices = d.devices.filter((x) => x.hash !== h); if (d.devices.length !== n) save(d); }
const gleich = (a, b) => !!b && crypto.timingSafeEqual(crypto.createHash("sha256").update(String(a)).digest(), crypto.createHash("sha256").update(String(b)).digest());
function dropPhone(phoneId) { const d = load(), n = d.devices.length; d.devices = d.devices.filter((x) => x.phoneId !== phoneId); if (d.devices.length !== n) save(d); }
function dropPerson(personId) { const d = load(); delete d.persons[personId]; d.devices = d.devices.filter((x) => x.personId !== personId); save(d); }

module.exports = { hasPassword, setPassword, check, stamp, issue, session, dropToken, gleich, dropPhone, dropPerson, MIN };
