---
title: How-to – Mikrofon im Browser
tags: [home-control, anleitung, mikrofon, sprache, automation]
stand: 2026-12-24
---

# Mikrofon im Browser: sprechen statt tippen

## Warum das Mikrofon manchmal nicht geht
Browser geben das Mikrofon nur auf Seiten frei, deren Adresse mit **https** beginnt. Zu Hause öffnest du Home Control meistens über eine Adresse mit **http**. Das ist eine feste Regel von Firefox, Chrome, Edge und Safari. Home Control kann sie nicht abschalten.

Tippst du dort auf das Mikrofon, zeigt Home Control ein Fenster mit den Wegen, die gehen.

## Weg 1: mit der Tastatur diktieren (geht überall)
| Gerät | So geht es |
|---|---|
| Windows-PC | in das Textfeld klicken, **Windows-Taste + H** drücken, sprechen |
| Mac | in das Textfeld klicken, **Mikrofon-Taste (F5)** drücken, sprechen |
| iPhone, iPad, Android | in das Textfeld tippen, auf der Tastatur das **Mikrofon** antippen |

Danach auf **„Erstellen“** oder **„Senden“** tippen.

## Weg 2: über die sichere Seite
Hat dein Home Assistant eine https-Adresse (zum Beispiel über Home Assistant Cloud), steht im Fenster zusätzlich **„Sichere Seite öffnen“**.

1. Antippen und beim ersten Mal bei Home Assistant anmelden.
2. In Home Control auf das Mikrofon tippen.
3. Fragt der Browser, ob er das Mikrofon benutzen darf: **Erlauben**.
4. Sprechen. Nach einer kurzen Pause geht es von selbst weiter.

Am besten legst du dir für diese Seite ein Lesezeichen an.

## Mikrofon gesperrt?
Hast du einmal „Blockieren“ gewählt, fragt der Browser nicht mehr. Klicke links neben der Adresse auf das kleine Symbol und erlaube das Mikrofon für diese Seite. Danach neu laden.

---
© 2026 Niko.T ([@niko-apps](https://github.com/niko-apps)) · Home Control
