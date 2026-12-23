//  Home Control – © 2026 Niko.T (github.com/niko-apps) · MIT-Lizenz
import AVFoundation
import LocalAuthentication
import SwiftUI

/// Chat mit Home Control: als Blatt über der Oberfläche (embedded) oder – ohne Server und im Demo-Modus – als ganze App.
struct ContentView: View {
    var embedded = false
    @Environment(\.dismiss) private var dismiss
    @State private var input = ""
    @State private var justSent = ""
    @State private var justSentUntil = Date.distantPast
    @State private var messages: [(String, String)] = ChatStore.load()
    @State private var sending = false
    @State private var showSettings = !HCConfig.isConfigured
    @State private var lockName = HCConfig.doorLockName
    @State private var lockID = HCConfig.doorLockID
    @State private var demo = HCConfig.demoMode
    @State private var status: ServerStatus = .unknown
    @State private var welcomeOpacity = 0.0
    @State private var welcomeToken = 0
    @AppStorage(HCGlow.key) private var glowOn = true
    @FocusState private var inputFocused: Bool
    @ObservedObject private var call = CallState.shared
    @Environment(\.scenePhase) private var scenePhase
    @AppStorage(HCBackground.storageKey) private var backgroundRaw = HCBackground.glas.rawValue
    @AppStorage("hc_background_version") private var photoVersion = 0
    @AppStorage(ChatStore.clearKey) private var clearMinutes = 30

    enum ServerStatus { case unknown, online, wrongPassword, offline, demo, notConfigured }

    private var background: HCBackground { HCBackground(rawValue: backgroundRaw) ?? .glas }

    var body: some View {
        ZStack {
            HCBackdrop(style: background, photoVersion: photoVersion)
                .onTapGesture { inputFocused = false }

            VStack(spacing: 12) {
                header
                if call.active && call.minimized { ActiveCallBar().transition(.move(edge: .top).combined(with: .opacity)) }
                if demo { demoBanner }
                if !activeLockID.isEmpty { doorButtons }
                chat
                    .overlay(alignment: .top) {
                        if welcomeOpacity > 0 { welcomeToast.opacity(welcomeOpacity).allowsHitTesting(false) }
                    }
                inputBar
            }
            .padding(.horizontal, 14)
            .padding(.bottom, 8)
        }
        .foregroundStyle(.white)
        .preferredColorScheme(.dark)
        .sheet(isPresented: $showSettings, onDismiss: {
            lockID = HCConfig.doorLockID
            lockName = HCConfig.doorLockName
            demo = HCConfig.demoMode
            AppMode.shared.refresh()
            Task { await checkServer() }
        }) {
            SettingsView()
        }
        .fullScreenCover(isPresented: Binding(get: { call.active && !call.minimized }, set: { _ in })) {
            CallView(background: background, photoVersion: photoVersion)
        }
        .task {
            // Mikrofon gleich beim ersten Start erfragen – während eines Anrufs (Sperrbildschirm) kann iOS nicht fragen.
            if AVAudioApplication.shared.recordPermission == .undetermined {
                _ = await AVAudioApplication.requestRecordPermission()
            }
            clearIfExpired()
            #if DEBUG
            if CommandLine.arguments.contains("-hc_preview_type") { messages = []; ChatStore.save([]) }
            if CommandLine.arguments.contains("-hc_preview_settings") { showSettings = true }
            #endif
            if messages.isEmpty { showWelcome() }
            await checkServer()
            #if DEBUG
            // Nur für Bildschirmfotos/Videos im Simulator: Frage automatisch eintippen und senden.
            let args = CommandLine.arguments
            if let i = args.firstIndex(of: "-hc_preview_type"), i + 1 < args.count {
                try? await Task.sleep(for: .seconds(3.2))
                for ch in args[i + 1] {
                    input.append(ch)
                    try? await Task.sleep(for: .milliseconds(70))
                }
                try? await Task.sleep(for: .milliseconds(400))
                await send()
            }
            #endif
        }
        .onChange(of: scenePhase) { _, phase in
            if phase == .active {
                clearIfExpired()
                Task { await checkServer() }
            }
        }
        .onChange(of: messages.count) { _, _ in ChatStore.save(messages) }
        .onChange(of: chatStarted) { _, started in
            // Sobald geschrieben wird: große Begrüßung verblasst, das Zeichen oben links leuchtet weiter.
            if started && glowOn { welcomeToken += 1; withAnimation(.easeIn(duration: 1.2)) { welcomeOpacity = 0 } }
        }
        .onChange(of: glowOn) { _, _ in if !chatStarted { showWelcome() } }
    }

