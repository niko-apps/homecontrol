//  Home Control – © 2026 Niko.T (github.com/niko-apps) · MIT-Lizenz
import SwiftUI

/// „Wer bist du?“: Person wählen und mit dem eigenen Passwort anmelden.
/// Der Server gibt dem iPhone danach einen eigenen Zugangsschlüssel, der fest zu dieser Person gehört.
struct SignInView: View {
    let done: () -> Void
    let settings: () -> Void

    private struct Person: Identifiable, Equatable { let id: String; let name: String }
    @State private var persons: [Person] = []
    @State private var chosen: Person?
    @State private var password = ""
    @State private var message = ""
    @State private var busy = true
    /// Ältere Server (vor 0.9.1) kennen noch keine eigenen Passwörter – dort gilt das gespeicherte Home-Control-Passwort.
    @State private var asksPassword = true
    @FocusState private var typing: Bool

    var body: some View {
        ScrollView {
            VStack(spacing: 20) {
                HCAvatar(size: 84, accent: HCBackground.glas.accent)
                VStack(spacing: 6) {
                    Text("Wer bist du?").font(.title.weight(.semibold))
                    Text("So weiß Home Control, was du darfst und wen es anrufen soll.")
                        .font(.callout).foregroundStyle(.white.opacity(0.75)).multilineTextAlignment(.center)
                }
                VStack(spacing: 10) { ForEach(persons) { row($0) } }
                if busy { ProgressView().tint(.white) }
                if !message.isEmpty {
                    Text(message).font(.callout).multilineTextAlignment(.center).foregroundStyle(Color(red: 1, green: 0.72, blue: 0.4))
                }
                if persons.isEmpty && !busy { button("Erneut versuchen") { Task { await load() } } }
                Button("Einstellungen öffnen", action: settings).font(.callout).padding(.vertical, 8)
            }
            .foregroundStyle(.white)
            .frame(maxWidth: 420)
            .padding(.horizontal, 24).padding(.vertical, 48)
            .frame(maxWidth: .infinity)
        }
        .scrollBounceBehavior(.basedOnSize)
        .scrollDismissesKeyboard(.interactively)
        .task {
            await load()
            #if DEBUG
            // Nur für Tests im Simulator: -hc_preview_login <Name> <Passwort>
            if let i = CommandLine.arguments.firstIndex(of: "-hc_preview_login"), i + 2 < CommandLine.arguments.count,
               let p = persons.first(where: { $0.name == CommandLine.arguments[i + 1] }) {
                chosen = p
                password = CommandLine.arguments[i + 2]
                await signIn(p)
            }
            #endif
        }
    }

    private func row(_ p: Person) -> some View {
        let on = chosen == p
        return VStack(spacing: 14) {
            Button { choose(p) } label: {
                HStack(spacing: 14) {
                    Text(p.name.prefix(1).uppercased()).font(.headline)
                        .foregroundStyle(on ? HCBackground.glas.ink : .white)
                        .frame(width: 44, height: 44)
                        .background { if on { Circle().fill(LinearGradient(colors: HCBackground.glas.accent, startPoint: .topLeading, endPoint: .bottomTrailing)) } else { Circle().fill(.white.opacity(0.14)) } }
                    Text(p.name).font(.title3.weight(.medium))
                    Spacer()
                    Image(systemName: on ? "checkmark.circle.fill" : "chevron.right").foregroundStyle(.white.opacity(on ? 1 : 0.5))
                }
                .contentShape(Rectangle())
            }
            .buttonStyle(.plain)
            .accessibilityAddTraits(on ? .isSelected : [])
            if on && asksPassword {
                SecureField("Dein Passwort", text: $password)
                    .textContentType(.password).textInputAutocapitalization(.never).autocorrectionDisabled()
                    .focused($typing).submitLabel(.go).onSubmit { Task { await signIn(p) } }
                    .padding(.horizontal, 16).padding(.vertical, 13)
                    .background(.black.opacity(0.22), in: Capsule())
                button("Anmelden") { Task { await signIn(p) } }.disabled(busy || password.isEmpty).opacity(password.isEmpty ? 0.55 : 1)
            }
        }
        .padding(12)
        .hvGlass(RoundedRectangle(cornerRadius: 24))
    }

