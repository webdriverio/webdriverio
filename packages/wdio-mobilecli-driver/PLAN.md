# mobilecli as an extra automation protocol in WebdriverIO: investigation and plan

## Context

Goal: let users drive mobile devices through mobilecli (Mobile Next) with the normal WDIO API (`$`, `$$`, `click`, `getText`, `getPageSource`, the `wdio` testrunner), next to Appium. It must be pluggable and live in its own package folder, on a branch.

This file is the working plan and the investigation behind it. It is not published with the package. Update it when a slice lands or a decision changes.

Sources read: mobilecli at HEAD `1103a33` (CHANGELOG 1.0.23), WebdriverIO `main` at `4ef7adc33` (v10.2.0). mobilewright (0.0.69) was only used as a reference for how a client talks to mobilecli. Where mobilecli docs and code disagree, the code is used.

Decisions:
- Shape: a driver package `@wdio/mobilecli-driver` in `packages/wdio-mobilecli-driver`, loaded through `automationProtocol`.
- Selectors v1: portable set (`~accessibility id`, `id=`, class name, XPath), plus a css selector that is only a class (`android.webkit.WebView`, PR 9), because WebdriverIO sends such a class as css. Appium-engine selectors throw "not supported".
- Binary: the user installs mobilecli. The driver owns finding it (`findMobilecli` in `src/binary.ts`: the `command` option, the `mobilecli` package of the project, `mobilecli` on the PATH) and the install hint. No dependency on mobilecli in WDIO. Decided on 2026-12-06: the check lives in the driver, not in the service.
- Server: `@wdio/mobilecli-service` (`packages/wdio-mobilecli-service`, PR 8) starts and stops `mobilecli server start` for a test run, like `@wdio/appium-service` does for Appium. It checks that `@wdio/mobilecli-driver` is installed and that `automationProtocol` is set to it (it asks in a terminal and sets it for the run, and fails in CI), takes the binary from `findMobilecli` of the driver, gives the run its own daemon folder (`MOBILECLI_HOME`), boots the emulators and simulators of `mobilecli:udid`, installs the iOS agent, and undoes all of it at the end, also after Ctrl+C. No minimum mobilecli version yet.
- Start small. First slice: connect to an already running device, find an element, click/tap, set a value, get text, get the source (the original mobilecli dump, no XML yet), assert on text, disconnect. Plus a README, and how to develop and test it.

Section 0 is what gets built now. Sections 1 to 6 are the investigation and stay as the reference. Section 7 is the test plan: which end-to-end tests prove the driver, and where they come from.

## 0. First slice: what gets built now

### Scope
| Need | WDIO API | How |
|---|---|---|
| Connect to a running device | `remote({ automationProtocol, capabilities })` | Connect to an already running `mobilecli server` (default `http://localhost:12000`), `device.resolve` + `device.info`. Synthetic session id. `platformName` is filled from the resolved device |
| Install and start an app | capability `mobilecli:app` | Added to the slice on request. Session start: `device.apps.install`, then `device.apps.launch` with the `app.packageName` of the install result |
| Find | `$`, `$$` | `device.dump.ui`, matched in the driver |
| Click / tap | `click()`, `tap()` on an element | mobilecli has no click: both are one driver command, `device.io.tap` in the middle of the element |
| Set a value | `setValue`, `addValue`, `clearValue` | tap + `device.io.fill ''` (clear), tap + `device.io.text` (type) |
| Get text and value | `getText()`, `getValue()` | read from the node in `device.dump.ui` |
| Get source | `getPageSource()` | the `device.dump.ui` JSON result as a string, untranslated |
| Assert on text | `expect(el).toHaveText()` | works through `getText`, no driver work |
| Disconnect | `deleteSession()` | drop the session and element registry. The device, the app and the server keep running |

Selectors in this slice: `~accessibility id`, `id=`, class name. XPath waits for the XML page source (next slice), since it needs XML to run on. Any other strategy throws an `invalid selector` error that lists what is supported.

Out of this slice on purpose: starting the mobilecli server (that is `@wdio/mobilecli-service`, PR 8; if the server is not reachable, the error says to add the service or run `mobilecli server start`), app launch and stop during a test, uninstall, gestures, screenshots, `reloadSession`, multi-remote attach, webviews.

