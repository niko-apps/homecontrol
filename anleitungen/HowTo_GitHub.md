---
title: How-to – GitHub: hochladen und anmelden
tags: [home-control, anleitung, github]
stand: 2026-12-23
---

# GitHub: hochladen und anmelden

## Hochladen: dieser Befehl nach jeder neuen Version
Das Terminal öffnen (⌘ + Leertaste, „Terminal“ tippen, Enter), den Befehl hineinkopieren und **Enter** drücken:

```bash
git -C /Users/niko/Projekte/HomeControl/privat/github_vorschau/hochladen push -u origin main
```

Vorher muss die neue Version in diesem Ordner liegen. Das passiert mit `bereitlegen.sh`, dabei wird auch auf Schlüssel und private Daten geprüft.

| Am Ende steht | Bedeutung |
|---|---|
| `main -> main` | Geschafft, die neue Version ist auf GitHub. |
| `Everything up-to-date` | Es gibt nichts Neues. GitHub hat schon alles. |
| `Authentication failed` oder Frage nach einem Namen | Neu anmelden, siehe unten. |
| `rejected` | Auf GitHub liegt etwas anderes als hier. Nichts erzwingen, erst nachsehen lassen. |

**Die Seite zeigt noch alte Bilder?** Der Browser merkt sich Bilder. In Safari **⌥ + ⌘ + R**, in Chrome **⇧ + ⌘ + R** drücken. Manchmal dauert es ein paar Minuten.

---

# Im Terminal anmelden

**Wozu?** Damit der Mac Home Control später auf GitHub laden darf. **Kosten:** keine.
Du musst das nur einmal machen, und noch einmal, wenn die Anmeldung verloren geht.

> 💡 **Woher kommt der 8-stellige Code?** Er steht **im Terminal**, nicht im Browser, nicht in einer E-Mail und nicht auf dem Handy.
> Du liest ihn im Terminal ab und tippst ihn im Browser ein.

## Schritt für Schritt
1. Das Programm **Terminal** öffnen (⌘ + Leertaste, „Terminal“ tippen, Enter).
2. Diesen Befehl hineinkopieren und **Enter** drücken:

```bash
~/.local/bin/gh auth login
```

   Kommt „command not found: gh“? Dann fehlt der vordere Teil `~/.local/bin/`.

3. Es kommen vier Fragen. Mit den **Pfeiltasten** wählen, mit **Enter** bestätigen:

| Frage im Terminal | Auswahl |
|---|---|
| Where do you use GitHub? | **GitHub.com** |
| What is your preferred protocol for Git operations? | **HTTPS** |
| Authenticate Git with your GitHub credentials? | **Yes** |
| How would you like to authenticate GitHub CLI? | **Login with a web browser** |

4. **Jetzt erscheint der Code im Terminal:**

```text
! First copy your one-time code: ABCD-1234
Press Enter to open https://github.com/login/device in your browser...
```

   Deinen Code statt `ABCD-1234` mit der Maus markieren und mit **⌘ + C** kopieren.
5. Im Terminal **Enter** drücken. Der Browser öffnet sich.
   Öffnet er sich nicht: selbst **https://github.com/login/device** aufrufen.
6. Im Browser bei GitHub anmelden, falls nötig. Oben rechts prüfen, ob es das **richtige Konto** ist.
7. Den Code eintippen oder einfügen → **Continue** → **Authorize github**.
8. Der Browser sagt „Congratulations, you're all set!“. Im Terminal steht:

```text
✓ Authentication complete.
✓ Logged in as DEIN-NAME
```

## Prüfen, ob es geklappt hat
```bash
~/.local/bin/gh auth status
```
Dort muss „✓ Logged in to github.com account …“ mit deinem Namen stehen.

## Wenn es hakt
| Problem | Lösung |
|---|---|
| Code abgelaufen oder falsch | Er gilt etwa 15 Minuten. Im Terminal **Ctrl + C** drücken und bei Schritt 2 neu anfangen. Es gibt dann einen neuen Code. |
| Falsches Konto | `~/.local/bin/gh auth logout`, im Browser abmelden, dann neu anfangen. |
| „The token in keyring is invalid“ | Die alte Anmeldung ist ungültig. Einfach neu anmelden (Schritt 2). |

> 🔒 Den Code nur auf **github.com/login/device** eingeben und nur, wenn du die Anmeldung gerade selbst gestartet hast. Schickt dir jemand einen Code, nicht eingeben.

---

## Was darf auf GitHub und was nie?
| Darf hoch | Darf **nie** hoch |
|---|---|
| Das Programm, die Anleitungen, die leere Vorlage | API-Schlüssel (Gemini, Claude, ChatGPT, Spotify, Daikin …) |
| Adresse des Relays | Passwörter und Zugänge zu Home Assistant |
| | Alles, was in Home Control eingetragen ist: Personen, Räume, Geräte, Rechte, Gedächtnis |
| | Eigene Fotos, Grundriss, Adressen, Namen der Familie |

**So ist das abgesichert:**
1. Was du in Home Control einträgst, liegt nur im Datenordner auf deinem Home Assistant (`/data`). Dieser Ordner gehört nicht zum Programm.
2. `.gitignore` sperrt private Ordner und Dateien.
3. Vor jedem Speichern in Git sucht `tools/geheim_pruefen.py` nach Schlüsseln und privaten Angaben und bricht bei einem Fund ab.
4. Hochgeladen wird nur ein frisches, leeres Paket, das `tools/github_paket.py` baut und noch einmal prüft. Die alte Git-Geschichte bleibt auf dem Mac.

---
© 2026 Niko.T ([@niko-apps](https://github.com/niko-apps)) · Home Control
