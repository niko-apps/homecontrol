---
title: How-to – UniFi-Kameras verbinden
tags: [home-control, anleitung, unifi, kamera]
stand: 2026-12-23
---

# UniFi-Kameras (z. B. G5 Flex) mit Home Assistant und Home Control verbinden

**Kosten:** keine zusätzlichen · **Dauer:** etwa 15 Minuten. Weitere Kameras kommen später **von selbst** dazu, die Einrichtung machst du nur einmal.

So hängt es zusammen: Kamera → UniFi-Gerät mit **UniFi Protect** → Home Assistant → Home Control.

## Was du brauchst
- Ein UniFi-Gerät, auf dem **UniFi Protect** läuft (UniFi OS Console, z. B. ein Netzwerk-Rekorder oder ein UniFi-Router mit Protect). Selbst gebaute Lösungen gehen nicht.
- Protect in Version **7.2.105 oder neuer**. Keine Vorab-Versionen („Early Access“), die machen die Verbindung oft kaputt.
- Die Adresse dieses Geräts im Heimnetz, z. B. `192.168.1.1`.

## Teil 1: Eigenes Konto für Home Assistant anlegen
Dein normales UniFi-Konto (Cloud) funktioniert hier **nicht**. Es muss ein Konto nur für zu Hause sein.
1. Im Browser die **Adresse des UniFi-Geräts** öffnen, nicht `unifi.ui.com` und nicht die App. Als Verwalter anmelden.
2. **Admins & Users** → Reiter **Admins** → oben rechts **+** → **Add Admin**.
3. **Restrict to local access only** ankreuzen.
4. Benutzername (z. B. `homeassistant`) und ein neues Passwort eintragen, am besten im Passwort-Manager speichern.
5. Bei **Protect** die Rolle **Full Management** wählen → **Add**.

## Teil 2: API-Schlüssel anlegen
1. Auf demselben Gerät **UniFi Protect** öffnen → **Integrations**.
2. Name eintragen, z. B. `Home Assistant` → **Create API Key** → Schlüssel **sofort kopieren**.

> 🔒 Schlüssel und Passwort gehören nur in Home Assistant. Nicht in den Chat und nie auf GitHub.

## Teil 3: In Home Assistant verbinden
1. **Einstellungen → Geräte & Dienste → Integration hinzufügen** → **UniFi Protect**.
2. Auswählen: **API-Schlüssel und lokaler Benutzer**.
3. Ausfüllen:

| Feld | Eintragen |
|---|---|
| Host | Adresse des **UniFi-Geräts**, z. B. `192.168.1.1`. **Nicht** die Adresse der Kamera |
| Port | `443` stehen lassen |
| SSL-Zertifikat überprüfen | aus lassen |
| Benutzername | das lokale Konto aus Teil 1 |
| Passwort | das Passwort aus Teil 1 |
| API-Schlüssel | der Schlüssel aus Teil 2 |

4. Jeder Kamera ihren **Raum** geben.
5. Meldet Home Assistant unter „Reparaturen“ einen fehlenden Videostream: antippen und bestätigen. Das schaltet ihn ein.

## Teil 4: In Home Control zeigen
1. Home Control → **Kameras**. Neue Kameras stehen unter „In Home Assistant gefunden“. Antippen, fertig. Fehlt eine: **Mehr → Geräte → „Alle Geräte & Auswahl“** → Häkchen setzen.
2. Wer sie sehen darf: **Mehr → Personen → Rechte: Räume und Geräte**, Spalte **Kameras**. Die Gruppen Kinder und Gäste sehen von Haus aus keine Kamera.

## Wenn es hakt
| Problem | Lösung |
|---|---|
| Home Assistant findet das Gerät nicht | Als Host wurde die Kamera-Adresse eingetragen. Die Adresse des UniFi-Geräts nehmen. |
| Anmeldung wird abgelehnt | Das Cloud-Konto wurde benutzt. Das lokale Konto aus Teil 1 nehmen. |
| „Integrations“ fehlt in Protect | Nicht als Verwalter angemeldet, oder Protect ist zu alt. |
| Bild springt nur alle paar Sekunden | In Home Assistant unter „Reparaturen“ den Videostream einschalten. Home Control selbst zeigt auf der Kamera-Seite alle 2 Sekunden ein neues Bild. |

*Quelle: [Home Assistant, UniFi Protect](https://www.home-assistant.io/integrations/unifiprotect/), gelesen am 23.12.2026. Die Felder in Teil 3 sind aus dem echten Formular abgeschrieben. Mit einer echten Kamera noch nicht geprüft.*

---
© 2026 Niko.T ([@niko-apps](https://github.com/niko-apps)) · Home Control
