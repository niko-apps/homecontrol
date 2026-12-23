# Kalender: verbinden, freigeben, erinnern lassen

Gilt ab Home Control 0.13.0. Du findest alles unter **Mehr → Kalender**.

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

## Teil 8: Ansichten und Springen
Oben im Kalender stehen Liste, Woche und Monat. Der Knopf **Mehr** daneben zeigt alle zehn Ansichten: **Liste**, **Ein Tag**, **Mehrere Tage** (2 bis 6), **Arbeitswoche**, **Woche**, **Mehrere Wochen**, **Minimonat**, **Monat**, **Großer Monat** und **Jahr**. Jedes Gerät merkt sich seine eigene Ansicht.

**Zu einem Tag springen:** Tippe oben auf Monat und Jahr, zum Beispiel „Dezember 2026“. Wähle das Jahr, den Monat und dann den Tag. Du siehst sofort, was an dem Tag los war. **Heute** bringt dich zurück.

**Kalenderwoche:** Die Nummer steht links neben jeder Woche und oben als **KW**.

## Teil 9: Was in einen Termin passt
- **Mehrere Kalender:** Tippe beim Anlegen einfach mehrere an. Der Termin steht dann in allen und wird überall gemeinsam geändert.
- **Wegezeit:** ohne, 5 Minuten bis 2 Stunden oder eine eigene Zeit. Mit Wegezeit zählen die Erinnerungen ab dem Losfahren.
- **Wer ist dabei?** Personen aus der Familie bekommen eine Mitteilung und können zusagen oder absagen. Gäste von außerhalb lädt der Anbieter des Kalenders per E-Mail ein, zum Beispiel iCloud. Home Control selbst verschickt keine E-Mails.
- **In der Zeit beschäftigt:** ja oder nein. Das sehen auch andere, die deinen Kalender abfragen.
- **Link und Fotos:** Die Fotos liegen nur in Home Control, nicht bei iCloud oder Google.
- **Kategorie:** von selbst erkannt oder von dir gewählt.

## Teil 10: Zum Termin fahren
Öffne den Termin und tippe auf den **Ort**. Dann wählst du die App. Mit **Immer diese App nehmen** fragt das Handy nicht mehr nach.

| App | Übernimmt das Ziel |
|---|---|
| Apple Karten, Google Maps, Waze, TomTom GO, OsmAnd, MAPS.ME, Organic Maps, HERE WeGo, Sygic | ja |
| TomTom (früher AmiGO), OOONO | nein, diese Apps nehmen von außen kein Ziel an. Tippe auf **Adresse kopieren** und füge sie dort in die Suche ein. |

Welche Apps auf dem iPhone fehlen, steht unten im Fenster.

## Teil 11: Suchen
Tippe auf die **Lupe** und gib mindestens zwei Buchstaben ein. Gesucht wird in Titel, Ort, Notiz und Gästen.
Mit dem **Zahnrad** grenzt du ein: heute, letzte 7 Tage, letzte 30 Tage, dieses Jahr, letzte 5 Jahre, kommende Termine oder ein eigener Zeitraum. Dazu Person, Kategorie und Kalender.

## Teil 12: Das Menü mit den drei Punkten
- **Erinnerungen:** Dinge zum Abhaken, mit oder ohne Datum. Erledigte bleiben in einer eigenen Liste.
- **Einladungen:** erhalten, gesendet und selbst erstellt.
- **Kalendereinblick:** wie viele Termine und Stunden für Arbeit, Schule, Reise und so weiter. Für heute, diese oder letzte Woche, diesen oder letzten Monat, dieses oder letztes Jahr oder einen eigenen Zeitraum.
- **Papierkorb:** gelöschte Termine und gelöschte Erinnerungen. Du kannst sie rund 13 Monate lang zurückholen.
- **Mehrere auswählen:** zusammen löschen, teilen, drucken oder einordnen.
- **Drucken:** als Liste oder als Monatsblatt im Querformat.

**Kategorien ändern:** Steht „Friseur“ unter **Sonstiges**? Öffne den Termin und tippe auf **Kategorie ändern**. Mit **Für alle Termine mit diesem Namen** gilt es auch für künftige. Im Kalendereinblick kannst du Kategorien umbenennen, einfärben, neu anlegen und löschen.

**Teilen:** Öffne einen Termin und tippe auf **Teilen**. In der iPhone-App erscheint das gewohnte Teilen-Fenster mit Nachrichten, Mail und anderen Apps.

## Teil 13: Feiertage aus jedem Land
**Mehr → Kalender → Zahnrad → Feiertage → Land hinzufügen**. Wähle das Land und, wenn es sie gibt, die Region. Mehrere Länder nebeneinander sind möglich. Home Assistant rechnet die Feiertage selbst aus, auch ohne Internet.

## Teil 14: Platz und alte Einträge
**Mehr → Aufgaben und Gedächtnis → Speicher** zeigt, wie viel Platz alles belegt. Dort hakst du an, was weg soll, und wählst den Zeitraum, zum Beispiel alles, was älter als 2 Jahre ist. Das Löschen ist endgültig. Termine aus verbundenen Konten bleiben, denn sie liegen beim Anbieter. Laufende Serien und Geburtstage bleiben auch.

## Gut zu wissen
- Home Control holt neue Termine von selbst, den Takt stellst du ein.
- Ist ein Anbieter nicht erreichbar, siehst du die zuletzt geholten Termine und einen Hinweis.
- Bei einem Termin mit Gästen schickt der Anbieter ihnen bei Änderungen oft eine E-Mail.
- Passwörter und geheime Links liegen auf deinem Home Assistant und stecken auch in dessen Backups. Die Oberfläche zeigt sie nicht mehr an.
- Bei einem Erinnerungs-Anruf gehen Titel, Uhrzeit und Ort des Termins über den Anruf-Vermittler (Relay) und Apple oder Google auf das Handy.

---
© 2026 Niko.T ([@niko-apps](https://github.com/niko-apps)) · Home Control
