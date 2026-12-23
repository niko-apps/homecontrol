//  Home Control Tablet (iPad) – © 2026 Niko.T (github.com/niko-apps) · MIT-Lizenz
import AVFoundation
import Foundation
import Speech

/// Sprache am Wand-iPad.
///  • Wartet auf das Aktivierungswort (frei wählbar) – nur wenn die Spracherkennung direkt auf dem iPad läuft.
///    Sonst ginge alles, was im Raum gesprochen wird, an Apple; dann geht nur der Mikrofon-Knopf.
///  • Danach den Befehl hören, an Home Control schicken, Antwort zeigen und vorlesen.
/// `ui(state, heard, reply)` meldet den Zustand an die Seite: listening, thinking, speaking, done, idle.
final class Voice: NSObject, AVSpeechSynthesizerDelegate {
    private enum Mode { case off, wake, command, busy }

    private let ui: (String, String?, String?) -> Void
    private let onWake: () -> Void
    private let recognizer = SFSpeechRecognizer(locale: Locale(identifier: "de-DE"))
    private let engine = AVAudioEngine()
    private let synth = AVSpeechSynthesizer()
    private var request: SFSpeechAudioBufferRecognitionRequest?
    private var task: SFSpeechRecognitionTask?
    private var mode = Mode.off
    private var generation = 0
    private var lastText = ""
    private var fromWakeWord = false
    private var silenceTimer: Timer?
    private var restartTimer: Timer?
    private var giveUpTimer: Timer?
    private var history: [(String, String)] = []
    private(set) var authorized = false

    var settings = ServerSettings()

    init(ui: @escaping (String, String?, String?) -> Void, onWake: @escaping () -> Void) {
        self.ui = ui
        self.onWake = onWake
        super.init()
        synth.delegate = self
    }

    /// Für Home Control: offline (Aktivierungswort geht), online (Sprachpaket fehlt), none (keine Spracherkennung/kein Zugriff).
    var state: String {
        guard authorized, let r = recognizer, r.isAvailable else { return "none" }
        return r.supportsOnDeviceRecognition ? "offline" : "online"
    }
    var wakeProblem: String {
        state == "online" ? "Für das Aktivierungswort fehlt auf diesem iPad die deutsche Spracherkennung auf dem Gerät. Admin: iPad-Einstellungen → Allgemein → Tastatur → Diktierfunktion an und Sprache Deutsch (lädt das Paket). Bis dahin: Mikrofon-Knopf." : ""
    }

