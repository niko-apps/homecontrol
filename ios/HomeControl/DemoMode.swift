//  Home Control – © 2026 Niko.T (github.com/niko-apps) · MIT-Lizenz
import AVFoundation
import Foundation

/// Demo-Modus: Die App lässt sich ohne eigenen Mac, Home Assistant oder Schlüssel ausprobieren.
/// Gedacht für Apples App-Prüfung und für Neugierige. Es wird nichts geschaltet und nichts gesendet.∫
enum DemoMode {
    static let lockID = "lock.demo_haustuer"
    static var lockName: String { String(localized: "Haustür (Demo)") }

    /// Demo-Räume: feste ID, Suchwörter (Deutsch + Englisch) und angezeigter Name (lokalisiert).
    private struct Room {
        let id: String
        let keywords: [String]
        var name: String {
            switch id {
            case "wohnzimmer": String(localized: "Wohnzimmer")
            case "kueche": String(localized: "Küche")
            default: String(localized: "Flur")
            }
        }
    }

    private static let rooms = [
        Room(id: "wohnzimmer", keywords: ["wohnzimmer", "living"]),
        Room(id: "kueche", keywords: ["küche", "kueche", "kitchen"]),
        Room(id: "flur", keywords: ["flur", "hallway", "hall"]),
    ]
    private static var lights = ["wohnzimmer": true, "kueche": false, "flur": false]

    static func reply(to message: String) -> String {
        let m = message.lowercased()
        let room = rooms.first { $0.keywords.contains { m.contains($0) } }
        if m.contains("aus") || m.contains("off"), let room {
            lights[room.id] = false
            return String(localized: "Erledigt – das Licht \(room.name) ist jetzt aus. (Demo)")
        }
        if m.contains(" an") || m.contains("ein") || m.contains("on"), let room {
            lights[room.id] = true
            return String(localized: "Erledigt – das Licht \(room.name) ist jetzt an. (Demo)")
        }
        if m.contains("licht") || m.contains("light") || m.contains("lamp") {
            let on = rooms.filter { lights[$0.id] == true }.map(\.name).sorted()
            let names = on.joined(separator: ", ")
            return on.isEmpty ? String(localized: "Alle Lichter sind aus. (Demo)") : String(localized: "An sind: \(names). (Demo)")
        }
        if m.contains("tür") || m.contains("schloss") || m.contains("door") || m.contains("lock") {
            return String(localized: "Die Haustür ist abgeschlossen. Öffnen geht nur über den Knopf mit Face ID. (Demo)")
        }
        return String(localized: "Ich bin Home Control im Demo-Modus. Probier z. B. „Welche Lichter sind an?“ oder „Mach das Licht in der Küche an“. Mit deinem eigenen Home-Control-Server steuere ich echte Geräte über Home Assistant.")
    }

    static var callText: String {
        String(localized: "Hallo, hier ist Home Control. Das ist ein Demo-Anruf. Wenn du nicht zu Hause bist und noch ein Licht brennt, rufe ich dich so an, und du kannst mir einfach sagen, was ich ausschalten soll. Tschüss!")
    }
}

/// Spricht im Demo-Anruf einen festen Text (statt Live-Verbindung zum Mac).
/// @unchecked Sendable: Der Sprach-Synthesizer selbst ist nicht „Sendable“; benutzt wird er nur vom Haupt-Thread
/// (Anruf-Ablauf), die Rückmeldung am Ende wird ebenfalls auf den Haupt-Thread gelegt.
final class DemoSpeaker: NSObject, AVSpeechSynthesizerDelegate, @unchecked Sendable {
    static let shared = DemoSpeaker()
    nonisolated(unsafe) private let synth = AVSpeechSynthesizer()
    private var onDone: (() -> Void)?

    func speak(_ text: String, done: @escaping () -> Void) {
        onDone = done
        synth.delegate = self
        synth.usesApplicationAudioSession = true
        let u = AVSpeechUtterance(string: text)
        // Stimme in der Sprache, in der die App gerade läuft (passt zum lokalisierten Text).
        let lang = Bundle.main.preferredLocalizations.first ?? "de"
        let current = AVSpeechSynthesisVoice.currentLanguageCode()
        u.voice = AVSpeechSynthesisVoice(language: current.hasPrefix(lang) ? current : (lang == "de" ? "de-DE" : lang))
        synth.speak(u)
    }

    func stop() {
        onDone = nil
        synth.stopSpeaking(at: .immediate)
    }

    func speechSynthesizer(_ synthesizer: AVSpeechSynthesizer, didFinish utterance: AVSpeechUtterance) {
        DispatchQueue.main.async {
            let cb = self.onDone
            self.onDone = nil
            DispatchQueue.main.asyncAfter(deadline: .now() + 0.8) { cb?() }
        }
    }
}
