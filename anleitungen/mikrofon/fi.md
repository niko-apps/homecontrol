# Mikrofoni selaimessa

Selaimet sallivat mikrofonin vain sivuilla, joiden osoite alkaa **https**. Tämä koskee Firefoxia, Chromea, Edgeä ja Safaria. Kotona osoite alkaa yleensä http, jolloin mikrofoni pysyy pois päältä.

**Ilman asetuksia: sanele näppäimistöllä.** Napsauta tekstikenttää ja puhu sitten.

- Windows: **Windows-näppäin + H**
- Mac: **mikrofoninäppäin (F5)**
- Puhelin ja tabletti: näppäimistön mikrofoni

https-osoitteen saa kolmella tavalla. Yksi niistä riittää.

**Tapa 1: Nabu Casa.** Helpoin, mutta se on maksullinen tilaus.

- Avaa Home Assistantissa **Asetukset → Home Assistant Cloud** ja kirjaudu sisään.
- Ota siellä **etäkäyttö** käyttöön.
- Valmista. Home Control löytää osoitteen itse.

**Tapa 2: Tailscale.** Kotikäyttöön ilmainen. Jokainen laite, joka avaa sivun, tarvitsee Tailscale-sovelluksen.

- Asenna Home Assistantiin **Tailscale**-lisäosa ja kirjaudu sisään.
- Ota Tailscalen sivulla kohdassa **DNS** käyttöön **MagicDNS** ja **HTTPS Certificates**. Laitteesi nimi näkyy sen jälkeen julkisessa luettelossa, joten älä käytä yksityistä nimeä.
- Ota lisäosan asetuksissa käyttöön **share_homeassistant**.
- Lisää Home Assistantissa kohdassa **Asetukset → Järjestelmä → Verkko** välityspalvelin **127.0.0.1** luotetuksi ja käynnistä uudelleen.

**Tapa 3: välityspalvelimen hallinta kotiverkossa,** esimerkiksi Nginx Proxy Manager. Tarvitset siihen oman internetosoitteen (verkkotunnuksen), joka osoittaa kotona välityspalvelimen hallintaan.

- Luo uusi **Proxy Host**: skeema **http**, Home Controlin IP-osoite, portti **8000**.
- Ota **Websockets Support** käyttöön.
- Hae kohdassa **SSL** Let's Encrypt -varmenne. **DNS Challenge** -menetelmällä mitään ei tarvitse avata internetiin.
- Salli välityspalvelimen hallinta vain kotona, ei internetistä.

**Sen jälkeen tavoissa 2 ja 3:** avaa Home Control uudella osoitteella. Kopioi se selaimesta ja liitä se kohdassa **Asetukset → Osoitteet** kenttään **Suojattu sivu mikrofonille**. Kun sitten napautat mikrofonia, Home Control tarjoaa tätä sivua itse.

**Mikrofoni estetty?** Napsauta osoitteen vasemmalla puolella olevaa pientä kuvaketta, salli mikrofoni ja lataa sivu uudelleen.

---
[Deutsch · English · … 30](../HowTo_Mikrofon_im_Browser.md#sprachen) · © 2026 Niko.T ([@niko-apps](https://github.com/niko-apps)) · Home Control
