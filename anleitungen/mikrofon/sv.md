# Mikrofonen i webbläsaren

Webbläsare tillåter bara mikrofonen på sidor vars adress börjar med **https**. Det gäller Firefox, Chrome, Edge och Safari. Hemma börjar adressen oftast med http, och då förblir mikrofonen avstängd.

**Utan inställningar: diktera med tangentbordet.** Klicka i textfältet och prata sedan.

- Windows: **Windows-tangenten + H**
- Mac: **mikrofontangenten (F5)**
- Mobil och surfplatta: mikrofonen på tangentbordet

Det finns tre sätt att få en adress med https. Det räcker med ett av dem.

**Sätt 1: Nabu Casa.** Enklast, men det är ett abonnemang.

- Öppna **Inställningar → Home Assistant Cloud** i Home Assistant och logga in.
- Slå på **fjärråtkomst** där.
- Klart. Home Control hittar adressen själv.

**Sätt 2: Tailscale.** Gratis för hemmabruk. Varje enhet som öppnar sidan behöver Tailscale-appen.

- Installera tillägget **Tailscale** i Home Assistant och logga in.
- Slå på **MagicDNS** och **HTTPS Certificates** under **DNS** på Tailscales webbsida. Namnet på din enhet hamnar sedan i en offentlig lista, så använd inte ett privat namn.
- Slå på **share_homeassistant** i tilläggets inställningar.
- Lägg i Home Assistant under **Inställningar → System → Nätverk** in proxyn **127.0.0.1** som betrodd och starta om.

**Sätt 3: proxyhanterare i hemnätverket,** till exempel Nginx Proxy Manager. Då behöver du en egen internetadress (domän) som hemma pekar på proxyhanteraren.

- Skapa en ny **Proxy Host**: schema **http**, Home Controls IP-adress, port **8000**.
- Slå på **Websockets Support**.
- Hämta ett certifikat från Let's Encrypt under **SSL**. Med **DNS Challenge** behöver inget vara åtkomligt från internet.
- Gör proxyhanteraren tillgänglig bara hemma, inte på internet.

**Sedan för sätt 2 och 3:** öppna Home Control via den nya adressen. Kopiera den från webbläsaren och skriv in den under **Inställningar → Adresser** i fältet **Säker sida för mikrofonen**. När du sedan trycker på en mikrofon föreslår Home Control den sidan själv.

**Är mikrofonen spärrad?** Klicka på den lilla symbolen till vänster om adressen, tillåt mikrofonen och ladda om sidan.

---
[Deutsch · English · … 30](../HowTo_Mikrofon_im_Browser.md#sprachen) · © 2026 Niko.T ([@niko-apps](https://github.com/niko-apps)) · Home Control