    // MARK: Bausteine

    private var header: some View {
        HStack(spacing: 12) {
            HeaderAvatar(accent: background.accent, glowing: glowOn && chatStarted)
            VStack(alignment: .leading, spacing: 2) {
                Text("Home Control").font(.system(size: 24, weight: .bold, design: .rounded))
                    .lineLimit(1).minimumScaleFactor(0.7)
                HStack(spacing: 6) {
                    Circle().fill(statusColor).frame(width: 8, height: 8)
                    Text(statusText).font(.caption).foregroundStyle(.white.opacity(0.8))
                        .lineLimit(1).minimumScaleFactor(0.8)
                }
            }
            Spacer()
            if !messages.isEmpty {
                Button { newChat() } label: {
                    Image(systemName: "square.and.pencil")
                        .font(.system(size: 18, weight: .semibold))
                        .frame(width: 44, height: 44)
                        .hvGlass(Circle())
                }
                .accessibilityLabel("Neuer Chat")
            }
            if HCConfig.isConfigured && !demo {
                Button { inputFocused = false; Task { await requestCall() } } label: {
                    Image(systemName: "phone.fill")
                        .font(.system(size: 18, weight: .semibold))
                        .frame(width: 44, height: 44)
                        .hvGlass(Circle())
                }
                .accessibilityLabel("Home Control anrufen")
                .disabled(sending || call.active)
            }
            Button { inputFocused = false; showSettings = true } label: {
                Image(systemName: "gearshape.fill")
                    .font(.system(size: 18, weight: .semibold))
                    .frame(width: 44, height: 44)
                    .hvGlass(Circle())
            }
            .accessibilityLabel("Einstellungen")
            if embedded {
                Button { inputFocused = false; dismiss() } label: {
                    Image(systemName: "xmark")
                        .font(.system(size: 17, weight: .semibold))
                        .frame(width: 44, height: 44)
                        .hvGlass(Circle())
                }
                .accessibilityLabel("Schließen")
            }
        }
        .padding(.top, embedded ? 22 : 6)
    }

    private var demoBanner: some View {
        HStack {
            Label("Demo – nichts wird geschaltet", systemImage: "play.circle.fill")
                .font(.footnote.weight(.medium))
            Spacer()
            Button { demoCall() } label: {
                Label("Demo-Anruf", systemImage: "phone.fill")
                    .font(.footnote.weight(.semibold))
                    .foregroundStyle(background.ink)
                    .padding(.horizontal, 12).padding(.vertical, 7)
                    .background(LinearGradient(colors: background.accent, startPoint: .leading, endPoint: .trailing),
                                in: Capsule())
            }
        }
        .padding(.leading, 14).padding(.trailing, 6).padding(.vertical, 6)
        .hvGlass(Capsule())
    }

    private var doorButtons: some View {
        HStack(spacing: 10) {
            doorButton("Tür auf", icon: "lock.open.fill", service: "unlock", prominent: true)
            doorButton("Tür zu", icon: "lock.fill", service: "lock", prominent: false)
        }
    }

