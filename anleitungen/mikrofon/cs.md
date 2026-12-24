# Mikrofon v prohlížeči

Prohlížeče povolí mikrofon jen na stránkách, jejichž adresa začíná na **https**. To platí pro Firefox, Chrome, Edge i Safari. Doma adresa většinou začíná na http, a tak mikrofon zůstane vypnutý.

**Bez nastavování: diktuj klávesnicí.** Klikni do textového pole a potom mluv.

- Windows: **klávesa Windows + H**
- Mac: **klávesa mikrofonu (F5)**
- Telefon a tablet: mikrofon na klávesnici

K adrese s https vedou tři cesty. Stačí jedna z nich.

**Cesta 1: Nabu Casa.** Nejjednodušší, ale je to předplatné.

- V Home Assistantu otevři **Nastavení → Home Assistant Cloud** a přihlas se.
- Tam zapni **vzdálený přístup**.
- Hotovo. Home Control si adresu najde sám.

**Cesta 2: Tailscale.** Pro domácí použití zdarma. Každé zařízení, které stránku otevírá, potřebuje aplikaci Tailscale.

- V Home Assistantu nainstaluj doplněk **Tailscale** a přihlas se.
- Na webu Tailscale v části **DNS** zapni **MagicDNS** a **HTTPS Certificates**. Název tvého zařízení se pak objeví ve veřejném seznamu, takže nepoužívej soukromé jméno.
- V nastavení doplňku zapni **share_homeassistant**.
- V Home Assistantu v **Nastavení → Systém → Síť** zadej proxy **127.0.0.1** jako důvěryhodnou a restartuj.

**Cesta 3: proxy manager v domácí síti,** například Nginx Proxy Manager. Potřebuješ k tomu vlastní internetovou adresu (doménu), která doma ukazuje na proxy manager.

- Vytvoř nový **Proxy Host**: schéma **http**, IP adresa Home Control, port **8000**.
- Zapni **Websockets Support**.
- V části **SSL** si vyžádej certifikát od Let's Encrypt. S **DNS Challenge** k tomu nemusí být nic dostupné z internetu.
- Zpřístupni proxy manager jen doma, ne na internetu.

**Potom u cesty 2 a 3:** Otevři Home Control přes novou adresu. Zkopíruj ji z prohlížeče a zadej v **Nastavení → Adresy** do pole **Zabezpečená stránka pro mikrofon**. Když pak klepneš na mikrofon, Home Control ti tuhle stránku sám nabídne.

**Mikrofon zablokovaný?** Klikni na malou ikonu vlevo vedle adresy, povol mikrofon a načti stránku znovu.

---
[Deutsch · English · … 30](../HowTo_Mikrofon_im_Browser.md#sprachen) · © 2026 Niko.T ([@niko-apps](https://github.com/niko-apps)) · Home Control
