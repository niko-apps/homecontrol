<p align="center"><a href="README.md">English</a> · <b>Deutsch</b></p>

![Home Control by Niko.T](bilder/de/titel.jpg)

<p align="center">
  <a href="https://my.home-assistant.io/redirect/supervisor_add_addon_repository/?repository_url=https%3A%2F%2Fgithub.com%2Fniko-apps%2Fhomecontrol"><img src="https://my.home-assistant.io/badges/supervisor_add_addon_repository.svg" alt="Zu deinem Home Assistant hinzufügen"></a>
</p>

**Home Control ist ein Add-on (App) für Home Assistant.** Deine Familie bekommt eine übersichtliche Startseite für alles: Licht, Klima, Rollläden, Musik, Kameras, Wetter und den gemeinsamen Kalender. Du kannst mit deinem Zuhause schreiben oder sprechen, und es ruft dich auf dem Handy an, wenn etwas wichtig ist. Jeder hat sein eigenes Passwort und sieht nur, was er darf.

Gemacht von **Niko.T** · [github.com/niko-apps](https://github.com/niko-apps) · MIT-Lizenz

> **Dieses Paket ist leer.** Keine Schlüssel, keine Passwörter, keine Geräte, keine Personen. Alles trägst du selbst ein, und es bleibt auf deinem eigenen Rechner. Der Haushalt auf den Bildern ist erfunden.

## So sieht es aus

| Startseite | Deine Karten |
|:---:|:---:|
| ![Startseite](bilder/de/start.jpg) | ![Karten](bilder/de/karten.jpg) |
| **3D-Haus** – selbst zeichnen oder mit Vorlage beginnen | **Familienkalender** – zehn Ansichten, Erinnerungen, Einladungen |
| ![3D-Haus](bilder/de/haus.jpg) | ![Kalender](bilder/de/kalender.jpg) |
| **Musik** – alle Lautsprecher, Gruppen, Playlists | **Klima** – jede Funktion, die dein Gerät meldet |
| ![Musik](bilder/de/musik.jpg) | ![Klima](bilder/de/klima.jpg) |
| **Home Guard** – Alarm, Sensoren, Zugang | **Personen** – Rechte pro Person, Raum und Gerät |
| ![Home Guard](bilder/de/guard.jpg) | ![Personen](bilder/de/personen.jpg) |

**Auf dem Handy**

![Home Control auf dem Handy](bilder/de/handy.jpg)

## Das kann Home Control

- **Eigene Startseite:** Karten verschieben, Größe ändern, Menüleiste auswählen. Jedes Gerät darf anders aussehen.
- **Chat und Sprache:** mit deinem eigenen Schlüssel für Gemini, Claude oder ChatGPT. Eine lokale KI geht auch.
- **Anrufe aufs Handy:** zum Beispiel, wenn alle weg sind und noch Licht brennt.
- **Rechte:** pro Person, Raum und Gerät, mit Grenzen für Lautstärke und Temperatur.
- **Kalender:** iCloud, GMX, WEB.DE und andere CalDAV-Kalender, Google und Outlook.com per Link (nur lesen), Erinnerungen als Mitteilung, Anruf oder Durchsage.
- **Musik:** Music Assistant und Sonos, mit eigenem Konto pro Person.
- **Klima:** Geräte aller Hersteller, die mit Home Assistant funktionieren. Daikin-Geräte mit lokalem WLAN-Modul bekommen auch die Flüster-Stufe.
- **Home Guard:** Alarm mit Zonen, Zugangs-Überwachung und Verlauf.
- **3D-Haus:** Räume selbst zeichnen, mit einer Vorlage beginnen oder deine KI ein Foto vom Bauplan lesen lassen.
- **Wand-Tablets:** als App oder fest als Kiosk.
- **30 Sprachen:** Deutsch ist das Original. Die anderen 29 sind maschinell übersetzt und noch nicht von Muttersprachlern geprüft.

## Einrichten

Du brauchst Home Assistant OS auf einem 64-Bit-Gerät (`amd64` oder `aarch64`).

1. Oben auf den blauen Knopf drücken. Oder: **Einstellungen → Apps → App installieren → ⋮ → Repositories** und `https://github.com/niko-apps/homecontrol` eintragen.
2. **Home Control** installieren, starten und in der Seitenleiste öffnen. Die erste Installation dauert einige Minuten, weil das Add-on auf deinem Gerät gebaut wird.
3. Beim ersten Start entsteht ein zufälliges App-Passwort. Du findest es unter **Start → App verbinden**.
4. Deine Daten eintragen:

| Was | Wo in Home Control | Woher | Nötig? |
|---|---|---|---|
| Home Assistant | Als Add-on automatisch. Sonst Einstellungen → Home Assistant | Profil → Sicherheit → Langlebige Zugangs-Token | ja |
| Gemini-Schlüssel | Einstellungen → KI | aistudio.google.com | für Sprache und Anrufe |
| Claude- oder ChatGPT-Schlüssel | Einstellungen → KI | Konto beim jeweiligen Anbieter | nein |
| Music Assistant | Wird automatisch gefunden | dein eigenes Music Assistant | nein |
| Geräte | Geräte → Alle Geräte & Auswahl | dein Home Assistant | ja |
| Personen und Rechte | Personen | dein Home Assistant | ja |

KI-Anbieter können Geld kosten. Die Schlüssel laufen auf dein eigenes Konto.

Ohne Home Assistant OS: siehe [docker/README.md](docker/README.md). Lieber mit einer Datei? [`vorlage/einstellungen.leer.json`](vorlage/einstellungen.leer.json) kopieren, ausfüllen und als `settings.json` in den Datenordner legen (bei Docker `docker/data/`). Die ausgefüllte Datei nie weitergeben.

## Die Handy-Apps

Die iPhone-App (`ios/`) und die Android-App (`android/`) liegen als Quelltext bei. In den App-Stores sind sie noch nicht. Bis dahin kannst du sie mit Xcode oder Android Studio selbst bauen.

## Das Relay

Damit ein Handy klingelt, muss die Nachricht über Apple oder Google laufen. Das erledigt ein gemeinsames Relay bei Cloudflare. Es ist voreingestellt und darf mitbenutzt werden.

- Gespeichert werden eine zufällige Geräte-Nummer, die Push-Adresse des Handys, ein Prüfwert und das Datum. Der Anlass eines Anrufs wird nur weitergereicht.
- Es gibt Grenzen pro Gerät (Standard: 30 Anrufe pro Stunde, 100 pro Tag). Das Relay ist ein freiwilliges Angebot und kann pausieren.
- Alles andere läuft direkt zwischen deinen Geräten und deinem Server.

## Anleitungen

[Kalender](anleitungen/HowTo_Kalender.md) · [Adressen](anleitungen/HowTo_Adressen.md) · [Mikrofon im Browser](anleitungen/HowTo_Mikrofon_im_Browser.md) ([in 30 Sprachen](anleitungen/HowTo_Mikrofon_im_Browser.md#sprachen)) · [Eigene Bilder für Geräte](anleitungen/HowTo_Eigene_Bilder.md) · [Rollladen einstellen](anleitungen/HowTo_Rollladen_einstellen.md) · [Personen und Passwörter](anleitungen/HowTo_Personen_und_Passwoerter.md) · [Eigenes Haus in 3D](anleitungen/HowTo_Eigenes_Haus_in_3D.md) · [Startseite und Aussehen](anleitungen/HowTo_Startseite_und_Aussehen.md) · [Daikin](anleitungen/HowTo_Daikin.md) · [Roomba](anleitungen/HowTo_Roomba.md) · [Cloudflare](anleitungen/HowTo_Cloudflare.md) · [UniFi-Kameras](anleitungen/HowTo_UniFi_Kameras.md) · [iPad als Wand-Tablet](anleitungen/HowTo_iPad_Kiosk.md) · [Xcode-Zertifikat](anleitungen/HowTo_Xcode_Zertifikat.md) · [GitHub-Anmeldung](anleitungen/HowTo_GitHub.md) · [Veröffentlichen](anleitungen/HowTo_Veroeffentlichen.md)

In Home Control erklärt jedes ⓘ seine Karte in deiner Sprache.

## Für Entwickler

`server/` Programm · `homecontrol/` fertiges Add-on · `ios/`, `android/` Apps · `relay/` Push-Relay · `tools/` Hilfsprogramme.
Vor jedem Commit: `python3 tools/geheim_pruefen.py`. Für die iPhone-App in Xcode das eigene Apple-Team auswählen. Mitgelieferte Teile von anderen und ihre Lizenzen: [LIZENZEN.md](LIZENZEN.md).

---

<p align="center"><b>Home Control</b> · © 2026 <a href="https://github.com/niko-apps">Niko.T (@niko-apps)</a> · MIT-Lizenz<br>
<sub>Unabhängiges Projekt, nicht verbunden mit Home Assistant oder den genannten Herstellern.<br>
<a href="https://niko-apps.github.io/homecontrol/support.html">Hilfe</a> · <a href="https://niko-apps.github.io/homecontrol/privacy.html">Datenschutz</a> · <a href="https://niko-apps.github.io/homecontrol/impressum.html">Impressum</a></sub></p>