    private func doorButton(_ title: LocalizedStringKey, icon: String, service: String, prominent: Bool) -> some View {
        Button { Task { await runDoorAction(service: service) } } label: {
            HStack(spacing: 8) {
                Image(systemName: icon)
                Text(title).fontWeight(.semibold)
                Image(systemName: "faceid").opacity(0.7)
            }
            .foregroundStyle(prominent ? background.ink : .white)
            .frame(maxWidth: .infinity)
            .padding(.vertical, 12)
            .background {
                if prominent {
                    Capsule().fill(LinearGradient(colors: background.accent, startPoint: .leading, endPoint: .trailing))
                }
            }
            .hvGlass(Capsule())
        }
        .disabled(sending)
        .opacity(sending ? 0.6 : 1)
    }

    /// Chat: neueste Nachricht immer unten sichtbar, ältere verschwinden oben weich.
    private var chat: some View {
        ScrollViewReader { proxy in
            ScrollView {
                LazyVStack(spacing: 10) {
                    if messages.isEmpty && !HCConfig.isConfigured && !demo { emptyHint }
                    ForEach(Array(messages.enumerated()), id: \.offset) { index, item in
                        bubble(who: item.0, text: item.1).id(index)
                    }
                    if sending {
                        HStack {
                            ProgressView().tint(.white)
                                .padding(.horizontal, 16).padding(.vertical, 12)
                                .hvGlass(RoundedRectangle(cornerRadius: 20))
                            Spacer()
                        }
                    }
                    Color.clear.frame(height: 1).id("bottom")
                }
                .padding(.top, 24)
                .padding(.bottom, 6)
            }
            .defaultScrollAnchor(.bottom)
            .scrollDismissesKeyboard(.interactively)
            .mask(LinearGradient(stops: [.init(color: .clear, location: 0), .init(color: .black, location: 0.08),
                                         .init(color: .black, location: 1)],
                                 startPoint: .top, endPoint: .bottom))
            .onChange(of: messages.count) { _, _ in scrollDown(proxy) }
            .onChange(of: sending) { _, _ in scrollDown(proxy) }
            .onChange(of: inputFocused) { _, focused in if focused { scrollDown(proxy, delay: 0.35) } }
            .onAppear { scrollDown(proxy, animated: false) }
        }
    }

    private func scrollDown(_ proxy: ScrollViewProxy, animated: Bool = true, delay: Double = 0.05) {
        DispatchQueue.main.asyncAfter(deadline: .now() + delay) {
            if animated {
                withAnimation(.easeOut(duration: 0.3)) { proxy.scrollTo("bottom", anchor: .bottom) }
            } else {
                proxy.scrollTo("bottom", anchor: .bottom)
            }
        }
    }

    // MARK: Chat-Verlauf

    /// Neues Gespräch: Verlauf leeren – Home Control vergisst den bisherigen Chat.
    private func newChat() {
        withAnimation { messages = [] }
        ChatStore.save([])
        ChatImages.clear()
        showWelcome()
    }

    /// Begrüßung oben einblenden und innerhalb von 3 Sekunden langsam verblassen lassen.
    /// Wird geschrieben oder gibt es schon Nachrichten?
    private var chatStarted: Bool { !messages.isEmpty || !input.trimmingCharacters(in: .whitespaces).isEmpty }

    private func showWelcome() {
        guard HCConfig.isConfigured || demo else { return }
        welcomeToken += 1
        let token = welcomeToken
        withAnimation(.easeOut(duration: 0.35)) { welcomeOpacity = 1 }
        // Leuchtendes Zeichen an: bleibt stehen, bis geschrieben wird (siehe chatStarted).
        guard !glowOn else { return }
        DispatchQueue.main.asyncAfter(deadline: .now() + 1.0) {
            guard token == welcomeToken else { return }
            withAnimation(.easeIn(duration: 2.0)) { welcomeOpacity = 0 }
        }
    }

