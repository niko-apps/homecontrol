---
title: How-to – Mikrofon im Browser
tags: [home-control, anleitung, mikrofon, sprache, automation, https]
stand: 2026-12-24
---

# Mikrofon im Browser: sprechen statt tippen

<a id="sprachen"></a>
<!-- sprachen -->
[Deutsch](mikrofon/de.md) · [English](mikrofon/en.md) · [العربية](mikrofon/ar.md) · [Български](mikrofon/bg.md) · [Čeština](mikrofon/cs.md) · [Dansk](mikrofon/da.md) · [Ελληνικά](mikrofon/el.md) · [Español](mikrofon/es.md) · [Suomi](mikrofon/fi.md) · [Français](mikrofon/fr.md) · [हिन्दी](mikrofon/hi.md) · [Hrvatski](mikrofon/hr.md) · [Magyar](mikrofon/hu.md) · [Indonesia](mikrofon/id.md) · [Italiano](mikrofon/it.md) · [日本語](mikrofon/ja.md) · [한국어](mikrofon/ko.md) · [Nederlands](mikrofon/nl.md) · [Norsk](mikrofon/no.md) · [Polski](mikrofon/pl.md) · [Português](mikrofon/pt.md) · [Română](mikrofon/ro.md) · [Русский](mikrofon/ru.md) · [Српски](mikrofon/sr.md) · [Svenska](mikrofon/sv.md) · [ไทย](mikrofon/th.md) · [Türkçe](mikrofon/tr.md) · [Українська](mikrofon/uk.md) · [Tiếng Việt](mikrofon/vi.md) · [中文](mikrofon/zh.md)
<!-- /sprachen -->

## Warum das Mikrofon manchmal nicht geht
Browser geben das Mikrofon nur auf Seiten frei, deren Adresse mit **https** beginnt. Zu Hause öffnest du Home Control meistens über eine Adresse mit **http**. Das ist eine feste Regel von Firefox, Chrome, Edge und Safari. Home Control kann sie nicht abschalten.

Tippst du dort auf das Mikrofon, zeigt Home Control ein Fenster mit den Wegen, die gehen.

## Ohne Einrichten: mit der Tastatur diktieren
| Gerät | So geht es |
|---|---|
| Windows-PC | in das Textfeld klicken, **Windows-Taste + H** drücken, sprechen |
| Mac | in das Textfeld klicken, **Mikrofon-Taste (F5)** drücken, sprechen |
| iPhone, iPad, Android | in das Textfeld tippen, auf der Tastatur das **Mikrofon** antippen |

## Eine sichere Seite (https) einrichten
Einer dieser drei Wege reicht.

| | Nabu Casa | Tailscale | Proxy-Manager im Heimnetz |
|---|---|---|---|
| Aufwand | klein | mittel | größer |
| Kosten | Abo | kostenlos für zu Hause | eigene Domain nötig |
| Geht auch unterwegs | ja | ja, mit der Tailscale-App | nur zu Hause (so gewollt) |

### Weg 1: Nabu Casa
1. In Home Assistant **Einstellungen → Home Assistant Cloud** öffnen und anmelden.
2. Dort den **Fernzugriff** einschalten.
3. Fertig. Home Control findet die Adresse selbst.

### Weg 2: Tailscale
1. In Home Assistant das Add-on **Tailscale** installieren und anmelden.
2. Auf der Tailscale-Seite unter **DNS** die Punkte **MagicDNS** und **HTTPS Certificates** einschalten. Der Name deines Geräts steht danach in einer öffentlichen Liste, nimm also keinen privaten Namen.
3. In den Einstellungen des Add-ons **share_homeassistant** einschalten und das Add-on neu starten.
4. In Home Assistant unter **Einstellungen → System → Netzwerk** den Proxy **127.0.0.1** als vertrauenswürdig eintragen und Home Assistant neu starten.
5. Jedes Gerät, das die Seite öffnet, braucht die Tailscale-App.

Genaues dazu: [Anleitung des Tailscale-Add-ons](https://github.com/hassio-addons/addon-tailscale/blob/main/tailscale/DOCS.md), [Tailscale: HTTPS einschalten](https://tailscale.com/kb/1153/enabling-https).

### Weg 3: Proxy-Manager im Heimnetz
Zum Beispiel [Nginx Proxy Manager](https://nginxproxymanager.com/). Du brauchst eine eigene Internet-Adresse (Domain), die zu Hause auf den Proxy-Manager zeigt.

1. Einen neuen **Proxy Host** anlegen: Schema **http**, IP-Adresse von Home Control, Port **8000**.
2. **Websockets Support** einschalten.
3. Unter **SSL** ein Zertifikat von Let's Encrypt holen. Mit der **DNS Challenge** muss dafür nichts aus dem Internet erreichbar sein.
4. Gib den Proxy-Manager nur zu Hause frei, nicht im Internet.

### Danach bei Weg 2 und 3
Öffne Home Control über die neue Adresse. Kopiere sie aus dem Browser und trage sie unter **Einstellungen → Adressen** bei **„Sichere Seite für das Mikrofon“** ein. Tippst du dann auf ein Mikrofon, bietet Home Control diese Seite von selbst an.

## Automation einsprechen
Unter **Automation** auf das Mikrofon tippen und reden. Es bleibt an, bis du auf **„Fertig“** oder noch einmal auf das Mikrofon tippst. Pausen machen nichts. Wechselst du die Seite, geht es ebenfalls aus. Klappt das Senden einmal nicht, bleibt deine Aufnahme da: **„Aufnahme noch einmal senden“**.

Eine Aufnahme darf gut 20 Minuten lang sein.

## Mikrofon gesperrt?
Hast du einmal „Blockieren“ gewählt, fragt der Browser nicht mehr. Klicke links neben der Adresse auf das kleine Symbol und erlaube das Mikrofon für diese Seite. Danach neu laden.

---
© 2026 Niko.T ([@niko-apps](https://github.com/niko-apps)) · Home Control
