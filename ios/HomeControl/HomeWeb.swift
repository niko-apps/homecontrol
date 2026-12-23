//  Home Control – © 2026 Niko.T (github.com/niko-apps) · MIT-Lizenz
import Combine
import LocalAuthentication
import SwiftUI
import UIKit
import WebKit

/// Entscheidet, was die App zeigt: die Home-Control-Oberfläche oder – ohne Server bzw. im Demo-Modus – nur den Chat.
/// Wird bewusst erst nach dem Schließen der Einstellungen neu geprüft, damit das Blatt beim Eintippen nicht verschwindet.
final class AppMode: ObservableObject {
    static let shared = AppMode()
    @Published private(set) var web = AppMode.usesWeb
    private static var usesWeb: Bool { HCConfig.isConfigured && !HCConfig.demoMode }
    func refresh() { web = Self.usesWeb }

    /// Zählt Abmeldungen, damit der Startbildschirm sofort „Wer bist du?“ zeigt.
    @Published private(set) var signOuts = 0
    func signOut() {
        // Hieß das iPhone wie die Person, bekommt es bei der nächsten Anmeldung den neuen Namen.
        if HCConfig.phoneName == HCConfig.personName { HCConfig.phoneName = "" }
        HCConfig.personID = ""
        HCConfig.personName = ""
        if HCConfig.hasOwnLogin { HCConfig.apiSecret = "" }
        signOuts += 1
    }
}

struct RootView: View {
    @ObservedObject private var mode = AppMode.shared
    var body: some View {
        if mode.web { HomeScreen() } else { ContentView() }
    }
}

/// Startbildschirm: dieselbe Oberfläche wie im Browser. Sprechen, Chat, Anruf und Face ID kommen vom iPhone.
struct HomeScreen: View {
    @StateObject private var web = HomeWeb()
    @State private var showChat = false
    @State private var showSettings = false
    @ObservedObject private var call = CallState.shared
    @Environment(\.scenePhase) private var scenePhase
    @AppStorage(HCBackground.storageKey) private var backgroundRaw = HCBackground.glas.rawValue
    @AppStorage("hc_background_version") private var photoVersion = 0

    var body: some View {
        ZStack(alignment: .top) {
            HCBackdrop(style: .glas)
            WebSurface(view: web.view)
                .ignoresSafeArea()
                .opacity(web.phase == .ready ? 1 : 0)
                .animation(.easeOut(duration: 0.35), value: web.phase)
            if web.phase == .signIn {
                SignInView(done: { Task { await web.open(force: true) } }, settings: { showSettings = true })
            } else if web.phase != .ready {
                HomeNotice(phase: web.phase,
                           retry: { Task { await web.open(force: true) } },
                           settings: { showSettings = true },
                           signIn: { AppMode.shared.signOut() })
            }
            if call.active && call.minimized {
                ActiveCallBar().padding(.horizontal, 14).transition(.move(edge: .top).combined(with: .opacity))
            }
        }
        .preferredColorScheme(.dark)
        .task {
            await web.open()
            #if DEBUG
            if CommandLine.arguments.contains("-hc_preview_chat") { showChat = true }
            if CommandLine.arguments.contains("-hc_preview_settings") { showSettings = true }
            if let i = CommandLine.arguments.firstIndex(of: "-hc_preview_js"), i + 1 < CommandLine.arguments.count {
                try? await Task.sleep(for: .seconds(4))
                _ = try? await web.view.evaluateJavaScript(CommandLine.arguments[i + 1])
            }
            #endif
        }
        .onChange(of: scenePhase) { _, phase in if phase == .active { Task { await web.open() } } }
        .onReceive(AppMode.shared.$signOuts.dropFirst()) { _ in
            showSettings = false
            showChat = false
            web.askWho()
        }
        .onReceive(web.wishes) { wish in
            switch wish {
            case .talk: showChat = true
            case .settings: showSettings = true
            }
        }
        .sheet(isPresented: $showChat) {
            ContentView(embedded: true)
                .presentationDragIndicator(.visible)
        }
        .sheet(isPresented: $showSettings, onDismiss: settingsClosed) { SettingsView() }
        // Ist der Chat offen, zeigt er den Anruf selbst (zwei Fenster gleichzeitig lässt iOS nicht zu).
        .fullScreenCover(isPresented: Binding(get: { call.active && !call.minimized && !showChat && !showSettings }, set: { _ in })) {
            CallView(background: HCBackground(rawValue: backgroundRaw) ?? .glas, photoVersion: photoVersion)
        }
    }

