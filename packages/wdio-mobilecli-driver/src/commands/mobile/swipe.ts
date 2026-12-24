import logger from '@wdio/logger'

import { PACKAGE_NAME } from '../../constants.js'
import { act, dumpUI, getScreenSize, waitForStillScreen, waitForVisible } from '../../screen.js'
import { findNodes } from '../../tree.js'
import type { Session } from '../../types.js'

const log = logger(PACKAGE_NAME)

type Direction = 'up' | 'down' | 'left' | 'right'

interface Point {
    x: number
    y: number
}

interface Rect extends Point {
    width: number
    height: number
}

/**
 * an element of WebdriverIO, or the promise of one (`$(selector)`)
 */
interface ScrollableElement {
    elementId?: string
    waitForExist (): Promise<unknown>
}

/**
 * the options of `swipe()` of WebdriverIO
 */
export interface SwipeOptions {
    direction?: Direction
    duration?: number
    percent?: number
    scrollableElement?: ScrollableElement | PromiseLike<ScrollableElement>
    from?: Point
    to?: Point
}

const DEFAULT_DIRECTION: Direction = 'up'
const DEFAULT_PERCENT = 0.95
const DIRECTIONS: readonly string[] = ['up', 'down', 'left', 'right']

/**
 * the error of WebdriverIO for an Android screen without the default
 * scrollable element
 */
export const NO_SCROLL_VIEW_ERROR = 'Default scrollable element \'//android.widget.ScrollView\' was not found. ' +
    'Our advice is to provide a scrollable element like this:\n\n' +
    'await browser.swipe({ scrollableElement: $(\'#scrollable\') });'

/**
 * the error of WebdriverIO for a direction it does not know
 */
export function checkDirection (direction: string) {
    if (!DIRECTIONS.includes(direction)) {
        throw new Error(`Unknown direction: ${direction}`)
    }
}

/**
 * the part of the scrollable element to swipe over, as WebdriverIO takes it
 */
export function getPercent (percent?: number) {
    if (percent === undefined) {
        return DEFAULT_PERCENT
    }
    if (isNaN(percent)) {
        log.warn('The percentage to swipe should be a number.')
        return DEFAULT_PERCENT
    }
    if (percent < 0 || percent > 1) {
        log.warn('The percentage to swipe should be a number between 0 and 1.')
        return DEFAULT_PERCENT
    }
    return percent
}

/**
 * Where to swipe: the scrollable element, else what WebdriverIO takes for
 * it. That is the app on iOS (`XCUIElementTypeApplication`), which is the
 * whole screen, and the first `android.widget.ScrollView` on Android.
 */
export async function getSwipeArea (session: Session, scrollableElement?: SwipeOptions['scrollableElement']): Promise<Rect> {
    if (scrollableElement) {
        const element = await scrollableElement
        /**
         * A replaced command does not get the wait of WebdriverIO for an
         * element that is not on the screen yet. The wait command finds it
         * and gives the element its id.
         */
        if (!element.elementId) {
            await element.waitForExist()
        }
        const { rect } = await waitForVisible(session, element.elementId!)
        return rect
    }

    if (session.device.platform === 'ios') {
        const { width, height } = await getScreenSize(session)
        return { x: 0, y: 0, width, height }
    }

    const [scrollView] = findNodes((await dumpUI(session)).elements, 'android', 'class name', 'android.widget.ScrollView')
    if (!scrollView) {
        throw new Error(NO_SCROLL_VIEW_ERROR)
    }
    return scrollView.rect
}

/**
 * From where to where the finger goes, the same as `swipe()` of WebdriverIO:
 * through the middle of the area, and a part of it, so that it does not
 * start at the edge of the screen
 */
function getSwipeLine ({ x, y, width, height }: Rect, direction: Direction, percent: number): { from: Point, to: Point } {
    const verticalOffset = height - height * percent
    const horizontalOffset = width - width * percent
    const top = { x: Math.round(x + width / 2), y: Math.round(y + verticalOffset / 2) }
    const right = { x: Math.round(x + width - horizontalOffset / 2), y: Math.round(y + height / 2) }
    const bottom = { x: Math.round(x + width / 2), y: Math.round(y + height - verticalOffset / 2) }
    const left = { x: Math.round(x + horizontalOffset / 2), y: Math.round(y + height / 2) }

    switch (direction) {
    case 'down':
        return { from: top, to: bottom }
    case 'left':
        return { from: right, to: left }
    case 'right':
        return { from: left, to: right }
    case 'up':
        return { from: bottom, to: top }
    default:
        throw new Error(`Unknown direction: ${direction}`)
    }
}

/**
 * `browser.swipe()`, and with it `scrollIntoView()`: one `device.io.swipe`
 * in place of the actions of the WebDriver protocol that WebdriverIO sends.
 * - Without `duration` mobilecli takes its own time for the move, which is
 *   shorter than the 1500 ms of WebdriverIO.
 * - In place of the pause of 500 ms of WebdriverIO after the swipe it
 *   waits until the screen stands still.
 * - `from` and `to` win when both are given, also over a
 *   `scrollableElement`, as in WebdriverIO, which warns that they are
 *   ignored.
 * Mobilewright: `screen.swipe()`. mobilecli: `device.io.swipe`
 */
export async function swipe (session: Session, options: SwipeOptions = {}) {
    const { scrollableElement, direction = DEFAULT_DIRECTION, duration, percent } = options
    let { from, to } = options

    if (scrollableElement && (from || to)) {
        log.warn('`scrollableElement` is provided, so `from` and `to` will be ignored.')
    }
    if (!from || !to) {
        const area = await getSwipeArea(session, scrollableElement)
        ;({ from, to } = getSwipeLine(area, direction, getPercent(percent)))
    }

    await act(session, 'device.io.swipe', {
        x1: Math.round(from.x),
        y1: Math.round(from.y),
        x2: Math.round(to.x),
        y2: Math.round(to.y),
        ...(duration ? { duration: Math.round(duration) } : {})
    })
    await waitForStillScreen(session)
}
