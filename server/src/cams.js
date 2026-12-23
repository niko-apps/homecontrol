// Home Control – © 2026 Niko.T (github.com/niko-apps) · MIT-Lizenz
// Kamerabilder mit Gedächtnis: Manche Kameras liefern zwischendurch für eine Minute kein Bild (z. B. UniFi Protect über Home Assistant).
// Dann kommt das letzte gute Bild mit seinem Alter, statt dass die Karte leer bleibt. Schauen mehrere Geräte zugleich, wird nur einmal gefragt.
// Die Bilder liegen nur im Arbeitsspeicher, nie auf der Platte.
"use strict";
const ha = require("./ha");

const FRISCH = 1500;               // so lange gilt ein Bild als „gerade eben“ (mehrere Geräte schauen zugleich)
const GEDULD = 3000;               // dauert es länger und gibt es ein Bild, kommt erst einmal das letzte
const ALT = 15 * 60_000;           // ältere Bilder führen in die Irre: dann lieber keins
const bilder = new Map(), laeuft = new Map();
let env = { hol: (id) => ha.cameraImage(id), now: () => Date.now(), geduld: GEDULD };
function setEnv(x) { env = { hol: (id) => ha.cameraImage(id), now: () => Date.now(), geduld: GEDULD, ...x }; bilder.clear(); laeuft.clear(); }

function hol(id) {
  if (laeuft.has(id)) return laeuft.get(id);
  const p = Promise.resolve().then(() => env.hol(id)).then((b) => {
    if (!b?.data?.length) throw new Error("Die Kamera hat ein leeres Bild geschickt");
    const x = { data: b.data, type: b.type, at: env.now() }; bilder.set(id, x); return x;
  }).finally(() => laeuft.delete(id));
  laeuft.set(id, p); return p;
}
// → { data, type, alter } (alter in Sekunden, 0 = gerade eben)
async function bild(id) {
  const da = bilder.get(id), jetzt = env.now(), brauchbar = da && jetzt - da.at < ALT;
  if (da && jetzt - da.at < FRISCH) return { ...da, alter: 0 };
  const neu = hol(id); let uhr;
  try {
    const b = brauchbar ? await Promise.race([neu, new Promise((r) => { uhr = setTimeout(r, env.geduld, null); })]) : await neu;
    if (b) return { ...b, alter: 0 };
    neu.catch(() => {});
  } catch (e) { if (!brauchbar) throw e; } finally { clearTimeout(uhr); }
  return { ...da, alter: Math.max(1, Math.round((env.now() - da.at) / 1000)) };
}
module.exports = { bild, setEnv };
