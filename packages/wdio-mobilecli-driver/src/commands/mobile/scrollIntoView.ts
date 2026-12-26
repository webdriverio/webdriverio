import logger from '@wdio/logger'
import { getBrowserObject } from '@wdio/utils'

import { PACKAGE_NAME } from '../../constants.js'
import { getScreenSize } from '../../screen.js'
import type { TreeNode } from '../../tree.js'
import type { Session } from '../../types.js'
import type { SwipeOptions } from './swipe.js'

const log = logger(PACKAGE_NAME)

type Direction = NonNullable<SwipeOptions['direction']>

/**
 * the options of `scrollIntoView()` of WebdriverIO in a native app
 */
export interface ScrollIntoViewOptions extends Pick<SwipeOptions, 'direction' | 'duration' | 'percent' | 'scrollableElement'> {
    maxScrolls?: number
}

/**
 * an element of WebdriverIO, and the browser it belongs to
 */
export interface ScrollElement {
    elementId?: string
    isDisplayed (): Promise<boolean>
}

interface SwipeBrowser {
    swipe (options: SwipeOptions): Promise<unknown>
}

const DEFAULT_OPTIONS = { maxScrolls: 10, direction: 'up' } as const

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
 * Mobilewright: `locator.scrollIntoViewIfNeeded()`, which looks at the
 * screen and swipes the same way. mobilecli: `device.dump.ui`,
 * `device.io.swipe`
 */
export async function scrollIntoView (session: Session, element: ScrollElement, options?: ScrollIntoViewOptions | boolean) {
    const { maxScrolls, direction, duration, percent, scrollableElement } = {
        ...DEFAULT_OPTIONS,
        ...(typeof options === 'object' ? options : {})
    }
    const browser = getBrowserObject(element as never) as unknown as SwipeBrowser

    for (let scrolls = 0; scrolls < maxScrolls; scrolls++) {
        if (await isDisplayed(element)) {
            return
        }
        await browser.swipe({
            direction: await getDirectionToReveal(session, element) ?? direction,
            ...(duration ? { duration } : {}),
            ...(percent ? { percent } : {}),
            ...(scrollableElement ? { scrollableElement } : {})
        })
    }

    throw new Error(`Element not found within scroll limit of ${maxScrolls} scrolls by scrolling "${direction}". ` +
        `Are you sure the element is within the scrollable element or the direction is correct? You can change the scrollable element or direction like this:

await elem.scrollIntoView({
    direction: 'left' // possible options are: 'up|down|left|right'
    scrollableElement: $('#scrollable'),
});

        `)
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
 * element that is scrolled away is not in the tree. It uses what
 * `isDisplayed()` saw of the element right before, so it does not look at
 * the screen again. Up and down go first, as in Mobilewright, which only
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
