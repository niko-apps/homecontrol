//  Home Control – © 2026 Niko.T (github.com/niko-apps) · MIT-Lizenz
import Combine
import SwiftUI

/// Zustand des laufenden Anrufs – für die Anruf-Ansicht in der App.
final class CallState: ObservableObject {
    static let shared = CallState()

    struct Line: Identifiable {
        let id = UUID()
        let who: String
        var text: String
    }

    @Published var active = false
    @Published var reason = ""
    @Published var muted = false
    /// Anruf-Ansicht weggeschoben – im Chat zeigt dann eine grüne Leiste, dass das Telefonat läuft.
    @Published var minimized = false
    @Published var startedAt: Date?
    @Published var lines: [Line] = []
    private var breakNext = false

    func begin(reason: String) {
        self.reason = reason
        lines = []
        breakNext = false
        muted = false
        minimized = false
        startedAt = Date()
        active = true
    }

    func end() {
        active = false
        minimized = false
        startedAt = nil
    }

    /// Eine Antwort von Home Control ist zu Ende – die nächste beginnt einen neuen Kasten.
    func turnComplete() { breakNext = true }

    /// Mitschrift: Gemini liefert Text in Stücken – Stücke derselben Antwort werden zusammengefügt.
    func add(who: String, text: String) {
        let speaker = who == "Du" ? "Du" : who
        let newTurn = breakNext && speaker == "Home Control"
        if speaker == "Home Control" { breakNext = false }
        if !newTurn, var last = lines.last, last.who == speaker {
            last.text += text
            lines[lines.count - 1] = last
        } else {
            // Nur vorne kürzen – das Leerzeichen am Ende trennt vom nächsten Stück („jetzt “ + „genau“).
            lines.append(Line(who: speaker, text: String(text.drop(while: { $0.isWhitespace }))))
        }
        if lines.count > 40 { lines.removeFirst(lines.count - 40) }
    }
}

/// Anruf-Ansicht: gleiche Optik wie der Chat, damit sich Anruf und App wie eins anfühlen.
/// Grüne Leiste im Chat, solange ein Telefonat läuft (Antippen = zurück zur Anruf-Ansicht).
struct ActiveCallBar: View {
    @ObservedObject var call = CallState.shared
    @State private var blink = false

    var body: some View {
        HStack(spacing: 10) {
            Circle().fill(.white).frame(width: 9, height: 9).opacity(blink ? 0.3 : 1)
            Image(systemName: "phone.fill")
            Text("Telefonat mit Home Control läuft").font(.subheadline.weight(.semibold))
            if let start = call.startedAt {
                TimelineView(.periodic(from: start, by: 1)) { ctx in
                    let s = Int(ctx.date.timeIntervalSince(start))
                    Text(String(format: "%d:%02d", s / 60, s % 60)).font(.subheadline.monospacedDigit())
                }
            }
            Spacer()
            Button { CallManager.shared.hangUp() } label: {
                Image(systemName: "phone.down.fill")
                    .font(.system(size: 14, weight: .bold))
                    .frame(width: 34, height: 34)
                    .background(Color.red, in: Circle())
            }
            .accessibilityLabel("Auflegen")
        }
        .foregroundStyle(.white)
        .padding(.leading, 14).padding(.trailing, 6).padding(.vertical, 6)
        .background(Color.green.opacity(0.85), in: Capsule())
        .overlay(Capsule().stroke(.white.opacity(0.4), lineWidth: 1))
        .shadow(color: .green.opacity(0.5), radius: 10)
        .contentShape(Capsule())
        .onTapGesture { withAnimation { call.minimized = false } }
        .onAppear { withAnimation(.easeInOut(duration: 0.8).repeatForever()) { blink = true } }
    }
}

struct CallView: View {
    @ObservedObject var call = CallState.shared
    let background: HCBackground
    var photoVersion = 0
    @State private var pulse = false