    private func button(_ title: LocalizedStringKey, action: @escaping () -> Void) -> some View {
        Button(action: action) {
            Text(title).fontWeight(.semibold).foregroundStyle(HCBackground.glas.ink)
                .frame(maxWidth: .infinity).padding(.vertical, 14)
                .background(LinearGradient(colors: HCBackground.glas.accent, startPoint: .topLeading, endPoint: .bottomTrailing), in: Capsule())
        }
        .buttonStyle(.plain)
    }

    private func choose(_ p: Person) {
        guard !busy else { return }
        message = ""
        password = ""
        withAnimation(.easeOut(duration: 0.2)) { chosen = p }
        if asksPassword { typing = true } else { Task { await signIn(p) } }
    }

    private func load() async {
        busy = true
        message = ""
        defer { busy = false }
        await HCConfig.ensureRoute(force: true)
        var answer = await ask("/login/persons")
        asksPassword = answer?.code != 404
        if !asksPassword { answer = await ask("/persons") }
        guard let answer else {
            message = String(localized: "Home Control ist nicht erreichbar. Zu Hause: Ist das WLAN an? Unterwegs: Ist Tailscale eingeschaltet?")
            return
        }
        guard answer.code == 200 else {
            message = answer.code == 401 ? String(localized: "Bitte zuerst in den Einstellungen das Home-Control-Passwort eintragen.") : (answer.json["error"] as? String ?? String(localized: "Das hat nicht geklappt."))
            return
        }
        persons = (answer.json["persons"] as? [[String: Any]] ?? []).compactMap { p in
            (p["id"] as? String).map { Person(id: $0, name: p["name"] as? String ?? $0) }
        }
        if persons.isEmpty { message = String(localized: "In Home Assistant ist noch keine Person angelegt.") }
    }

    private func signIn(_ p: Person) async {
        guard !busy, !asksPassword || !password.isEmpty else { return }
        busy = true
        message = ""
        defer { busy = false }
        if asksPassword {
            guard let r = await ask("/login", ["person_id": p.id, "password": password, "phone_id": HCConfig.phoneID]) else {
                message = String(localized: "Keine Verbindung – bitte noch einmal versuchen.")
                return
            }
            guard r.code == 200, let token = r.json["token"] as? String else {
                message = r.code == 401 ? String(localized: "Das Passwort stimmt nicht.") : (r.json["error"] as? String ?? String(localized: "Das hat nicht geklappt."))
                return
            }
            HCConfig.apiSecret = token
        }
        let name = HCConfig.phoneName.isEmpty ? p.name : HCConfig.phoneName
        // Zuerst muss der Server wissen, wem das iPhone gehört – erst danach stimmen die Rechte der Oberfläche.
        guard let r = await ask("/voip/register", ["phone_id": HCConfig.phoneID, "phone_name": name, "person_id": p.id]), r.code == 200 else {
            message = String(localized: "Keine Verbindung – bitte noch einmal versuchen.")
            return
        }
        HCConfig.takeRemote(from: r.json)
        HCConfig.phoneName = name
        HCConfig.personID = p.id
        HCConfig.personName = p.name
        PushManager.shared.registerTokenOnServer()
        typing = false
        done()
    }

    private func ask(_ path: String, _ json: [String: Any]? = nil) async -> (code: Int, json: [String: Any])? {
        guard var req = HCConfig.request(path, method: json == nil ? "GET" : "POST", json: json) else { return nil }
        req.timeoutInterval = 10
        guard let (data, response) = try? await URLSession.shared.data(for: req) else { return nil }
        return ((response as? HTTPURLResponse)?.statusCode ?? 0, (try? JSONSerialization.jsonObject(with: data)) as? [String: Any] ?? [:])
    }
}
