//  Home Control Tablet (iPad) – © 2026 Niko.T (github.com/niko-apps) · MIT-Lizenz
import SwiftUI
import Combine
import UIKit
import WebKit

@main
struct HomeControlTabletApp: App {
    @StateObject private var model = TabletModel()
    var body: some Scene {
        WindowGroup {
            RootView(model: model)
                .preferredColorScheme(.dark)
                .persistentSystemOverlays(.hidden)
                .statusBarHidden()
        }
    }
}

/// Alles, was das Wand-iPad steuert: Webseite, Sprache, Bewegung, schwarzer Bildschirm, Sperre.
final class TabletModel: ObservableObject {   // ObservableObject statt @Observable → läuft ab iPadOS 16
    @Published var showSetup = !TabletConfig.isConfigured
    @Published var askPin = false
    @Published var asleep = false

    weak var web: WKWebView?
    var settings = ServerSettings()
    private var lastActive = Date()
    private var voiceBusy = false
    private var sleepTimer: Timer?
    private var lastStatus = ""
    private var lastStatusAt = Date.distantPast
    private var brightness: CGFloat = 0.8
    private(set) var voice: Voice!
    private var presence: Presence!

    init() {
        voice = Voice(ui: { [weak self] s, h, r in self?.toPage(s, h, r) }, onWake: { [weak self] in self?.activity() })
        presence = Presence(seen: { [weak self] in self?.activity() })
        UIApplication.shared.isIdleTimerDisabled = true   // das iPad selbst geht nie schlafen – „schwarz“ macht die App
        brightness = currentScreen?.brightness ?? 0.8
        sleepTimer = Timer.scheduledTimer(withTimeInterval: 3, repeats: true) { [weak self] _ in Task { @MainActor in self?.checkSleep() } }
    }

    private var currentScreen: UIScreen? { (UIApplication.shared.connectedScenes.first as? UIWindowScene)?.screen }

    func started() async {
        guard TabletConfig.isConfigured else { return }
        await voice.requestAccess()
        voice.startWake()
        if settings.motion { presence.start() }
        reportStatus()
    }

    // MARK: Brücke zur Seite (window.HCTablet …)
    func bridge(_ fn: String, _ arg: String) {
        switch fn {
        case "listen": activity(); voice.startCommand()
        case "stopListening": voice.cancel()
        case "activity": activity()
        case "setConfig": apply(ServerSettings(json: arg))
        default: break
        }
    }

    private func apply(_ s: ServerSettings) {
        let wakeChanged = s.wakeOn != settings.wakeOn || s.wakeWord != settings.wakeWord
        settings = s
        voice.settings = s
        // Als Kiosk an der Wand bleibt der Bildschirm wach und wird von der App schwarz. Als App gelten die Einstellungen des iPads.
        UIApplication.shared.isIdleTimerDisabled = s.kiosk
        if s.kiosk && s.motion { presence.start() } else { presence.stop() }
        if !s.kiosk { activity() }
        if wakeChanged { if s.wakeOn { voice.startWake() } else { voice.cancel() } }
        if s.openSetup { activity(); askPin = false; showSetup = true }   // „Einstellungen am Tablet öffnen“ aus Home Control
        reportStatus()
    }

    func toPage(_ state: String, _ heard: String?, _ reply: String?) {
        voiceBusy = state != "idle"
        if voiceBusy { activity() }
        var j: [String: Any] = ["state": state]
        if let heard { j["heard"] = heard }
        if let reply { j["reply"] = reply }
        js("window.hcVoice && hcVoice(\(json(j)))")
    }

    func js(_ code: String) { web?.evaluateJavaScript(code, completionHandler: nil) }
    private func json(_ v: Any) -> String {
        guard let d = try? JSONSerialization.data(withJSONObject: v, options: [.fragmentsAllowed]) else { return "null" }
        return String(decoding: d, as: UTF8.self)
    }

    // MARK: Bildschirm
    /// Jemand ist da (Berührung, Bewegung, Sprache) → hell, Uhr für „schwarz nach …“ neu starten.
    func activity() {
        lastActive = Date()
        guard asleep else { return }
        asleep = false
        currentScreen?.brightness = brightness
        js("window.hcSleep && hcSleep(false)")
    }
    private func checkSleep() {
        guard settings.kiosk, !asleep, !voiceBusy, !showSetup, !askPin, Date().timeIntervalSince(lastActive) > settings.screenOff else { return }
        brightness = currentScreen?.brightness ?? brightness
        asleep = true
        currentScreen?.brightness = 0   // schwarz, aber Kamera und Mikrofon laufen weiter
        js("window.hcSleep && hcSleep(true)")
    }

    // MARK: Sperre + Stand
    /// Oben links lange drücken: ohne Kiosk direkt in die Einstellungen, mit Kiosk erst die Admin-PIN.
    func openSettingsGuarded() {
        activity()
        if settings.kiosk { askPin = true } else { showSetup = true }
    }
    var kioskState: String { UIAccessibility.isGuidedAccessEnabled ? "owner" : "off" }

