//  Home Control – © 2026 Niko.T (github.com/niko-apps) · MIT-Lizenz
import SwiftUI
import UIKit

/// Farbe des Einstellungs-Menüs (das Blatt, das über das Zahnrad aufgeht).
enum SettingsTheme: String, CaseIterable, Identifiable {
    case system, light, dark, custom
    var id: String { rawValue }
    static let key = "hc_settings_theme"
    static let colorKey = "hc_settings_color"

    var title: String {
        switch self {
        case .system: String(localized: "Wie das iPhone")
        case .light: String(localized: "Hell")
        case .dark: String(localized: "Dunkel")
        case .custom: String(localized: "Eigene Farbe")
        }
    }
}

extension Color {
    init?(hvHex: String) {
        var s = hvHex.trimmingCharacters(in: .whitespaces)
        if s.hasPrefix("#") { s.removeFirst() }
        guard s.count == 6, let v = UInt64(s, radix: 16) else { return nil }
        self.init(red: Double((v >> 16) & 0xFF) / 255, green: Double((v >> 8) & 0xFF) / 255, blue: Double(v & 0xFF) / 255)
    }

    var hvHex: String {
        var r: CGFloat = 0, g: CGFloat = 0, b: CGFloat = 0, a: CGFloat = 0
        UIColor(self).getRed(&r, green: &g, blue: &b, alpha: &a)
        return String(format: "#%02X%02X%02X", Int(max(0, min(1, r)) * 255), Int(max(0, min(1, g)) * 255), Int(max(0, min(1, b)) * 255))
    }

    /// Helle Farbe → dunkle Schrift.
    var hvIsLight: Bool {
        var r: CGFloat = 0, g: CGFloat = 0, b: CGFloat = 0, a: CGFloat = 0
        UIColor(self).getRed(&r, green: &g, blue: &b, alpha: &a)
        return 0.299 * r + 0.587 * g + 0.114 * b > 0.6
    }
}

/// Wendet die gewählte Farbe auf ein Einstellungs-Blatt an.
struct SettingsThemeModifier: ViewModifier {
    @AppStorage(SettingsTheme.key) private var raw = SettingsTheme.dark.rawValue
    @AppStorage(SettingsTheme.colorKey) private var hex = "#5E6670"   // Quarzgrau als Vorschlag
    @Environment(\.colorScheme) private var systemScheme

    private var theme: SettingsTheme { SettingsTheme(rawValue: raw) ?? .dark }
    private var custom: Color { Color(hvHex: hex) ?? .gray }

    private var scheme: ColorScheme? {
        switch theme {
        case .system: nil
        case .light: .light
        case .dark: .dark
        case .custom: custom.hvIsLight ? .light : .dark
        }
    }

    func body(content: Content) -> some View {
        if theme == .custom {
            content
                .scrollContentBackground(.hidden)
                .background(custom.ignoresSafeArea())
                .tint(custom.hvIsLight ? .black : .white)
                .preferredColorScheme(scheme)
                .presentationBackground(custom)
        } else {
            content
                .scrollContentBackground(theme == .dark ? .hidden : .automatic)
                .background { if theme == .dark { HCBackdrop(style: .glas) } }
                .tint(theme == .dark ? HCBackground.glas.accent[1] : Color(red: 0.04, green: 0.50, blue: 0.43))
                .preferredColorScheme(scheme)
        }
    }
}

extension View {
    func hvSettingsTheme() -> some View { modifier(SettingsThemeModifier()) }
}

/// Auswahl in den Einstellungen.
struct SettingsThemePicker: View {
    @AppStorage(SettingsTheme.key) private var raw = SettingsTheme.dark.rawValue
    @AppStorage(SettingsTheme.colorKey) private var hex = "#5E6670"

    var body: some View {
        Picker("Farbe dieses Menüs", selection: $raw) {
            ForEach(SettingsTheme.allCases) { Text($0.title).tag($0.rawValue) }
        }
        if raw == SettingsTheme.custom.rawValue {
            ColorPicker("Eigene Farbe", selection: Binding(
                get: { Color(hvHex: hex) ?? .gray },
                set: { hex = $0.hvHex }), supportsOpacity: false)
            HStack(spacing: 10) {
                ForEach([("Quarzgrau", "#5E6670"), ("Sand", "#E8DFD0"), ("Nachtblau", "#1C2A44"), ("Salbei", "#7C9A86")], id: \.1) { name, h in
                    Button { hex = h } label: {
                        VStack(spacing: 4) {
                            Circle().fill(Color(hvHex: h)!).frame(width: 30, height: 30)
                                .overlay(Circle().stroke(hex == h ? Color.accentColor : .secondary.opacity(0.4), lineWidth: hex == h ? 3 : 1))
                            Text(LocalizedStringKey(name)).font(.caption2)
                        }
                    }
                    .buttonStyle(.plain)
                    .frame(maxWidth: .infinity)
                }
            }
        }
    }
}
