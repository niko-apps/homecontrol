# Mikrofon w przeglądarce

Przeglądarki udostępniają mikrofon tylko na stronach, których adres zaczyna się od **https**. Dotyczy to przeglądarek Firefox, Chrome, Edge i Safari. W domu adres zwykle zaczyna się od http i wtedy mikrofon pozostaje wyłączony.

**Bez konfiguracji: dyktuj przez klawiaturę.** Kliknij w pole tekstowe i mów.

- Windows: **klawisz Windows + H**
- Mac: **klawisz mikrofonu (F5)**
- Telefon i tablet: mikrofon na klawiaturze

Adres z https możesz uzyskać na trzy sposoby. Wystarczy jeden z nich.

**Sposób 1: Nabu Casa.** Najprostszy, ale to abonament.

- W Home Assistant otwórz **Ustawienia → Home Assistant Cloud** i zaloguj się.
- Włącz tam **dostęp zdalny**.
- Gotowe. Home Control sam znajdzie adres.

**Sposób 2: Tailscale.** Do użytku domowego za darmo. Każde urządzenie, które otwiera stronę, potrzebuje aplikacji Tailscale.

- W Home Assistant zainstaluj dodatek **Tailscale** i zaloguj się.
- Na stronie Tailscale w zakładce **DNS** włącz **MagicDNS** i **HTTPS Certificates**. Nazwa twojego urządzenia trafi wtedy na publiczną listę, więc nie używaj prywatnej nazwy.
- W ustawieniach dodatku włącz **share_homeassistant**.
- W Home Assistant w **Ustawienia → System → Sieć** dodaj proxy **127.0.0.1** jako zaufane i uruchom ponownie.

**Sposób 3: menedżer proxy w sieci domowej,** na przykład Nginx Proxy Manager. Potrzebujesz do tego własnego adresu internetowego (domeny), który w domu wskazuje na menedżer proxy.

- Utwórz nowy **Proxy Host**: schemat **http**, adres IP Home Control, port **8000**.
- Włącz **Websockets Support**.
- W zakładce **SSL** pobierz certyfikat od Let's Encrypt. Dzięki **DNS Challenge** nic nie musi być dostępne z internetu.
- Udostępniaj menedżer proxy tylko w domu, nie w internecie.

**Potem przy sposobie 2 i 3:** otwórz Home Control pod nowym adresem. Skopiuj go z przeglądarki i wpisz w **Ustawienia → Adresy** w polu **Bezpieczna strona dla mikrofonu**. Gdy potem dotkniesz mikrofonu, Home Control sam zaproponuje tę stronę.

**Mikrofon zablokowany?** Kliknij mały symbol po lewej stronie adresu, zezwól na mikrofon i odśwież stronę.

---
[Deutsch · English · … 30](../HowTo_Mikrofon_im_Browser.md#sprachen) · © 2026 Niko.T ([@niko-apps](https://github.com/niko-apps)) · Home Control
