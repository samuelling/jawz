import SwiftUI
import WebKit

struct TankView: UIViewRepresentable {
    func makeUIView(context: Context) -> UIView { Tank.shared.open(); return Tank.shared.box }
    func updateUIView(_ view: UIView, context: Context) {}
}

/// Tells the page when the notch and the home bar are somewhere else.
final class Web: WKWebView {
    override func safeAreaInsetsDidChange() {
        super.safeAreaInsetsDidChange()
        evaluateJavaScript("dispatchEvent(new Event('resize'))", completionHandler: nil)
    }
}

/// The page in its web view, and what the page asks of the app (src/host.js): a file to keep her in, a knock in the hand, the share sheet,
/// reminders, and a screen that stays lit while she is being watched.
final class Tank: NSObject, WKNavigationDelegate, WKUIDelegate, WKScriptMessageHandler {
    static let shared = Tank()

    let box = UIView()
    private(set) var web: Web?
    private let hand = Hand()
    private var stops: [Date] = []

    func open(plainly: Bool = false) {
        web?.removeFromSuperview()
        box.backgroundColor = UIColor(named: "Dark")
        let set = WKWebViewConfiguration()
        set.setURLSchemeHandler(Files(), forURLScheme: Files.scheme)
        set.allowsInlineMediaPlayback = true
        set.mediaTypesRequiringUserActionForPlayback = []
        set.userContentController.add(self, name: "jawz")
        let v = Web(frame: box.bounds, configuration: set)
        v.autoresizingMask = [.flexibleWidth, .flexibleHeight]
        v.isOpaque = false
        v.backgroundColor = UIColor(named: "Dark")
        v.scrollView.backgroundColor = v.backgroundColor
        v.scrollView.bounces = false
        v.scrollView.isScrollEnabled = false                     // the menus inside the page scroll by themselves
        v.scrollView.scrollsToTop = false
        v.scrollView.contentInsetAdjustmentBehavior = .never     // the page reads the safe area itself
        if #available(iOS 26.0, *) { for e in [v.scrollView.topEdgeEffect, v.scrollView.bottomEdgeEffect] { e.isHidden = true } }     // and nothing is laid over its edges
        v.allowsLinkPreview = false
        v.navigationDelegate = self
        v.uiDelegate = self
        #if DEBUG
        v.isInspectable = true
        #endif
        web = v
        box.addSubview(v)
        var first = "window.JAWZ = \(greeting());"
        #if DEBUG
        first += SelfCheck.listen; SelfCheck.opened += 1
        #endif
        set.userContentController.addUserScript(WKUserScript(source: first, injectionTime: .atDocumentStart, forMainFrameOnly: true))
        var c = URLComponents(url: Files.home, resolvingAgainstBaseURL: false)!
        c.query = plainly ? "plain" : nil
        v.load(URLRequest(url: c.url!))
    }

    /// What the page is told before it starts: her books among it.
    private func greeting() -> String {
        let info = Bundle.main.infoDictionary ?? [:]
        let version = "\(info["CFBundleShortVersionString"] ?? "?") (\(info["CFBundleVersion"] ?? "?"))"
        let hello: [String: Any] = ["version": version, "kept": Kept.shared.all, "nudge": Nudge.shared.on, "stops": stops.count]
        guard let data = try? JSONSerialization.data(withJSONObject: hello) else { return "{}" }
        return String(decoding: data, as: UTF8.self)
    }

    /// The app is about to be out of sight, or gone. iOS gives it a few seconds for this.
    func down() {
        guard let web else { return }
        let app = UIApplication.shared
        var task = UIBackgroundTaskIdentifier.invalid
        let done = { if task != .invalid { app.endBackgroundTask(task); task = .invalid } }
        task = app.beginBackgroundTask(expirationHandler: done)
        web.evaluateJavaScript("window.app && app.down && app.down(); 1") { _, _ in Kept.shared.settle(); done() }
    }

    func say(_ script: String) { web?.evaluateJavaScript(script, completionHandler: nil) }

    // MARK: what the page asks

    func userContentController(_ ucc: WKUserContentController, didReceive message: WKScriptMessage) {
        guard message.frameInfo.isMainFrame, let m = message.body as? [String: Any], let what = m["t"] as? String else { return }
        switch what {
        case "feel": if let k = m["k"] as? String { hand.knock(k) }
        case "keep": if let k = m["k"] as? String { Kept.shared.put(k, m["v"] as? String) }
        case "awake": UIApplication.shared.isIdleTimerDisabled = m["on"] as? Bool ?? false
        case "file": if let n = m["name"] as? String, let d = m["d"] as? String { share(d, as: n) }
        case "nudge":
            let want = m["on"] as? Bool ?? false
            Task { @MainActor in let on = await Nudge.shared.ask(want); say("window.JAWZ && JAWZ.nudged && JAWZ.nudged(\(on))") }
        case "nudges": Nudge.shared.set(m["list"] as? [[String: Any]] ?? [])
        case "again": again()
        default: break
        }
    }

    /// A picture, or the table of her lessons.
    private func share(_ text: String, as name: String) {
        guard let data = Data(base64Encoded: text), let web, let from = web.window?.rootViewController, from.presentedViewController == nil else { return }
        let file = FileManager.default.temporaryDirectory.appendingPathComponent(String((name as NSString).lastPathComponent.suffix(80)))
        guard (try? data.write(to: file, options: .atomic)) != nil else { return }
        let sheet = UIActivityViewController(activityItems: [file], applicationActivities: nil)
        sheet.popoverPresentationController?.sourceView = web                      // an iPad hangs it from the three dots
        sheet.popoverPresentationController?.sourceRect = CGRect(x: web.bounds.maxX - 40 - web.safeAreaInsets.right, y: web.safeAreaInsets.top + 34, width: 1, height: 1)
        from.present(sheet, animated: true)
    }

    // MARK: what the web view asks

    #if DEBUG
    func webView(_ webView: WKWebView, didFinish navigation: WKNavigation!) { SelfCheck.begin() }
    #endif

    /// A link out of the page opens in the browser.
    func webView(_ webView: WKWebView, createWebViewWith configuration: WKWebViewConfiguration, for action: WKNavigationAction, windowFeatures: WKWindowFeatures) -> WKWebView? {
        if let url = action.request.url, url.scheme == "https" { UIApplication.shared.open(url) }
        return nil
    }

    func webView(_ webView: WKWebView, decidePolicyFor action: WKNavigationAction, decisionHandler: @escaping (WKNavigationActionPolicy) -> Void) {
        decisionHandler(action.targetFrame == nil || action.request.url?.scheme == Files.scheme ? .allow : .cancel)
    }

    /// Tilting the device tilts the tank, once you have pressed the button for it.
    func webView(_ webView: WKWebView, requestDeviceOrientationAndMotionPermissionFor origin: WKSecurityOrigin, initiatedByFrame frame: WKFrameInfo, decisionHandler: @escaping (WKPermissionDecision) -> Void) { decisionHandler(.grant) }

    /// iOS stops the page when it runs out of memory, and now and then takes only its graphics away (the page then asks for this itself). It starts
    /// again in a new view, with her as she was last kept, and after a second time in five minutes with less in the water.
    func webViewWebContentProcessDidTerminate(_ webView: WKWebView) { again() }

    private func again() {
        UIApplication.shared.isIdleTimerDisabled = false
        stops = stops.filter { $0.timeIntervalSinceNow > -300 } + [Date()]
        open(plainly: stops.count > 1)
    }
}
