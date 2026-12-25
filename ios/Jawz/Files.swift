import Foundation
import WebKit

/// Hands the bundled page (the `Web` folder in the app) to the web view under an address of its own, jawz://tank/. Modules and fetch need a
/// real address; file:// would refuse both.
final class Files: NSObject, WKURLSchemeHandler {
    static let scheme = "jawz"
    static let home = URL(string: "jawz://tank/index.html")!

    private let root = Bundle.main.resourceURL!.appendingPathComponent("Web", isDirectory: true)

    func webView(_ webView: WKWebView, start task: WKURLSchemeTask) {
        guard let url = task.request.url else { return task.didFailWithError(URLError(.badURL)) }
        let path = url.path.split(separator: "/").map(String.init), name = path.isEmpty ? "index.html" : path.joined(separator: "/")
        let data = path.contains("..") ? nil : try? Data(contentsOf: root.appendingPathComponent(name), options: .mappedIfSafe)
        let head = ["Content-Type": data == nil ? "text/plain" : Self.kind(name), "Content-Length": String(data?.count ?? 0),
                    "Cache-Control": "no-cache", "Access-Control-Allow-Origin": "*"]
        task.didReceive(HTTPURLResponse(url: url, statusCode: data == nil ? 404 : 200, httpVersion: "HTTP/1.1", headerFields: head)!)
        task.didReceive(data ?? Data())
        task.didFinish()
    }

    func webView(_ webView: WKWebView, stop task: WKURLSchemeTask) {}

    private static func kind(_ name: String) -> String {
        switch (name as NSString).pathExtension.lowercased() {
        case "html": return "text/html; charset=utf-8"
        case "js": return "text/javascript; charset=utf-8"
        case "json": return "application/json"
        case "txt": return "text/plain; charset=utf-8"
        case "webp": return "image/webp"
        case "png": return "image/png"
        case "jpg": return "image/jpeg"
        case "woff2": return "font/woff2"
        case "mp3": return "audio/mpeg"
        default: return "application/octet-stream"
        }
    }
}
