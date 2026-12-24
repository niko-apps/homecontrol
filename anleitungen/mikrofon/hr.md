# Mikrofon u pregledniku

Preglednici dopuštaju mikrofon samo na stranicama čija adresa počinje s **https**. To vrijedi za Firefox, Chrome, Edge i Safari. Kod kuće adresa obično počinje s http, pa mikrofon ostaje isključen.

**Bez postavljanja: diktiraj preko tipkovnice.** Klikni u polje za tekst i zatim govori.

- Windows: **tipka Windows + H**
- Mac: **tipka mikrofona (F5)**
- Mobitel i tablet: mikrofon na tipkovnici

Do adrese s https možeš doći na tri načina. Dovoljan je jedan.

**Način 1: Nabu Casa.** Najjednostavnije, ali je pretplata.

- U Home Assistantu otvori **Postavke → Home Assistant Cloud** i prijavi se.
- Tamo uključi **daljinski pristup**.
- Gotovo. Home Control sam pronalazi adresu.

**Način 2: Tailscale.** Za kućnu upotrebu besplatno. Svaki uređaj koji otvara stranicu treba aplikaciju Tailscale.

- U Home Assistantu instaliraj dodatak **Tailscale** i prijavi se.
- Na stranici Tailscalea pod **DNS** uključi **MagicDNS** i **HTTPS Certificates**. Ime tvog uređaja nakon toga stoji na javnom popisu, zato nemoj uzeti privatno ime.
- U postavkama dodatka uključi **share_homeassistant**.
- U Home Assistantu pod **Postavke → Sustav → Mreža** unesi proxy **127.0.0.1** kao pouzdan i ponovno pokreni.

**Način 3: proxy manager u kućnoj mreži,** na primjer Nginx Proxy Manager. Za to trebaš vlastitu internetsku adresu (domenu) koja kod kuće pokazuje na proxy manager.

- Napravi novi **Proxy Host**: shema **http**, IP adresa Home Controla, port **8000**.
- Uključi **Websockets Support**.
- Pod **SSL** nabavi certifikat od Let's Encrypt. Uz **DNS Challenge** za to ništa ne mora biti dostupno s interneta.
- Pristup proxy manageru dopusti samo kod kuće, ne na internetu.

**Zatim kod načina 2 i 3:** otvori Home Control preko nove adrese. Kopiraj je iz preglednika i upiši pod **Postavke → Adrese** u polje **Sigurna stranica za mikrofon**. Kad zatim dodirneš mikrofon, Home Control sam ponudi tu stranicu.

**Mikrofon blokiran?** Klikni mali simbol lijevo od adrese, dopusti mikrofon i ponovno učitaj stranicu.

---
[Deutsch · English · … 30](../HowTo_Mikrofon_im_Browser.md#sprachen) · © 2026 Niko.T ([@niko-apps](https://github.com/niko-apps)) · Home Control
