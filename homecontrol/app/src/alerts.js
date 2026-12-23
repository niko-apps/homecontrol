// Home Control – © 2026 Niko.T (github.com/niko-apps) · MIT-Lizenz
// Home Guard meldet den Admins, wenn eine Person (z. B. ein neuer Benutzer) eine Tür öffnet
// oder etwas versucht, das gerade gesperrt ist. Je Person einstellbar: Mitteilung oder Anruf,
// dazu Ruhefenster (an welchen Tagen/Uhrzeiten nur Mitteilung oder ganz still).
"use strict";
const house = require("./house");
const phones = require("./phones");
const ha = require("./ha");
const { log, readJSON } = require("./core");

const last = new Map();
async function nameOf(id) {
  const local = house.localPersons().find((p) => p.id === id);
  if (local) return local.name;
  try { return (await ha.persons()).find((p) => p.id === id)?.name || id; } catch { return id; }
}
function adminIds() {
  const targets = Object.keys(readJSON("notify_targets.json", {}));
  const withPhone = phones.list().map((p) => p.personId).filter(Boolean);
  return [...new Set([...targets, ...withPhone])].filter((id) => house.rightsOf(id).admin);
}

async function handle(e) {
  if (!e.person || !["unlock", "denied"].includes(e.kind)) return;
  const a = house.permissions().persons[e.person]?.alerts;
  if (!a || (e.kind === "unlock" && !a.unlock) || (e.kind === "denied" && !a.denied)) return;
  if (house.rightsOf(e.person).admin) return;
  const key = e.person + e.kind + e.detail;
  if (Date.now() - (last.get(key) || 0) < 3 * 60_000) return;      // nicht dauernd dasselbe melden
  last.set(key, Date.now());
  let how = a.how;
  for (const q of a.quiet || []) if (house.inWindow(q)) how = q.mode === "silent" ? "none" : how === "none" ? "none" : "notify";
  const name = await nameOf(e.person);
  const text = e.kind === "unlock" ? `${name} hat geöffnet: ${e.detail}` : `${name} hat es versucht, aber Home Guard hat blockiert – ${e.detail}`;
  if (how === "none") return log(`[HOME GUARD] Ruhe – keine Meldung: ${text}`);
  const ids = adminIds();
  if (!ids.length) return log("[HOME GUARD] Keine Admin-Person mit Handy/Mitteilungen – Meldung nicht zugestellt: " + text);
  if (how === "call") {
    const targets = ids.flatMap((id) => phones.phonesOf(id));
    if (targets.length) { const r = await phones.call("home_guard", text, targets); log(`[HOME GUARD] Anruf: ${text} (${r.sent ? "gesendet" : r.reason})`); if (r.sent) return; }
  }
  const r = await phones.notify(ids, e.kind === "unlock" ? "🔓 Tür geöffnet" : "🛡️ Home Guard hat blockiert", text, { tag: "hc_guard_" + e.kind, url: "/hassio/ingress/local_homecontrol" });
  log(`[HOME GUARD] Mitteilung: ${text} (${r.sent ? "gesendet" : r.reason})`);
}
house.onAccess(handle);
module.exports = { handle };
