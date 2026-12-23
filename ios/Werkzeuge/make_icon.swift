//  Home Control – © 2026 Niko.T (github.com/niko-apps) · MIT-Lizenz
// Zeichnet das App-Icon (Mondsichel mit Sternen) in drei Varianten.
//   swift Werkzeuge/make_icon.swift
// Ergebnis: HomeControl/Assets.xcassets/AppIcon.appiconset/{Icon-Light,Icon-Dark,Icon-Tinted}.png
import AppKit
import CoreGraphics

let size = 1024
let out = URL(fileURLWithPath: CommandLine.arguments.count > 1 ? CommandLine.arguments[1]
                : "HomeControl/Assets.xcassets/AppIcon.appiconset")

func rgb(_ r: CGFloat, _ g: CGFloat, _ b: CGFloat, _ a: CGFloat = 1) -> CGColor {
    CGColor(srgbRed: r / 255, green: g / 255, blue: b / 255, alpha: a)
}

enum Variant { case light, dark, tinted }

func draw(_ v: Variant) -> Data {
    let cs = CGColorSpace(name: CGColorSpace.sRGB)!
    let ctx = CGContext(data: nil, width: size, height: size, bitsPerComponent: 8, bytesPerRow: 0,
                        space: cs, bitmapInfo: CGImageAlphaInfo.premultipliedLast.rawValue)!
    let S = CGFloat(size)
    let full = CGRect(x: 0, y: 0, width: S, height: S)

    // Hintergrund: Nachthimmel (unten = y 0)
    let bg: [CGColor]
    switch v {
    case .light:  bg = [rgb(255, 154, 139), rgb(120, 72, 190), rgb(28, 24, 84)]   // Abendrot -> Violett -> Nacht
    case .dark:   bg = [rgb(40, 22, 80), rgb(18, 14, 52), rgb(6, 6, 22)]
    case .tinted: bg = [rgb(0, 0, 0), rgb(0, 0, 0), rgb(0, 0, 0)]
    }
    let grad = CGGradient(colorsSpace: cs, colors: bg as CFArray, locations: [0, 0.45, 1])!
    ctx.drawLinearGradient(grad, start: CGPoint(x: S * 0.3, y: 0), end: CGPoint(x: S * 0.7, y: S), options: [.drawsBeforeStartLocation, .drawsAfterEndLocation])

    // Sterne (funkelnde 4-Zacken-Sterne + Punkte)
    func sparkle(_ x: CGFloat, _ y: CGFloat, _ r: CGFloat, _ a: CGFloat) {
        let p = CGMutablePath()
        let k = r * 0.22
        p.move(to: CGPoint(x: x, y: y + r))
        p.addQuadCurve(to: CGPoint(x: x + r, y: y), control: CGPoint(x: x + k, y: y + k))
        p.addQuadCurve(to: CGPoint(x: x, y: y - r), control: CGPoint(x: x + k, y: y - k))
        p.addQuadCurve(to: CGPoint(x: x - r, y: y), control: CGPoint(x: x - k, y: y - k))
        p.addQuadCurve(to: CGPoint(x: x, y: y + r), control: CGPoint(x: x - k, y: y + k))
        ctx.addPath(p)
        ctx.setFillColor(v == .tinted ? rgb(255, 255, 255, a * 0.8) : rgb(255, 246, 222, a))
        ctx.fillPath()
    }
    ctx.saveGState()
    ctx.setShadow(offset: .zero, blur: 18, color: rgb(255, 240, 200, v == .tinted ? 0.4 : 0.9))
    sparkle(S * 0.74, S * 0.76, 46, 1)
    sparkle(S * 0.84, S * 0.55, 26, 0.9)
    sparkle(S * 0.62, S * 0.88, 20, 0.85)
    ctx.restoreGState()
    for (x, y, r) in [(0.18, 0.86, 5.0), (0.30, 0.93, 4.0), (0.90, 0.88, 5.0), (0.88, 0.33, 4.0),
                      (0.55, 0.72, 3.5), (0.12, 0.62, 3.5), (0.70, 0.22, 3.0)] as [(CGFloat, CGFloat, CGFloat)] {
        ctx.setFillColor(rgb(255, 250, 235, 0.85))
        ctx.fillEllipse(in: CGRect(x: S * x - r, y: S * y - r, width: r * 2, height: r * 2))
    }

    // Mondsichel: großer Kreis minus versetzter Kreis
    let c = CGPoint(x: S * 0.44, y: S * 0.47)
    let R = S * 0.30
    let cut = CGPoint(x: c.x + R * 0.48, y: c.y + R * 0.30)
    let Rc = R * 0.86
    let disc = CGPath(ellipseIn: CGRect(x: c.x - R, y: c.y - R, width: R * 2, height: R * 2), transform: nil)
    let hole = CGPath(ellipseIn: CGRect(x: cut.x - Rc, y: cut.y - Rc, width: Rc * 2, height: Rc * 2), transform: nil)
    let moon = disc.subtracting(hole)

    // Leuchten
    ctx.saveGState()
    ctx.addPath(moon)
    ctx.setShadow(offset: .zero, blur: 90, color: v == .tinted ? rgb(255, 255, 255, 0.35) : rgb(255, 214, 150, 0.85))
    ctx.setFillColor(v == .tinted ? rgb(200, 200, 200) : rgb(255, 214, 140))
    ctx.fillPath()
    ctx.restoreGState()

    // Mondfläche mit Verlauf
    ctx.saveGState()
    ctx.addPath(moon)
    ctx.clip()
    let moonColors: [CGColor] = v == .tinted
        ? [rgb(255, 255, 255), rgb(200, 200, 200)]
        : [rgb(255, 248, 226), rgb(255, 214, 140)]
    let mg = CGGradient(colorsSpace: cs, colors: moonColors as CFArray, locations: [0, 1])!
    ctx.drawLinearGradient(mg, start: CGPoint(x: c.x - R, y: c.y + R), end: CGPoint(x: c.x + R * 0.2, y: c.y - R), options: [])
    // dezente Krater
    ctx.setFillColor(v == .tinted ? rgb(0, 0, 0, 0.10) : rgb(214, 160, 92, 0.22))
    for (dx, dy, r) in [(-0.62, -0.10, 0.13), (-0.38, -0.55, 0.09), (-0.70, 0.32, 0.07)] as [(CGFloat, CGFloat, CGFloat)] {
        ctx.fillEllipse(in: CGRect(x: c.x + R * dx - R * r, y: c.y + R * dy - R * r, width: R * r * 2, height: R * r * 2))
    }
    ctx.restoreGState()
    _ = full

    let img = ctx.makeImage()!
    let rep = NSBitmapImageRep(cgImage: img)
    return rep.representation(using: .png, properties: [:])!
}

try FileManager.default.createDirectory(at: out, withIntermediateDirectories: true)
for (v, name) in [(Variant.light, "Icon-Light.png"), (.dark, "Icon-Dark.png"), (.tinted, "Icon-Tinted.png")] {
    try draw(v).write(to: out.appendingPathComponent(name))
    print("✓", name)
}
