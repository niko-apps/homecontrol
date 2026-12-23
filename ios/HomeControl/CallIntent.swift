//  Home Control – © 2026 Niko.T (github.com/niko-apps) · MIT-Lizenz
import AppIntents

/// „Hey Siri, ruf Home Control an“: Home Control ruft sofort zurück (normaler Anruf über das Relay).
struct CallHomeControlIntent: AppIntent {
    static let title: LocalizedStringResource = "Home Control anrufen"
    static let description = IntentDescription("Home Control ruft dich sofort an, dann kannst du sprechen.")
    static let openAppWhenRun = false

    func perform() async throws -> some IntentResult & ProvidesDialog {
        await HCConfig.ensureRoute()
        guard let req = HCConfig.request("/voip/test", method: "POST", json: ["kind": "on_request", "phone_id": HCConfig.phoneID]) else {
            return .result(dialog: "Home Control ist noch nicht eingerichtet. Öffne die App und trag die Adresse ein.")
        }
        do {
            let (data, resp) = try await URLSession.shared.data(for: req)
            let json = (try? JSONSerialization.jsonObject(with: data) as? [String: Any]) ?? [:]
            if (resp as? HTTPURLResponse)?.statusCode == 200, json["sent"] as? Bool == true {
                return .result(dialog: "Home Control ruft dich gleich an.")
            }
            return .result(dialog: "Das hat nicht geklappt. Ist dein iPhone in Home Control für Anrufe angemeldet?")
        } catch {
            return .result(dialog: "Ich erreiche Home Control gerade nicht.")
        }
    }
}

struct HomeControlShortcuts: AppShortcutsProvider {
    static var appShortcuts: [AppShortcut] {
        AppShortcut(intent: CallHomeControlIntent(),
                    phrases: ["Ruf \(.applicationName) an", "\(.applicationName) anrufen", "Call \(.applicationName)"],
                    shortTitle: "Anrufen", systemImageName: "phone.fill")
    }
}
