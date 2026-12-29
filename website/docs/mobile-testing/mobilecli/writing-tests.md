---
id: writing-tests
title: Writing Tests
description: "Find, tap, type into and read elements with the Mobilecli engine: the supported selectors, iOS picker wheels, the keyboard and the page source of @wdio/mobilecli-driver."
---

WebdriverIO now also runs your tests through [mobilecli](https://github.com/mobile-next/mobilecli), the tool that Mobilewright uses to drive devices. What changes is the protocol, not the API: you write tests with the same WebdriverIO API as for Appium, with `$`, `$$`, element commands and `expect` matchers. The Mobilewright API itself, such as `locator.tap()` or `locator.fill()`, is not supported. The engine is there to make mobile testing easier when you do not want to set up Appium, while your tests stay the same. If you know Mobilewright, [Coming from Mobilewright](/docs/mobile-testing/mobilecli/coming-from-mobilewright) shows where each part of its API is in WebdriverIO.

This page covers what is specific to the engine: which selectors it supports, how it taps and types, how it turns an iOS picker wheel, and what to do about the on-screen keyboard.

```ts title="test/specs/login.e2e.ts"
import { browser, expect, $ } from '@wdio/globals'

describe('Login', () => {
    it('logs in with valid credentials', async () => {
        await $('~Login').click()
        await $('~input-email').setValue('test@webdriver.io')
        await $('~input-password').setValue('Test1234!', { mask: true })
        if (await browser.isKeyboardShown()) {
            await browser.hideKeyboard()
        }
        await $('~button-LOGIN').click()
        await expect($('~You are logged in!')).toHaveText('You are logged in!')
    })
})
```

## Selectors

Mobilecli has no element search of its own. The engine reads the UI tree of the screen and matches the selector itself. `$` and `$$` support these selectors today:

| Selector | iOS | Android |
|---|---|---|
| `~login` (accessibility id) | The accessibility identifier, or the label of an element without one. | The `content-desc`. |
| `id=login` | The same as `~login`. | The `resource-id`: the whole id (`com.example:id/login`) or only its name (`login`). |
| `XCUIElementTypeButton`, `android.widget.Button` (class name) | The element type. | The class. |
| `android.webkit.WebView`, `button` (css selector that is only a class) | `XCUIElementType` and the tag: `button` is `XCUIElementTypeButton`. | The whole class. |

They match the same attributes as in Appium, so a selector that works with Appium finds the same element here. Prefer `~` with an accessibility id: it works on both platforms and survives changes to the layout.

```ts
await $('~login').click()                              // accessibility id
await $('id=login').click()                            // id
await $('android.widget.Button').click()               // class name
await $('android.webkit.WebView').waitForDisplayed()   // class name, sent as a css selector
```

WebdriverIO sends a class as a class name only if it starts with `android.widget`, `android.view` or `XCUIElementType`. Any other class, such as `android.webkit.WebView`, goes out as a css selector. Appium finds that css selector as a class, and so does the engine. See [Class Name](/docs/selectors#class-name).

XPath, `-ios predicate string` and `-ios class chain` are not supported yet. XPath is planned.

The engine does not support these selectors, and there are no plans to add them:

- `-android uiautomator`, such as `$('android=new UiSelector().text("Login")')`.
- CSS that is more than a class, such as `#login` or `[text="Login"]`. WebdriverIO does not support CSS as a selector for native apps.

To find an Android element that only has a text, get all elements of its class with `$$` and compare `getText()`, as in [Android dropdowns](#android-dropdowns). This also works with Appium.

Any selector that is not supported fails with an `invalid selector` error that lists the supported ones:

```
The selector "//android.widget.Button" uses the strategy "xpath", which @wdio/mobilecli-driver does not support. Supported are: accessibility id, id, class name, and a css selector that is only a class, such as "android.webkit.WebView".
```

:::warning
Chained selectors like `$('~list').$('~item')` are not supported yet.
:::

Mobilecli leaves elements out of the UI tree that have no label, text or id and can not be used. Such an element can not be found. Give the elements that your tests use an accessibility id.

## Tap

Mobilecli has no click. `click()` and `tap()` both tap in the middle of the element, and `doubleClick()` taps it twice.

```ts
await $('~button-LOGIN').click()
await $('~button-LOGIN').tap()
await $('~map').doubleClick()
await browser.tap({ x: 200, y: 400 })
```

`click({ x, y })` taps that far from the middle of the element. `click({ duration: 1000 })` and `longPress()` hold the finger down. `browser.tap({ x, y })` taps that place on the screen.

Before the tap, the engine waits until the element is visible, enabled and no longer moving, see [Waiting and timeouts](/docs/mobile-testing/mobilecli/waiting).

`tap()` scrolls to an element that WebdriverIO did not find, as it does with Appium. It takes the options `direction`, `maxScrolls` and `scrollableElement` of [`scrollIntoView()`](#swipe-and-scroll), and fails with the same errors as with Appium. `click()` and `doubleClick()` only scroll on iOS, to an element that is scrolled away, see below.

On iOS the UI tree also has the elements that are scrolled away, so WebdriverIO finds them. `click()`, `doubleClick()`, `setValue()`, `addValue()`, `clearValue()`, `pinch()`, `zoom()` and the tap, touch, pinch and drag scripts of Appium with an `elementId` swipe such an element onto the screen before they use it, as XCTest does with Appium: toward the element, in its nearest parent that scrolls, at most 10 times. An element on the screen costs no extra time. A finger of `browser.action('pointer')`, and so of `dragAndDrop()`, `longPress()` and `click()` with options, does not swipe: WebDriver does not scroll for pointer actions. On Android the UI tree only has the elements that are on the screen, so WebdriverIO does not find one that is scrolled away, as with Appium: use `tap()` or `scrollIntoView()` for it, see [Waiting and timeouts](/docs/mobile-testing/mobilecli/waiting).

:::info
- On iOS the UI tree also has the elements that are scrolled away. WebdriverIO finds them, so with Appium `tap()` does not scroll to them and taps outside the screen. The engine scrolls to them, as on Android.
- With Appium on iOS, `tap()` taps the top left corner of the element: WebdriverIO sends `mobile: tap` with `x: 0` and `y: 0`, which XCUITest takes as an offset from that corner. The engine taps the middle, as on Android.
- `doubleClick()` is one double tap of mobilecli (`device.io.doubletap`, mobilecli 1.0.24 or later). WebdriverIO sends it as two taps of a mouse, which iOS would take as one tap with two fingers.
:::

The tap scripts of Appium work as well, with their params: `mobile: tap` and `mobile: doubleTap` on iOS, and `mobile: clickGesture` and `mobile: doubleClickGesture` on Android. With an `elementId` and `x` and `y`, they tap that far from the top left corner of the element; with only an `elementId`, its middle; with only `x` and `y`, that place on the screen.

## Swipe and scroll

`swipe()` swipes in the `scrollableElement`. Without one it swipes over the whole screen on iOS and in the first `android.widget.ScrollView` on Android, as with Appium:

```ts
await browser.swipe({ direction: 'left', scrollableElement: $('~Carousel') })
await browser.swipe()
await $('~WebdriverIO logo').scrollIntoView({ scrollableElement: $('~Swipe-screen') })
```

`direction` is the way the finger goes: `up`, the default, shows what is further down. `scrollIntoView()` swipes until the element is displayed, 10 times at most. `swipe()` also works with a start and an end point, `browser.swipe({ from: { x, y }, to: { x, y } })`. With both, they win over a `scrollableElement`, as in WebdriverIO.

:::info
The engine swipes with mobilecli itself, not with the actions of WebDriver. That differs from Appium in two ways:
- Without a `duration`, the finger moves at the speed mobilecli uses by default (about 0.1 s on iOS and 1 s on Android), not in the 1500 ms of WebdriverIO. Pass a `duration` for a slower swipe.
- After the swipe, the command waits until the screen holds still (2 s at most), not for a fixed 500 ms.
- `scrollIntoView()` returns as soon as the element is displayed. It has no pause of 1000 ms at the end, as WebdriverIO has: each swipe already waited until the screen held still.
- `scrollIntoView()` starts no swipe later than 5 s before the test timeout of the framework (`mochaOpts.timeout`, `jasmineOpts.defaultTimeoutInterval` or `cucumberOpts.timeout`, at least half of it), counted from the start of the command, and then fails with `Element not found before the test timeout`. A swipe on Android takes about 2.6 s, so a large `maxScrolls` could otherwise run past the test timeout, and keep swiping while the next test starts. WebdriverIO does not do this. The same goes for `tap()`, the swipe before `click()` on iOS and the scroll scripts below. A timeout set with `this.timeout()` in a test is not seen.
- On iOS, `scrollIntoView()` swipes toward the element: the UI tree of iOS also has the elements below and to the right of the screen, with their place, so the engine swipes up to an element below the screen and left to one to the right of it. mobilecli leaves out the elements above and to the left of the screen, so for those, and for an element that is not in the UI tree yet, the engine swipes in `direction`. With Appium, WebdriverIO always swipes in `direction`. On Android, a scrolled-away element is not in the UI tree, so the engine swipes in `direction`, as with Appium.
- On Android and iOS, `scrollIntoView()` swipes in one call of mobilecli (`device.io.scrollUntil`): after the first look, mobilecli looks for the element and swipes on the device, with the same swipes and the same matching, and on iOS toward the element as described above. That saves about 0.5 s a swipe. One call takes at most 100 swipes and 5 minutes; the swipes that are left go in the next call, so `maxScrolls` has no limit, as in WebdriverIO. With a mobilecli that does not have it yet, each swipe and each look is a call of its own. Two things differ from WebdriverIO:
  - The engine reads where the `scrollableElement` is once, before the first swipe. WebdriverIO reads it again before every swipe. That only matters when the list itself moves or changes size while it scrolls, such as under a header that collapses.
  - Strict mode checks the first look only. When more matching elements come onto the screen during the swipes, the engine takes the first one (or the one at the index of `$$()[index]`), where WebdriverIO throws its strict-mode error at the next look.
:::

To drag an element to another one, use `$('~drag-l1').dragAndDrop($('~drop-l1'))`. For another movement, use [`browser.action('pointer')`](/docs/api/browser/action). It plays the pointer as a finger on the screen, so end it with `up()`. A move to an element goes to the middle of the part of it that is on the screen, as with WebDriver, and first waits until the element is visible, enabled and no longer moving, as before a tap. Keys, a mouse wheel, mouse buttons and a finger that stays down after `perform()` are not supported, see [Not supported](/docs/mobile-testing/mobilecli/commands#not-supported).

## Pinch and zoom

`pinch()` brings two fingers together on the element and zooms out. `zoom()` spreads them apart and zooms in:

```ts
await $('~map').zoom()
await $('~map').pinch({ scale: 0.8, duration: 1000 })
```

`scale` is the size of the movement as a part of the element, from 0 to 1, and 0.5 by default. `duration` is how long the fingers move, from 500 to 10000 ms, and 1500 ms by default. Before the fingers touch the screen, the engine waits until the element is visible, enabled and no longer moving, as before a tap, and until at least a part of it is on the screen, so that both fingers touch the screen. On iOS the UI tree also has the elements that are scrolled away: the engine swipes such an element onto the screen first, as XCTest does with Appium. The same goes for a script with an `elementId`.

:::info
The engine pinches as UiAutomator2 does, on iOS too, with one two-finger gesture of mobilecli (`device.io.gesture`), not with the Appium script that WebdriverIO sends. The fingers move on the diagonal from the bottom left to the top right corner of the part of the element that is on the screen, inside a margin of 10% on each side. With `scale: 1` they go from the corners to the middle, or the other way. `pinch()` holds the fingers still for 250 ms before they lift, so that the map does not move on. On Android `scale` and `duration` mean the same as with Appium. On iOS Appium takes `scale` as a zoom factor and `duration` as a speed; with the engine they mean the same on iOS as on Android.
:::

The pinch scripts of Appium work as well, with their params, and pinch on the same diagonal:

```ts
// iOS (XCUITest)
await browser.execute('mobile: pinch', { elementId: await $('~map').elementId, scale: 2, velocity: 1 })
// Android (UiAutomator2)
await browser.execute('mobile: pinchOpenGesture', { elementId: await $('~map').elementId, percent: 0.5, speed: 1000 })
await browser.execute('mobile: pinchCloseGesture', { left: 0, top: 400, width: 1080, height: 1200, percent: 0.5 })
```

- `mobile: pinch`: `scale` is the zoom factor of XCUITest, the distance between the fingers at the end against the start. The fingers start or stop 30 points from the middle, so `scale: 2` moves each one 30 points, and they move at most to the corners of the element: a bigger factor zooms as far as the element allows. `velocity` is in scale factor per second, so `scale: 2, velocity: 1` takes a second. Without `elementId` it pinches in the middle of the screen, as XCUITest does on the app.
- `mobile: pinchOpenGesture` and `mobile: pinchCloseGesture`: as UiAutomator2, `percent` is the part of the way from the corners to the middle that the fingers move, as `scale` of `zoom()`, and `speed` is in pixels a second. An area of `left`, `top`, `width` and `height` is used without the margin. Without `speed` the fingers move 1000 times the density of the screen in pixels a second, as with Appium. The density comes from mobilecli (`device.info`); a mobilecli that does not give it yet counts as a density of 1, and the fingers move 1000 pixels a second, which on most phones is slower than with Appium.

## Gesture scripts

These gesture scripts of Appium work with `browser.execute()`, with their params:

| Script | Platform | mobilecli |
|---|---|---|
| `mobile: tap`, `mobile: doubleTap` | iOS | `device.io.tap`, `device.io.doubletap`, see [Tap](#tap) |
| `mobile: clickGesture`, `mobile: doubleClickGesture` | Android | `device.io.tap`, `device.io.doubletap`, see [Tap](#tap) |
| `mobile: pinch` | iOS | `device.io.gesture`, see [Pinch and zoom](#pinch-and-zoom) |
| `mobile: pinchOpenGesture`, `mobile: pinchCloseGesture` | Android | `device.io.gesture`, see [Pinch and zoom](#pinch-and-zoom) |
| `mobile: touchAndHold` | iOS | `device.io.longpress` |
| `mobile: longClickGesture` | Android | `device.io.longpress` |
| `mobile: twoFingerTap`, `mobile: tapWithNumberOfTaps`, `mobile: rotateElement` | iOS | `device.io.gesture` |
| `mobile: dragFromToWithVelocity` | iOS | `device.io.gesture` |
| `mobile: dragFromToForDuration` | iOS | `device.io.drag` |
| `mobile: dragGesture` | Android | `device.io.drag` |
| `mobile: swipe` | iOS | `device.io.swipe` |
| `mobile: swipeGesture`, `mobile: flingGesture` | Android | `device.io.swipe` |
| `mobile: scroll` with `direction` | iOS | `device.io.gesture` |
| `mobile: scrollGesture` | Android | `device.io.gesture` |
| `mobile: scroll` with `name` or `toVisible`, `mobile: scrollToElement` | iOS | as [`scrollIntoView()`](#swipe-and-scroll) |
| `mobile: scroll`, `mobile: scrollBackTo` | Android | as [`scrollIntoView()`](#swipe-and-scroll) |

```ts
// iOS (XCUITest)
await browser.execute('mobile: touchAndHold', { elementId: await $('~map').elementId, duration: 1.5 })
await browser.execute('mobile: dragFromToWithVelocity', {
    fromElementId: await $('~piece').elementId, toElementId: await $('~slot').elementId,
    pressDuration: 0.5, holdDuration: 0.1, velocity: 400
})
// Android (UiAutomator2)
await browser.execute('mobile: longClickGesture', { x: 500, y: 900, duration: 1000 })
await browser.execute('mobile: swipeGesture', { elementId: await $('~carousel').elementId, direction: 'left', percent: 0.75 })
```

- `mobile: touchAndHold`: `duration` is in seconds and needed, as with Appium. With an `elementId` and `x` and `y`, the finger presses that far from the top left corner of the element; with only an `elementId`, its middle; with only `x` and `y`, that place on the screen; with neither, the middle of the screen.
- `mobile: longClickGesture`: `duration` is in ms, 500 ms without it, as the docs of Appium say. An `elementId`, or `x` and `y`, or both, as with the tap scripts.
- `mobile: dragFromToWithVelocity`: the finger presses `pressDuration` seconds, moves at `velocity` points a second, holds `holdDuration` seconds and lifts, all in one gesture. It drags from the middle of `fromElementId` to the middle of `toElementId`, or from `fromX`, `fromY` to `toX`, `toY` on the screen. Differs from Appium: both elements have to be on the screen together. When the swipe that brings `toElementId` onto the screen takes `fromElementId` off it, the engine fails without a gesture. XCTest presses where `fromElementId` was before the swipe, and so drags whatever is there now.
- `mobile: swipeGesture`: as UiAutomator2, the finger starts at the edge of the element, 10% inside it, or at the edge of the area (`left`, `top`, `width`, `height`) without that margin, and moves `percent` of its width or height. `speed` is in pixels a second, 5000 times the density of the screen without it.
- `mobile: twoFingerTap` and `mobile: tapWithNumberOfTaps`: the fingers of one tap are 40 points apart on a horizontal line, touch for 50 ms, and the next tap comes 100 ms after the lift. XCTest does not say how it places and times them.
- `mobile: rotateElement`: the fingers start left and right of the middle, a quarter of the shortest side of the element away from it, and turn in steps of at most 15 degrees. A negative `rotation` turns clockwise, as in the docs of XCUITest.
- `mobile: dragFromToForDuration`: the finger presses `duration` seconds, then moves in 800 ms; XCTest does not say how long the move takes. With an `elementId` the places are from the top left corner of the element.
- `mobile: dragGesture`: the finger long-presses 600 ms before it moves, as UiAutomator2 with the default long-press timeout of Android (400 ms × 1.5), then moves at `speed`, 2500 times the density without it.
- `mobile: swipe`: the line of `browser.swipe()` on the element or the whole screen; XCTest does not say how far it swipes. `velocity` is in pixels a second.
- `mobile: scroll` with `direction` (iOS) and `mobile: scrollGesture` (Android): `down` shows what is further down, so the finger moves up, from the edge of the element without its margin. The finger holds still for 250 ms before it lifts, so that the content stops with it. On iOS `distance` is a part of the screen height (or width), 1 by default, at most the element, and the finger moves 400 points a second: faster, iOS flings the content on despite the hold. Without an element it scrolls the first element that scrolls, else the screen of the app under the middle of the screen.
- `mobile: scrollGesture` and `mobile: flingGesture` return whether the content can scroll further. UiAutomator2 hears from Android when the end is reached; mobilecli does not tell, so the engine looks at the screen before and after, and returns `false` when the content did not move: one gesture later than UiAutomator2.
- `mobile: scroll` with `name` or `toVisible`, `mobile: scrollToElement` (iOS), and `mobile: scroll` with a `strategy` and `mobile: scrollBackTo` (Android) swipe as `scrollIntoView()`, toward the element on iOS. On iOS they swipe in the nearest parent of the element that scrolls, else in the screen of the app it is in, at most 10 times. On Android in the element of `elementId`, else the first element that scrolls, at most `maxSwipes` times (30).
- `mobile: scrollBackTo` finds the element above and below the screen, as UiAutomator2: it first swipes back to the start of the list until the element is on the screen or the list does not move anymore, at most 30 times, and then forward, at most 30 times past the place where it started. UiAutomator2 flings back to the start; the engine swipes. Both passes stop before the test timeout, as [`scrollIntoView()`](#swipe-and-scroll), and then it fails with `no such element`.
- Differs from Appium: `name` of the iOS `mobile: scroll` and `selector` of the Android `mobile: scroll` find the first matching element on the whole screen, also outside the element of `elementId`. The engine swipes in that element, but stops as soon as a match is on the screen, also one outside it, and does not swipe at all when there is one already. XCUITest and UiAutomator2 only look inside the element. mobilecli looks for the element on the whole screen, so use a `name` or a `selector` that only the element you want matches.
- With an `elementId` the engine waits until the element is on the screen, visible, enabled and still, see [Waiting](/docs/mobile-testing/mobilecli/waiting). On iOS the tap, touch, pinch and drag scripts first swipe an element that is scrolled away onto the screen, as XCTest does with Appium; the swipe and scroll scripts swipe in their element, not to it.
- Not supported: `mobile: forcePress` (mobilecli has no pressure), `predicateString` of `mobile: scroll` (no predicate selectors), `fromStart` of the Android `mobile: scroll`, and the strategies of the Android `mobile: scroll` that the engine has no selectors for.
- The other `mobile:` scripts are not supported yet. A script of the other platform fails, as it does with Appium, and JavaScript can not run in a native app.

## Type and clear

| Command | What happens |
|---|---|
| `$('~input-email').setValue('test@webdriver.io')` | Replaces what is in the field with the text. |
| `$('~input-email').addValue('.nl')` | Adds the text to what is in the field. |
| `$('~input-email').clearValue()` | Empties the field, and fails if the field still has a value after that. |

Mobilecli types into the field that has the focus, so the engine taps the element first. An element that already has the focus is not tapped again: `addValue()` then adds the text where the cursor is. On iOS a tap on a field that has the focus would open the edit menu and lose the text. On iOS `setValue()`, `addValue()` and `clearValue()` first swipe a field that is scrolled away onto the screen, as `click()` does and as XCTest does with Appium. Only `string` and `number` values are supported. On an iOS picker wheel `setValue()` and `addValue()` turn the wheel instead, see [iOS picker wheels](#ios-picker-wheels).

With `{ mask: true }`, the text is replaced with `**MASKED**` in the logs and in the events for reporters, as with every protocol. Mobilecli still gets the real text:

```ts
await $('~input-password').setValue(process.env.PASSWORD!, { mask: true })
```

On iOS, mobilecli types the text key by key, 60 characters a second when the keyboard is up. You can type faster with `typingFrequency`, but above 60 characters can get lost, depending on how the app is built. A React Native text field whose value is set from JavaScript can lose the characters after the first one right after the app started ("Hello" becomes "Hlo"), where a native iOS text field kept up at four times that speed. Only type faster when your tests show that the app keeps up. If an app loses characters at 60, type slower with `typingFrequency` in the capability `mobilecli:options`, as with `appium:maxTypingFrequency` of Appium, see [Settings](/docs/mobile-testing/mobilecli/configuration#settings). Android sets the text without typing.

### Press keys

[`browser.keys()`](/docs/api/browser/keys) types text and presses keys in the field that has the focus, also with a modifier:

```ts
import { Key } from 'webdriverio'

await $('~input-email').click()
await browser.keys('Hello')                      // types the text
await browser.keys([Key.Shift, 'abc'])           // types "ABC"
await browser.keys([Key.Shift, '1'])             // types "!"
await browser.keys([Key.ArrowLeft, Key.Backspace])
await browser.keys([Key.Command, 'a'])           // selects all on iOS; use Key.Control on Android
await browser.keys(Key.Enter)
```

A modifier holds for every key after it in the same call, until `Key.NULL`. The engine types text with mobilecli, as `setValue()` does, and presses other keys with `device.io.keys`. It knows Backspace, Tab, Enter, Return, Escape, Space, Delete, the arrows, Home, End, Page Up, Page Down and F1 to F12, with Shift, Control, Alt and Command. Some keys work differently than with Appium:

- With only Shift held, the engine types the text: a letter as its capital, and a digit or punctuation as on a US keyboard (`!` for `1`, `:` for `;`), as the WebDriver spec says.
- `Key.Ctrl` is Command when the test runs on a Mac, as in WebdriverIO. Android does not select all with Command+A, so use `Key.Control` there.
- On iOS, Appium only types: it leaves out modifiers, arrows and function keys. The engine presses them.
- On Android a modifier only works with a to z, 0 to 9 and Space. iOS takes any character.
- `Key.Clear` empties the field on iOS only.
- Cancel, Help, Pause, Insert and Zenkaku/Hankaku are not supported.
- On iOS, `Key.Delete` (delete the character after the cursor) has no effect yet, and text fields do not react to Home and End.

A key that is not supported fails before anything is typed. Each key that is pressed takes about 0.3 s, so type text as text, not key by key.

## Pickers and dropdowns

iOS and Android show a list of options in a different way, so a test handles them in a different way:

| Platform | What opens | How to select a value |
|---|---|---|
| iOS | A picker wheel | `setValue()` on the wheel, then tap the button that closes it. |
| Android | A list | Tap the item with the right text. The list closes. |

The examples use the dropdown of the [WebdriverIO demo app](https://github.com/webdriverio/native-demo-app). On iOS only a tap on its chevron opens it.

### iOS picker wheels

Typing does not move a picker wheel on iOS. On an element of type `XCUIElementTypePickerWheel`, `setValue()` and `addValue()` turn the wheel to the value that you pass, as Appium does. The engine does not tap the wheel and does not open the keyboard.

```ts
await $('~dropdown-chevron').click()
await $('XCUIElementTypePickerWheel').setValue('Appium is awesome')
await $('~done_button').click()
```

The value is the text of a row of the wheel, as it is shown on the screen. If the wheel has no row with that text, the command fails.

A date picker has a wheel per column. `$$('XCUIElementTypePickerWheel')` finds them from left to right, so you set each wheel on its own:

```ts
const [month, day, year] = await $$('XCUIElementTypePickerWheel')
await month.setValue('March')
await day.setValue('14')
await year.setValue('2027')
```

### Android dropdowns

Android has no picker wheels: `setValue()` on a dropdown does not select a value. Tap the dropdown to open its list, then tap the item.

The items of a standard dropdown have no accessibility id, and they all have the same `resource-id` (`android:id/text1`). Only their text is different, so get all items by their class and compare `getText()`:

```ts
await $('~Dropdown').click()
await $('android.widget.ListView').waitForDisplayed()
const item = await $$('android.widget.CheckedTextView').find(
    async (option) => (await option.getText()) === 'Appium is awesome'
)
if (!item) {
    throw new Error('The dropdown has no item "Appium is awesome"')
}
await item.click()
```

A custom dropdown can use other classes, such as `android.widget.TextView` for its items. Its items can also have an accessibility id, and then `~` finds them. To see what your app uses, open the dropdown and look at the [page source](#page-source).

:::info
The UI tree only has the items that are on the screen. To select an item further down a long list, first [swipe](#swipe-and-scroll) in the list until it is there.
:::

### One test for both platforms

Check the platform in the test:

```ts
const value = 'Appium is awesome'

if (browser.isIOS) {
    await $('~dropdown-chevron').click()
    await $('XCUIElementTypePickerWheel').setValue(value)
    await $('~done_button').click()
} else {
    await $('~Dropdown').click()
    await $('android.widget.ListView').waitForDisplayed()
    const item = await $$('android.widget.CheckedTextView').find(
        async (option) => (await option.getText()) === value
    )
    if (!item) {
        throw new Error(`The dropdown has no item "${value}"`)
    }
    await item.click()
}
```

This also works with Appium.

## The keyboard

Typing opens the on-screen keyboard, and it stays open. Mobilecli leaves the keyboard out of the UI tree, so the engine can not see that an element is behind it: a tap on that element hits the keyboard. Close the keyboard before you tap an element that it may cover:

```ts
if (await browser.isKeyboardShown()) {
    await browser.hideKeyboard()
}
await $('~button-LOGIN').click()
```

`hideKeyboard()` takes no strategy: mobilecli decides how it closes the keyboard. It does nothing if no keyboard is open, and fails if the keyboard stays open. On a real iOS device it only works in an app that can be debugged.

## Read an element

| Command | Returns |
|---|---|
| `getText()` | The text of the element. If it has none, its label (the `content-desc` on Android). If it has none either, its value. |
| `getValue()` | The value of the element, for example what is typed in a field. An empty string if it has none. |
| `getLocation()`, `getSize()` | The place or size of the element, in points on iOS and in pixels on Android, as with Appium. They wait until the element is visible and on the screen, and never return the place of an element that can not be seen, see [Waiting and timeouts](/docs/mobile-testing/mobilecli/waiting). |
| `isDisplayed()` | Whether the element is on the screen and visible. `false` for an element that is not there. |
| `isEnabled()` | Whether the element is enabled. `false` for an element that is not there. |

:::info
`getText()` can return something else than with Appium, which returns the value before the label on iOS and never the `content-desc` on Android. Check `getText()` assertions when you move a suite from Appium.
:::

The matchers of `expect` that use these commands work too:

```ts
await expect($('~You are logged in!')).toHaveText('You are logged in!')
await expect($('~button-LOGIN')).toBeDisplayed()
await expect($('~button-LOGIN')).toBeEnabled()
```

## Read an attribute

`getAttribute(name)` returns what Appium returns, so a test that reads an attribute with Appium reads the same with the engine:

```ts
// Android: 'true' or 'false'
const checked = await $('~switch').getAttribute('checked')
// iOS: '1' or '0'
const value = await $('~switch').getAttribute('value')
```

Booleans are the strings `'true'` and `'false'`. A value that the element does not have is the string `'null'` on Android and `null` on iOS, as with Appium. It does not wait for the element to be visible.

| Platform | Supported attributes |
|---|---|
| Android | `checkable`, `checked`, `class`, `clickable`, `content-desc`, `displayed`, `enabled`, `focusable`, `focused`, `hint`, `long-clickable`, `package`, `password`, `resource-id`, `scrollable`, `selected`, `text`, `bounds`, and their aliases (`className`, `contentDescription`, `longClickable`, `resourceId`, `name`) |
| iOS | `type`, `name`, `label`, `value`, `placeholderValue`, `enabled`, `selected`, `focused`, `visible`, `rect`, and their `wd` aliases (`wdValue`) |

Other attributes fail. `hittable`, `accessible`, `traits`, `index`, `minValue` and `maxValue` on iOS are not in the UI tree of mobilecli: XCUITest reads them with an extra call for every element. On Android, `checkable`, `focusable`, `long-clickable`, `package`, `password`, `scrollable` and `displayed` need mobilecli 1.0.30 or later. `rect` on iOS can be 1 or 2 points smaller than with Appium.

## Page source

`browser.getPageSource()` returns the UI tree as mobilecli gives it, as a JSON string. It is not the XML that Appium returns:

```ts
const { elements } = JSON.parse(await browser.getPageSource())
// [{ type: 'Button', label: 'General', name: 'com.apple.settings.general', rect: { x: 16, y: 293, width: 370, height: 52 }, children: [...] }, ...]
```

Use it to find the labels and ids of the elements on a screen while you write a test.

## Next steps

- [Waiting and timeouts](/docs/mobile-testing/mobilecli/waiting): what each command waits for, and how long.
- [Supported commands](/docs/mobile-testing/mobilecli/commands): every command that works today.