    /// Mikrofon und Spracherkennung erlauben lassen (einmalig).
    func requestAccess() async {
        let speech = await withCheckedContinuation { (c: CheckedContinuation<Bool, Never>) in
            SFSpeechRecognizer.requestAuthorization { c.resume(returning: $0 == .authorized) }
        }
        let mic: Bool
        if #available(iOS 17, *) {
            mic = await AVAudioApplication.requestRecordPermission()
        } else {   // iPadOS 16 (ältere iPads)
            mic = await withCheckedContinuation { (c: CheckedContinuation<Bool, Never>) in
                AVAudioSession.sharedInstance().requestRecordPermission { c.resume(returning: $0) }
            }
        }
        authorized = speech && mic
    }

    // MARK: - Steuerung

    func startWake() {
        guard authorized, settings.wakeOn, state == "offline" else { if mode == .wake { stopAudio(); mode = .off }; return }
        guard mode == .off || mode == .wake else { return }
        mode = .wake
        listen(onDevice: true)
    }

    func startCommand() {
        guard authorized, let r = recognizer, r.isAvailable else {
            ui("done", "", "Die Spracherkennung ist nicht erlaubt oder nicht verfügbar. Bitte in den iPad-Einstellungen Mikrofon und Spracherkennung für „Home Control Tablet“ erlauben.")
            finishLater(); return
        }
        synth.stopSpeaking(at: .immediate)
        mode = .command
        fromWakeWord = false
        onWake()
        ui("listening", nil, nil)
        listen(onDevice: state == "offline")
        armGiveUp()
    }

    func cancel() {
        synth.stopSpeaking(at: .immediate)
        stopAudio()
        mode = .off
        ui("idle", nil, nil)
        DispatchQueue.main.asyncAfter(deadline: .now() + 0.4) { [weak self] in self?.startWake() }
    }

    func stop() { stopAudio(); synth.stopSpeaking(at: .immediate); mode = .off }

    // MARK: - Zuhören

    private func listen(onDevice: Bool) {
        stopAudio()
        guard let recognizer else { return }
        generation += 1
        let gen = generation
        lastText = ""
        do {
            let s = AVAudioSession.sharedInstance()
            try s.setCategory(.playAndRecord, mode: .default, options: [.defaultToSpeaker, .allowBluetoothA2DP])
            try s.setActive(true)
        } catch { return }
        let req = SFSpeechAudioBufferRecognitionRequest()
        req.shouldReportPartialResults = true
        req.requiresOnDeviceRecognition = onDevice
        req.taskHint = .search
        request = req
        let input = engine.inputNode
        let format = input.outputFormat(forBus: 0)
        guard format.sampleRate > 0 else { return }   // kein Mikrofon (z. B. Simulator ohne Eingang)
        input.removeTap(onBus: 0)
        input.installTap(onBus: 0, bufferSize: 1024, format: format) { buf, _ in req.append(buf) }
        engine.prepare()
        do { try engine.start() } catch { return }
        task = recognizer.recognitionTask(with: req) { [weak self] result, error in
            DispatchQueue.main.async { self?.handle(result: result, error: error, gen: gen) }
        }
        // Apple beendet eine Erkennung nach etwa einer Minute – beim Warten aufs Aktivierungswort vorher neu starten
        restartTimer?.invalidate()
        if mode == .wake {
            restartTimer = Timer.scheduledTimer(withTimeInterval: 50, repeats: false) { [weak self] _ in
                Task { @MainActor in if self?.mode == .wake { self?.listen(onDevice: true) } }
            }
        }
    }

    private func handle(result: SFSpeechRecognitionResult?, error: Error?, gen: Int) {
        guard gen == generation else { return }
        if let text = result?.bestTranscription.formattedString, text != lastText {
            lastText = text
            switch mode {
            case .wake:
                if Wake.find(in: text, word: settings.wakeWord) != nil {
                    mode = .command
                    fromWakeWord = true
                    onWake()
                    ui("listening", Wake.after(text, word: settings.wakeWord), nil)
                    armSilence(); armGiveUp()
                }
            case .command:
                ui("listening", fromWakeWord ? Wake.after(text, word: settings.wakeWord) : text, nil)
                armSilence()
            default: break
            }
        }
        if error != nil || result?.isFinal == true {
            if mode == .wake { DispatchQueue.main.asyncAfter(deadline: .now() + 0.3) { [weak self] in if self?.mode == .wake { self?.listen(onDevice: true) } } }
            else if mode == .command { commandDone() }
        }
    }

    /// 1,5 Sekunden Ruhe nach dem letzten Wort = Befehl fertig.
    private func armSilence() {
        silenceTimer?.invalidate()
        silenceTimer = Timer.scheduledTimer(withTimeInterval: 1.5, repeats: false) { [weak self] _ in Task { @MainActor in self?.commandDone() } }
    }
    /// Nach 8 Sekunden ohne Befehl aufgeben.
    private func armGiveUp() {
        giveUpTimer?.invalidate()
        giveUpTimer = Timer.scheduledTimer(withTimeInterval: 8, repeats: false) { [weak self] _ in Task { @MainActor in self?.commandDone() } }
    }

    private func commandDone() {
        guard mode == .command else { return }
        silenceTimer?.invalidate(); giveUpTimer?.invalidate()
        let text = (fromWakeWord ? Wake.after(lastText, word: settings.wakeWord) : lastText).trimmingCharacters(in: .whitespacesAndNewlines)
        stopAudio()
        if text.isEmpty { ui("done", "", "Ich habe nichts gehört."); finishLater(); return }
        mode = .busy
        send(text)
    }

    private func send(_ text: String) {
        ui("thinking", text, "")
        Task {
            let reply: String
            do { reply = try await TabletAPI.assist(text, history: history) } catch { reply = "Das hat nicht geklappt: \(error.localizedDescription)" }
            history.append(("user", text)); history.append(("assistant", reply))
            if history.count > 12 { history.removeFirst(history.count - 12) }
            if settings.speak && !reply.isEmpty {
                ui("speaking", text, reply)
                let u = AVSpeechUtterance(string: reply.replacingOccurrences(of: "[*_#`]", with: "", options: .regularExpression))
                u.voice = AVSpeechSynthesisVoice(language: "de-DE")
                synth.speak(u)
            } else { ui("done", text, reply); finishLater() }
        }
    }

    nonisolated func speechSynthesizer(_ s: AVSpeechSynthesizer, didFinish u: AVSpeechUtterance) {
        Task { @MainActor in self.ui("done", nil, nil); self.finishLater() }
    }

    private func finishLater() {
        mode = .off
        DispatchQueue.main.asyncAfter(deadline: .now() + 3.5) { [weak self] in
            guard let self, self.mode == .off else { return }
            self.ui("idle", nil, nil)
            self.startWake()
        }
    }

    private func stopAudio() {
        restartTimer?.invalidate()
        generation += 1
        task?.cancel(); task = nil
        request?.endAudio(); request = nil
        if engine.isRunning { engine.stop() }
        engine.inputNode.removeTap(onBus: 0)
    }
}

