//  Home Control – © 2026 Niko.T (github.com/niko-apps) · MIT-Lizenz
import Combine
import PhotosUI
import SwiftUI

// MARK: - Hintergründe

/// Wählbare Hintergründe. Die eingebauten werden gezeichnet (scharf auf jedem iPhone, keine Bilddateien).
enum HCBackground: String, CaseIterable, Identifiable {
    case glas, mondnacht, abendrot, polarlicht, sterne, ozean, farben, foto
    var id: String { rawValue }

    static let storageKey = "hc_background2"   // neuer Schlüssel: alle starten einmal im neuen Aussehen

    var title: String {
        switch self {
        case .glas: "Home Control"
        case .mondnacht: String(localized: "Nachthimmel")
        case .abendrot: String(localized: "Abendrot")
        case .polarlicht: String(localized: "Polarlicht")
        case .sterne: String(localized: "Sternenhimmel")
        case .ozean: String(localized: "Ozean 3D")
        case .farben: String(localized: "Farbfluss")
        case .foto: String(localized: "Eigenes Foto")
        }
    }

    /// Akzentfarbe passend zum Hintergrund (Senden-Knopf, eigene Nachrichten).
    /// Bewegt sich (live gezeichnet).
    var isAnimated: Bool { [.polarlicht, .sterne, .ozean, .farben].contains(self) }

    var accent: [Color] {
        switch self {
        case .glas: [Color(red: 0.49, green: 0.98, blue: 0.90), Color(red: 0.12, green: 0.78, blue: 0.67)]
        case .mondnacht: [Color(red: 0.55, green: 0.42, blue: 1.0), Color(red: 0.36, green: 0.30, blue: 0.95)]
        case .abendrot: [Color(red: 1.0, green: 0.55, blue: 0.45), Color(red: 0.85, green: 0.33, blue: 0.62)]
        case .polarlicht: [Color(red: 0.20, green: 0.85, blue: 0.65), Color(red: 0.15, green: 0.55, blue: 0.85)]
        case .ozean: [Color(red: 0.25, green: 0.70, blue: 1.0), Color(red: 0.12, green: 0.42, blue: 0.90)]
        case .sterne: [Color(red: 0.62, green: 0.40, blue: 1.0), Color(red: 0.30, green: 0.36, blue: 0.95)]
        case .farben: [Color(red: 0.95, green: 0.45, blue: 0.62), Color(red: 0.55, green: 0.25, blue: 0.85)]
        case .foto: [Color(red: 0.55, green: 0.42, blue: 1.0), Color(red: 0.36, green: 0.30, blue: 0.95)]
        }
    }

    /// Schrift auf der Akzentfarbe: dunkel auf Türkis, sonst weiß.
    var ink: Color { self == .glas ? Color(red: 0.03, green: 0.13, blue: 0.11) : .white }
}

/// Eigenes Hintergrundfoto: liegt verkleinert im Dokumente-Ordner der App.
enum BackgroundPhoto {
    static var url: URL {
        FileManager.default.urls(for: .documentDirectory, in: .userDomainMask)[0]
            .appendingPathComponent("hc_background.jpg")
    }

    static func load() -> UIImage? {
        guard let data = try? Data(contentsOf: url) else { return nil }
        return UIImage(data: data)
    }

    /// Speichert ein gewähltes Foto (max. 2000 px Kantenlänge).
    static func save(_ data: Data) -> Bool {
        guard let image = UIImage(data: data) else { return false }
        let maxSide: CGFloat = 2000
        let scale = min(1, maxSide / max(image.size.width, image.size.height))
        let size = CGSize(width: image.size.width * scale, height: image.size.height * scale)
        let resized = UIGraphicsImageRenderer(size: size).image { _ in image.draw(in: CGRect(origin: .zero, size: size)) }
        guard let jpg = resized.jpegData(compressionQuality: 0.85) else { return false }
        return (try? jpg.write(to: url, options: .atomic)) != nil
    }
}

/// Zeichnet den gewählten Hintergrund bildschirmfüllend.
struct HCBackdrop: View {
    let style: HCBackground
    var photoVersion = 0
    /// false = Standbild (z. B. kleine Vorschau in den Einstellungen)
    var animated = true

