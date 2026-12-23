//  Home Control – © 2026 Niko.T (github.com/niko-apps) · MIT-Lizenz
import Foundation
import CallKit
import AVFoundation
import UIKit
import SwiftUI

final class CallManager: NSObject, CXProviderDelegate {
    static let shared = CallManager()
    private let provider: CXProvider
    private var activeCallUUID: UUID?
    private let controller = CXCallController()
    private var pendingReason = ""

    override init() {
        let config = CXProviderConfiguration()   // Name kommt automatisch aus dem App-Namen („Home Control“)
        config.supportsVideo = false
        config.maximumCallsPerCallGroup = 1
        config.supportedHandleTypes = [.emailAddress]
        config.includesCallsInRecents = false
        // Home-Control-Haus-Zeichen im iOS-Anrufbildschirm (Knopf, der zurück in die Home-Control-App führt)
        config.iconTemplateImageData = Self.markTemplatePNG()
        self.provider = CXProvider(configuration: config)
        super.init()
        self.provider.setDelegate(self, queue: nil)
        VoiceSession.shared.onRemoteEnd = { [weak self] _ in
            self?.endCall()
        }
        VoiceSession.shared.onTranscript = { who, text in
            DispatchQueue.main.async { CallState.shared.add(who: who, text: text) }
        }
        VoiceSession.shared.onTurnComplete = {
            DispatchQueue.main.async { CallState.shared.turnComplete() }
        }
    }

    func reportIncomingCall(uuid: UUID = UUID(), reason: String, completion: ((Error?) -> Void)? = nil) {
        activeCallUUID = uuid
        pendingReason = reason
        let update = CXCallUpdate()
        update.remoteHandle = CXHandle(type: .emailAddress, value: "homecontrol@zuhause.local")
        update.localizedCallerName = reason.isEmpty ? "Home Control" : "Home Control – \(reason)"
        update.hasVideo = false

        provider.reportNewIncomingCall(with: uuid, update: update) { error in
            completion?(error)
        }
    }

    func endCall() {
        guard let uuid = activeCallUUID else { return }
        provider.reportCall(with: uuid, endedAt: Date(), reason: .remoteEnded)
        activeCallUUID = nil
        DispatchQueue.main.async { CallState.shared.end() }
    }

    /// Auflegen aus der Anruf-Ansicht der App (wie der rote Knopf im iOS-Anrufbildschirm).
    func hangUp() {
        guard let uuid = activeCallUUID else {
            VoiceSession.shared.stop()
            CallState.shared.end()
            return
        }
        controller.request(CXTransaction(action: CXEndCallAction(call: uuid))) { _ in }
    }

    /// Stummschalten aus der App – läuft über CallKit, damit iOS-Anrufbildschirm und App gleich anzeigen.
    func setMuted(_ muted: Bool) {
        guard let uuid = activeCallUUID else { return }
        controller.request(CXTransaction(action: CXSetMutedCallAction(call: uuid, muted: muted))) { _ in }
    }

    func provider(_ provider: CXProvider, perform action: CXSetMutedCallAction) {
        VoiceSession.shared.muted = action.isMuted
        DispatchQueue.main.async { CallState.shared.muted = action.isMuted }
        action.fulfill()
    }

    func providerDidReset(_ provider: CXProvider) {
        VoiceSession.shared.stop()
        activeCallUUID = nil
        DispatchQueue.main.async { CallState.shared.end() }
    }

    func provider(_ provider: CXProvider, perform action: CXAnswerCallAction) {
        // Nur konfigurieren – aktivieren tut CallKit selbst (-> didActivate).
        try? AVAudioSession.sharedInstance().setCategory(.playAndRecord, mode: .voiceChat, options: [.defaultToSpeaker, .allowBluetoothHFP])
        let reason = pendingReason
        DispatchQueue.main.async { CallState.shared.begin(reason: reason) }
        action.fulfill()
    }

    func provider(_ provider: CXProvider, didActivate audioSession: AVAudioSession) {
        VoiceSession.shared.start()
    }

    func provider(_ provider: CXProvider, didDeactivate audioSession: AVAudioSession) {
        VoiceSession.shared.stop()
    }

    func provider(_ provider: CXProvider, perform action: CXEndCallAction) {
        VoiceSession.shared.stop()
        activeCallUUID = nil
        DispatchQueue.main.async { CallState.shared.end() }
        action.fulfill()
    }
}



extension CallManager {
    /// Weißes Haus-Zeichen (Vorlage für CallKit, 120 × 120 pt).
    static func markTemplatePNG() -> Data? {
        let side: CGFloat = 120
        let img = UIGraphicsImageRenderer(size: CGSize(width: side, height: side)).image { r in
            let c = r.cgContext
            let s = side / 700            // Haus + Wellen liegen etwa im Bereich 230…830 des 1024er-Rasters
            c.scaleBy(x: s, y: s)
            c.translateBy(x: -162, y: -200)
            c.setStrokeColor(UIColor.white.cgColor)
            c.setLineJoin(.round); c.setLineCap(.round)
            c.setLineWidth(56); c.addPath(HCMark.house().cgPath); c.strokePath()
            c.setLineWidth(40)
            for i in 0..<3 { c.addPath(HCMark.wave(i).cgPath); c.strokePath() }
            c.setFillColor(UIColor.white.cgColor)
            c.fillEllipse(in: CGRect(x: HCMark.dot.x - 35, y: HCMark.dot.y - 35, width: 70, height: 70))
        }
        return img.pngData()
    }
}
