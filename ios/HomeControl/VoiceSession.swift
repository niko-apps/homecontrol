//  Home Control – © 2026 Niko.T (github.com/niko-apps) · MIT-Lizenz
import AVFoundation
import Foundation

/// Live-Sprachverbindung zu Home Control über den Mac-Server (/ws/voice -> Gemini Live).
/// Mikrofon:  PCM16 mono 16 kHz  -> Server (binäre Frames)
/// Lautsprecher: PCM16 mono 24 kHz <- Server (binäre Frames)
final class VoiceSession: NSObject {
    static let shared = VoiceSession()

    /// Wird aufgerufen, wenn der Server das Gespräch beendet (Budget, Fehler, Gemini-Ende).
    var onRemoteEnd: ((String) -> Void)?
    /// Mitschrift für die Anruf-Ansicht (wer, Textstück).
    var onTranscript: ((String, String) -> Void)?
    /// Home Control ist mit einer Antwort fertig – die nächste kommt in einen eigenen Kasten.
    var onTurnComplete: (() -> Void)?
    /// Stumm: Mikrofon wird nicht mehr an Home Control gesendet.
    var muted = false

    // Pro Anruf neu erzeugt: eine wiederverwendete Engine bleibt nach Wechsel des Tonwegs
    // (Lautsprecher, Bluetooth, Auto) oder nach einer Unterbrechung oft stumm stehen.
    private var engine = AVAudioEngine()
    private var player = AVAudioPlayerNode()
    /// Alles, was noch nicht hörbar abgespielt wurde. Bleibt bei einem Neustart der Tonausgabe erhalten und wird neu eingereiht.
    private struct Chunk { let id: Int; let buffer: AVAudioPCMBuffer; var generation: Int; var due = Date.distantPast }
    private var queue: [Chunk] = []
    private var generation = 1          // steigt bei jedem Anhalten – alte Rückmeldungen zählen dann nicht mehr
    private var nextChunk = 0
    private var playCursor = Date.distantPast   // bis wann der eingeplante Ton reicht
    private var progressAt = Date()     // wann zuletzt wirklich etwas abgespielt wurde
    private var playedFrames = 0        // hörbar abgespielt (24 kHz)
    private var receivedFrames = 0      // vom Server bekommen
    private var gotVoice = false
    private var outputRepairs = 0
    private var healthTimer: Timer?
    private var lastTone = Date.distantPast
    private var toneLevel = 0.09
    private let meter = OutputMeter()   // misst, ob die Tonausgabe wirklich Ton erzeugt
    private var micRetries = 0
    private var reconfigureScheduled = false
    private var micBuffers = 0          // kommt überhaupt Ton vom Mikrofon an?
    private var audioRestarts = 0
    private var observers: [NSObjectProtocol] = []
    private var converter: AVAudioConverter?
    private var socket: URLSessionWebSocketTask?
    private var gotReady = false
    private var running = false

    private let micFormat = AVAudioFormat(commonFormat: .pcmFormatInt16, sampleRate: 16_000, channels: 1, interleaved: true)!
    private let speakerFormat = AVAudioFormat(commonFormat: .pcmFormatFloat32, sampleRate: 24_000, channels: 1, interleaved: false)!

    private var pendingKind = ""
    private var pendingDetails = ""

    /// Vor dem Annehmen merken, worum es im Anruf geht (aus dem VoIP-Push).
    func prepare(kind: String, details: String) {
        pendingKind = kind
        pendingDetails = details
    }

