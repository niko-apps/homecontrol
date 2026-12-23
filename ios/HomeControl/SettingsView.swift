//  Home Control – © 2026 Niko.T (github.com/niko-apps) · MIT-Lizenz
import SwiftUI

/// Einstellungen der iPhone-App: Hier trägt jeder Nutzer seine eigenen Werte ein.
struct SettingsView: View {
    @Environment(\.dismiss) private var dismiss

    @State private var localHost = HCConfig.localHost
    @State private var remoteHost = HCConfig.remoteHost
    @State private var port = String(HCConfig.port)
    @State private var mode = HCConfig.connectionMode
    @State private var secret = HCConfig.apiSecret
    @State private var lockID = HCConfig.doorLockID
    @State private var lockName = HCConfig.doorLockName
    @State private var pushMode = HCConfig.pushMode
    @State private var demo = HCConfig.demoMode
    @State private var phoneName = HCConfig.phoneName
    @State private var askSignOut = false
    @State private var showServerSettings = false
    @AppStorage(ChatStore.clearKey) private var clearMinutes = 30
    @AppStorage(HCGlow.key) private var glowOn = true
    @AppStorage("hc_chat_custom_days") private var customDays = 14
    /// Eigene Dauer = ein Wert, der nicht in der festen Liste steht.
    private var isCustomClear: Bool { !ChatStore.options.contains { $0.minutes == clearMinutes } }

    @State private var locks: [(id: String, name: String)] = []
    @State private var testResult = ""
    @State private var testing = false

