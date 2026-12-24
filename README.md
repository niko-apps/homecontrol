<p align="center"><b>English</b> · <a href="README.de.md">Deutsch</a></p>

![Home Control by Niko.T](bilder/en/titel.jpg)

<p align="center">
  <a href="https://my.home-assistant.io/redirect/supervisor_add_addon_repository/?repository_url=https%3A%2F%2Fgithub.com%2Fniko-apps%2Fhomecontrol"><img src="https://my.home-assistant.io/badges/supervisor_add_addon_repository.svg" alt="Add this repository to your Home Assistant"></a>
</p>

**Home Control is an add-on (app) for Home Assistant.** It gives your family one clear home screen for everything: lights, climate, blinds, music, cameras, weather and a shared calendar. You can type or talk to your home, and it can call your phone when something matters. Everyone gets their own password and only sees what they are allowed to see.

Made by **Niko.T** · [github.com/niko-apps](https://github.com/niko-apps) · MIT licence

> **This package ships empty.** No keys, no passwords, no devices, no people. You enter your own, and they stay on your own server. The household in the pictures is made up.

## What it looks like

| Home screen | Your cards |
|:---:|:---:|
| ![Home screen](bilder/en/start.jpg) | ![Cards](bilder/en/karten.jpg) |
| **3D house** – draw your own or start from a template | **Family calendar** – ten views, reminders, invitations |
| ![3D house](bilder/en/haus.jpg) | ![Calendar](bilder/en/kalender.jpg) |
| **Music** – all speakers, groups, playlists | **Climate** – every function your unit reports |
| ![Music](bilder/en/musik.jpg) | ![Climate](bilder/en/klima.jpg) |
| **Home Guard** – alarm, sensors, access | **People** – rights per person, room and device |
| ![Home Guard](bilder/en/guard.jpg) | ![People](bilder/en/personen.jpg) |

**On the phone**

![Home Control on the phone](bilder/en/handy.jpg)

## Features

- **Home screen of your own:** move cards, change their size, choose the menu bar. Every device can look different.
- **Chat and voice:** with your own Gemini, Claude or ChatGPT key. A local AI works too.
- **Calls to your phone:** for example when everyone is out and a light is still on.
- **Rights:** per person, per room and per device, with limits for volume and temperature.
- **Calendar:** iCloud, GMX, WEB.DE and other CalDAV calendars, Google and Outlook.com by link (read only), reminders by notification, call or announcement.
- **Music:** Music Assistant and Sonos, with an account per person.
- **Climate:** units from any manufacturer that works with Home Assistant. Daikin units with a local Wi-Fi module also get the whisper level.
- **Home Guard:** alarm with zones, access monitoring and history.
- **3D house:** draw rooms yourself, start from a template, or let your AI read a photo of the floor plan.
- **Wall tablets:** as an app or locked as a kiosk.
- **30 languages:** German is the original. The other 29 were translated by machine and not yet checked by native speakers.

## Install

You need Home Assistant OS on a 64-bit device (`amd64` or `aarch64`).

1. Press the blue button above. Or: **Settings → Apps → Install app → ⋮ → Repositories** and add `https://github.com/niko-apps/homecontrol`.
2. Install **Home Control**, start it and open it in the sidebar. The first installation takes a few minutes, because the add-on is built on your device.
3. A random app password is created on first start. You find it under **Start → Connect app**.
4. Enter your own data:

| What | Where in Home Control | Where it comes from | Needed? |
|---|---|---|---|
| Home Assistant | Automatic as an add-on. Otherwise Settings → Home Assistant | Profile → Security → Long-lived access tokens | yes |
| Gemini key | Settings → AI | aistudio.google.com | for voice and calls |
| Claude or ChatGPT key | Settings → AI | your account with the provider | no |
| Music Assistant | Found automatically | your own Music Assistant | no |
| Devices | Devices → All devices & selection | your Home Assistant | yes |
| People and rights | People | your Home Assistant | yes |

AI providers may charge money. The keys run on your own account.

Without Home Assistant OS: see [docker/README.md](docker/README.md). Prefer a file? Copy [`vorlage/einstellungen.leer.json`](vorlage/einstellungen.leer.json), fill it in and save it as `settings.json` in the data folder.

## Phone apps

The iPhone app (`ios/`) and the Android app (`android/`) are included as source code. They are not in the app stores yet. Until then you can build them yourself with Xcode or Android Studio.

## The relay

To make a phone ring, the message has to go through Apple or Google. A shared relay on Cloudflare does that. It is preset and you may use it.

- It stores a random device number, the push address of the phone, a check value and the date. The reason for a call is only passed on.
- There are limits per device (default: 30 calls per hour, 100 per day). The relay is offered voluntarily and may pause.
- Everything else goes directly between your devices and your server.

## Guides (in German)

[Calendar](anleitungen/HowTo_Kalender.md) · [Addresses](anleitungen/HowTo_Adressen.md) · [Microphone in the browser](anleitungen/HowTo_Mikrofon_im_Browser.md) ([English and 28 more languages](anleitungen/HowTo_Mikrofon_im_Browser.md#sprachen)) · [Pictures of your devices](anleitungen/HowTo_Eigene_Bilder.md) · [Roller shutters](anleitungen/HowTo_Rollladen_einstellen.md) · [People and passwords](anleitungen/HowTo_Personen_und_Passwoerter.md) · [Your house in 3D](anleitungen/HowTo_Eigenes_Haus_in_3D.md) · [Home screen and look](anleitungen/HowTo_Startseite_und_Aussehen.md) · [Daikin](anleitungen/HowTo_Daikin.md) · [Roomba](anleitungen/HowTo_Roomba.md) · [Cloudflare](anleitungen/HowTo_Cloudflare.md) · [UniFi cameras](anleitungen/HowTo_UniFi_Kameras.md) · [iPad as a wall tablet](anleitungen/HowTo_iPad_Kiosk.md) · [Xcode certificate](anleitungen/HowTo_Xcode_Zertifikat.md) · [GitHub sign-in](anleitungen/HowTo_GitHub.md) · [Publishing](anleitungen/HowTo_Veroeffentlichen.md)

Inside Home Control, every ⓘ explains its card in your language.

## For developers

`server/` program · `homecontrol/` finished add-on · `ios/`, `android/` apps · `relay/` push relay · `tools/` helpers.
Before every commit: `python3 tools/geheim_pruefen.py`. Third-party parts and their licences: [LIZENZEN.md](LIZENZEN.md).

---

<p align="center"><b>Home Control</b> · © 2026 <a href="https://github.com/niko-apps">Niko.T (@niko-apps)</a> · MIT licence<br>
<sub>Independent project, not affiliated with Home Assistant or any manufacturer named here.<br>
<a href="https://niko-apps.github.io/homecontrol/support.html">Help</a> · <a href="https://niko-apps.github.io/homecontrol/privacy.html">Privacy</a> · <a href="https://niko-apps.github.io/homecontrol/impressum.html">Legal notice</a></sub></p>
