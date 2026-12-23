---
title: How-to – Cloudflare und das Anruf-Relay
tags: [home-control, anleitung, cloudflare]
stand: 2026-12-23
---

# Cloudflare: Was macht das Relay, was kostet es, wo sehe ich den Verbrauch?

**Kosten:** 0 Euro im Gratis-Tarif · **Was du brauchst:** die Anmeldung bei Cloudflare

## Wozu überhaupt Cloudflare?
Damit ein Handy klingelt, muss Apple (bei Android Google) dem Handy eine kurze Nachricht schicken.
Das darf nur, wer den geheimen Schlüssel der App besitzt. Diesen Schlüssel kennt nur ein kleines Programm bei Cloudflare: das **Relay** (auf Deutsch etwa „Weiterleiter“).

So läuft ein Anruf:

1. Home Assistant sagt dem Relay: „Ruf Handy X an.“
2. Das Relay gibt das an Apple weiter.
3. Das Handy klingelt.
4. Das Gespräch läuft danach **direkt** zwischen Handy und Home Assistant, nicht über Cloudflare.

Gespeichert wird pro Handy nur eine zufällige Nummer, die Push-Adresse von Apple oder Google und ein Prüfwert. Was gesprochen wird, sieht das Relay nie.

---

## Was ist gratis und wo sind die Grenzen?

| | Gratis-Tarif | Bezahl-Tarif |
|---|---|---|
| Preis | **0** | ab **5 US-Dollar im Monat** |
| Anfragen | **100.000 am Tag** | 10 Millionen im Monat enthalten, danach 0,30 Dollar je weitere Million |
| In den Speicher schreiben | **1.000 am Tag** | 1 Million im Monat enthalten |
| Aus dem Speicher lesen | 100.000 am Tag | 10 Millionen im Monat enthalten |

- **Die Grenze gilt pro Tag**, nicht pro Monat. Der Zähler springt um 0 Uhr Weltzeit auf null. Bei uns ist das 1 Uhr nachts im Winter und 2 Uhr im Sommer.
- **Ein Anruf = eine Anfrage.** Dazu kommt eine Anfrage, wenn sich ein Handy neu anmeldet.
- **Zuerst knapp wird das Schreiben:** Jede Handy-Anmeldung schreibt einmal, im ungünstigsten Fall auch jeder Anruf. Das reicht für rund 1.000 Anrufe am Tag, für alle Nutzer zusammen. Eine Familie braucht davon nur einen winzigen Teil.

### Bekomme ich plötzlich eine Rechnung?
**Im Gratis-Tarif nicht.** Ist die Grenze erreicht, lehnt Cloudflare weitere Anfragen bis zum nächsten Tag ab (Fehler 1027). Dann klingelt nichts mehr, aber es kostet auch nichts.
Geld kostet es erst, wenn du selbst auf den Bezahl-Tarif umstellst.

---

## Verbrauch ansehen

### Anfragen
1. **https://dash.cloudflare.com** öffnen und anmelden.
2. Links **Workers & Pages** antippen.
3. Das Relay auswählen (bei uns heißt es `homecontrol-relay`).
4. Oben **Metrics** antippen. Die Zahl unter **Invocations** sind die Anfragen.
5. Den Zeitraum kannst du wählen, höchstens die letzten 32 Tage.

### Speicher (Schreiben und Lesen)
1. Links **Workers KV** öffnen.
2. Den Speicher des Relays auswählen.
3. Oben **Metrics** antippen. Angezeigt werden die letzten 24 Stunden, zurück geht es bis zu 31 Tage.

### Welcher Tarif ist aktiv?
Unter **Workers & Pages** nach dem Wort **Plan** suchen. „Free“ heißt gratis. Solange du nie eine Zahlungsart für Workers eingetragen und nichts umgestellt hast, bist du im Gratis-Tarif.

---

## Wenn andere das Relay mitbenutzen
Andere Nutzer von Home Control dürfen **nur** das Relay mitbenutzen. An deine Schlüssel, Geräte und Daten kommen sie nicht heran.
Das Relay hat schon eingebaute Bremsen:

- höchstens **30 Anrufe pro Stunde** und **100 am Tag** je Handy
- neue Anmeldungen lassen sich **sperren**
- ein einzelnes Handy lässt sich **sperren**
- das ganze Relay lässt sich **anhalten**

**Faustregel:** Bei 10 Anrufen am Tag je Handy reicht der Gratis-Tarif für etwa 100 Handys, auch im ungünstigsten Fall.

---

## Was tun, wenn …

| Problem | Lösung |
|---|---|
| Kein Handy klingelt mehr | Verbrauch ansehen (oben). Grenze erreicht? Dann geht es nach 0 Uhr Weltzeit wieder. |
| Nur ein Handy klingelt nicht | App auf diesem Handy öffnen. Sie meldet sich dann neu an. |
| Läuft das Relay überhaupt? | Im Browser die Adresse des Relays mit `/health` am Ende öffnen. Steht dort `"ok":true`, läuft es. |
| Viele fremde Anfragen | Neue Anmeldungen sperren, danach die Zahlen ein paar Tage beobachten. |

---

## Regeln für die Schlüssel
- Den Apple-Schlüssel und den Google-Zugang trägst du **selbst** ein, im Terminal mit `wrangler secret put NAME`. Danach kann ihn niemand mehr auslesen, auch du nicht.
- Schlüssel gehören **nie** in eine Nachricht, eine Notiz oder auf GitHub.
- Die Datei `wrangler.toml` bleibt auf deinem Rechner.

---

## Quellen (Stand 23.12.2026)
[Preise](https://developers.cloudflare.com/workers/platform/pricing/) · [Grenzen](https://developers.cloudflare.com/workers/platform/limits/) · [Speicher-Preise](https://developers.cloudflare.com/kv/platform/pricing/) · [Verbrauch ansehen](https://developers.cloudflare.com/workers/observability/metrics-and-analytics/) · [Speicher-Verbrauch](https://developers.cloudflare.com/kv/observability/metrics-analytics/)

---
© 2026 Niko.T ([@niko-apps](https://github.com/niko-apps)) · Home Control