    var body: some View {
        NavigationStack {
            Form {
                Section {
                    if HCConfig.personID.isEmpty {
                        Text("Noch nicht angemeldet").foregroundStyle(.secondary)
                    } else {
                        LabeledContent("Angemeldet als", value: HCConfig.personName.isEmpty ? phoneName : HCConfig.personName)
                        Button("Abmelden oder Person wechseln", role: .destructive) { askSignOut = true }
                            .confirmationDialog("Dieses iPhone abmelden?", isPresented: $askSignOut, titleVisibility: .visible) {
                                Button("Abmelden", role: .destructive) {
                                    dismiss()
                                    AppMode.shared.signOut()
                                }
                            }
                    }
                    HStack {
                        Text("Name dieses iPhones").layoutPriority(1)
                        TextField("Name, z. B. Max", text: $phoneName)
                            .autocorrectionDisabled().multilineTextAlignment(.trailing)
                    }
                } header: {
                    Text("Wem gehört dieses iPhone?")
                } footer: {
                    Text("Beim Start wählst du aus, wer du bist. So weiß Home Control, was du darfst und wen es anruft – z. B. wer zuletzt das Haus verlassen hat. Damit Home Assistant weiß, wo du bist, brauchst du zusätzlich die Home-Assistant-App mit Standortzugriff „Immer“.")
                }

                Section {
                    TextField("z. B. 192.168.178.20", text: $localHost)
                        .keyboardType(.numbersAndPunctuation)
                        .textInputAutocapitalization(.never)
                        .autocorrectionDisabled()
                    TextField("Port (Standard 8000)", text: $port)
                        .keyboardType(.numberPad)
                } header: {
                    Text("Home Control im Heimnetz")
                } footer: {
                    Text("Die Adresse deines Home Assistant (z. B. 192.168.1.10), Port 8000. Steht auch im Home-Control-Add-on unter „Übersicht“.")
                }

                Section {
                    TextField("z. B. homeassistant.tail1234.ts.net", text: $remoteHost)
                        .textInputAutocapitalization(.never)
                        .autocorrectionDisabled()
                    Picker("Aktive Verbindung", selection: $mode) {
                        Text("Automatisch").tag(HCConfig.ConnectionMode.auto)
                        Text("Zuhause (WLAN)").tag(HCConfig.ConnectionMode.local)
                        Text("Unterwegs (Tailscale)").tag(HCConfig.ConnectionMode.remote)
                    }
                } header: {
                    Text("Unterwegs (optional)")
                } footer: {
                    Text("Nur nötig, wenn du Home Control auch außer Haus erreichen willst (z. B. Tailscale auf Home Assistant und iPhone).") + Text(" ") + Text("„Automatisch“ nimmt zu Hause das WLAN und unterwegs Tailscale.")
                }

                Section {
                    if HCConfig.hasOwnLogin {
                        Label("Mit eigenem Zugang angemeldet", systemImage: "checkmark.shield")
                    } else {
                        SecureField("Home Control API Passwort", text: $secret)
                            .textInputAutocapitalization(.never)
                            .autocorrectionDisabled()
                    }
                } header: {
                    Text("Passwort")
                } footer: {
                    Text("Hast du ein eigenes Passwort? Dann lass dieses Feld leer und tippe auf „Sichern“ – danach meldest du dich an. Eigene Passwörter vergibt der Admin in Home Control unter „Personen“.")
                }

                Section {
                    Button {
                        Task { await testConnection() }
                    } label: {
                        HStack {
                            if testing { ProgressView() }
                            Text("Verbindung testen & Schlösser laden")
                        }
                    }
                    .disabled(testing || localHost.isEmpty && remoteHost.isEmpty)
                    if !testResult.isEmpty {
                        Text(testResult).font(.footnote)
                    }
                }

                Section {
                    if locks.isEmpty {
                        Text(lockID.isEmpty ? String(localized: "Noch kein Schloss gewählt – oben „Verbindung testen“ drücken.") : (lockName.isEmpty ? lockID : lockName))
                            .foregroundStyle(.secondary)
                    } else {
                        Picker("Türschloss", selection: $lockID) {
                            Text("Keins").tag("")
                            ForEach(locks, id: \.id) { lock in
                                Text(lock.name).tag(lock.id)
                            }
                        }
                    }
                } header: {
                    Text("Haustür (Face ID)")
                } footer: {
                    Text("Die Liste kommt aus deiner Haus-Karte (Home-Control-Server → Geräte-Abgleich).")
                }

                Section {
                    Picker("Anrufe kommen über", selection: $pushMode) {
                        Text("Eigener Apple-Schlüssel (.p8)").tag(HCConfig.PushMode.ownKey)
                        if !HCConfig.relayURL.isEmpty {
                            Text("Relay (App Store)").tag(HCConfig.PushMode.relay)
                        }
                    }
                    if pushMode == .relay && !HCConfig.relayDeviceID.isEmpty {
                        Text("Beim Relay angemeldet (Gerät …\(String(HCConfig.relayDeviceID.suffix(6))))")
                            .font(.footnote).foregroundStyle(.secondary)
                    }
                } header: {
                    Text("Anrufe")
                } footer: {
                    Text(HCConfig.relayURL.isEmpty
                         ? String(localized: "Selbst gebaute App: Anrufe kommen über deinen eigenen Apple-Schlüssel (.p8), den du in Home-Control-Server unter „Apple Push“ einträgst.")
                         : String(localized: "App Store-Version: „Relay“ wählen – du brauchst keinen eigenen Apple-Schlüssel. „Eigener Apple-Schlüssel“ nur, wenn du die App selbst gebaut hast."))
                }

                Section {
                    Picker("Chat leeren nach", selection: Binding(
                        get: { isCustomClear ? -1 : clearMinutes },
                        set: { clearMinutes = $0 == -1 ? max(1, customDays) * 1440 : $0 })) {
                        ForEach(ChatStore.options, id: \.minutes) { Text($0.title).tag($0.minutes) }
                        Text("Eigene Dauer").tag(-1)
                    }
                    if isCustomClear {
                        Stepper(value: Binding(get: { max(1, clearMinutes / 1440) },
                                               set: { clearMinutes = $0 * 1440; customDays = $0 }),
                                in: 1...365) {
                            Text("Tage: \(max(1, clearMinutes / 1440))")
                        }
                    }
                } header: {
                    Text("Chat")
                } footer: {
                    Text("Home Control merkt sich das laufende Gespräch, damit sie Rückfragen versteht. Kommt so lange keine neue Nachricht, beginnt ein neues Gespräch. Sofort leeren: Stift-Symbol oben im Chat.")
                }

                Section {
                    BackgroundPicker()
                    Toggle("Leuchtendes Home-Control-Zeichen", isOn: $glowOn)
                } header: {
                    Text("Aussehen")
                } footer: {
                    Text("Der Hintergrund gilt für Chat und Anruf und wird sofort übernommen. Polarlicht, Sternenhimmel, Ozean 3D und Farbfluss bewegen sich – im Stromsparmodus und bei „Bewegung reduzieren“ stehen sie still.") + Text(" ") + Text("Leuchtendes Zeichen: groß in der Mitte, bis du schreibst – danach pulsiert es oben links neben „Home Control“.")
                }

                Section {
                    SettingsThemePicker()
                } header: {
                    Text("Einstellungs-Menü")
                } footer: {
                    Text("Farbe dieses Menüs: wie das iPhone (hell oder dunkel), hell, dunkel oder eine eigene Farbe.")
                }

                Section {
                    Button {
                        showServerSettings = true
                    } label: {
                        Label("Server-Einstellungen öffnen", systemImage: "slider.horizontal.3")
                    }
                } header: {
                    Text("Home-Control-Server")
                } footer: {
                    Text("Ändere Ruhezeiten, wer angerufen wird, Grenzen und mehr direkt vom iPhone. Alles Weitere steht in Home Assistant in der Seitenleiste unter „Home Control“.")
                }

                Section {
                    // Logo mit Name und Entwickler
                    HStack(spacing: 14) {
                        HCAvatar(size: 60)
                        VStack(alignment: .leading, spacing: 3) {
                            Text("Home Control").font(.title2.bold())
                            Link("by Niko.T · @niko-apps", destination: URL(string: "https://github.com/niko-apps")!)
                                .font(.callout.weight(.semibold))
                        }
                    }
                    .padding(.vertical, 6)
                    LabeledContent("Version", value: HCConfig.appVersion)
                    NavigationLink("Lizenz (MIT)") { LicenseView() }
                    Link(destination: URL(string: "https://github.com/niko-apps/homecontrol#readme")!) {
                        Label("Anleitung & Projekt auf GitHub", systemImage: "book")
                    }
                    Link(destination: URL(string: "https://niko-apps.github.io/homecontrol/privacy.html")!) {
                        Label("Datenschutzerklärung", systemImage: "hand.raised")
                    }
                    Link(destination: URL(string: "https://niko-apps.github.io/homecontrol/impressum.html")!) {
                        Label("Impressum", systemImage: "building.columns")
                    }
                    Link(destination: URL(string: "https://niko-apps.github.io/homecontrol/support.html")!) {
                        Label("Hilfe & Support", systemImage: "questionmark.circle")
                    }
                } header: {
                    Text("Über Home Control")
                } footer: {
                    Text("Home Control ist kostenlos und quelloffen. Von Niko.T · © 2026 · MIT-Lizenz")
                }

                Section {
                    Toggle("Demo-Modus", isOn: $demo)
                } header: {
                    Text("Ausprobieren")
                } footer: {
                    Text("Ohne eigenen Server testen: Chat, Tür-Knöpfe und ein Demo-Anruf mit Beispieldaten. Es wird nichts geschaltet.")
                }
            }
            .hvSettingsTheme()
            // Am ganzen Formular, nicht an einem Abschnitt: sonst schließt SwiftUI das Fenster sofort wieder.
            // Vollbild statt Blatt: Beim Blatt kämpft das Herunterwischen mit dem Scrollen der Seite.
            .fullScreenCover(isPresented: $showServerSettings) { ServerSettingsView() }
            .navigationTitle("Einstellungen")
            .toolbar {
                ToolbarItem(placement: .cancellationAction) {
                    Button("Abbrechen") { dismiss() }
                }
                ToolbarItem(placement: .confirmationAction) {
                    Button("Sichern") {
                        save()
                        dismiss()
                    }
                }
            }
        }
    }

