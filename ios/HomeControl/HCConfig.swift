//  Home Control – © 2026 Niko.T (github.com/niko-apps) · MIT-Lizenz
import Foundation
import Security

/// Alle Werte, die früher fest im Code standen (IP, Port, Passwort, Türschloss …),
/// trägt jetzt jeder Nutzer in der App unter Einstellungen ein.
/// Normale Werte liegen in UserDefaults, das Passwort im iOS-Schlüsselbund.
enum HCConfig {
    private static let d = UserDefaults.standard

    enum ConnectionMode: String, CaseIterable, Identifiable {
        case auto, local, remote
        var id: String { rawValue }
    }

    /// Vorbereitet für später: App Store-Version (Push über Relay) oder selbst gebaut (eigener .p8).
    enum PushMode: String, CaseIterable, Identifiable {
        case ownKey, relay
        var id: String { rawValue }
    }

    static var localHost: String {
        get { d.string(forKey: "hc_local_host") ?? "" }
        set { d.set(bareHost(newValue), forKey: "hc_local_host") }
    }

    static var remoteHost: String {
        get { d.string(forKey: "hc_remote_host") ?? "" }
        set { d.set(bareHost(newValue), forKey: "hc_remote_host") }
    }

    /// „http://192.168.1.5:8000/“ → „192.168.1.5“: Wer die ganze Adresse einfügt, soll sich trotzdem verbinden können.
    static func bareHost(_ text: String) -> String {
        let t = text.trimmingCharacters(in: .whitespacesAndNewlines)
        guard t.contains("://") || t.contains("/") || t.contains(":") else { return t }
        return URLComponents(string: t.contains("://") ? t : "http://" + t)?.host ?? t
    }

    /// Die Adresse für unterwegs steht einmal in Home Control (Einstellungen → Adressen) und gilt für alle iPhones.
    static func takeRemote(from answer: [String: Any]?) {
        guard let r = answer?["remote"] as? [String: Any], let host = r["host"] as? String, !host.isEmpty,
              r["https"] as? Bool != true, (r["port"] as? Int ?? port) == port else { return }
        if remoteHost != host { remoteHost = host }
    }

    static var port: Int {
        get { let p = d.integer(forKey: "hc_port"); return p == 0 ? 8000 : p }
        set { d.set(newValue, forKey: "hc_port") }
    }

    static var connectionMode: ConnectionMode {
        // Neuer Schlüssel: bisher gespeichertes „Zuhause“ war meist nur der alte Standard → jetzt Automatisch.
        get { ConnectionMode(rawValue: d.string(forKey: "hc_conn_mode2") ?? "") ?? .auto }
        set { d.set(newValue.rawValue, forKey: "hc_conn_mode2") }
    }

    /// Automatik: true = Mac zu Hause nicht erreichbar, Tailscale-Adresse benutzen.
    nonisolated(unsafe) static var autoRemote = false
    nonisolated(unsafe) private static var lastRouteCheck = Date.distantPast

    /// Automatik: kurz prüfen, ob der Mac im Heimnetz antwortet – sonst Tailscale nehmen.
    /// Wird vor Chat, Tür und Anruf aufgerufen; höchstens alle 20 s wirklich geprüft.
    static func ensureRoute(force: Bool = false) async {
        guard connectionMode == .auto, !localHost.isEmpty, !remoteHost.isEmpty else { return }
        if !force, Date().timeIntervalSince(lastRouteCheck) < 20 { return }
        lastRouteCheck = Date()
        var c = URLComponents(); c.scheme = "http"; c.host = localHost; c.port = port; c.path = "/health"
        guard let url = c.url else { return }
        var req = URLRequest(url: url); req.timeoutInterval = 1.5
        let home = (try? await URLSession.shared.data(for: req)) != nil
        autoRemote = !home
        print("[Home Control] Verbindung automatisch:", home ? "Zuhause" : "Unterwegs (Tailscale)")
    }

