//  Home Control Tablet (iPad) – © 2026 Niko.T (github.com/niko-apps) · MIT-Lizenz
import AVFoundation
import Foundation

/// Merkt über die Frontkamera, ob sich jemand vor dem iPad bewegt (das iPad hat keinen Annäherungssensor für Apps).
/// Das Bild ist winzig, nur Helligkeit in 16×12 Feldern – nichts wird gespeichert oder verschickt.
final class Presence: NSObject, AVCaptureVideoDataOutputSampleBufferDelegate {
    private let seen: () -> Void
    private let queue = DispatchQueue(label: "hc.motion")
    private var session: AVCaptureSession?
    nonisolated(unsafe) private var last: [Int]?
    nonisolated(unsafe) private var lastFrame = Date.distantPast

    init(seen: @escaping () -> Void) { self.seen = seen }

    var running: Bool { session?.isRunning == true }

    func start() {
        guard session == nil else { return }
        AVCaptureDevice.requestAccess(for: .video) { ok in
            guard ok else { return }
            Task { @MainActor in self.setUp() }
        }
    }

    private func setUp() {
        guard session == nil,
              let cam = AVCaptureDevice.default(.builtInWideAngleCamera, for: .video, position: .front),
              let input = try? AVCaptureDeviceInput(device: cam) else { return }
        let s = AVCaptureSession()
        s.sessionPreset = .low
        guard s.canAddInput(input) else { return }
        s.addInput(input)
        let out = AVCaptureVideoDataOutput()
        out.videoSettings = [kCVPixelBufferPixelFormatTypeKey as String: kCVPixelFormatType_420YpCbCr8BiPlanarFullRange]
        out.alwaysDiscardsLateVideoFrames = true
        out.setSampleBufferDelegate(self, queue: queue)
        guard s.canAddOutput(out) else { return }
        s.addOutput(out)
        session = s
        queue.async { s.startRunning() }
    }

    func stop() {
        guard let s = session else { return }
        session = nil
        queue.async { s.stopRunning() }
        last = nil
    }

    nonisolated func captureOutput(_ output: AVCaptureOutput, didOutput sampleBuffer: CMSampleBuffer, from connection: AVCaptureConnection) {
        let now = Date()
        guard now.timeIntervalSince(lastFrame) >= 0.4, let px = CMSampleBufferGetImageBuffer(sampleBuffer) else { return }
        lastFrame = now
        CVPixelBufferLockBaseAddress(px, .readOnly)
        defer { CVPixelBufferUnlockBaseAddress(px, .readOnly) }
        guard let base = CVPixelBufferGetBaseAddressOfPlane(px, 0) else { return }
        let w = CVPixelBufferGetWidthOfPlane(px, 0), h = CVPixelBufferGetHeightOfPlane(px, 0), rs = CVPixelBufferGetBytesPerRowOfPlane(px, 0)
        let p = base.assumingMemoryBound(to: UInt8.self)
        let gw = 16, gh = 12, cw = max(1, w / gw), ch = max(1, h / gh)
        var cur = [Int](repeating: 0, count: gw * gh)
        for gy in 0..<gh {
            for gx in 0..<gw {
                var sum = 0, n = 0
                var y = gy * ch
                while y < min(h, (gy + 1) * ch) {
                    var x = gx * cw
                    while x < min(w, (gx + 1) * cw) { sum += Int(p[y * rs + x]); n += 1; x += 3 }
                    y += 3
                }
                cur[gy * gw + gx] = n > 0 ? sum / n : 0
            }
        }
        defer { last = cur }
        guard let prev = last else { return }
        let changed = cur.indices.filter { abs(cur[$0] - prev[$0]) > 18 }.count
        // Fast das ganze Bild anders = Licht geht an/aus, kein Mensch
        if changed >= 8 && Double(changed) < Double(cur.count) * 0.9 {
            Task { @MainActor in self.seen() }
        }
    }
}
