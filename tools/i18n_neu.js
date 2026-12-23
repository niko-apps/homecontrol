// Home Control – © 2026 Niko.T (github.com/niko-apps) · MIT-Lizenz
// Neue, noch nicht übersetzte Texte finden. Aufruf: node tools/i18n_neu.js <texte.json aus i18n_extract> <ausgabe.json>
// Lässt Code-Reste weg (Zeichen-Pfade, CSS-Klassen, Rechenausdrücke) und nimmt Texte vom Server aus tools/i18n/extra_de.json dazu.
"use strict";
const fs = require("fs"), path = require("path"), D = path.join(__dirname, "i18n");
const alle = JSON.parse(fs.readFileSync(process.argv[2], "utf8")), extra = JSON.parse(fs.readFileSync(path.join(D, "extra_de.json"), "utf8"));
const ui = JSON.parse(fs.readFileSync(path.join(D, "src", "en.json"), "utf8")).ui;
const NAMEN = new Set(["Alexa", "Android", "ArrowLeft", "ArrowRight", "DAIKIN", "GET", "Hallo Haus", "Hey Jarvis", "Hey Mycroft", "Okay Nabu", "UV-Index", "Online", "Live", "D - 0.3 : d.x", "W - 0.3 : d.y"]);
const CODE = /^', |^[Mm]\d|&&|\|\||\bh\($|Math\.|String\(|accRole|esc\(|join\(|a\.level|data-page|^\+1 |^0 : |\) : \(|^\{?[WM]?\{0\}(\{1\})?$|^M\{0\} |^span |^\d+ c?m$|^\{0\} (m|m²|°C)$/;
const KLASSEN = /^(acc\w+|audialog|chips|daspin|devart|edroom|kam|klima|lg|m2\S+|mdesc|mugrid|musik|muted|ovw-\S+|pille|raum|rollo|rz|rzeile|seg|sndrow|stimm|strong|vstate|warnbox|whocard|whoface|whogrid)( [\w{}-]+)*$/;
const neu = [...new Set([...alle, ...extra])].filter((s) => !(s in ui) && !NAMEN.has(s) && !CODE.test(s) && !KLASSEN.test(s));
fs.writeFileSync(process.argv[3], JSON.stringify(neu, null, 1)); console.log("neu:", neu.length, "Zeichen:", neu.join("").length);