    /// Standard: App Store-Version (Relay-Adresse eingebaut) → Relay, selbst gebaut → eigener Schlüssel.
    static var pushMode: PushMode {
        get { PushMode(rawValue: d.string(forKey: "hc_push_mode") ?? "") ?? (relayURL.isEmpty ? .ownKey : .relay) }
        set { d.set(newValue.rawValue, forKey: "hc_push_mode") }
    }

    /// Adresse des Push-Relays. Trägt der Herausgeber der App Store-Version in Info.plist (HCRelayURL) ein;
    /// in der Vorlage zum Selbstbauen leer.
    static var relayURL: String {
        (Bundle.main.object(forInfoDictionaryKey: "HCRelayURL") as? String ?? "")
            .trimmingCharacters(in: .whitespacesAndNewlines)
    }

    static var relayDeviceID: String {
        get { d.string(forKey: "hc_relay_device_id") ?? "" }
        set { d.set(newValue, forKey: "hc_relay_device_id") }
    }

    /// Zufälliges Geheimnis dieses iPhones für das Relay (einmal erzeugt, im Schlüsselbund).
    static var relaySecret: String {
        if let s = Keychain.read("hc_relay_secret"), !s.isEmpty { return s }
        var bytes = [UInt8](repeating: 0, count: 32)
        _ = SecRandomCopyBytes(kSecRandomDefault, bytes.count, &bytes)
        let s = bytes.map { String(format: "%02x", $0) }.joined()
        Keychain.write("hc_relay_secret", s)
        return s
    }

    /// Demo-Modus: App ohne eigenen Mac ausprobieren (z. B. für Apples App-Prüfung).
    static var demoMode: Bool {
        get { d.bool(forKey: "hc_demo_mode") }
        set { d.set(newValue, forKey: "hc_demo_mode") }
    }

    static var doorLockID: String {
        get { d.string(forKey: "hc_door_lock_id") ?? "" }
        set { d.set(newValue, forKey: "hc_door_lock_id") }
    }

    static var doorLockName: String {
        get { d.string(forKey: "hc_door_lock_name") ?? "" }
        set { d.set(newValue, forKey: "hc_door_lock_name") }
    }

    /// Zuletzt von iOS gemeldetes VoIP-Token (für erneute Anmeldung nach geänderter Server-Adresse).
    /// Token für normale Mitteilungen (Nachrichten von Home Control während der Ruhezeit).
    static var lastAlertToken: String {
        get { d.string(forKey: "hc_alert_token") ?? "" }
        set { d.set(newValue, forKey: "hc_alert_token") }
    }

    /// Feste, zufällige Kennung dieses iPhones für Home Control (damit Home-Control-Server es wiedererkennt).
    static var phoneID: String {
        if let id = d.string(forKey: "hc_phone_id"), !id.isEmpty { return id }
        let id = UUID().uuidString.lowercased()
        d.set(id, forKey: "hc_phone_id")
        return id
    }

    /// Name dieses iPhones in Home-Control-Server (z. B. „Max“ oder „iPhone von Anna“).
    static var phoneName: String {
        get { d.string(forKey: "hc_phone_name") ?? "" }
        set { d.set(newValue.trimmingCharacters(in: .whitespacesAndNewlines), forKey: "hc_phone_name") }
    }

    /// Person aus Home Assistant, der dieses iPhone gehört (z. B. person.anna) – „Ich bin …“.
    static var personID: String {
        get { d.string(forKey: "hc_person_id") ?? "" }
        set { d.set(newValue, forKey: "hc_person_id") }
    }

    /// Name dieser Person, nur zum Anzeigen.
    static var personName: String {
        get { d.string(forKey: "hc_person_name") ?? "" }
        set { d.set(newValue, forKey: "hc_person_name") }
    }

    /// Mit eigenem Passwort angemeldet: Der Server hat diesem iPhone einen eigenen Zugangsschlüssel gegeben.
    static var hasOwnLogin: Bool { apiSecret.hasPrefix("hcd_") }

