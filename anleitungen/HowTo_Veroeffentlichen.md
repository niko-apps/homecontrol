---
title: How-to – Home Control veröffentlichen (GitHub, Home Assistant, App Store)
tags: [home-control, anleitung, github, home-assistant, app-store]
stand: 2026-12-24
---

# Home Control veröffentlichen

Reihenfolge: **1. GitHub → 2. Home Assistant → 3. TestFlight → 4. App Store.** Der Marketplace ist ein eigener, späterer Weg.

## Teil 1: Auf GitHub laden
1. Das leere Paket wird mit `python3 tools/github_paket.py` gebaut und geprüft. Es enthält keine Schlüssel und keine privaten Daten.
2. Anmelden, falls nötig: [GitHub: hochladen und anmelden](HowTo_GitHub.md).
3. Den Ordner mit dem fertigen Paket hochladen. Der Befehl steht ganz oben in [GitHub: hochladen und anmelden](HowTo_GitHub.md).

**Danach einmal auf der Projektseite einstellen:**

| Was | Wo auf GitHub |
|---|---|
| Kurzbeschreibung und Schlagworte | Projektseite → rechts bei **About** auf das Zahnrad |
| Vorschaubild für geteilte Links | **Settings → General → Social preview → Edit** und `bilder/en/titel.jpg` wählen |
| Fehlermeldungen erlauben | **Settings → General → Features → Issues** (Haken an) |

Die Startseite des Projekts ist englisch (`README.md`), oben führt ein Link zur deutschen Fassung (`README.de.md`). Die Bilder liegen in `bilder/en` und `bilder/de`. Alle zeigen einen erfundenen Haushalt.

## Teil 2: So kommt Home Control in den Store von Home Assistant
Home Control ist ein **Add-on**. Home Assistant nennt das heute **App**. Dafür gibt es keine Prüfung und keine Aufnahme in eine Liste. Jeder fügt die Adresse selbst hinzu:

1. Auf der Projektseite den blauen Knopf **„Add repository to my Home Assistant“** drücken. Oder von Hand: **Einstellungen → Apps → App installieren → ⋮ → Repositories** und die GitHub-Adresse eintragen.
2. Danach steht **Home Control by Niko.T** im Store, mit Symbol, Logo, Beschreibung, Bildern und Änderungsliste.

| Datei in `homecontrol/` | Zeigt Home Assistant |
|---|---|
| `icon.png` | im Store und in der Liste der Apps |
| `logo.png` | auf der Seite der App |
| `README.md` | auf der Seite der App, vor dem Installieren |
| `DOCS.md` | im Reiter „Dokumentation“ |
| `CHANGELOG.md` | beim Update |

**Bekannt machen:** im Forum von Home Assistant im Bereich **„Share your Projects“** vorstellen.

## Und der Marketplace?
Der **Marketplace** (früher HACS, seit Home Assistant 2026.11 fest eingebaut) nimmt **keine Add-ons** auf. Dort gibt es nur Integrationen, Karten fürs Dashboard, Designs und Vorlagen.

Trotzdem hinein geht es nur mit einem **zweiten, kleinen Projekt**, zum Beispiel einer Integration „Home Control“, die Home Control mit Home Assistant verbindet. Sie braucht:
- ein eigenes, öffentliches GitHub-Projekt mit Beschreibung, Schlagworten und einem Release,
- ein Symbol, eine Lizenz und eine Anleitung,
- zwei automatische Prüfungen, die ohne Fehler durchlaufen (HACS und hassfest),
- einen Antrag, den nur der Besitzer des Projekts stellen darf. Die Prüfung dauert laut den Betreibern **Monate**.

## Teil 3: TestFlight (Probelauf der iPhone-App)
1. Entwickler-Konto bei Apple muss aktiv sein (kostet 99 US-Dollar im Jahr).
2. Die App in **App Store Connect** anlegen. Dafür braucht sie einen Namen, der dort noch frei ist.
3. App aus Xcode hochladen (**Product → Archive → Distribute App**).
4. Familie einladen. Bis zu 100 Personen mit Zugang zum Konto dürfen ohne Prüfung testen. Für andere prüft Apple die erste Version kurz. Jede Testversion gilt 90 Tage.

## Teil 4: App Store
Vor dem Einreichen müssen fertig sein:
- Name, Beschreibung, Bilder und Angaben zum Datenschutz,
- eine **Datenschutz-Seite im Internet** und eine Seite für Hilfe. Beide gibt es seit 24.12.2026, siehe [Datenschutz, Hilfe und Impressum](HowTo_Oeffentliche_Seiten.md),
- ein **Zugang oder Vorführmodus für die Prüfer**, denn sie haben dein Zuhause nicht,
- in der EU die Angabe, ob du als Händler giltst.

**Wie lange dauert die Prüfung?** Apple nennt als Ziel: die Hälfte innerhalb von 24 Stunden, 90 Prozent innerhalb von 48 Stunden. Bei einem neuen Konto und rund um Weihnachten kann es länger dauern. Lehnt Apple etwas ab, steht der Grund dabei. Du besserst nach und reichst neu ein.

**Worauf Apple besonders achtet:** Die App muss mehr sein als eine Internetseite in einem Rahmen. Anrufe, Face ID an der Tür, Teilen und Drucken gehören deshalb in die Beschreibung.

---
© 2026 Niko.T ([@niko-apps](https://github.com/niko-apps)) · Home Control