    /// Home Control zeigen, ob das Aktivierungswort geht und ob „Geführter Zugriff“ läuft (bei Änderung oder alle 10 Minuten).
    func reportStatus() {
        js("window.hcHint && hcHint(\(json(voice.wakeProblem)))")
        let key = "\(voice.state)/\(kioskState)"
        guard key != lastStatus || Date().timeIntervalSince(lastStatusAt) > 600 else { return }
        lastStatus = key; lastStatusAt = Date()
        let v = voice.state, k = kioskState
        Task { do { try await TabletAPI.status(voice: v, kiosk: k) } catch { lastStatus = "" } }
    }

    func setupDone() {
        showSetup = false
        if let url = TabletConfig.dashboardURL() { web?.load(URLRequest(url: url)) }
        Task { await started() }
    }
}

struct RootView: View {
    @ObservedObject var model: TabletModel
    var body: some View {
        ZStack(alignment: .topLeading) {
            Color(red: 0.07, green: 0.06, blue: 0.05).ignoresSafeArea()
            if model.showSetup {
                SetupView(model: model)
            } else {
                WebDashboard(model: model).ignoresSafeArea()
                // Versteckter Zugang zu den Einstellungen: oben links 2 Sekunden gedrückt halten
                Color.clear.frame(width: 80, height: 80).contentShape(Rectangle())
                    .onLongPressGesture(minimumDuration: 2) { model.openSettingsGuarded() }
            }
            if model.asleep { Color.black.ignoresSafeArea().onTapGesture { model.activity() } }
        }
        .task { await model.started() }
        .sheet(isPresented: $model.askPin) { PinSheet(model: model) }
        .onReceive(NotificationCenter.default.publisher(for: UIAccessibility.guidedAccessStatusDidChangeNotification)) { _ in model.reportStatus() }
    }
}

/// Die Oberfläche ist die Seite /tablet von Home Control – dieselbe wie auf Android.
struct WebDashboard: UIViewRepresentable {
    let model: TabletModel

    func makeCoordinator() -> Coordinator { Coordinator(model: model) }

    func makeUIView(context: Context) -> WKWebView {
        let ucc = WKUserContentController()
        let bridge = """
        window.HCTablet = (function () {
          const post = (fn, arg) => window.webkit.messageHandlers.hc.postMessage({ fn: fn, arg: arg == null ? "" : String(arg) });
          return { listen: () => post("listen"), stopListening: () => post("stopListening"), activity: () => post("activity"), setConfig: (j) => post("setConfig", j) };
        })();
        document.addEventListener("touchstart", () => window.HCTablet.activity(), { passive: true });
        """
        ucc.addUserScript(WKUserScript(source: bridge, injectionTime: .atDocumentStart, forMainFrameOnly: true))
        ucc.add(context.coordinator, name: "hc")
        let cfg = WKWebViewConfiguration()
        cfg.userContentController = ucc
        cfg.allowsInlineMediaPlayback = true
        cfg.mediaTypesRequiringUserActionForPlayback = []
        let w = WKWebView(frame: .zero, configuration: cfg)
        w.isOpaque = false
        w.backgroundColor = UIColor(red: 0.07, green: 0.06, blue: 0.05, alpha: 1)
        w.scrollView.contentInsetAdjustmentBehavior = .never
        w.scrollView.bounces = false
        w.navigationDelegate = context.coordinator
        #if DEBUG
        if #available(iOS 16.4, *) { w.isInspectable = true }
        #endif
        model.web = w
        if let url = TabletConfig.dashboardURL() { w.load(URLRequest(url: url)) }
        return w
    }
    func updateUIView(_ uiView: WKWebView, context: Context) {}

    final class Coordinator: NSObject, WKScriptMessageHandler, WKNavigationDelegate {
        let model: TabletModel
        init(model: TabletModel) { self.model = model }

        func userContentController(_ c: WKUserContentController, didReceive m: WKScriptMessage) {
            guard let b = m.body as? [String: Any], let fn = b["fn"] as? String else { return }
            model.bridge(fn, b["arg"] as? String ?? "")
        }
        func webView(_ w: WKWebView, didFailProvisionalNavigation n: WKNavigation!, withError e: Error) { offline(w, e) }
        func webView(_ w: WKWebView, didFail n: WKNavigation!, withError e: Error) { offline(w, e) }

        private func offline(_ w: WKWebView, _ e: Error) {
            if (e as NSError).code == NSURLErrorCancelled { return }
            let why = e.localizedDescription.replacingOccurrences(of: "<", with: "")
            w.loadHTMLString("""
            <html><meta name="viewport" content="width=device-width"><body style="background:#120f0d;color:#f4efe9;font-family:-apple-system;display:flex;align-items:center;justify-content:center;height:100vh;text-align:center">
            <div><h1 style="font-weight:300">Home Control nicht erreichbar</h1><p style="color:#a59a90">Ich versuche es gleich noch einmal …<br><small>\(why)</small></p>
            <p style="color:#a59a90">Einstellungen: oben links 2 Sekunden gedrückt halten (PIN oder App-Passwort).</p></div></body></html>
            """, baseURL: nil)
            DispatchQueue.main.asyncAfter(deadline: .now() + 15) { [weak self] in
                guard let self, !self.model.showSetup, let url = TabletConfig.dashboardURL() else { return }
                w.load(URLRequest(url: url))
            }
        }
    }
}
