import { waitForReachableInView } from '../element/reachable.js'
import { act, getCenter, getScreenSize, isScrolledAway, readNode } from '../../screen.js'
import type { Session } from '../../types.js'
import type { ScrollIntoViewOptions } from './scrollIntoView.js'

/**
 * the options of `tap()` of WebdriverIO
 */
export interface TapOptions extends Pick<ScrollIntoViewOptions, 'direction' | 'maxScrolls' | 'scrollableElement'> {
    x?: number
    y?: number
}

/**
 * an element of WebdriverIO
 */
interface TapElement {
    elementId?: string
    click (): Promise<unknown>
    scrollIntoView (options: ScrollIntoViewOptions): Promise<unknown>
}

/**
 * The checks of `validateTapOptions` of WebdriverIO, with its errors
 */
export function validateTapOptions (options?: TapOptions) {
    if (!options) {
        return
    }
    if (typeof options !== 'object' || Array.isArray(options)) {
        throw new TypeError('Options must be an object.')
    }
    const { x, y, ...otherArgs } = options
    if ((x === undefined) !== (y === undefined)) {
        throw new TypeError(`If ${x !== undefined ? 'x' : 'y'} is set, then ${x !== undefined ? 'y' : 'x'} must also be set.`)
    }
    if (x !== undefined && y !== undefined && Object.keys(otherArgs).length > 0) {
        throw new TypeError(`If x and y are provided, no other arguments are allowed. Found: ${Object.keys(otherArgs).join(', ')}`)
    }
    const invalidCoordinates = []
    if (x !== undefined && x < 0) {
        invalidCoordinates.push('x')
    }
    if (y !== undefined && y < 0) {
        invalidCoordinates.push('y')
    }
    if (invalidCoordinates.length > 0) {
        throw new TypeError(`The ${invalidCoordinates.join(' and ')} value${invalidCoordinates.length > 1 ? 's' : ''} must be positive.`)
    }
}

/**
 * `$(selector).tap()` in a native app, as WebdriverIO does it:
 * - An element that WebdriverIO did not find, because it is not on the
 *   screen, is scrolled to first with `scrollIntoView()`, with the
 *   `direction`, `maxScrolls` and `scrollableElement` of the options.
 *   WebdriverIO does not wait for the element before `tap()`.
 * - On iOS also an element that is scrolled away: the UI tree of iOS has
 *   it, so WebdriverIO found it, but it is not on the screen (decided on
 *   2026-12-26, on purpose not as WebdriverIO, which then taps where the
 *   element is, outside the screen). See `isElementScrolledAway`.
 * - The errors of `scrollIntoView()` get the text of WebdriverIO: "not
 *   found within the automatic 'tap' scroll limit", and the one for a
 *   missing default scrollable element. The direction in the first one is
 *   "down" without a `direction`, as in WebdriverIO, although it scrolls up.
 * - `x` and `y` are checked, and then not used, as in WebdriverIO: it taps
 *   the element.
 * - The tap is `click()`: in the middle of the part of the element that is
 *   on the screen, once it is visible, enabled and not moving. WebdriverIO
 *   sends `mobile: clickGesture` with the element on Android, which taps
 *   its middle, and on iOS `mobile: tap` with `x: 0, y: 0`, which XCUITest
 *   takes as the top left corner of the element. The driver taps the middle
 *   on iOS too.
 * Mobilewright: `locator.tap()`. mobilecli: `device.io.tap`, and
 * `device.io.scrollUntil` or `device.io.swipe` to scroll
 */
export async function tapElement (session: Session, element: TapElement, options?: TapOptions) {
    validateTapOptions(options)
    try {
        if (!element.elementId || await isElementScrolledAway(session, element.elementId)) {
            throw new Error('no such element')
        }
        return await element.click()
    } catch (error) {
        const err = typeof error === 'string' ? new Error(error) : error as Error
        if (!err?.message?.includes('no such element')) {
            throw err
        }
        const scrollIntoViewOptions: ScrollIntoViewOptions = Object.fromEntries(
            Object.entries({
                direction: options?.direction,
                maxScrolls: options?.maxScrolls,
                scrollableElement: options?.scrollableElement
            }).filter(([, value]) => value !== undefined)
        )
        try {
            await element.scrollIntoView(scrollIntoViewOptions)
            return await element.click()
        } catch (scrollError) {
            throw getTapScrollError(typeof scrollError === 'string' ? new Error(scrollError) : scrollError as Error, scrollIntoViewOptions)
        }
    }
}

