//  Home Control – © 2026 Niko.T (github.com/niko-apps) · MIT-Lizenz
import LocalAuthentication
import SwiftUI

/// Haus auf einen Blick: Personen, Home Guard, was läuft, Geräte zum Schalten, Kameras und offene Aufgaben.
struct HouseView: View {
    @Environment(\.dismiss) private var dismiss
    @State private var status: [String: Any] = [:]
    @State private var devices: [Device] = []
    @State private var tasks: [HCTask] = []
    @State private var guardMode = "off"
    @State private var guardText = ""
    @State private var loading = true
    @State private var error: String?
    @State private var busy: Set<String> = []
    @State private var cameraShown: Device?
    @State private var weather = WeatherModel()

    struct Device: Identifiable, Hashable {
        let id: String, name: String, domain: String, area: String, state: String, unit: String?, canControl: Bool
        var image: String? = nil
        var isOn: Bool { ["on", "open", "playing", "heat", "cool", "auto"].contains(state) }
        var toggleable: Bool { canControl && ["light", "switch", "fan", "input_boolean"].contains(domain) && state != "unavailable" }
    }
    struct HCTask: Identifiable { let id: String, label: String, repeatText: String?, person: String? }

    var body: some View {
        NavigationStack {
            List {
                if let error {
                    Section { Label(error, systemImage: "exclamationmark.triangle.fill").foregroundStyle(.orange) }
                }
                if weather.available { Section { WeatherCard(w: weather) } }
                Section {
                    NavigationLink { PlanView() } label: { Label("Hausplan", systemImage: "square.split.2x2") }
                    NavigationLink { LightsView() } label: { Label("Licht", systemImage: "lightbulb.2.fill") }
                }
                personsSection
                guardSection
                runningSection
                devicesSection
                camerasSection
                tasksSection
            }
            .overlay { if loading && devices.isEmpty { ProgressView() } }
            .refreshable { await load() }
            .navigationTitle("Haus")
            .navigationBarTitleDisplayMode(.inline)
            .toolbar {
                ToolbarItem(placement: .confirmationAction) { Button("Fertig") { dismiss() } }
            }
            .sheet(item: $cameraShown) { CameraView(device: $0) }
        }
        .task { await load() }
        .task { await weather.load() }
    }

    // MARK: Abschnitte

    private var personsSection: some View {
        Section("Personen") {
            let list = status["personen"] as? [String] ?? []
            if list.isEmpty { Text("Keine Personen").foregroundStyle(.secondary) }
            ForEach(list, id: \.self) { line in
                let home = line.hasSuffix("zu Hause")
                Label(line, systemImage: home ? "house.fill" : "figure.walk")
                    .foregroundStyle(home ? .primary : .secondary)
            }
        }
    }

    private var guardSection: some View {
        Section {
            HStack {
                Image(systemName: guardMode == "off" ? "shield.slash" : "shield.lefthalf.filled")
                    .foregroundStyle(guardMode == "off" ? Color.secondary : Color.green)
                Text(guardText.isEmpty ? String(localized: "Unscharf") : guardText)
            }
            Picker("Modus", selection: Binding(get: { guardMode }, set: { new in Task { await setGuard(new) } })) {
                Text("Aus").tag("off")
                Text("Abwesend").tag("away")
                Text("Nacht").tag("night")
                Text("Urlaub").tag("vacation")
            }
            .pickerStyle(.segmented)
            .disabled(busy.contains("guard"))
        } header: { Text("Home Guard") } footer: {
            Text("Ausschalten nur mit Face ID. Welche Sensoren zählen, legst du in Home Assistant unter „Home Control → Home Guard“ fest.")
        }
    }