    var body: some View {
        ZStack {
            switch style {
            case .glas: GlassRoom()
            case .mondnacht: NightSky()
            case .abendrot: Sunset()
            // speed: 1 = ursprüngliches Tempo. Ozean bewusst sehr ruhig.
            case .polarlicht: AnimatedShader(name: "hvAurora", animated: animated, speed: 0.963)
            case .sterne: AnimatedShader(name: "hvStars", animated: animated, speed: 0.9)
            case .ozean: AnimatedShader(name: "hvOcean", animated: animated, speed: 0.35)
            case .farben: AnimatedShader(name: "hvFlow", animated: animated, speed: 0.9)
            case .foto:
                if let img = BackgroundPhoto.load() {
                    GeometryReader { geo in
                        Image(uiImage: img)
                            .resizable()
                            .scaledToFill()
                            .frame(width: geo.size.width, height: geo.size.height)
                            .clipped()
                    }
                    // Abdunkeln, damit Text auf jedem Foto lesbar bleibt
                    LinearGradient(colors: [.black.opacity(0.45), .black.opacity(0.15), .black.opacity(0.55)],
                                   startPoint: .top, endPoint: .bottom)
                } else {
                    NightSky()
                }
            }
        }
        .id(photoVersion)
        .ignoresSafeArea()
    }
}

/// Animierter Hintergrund aus Backgrounds.metal. Steht still bei „Bewegung reduzieren“ und im Stromsparmodus.
private struct AnimatedShader: View {
    let name: String
    var animated = true
    var speed: Double = 1
    @Environment(\.accessibilityReduceMotion) private var reduceMotion
    @State private var lowPower = ProcessInfo.processInfo.isLowPowerModeEnabled
    private static let start = Date()

    var body: some View {
        TimelineView(.animation(minimumInterval: 1.0 / 30, paused: !animated || reduceMotion || lowPower)) { context in
            let seconds = context.date.timeIntervalSince(Self.start).truncatingRemainder(dividingBy: 3600)
            GeometryReader { geo in
                Rectangle()
                    .fill(.black)
                    .colorEffect(ShaderLibrary.default[dynamicMember: name](.float2(geo.size), .float(Float(seconds * speed) + 20)))
            }
        }
        .onReceive(NotificationCenter.default.publisher(for: .NSProcessInfoPowerStateDidChange)) { _ in
            lowPower = ProcessInfo.processInfo.isLowPowerModeEnabled
        }
    }
}

/// Sterne an festen (pseudo-zufälligen) Positionen – flackert nicht bei jedem Neuzeichnen.
private struct StarField: View {
    var count = 90
    var maxY: CGFloat = 1

    var body: some View {
        Canvas { ctx, size in
            var seed: UInt64 = 42
            func rnd() -> CGFloat {
                seed = seed &* 6364136223846793005 &+ 1442695040888963407
                return CGFloat((seed >> 33) % 10_000) / 10_000
            }
            for _ in 0..<count {
                let x = rnd() * size.width
                let y = rnd() * size.height * maxY
                let r = 0.6 + rnd() * 1.6
                let a = 0.35 + rnd() * 0.65
                ctx.fill(Path(ellipseIn: CGRect(x: x, y: y, width: r, height: r)), with: .color(.white.opacity(a)))
            }
        }
    }
}

/// Neutrales Dunkelgrau mit etwas Türkis und Orange – wie der Hintergrund der Home-Control-Oberfläche.
private struct GlassRoom: View {
    var body: some View {
        GeometryReader { geo in
            let w = geo.size.width, h = geo.size.height
            ZStack {
                LinearGradient(colors: [Color(red: 0.17, green: 0.17, blue: 0.17), Color(red: 0.22, green: 0.22, blue: 0.21), Color(red: 0.15, green: 0.15, blue: 0.15)],
                               startPoint: .top, endPoint: .bottom)
                RadialGradient(colors: [Color(red: 0.62, green: 0.33, blue: 0.22).opacity(0.10), .clear],
                               center: UnitPoint(x: 1.05, y: 0.08), startRadius: 0, endRadius: max(w, h * 0.55))
                RadialGradient(colors: [Color(red: 0.12, green: 0.60, blue: 0.53).opacity(0.20), .clear],
                               center: UnitPoint(x: -0.1, y: 0.95), startRadius: 0, endRadius: max(w, h * 0.55))
            }
        }
    }
}