    /// Begrüßung beim Start: leuchtendes Home-Control-Zeichen (wie beim Anruf) mit Text, verblasst nach etwa 3 Sekunden.
    private var welcomeToast: some View {
        VStack(spacing: 14) {
            WelcomeGlow(accent: background.accent)
            VStack(spacing: 4) {
                Text("Hallo! Wie kann ich helfen?").font(.title3.weight(.semibold))
                Text("Schreib mir z. B. „Welche Lichter sind an?“").font(.footnote).foregroundStyle(.white.opacity(0.85))
                if embedded { Text("Zum Sprechen tippe oben auf den Hörer.").font(.footnote).foregroundStyle(.white.opacity(0.85)) }
            }
            .multilineTextAlignment(.center)
            .padding(.horizontal, 18).padding(.vertical, 10)
            .hvGlass(RoundedRectangle(cornerRadius: 22))
        }
        .frame(maxWidth: .infinity)
        .padding(.top, 18)
    }

    /// Nach der eingestellten Zeit ohne neue Nachricht beginnt ein neues Gespräch.
    private func clearIfExpired() {
        guard !messages.isEmpty, ChatStore.isExpired(minutes: clearMinutes) else { return }
        newChat()
    }

    private var emptyHint: some View {
        VStack(spacing: 14) {
            HCAvatar(size: 72, accent: background.accent)
            Text(HCConfig.isConfigured ? String(localized: "Hallo! Wie kann ich helfen?") : String(localized: "Willkommen bei Home Control"))
                .font(.title3.weight(.semibold))
            Text(HCConfig.isConfigured
                 ? String(localized: "Schreib mir z. B. „Mach das Licht im Wohnzimmer an“ oder „Welche Lichter sind an?“.")
                 : String(localized: "Tippe oben rechts auf das Zahnrad und trag die Adresse deines Home-Control-Servers ein."))
                .font(.callout)
                .multilineTextAlignment(.center)
                .foregroundStyle(.white.opacity(0.85))
        }
        .padding(22)
        .frame(maxWidth: .infinity)
        .hvGlass(RoundedRectangle(cornerRadius: 26))
        .padding(.top, 40)
    }

    @ViewBuilder private func bubble(who: String, text: String) -> some View {
        if who == ChatImages.who {
            HStack(alignment: .bottom, spacing: 8) {
                HCAvatar(size: 26, accent: background.accent)
                if let img = ChatImages.load(text) {
                    Image(uiImage: img).resizable().scaledToFit()
                        .frame(maxWidth: 280)
                        .clipShape(RoundedRectangle(cornerRadius: 18))
                } else {
                    Label("Bild nicht mehr da", systemImage: "photo").font(.footnote).foregroundStyle(.white.opacity(0.7))
                }
                Spacer(minLength: 30)
            }
        } else {
            textBubble(who: who, text: text)
        }
    }

    private func textBubble(who: String, text: String) -> some View {
        let mine = who == "Du"
        let error = who == "Fehler"
        return HStack(alignment: .bottom, spacing: 8) {
            if mine { Spacer(minLength: 50) }
            if !mine { HCAvatar(size: 26, accent: background.accent).opacity(error ? 0 : 1) }
            Text(text)
                .font(.body)
                .foregroundStyle(mine ? background.ink : .white)
                .padding(.horizontal, 15).padding(.vertical, 10)
                .background {
                    if mine {
                        RoundedRectangle(cornerRadius: 20)
                            .fill(LinearGradient(colors: background.accent, startPoint: .topLeading, endPoint: .bottomTrailing))
                    } else if error {
                        RoundedRectangle(cornerRadius: 20).fill(Color.red.opacity(0.55))
                    }
                }
                .hvGlass(RoundedRectangle(cornerRadius: 20))
                .textSelection(.enabled)
            if !mine { Spacer(minLength: 50) }
        }
    }

