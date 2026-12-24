# Microfono nel browser

I browser permettono il microfono solo sulle pagine il cui indirizzo inizia con **https**. Vale per Firefox, Chrome, Edge e Safari. A casa l'indirizzo di solito inizia con http, quindi il microfono resta spento.

**Senza configurare nulla: detta con la tastiera.** Clicca nel campo di testo e poi parla.

- Windows: **tasto Windows + H**
- Mac: **tasto microfono (F5)**
- Telefono e tablet: il microfono sulla tastiera

Per avere un indirizzo con https ci sono tre modi. Ne basta uno.

**Modo 1: Nabu Casa.** Il più semplice, ma è un abbonamento.

- In Home Assistant apri **Impostazioni → Home Assistant Cloud** e accedi.
- Lì attiva l'**accesso remoto**.
- Fatto. Home Control trova l'indirizzo da solo.

**Modo 2: Tailscale.** Gratis per l'uso in casa. Ogni dispositivo che apre la pagina ha bisogno dell'app Tailscale.

- In Home Assistant installa il componente aggiuntivo **Tailscale** e accedi.
- Sul sito di Tailscale, alla voce **DNS**, attiva **MagicDNS** e **HTTPS Certificates**. Il nome del tuo dispositivo finirà poi in un elenco pubblico, quindi non usare un nome privato.
- Nelle impostazioni del componente aggiuntivo attiva **share_homeassistant**.
- In Home Assistant, in **Impostazioni → Sistema → Rete**, inserisci il proxy **127.0.0.1** come attendibile e riavvia.

**Modo 3: Proxy manager nella rete di casa,** per esempio Nginx Proxy Manager. Ti serve un tuo indirizzo Internet (dominio) che a casa punti al proxy manager.

- Crea un nuovo **Proxy Host**: schema **http**, indirizzo IP di Home Control, porta **8000**.
- Attiva **Websockets Support**.
- In **SSL** richiedi un certificato di Let's Encrypt. Con la **DNS Challenge** non serve che qualcosa sia raggiungibile da Internet.
- Rendi il proxy manager accessibile solo a casa, non da Internet.

**Poi, per i modi 2 e 3:** apri Home Control dal nuovo indirizzo. Copialo dal browser e inseriscilo in **Impostazioni → Indirizzi**, alla voce **Pagina sicura per il microfono**. Quando poi tocchi un microfono, Home Control ti propone da solo questa pagina.

**Microfono bloccato?** Clicca sulla piccola icona a sinistra dell'indirizzo, consenti il microfono e ricarica la pagina.

---
[Deutsch · English · … 30](../HowTo_Mikrofon_im_Browser.md#sprachen) · © 2026 Niko.T ([@niko-apps](https://github.com/niko-apps)) · Home Control