    private func settingsClosed() {
        AppMode.shared.refresh()
        Task { await web.open() }
    }
}

/// Hinweis, solange die Oberfläche lädt oder nicht erreichbar ist.
private struct HomeNotice: View {
    let phase: HomeWeb.Phase
    let retry: () -> Void
    let settings: () -> Void
    let signIn: () -> Void

    var body: some View {
        VStack(spacing: 18) {
            Spacer()
            HCAvatar(size: 92, accent: HCBackground.glas.accent)
            switch phase {
            case .loading, .ready, .signIn:
                ProgressView().tint(.white)
            case .offline:
                text("Home Control ist nicht erreichbar", "Zu Hause: Ist das WLAN an? Unterwegs: Ist Tailscale eingeschaltet?")
            case .wrongPassword:
                text("Bitte neu anmelden", "Dein Passwort wurde geändert, oder dieses iPhone wurde abgemeldet.")
            }
            if phase == .offline || phase == .wrongPassword {
                VStack(spacing: 10) {
                    Button(action: phase == .offline ? retry : signIn) {
                        Text(phase == .offline ? "Erneut versuchen" : "Anmelden")
                            .fontWeight(.semibold)
                            .foregroundStyle(HCBackground.glas.ink)
                            .frame(maxWidth: .infinity).padding(.vertical, 15)
                            .background(LinearGradient(colors: HCBackground.glas.accent, startPoint: .topLeading, endPoint: .bottomTrailing), in: Capsule())
                    }
                    Button(action: settings) {
                        Text("Einstellungen öffnen")
                            .frame(maxWidth: .infinity).padding(.vertical, 15)
                            .hvGlass(Capsule())
                    }
                }
                .frame(maxWidth: 320)
            }
            Spacer()
        }
        .foregroundStyle(.white)
        .padding(.horizontal, 28)
        .frame(maxWidth: .infinity)
    }

    private func text(_ title: LocalizedStringKey, _ detail: LocalizedStringKey) -> some View {
        VStack(spacing: 8) {
            Text(title).font(.title2.weight(.semibold))
            Text(detail).font(.callout).foregroundStyle(.white.opacity(0.75))
        }
        .multilineTextAlignment(.center)
    }
}

private struct WebSurface: UIViewRepresentable {
    let view: WKWebView
    func makeUIView(context: Context) -> WKWebView { view }
    func updateUIView(_ view: WKWebView, context: Context) {}
}

/// Lädt die Oberfläche vom eigenen Server und verbindet sie mit den iPhone-Funktionen.
/// Wer Admin ist, bekommt die ganze Oberfläche, alle anderen nur die Bedienseite mit ihren Rechten.
final class HomeWeb: NSObject, ObservableObject {
    enum Phase: Equatable { case loading, ready, offline, wrongPassword, signIn }
    enum Wish { case talk, settings }

    @Published private(set) var phase: Phase = .loading
    let wishes = PassthroughSubject<Wish, Never>()
    let view: WKWebView

    private var loadedKey = ""
    private var opening = false
    private var doorBusy = false
    private let haptic = UIImpactFeedbackGenerator(style: .light)

    override init() {
        let config = WKWebViewConfiguration()
        config.allowsInlineMediaPlayback = true
        config.mediaTypesRequiringUserActionForPlayback = []
        view = WKWebView(frame: .zero, configuration: config)
        super.init()
        config.userContentController.add(self, name: "hcApp")
        config.userContentController.addScriptMessageHandler(self, contentWorld: .page, name: "hcFrage")
        view.navigationDelegate = self
        view.uiDelegate = self
        view.isOpaque = false
        view.backgroundColor = .clear
        view.scrollView.backgroundColor = .clear
        // Die Seite rechnet Kamera-Insel und Home-Balken selbst ein.
        view.scrollView.contentInsetAdjustmentBehavior = .never
        view.scrollView.keyboardDismissMode = .interactive
        view.allowsLinkPreview = false
        #if DEBUG
        view.isInspectable = true
        #endif
        let refresh = UIRefreshControl()
        refresh.tintColor = .white
        refresh.addAction(UIAction { [weak self, weak refresh] _ in
            Task { await self?.open(force: true); refresh?.endRefreshing() }
        }, for: .valueChanged)
        view.scrollView.refreshControl = refresh
    }

