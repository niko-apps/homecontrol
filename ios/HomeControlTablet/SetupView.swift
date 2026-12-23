//  Home Control Tablet (iPad) – © 2026 Niko.T (github.com/niko-apps) · MIT-Lizenz
import SwiftUI
import UIKit

private let teal = Color(red: 0.24, green: 0.95, blue: 0.82)
private let muted = Color(red: 0.65, green: 0.60, blue: 0.56)

/// Einmal einrichten: Adresse, Port, App-Passwort, Name. Danach in Home Control Person und Raum wählen.
struct SetupView: View {
    let model: TabletModel
    @State private var host = TabletConfig.host
    @State private var port = String(TabletConfig.port)
    @State private var secret = TabletConfig.secret
    @State private var name = TabletConfig.name
    @State private var msg = ""
    @State private var busy = false

    var body: some View {
        ScrollView {
            VStack(alignment: .leading, spacing: 16) {
                Text("Home Control Tablet").font(.system(size: 38, weight: .light))
                Text("Einmal einrichten: Adresse und Passwort wie beim Handy. Danach in Home Control unter Einstellungen → Wand-Tablets die Person und den Raum wählen.")
                    .foregroundStyle(muted)
                field("Adresse von Home Assistant (z. B. 192.168.1.5)", $host, keyboard: .URL)
                field("Port", $port, keyboard: .numberPad)
                VStack(alignment: .leading, spacing: 6) {
                    Text("App-Passwort").font(.footnote).foregroundStyle(muted)
                    SecureField("", text: $secret).textFieldStyle(GlassField())
                }
                field("Name des Tablets (z. B. Flur, Kinderzimmer)", $name, keyboard: .default)
                if !msg.isEmpty { Text(msg).foregroundStyle(msg.hasPrefix("✓") ? teal : Color(red: 1, green: 0.61, blue: 0.52)) }
                HStack(spacing: 12) {
                    Button { connect() } label: { Text("Verbinden").font(.headline).padding(.horizontal, 22).padding(.vertical, 10) }
                        .buttonStyle(.borderedProminent).tint(teal).foregroundStyle(.black)
                        .disabled(busy || host.isEmpty || secret.isEmpty)
                    if TabletConfig.isConfigured { Button("Zurück") { model.setupDone() }.buttonStyle(.bordered) }
                }
                Divider().padding(.vertical, 6)
                voiceInfo
                Text(UIAccessibility.isGuidedAccessEnabled
                     ? "🔒 „Geführter Zugriff“ ist an – die App lässt sich nicht verlassen."
                     : "Kiosk auf dem iPad: iPad-Einstellungen → Bedienungshilfen → „Geführter Zugriff“ an (mit Code). Dann die App öffnen und 3× die Seitentaste drücken. So bleibt das iPad in Home Control.")
                    .font(.subheadline).foregroundStyle(muted)
            }
            .padding(36).frame(maxWidth: 620)
            .frame(maxWidth: .infinity)
        }
        .background(RadialGradient(colors: [Color(red: 0.23, green: 0.16, blue: 0.12), Color(red: 0.07, green: 0.06, blue: 0.05)], center: .center, startRadius: 0, endRadius: 900).ignoresSafeArea())
    }

    @ViewBuilder private var voiceInfo: some View {
        switch model.voice.state {
        case "offline":
            Text("✅ Aktivierungswort bereit – die Spracherkennung läuft direkt auf dem iPad.").foregroundStyle(teal)
        case "online":
            Text("⚠️ Aktivierungswort aus: Die deutsche Spracherkennung auf dem Gerät fehlt. Ohne sie hört das iPad nicht dauerhaft zu (sonst ginge alles Gesprochene ins Internet). Laden: iPad-Einstellungen → Allgemein → Tastatur → Diktierfunktion an, Sprache Deutsch.")
                .foregroundStyle(Color(red: 1, green: 0.79, blue: 0.52))
            Button("iPad-Einstellungen öffnen") { if let u = URL(string: UIApplication.openSettingsURLString) { UIApplication.shared.open(u) } }.buttonStyle(.bordered)
        default:
            Text("⚠️ Mikrofon oder Spracherkennung nicht erlaubt. In den iPad-Einstellungen bei „Home Control Tablet“ erlauben.").foregroundStyle(Color(red: 1, green: 0.79, blue: 0.52))
            Button("iPad-Einstellungen öffnen") { if let u = URL(string: UIApplication.openSettingsURLString) { UIApplication.shared.open(u) } }.buttonStyle(.bordered)
        }
    }

