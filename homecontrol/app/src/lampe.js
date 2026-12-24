// Home Control – © 2026 Niko.T (github.com/niko-apps) · MIT-Lizenz
// Lampen an einem Schaltmodul: Home Assistant meldet sie als „Schalter“. Der Name verrät, dass Licht daran hängt.
// Dann zeigt Home Control eine Lampe statt einer Steckdose, zählt sie zu den Lichtern und schaltet sie mit „Alles aus“.
"use strict";
const JA = new RegExp(["licht(?!schranke|sensor)", "lampe", "leuchte", "beleuchtung", "strahler", "\\bspots?\\b", "\\blights?\\b", "\\blamps?\\b", "\\bluz\\b", "\\bluces\\b", "lumi[eè]re", "l[aá]mpara", "lampada", "\\bluci\\b", "\\bluce\\b",
  "sv[eě]tl", "[sś]wiat[lł]", "\\blampa", "l[aá]mpa", "\\blys\\b", "ljus", "\\bvalo", "f[eé]ny", "lumin[aă]", "свет", "світл", "ламп", "ışık", "\\blamba", "φως", "φώτα", "λάμπα", "灯", "燈", "照明", "ライト", "ランプ", "조명", "전등", "램프", "đèn", "ไฟ", "ضوء", "إضاءة", "مصباح", "लाइट", "बत्ती"].join("|"), "i");
// Das ist kein Licht, auch wenn „Licht“ oder „LED“ im Namen steckt
const NEIN = /steckdose|stecker|\bplug\b|socket|outlet|sensor|status|anzeige|indi[ck]ator|backlight|hintergrundbeleuchtung|display|kindersicherung|child.?lock|automati|heizdecke|w[äa]rmedecke|ventilator|\bfan\b|kaffee|espresso|waschmasch|trockner|heizung|heizk[öo]rper/i;
const ART = /^(switch|input_boolean)\./;
function ist(id, name = "") {
  if (!ART.test(id)) return false; const t = `${name} ${String(id).split(".")[1]}`.replace(/_/g, " ");
  return JA.test(t) && !NEIN.test(t);
}
module.exports = { ist };
