// Home Control – © 2026 Niko.T (github.com/niko-apps) · MIT-Lizenz
// Texte der öffentlichen Seiten (Datenschutz, Hilfe, Impressum), deutsch und englisch. Gebaut und hochgeladen wird in seiten.js.
// Ändert sich, welche Daten die App, der Server oder das Relay verarbeiten, muss sich auch der Text hier ändern.
"use strict";

// k = Kontakt-Angaben als fertiges HTML (leer = noch nichts eingetragen), mail = E-Mail als Link, voll = Name und ganze Anschrift sind da
const TEXTE = {
  start: {
    de: { titel: "Home Control", html: () => `
<p class="gross">Eine Startseite für die ganze Familie. Ein Add-on für Home Assistant mit Apps fürs Handy und für Wand-Tablets.</p>
<ul class="wege"><li><a href="support.html">Hilfe</a><span>App verbinden, Fragen, Fehler melden</span></li><li><a href="privacy.html">Datenschutz</a><span>Welche Daten wohin gehen</span></li><li><a href="impressum.html">Impressum</a><span>Wer hinter Home Control steht</span></li></ul>` },
    en: { titel: "Home Control", html: () => `
<p class="gross">One home screen for the whole family. An add-on for Home Assistant with apps for phones and wall tablets.</p>
<ul class="wege"><li><a href="support.html">Help</a><span>Connect the app, questions, report a bug</span></li><li><a href="privacy.html">Privacy</a><span>Which data goes where</span></li><li><a href="impressum.html">Legal notice</a><span>Who is behind Home Control</span></li></ul>` },
  },

  privacy: {
    de: { titel: "Datenschutz", html: (k, repo) => `
<div class="kurz"><b>Kurz gesagt</b><ul>
<li>Home Control läuft auf deinem eigenen Rechner. Personen, Geräte, Kalender, Chats und Schlüssel bleiben dort.</li>
<li>Der Herausgeber der App bekommt diese Daten nicht.</li>
<li>Es gibt keine Werbung, kein Tracking und keine Analyse-Dienste.</li>
<li>Nur das Anruf-Relay speichert technische Kennungen deines Handys, damit es klingeln kann.</li></ul></div>
<h2>Wer ist verantwortlich?</h2>
${k || `<p>Herausgeber von Home Control ist Niko.T. Kontakt: <a href="https://github.com/${repo}/issues">github.com/${repo}</a></p>`}
<p>Für die Daten auf einem Home-Control-Server ist die Person verantwortlich, die ihn betreibt. Das bist meistens du selbst oder jemand aus deinem Haushalt.</p>
<h2>Daten auf deinem Server</h2>
<p>Einstellungen, Personen, Rechte, Räume, Kalender, Chats, Protokoll und Zugangsschlüssel liegen nur im Datenordner deines eigenen Servers. Sicherungen von Home Assistant enthalten sie mit. Löschen kannst du sie in Home Control oder indem du das Add-on mit seinen Daten entfernst.</p>
<h2>Dienste, die du selbst verbindest</h2>
<p>Dein Server spricht nur mit Diensten, die du einrichtest oder benutzt. Für sie gelten deren eigene Bedingungen.</p>
<ul>
<li><b>Home Assistant</b> steuert deine Geräte und verschickt Mitteilungen über seine eigene App.</li>
<li><b>Künstliche Intelligenz</b> (Google Gemini, Claude, ChatGPT oder eine KI bei dir zu Hause) bekommt, was du schreibst oder sagst, dazu die nötigen Angaben über dein Zuhause und Bilder, die du ihr gibst. Benutzt wird dein eigener Schlüssel.</li>
<li><b>Wetter</b> (Open-Meteo, Bright Sky) bekommt den Ort deines Zuhauses als Koordinaten oder den Ortsnamen, nach dem du suchst.</li>
<li><b>Kalender und Musik</b> (zum Beispiel iCloud, GMX, Google, Music Assistant) nur, wenn du ein Konto verbindest.</li>
<li><b>Produktbilder:</b> Suchst du ein Bild für ein Gerät, lädt dein Server die Gerätelisten von zigbee2mqtt.io und templates.blakadder.com oder die Produktseite, deren Link du eingibst. Dein Suchwort bleibt dabei auf deinem Server. Nur mit „Im Internet suchen“ geht es an die Google-Bildersuche in deinem Browser.</li>
<li><b>Karten-Apps</b> bekommen eine Adresse erst, wenn du darauf tippst.</li></ul>
<h2>Das Anruf-Relay</h2>
<p>Damit dein Server dein Handy anrufen kann, geht ein kurzes Signal über ein Relay des Herausgebers an Apple oder Google. Das Relay speichert je Handy:</p>
<ul><li>eine zufällige Geräte-Kennung,</li><li>die Push-Kennung von Apple oder Google,</li><li>einen Prüfwert, mit dem sich dein Server ausweist,</li><li>die Art des Handys und den Zeitpunkt der letzten Anmeldung.</li></ul>
<p>Der Anlass des Anrufs, zum Beispiel „Licht brennt noch“, wird nur weitergereicht und nicht gespeichert. Zum Schutz vor Missbrauch zählt das Relay die Anrufe je zufälliger Kennung, ohne Inhalt. Diese Zahlen werden nach höchstens drei Monaten gelöscht.</p>
<p>Der Eintrag verschwindet, wenn du das Handy in Home Control entfernst, wenn Apple oder Google meldet, dass die App gelöscht wurde, spätestens aber 400 Tage nach der letzten Anmeldung.</p>
<p>Das Relay läuft bei Cloudflare. Beim Verbinden wird dort auch die Internet-Adresse (IP) verarbeitet. Rechtsgrundlage ist Art. 6 Abs. 1 Buchst. b DSGVO (der Anruf, den du möchtest) und Buchst. f DSGVO (Schutz vor Missbrauch).</p>
<h2>Auf deinem Handy</h2>
<ul>
<li>Die Adresse deines Servers und die Einstellungen liegen nur auf dem Handy. Auf dem iPhone steckt das Passwort im Schlüsselbund.</li>
<li><b>Mikrofon:</b> nur, während du mit Home Control sprichst.</li>
<li><b>Kamera:</b> nur, wenn du selbst ein Foto aufnimmst.</li>
<li><b>Face ID:</b> bestätigt zum Beispiel das Öffnen der Haustür. Die App erfährt nur, ob es geklappt hat.</li>
<li><b>Lokales Netzwerk:</b> damit die App deinen Server zu Hause findet.</li></ul>
<h2>Diese Internetseiten</h2>
<p>Diese Seiten liegen bei GitHub Pages. GitHub verarbeitet beim Aufruf die Internet-Adresse (IP), um die Seite auszuliefern und zu schützen. Die Seiten selbst setzen keine Cookies und laden nichts von anderen Anbietern.</p>
<h2>Verarbeitung außerhalb der EU</h2>
<p>Cloudflare, Apple, Google und GitHub können Daten auch in den USA verarbeiten.</p>
<h2>Deine Rechte</h2>
<p>Du kannst Auskunft, Berichtigung, Löschung und Einschränkung verlangen, der Verarbeitung widersprechen und dich bei einer Datenschutz-Aufsichtsbehörde beschweren. Das Relay kennt deinen Namen nicht. Am schnellsten löschst du deinen Eintrag selbst: das Handy in Home Control entfernen und die App löschen.</p>` },
    en: { titel: "Privacy", html: (k, repo) => `
<div class="kurz"><b>In short</b><ul>
<li>Home Control runs on your own computer. People, devices, calendars, chats and keys stay there.</li>
<li>The publisher of the app does not receive this data.</li>
<li>There are no ads, no tracking and no analytics services.</li>
<li>Only the call relay stores technical identifiers of your phone, so that it can ring.</li></ul></div>
<h2>Who is responsible?</h2>
${k || `<p>Home Control is published by Niko.T. Contact: <a href="https://github.com/${repo}/issues">github.com/${repo}</a></p>`}
<p>The person who runs a Home Control server is responsible for the data on it. In most cases that is you or someone in your household.</p>
<h2>Data on your server</h2>
<p>Settings, people, permissions, rooms, calendars, chats, the log and access keys are stored only in the data folder of your own server. Home Assistant backups include them. You can delete them in Home Control or by removing the add-on together with its data.</p>
<h2>Services you connect yourself</h2>
<p>Your server only talks to services that you set up or use. Their own terms apply.</p>
<ul>
<li><b>Home Assistant</b> controls your devices and sends notifications through its own app.</li>
<li><b>Artificial intelligence</b> (Google Gemini, Claude, ChatGPT or an AI in your home) receives what you write or say, the details about your home it needs, and pictures you give it. Your own key is used.</li>
<li><b>Weather</b> (Open-Meteo, Bright Sky) receives the location of your home as coordinates or the place name you search for.</li>
<li><b>Calendars and music</b> (for example iCloud, GMX, Google, Music Assistant) only if you connect an account.</li>
<li><b>Product pictures:</b> when you look for a picture of a device, your server loads the device lists of zigbee2mqtt.io and templates.blakadder.com, or the product page whose link you enter. Your search words stay on your server. Only “Search the internet” passes them to Google image search in your browser.</li>
<li><b>Map apps</b> receive an address only when you tap it.</li></ul>
<h2>The call relay</h2>
<p>To let your server call your phone, a short signal travels through a relay run by the publisher to Apple or Google. For each phone the relay stores:</p>
<ul><li>a random device identifier,</li><li>the push identifier from Apple or Google,</li><li>a check value that your server uses to identify itself,</li><li>the type of phone and the time of the last registration.</li></ul>
<p>The reason for the call, for example “a light is still on”, is only passed on and not stored. To prevent abuse, the relay counts calls per random identifier, without content. These numbers are deleted after three months at most.</p>
<p>The entry disappears when you remove the phone in Home Control, when Apple or Google reports that the app was deleted, and at the latest 400 days after the last registration.</p>
<p>The relay runs at Cloudflare, which also processes the internet address (IP) when a connection is made. The legal basis is Art. 6(1)(b) GDPR (the call you want) and Art. 6(1)(f) GDPR (protection against abuse).</p>
<h2>On your phone</h2>
<ul>
<li>The address of your server and the settings are stored only on the phone. On the iPhone the password is kept in the keychain.</li>
<li><b>Microphone:</b> only while you are talking to Home Control.</li>
<li><b>Camera:</b> only when you take a photo yourself.</li>
<li><b>Face ID:</b> confirms actions such as opening the front door. The app only learns whether it worked.</li>
<li><b>Local network:</b> so that the app can find your server at home.</li></ul>
<h2>These web pages</h2>
<p>These pages are hosted on GitHub Pages. When you open them, GitHub processes your internet address (IP) to deliver and protect the page. The pages themselves set no cookies and load nothing from other providers.</p>
<h2>Processing outside the EU</h2>
<p>Cloudflare, Apple, Google and GitHub may also process data in the United States.</p>
<h2>Your rights</h2>
<p>You can request access, correction, deletion and restriction, object to processing, and complain to a data protection authority. The relay does not know your name. The fastest way to delete your entry is to do it yourself: remove the phone in Home Control and delete the app.</p>` },
  },

  support: {
    de: { titel: "Hilfe", html: (k, repo, mail) => `
<h2>Was du brauchst</h2>
<p>Home Assistant und das Add-on Home Control auf deinem eigenen Rechner. Die Einrichtung steht in der <a href="https://github.com/${repo}/blob/main/README.de.md">Anleitung</a>.</p>
<h2>Die App verbinden</h2>
<ol><li>Handy und Home Control müssen im selben WLAN sein.</li><li>In Home Control auf <b>Start</b> die Karte <b>App verbinden</b> suchen.</li><li>Die Adresse von dort in der App eintragen, auswählen, wer du bist, und dein Passwort eingeben.</li></ol>
<h2>Häufige Fragen</h2>
<details><summary>Die App findet Home Control nicht</summary><p>Prüfe, ob Home Control im Browser aufgeht. Erlaube der App auf dem iPhone den Zugriff auf das lokale Netzwerk: Einstellungen → Apps → Home Control → Lokales Netzwerk.</p></details>
<details><summary>Zu Hause klappt es, unterwegs nicht</summary><p>Unterwegs braucht die App eine zweite Adresse, zum Beispiel von Tailscale. Du trägst sie in Home Control unter <b>Einstellungen → Adressen</b> ein.</p></details>
<details><summary>Passwort vergessen</summary><p>Wer Home Control verwaltet, vergibt unter <b>Mehr → Personen</b> ein neues.</p></details>
<details><summary>Das Handy klingelt nicht</summary><p>Öffne die App einmal, damit sie sich anmeldet. Prüfe dann in Home Control unter <b>Mehr → Personen</b>, ob das Handy eingetragen ist und Anrufe eingeschaltet sind. Nachts gilt vielleicht eine Ruhezeit.</p></details>
<details><summary>Wie lösche ich meine Daten?</summary><p>Unter <b>Mehr → Personen</b> das Handy entfernen, dann die App löschen. Alles andere liegt auf deinem eigenen Server.</p></details>
<h2>Fehler melden</h2>
<p>Schreib auf <a href="https://github.com/${repo}/issues">GitHub</a>${mail ? ` oder an ${mail}` : ""}, was du getan hast und was passiert ist. Schick bitte nie Schlüssel oder Passwörter mit.</p>` },
    en: { titel: "Help", html: (k, repo, mail) => `
<h2>What you need</h2>
<p>Home Assistant and the Home Control add-on on your own computer. The <a href="https://github.com/${repo}#readme">guide</a> explains the setup.</p>
<h2>Connect the app</h2>
<ol><li>The phone and Home Control must be on the same Wi-Fi.</li><li>In Home Control, open <b>Start</b> and find the card <b>Connect app</b>.</li><li>Enter the address shown there in the app, choose who you are and enter your password.</li></ol>
<h2>Common questions</h2>
<details><summary>The app cannot find Home Control</summary><p>Check whether Home Control opens in a browser. On the iPhone, allow the app to use the local network: Settings → Apps → Home Control → Local Network.</p></details>
<details><summary>It works at home but not on the go</summary><p>On the go the app needs a second address, for example from Tailscale. Enter it in Home Control under <b>Settings → Addresses</b>.</p></details>
<details><summary>Forgotten password</summary><p>Whoever manages Home Control can set a new one under <b>More → People</b>.</p></details>
<details><summary>The phone does not ring</summary><p>Open the app once so that it registers. Then check in Home Control under <b>More → People</b> whether the phone is listed and calls are switched on. Quiet hours may apply at night.</p></details>
<details><summary>How do I delete my data?</summary><p>Remove the phone under <b>More → People</b>, then delete the app. Everything else is on your own server.</p></details>
<h2>Report a bug</h2>
<p>Tell us on <a href="https://github.com/${repo}/issues">GitHub</a>${mail ? ` or at ${mail}` : ""} what you did and what happened. Please never send keys or passwords.</p>` },
  },

  impressum: {
    de: { titel: "Impressum", html: (k, repo, mail, voll) => (k ? `<h2>${voll ? "Angaben nach § 5 DDG" : "Kontakt"}</h2>${k}` : `<p>Home Control ist ein kostenloses, quelloffenes Projekt von Niko.T.</p><p>Kontakt: <a href="https://github.com/${repo}/issues">github.com/${repo}</a></p>`) + `
<h2>Lizenz</h2><p>Home Control steht unter der <a href="https://github.com/${repo}/blob/main/LICENSE">MIT-Lizenz</a>. Verwendete Bausteine anderer stehen in der <a href="https://github.com/${repo}/blob/main/LIZENZEN.md">Lizenz-Liste</a>.</p>
<h2>Marken</h2><p>Home Assistant, Apple, iPhone, Google, Daikin, Sonos und andere Namen gehören ihren Inhabern. Home Control ist ein unabhängiges Projekt und gehört zu keinem dieser Unternehmen.</p>` },
    en: { titel: "Legal notice", html: (k, repo, mail, voll) => (k ? `<h2>${voll ? "Provider" : "Contact"}</h2>${k}` : `<p>Home Control is a free, open-source project by Niko.T.</p><p>Contact: <a href="https://github.com/${repo}/issues">github.com/${repo}</a></p>`) + `
<h2>Licence</h2><p>Home Control is released under the <a href="https://github.com/${repo}/blob/main/LICENSE">MIT licence</a>. Components by others are named in the <a href="https://github.com/${repo}/blob/main/LIZENZEN.md">licence list</a>.</p>
<h2>Trademarks</h2><p>Home Assistant, Apple, iPhone, Google, Daikin, Sonos and other names belong to their owners. Home Control is an independent project and is not affiliated with any of these companies.</p>` },
  },
};

module.exports = { TEXTE };
