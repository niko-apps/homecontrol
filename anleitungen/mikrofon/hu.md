# Mikrofon a böngészőben

A böngészők csak olyan oldalakon engedik a mikrofont, amelyek címe **https** kezdetű. Ez a Firefoxra, a Chrome-ra, az Edge-re és a Safarira is igaz. Otthon a cím általában http kezdetű, ilyenkor a mikrofon kikapcsolva marad.

**Beállítás nélkül: diktálj a billentyűzettel.** Kattints a szövegmezőbe, majd beszélj.

- Windows: **Windows billentyű + H**
- Mac: **mikrofon billentyű (F5)**
- Telefon és táblagép: a billentyűzeten lévő mikrofon

Https címhez három út vezet. Ezek közül egy is elég.

**1. út: Nabu Casa.** A legegyszerűbb, de előfizetéses.

- A Home Assistantban nyisd meg a **Beállítások → Home Assistant Cloud** menüt, és jelentkezz be.
- Kapcsold be ott a **távoli elérést**.
- Kész. A Home Control magától megtalálja a címet.

**2. út: Tailscale.** Otthoni használatra ingyenes. Minden eszközre, amely megnyitja az oldalt, kell a Tailscale alkalmazás.

- Telepítsd a Home Assistantban a **Tailscale** bővítményt, és jelentkezz be.
- A Tailscale oldalán a **DNS** alatt kapcsold be a **MagicDNS** és a **HTTPS Certificates** pontot. Az eszközöd neve ezután egy nyilvános listán szerepel, ezért ne adj neki személyes nevet.
- A bővítmény beállításaiban kapcsold be a **share_homeassistant** opciót.
- A Home Assistantban a **Beállítások → Rendszer → Hálózat** alatt vedd fel a **127.0.0.1** proxyt megbízhatóként, majd indítsd újra.

**3. út: proxykezelő az otthoni hálózaton,** például az Nginx Proxy Manager. Ehhez saját internetcím (domain) kell, amely otthon a proxykezelőre mutat.

- Hozz létre egy új **Proxy Host** bejegyzést: séma **http**, a Home Control IP-címe, port **8000**.
- Kapcsold be a **Websockets Support** opciót.
- Az **SSL** alatt kérj Let's Encrypt tanúsítványt. A **DNS Challenge** módszerrel ehhez semminek sem kell az internetről elérhetőnek lennie.
- A proxykezelőt csak otthon tedd elérhetővé, az interneten ne.

**Utána a 2. és 3. útnál:** nyisd meg a Home Controlt az új címen. Másold ki a böngészőből, és írd be a **Beállítások → Címek** alatt a **Biztonságos oldal a mikrofonhoz** mezőbe. Ha ezután egy mikrofonra koppintasz, a Home Control magától felajánlja ezt az oldalt.

**Le van tiltva a mikrofon?** Kattints a címtől balra lévő kis ikonra, engedélyezd a mikrofont, és töltsd újra az oldalt.

---
[Deutsch · English · … 30](../HowTo_Mikrofon_im_Browser.md#sprachen) · © 2026 Niko.T ([@niko-apps](https://github.com/niko-apps)) · Home Control