    private func field(_ label: String, _ text: Binding<String>, keyboard: UIKeyboardType) -> some View {
        VStack(alignment: .leading, spacing: 6) {
            Text(label).font(.footnote).foregroundStyle(muted)
            TextField("", text: text).textFieldStyle(GlassField()).keyboardType(keyboard)
                .textInputAutocapitalization(.never).autocorrectionDisabled()
        }
    }

    private func connect() {
        TabletConfig.host = host
        TabletConfig.port = Int(port) ?? 8000
        TabletConfig.secret = secret
        TabletConfig.name = name
        busy = true; msg = "Verbinde …"
        Task {
            do { try await TabletAPI.register(); msg = "✓ Verbunden"; busy = false; model.setupDone() }
            catch { msg = "Nicht verbunden: \(error.localizedDescription)"; busy = false }
        }
    }
}

/// Einstellungen nur mit der Admin-PIN aus Home Control. Ist Home Control nicht erreichbar, geht stattdessen das App-Passwort.
struct PinSheet: View {
    let model: TabletModel
    @State private var pin = ""
    @State private var msg = ""
    @State private var busy = false
    @FocusState private var focused: Bool

    var body: some View {
        VStack(alignment: .leading, spacing: 16) {
            Text("Einstellungen öffnen").font(.title2.weight(.semibold))
            Text("Admin-PIN aus Home Control eingeben.").foregroundStyle(muted)
            if !model.settings.pinSet {
                Text("In Home Control ist noch keine Admin-PIN festgelegt. Einstellungen bitte dort öffnen (Einstellungen → Wand-Tablets).")
                    .font(.subheadline).foregroundStyle(Color(red: 1, green: 0.61, blue: 0.52))
            }
            SecureField("PIN", text: $pin).textFieldStyle(GlassField()).keyboardType(.numberPad).focused($focused)
            if !msg.isEmpty { Text(msg).foregroundStyle(Color(red: 1, green: 0.61, blue: 0.52)) }
            HStack {
                Button("Abbrechen") { model.askPin = false }.buttonStyle(.bordered)
                Spacer()
                Button("Öffnen") { check() }.buttonStyle(.borderedProminent).tint(teal).foregroundStyle(.black).disabled(busy || pin.isEmpty)
            }
        }
        .padding(28)
        .presentationDetents([.height(320)])
        .onAppear { focused = true }
    }

    private func check() {
        busy = true; msg = ""
        Task {
            do { try await TabletAPI.unlock(pin); open() }
            catch TabletError.offline {
                // Home Control nicht erreichbar: dann hilft nur das App-Passwort (steht schon auf dem iPad) – sonst käme man nie wieder rein
                if pin == TabletConfig.secret { open() } else { msg = "Home Control ist nicht erreichbar. Dann bitte das App-Passwort statt der PIN eingeben."; pin = "" }
            } catch { msg = error.localizedDescription; pin = "" }
            busy = false
        }
    }
    private func open() { model.askPin = false; model.showSetup = true }
}

/// Eingabefeld im Glas-Look (statt schwarzer Standard-Felder im dunklen Modus)
struct GlassField: TextFieldStyle {
    func _body(configuration: TextField<Self._Label>) -> some View {
        configuration
            .padding(.horizontal, 14)
            .padding(.vertical, 11)
            .background(.white.opacity(0.08), in: RoundedRectangle(cornerRadius: 12))
            .overlay(RoundedRectangle(cornerRadius: 12).stroke(.white.opacity(0.16), lineWidth: 1))
            .foregroundStyle(.white)
            .tint(Color(red: 0.25, green: 0.9, blue: 0.75))
    }
}
