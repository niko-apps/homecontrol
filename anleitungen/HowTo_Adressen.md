---
title: How-to – Adressen (zu Hause und unterwegs)
tags: [home-control, anleitung, adresse, tailscale]
stand: 2026-12-23
---

# Adressen: zu Hause und unterwegs

**Mehr → Einstellungen → Adressen** (die erste Karte). Beide Adressen stehen nur hier, einmal für alle Geräte.

| Feld | Was hinein kommt | Beispiel |
|---|---|---|
| **Lokale IP-Adresse (zu Hause)** | Adresse im Heimnetz. Leer lassen, dann findet Home Control sie selbst. | `http://192.168.1.5:8000` |
| **Remote-IP-Adresse (unterwegs)** | Adresse von Tailscale oder einem anderen VPN. | `http://100.64.0.10:8000` |

- `http://` und `:8000` ergänzt Home Control von selbst. Die reine IP-Adresse reicht.
- **Adressen prüfen** zeigt, ob dort wirklich Home Control antwortet, ein anderes Gerät oder niemand.
- Die iPhone-App übernimmt die Remote-Adresse beim nächsten Öffnen.

## Muss ich in Home Assistant auch etwas eintragen?
Nein. Läuft Home Control in Home Assistant, haben beide dieselbe IP-Adresse. Nur der Port ist anders: Home Control hat **8000**.

## Wo finde ich die Tailscale-Adresse?
In der Tailscale-App in der Geräteliste, beim Gerät mit Home Assistant. Sie beginnt mit `100.`

## „Das Zertifikat ist abgelaufen“
Über `http://` braucht Home Control kein Zertifikat. Kommt diese Meldung, gehört die Adresse meistens zu einem anderen Gerät, zum Beispiel zu einem Netzwerkspeicher. Vergleiche sie mit der Adresse von Home Assistant in der Tailscale-App.

---
© 2026 Niko.T ([@niko-apps](https://github.com/niko-apps)) · Home Control
