---
title: How-to – Rollladen einstellen
tags: [home-control, anleitung, rollladen, rollo, aqara, kalibrieren]
stand: 2026-12-24
---

# Rollladen einstellen (kalibrieren)

Nach dem Einstellen stimmen die Prozente, und das Bild fährt genauso schnell wie dein Rollladen.

**So kommst du hin:** auf der Rollladen-Karte unten rechts auf das **Zahnrad** tippen. Oder **Mehr → Räume und Bilder → Geräte**, den Rollladen antippen, dann **„Rollladen einstellen“**.

> Der Rollladen fährt dabei wirklich. Achte darauf, dass nichts im Weg ist. Er fährt nur, wenn du auf einen Knopf tippst. Schließt du das Fenster während der Fahrt, hält er an.

## Schritt 1: Endpunkte lernen (am Schalter an der Wand)
Der Schalter muss wissen, wo ganz oben und ganz unten ist.

**Aqara Shutter Switch H2** (linke Tasten Hoch und Runter):

| Was | So geht es |
|---|---|
| Lernen | **zweimal kurz Hoch**, dann **zweimal kurz Runter**. Der Rollladen fährt ganz hoch und ganz runter. |
| Fährt falsch herum | **fünfmal Hoch** |
| Neu anfangen | **fünfmal Runter**, danach noch einmal lernen lassen |

Vorher müssen die Endpunkte am Motor selbst eingestellt sein. Das hat meistens der Rollladenbauer gemacht.
Quelle: [Anleitung von Aqara (PDF)](https://www.aqara-shop.co.uk/wp-content/uploads/2025/09/Shutter-Switch-H2-EU-EN.pdf)

**Anderer Schalter?** Schau in seiner Anleitung unter „Kalibrieren“ nach.

## Schritt 2: Laufzeit messen
1. **„Messen starten“** antippen. Der Rollladen fährt ganz hoch.
2. Ist er oben, tippe auf **„Ist ganz oben“**. Er fährt runter und die Uhr läuft.
3. Ist er unten, tippe auf **„Ist ganz unten“**. Er fährt wieder hoch.
4. Oben noch einmal tippen. Fertig.

## Schritt 3: Mitte festlegen
Viele Rollläden sind bei „50 %“ nicht halb offen, weil sich der Panzer oben dicker aufrollt.

1. **„Zur Mitte fahren“** antippen und warten, bis er steht.
2. Mit **„Etwas höher“** und **„Etwas tiefer“** nachstellen.
3. Ist er genau halb offen: **„Ja, das ist die Mitte“**.

Ab dann stimmen alle Prozente, auch in Szenen, Automationen und beim Sprechen. In Home Assistant selbst steht weiter der Wert des Schalters.

---
© 2026 Niko.T ([@niko-apps](https://github.com/niko-apps)) · Home Control
