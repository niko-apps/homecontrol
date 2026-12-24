# Tarayıcıda mikrofon

Tarayıcılar mikrofona yalnızca adresi **https** ile başlayan sayfalarda izin verir. Bu Firefox, Chrome, Edge ve Safari için geçerlidir. Evde adres çoğunlukla http ile başlar, o zaman mikrofon kapalı kalır.

**Kurulum yapmadan: klavyeyle sesle yazdır.** Metin alanına tıkla ve konuş.

- Windows: **Windows tuşu + H**
- Mac: **Mikrofon tuşu (F5)**
- Telefon ve tablet: klavyedeki mikrofon

https ile başlayan bir adres için üç yol var. Biri yeterli.

**1. yol: Nabu Casa.** En kolayı, ama ücretli abonelik.

- Home Assistant'ta **Ayarlar → Home Assistant Cloud** bölümünü aç ve oturum aç.
- Orada **Uzaktan erişim**'i aç.
- Bu kadar. Home Control adresi kendisi bulur.

**2. yol: Tailscale.** Ev kullanımı için ücretsiz. Sayfayı açan her cihazda Tailscale uygulaması olmalı.

- Home Assistant'ta **Tailscale** eklentisini kur ve oturum aç.
- Tailscale sayfasında **DNS** altında **MagicDNS** ve **HTTPS Certificates** seçeneklerini aç. Cihazının adı bundan sonra herkese açık bir listede görünür, bu yüzden özel bir ad kullanma.
- Eklentinin ayarlarında **share_homeassistant** seçeneğini aç.
- Home Assistant'ta **Ayarlar → Sistem → Ağ** altında **127.0.0.1** proxy'sini güvenilir olarak ekle ve yeniden başlat.

**3. yol: ev ağında Proxy Manager,** örneğin Nginx Proxy Manager. Bunun için, evdeyken Proxy Manager'ı gösteren kendi internet adresine (alan adı) ihtiyacın var.

- Yeni bir **Proxy Host** oluştur: şema **http**, Home Control'ün IP adresi, bağlantı noktası **8000**.
- **Websockets Support** seçeneğini aç.
- **SSL** altında Let's Encrypt'ten sertifika al. **DNS Challenge** ile bunun için internetten hiçbir şeye erişilebilmesi gerekmez.
- Proxy Manager'ı yalnızca evde erişime aç, internete açma.

**Sonra, 2. ve 3. yolda:** Home Control'ü yeni adresle aç. Adresi tarayıcıdan kopyala ve **Ayarlar → Adresler** altında **Mikrofon için güvenli sayfa** alanına gir. Sonra bir mikrofona dokunduğunda Home Control bu sayfayı kendiliğinden önerir.

**Mikrofon engelli mi?** Adresin solundaki küçük simgeye tıkla, mikrofona izin ver ve sayfayı yeniden yükle.

---
[Deutsch · English · … 30](../HowTo_Mikrofon_im_Browser.md#sprachen) · © 2026 Niko.T ([@niko-apps](https://github.com/niko-apps)) · Home Control
