//  Home Control – © 2026 Niko.T (github.com/niko-apps) · MIT-Lizenz
import Foundation

/// Anmeldung beim Push-Relay (nur App Store-Version).
/// Das Relay kennt danach: Geräte-ID, Push-Token, Prüfwert des Geheimnisses. Sonst nichts.
enum RelayClient {
    static func register(token: String, completion: @escaping (String?) -> Void) {
        let base = HCConfig.relayURL.trimmingCharacters(in: CharacterSet(charactersIn: "/"))
        guard base.hasPrefix("https://"), let url = URL(string: base + "/v1/register") else {
            completion(nil)
            return
        }
        #if DEBUG
        let sandbox = true   // per Kabel aus Xcode installiert → Apples Test-Push-Server
        #else
        let sandbox = false
        #endif
        var body: [String: Any] = ["token": token, "secret": HCConfig.relaySecret, "sandbox": sandbox]
        if !HCConfig.relayDeviceID.isEmpty { body["device_id"] = HCConfig.relayDeviceID }

        var req = URLRequest(url: url, timeoutInterval: 15)
        req.httpMethod = "POST"
        req.setValue("application/json", forHTTPHeaderField: "content-type")
        req.httpBody = try? JSONSerialization.data(withJSONObject: body)
        URLSession.shared.dataTask(with: req) { data, resp, _ in
            guard (resp as? HTTPURLResponse)?.statusCode == 200, let data,
                  let json = try? JSONSerialization.jsonObject(with: data) as? [String: Any],
                  let id = json["device_id"] as? String else {
                completion(nil)
                return
            }
            HCConfig.relayDeviceID = id
            completion(id)
        }.resume()
    }
}
