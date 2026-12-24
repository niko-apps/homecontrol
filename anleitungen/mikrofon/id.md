# Mikrofon di browser

Browser hanya mengizinkan mikrofon di halaman yang alamatnya diawali **https**. Ini berlaku untuk Firefox, Chrome, Edge, dan Safari. Di rumah, alamatnya biasanya diawali http, sehingga mikrofon tetap mati.

**Tanpa pengaturan: dikte dengan keyboard.** Klik di kolom teks lalu bicaralah.

- Windows: **tombol Windows + H**
- Mac: **tombol mikrofon (F5)**
- Ponsel dan tablet: mikrofon di keyboard

Untuk alamat dengan https ada tiga cara. Cukup salah satu.

**Cara 1: Nabu Casa.** Paling mudah, tetapi berlangganan.

- Di Home Assistant buka **Pengaturan → Home Assistant Cloud** lalu masuk.
- Di sana nyalakan **akses jarak jauh**.
- Selesai. Home Control menemukan alamatnya sendiri.

**Cara 2: Tailscale.** Gratis untuk pemakaian di rumah. Setiap perangkat yang membuka halaman itu perlu aplikasi Tailscale.

- Di Home Assistant pasang add-on **Tailscale** lalu masuk.
- Di situs Tailscale, di bagian **DNS**, nyalakan **MagicDNS** dan **HTTPS Certificates**. Setelah itu nama perangkatmu ada di daftar publik, jadi jangan pakai nama yang bersifat pribadi.
- Di pengaturan add-on, nyalakan **share_homeassistant**.
- Di Home Assistant, di **Pengaturan → Sistem → Jaringan**, daftarkan proxy **127.0.0.1** sebagai tepercaya lalu mulai ulang.

**Cara 3: Proxy manager di jaringan rumah,** misalnya Nginx Proxy Manager. Untuk ini kamu perlu alamat internet sendiri (domain) yang di rumah mengarah ke proxy manager.

- Buat **Proxy Host** baru: skema **http**, alamat IP Home Control, port **8000**.
- Nyalakan **Websockets Support**.
- Di bagian **SSL**, ambil sertifikat dari Let's Encrypt. Dengan **DNS Challenge**, tidak ada yang perlu bisa dijangkau dari internet.
- Buka akses proxy manager hanya di rumah, jangan di internet.

**Setelah itu untuk cara 2 dan 3:** Buka Home Control lewat alamat baru. Salin alamat itu dari browser dan isikan di **Pengaturan → Alamat** pada **Halaman aman untuk mikrofon**. Kalau nanti kamu mengetuk mikrofon, Home Control akan menawarkan halaman ini dengan sendirinya.

**Mikrofon diblokir?** Klik ikon kecil di sebelah kiri alamat, izinkan mikrofon, lalu muat ulang halaman.

---
[Deutsch · English · … 30](../HowTo_Mikrofon_im_Browser.md#sprachen) · © 2026 Niko.T ([@niko-apps](https://github.com/niko-apps)) · Home Control
