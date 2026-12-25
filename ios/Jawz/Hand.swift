import UIKit

/// Knocks for the hand that holds the phone, made with UIKit's own generators: they follow the System Haptics switch in Settings, and keep
/// quiet on a device that has no motor for them.
final class Hand {
    private enum Kind { case light, soft, rigid, heavy }
    private let light = UIImpactFeedbackGenerator(style: .light), soft = UIImpactFeedbackGenerator(style: .soft)
    private let rigid = UIImpactFeedbackGenerator(style: .rigid), heavy = UIImpactFeedbackGenerator(style: .heavy)
    private var last = Date.distantPast

    /// What the page calls it, and how it is played: which, how hard (0 to 1), milliseconds from now.
    private static let how: [String: [(Kind, CGFloat, Int)]] = [
        "knock": [(.rigid, 0.75, 0)],                                                        // a finger on the glass
        "tick": [(.light, 0.7, 0)],                                                          // through a hoop, the bell, a panel chosen
        "soft": [(.soft, 0.65, 0)],                                                          // a snout against a ball
        "bite": [(.heavy, 0.9, 0), (.rigid, 0.5, 75)],                                       // jaws: they close, and the teeth meet
        "heavy": [(.heavy, 1, 0), (.soft, 0.85, 70), (.soft, 0.6, 150), (.soft, 0.35, 250)],   // half a ton of her, or nine of a whale, coming down on the water
    ]

    func knock(_ kind: String) {
        guard let list = Self.how[kind], -last.timeIntervalSinceNow > 0.06 else { return }
        last = Date()
        for (which, force, wait) in list {
            if wait == 0 { one(which, force) } else { DispatchQueue.main.asyncAfter(deadline: .now() + .milliseconds(wait)) { [weak self] in self?.one(which, force) } }
        }
    }

    private func one(_ which: Kind, _ force: CGFloat) {
        guard UIApplication.shared.applicationState == .active else { return }
        let g = which == .light ? light : which == .soft ? soft : which == .rigid ? rigid : heavy
        g.impactOccurred(intensity: force)
        g.prepare()
    }
}