    private func apply() {
        HCConfig.localHost = localHost
        HCConfig.remoteHost = remoteHost
        HCConfig.port = Int(port.trimmingCharacters(in: .whitespaces)) ?? 8000
        HCConfig.connectionMode = mode
        HCConfig.apiSecret = secret
        HCConfig.pushMode = pushMode
        HCConfig.demoMode = demo
        HCConfig.phoneName = phoneName
    }

    private func save() {
        apply()
        HCConfig.doorLockID = lockID
        HCConfig.doorLockName = locks.first(where: { $0.id == lockID })?.name ?? (lockID.isEmpty ? "" : lockName)
        PushManager.shared.registerTokenOnServer()
    }

    private func testConnection() async {
        testing = true
        defer { testing = false }
        apply()
        guard let health = HCConfig.request("/health") else {
            testResult = String(localized: "❌ Bitte zuerst eine Adresse eintragen.")
            return
        }
        do {
            let (_, resp) = try await URLSession.shared.data(for: health)
            guard (resp as? HTTPURLResponse)?.statusCode == 200 else {
                testResult = String(localized: "❌ Server antwortet, aber nicht wie erwartet.")
                return
            }
            if secret.isEmpty {
                testResult = String(localized: "✅ Erreichbar. Tippe auf „Sichern“ und wähle dann aus, wer du bist.")
                return
            }
            guard let req = HCConfig.request("/locks") else { return }
            let (data, lockResp) = try await URLSession.shared.data(for: req)
            if (lockResp as? HTTPURLResponse)?.statusCode == 401 {
                testResult = String(localized: "⚠️ Server erreichbar, aber das Passwort stimmt nicht.")
                return
            }
            let json = try JSONSerialization.jsonObject(with: data) as? [String: Any]
            let list = (json?["locks"] as? [[String: String]]) ?? []
            locks = list.compactMap { item in
                guard let id = item["id"] else { return nil }
                return (id, item["name"] ?? id)
            }
            if lockID.isEmpty, locks.count == 1 { lockID = locks[0].id }
            testResult = String(localized: "✅ Verbunden. \(locks.count) Schloss/Schlösser gefunden.")
        } catch {
            testResult = String(localized: "❌ Nicht erreichbar: \(error.localizedDescription)")
        }
    }
}


/// Lizenztext (wird mit der App ausgeliefert).
struct LicenseView: View {
    private var text: String {
        guard let url = Bundle.main.url(forResource: "LICENSE", withExtension: "txt"),
              let t = try? String(contentsOf: url, encoding: .utf8) else { return "MIT License" }
        return t
    }
    var body: some View {
        ScrollView {
            Text(text)
                .font(.system(.footnote, design: .monospaced))
                .textSelection(.enabled)
                .padding()
        }
        .navigationTitle("Lizenz")
    }
}
