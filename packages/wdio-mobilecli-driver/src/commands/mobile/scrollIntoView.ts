import logger from '@wdio/logger'
import { getBrowserObject } from '@wdio/utils'

import { PACKAGE_NAME } from '../../constants.js'
import type { ElementQuery } from '../../elements.js'
import { RpcError } from '../../rpc.js'
import { act, getScreenSize } from '../../screen.js'
import type { TreeNode } from '../../tree.js'
import type { Session } from '../../types.js'
import { NO_SCROLL_VIEW_ERROR, checkDirection, getPercent, getSwipeArea, type SwipeOptions } from './swipe.js'

const log = logger(PACKAGE_NAME)

type Direction = NonNullable<SwipeOptions['direction']>

/**
 * the options of `scrollIntoView()` of WebdriverIO in a native app
 */
export interface ScrollIntoViewOptions extends Pick<SwipeOptions, 'direction' | 'duration' | 'percent' | 'scrollableElement'> {
    maxScrolls?: number
    /**
     * Not an option of WebdriverIO: stop once a swipe does not move the
     * screen anymore, at the end of the list. For `mobile: scrollBackTo`,
     * which first goes back to the start of the list.
     */
    stopAtEnd?: boolean
    /**
     * Not an option of WebdriverIO: the time, of `Date.now()`, after which
     * no swipe starts anymore. By default `getDeadline` of the start of the
     * command; `mobile: scrollBackTo` gives one for both its passes.
     */
    deadline?: number
    /**
     * Not an option of WebdriverIO: counts the swipes that were made, and
     * whether the deadline stopped them.
     */
    progress?: ScrollProgress
}

/**
 * the swipes of a `scrollIntoView()` so far
 */
export interface ScrollProgress {
    swipes: number
    outOfTime: boolean
}

/**
 * an element of WebdriverIO, and the browser it belongs to
 */
export interface ScrollElement {
    elementId?: string
    /**
     * the position in the elements of `$$()`, for an element of `$$()[index]`
     */
    index?: number
    isDisplayed (): Promise<boolean>
}

interface SwipeBrowser {
    swipe (options: SwipeOptions): Promise<unknown>
}

const DEFAULT_OPTIONS = { maxScrolls: 10, direction: 'up' } as const

const SCROLL_UNTIL = 'device.io.scrollUntil'

/**
 * the swipe of `device.io.swipe` without a duration, in ms
 */
const DEFAULT_SWIPE_DURATION = 1000

/**
 * What one swipe of `device.io.scrollUntil` may take on top of the move,
 * in ms: a wait until the screen stands still, and a look at an app that
 * is busy after the scroll. Settings of Android takes 1 to 3 s.
 */
const SCROLL_STEP_TIME = 10_000

/**
 * The most swipes and the longest time, in ms, that mobilecli takes for one
 * `device.io.scrollUntil`. WebdriverIO has no limit, so the swipes that are
 * left go in the next call.
 */
const SCROLL_UNTIL_MAX_SCROLLS = 100
const SCROLL_UNTIL_MAX_TIMEOUT = 300_000

/**
 * The time on top of the swipes for the call, in ms. More than what the
 * mobilecli server adds, so that the server tells why when it times out.
 */
const SCROLL_UNTIL_CALL_MARGIN = 100_000

/**
 * the answer of `device.io.scrollUntil`
 */
interface ScrollUntilResult {
    found: boolean
    scrolls: number
    endReached?: boolean
    noScrollArea?: boolean
    timedOut?: boolean
}

/**
 * How long before the test timeout the last swipe of a scroll may start,
 * in ms: about two swipes on Android, with the looks.
 */
export const TEST_TIMEOUT_MARGIN = 5000

/**
 * The time, of `Date.now()`, after which a scroll starts no swipe anymore:
 * the test timeout from now, without `TEST_TIMEOUT_MARGIN`, but at least
 * half of it, see `getTestTimeout`. An Android swipe takes about 2.6 s with
 * the looks, so many swipes can take longer than a test may, and the test
 * then fails with the timeout of its framework while the swipes go on in
 * the next test. The driver does not know when the test started, so a test
 * that spent time before still runs into its timeout.
 * @return `undefined` without a test timeout
 */
export function getDeadline ({ testTimeout }: Pick<Session, 'testTimeout'>) {
    return testTimeout === undefined
        ? undefined
        : Date.now() + Math.max(testTimeout - TEST_TIMEOUT_MARGIN, testTimeout / 2)
}

