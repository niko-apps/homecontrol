# 브라우저의 마이크

브라우저는 주소가 **https**로 시작하는 페이지에서만 마이크를 허용해요. Firefox, Chrome, Edge, Safari 모두 마찬가지예요. 집에서는 주소가 보통 http로 시작해서 마이크가 켜지지 않아요.

**설정 없이: 키보드로 받아쓰기.** 입력 칸을 클릭한 다음 말하세요.

- Windows: **Windows 키 + H**
- Mac: **마이크 키(F5)**
- 휴대폰과 태블릿: 키보드의 마이크

https 주소를 만드는 방법은 세 가지예요. 하나면 충분해요.

**방법 1: Nabu Casa.** 가장 쉽지만 유료 구독이에요.

- Home Assistant에서 **설정 → Home Assistant Cloud**를 열고 로그인하세요.
- 거기서 **원격 접속**을 켜세요.
- 끝이에요. Home Control이 주소를 알아서 찾아요.

**방법 2: Tailscale.** 집에서 쓰면 무료예요. 페이지를 여는 모든 기기에 Tailscale 앱이 필요해요.

- Home Assistant에서 애드온 **Tailscale**을 설치하고 로그인하세요.
- Tailscale 웹사이트의 **DNS**에서 **MagicDNS**와 **HTTPS Certificates**를 켜세요. 그러면 기기 이름이 공개 목록에 올라가니 개인적인 이름은 쓰지 마세요.
- 애드온 설정에서 **share_homeassistant**를 켜세요.
- Home Assistant의 **설정 → 시스템 → 네트워크**에서 프록시 **127.0.0.1**을 신뢰할 수 있는 항목으로 등록하고 다시 시작하세요.

**방법 3: 집 네트워크의 프록시 관리자,** 예를 들어 Nginx Proxy Manager. 이 방법에는 집에서 프록시 관리자를 가리키는 나만의 인터넷 주소(도메인)가 필요해요.

- 새 **Proxy Host**를 만드세요: 스킴 **http**, Home Control의 IP 주소, 포트 **8000**.
- **Websockets Support**를 켜세요.
- **SSL**에서 Let's Encrypt 인증서를 받으세요. **DNS Challenge**를 쓰면 인터넷에서 접속할 수 있게 열 필요가 없어요.
- 프록시 관리자는 집에서만 쓰고 인터넷에는 공개하지 마세요.

**방법 2와 3은 그다음에:** 새 주소로 Home Control을 여세요. 브라우저에서 주소를 복사해 **설정 → 주소 목록**의 **마이크용 안전한 페이지**에 입력하세요. 그러면 마이크를 누를 때 Home Control이 이 페이지를 알아서 안내해요.

**마이크가 차단되었나요?** 주소 왼쪽의 작은 아이콘을 클릭해 마이크를 허용하고 페이지를 새로 고치세요.

---
[Deutsch · English · … 30](../HowTo_Mikrofon_im_Browser.md#sprachen) · © 2026 Niko.T ([@niko-apps](https://github.com/niko-apps)) · Home Control
