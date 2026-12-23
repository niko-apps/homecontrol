//  Home Control – © 2026 Niko.T (github.com/niko-apps) · MIT-Lizenz
import Foundation

/// Speichert den Chat-Verlauf auf dem iPhone und entscheidet, wann ein neues Gespräch beginnt.
enum ChatStore {
    static let clearKey = "hc_chat_clear_minutes"   // 0 = nie automatisch leeren
    private static let messagesKey = "hc_chat_messages"
    private static let lastKey = "hc_chat_last"

    /// Auswahl in den Einstellungen (Minuten).
    static let options: [(minutes: Int, title: String)] = [
        (15, String(localized: "15 Minuten")), (30, String(localized: "30 Minuten")), (60, String(localized: "1 Stunde")),
        (240, String(localized: "4 Stunden")), (1440, String(localized: "1 Tag")), (4320, String(localized: "3 Tage")), (10080, String(localized: "7 Tage")),
        (0, String(localized: "Nie")),
    ]

    static func load() -> [(String, String)] {
        guard let raw = UserDefaults.standard.array(forKey: messagesKey) as? [[String]] else { return [] }
        let list = raw.compactMap { $0.count == 2 ? ($0[0], $0[1]) : nil }
        let minutes = UserDefaults.standard.object(forKey: clearKey) as? Int ?? 30
        return isExpired(minutes: minutes) ? [] : list
    }

    static func save(_ messages: [(String, String)]) {
        let d = UserDefaults.standard
        if messages.isEmpty {
            d.removeObject(forKey: messagesKey)
            d.removeObject(forKey: lastKey)
            return
        }
        d.set(messages.suffix(60).map { [$0.0, $0.1] }, forKey: messagesKey)
        d.set(Date().timeIntervalSince1970, forKey: lastKey)
    }

    static func isExpired(minutes: Int) -> Bool {
        guard minutes > 0 else { return false }
        let last = UserDefaults.standard.double(forKey: lastKey)
        guard last > 0 else { return false }
        return Date().timeIntervalSince1970 - last > Double(minutes) * 60
    }
}
