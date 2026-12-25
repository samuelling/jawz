import XCTest

/// Real fingers on a simulated iPhone. The page was written with emulated touches; this asks whether UIKit, the keyboard, the web view and
/// the edges of the screen let the same strokes through, and whether she is still there after the app was closed.
final class TouchTests: XCTestCase {
    private struct State: Decodable { var sec: String; var shut: Bool; var pet: String; var fed: Int; var az, dist, t: Double; var sound: String; var nudge: Bool; var w, h, y: Double; var log: Int }
    private let app = XCUIApplication()
    private var springboard: XCUIApplication { XCUIApplication(bundleIdentifier: "com.apple.springboard") }

    private func now() -> State? { try? JSONDecoder().decode(State.self, from: Data(app.staticTexts["state"].firstMatch.label.utf8)) }
    private func at(_ x: Double, _ y: Double) -> XCUICoordinate { app.coordinate(withNormalizedOffset: CGVector(dx: x, dy: y)) }
    @discardableResult private func until(_ secs: Double, _ what: String, _ test: (State) -> Bool) -> State? {
        let end = Date() + secs
        while Date() < end { if let s = now(), test(s) { return s }; usleep(100_000) }
        XCTFail("\(what): waited \(secs) s, and it is \(app.staticTexts["state"].firstMatch.label)"); return nil
    }
    private func picture(_ name: String) { let a = XCTAttachment(screenshot: app.screenshot()); a.name = name; a.lifetime = .keepAlways; add(a) }
    // what can be on or off is a switch to iOS
    private func press(_ name: String, _ secs: Double = 10) {
        let web = app.webViews, ways = [web.buttons[name].firstMatch, web.switches[name].firstMatch], end = Date() + secs
        while Date() < end { for b in ways where b.exists && b.isHittable { b.tap(); return }; usleep(200_000) }
        XCTFail("no button \(name)")
    }

    // a finger on the field until the keyboard is up. A slow simulator loses a touch now and then, so the log says how many it took
    @discardableResult private func keyboard(_ field: XCUIElement) -> Bool {
        for n in 1 ... 4 {
            field.coordinate(withNormalizedOffset: CGVector(dx: 0.4, dy: 0.5)).tap()
            if app.keyboards.firstMatch.waitForExistence(timeout: 6) { print("KEYBOARD after touch", n); sleep(1); return true }
        }
        XCTFail("no keyboard after four touches on the field"); return false
    }

    // a keyboard that is used for the first time gives a lesson about sliding fingers, which takes the next touch for itself, and a slow
    // simulator may lose what is typed while the keyboard is still on its way up
    private func meet() {
        let field = app.webViews.textFields.firstMatch
        func written(_ secs: Double) -> Bool { let end = Date() + secs; repeat { if (field.value as? String ?? "").contains("Ida") { return true }; usleep(200_000) } while Date() < end; return false }
        for _ in 0 ..< 3 {
            let lesson = app.buttons["Continue"].firstMatch; if lesson.exists && lesson.isHittable { lesson.tap(); sleep(1) }
            if !written(4), keyboard(field) { app.typeText("Ida"); sleep(1) }
            press("Meet the pup")
            let end = Date() + 6; while Date() < end { if now()?.pet == "Ida" { return }; usleep(100_000) }
        }
    }

    /// The device on its side and back: the tank fills whatever shape there is, and she stays in it.
    func testTurning() throws {
        continueAfterFailure = true
        XCUIDevice.shared.orientation = .portrait
        app.launchArguments = ["-Trace", "YES", "-Fresh", "YES"]
        app.launch()
        until(180, "the first page") { $0.sec == "adopt" && $0.h > $0.w }; sleep(2)
        XCUIDevice.shared.orientation = .landscapeLeft
        until(15, "it lies on its side") { $0.w > $0.h }; sleep(4); picture("first page, on its side")
        let field = app.webViews.textFields.firstMatch; if field.waitForExistence(timeout: 5), keyboard(field) { app.typeText("Ida"); sleep(1); picture("keyboard, on its side") }
        meet()
        until(12, "she has a name") { $0.pet == "Ida" }; sleep(7); picture("the pup, on its side")
        if now()?.shut == true { press("Feed") }
        until(5, "Feed opens") { !$0.shut }; sleep(1); picture("feed, on its side")
        XCUIDevice.shared.orientation = .portrait
        until(15, "it stands up again") { $0.h > $0.w }; sleep(4); picture("upright again")
        XCTAssertEqual(now()?.log, 0, "the page logged errors")
    }

