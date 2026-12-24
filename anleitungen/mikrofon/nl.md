# Microfoon in de browser

Browsers geven de microfoon alleen vrij op pagina's waarvan het adres met **https** begint. Dat geldt voor Firefox, Chrome, Edge en Safari. Thuis begint het adres meestal met http, en dan blijft de microfoon uit.

**Zonder instellen: dicteren met het toetsenbord.** Klik in het tekstvak en begin dan te praten.

- Windows: **Windows-toets + H**
- Mac: **microfoontoets (F5)**
- Telefoon en tablet: de microfoon op het toetsenbord

Voor een adres met https zijn er drie manieren. Eén daarvan is genoeg.

**Manier 1: Nabu Casa.** Het makkelijkst, maar het is een abonnement.

- Open in Home Assistant **Instellingen → Home Assistant Cloud** en meld je aan.
- Zet daar **Externe toegang** aan.
- Klaar. Home Control vindt het adres zelf.

**Manier 2: Tailscale.** Voor thuisgebruik gratis. Elk apparaat dat de pagina opent, heeft de Tailscale-app nodig.

- Installeer in Home Assistant de add-on **Tailscale** en meld je aan.
- Zet op de website van Tailscale onder **DNS** de opties **MagicDNS** en **HTTPS Certificates** aan. De naam van je apparaat staat daarna in een openbare lijst, gebruik dus geen persoonlijke naam.
- Zet in de instellingen van de add-on **share_homeassistant** aan.
- Voeg in Home Assistant onder **Instellingen → Systeem → Netwerk** de proxy **127.0.0.1** toe als vertrouwd en start opnieuw op.

**Manier 3: Proxymanager in je thuisnetwerk,** bijvoorbeeld Nginx Proxy Manager. Hiervoor heb je een eigen internetadres (domein) nodig dat thuis naar de proxymanager wijst.

- Maak een nieuwe **Proxy Host** aan: schema **http**, IP-adres van Home Control, poort **8000**.
- Zet **Websockets Support** aan.
- Haal onder **SSL** een certificaat van Let's Encrypt op. Met de **DNS Challenge** hoeft daarvoor niets vanaf internet bereikbaar te zijn.
- Stel de proxymanager alleen thuis open, niet op internet.

**Daarna bij manier 2 en 3:** open Home Control via het nieuwe adres. Kopieer het uit de browser en vul het in onder **Instellingen → Adressen** bij **Beveiligde pagina voor de microfoon**. Tik je daarna op een microfoon, dan biedt Home Control deze pagina vanzelf aan.

**Microfoon geblokkeerd?** Klik links naast het adres op het kleine pictogram, sta de microfoon toe en laad de pagina opnieuw.

---
[Deutsch · English · … 30](../HowTo_Mikrofon_im_Browser.md#sprachen) · © 2026 Niko.T ([@niko-apps](https://github.com/niko-apps)) · Home Control
