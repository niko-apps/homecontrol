//  Home Control – © 2026 Niko.T (github.com/niko-apps) · MIT-Lizenz
import SwiftUI
import WebKit

/// Öffnet die Einstellungs-Webseite des Home-Control-Add-ons (…/admin) direkt in der App –
/// zu Hause übers WLAN, unterwegs über Tailscale. Das App-Passwort wird automatisch mitgegeben.
struct ServerSettingsView: View {
    @Environment(\.dismiss) private var dismiss
    @State private var reloadID = UUID()

    var body: some View {
        NavigationStack {
            Group {
                if let url = HCConfig.url(scheme: "http", path: "/admin") {
                    AdminWebView(url: url, token: HCConfig.apiSecret).id(reloadID)
                } else {
                    ContentUnavailableView("Noch nicht eingerichtet",
                                           systemImage: "slider.horizontal.3",
                                           description: Text("Bitte zuerst die Adresse des Home-Control-Servers in den Einstellungen eintragen."))
                }
            }
            .navigationTitle("Server-Einstellungen")
            .navigationBarTitleDisplayMode(.inline)
            .toolbar {
                ToolbarItem(placement: .topBarLeading) {
                    Button { reloadID = UUID() } label: { Image(systemName: "arrow.clockwise") }
                        .accessibilityLabel("Neu laden")
                }
                ToolbarItem(placement: .topBarTrailing) { Button("Fertig") { dismiss() } }
            }
        }
    }
}

private struct AdminWebView: UIViewRepresentable {
    let url: URL
    let token: String

    func makeUIView(context: Context) -> WKWebView {
        let config = WKWebViewConfiguration()
        config.websiteDataStore = .nonPersistent()      // nichts bleibt im Browser-Speicher liegen
        // Passwort vor dem Laden in den Sitzungsspeicher der Seite legen (nicht in die Adresse).
        let quoted = (try? String(data: JSONSerialization.data(withJSONObject: [token]), encoding: .utf8)) ?? "[\"\"]"
        let script = "sessionStorage.setItem('hc_token', \(quoted)[0]);"
        config.userContentController.addUserScript(
            WKUserScript(source: script, injectionTime: .atDocumentStart, forMainFrameOnly: true))
        let view = WKWebView(frame: .zero, configuration: config)
        // Undurchsichtig und ohne animierten Hintergrund dahinter: sonst ruckelt das Scrollen.
        view.isOpaque = true
        let bg = UIColor { $0.userInterfaceStyle == .dark ? UIColor(red: 0.07, green: 0.075, blue: 0.094, alpha: 1) : UIColor(red: 0.95, green: 0.95, blue: 0.97, alpha: 1) }
        view.backgroundColor = bg
        view.scrollView.backgroundColor = bg
        view.scrollView.decelerationRate = .normal
        view.scrollView.keyboardDismissMode = .interactive
        view.load(URLRequest(url: url))
        return view
    }

    func updateUIView(_ view: WKWebView, context: Context) {}
}
