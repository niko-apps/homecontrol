// Home Control – © 2026 Niko.T (github.com/niko-apps) · MIT-Lizenz
// ⓘ-Hilfe: Jede Funktion hat einen kleinen runden „i“-Knopf (data-help="thema"). Antippen öffnet die Erklärung.
// Texte stehen pro Sprache in HELP_TEXTS[sprache][thema] = [Titel, Text]. Text: Absätze mit Leerzeile, **fett**, Zeilen mit „• “ = Liste.
// Fehlt ein Thema in einer Sprache, wird Deutsch gezeigt.
"use strict";

const HELP_TEXTS = { de: {
  overview: ["Übersicht – so funktioniert Home Control",
    "Home Control läuft als Add-on in deinem Home Assistant. Es verbindet deine Geräte mit einer KI: Du kannst per **Chat**, per **Sprache** oder am **Telefon** mit deinem Zuhause sprechen, und Home Control **ruft dich an**, wenn etwas Wichtiges passiert.\n\nDie Übersicht zeigt das Wetter, schnelle Schalter, Musik und was heute los war.\n\n• Die **Kacheln** zeigen, was offen, an oder nicht erreichbar ist. Der Pfeil öffnet die ganze Seite dazu.\n• In der **Musik-Kachel** spielt ein Tipp auf eine Playlist sie sofort ab.\n• Das **3D-Haus** steht im eigenen Reiter.\n• Der orange **🎤-Knopf** unten rechts ist der Chat – schreiben geht immer, sprechen nur bei sicherer Verbindung (https)."],
  today: ["Heute – Zahlen und Tests",
    "Zeigt, wie viele **Anrufe**, **Telefon-Minuten** und **Mitteilungen** es heute gab, welche KI aktiv ist, ob Home Assistant verbunden ist, ob der Alarm scharf ist und wie viele Aufgaben warten.\n\n**Testanruf** lässt alle Handys mit Häkchen „Anrufe“ sofort klingeln – ideal, um alles zu prüfen. Abheben, etwas fragen (z. B. „Wie spät ist es?“), auflegen.\n\n**Testmitteilung** schickt eine normale Mitteilung über die Home-Assistant-App."],
  announce: ["Durchsage",
    "Tippe einen Text ein und drücke **Sprechen** – Home Control sagt ihn über den Lautsprecher, der unter **Einstellungen → 📢 Durchsagen** gewählt ist. Zum Beispiel: „Essen ist fertig!“\n\nDie Stimme kommt von Google Gemini, darum braucht es den Gemini-Schlüssel."],
  app_connect: ["App verbinden",
    "So kommt die Home-Control-App aufs Handy und verbindet sich:\n\n• In der App unter ⚙️ die **Adresse** von Home Assistant im Heimnetz eintragen (steht hier), Port **8000**.\n• Das **App-Passwort** eintragen (Einstellungen → 📱 App & Anrufe → Anzeigen).\n• **Verbindung testen** antippen und unter „Wem gehört dieses iPhone?“ dich auswählen.\n\nFür unterwegs zusätzlich eine zweite Adresse eintragen, z. B. über Tailscale.\n\nSteht die Adresse für unterwegs unter **Einstellungen → Adressen**, übernimmt die iPhone-App sie beim nächsten Öffnen von selbst."],
  music: ["Musik",
    "Steuert alle Lautsprecher (Sonos und andere) über **Music Assistant**.\n\n• **Lautstärke** pro Raum mit dem Regler – ganz links ist 0, unten wird fein geregelt.\n• **🔇** schaltet stumm.\n• **Musik wählen** öffnet Playlists, Alben und Radio.\n\nAuf der Seite **🎵 Musik** gibt es mehr: Musik-Szenen, Profile pro Person und die Bibliothek.\n\n**Meine Musik:** Über den Playlists wählst du, wessen Musik du siehst: alle Konten, eine einzelne Person, die Sonos-App oder nur selbst erstellte Playlists. Jedes Gerät merkt sich seine Auswahl.\n\n**Abgleich:** Neue Playlists aus Spotify kommen von selbst. Unter **Abgleich einstellen** legst du fest, wie oft, und welche Konten überhaupt erscheinen. **Jetzt abgleichen** holt alles sofort.\n\n**Sonos:** Playlists und Favoriten aus der Sonos-App erscheinen von selbst. Sie spielen nur auf Sonos-Boxen."],
  music_accounts: ["Musik-Konten und Spotify – so geht's", "Jede Person bekommt ein eigenes Konto in Music Assistant und verbindet **ihr eigenes Spotify** (auch Family). Dann hat jede ihre eigenen Playlists und kann hören, suchen und Playlists anlegen, wie sie will.\n\n**1. Konto anlegen**\n• Personen-Kachel antippen → Rolle wählen → **＋ Konto anlegen**.\n• **Benutzer** = eigenes Spotify voll nutzen (richtig für die Familie). **Gast** = nur zuhören (Besuch). **Admin** = zusätzlich Einstellungen von Music Assistant.\n• **Erlaubte Boxen**: meist „Alle Boxen“. Benutzername und Passwort erfindet Home Control selbst – die braucht niemand.\n\n**2. Soloist-Schlüssel (einmal fürs ganze Haus)**\n• Der Verwalter des Spotify-Family-Kontos öffnet developer.spotify.com/dashboard/soloist, meldet sich mit seinem Premium-Konto an und tippt **Generate API Key**.\n• Den Schlüssel bei der ersten Einrichtung in das Feld „Soloist-Schlüssel“ einfügen. Weitere Personen brauchen keinen eigenen.\n\n**3. Spotify verbinden**\n• Kachel der Person → **Spotify verbinden**. Die Person meldet sich selbst bei Spotify an. Steht dort ein anderer Name: **„Nicht du?“** antippen.\n• Das Fenster schließt sich danach von selbst – das ist richtig. Zurück in Home Control erscheinen die Fragen von Music Assistant.\n• **Wiedergabe: Soloist** wählen (Spotifys eigene Technik; Librespot wird abgeschaltet). Bedingungen annehmen, Schlüssel einfügen.\n• **Koppeln**: Die Person öffnet die **Spotify-App auf ihrem Handy** (mit ihrem Konto), tippt unten auf das Geräte-Symbol und wählt **„Music Assistant Pairing“**.\n• „Eigenen Entwickler-Zugang verwenden?“ → **Nein** → **Fertig**. Das Konto gehört dann nur dieser Person.\n\n**4. Wer darf mitbenutzen?**\n• **Nur für …** (Standard), **Ausgewählte Personen** oder **Ganze Familie**.\n• Ein Spotify-Konto spielt immer nur an einem Ort gleichzeitig.\n\n**Wenn es hakt**\n• „Spotify rate limited“ / Fehler beim Anmelden: Spotify bremst gerade – später nochmal.\n• „Premium nötig“: Das Konto braucht Spotify Premium (Family zählt).\n• „Schon verbunden“: Im Browser war ein anderes Spotify angemeldet – im privaten Fenster neu versuchen.\n• Die Anmeldung muss innerhalb von 10 Minuten fertig sein."],
  music_page: ["Musik-Seite",
    "• **Playlists** – antippen spielt auf der gewählten Box. **Musik wählen** öffnet alles: Playlists, Radio, Alben, Suche und Sonos-Favoriten.\n• **Lautsprecher** – Box antippen = steuern, Schalter = mitspielen, Regler = Lautstärke.\n• **Qualität** und **Klangfarbe** – antippen klappt die Karte auf oder zu.\n• **Musik-Szenen** – Playlist, Räume und Lautstärke pro Raum als eine Aufgabe speichern, später nur noch ▶ drücken. Mit Uhrzeit und Tagen läuft sie automatisch, z. B. morgens leise Musik in den Bädern.\n• **Wer hört?** – Profile pro Person mit eigenen Lieblings-Playlists.\n• **Bibliothek** – alles aus Spotify, YouTube Music und Co., die in Music Assistant verbunden sind. Antippen spielt auf dem gewählten Lautsprecher.\n\n**Spotify verbinden** geht unter **Musik-Konten**. Andere Dienste (z. B. YouTube Music) verbindest du in Music Assistant: ⚙️ Einstellungen → Musikanbieter."],
  climate: ["Klima",
    "Zeigt alle Klimaanlagen und Heizungen aus Home Assistant. Temperatur mit **－ / ＋**, Betriebsart (Kühlen, Heizen, Auto …) und Lüfter direkt einstellen.\n\n**＋ Klimagerät hinzufügen** erklärt, wie neue Geräte (z. B. Daikin) in Home Assistant eingebunden werden. **Große Ansicht ↗** öffnet eine eigene Seite, gut für ein Wand-Tablet.\n\n**Hersteller:** Suche deinen Hersteller in der Liste. Fehlt er, kannst du ihn selbst eintragen.\n\n**Startseite:** Mehrere Klimageräte liegen dort in einer Karte. Oben in der Karte wählst du, welches du bedienst. Wer nur ein Klimagerät sehen darf, bekommt eine Karte ohne Auswahl.\n\n**Flüster:** Die leiseste Lüfterstufe, auf der Fernbedienung der Mond mit Tannenbaum. Bei Daikin geht sie direkt über das Heimnetz, auch ohne Internet. Fehlt der Knopf, kann die Anlage das nicht oder sie ist im Heimnetz nicht erreichbar."],
  lights: ["Licht & Geräte",
    "Alle freigegebenen Lampen und Schalter, nach Räumen sortiert. Kachel antippen = an/aus, ⏻ beim Raum = ganzer Raum.\n\nOben stehen Lichtstimmungen und wie viele Lampen gerade an sind. Welche Geräte hier erscheinen, legst du unter **Geräte → Alle Geräte & Auswahl** fest."],
  devices_allowed: ["Welche Geräte Home Control kennen darf",
    "Nur Geräte mit **Häkchen** kennt Home Control – nur die kann man per Sprache, im Chat, in Automationen, im 3D-Haus und in den Rechten benutzen. Alle anderen sind unsichtbar.\n\n• **Suchen** und **Raum** filtern die Liste.\n• Den **Namen** kannst du ändern, so wie du ihn sagen würdest („Stehlampe“ statt „light.wz_lampe_2“).\n• **Technik-Einträge** (Akkustand, Firmware …) sind normalerweise ausgeblendet.\n\nGeschaltet wird hier nichts – das geht unter Licht, Klima oder im 3D-Haus."],
  new_devices: ["Neue Geräte automatisch freigeben",
    "**Ein:** Kommt in Home Assistant eine neue Lampe, ein Schalter, Rollladen, Heizung, Ventilator oder Lautsprecher dazu, bekommt sie hier automatisch ein Häkchen (Prüfung alle 10 Minuten).\n\n**Aus:** Neue Geräte bleiben ohne Häkchen, bis du sie selbst freigibst.\n\n**Schlösser und Alarm** werden nie automatisch freigegeben – die gibst du bewusst frei. Geräte, bei denen du das Häkchen selbst entfernt hast, kommen nicht zurück."],
  plan: ["Hausplan",
    "Ein einfacher Grundriss von oben. **✏️ Bearbeiten** schaltet das Verschieben ein: Räume ziehen, Größe ändern, Geräte platzieren. Optional ein **Grundriss-Bild** hinterlegen."],
  house3d: ["3D-Haus",
    "Dein Haus in 3D.\n\n• **Haus antippen** öffnet die Stockwerke, den Keller oder den Garten.\n• **Ziehen** dreht, **zwei Finger / Mausrad** zoomt.\n• **＋ links** öffnet die Geräteliste. Geräte ziehst du in den Raum.\n• Ein Gerät im Haus antippen schaltet es oder zeigt Einzelheiten.\n• **✏️ Bearbeiten** unter „Außen“: Dach, Fassade und Farben ändern, eigene Fotos als Dach oder Wand nehmen, Straßen, Wege, Wiesen, Bäume und Autos hinstellen und verschieben.\n• **✏️ Bearbeiten** in einem Stockwerk: Möbel verschieben. Unter „Aussehen der Möbel“ wählst du zwischen einfach und realistisch.\n\nWände, Räume, Türen und Fenster baust du unter **Räume bauen**."],
  rooms_editor: ["Räume bauen",
    "Hier zeichnest du dein Haus in Metern.\n\n• Oben das **Stockwerk** wählen, darunter das **Werkzeug**.\n• **Raum zeichnen:** ein Rechteck aufziehen. **Wand einziehen:** quer durch einen Raum wischen, aus einem werden zwei.\n• **Wand schieben:** Wand anfassen und ziehen, Türen gehen mit. An der rechten oder vorderen Außenwand wird das ganze Haus größer.\n• **Tür, Fenster:** auf eine Wand tippen. **Treppe:** ein Rechteck aufziehen und die Richtung wählen.\n• **✨ Bauplan erkennen:** Foto vom Grundriss machen, die KI zeichnet die Räume. **🗺 Bauplan unterlegen:** selbst über dem Plan nachzeichnen, ganz ohne KI.\n• Einen Raum antippen: Name, Raumart, Geräte und **✨ Möbel aus Fotos**.\n• Mit **↶** nimmst du den letzten Schritt zurück.\n\n**💾 Sichern** lädt eine Kopie herunter, **📥 Vorlage laden** spielt sie wieder ein."],
  own_house: ["Mein Haus anlegen",
    "So steht dein Zuhause in etwa fünf Minuten in 3D da:\n\n1. **Haus anlegen** antippen und wählen: Vorlage, Foto vom Bauplan oder selbst zeichnen.\n2. **Haustyp** wählen: Einfamilienhaus, Doppelhaus, Reihenhaus, Mehrfamilienhaus oder nur eine Wohnung.\n3. **Größe und Stockwerke** eintragen. Die Außenmaße stehen im Bauplan oder du misst außen mit einem Maßband.\n4. **Dach, Fassade und Farben** wählen oder aus einem Foto übernehmen.\n5. **Räume verbinden**, damit Lampen, Heizung und Rollläden richtig stehen.\n\n**Gute Fotos vom Bauplan:** gerade von oben, hell, nur ein Stockwerk auf dem Bild.\n**Gute Fotos vom Zimmer:** zwei bis vier Bilder aus verschiedenen Ecken, sodass man jede Wand einmal sieht.\n\nFotos gehen nur zum Erkennen an die KI, die du unter „KI“ eingetragen hast. Das kostet wenige Cent. Ohne KI-Schlüssel klappt alles andere trotzdem.\n\nDein altes Haus geht nicht verloren: **Früheres Haus zurückholen** steht auf der ersten Seite."],
  calendar: ["Kalender und Erinnerungen",
    "Alle Termine der Familie auf einer Seite.\n\n• **Ansehen und ändern:** iCloud, GMX, WEB.DE, Kalender eurer eigenen Domain und eigene Kalender, die nur in Home Control liegen.\n• **Nur ansehen:** Google, Outlook und andere Kalender über einen Abo-Link.\n• **Aus Home Assistant:** Was dort schon eingerichtet ist, zum Beispiel der Müllkalender.\n\n**Einrichten:** Tippe auf **Kalender hinzufügen** und folge den Schritten. Schalte danach nur die Kalender ein, die ihr hier sehen wollt.\n\n**Wer sieht was:** Tippe auf einen Kalender. Dort legst du fest, wer ihn sieht und wer Termine ändern darf. Kinder und Gäste sehen nur, was du ihnen einzeln freigibst.\n\n**Erinnerungen:** Bis zu sechs Stufen für jeden Termin, jede als **Mitteilung**, **Anruf** oder **Durchsage**. Zum Beispiel drei Mitteilungen, und beim vierten Mal ruft Home Control an. Wer auf **Erledigt** tippt oder den Anruf annimmt, wird an diesen Termin nicht mehr erinnert. In der Ruhezeit gibt es weder Anrufe noch Durchsagen, dann kommt eine Mitteilung.\n\n**Auf allen iPhones:** Nehmt für gemeinsame Termine einen geteilten iCloud-Kalender. Dann erscheint jeder Termin auf jedem iPhone und in Home Control.\n\n**Von Person zu Person:** Wische im Kalender nach links oder rechts. Es gibt ein Blatt für jede Person, eins für die Familie und eins mit allen Terminen zusammen. Wem ein Kalender gehört, legst du beim Einrichten unter **Personen** fest, ebenso die Farbe jeder Person.\n\n**Wer erinnert wird:** Bei jedem Termin kannst du auswählen, welche Personen erinnert werden und auf welchen Handys. Ohne Auswahl gilt, was beim Kalender eingestellt ist."],
  start_page: ["Startseite einrichten",
    "• **Karten auswählen:** Welche Karten auf der Startseite stehen.\n• **Verschieben:** ganz unten auf der Startseite auf **Karten bewegen** tippen. Dann ziehst du jede Karte an ihren Platz.\n• **Schneller:** Karte mit der rechten Maustaste anklicken oder lange drücken, dann **Ganz nach vorne** antippen.\n• **Größe ändern:** am Rand der Karte ziehen. Knöpfe und Schrift passen sich an.\n• **Festsetzen:** Danach verrutscht nichts mehr.\n\nJedes Gerät kann seine eigene Startseite haben, zum Beispiel anders auf dem Handy als auf dem Wand-Tablet. **Für alle** ist die Vorgabe für Geräte, auf denen noch nichts Eigenes eingestellt ist.\n\n**Menüleiste:** Unter **Mehr → Menü anpassen** wählst du, welche Seiten und Karten in der Leiste stehen. **Mehr** bleibt immer da."],
  people: ["Personen und Gruppen",
    "Jede Person gehört zu einer **Gruppe** (z. B. Familie, Kinder, Gäste – Namen frei wählbar). Die Gruppe legt fest, **was** erlaubt ist und **wann** gesperrt ist (z. B. Kinder abends keine Musik).\n\nFür einzelne Personen kannst du davon abweichen: eigene Sperrzeiten, einzelne Geräte erlauben oder sperren, Benachrichtigungen, wenn jemand die Tür öffnet.\n\n**Türen** gehen immer nur mit Face ID in der App. Unter **📱 Geräte von …** legst du fest, welches Handy für Anrufe und welches für Mitteilungen gilt.\n\n**Ohne Gruppe:** Eine Person kann auch zu keiner Gruppe gehören. Dann gilt nur, was du bei ihr einstellst.\n\n**Eigenes Passwort:** Unter **Passwort für die App** legst du fest, ob die Person ihr Passwort selbst ändern darf. Das geht unter **Mehr → Abmelden**."],
  phones: ["Handys",
    "Jedes Handy, auf dem die Home-Control-App eingerichtet ist, steht hier.\n\n• **Name** – frei änderbar.\n• **Anrufe** – Haken weg = dieses Handy klingelt nie.\n• **Test** – lässt nur dieses Handy klingeln.\n• **Entfernen** – z. B. für ein altes Handy. Öffnet jemand die App erneut, meldet sie sich wieder an.\n\nWem ein Handy gehört, wählt man in der App selbst: ⚙️ → „Wem gehört dieses iPhone?“."],
  events: ["Wobei anrufen? (Ereignisse)",
    "Jede Zeile ist ein **Ereignis**, bei dem Home Control anruft – z. B. „Alle weg, aber Geräte laufen noch“ oder „Jemand an der Tür“.\n\n• **Häkchen weg** = dieses Ereignis wird ignoriert.\n• **Text** = so wird es am Telefon und in Mitteilungen genannt.\n\n**Eigene Ereignisse:** Mit „➕ Eigenes Ereignis anlegen“ einen kurzen Namen vergeben (z. B. waschmaschine_fertig). In einer Home-Assistant-Automation dann als Aktion **Ereignis senden**: Typ **homecontrol_event**, Daten **kind: waschmaschine_fertig** und optional **details: …**."],
  quiet: ["Ruhezeit",
    "In der Ruhezeit ruft Home Control **nie** an – z. B. von 22:30 bis 07:00. Zeiten über Mitternacht funktionieren.\n\nOb du stattdessen bei wichtigen Ereignissen eine stille **Mitteilung** bekommst, stellst du direkt darunter ein."],
  quiet_notify: ["Mitteilungen in der Ruhezeit",
    "**Ein:** Nachts ruft Home Control nicht an, schickt aber bei **wichtigen** Ereignissen eine normale Mitteilung aufs Handy, z. B. „Abwesenheit: Geräte noch an · Flurlicht“.\n\n**Aus:** In der Ruhezeit meldet sich Home Control gar nicht.\n\n**Welche Ereignisse wichtig sind**, wählst du mit den Kästchen darunter (antippen = an/aus, ✓ = an). **Höchstens pro Tag** schützt vor zu vielen Nachrichten."],
  presence: ["Wann gilt „nicht zu Hause“?",
    "Home Control fragt alle 30 Sekunden Home Assistant, wer zu Hause ist. Das weiß Home Assistant über die **Home-Assistant-App mit Standort „Immer“** auf jedem Handy.\n\n• **Wenn niemand zu Hause ist** – alle Personen sind weg.\n• **Wenn die angehakten Personen weg sind** – z. B. nur die Eltern zählen.\n• **Home Assistant entscheidet** – nimmt den Zustand „zu Hause“ von Home Assistant.\n\n**Warten, bevor angerufen wird:** 1–60 Minuten, Standard 3. Verhindert Fehlalarme, z. B. wenn du nur kurz den Müll rausbringst."],
  away_order: ["Wen zuerst anrufen?",
    "• **Wer zuletzt gegangen ist** – nur dessen Handy klingelt.\n• **Alle mit Häkchen „Anrufe“** – alle gleichzeitig.\n\n**Nicht abgenommen nach … Sekunden:** So lange klingelt es, bevor es als „nicht abgenommen“ gilt.\n\n**Nimmt niemand ab, danach anrufen:** Ersatz-Personen, der Reihe nach.\n\n**Immer zusätzlich anrufen:** Diese Personen werden nach dem ersten Anruf auf jeden Fall auch angerufen."],
  door: ["Haustür & Klingel",
    "Klingelt es an der Tür (Ereignis **door_person**), holt Home Control ein Bild der gewählten **Kamera**, lässt die KI kurz beschreiben, wer da steht (z. B. „Paketbote mit Karton“), und schickt das Bild mit der Mitteilung.\n\nIm Anruf oder per Knopf in der Mitteilung kannst du eine **Durchsage** machen lassen („Komme gleich“) – über den hier gewählten Lautsprecher."],
  limits: ["Grenzen",
    "Schützt vor endlosen Anrufen und Kosten:\n\n• **Ein Telefonat dauert höchstens** – danach legt Home Control auf (Standard 10 Min.).\n• **Telefon-Minuten pro Tag** – Summe aller Telefonate (Standard 30 Min.).\n• **Anrufe pro Tag** – danach an diesem Tag keine Anrufe mehr.\n• **Gleiches Ereignis frühestens wieder nach** – damit nicht bei jedem Klingeln neu angerufen wird (Standard 5 Minuten).\n• **Bei Stille nachfragen / auflegen** – sagt im Telefonat niemand etwas, fragt Home Control nach und legt danach auf."],
  bell: ["Läuft noch was, wenn alle weg sind?",
    "Sind alle weg und es läuft noch ein Gerät aus dieser Liste, ruft Home Control an: „Die Stehlampe im Wohnzimmer ist noch an – soll ich sie ausschalten?“\n\n**Lichter, Heizungen und Ventilatoren** sind automatisch dabei. Andere Geräte (Steckdosen, Lautsprecher) kannst du dazunehmen, einzelne Lampen herausnehmen.\n\nIn der Mitteilung gibt es den Knopf **„Alles ausschalten“**."],
  guard_alarm: ["Alarm",
    "Home Guard passt auf, wenn du nicht da bist oder schläfst.\n\n• **Scharf (abwesend)** – alle Sensoren mit „abwesend“ lösen aus.\n• **Scharf (Nacht)** – nur die Nacht-Sensoren (z. B. Haustür, nicht das Schlafzimmer).\n• **Scharf (Urlaub)** – wie abwesend, dazu Anwesenheit vortäuschen.\n• **Unscharf** – nur Rauch, Wasser und Gas lösen aus.\n\n**Automatisch scharf/unscharf** richtet sich nach „Wer ist zu Hause“. Bei Alarm ruft Home Control an und/oder schickt eine Mitteilung mit Kamerabild; die **Sirene** schaltet mit."],
  guard_access: ["Zugang",
    "Zeigt, wer sich an der App oder Weboberfläche angemeldet hat, welche Versuche abgelehnt wurden und welche Adressen gerade **gesperrt** sind.\n\nNach **5 falschen Passwörtern** wird eine Adresse 15 Minuten gesperrt. Antippen hebt die Sperre sofort auf."],
  guard_history: ["Alarm-Verlauf",
    "Die letzten Alarme und Scharf-/Unscharf-Wechsel mit Uhrzeit – wer oder was es ausgelöst hat."],
  guard_sensors: ["Sensoren",
    "Lege für jeden Sensor fest, wann er auslöst:\n\n• **Abwesend / Nacht / Urlaub** – nur, wenn der Alarm in dieser Art scharf ist.\n• **Immer** – Rauch, Wasser, Gas: auch unscharf.\n\nOhne Häkchen ignoriert Home Guard den Sensor."],
  guard_vacation: ["Urlaub: Anwesenheit vortäuschen",
    "Steht der Alarm auf **Urlaub**, schaltet Home Control im gewählten Zeitraum die angehakten Lichter zufällig an und aus (alle 15–45 Minuten). So wirkt das Haus bewohnt. Danach geht alles wieder aus."],
  guard_camera: ["Kamera zum Sensor",
    "Löst ein Sensor aus, kommt das Bild der hier zugeordneten Kamera mit in die Alarm-Mitteilung – z. B. Haustür-Sensor → Kamera Eingang."],
  automations: ["Home Automation",
    "Jede Automation hat drei Teile:\n\n• **Wann** – Uhrzeit, Sonnenauf-/untergang oder ein Gerät (z. B. Tür geht auf).\n• **Nur wenn** – Bedingungen, z. B. nur werktags oder nur wenn jemand zu Hause ist.\n• **Was passiert** – Geräte schalten, Musik abspielen, heizen, Durchsage …\n\n**📋 Kopieren** und in einem anderen Raum **einfügen** tauscht die Geräte passend aus. **⧉ Für andere Zeit** macht eine Kopie für morgens/abends. Starten geht auch per Sprache: „Starte Videoabend“."],
  tasks: ["Aufgaben für später",
    "Aufträge, die du im Chat oder am Telefon gibst, z. B. „Mach in 20 Minuten das Licht aus“ oder „Ruf mich an, wenn die Waschmaschine fertig ist“.\n\nEinmalige Bedingungen verfallen am nächsten Morgen um 7 Uhr. **Türschlösser** sind in Aufgaben aus Sicherheitsgründen gesperrt. Mit ✕ löschst du eine Aufgabe."],
  kalender_mehr: ["Kalender: alle Funktionen",
    "**Zu einem Tag springen:** Tippe oben auf Monat und Jahr. Wähle Jahr und Monat, dann den Tag. Die Nummer der Woche steht links am Monat und oben als **KW**.\n\n**Ansichten:** Unter **Mehr** gibt es zehn Ansichten, von der Liste bis zum ganzen Jahr. Jedes Gerät merkt sich seine eigene.\n\n**Suchen:** Tippe auf die Lupe. Mit dem Zahnrad grenzt du ein: Zeitraum, Person, Kategorie und Kalender.\n\n**Was in einen Termin passt:** mehrere Kalender, Wegezeit, Gäste, ein Link, Fotos und ob du in der Zeit beschäftigt bist. Mit Wegezeit zählen die Erinnerungen ab dem Losfahren.\n\n**Hinfahren:** Tippe beim Termin auf den Ort und wähle deine Karten-App. TomTom und OOONO nehmen kein Ziel an. Kopiere dafür die Adresse und füge sie dort ein.\n\n**Hinter den drei Punkten:** Erinnerungen zum Abhaken, Einladungen, Kalendereinblick, Papierkorb und Drucken. Gelöschtes kannst du 13 Monate lang zurückholen.\n\n**Kalendereinblick:** Zeigt, wie viele Termine und Stunden auf Arbeit, Schule, Reise und andere Kategorien entfallen. Tippe auf das Etikett, um einen Termin anders einzuordnen.\n\n**Mehrere auswählen:** Termine zusammen löschen, teilen, drucken oder einordnen.\n\n**Feiertage:** Du findest sie unter **Einrichten**, für fast jedes Land der Welt."],
  speicher: ["Speicher",
    "Zeigt, wie viel Platz Home Control belegt, wie viel noch frei ist und wie weit die ältesten Einträge zurückreichen.\n\n**Löschen:** Hake an, was weg soll. Wähle dann den Zeitraum, zum Beispiel alles, was älter als 2 Jahre ist, oder ein eigenes Von und Bis. Vor dem Löschen siehst du, wie viele Einträge es trifft.\n\n**Endgültig:** Was du hier löschst, ist weg und liegt nicht im Papierkorb. Termine aus iCloud, Google und anderen verbundenen Konten bleiben, denn sie liegen beim Anbieter. Laufende Serien und Geburtstage bleiben auch."],
  memory: ["Gedächtnis",
    "Home Control merkt sich Befehle, die du öfter gleich sagst („Licht im Flur an“), und schaltet sie beim nächsten Mal direkt – schneller und ohne KI-Kosten.\n\nHier siehst du, was gelernt wurde, und kannst Einträge löschen, wenn etwas falsch gelernt wurde."],
  theme: ["Aussehen",
    "Hell, dunkel oder automatisch wie das Gerät. Gilt nur für diesen Browser oder dieses Tablet – andere Geräte behalten ihre Einstellung."],
  ai_brain: ["KI – das Gehirn",
    "Wähle, welche KI im **Chat** antwortet:\n\n• **Gemini** (Google) – schnell, günstig, braucht nur einen Schlüssel für alles.\n• **Claude** (Anthropic) – versteht sehr genau und hält sich gut an Anweisungen.\n• **OpenAI** (ChatGPT).\n• **Lokal** – eine KI bei dir im Haus (z. B. Ollama), Nachrichten verlassen dein Netz nicht.\n\n**Telefonate und Durchsagen** laufen immer über Gemini – den Gemini-Schlüssel brauchst du also in jedem Fall.\n\nNeben jedem Schlüssel steht, ob er gilt: ✅ gültig, ❌ ungültig (mit Grund). **Schlüssel jetzt prüfen** fragt sofort nach – kostenlos."],
  gemini_key: ["Gemini-Schlüssel (Google)",
    "Für **Telefonate**, **Durchsagen** und – wenn gewählt – den Chat. Er beginnt mit **AIza** und ist etwa 39 Zeichen lang.\n\n**So bekommst du ihn:**\n• „Schlüssel holen ↗“ öffnet Google AI Studio – mit deinem Google-Konto anmelden.\n• **API-Schlüssel erstellen** und dabei das Projekt mit Guthaben wählen.\n• Schlüssel kopieren, hier einfügen, daneben klicken – fertig.\n\nGib den Schlüssel niemandem weiter: Wer ihn kennt, verbraucht dein Guthaben."],
  claude_key: ["Claude-Schlüssel (Anthropic)",
    "Für den Chat, wenn oben **Claude** gewählt ist. Er beginnt mit **sk-ant-**.\n\n**So bekommst du ihn:** „Schlüssel holen ↗“ öffnet die Anthropic-Konsole → anmelden → unter Billing Guthaben aufladen → unter API Keys **Create Key** → kopieren und hier einfügen."],
  openai_key: ["OpenAI-Schlüssel",
    "Für den Chat, wenn oben **OpenAI** gewählt ist. Er beginnt mit **sk-**.\n\n**So bekommst du ihn:** „Schlüssel holen ↗“ öffnet die OpenAI-Plattform → anmelden → Guthaben hinterlegen → **Create new secret key** → kopieren und hier einfügen."],
  local_ai: ["Lokale KI",
    "Eine KI, die bei dir im Haus läuft (z. B. **Ollama** oder **LM Studio** auf einem PC). Chat-Nachrichten verlassen dann dein Netz nicht.\n\n• **Adresse** – z. B. http://192.168.1.20:11434/v1\n• **Modell** – muss Werkzeuge („tools“) können, z. B. qwen3, llama3.1, mistral-small.\n\nTelefonate und Durchsagen brauchen weiterhin Gemini."],
  models: ["Modelle & Stimme",
    "Nur ändern, wenn du weißt, was du tust – die Standardwerte passen.\n\n• **Name des Assistenten** – so meldet er sich am Telefon.\n• **Stimme** – wie er am Telefon klingt.\n• **Sprache** – Sprache von Telefon und Durchsagen."],
  tts: ["Durchsagen",
    "• **Lautsprecher** – wo Durchsagen zu hören sind (z. B. Küche).\n• **Stimme** – wie die Durchsage klingt."],
  konto: ["Abmelden und Personenbilder",
    "• **Abmelden** – der rote Knopf steht unter **Mehr**. Hier legst du fest, auf welchen Geräten er zu sehen ist.\n• **Bilder der Personen** – immer farbig, immer schwarz-weiß oder nur dann schwarz-weiß, wenn jemand unterwegs ist."],
  adressen: ["Adressen",
    "• **Lokale IP-Adresse** – die Adresse zu Hause. Leer lassen, dann findet Home Control sie selbst.\n• **Remote-IP-Adresse** – die Adresse für unterwegs, zum Beispiel von Tailscale.\n\nLäuft Home Control in Home Assistant, haben beide dieselbe IP-Adresse. Nur der Port ist anders: Home Control hat **8000**.\n\n**Adressen prüfen** zeigt, ob dort wirklich Home Control antwortet."],
  seiten: ["Öffentliche Seiten",
    "Eine App im App Store braucht drei Seiten im Internet: **Datenschutz**, **Hilfe** und **Impressum**. Hier trägst du deine Angaben einmal ein. Den übrigen Text schreibt Home Control auf Deutsch und Englisch.\n\n• **Vorschau** – zeigt die Seiten, ohne etwas zu veröffentlichen.\n• **Jetzt veröffentlichen** – lädt sie auf GitHub hoch. Danach kann sie jeder lesen.\n\nHat sich etwas geändert? Trag es ein und veröffentliche noch einmal. Der alte Stand wird dabei ganz ersetzt.\n\nOb du eine Anschrift angeben musst, hängt davon ab, ob du die App privat oder geschäftlich anbietest. Im Zweifel frag jemanden, der sich mit Recht auskennt."],
  seiten_key: ["GitHub-Schlüssel",
    "Mit diesem Schlüssel darf Home Control in genau ein GitHub-Projekt schreiben, sonst nichts. Er bleibt auf deinem Server und wird hier nie wieder angezeigt.\n\n1. Tippe auf **GitHub öffnen** und melde dich an.\n2. Wähle bei „Repository access“ den Punkt **Only select repositories** und dort dein Projekt.\n3. Tippe unten auf **Generate token**, kopiere den Schlüssel und füge ihn hier ein.\n\nEin Schlüssel gilt höchstens ein Jahr. Zwei Wochen vor dem Ablauf wird die Zeile hier orange."],
  ha_conn: ["Home Assistant",
    "Als Add-on ist Home Control **automatisch** mit Home Assistant verbunden – hier ist nichts nötig.\n\nNur wenn Home Control woanders läuft (z. B. Docker), trägst du hier die **Adresse** von Home Assistant und einen **langlebigen Token** ein (Home Assistant → Profil → Sicherheit → Langlebige Zugangs-Token → Token erstellen)."],
  api_pass: ["App & Anrufe",
    "**App-Passwort:** Schützt Home Control. Nur Apps, die es kennen, dürfen sich verbinden. **Anzeigen** zeigt es, damit du es in die App eintippen kannst. Ein **neues Passwort** (mind. 8 Zeichen) gilt sofort – danach in allen Apps neu eintragen.\n\n**Anruf-Relay:** Der Dienst, der die App auf dem Handy für einen Anruf weckt. Er speichert nur zufällige Geräte-Kennungen, keine Gespräche. Normalerweise nicht ändern."],
  log: ["Protokoll",
    "Was Home Control zuletzt getan hat – neueste oben. Hilfreich, wenn etwas nicht klappt.\n\n• **Rot** = Fehler, **Orange** = Home Guard.\n• [TELEFON …] – Telefonate; „Mikrofon vom Handy: 0 s“ heißt, das Handy hat keinen Ton geschickt.\n• [EREIGNIS …] – warum angerufen wurde oder nicht (Ruhezeit, Grenze erreicht …).\n• [KI] – z. B. ob ein Schlüssel abgelehnt wird.\n\n**Suchen** filtert, **↻ Neu laden** holt die neuesten Einträge."],
} };