    /// Öffnet die Seite. Ist sie schon da, wird nur neu geladen, wenn sich Weg, Rechte, Passwort oder Server-Version geändert haben.
    func open(force: Bool = false) async {
        // Ohne Person gibt es keine Rechte und keine Anrufe → zuerst fragen, wem das iPhone gehört.
        if HCConfig.personID.isEmpty { phase = .signIn; return }
        guard !opening else { return }
        opening = true
        defer { opening = false }
        await HCConfig.ensureRoute(force: true)
        async let rights = ask("/floorplan")
        async let health = ask("/health")
        let (me, server) = await (rights, health)

        guard let me else {
            // Seite steht schon: stehen lassen, sie meldet eine Störung selbst.
            if phase != .ready || force { phase = .offline }
            return
        }
        if me.code == 401 { loadedKey = ""; phase = .wrongPassword; return }
        guard me.code == 200 else { phase = .offline; return }

        let admin = me.json["canEdit"] as? Bool == true
        let key = [HCConfig.activeHost, String(HCConfig.port), String(admin), server?.json["version"] as? String ?? "", HCConfig.apiSecret].joined(separator: "|")
        guard force || phase != .ready || key != loadedKey, let url = page(admin: admin) else { return }
        loadedKey = key
        if phase != .ready { phase = .loading }
        installBridge()
        if view.url == url { view.reload() } else { view.load(URLRequest(url: url)) }
    }

    /// Zeigt „Wer bist du?“.
    func askWho() {
        loadedKey = ""
        phase = .signIn
    }

    private func ask(_ path: String) async -> (code: Int, json: [String: Any])? {
        guard var req = HCConfig.request(path) else { return nil }
        req.timeoutInterval = 6
        guard let (data, response) = try? await URLSession.shared.data(for: req) else { return nil }
        let json = (try? JSONSerialization.jsonObject(with: data)) as? [String: Any] ?? [:]
        return ((response as? HTTPURLResponse)?.statusCode ?? 0, json)
    }

    private func page(admin: Bool) -> URL? {
        guard let url = HCConfig.url(scheme: "http", path: admin ? "/" : "/tablet") else { return nil }
        guard !admin, var c = URLComponents(url: url, resolvingAgainstBaseURL: false) else { return url }
        // Der Teil hinter # bleibt im iPhone und wird nie zum Server geschickt.
        let safe = { (s: String) in s.addingPercentEncoding(withAllowedCharacters: .alphanumerics) ?? "" }
        c.percentEncodedFragment = "token=\(safe(HCConfig.apiSecret))&id=\(safe(HCConfig.phoneID))"
        return c.url
    }

    /// Kleine Brücke in der Seite: Anmeldung, Mikrofon-Knopf, Türöffner, App-Einstellungen.
    private func installBridge() {
        let values: [String: String] = ["host": "\(HCConfig.activeHost):\(HCConfig.port)", "token": HCConfig.apiSecret]
        guard let data = try? JSONSerialization.data(withJSONObject: values), let json = String(data: data, encoding: .utf8) else { return }
        let script = """
        (() => {
          const C = \(json);
          if (location.host !== C.host) return;
          sessionStorage.setItem("hc_token", C.token);
          const send = (name, more) => webkit.messageHandlers.hcApp.postMessage({ name, ...more });
          window.HCApp = { settings: () => send("settings"), signOut: () => send("signOut"), door: (id, label) => send("door", { id, label }),
            teilen: ({ name: datei, ...x }) => send("teilen", { ...x, datei }), drucken: (x) => send("drucken", x), oeffne: (url) => send("oeffne", { url: String(url) }),
            karten: (ort) => webkit.messageHandlers.hcFrage.postMessage({ name: "karten", ort: String(ort) }) };
          document.addEventListener("click", (e) => {
            const t = e.target.closest ? e.target : null; if (!t) return;
            if (t.closest("#talkMic, #mic")) { e.preventDefault(); e.stopImmediatePropagation(); send("talk"); }
            else if (t.closest("#tabs button, .blatt button, .wx-orte button")) send("tick");
          }, true);
          document.addEventListener("DOMContentLoaded", () => {
            const s = document.createElement("style");
            s.textContent = "body{-webkit-touch-callout:none;-webkit-user-select:none;user-select:none}input,textarea,[contenteditable]{-webkit-user-select:text;user-select:text}@media(max-width:700px){input,select,textarea{font-size:16px!important}}";
            document.head.append(s);
          });
          const t0 = Date.now(), wait = setInterval(() => {
            const a = document.querySelector("#app");
            if ((a && !a.hidden) || Date.now() - t0 > 9000) { clearInterval(wait); send("ready"); }
          }, 60);
        })();
        """
        let c = view.configuration.userContentController
        c.removeAllUserScripts()
        c.addUserScript(WKUserScript(source: script, injectionTime: .atDocumentStart, forMainFrameOnly: true))
    }

