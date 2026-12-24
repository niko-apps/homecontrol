# Microfonul în browser

Browserele permit microfonul doar pe pagini a căror adresă începe cu **https**. Asta e valabil pentru Firefox, Chrome, Edge și Safari. Acasă adresa începe de obicei cu http și atunci microfonul rămâne oprit.

**Fără configurare: dictează cu tastatura.** Dă clic în câmpul de text și apoi vorbește.

- Windows: **tasta Windows + H**
- Mac: **tasta de microfon (F5)**
- Telefon și tabletă: microfonul de pe tastatură

Pentru o adresă cu https există trei variante. Ajunge una dintre ele.

**Varianta 1: Nabu Casa.** Cea mai simplă, dar este un abonament.

- În Home Assistant deschide **Setări → Home Assistant Cloud** și autentifică-te.
- Activează acolo **accesul de la distanță**.
- Gata. Home Control găsește singur adresa.

**Varianta 2: Tailscale.** Gratuit pentru acasă. Fiecare dispozitiv care deschide pagina are nevoie de aplicația Tailscale.

- În Home Assistant instalează add-on-ul **Tailscale** și autentifică-te.
- Pe pagina Tailscale, la **DNS**, activează **MagicDNS** și **HTTPS Certificates**. Numele dispozitivului tău apare apoi într-o listă publică, deci nu folosi un nume personal.
- În setările add-on-ului activează **share_homeassistant**.
- În Home Assistant, la **Setări → Sistem → Rețea**, adaugă proxy-ul **127.0.0.1** ca fiind de încredere și repornește.

**Varianta 3: manager de proxy în rețeaua de acasă,** de exemplu Nginx Proxy Manager. Pentru asta ai nevoie de o adresă de internet proprie (domeniu), care acasă să indice spre managerul de proxy.

- Creează un **Proxy Host** nou: schema **http**, adresa IP a Home Control, portul **8000**.
- Activează **Websockets Support**.
- La **SSL** ia un certificat de la Let's Encrypt. Cu **DNS Challenge** nu trebuie să fie nimic accesibil din internet.
- Pune managerul de proxy la dispoziție doar acasă, nu pe internet.

**Apoi, la variantele 2 și 3:** deschide Home Control prin noua adresă. Copiaz-o din browser și introdu-o la **Setări → Adrese**, în câmpul **Pagina sigură pentru microfon**. Când atingi apoi un microfon, Home Control îți propune singur această pagină.

**Microfonul este blocat?** Dă clic pe simbolul mic din stânga adresei, permite microfonul și reîncarcă pagina.

---
[Deutsch · English · … 30](../HowTo_Mikrofon_im_Browser.md#sprachen) · © 2026 Niko.T ([@niko-apps](https://github.com/niko-apps)) · Home Control