    private var runningSection: some View {
        let on = status["an"] as? [String] ?? []
        let open = status["offen"] as? [String] ?? []
        let unlocked = status["nicht_verschlossen"] as? [String] ?? []
        let climate = status["klima"] as? [String] ?? []
        return Section("Gerade") {
            if on.isEmpty && open.isEmpty && unlocked.isEmpty { Text("Alles aus und zu").foregroundStyle(.secondary) }
            ForEach(unlocked, id: \.self) { Label($0, systemImage: "lock.open.fill").foregroundStyle(.orange) }
            ForEach(open, id: \.self) { Label($0, systemImage: "door.left.hand.open") }
            ForEach(on, id: \.self) { Label($0, systemImage: "lightbulb.fill") }
            ForEach(climate, id: \.self) { Label($0, systemImage: "thermometer.medium") }
        }
    }

    private var devicesSection: some View {
        let toggles = devices.filter(\.toggleable)
        let areas = Array(Set(toggles.map { $0.area.isEmpty ? String(localized: "Ohne Raum") : $0.area })).sorted()
        return Group {
            ForEach(areas, id: \.self) { area in
                Section(area) {
                    ForEach(toggles.filter { ($0.area.isEmpty ? String(localized: "Ohne Raum") : $0.area) == area }) { d in
                        Toggle(isOn: Binding(get: { d.isOn }, set: { new in Task { await control(d, on: new) } })) {
                            HStack(spacing: 12) {
                                DeviceThumb(image: d.image, symbol: icon(d), on: d.isOn)
                                Text(d.name)
                            }
                        }
                        .disabled(busy.contains(d.id))
                    }
                }
            }
        }
    }

    @ViewBuilder private var camerasSection: some View {
        let cams = devices.filter { $0.domain == "camera" }
        if !cams.isEmpty {
            Section("Kameras") {
                ForEach(cams) { c in
                    Button { cameraShown = c } label: { Label(c.name, systemImage: "video.fill") }
                }
            }
        }
    }

    private var tasksSection: some View {
        Section {
            if tasks.isEmpty { Text("Keine offenen Aufgaben").foregroundStyle(.secondary) }
            ForEach(tasks) { t in
                VStack(alignment: .leading, spacing: 2) {
                    Text(t.label)
                    if let r = t.repeatText ?? t.person { Text(r).font(.caption).foregroundStyle(.secondary) }
                }
                .swipeActions {
                    Button(role: .destructive) { Task { await cancelTask(t) } } label: { Label("Löschen", systemImage: "trash") }
                }
            }
        } header: { Text("Aufgaben") } footer: {
            Text("Neue Aufgaben einfach im Chat sagen, z. B. „Ruf mich an, wenn die Waschmaschine fertig ist“.")
        }
    }

    private func icon(_ d: Device) -> String {
        switch d.domain {
        case "light": return d.isOn ? "lightbulb.fill" : "lightbulb"
        case "fan": return "fan"
        default: return d.isOn ? "power.circle.fill" : "power.circle"
        }
    }

    // MARK: Server

    private func get(_ path: String) async throws -> [String: Any] {
        await HCConfig.ensureRoute()
        guard let req = HCConfig.request(path) else { throw URLError(.badURL) }
        let (data, resp) = try await URLSession.shared.data(for: req)
        if (resp as? HTTPURLResponse)?.statusCode == 401 { throw HCError(String(localized: "Passwort falsch – bitte in den Einstellungen prüfen.")) }
        return (try? JSONSerialization.jsonObject(with: data) as? [String: Any]) ?? [:]
    }

    private func post(_ path: String, _ json: [String: Any]) async throws -> [String: Any] {
        guard let req = HCConfig.request(path, method: "POST", json: json) else { throw URLError(.badURL) }
        let (data, resp) = try await URLSession.shared.data(for: req)
        let obj = (try? JSONSerialization.jsonObject(with: data) as? [String: Any]) ?? [:]
        if let code = (resp as? HTTPURLResponse)?.statusCode, code >= 400 { throw HCError(obj["error"] as? String ?? "Fehler \(code)") }
        if let e = obj["error"] as? String { throw HCError(e) }
        return obj
    }