/**
 * Whether an element is in the UI tree of iOS, visible, but not on the
 * screen: scrolled away, see `isScrolledAway`. On Android such an element
 * is not in the tree. An element that is not visible is not scrolled to: a
 * scroll does not make it visible. An element that is not there anymore is
 * left to the tap, after which WebdriverIO finds it again.
 */
async function isElementScrolledAway (session: Session, elementId: string) {
    if (session.device.platform !== 'ios') {
        return false
    }
    try {
        return await isScrolledAway(session, await readNode(session, elementId))
    } catch {
        return false
    }
}

/**
 * the errors of `tap()` of WebdriverIO for an element that it could not
 * scroll to
 */
function getTapScrollError (err: Error, { direction, maxScrolls }: ScrollIntoViewOptions) {
    if (err?.message?.includes('Element not found within scroll limit of')) {
        return new Error(`Element not found within the automatic 'tap' scroll limit of ${maxScrolls || '10'} scrolls by scrolling "${direction || 'down'}". ` +
            `The 'tap' methods will automatically scroll if it can't find the element. It might be that 'direction|maxScrolls|scrollableElement' are not correct. You can change change them like this:

await elem.tap({
    direction: 'left' // possible options are: 'up|down|left|right'
    maxScrolls: 15,
    scrollableElement: $('#scrollable'),
});

                `)
    }
    if (err?.message?.includes('Default scrollable element')) {
        const scrollableElement = err.message.match(/Default scrollable element '(.*?)' was not found/)?.[1] || 'unknown-scrollable-element'
        return new Error(`The 'tap' method tried to automatically scroll to the element but couldn't find the default scrollable element. '${scrollableElement}' ` +
            `If needed you can provide a custom scrollable element, together with the 'direction' and the 'maxScrolls' like this:

await elem.tap({
    scrollableElement: $('#scrollable'),
});

                `)
    }
    return err
}

/**
 * an element of WebdriverIO for `doubleClick()`
 */
interface DoubleClickElement {
    elementId?: string
    waitForExist (): Promise<unknown>
}

/**
 * `$(selector).doubleClick()`: one `device.io.doubletap` (mobilecli 1.0.24
 * or later) in the middle of the part of the element that is on the screen,
 * once it is visible, enabled, not moving and on the screen (on iOS one
 * that is scrolled away is swiped there first, as XCTest does before
 * `doubleTap`, see `waitForReachableInView`). WebdriverIO sends two taps of a mouse as pointer actions,
 * 10 ms apart. mobilecli plays a pointer that goes down twice as two
 * fingers, which iOS takes as a tap with two fingers: Maps zooms out on it
 * instead of in.
 * Mobilewright: `locator.doubleTap()`. mobilecli: `device.io.doubletap`
 */
export async function doubleClickElement (session: Session, element: DoubleClickElement) {
    /**
     * A replaced command does not get the wait of WebdriverIO for an
     * element that is not on the screen yet. The wait command finds it and
     * gives the element its id.
     */
    if (!element.elementId) {
        await element.waitForExist()
    }
    const { x, y } = getCenter((await waitForReachableInView(session, element.elementId!)).inView)
    await act(session, 'device.io.doubletap', { x: Math.round(x), y: Math.round(y) })
}

/**
 * the params of a `mobile:` script, as an object
 */
type ScriptParams = Record<string, unknown>

type TapScript = 'tap' | 'doubleTap' | 'clickGesture' | 'doubleClickGesture' | 'touchAndHold' | 'longClickGesture'

const isNumber = (value: unknown): value is number => typeof value === 'number' && Number.isFinite(value)

/**
 * `x` and `y` of a tap script: both or none
 */
function getOffset (name: TapScript, { x, y }: ScriptParams): { x: number, y: number } | undefined {
    if (x === undefined && y === undefined) {
        return undefined
    }
    if (x === undefined || y === undefined) {
        throw new Error(`"mobile: ${name}" needs both x and y, or neither`)
    }
    if (!isNumber(x) || !isNumber(y)) {
        throw new Error(`The x and y of "mobile: ${name}" must be numbers, got ${JSON.stringify(x)} and ${JSON.stringify(y)}`)
    }
    return { x, y }
}

/**
 * the element of a `mobile:` script: `elementId`, or `element`, its name
 * before Appium 1.22
 */
