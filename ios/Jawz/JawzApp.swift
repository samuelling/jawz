// Amity Island for iPhone and iPad (JAWZ until Christmas 2026, and still so in the names of these files): the web page, bundled whole and run
// in a full-screen web view. The page's files (index.html, src/, assets/) are copied in at build time (the "Bundle the page" phase) and handed
// out by Files.swift. Nothing is fetched from anywhere, so she lives on the device and needs no signal.
import SwiftUI

@main
struct JawzApp: App {
    @Environment(\.scenePhase) private var phase

    var body: some Scene {
        WindowGroup {
            ZStack {
                Color("Dark").ignoresSafeArea()
                TankView().ignoresSafeArea()                      // the page itself keeps clear of the notch, the home bar and the keyboard
                #if DEBUG
                if SelfCheck.traced { StateLabel() }
                #endif
            }
            .preferredColorScheme(.dark)
            .statusBarHidden(true)
            .persistentSystemOverlays(.hidden)                    // the home bar fades while there is only something to watch
        }
        // on the way out her books are closed, and the reminders worked out if there are to be any
        .onChange(of: phase) { _, now in if now == .active { Nudge.shared.back() } else { Tank.shared.down() } }
    }
}
