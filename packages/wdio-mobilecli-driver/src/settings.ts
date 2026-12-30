import type { Capabilities } from '@wdio/types'

import { DEFAULT_SETTINGS, DEFAULT_WAIT_INTERVAL, DEFAULT_WAIT_TIMEOUT, PACKAGE_NAME } from './constants.js'
import type { Session, Settings, WaitOptions } from './types.js'

const SETTING_NAMES = ['actionTimeout', 'pollInterval', ...Object.keys(DEFAULT_SETTINGS), 'typingFrequency']

function isTime (value: unknown): value is number {
    return typeof value === 'number' && Number.isFinite(value) && value >= 0
}

/**
 * a speed in characters per second: mobilecli only takes whole numbers
 */
function isFrequency (value: unknown): value is number {
    return Number.isInteger(value) && (value as number) >= 1
}

/**
 * The settings of a session: the capability `mobilecli:options` on top of
 * the defaults. A setting that the driver does not know, or that is not a
 * time (`typingFrequency`: not a speed), fails the session, so that a typo
 * does not go unseen.
 */
export function getSettings (capabilities: WebdriverIO.Capabilities = {}): Settings {
    const options: Capabilities.MobilecliOptions = capabilities['mobilecli:options'] ?? {}
    if (typeof options !== 'object' || Array.isArray(options)) {
        throw new Error(`The capability "mobilecli:options" has to be an object, got: ${JSON.stringify(options)}`)
    }

    for (const [name, value] of Object.entries(options)) {
        if (!SETTING_NAMES.includes(name)) {
            throw new Error(
                `The capability "mobilecli:options" has the unknown setting "${name}". ` +
                `${PACKAGE_NAME} knows: ${SETTING_NAMES.join(', ')}.`
            )
        }
        if (name === 'typingFrequency') {
            if (!isFrequency(value)) {
                throw new Error(`The setting "typingFrequency" of the capability "mobilecli:options" has to be a whole number of 1 or more, got: ${JSON.stringify(value)}`)
            }
        } else if (!isTime(value)) {
            throw new Error(`The setting "${name}" of the capability "mobilecli:options" has to be a number of 0 or more, got: ${JSON.stringify(value)}`)
        }
    }
    return { ...DEFAULT_SETTINGS, ...options }
}

interface WaitSettings {
    waitforTimeout?: number
    waitforInterval?: number
}

/**
 * How long the commands of a session wait for their element, and how long
 * between two looks at the screen. The first of these that is set:
 * - the timeout: `browser.setTimeout({ implicit })`, `actionTimeout` of
 *   `mobilecli:options`, `waitforTimeout` of WebdriverIO
 * - the interval: `pollInterval` of `mobilecli:options`, `waitforInterval`
 *   of WebdriverIO
 * @param options  the options of the WebdriverIO session
 */
export function getWaitOptions (session: Pick<Session, 'settings' | 'timeouts'>, options: object = {}): WaitOptions {
    const { waitforTimeout, waitforInterval } = options as WaitSettings
    return {
        timeout: session.timeouts.implicit ?? session.settings.actionTimeout ??
            (typeof waitforTimeout === 'number' ? waitforTimeout : DEFAULT_WAIT_TIMEOUT),
        interval: session.settings.pollInterval ??
            (typeof waitforInterval === 'number' ? waitforInterval : DEFAULT_WAIT_INTERVAL)
    }
}

interface FrameworkSettings {
    framework?: string
    mochaOpts?: { timeout?: unknown }
    jasmineOpts?: { defaultTimeoutInterval?: unknown }
    cucumberOpts?: { timeout?: unknown }
}

/**
 * How long one test may take, from the config of its framework, which the
 * test runner gives the driver: `mochaOpts.timeout`,
 * `jasmineOpts.defaultTimeoutInterval` or `cucumberOpts.timeout` (of a
 * step), 10 s each by default in WebdriverIO. A command that can take
 * long stops before it, so that it fails with its own error, not with the
 * timeout of the framework while it goes on with the next test.
 * `this.timeout()` in a Mocha test is not seen.
 * @param options  the options of the WebdriverIO session
 * @return `undefined` without a framework, for a timeout that is off (0)
 *         or not a number of ms (`'2s'` of Mocha)
 */
export function getTestTimeout (options: object = {}): number | undefined {
    const { framework, mochaOpts, jasmineOpts, cucumberOpts } = options as FrameworkSettings
    const timeout = framework === 'mocha'
        ? mochaOpts?.timeout
        : framework === 'jasmine'
            ? jasmineOpts?.defaultTimeoutInterval
            : framework === 'cucumber' ? cucumberOpts?.timeout : undefined
    return typeof timeout === 'number' && timeout > 0 ? timeout : undefined
}
