---
title: How-to – Neues Apple-Zertifikat in Xcode
tags: [home-control, anleitung, xcode, iphone, ipad]
stand: 2026-12-23
---

# Neues Zertifikat in Xcode anlegen

**Wozu?** Apple lässt nur Apps auf iPhone und iPad, die unterschrieben sind. Das **Zertifikat** ist diese Unterschrift.
Sein geheimer Teil liegt nur im Schlüsselbund des Macs. Wird der Schlüsselbund neu angelegt, ist er weg, und du brauchst ein neues Zertifikat.
Bei Apple angemeldet zu sein reicht nicht, das Zertifikat ist ein eigener Schritt. **Kosten:** keine zusätzlichen.

## Schritt für Schritt
1. **Xcode** öffnen.
2. Oben links in der Menüleiste: **Xcode → Einstellungen…** (Settings, ⌘ + Komma).
3. Den Reiter **Accounts** (Apple-Accounts) öffnen.
4. Steht dein Apple-Konto nicht da: unten links **+** → **Apple-Account** → anmelden.
5. Dein Konto anklicken, rechts dein Team auswählen (bei einem bezahlten Konto **nicht** „Personal Team“).
6. Unten rechts auf **Manage Certificates…** (Zertifikate verwalten).
7. Unten links auf **+** → **Apple Development**.
8. In der Liste steht jetzt ein neuer Eintrag mit deinem Mac und dem heutigen Datum → **Done** (Fertig).
9. Fragt der Mac nach dem Passwort für den **Schlüsselbund**: dein Mac-Passwort eingeben → **Immer erlauben**.

## Welches Passwort will der Mac?
Beim ersten Bauen einer App erscheint: „**codesign möchte auf den Schlüssel „Apple Development: DEIN NAME“ in deinem Schlüsselbund zugreifen**“. „codesign“ ist das Unterschreib-Programm von Apple.
- Gemeint ist das **Anmelde-Passwort deines Macs**, also das, mit dem du den Mac entsperrst.
- **Nicht** das Passwort vom Apple-Konto oder Developer-Account.
- Danach **Immer erlauben** wählen, sonst fragt der Mac jedes Mal. Das Fenster kann zwei- oder dreimal kommen.

## Prüfen, ob es geklappt hat
Im Terminal:

```bash
security find-identity -v -p codesigning
```

- **Gut:** `1 valid identities found` und eine Zeile mit „Apple Development: …“.
- **Fehlt noch:** `0 valid identities found`.

## Wenn es hakt
| Problem | Lösung |
|---|---|
| „You already have a current … certificate“ | Das alte Zertifikat in derselben Liste mit Rechtsklick → **Revoke** (widerrufen), dann Schritt 7 noch einmal. |
| Alter Eintrag ist grau, „Not in Keychain“ | Das ist das alte ohne geheimen Teil. Es stört nicht, darf aber widerrufen werden. |
| **+** ist grau oder fehlt | Im Konto fehlt die Zustimmung zu neuen Bedingungen. Auf https://developer.apple.com/account anmelden und dort bestätigen. |
| „No Accounts“ beim Bauen | Schritt 4: das Konto fehlt in Xcode. |

> ⚠️ Nur Einträge **Apple Development** widerrufen. **Apple Distribution** gehört zum App Store, den nicht anfassen.

## Danach
Bescheid geben. Das Bauen und Aufspielen auf iPhone und iPad übernimmt dann Claude.

---
© 2026 Niko.T ([@niko-apps](https://github.com/niko-apps)) · Home Control