const TEST_TIMEOUT_ERROR = 'Element not found before the test timeout'

/**
 * whether the error is the one of `scrollIntoView()` for an element that
 * the swipes did not bring onto the screen, also before the test timeout
 */
export function isScrollLimitError (error: unknown) {
    const message = (error as Error | undefined)?.message ?? ''
    return message.startsWith('Element not found within scroll limit') || message.startsWith(TEST_TIMEOUT_ERROR)
}

/**
 * `$(selector).scrollIntoView()` in a native app: swipe until the element is
 * displayed, as WebdriverIO does it. The same loop, defaults, options and
 * error, with `isDisplayed()` and `browser.swipe()` of the driver:
 * - it looks whether the element is displayed, and swipes if it is not, at
 *   most `maxScrolls` times. After the last swipe it does not look again, as
 *   in WebdriverIO.
 * - `true`, `false` and the options of the web (`block`, `inline`) take the
 *   defaults, as in WebdriverIO.
 * - WebdriverIO pauses 1000 ms after the last swipe. The driver does not:
 *   `swipe()` already waited until the screen stands still.
 * - On iOS the UI tree also has the elements that are scrolled away, with
 *   their place. If the element is in it, the driver swipes the way that
 *   brings it onto the screen, as Mobilewright does, and `direction` is only
 *   for an element that is not in the tree. WebdriverIO always swipes in
 *   `direction`. See `getDirectionToReveal`.
 * - The first look is the one of WebdriverIO, and mobilecli does the rest
 *   in one call, on Android and iOS: it looks and swipes on the device, the
 *   same swipes over the same line, and the same matching as the driver. On
 *   iOS it also swipes toward an element in the tree. That saves the looks
 *   and waits in between (about 0.5 s a swipe). With a mobilecli, an agent
 *   or a device without it, the driver loops, see `scrollUntil`.
 * - Not in WebdriverIO: no swipe starts later than `TEST_TIMEOUT_MARGIN`
 *   before the test timeout, see `getDeadline`. Then it fails with an
 *   error that says so.
 * Mobilewright: `locator.scrollIntoViewIfNeeded()`, which looks at the
 * screen and swipes the same way. mobilecli: `device.dump.ui`,
 * `device.io.swipe`, `device.io.scrollUntil`
 */
export async function scrollIntoView (session: Session, element: ScrollElement, options?: ScrollIntoViewOptions | boolean) {
    const {
        maxScrolls, direction: optionDirection, duration, percent, scrollableElement, stopAtEnd,
        deadline = getDeadline(session), progress = { swipes: 0, outOfTime: false }
    } = {
        ...DEFAULT_OPTIONS,
        ...(typeof options === 'object' ? options : {})
    }
    /**
     * `{ direction: undefined }` scrolls up, as in WebdriverIO, where
     * `swipe()` takes `up` for it
     */
    const direction = optionDirection ?? DEFAULT_OPTIONS.direction
    const browser = getBrowserObject(element as never) as unknown as SwipeBrowser

    let looked = false
    if (maxScrolls > 0) {
        session.elements.forgetSearch()
        if (await isDisplayed(element)) {
            return
        }
        const askedBefore = session.unsupportedMethods?.has(SCROLL_UNTIL)
        const found = await scrollUntil(session, element, { maxScrolls, direction, duration, percent, scrollableElement, stopAtEnd, deadline, progress })
        if (found) {
            return
        }
        if (found === false) {
            throw new Error(getNotFoundMessage(session, progress, maxScrolls, direction))
        }
        // A call that mobilecli turned away forgot the screen, and with it
        // where the element is on iOS: then the loop looks again first.
        looked = askedBefore || !session.unsupportedMethods?.has(SCROLL_UNTIL)
    }

    for (let scrolls = 0; scrolls < maxScrolls; scrolls++) {
        if ((scrolls > 0 || !looked) && await isDisplayed(element)) {
            return
        }
        if (deadline !== undefined && Date.now() >= deadline) {
            if (progress) {
                progress.outOfTime = true
            }
            break
        }
        const before = stopAtEnd ? getLastLook(session) : undefined
        await browser.swipe({
            direction: await getDirectionToReveal(session, element) ?? direction,
            ...(duration ? { duration } : {}),
            ...(percent ? { percent } : {}),
            ...(scrollableElement ? { scrollableElement } : {})
        })
        if (progress) {
            progress.swipes++
        }
        // `swipe()` looked at the screen once it stood still
        if (before !== undefined && getLastLook(session) === before) {
            break
        }
    }

    throw new Error(getNotFoundMessage(session, progress, maxScrolls, direction))
}