    /// Eingabe als deutliche Pille, daneben ein eigener Senden-Knopf (ebenfalls Pille).
    private var inputBar: some View {
        let canSend = !sending && !input.trimmingCharacters(in: .whitespaces).isEmpty
        return HStack(spacing: 10) {
            TextField("", text: $input, prompt: Text("Nachricht an Home Control …").foregroundStyle(.white.opacity(0.6)), axis: .vertical)
                .lineLimit(1...4)
                .focused($inputFocused)
                .submitLabel(.send)
                .onSubmit { Task { await send() } }
                // Mehrzeiliges Feld: die blaue Senden-Taste fügt sonst nur einen Zeilenumbruch ein.
                .onChange(of: input) { _, new in
                    // Diktat (Mikrofon der Tastatur) schreibt das eben Gesendete oft noch einmal hinein → wegwerfen.
                    let typed = new.trimmingCharacters(in: .whitespacesAndNewlines)
                    if Date() < justSentUntil, !typed.isEmpty, justSent.contains(typed) || typed.contains(justSent) {
                        input = ""
                        return
                    }
                    guard new.contains("\n") else { return }
                    input = new.replacingOccurrences(of: "\n", with: "")
                    Task { await send() }
                }
                .padding(.horizontal, 20).padding(.vertical, 16)
                .frame(maxWidth: .infinity, minHeight: 54, alignment: .leading)
                // Die ganze Pille ist tippbar, nicht nur die Textzeile in der Mitte.
                .contentShape(Capsule())
                .onTapGesture { inputFocused = true }
                .hvGlass(Capsule(), strong: true)

            Button { Task { await send() } } label: {
                HStack(spacing: 6) {
                    Text("Senden").font(.subheadline.weight(.semibold))
                    Image(systemName: "arrow.up").font(.subheadline.weight(.bold))
                }
                .foregroundStyle(background.ink)
                .padding(.horizontal, 16).padding(.vertical, 13)
                .background(LinearGradient(colors: background.accent, startPoint: .leading, endPoint: .trailing),
                            in: Capsule())
                .overlay(Capsule().stroke(.white.opacity(0.45), lineWidth: 1.5))
                .shadow(color: background.accent.first!.opacity(0.6), radius: 10, y: 4)
            }
            .disabled(!canSend)
            .opacity(canSend ? 1 : 0.55)
            .accessibilityLabel("Senden")
        }
    }

    // MARK: Status

    private var statusColor: Color {
        switch status {
        case .online, .demo: .green
        case .wrongPassword: .orange
        case .offline: .red
        case .notConfigured, .unknown: .gray
        }
    }

    private var statusText: String {
        switch status {
        case .unknown: String(localized: "Verbinde …")
        case .online: String(localized: "Verbunden")
        case .wrongPassword: String(localized: "Passwort falsch – bitte in den Einstellungen prüfen")
        case .offline: String(localized: "Nicht erreichbar")
        case .demo: String(localized: "Demo-Modus")
        case .notConfigured: String(localized: "Noch nicht eingerichtet")
        }
    }

    /// Prüft Erreichbarkeit UND Passwort (/locks braucht das Passwort).
    private func checkServer() async {
        if HCConfig.demoMode { status = .demo; return }
        await HCConfig.ensureRoute(force: true)
        guard var req = HCConfig.request("/locks") else { status = .notConfigured; return }
        req.timeoutInterval = 4
        do {
            let (_, response) = try await URLSession.shared.data(for: req)
            let code = (response as? HTTPURLResponse)?.statusCode ?? 0
            status = code == 200 ? .online : (code == 401 ? .wrongPassword : .offline)
        } catch {
            status = .offline
        }
    }

    private var activeLockID: String { demo ? DemoMode.lockID : lockID }

