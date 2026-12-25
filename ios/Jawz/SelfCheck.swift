#if DEBUG
import SwiftUI
import WebKit

/// For the simulator runs (.github/workflows/ios.yml); not part of the app people get.
/// `-Tour YES`: goes through the steps in Documents/tour.json. Each runs a bit of script in the page, writes what came of it to
/// Documents/at.json, and waits for a file `go-<n>` before the next one, so that a picture can be taken in between.
/// `-Trace YES`: keeps the state of the page in a label that the touch tests can read, and the buttons in view: a slow simulator takes longer to
/// find one than they stay when nobody touches the screen.
/// `-Fresh YES`: starts without a shark.
enum SelfCheck {
    static let wanted = UserDefaults.standard.bool(forKey: "Tour"), traced = UserDefaults.standard.bool(forKey: "Trace")
    static let listen = """
    window.__log = []; for (const k of ['error', 'warn']) { const o = console[k]; console[k] = (...a) => { window.__log.push(k + ': ' + a.map(x => (x && x.stack) || String(x)).join(' ').slice(0, 1200)); o.apply(console, a); }; }
    addEventListener('error', e => window.__log.push('uncaught: ' + (e.message || (e.target && (e.target.src || e.target.href)) || e.type) + ' ' + (e.filename || '') + ':' + (e.lineno || '')), true);
    addEventListener('unhandledrejection', e => window.__log.push('promise: ' + String((e.reason && e.reason.stack) || e.reason).slice(0, 600)));
    """
    private static var begun = false
    /// How often a page was opened: once, unless its graphics or its process were taken away.
    static var opened = 0
    private static let ready = "{const t=performance.now();while(!(window.ready===true||window.fail)){if(performance.now()-t>150000)throw new Error('the page never got ready');await new Promise(r=>setTimeout(r,100))}}"

    /// Called when the page has loaded.
    static func begin() {
        guard wanted, !begun else { return }
        begun = true
        let docs = FileManager.default.urls(for: .documentDirectory, in: .userDomainMask)[0]
        let steps = (try? JSONSerialization.jsonObject(with: Data(contentsOf: docs.appendingPathComponent("tour.json")))) as? [[String: Any]] ?? []
        Task { @MainActor in
            for (n, s) in steps.enumerated() {
                let pages = opened
                if let o = s["turn"] as? String { turn(o); try? await Task.sleep(nanoseconds: 1_800_000_000) }
                var came = "", tries = 0
                let t = Date()
                while true {
                    let page = opened
                    do { came = String(describing: try await run(ready + ((s["js"] as? String) ?? "")) ?? "") } catch { came = "FAILED \(error)" }
                    if came.hasPrefix("FAILED") { for _ in 0 ..< 50 where page == opened { try? await Task.sleep(nanoseconds: 200_000_000) } }   // when the graphics were taken away, the new page takes a moment to come
                    if page == opened || tries == 2 { break }                  // a new page came in the middle of it: once more, from the start
                    tries += 1; try? await Task.sleep(nanoseconds: 2_000_000_000)
                }
                let took = -t.timeIntervalSinceNow
                try? await Task.sleep(nanoseconds: UInt64((s["wait"] as? Double ?? 0.4) * 1e9))
                var log = (try? await run("const l = window.__log; window.__log = []; return l")) as? [String] ?? []
                if opened != pages { log.insert("STARTED OVER: the graphics or the page were taken away (\(opened - pages))", at: 0) }
                write(docs, ["n": n, "name": s["name"] ?? "", "came": came, "secs": took, "log": log])
                let go = docs.appendingPathComponent("go-\(n)").path
                for _ in 0 ..< 3000 where !FileManager.default.fileExists(atPath: go) { try? await Task.sleep(nanoseconds: 50_000_000) }
            }
            write(docs, ["n": -1, "name": "end"])
        }
    }

    @MainActor private static func run(_ js: String) async throws -> Any? { try await Tank.shared.web?.callAsyncJavaScript(js, arguments: [:], in: nil, contentWorld: .page) }

    private static func write(_ docs: URL, _ what: [String: Any]) {
        guard let d = try? JSONSerialization.data(withJSONObject: what) else { return }
        try? d.write(to: docs.appendingPathComponent("at.json"), options: .atomic)
    }

    @MainActor private static func turn(_ way: String) {
        guard let scene = Tank.shared.box.window?.windowScene else { return }
        scene.requestGeometryUpdate(.iOS(interfaceOrientations: way == "side" ? .landscapeRight : .portrait)) { print("turn:", $0) }
    }
}

/// The state of the page, written where a touch test can read it and nobody can see it.
struct StateLabel: View {
    @State private var text = "{}"
    private let beat = Timer.publish(every: 0.15, on: .main, in: .common).autoconnect()
    private let ask = """
    window.ready && window.app && app.care ? (app.awake = true, JSON.stringify({ sec: document.body.dataset.sec || '', shut: document.body.classList.contains('shut'), pet: app.care.pet ? app.care.pet.s.name : '', fed: app.care.pet ? app.care.pet.s.fed : 0, az: app.cam.want.az, dist: app.cam.want.dist, t: app.sim.time, sound: app.snd.cx ? app.snd.cx.state : '', nudge: !!JAWZ.nudge, w: innerWidth, h: innerHeight, y: scrollY + (window.visualViewport ? visualViewport.offsetTop : 0), log: window.__log.length })) : '{}'
    """
    var body: some View {
        Text(text).font(.system(size: 3)).foregroundStyle(.gray.opacity(0.02)).lineLimit(1)
            .frame(maxWidth: .infinity, maxHeight: .infinity, alignment: .bottomLeading)
            .allowsHitTesting(false).accessibilityIdentifier("state")
            .onReceive(beat) { _ in Tank.shared.web?.evaluateJavaScript(ask) { r, _ in text = r as? String ?? "{}" } }
    }
}
#endif
