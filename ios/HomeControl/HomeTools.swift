//  Home Control – © 2026 Niko.T (github.com/niko-apps) · MIT-Lizenz
import CoreLocation
import UIKit
import WebKit

/// Was die Oberfläche vom iPhone braucht und selbst nicht kann: mit anderen Apps teilen, drucken, zu einem Ort navigieren.
@MainActor
final class HomeTools: NSObject {
    static let shared = HomeTools()
    private var printing: (page: WKWebView, title: String, landscape: Bool, source: UIView)?

    // MARK: Navigation

    /// Karten-Apps, die ein Ziel annehmen (Kennung in der Oberfläche → Adressart der App). Dieselben Namen stehen in Info.plist.
    private static let mapApps = [("google", "comgooglemaps"), ("waze", "waze"), ("tomtomgo", "tomtomgo"), ("osmand", "osmandmaps"),
                                  ("mapsme", "mapsme"), ("organic", "om"), ("here", "here-location"), ("sygic", "com.sygic.aura")]

    /// Welche Karten-Apps sind da, und wo liegt die Adresse? Manche Apps nehmen nur Koordinaten; gesucht wird mit Apples Kartendienst.
    func places(_ address: String) async -> [String: Any] {
        let apps = ["apple"] + Self.mapApps.filter { URL(string: $0.1 + "://").map(UIApplication.shared.canOpenURL) == true }.map(\.0)
        var out: [String: Any] = ["apps": apps]
        guard !address.isEmpty, let c = (try? await CLGeocoder().geocodeAddressString(address))?.first?.location?.coordinate else { return out }
        out["lat"] = String(format: "%.6f", locale: Locale(identifier: "en_US_POSIX"), c.latitude)
        out["lon"] = String(format: "%.6f", locale: Locale(identifier: "en_US_POSIX"), c.longitude)
        return out
    }

    /// Öffnet nur Karten-Apps und Webseiten, nichts anderes.
    func open(_ text: String) {
        guard let url = URL(string: text), let scheme = url.scheme?.lowercased(), scheme == "https" || Self.mapApps.contains(where: { $0.1 == scheme }) else { return }
        UIApplication.shared.open(url)
    }

    // MARK: Teilen

    func share(text: String, title: String, calendar: String, name: String, from presenter: UIViewController?, over view: UIView) {
        guard let presenter else { return }
        var items: [Any] = []
        if !text.isEmpty { items.append(text) }
        if !calendar.isEmpty, let file = write(calendar, name: name) { items.append(file) }
        guard !items.isEmpty else { return }
        let sheet = UIActivityViewController(activityItems: items, applicationActivities: nil)
        sheet.setValue(title, forKey: "subject")
        sheet.popoverPresentationController?.sourceView = view
        sheet.popoverPresentationController?.sourceRect = CGRect(x: view.bounds.midX, y: view.bounds.maxY - 120, width: 1, height: 1)
        presenter.present(sheet, animated: true)
    }

    private func write(_ calendar: String, name: String) -> URL? {
        let folder = FileManager.default.temporaryDirectory.appendingPathComponent("teilen", isDirectory: true)
        try? FileManager.default.removeItem(at: folder)
        try? FileManager.default.createDirectory(at: folder, withIntermediateDirectories: true)
        let clean = name.components(separatedBy: CharacterSet(charactersIn: "/\\:?%*|\"<>\n\r")).joined(separator: " ").trimmingCharacters(in: .whitespaces)
        let file = folder.appendingPathComponent(String((clean.isEmpty ? "Kalender" : clean).prefix(60)) + ".ics")
        return (try? calendar.data(using: .utf8)?.write(to: file)) == nil ? nil : file
    }

    // MARK: Drucken

    /// Das fertige Blatt wird unsichtbar geladen (ohne Skripte) und dann an den Druckdialog gegeben. Dort geht auch „Als PDF sichern“.
    func printPage(html: String, title: String, landscape: Bool, over view: UIView) {
        let config = WKWebViewConfiguration()
        config.defaultWebpagePreferences.allowsContentJavaScript = false
        let size = landscape ? CGSize(width: 842, height: 595) : CGSize(width: 595, height: 842)
        let page = WKWebView(frame: CGRect(origin: .zero, size: size), configuration: config)
        page.navigationDelegate = self
        page.alpha = 0
        page.isUserInteractionEnabled = false
        view.insertSubview(page, at: 0)
        printing?.page.removeFromSuperview()
        printing = (page, title, landscape, view)
        page.loadHTMLString(html, baseURL: nil)
    }
}

extension HomeTools: WKNavigationDelegate {
    func webView(_ webView: WKWebView, didFinish navigation: WKNavigation!) {
        guard let job = printing, job.page === webView else { return }
        let info = UIPrintInfo(dictionary: nil)
        info.outputType = .general
        info.jobName = job.title
        info.orientation = job.landscape ? .landscape : .portrait
        let formatter = webView.viewPrintFormatter()
        formatter.perPageContentInsets = UIEdgeInsets(top: 30, left: 30, bottom: 30, right: 30)
        let controller = UIPrintInteractionController.shared
        controller.printInfo = info
        controller.printFormatter = formatter
        let done: UIPrintInteractionController.CompletionHandler = { [weak self] _, _, _ in
            webView.removeFromSuperview()
            if self?.printing?.page === webView { self?.printing = nil }
        }
        if UIDevice.current.userInterfaceIdiom == .pad {
            controller.present(from: CGRect(x: job.source.bounds.midX, y: job.source.bounds.midY, width: 1, height: 1), in: job.source, animated: true, completionHandler: done)
        } else {
            controller.present(animated: true, completionHandler: done)
        }
    }

    func webView(_ webView: WKWebView, didFail navigation: WKNavigation!, withError error: Error) { webView.removeFromSuperview(); printing = nil }
}
