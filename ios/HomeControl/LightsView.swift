//  Home Control – © 2026 Niko.T (github.com/niko-apps) · MIT-Lizenz
import SwiftUI

/// Wetterdaten (lädt die Haus-Seite, damit die Karte nur erscheint, wenn es Wetter gibt).
@Observable final class WeatherModel {
    struct Day: Identifiable { let id = UUID(); let day: String, icon: String, high: Double?, low: Double? }
    var available = false
    var icon = ""
    var text = ""
    var windUnit = "km/h"
    var temp: Double?
    var humidity: Double?
    var wind: Double?
    var days: [Day] = []

    @MainActor func load() async {
        await HCConfig.ensureRoute()
        guard let req = HCConfig.request("/weather"),
              let (data, _) = try? await URLSession.shared.data(for: req),
              let j = try? JSONSerialization.jsonObject(with: data) as? [String: Any],
              j["available"] as? Bool == true else { return }
        icon = j["icon"] as? String ?? ""; text = j["text"] as? String ?? ""
        temp = (j["temperature"] as? NSNumber)?.doubleValue; humidity = (j["humidity"] as? NSNumber)?.doubleValue
        wind = (j["wind"] as? NSNumber)?.doubleValue; windUnit = j["windUnit"] as? String ?? "km/h"
        let iso = ISO8601DateFormatter()
        let fmt = DateFormatter(); fmt.setLocalizedDateFormatFromTemplate("EEE")
        days = (j["forecast"] as? [[String: Any]] ?? []).map {
            let date = iso.date(from: ($0["date"] as? String ?? "").replacingOccurrences(of: #"\.\d+"#, with: "", options: .regularExpression))
            return Day(day: date.map { fmt.string(from: $0) } ?? "", icon: $0["icon"] as? String ?? "",
                       high: ($0["high"] as? NSNumber)?.doubleValue, low: ($0["low"] as? NSNumber)?.doubleValue)
        }
        available = true
    }
}

/// Kleine Wetter-Karte für die Haus-Seite (aktuelle Lage + 5 Tage).
struct WeatherCard: View {
    let w: WeatherModel
    var body: some View {
        VStack(alignment: .leading, spacing: 10) {
            HStack(spacing: 14) {
                Text(w.icon).font(.system(size: 42))
                VStack(alignment: .leading) {
                    Text(w.temp.map { "\(Int($0.rounded()))°" } ?? "–").font(.system(size: 34, weight: .bold))
                    Text(w.text).font(.subheadline).foregroundStyle(.secondary)
                }
                Spacer()
                VStack(alignment: .trailing, spacing: 3) {
                    if let h = w.humidity { Label("\(Int(h)) %", systemImage: "humidity.fill") }
                    if let v = w.wind { Label("\(Int(v.rounded())) \(w.windUnit)", systemImage: "wind") }
                }
                .font(.caption).foregroundStyle(.secondary)
            }
            if !w.days.isEmpty {
                HStack {
                    ForEach(w.days) { d in
                        VStack(spacing: 3) {
                            Text(d.day).font(.caption2).foregroundStyle(.secondary)
                            Text(d.icon)
                            Text(d.high.map { "\(Int($0.rounded()))°" } ?? "–").font(.caption.bold())
                            Text(d.low.map { "\(Int($0.rounded()))°" } ?? "").font(.caption2).foregroundStyle(.secondary)
                        }
                        .frame(maxWidth: .infinity)
                    }
                }
            }
        }
        .padding(.vertical, 4)
    }
}

/// Licht-Übersicht: Stimmungen fürs Haus und pro Raum, Lichter antippen und dimmen, Brenndauer heute.
struct LightsView: View {
    struct Light: Identifiable { let id: String, name: String; var on: Bool; let available: Bool; var brightness: Double; let dimmable: Bool, minutes: Int, canControl: Bool, image: String? }
    struct Room: Identifiable { var id: String { name }; let name: String; var lights: [Light] }
    struct Mode: Identifiable { let id: String, name: String, icon: String }

    @State private var rooms: [Room] = []
    @State private var modes: [Mode] = []
    @State private var total = 0
    @State private var onCount = 0
    @State private var minutesToday = 0
    @State private var error: String?
    @State private var busy = false

    var body: some View {
        List {
            if let error { Label(error, systemImage: "exclamationmark.triangle.fill").foregroundStyle(.orange) }
            Section {
                HStack {
                    Label("\(onCount) von \(total) an", systemImage: "lightbulb.fill").foregroundStyle(onCount > 0 ? .yellow : .secondary)
                    Spacer()
                    Text("heute \(Self.duration(minutesToday))").font(.caption).foregroundStyle(.secondary)
                }
                modeRow(room: "")
            } header: { Text("Ganzes Haus") }

            ForEach($rooms) { $room in
                Section {
                    ForEach($room.lights) { $l in lightRow($l) }
                    modeRow(room: room.name)
                } header: {
                    HStack { Text(room.name); Spacer(); Text("\(room.lights.filter(\.on).count)/\(room.lights.count)") }
                }
            }
        }
        .navigationTitle("Licht")
        .navigationBarTitleDisplayMode(.inline)
        .refreshable { await load() }
        .task { await load() }
    }

    private func modeRow(room: String) -> some View {
        ScrollView(.horizontal, showsIndicators: false) {
            HStack(spacing: 8) {
                ForEach(modes) { m in
                    Button { Task { await setMode(m.id, room: room) } } label: {
                        Text("\(m.icon) \(m.name)").font(.caption.bold()).padding(.horizontal, 10).padding(.vertical, 6)
                            .background(m.id == "aus" ? Color.secondary.opacity(0.2) : Color.yellow.opacity(0.22), in: Capsule())
                    }
                    .buttonStyle(.plain)
                }
            }
        }
        .disabled(busy)
    }

    private func lightRow(_ l: Binding<Light>) -> some View {
        let v = l.wrappedValue
        return VStack(alignment: .leading, spacing: 6) {
            HStack(spacing: 12) {
                DeviceThumb(image: v.image, symbol: "lightbulb.fill", on: v.on)
                VStack(alignment: .leading, spacing: 2) {
                    Text(v.name)
                    Text(!v.available ? String(localized: "nicht erreichbar") : v.on ? (v.dimmable ? "\(Int(v.brightness)) %" : String(localized: "an")) : String(localized: "aus"))
                        .font(.caption).foregroundStyle(.secondary)
                }
                Spacer()
                Toggle("", isOn: Binding(get: { v.on }, set: { new in l.wrappedValue.on = new; Task { await toggle(v.id) } }))
                    .labelsHidden().disabled(!v.canControl || !v.available)
            }
            if v.dimmable && v.canControl && v.available {
                Slider(value: l.brightness, in: 0...100, step: 5) { editing in
                    if !editing { Task { await dim(v.id, l.wrappedValue.brightness) } }
                }
                .tint(.yellow)
            }
        }
    }

    static func duration(_ m: Int) -> String { m >= 60 ? String(format: "%.1f Std.", Double(m) / 60) : "\(m) Min." }

    // MARK: Server
    private func load() async {
        await HCConfig.ensureRoute()
        guard let req = HCConfig.request("/lights") else { return }
        do {
            let (data, _) = try await URLSession.shared.data(for: req)
            guard let j = try JSONSerialization.jsonObject(with: data) as? [String: Any] else { return }
            total = j["total"] as? Int ?? 0; onCount = j["on"] as? Int ?? 0; minutesToday = j["minutesToday"] as? Int ?? 0
            modes = (j["modes"] as? [[String: Any]] ?? []).map { Mode(id: $0["id"] as? String ?? "", name: $0["name"] as? String ?? "", icon: $0["icon"] as? String ?? "") }
            rooms = (j["rooms"] as? [[String: Any]] ?? []).map { r in
                Room(name: r["name"] as? String ?? "", lights: (r["lights"] as? [[String: Any]] ?? []).map {
                    Light(id: $0["id"] as? String ?? "", name: $0["name"] as? String ?? "", on: $0["on"] as? Bool ?? false,
                          available: $0["available"] as? Bool ?? false, brightness: ($0["on"] as? Bool ?? false) ? Double($0["brightness"] as? Int ?? 100) : 0,
                          dimmable: $0["dimmable"] as? Bool ?? false, minutes: $0["minutesToday"] as? Int ?? 0,
                          canControl: $0["canControl"] as? Bool ?? false, image: $0["image"] as? String)
                })
            }
            error = nil
        } catch { self.error = String(localized: "Ich erreiche Home Control gerade nicht.") }
    }

    private func post(_ path: String, _ json: [String: Any]) async {
        guard let req = HCConfig.request(path, method: "POST", json: json) else { return }
        UIImpactFeedbackGenerator(style: .light).impactOccurred()
        _ = try? await URLSession.shared.data(for: req)
        try? await Task.sleep(for: .milliseconds(600))
        await load()
    }
    private func setMode(_ mode: String, room: String) async { busy = true; await post("/lights/mode", ["mode": mode, "room": room]); busy = false }
    private func toggle(_ id: String) async { await post("/control", ["entity_id": id, "service": "toggle"]) }
    private func dim(_ id: String, _ value: Double) async { await post("/lights/brightness", ["entity_id": id, "brightness": Int(value)]) }
}

/// Gerätebild aus der Haus-Karte (eigenes Bild) oder ein Symbol.
struct DeviceThumb: View {
    let image: String?
    let symbol: String
    var on = false

    var body: some View {
        ZStack {
            Circle().fill(on ? Color.yellow.opacity(0.18) : Color.secondary.opacity(0.15))
            if let image, let req = HCConfig.request("/images/" + image), let url = req.url {
                AsyncImage(url: url) { $0.resizable().scaledToFill() } placeholder: { Image(systemName: symbol).foregroundStyle(on ? .yellow : .secondary) }
                    .clipShape(Circle())
            } else {
                Image(systemName: symbol).foregroundStyle(on ? .yellow : .secondary)
            }
        }
        .frame(width: 34, height: 34)
    }
}