    /// Aufruf aus CXProviderDelegate.didActivate – erst dann ist die Audio-Session aktiv.
    func start() {
        guard !running else { return }
        muted = false
        if HCConfig.demoMode {
            onTranscript?("Home Control", DemoMode.callText)
            DemoSpeaker.shared.speak(DemoMode.callText) { [weak self] in self?.onRemoteEnd?("demo_done") }
            return
        }
        running = true
        gotReady = false
        audioRestarts = 0
        outputRepairs = 0
        queue.removeAll()
        playedFrames = 0
        receivedFrames = 0
        gotVoice = false
        lastTone = .distantPast
        meter.reset()
        if AVAudioApplication.shared.recordPermission != .granted {
            print("[Voice] Mikrofon nicht erlaubt")
            failSpoken(String(localized: "Home Control darf das Mikrofon nicht benutzen. Bitte in den iPhone-Einstellungen bei Home Control das Mikrofon erlauben."), reason: "no_microphone")
            return
        }
        do {
            try startAudio()
        } catch {
            print("[Voice] Audio-Start fehlgeschlagen:", error)
            finish(reason: "audio_error", notify: true)
            return
        }
        // Erst den Weg zum Mac klären (zu Hause oder unterwegs), dann verbinden.
        Task { @MainActor [weak self] in
            await HCConfig.ensureRoute(force: true)
            guard let self, self.running else { return }
            self.connectSocket()
        }
    }

