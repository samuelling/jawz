import Foundation

/// Her books, the reef's, and the sharks before her, in a file of the app's own. The storage behind a web page may be cleared when nobody has
/// come for a week, and she can live longer than that without you.
final class Kept {
    static let shared = Kept()
    private static let names: Set = ["jawz.pet", "jawz.reef", "jawz.past"]

    private(set) var all: [String: String] = [:]
    private let line = DispatchQueue(label: "kept", qos: .utility)
    private let file: URL

    private init() {
        let home = FileManager.default.urls(for: .applicationSupportDirectory, in: .userDomainMask)[0]
        try? FileManager.default.createDirectory(at: home, withIntermediateDirectories: true)
        file = home.appendingPathComponent("tank.json")
        #if DEBUG
        if UserDefaults.standard.bool(forKey: "Fresh") { try? FileManager.default.removeItem(at: file) }
        #endif
        if let d = try? Data(contentsOf: file), let o = try? JSONSerialization.jsonObject(with: d) as? [String: String] { all = o }
    }

    func put(_ name: String, _ text: String?) {
        guard Self.names.contains(name), all[name] != text, (text?.utf8.count ?? 0) < 2_000_000 else { return }
        all[name] = text
        let now = all, file = file
        line.async { if let d = try? JSONSerialization.data(withJSONObject: now) { try? d.write(to: file, options: [.atomic, .completeFileProtectionUntilFirstUserAuthentication]) } }
    }

    /// Waits until the last of it is on the disk.
    func settle() { line.sync {} }
}
