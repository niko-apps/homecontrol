# Microfone no navegador

Os navegadores só liberam o microfone em páginas cujo endereço começa com **https**. Isso vale para Firefox, Chrome, Edge e Safari. Em casa o endereço geralmente começa com http, e aí o microfone fica desligado.

**Sem configurar nada: ditar pelo teclado.** Clique no campo de texto e fale.

- Windows: **tecla Windows + H**
- Mac: **tecla de microfone (F5)**
- Celular e tablet: o microfone no teclado

Para ter um endereço com https há três opções. Basta uma delas.

**Opção 1: Nabu Casa.** A mais fácil, mas é uma assinatura.

- No Home Assistant, abra **Configurações → Home Assistant Cloud** e faça login.
- Ative ali o **acesso remoto**.
- Pronto. O Home Control encontra o endereço sozinho.

**Opção 2: Tailscale.** Gratuito para uso em casa. Cada dispositivo que abre a página precisa do app Tailscale.

- No Home Assistant, instale o add-on **Tailscale** e faça login.
- No site do Tailscale, em **DNS**, ative **MagicDNS** e **HTTPS Certificates**. Depois disso o nome do seu dispositivo aparece em uma lista pública, então não use um nome pessoal.
- Nas configurações do add-on, ative **share_homeassistant**.
- No Home Assistant, em **Configurações → Sistema → Rede**, adicione o proxy **127.0.0.1** como confiável e reinicie.

**Opção 3: gerenciador de proxy na rede de casa,** por exemplo o Nginx Proxy Manager. Para isso você precisa de um endereço próprio na internet (domínio) que, em casa, aponte para o gerenciador de proxy.

- Crie um novo **Proxy Host**: esquema **http**, endereço IP do Home Control, porta **8000**.
- Ative **Websockets Support**.
- Em **SSL**, obtenha um certificado do Let's Encrypt. Com o **DNS Challenge**, nada precisa estar acessível pela internet.
- Libere o gerenciador de proxy só em casa, não na internet.

**Depois, nas opções 2 e 3:** abra o Home Control pelo novo endereço. Copie-o do navegador e coloque-o em **Configurações → Endereços**, no campo **Página segura para o microfone**. Quando você tocar em um microfone, o Home Control vai sugerir essa página automaticamente.

**Microfone bloqueado?** Clique no pequeno símbolo à esquerda do endereço, permita o microfone e recarregue a página.

---
[Deutsch · English · … 30](../HowTo_Mikrofon_im_Browser.md#sprachen) · © 2026 Niko.T ([@niko-apps](https://github.com/niko-apps)) · Home Control
