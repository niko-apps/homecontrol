// Home Control – © 2026 Niko.T (github.com/niko-apps) · MIT-Lizenz
// Schreibt Anleitungen in allen 30 Sprachen aus den Hilfetexten der App, damit beide immer dasselbe sagen.
// Aufruf: node tools/howto_sprachen.js   → anleitungen/mikrofon/<sprache>.md und die Sprachliste in HowTo_Mikrofon_im_Browser.md
"use strict";
const fs = require("fs"), path = require("path"), R = path.join(__dirname, ".."), lies = (f) => JSON.parse(fs.readFileSync(path.join(R, f), "utf8"));
const NAME = { de: "Deutsch", en: "English", ar: "العربية", bg: "Български", cs: "Čeština", da: "Dansk", el: "Ελληνικά", es: "Español", fi: "Suomi", fr: "Français", hi: "हिन्दी", hr: "Hrvatski", hu: "Magyar", id: "Indonesia", it: "Italiano", ja: "日本語", ko: "한국어", nl: "Nederlands", no: "Norsk", pl: "Polski", pt: "Português", ro: "Română", ru: "Русский", sr: "Српски", sv: "Svenska", th: "ไทย", tr: "Türkçe", uk: "Українська", vi: "Tiếng Việt", zh: "中文" };
const ORDNER = [["mikrofon", "mikrofon", "HowTo_Mikrofon_im_Browser.md"]];
for (const [thema, ordner, liste] of ORDNER) {
  const ziel = path.join(R, "anleitungen", ordner); fs.mkdirSync(ziel, { recursive: true }); const alle = Object.keys(NAME);
  for (const c of alle) {
    const [titel, text] = c === "de" ? lies("tools/i18n/help_de.json")[thema] : lies(`tools/i18n/src/${c}.json`).help[thema];
    const koerper = text.replace(/^• /gm, "- "), kopf = c === "ar" ? `<div dir="rtl">\n\n` : "", fuss = c === "ar" ? `\n\n</div>` : "";
    fs.writeFileSync(path.join(ziel, c + ".md"), `${kopf}# ${titel}\n\n${koerper}${fuss}\n\n---\n[${NAME.de} · ${NAME.en} · … 30](../${liste}#sprachen) · © 2026 Niko.T ([@niko-apps](https://github.com/niko-apps)) · Home Control\n`);
  }
  const f = path.join(R, "anleitungen", liste), t = fs.readFileSync(f, "utf8"), zeile = alle.map((c) => `[${NAME[c]}](${ordner}/${c}.md)`).join(" · "), neu = t.replace(/(<!-- sprachen -->)[\s\S]*?(<!-- \/sprachen -->)/, `$1\n${zeile}\n$2`);
  if (!/<!-- sprachen -->/.test(t)) throw new Error("Platz für die Sprachliste fehlt in " + liste); fs.writeFileSync(f, neu); console.log(thema, alle.length, "Sprachen");
}