### Protocol commands the driver implements
Read from the WDIO command sources (`packages/webdriverio/src/commands/element/*.ts`, `utils/index.ts:1211-1290`, `session/context.ts:590-637`):
The slice was cut back to the basics on request (2026-11-17): only what the list above needs, and only what mobilecli has a call for. The order of thinking is Mobilewright first (it also runs on mobilecli, source in `mobilewright-core/src/locator.ts` and `driver-mobilecli/src/driver.ts`), then the WebdriverIO API: a WDIO command does what its Mobilewright counterpart does, with the same calls. How WDIO itself sends a command (for example `tap()` as an Appium script) is not followed. The commands are split the way WebdriverIO splits its own, one file per command:
- Browser commands (`src/commands/browser`), about the device and its screen: `findElement`, `findElements`, `getPageSource`, `hideKeyboard`, `isKeyboardShown`, `deleteSession`, `performActions`, `releaseActions`
- Element commands (`src/commands/element`), with an element id as first parameter: `elementClick`, `elementClear`, `elementSendKeys`, `getElementText`, `getElementProperty` (only `value`, for `getValue()`), `isElementDisplayed`, `isElementEnabled` (both for the wait commands), and `setElementValue`, which is not a WebDriver command and not a command of the session
- WDIO API commands that the driver replaces on elements (`getApiCommands` in `src/commands/index.ts`, set with `overwriteCommand`): only `tap` and `setValue`. `tap()` is `click()` (it goes through `click()` and not `elementClick`, because WDIO waits for a missing element in `click()` and skips that wait in `tap()`), and `setValue()` is one `setElementValue` (tap + `device.io.fill` with the text, as `locator.fill()`) in place of `elementClear` + `elementSendKeys`. `setElementValue` is internal on request (2026-11-17): it is not on the prototype of the session, so a test can not call it. The replaced `setValue()` calls it through `wrapCommand`, so it is logged and emitted to reporters as `setElementValue` like a command. There is no `executeScript`
- Settings (`src/settings.ts`, defaults in `DEFAULT_SETTINGS` of `src/constants.ts`, types in `MobilecliOptions` of `@wdio/types`): every tunable value of the driver is a setting of the capability `mobilecli:options`, no value lives as a constant in another file. Rule for later: a new timeout, interval or limit goes in `DEFAULT_SETTINGS` and `MobilecliOptions`, Timeouts map to Mobilewright (`docs/src/test/timeouts.md`): action timeout is `actionTimeout` (else `waitforTimeout`), changed in a test with `browser.setTimeout({ implicit })` (`setTimeouts`: `pageLoad` and `script` do nothing and are not an error, as WDIO sets the script timeout itself when an iOS session starts), install timeout is `installTimeout`, app launch timeout is `appLaunchTimeout`, test and expect timeout are those of WDIO
- App start (`launchApp` in `src/apps.ts`) is `device.launchApp()` of Mobilewright with the steps of its mobilecli driver: on iOS one `device.apps.foreground` before `device.apps.launch` (it starts the agent of mobilecli, which otherwise sends the fresh app to the background), then `device.apps.foreground` every 100 ms until it is the app, for `appLaunchTimeout` (20000, as in Mobilewright). The error `could not determine foreground app` gives a warning and the session goes on, as in Mobilewright: a known problem of mobilecli on some Android devices
- No timeout per command (`$(selector).click({ timeout })`, as `locator.tap({ timeout })` of Mobilewright). Built and taken out again on 2026-11-17, for three measured reasons: (1) the element types of `webdriverio` do not have the option, and a type augmentation from this package does not reach `$(selector).click()`, so TypeScript rejects it. (2) To pass the option on, the driver has to replace `click`, `getText` and the others with `overwriteCommand`, and a replaced command does not get the wait of WDIO for an element that is not on the screen yet: the login test read the screen 4 more times (iOS 1.08x, Android 1.16x against Mobilewright, where it is 1.01x and 0.97x), and a command on a late element was sent with the element id `undefined`. (3) WDIO waits for a missing element for `waitforTimeout` before the driver sees the command, so the option would only count from when the element exists. It needs a change in `webdriverio`, see section 4
- Rule for a WDIO API command that the driver replaces: it runs without the wait of WDIO for a missing element, so `this.elementId` can be `undefined`. Go through a command of WDIO that waits (`tap()` calls `click()`), or wait first (`setValue()` calls `waitForExist()` if there is no element id). Found with `setValue()` on an element that came 1.5 s later: it failed with `The element with the id "undefined" is not known in this session`
- Web views: `getWindowHandle` returns `NATIVE_APP`, the only context for now. Web views are a later slice, with `page.ts` of Mobilewright as the reference
- Auto-waiting as in Mobilewright (`src/screen.ts`): an action waits until the element is visible, enabled and has stable bounds, a read until it is visible. Timeout and interval come from the settings above (5000 and 100 if nothing is set, the defaults of Mobilewright). A timeout throws `MobilecliTimeoutError`, on purpose not a WebDriver error name: for `stale element reference` and `element not interactable` WDIO waits a second time
- Speed: a look at the screen is the slow part (100 to 250 ms). The driver remembers what it saw of an element (`Observation` in `src/elements.ts`): the find of WDIO right before a command counts as one of the two looks for stable bounds, and what was seen under 100 ms ago is not looked up again. Every action forgets it. Measured with the `compare` script of the demo project, 5 runs, login test, median: iOS simulator 9518 ms against 9691 ms for Mobilewright (0.98x), Android emulator 8324 ms against 8048 ms (1.03x), all 20 runs passed. The run before it had 1.01x and 0.97x: the difference between two runs is larger than between the two tools. Before the waits and the shared looks: 1.11x and 1.20x
- Taken out again, to come back when they are asked for: chained finds, a tap on coordinates, `getElementTagName`, `isElementSelected`, `installApp`
- Gestures (`src/gestures.ts`, added on 2026-12-21): `performActions` is one `device.io.gesture`. With it `dragAndDrop()`, `longPress()`, `click({ x, y })`, `click({ duration })` and `browser.action()` of WDIO work without code of their own. It stays for `browser.action()`, also where a gesture command gets a mobilecli command of its own. Checked against the W3C spec on 2026-12-23: a move to an element goes to its in-view center point, and the time after the last lift is waited, as with WebDriver. The time before the first touch is skipped (decided on 2026-12-23: nothing touches the screen then, so it is only slower). On purpose not as with WebDriver: a move to an element and `getElementRect` wait until the element is visible (and for a move enabled and not moving), and never read an element that can not be seen (decided on 2026-12-23). Not the same yet, because `device.io.gesture` can not do it: actions of the type `key` (use `browser.keys()`) and `wheel`, a finger that stays on the screen after `performActions` (and with it `releaseActions` and `perform(true)`), and a button other than 0
- `browser.keys()` (`src/commands/mobile/keys.ts`, added on 2026-12-23): text with `device.io.text`, other keys and combos with `device.io.keys`, in the order of the value and with as few calls as possible. Taken from WDIO: the key names of `checkUnicode()`, all keys down before they go up (a modifier holds for every key after it), `Key.Ctrl` is Command on a Mac. Taken from Appium on Android: `NULL` lets all modifiers go. Appium on iOS only types (modifiers, arrows and F-keys are left out); the driver presses them on both platforms. Not supported: Cancel, Help, Pause, Insert, Zenkaku/Hankaku, `Clear` on Android, a modifier with a sign on Android (mobilecli only takes a to z and 0 to 9 there). Checked on both devices: text, Backspace, Shift, arrows, select all, Enter. Open: on iOS `forwarddelete` does nothing, because the agent of mobilecli sends it with `typeText` (`IOKeys.swift`), and a pressed key takes about 0.3 s on both platforms (16 Backspaces in one call: 5 to 6 s)
- Gesture commands of WDIO on a mobilecli command of their own (from 2026-12-22), one at a time, each only after a measurement shows it is at least as stable and not slower than `performActions`:
  - `browser.swipe()` (`src/commands/mobile/swipe.ts`), and with it `scrollIntoView()`: one `device.io.swipe`. Differences with WDIO: without `duration` mobilecli picks the speed (0.1 s on iOS, 1 s on Android, against 1500 ms), and in place of the pause of 500 ms it waits until the screen holds still (`waitForStillScreen` in `src/screen.ts`: on iOS until the layout is the same for 300 ms, on Android one `device.dump.ui`, which waits for a quiet UI itself). Without a `scrollableElement` it swipes over the screen on iOS and in the first `android.widget.ScrollView` on Android, which WDIO finds with a predicate string or XPath. `from` and `to` win when both are given, also over a `scrollableElement`, as in WDIO (whose warning says they are ignored)
  - Measured on the carousel of the demo app, the same coordinates: `device.io.gesture` with 1500 ms, `device.io.swipe` with the default and with 1500 ms. iOS: all 60 swipes right. Android: 6 of 40, 4 of 40 and 7 of 40 swipes go back to the card they came from, so no method is more stable: that is the app. Per swipe with the wait: iOS 2.3 s before, 1.1 s now; Android 2.1 s before, 1.1 s now
  - Android, measured on 2026-12-23 with a screenshot right after `device.io.swipe` returned and one 1.5 s later: in 20 of 20 swipes the carousel was still moving, so a screenshot or a tap at a place right after `swipe()` hit a moving screen (the tests passed only because their next look waits for a quiet UI). With one `device.dump.ui` after the swipe: 0 of 20. The look takes about 1.3 s, but the find of the next command uses it
  - Two equal looks are not enough for a still screen: after the finger lifts the carousel holds still for about 100 ms and then moves to its card. With two looks 6 of 40 swipes were read too early, with a window of 300 ms none of 70
  - `pnpm run compare --spec swipe`, 3 runs, all passed, median against Mobilewright: iOS carousel 11.8 s against 12.9 s (was 25.1 s), logo 3.4 s against 2.0 s (was 4.8 s, the rest is the pause of 1000 ms at the end of `scrollIntoView()` of WDIO); Android carousel 31.7 s against 35.7 s (was 40.7 s), logo 4.6 s against 5.5 s (was 5.7 s)
  - `$(selector).scrollIntoView()` (`src/commands/mobile/scrollIntoView.ts`, 2026-12-23): the loop of WDIO in a native app (`isDisplayed()`, else `browser.swipe()`, `maxScrolls` times at most, no look after the last swipe), with its defaults, options and error, but without its pause of 1000 ms at the end: `swipe()` already waited until the screen holds still. WDIO also skips its wait for a missing element for this command in a native app. Measured with a screenshot right when it returned and one 1.5 s later (the scroll bar, which fades out, left out): iOS 0 of 10, Android 0 of 9 still moving. `pnpm run compare --spec swipe`, 3 runs, logo test against Mobilewright: iOS 2.3 s against 1.9 s (was 3.4 s), Android 4.2 s against 5.9 s (was 4.6 s, on a slower emulator run)
  - On Android `scrollIntoView()` swipes in one `device.io.scrollUntil` after the first look of WDIO (decided on 2026-12-24). mobilecli (mobile-next/mobilecli#689, not in a release yet) looks and swipes on the device: the same swipe line and default area, the same matching as `MATCHERS` and the elements that `device.dump.ui` lists, `maxScrolls` swipes and no look after the last. The selector is that of the element id, or else the one the first look searched for (`ElementRegistry.rememberSearch`): WDIO gives no id to an element that is not on the screen; the index is that of `$$()[index]`. A call takes at most 100 swipes and 5 minutes (the limits of mobilecli); the swipes that are left go in the next call, as WDIO has no limit. With a mobilecli without it (-32601) or a device that can not do it, the driver loops as before. Measured with the prototype (5 runs, emulator, against the calls of the loop): demo app logo 2.60 s to 2.02 s, Settings 1 swipe 3.10 s to 2.49 s, 2 swipes 7.90 s to 6.25 s; never still moving when it returned. The options `hold` (no fling) and `stopAtEnd` of mobilecli are not used: they differ from WDIO
  - On iOS `scrollIntoView()` also swipes in one `device.io.scrollUntil` after the first look of WDIO (decided on 2026-12-25). mobilecli (mobile-next/mobilecli#715, on top of #689, not in a release yet) runs the loop in the iOS agent: a look once the animations of the app ended (the wait of a dump), the same swipe line and matching, the elements that `device.dump.ui` lists, and the swipe toward an element in the tree, as `getDirectionToReveal`. Without a `scrollableElement` it swipes over the whole screen, as before. Simulators and iPhones share the call; an older agent says "scroll until is not supported", so the driver loops. Measured with the prototype (5 runs, iPhone 18 Pro simulator, iOS 27.2, against the calls of the loop): demo app logo 1.60 s to 1.13 s, Settings 1 swipe 1.65 s to 1.11 s, 2 swipes 2.57 s to 2.15 s, an item that is not there (10 swipes) 15.36 s to 9.32 s; one swipe 0.93 s against 1.5 s (swipe 0.33 s, wait 0.57 s, look 0.07 s); never still moving when it returned (0 of 25). The wait of 0.57 s is the list that moves on after the finger lifts (it slows down, and a short list springs back at its end: 0.5 to 1.8 s); a slow swipe, a held finger (`hold`) and the drag of `XCUICoordinate` (as WebDriverAgent) do not stop it, and a wait for two equal looks was not faster (1.17 s against 1.15 s) and once returned while the list moved. When mobilecli turns the call away, that call forgot the screen, and with it where the element is: then the loop looks again before its first swipe (once a session). `swipe.spec.ts` on the simulator with #715: the logo after 1 swipe in 1.09 s, the missing element 3 swipes in 1.18 s
  - On iOS `scrollIntoView()` swipes toward the element (decided on 2026-12-23, on purpose not as WDIO, which always swipes in `direction`): the UI tree of iOS also has the elements that are scrolled away, so with what `isDisplayed()` just saw the driver swipes up to an element below the screen, down to one above, left or right to one beside it (`getDirectionToReveal`, up and down first, as `swipeDirectionToReveal` of Mobilewright, which only does up and down). `direction` is for an element that is not in the tree. A swipe that went past the element swipes back. No extra look at the screen. Android swipes in `direction`. Checked on the iOS simulator: with `direction: 'down'` the logo below the carousel was found in 5 of 5 runs, 1.6 s each. With `device.io.scrollUntil` the agent swipes the same way on the device, and the driver does it only in its loop. Today mobilecli leaves iOS elements at x < 0 or y < 0 out of `device.dump.ui` (`isVisible` in `internal/devices/devicekit/source.go`), so only up and left happen; down and right are for when mobilecli keeps them
  - `$(selector).pinch()` and `$(selector).zoom()` (`src/commands/mobile/pinch.ts`, 2026-12-26): one `device.io.pinch` in the middle of the part of the element that is on the screen, `in` for `pinch()` and `out` for `zoom()`, in place of the Appium script of WDIO (`mobile: pinch` on iOS, `mobile: pinchCloseGesture` and `pinchOpenGesture` on Android). Taken from WDIO: the options `scale` (0 to 1, default 0.5) and `duration` (500 to 10000 ms, default 1500), their errors, and the default for a value that is not a number. Decided on 2026-12-26: `scale` is the size of the pinch as a part of the element, as `percent` of UiAutomator2, also on iOS, where WDIO sends it to XCUITest as a zoom factor (and multiplies it by 10 for `zoom()`): each finger travels `scale` × (half the width − 30), the 30 being `pinchStartGap` of mobilecli, and at least 1, as mobilecli picks a distance itself for 0. `duration` is how long the fingers move, also on iOS, where WDIO sends it as a velocity. mobilecli holds both fingers still for 50 ms first. The element waits until it is visible, enabled and not moving, as for every finger that goes to an element. Checked on 2026-12-26 in Maps: iOS (the map viewport) the places that were on the map before and after were 3.2 times further from the middle after `zoom({ scale: 1 })` and 0.2 times after `pinch({ scale: 1 })`, 1.4 s a call for 1000 ms; Android (Google Maps, `id=map_frame`, the whole screen) screenshots show a zoom in and out with the defaults and with `scale: 1`, which puts the fingers on the edges of the screen without the back gesture. Mobilewright has no pinch: `screen.gesture()` refuses two fingers in 1.3.0 and on its main branch, although its docs show a pinch made that way
  - `browser.execute()` with the pinch scripts of Appium (`src/commands/browser/executeScript.ts`, 2026-12-26): `executeScript` runs a `mobile:` script of `MOBILE_SCRIPTS` for the platform, the others and JavaScript fail with the supported scripts. `mobile: pinch` (iOS): `scale` is the zoom factor of XCUITest, the distance between the fingers at the end against the start, so each finger travels 30 × (`scale` − 1) out or 30 × (1 / `scale` − 1) in, at most to the edge of the element; it moves |`scale` − 1| / |`velocity`| s; without an element on the whole screen, as XCUITest pinches on the app. `mobile: pinchOpenGesture` and `pinchCloseGesture` (Android): `percent` as `scale` of `zoom()`, `speed` in px/s, the element over `left`/`top`/`width`/`height`. Without `speed` 1000 × the density of the screen px/s, as UiAutomator2, with the `density` of `device.info` at the start of the session (mobilecli branch `feat/android-screen-density`, `wm density` / 160); a mobilecli without it counts as density 1. Checked on 2026-12-26 in Maps: iOS `scale: 3` moved the places 2.77 times away from the middle and `scale: 0.33` 0.35 times; Android screenshots show the zoom in and out
  - `$(selector).tap()` with options, `browser.tap({ x, y })`, `$(selector).doubleClick()` and the tap scripts of Appium (`src/commands/mobile/tap.ts`, 2026-12-26). `tap()` of an element is the one of WDIO, ported (measured on 2026-12-26: on Android it scrolled to the logo of the demo app in one `device.io.scrollUntil` and tapped it in 2.2 s, on iOS with the swipe loop in 2.2 s): its option checks and errors, and a `scrollIntoView()` with `direction`, `maxScrolls` and `scrollableElement` first for an element without an id (WDIO does not wait for it), with the scroll errors of WDIO's `tap()`; then `click()`. Not as WDIO on purpose: on iOS `tap()` also scrolls to an element that is in the UI tree but scrolled away (decided on 2026-12-26; WDIO found it, so it taps outside the screen), and the tap is in the middle of the element on iOS too, where WDIO sends `mobile: tap` with `x: 0, y: 0`, the top left corner for XCUITest. `browser.tap({ x, y })` stays the one of WDIO: its scripts (`mobile: tap` on iOS, `mobile: clickGesture` on Android) are `device.io.tap`. `doubleClick()` is one `device.io.doubletap` (mobilecli 1.0.24) in the middle of the element: WDIO's two mouse taps as actions became two fingers that iOS took as a two-finger tap (Apple Maps zoomed out, 0.55×; with `device.io.doubletap` it zoomed in, 2.0× in 2 of 2 runs; on Android both zoomed in). `mobile: doubleTap` (iOS) and `mobile: doubleClickGesture` (Android) are `device.io.doubletap`. The tap scripts tap `x` and `y` from the top left corner of an element, the middle of an element without them, `x` and `y` on the screen without an element, and on iOS the middle of the screen without either.
  - The long press, drag and swipe scripts of Appium (`src/commands/mobile/tap.ts`, `drag.ts`, `swipe.ts`, 2026-12-26). `mobile: touchAndHold` (iOS, `duration` in seconds, needed) and `mobile: longClickGesture` (Android, `duration` in ms, 500 without it as the Appium docs say) are one `device.io.longpress` at the place of the tap scripts. `mobile: dragFromToWithVelocity` (iOS) is one `device.io.gesture`: press `pressDuration`, move at `velocity`, hold `holdDuration`, lift; XCUITest's checks of the params. `mobile: swipeGesture` (Android) is one `device.io.swipe` on the line of UiAutomator2's `swipeRect`: from the edge of the element 10% inside it (`DEFAULT_GESTURE_MARGIN_PERCENT` of `UiObject2`), or of the area without a margin, over `percent` of it, at `speed` or 5000 dp a second. Measured on 2026-12-26: iOS drag of the demo app dropped the piece (2.5 s); iOS touchAndHold on Apple Maps dropped a pin (Marked Location); Android swipeGesture moved the carousel one card in 3 of 3 swipes (about 0.3 s each); Android longClickGesture on Google Maps dropped a pin.
  - The pinch on the diagonal (decided on 2026-12-26, replaces the `device.io.pinch` of the two entries above): `pinch()`, `zoom()`, `mobile: pinch`, `mobile: pinchOpenGesture` and `mobile: pinchCloseGesture` are one two-finger `device.io.gesture` as `pinchOpen`/`pinchClose` of UiAutomator (`calcPinchCoordinates` of androidx `Gestures`), on iOS too: the fingers move between the bottom left and top right corners of the element and `percent` (or `scale`) of the way to its middle, the element without the margin of 10% of `getVisibleBoundsForGestures` (an area of the Android scripts without it), and a pinch that brings them together holds them still 250 ms before they lift. `mobile: pinch` keeps the zoom factor of XCUITest, on the same diagonal, 30 points from the middle; without an element on the screen without the margins. The earlier note to the user that UiAutomator2 pinches horizontally was wrong. Checked on 2026-12-26: Apple Maps `zoom()` 1.93×, `pinch()` 0.51×, `mobile: pinch` `scale: 2` 1.75× and `0.5` 0.54×; Google Maps (scale bar) `zoom()` 100 → 50 mi, `pinch()` back, `pinchOpenGesture` in and `pinchCloseGesture` out. On the first Android run the bottom left finger (y 2182) landed on the sheet over the map, which UiAutomator2 would do too with these bounds.
  - A double tap of `browser.action('pointer')` (`src/gestures.ts`, 2026-12-26): a pointer that touches the screen again is a second finger for mobilecli, and iOS took two fingers that follow each other within about 50 ms as a two-finger tap: `doubleClick()` of WDIO (down, up, pause 10, down, up) zoomed Apple Maps out. The next touch of a pointer now starts at least `MIN_TOUCH_GAP` (100 ms) after its lift, and the other pointers wait with it. Measured on 2026-12-26 on Apple Maps, 4 times per gap: 10, 30 and 50 ms zoomed out (0.5×), 80, 100 and 150 ms zoomed in (2×); the hold (0 or 50 ms) made no difference. Android takes taps within 300 ms as a double tap.
  - The other gesture scripts of Appium (decided on 2026-12-26: the proposals for what XCUITest and UiAutomator2 leave open). iOS: `mobile: twoFingerTap` and `tapWithNumberOfTaps` (`src/commands/mobile/touches.ts`): one `device.io.gesture`, the fingers of a tap 40 points apart, 50 ms down, the next tap 100 ms after the lift, a finger per touch per tap. `mobile: rotateElement`: two fingers left and right of the middle, a quarter of the shortest side away, turned in steps of at most 15 degrees, negative `rotation` clockwise as in the XCUITest docs. `mobile: dragFromToForDuration` (`drag.ts`): `device.io.drag` with the press as `hold` and the move in 800 ms, the default of `device.io.drag`. `mobile: swipe` (`scrollScripts.ts`): the line of `browser.swipe()`, `velocity` px/s. `mobile: scroll`: `name` and `toVisible` swipe as `scrollIntoView()`; `direction` scrolls `distance` × the screen height (1 by default, at most the element without its margin) from the edge, at 400 points a second and with a hold of 250 ms (measured: at 1500 points a second iOS flung the content to its end despite a hold of 250 or 600 ms; at 437 and 218 it moved 426 and 424 of 437 points); `predicateString` not supported. `mobile: scrollToElement`: as `scrollIntoView()`, at most 10 swipes, in the nearest parent that scrolls, else the screen of the app the element is in (the iOS tree of mobilecli has no scroll views: the logo of the demo app is a child of `Other(Swipe-screen)`, and a swipe over the whole screen started on the tab bar). Android: `mobile: dragGesture`: `device.io.drag`, hold 600 ms (the long-press timeout of 400 ms × 1.5, which mobilecli does not read), speed 2500 dp/s. `mobile: scrollGesture`: from the edge of the element without its margin (else the first scrollable element), a hold of 250 ms, 1500 dp/s, more scrolls for `percent` above 1. `mobile: flingGesture`: `device.io.swipe` at 7500 dp/s, at least 50 px/s. Both return whether the content moved (mobilecli does not tell that the end is reached): `false` one gesture later than UiAutomator2. `mobile: scroll` and `scrollBackTo`: as `scrollIntoView()` in the element or the first scrollable element, the content `down` (`right` in a `HorizontalScrollView`), `maxSwipes` 30; only the strategies of the driver, `fromStart` not supported. `mobile: forcePress`: not supported (no pressure in mobilecli). Checked on 2026-12-26: iOS demo app `swipe` moved the carousel, `scroll` down 0.5 moved the content 418 of 437 points, `scrollToElement`, `scroll` with `name` and with `toVisible` showed the logo, `dragFromToForDuration` dropped the piece; Apple Maps `twoFingerTap` 0.45×, `tapWithNumberOfTaps` 2 taps 2.0× and 2 touches 0.5×, `rotateElement` −90° turned the map west up. Android demo app: `scrollGesture` true, true, false at the end, back up with `percent: 5` false; `flingGesture` true then false at the end; `scroll` and `scrollBackTo` showed the logo; a `scroll` for a missing element failed with `no such element`; `dragGesture` dropped 3 of 3 pieces at 500, 1000 and 2500 px/s. In the demo app a `scroll` up from the top edge starts on the carousel when the content is half scrolled, which takes no vertical drag.
  - The element of a gesture script, `doubleClick()` and a pointer action has to be on the screen (decided on 2026-12-26, after a review of #16664): `waitForInView` in `src/screen.ts` waits until the element is visible, enabled, still and a part of it is on the screen, and gives that part, so the fingers do not go to an element that is scrolled away on iOS. It looks at the screen size after the element stopped moving, with the same calls as before: none for an element in the top square of the screen, one for an element below it. `click()`, `setValue()`, `addValue()` and `clearValue()` on iOS swipe an element that is scrolled away onto the screen first, as XCTest scrolls an element into view before a tap or `typeText` (decided on 2026-12-26): `waitForReachable` in `src/commands/element/reachable.ts`, with `scrollToVisible` of `scrollScripts.ts`, the same as `mobile: scrollToElement`; after the swipes the tap goes to the middle of the part on the screen. `isScrolledAway` in `screen.ts` compares the element with the screen size of the start of the session, so an element on that screen costs no call; only for one outside it the driver reads the screen size (about 40 ms on the iOS simulator), as the device may have turned. `tap()` uses the same check before it scrolls with its options. The gestures that target an element swipe it onto the screen too (decided on 2026-12-27): `doubleClick()`, `pinch()`, `zoom()` and the tap, touch, pinch and drag scripts, with `waitForReachableInView` of `reachable.ts`, as XCTest scrolls before `doubleTap`, `press`, `pinch` and `rotate`; an element on the screen costs the same calls as before. `mobile: dragFromToWithVelocity` with two elements fails when the swipe to `toElementId` takes `fromElementId` off the screen, and else reads the place of `fromElementId` again from the last look of that wait, without a call (decided on 2026-12-27, after a review of #16664): XCTest presses the place where the first element was before it scrolled to the second, and drags other content, checked with Appium in the demo app ("Swipe horizontal" to the logo: the content moved 440 points, neither element on the screen after it). Not for pointer actions (`browser.action()`, and so `dragAndDrop()`, `longPress()` and `click()` with options), as WebDriver does not scroll there, nor for the element of a swipe or scroll script, which is the area they swipe in. Android stays as Appium (decided on 2026-12-27): its UI tree only has the elements on the screen, so WebdriverIO does not find one that is scrolled away, and the driver can not tell an element below the screen from one that is not there yet; `tap()` and `scrollIntoView()` scroll to it. Known difference, documented: `name` of the iOS `mobile: scroll` and `selector` of the Android `mobile: scroll` take the first match on the whole screen, also outside the element of `elementId`, as `device.io.scrollUntil` looks at the whole screen; XCUITest and UiAutomator2 only look inside the element.
  - `mobile: scrollBackTo` swipes back to the start of the list first, and then forward (decided on 2026-12-28): UiAutomator2 runs `UiScrollable.scrollIntoView`, which does `flingToBeginning(maxSearchSwipes)` and then `scrollForward()` until the element exists or the list stops (`ScrollToElement.java` of appium-uiautomator2-server). The driver only swiped forward, as `mobile: scroll`, so an element above the screen came back only after the list reached its end, by chance (failed in 3 of 8 runs of `gesture.scripts.spec.ts` in the test project). Now two passes of `scrollIntoView()`: back with `stopAtEnd`, which `device.io.scrollUntil` stops on when a swipe did not move the list (the loop without it compares the looks before and after a swipe, texts included), and forward as before, 30 swipes each. `stopAtEnd` is not an option of WebdriverIO, only of the driver's own `scrollIntoView()`.
  - `mobile: scrollBackTo` swipes forward 30 times past the place where it started, and stops before the test timeout (decided on 2026-12-29, after a review of #16664): the pass back may stop after 30 swipes before the start of a long list, and then 30 swipes forward only came back to where it started. Now the forward pass gets the swipes back on top of its 30, at most 90 swipes in all. An Android swipe of `device.io.scrollUntil` takes about 2.6 s with the looks (30 in 77 s on the Swipe screen of the demo app), so that can take about 230 s: more than a test may. `getTestTimeout` in `src/settings.ts` reads the timeout of the framework from the config that the test runner gives the driver (`mochaOpts.timeout`, `jasmineOpts.defaultTimeoutInterval`, `cucumberOpts.timeout`; 10 s each by default in WebdriverIO), and the command starts no swipe later than 5 s before it, at least half of it, counted from the start of the command: every `device.io.scrollUntil` call gets the time that is left, and the loop without it looks at the clock before every swipe. Then it fails with `no such element` and the swipes it made. Not `connectionRetryTimeout`, which is for one request, nor `appium:newCommandTimeout`, which is the time between commands. The same for every scroll since 2026-12-29 (decided the same day): `scrollIntoView()` takes `getDeadline` of `scrollIntoView.ts` when it gets none, so `tap()`, `mobile: scroll`, `mobile: scrollToElement` and the swipe before `click()` on iOS stop too, with `Element not found before the test timeout` or a script error that says so. WebdriverIO has no such limit: its `scrollIntoView()` swipes `maxScrolls` times, however long that takes.
  - The size of the screen is kept (decided on 2026-12-28): `getScreenSize` asked `device.info` every time, as the device may have turned, 12 times in the puzzle of the demo app's Drag screen (`dragAndDrop()` of every piece below the top square of the screen), 1.1 s on Android and up to 2 s a call while Google Maps animates. Now it keeps the size of the session start, and asks again only without a last look at the screen (after an action) or when the last look shows a turn: an element at the top of the UI tree wider or taller than the screen. Checked with mobilecli on both platforms: after `device orientation set landscape` in Safari and Google Maps, the top element of the dump had the size of `device.info` (874 x 402, 2424 x 1080), and back. A dialog is never bigger than the screen. A turn from outside the driver between the last look and a command that does not look itself is not seen. The driver has no orientation commands yet; when they come, they set the size.
- `isElementDisplayed` on iOS is `false` for an element that is off the screen, which Mobilewright calls visible. Without it `scrollIntoView()` never swiped on iOS: the element is in the UI tree with a size, wherever it is. The size of the screen comes from `device.info`, which follows the orientation; since 2026-12-28 the driver keeps it and asks again only when the UI tree shows a turn, see `getScreenSize`
- Rule for every command, now and later: Mobilewright is the reference. Before a command is written, read its counterpart in `mobilewright-core/src/locator.ts` (or `screen.ts`, `keyboard.ts`, `device.ts`) and in `driver-mobilecli/src/driver.ts`, and take over its logic: what it waits for, the calls to mobilecli and their order, the checks after the call, the defaults and the error. Share the steps the way Mobilewright does (`tapElement` in `src/screen.ts` is its `_resolveAndTap`, `waitForActionable` its `resolveActionable`, `waitForVisible` its `resolveVisible`). Say in the JSDoc of the command which Mobilewright function it is. Differ only where the WDIO API asks for it, and write the difference down here
- Rule for every command that does something on the screen (tap, type, swipe, press a button, start or stop an app, change the orientation): call mobilecli through `act()` in `src/screen.ts`, never through `session.rpc.call` directly. `act()` forgets what the driver saw of the screen. A command that skips it leaves an old look in place, and the next find or read can answer from the screen of before the action. Only calls that change nothing on the screen (`device.dump.ui`, `device.io.keyboard.status`) call `session.rpc.call` directly
- Taken over so far: the waits, `tap()`, `fill()`, `clear()` with its check after the clear (reads the element again and fails if it still has a value), `keyboard.hide()` with its 60 s, `keyboard.isVisible()`, `isVisible()`, `isEnabled()`, `waitFor()`, `getText()` (text, else label, else value) and `getValue()` (value, else an empty string), the same on both platforms
- Differences, each because of the WDIO API or a measured problem:
  - `setValue()` and `clearValue()` do not tap an element that has the focus (`focusForFill` in `src/screen.ts`), Mobilewright always taps. On iOS a tap on a field that has the focus and text opens the edit menu, the field loses the focus and `device.io.fill` changes nothing. Measured on the iOS 27 simulator with calls to mobilecli only, no driver: a second fill of the same field 2 s after the first kept the old text in 3 of 4 tries with the tap, 0 of 4 without. Right after typing (under 1 s) the tap does no harm, which is why the login test never showed it. Mobilewright has the same problem: worth a report to mobilewright or mobilecli
  - `addValue()` has no counterpart, Mobilewright always replaces. It uses `device.io.text` and waits for the focus first, as text that is sent right after the tap is lost
  - selectors are those of WDIO (`~`, `id=`, class name) with the matching of Appium, not the `getBy...` locators, and `$` is strict as in WDIO: Mobilewright takes the first match
  - a find does not wait, because WDIO waits for an element that is not there yet. Finds share a look at the screen (`findElementReferences` in `src/screen.ts`): a find uses the last look if it is less than 100 ms old (`screenFreshTime`), nothing was done on the screen since, the selector matches in it (a miss always looks again, so a wait for an element is never answered from an old look) and the selector was searched in it at most once before (`maxSearchesPerScreen`, WDIO searches a second time right after its wait found the element, more often is a wait until the element is gone). Reading from several elements in a row then costs one look, where Mobilewright looks once per read. Measured on the home screen of the demo app, `getText()` of four elements: 1 look where it was 4
- Session start needs: `getWindowHandle` (returns `NATIVE_APP`)
- Every other WebDriver and Appium command exists as a function that throws `The command "<name>" is not supported by @wdio/mobilecli-driver`, so a missing command is not a `this.<name> is not a function`

Not found returns the `{ error: 'no such element', message }` shape. A registered element that is gone throws an error named `stale element reference`, so WDIO finds it again.

### Files
New package `packages/wdio-mobilecli-driver` (`@wdio/mobilecli-driver`), TypeScript, ESM, MIT, same layout as `packages/wdio-dot-reporter`:

| File | Content |
|---|---|
| `src/index.ts` | default class with static `newSession` (and `attachToSession` / `reloadSession` that throw "not supported yet"). Builds the client like `packages/wdio-browser-runner/src/browser/driver.ts:63-143`: `sessionEnvironmentDetector` + `getEnvironmentVars` + `webdriverMonad`, spreading `userPrototype` |
| `src/rpc.ts` | JSON-RPC 2.0 client over `POST /rpc` with global `fetch`. Turns `error.data` into the error message |
| `src/tree.ts` | types for the dump (`mobilecli/types/screen.go:21-40`), flatten, match by strategy |
| `src/elements.ts` | element registry: id to `{ using, value, index, parentId }`, re-resolved on each command |
| `src/commands.ts` | the protocol commands listed above |
| `src/types.ts`, `src/constants.ts` | options, defaults (`http://localhost:12000`), supported strategies |
| `tests/*.test.ts` | vitest unit tests with a mocked `fetch`: rpc envelope and errors, matching per strategy on iOS and Android fixture trees, each command, not-found and stale paths |
| `README.md` | user docs: what it is, prerequisites, config example, the supported commands and selectors table, known limits |
| `AGENTS.md` | how to develop it and how to test it. The repo rule (`packages/AGENTS.md`) keeps contributor commands out of READMEs, so they go here |
| `PLAN.md` | this plan and the investigation, excluded from the npm package |

Dependencies: `@wdio/utils`, `@wdio/types`, `@wdio/logger`, `@wdio/protocols`, `webdriver` (all `workspace:*`). No new third-party dependency.

Changes outside the package:
- `infra/createPackage/src/templates.ts`: add `driver` to `PACKAGE_TYPES`, then scaffold with it (repo rule: no hand-made package layout).
- No change in `packages/webdriverio`. A fallback that resolves `automationProtocol` from the project was built and dropped, see "How users load it".
- `@wdio/types`: add the `mobilecli:*` capability types (first `mobilecli:udid`), next to the Appium capabilities. See "Capabilities" in section 2.
- An example for the testrunner in `examples/` (next to the existing `examples/wdio` and `examples/appium`): a `wdio.conf.ts` plus one Mocha spec that runs the eight steps of the scope table against a real device.

How users load it: through the testrunner config file. Everything lives in `wdio.conf.ts`, tests stay normal WDIO specs:

```ts
// wdio.conf.ts
export const config: WebdriverIO.Config = {
    runner: 'local',
    framework: 'mocha',
    specs: ['./test/**/*.ts'],
    automationProtocol: '@wdio/mobilecli-driver',
    hostname: 'localhost', // where `mobilecli server start` runs
    port: 12000,
    capabilities: [{
        platformName: 'iOS',
        'mobilecli:udid': '<id from `mobilecli devices`>' // optional when one device is online
    }]
}
```

```ts
// test/login.ts
it('logs in', async () => {
    await $('~username').setValue('alice')
    await $('~login').click()
    await expect($('~welcome')).toHaveText('Welcome alice')
    console.log(await browser.getPageSource())
})
```

Checked in the code that the testrunner allows this:
- The worker passes the whole config, including `automationProtocol`, to `remote()` (`packages/wdio-runner/src/index.ts:333`, `packages/wdio-runner/src/utils.ts:89-99`).
- The launcher only sets up browser drivers for capabilities with a `browserName` (`packages/wdio-utils/src/node/manager.ts:57-70`), so a mobilecli capability is left alone.
- Connect and disconnect are the testrunner's own session start and end, so `deleteSession` is called for the user.

The plain package name is the intended, permanent form. `import.meta.resolve('@wdio/mobilecli-driver')` is only a workaround and should not be what users write. What the code does today:
- `automationProtocol` is imported from inside the `webdriverio` package with plain Node resolution and no fallback (`packages/webdriverio/src/utils/driver.ts:39`, validation in `packages/webdriverio/src/constants.ts:30`).
- In a normal project `webdriverio` sits inside the project's `node_modules`, so by Node's lookup rules the plain name is found. That also holds for pnpm's `.pnpm` layout, checked with a mock package in that layout.
- It is not found when `webdriverio` lives outside the project's `node_modules` tree. That is the case in this monorepo (the repo root `node_modules/@wdio` only links `config` and `repl`), and for global installs.
- Service and reporter names do not have this problem: `safeImport` (`packages/wdio-utils/src/utils.ts:235`) first resolves from the package and then falls back to the project's `node_modules`.

Decision: the core is not changed for this. A fallback like the one of services was built as PR 2 and dropped: it needs the `import-meta-resolve` package in `webdriverio` (Node only resolves from another directory behind an experimental flag), and a normal install does not need it. Where `webdriverio` is linked or global, the config can use `automationProtocol: import.meta.resolve('@wdio/mobilecli-driver')`.

### Branches and small PRs
- One long-lived integration branch, `feat/mobilecli-driver`, cut from `main`. Nothing goes to `main` until the driver is ready to show.
- Each piece is a short topic branch cut from the integration branch, with a PR that targets the integration branch. One topic per PR, each with its own tests, each reviewable on its own.
- Each PR is verified before review. The next topic branch is cut from the integration branch after the previous PR is merged.

| PR | Topic branch | Content | Proof |
|---|---|---|---|
| 1 | `mobilecli/01-scaffold` | `driver` type in `infra/createPackage`, the scaffolded empty package, `PLAN.md` | package compiles, createPackage tests pass |
| 2 | `mobilecli/02-protocol-resolution` | Dropped, see "How users load it" | |
| 3 | `mobilecli/03-session` | `rpc` client, `newSession` (connect to a running server and device), `deleteSession`, a clear error for every command that is not supported yet | unit tests, a testrunner run that connects and disconnects |
| 4 | `mobilecli/04-find-and-source` | `tree`, element registry, `findElement`, `findElements`, `getPageSource`. Also `mobilecli:app` (install and start at session start), a second call when the server closes the connection, and from PR 5 on request: `click` / `tap` (one command, `device.io.tap`), `setValue` / `addValue` / `clearValue`, `getText`, `getValue`, auto-waiting as in Mobilewright, the wait commands, `hideKeyboard`, `isKeyboardShown`. Commands in `src/commands/browser` and `src/commands/element`. The Android fixture tree is written from the mobilecli source, not recorded from a device | unit tests on iOS and Android fixture trees, the login spec on a simulator and an emulator |
| 5 | `mobilecli/05-interactions` | Done in PR 4 on request | |
| 6 | `mobilecli/06-docs-example` | `README.md`, `AGENTS.md` (develop and test), the testrunner example | example runs end to end with `wdio run` |
| 7 | `mobilecli/07-api-support` | The Mobilecli engine name and its support on the API pages | docs generation |
| 8 | `mobilecli/08-service` | `@wdio/mobilecli-service` (launcher only), `findMobilecli` in the driver and its export with the `RpcClient` for the service, the install hint when a local server can not be reached, docs of the service and the guide pages | unit tests of both packages, `wdio run` with `services: ['mobilecli']` on an Android emulator that the service boots, the question for `automationProtocol` in a terminal, the error in CI, Ctrl+C cleanup |
| 9 | `mobilecli/09-class-selector` | A `css selector` that is only a class (`android.webkit.WebView`, `button`) is found as a class, as Appium's UiAutomator2 and XCUITest drivers do. WebdriverIO sends a class it does not know the start of as a css selector. Found by the tab bar spec of the test plan (section 7) | unit tests, `tab.bar.navigation.spec.ts` on Appium and on the driver |
| 10 | `mobilecli/10-webviews` | Webviews, as Mobilewright supports them. Investigation first | |

Later slices (section 6) continue the same way: one small PR at a time into the integration branch.

### Verification
- `pnpm run dev @wdio/mobilecli-driver` compiles, `pnpm run test:package @wdio/mobilecli-driver` passes, `pnpm run test:typings` passes for the new capability type, `pnpm run test:depcheck` passes.
- Real proof, per `.agents/skills/verify-webdriverio/SKILL.md`: with `mobilecli server start` running and a booted simulator or emulator, run the example with the testrunner (`wdio run` on the example `wdio.conf.ts`) and record the output of each step (find, click, setValue, getText, getPageSource, assertion, session end). This needs mobilecli installed and a device running on the machine. Without that proof a slice is not reported as working.
- The multi-remote spelling check from AGENTS.md prints nothing.

## 1. Key facts

### mobilecli
- Go binary. `mobilecli server start` serves JSON-RPC 2.0 on `localhost:12000`: HTTP `POST /rpc` and WebSocket `/ws`. Registry: `mobilecli/server/dispatch.go:13-82` (66 methods).
- No session concept and no auth. Every call takes `deviceId`. A per-user daemon keeps device and agent state.
- No server-side element finding. Only `device.dump.ui` (full tree, JSON). The result is `{ elements: [...] }`, without `elements` for an empty screen. Element shape: `mobilecli/types/screen.go:21-40` (`type`, `label`, `text`, `name`, `value`, `placeholder`, `identifier`, `rect`, `enabled`, `checked`, `selected`, `focused`, `clickable`, `children`). The `@eN` refs are CLI only, the RPC tap takes `x`,`y` only.
- The dump is already filtered: iOS keeps a whitelist of types that are visible and labelled, Android keeps labelled or clickable nodes. There is no `visible` field and no XML page source (raw uiautomator XML only on an Android fallback path).
- Coordinates: iOS points, Android pixels (same convention as Appium).
- Errors: every device failure is code `-32000` with the detail as a string in `error.data`. No typed error codes.
- Own agents (DeviceKit XCUITest runner on iOS, DeviceServer over adb on Android). Appium cannot run on the same Android device at the same time.
- License: FSL-1.1-ALv2. npm package `mobilecli` with per-platform binaries.

### WebdriverIO
- `automationProtocol` is live on main: `packages/webdriverio/src/utils/driver.ts:39` does `import(options.automationProtocol || 'webdriver')` and calls static `newSession` / `attachToSession` / `reloadSession` (contract: `packages/wdio-types/src/Automation.ts`, documented in `website/docs/Configuration.md:254-308`).
- Precedent of a non-WebDriver driver: `packages/wdio-browser-runner/src/browser/driver.ts` (`ProxyDriver`). It builds its own protocol command functions, spreads `userPrototype`, and reuses `webdriverMonad` + `sessionEnvironmentDetector` + `getEnvironmentVars`.
- All webdriverio commands call protocol commands by name on the client (`elementClick`, `findElement`, ...). A driver that provides functions with those names gets `$`, `click`, waits, reporters and services for free.
- Flags come from capabilities: `platformName: 'iOS' | 'Android'` gives `isMobile`/`isIOS`/`isAndroid`. With no `browserName`, `isNativeContext` is true, so native code paths are used (no JS injection).

## 2. Recommended architecture

One package, `@wdio/mobilecli-driver`, default export a class with static `newSession`, `attachToSession`, `reloadSession`.

```
wdio.conf / remote()            automationProtocol: '@wdio/mobilecli-driver'
        |
webdriverio  getProtocolDriver -> Driver.newSession(options, modifier, userPrototype, wrapCommand)
        |
@wdio/mobilecli-driver
  session      synthetic sessionId, device resolve, app install/launch, teardown
  binary       find mobilecli (`findMobilecli`), used by the install hint and by @wdio/mobilecli-service
  rpc          JSON-RPC client over HTTP POST /rpc (global fetch, no extra dependency)
  tree         dump.ui -> node model, element registry, XML page source
  locators     accessibility id / id / class name / xpath, matched client-side
  commands     WebDriver + Appium command NAMES implemented on top of rpc + tree
  execute      `mobile: *` dispatcher and `mobilecli: <method>` raw passthrough
        |
mobilecli server (JSON-RPC) -> daemon -> device agents
```

Why a driver and not a service or plugin: a service runs on top of an existing session, and with mobilecli there is no WebDriver session to create. `overwriteCommand` in a service could replace commands one by one, but `remote()` would still try to start a WebDriver session first. The driver hook is the only existing extension point that replaces session creation, and it needs no change in `webdriverio` to load.

Design choices inside the driver:
- **Transport**: HTTP `/rpc`. Stateless, matches mobilecli's own tests (`mobilecli/test/server.spec.ts`), no `ws` dependency, no 4-concurrent-requests limit.
- **Element ids**: the driver keeps a registry `elementId -> { using, value, index, parentId, last node }`. Each element command re-dumps the tree and re-resolves. Gone means a `stale element reference` error (WDIO's middleware re-finds on that name). Not found returns the `{ error: 'no such element' }` shape WDIO expects.
- **Page source**: generate XML from the JSON tree (tag = `type`, attributes = the element fields plus `x`/`y`/`width`/`height`). XPath runs on this XML. `@xmldom/xmldom` and `xpath` are already used in `packages/wdio-appium-service/package.json`, so the same libraries can be used.
- **Capabilities**: standard ones first. `platformName` (W3C) for the platform, and the server address from the WebdriverIO connection options `hostname`, `port`, `protocol` and `path`. Everything specific to the device or the app uses the `mobilecli:` prefix with the same names as the Appium capabilities: `mobilecli:udid` (first slice), later `mobilecli:deviceName`, `mobilecli:platformVersion`, `mobilecli:app`, `mobilecli:bundleId`, `mobilecli:appPackage`, `mobilecli:appActivity`, `mobilecli:noReset`. The `appium:` prefix is not used, since it is Appium's namespace. Reporters read `appium:deviceName`, `appium:platformVersion` and `appium:udid` by name, so `@wdio/reporter` needs a small change to also read the `mobilecli:` ones.
- **Binary**: `findMobilecli` in `src/binary.ts`, lookup order: the `command` option, the `mobilecli` package of the project (and from it the native binary of the platform package, `@mobilenext/mobilecli-<os>-<arch>`), `mobilecli` on PATH (an npm link there is mapped back to the native binary; PATHEXT and `.cmd` on Windows). Missing: `MobilecliNotFoundError` with the install command of the package manager of the project. When a local server can not be reached, the driver adds that message to the error. No version check yet: `server.info` gives the version, a check against a tested range can come later.
- **Server**: `@wdio/mobilecli-service` starts `mobilecli server start --listen 127.0.0.1:<free port>` with its own `MOBILECLI_HOME`, waits for `GET /`, and stops it with `server.shutdown`, then `mobilecli daemon stop`.
- **Escape hatch**: `browser.execute('mobilecli: device.fold.set', { state: 'open' })` forwards any RPC method, same idea as Appium's `mobile:`.

## 3. Command map: WDIO to mobilecli

Legend: OK = works, PART = works with limits, NO = no mobilecli equivalent, P3 = webview phase.

### Session and device
| WDIO | mobilecli | Status |
|---|---|---|
| `remote()` / new session | `devices.list` or `device.resolve`, `device.info`, optional `device.apps.install` + `device.apps.launch` | OK (session is synthetic) |
| `deleteSession` | optional `device.apps.terminate`, stop server if the driver started it | OK |
| `reloadSession` | terminate + launch, new synthetic id | OK |
| `attach` / multi-remote | `attachToSession` reconnects by device id | OK |
| `getWindowSize` | `device.info` (`screenSize`) | OK |
| `getOrientation` / `setOrientation` | `device.io.orientation.get/set` | OK (portrait, landscape only) |
| `setTimeout` / implicit wait | client-side value | OK |
| `status` | `server.info` | OK |

### Finding elements
| WDIO | mobilecli | Status |
|---|---|---|
| `$('~id')`, `$('id=x')`, class name, XPath, `$$`, chained `$` | `device.dump.ui` + client-side match | OK |
| `-ios predicate string`, `-ios class chain`, `-android uiautomator`, datamatcher, viewmatcher, `-image` | none | NO (clear error) |
| CSS (the default for plain strings) | none in native | NO (clear error), P3 in webviews |
| `getPageSource` | `device.dump.ui` converted to XML | PART (not the Appium XML; tree is pre-filtered) |

### Element commands
| WDIO | mobilecli | Status |
|---|---|---|
| `click` | dump + `device.io.tap` at rect center | OK |
| `click({ duration })`, `longPress` | `device.io.longpress` | OK |
| `doubleClick` | `device.io.doubletap` (mobilecli 1.0.24) | OK |
| `getText` | node `text`, else `label`, else `value` | OK |
| `getAttribute` | node fields, with Appium names mapped (`content-desc`, `resource-id`, `label`, `name`, `value`, ...) | PART (only the fields in the dump) |
| `getTagName`, `isExisting` | node `type` | OK |
| `isDisplayed` | in dump with non-zero rect inside the screen | PART (no real `visible` flag) |
| `isEnabled`, `isSelected` | `enabled`, `selected` / `checked` | OK |
| `setValue`, `clearValue` | tap + `device.io.fill` (`''` clears) | OK |
| `addValue` | tap + `device.io.text` | OK |
| `getValue` | node `value` | OK |
| `getLocation`, `getSize` | node `rect` | OK |
| `saveScreenshot` (element) | `device.screenshot` with `clip` | OK |
| `scrollIntoView`, `swipe`, `dragAndDrop` | `device.io.swipe` / `device.io.gesture` | OK |
| `getCSSProperty`, `getHTML`, `shadow$` | none | NO (web only) |

### Browser and mobile commands
| WDIO | mobilecli | Status |
|---|---|---|
| `takeScreenshot`, `saveScreenshot` | `device.screenshot` | OK |
| `action('pointer')` / `actions` | `device.io.gesture` (multi-finger supported) | OK |
| `keys`, key actions | `device.io.text`, `device.io.keys` | PART |
| wheel actions | none | NO |
| `tap` (`mobile: tap` / `clickGesture`) | `device.io.tap` | OK |
| `pinch`, `zoom` | `device.io.pinch` | OK |
| `url`, `deepLink` | `device.url` | OK |
| `launchApp` / `activateApp` | `device.apps.launch` | OK |
| `closeApp` / `terminateApp` | `device.apps.terminate` | OK |
| `installApp`, `removeApp`, `isAppInstalled` | `device.apps.install`, `.uninstall`, `.list` | OK (install path is on the server host) |
| `getCurrentPackage`, `getCurrentActivity`, `mobile: activeAppInfo` | `device.apps.foreground` | OK |
| `queryAppState` | `device.apps.foreground` + `.list` | PART (foreground / not running / not installed only) |
| `relaunchActiveApp` | foreground + terminate + launch | OK |
| `background(seconds)` | `device.io.button HOME` + launch | PART |
| `startActivity` | `device.apps.launch` with `activity` | PART (Android) |
| `getClipboard`, `setClipboard` | `device.clipboard.get/set` | OK (text only) |
| `hideKeyboard`, `isKeyboardShown` | `device.io.keyboard.hide/status` | PART (real iOS: debuggable apps only) |
| `pressKeyCode`, `sendKeyEvent` | `device.io.button` for mapped codes (HOME, BACK, ENTER, volume, dpad, APP_SWITCH) | PART |
| `back` | `device.io.button BACK` | PART (Android only, iOS has no back button) |
| `lock` | `device.io.button` LOCK (iOS) / POWER (Android) | PART |
| `setGeoLocation` | `device.location.set` | OK |
| `pushFile`, `pullFile` | `device.fs.push/pull` | PART (1 MB limit, not on real iOS) |
| `startRecordingScreen`, `stopRecordingScreen` | `device.screenrecord`, `.stop` | PART (writes an MP4 on the host; driver reads it back) |
| `getLogs` | `device.logs` (NDJSON stream) | PART (later phase) |
| `acceptAlert`, `dismissAlert`, `getAlertText`, `acceptDialog` | none; possible with tree heuristics like mobilewright does | NO in v1 |
| `unlock`, `isLocked`, `shake`, `touchId`, `fingerPrint`, `toggleEnrollTouchId` | none (biometrics and shake are "Planned" in mobilecli ROADMAP) | NO |
| `toggleAirplaneMode`, `toggleWiFi`, `toggleData`, `toggleLocationServices`, `toggleNetworkSpeed`, `gsm*`, `sendSms`, `power*` | none | NO |
| `openNotifications`, `getSystemBars`, `getDisplayDensity`, `getStrings`, `getPerformanceData*`, `longPressKeyCode`, `getDeviceTime`, `getSettings`/`updateSettings` | none | NO |
| `getContexts`, `switchContext`, `getContext` | `device.webview.list` | P3 (v1 returns only `NATIVE_APP`) |
| `execute` (JS), `getTitle`, `getUrl`, `back`/`forward`/`refresh` in a webview | `device.webview.evaluate/title/url/goBack/goForward/reload/goto` | P3 (debuggable apps, visible tab only) |
| `$` with CSS inside a webview | only via `device.webview.evaluate` | P3 (largest single item) |
| cookies, windows, frames, mocks, BiDi, `savePDF`, `emulate` | none | NO |

### mobilecli methods with no WDIO command today
Reachable through the `mobilecli:` passthrough: `device.boot`, `device.shutdown`, `device.reboot`, `device.fold.set`, `device.voiceover.*`, `device.settings.apply` (animations, appearance), `device.apps.clear`, `device.apps.path`, `device.crashes.list/get`, `device.fs.ls/mkdir/rm`, `device.location.clear`, `device.screencapture` (live MJPEG/AVC stream).

## 4. What WDIO needs to change

Nothing in `webdriverio` is required to load the driver. Needed work, by owner:

| Change | Owner | Why |
|---|---|---|
| New package `@wdio/mobilecli-driver` | `packages/wdio-mobilecli-driver` | The driver itself |
| Add a `driver` package type | `infra/createPackage/src/templates.ts` (`PACKAGE_TYPES`) | `pnpm run create` only knows reporter, service, runner, framework, tool. AGENTS.md forbids hand-made layouts |
| Types for the `mobilecli:*` capabilities | `@wdio/types` (capabilities) | Shared capability types live there |
| A timeout per element command (`click({ timeout })` and the others), if wanted | `webdriverio` (element commands and their types) | The driver can not add it on its own, see "No timeout per command" in section 0. Not done, to be decided: it changes the public API of `webdriverio` |
| Docs: `automationProtocol` text says "only webdriver is supported" | `website/docs/Configuration.md:258`, package README, `.github/OWNERSHIP.md` | Docs and ownership |
| Test lanes for the new package | `infra/repo-tools`, `.github/workflows/test.yml` | Scoped tests and CI |

Not planned: a spec file in `@wdio/protocols`. Those specs describe HTTP endpoint + method pairs, and mobilecli is JSON-RPC. The RPC method types stay inside the driver package.

To verify in a spike before building (these are unknowns, not assumptions):
1. Module resolution: answered. The plain name resolves in a normal install, and `webdriverio` is not changed for the other cases (see "How users load it" in section 0).
2. Session start calls: `ContextManager.initialize()` (`packages/webdriverio/src/session/context.ts:590-637`) calls `getWindowHandle()` when no mobile context is known. The driver must answer `getWindowHandle` and `getContext` (for example with `NATIVE_APP`).
3. Which protocol command each native code path of `getValue`, `isDisplayed`, `scrollIntoView` and `swipe` really calls, to fix the minimal command list.
4. Parallel workers: several workers probing and starting one server on port 12000, and two workers picking the same device. mobilecli has no local device pool (only cloud `remote allocate`). v1 proposal: require an explicit `deviceId` per capability when more than one device is online.
5. How reporters and services behave with a synthetic session id and no `hostname`/`port`.

## 5. Risks and limits to state up front

- Feature parity with Appium is not reachable: no engine selectors, no alerts API, no biometrics/network toggles, filtered UI tree (elements without a label can be missing on iOS).
- Stale handling is emulated; a re-dump per command costs time (`device.dump.ui` has a 60 s server deadline).
- The HTTP server of mobilecli has a write timeout of 10 s (`server/server.go`, longer for a few methods in `extendedWriteDeadline`: install 3 min, `device.dump.ui` 60 s). A call that takes longer gets no JSON-RPC error: the connection is closed. Seen with `device.info` when the agent on the device has to start (about 10 s), and with `device.apps.launch`. The work goes on in the daemon, so a second call is fast. The driver reports this as "closed the connection" and sends `device.info` and `device.apps.launch` again, up to two times. To report to mobilecli: an error response in place of a closed connection.
- Typing needs the focus first. mobilecli types into the field that has the focus, and `device.io.text` right after `device.io.tap` is lost now and then (seen on an Android 17 emulator: about 1 run in 3). The driver waits until the UI tree reports `focused` for the element, 3 s at most. Both platforms report it.
- The on-screen keyboard is not in the UI tree (only with `full: true`), so the driver can not know that an element is behind it: the tap hits the keyboard. Seen on Android with the login button of the demo app. The test closes the keyboard with `hideKeyboard()`, as a Mobilewright test does with `screen.keyboard.hide()`.
- `getText` follows Appium per platform and not the first plan ("text, else label, else value"): on Android the `content-desc` is not the text, on iOS the value goes before the label.
- Seen on an iOS 27.0 simulator with mobilecli 1.0.23: with SpringBoard (the home screen) in front, `device.dump.ui` did not answer and the server closed the connection at its 60 s deadline, without a JSON-RPC error. With an app in front the dump took 0.4 s. The driver then reports "Could not reach the mobilecli server", which is misleading. To report to mobilecli, and to look at again when app launch lands.
- Find commands look at the screen once, the implicit wait timeout is only stored. WDIO waits for an element that is not there yet, and the commands of the driver wait until it can be used.
- Error mapping depends on message strings, since mobilecli returns `-32000` for everything.
- mobilecli moves fast (1.0.23, docs and OpenRPC already drift from the code). Pin a tested version range.
- License FSL-1.1-ALv2: handled by "user installs it", but worth a heads-up to the WDIO TSC before a PR.
- Real iOS devices need a signed agent (`mobilecli agent install` with a provisioning profile). Webviews need debuggable apps.

## 6. Phases (for later, after the investigation is accepted)

0. First slice (section 0, built now).
1. Rest of the native MVP: XML page source and XPath, app install/launch/terminate, screenshots, orientation, gestures, `reloadSession`, attach.
2. Mobile commands: full `mobile:` dispatcher, `mobilecli:` passthrough, clipboard, keyboard, files, location, recording, key codes.
3. Webviews: contexts from `device.webview.list`, JS execute, navigation, DOM finding.
4. Testrunner polish: device allocation across workers, optional launcher service, `create-wdio` wizard entry, docs site.

## 7. Test plan: what we test, where the tests come from

The driver is proven with end-to-end tests in a separate test project, `wdio-mobilecli` (in `mobile-next/`, next to the mobilewright and mobilecli sources, not part of this repo). Each test exists three times, with the same steps on the same app, the WebdriverIO native demo app:

| Side | Spec | Run |
|---|---|---|
| mobilewright, the reference on mobilecli | `mobilewright/specs/<name>.spec.ts` | `pnpm run mobilewright:<platform>` |
| Appium, the reference for WebdriverIO | `driver/specs/<name>.spec.ts` | `pnpm run appium:<platform>` |
| `@wdio/mobilecli-driver` | the same `driver/specs/<name>.spec.ts` | `pnpm run driver:<platform>` (own server), `pnpm run service:<platform>` (`@wdio/mobilecli-service`) |

The rules for a test pair are in the `parity-test` skill of the test project. Its `compare-speed` skill measures the three sides against each other.

### Where the tests come from

1. **`webdriverio/appium-boilerplate`** (`tests/specs/app.*.spec.ts`): the reference Appium suite of WebdriverIO, written for the same demo app. A spec is migrated, not copied:
   - it keeps its steps and its screen objects, which become page objects per side: `driver/pageobjects` for WebdriverIO, `mobilewright/pageobjects` for mobilewright, each in the style of its own API
   - the XPath and Appium-only selectors (`//*[@name="..."]`, UiSelector, iOS predicates) become `~accessibility id`, `id=` or a class, which both Appium and the driver find
   - the mobilewright side is written first, the WebdriverIO side does the same steps
2. **mobilewright `e2e/src/conformance`**: locator and assertion checks against the mobile-next Playground app. Later, because it needs a second app in the test project.

### How a spec is migrated

1. Write the mobilewright test with its page objects. It must pass: it proves that the steps are right for the app.
2. Write the WebdriverIO test with the same steps and run it on Appium. It must pass: it proves that the test is right for WebdriverIO.
3. Run the same WebdriverIO test on the driver. A step that fails with `The command "<name>" is not supported` names the next command to build in the driver. The test is not changed to get around it.
4. Build that command in the driver (its own small PR, with unit tests), run the three sides again, and compare their speed.

### The specs, in order

| # | Boilerplate spec | Tests | Needs in the driver | Phase |
|---|---|---|---|---|
| 1 | `app.tab.bar.navigation` | 6 | click, wait. The webview test only checks that the native WebView is shown; loading the website is in #7 | 0 |
| 2 | `app.login` (login and sign up) | 2 | `scrollIntoView` next to what `login.spec.ts` uses | 0, 1 |
| 3 | `app.forms` | 5 | switch, picker, native alerts, `scrollIntoView` | 1, 2 |
| 4 | `app.swipe` | 2 | gestures. The third test, with `execute('mobile: ...')`, is commented out in the boilerplate | 1 |
| 5 | `app.drag.and.drop` | 1 | actions (`dragAndDrop`) | 1 |
| 6 | `app.deep.link.navigation` | 6 | `url` or `mobile: deepLink` | 1, 2 |
| 7 | `app.webview`, `app.webview.xpath` | 4 | contexts, finding in the DOM | 3 |
| - | `app.biometric.login` | 3 | not migrated: mobilecli has no biometrics (section 5) | - |

`login.spec.ts` and `session.spec.ts` of the test project were written before this plan and stay.
