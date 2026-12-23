//  Home Control – © 2026 Niko.T (github.com/niko-apps) · MIT-Lizenz
import SwiftUI
import UIKit
import UserNotifications

/// Nimmt das Mitteilungs-Token von iOS entgegen und zeigt Mitteilungen auch, wenn die App offen ist.
final class AppDelegate: NSObject, UIApplicationDelegate, UNUserNotificationCenterDelegate {
    func application(_ application: UIApplication,
                     didFinishLaunchingWithOptions launchOptions: [UIApplication.LaunchOptionsKey: Any]? = nil) -> Bool {
        UNUserNotificationCenter.current().delegate = self
        return true
    }

    func application(_ application: UIApplication, didRegisterForRemoteNotificationsWithDeviceToken deviceToken: Data) {
        let token = deviceToken.map { String(format: "%02x", $0) }.joined()
        guard token != HCConfig.lastAlertToken else { return }
        HCConfig.lastAlertToken = token
        PushManager.shared.registerTokenOnServer()
    }

    func application(_ application: UIApplication, didFailToRegisterForRemoteNotificationsWithError error: Error) {
        print("[Push] Mitteilungen nicht möglich:", error.localizedDescription)
    }

    func userNotificationCenter(_ center: UNUserNotificationCenter, willPresent notification: UNNotification,
                                withCompletionHandler completionHandler: @escaping (UNNotificationPresentationOptions) -> Void) {
        completionHandler([.banner, .sound, .list])
    }
}

@main
struct HCApp: App {
    @UIApplicationDelegateAdaptor(AppDelegate.self) private var appDelegate

    init() {
        PushManager.shared.start()
        #if DEBUG
        // Nur für Tests im Simulator: Anruf-Ansicht ohne echten Anruf zeigen.
        if CommandLine.arguments.contains("-hc_test_call") {
            DispatchQueue.main.asyncAfter(deadline: .now() + 1.5) { VoiceSession.shared.startTest() }
        }
        if CommandLine.arguments.contains("-hc_preview_call") {
            CallState.shared.begin(reason: String(localized: "Licht im Flur ist noch an"))
            CallState.shared.add(who: "Home Control", text: String(localized: "Hallo, hier ist Home Control. Du bist nicht zu Hause, aber im Flur brennt noch Licht. Soll ich es ausschalten?"))
            CallState.shared.add(who: "Du", text: String(localized: "Ja, bitte mach es aus."))
            CallState.shared.add(who: "Home Control", text: String(localized: "Erledigt – das Licht im Flur ist jetzt aus."))
            CallState.shared.turnComplete()
            CallState.shared.add(who: "Home Control", text: String(localized: "Brauchst du noch etwas?"))
            if CommandLine.arguments.contains("-hc_preview_minimized") { CallState.shared.minimized = true }
        }
        #endif
    }
    var body: some Scene {
        WindowGroup {
            RootView()
        }
    }
}
