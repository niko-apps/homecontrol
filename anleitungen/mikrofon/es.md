# Micrófono en el navegador

Los navegadores solo permiten el micrófono en páginas cuya dirección empieza por **https**. Esto vale para Firefox, Chrome, Edge y Safari. En casa, la dirección suele empezar por http, y entonces el micrófono se queda apagado.

**Sin configurar nada: dicta con el teclado.** Haz clic en el campo de texto y después habla.

- Windows: **tecla Windows + H**
- Mac: **tecla del micrófono (F5)**
- Móvil y tablet: el micrófono del teclado

Para tener una dirección con https hay tres opciones. Basta con una.

**Opción 1: Nabu Casa.** Es lo más fácil, pero es una suscripción.

- En Home Assistant, abre **Ajustes → Home Assistant Cloud** e inicia sesión.
- Activa allí el **acceso remoto**.
- Listo. Home Control encuentra la dirección por sí solo.

**Opción 2: Tailscale.** Gratis para uso en casa. Cada dispositivo que abra la página necesita la app de Tailscale.

- En Home Assistant, instala el complemento **Tailscale** e inicia sesión.
- En la página de Tailscale, en **DNS**, activa **MagicDNS** y **HTTPS Certificates**. El nombre de tu dispositivo aparecerá después en una lista pública, así que no uses un nombre privado.
- En la configuración del complemento, activa **share_homeassistant**.
- En Home Assistant, en **Ajustes → Sistema → Red**, añade el proxy **127.0.0.1** como de confianza y reinicia.

**Opción 3: un gestor de proxy en la red doméstica,** por ejemplo Nginx Proxy Manager. Para ello necesitas una dirección de internet propia (dominio) que en casa apunte al gestor de proxy.

- Crea un nuevo **Proxy Host**: esquema **http**, dirección IP de Home Control, puerto **8000**.
- Activa **Websockets Support**.
- En **SSL**, consigue un certificado de Let's Encrypt. Con la **DNS Challenge** no hace falta que nada sea accesible desde internet.
- Permite el acceso al gestor de proxy solo en casa, no desde internet.

**Después, en las opciones 2 y 3:** abre Home Control con la nueva dirección. Cópiala del navegador y pégala en **Ajustes → Direcciones**, en **Página segura para el micrófono**. A partir de entonces, cuando toques un micrófono, Home Control te ofrecerá esa página por sí solo.

**¿Micrófono bloqueado?** Haz clic en el pequeño símbolo a la izquierda de la dirección, permite el micrófono y vuelve a cargar la página.

---
[Deutsch · English · … 30](../HowTo_Mikrofon_im_Browser.md#sprachen) · © 2026 Niko.T ([@niko-apps](https://github.com/niko-apps)) · Home Control
