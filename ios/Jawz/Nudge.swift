import UserNotifications

/// Reminders, if you asked for them: at most three, set when you put her down and taken back when you return. The page works out when and
/// what (src/care.js); they are made on the device and nothing is sent anywhere.
final class Nudge {
    static let shared = Nudge()
    private let center = UNUserNotificationCenter.current()

    private(set) var on: Bool {
        get { UserDefaults.standard.bool(forKey: "nudge") }
        set { UserDefaults.standard.set(newValue, forKey: "nudge") }
    }

    /// The switch in the page. iOS asks the first time.
    func ask(_ want: Bool) async -> Bool {
        on = want ? ((try? await center.requestAuthorization(options: [.alert, .sound])) ?? false) : false
        if !on { center.removeAllPendingNotificationRequests() }
        return on
    }

    func set(_ list: [[String: Any]]) {
        center.removeAllPendingNotificationRequests()
        guard on else { return }
        for (i, m) in list.prefix(3).enumerated() {
            guard let wait = m["in"] as? Double, let title = m["title"] as? String, let body = m["body"] as? String else { continue }
            let c = UNMutableNotificationContent()
            c.title = String(title.prefix(80)); c.body = String(body.prefix(200)); c.sound = .default
            center.add(UNNotificationRequest(identifier: "her-\(i)", content: c, trigger: UNTimeIntervalNotificationTrigger(timeInterval: max(60, wait), repeats: false)))
        }
    }

    /// You are here: nothing to remind you of. And if notifications were switched off in Settings meanwhile, the switch in the page says so.
    func back() {
        guard on else { return }
        center.removeAllPendingNotificationRequests()
        center.removeAllDeliveredNotifications()
        center.getNotificationSettings { s in
            guard s.authorizationStatus == .denied else { return }
            DispatchQueue.main.async { self.on = false; Tank.shared.say("if (window.JAWZ) JAWZ.nudge = false") }
        }
    }
}
