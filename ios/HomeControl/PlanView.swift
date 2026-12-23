//  Home Control – © 2026 Niko.T (github.com/niko-apps) · MIT-Lizenz
import SwiftUI

/// Hausplan: Räume als Flächen, Geräte als Punkte. Antippen schaltet, Admins können per Finger verschieben.
struct PlanView: View {
    struct Room: Identifiable { let id: String, name: String; var x, y, w, h: Double; let occupied: Bool, temp: String?, lit: Bool }
    struct Dev: Identifiable { let id: String, name: String, domain: String, state: String, on: Bool, canControl: Bool, room: String?; var x, y: Double? }

    @State private var planW = 1000.0
    @State private var planH = 650.0
    @State private var rooms: [Room] = []
    @State private var devs: [Dev] = []
    @State private var bg: String?
    @State private var canEdit = false
    @State private var editing = false
    @State private var error: String?
    @State private var busy: Set<String> = []
    @State private var dragStart: [String: CGPoint] = [:]
    @State private var zoom: Double = 1          // 1 = ganze Breite, per zwei Fingern bis 3×
    @State private var zoomStart: Double = 1

    var body: some View {
        GeometryReader { geo in
            let scale = max(0.1, (geo.size.width - 24) / planW) * zoom
            ScrollView([.vertical, .horizontal]) {
                VStack(alignment: .leading, spacing: 10) {
                    Text(editing ? "Geräte und Räume verschieben – wird sofort gespeichert." : "Tippe ein Gerät an, um es zu schalten. Mit zwei Fingern vergrößern.")
                        .font(.footnote).foregroundStyle(.secondary)
                        .frame(maxWidth: geo.size.width - 24, alignment: .leading)
                    if let error { Label(error, systemImage: "exclamationmark.triangle.fill").foregroundStyle(.orange).font(.footnote) }
                    plan(scale: scale)
                        .frame(width: planW * scale, height: planH * scale, alignment: .topLeading)
                    if rooms.isEmpty && error == nil {
                        Text("Noch kein Hausplan – auf der Einstellungsseite unter „Hausplan“ anlegen.").foregroundStyle(.secondary)
                    }
                }
                .padding(12)
            }
            .simultaneousGesture(MagnifyGesture()
                .onChanged { zoom = min(3, max(1, zoomStart * $0.magnification)) }
                .onEnded { _ in zoomStart = zoom })
        }
        .navigationTitle("Hausplan")
        .navigationBarTitleDisplayMode(.inline)
        .toolbar {
            if canEdit {
                ToolbarItem(placement: .primaryAction) {
                    Button(editing ? "Fertig" : "Bearbeiten") { editing.toggle() }
                }
            }
        }
        .task {
            await load()
            while !Task.isCancelled {
                try? await Task.sleep(for: .seconds(5))
                if !editing && dragStart.isEmpty { await load() }
            }
        }
    }

    // MARK: Zeichnen

    @ViewBuilder private func plan(scale s: Double) -> some View {
        ZStack(alignment: .topLeading) {
            RoundedRectangle(cornerRadius: 16)
                .fill(LinearGradient(colors: [Color(red: 0.14, green: 0.16, blue: 0.23), Color(red: 0.08, green: 0.09, blue: 0.12)], startPoint: .topLeading, endPoint: .bottomTrailing))
            if let bg, let req = HCConfig.request("/images/" + bg) {
                AsyncImage(url: req.url) { $0.resizable().scaledToFill().opacity(0.55) } placeholder: { Color.clear }
                    .frame(width: planW * s, height: planH * s).clipped()
            }
            ForEach($rooms) { $r in
                roomView(r, scale: s)
                    .gesture(editing ? roomDrag($r, scale: s) : nil)
            }
            ForEach($devs) { $d in
                if let x = d.x, let y = d.y {
                    devView(d, scale: s)
                        .position(x: x * s, y: y * s)
                        .onTapGesture { if !editing { Task { await toggle(d) } } }
                        .gesture(editing ? devDrag($d, scale: s) : nil)
                }
            }
        }
        .clipShape(RoundedRectangle(cornerRadius: 16))
    }