    /// Simuliert einen Anruf von Home Control (wie ein echter VoIP-Anruf, nur lokal ausgelöst).
    /// Hörer-Knopf: Home Control ruft sofort zurück (wie „Hey Siri, ruf Home Control an“).
    private func requestCall() async {
        await HCConfig.ensureRoute()
        guard let req = HCConfig.request("/voip/test", method: "POST", json: ["kind": "on_request", "phone_id": HCConfig.phoneID]) else { return }
        do {
            let (data, _) = try await URLSession.shared.data(for: req)
            let json = (try? JSONSerialization.jsonObject(with: data) as? [String: Any]) ?? [:]
            if json["sent"] as? Bool != true {
                messages.append(("Fehler", String(localized: "Anruf nicht möglich. Ist dieses iPhone in Home Control angemeldet (Einstellungen → Wem gehört dieses iPhone)?")))
            }
        } catch {
            messages.append(("Fehler", error.localizedDescription))
        }
    }

    private func demoCall() {
        messages.append(("Home Control", String(localized: "Ich rufe dich gleich an – sperr ruhig das iPhone. (Demo)")))
        DispatchQueue.main.asyncAfter(deadline: .now() + 4) {
            let reason = String(localized: "Licht im Flur ist noch an")
            VoiceSession.shared.prepare(kind: "demo", details: reason)
            CallManager.shared.reportIncomingCall(reason: reason)
        }
    }

    /// Feld leeren – mehrfach, weil die iPhone-Tastatur ein noch "offenes" Wort (Vorschlag/Autokorrektur)
    /// sonst nach dem Leeren wieder hineinschreibt.
    private func clearInput(sent: String = "") {
        justSent = sent
        justSentUntil = Date().addingTimeInterval(1.5)
        // Fokus kurz wegnehmen: beendet ein laufendes Diktat, sonst schreibt es den Text wieder hinein.
        let hadFocus = inputFocused
        inputFocused = false
        input = ""
        DispatchQueue.main.async { input = "" }
        DispatchQueue.main.asyncAfter(deadline: .now() + 0.15) { input = "" }
        DispatchQueue.main.asyncAfter(deadline: .now() + 0.5) {
            if Date() < justSentUntil && justSent.contains(input.trimmingCharacters(in: .whitespacesAndNewlines)) { input = "" }
            if hadFocus { inputFocused = true }
        }
    }

    private func send() async {
        let text = input.trimmingCharacters(in: .whitespacesAndNewlines)
        guard !text.isEmpty, !sending else { return }
        clearIfExpired()
        if demo {
            clearInput(sent: text)
            messages.append(("Du", text))
            messages.append(("Home Control", DemoMode.reply(to: text)))
            return
        }
        // Bisheriger Verlauf geht mit, damit Home Control Rückfragen versteht ("und in der Küche?").
        let history: [[String: String]] = messages.compactMap { who, msg in
            who == "Du" ? ["role": "user", "text": msg] : (who == "Home Control" ? ["role": "assistant", "text": msg] : nil)
        }
        await HCConfig.ensureRoute()
        guard let req = HCConfig.request("/chat", method: "POST", json: ["message": text, "history": history]) else {
            showSettings = true
            return
        }
        clearInput(sent: text)
        sending = true
        messages.append(("Du", text))
        defer { sending = false }

        do {
            let (data, response) = try await URLSession.shared.data(for: req)
            let code = (response as? HTTPURLResponse)?.statusCode ?? 0
            if code == 401 {
                messages.append(("Fehler", String(localized: "Passwort falsch – bitte in den Einstellungen prüfen.")))
                return
            }
            let json = try JSONSerialization.jsonObject(with: data) as? [String: Any]
            let reply = json?["reply"] as? String ?? String(localized: "Keine Antwort")
            for img in json?["images"] as? [[String: Any]] ?? [] {
                if let b64 = img["data"] as? String, let data = Data(base64Encoded: b64), let name = ChatImages.save(data) {
                    messages.append((ChatImages.who, name))
                }
            }
            messages.append(("Home Control", reply))
        } catch {
            messages.append(("Fehler", error.localizedDescription))
        }
    }

    private enum AuthResult { case ok, cancelled, unavailable }

