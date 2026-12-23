// Home Control – © 2026 Niko.T (github.com/niko-apps) · MIT-Lizenz
import Foundation
import JavaScriptCore
import CryptoKit

let args = CommandLine.arguments
let ctx = JSContext()!
ctx.exceptionHandler = { _, e in print("JS-FEHLER:", e?.toString() ?? "?"); exit(2) }
let sha: @convention(block) ([NSNumber]) -> [Int] = { a in Array(SHA256.hash(data: Data(a.map { UInt8(truncating: $0) }))).map(Int.init) }
ctx.setObject(sha, forKeyedSubscript: "__sha256" as NSString)
let rnd: @convention(block) (Int) -> [Int] = { n in (0..<n).map { _ in Int.random(in: 0...255) } }
ctx.setObject(rnd, forKeyedSubscript: "__random" as NSString)
let log: @convention(block) (String) -> Void = { print($0) }
ctx.setObject(log, forKeyedSubscript: "__log" as NSString)
for f in args.dropFirst() {
    var src = try! String(contentsOfFile: f, encoding: .utf8)
    src = src.replacingOccurrences(of: "export default {", with: "globalThis.worker = {")
    ctx.evaluateScript(src, withSourceURL: URL(fileURLWithPath: f))
}
// Mikro-Aufgaben abarbeiten, bis der Test fertig ist
for _ in 0..<2000 {
    if ctx.evaluateScript("globalThis.__done === true")!.toBool() { break }
    ctx.evaluateScript("void 0")
    RunLoop.current.run(until: Date().addingTimeInterval(0.001))
}
print(ctx.evaluateScript("globalThis.__result || 'kein Ergebnis'")!.toString()!)