    private func isOwn(_ url: URL?) -> Bool { url?.host == HCConfig.activeHost && url?.port == HCConfig.port }

    // MARK: Tür mit Face ID

    /// Aufschließen geht nur mit Face ID; ob die Person es darf, prüft zusätzlich der Server.
    private func openDoor(id: String, label: String) async {
        guard id.hasPrefix("lock."), !doorBusy else { return }
        doorBusy = true
        defer { doorBusy = false }
        let name = label.isEmpty ? String(localized: "Tür") : label
        let context = LAContext()
        var error: NSError?
        guard context.canEvaluatePolicy(.deviceOwnerAuthenticationWithBiometrics, error: &error) else {
            await tell(String(localized: "Face ID ist auf diesem iPhone nicht eingerichtet (Einstellungen → Face ID & Code) — Schloss bleibt unverändert."))
            return
        }
        guard (try? await context.evaluatePolicy(.deviceOwnerAuthenticationWithBiometrics, localizedReason: String(localized: "\(name) aufschließen"))) == true else { return }
        guard let req = HCConfig.request("/lock/action", method: "POST", json: ["entity_id": id, "service": "unlock", "face_id_verified": true]) else { return }
        guard let (data, response) = try? await URLSession.shared.data(for: req) else {
            await tell(String(localized: "Keine Verbindung – das Schloss wurde nicht geöffnet."))
            return
        }
        if (response as? HTTPURLResponse)?.statusCode == 200 {
            UINotificationFeedbackGenerator().notificationOccurred(.success)
        } else {
            let json = (try? JSONSerialization.jsonObject(with: data)) as? [String: Any]
            await tell(json?["detail"] as? String ?? String(localized: "Das Schloss wurde nicht geöffnet."))
        }
    }

    // MARK: Fenster der Seite (Hinweis, Ja/Nein, Eingabe)

    private var presenter: UIViewController? {
        var top = view.window?.rootViewController
        while let next = top?.presentedViewController, !next.isBeingDismissed { top = next }
        return top
    }

    private func tell(_ message: String) async {
        guard let presenter else { return }
        await withCheckedContinuation { done in
            let a = UIAlertController(title: nil, message: message, preferredStyle: .alert)
            a.addAction(UIAlertAction(title: String(localized: "OK"), style: .default) { _ in done.resume() })
            presenter.present(a, animated: true)
        }
    }
}

extension HomeWeb: WKScriptMessageHandler {
    func userContentController(_ controller: WKUserContentController, didReceive message: WKScriptMessage) {
        guard message.frameInfo.isMainFrame, isOwn(view.url), let body = message.body as? [String: Any], let name = body["name"] as? String else { return }
        switch name {
        case "ready": if phase == .loading { phase = .ready }
        case "talk": haptic.impactOccurred(); wishes.send(.talk)
        case "settings": wishes.send(.settings)
        case "signOut": AppMode.shared.signOut()
        case "tick": haptic.impactOccurred(intensity: 0.6)
        case "door":
            let id = body["id"] as? String ?? "", label = body["label"] as? String ?? ""
            Task { await openDoor(id: id, label: label) }
        case "teilen":
            HomeTools.shared.share(text: body["text"] as? String ?? "", title: body["titel"] as? String ?? "", calendar: body["ics"] as? String ?? "",
                                   name: body["datei"] as? String ?? "", from: presenter, over: view)
        case "drucken": HomeTools.shared.printPage(html: body["html"] as? String ?? "", title: body["titel"] as? String ?? "Home Control", landscape: body["quer"] as? Bool ?? false, over: view)
        case "oeffne": HomeTools.shared.open(body["url"] as? String ?? "")
        default: break
        }
    }
}

