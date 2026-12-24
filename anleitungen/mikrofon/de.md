# Mikrofon im Browser

Browser geben das Mikrofon nur auf Seiten frei, deren Adresse mit **https** beginnt. Das gilt für Firefox, Chrome, Edge und Safari. Zu Hause beginnt die Adresse meistens mit http, dann bleibt das Mikrofon aus.

**Ohne Einrichten: mit der Tastatur diktieren.** Klicke in das Textfeld und sprich dann.

- Windows: **Windows-Taste + H**
- Mac: **Mikrofon-Taste (F5)**
- Handy und Tablet: das Mikrofon auf der Tastatur

Für eine Adresse mit https gibt es drei Wege. Einer davon reicht.

**Weg 1: Nabu Casa.** Am einfachsten, ist aber ein Abo.

- In Home Assistant **Einstellungen → Home Assistant Cloud** öffnen und anmelden.
- Dort den **Fernzugriff** einschalten.
- Fertig. Home Control findet die Adresse selbst.

**Weg 2: Tailscale.** Für zu Hause kostenlos. Jedes Gerät, das die Seite öffnet, braucht die Tailscale-App.

- In Home Assistant das Add-on **Tailscale** installieren und anmelden.
- Auf der Tailscale-Seite unter **DNS** die Punkte **MagicDNS** und **HTTPS Certificates** einschalten. Der Name deines Geräts steht danach in einer öffentlichen Liste, nimm also keinen privaten Namen.
- In den Einstellungen des Add-ons **share_homeassistant** einschalten.
- In Home Assistant unter **Einstellungen → System → Netzwerk** den Proxy **127.0.0.1** als vertrauenswürdig eintragen und neu starten.

**Weg 3: Proxy-Manager im Heimnetz,** zum Beispiel Nginx Proxy Manager. Du brauchst dafür eine eigene Internet-Adresse (Domain), die zu Hause auf den Proxy-Manager zeigt.

- Einen neuen **Proxy Host** anlegen: Schema **http**, IP-Adresse von Home Control, Port **8000**.
- **Websockets Support** einschalten.
- Unter **SSL** ein Zertifikat von Let's Encrypt holen. Mit der **DNS Challenge** muss dafür nichts aus dem Internet erreichbar sein.
- Gib den Proxy-Manager nur zu Hause frei, nicht im Internet.

**Danach bei Weg 2 und 3:** Öffne Home Control über die neue Adresse. Kopiere sie aus dem Browser und trage sie unter **Einstellungen → Adressen** bei **Sichere Seite für das Mikrofon** ein. Tippst du dann auf ein Mikrofon, bietet Home Control diese Seite von selbst an.

**Mikrofon gesperrt?** Klicke links neben der Adresse auf das kleine Symbol, erlaube das Mikrofon und lade die Seite neu.

---
[Deutsch · English · … 30](../HowTo_Mikrofon_im_Browser.md#sprachen) · © 2026 Niko.T ([@niko-apps](https://github.com/niko-apps)) · Home Control
