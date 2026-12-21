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
    'findElement',
    'findElements',
    'getPageSource',
    'getTimeouts',
    'getWindowHandle',
    'hideKeyboard',
    'isKeyboardShown',
    'setTimeouts',
    'elementClear',
    'elementClick',
    'elementSendKeys',
    'getElementAttribute',
    'getElementProperty',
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
    findElement: 'Only the strategies `accessibility id`, `id`, `class name`, and a `css selector` that is only a class, see [Selectors](/docs/mobile-testing/mobilecli/writing-tests#selectors).',
    findElements: 'Only the strategies `accessibility id`, `id`, `class name`, and a `css selector` that is only a class, see [Selectors](/docs/mobile-testing/mobilecli/writing-tests#selectors).',
    getElementAttribute: 'Not every attribute of Appium, see [Read an attribute](/docs/mobile-testing/mobilecli/writing-tests#read-an-attribute).',
    getElementProperty: 'Only the property `value`, other properties fail.',
    getTimeouts: 'Returns only `implicit`.',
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
        note: 'A tap in the middle of the element, without options.'
    },
    {
        scope: 'mobile',
        command: 'tap',
        usage: '$(selector).tap()',
        note: 'A tap in the middle of the element, without options. `browser.tap()` is not supported yet.'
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