    /// Echter Betrieb: nur Face ID. Demo-Modus: Gerätecode reicht, ohne Sperre läuft die Demo trotzdem
    /// (App-Prüfer haben nicht immer Face ID eingerichtet).
    private func verifyFaceID(reason: String) async -> AuthResult {
        let context = LAContext()
        var error: NSError?
        let policy: LAPolicy = demo ? .deviceOwnerAuthentication : .deviceOwnerAuthenticationWithBiometrics
        guard context.canEvaluatePolicy(policy, error: &error) else {
            return demo ? .ok : .unavailable
        }
        return await withCheckedContinuation { continuation in
            context.evaluatePolicy(policy, localizedReason: reason) { success, _ in
                continuation.resume(returning: success ? .ok : .cancelled)
            }
        }
    }

    private func runDoorAction(service: String) async {
        guard !activeLockID.isEmpty else { return }
        sending = true
        defer { sending = false }

        let label = service == "unlock" ? String(localized: "Haustür aufschließen") : String(localized: "Haustür abschließen")
        switch await verifyFaceID(reason: label) {
        case .ok: break
        case .cancelled:
            messages.append(("Home Control", String(localized: "Face ID abgebrochen — Schloss bleibt unverändert.")))
            return
        case .unavailable:
            messages.append(("Home Control", String(localized: "Face ID ist auf diesem iPhone nicht eingerichtet (Einstellungen → Face ID & Code) — Schloss bleibt unverändert.")))
            return
        }

        if demo {
            messages.append(("Home Control", service == "unlock" ? String(localized: "Haustür aufgeschlossen. (Demo)") : String(localized: "Haustür abgeschlossen. (Demo)")))
            return
        }

        let payload: [String: Any] = [
            "entity_id": lockID,
            "service": service,
            "face_id_verified": true,
        ]
        await HCConfig.ensureRoute()
        guard let req = HCConfig.request("/lock/action", method: "POST", json: payload) else {
            showSettings = true
            return
        }

        do {
            let (data, response) = try await URLSession.shared.data(for: req)
            let code = (response as? HTTPURLResponse)?.statusCode ?? 0
            if code == 200 {
                messages.append(("Home Control", service == "unlock" ? String(localized: "Haustür aufgeschlossen.") : String(localized: "Haustür abgeschlossen.")))
            } else {
                let text = String(data: data, encoding: .utf8) ?? String(localized: "Unbekannter Fehler")
                messages.append(("Fehler", "HTTP \(code): \(text)"))
            }
        } catch {
            messages.append(("Fehler", error.localizedDescription))
        }
    }
}

/// Pulsierendes, leuchtendes Home-Control-Zeichen (wie im Anruf-Bildschirm).
private struct WelcomeGlow: View {
    var accent: [Color]
    @State private var pulse = false
    var body: some View {
        ZStack {
            Circle()
                .fill(accent.first!.opacity(0.4))
                .frame(width: 150, height: 150)
                .scaleEffect(pulse ? 1.12 : 0.9)
                .blur(radius: 12)
            HCAvatar(size: 104, accent: accent)
        }
        .onAppear {
            withAnimation(.easeInOut(duration: 1.2).repeatForever(autoreverses: true)) { pulse = true }
        }
    }
}

enum HCGlow { static let key = "hc_glow" }

/// Home-Control-Zeichen in der Kopfzeile – pulsiert und leuchtet, wenn eingeschaltet.
private struct HeaderAvatar: View {
    var accent: [Color]
    var glowing: Bool
    @State private var pulse = false
    var body: some View {
        ZStack {
            Circle()
                .fill(accent.first!.opacity(0.7))
                .frame(width: 76, height: 76)
                .scaleEffect(pulse ? 1.12 : 0.82)
                .blur(radius: 10)
                .opacity(glowing ? 1 : 0)
            HCAvatar(size: 46, accent: accent)
        }
        .frame(width: 46, height: 46)
        .animation(.easeInOut(duration: 0.8), value: glowing)
        .onAppear {
            withAnimation(.easeInOut(duration: 1.2).repeatForever(autoreverses: true)) { pulse = true }
        }
    }
}
