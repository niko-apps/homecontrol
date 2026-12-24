# Microphone in the browser

Browsers only allow the microphone on pages whose address starts with **https**. That applies to Firefox, Chrome, Edge and Safari. At home the address usually starts with http, so the microphone stays off.

**Without any setup: dictate with the keyboard.** Click into the text field and then speak.

- Windows: **Windows key + H**
- Mac: **microphone key (F5)**
- Phone and tablet: the microphone on the keyboard

There are three ways to get an address with https. One of them is enough.

**Way 1: Nabu Casa.** The easiest, but it is a subscription.

- In Home Assistant, open **Settings → Home Assistant Cloud** and sign in.
- Turn on **remote access** there.
- Done. Home Control finds the address by itself.

**Way 2: Tailscale.** Free for home use. Every device that opens the page needs the Tailscale app.

- In Home Assistant, install the **Tailscale** add-on and sign in.
- On the Tailscale website, under **DNS**, turn on **MagicDNS** and **HTTPS Certificates**. Your device's name will then appear in a public list, so don't use a private name.
- In the add-on's settings, turn on **share_homeassistant**.
- In Home Assistant, under **Settings → System → Network**, enter the proxy **127.0.0.1** as trusted and restart.

**Way 3: proxy manager in your home network,** for example Nginx Proxy Manager. For this you need your own internet address (domain) that points to the proxy manager at home.

- Create a new **Proxy Host**: scheme **http**, IP address of Home Control, port **8000**.
- Turn on **Websockets Support**.
- Under **SSL**, get a certificate from Let's Encrypt. With the **DNS Challenge**, nothing needs to be reachable from the internet for this.
- Only make the proxy manager available at home, not on the internet.

**Then, for ways 2 and 3:** open Home Control using the new address. Copy it from the browser and enter it under **Settings → Addresses** at **Secure page for the microphone**. When you then tap a microphone, Home Control offers this page by itself.

**Microphone blocked?** Click the small icon to the left of the address, allow the microphone and reload the page.

---
[Deutsch · English · … 30](../HowTo_Mikrofon_im_Browser.md#sprachen) · © 2026 Niko.T ([@niko-apps](https://github.com/niko-apps)) · Home Control