    /// Versionsnummer der App, z. B. „1.50 (50)“.
    static var appVersion: String {
        let info = Bundle.main.infoDictionary
        return "\(info?["CFBundleShortVersionString"] as? String ?? "?") (\(info?["CFBundleVersion"] as? String ?? "?"))"
    }

    static var lastVoipToken: String {
        get { d.string(forKey: "hc_voip_token") ?? "" }
        set { d.set(newValue, forKey: "hc_voip_token") }
    }

    static var apiSecret: String {
        get {
            #if DEBUG
            // Nur Simulator-Tests: Passwort per Umgebungsvariable, landet nie in einer App-Store-Version.
            if let t = ProcessInfo.processInfo.environment["HC_TEST_SECRET"], !t.isEmpty { return t }
            #endif
            return Keychain.read("hc_api_secret") ?? ""
        }
        set { Keychain.write("hc_api_secret", newValue) }
    }

    static var activeHost: String {
        switch connectionMode {
        case .local: return localHost
        case .remote: return remoteHost.isEmpty ? localHost : remoteHost
        case .auto:
            if localHost.isEmpty { return remoteHost }
            return autoRemote && !remoteHost.isEmpty ? remoteHost : localHost
        }
    }

    static var isConfigured: Bool { !activeHost.isEmpty || demoMode }

    /// z. B. http://192.168.178.20:8000 – nil, solange keine Adresse eingetragen ist.
    static var serverBaseURL: URL? {
        url(scheme: "http", path: "")
    }

    static func url(scheme: String, path: String, query: [URLQueryItem] = []) -> URL? {
        let host = activeHost
        guard !host.isEmpty else { return nil }
        var c = URLComponents()
        c.scheme = scheme
        c.host = host
        c.port = port
        c.path = path
        if !query.isEmpty { c.queryItems = query }
        return c.url
    }

    /// Fertige Anfrage an den Mac-Server inkl. Passwort-Header.
    static func request(_ path: String, method: String = "GET", json: [String: Any]? = nil) -> URLRequest? {
        guard let url = url(scheme: "http", path: path) else { return nil }
        var req = URLRequest(url: url)
        req.httpMethod = method
        req.timeoutInterval = 20
        if !apiSecret.isEmpty { req.setValue(apiSecret, forHTTPHeaderField: "x-homecontrol-token") }
        req.setValue(phoneID, forHTTPHeaderField: "x-homecontrol-phone")
        if let json {
            req.setValue("application/json", forHTTPHeaderField: "Content-Type")
            req.httpBody = try? JSONSerialization.data(withJSONObject: json)
        }
        return req
    }
}

enum Keychain {
    private static let service = "Home Control"

    static func read(_ key: String) -> String? {
        let q: [String: Any] = [
            kSecClass as String: kSecClassGenericPassword,
            kSecAttrService as String: service,
            kSecAttrAccount as String: key,
            kSecReturnData as String: true,
            kSecMatchLimit as String: kSecMatchLimitOne,
        ]
        var out: AnyObject?
        guard SecItemCopyMatching(q as CFDictionary, &out) == errSecSuccess, let data = out as? Data else { return nil }
        return String(data: data, encoding: .utf8)
    }

    static func write(_ key: String, _ value: String) {
        let base: [String: Any] = [
            kSecClass as String: kSecClassGenericPassword,
            kSecAttrService as String: service,
            kSecAttrAccount as String: key,
        ]
        SecItemDelete(base as CFDictionary)
        guard !value.isEmpty else { return }
        var add = base
        add[kSecValueData as String] = Data(value.utf8)
        // Nach dem ersten Entsperren lesbar – nötig, damit ein Anruf auch bei gesperrtem iPhone klappt.
        add[kSecAttrAccessible as String] = kSecAttrAccessibleAfterFirstUnlock
        SecItemAdd(add as CFDictionary, nil)
    }
}
