---
title: How-to – Datenschutz, Hilfe und Impressum veröffentlichen
tags: [home-control, anleitung, github, datenschutz, impressum, app-store]
stand: 2026-12-24
---

# Datenschutz, Hilfe und Impressum

Eine App im App Store braucht eine Datenschutz-Seite und eine Hilfe-Seite im Internet. Home Control baut diese Seiten und das Impressum selbst, auf Deutsch und Englisch. Du trägst deine Angaben einmal ein und drückst einen Knopf.

**Wo:** Home Control → **Mehr → Öffentliche Seiten** (nur für Admins)

| Seite | Adresse |
|---|---|
| Datenschutz | https://niko-apps.github.io/homecontrol/privacy.html |
| Hilfe | https://niko-apps.github.io/homecontrol/support.html |
| Impressum | https://niko-apps.github.io/homecontrol/impressum.html |

## Schritt 1: Schlüssel bei GitHub holen (einmal im Jahr)
1. Auf der Seite **Öffentliche Seiten** in der Karte **GitHub-Schlüssel** auf **GitHub öffnen** tippen und anmelden. Name, Laufzeit und Rechte sind schon ausgefüllt.
2. Bei **Repository access** den Punkt **Only select repositories** wählen und das Projekt `homecontrol` anklicken.
3. Ganz unten auf **Generate token** tippen.
4. Den Schlüssel kopieren (er beginnt mit `github_pat_`) und in Home Control bei **Schlüssel** einfügen. Home Control prüft ihn sofort.

GitHub zeigt den Schlüssel nur ein einziges Mal. Ist er weg, machst du einfach einen neuen.
Der Schlüssel bleibt auf deinem Server. Er darf nur in dieses eine Projekt schreiben. Gib ihn trotzdem niemandem, denn damit ließe sich auch das Projekt selbst ändern.

## Schritt 2: Angaben eintragen
In der Karte **Deine Angaben** ausfüllen, was auf den Seiten stehen soll. Alles ist freiwillig. Leere Felder erscheinen nicht. Gespeichert wird sofort, veröffentlicht noch nichts.

## Schritt 3: Ansehen und veröffentlichen
1. **Vorschau** zeigt die drei Seiten.
2. **Jetzt veröffentlichen** lädt sie hoch. Nach ein bis zwei Minuten steht bei jeder Seite „Im Internet, neuester Stand“.

**Achtung:** Danach kann jeder deine Angaben lesen. Suchmaschinen können sie speichern, auch wenn du sie später wieder entfernst.

## Etwas ändern
Neu eintragen und noch einmal **Jetzt veröffentlichen** drücken. Der alte Stand verschwindet aus dem sichtbaren Verlauf auf GitHub.

## Brauche ich ein Impressum mit Anschrift?
Das ist bei einer kostenlosen Hobby-App nicht eindeutig. Entscheidend ist, ob das Angebot „geschäftsmäßig“ ist, und das kann es auch ohne Gewinn sein. Ganz sicher ist nur eine Auskunft von jemandem, der sich mit Recht auskennt. Mehr dazu:
- [IHK München: Impressum](https://www.ihk-muenchen.de/ratgeber/recht/internetrecht/impressum/)
- [eRecht24: Impressum für Apps](https://www.e-recht24.de/impressum/10176-app-impressum.html)

**Apple fragt zusätzlich**, ob du in der EU als Händler giltst. Bei einem Händler zeigt Apple die Kontaktdaten im App Store an: [Angaben zum Händlerstatus](https://developer.apple.com/help/app-store-connect/manage-compliance-information/manage-european-union-digital-services-act-compliance-information).

## Wenn etwas nicht klappt
| Meldung | Lösung |
|---|---|
| „GitHub nimmt den Schlüssel nicht an“ | Er ist falsch kopiert oder abgelaufen. Neuen Schlüssel machen. |
| „GitHub findet das Projekt nicht“ | Bei Schritt 1 wurde das Projekt nicht angeklickt. |
| „Der Schlüssel darf nicht hochladen“ | Bei **Contents** muss **Read and write** stehen. |
| Seite zeigt noch das Alte | Zwei Minuten warten, dann im Browser neu laden. |

## Für andere, die Home Control selbst anbieten
Die Seite ist normalerweise ausgeblendet. Sie erscheint, wenn in den Einstellungen des Servers `seitenRepo` gesetzt ist, zum Beispiel `name/projekt`. Beim ersten Mal muss man auf GitHub unter **Settings → Pages** als Quelle den Zweig `gh-pages` wählen.

---
© 2026 Niko.T ([@niko-apps](https://github.com/niko-apps)) · Home Control
