// Home Control – © 2026 Niko.T (github.com/niko-apps) · MIT-Lizenz
// Eigenes Konto auf diesem Gerät: Wer ist angemeldet, abmelden, das eigene Passwort ändern (nur mit Erlaubnis, siehe Personen).
// Ein Wand-Tablet hat keinen eigenen Zugangsschlüssel. Nach dem Abmelden bleibt es in phones.json als „abgemeldet“ stehen und
// bekommt vom Server nichts mehr, bis jemand das Passwort der Person, das App-Passwort oder die Tablet-PIN eingibt.
"use strict";
const { settings, log } = require("./core");
const house = require("./house");
const logins = require("./logins");
const phones = require("./phones");

const fehler = (text, status = 400, falsch = null) => Object.assign(new Error(text), { status, falsch });
const tabletVon = (who) => { const p = who.phoneId ? phones.get(String(who.phoneId)) : null; return p?.kind === "tablet" ? p : null; };
const istAbgemeldet = (p) => !!p?.abgemeldet && p.kind === "tablet" && !!settings().logoutTablet;   // Knopf für Tablets ausgeschaltet = alle Tablets wieder frei
const darfPasswort = (id) => !!id && logins.hasPassword(id) && house.rightsOf(id).password;

function view(who, { ingress = false, eigen = false } = {}) {
  const t = tabletVon(who), s = settings();
  return { name: who.personName || "", eigen, tablet: !!t, abgemeldet: istAbgemeldet(t), knopf: ingress ? false : t ? !!s.logoutTablet : s.logoutPhone !== false,
    passwort: !ingress && darfPasswort(who.personId), min: logins.MIN };
}
function abmelden(who, token) {
  const t = tabletVon(who);
  if (t) { if (!settings().logoutTablet) throw fehler("Abmelden ist an Wand-Tablets ausgeschaltet.", 403); phones.update(t.id, { abgemeldet: true }); }
  else logins.dropToken(token);
  log(`[ANMELDUNG] ${who.personName || "Unbekannt"} hat sich abgemeldet${t ? ` (Tablet „${t.name}“)` : ""}`);
  return { ok: true };
}
function anmelden(who, body) {
  const t = tabletVon(who), pw = String(body.passwort || "").trim(); if (!t) throw fehler("Dieses Gerät ist kein Wand-Tablet.");
  if (!pw) throw fehler("Bitte das Passwort eingeben.");
  let ok = !!who.personId && logins.check(who.personId, pw) || logins.gleich(pw, settings().apiSecret);
  if (!ok && /^\d{4,8}$/.test(pw) && settings().tabletPinHash) { require("./tablets").unlock(who.phoneId, pw); ok = true; }
  if (!ok) throw fehler("Das Passwort stimmt nicht.", 403, (who.personId || "") + pw);
  phones.update(t.id, { abgemeldet: false }); log(`[ANMELDUNG] Tablet „${t.name}“ ist wieder angemeldet`);
  return { ok: true };
}
function passwort(who, body, token) {
  if (!darfPasswort(who.personId)) throw fehler("Das Passwort darfst du nicht selbst ändern. Frag jemanden, der Home Control verwaltet.", 403);
  const alt = String(body.alt || "").trim(), neu = String(body.neu || "").trim();
  if (!logins.check(who.personId, alt)) throw fehler("Das bisherige Passwort stimmt nicht.", 403, who.personId + alt);
  if (neu.length < logins.MIN) throw fehler(`Das Passwort braucht mindestens ${logins.MIN} Zeichen.`);
  if (neu === alt) throw fehler("Das ist das bisherige Passwort. Bitte ein anderes wählen.");
  logins.setPassword(who.personId, neu, token);
  return { ok: true };
}
module.exports = { istAbgemeldet, view, abmelden, anmelden, passwort };