function getElementId (name: TapScript, { elementId, element }: ScriptParams): string | undefined {
    const id = elementId ?? element
    if (id !== undefined && typeof id !== 'string') {
        throw new TypeError(`The elementId of "mobile: ${name}" must be the id of an element, got ${JSON.stringify(id)}`)
    }
    return id
}

/**
 * Where a tap script taps, as in XCUITest and UiAutomator2:
 * - an element with `x` and `y`: that far from its top left corner;
 * - an element without them: its middle, of the part that is on the
 *   screen, as a finger that goes to an element. The element has to be
 *   visible, enabled, not moving and on the screen first, also with `x`
 *   and `y`; on iOS one that is scrolled away is swiped there first, as
 *   XCTest does, see `waitForReachableInView`;
 * - `x` and `y` without an element: that place on the screen;
 * - neither: the middle of the screen, as XCUITest taps the app. Only for
 *   the scripts of iOS: UiAutomator2 needs an element, or `x` and `y`.
 */
async function getTapPoint (session: Session, name: TapScript, params: ScriptParams = {}) {
    const offset = getOffset(name, params)
    const elementId = getElementId(name, params)
    if (elementId) {
        const { node: { rect }, inView } = await waitForReachableInView(session, elementId)
        return offset ? { x: rect.x + offset.x, y: rect.y + offset.y } : getCenter(inView)
    }
    if (offset) {
        return offset
    }
    if (session.device.platform === 'android') {
        throw new Error(`"mobile: ${name}" needs an elementId, or x and y`)
    }
    const { width, height } = await getScreenSize(session)
    return { x: width / 2, y: height / 2 }
}

/**
 * `mobile: tap` of XCUITest and `mobile: clickGesture` of UiAutomator2:
 * one `device.io.tap`, see `getTapPoint` for where. WebdriverIO sends them
 * for `browser.tap({ x, y })`.
 * Mobilewright: `screen.tap()`. mobilecli: `device.io.tap`
 */
export async function mobileTap (session: Session, name: 'tap' | 'clickGesture', params?: ScriptParams) {
    const { x, y } = await getTapPoint(session, name, params)
    await act(session, 'device.io.tap', { x: Math.round(x), y: Math.round(y) })
    return null
}

/**
 * `mobile: doubleTap` of XCUITest and `mobile: doubleClickGesture` of
 * UiAutomator2: one `device.io.doubletap` (mobilecli 1.0.24 or later), see
 * `getTapPoint` for where.
 * Mobilewright: `screen.doubleTap()` and `locator.doubleTap()`, which send
 * two `device.io.tap`. mobilecli: `device.io.doubletap`
 */
export async function mobileDoubleTap (session: Session, name: 'doubleTap' | 'doubleClickGesture', params?: ScriptParams) {
    const { x, y } = await getTapPoint(session, name, params)
    await act(session, 'device.io.doubletap', { x: Math.round(x), y: Math.round(y) })
    return null
}

/**
 * the press of `mobile: longClickGesture` without `duration`, in ms, as
 * the docs of UiAutomator2 say
 */
const DEFAULT_LONG_CLICK_DURATION = 500

/**
 * `mobile: touchAndHold` of XCUITest and `mobile: longClickGesture` of
 * UiAutomator2: one `device.io.longpress`, see `getTapPoint` for where.
 * - `touchAndHold`: `duration` in seconds, which XCUITest needs.
 * - `longClickGesture`: `duration` in ms, 500 without it.
 * Mobilewright: `locator.longPress()`. mobilecli: `device.io.longpress`
 */
export async function mobileLongPress (session: Session, name: 'touchAndHold' | 'longClickGesture', params: ScriptParams = {}) {
    const { duration } = params
    let durationMs: number
    if (name === 'touchAndHold') {
        if (!isNumber(duration) || duration < 0) {
            throw new Error(`The 'duration' of "mobile: touchAndHold" must be a number of seconds, at least 0, got ${JSON.stringify(duration)}`)
        }
        durationMs = duration * 1000
    } else {
        if (duration !== undefined && (!isNumber(duration) || duration < 0)) {
            throw new Error(`The 'duration' of "mobile: longClickGesture" must be a number of ms, at least 0, got ${JSON.stringify(duration)}`)
        }
        durationMs = duration ?? DEFAULT_LONG_CLICK_DURATION
    }
    const { x, y } = await getTapPoint(session, name, params)
    await act(session, 'device.io.longpress', { x: Math.round(x), y: Math.round(y), duration: Math.round(durationMs) })
    return null
}
