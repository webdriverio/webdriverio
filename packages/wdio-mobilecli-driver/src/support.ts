/**
 * What the driver supports, for the docs. The docs generator in
 * `infra/docs` reads this file to add the line "Mobilecli engine (beta):
 * supported" or "not supported yet" to the API pages, and to build the
 * table of supported commands on webdriver.io. Change it together with the
 * commands of the driver.
 *
 * This file has no imports, so the docs generator can read it without
 * loading the driver.
 */

/**
 * The WebDriver and Appium protocol commands that the driver implements:
 * the keys of `BROWSER_COMMANDS` and `ELEMENT_COMMANDS` in
 * `commands/index.ts`. A test checks that both lists are the same.
 */
export const SUPPORTED_PROTOCOL_COMMANDS: readonly string[] = [
    'deleteSession',
    'executeScript',
    'findElement',
    'findElements',
    'getPageSource',
    'getTimeouts',
    'getWindowHandle',
    'hideKeyboard',
    'isKeyboardShown',
    'performActions',
    'releaseActions',
    'setTimeouts',
    'elementClear',
    'elementClick',
    'elementSendKeys',
    'getElementAttribute',
    'getElementProperty',
    'getElementRect',
    'getElementText',
    'isElementDisplayed',
    'isElementEnabled'
]

/**
 * What a protocol command of `SUPPORTED_PROTOCOL_COMMANDS` does not do, for
 * its line on the page of its protocol (Markdown). A test uses these
 * commands through WebdriverIO commands, so they are not in the table of
 * supported commands. A command in `SUPPORTED_COMMANDS` has its note there.
 */
export const PROTOCOL_COMMAND_NOTES: Readonly<Record<string, string>> = {
    executeScript: 'Only the gesture scripts of Appium, see [Gesture scripts](/docs/mobile-testing/mobilecli/writing-tests#gesture-scripts). JavaScript can not run in a native app.',
    findElement: 'Only the strategies `accessibility id`, `id`, `class name`, and a `css selector` that is only a class, see [Selectors](/docs/mobile-testing/mobilecli/writing-tests#selectors).',
    findElements: 'Only the strategies `accessibility id`, `id`, `class name`, and a `css selector` that is only a class, see [Selectors](/docs/mobile-testing/mobilecli/writing-tests#selectors).',
    getElementAttribute: 'Not every attribute of Appium, see [Read an attribute](/docs/mobile-testing/mobilecli/writing-tests#read-an-attribute).',
    getElementProperty: 'Only the property `value`, other properties fail.',
    getElementRect: 'Waits until the element is visible and on the screen, see [Waiting and timeouts](/docs/mobile-testing/mobilecli/waiting).',
    getTimeouts: 'Returns only `implicit`.',
    performActions: 'Only actions of the type `pointer`, played as fingers on the screen: no `key` actions (use `browser.keys()`), no `wheel` actions and no mouse buttons. Every finger has to lift at the end. A move to an element waits until it is visible, enabled, not moving and on the screen. See [Not supported](/docs/mobile-testing/mobilecli/commands#not-supported).',
    releaseActions: 'Does nothing: every finger lifts at the end of `performActions`, so nothing stays pressed.',
    setTimeouts: 'Only `implicit` has an effect, see [Timeouts](/docs/mobile-testing/mobilecli/waiting#timeouts). `pageLoad` and `script` are ignored.'
}

/**
 * Where a command is documented: a WebdriverIO command scope
 * (`/docs/api/<scope>/<command>`) or a protocol page
 * (`/docs/api/<protocol>#<command>`).
 */
export type SupportScope = 'browser' | 'element' | 'mobile' | 'webdriver' | 'appium'

export interface SupportedCommand {
    scope: SupportScope
    command: string
    /**
     * how a test calls the command, if it is not `browser.<command>()` or
     * `$(selector).<command>()`
     */
    usage?: string
    /**
     * what works and what does not, shown on the API page of the command and
     * in the table of supported commands (Markdown)
     */
    note?: string
}

