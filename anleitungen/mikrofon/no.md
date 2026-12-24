# Mikrofon i nettleseren

Nettlesere gir bare tilgang til mikrofonen på sider der adressen begynner med **https**. Det gjelder Firefox, Chrome, Edge og Safari. Hjemme begynner adressen som regel med http, og da forblir mikrofonen av.

**Uten oppsett: dikter med tastaturet.** Klikk i tekstfeltet og snakk.

- Windows: **Windows-tasten + H**
- Mac: **mikrofontasten (F5)**
- Mobil og nettbrett: mikrofonen på tastaturet

Det finnes tre måter å få en adresse med https på. Én av dem er nok.

**Måte 1: Nabu Casa.** Enklest, men det er et abonnement.

- Åpne **Innstillinger → Home Assistant Cloud** i Home Assistant og logg inn.
- Slå på **Fjerntilgang** der.
- Ferdig. Home Control finner adressen selv.

**Måte 2: Tailscale.** Gratis til bruk hjemme. Alle enheter som åpner siden, trenger Tailscale-appen.

- Installer tillegget **Tailscale** i Home Assistant og logg inn.
- Slå på **MagicDNS** og **HTTPS Certificates** under **DNS** på nettsiden til Tailscale. Navnet på enheten din står deretter i en offentlig liste, så ikke bruk et privat navn.
- Slå på **share_homeassistant** i innstillingene til tillegget.
- Legg inn proxyen **127.0.0.1** som klarert under **Innstillinger → System → Nettverk** i Home Assistant, og start på nytt.

**Måte 3: Proxy-manager i hjemmenettet,** for eksempel Nginx Proxy Manager. Til dette trenger du en egen internettadresse (domene) som hjemme peker til proxy-manageren.

- Opprett en ny **Proxy Host**: skjema **http**, IP-adressen til Home Control, port **8000**.
- Slå på **Websockets Support**.
- Hent et sertifikat fra Let's Encrypt under **SSL**. Med **DNS Challenge** trenger ingenting å være tilgjengelig fra internett.
- Gjør proxy-manageren bare tilgjengelig hjemme, ikke på internett.

**Deretter for måte 2 og 3:** Åpne Home Control via den nye adressen. Kopier den fra nettleseren og legg den inn under **Innstillinger → Adresser** ved **Sikker side for mikrofonen**. Når du så trykker på en mikrofon, tilbyr Home Control denne siden av seg selv.

**Er mikrofonen blokkert?** Klikk på det lille ikonet til venstre for adressen, tillat mikrofonen og last inn siden på nytt.

---
[Deutsch · English · … 30](../HowTo_Mikrofon_im_Browser.md#sprachen) · © 2026 Niko.T ([@niko-apps](https://github.com/niko-apps)) · Home Control