/**
 * the error for an element that the swipes did not bring onto the screen:
 * the one of WebdriverIO, or the one for the test timeout
 */
function getNotFoundMessage (session: Session, { swipes, outOfTime }: ScrollProgress, maxScrolls: number, direction: string) {
    if (!outOfTime) {
        return getScrollLimitMessage(maxScrolls, direction)
    }
    return `${TEST_TIMEOUT_ERROR} of ${session.testTimeout}ms: stopped after ${swipes} of ${maxScrolls} scrolls by scrolling "${direction}", ` +
        `${TEST_TIMEOUT_MARGIN}ms before the timeout, so that the test does not time out while it scrolls`
}

/**
 * The last look at the screen as text, `undefined` without one: every
 * element with its place, size and texts. The texts count, as the rows of
 * a list can stay at their places with other texts. `ref` is left out, it
 * is only the position in the dump.
 */
function getLastLook (session: Session) {
    return session.lastDump && JSON.stringify(session.lastDump.tree, (key, value) => key === 'ref' ? undefined : value)
}

/**
 * the error of WebdriverIO for an element that the swipes did not bring
 * onto the screen
 */
function getScrollLimitMessage (maxScrolls: number, direction: string) {
    return `Element not found within scroll limit of ${maxScrolls} scrolls by scrolling "${direction}". ` +
        `Are you sure the element is within the scrollable element or the direction is correct? You can change the scrollable element or direction like this:

await elem.scrollIntoView({
    direction: 'left' // possible options are: 'up|down|left|right'
    scrollableElement: $('#scrollable'),
});

        `
}

/**
 * Swipe until the element is displayed, in calls of mobilecli: the loop of
 * `scrollIntoView()` after its first look, on the device. A call takes at
 * most 100 swipes and 5 minutes; the swipes that are left go in the next
 * call, which looks first, so there is still no look after the last swipe.
 * The element is the one of a registered id, or else the one that the first
 * look searched for: WebdriverIO gives no id to an element that is not on
 * the screen.
 * With `stopAtEnd` it also stops once a swipe did not move the list, and
 * with `deadline` when there is no time left: a call gets at most the time
 * that is left.
 * @return whether the element came onto the screen, `undefined` if mobilecli
 *         can not do it (an older version, a device without it) or the
 *         driver does not know the selector
 * @throws the errors of `swipe()` for a direction it does not know and for
 *         a screen without a scrollable element
 */
async function scrollUntil (
    session: Session,
    element: ScrollElement,
    { maxScrolls, direction, duration, percent, scrollableElement, stopAtEnd, deadline, progress }: Required<Pick<ScrollIntoViewOptions, 'maxScrolls' | 'direction'>> & ScrollIntoViewOptions
): Promise<boolean | undefined> {
    const query = getQuery(session, element)
    if (!query || session.unsupportedMethods?.has(SCROLL_UNTIL)) {
        return undefined
    }
    checkDirection(direction)
    const area = scrollableElement ? await getSwipeArea(session, scrollableElement) : undefined
    const swipeDuration = duration ? Math.round(duration) : undefined

    // WebdriverIO's loop swipes 3 times for 2.5
    const total = Math.ceil(maxScrolls)
    for (let left = total; left > 0;) {
        const scrolls = Math.min(left, SCROLL_UNTIL_MAX_SCROLLS)
        const timeLeft = deadline === undefined ? Infinity : Math.floor(deadline - Date.now())
        if (timeLeft <= 0) {
            if (progress) {
                progress.outOfTime = true
            }
            return false
        }
        const needed = Math.min(scrolls * ((swipeDuration || DEFAULT_SWIPE_DURATION) + SCROLL_STEP_TIME), SCROLL_UNTIL_MAX_TIMEOUT)
        const timeout = Math.min(needed, timeLeft)
        let result: ScrollUntilResult
        try {
            result = await act(session, SCROLL_UNTIL, {
                strategy: query.using,
                value: query.value,
                index: query.index,
                direction,
                maxScrolls: scrolls,
                percent: getPercent(percent || undefined),
                ...(swipeDuration ? { duration: swipeDuration } : {}),
                ...(area ? { area } : {}),
                ...(stopAtEnd ? { stopAtEnd } : {}),
                timeout
            }, timeout + SCROLL_UNTIL_CALL_MARGIN) as ScrollUntilResult
        } catch (error) {
            // only the first call can find that out: no swipe was made yet
            if (left < total || !isUnsupported(error)) {
                throw error
            }
            log.info(`mobilecli can not scroll until an element is displayed (${(error as Error).message}): swiping one call at a time`)
            session.unsupportedMethods = (session.unsupportedMethods ?? new Set()).add(SCROLL_UNTIL)
            return undefined
        }

        if (result.noScrollArea) {
            throw new Error(NO_SCROLL_VIEW_ERROR)
        }
        const made = result.found || result.endReached || result.timedOut ? result.scrolls : scrolls
        if (progress) {
            progress.swipes += made
        }
        if (result.found) {
            return true
        }
        if (stopAtEnd && result.endReached) {
            return false
        }
        if (made === 0) {
            // the time that was left was too short for a swipe
            if (timeout < needed) {
                if (progress) {
                    progress.outOfTime = true
                }
                return false
            }
            throw new Error(`Element not displayed: a scroll by scrolling "${direction}" took longer than ${timeout}ms`)
        }
        left -= made
    }
    return false
}

