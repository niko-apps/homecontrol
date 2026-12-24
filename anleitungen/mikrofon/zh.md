# 浏览器中的麦克风

浏览器只在地址以 **https** 开头的页面上允许使用麦克风。Firefox、Chrome、Edge 和 Safari 都是如此。在家时地址通常以 http 开头，所以麦克风用不了。

**无需设置：用键盘听写。** 点击文本框，然后说话。

- Windows：**Windows 键 + H**
- Mac：**麦克风键（F5）**
- 手机和平板：键盘上的麦克风

想要 https 地址有三种方法，任选一种即可。

**方法 1：Nabu Casa。** 最简单，但需要付费订阅。

- 在 Home Assistant 中打开 **设置 → Home Assistant Cloud** 并登录。
- 在那里开启 **远程访问**。
- 完成。Home Control 会自己找到地址。

**方法 2：Tailscale。** 家庭使用免费。每台打开页面的设备都需要装 Tailscale 应用。

- 在 Home Assistant 中安装 **Tailscale** 加载项并登录。
- 在 Tailscale 网页的 **DNS** 下开启 **MagicDNS** 和 **HTTPS Certificates**。之后你的设备名称会出现在公开列表中，所以不要用私人名称。
- 在加载项的设置中开启 **share_homeassistant**。
- 在 Home Assistant 的 **设置 → 系统 → 网络** 中，把代理 **127.0.0.1** 添加为受信任代理，然后重启。

**方法 3：家庭网络中的 Proxy Manager，** 例如 Nginx Proxy Manager。你需要一个自己的网址（域名），在家时指向 Proxy Manager。

- 新建一个 **Proxy Host**：协议 **http**，Home Control 的 IP 地址，端口 **8000**。
- 开启 **Websockets Support**。
- 在 **SSL** 下获取 Let's Encrypt 证书。使用 **DNS Challenge** 的话，不需要让任何东西能从互联网访问。
- Proxy Manager 只在家里开放，不要开放到互联网。

**之后（方法 2 和 3）：** 用新地址打开 Home Control。从浏览器复制地址，填到 **设置 → 地址设置** 中的 **麦克风用的安全页面**。之后点按麦克风时，Home Control 会自动提供这个页面。

**麦克风被阻止了？** 点击地址左边的小图标，允许使用麦克风，然后重新加载页面。

---
[Deutsch · English · … 30](../HowTo_Mikrofon_im_Browser.md#sprachen) · © 2026 Niko.T ([@niko-apps](https://github.com/niko-apps)) · Home Control