/**
 * The commands that a test can use with the driver, in the order of the
 * table of supported commands. A WebdriverIO command is listed when it was
 * checked with the driver, not because the protocol commands it uses are
 * supported.
 */
export const SUPPORTED_COMMANDS: readonly SupportedCommand[] = [
    {
        scope: 'browser',
        command: '$',
        usage: '$(selector)',
        note: 'Accessibility id (`~`), id (`id=`), class name (`android.widget.Button`) and a class sent as a css selector (`android.webkit.WebView`), see [Selectors](/docs/mobile-testing/mobilecli/writing-tests#selectors).'
    },
    {
        scope: 'browser',
        command: '$$',
        usage: '$$(selector)',
        note: 'Accessibility id (`~`), id (`id=`), class name (`android.widget.Button`) and a class sent as a css selector (`android.webkit.WebView`), see [Selectors](/docs/mobile-testing/mobilecli/writing-tests#selectors).'
    },
    {
        scope: 'element',
        command: 'click',
        note: 'A tap in the middle of the element, or at another place with `{ x, y }`. `{ duration }` holds the finger down. On iOS an element that is scrolled away is swiped onto the screen first, without options. The option `button` is not supported.'
    },
    {
        scope: 'mobile',
        command: 'longPress',
        usage: '$(selector).longPress()'
    },
    {
        scope: 'mobile',
        command: 'tap',
        note: 'A tap in the middle of the element, after a scroll to an element that WebdriverIO did not find, or on iOS one that is scrolled away, with the options `direction`, `maxScrolls` and `scrollableElement`. `browser.tap({ x, y })` taps that place on the screen. See [Tap](/docs/mobile-testing/mobilecli/writing-tests#tap).'
    },
    {
        scope: 'element',
        command: 'doubleClick',
        note: 'One `device.io.doubletap` in the middle of the element (mobilecli 1.0.24 or later). On iOS an element that is scrolled away is swiped onto the screen first, see [Tap](/docs/mobile-testing/mobilecli/writing-tests#tap).'
    },
    {
        scope: 'mobile',
        command: 'swipe',
        note: 'One `device.io.swipe`. Without a `duration` the finger moves at the speed of mobilecli, see [Swipe and scroll](/docs/mobile-testing/mobilecli/writing-tests#swipe-and-scroll).'
    },
    {
        scope: 'element',
        command: 'scrollIntoView',
        note: 'Swipes until the element is displayed, without the pause of 1000 ms at the end: in one `device.io.scrollUntil` on Android and iOS, on iOS toward the element. See [Swipe and scroll](/docs/mobile-testing/mobilecli/writing-tests#swipe-and-scroll).'
    },
    {
        scope: 'element',
        command: 'dragAndDrop'
    },
    {
        scope: 'mobile',
        command: 'pinch',
        usage: '$(selector).pinch()',
        note: 'One two-finger `device.io.gesture` on the diagonal of the element, as UiAutomator2, also on iOS. `scale` is the size of the pinch as a part of the element, also on iOS, and `duration` is how long the fingers move, see [Pinch and zoom](/docs/mobile-testing/mobilecli/writing-tests#pinch-and-zoom).'
    },
    {
        scope: 'mobile',
        command: 'zoom',
        usage: '$(selector).zoom()',
        note: 'One two-finger `device.io.gesture` on the diagonal of the element, as UiAutomator2, also on iOS. `scale` is the size of the zoom as a part of the element, also on iOS, and `duration` is how long the fingers move, see [Pinch and zoom](/docs/mobile-testing/mobilecli/writing-tests#pinch-and-zoom).'
    },
    {
        scope: 'browser',
        command: 'execute',
        usage: "browser.execute('mobile: pinch', params)",
        note: 'Only the gesture scripts of Appium, with their params: `mobile: tap`, `mobile: doubleTap`, `mobile: twoFingerTap`, `mobile: tapWithNumberOfTaps`, `mobile: touchAndHold`, `mobile: pinch`, `mobile: rotateElement`, `mobile: dragFromToWithVelocity`, `mobile: dragFromToForDuration`, `mobile: swipe`, `mobile: scroll` and `mobile: scrollToElement` on iOS, and `mobile: clickGesture`, `mobile: doubleClickGesture`, `mobile: longClickGesture`, `mobile: pinchOpenGesture`, `mobile: pinchCloseGesture`, `mobile: dragGesture`, `mobile: swipeGesture`, `mobile: flingGesture`, `mobile: scrollGesture`, `mobile: scroll` and `mobile: scrollBackTo` on Android, see [Gesture scripts](/docs/mobile-testing/mobilecli/writing-tests#gesture-scripts). JavaScript can not run in a native app.'
    },
    {
        scope: 'browser',
        command: 'action',
        usage: "browser.action('pointer')",
        note: 'Only `pointer`, played as a finger on the screen. No `key` or `wheel` actions, no mouse buttons, and the finger has to go `up()` at the end, see [Not supported](/docs/mobile-testing/mobilecli/commands#not-supported).'
    },
    {
        scope: 'browser',
        command: 'keys',
        note: 'Text and keys, also with Shift, Control, Alt and Command, see [Press keys](/docs/mobile-testing/mobilecli/writing-tests#press-keys). Not every key of WebDriver.'
    },
    {
        scope: 'element',
        command: 'setValue',
        note: '`string` and `number` values. `{ mask: true }` works. On an iOS picker wheel it turns the wheel to the value, see [iOS picker wheels](/docs/mobile-testing/mobilecli/writing-tests#ios-picker-wheels).'
    },
    {
        scope: 'element',
        command: 'addValue',
        note: '`string` and `number` values. `{ mask: true }` works. On an iOS picker wheel it turns the wheel to the value, see [iOS picker wheels](/docs/mobile-testing/mobilecli/writing-tests#ios-picker-wheels).'
    },
    {
        scope: 'element',
        command: 'clearValue'
    },
    {
        scope: 'element',
        command: 'getText',
        note: 'The text, else the label, else the value, see [Read an element](/docs/mobile-testing/mobilecli/writing-tests#read-an-element).'
    },
    {
        scope: 'element',
        command: 'getValue',
        note: 'See [Read an element](/docs/mobile-testing/mobilecli/writing-tests#read-an-element).'
    },
    {
        scope: 'element',
        command: 'getAttribute',
        note: 'Returns what Appium returns, and does not wait. Not every attribute of Appium, see [Read an attribute](/docs/mobile-testing/mobilecli/writing-tests#read-an-attribute).'
    },
    {
        scope: 'element',
        command: 'getLocation',
        note: 'In points on iOS and in pixels on Android, as with Appium. Waits until the element is visible and on the screen.'
    },
    {
        scope: 'element',
        command: 'isDisplayed',
        note: 'Does not wait.'
    },
    {
        scope: 'element',
        command: 'isEnabled',
        note: 'Does not wait.'
    },
    {
        scope: 'element',
        command: 'waitForExist',
        note: 'Also with `reverse: true`.'
    },
    {
        scope: 'element',
        command: 'waitForDisplayed',
        note: 'Also with `reverse: true`.'
    },
    {
        scope: 'element',
        command: 'waitForEnabled',
        note: 'Also with `reverse: true`.'
    },
    {
        scope: 'appium',
        command: 'hideKeyboard',
        note: 'Takes no strategy.'
    },
    {
        scope: 'appium',
        command: 'isKeyboardShown'
    },
    {
        scope: 'webdriver',
        command: 'getPageSource',
        note: 'Returns JSON, not XML.'
    },
    {
        scope: 'browser',
        command: 'setTimeout',
        note: 'Only `implicit`, which sets the timeout of the engine, see [Timeouts](/docs/mobile-testing/mobilecli/waiting#timeouts).'
    }
]
