---
title: How-to – iPad als Wand-Tablet (Kiosk)
tags: [home-control, anleitung, ipad, kiosk]
stand: 2026-12-23
---

# iPad als Wand-Tablet mit Kinder-Rechten

**Kiosk** heißt: Das iPad zeigt nur Home Control, und man kommt nicht heraus.
Beim iPad macht das eine eingebaute Funktion von Apple, der **Geführte Zugriff**. **Voraussetzung:** iPadOS 16 oder neuer.

## Teil 1: Rechte des Kindes festlegen (am Computer)
1. Home Control → **Mehr → Personen** → beim Kind **„Rechte: Räume und Geräte“** aufklappen.
2. Am schnellsten: **„Nur ein Zimmer …“** → das Kinderzimmer wählen.
3. Einzelne Kreise antippen, um mehr oder weniger zu erlauben: **–** nichts, **Auge** nur sehen, **Haken** schalten.
4. Unten die höchste **Lautstärke** und die **Temperatur-Grenzen** setzen.

## Teil 2: App auf das iPad
1. iPad mit dem Kabel an den Mac anschließen, entsperren, **„Diesem Computer vertrauen“**.
2. Auf dem iPad: **Einstellungen → Datenschutz & Sicherheit → Entwicklermodus** einschalten. Das iPad startet neu.
   (Den Punkt gibt es erst, nachdem das iPad einmal mit Xcode verbunden war.)
3. Die App „Home Control Tablet“ aufspielen (macht Claude; vorher muss das [Xcode-Zertifikat](HowTo_Xcode_Zertifikat.md) da sein).

## Teil 3: iPad verbinden
1. **Home Control Tablet** öffnen. Eintragen: Adresse von Home Assistant (z. B. `192.168.1.5`), Port `8000`, App-Passwort, Name des Tablets → **Verbinden**.
2. Mikrofon und Kamera erlauben (für „Hey Jarvis“ und damit der Bildschirm angeht, wenn jemand davorsteht).
3. Am Computer: Home Control → **Mehr → Einstellungen → Wand-Tablets** → beim neuen Tablet **Person** (das Kind) und **Raum** wählen.
4. Dort auch die **Admin-PIN** setzen. Ohne PIN soll niemand an die Tablet-Einstellungen.

## Teil 4: Kiosk einschalten
1. iPad: **Einstellungen → Bedienungshilfen → Geführter Zugriff** → einschalten.
2. **Code-Einstellungen** → eigenen Code setzen, den das Kind nicht kennt.
3. **Displaysperre** → **Nie**. Den Bildschirm schaltet die App selbst dunkel.
4. Home Control Tablet öffnen → **3× schnell** die obere Taste drücken (bei iPads mit Home-Taste die Home-Taste) → **Starten**.
5. **Beenden:** wieder 3× drücken → Code eingeben → **Beenden**.

> Nach einem Neustart des iPads oder leerem Akku muss Schritt 4 noch einmal gemacht werden. Das iPad also am Strom lassen.

## Teil 5: Testen
| Nr. | Ausprobieren am iPad | So soll es sein |
|---|---|---|
| 1 | Startseite ansehen | Nur erlaubte Räume und Geräte sind da |
| 2 | Erlaubtes Licht antippen | Licht reagiert |
| 3 | Gerät mit „nur sehen“ antippen | Nichts passiert, Knöpfe sind blass |
| 4 | „Hey Jarvis, mach das Licht im Wohnzimmer an“, wenn das verboten ist | Wird abgelehnt |
| 5 | Lautstärke ganz aufdrehen | Bleibt an der erlaubten Grenze stehen |
| 6 | Nach oben wischen, Home-Taste, andere App | Man bleibt in Home Control |
| 7 | Tablet-Einstellungen öffnen | Fragt nach der Admin-PIN |
| 8 | 3 Minuten nichts tun | Springt auf den eigenen Raum zurück |

*Stand 23.12.2026: Nr. 1 bis 3 im iPad-Simulator mit Testgeräten geprüft. Der Rest geht nur am echten iPad.*

---
© 2026 Niko.T ([@niko-apps](https://github.com/niko-apps)) · Home Control