    private func load() async {
        loading = true
        defer { loading = false }
        do {
            async let s = get("/status")
            async let d = get("/devices")
            async let t = get("/tasks")
            async let a = get("/guard")
            status = try await s
            devices = (try await d)["devices"].flatMap { $0 as? [[String: Any]] }?.map { x in
                Device(id: x["id"] as? String ?? "", name: x["name"] as? String ?? "", domain: x["domain"] as? String ?? "",
                       area: x["area"] as? String ?? "", state: x["state"] as? String ?? "", unit: x["unit"] as? String,
                       canControl: x["canControl"] as? Bool ?? false, image: x["image"] as? String)
            } ?? []
            tasks = ((try await t)["tasks"] as? [[String: Any]] ?? []).map { x in
                let r = x["repeat"] as? String
                return HCTask(id: x["id"] as? String ?? "", label: x["label"] as? String ?? "",
                              repeatText: r == "daily" ? String(localized: "täglich") : r == "weekdays" ? String(localized: "werktags") : nil,
                              person: x["person"] as? String)
            }
            let sen = try await a
            guardMode = sen["mode"] as? String ?? "off"
            guardText = sen["status"] as? String ?? ""
            error = nil
        } catch {
            self.error = error.localizedDescription
        }
    }

    private func control(_ d: Device, on: Bool) async {
        busy.insert(d.id)
        defer { busy.remove(d.id) }
        do {
            _ = try await post("/control", ["entity_id": d.id, "service": on ? "turn_on" : "turn_off"])
            try? await Task.sleep(for: .milliseconds(600))
            await load()
        } catch { self.error = error.localizedDescription }
    }

    private func setGuard(_ mode: String) async {
        guard mode != guardMode else { return }
        busy.insert("guard")
        defer { busy.remove("guard") }
        var body: [String: Any] = ["mode": mode]
        if mode == "off" {
            let ctx = LAContext()
            guard (try? await ctx.evaluatePolicy(.deviceOwnerAuthenticationWithBiometrics,
                                                 localizedReason: String(localized: "Home Guard ausschalten"))) == true else { return }
            body["face_id_verified"] = true
        }
        do { _ = try await post("/guard", body); await load() } catch { self.error = error.localizedDescription }
    }

    private func cancelTask(_ t: HCTask) async {
        do { _ = try await post("/tasks/cancel", ["id": t.id]); tasks.removeAll { $0.id == t.id } } catch { self.error = error.localizedDescription }
    }
}

struct HCError: LocalizedError {
    let text: String
    init(_ text: String) { self.text = text }
    var errorDescription: String? { text }
}

/// Live-Bild einer Kamera (alle 2 Sekunden neu).
struct CameraView: View {
    let device: HouseView.Device
    @Environment(\.dismiss) private var dismiss
    @State private var image: UIImage?
    @State private var failed = false

    var body: some View {
        NavigationStack {
            ZStack {
                Color.black.ignoresSafeArea()
                if let image { Image(uiImage: image).resizable().scaledToFit() }
                else if failed { Label("Kein Bild", systemImage: "video.slash").foregroundStyle(.white) }
                else { ProgressView().tint(.white) }
            }
            .navigationTitle(device.name)
            .navigationBarTitleDisplayMode(.inline)
            .toolbar { ToolbarItem(placement: .confirmationAction) { Button("Fertig") { dismiss() } } }
        }
        .task {
            while !Task.isCancelled {
                if let req = HCConfig.request("/camera/" + device.id),
                   let (data, resp) = try? await URLSession.shared.data(for: req),
                   (resp as? HTTPURLResponse)?.statusCode == 200, let img = UIImage(data: data) {
                    image = img
                } else if image == nil { failed = true }
                try? await Task.sleep(for: .seconds(2))
            }
        }
    }
}
