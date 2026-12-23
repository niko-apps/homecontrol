# Home Control

Sprach- und Chat-Assistent für Home Assistant: Haus auf einen Blick, Geräte schalten, Musik, Kameras, Wetter, Familienkalender mit Erinnerungen, Rechte pro Person und Raum, Wand-Tablets und Anrufe aufs Handy.

> **Dieses Paket ist leer.** Es enthält keine Schlüssel, keine Passwörter, keine Geräte und keine Personen. Alles trägst du selbst ein, und es bleibt auf deinem eigenen Rechner.
>
> *This package ships empty: no keys, no devices, no people. You enter your own, and they stay on your own server.*

## Einrichten
1. Home Assistant → Einstellungen → Apps (Add-ons) → Store → drei Punkte → **Repositories** → Adresse dieses Projekts eintragen.
2. **Home Control** installieren, starten und in der Seitenleiste öffnen. Ohne Home Assistant OS: siehe [docker/README.md](docker/README.md).
3. Beim ersten Start entsteht ein zufälliges App-Passwort. Du findest es unter **Übersicht → App verbinden**.
4. Deine Daten eintragen:

| Was | Wo in Home Control | Woher | Nötig? |
|---|---|---|---|
| Home Assistant | Als Add-on automatisch. Sonst Einstellungen → Home Assistant | Profil → Sicherheit → Langlebige Zugangs-Token | ja |
| Gemini-Schlüssel | Einstellungen → KI | aistudio.google.com | für Sprache und Anrufe |
| Claude- oder ChatGPT-Schlüssel | Einstellungen → KI | Konto beim jeweiligen Anbieter | nein |
| Music Assistant | Wird automatisch gefunden. Schlüssel nur für die Klangqualität: Seite Musik, Karte Klang und Qualität | dein eigenes Music Assistant | nein |
| Geräte | Geräte → Alle Geräte & Auswahl | dein Home Assistant | ja |
| Personen und Rechte | Personen | dein Home Assistant | ja |

KI-Anbieter können Geld kosten. Die Schlüssel laufen auf dein eigenes Konto.

**Lieber mit einer Datei?** [`vorlage/einstellungen.leer.json`](vorlage/einstellungen.leer.json) kopieren, ausfüllen und als `settings.json` in den Datenordner legen (bei Docker `docker/data/`). Leere Felder dürfen leer bleiben. Die ausgefüllte Datei nie weitergeben.

## Das Relay
Damit ein Handy klingelt, muss die Nachricht über Apple oder Google laufen. Das erledigt ein gemeinsames Relay bei Cloudflare. Es ist voreingestellt und darf mitbenutzt werden.
- Gespeichert werden eine zufällige Geräte-Nummer, die Push-Adresse des Handys, ein Prüfwert und das Datum. Der Anlass eines Anrufs wird nur weitergereicht.
- Es gibt Grenzen pro Gerät (Standard: 30 Anrufe pro Stunde, 100 pro Tag). Das Relay ist ein freiwilliges Angebot und kann pausieren.
- Alles andere läuft nicht über das Relay, sondern direkt zwischen deinen Geräten und deinem Server.

## Anleitungen
[Kalender](anleitungen/HowTo_Kalender.md) · [Personen und Passwörter](anleitungen/HowTo_Personen_und_Passwoerter.md) · [Eigenes Haus in 3D](anleitungen/HowTo_Eigenes_Haus_in_3D.md) · [Startseite und Aussehen](anleitungen/HowTo_Startseite_und_Aussehen.md) · [Daikin](anleitungen/HowTo_Daikin.md) · [Roomba](anleitungen/HowTo_Roomba.md) · [Cloudflare](anleitungen/HowTo_Cloudflare.md) · [UniFi-Kameras](anleitungen/HowTo_UniFi_Kameras.md) · [iPad als Wand-Tablet](anleitungen/HowTo_iPad_Kiosk.md) · [Xcode-Zertifikat](anleitungen/HowTo_Xcode_Zertifikat.md) · [GitHub-Anmeldung](anleitungen/HowTo_GitHub.md)

## Für Entwickler
`server/` Programm · `homecontrol/` fertiges Add-on · `ios/`, `android/` Apps · `relay/` Push-Relay · `tools/` Hilfsprogramme.
Vor jedem Commit: `python3 tools/geheim_pruefen.py`. Für die iPhone-App in Xcode das eigene Apple-Team auswählen.
Mitgelieferte Teile von anderen und ihre Lizenzen: [LIZENZEN.md](LIZENZEN.md).
