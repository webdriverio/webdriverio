import logger from '@wdio/logger'

import { PACKAGE_NAME } from '../../constants.js'
import { act, dumpUI, getInViewRect, getScreenSize, waitForActionable, waitForStillScreen, waitForVisible } from '../../screen.js'
import { findNodes } from '../../tree.js'
import type { Session } from '../../types.js'

const log = logger(PACKAGE_NAME)

export type Direction = 'up' | 'down' | 'left' | 'right'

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
export const DEFAULT_PERCENT = 0.95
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
export function getSwipeLine ({ x, y, width, height }: Rect, direction: Direction, percent: number): { from: Point, to: Point } {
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

/**
 * The margin of UiAutomator2 inside an element, as a part of its width and
 * height on each side: `DEFAULT_GESTURE_MARGIN_PERCENT` of `UiObject2`.
 * A gesture on an element stays out of its edges.
 */
export const GESTURE_MARGIN = 0.1

/**
 * an area of the screen in whole pixels, as a `Rect` of Android
 */
export interface GestureArea {
    left: number
    top: number
    right: number
    bottom: number
}

/**
 * The part of an element that is on the screen, without the margins of
 * UiAutomator2, as `getVisibleBoundsForGestures` of `UiObject2`. The
 * element has to be visible, enabled and not moving first, as for every
 * finger that goes to an element.
 */
export async function getGestureArea (session: Session, elementId: string): Promise<GestureArea> {
    const { rect } = await waitForActionable(session, elementId)
    return withGestureMargins(await getInViewRect(session, rect) ?? rect)
}

/**
 * a part of the screen in whole pixels, without the margins of
 * UiAutomator2 on each side
 */
export function withGestureMargins ({ x, y, width, height }: { x: number, y: number, width: number, height: number }): GestureArea {
    const left = Math.round(x)
    const top = Math.round(y)
    const right = Math.round(x + width)
    const bottom = Math.round(y + height)
    const marginX = Math.trunc((right - left) * GESTURE_MARGIN)
    const marginY = Math.trunc((bottom - top) * GESTURE_MARGIN)
    return { left: left + marginX, top: top + marginY, right: right - marginX, bottom: bottom - marginY }
}

/**
 * The speed of `mobile: swipeGesture` without `speed`, in dp a second: the
 * pixels a second are this times the density of the screen, as
 * `DEFAULT_SWIPE_SPEED` of `UiObject2`. A mobilecli that does not give the
 * density counts as a density of 1.
 */
export const DEFAULT_SWIPE_GESTURE_SPEED = 5000

const isNumber = (value: unknown): value is number => typeof value === 'number' && Number.isFinite(value)

/**
 * `mobile: swipeGesture` of UiAutomator2 (Android): one `device.io.swipe`
 * as `swipeRect` of UiAutomator, in the area of the element or of `left`,
 * `top`, `width` and `height`.
 * - The finger starts at the edge of the area, in the middle of it, and
 *   moves `percent` of the area in `direction`: `up` starts at the bottom.
 * - The area of an element is the part of it that is on the screen,
 *   without a margin of 10% on each side, as in UiAutomator2. An area of
 *   `left`, `top`, `width` and `height` is used as it is, without a wait.
 * - `speed` is in pixels a second, 5000 times the density of the screen
 *   without it, see `DEFAULT_SWIPE_GESTURE_SPEED`.
 * Mobilewright: `screen.swipe()`. mobilecli: `device.io.swipe`
 */
export async function mobileSwipeGesture (session: Session, params: Record<string, unknown> = {}) {
    const name = 'mobile: swipeGesture'
    const { percent } = params
    const direction = getScriptDirection(name, params.direction)
    if (!isNumber(percent) || percent <= 0 || percent > 1) {
        throw new Error(`The 'percent' of "${name}" must be a number above 0 and at most 1, got ${JSON.stringify(percent)}`)
    }
    const speed = getScriptSpeed(session, name, params.speed, DEFAULT_SWIPE_GESTURE_SPEED)
    const area = await getScriptArea(session, name, params)
    const { from, to } = getSwipeRectLine(area, direction, percent)

    await act(session, 'device.io.swipe', { x1: from.x, y1: from.y, x2: to.x, y2: to.y, duration: getMoveDuration(from, to, speed) })
    return null
}

/**
 * The `direction` of a gesture script of UiAutomator2, in any case, as
 * UiAutomator2 takes it
 */
export function getScriptDirection (name: string, value: unknown): Direction {
    const direction = typeof value === 'string' ? value.toLowerCase() : value
    if (typeof direction !== 'string' || !DIRECTIONS.includes(direction)) {
        throw new Error(`The 'direction' of "${name}" must be up, down, left or right, got ${JSON.stringify(value)}`)
    }
    return direction as Direction
}

/**
 * The `speed` of a gesture script of UiAutomator2 in pixels a second, the
 * default in dp a second times the density of the screen without it. A
 * mobilecli that does not give the density counts as a density of 1.
 */
export function getScriptSpeed (session: Session, name: string, value: unknown, defaultDpPerSecond: number): number {
    const speed = value ?? defaultDpPerSecond * (session.device.screenSize?.density || 1)
    if (!isNumber(speed) || speed <= 0) {
        throw new Error(`The 'speed' of "${name}" must be a number above 0, got ${JSON.stringify(speed)}`)
    }
    return speed
}

/**
 * The area of a gesture script of UiAutomator2: the element without its
 * margins, see `getGestureArea`, else `left`, `top`, `width` and `height`
 * as they are, without a wait. The element wins, as in UiAutomator2.
 * @param fallback  the area without both, else an error
 */
export async function getScriptArea (
    session: Session,
    name: string,
    { left, top, width, height, elementId, element }: Record<string, unknown>,
    fallback?: () => Promise<GestureArea>
): Promise<GestureArea> {
    const id = elementId ?? element
    if (id !== undefined) {
        if (typeof id !== 'string') {
            throw new TypeError(`The elementId of "${name}" must be the id of an element, got ${JSON.stringify(id)}`)
        }
        return getGestureArea(session, id)
    }
    if (isNumber(left) && isNumber(top) && isNumber(width) && isNumber(height)) {
        return { left: Math.round(left), top: Math.round(top), right: Math.round(left + width), bottom: Math.round(top + height) }
    }
    if (fallback) {
        return fallback()
    }
    throw new Error(`"${name}" needs an elementId, or left, top, width and height`)
}

/**
 * The line of a swipe of UiAutomator, `swipeRect` of `Gestures`: from the
 * edge of the area, in the middle of it, `percent` of the area in
 * `direction`, so `up` starts at the bottom. In the whole pixels of `Rect`
 * of Android: `centerX()` and `(int)` of a part.
 */
export function getSwipeRectLine (area: GestureArea, direction: Direction, percent: number): { from: Point, to: Point } {
    const centerX = (area.left + area.right) >> 1
    const centerY = (area.top + area.bottom) >> 1
    const dx = Math.trunc((area.right - area.left) * percent)
    const dy = Math.trunc((area.bottom - area.top) * percent)
    const [x1, y1, x2, y2] = {
        left: [area.right, centerY, area.right - dx, centerY],
        right: [area.left, centerY, area.left + dx, centerY],
        up: [centerX, area.bottom, centerX, area.bottom - dy],
        down: [centerX, area.top, centerX, area.top + dy]
    }[direction]
    return { from: { x: x1, y: y1 }, to: { x: x2, y: y2 } }
}

/**
 * how long a finger takes from one place to another at a speed in pixels
 * a second, in whole ms and at least 1
 */
export function getMoveDuration (from: Point, to: Point, speed: number) {
    return Math.max(1, Math.round(Math.hypot(to.x - from.x, to.y - from.y) / speed * 1000))
}
