//  Home Control – © 2026 Niko.T (github.com/niko-apps) · MIT-Lizenz
import Foundation
import PushKit
import UIKit
import UserNotifications

final class PushManager: NSObject, PKPushRegistryDelegate {
    static let shared = PushManager()
    private var registry: PKPushRegistry?

    func start() {
        let reg = PKPushRegistry(queue: .main)
        reg.delegate = self
        reg.desiredPushTypes = [.voIP]
        self.registry = reg
        requestNotifications()
    }

    /// Fragt einmal nach der Erlaubnis für Mitteilungen (Nachrichten von Home Control in der Ruhezeit)
    /// und holt danach das Mitteilungs-Token. Im Demo-Modus wird nichts angefragt.
    func requestNotifications() {
        guard !HCConfig.demoMode else { return }
        UNUserNotificationCenter.current().requestAuthorization(options: [.alert, .sound, .badge]) { granted, _ in
            guard granted else { return }
            DispatchQueue.main.async { UIApplication.shared.registerForRemoteNotifications() }
        }
    }

    func pushRegistry(_ registry: PKPushRegistry, didUpdate pushCredentials: PKPushCredentials, for type: PKPushType) {
        guard type == .voIP else { return }
        let token = pushCredentials.token.map { String(format: "%02x", $0) }.joined()
        HCConfig.lastVoipToken = token
        registerTokenOnServer()
    }

    func pushRegistry(_ registry: PKPushRegistry, didReceiveIncomingPushWith payload: PKPushPayload, for type: PKPushType, completion: @escaping () -> Void) {
        guard type == .voIP else {
            completion()
            return
        }
        let dict = payload.dictionaryPayload
        let reason = (dict["details"] as? String) ?? (dict["aps"] as? [String: Any])?["alert"] as? String ?? String(localized: "Hinweis")
        let kind = (dict["kind"] as? String) ?? ""
        VoiceSession.shared.prepare(kind: kind, details: reason)

        // iOS verlangt: Jeder VoIP-Push muss sofort als Anruf gemeldet werden.
        CallManager.shared.reportIncomingCall(reason: reason) { _ in
            completion()
        }
    }

    /// Meldet das VoIP-Token beim Mac-Server an. Wird auch nach dem Speichern der Einstellungen aufgerufen.
    /// App Store-Version: erst beim Relay anmelden, dann dem Server nur Relay-Geräte-ID + Geheimnis geben.
    func registerTokenOnServer(completion: ((Bool) -> Void)? = nil) {
        let token = HCConfig.lastVoipToken
        // Demo-Modus gerade verlassen? Dann jetzt nach Mitteilungen fragen.
        if HCConfig.lastAlertToken.isEmpty { requestNotifications() }
        guard !token.isEmpty, !HCConfig.demoMode else {
            completion?(false)
            return
        }
        if HCConfig.pushMode == .relay {
            RelayClient.register(token: token) { deviceID in
                guard let deviceID else {
                    DispatchQueue.main.async { completion?(false) }
                    return
                }
                self.sendToServer(["token": token, "phone_id": HCConfig.phoneID, "phone_name": HCConfig.phoneName, "person_id": HCConfig.personID, "relay": [
                    "url": HCConfig.relayURL, "device_id": deviceID, "secret": HCConfig.relaySecret,
                ]], completion: completion)
            }
        } else {
            var body: [String: Any] = ["token": token, "phone_id": HCConfig.phoneID, "phone_name": HCConfig.phoneName,
                                       "person_id": HCConfig.personID]
            if !HCConfig.lastAlertToken.isEmpty { body["alert_token"] = HCConfig.lastAlertToken }
            sendToServer(body, completion: completion)
        }
    }

    private func sendToServer(_ body: [String: Any], completion: ((Bool) -> Void)?) {
        guard let req = HCConfig.request("/voip/register", method: "POST", json: body) else {
            DispatchQueue.main.async { completion?(false) }
            return
        }
        URLSession.shared.dataTask(with: req) { data, resp, _ in
            let ok = (resp as? HTTPURLResponse)?.statusCode == 200
            if ok, let data { HCConfig.takeRemote(from: (try? JSONSerialization.jsonObject(with: data)) as? [String: Any]) }
            DispatchQueue.main.async { completion?(ok) }
        }.resume()
    }
}
