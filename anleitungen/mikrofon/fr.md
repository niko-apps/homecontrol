# Le microphone dans le navigateur

Les navigateurs n'autorisent le microphone que sur les pages dont l'adresse commence par **https**. Cela vaut pour Firefox, Chrome, Edge et Safari. À la maison, l'adresse commence généralement par http, et le microphone reste alors coupé.

**Sans rien configurer : dicte avec le clavier.** Clique dans le champ de texte, puis parle.

- Windows : **touche Windows + H**
- Mac : **touche microphone (F5)**
- Téléphone et tablette : le microphone du clavier

Il y a trois façons d'obtenir une adresse en https. Une seule suffit.

**Option 1 : Nabu Casa.** La plus simple, mais c'est un abonnement.

- Dans Home Assistant, ouvre **Paramètres → Home Assistant Cloud** et connecte-toi.
- Actives-y l'**accès à distance**.
- C'est fini. Home Control trouve l'adresse tout seul.

**Option 2 : Tailscale.** Gratuit pour un usage à la maison. Chaque appareil qui ouvre la page a besoin de l'application Tailscale.

- Dans Home Assistant, installe le module complémentaire **Tailscale** et connecte-toi.
- Sur la page de Tailscale, sous **DNS**, active **MagicDNS** et **HTTPS Certificates**. Le nom de ton appareil figurera ensuite dans une liste publique, ne choisis donc pas un nom privé.
- Dans la configuration du module, active **share_homeassistant**.
- Dans Home Assistant, sous **Paramètres → Système → Réseau**, ajoute le proxy **127.0.0.1** comme proxy de confiance et redémarre.

**Option 3 : un gestionnaire de proxy sur le réseau domestique,** par exemple Nginx Proxy Manager. Il te faut pour cela ta propre adresse internet (domaine) qui, à la maison, pointe vers le gestionnaire de proxy.

- Crée un nouveau **Proxy Host** : schéma **http**, adresse IP de Home Control, port **8000**.
- Active **Websockets Support**.
- Sous **SSL**, obtiens un certificat Let's Encrypt. Avec la **DNS Challenge**, rien n'a besoin d'être accessible depuis internet.
- N'ouvre l'accès au gestionnaire de proxy qu'à la maison, pas sur internet.

**Ensuite, pour les options 2 et 3 :** ouvre Home Control avec la nouvelle adresse. Copie-la depuis le navigateur et colle-la sous **Réglages → Adresses**, dans **Page sécurisée pour le microphone**. Quand tu touches ensuite un microphone, Home Control te propose cette page de lui-même.

**Microphone bloqué ?** Clique sur le petit symbole à gauche de l'adresse, autorise le microphone et recharge la page.

---
[Deutsch · English · … 30](../HowTo_Mikrofon_im_Browser.md#sprachen) · © 2026 Niko.T ([@niko-apps](https://github.com/niko-apps)) · Home Control
