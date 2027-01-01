import XCTest

final class HoppinInteractionUITests: XCTestCase {
    private let app = XCUIApplication(bundleIdentifier: "com.alperenc.hoppin.dev")

    @MainActor override func setUpWithError() throws {
        continueAfterFailure = false
        app.launchArguments += ["-AppleLanguages", "(en)", "-AppleLocale", "en_US"]
    }

    @MainActor private func element(_ label: String) -> XCUIElement {
        let predicate = NSPredicate(format: "label ==[c] %@ OR identifier == %@", label, label)
        let buttons = app.buttons.matching(predicate)
        let candidates = buttons.allElementsBoundByIndex
        if let hit = candidates.first(where: { $0.isHittable }) { return hit }
        let all = app.descendants(matching: .any).matching(predicate)
        if let hit = all.allElementsBoundByIndex.first(where: { $0.isHittable }) { return hit }
        return candidates.first ?? all.firstMatch
    }

    @MainActor private func wait(_ label: String, timeout: TimeInterval = 12) -> XCUIElement {
        let value = element(label)
        XCTAssertTrue(value.waitForExistence(timeout: timeout), "Missing: \(label)")
        return value
    }

    @MainActor private func tap(_ label: String, scroll: Bool = false) {
        _ = wait(label)
        var value = element(label)
        if scroll {
            for _ in 0..<8 where !value.isHittable {
                app.swipeUp()
                value = element(label)
            }
        }
        if value.isHittable {
            value.tap()
        } else {
            // Native page-sheet accessibility reports some visible React
            // controls as non-hittable even though their on-screen frame is
            // valid. Tap only that scoped element's actual in-app center.
            let frame = value.frame
            let window = app.frame
            XCTAssertTrue(value.isEnabled && !frame.isEmpty && window.contains(CGPoint(x: frame.midX, y: frame.midY)), "Not tappable: \(label) (\(frame))")
            app.coordinate(withNormalizedOffset: CGVector(dx: (frame.midX-window.minX)/window.width, dy: (frame.midY-window.minY)/window.height)).tap()
        }
    }