    /// How long does iOS take to ask about notifications? Three times over, without an answer in between.
    func testAsking() throws {
        continueAfterFailure = true
        app.launchArguments = ["-Trace", "YES", "-Fresh", "YES"]
        app.launch()
        until(180, "the first page") { $0.sec == "adopt" }; sleep(3); meet()
        until(12, "she has a name") { $0.pet == "Ida" }; sleep(4)
        for k in 1 ... 3 {
            if k > 1 { app.launchArguments = ["-Trace", "YES"]; app.launch(); until(180, "she is there again") { $0.pet == "Ida" && $0.sec != "adopt" }; sleep(4) }
            press("More"); sleep(1); press("Remind me")
            let allow = springboard.buttons["Allow"].firstMatch, t = Date(), t0 = now()?.t ?? 0
            let ok = allow.waitForExistence(timeout: 75), dt = Date().timeIntervalSince(t)
            print("ASKED round", k, ok, String(format: "%.1f s, the page went on for %.1f s", dt, (now()?.t ?? 0) - t0)); picture("round \(k)")
            app.terminate(); sleep(4)
        }
    }

    func testFingers() throws {
        continueAfterFailure = true
        app.launchArguments = ["-Trace", "YES", "-Fresh", "YES"]
        app.launch()
        until(180, "the first page") { $0.sec == "adopt" }; sleep(3)
        picture("first page")

        // naming her, with the keyboard up
        let field = app.webViews.textFields.firstMatch
        XCTAssertTrue(field.waitForExistence(timeout: 10), "no field for a name")
        let up = keyboard(field)
        picture("keyboard")
        XCTAssertEqual(now()?.y ?? -1, 0, "the keyboard pushed the page away")
        if up { app.typeText("Ida") }
        meet()
        until(12, "she has a name") { $0.pet == "Ida" }
        until(12, "sound comes on by itself") { $0.sound == "running" }
        sleep(6); picture("the pup")

        // a finger across the water turns the view, two of them go closer
        let a = now()!
        at(0.7, 0.45).press(forDuration: 0.05, thenDragTo: at(0.3, 0.45), withVelocity: .default, thenHoldForDuration: 0.1)
        let b = until(6, "a drag turns the view") { abs($0.az - a.az) > 0.2 }
        print("DRAG", a.az, "->", b?.az ?? -1)
        let c = now()!
        app.webViews.firstMatch.pinch(withScale: 1.8, velocity: 1.5)
        let d = until(6, "a pinch goes closer") { $0.dist < c.dist * 0.85 }
        print("PINCH", c.dist, "->", d?.dist ?? -1)

        // the menus: open by a touch, closed by a flick down
        if now()?.shut == true { press("Feed") }
        until(5, "Feed opens") { !$0.shut && $0.sec == "feed" }
        sleep(1); picture("feed")
        at(0.5, 0.80).press(forDuration: 0.02, thenDragTo: at(0.5, 0.95), withVelocity: .fast, thenHoldForDuration: 0)
        until(5, "a flick down closes it") { $0.shut }

        // the rest, behind three dots: a reminder, which iOS asks about, and a picture to keep
        press("More"); sleep(1); picture("more")
        press("Remind me")
        let allow = springboard.buttons["Allow"].firstMatch
        let asked = Date(); XCTAssertTrue(allow.waitForExistence(timeout: 90), "iOS did not ask about notifications"); print("ASKED after", Int(Date().timeIntervalSince(asked)), "s")     // on a slow simulator it takes its time
        picture("asked"); if allow.exists { allow.tap() }
        until(8, "reminders are on") { $0.nudge }
        press("More"); press("Save picture")
        let sheet = app.otherElements["ActivityListView"].firstMatch
        XCTAssertTrue(sheet.waitForExistence(timeout: 20) || app.navigationBars.firstMatch.exists, "no share sheet")
        _ = app.cells.firstMatch.waitForExistence(timeout: 20); sleep(1); picture("share")
        let close = app.buttons["Close"].firstMatch
        if close.exists { close.tap() } else { at(0.5, 0.08).tap() }
        sleep(2)

        // away and back, and then closed altogether: she is still there
        let e = now()!
        XCUIDevice.shared.press(.home); sleep(3); app.activate()
        until(20, "it goes on after coming back") { $0.t > e.t + 0.5 }
        until(8, "sound after coming back") { $0.sound == "running" }
        XCTAssertEqual(now()?.log, 0, "the page logged errors")
        XCUIDevice.shared.press(.home); sleep(2); app.terminate()
        app.launchArguments = ["-Trace", "YES"]
        app.launch()
        let f = until(180, "she is there again") { $0.pet == "Ida" && $0.sec != "adopt" }
        XCTAssertTrue(f?.nudge == true, "the reminder was forgotten")
        sleep(5); picture("back again")
        print("END", app.staticTexts["state"].firstMatch.label)
    }
}