private struct NightSky: View {
    var body: some View {
        ZStack {
            LinearGradient(colors: [Color(red: 0.05, green: 0.04, blue: 0.16),
                                    Color(red: 0.16, green: 0.10, blue: 0.36),
                                    Color(red: 0.36, green: 0.20, blue: 0.52)],
                           startPoint: .top, endPoint: .bottom)
            StarField(count: 140, maxY: 0.9)
        }
    }
}

private struct Sunset: View {
    var body: some View {
        ZStack {
            LinearGradient(colors: [Color(red: 0.20, green: 0.12, blue: 0.38),
                                    Color(red: 0.72, green: 0.30, blue: 0.52),
                                    Color(red: 1.0, green: 0.55, blue: 0.40),
                                    Color(red: 1.0, green: 0.78, blue: 0.52)],
                           startPoint: .top, endPoint: .bottom)
            StarField(count: 40, maxY: 0.3)
            GeometryReader { geo in
                let w = geo.size.width, h = geo.size.height
                Circle()
                    .fill(RadialGradient(colors: [Color(red: 1, green: 0.95, blue: 0.75), Color(red: 1, green: 0.7, blue: 0.4).opacity(0)],
                                         center: .center, startRadius: 0, endRadius: w * 0.45))
                    .frame(width: w * 0.9, height: w * 0.9)
                    .position(x: w * 0.5, y: h * 0.74)
                hills(w: w, h: h, base: 0.80, amp: 0.05, phase: 0.3)
                    .fill(Color(red: 0.42, green: 0.18, blue: 0.40).opacity(0.85))
                hills(w: w, h: h, base: 0.86, amp: 0.04, phase: 1.7)
                    .fill(Color(red: 0.24, green: 0.10, blue: 0.28))
            }
        }
    }

    private func hills(w: CGFloat, h: CGFloat, base: CGFloat, amp: CGFloat, phase: CGFloat) -> Path {
        Path { p in
            p.move(to: CGPoint(x: 0, y: h))
            for i in stride(from: 0, through: 60, by: 1) {
                let x = w * CGFloat(i) / 60
                let y = h * (base + amp * sin(CGFloat(i) / 60 * .pi * 2.4 + phase))
                p.addLine(to: CGPoint(x: x, y: y))
            }
            p.addLine(to: CGPoint(x: w, y: h))
            p.closeSubpath()
        }
    }
}

// MARK: - Bausteine im Glas-Look

extension View {
    /// Halbtransparente "Glas"-Fläche mit hellem Rand und weichem Schatten.
    func hvGlass<S: Shape>(_ shape: S, strong: Bool = false) -> some View {
        background(.ultraThinMaterial, in: shape)
            .overlay(shape.stroke(.white.opacity(strong ? 0.45 : 0.22), lineWidth: strong ? 1.5 : 1))
            .shadow(color: .black.opacity(strong ? 0.35 : 0.2), radius: strong ? 14 : 8, y: 4)
    }
}

/// Das Home-Control-Zeichen (wie das App-Icon): Haus mit Schallwellen. Gezeichnet im 1024er-Raster des Icons.
enum HCMark {
    static let teal = Color(red: 0.37, green: 0.95, blue: 0.82)
    static let blue = Color(red: 0.23, green: 0.63, blue: 1.0)

    static func house() -> Path {
        Path { p in
            p.move(to: CGPoint(x: 262, y: 520))
            p.addLine(to: CGPoint(x: 512, y: 300))
            p.addLine(to: CGPoint(x: 762, y: 520))
            p.addLine(to: CGPoint(x: 762, y: 760))
            p.addQuadCurve(to: CGPoint(x: 722, y: 800), control: CGPoint(x: 762, y: 800))
            p.addLine(to: CGPoint(x: 302, y: 800))
            p.addQuadCurve(to: CGPoint(x: 262, y: 760), control: CGPoint(x: 262, y: 800))
            p.closeSubpath()
        }
    }

    /// Mittelpunkt der Wellen = Punkt unter dem Dach.
    static let dot = CGPoint(x: 512, y: 440)

    /// Drei Bögen, die vom Punkt oben nach unten strahlen.
    static func wave(_ i: Int) -> Path {
        let r: [CGFloat] = [95, 170, 245]
        return Path { p in
            p.addArc(center: dot, radius: r[i], startAngle: .degrees(90 - 41), endAngle: .degrees(90 + 41), clockwise: false)
        }
    }