    @MainActor private func capture(_ label: String, audit: Bool = true) throws {
        let screenshot = XCTAttachment(screenshot: app.screenshot())
        screenshot.name = label
        screenshot.lifetime = .keepAlways
        add(screenshot)
        if audit, #available(iOS 17.0, *) {
            var findings = [String]()
            do {
                // Do not conceal system-reported issues. Retain every finding in
                // the result bundle so the release review can classify severity.
                // Dynamic Type changes the live simulator font size and can
                // invalidate subsequent interaction coordinates; it has its own audit.
                try app.performAccessibilityAudit(for: .all.subtracting(.dynamicType)) { issue in
                    let line = "\(issue.compactDescription) | \(issue.element?.label ?? "(no label)") | \(issue.detailedDescription)"
                    findings.append(line)
                    return true
                }
            } catch {
                findings.append("Audit could not complete: \(error.localizedDescription)")
            }
            let attachment = XCTAttachment(string: findings.isEmpty ? "No issues reported by XCTest accessibility audit (excluding Dynamic Type; separate validation required)." : findings.joined(separator: "\n"))
            attachment.name = "\(label)-accessibility"
            attachment.lifetime = .keepAlways
            add(attachment)
            for finding in findings { print("AUDIT \(label): \(finding)") }
        }
    }

    @MainActor private func offlineStart() throws {
        app.launch()
        // Test only the offline demo build. Never type or mutate live account data.
        if app.staticTexts["Claim your profile"].waitForExistence(timeout: 4) {
            try capture("onboarding")
            tap("Start my passport", scroll: true)
        }
        _ = wait("Your passport totals", timeout: 20)
    }

    @MainActor func testSignedOutAuth() throws {
        app.launch()
        _ = wait("Start stamping", timeout: 20)
        try capture("welcome")
        tap("Start stamping")
        _ = wait("Create account")
        _ = wait("Sign in with Google")
        try capture("sign-up")
        XCTAssertFalse(wait("Sign up").isEnabled)
        tap("Close auth screen")
        _ = wait("Start stamping")
        tap("Sign in")
        _ = wait("Welcome back")
        _ = wait("Sign in with Google")
        try capture("sign-in")
        tap("Email")
        XCTAssertTrue(app.keyboards.firstMatch.waitForExistence(timeout: 5))
        try capture("sign-in-keyboard", audit: false)
        tap("Close auth screen")
        _ = wait("Start stamping")
    }

    // Live public configuration only; never approve the web authentication
    // prompt, choose an account, or provide credentials.
    @MainActor func testNativeGoogleHandoffCancellation() throws {
        app.launch()
        _ = wait("Start stamping", timeout: 20)
        tap("Sign in")
        _ = wait("Welcome back")
        tap("Sign in with Google")
        let springboard = XCUIApplication(bundleIdentifier: "com.apple.springboard")
        let systemCancel = springboard.buttons["Cancel"].firstMatch
        let appCancel = app.buttons["Cancel"].firstMatch
        if systemCancel.waitForExistence(timeout: 8) {
            try capture("google-native-handoff", audit: false)
            systemCancel.tap()
        } else if appCancel.waitForExistence(timeout: 8) {
            try capture("google-native-handoff", audit: false)
            appCancel.tap()
        } else {
            try capture("google-handoff-not-present", audit: false)
            XCTFail("The native OAuth consent prompt did not appear")
            return
        }
        _ = wait("Google sign-in was cancelled.")
        XCTAssertTrue(element("Sign in with Google").isEnabled)
        try capture("google-native-cancelled", audit: false)
    }

    @MainActor func testOfflineCompactControlAlignment() throws {
        try offlineStart()
        tap("Coffee")
        let create = wait("passport-empty-create-trail")
        for _ in 0..<8 where !create.isHittable { app.swipeUp() }
        XCTAssertTrue(create.isHittable)
        XCTAssertGreaterThanOrEqual(create.frame.height, 44)
        try capture("passport-create-trail-alignment", audit: false)
        tap("passport-empty-create-trail")
        _ = wait("Create a trail")
        tap("Close trail composer")
        tap("Trails")
        let country = wait("country-filter-all")
        for _ in 0..<8 where !country.isHittable { app.swipeUp() }
        XCTAssertTrue(country.isHittable)
        XCTAssertGreaterThanOrEqual(country.frame.height, 44)
        try capture("trails-country-filter-alignment", audit: false)
        tap("country-filter-all")
    }

    @MainActor func testOfflineCoreScreens() throws {
        try offlineStart()
        try capture("passport")
        tap("Pizza")
        try capture("passport-filter-pizza")
        tap("All")
        tap("Trails")
        _ = wait("Your trails")
        try capture("trails")
        let berlin = app.buttons.matching(NSPredicate(format: "label CONTAINS[c] %@", "Berlin dark beers")).firstMatch
        XCTAssertTrue(berlin.waitForExistence(timeout: 8))
        berlin.tap()
        if element("Open full trail").exists { tap("Open full trail") }
        _ = wait("Stops")
        try capture("trail-detail")
        tap("Edit trail")
        try capture("trail-edit")
        tap("Cancel editing")
        if app.navigationBars.buttons.firstMatch.exists {
            app.navigationBars.buttons.firstMatch.tap()
        } else {
            let from = app.coordinate(withNormalizedOffset: CGVector(dx: 0.01, dy: 0.50))
            from.press(forDuration: 0.1, thenDragTo: app.coordinate(withNormalizedOffset: CGVector(dx: 0.8, dy: 0.50)))
        }
        _ = wait("Your trails")
        tap("Create trail")
        _ = wait("Create a trail")
        try capture("trail-composer")
        tap("Close trail composer")
        _ = wait("Your trails")
        tap("Discover")
        _ = wait("Search stamps and trails")
        try capture("discover")
        tap("Pizza")
        try capture("discover-pizza")
        tap("All")
        tap("Profile")
        _ = wait("Profile identity")
        try capture("profile")
        tap("Edit")
        _ = wait("Display name")
        try capture("profile-edit")
        tap("Cancel")
        tap("Passport")
        _ = wait("Your passport totals")
    }

    @MainActor func testOfflineComposerDrafts() throws {
        try offlineStart()
        tap("Create a new passport stamp")
        _ = wait("New stamp")
        try capture("checkin-beer")
        XCTAssertFalse(wait("Save stamp").isEnabled)
        tap("category-checkin-pizza")
        try capture("checkin-pizza")
        let name = app.textFields.matching(NSPredicate(format: "label == %@", "Pizza name")).firstMatch
        XCTAssertTrue(name.waitForExistence(timeout: 8))
        name.tap()
        name.typeText("QA draft")
        try capture("checkin-keyboard", audit: false)
        tap("Close check-in")
        _ = wait("Discard this stamp?")
        try capture("discard-stamp", audit: false)
        tap("Keep editing")
        XCTAssertEqual(name.value as? String, "QA draft")
        tap("Close check-in")
        tap("Discard")
        _ = wait("Your passport totals")
        tap("Trails")
        tap("Create trail")
        let title = app.textFields.matching(NSPredicate(format: "label == %@", "Trail title")).firstMatch
        XCTAssertTrue(title.waitForExistence(timeout: 8))
        title.tap()
        title.typeText(" QA")
        tap("Close trail composer")
        _ = wait("Discard this trail?")
        try capture("discard-trail", audit: false)
        tap("Keep editing")
        XCTAssertTrue((title.value as? String)?.contains("QA") == true)
        tap("Close trail composer")
        tap("Discard")
        _ = wait("Your trails")
    }

    @MainActor func testOfflinePostSaveRitual() throws {
        try offlineStart()
        tap("Create a new passport stamp")
        let name = app.textFields.matching(NSPredicate(format: "label == %@", "Beer name")).firstMatch
        XCTAssertTrue(name.waitForExistence(timeout: 8))
        name.tap(); name.typeText("QA Lager\n")
        let venue = app.textFields["Venue"].firstMatch
        XCTAssertTrue(venue.waitForExistence(timeout: 6))
        venue.typeText("\n")
        let city = app.textFields.matching(NSPredicate(format: "label == %@", "City")).firstMatch
        for _ in 0..<3 where !city.isHittable { app.scrollViews["checkin-scroll"].swipeUp() }
        XCTAssertTrue(city.isHittable)
        city.tap(); city.typeText("Berlin")
        let hint = app.buttons.matching(NSPredicate(format: "label BEGINSWITH[c] %@", "Berlin, Germany")).firstMatch
        XCTAssertTrue(hint.waitForExistence(timeout: 12), "Offline city mapping hint missing")
        hint.tap()
        tap("Save stamp")
        _ = wait("Cheers!", timeout: 15)
        try capture("beer-saved", audit: false)
        tap("Celebrate with a virtual pour", scroll: true)
        _ = wait("Pour manually")
        try capture("virtual-pour")
        tap("Pour manually")
        _ = wait("Cheers!", timeout: 10)
        try capture("virtual-pour-complete")
        tap("Back to check-in")
        tap("Back to Passport", scroll: true)
        _ = wait("Your passport totals")
        _ = wait("6 stamps", timeout: 10)
        tap("Create a new passport stamp")
        tap("category-checkin-pizza")
        let pizza = app.textFields.matching(NSPredicate(format: "label == %@", "Pizza name")).firstMatch
        XCTAssertTrue(pizza.waitForExistence(timeout: 8))
        pizza.tap(); pizza.typeText("QA Marinara\n")
        app.textFields["Venue"].firstMatch.typeText("\n")
        let pizzaCity = app.textFields.matching(NSPredicate(format: "label == %@", "City")).firstMatch
        for _ in 0..<3 where !pizzaCity.isHittable { app.scrollViews["checkin-scroll"].swipeUp() }
        pizzaCity.tap(); pizzaCity.typeText("Naples")
        let naples = app.buttons.matching(NSPredicate(format: "label BEGINSWITH[c] %@", "Naples, Italy")).firstMatch
        XCTAssertTrue(naples.waitForExistence(timeout: 12))
        naples.tap()
        tap("Save stamp")
        _ = wait("Buon appetito!", timeout: 15)
        XCTAssertFalse(element("Celebrate with a virtual pour").exists)
        try capture("pizza-saved", audit: false)
        tap("Back to Passport", scroll: true)
        _ = wait("7 stamps", timeout: 10)
    }

    @MainActor func testOfflineBrandPour() throws {
        try offlineStart()
        tap("Create a new passport stamp")
        let beer = app.textFields["Beer name"].firstMatch
        XCTAssertTrue(beer.waitForExistence(timeout:10))
        beer.tap()
        for character in "Guinness Draught" { beer.typeText(String(character)) }
        XCTAssertEqual(beer.value as? String,"Guinness Draught")
        beer.typeText("\n")
        app.textFields["Venue"].firstMatch.typeText("\n")
        let city = app.textFields["City"].firstMatch
        for _ in 0..<5 where !city.isHittable { app.scrollViews["checkin-scroll"].swipeUp() }
        XCTAssertTrue(city.isHittable)
        city.tap()
        for character in "Berlin" { city.typeText(String(character)) }
        XCTAssertEqual(city.value as? String,"Berlin")
        let hint=app.buttons.matching(NSPredicate(format:"label BEGINSWITH[c] %@","Berlin, Germany")).firstMatch
        XCTAssertTrue(hint.waitForExistence(timeout:12))
        hint.tap()
        tap("Save stamp")
        _ = wait("Stamp saved",timeout:15)
        tap("Celebrate with a virtual pour",scroll:true)
        _ = wait("Guinness Draught · Guinness-style pint",timeout:12)
        _ = wait("Pour manually",timeout:12)
        try capture("brand-glass-empty",audit:false)
        tap("Pour manually",scroll:true)
        _ = wait("Cheers!",timeout:15)
        XCTAssertTrue(element("Back to check-in").exists, "Completed pour must return to the saved stamp")
        try capture("brand-glass-filled",audit:false)
        tap("Back to check-in",scroll:true)
        _ = wait("Stamp saved",timeout:12)
    }

    @MainActor func testOfflineExpandedCategories() throws {
        try offlineStart()
        tap("Create a new passport stamp", scroll: true)
        _ = wait("New stamp")
        tap("category-checkin-more")
        _ = wait("category-checkin-wine")
        _ = wait("category-checkin-cocktail")
        _ = wait("category-checkin-whiskey")
        _ = wait("category-checkin-burger")
        _ = wait("category-checkin-hot_dog")
        _ = wait("category-checkin-taco")
        _ = wait("category-checkin-ice_cream")
        _ = wait("category-checkin-bakery")
        try capture("expanded-categories", audit: false)
        tap("category-checkin-wine")
        _ = wait("Wine name")
        tap("category-checkin-coffee", scroll: true)
        tap("category-checkin-more", scroll: true)
        let coffee = app.textFields["Coffee name"].firstMatch
        XCTAssertTrue(coffee.waitForExistence(timeout: 8))
        coffee.tap(); coffee.typeText("QA Flat white\n")
        app.textFields["Venue"].firstMatch.typeText("\n")
        let city = app.textFields["City"].firstMatch
        for _ in 0..<5 where !city.isHittable { app.scrollViews["checkin-scroll"].swipeUp() }
        XCTAssertTrue(city.isHittable)
        city.tap(); city.typeText("Berlin")
        let hint = app.buttons.matching(NSPredicate(format:"label BEGINSWITH[c] %@", "Berlin, Germany")).firstMatch
        if !hint.waitForExistence(timeout:12) {
            try capture("missing-city-hint", audit: false)
            XCTFail("City hint missing; city field value: \(String(describing: city.value))")
            return
        }
        hint.tap()
        tap("Save stamp")
        _ = wait("Another great cup!", timeout:15)
        XCTAssertFalse(element("Celebrate with a virtual pour").exists)
        try capture("coffee-saved", audit: false)
    }

    // Run separately after simctl sets an accessibility content size. The
    // caller restores the original simulator setting after the test.
    @MainActor func testLargeTextCheckin() throws {
        try offlineStart()
        tap("Create a new passport stamp", scroll: true)
        _ = wait("New stamp")
        try capture("large-text-stamp", audit: false)
        tap("category-checkin-pizza", scroll: true)
        let name = app.textFields["Pizza name"].firstMatch
        XCTAssertTrue(name.waitForExistence(timeout: 8))
        for _ in 0..<8 where !name.isHittable { app.swipeUp() }
        XCTAssertTrue(name.isHittable, "Name must be reachable at accessibility text size")
        try capture("large-text-pizza-field", audit: false)
        let save = wait("Save stamp")
        for _ in 0..<12 where !save.isHittable { app.swipeUp() }
        try capture("large-text-save", audit: false)
        // Disabled when required fields are empty; actual visual scroll position
        // is captured above, then close the disposable empty draft at the top.
        XCTAssertFalse(save.isEnabled)
        for _ in 0..<12 where !element("Close check-in").isHittable { app.swipeDown() }
        tap("Close check-in")
        if element("Discard this stamp?").waitForExistence(timeout: 2) { tap("Discard") }
        _ = wait("Your passport totals")
    }

    @MainActor func testPassportToolbarActionPlacement() throws {
        try offlineStart()
        let action = wait("Create a new passport stamp")
        XCTAssertTrue(action.isHittable)
        XCTAssertLessThanOrEqual(action.frame.width, 64, "Passport must also use the compact native add action")
        XCTAssertGreaterThan(action.frame.midX, app.frame.minX + app.frame.width * 0.75)
        try capture("passport-native-toolbar", audit: false)
        action.tap()
        _ = wait("New stamp")
        tap("Close check-in")
        _ = wait("Your passport totals")
    }

    @MainActor func testTrailHeaderActionPlacement() throws {
        try offlineStart()
        tap("Trails")
        _ = wait("Your trails")
        let action = wait("Create trail")
        XCTAssertTrue(action.isHittable)
        // UIKit owns the touch region; AX reports the visible glyph container,
        // which may be smaller than its native hit area. Require real interaction.
        XCTAssertLessThanOrEqual(action.frame.width, 64, "Toolbar add action must not stretch to a full-width CTA")
        XCTAssertGreaterThan(action.frame.midX, app.frame.minX + app.frame.width * 0.75, "Create action belongs at the screen trailing edge, not the pane divider")
        try capture("trails-header-action", audit: false)
        action.tap()
        _ = wait("Create a trail")
        tap("Close trail composer")
        _ = wait("Your trails")
    }

    @MainActor func testCompactNativeTabTitlesAndCreateActions() throws {
        try offlineStart()
        let routes = [("Passport", "Your passport totals"),
                      ("Trails", "Your trails"),
                      ("Discover", "Search stamps and trails"),
                      ("Profile", "Profile identity")]
        for (index, (title, anchor)) in routes.enumerated() {
            if index > 0 { tap(title) }
            _ = wait(anchor)
            XCTAssertTrue(app.navigationBars[title].waitForExistence(timeout: 8), "Expected system navigation title: \(title)")
            try capture("title-\(title.lowercased())-top", audit: false)
            if index < 2 {
                let label = index == 0 ? "Create a new passport stamp" : "Create trail"
                let action = wait(label)
                XCTAssertTrue(action.isHittable)
                XCTAssertGreaterThan(action.frame.midY, app.frame.height * 0.65, "Primary action should be thumb-reachable")
                XCTAssertGreaterThan(action.frame.midX, app.frame.width * 0.75, "Primary action should be trailing")
                XCTAssertLessThanOrEqual(action.frame.width, 64, "Creation button should remain distinct from tab navigation")
                action.tap()
                _ = wait(index == 0 ? "New stamp" : "Create a trail")
                tap(index == 0 ? "Close check-in" : "Close trail composer")
                _ = wait(anchor)
            }
            let from = app.coordinate(withNormalizedOffset: CGVector(dx: 0.16, dy: index == 1 ? 0.46 : 0.72))
            let to = app.coordinate(withNormalizedOffset: CGVector(dx: 0.16, dy: index == 1 ? 0.12 : 0.29))
            from.press(forDuration: 0.05, thenDragTo: to)
            try capture("title-\(title.lowercased())-scrolled", audit: false)
            XCTAssertTrue(app.navigationBars[title].exists)
            if index < 2 {
                let action = element(index == 0 ? "Create a new passport stamp" : "Create trail")
                XCTAssertTrue(action.isHittable, "Creation action must remain reachable while scrolling")
                XCTAssertGreaterThan(action.frame.midY, app.frame.height * 0.65)
            }
            to.press(forDuration: 0.05, thenDragTo: from)
        }
    }

    @MainActor func testCompactTrailsTitleScroll() throws {
        try offlineStart()
        tap("Trails")
        _ = wait("Your trails")
        XCTAssertTrue(app.navigationBars["Trails"].exists)
        try capture("trails-compact-top", audit: false)
        let from = app.coordinate(withNormalizedOffset: CGVector(dx: 0.16, dy: 0.46))
        let to = app.coordinate(withNormalizedOffset: CGVector(dx: 0.16, dy: 0.12))
        from.press(forDuration: 0.05, thenDragTo: to)
        try capture("trails-compact-scrolled", audit: false)
        XCTAssertTrue(app.navigationBars["Trails"].exists)
        let action = wait("Create trail")
        XCTAssertTrue(action.isHittable)
        XCTAssertGreaterThan(action.frame.midY, app.frame.height * 0.65)
        action.tap()
        _ = wait("Create a trail")
        tap("Close trail composer")
    }

    @MainActor func testDuoAdaptiveCheckinComposer() throws {
        try offlineStart()
        tap("Create a new passport stamp")
        _ = wait("What are you exploring today?")
        XCTAssertTrue(app.navigationBars["New stamp"].waitForExistence(timeout: 8), "Duo check-in must use the system task navigation bar")
        let close = wait("Close check-in")
        let save = wait("Save stamp")
        XCTAssertTrue(close.isHittable)
        XCTAssertFalse(save.isEnabled, "A blank stamp cannot be saved")
        try capture("duo-adaptive-stamp", audit: false)
        // Capture the actual active Duo display independently because the
        // XCTest screenshot may sample the inactive display.
        print("DUO_COMPOSER_READY")
        Thread.sleep(forTimeInterval: 5)
        tap("Pizza")
        let pizza = app.textFields["Pizza name"].firstMatch
        XCTAssertTrue(pizza.waitForExistence(timeout: 8))
        try capture("duo-adaptive-pizza", audit: false)
        pizza.tap()
        // Drive actual individual key events on Duo's compact keyboard;
        // the simulator sometimes drops keystrokes in a bulk XCTest event.
        for character in "QA draft" { pizza.typeText(String(character)) }
        XCTAssertEqual(pizza.value as? String, "QA draft")
        pizza.typeText("\n")
        app.textFields["Venue"].firstMatch.typeText("\n")
        let city = app.textFields["City"].firstMatch
        for _ in 0..<4 where !city.isHittable { app.scrollViews["checkin-scroll"].swipeUp() }
        XCTAssertTrue(city.isHittable)
        city.tap()
        for character in "Naples" { city.typeText(String(character)) }
        XCTAssertEqual(city.value as? String, "Naples")
        let hint = app.buttons.matching(NSPredicate(format:"label BEGINSWITH[c] %@", "Naples, Italy")).firstMatch
        XCTAssertTrue(hint.waitForExistence(timeout: 12))
        hint.tap()
        XCTAssertTrue(wait("Save stamp").isEnabled, "Native Save must enable once required fields are present")
        try capture("duo-adaptive-save-enabled", audit: false)
        tap("Close check-in")
        _ = wait("Discard this stamp?")
        tap("Keep editing")
        XCTAssertEqual(pizza.value as? String, "QA draft")
        tap("Close check-in")
        tap("Discard")
        _ = wait("Your passport totals")
    }

    @MainActor func testExpandedTrailPanel() throws {
        try offlineStart()
        tap("Trails")
        _ = wait("Your trails")
        let berlin = app.buttons.matching(NSPredicate(format: "label CONTAINS[c] %@", "Berlin dark beers")).firstMatch
        let naples = app.buttons.matching(NSPredicate(format: "label CONTAINS[c] %@", "A slice of Naples")).firstMatch
        XCTAssertTrue(berlin.waitForExistence(timeout: 8))
        berlin.tap()
        _ = wait("Stops")
        _ = wait("Midnight Grain Stout")
        XCTAssertTrue(element("Your trails").exists && berlin.exists, "Master list must remain present while reading detail")
        XCTAssertFalse(element("Open full trail").exists, "Expanded layout must provide real detail")
        try capture("expanded-berlin", audit: false)
        tap("Edit trail")
        _ = wait("Trail title")
        try capture("expanded-edit", audit: false)
        let title = app.textFields["Trail title"].firstMatch
        title.tap(); title.typeText(" QA")
        XCTAssertTrue((title.value as? String)?.contains("QA") == true, "The draft must actually have changed before testing selection")
        try capture("expanded-draft", audit: false)
        naples.tap()
        _ = wait("Discard trail edits?")
        tap("Keep editing")
        XCTAssertTrue((title.value as? String)?.contains("QA") == true)
        naples.tap()
        tap("Discard")
        _ = wait("Stops")
        try capture("expanded-naples")
        XCTAssertTrue(element("Your trails").exists && naples.exists)
    }
}