/// Fragen der Seite, auf die das iPhone antwortet: Welche Karten-Apps gibt es, und wo liegt diese Adresse?
extension HomeWeb: WKScriptMessageHandlerWithReply {
    func userContentController(_ controller: WKUserContentController, didReceive message: WKScriptMessage, replyHandler: @escaping @MainActor @Sendable (Any?, String?) -> Void) {
        guard message.frameInfo.isMainFrame, isOwn(view.url), let body = message.body as? [String: Any], body["name"] as? String == "karten" else { return replyHandler(nil, "unbekannt") }
        let address = String((body["ort"] as? String ?? "").prefix(300))
        Task { replyHandler(await HomeTools.shared.places(address), nil) }
    }
}

extension HomeWeb: WKNavigationDelegate {
    func webView(_ webView: WKWebView, decidePolicyFor action: WKNavigationAction) async -> WKNavigationActionPolicy {
        guard let url = action.request.url, action.targetFrame?.isMainFrame != false else { return .allow }
        if isOwn(url) || ["about", "blob", "data"].contains(url.scheme ?? "") { return .allow }
        openOutside(url)
        return .cancel
    }

    func webView(_ webView: WKWebView, didFailProvisionalNavigation navigation: WKNavigation!, withError error: Error) { failed(error) }
    func webView(_ webView: WKWebView, didFail navigation: WKNavigation!, withError error: Error) { failed(error) }

    /// iOS beendet die Seite im Hintergrund, wenn der Speicher knapp wird → still neu laden.
    func webViewWebContentProcessDidTerminate(_ webView: WKWebView) {
        phase = .loading
        Task { await open(force: true) }
    }

    private func failed(_ error: Error) {
        guard (error as NSError).code != NSURLErrorCancelled else { return }
        phase = .offline
    }

    /// Fremde Seiten (z. B. die Anmeldung bei Spotify) gehören in Safari, nicht in die App.
    private func openOutside(_ url: URL) {
        guard ["http", "https", "mailto"].contains(url.scheme ?? "") else { return }
        UIApplication.shared.open(url)
    }
}

extension HomeWeb: WKUIDelegate {
    func webView(_ webView: WKWebView, createWebViewWith configuration: WKWebViewConfiguration, for action: WKNavigationAction, windowFeatures: WKWindowFeatures) -> WKWebView? {
        if let url = action.request.url { openOutside(url) }
        return nil
    }

    func webView(_ webView: WKWebView, runJavaScriptAlertPanelWithMessage message: String, initiatedByFrame frame: WKFrameInfo) async {
        await tell(message)
    }

    func webView(_ webView: WKWebView, runJavaScriptConfirmPanelWithMessage message: String, initiatedByFrame frame: WKFrameInfo) async -> Bool {
        guard let presenter else { return false }
        return await withCheckedContinuation { done in
            let a = UIAlertController(title: nil, message: message, preferredStyle: .alert)
            a.addAction(UIAlertAction(title: String(localized: "Abbrechen"), style: .cancel) { _ in done.resume(returning: false) })
            a.addAction(UIAlertAction(title: String(localized: "OK"), style: .default) { _ in done.resume(returning: true) })
            presenter.present(a, animated: true)
        }
    }

    func webView(_ webView: WKWebView, runJavaScriptTextInputPanelWithPrompt prompt: String, defaultText: String?, initiatedByFrame frame: WKFrameInfo) async -> String? {
        guard let presenter else { return nil }
        return await withCheckedContinuation { done in
            let a = UIAlertController(title: nil, message: prompt, preferredStyle: .alert)
            a.addTextField { $0.text = defaultText }
            a.addAction(UIAlertAction(title: String(localized: "Abbrechen"), style: .cancel) { _ in done.resume(returning: nil) })
            a.addAction(UIAlertAction(title: String(localized: "OK"), style: .default) { [weak a] _ in done.resume(returning: a?.textFields?.first?.text) })
            presenter.present(a, animated: true)
        }
    }
}