    static func draw(_ ctx: inout GraphicsContext, size: CGSize, monochrome: Color? = nil) {
        let s = min(size.width, size.height) / 1024
        ctx.translateBy(x: (size.width - 1024 * s) / 2, y: (size.height - 1024 * s) / 2)
        ctx.scaleBy(x: s, y: s)
        let grad: GraphicsContext.Shading = monochrome.map { .color($0) }
            ?? .linearGradient(Gradient(colors: [teal, blue]), startPoint: CGPoint(x: 262, y: 300), endPoint: CGPoint(x: 762, y: 800))
        ctx.stroke(house(), with: grad, style: StrokeStyle(lineWidth: 56, lineJoin: .round))
        let ops: [Double] = [1, 0.8, 0.55]
        for i in 0..<3 {
            ctx.stroke(wave(i), with: .color((monochrome ?? .white).opacity(ops[i])),
                       style: StrokeStyle(lineWidth: 34, lineCap: .round))
        }
        ctx.fill(Path(ellipseIn: CGRect(x: dot.x - 30, y: dot.y - 30, width: 60, height: 60)), with: monochrome.map { .color($0) } ?? .color(teal))
    }
}

/// Runder Home-Control-Avatar mit dem Haus-Zeichen des App-Icons.
struct HCAvatar: View {
    var size: CGFloat = 40
    var accent: [Color] = HCBackground.glas.accent

    var body: some View {
        ZStack {
            Circle().fill(LinearGradient(colors: [Color(red: 0.06, green: 0.11, blue: 0.20), Color(red: 0.04, green: 0.16, blue: 0.23)],
                                         startPoint: .topLeading, endPoint: .bottomTrailing))
            // Das Haus sitzt im Icon etwas unter der Mitte → leicht nach oben schieben.
            Canvas { ctx, sz in HCMark.draw(&ctx, size: sz) }
                .frame(width: size * 1.25, height: size * 1.25)
                .offset(y: -size * 0.045)
        }
        .frame(width: size, height: size)
        .clipShape(Circle())
        .overlay(Circle().stroke(LinearGradient(colors: accent, startPoint: .topLeading, endPoint: .bottomTrailing).opacity(0.9), lineWidth: max(1, size * 0.035)))
        .shadow(color: accent.first!.opacity(0.55), radius: size * 0.22)
    }
}

// MARK: - Auswahl in den Einstellungen

struct BackgroundPicker: View {
    @AppStorage(HCBackground.storageKey) private var selected = HCBackground.glas.rawValue
    @AppStorage("hc_background_version") private var photoVersion = 0
    @State private var pickerItem: PhotosPickerItem?
    @State private var photoError = ""

    var body: some View {
        VStack(alignment: .leading, spacing: 10) {
            ScrollView(.horizontal, showsIndicators: false) {
                HStack(spacing: 12) {
                    ForEach(HCBackground.allCases.filter { $0 != .foto || BackgroundPhoto.load() != nil }) { bg in
                        Button { selected = bg.rawValue } label: {
                            VStack(spacing: 6) {
                                HCBackdrop(style: bg, photoVersion: photoVersion, animated: false)
                                    .frame(width: 70, height: 120)
                                    .clipShape(RoundedRectangle(cornerRadius: 14))
                                    .overlay(RoundedRectangle(cornerRadius: 14)
                                        .stroke(selected == bg.rawValue ? Color.accentColor : .clear, lineWidth: 3))
                                Text(bg.title).font(.caption2).foregroundStyle(.primary)
                            }
                        }
                        .buttonStyle(.plain)
                    }
                }
                .padding(.vertical, 4)
            }
            PhotosPicker(selection: $pickerItem, matching: .images) {
                Label("Eigenes Foto wählen …", systemImage: "photo.on.rectangle")
            }
            if !photoError.isEmpty {
                Text(photoError).font(.footnote).foregroundStyle(.red)
            }
        }
        .onChange(of: pickerItem) { _, item in
            guard let item else { return }
            Task {
                if let data = try? await item.loadTransferable(type: Data.self), BackgroundPhoto.save(data) {
                    photoVersion += 1
                    selected = HCBackground.foto.rawValue
                    photoError = ""
                } else {
                    photoError = String(localized: "Das Foto konnte nicht geladen werden.")
                }
                pickerItem = nil
            }
        }
    }
}