/**
 * How the driver finds the element, `undefined` if it does not know. An
 * element without an id takes the selector of the only find of its first
 * look; with more finds, such as of a hook, the swipe loop is used, which
 * looks at the element itself.
 */
function getQuery (session: Session, { elementId, index }: ScrollElement): ElementQuery | undefined {
    if (elementId) {
        try {
            return session.elements.getQuery(elementId)
        } catch {
            return undefined
        }
    }
    const search = session.elements.onlySearch
    return search && { ...search, index: index ?? 0 }
}

/**
 * An older mobilecli does not know the method. A device that can not do
 * it, such as a remote device, says so.
 */
function isUnsupported (error: unknown) {
    return error instanceof RpcError && (error.code === -32601 || error.message.includes('scroll until is not supported'))
}

/**
 * `isDisplayed()`, where an error is `false`, as in WebdriverIO: only a
 * strict-mode error is thrown, as scrolling further does not change it
 */
async function isDisplayed (element: ScrollElement) {
    try {
        return await element.isDisplayed()
    } catch (error) {
        if ((error as Error)?.name === 'StrictSelectorError') {
            throw error
        }
        return false
    }
}

/**
 * The way to swipe that brings an element that is scrolled away onto the
 * screen, from where it is in the UI tree, on iOS only: on Android an
 * element that is scrolled away is not in the tree. Only for the loop of
 * the driver: `device.io.scrollUntil` does the same on the device. It
 * uses what `isDisplayed()` saw of the element right before, so it does
 * not look at the screen again. Up and down go first, as in Mobilewright, which only
 * swipes up or down. A finger that swipes up shows what is further down.
 * mobilecli leaves the elements above and to the left of the screen out
 * of the tree today (also one that is only partly above it), so down and
 * right are for when it keeps them.
 * @return `undefined` if the driver does not know where the element is
 */
export async function getDirectionToReveal (session: Session, { elementId }: ScrollElement): Promise<Direction | undefined> {
    if (session.device.platform !== 'ios' || !elementId) {
        return undefined
    }
    /**
     * Without an age limit: the look of `isDisplayed()` can be older than
     * `screenFreshTime` when it also read the size of the screen, and with
     * `screenFreshTime` 0 it always is. The driver forgets what it saw when
     * it does something on the screen, so this is the look after the last
     * swipe.
     */
    const node = session.elements.getObservation(elementId, Infinity)?.node
    if (!node) {
        return undefined
    }
    const direction = await getDirection(session, node.rect)
    if (direction) {
        log.info(`The element is ${direction === 'up' ? 'below' : direction === 'down' ? 'above' : `to the ${direction === 'left' ? 'right' : 'left'} of`} the screen: swiping ${direction}`)
    }
    return direction
}

async function getDirection (session: Session, { x, y, width, height }: TreeNode['rect']): Promise<Direction | undefined> {
    if (y + height <= 0) {
        return 'down'
    }
    const screen = await getScreenSize(session)
    if (y >= screen.height) {
        return 'up'
    }
    if (x >= screen.width) {
        return 'left'
    }
    if (x + width <= 0) {
        return 'right'
    }
    return undefined
}
