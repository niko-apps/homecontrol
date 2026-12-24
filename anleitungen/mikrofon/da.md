# Mikrofon i browseren

Browsere giver kun adgang til mikrofonen på sider, hvis adresse begynder med **https**. Det gælder Firefox, Chrome, Edge og Safari. Derhjemme begynder adressen for det meste med http, og så forbliver mikrofonen slukket.

**Uden opsætning: diktér med tastaturet.** Klik i tekstfeltet, og tal så.

- Windows: **Windows-tasten + H**
- Mac: **mikrofontasten (F5)**
- Mobil og tablet: mikrofonen på tastaturet

Der er tre veje til en adresse med https. Én af dem er nok.

**Vej 1: Nabu Casa.** Det nemmeste, men det er et abonnement.

- Åbn **Indstillinger → Home Assistant Cloud** i Home Assistant, og log ind.
- Slå **fjernadgang** til der.
- Færdig. Home Control finder selv adressen.

**Vej 2: Tailscale.** Gratis til hjemmebrug. Hver enhed, der åbner siden, skal have Tailscale-appen.

- Installér add-on'en **Tailscale** i Home Assistant, og log ind.
- Slå **MagicDNS** og **HTTPS Certificates** til under **DNS** på Tailscales hjemmeside. Navnet på din enhed står derefter på en offentlig liste, så brug ikke et privat navn.
- Slå **share_homeassistant** til i add-on'ens indstillinger.
- Tilføj proxyen **127.0.0.1** som betroet under **Indstillinger → System → Netværk** i Home Assistant, og genstart.

**Vej 3: proxy-manager på hjemmenetværket,** for eksempel Nginx Proxy Manager. Til det skal du have din egen internetadresse (domæne), som derhjemme peger på proxy-manageren.

- Opret en ny **Proxy Host**: skema **http**, IP-adressen på Home Control, port **8000**.
- Slå **Websockets Support** til.
- Hent et certifikat fra Let's Encrypt under **SSL**. Med **DNS Challenge** behøver intet at kunne nås fra internettet.
- Gør kun proxy-manageren tilgængelig derhjemme, ikke på internettet.

**Derefter ved vej 2 og 3:** Åbn Home Control via den nye adresse. Kopiér den fra browseren, og indsæt den under **Indstillinger → Adresser** ved **Sikker side til mikrofonen**. Når du så trykker på en mikrofon, tilbyder Home Control selv denne side.

**Mikrofonen blokeret?** Klik på det lille ikon til venstre for adressen, tillad mikrofonen, og genindlæs siden.

---
[Deutsch · English · … 30](../HowTo_Mikrofon_im_Browser.md#sprachen) · © 2026 Niko.T ([@niko-apps](https://github.com/niko-apps)) · Home Control