    private func roomView(_ r: Room, scale s: Double) -> some View {
        ZStack(alignment: .topLeading) {
            RoundedRectangle(cornerRadius: 12)
                .fill(r.lit ? Color.yellow.opacity(0.10) : Color.white.opacity(0.04))
            RoundedRectangle(cornerRadius: 12)
                .strokeBorder(r.occupied ? Color.cyan.opacity(0.6) : Color.white.opacity(0.15),
                              style: StrokeStyle(lineWidth: 1.5, dash: editing ? [6, 4] : []))
            HStack(spacing: 6) {
                Text(r.name).font(s < 0.5 ? .system(size: 9, weight: .bold) : .caption.bold()).lineLimit(1)
                if let t = r.temp { Text(t).font(.caption2).foregroundStyle(.cyan) }
                if r.occupied { Image(systemName: "figure.stand").font(.caption2).foregroundStyle(.cyan) }
            }
            .foregroundStyle(.white).padding(7)
        }
        .frame(width: r.w * s, height: r.h * s)
        .offset(x: r.x * s, y: r.y * s)
    }

    private func devView(_ d: Dev, scale s: Double) -> some View {
        let size = min(40, max(18, 54 * s))
        return VStack(spacing: 2) {
            ZStack {
                Circle().fill(d.on ? Color(red: 0.25, green: 0.21, blue: 0.11) : Color(red: 0.17, green: 0.18, blue: 0.23))
                Circle().strokeBorder(d.on ? Color.yellow : Color.white.opacity(0.18), lineWidth: 1.5)
                Image(systemName: Self.symbol(d.domain)).font(.system(size: size * 0.42)).foregroundStyle(d.on ? .yellow : .white.opacity(0.85))
            }
            .frame(width: size, height: size)
            .shadow(color: d.on ? .yellow.opacity(0.6) : .clear, radius: 8)
            .opacity(busy.contains(d.id) ? 0.4 : 1)
            // Namen erst, wenn genug Platz ist (hineinzoomen).
            if s >= 0.55 { Text(d.name).font(.system(size: 9)).foregroundStyle(.white).lineLimit(1).frame(maxWidth: 66 * s) }
        }
        .contentShape(Rectangle())
        .accessibilityLabel("\(d.name), \(d.state)")
    }

    static func symbol(_ domain: String) -> String {
        switch domain {
        case "light": "lightbulb.fill"
        case "switch", "input_boolean": "powerplug.fill"
        case "climate": "thermometer.medium"
        case "fan": "fan.fill"
        case "media_player": "speaker.wave.2.fill"
        case "cover": "blinds.horizontal.closed"
        case "lock": "lock.fill"
        case "camera": "video.fill"
        case "vacuum": "sparkles"
        default: "circle.fill"
        }
    }

    // MARK: Verschieben

    private func devDrag(_ d: Binding<Dev>, scale s: Double) -> some Gesture {
        DragGesture(minimumDistance: 2)
            .onChanged { g in
                let start = dragStart[d.wrappedValue.id] ?? CGPoint(x: d.wrappedValue.x ?? 0, y: d.wrappedValue.y ?? 0)
                dragStart[d.wrappedValue.id] = start
                d.wrappedValue.x = min(planW, max(0, start.x + g.translation.width / s))
                d.wrappedValue.y = min(planH, max(0, start.y + g.translation.height / s))
            }
            .onEnded { _ in
                let v = d.wrappedValue
                dragStart[v.id] = nil
                Task { await send(["id": v.id, "x": v.x ?? 0, "y": v.y ?? 0]) }
            }
    }

