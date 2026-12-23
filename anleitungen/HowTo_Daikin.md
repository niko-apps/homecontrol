---
title: How-to – Daikin-Klimaanlagen verbinden
tags: [home-control, anleitung, daikin]
stand: 2026-12-23
---

# Daikin-Klimaanlagen mit Home Assistant und Home Control verbinden

**Kosten:** keine · **Dauer:** etwa 15 Minuten · **Was du brauchst:** die Anmeldung aus deiner Daikin-App „Onecta“

So hängt es zusammen: Klimaanlage → Daikin-Cloud → Home Assistant → Home Control.
Damit Home Assistant in die Daikin-Cloud darf, legst du bei Daikin einmal einen eigenen Zugang an. Er besteht aus zwei Angaben:
**Client ID** (wie ein Benutzername) und **Client Secret** (wie ein Passwort).

---

## Teil 1: Erweiterung in Home Assistant laden
1. Home Assistant öffnen → **Marketplace** (früher HACS) → nach **Daikin Onecta** suchen.
2. **Herunterladen** antippen. Steht dort schon „Installiert“, ist dieser Teil erledigt.
3. Home Assistant neu starten: Einstellungen → oben rechts das Ein/Aus-Zeichen → **Home Assistant neu starten**.

## Teil 2: Auf der Daikin-Seite anmelden
1. Im Browser öffnen: **https://developer.cloud.daikineurope.com**
2. Auf **Continue with SSO** klicken. Es öffnet sich die Seite „Einloggen“ von Daikin (id.daikin.eu).
3. Anmelden, **genauso wie in der Onecta-App**:
   - In der App mit E-Mail und Passwort → hier auch E-Mail und Passwort.
   - In der App über Google, Apple oder Facebook → hier auf dasselbe Zeichen klicken.

> ⚠️ **Der häufigste Fehler:** andere E-Mail oder andere Anmelde-Art als in der App. Dann klappt alles, aber am Ende erscheint **kein einziges Gerät**.

## Teil 3: Eigenen Zugang anlegen
1. Oben auf **My Apps** gehen (dein Name oben rechts) → **neue App** anlegen (New App / Create App).
2. Ausfüllen:

| Feld | Eintragen |
|---|---|
| Name | frei, z. B. `Home Assistant` |
| Beschreibung | frei oder leer |
| Auth Strategy | **Onecta OIDC** (meist die einzige Auswahl) |
| Redirect URI | `https://my.home-assistant.io/redirect/oauth` |

   Die Redirect URI genau so kopieren, ohne Leerzeichen und ohne Schrägstrich am Ende.
3. Speichern. Jetzt zeigt Daikin **Client ID** und **Client Secret**.
4. **Beides sofort kopieren**, am besten in deinen Passwort-Manager. Das Secret wird nur einmal gezeigt. Ist es weg: auf der App-Seite ein neues erzeugen.

> 🔒 Client ID und Secret niemandem schicken, auch nicht in den Chat. Sie gehören nur in Home Assistant und **nie auf GitHub**.

## Teil 4: Die Daten in Home Assistant eintragen
1. Home Assistant → **Einstellungen → Geräte & Dienste → Integration hinzufügen** (unten rechts).
2. **Daikin Onecta** suchen und antippen.
3. Es kommt „Anmeldedaten hinzufügen“:

| Feld | Eintragen |
|---|---|
| Name | frei, z. B. `daikin_onecta` |
| OAuth Client ID | die Client ID von Daikin |
| OAuth Client Secret | das Client Secret von Daikin |

4. **Hinzufügen**. Der Browser springt zur Daikin-Seite → Häkchen setzen → **I agree** (Zustimmen).
5. Zurück bei „My Home Assistant“: Stimmt die Adresse deines Home Assistant? Wenn nicht, auf den Stift klicken und ändern. Dann **Link account** (Konto verknüpfen).
6. Die Klimaanlagen erscheinen. Jeder Anlage gleich ihren **Raum** geben.

## Teil 5: In Home Control zeigen
1. Home Control → **Mehr → Geräte → „Alle Geräte & Auswahl“**.
2. Bei den Klimaanlagen das Häkchen setzen.
3. Auf der Startseite erscheint die Klimakarte. Der kleine Pfeil öffnet das große Fenster mit allen Funktionen.
4. Wer sie bedienen darf: **Mehr → Personen → Rechte: Räume und Geräte**, Spalte **Klima**.

---

## Flüstermodus (Mond mit Tannenbaum)
Die leiseste Lüfterstufe gibt es auf der Fernbedienung, in der Daikin-Cloud aber nicht. Home Control spricht dafür direkt mit dem
WLAN-Modul der Klimaanlage. Das geht sofort und ohne Internet, und es zählt nicht zu den begrenzten Abfragen bei Daikin.

1. Startseite → Klimakarte → kleiner Pfeil.
2. Unter **Lüfter** auf **Flüster** tippen (Mond mit Tannenbaum). Alles andere bleibt, wie es ist.
3. Zurück geht es mit **Auto** oder einer Stufe von 1 bis 5.

Einzurichten ist nichts: Home Control sucht die Anlagen selbst. Nach dem ersten Start dauert das bis zu einer Minute.
Voraussetzung ist, dass Klimaanlage und Home Assistant im selben Heimnetz sind und das WLAN-Modul Anfragen aus dem Heimnetz annimmt
(geprüft: Modul BRP069A4x mit Firmware 4_0_3). Beim **Entfeuchten** gibt es nur „Auto“.

## Wenn es hakt
| Problem | Lösung |
|---|---|
| Keine Geräte da | Bei Daikin mit anderer E-Mail oder anderer Art angemeldet als in der Onecta-App. Teil 2 und 3 mit der richtigen Anmeldung wiederholen. |
| „Daikin Onecta“ steht nicht in der Liste | Home Assistant nach dem Herunterladen neu starten. |
| Meldung zur Redirect URI | Die Adresse in Teil 3 ist nicht genau gleich. Neu hineinkopieren. |
| Nach dem Zustimmen geht es nicht zurück | Bei Daikin zusätzlich `http://DEINE-ADRESSE/auth/external/callback` eintragen, mit der Adresse, unter der du Home Assistant öffnest. |
| Falsche Client ID gespeichert | Einstellungen → Geräte & Dienste → drei Punkte oben rechts → **Anmeldedaten** → alten Eintrag löschen → Teil 4 neu. |
| Werte ändern sich verzögert | Normal. Daikin erlaubt nur eine begrenzte Zahl Abfragen am Tag (andere Nutzer nennen 200). Die Erweiterung fragt deshalb selten nach. |
| Knopf „Flüster“ fehlt | Klima-Fenster schließen und nach einer Minute neu öffnen. Fehlt er dann noch, ist die Anlage im Heimnetz nicht erreichbar, oder ihr WLAN-Modul antwortet nur der Daikin-Cloud. |
| Geht plötzlich gar nichts | Störung bei Daikin? Nachsehen auf https://daikincloudsolutions.statuspage.io |

**Wichtig:** Diesen Zugang nur für Home Assistant benutzen. Für ein zweites Programm eine eigene App bei Daikin anlegen, sonst werfen sie sich gegenseitig hinaus.

*Quellen: [Anleitung der Erweiterung](https://github.com/jwillemsen/daikin_onecta), Anmeldeseite am 23.12.2026 angesehen. Die Seite „My Apps“ sieht man erst nach dem Anmelden. Ihre Knöpfe sind nach Berichten anderer Nutzer beschrieben und können etwas anders heißen.*

---
© 2026 Niko.T ([@niko-apps](https://github.com/niko-apps)) · Home Control