    var body: some View {
        ZStack {
            HCBackdrop(style: background, photoVersion: photoVersion)
            VStack(spacing: 18) {
                HStack {
                    Button { withAnimation { call.minimized = true } } label: {
                        Label("Chat", systemImage: "chevron.down")
                            .font(.subheadline.weight(.semibold))
                            .padding(.horizontal, 14).padding(.vertical, 9)
                            .hvGlass(Capsule())
                    }
                    .accessibilityLabel("Zum Chat – Telefonat läuft weiter")
                    Spacer()
                }
                .padding(.horizontal)
                ZStack {
                    Circle()
                        .fill(background.accent.first!.opacity(0.35))
                        .frame(width: 190, height: 190)
                        .scaleEffect(pulse ? 1.12 : 0.92)
                        .blur(radius: 12)
                    HCAvatar(size: 130, accent: background.accent)
                }
                .onAppear {
                    withAnimation(.easeInOut(duration: 1.6).repeatForever(autoreverses: true)) { pulse = true }
                }

                Text("Home Control").font(.system(size: 34, weight: .bold, design: .rounded))
                if !call.reason.isEmpty {
                    Text(call.reason)
                        .font(.callout)
                        .multilineTextAlignment(.center)
                        .padding(.horizontal, 16).padding(.vertical, 8)
                        .hvGlass(Capsule())
                }
                if let start = call.startedAt {
                    TimelineView(.periodic(from: start, by: 1)) { ctx in
                        let s = Int(ctx.date.timeIntervalSince(start))
                        Text(String(format: "%d:%02d", s / 60, s % 60))
                            .font(.subheadline.monospacedDigit())
                            .foregroundStyle(.white.opacity(0.75))
                    }
                }

                ScrollViewReader { proxy in
                    ScrollView {
                        VStack(alignment: .leading, spacing: 8) {
                            ForEach(call.lines) { line in
                                HStack(alignment: .top) {
                                    if line.who == "Du" { Spacer(minLength: 40) }
                                    Text(line.text)
                                        .font(.callout)
                                        .padding(.horizontal, 14).padding(.vertical, 9)
                                        .hvGlass(RoundedRectangle(cornerRadius: 18))
                                    if line.who != "Du" { Spacer(minLength: 40) }
                                }
                                .id(line.id)
                            }
                        }
                        .padding(.horizontal)
                    }
                    .onChange(of: call.lines.last?.text) { _, _ in
                        if let id = call.lines.last?.id { withAnimation { proxy.scrollTo(id, anchor: .bottom) } }
                    }
                }

                HStack(spacing: 40) {
                    roundButton(icon: call.muted ? "mic.slash.fill" : "mic.fill",
                                label: call.muted ? "Stumm" : "Mikrofon",
                                fill: call.muted ? AnyShapeStyle(Color.white) : AnyShapeStyle(.ultraThinMaterial),
                                tint: call.muted ? .black : .white) {
                        CallManager.shared.setMuted(!call.muted)
                    }
                    roundButton(icon: "phone.down.fill", label: "Auflegen",
                                fill: AnyShapeStyle(Color.red), tint: .white) {
                        CallManager.shared.hangUp()
                    }
                }
                .padding(.bottom, 24)
            }
            .foregroundStyle(.white)
        }
        .background(Color(red: 0.15, green: 0.15, blue: 0.15).ignoresSafeArea())
        .preferredColorScheme(.dark)
    }

    private func roundButton(icon: String, label: LocalizedStringKey, fill: AnyShapeStyle, tint: Color,
                             action: @escaping () -> Void) -> some View {
        Button(action: action) {
            VStack(spacing: 8) {
                Image(systemName: icon)
                    .font(.system(size: 26, weight: .semibold))
                    .foregroundStyle(tint)
                    .frame(width: 72, height: 72)
                    .background(fill, in: Circle())
                    .overlay(Circle().stroke(.white.opacity(0.35), lineWidth: 1))
                    .shadow(color: .black.opacity(0.3), radius: 10, y: 4)
                Text(label).font(.footnote)
            }
        }
        .buttonStyle(.plain)
    }
}