function helpLang() {
  return typeof HC_LANG === "string" ? HC_LANG : "de";
}
function helpEntry(topic) {
  const l = helpLang();
  return (HELP_TEXTS[l] && HELP_TEXTS[l][topic]) || HELP_TEXTS.de[topic] || null;
}

// Kleiner Text-Formatierer: Absätze, **fett**, „• “-Listen. Alles andere wird als Text gezeigt (kein HTML).
function helpBody(text) {
  const esc = (s) => s.replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]);
  const inline = (s) => esc(s).replace(/\*\*(.+?)\*\*/g, "<b>$1</b>");
  return text.split(/\n\n+/).map((para) => {
    const lines = para.split("\n");
    if (lines.every((x) => x.startsWith("• "))) return "<ul>" + lines.map((x) => "<li>" + inline(x.slice(2)) + "</li>").join("") + "</ul>";
    return "<p>" + lines.map(inline).join("<br>") + "</p>";
  }).join("");
}

function showHelp(topic) {
  const e = helpEntry(topic);
  if (!e) return;
  let dlg = document.getElementById("helpDlg");
  if (!dlg) {
    dlg = document.createElement("dialog");
    dlg.id = "helpDlg"; dlg.className = "helpdlg";
    dlg.addEventListener("click", (ev) => { if (ev.target === dlg) dlg.close(); });
    document.body.append(dlg);
  }
  dlg.innerHTML = "";
  const head = document.createElement("div"); head.className = "helphead";
  const h = document.createElement("h3"); h.textContent = e[0];
  const x = document.createElement("button"); x.className = "sec small"; x.textContent = "Schließen"; x.onclick = () => dlg.close();
  head.append(h, x);
  const body = document.createElement("div"); body.className = "helpbody"; body.innerHTML = helpBody(e[1]);
  dlg.append(head, body);
  dlg.showModal();
}

// ⓘ-Knöpfe: <button data-help="thema"> – Inhalt und Beschriftung werden hier gesetzt.
function decorateHelp(root = document) {
  root.querySelectorAll("[data-help]:not(.ib)").forEach((b) => {
    b.classList.add("ib");
    if (b.tagName === "BUTTON") b.type = "button";
    b.textContent = "i";
    const e = helpEntry(b.dataset.help);
    b.title = e ? e[0] + " – Hilfe" : "Hilfe";
    b.setAttribute("aria-label", b.title);
  });
}
// Klick abfangen, bevor ein umgebendes <label> oder <summary> reagiert (sonst würde ein Kästchen umschalten).
document.addEventListener("click", (ev) => {
  const b = ev.target.closest && ev.target.closest("[data-help]");
  if (!b) return;
  ev.preventDefault(); ev.stopPropagation();
  showHelp(b.dataset.help);
}, true);
document.addEventListener("DOMContentLoaded", () => decorateHelp());