    /// Aufruf beim Auflegen (CXEndCallAction) oder didDeactivate.
    func stop() {
        DemoSpeaker.shared.stop()
        guard running else { return }
        report("ende")
        if let socket {
            socket.send(.string(#"{"type":"hangup"}"#)) { _ in }
        }
        finish(reason: "local_hangup", notify: false)
    }

    // MARK: - WebSocket

    private func connectSocket() {
        guard let url = HCConfig.url(scheme: "ws", path: "/ws/voice", query: [
            URLQueryItem(name: "token", value: HCConfig.apiSecret),
            URLQueryItem(name: "kind", value: pendingKind),
            URLQueryItem(name: "phone_id", value: HCConfig.phoneID),
            URLQueryItem(name: "details", value: pendingDetails),
        ]) else {
            print("[Voice] Keine Server-Adresse eingetragen (Einstellungen).")
            finish(reason: "not_configured", notify: true)
            return
        }
        let task = URLSession.shared.webSocketTask(with: url)
        task.maximumMessageSize = 4 * 1024 * 1024
        socket = task
        task.resume()
        receiveLoop()
    }

    private func receiveLoop() {
        socket?.receive { [weak self] result in
            guard let self, self.running else { return }
            switch result {
            case .failure(let error):
                print("[Voice] WebSocket-Fehler:", error)
                let status = (self.socket?.response as? HTTPURLResponse)?.statusCode
                if status == 403 {
                    self.failSpoken(String(localized: "Home Control hat das Passwort abgelehnt. Bitte trag in der Home-Control-App unter Einstellungen dasselbe Passwort ein wie in Home-Control-Server."), reason: "wrong_password")
                } else if !self.gotReady {
                    self.failSpoken(String(localized: "Ich erreiche Home Control gerade nicht. Bitte prüfe, ob das Home-Control-Add-on in Home Assistant läuft."), reason: "unreachable")
                } else {
                    self.finish(reason: "socket_error", notify: true)
                }
                return
            case .success(.data(let data)):
                // Audio nur auf dem Haupt-Thread anfassen – dort laufen auch Start und Neustart der Tonausgabe.
                DispatchQueue.main.async { self.play(pcm16: data) }
            case .success(.string(let text)):
                DispatchQueue.main.async { self.handleControl(text) }
            case .success:
                break
            }
            self.receiveLoop()
        }
    }

    private func handleControl(_ text: String) {
        guard let data = text.data(using: .utf8),
              let json = try? JSONSerialization.jsonObject(with: data) as? [String: Any],
              let type = json["type"] as? String else { return }
        switch type {
        case "ready":
            gotReady = true
            report("start")
        case "interrupted":
            // Nutzer hat reingesprochen -> Home Control restliche Antwort verwerfen.
            queue.removeAll()
            restartPlayer()
        case "end", "error":
            let reason = (json["reason"] as? String) ?? (json["error"] as? String) ?? type
            print("[Voice] Ende:", reason)
            finish(reason: reason, notify: true)
        case "turn_complete":
            onTurnComplete?()
            report("antwort")
        case "transcript":
            if let who = json["who"] as? String, let t = json["text"] as? String {
                print("[Voice] \(who): \(t)")
                onTranscript?(who, t)
            }
        default:
            break
        }
    }

    // MARK: - Audio

    private func startAudio() throws {
        engine = AVAudioEngine()
        player = AVAudioPlayerNode()
        micBuffers = 0
        micRetries = 0
        try engine.inputNode.setVoiceProcessingEnabled(true) // Echo-Unterdrückung für Lautsprecherbetrieb
        engine.attach(player)
        engine.connect(player, to: engine.mainMixerNode, format: speakerFormat)
        meter.attach(to: engine.mainMixerNode)
        engine.prepare()
        try engine.start()
        restartPlayer()
        installMicTap()
        watchAudio()
    }

    /// Mikrofon anschließen, sobald iOS ein gültiges Format meldet.
    /// Direkt nach dem Abheben oder einem Tonweg-Wechsel meldet das Mikrofon oft kurz 0 Hz – dann kurz warten, nicht alles neu bauen.
    private func installMicTap() {
        guard running else { return }
        let input = engine.inputNode
        input.removeTap(onBus: 0)
        let format = input.outputFormat(forBus: 0)
        guard format.sampleRate > 0, format.channelCount > 0 else {
            micRetries += 1
            if micRetries <= 30 {
                DispatchQueue.main.asyncAfter(deadline: .now() + 0.2) { [weak self] in self?.installMicTap() }
            } else {
                print("[Voice] Mikrofon meldet nach 6 s noch kein Format")
            }
            return
        }
        micRetries = 0
        converter = AVAudioConverter(from: format, to: micFormat)
        input.installTap(onBus: 0, bufferSize: 2048, format: format) { [weak self] buffer, _ in
            self?.micBuffers += 1
            self?.sendMic(buffer)
        }
        if !engine.isRunning {
            do { try engine.start(); restartPlayer() }
            catch { print("[Voice] Ton-Start nach Mikrofon fehlgeschlagen:", error) }
        }
        print("[Voice] Mikrofon läuft (\(Int(format.sampleRate)) Hz)")
    }

    /// Tonweg gewechselt (Hörer, Lautsprecher, Bluetooth): iOS hält die Tonausgabe dabei an.
    /// Wieder starten und nur das Mikrofon neu anschließen. Mehrere Meldungen kurz hintereinander zählen als eine.
    private func handleConfigurationChange() {
        guard running, !reconfigureScheduled else { return }
        reconfigureScheduled = true
        DispatchQueue.main.asyncAfter(deadline: .now() + 0.3) { [weak self] in
            guard let self else { return }
            self.reconfigureScheduled = false
            guard self.running else { return }
            print("[Voice] Tonweg geändert – Mikrofon neu anschließen")
            self.engine.inputNode.removeTap(onBus: 0)
            if !self.engine.isRunning {
                do { try self.engine.start() }
                catch { print("[Voice] Ton-Neustart fehlgeschlagen:", error); self.restartAudio(); return }
            }
            // iOS hält beim Tonweg-Wechsel den Abspieler an, meldet aber weiter „spielt“. Darum immer neu starten, nie nur nachfragen.
            self.restartPlayer()
            self.micRetries = 0
            self.installMicTap()
        }
    }

    /// Hält das Audio am Laufen: nach Tonweg-Wechsel, nach Unterbrechungen
    /// und wenn nach dem Start kein Mikrofon-Ton ankommt.
    private func watchAudio() {
        removeObservers()
        let nc = NotificationCenter.default
        observers.append(nc.addObserver(forName: .AVAudioEngineConfigurationChange, object: engine, queue: .main) { [weak self] _ in
            self?.handleConfigurationChange()
        })
        observers.append(nc.addObserver(forName: AVAudioSession.interruptionNotification, object: nil, queue: .main) { [weak self] note in
            let raw = note.userInfo?[AVAudioSessionInterruptionTypeKey] as? UInt
            if raw == AVAudioSession.InterruptionType.ended.rawValue {
                print("[Voice] Unterbrechung vorbei – Audio neu starten")
                self?.restartAudio()
            }
        })
        healthTimer?.invalidate()
        let timer = Timer(timeInterval: 0.5, repeats: true) { [weak self] _ in self?.checkOutput() }
        RunLoop.main.add(timer, forMode: .common)
        healthTimer = timer
        // Kommt nach 8 s noch kein Mikrofon-Ton, einmal komplett neu starten.
        DispatchQueue.main.asyncAfter(deadline: .now() + 8) { [weak self] in
            guard let self, self.running, self.micBuffers == 0, self.audioRestarts < 1 else { return }
            print("[Voice] Kein Mikrofon-Ton – Audio neu starten")
            self.restartAudio()
        }
    }

    private func scheduleAudioRestart(after seconds: Double) {
        DispatchQueue.main.asyncAfter(deadline: .now() + seconds) { [weak self] in self?.restartAudio() }
    }

    private func restartAudio() {
        guard running, audioRestarts < 6 else { return }
        audioRestarts += 1
        removeObservers()
        engine.inputNode.removeTap(onBus: 0)
        meter.detach(from: engine.mainMixerNode)
        generation += 1
        player.stop()
        engine.stop()
        do {
            try AVAudioSession.sharedInstance().setActive(true)
            try startAudio()
        } catch {
            print("[Voice] Audio-Neustart fehlgeschlagen:", error)
            if audioRestarts < 3 { scheduleAudioRestart(after: 0.5) }
        }
    }

    private func removeObservers() {
        observers.forEach { NotificationCenter.default.removeObserver($0) }
        observers.removeAll()
        healthTimer?.invalidate()
        healthTimer = nil
    }

    private func sendMic(_ buffer: AVAudioPCMBuffer) {
        guard running, !muted, let converter, let socket else { return }
        let ratio = micFormat.sampleRate / buffer.format.sampleRate
        let capacity = AVAudioFrameCount(Double(buffer.frameLength) * ratio) + 32
        guard let out = AVAudioPCMBuffer(pcmFormat: micFormat, frameCapacity: capacity) else { return }

        var consumed = false
        var error: NSError?
        converter.convert(to: out, error: &error) { _, status in
            if consumed {
                status.pointee = .noDataNow
                return nil
            }
            consumed = true
            status.pointee = .haveData
            return buffer
        }
        guard error == nil, out.frameLength > 0, let ch = out.int16ChannelData else { return }
        let data = Data(bytes: ch[0], count: Int(out.frameLength) * MemoryLayout<Int16>.size)
        socket.send(.data(data)) { _ in }
    }

    private func play(pcm16 data: Data) {
        let frames = data.count / MemoryLayout<Int16>.size
        guard frames > 0,
              let buffer = AVAudioPCMBuffer(pcmFormat: speakerFormat, frameCapacity: AVAudioFrameCount(frames)),
              let dst = buffer.floatChannelData?[0] else { return }
        buffer.frameLength = AVAudioFrameCount(frames)
        data.withUnsafeBytes { raw in
            let src = raw.bindMemory(to: Int16.self)
            for i in 0..<frames {
                dst[i] = Float(Int16(littleEndian: src[i])) / 32768.0
            }
        }
        receivedFrames += frames
        gotVoice = true
        enqueue(buffer)
    }

    // MARK: - Tonausgabe mit Selbstkontrolle

    /// Einreihen. Ist die Tonausgabe noch nicht bereit (Start/Neustart läuft), bleibt der Ton gemerkt und wird danach abgespielt.
    private func enqueue(_ buffer: AVAudioPCMBuffer) {
        guard running, queue.count < 2000 else { return }
        if queue.isEmpty { progressAt = Date() }
        nextChunk += 1
        queue.append(Chunk(id: nextChunk, buffer: buffer, generation: 0))
        scheduleWaiting()
    }

    /// Alles einplanen, was in dieser Runde noch nicht eingeplant ist.
    private func scheduleWaiting() {
        guard player.engine === engine, engine.isRunning else { return }
        let current = generation
        for i in queue.indices where queue[i].generation != current {
            let id = queue[i].id
            let frames = Int(queue[i].buffer.frameLength)
            playCursor = max(playCursor, Date()).addingTimeInterval(Double(frames) / speakerFormat.sampleRate)
            queue[i].generation = current
            queue[i].due = playCursor
            player.scheduleBuffer(queue[i].buffer, completionCallbackType: .dataPlayedBack) { [weak self] _ in
                DispatchQueue.main.async {
                    // Hält iOS die Tonanlage an, meldet es alles sofort als „abgespielt“ – zu früh Gemeldetes bleibt in der Reihe.
                    guard let self, self.generation == current, self.engine.isRunning,
                          let chunk = self.queue.first(where: { $0.id == id }), Date() > chunk.due.addingTimeInterval(-0.3) else { return }
                    self.queue.removeAll { $0.id == id }
                    self.playedFrames += frames
                    self.progressAt = Date()
                }
            }
        }
        if !player.isPlaying { player.play() }
    }

    /// Abspieler anhalten und frisch starten; was noch offen ist, wird neu eingereiht.
    private func restartPlayer() {
        generation += 1
        playCursor = .distantPast
        guard player.engine === engine else { return }
        player.stop()
        guard engine.isRunning else { return }
        player.play()
        progressAt = Date()
        scheduleWaiting()
    }

    /// Läuft alle 0,5 s: Wartet Ton, aber es kommt nichts heraus → erst den Abspieler, dann die ganze Tonanlage neu starten.
    private func checkOutput() {
        guard running else { return }
        if !gotVoice, Date().timeIntervalSince(lastTone) > 2.5, queue.isEmpty {
            lastTone = Date()
            if let tone = connectingTone() { enqueue(tone) }   // leises „ich verbinde“ – prüft zugleich den Tonweg
        }
        if queue.isEmpty { return }
        if meter.takeHeard() { progressAt = Date() }
        guard Date().timeIntervalSince(progressAt) > 1.5, outputRepairs < 8 else { return }
        outputRepairs += 1
        progressAt = Date()
        print("[Voice] Ton kommt nicht heraus – Reparatur \(outputRepairs)")
        report("stumm")
        if outputRepairs % 2 == 1, engine.isRunning { restartPlayer() } else { restartAudio() }
    }

    #if DEBUG
    /// Nur für Tests im Simulator: Gespräch ohne Anruf führen und den Tonweg-Wechsel nachstellen, bei dem iOS die Tonausgabe anhält.
    func startTest() {
        toneLevel = 0.004
        try? AVAudioSession.sharedInstance().setCategory(.playAndRecord, mode: .voiceChat, options: [.defaultToSpeaker, .allowBluetoothHFP])
        try? AVAudioSession.sharedInstance().setActive(true)
        prepare(kind: "test_call", details: "")
        start()
        for delay in [1.5, 4.6] {
            DispatchQueue.main.asyncAfter(deadline: .now() + delay) { [weak self] in
                guard let self else { return }
                self.engine.stop()
                NotificationCenter.default.post(name: .AVAudioEngineConfigurationChange, object: self.engine)
            }
        }
        // Zweiter Fall: Tonausgabe steht still, ohne dass iOS etwas meldet → das muss die Selbstkontrolle merken
        DispatchQueue.main.asyncAfter(deadline: .now() + 6.0) { [weak self] in
            guard let self else { return }
            self.engine.stop()
            try? self.engine.start()
        }
        DispatchQueue.main.asyncAfter(deadline: .now() + 14) { [weak self] in self?.stop() }
    }
    #endif

    private func connectingTone() -> AVAudioPCMBuffer? {
        let rate = speakerFormat.sampleRate
        let frames = AVAudioFrameCount(rate * 0.42)
        guard let b = AVAudioPCMBuffer(pcmFormat: speakerFormat, frameCapacity: frames), let d = b.floatChannelData?[0] else { return nil }
        b.frameLength = frames
        for i in 0..<Int(frames) {
            let t = Double(i) / rate
            let second = t >= 0.18
            let local = second ? t - 0.18 : t
            let envelope = min(1, local / 0.012) * exp(-local * 14)
            d[i] = Float(sin(2 * .pi * (second ? 784 : 587) * t) * envelope * toneLevel)
        }
        return b
    }

    /// Kurzer Bericht an den Server (steht dort im Protokoll): kam der Ton am iPhone wirklich heraus?
    private func report(_ event: String) {
        guard let socket else { return }
        let session = AVAudioSession.sharedInstance()
        let info: [String: Any] = [
            "type": "app_audio", "event": event,
            "route": session.currentRoute.outputs.map(\.portType.rawValue).joined(separator: "+"),
            "volume": Int(session.outputVolume * 100),
            "received": (Double(receivedFrames) / 24_000 * 10).rounded() / 10,
            "played": (Double(playedFrames) / 24_000 * 10).rounded() / 10,
            "audible": (meter.audibleSeconds * 10).rounded() / 10,
            "repairs": outputRepairs, "restarts": audioRestarts, "engine": engine.isRunning,
        ]
        guard let data = try? JSONSerialization.data(withJSONObject: info), let text = String(data: data, encoding: .utf8) else { return }
        socket.send(.string(text)) { _ in }
    }

    // MARK: - Aufräumen

    /// Verbindung klappt nicht: dem Nutzer im Anruf kurz sagen, warum – statt stumm aufzulegen.
    private func failSpoken(_ text: String, reason: String) {
        finish(reason: reason, notify: false)
        DispatchQueue.main.async { [weak self] in
            DemoSpeaker.shared.speak(text) { [weak self] in self?.onRemoteEnd?(reason) }
        }
    }

    private func finish(reason: String, notify: Bool) {
        guard running else { return }
        running = false
        removeObservers()
        engine.inputNode.removeTap(onBus: 0)
        meter.detach(from: engine.mainMixerNode)
        generation += 1
        player.stop()
        engine.stop()
        socket?.cancel(with: .normalClosure, reason: nil)
        socket = nil
        converter = nil
        pendingKind = ""
        pendingDetails = ""
        queue.removeAll()
        if notify {
            DispatchQueue.main.async { self.onRemoteEnd?(reason) }
        }
    }
}

/// Misst am Ausgang der Tonanlage mit, ob wirklich Ton entsteht (läuft auf dem Audio-Thread, daher mit Sperre).
private final class OutputMeter: @unchecked Sendable {
    private let lock = NSLock()
    private var heard = false
    private var seconds = 0.0

    var audibleSeconds: Double { lock.withLock { seconds } }
    func reset() { lock.withLock { heard = false; seconds = 0 } }
    /// Kam seit der letzten Frage hörbarer Ton?
    func takeHeard() -> Bool { lock.withLock { defer { heard = false }; return heard } }

    func attach(to node: AVAudioNode) {
        node.removeTap(onBus: 0)
        node.installTap(onBus: 0, bufferSize: 4096, format: nil) { [weak self] buffer, _ in self?.measure(buffer) }
    }
    func detach(from node: AVAudioNode) { node.removeTap(onBus: 0) }

    private func measure(_ buffer: AVAudioPCMBuffer) {
        guard let ch = buffer.floatChannelData?[0], buffer.frameLength > 0 else { return }
        var peak: Float = 0
        for i in stride(from: 0, to: Int(buffer.frameLength), by: 8) { peak = max(peak, abs(ch[i])) }
        guard peak > 0.002 else { return }
        lock.withLock { heard = true; seconds += Double(buffer.frameLength) / buffer.format.sampleRate }
    }
}
