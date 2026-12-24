# Micrô trong trình duyệt

Trình duyệt chỉ cho dùng micrô trên trang có địa chỉ bắt đầu bằng **https**. Điều này áp dụng cho Firefox, Chrome, Edge và Safari. Ở nhà, địa chỉ thường bắt đầu bằng http, nên micrô không bật được.

**Không cần cài đặt: đọc chính tả bằng bàn phím.** Bấm vào ô nhập chữ rồi nói.

- Windows: **phím Windows + H**
- Mac: **phím Micrô (F5)**
- Điện thoại và máy tính bảng: nút micrô trên bàn phím

Để có địa chỉ https có ba cách. Chỉ cần một cách.

**Cách 1: Nabu Casa.** Đơn giản nhất, nhưng phải trả phí thuê bao.

- Trong Home Assistant, mở **Cài đặt → Home Assistant Cloud** và đăng nhập.
- Bật **Truy cập từ xa** ở đó.
- Xong. Home Control tự tìm địa chỉ.

**Cách 2: Tailscale.** Miễn phí khi dùng cho gia đình. Mỗi thiết bị mở trang đều cần ứng dụng Tailscale.

- Trong Home Assistant, cài tiện ích bổ sung **Tailscale** và đăng nhập.
- Trên trang Tailscale, ở mục **DNS**, bật **MagicDNS** và **HTTPS Certificates**. Sau đó tên thiết bị của bạn sẽ nằm trong một danh sách công khai, nên đừng đặt tên riêng tư.
- Trong cài đặt của tiện ích, bật **share_homeassistant**.
- Trong Home Assistant, ở **Cài đặt → Hệ thống → Mạng**, thêm proxy **127.0.0.1** vào danh sách tin cậy rồi khởi động lại.

**Cách 3: Proxy Manager trong mạng nhà,** ví dụ Nginx Proxy Manager. Bạn cần một địa chỉ internet riêng (tên miền), khi ở nhà trỏ đến Proxy Manager.

- Tạo một **Proxy Host** mới: giao thức **http**, địa chỉ IP của Home Control, cổng **8000**.
- Bật **Websockets Support**.
- Ở mục **SSL**, lấy chứng chỉ từ Let's Encrypt. Với **DNS Challenge** thì không cần mở gì ra internet.
- Chỉ cho truy cập Proxy Manager ở nhà, không mở ra internet.

**Sau đó, với cách 2 và 3:** mở Home Control bằng địa chỉ mới. Sao chép địa chỉ từ trình duyệt và nhập vào **Cài đặt → Các địa chỉ**, ở ô **Trang an toàn cho micrô**. Khi bạn chạm vào micrô, Home Control sẽ tự đề xuất trang này.

**Micrô bị chặn?** Bấm biểu tượng nhỏ bên trái địa chỉ, cho phép micrô rồi tải lại trang.

---
[Deutsch · English · … 30](../HowTo_Mikrofon_im_Browser.md#sprachen) · © 2026 Niko.T ([@niko-apps](https://github.com/niko-apps)) · Home Control