/// Aktivierungswort im Gesagten finden – Groß/klein, Satzzeichen und kleine Hörfehler („Hey Jarvis“ ↔ „hey jarvis“) egal.
enum Wake {
    static func norm(_ s: String) -> [String] {
        let f = s.lowercased().folding(options: .diacriticInsensitive, locale: Locale(identifier: "de_DE"))
        return f.map { $0.isLetter || $0.isNumber ? $0 : " " }.reduce(into: "") { $0.append($1) }.split(separator: " ").map(String.init)
    }
    static func find(in text: String, word: String) -> Int? {
        let w = norm(word), t = norm(text)
        guard !w.isEmpty, t.count >= w.count else { return nil }
        for i in 0...(t.count - w.count) where w.indices.allSatisfy({ close(t[i + $0], w[$0]) }) { return i }
        return nil
    }
    /// Was nach dem Aktivierungswort gesagt wurde („Hey Jarvis, Licht an“ → „Licht an“).
    static func after(_ text: String, word: String) -> String {
        guard let at = find(in: text, word: word) else { return "" }
        let parts = text.split(whereSeparator: { $0 == " " })
        return parts.dropFirst(at + norm(word).count).joined(separator: " ").trimmingCharacters(in: CharacterSet(charactersIn: " ,."))
    }
    private static func close(_ a: String, _ b: String) -> Bool {
        if a == b { return true }
        let tol = b.count >= 6 ? 2 : b.count >= 4 ? 1 : 0
        return tol > 0 && lev(Array(a), Array(b)) <= tol
    }
    private static func lev(_ a: [Character], _ b: [Character]) -> Int {
        var d = Array(0...b.count)
        for i in 1...max(1, a.count) where !a.isEmpty {
            var prev = d[0]; d[0] = i
            for j in stride(from: 1, through: b.count, by: 1) {
                let t = d[j]
                d[j] = min(d[j] + 1, d[j - 1] + 1, prev + (a[i - 1] == b[j - 1] ? 0 : 1))
                prev = t
            }
        }
        return a.isEmpty ? b.count : d[b.count]
    }
}