    private func roomDrag(_ r: Binding<Room>, scale s: Double) -> some Gesture {
        DragGesture(minimumDistance: 2)
            .onChanged { g in
                let key = "room:" + r.wrappedValue.id
                let start = dragStart[key] ?? CGPoint(x: r.wrappedValue.x, y: r.wrappedValue.y)
                dragStart[key] = start
                let nx = min(planW - r.wrappedValue.w, max(0, start.x + g.translation.width / s))
                let ny = min(planH - r.wrappedValue.h, max(0, start.y + g.translation.height / s))
                let dx = nx - r.wrappedValue.x, dy = ny - r.wrappedValue.y
                r.wrappedValue.x = nx; r.wrappedValue.y = ny
                for i in devs.indices where devs[i].room == r.wrappedValue.id {
                    if let x = devs[i].x, let y = devs[i].y { devs[i].x = x + dx; devs[i].y = y + dy }
                }
            }
            .onEnded { _ in
                let v = r.wrappedValue
                dragStart["room:" + v.id] = nil
                let mine = devs.filter { $0.room == v.id && $0.x != nil }.map { ["id": $0.id, "x": $0.x ?? 0, "y": $0.y ?? 0] as [String: Any] }
                Task { await send(["id": "room:" + v.id, "x": v.x, "y": v.y, "devices": mine]) }
            }
    }

    // MARK: Server

    private func load() async {
        await HCConfig.ensureRoute()
        guard let req = HCConfig.request("/floorplan") else { return }
        do {
            let (data, resp) = try await URLSession.shared.data(for: req)
            guard (resp as? HTTPURLResponse)?.statusCode == 200,
                  let j = try JSONSerialization.jsonObject(with: data) as? [String: Any] else { throw URLError(.badServerResponse) }
            planW = j["w"] as? Double ?? 1000; planH = j["h"] as? Double ?? 650
            bg = j["bg"] as? String
            canEdit = j["canEdit"] as? Bool ?? false
            rooms = (j["rooms"] as? [[String: Any]] ?? []).map {
                Room(id: $0["id"] as? String ?? "", name: $0["name"] as? String ?? "",
                     x: $0["x"] as? Double ?? 0, y: $0["y"] as? Double ?? 0, w: $0["w"] as? Double ?? 100, h: $0["h"] as? Double ?? 100,
                     occupied: $0["occupied"] as? Bool ?? false, temp: $0["temp"] as? String, lit: ($0["on"] as? Int ?? 0) > 0)
            }
            devs = (j["devices"] as? [[String: Any]] ?? []).map {
                Dev(id: $0["id"] as? String ?? "", name: $0["name"] as? String ?? "", domain: $0["domain"] as? String ?? "",
                    state: $0["state"] as? String ?? "", on: $0["on"] as? Bool ?? false, canControl: $0["canControl"] as? Bool ?? false,
                    room: $0["room"] as? String, x: $0["x"] as? Double, y: $0["y"] as? Double)
            }
            error = nil
        } catch {
            self.error = String(localized: "Ich erreiche Home Control gerade nicht.")
        }
    }

    private func send(_ json: [String: Any]) async {
        guard let req = HCConfig.request("/floorplan/place", method: "POST", json: json),
              let (_, resp) = try? await URLSession.shared.data(for: req) else { return }
        if (resp as? HTTPURLResponse)?.statusCode != 200 { await load() }
    }

    private func toggle(_ d: Dev) async {
        guard d.canControl, ["light", "switch", "fan", "input_boolean", "cover", "media_player"].contains(d.domain), d.state != "unavailable" else { return }
        busy.insert(d.id)
        UIImpactFeedbackGenerator(style: .light).impactOccurred()
        let service = d.domain == "media_player" ? "media_play_pause" : "toggle"
        if let req = HCConfig.request("/control", method: "POST", json: ["entity_id": d.id, "service": service]) {
            _ = try? await URLSession.shared.data(for: req)
        }
        try? await Task.sleep(for: .milliseconds(600))
        await load()
        busy.remove(d.id)
    }
}
