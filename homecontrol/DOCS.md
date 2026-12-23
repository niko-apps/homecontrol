# Home Control

Sprach- und Chat-Assistent für dein Zuhause: Du chattest oder telefonierst mit deinem Haus, und es ruft dich an,
wenn etwas wichtig ist (alle weg, aber Licht an · jemand an der Tür · Alarm · „Ruf mich an, wenn die Waschmaschine fertig ist“).

## Einrichten

1. Add-on starten und in der Seitenleiste **Home Control** öffnen.
2. **Einstellungen → KI**: Gemini-Schlüssel eintragen (aistudio.google.com). Für Telefonate nötig.
3. **Haus-Karte**: Geräte anhaken, die Home Control kennen darf.
4. **Personen & Rechte**: Rollen festlegen (Admin, Mitglied, Kind, Gast) und die Home-Assistant-App für Mitteilungen wählen.
5. App installieren und unter **Übersicht → App verbinden** Adresse und Passwort eintragen.

Home Assistant ist als Add-on automatisch verbunden – kein Token nötig.

## Sicherheit

- Türschlösser und Alarmanlage nie per Sprache oder Chat öffnen bzw. unscharf schalten – nur in der App mit Face ID.
- In Aufgaben sind Schlösser grundsätzlich gesperrt.
- Alle Einstellungen und Schlüssel bleiben in diesem Add-on (werden mit Home Assistant gesichert).
