# Kalender: verbinden, freigeben, erinnern lassen

Gilt ab Home Control 0.12.0. Du findest alles unter **Mehr → Kalender**.

## Was geht mit welchem Kalender?

| Kalender | Ansehen | Ändern | Was du brauchst |
|---|---|---|---|
| iPhone / iCloud | ja | ja | App-spezifisches Passwort von Apple |
| GMX, WEB.DE | ja | ja | deine Adresse und dein Passwort |
| Eigene Domain, Nextcloud, Synology | ja | ja | CalDAV-Adresse, Benutzername, Passwort |
| Google | ja | nein | geheimer Abo-Link |
| Outlook.com, Müllabfuhr, Ferien, Verein | ja | nein | Abo-Link |
| Kalender aus Home Assistant | ja | wenn Home Assistant es kann | nichts |
| Eigener Kalender in Home Control | ja | ja | nichts |

## Teil 1: Den iCloud-Kalender der Familie verbinden (empfohlen, wenn alle ein iPhone haben)
Ein geteilter iCloud-Kalender steht von selbst auf jedem iPhone der Familie. Home Control liest ihn mit, trägt Termine ein und erinnert euch.

1. Am Computer **account.apple.com** öffnen und anmelden.
2. **Anmelden und Sicherheit → App-spezifische Passwörter → +**. Als Namen zum Beispiel „Kalender“ eingeben.
3. Apple zeigt ein Passwort mit drei Bindestrichen. Kopiere es, Apple zeigt es nur einmal.
4. In Home Control: **Mehr → Kalender → Zahnrad → Kalender hinzufügen → iPhone / iCloud**.
5. Die E-Mail-Adresse deines Apple Accounts und das neue Passwort eintragen → **Verbinden**.
6. Die Kalender auswählen, die ihr sehen wollt, zum Beispiel „Familie“.
7. Auswählen, wer sie sehen darf.

Dein normales Apple-Passwort funktioniert hier nicht. Das app-spezifische Passwort kannst du bei Apple jederzeit widerrufen.

## Teil 2: Andere Kalender
Der Weg ist derselbe: **Kalender hinzufügen**, dann den Anbieter antippen. Home Control zeigt dir die Schritte.

- **Google:** am Computer calendar.google.com öffnen → Zahnrad → Einstellungen → links den Kalender anklicken → ganz unten „Privatadresse im iCal-Format“ kopieren. Wer diesen Link hat, kann den Kalender lesen. Gib ihn nicht weiter.
- **Google auch ändern:** den Kalender in Home Assistant einrichten (Einstellungen → Geräte & Dienste → Integration hinzufügen → Google Kalender), danach in Home Control **Home Assistant** wählen.
- **Outlook nur auf dem Computer:** Von außen kommt niemand heran. Gleiche Outlook mit iCloud ab (Programm „iCloud für Windows“) oder mit GMX. Danach verbindest du iCloud oder GMX.

## Teil 3: Wer sieht was?
**Mehr → Kalender → Zahnrad**, dann auf den Kalender tippen.

- **Wer darf diesen Kalender sehen?** Alle oder einzelne Personen.
- **Wer darf Termine ändern?** Das kann eine kleinere Gruppe sein.
- „Alle“ gilt nicht für Kinder und Gäste. Wähle sie mit Namen aus.
- Neue fremde Kalender sind zuerst ausgeschaltet. Erst wenn du sie einschaltest, erscheinen sie.

## Teil 4: Für jede Person ein eigenes Blatt
1. **Mehr → Kalender → Zahnrad**, dann auf der Karte **Personen** eine Person antippen.
2. Die Kalender auswählen, die ihr gehören, zum Beispiel „Arbeit“ und „Privat“. Eine Farbe wählen → **Speichern**.
3. Das für jede Person wiederholen. Kalender ohne Person stehen unter **Familie**.

Danach wischst du im Kalender nach links oder rechts von Person zu Person. Am Computer tippst du oben auf den Namen.

- **Alle zusammen** zeigt alle Termine in einem Kalender.
- **Farbe je Person** färbt alle Termine nach der Person. Ausgeschaltet behält jeder Kalender seine eigene Farbe.
- Ein neuer Termin landet im Kalender der Person, deren Blatt gerade offen ist. Du kannst das im Termin ändern.
- Kinder und Gäste sehen nur Blätter mit Kalendern, die du ihnen freigegeben hast.

**Dauer neuer Termine:** 1 Stunde ist voreingestellt. Ändern kannst du das auf der Karte **Neue Termine**.

## Teil 5: Erinnern lassen
Jeder Termin kann bis zu **sechs Stufen** haben. Für jede Stufe wählst du:

- **Mitteilung** auf dem Handy
- **Anruf**: Home Control ruft an und sagt den Termin an
- **Durchsage** über den Lautsprecher zu Hause

Beispiel „3 Mitteilungen, dann Anruf“: erst drei Mitteilungen, die vierte Erinnerung ist ein Anruf.

Du stellst das an drei Stellen ein. Das Genauere gewinnt:
1. für alle Termine (Karte **Erinnerungen**)
2. für einen Kalender (auf den Kalender tippen)
3. für einen einzelnen Termin (Termin öffnen → **Erinnern**)

**Wer wird erinnert, und auf welchem Handy?** Öffne den Termin → **Erinnern**. Dort wählst du eine oder mehrere Personen und bei jeder Person die Handys. Beim Kalender geht das genauso, dann gilt es für alle seine Termine. Ohne Auswahl werden alle erinnert, die den Kalender sehen.

**Schluss mit Erinnern:** Wer „Erledigt“ antippt oder den Anruf annimmt, wird an diesen Termin nicht mehr erinnert. „In 10 Minuten“ verschiebt die Erinnerung.

**Ruhezeit:** Statt eines Anrufs kommt eine Mitteilung, Durchsagen gibt es dann nicht.

**Ausprobieren:** Auf der Karte „Erinnerungen“ kannst du jede Art sofort testen.

## Teil 6: Per Sprache
„Was steht morgen an?“ oder „Trag am Freitag um 15 Uhr Zahnarzt ein.“ Jeder hört und ändert nur, was er darf.

## Teil 7: Eigene Kalender auf dem Handy
Kalender, die nur in Home Control liegen, kannst du auch in der Kalender-App eines Handys einbinden: **Mehr → Kalender → Zahnrad → Zugang für Handys** einschalten und den Schritten folgen.

- Die Person braucht ein eigenes Passwort (siehe [Personen und Passwörter](HowTo_Personen_und_Passwoerter.md)).
- Es klappt zu Hause und über Tailscale, nicht aus dem offenen Internet.
- **iPhones verlangen eine sichere Adresse (https).** Ohne sie nimmt das iPhone den Zugang sehr wahrscheinlich nicht an. Nimm dafür einen geteilten iCloud-Kalender (Teil 1).

## Gut zu wissen
- Home Control holt neue Termine von selbst, den Takt stellst du ein.
- Ist ein Anbieter nicht erreichbar, siehst du die zuletzt geholten Termine und einen Hinweis.
- Bei einem Termin mit Gästen schickt der Anbieter ihnen bei Änderungen oft eine E-Mail.
- Passwörter und geheime Links liegen auf deinem Home Assistant und stecken auch in dessen Backups. Die Oberfläche zeigt sie nicht mehr an.
- Bei einem Erinnerungs-Anruf gehen Titel, Uhrzeit und Ort des Termins über den Anruf-Vermittler (Relay) und Apple oder Google auf das Handy.
