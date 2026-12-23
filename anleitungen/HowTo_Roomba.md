---
title: How-to – Saugroboter iRobot Roomba verbinden
tags: [home-control, anleitung, roomba]
stand: 2026-12-23
---

# iRobot Roomba mit Home Assistant und Home Control verbinden

## Zuerst: Welches Modell ist es?
Die Nummer steht auf der **Unterseite** des Roboters oder in der iRobot-App bei den Geräte-Infos.

| Modell | Geht es? |
|---|---|
| **980**, 890, 960, s9+, Combo Essential | **Ja**, von Home Assistant als getestet genannt |
| 690 und ähnliche mit WLAN | Sollte gehen |
| i3, i5, i7 | Berichte sind gemischt, ausprobieren |
| j7 | Geht, gibt sein Passwort aber nicht von selbst her. Umständlicher |
| 105, 405, 505 (neue Reihe) | **Nein**, mit der eingebauten Verbindung nicht |

## Verbinden
1. Der Roboter steht in der Ladestation, ist geladen und im selben WLAN wie Home Assistant.
2. Die **iRobot-App auf allen Handys ganz schließen**. Der Roboter nimmt immer nur eine direkte Verbindung an.
3. Home Assistant → **Einstellungen → Geräte & Dienste → Integration hinzufügen** → **iRobot Roomba und Braava**.
4. Den gefundenen Roboter wählen oder seine Adresse aus dem Router eintragen.
5. Kommt die Aufforderung: die **Home-Taste** gedrückt halten (bei manchen Modellen Home und Spot zusammen), **bis ein Ton kommt**. Dann innerhalb von **30 Sekunden** auf Absenden.
6. Dem Roboter einen Raum geben.
7. Home Control → **Mehr → Geräte → „Alle Geräte & Auswahl“** → Häkchen setzen. Auf der Startseite erscheint die Karte mit Start, Pause und Zurück zur Station.

## Wenn es hakt
- **„Verbindung fehlgeschlagen“:** den Roboter mit der Clean-Taste starten und während der Fahrt noch einmal versuchen.
- **Wird nicht gefunden (980):** Clean-Taste bis zu 20 Sekunden halten (Neustart), dann nochmal.
- **Es wird nach einem Passwort gefragt:** Dann hat Schritt 5 nicht geklappt. Gemeint ist das Passwort des Roboters, nicht das deines iRobot-Kontos. Abbrechen und Schritt 5 wiederholen.
- Die iRobot-App geht danach weiter, sie läuft dann über das Internet.

*Quelle: [Home Assistant, Roomba](https://www.home-assistant.io/integrations/roomba/)*

---
© 2026 Niko.T ([@niko-apps](https://github.com/niko-apps)) · Home Control
