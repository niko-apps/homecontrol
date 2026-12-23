//  Home Control Tablet (iPad) – © 2026 Niko.T (github.com/niko-apps) · MIT-Lizenz
import Foundation
import UIKit

/// Was das iPad sich merkt (Adresse, Passwort, eigene Kennung) – und was Home Control vorgibt (Aktivierungswort, Bildschirm-Zeit …).
enum TabletConfig {
    private static let d = UserDefaults.standard

    static var host: String {
        get { d.string(forKey: "hc_tab_host") ?? "" }
        set { d.set(newValue.trimmingCharacters(in: .whitespaces), forKey: "hc_tab_host") }
    }
    static var port: Int {
        get { d.object(forKey: "hc_tab_port") as? Int ?? 8000 }
        set { d.set(newValue, forKey: "hc_tab_port") }
    }
    static var secret: String {
        get { d.string(forKey: "hc_tab_secret") ?? "" }
        set { d.set(newValue.trimmingCharacters(in: .whitespaces), forKey: "hc_tab_secret") }
    }
    static var name: String {
        get { d.string(forKey: "hc_tab_name") ?? UIDevice.current.name }
        set { d.set(newValue.trimmingCharacters(in: .whitespaces), forKey: "hc_tab_name") }
    }
    static var deviceId: String {
        if let id = d.string(forKey: "hc_tab_id") { return id }
        let id = "tab-" + UUID().uuidString.lowercased()
        d.set(id, forKey: "hc_tab_id")
        return id
    }

    static var isConfigured: Bool { !host.isEmpty && !secret.isEmpty }
    static var baseURL: String { "http://\(host):\(port)" }
    static func dashboardURL() -> URL? {
        let enc = { (s: String) in s.addingPercentEncoding(withAllowedCharacters: .alphanumerics) ?? s }
        return URL(string: "\(baseURL)/tablet#token=\(enc(secret))&id=\(enc(deviceId))")
    }
    static var appVersion: String { Bundle.main.infoDictionary?["CFBundleShortVersionString"] as? String ?? "" }
}

/// Einstellungen aus Home Control (Einstellungen → Wand-Tablets); Standardwerte, bis die Seite sie geschickt hat.
struct ServerSettings {
    var wakeWord = "Hey Jarvis"
    var wakeOn = true
    var screenOff: TimeInterval = 120
    var motion = true
    var speak = true
    var kiosk = true
    var pinSet = false
    var openSetup = false

    init() {}
    init(json: String) {
        guard let data = json.data(using: .utf8), let j = (try? JSONSerialization.jsonObject(with: data)) as? [String: Any] else { return }
        let w = (j["wakeWord"] as? String ?? "").trimmingCharacters(in: .whitespaces)
        wakeWord = w.isEmpty ? "Hey Jarvis" : w
        wakeOn = j["wakeOn"] as? Bool ?? true
        screenOff = min(7200, max(15, (j["screenOffMin"] as? Double ?? 2) * 60))
        motion = j["motion"] as? Bool ?? true
        speak = j["speak"] as? Bool ?? true
        kiosk = j["kiosk"] as? Bool ?? true
        pinSet = j["pinSet"] as? Bool ?? false
        openSetup = j["openSetup"] as? Bool ?? false
    }
}

enum TabletError: LocalizedError {
    case message(String)
    case offline
    var errorDescription: String? {
        switch self {
        case .message(let m): return m
        case .offline: return "Home Control ist nicht erreichbar."
        }
    }
}

/// Kleine Verbindung zum Server: Anmelden, PIN prüfen, Stand melden, Sprachbefehle schicken. Die Oberfläche selbst ist eine Webseite.
enum TabletAPI {
    private static let session: URLSession = {
        let c = URLSessionConfiguration.default
        c.timeoutIntervalForRequest = 60
        return URLSession(configuration: c)
    }()

    @discardableResult
    static func post(_ path: String, _ body: [String: Any]) async throws -> [String: Any] {
        guard let url = URL(string: TabletConfig.baseURL + path) else { throw TabletError.message("Adresse ungültig") }
        var r = URLRequest(url: url)
        r.httpMethod = "POST"
        r.setValue("application/json", forHTTPHeaderField: "content-type")
        r.setValue(TabletConfig.secret, forHTTPHeaderField: "x-homecontrol-token")
        r.setValue(TabletConfig.deviceId, forHTTPHeaderField: "x-homecontrol-phone")
        r.httpBody = try JSONSerialization.data(withJSONObject: body)
        let data: Data
        let resp: URLResponse
        do { (data, resp) = try await session.data(for: r) } catch { throw TabletError.offline }
        let j = (try? JSONSerialization.jsonObject(with: data)) as? [String: Any] ?? [:]
        let code = (resp as? HTTPURLResponse)?.statusCode ?? 0
        if code == 401 { throw TabletError.message("Passwort falsch") }
        if !(200..<300).contains(code) { throw TabletError.message(j["detail"] as? String ?? j["error"] as? String ?? "Fehler \(code)") }
        return j
    }

    /// Als Wand-Tablet anmelden (Person und Raum legt man in Home Control fest).
    static func register() async throws {
        try await post("/voip/register", ["phone_id": TabletConfig.deviceId, "phone_name": TabletConfig.name, "platform": "ios", "kind": "tablet"])
    }
    /// Admin-PIN prüfen – verglichen wird nur in Home Control, das iPad kennt die PIN nicht.
    static func unlock(_ pin: String) async throws { try await post("/tablet/unlock", ["pin": pin]) }
    /// Melden, was das iPad kann (Home Control zeigt es unter Einstellungen → Wand-Tablets).
    static func status(voice: String, kiosk: String) async throws {
        try await post("/tablet/status", ["voice": voice, "kiosk": kiosk, "platform": "ipad", "app": TabletConfig.appVersion])
    }
    /// Gesprochener Satz → Antwort als Text.
    static func assist(_ text: String, history: [(String, String)]) async throws -> String {
        let h = history.suffix(8).map { ["role": $0.0, "text": $0.1] }
        return try await post("/tablet/assist", ["text": text, "history": h])["reply"] as? String ?? ""
    }
}
