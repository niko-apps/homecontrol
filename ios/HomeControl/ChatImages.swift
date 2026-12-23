//  Home Control – © 2026 Niko.T (github.com/niko-apps) · MIT-Lizenz
import UIKit

/// Kamerabilder aus dem Chat: als Datei im Cache, im Verlauf steht nur der Dateiname.
enum ChatImages {
    static let who = "Bild"
    private static var dir: URL {
        let d = FileManager.default.urls(for: .cachesDirectory, in: .userDomainMask)[0].appendingPathComponent("chat-images")
        try? FileManager.default.createDirectory(at: d, withIntermediateDirectories: true)
        return d
    }

    static func save(_ data: Data) -> String? {
        let name = UUID().uuidString + ".jpg"
        do { try data.write(to: dir.appendingPathComponent(name)); return name } catch { return nil }
    }

    static func load(_ name: String) -> UIImage? {
        guard !name.contains("/") else { return nil }
        return UIImage(contentsOfFile: dir.appendingPathComponent(name).path)
    }

    /// Beim neuen Chat alte Bilder wegräumen.
    static func clear() {
        try? FileManager.default.removeItem(at: dir)
    }
}
