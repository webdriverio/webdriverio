import { PACKAGE_NAME } from '../../constants.js'
import { ElementError } from '../../elements.js'
import type { GestureAction } from '../../gestures.js'
import { act, dumpUI, getScreenSize, waitForStillScreen, waitForVisible } from '../../screen.js'
import { findNodes, toTreeSelector, type TreeNode } from '../../tree.js'
import type { Session } from '../../types.js'
import { isElementDisplayed } from '../element/isElementDisplayed.js'
import { getDeadline, isScrollLimitError, scrollIntoView, type ScrollElement, type ScrollIntoViewOptions, type ScrollProgress } from './scrollIntoView.js'
import {
    DEFAULT_PERCENT, getMoveDuration, getScriptArea, getScriptDirection, getScriptSpeed, getSwipeLine, getSwipeRectLine,
    swipe, withGestureMargins, type Direction, type GestureArea, type SwipeOptions
} from './swipe.js'

/**
 * the params of a `mobile:` script, as an object
 */
type ScriptParams = Record<string, unknown>

const isNumber = (value: unknown): value is number => typeof value === 'number' && Number.isFinite(value)

const flatten = (nodes: TreeNode[]): TreeNode[] => nodes.flatMap((node) => [node, ...flatten(node.children ?? [])])

const REVERSE: Record<Direction, Direction> = { up: 'down', down: 'up', left: 'right', right: 'left' }

/**
 * the id of the element of a script: `elementId`, or `element`, its name
 * before Appium 1.22
 */
function getElementId (name: string, params: ScriptParams, key: 'elementId' | 'elementToId' = 'elementId'): string | undefined {
    const id = key === 'elementId' ? params.elementId ?? params.element : params[key]
    if (id !== undefined && typeof id !== 'string') {
        throw new TypeError(`The ${key} of "mobile: ${name}" must be the id of an element, got ${JSON.stringify(id)}`)
    }
    return id
}

/**
 * An element of a script for `scrollIntoView()`, which wants an element of
 * WebdriverIO: it looks with `isDisplayed()` and swipes with `swipe()` of
 * its browser, which is the element itself as it has no parent.
 */
function toScrollElement (session: Session, elementId: string): ScrollElement & { swipe (options: SwipeOptions): Promise<void> } {
    return {
        elementId,
        isDisplayed: () => isElementDisplayed(session, elementId),
        swipe: (options) => swipe(session, options)
    }
}

/**
 * a scrollable element of a script for `scrollIntoView()`
 */
const toScrollableElement = (elementId: string) => ({ elementId, waitForExist: async () => undefined })

/**
 * Scroll until the element is on the screen with the swipes of
 * `scrollIntoView()`, which on iOS swipe toward an element that the UI
 * tree has.
 * @param direction  the way the finger swipes for an element that is not in
 *                   the tree
 * @param options    `stopAtEnd`, `deadline` and `progress` of the driver's
 *                   own `scrollIntoView()`
 * @return whether the element came onto the screen, the swipes, and
 *         whether the test timeout stopped them
 */
async function scrollTo (
    session: Session,
    elementId: string,
    maxScrolls: number,
    direction: Direction,
    scrollableElementId?: string,
    options: Pick<ScrollIntoViewOptions, 'stopAtEnd' | 'deadline' | 'progress'> = {}
): Promise<ScrollResult> {
    const progress = options.progress ?? { swipes: 0, outOfTime: false }
    try {
        await scrollIntoView(session, toScrollElement(session, elementId), {
            maxScrolls,
            direction,
            ...(scrollableElementId ? { scrollableElement: toScrollableElement(scrollableElementId) } : {}),
            ...options,
            progress
        })
        return { found: true, ...progress }
    } catch (error) {
        if (isScrollLimitError(error)) {
            return { found: false, ...progress }
        }
        throw error
    }
}

/**
 * what `scrollTo` did
 */
export interface ScrollResult extends ScrollProgress {
    found: boolean
}

/**
 * the end of the error of a script whose swipes did not bring the element
 * onto the screen: the swipes it may make, or that it stopped before the
 * test timeout, see `getDeadline`
 */
export function getSwipesMessage (session: Session, { swipes, outOfTime }: ScrollProgress, maxSwipes: number) {
    return outOfTime
        ? `before the test timeout of ${session.testTimeout}ms, in ${swipes} swipes`
        : `in ${maxSwipes} swipes`
}

/**
 * the types of the elements that scroll on iOS
 */
const IOS_SCROLL_TYPES = ['ScrollView', 'Table', 'CollectionView', 'WebView', 'TextView']

const scrolls = ({ type, scrollable }: TreeNode) => Boolean(scrollable) || IOS_SCROLL_TYPES.includes(type)

/**
 * an id for an element of the tree, found by its type and its place among
 * the elements of that type
 */
function registerNode (session: Session, tree: TreeNode[], node: TreeNode) {
    const index = findNodes(tree, session.device.platform, 'class name', node.type).indexOf(node)
    return session.elements.register({ using: 'class name', value: node.type, index })
}

/**
 * The element that an element scrolls in, as XCTest scrolls the scroll
 * view of the element: its nearest parent that scrolls. The UI tree of
 * mobilecli on iOS often has no scroll views, so else the element at the
 * top of the tree that it is in: the screen of the app, without the tab
 * bar, where a swipe over the whole screen would start. Without either,
 * `undefined`: then the swipes go over the whole screen.
 * @return the id of the parent
 */
async function findScrollParent (session: Session, elementId: string): Promise<string | undefined> {
    const { using, value, index } = session.elements.getQuery(elementId)
    const tree = (await dumpUI(session)).elements
    const target = findNodes(tree, session.device.platform, using, value)[index]
    const parents = (target && findPath(tree, target))?.slice(0, -1) ?? []
    const parent = [...parents].reverse().find(scrolls) ?? parents[0]
    return parent && registerNode(session, tree, parent)
}

/**
 * The part of the screen that `mobile: scroll` scrolls without an element:
 * XCUITest takes the app. The UI tree of mobilecli on iOS often has no
 * scroll views, so the first element under the middle of the screen that
 * scrolls, else the first element at the top of the tree under it: the
 * screen of the app, without the tab bar, comes before the toolbars that
 * cover the whole screen. Else the whole screen.
 */
async function getScreenScrollArea (session: Session) {
    const tree = (await dumpUI(session)).elements
    const screen = await getScreenSize(session)
    const middle = { x: screen.width / 2, y: screen.height / 2 }
    const contains = ({ rect: { x, y, width, height } }: TreeNode) => x <= middle.x && middle.x <= x + width && y <= middle.y && middle.y <= y + height
    const node = flatten(tree).find((node) => scrolls(node) && contains(node)) ?? tree.find(contains)
    return node?.rect ?? { x: 0, y: 0, width: screen.width, height: screen.height }
}

/**
 * the elements from the top of the tree down to a node, the node last
 */
function findPath (nodes: TreeNode[], target: TreeNode): TreeNode[] | undefined {
    for (const node of nodes) {
        if (node === target) {
            return [node]
        }
        const path = findPath(node.children ?? [], target)
        if (path) {
            return [node, ...path]
        }
    }
    return undefined
}

/**
 * The most swipes of `mobile: scrollToElement` and `mobile: scroll` with
 * `name` or `toVisible`: XCTest does not say, so the default of
 * `scrollIntoView()` of WebdriverIO.
 */
export const MAX_SCROLLS_TO_ELEMENT = 10

/**
 * `mobile: scrollToElement` of XCUITest: swipe until the element is on the
 * screen, toward the element, as the UI tree of iOS has where it is.
 * Nothing happens if it is on the screen already.
 * - The swipes go over the nearest parent of the element that scrolls, as
 *   XCTest scrolls its scroll view, see `findScrollParent`.
 * - At most `MAX_SCROLLS_TO_ELEMENT` swipes, then it fails.
 * Mobilewright: `locator.scrollIntoViewIfNeeded()`. mobilecli:
 * `device.dump.ui`, `device.io.swipe`, `device.io.scrollUntil`
 */
export async function mobileScrollToElement (session: Session, params: ScriptParams = {}) {
    const name = 'scrollToElement'
    const elementId = getElementId(name, params)
    if (!elementId) {
        throw new Error(`"mobile: ${name}" needs an elementId`)
    }
    const result = await scrollToVisible(session, elementId)
    if (!result.found) {
        throw new Error(`"mobile: ${name}" did not bring the element onto the screen ${getSwipesMessage(session, result, MAX_SCROLLS_TO_ELEMENT)}`)
    }
    return null
}

/**
 * Swipe until an element is on the screen, as XCTest scrolls an element
 * into view: toward it, in its nearest parent that scrolls, at most
 * `MAX_SCROLLS_TO_ELEMENT` times. For `mobile: scrollToElement` and for
 * `click()` of an element that is scrolled away on iOS.
 * @return whether the element is on the screen, see `scrollTo`
 */
export async function scrollToVisible (session: Session, elementId: string) {
    return scrollTo(session, elementId, MAX_SCROLLS_TO_ELEMENT, 'up', await findScrollParent(session, elementId))
}

/**
 * The part of the screen that a script of XCUITest swipes in: the element,
 * once it is visible, or the whole screen, as XCUITest takes the app.
 */
async function getIOSArea (session: Session, elementId?: string) {
    if (elementId) {
        return (await waitForVisible(session, elementId)).rect
    }
    const { width, height } = await getScreenSize(session)
    return { x: 0, y: 0, width, height }
}

/**
 * `mobile: swipe` of XCUITest: one swipe in `direction` on the element, or
 * on the whole screen without one, as `swipeUp` and the others of XCTest.
 * - The line is the one of `browser.swipe()`: XCTest does not say how far
 *   it swipes.
 * - `velocity` is in pixels a second; without it mobilecli takes its own
 *   time for the move, as `browser.swipe()` without `duration`.
 * - It waits until the screen stands still, as `browser.swipe()`.
 * Mobilewright: `screen.swipe()`. mobilecli: `device.io.swipe`
 */
export async function mobileSwipe (session: Session, params: ScriptParams = {}) {
    const name = 'mobile: swipe'
    const direction = getScriptDirection(name, params.direction)
    const { velocity } = params
    if (velocity !== undefined && (!isNumber(velocity) || velocity <= 0)) {
        throw new Error(`The 'velocity' of "${name}" must be a number above 0, got ${JSON.stringify(velocity)}`)
    }
    const area = await getIOSArea(session, getElementId('swipe', params))
    const { from, to } = getSwipeLine(area, direction, DEFAULT_PERCENT)
    await swipe(session, { from, to, ...(velocity ? { duration: getMoveDuration(from, to, velocity) } : {}) })
    return null
}

/**
 * How fast the finger of `mobile: scroll` with `direction` moves, in
 * points a second: XCTest does not say. Slow enough that the content stops
 * with the finger: measured on 2026-12-26 on the demo app, a finger that
 * moved 437 points up in 291 ms (1500 points a second) and held still for
 * 250 or 600 ms still flung the content to its end (787 to 866 points);
 * in 1000 and 2000 ms with a hold of 250 ms it moved 426 and 424 points,
 * in 1000 ms without a hold 560.
 */
export const IOS_SCROLL_SPEED = 400

/**
 * How long a finger that scrolls holds still before it lifts, in ms, so
 * that the content does not fling on: the `pause(250)` of `scroll` of
 * UiAutomator.
 */
export const SCROLL_HOLD = 250

/**
 * One scroll: the finger moves over the line, holds still for
 * `SCROLL_HOLD` ms and lifts. One `device.io.gesture`.
 */
async function scrollLine (session: Session, { from, to }: ReturnType<typeof getSwipeRectLine>, speed: number) {
    const actions: GestureAction[] = [
        { type: 'pointerMove', x: from.x, y: from.y, button: 0 },
        { type: 'pointerDown', button: 0 },
        { type: 'pointerMove', x: to.x, y: to.y, duration: getMoveDuration(from, to, speed), button: 0 },
        { type: 'pointerMove', x: to.x, y: to.y, duration: SCROLL_HOLD, button: 0 },
        { type: 'pointerUp', button: 0 }
    ]
    await act(session, 'device.io.gesture', { actions })
}

/**
 * `mobile: scroll` of XCUITest, with the first of these that is given:
 * - `name`: swipe until the element with that accessibility id is on the
 *   screen, in the element of `elementId` or on the screen, as
 *   `mobile: scrollToElement`. Unlike XCUITest, which only looks inside
 *   the element of `elementId`, the first match on the whole screen counts
 *   (decided on 2026-12-26, a known difference in the docs):
 *   `device.io.scrollUntil` of mobilecli looks at the whole screen, and a
 *   search of its own in the driver would cost a look at the screen a
 *   swipe.
 * - `direction`: scroll `distance` of the height (or width) of the screen,
 *   1 by default, in the element, or else in what `getScreenScrollArea`
 *   finds, without a margin of 10% on each side: `down` shows what is
 *   further down, so the finger moves up.
 *   The finger moves at `IOS_SCROLL_SPEED` and holds still at the end, so
 *   that the content does not fling on. XCTest scrolls a page; mobilecli
 *   can only swipe, at most over the element without its margins.
 * - `predicateString`: not supported, the driver has no predicate selectors.
 * - `toVisible`: swipe until the element of `elementId` is on the screen,
 *   in its nearest parent that scrolls, as `mobile: scrollToElement`.
 * Mobilewright: `screen.swipe()`, `locator.scrollIntoViewIfNeeded()`.
 * mobilecli: `device.io.gesture`, `device.dump.ui`, `device.io.swipe`,
 * `device.io.scrollUntil`
 */
export async function mobileScroll (session: Session, params: ScriptParams = {}) {
    const name = 'scroll'
    const { name: childName, direction, distance = 1, predicateString, toVisible } = params
    const elementId = getElementId(name, params)

    if (childName !== undefined) {
        if (typeof childName !== 'string') {
            throw new Error(`The 'name' of "mobile: ${name}" must be an accessibility id, got ${JSON.stringify(childName)}`)
        }
        const childId = session.elements.register({ using: 'accessibility id', value: childName, index: 0 })
        const result = await scrollTo(session, childId, MAX_SCROLLS_TO_ELEMENT, 'up', elementId)
        if (!result.found) {
            throw new Error(`"mobile: ${name}" did not bring the element "${childName}" onto the screen ${getSwipesMessage(session, result, MAX_SCROLLS_TO_ELEMENT)}`)
        }
        return null
    }
    if (direction !== undefined) {
        const scrollDirection = getScriptDirection(`mobile: ${name}`, direction)
        if (!isNumber(distance) || distance <= 0) {
            throw new Error(`The 'distance' of "mobile: ${name}" must be a number above 0, got ${JSON.stringify(distance)}`)
        }
        const area = withGestureMargins(elementId ? await getIOSArea(session, elementId) : await getScreenScrollArea(session))
        const screen = await getScreenSize(session)
        const vertical = scrollDirection === 'up' || scrollDirection === 'down'
        const size = vertical ? area.bottom - area.top : area.right - area.left
        const percent = Math.min(1, distance * (vertical ? screen.height : screen.width) / (size || 1))
        await scrollLine(session, getSwipeRectLine(area, REVERSE[scrollDirection], percent), IOS_SCROLL_SPEED)
        await waitForStillScreen(session)
        return null
    }
    if (predicateString !== undefined) {
        throw new Error(`The 'predicateString' of "mobile: ${name}" is not supported by ${PACKAGE_NAME}, which has no predicate selectors: use 'name', or $(selector).scrollIntoView()`)
    }
    if (toVisible) {
        if (!elementId) {
            throw new Error(`"mobile: ${name}" with 'toVisible' needs an elementId`)
        }
        const result = await scrollToVisible(session, elementId)
        if (!result.found) {
            throw new Error(`"mobile: ${name}" did not bring the element onto the screen ${getSwipesMessage(session, result, MAX_SCROLLS_TO_ELEMENT)}`)
        }
        return null
    }
    throw new Error(`"mobile: ${name}" needs a name, direction, predicateString or toVisible`)
}

/**
 * The first scrollable element on the screen, as UiAutomator2 takes it, or
 * else the first `android.widget.ScrollView`, as WebdriverIO: a mobilecli
 * that does not say which elements scroll.
 */
async function findFirstScrollable (session: Session, name: string): Promise<{ node: TreeNode, tree: TreeNode[] }> {
    const tree = (await dumpUI(session)).elements
    const node = flatten(tree).find(({ scrollable }) => scrollable) ??
        findNodes(tree, 'android', 'class name', 'android.widget.ScrollView')[0]
    if (!node) {
        throw new Error(`"mobile: ${name}" found no scrollable element on the screen: give it an elementId`)
    }
    return { node, tree }
}

/**
 * What is in an area of the screen: every element in it with its place
 * and text, to see whether a scroll moved the content. A list that reuses
 * its rows has the same places with another text.
 */
function getContent (nodes: TreeNode[], { left, top, right, bottom }: GestureArea) {
    return flatten(nodes)
        .filter(({ rect }) => rect.x < right && rect.x + rect.width > left && rect.y < bottom && rect.y + rect.height > top)
        .map(({ type, text, label, identifier, rect }) => `${type}|${text ?? ''}|${label ?? ''}|${identifier ?? ''}|${rect.x},${rect.y},${rect.width},${rect.height}`)
        .join('\n')
}

/**
 * what the driver last saw in an area, a new look if it saw nothing since
 * it did something on the screen
 */
async function readContent (session: Session, area: GestureArea) {
    return getContent(session.lastDump?.tree ?? (await dumpUI(session)).elements, area)
}

/**
 * Whether a gesture moved the content of an area: the area before, and
 * after the screen stands still. UiAutomator2 hears from Android whether
 * the end of the content was reached; mobilecli does not say, so content
 * that did not move counts as the end. That costs one look at the screen.
 */
async function moves (session: Session, area: GestureArea, gesture: () => Promise<void>) {
    const before = await readContent(session, area)
    await gesture()
    await waitForStillScreen(session)
    return await readContent(session, area) !== before
}

/**
 * The speeds of `mobile: scrollGesture` and `mobile: flingGesture` without
 * `speed`, in dp a second, as `DEFAULT_SCROLL_SPEED` and
 * `DEFAULT_FLING_SPEED` of `UiObject2`
 */
export const DEFAULT_SCROLL_SPEED = 1500
export const DEFAULT_FLING_SPEED = 7500

/**
 * The slowest fling of `mobile: flingGesture`, in pixels a second: the
 * minimum fling velocity of Android, 50 by default, as the docs of
 * UiAutomator2 say. mobilecli does not read the one of the view.
 */
export const MIN_FLING_SPEED = 50

/**
 * `mobile: scrollGesture` of UiAutomator2: scroll the element, the area of
 * `left`, `top`, `width` and `height`, or the first scrollable element
 * without both, as `scroll` of UiAutomator.
 * - `down` shows what is further down, so the finger moves up, from the
 *   edge of the area, `percent` of it. A `percent` above 1 scrolls that
 *   many times, and stops when the content does not move anymore.
 * - The element is the part of it on the screen without a margin of 10%
 *   on each side; an area is used as it is.
 * - The finger moves at `speed` pixels a second, 1500 times the density
 *   without it, and holds still for `SCROLL_HOLD` ms before it lifts.
 * - It returns whether the content can scroll further: `false` when a
 *   scroll did not move the content, see `moves`. UiAutomator2 hears it
 *   when the end is reached, the driver one scroll later.
 * Mobilewright: `screen.swipe()`. mobilecli: `device.io.gesture`,
 * `device.dump.ui`
 */
export async function mobileScrollGesture (session: Session, params: ScriptParams = {}) {
    const name = 'mobile: scrollGesture'
    const direction = getScriptDirection(name, params.direction)
    const { percent } = params
    if (!isNumber(percent) || percent <= 0) {
        throw new Error(`The 'percent' of "${name}" must be a number above 0, got ${JSON.stringify(percent)}`)
    }
    const speed = getScriptSpeed(session, name, params.speed, DEFAULT_SCROLL_SPEED)
    const area = await getScriptArea(session, name, params, async () => withGestureMargins((await findFirstScrollable(session, 'scrollGesture')).node.rect))

    for (let left = percent; left > 0; left -= 1) {
        const line = getSwipeRectLine(area, REVERSE[direction], Math.min(left, 1))
        if (!await moves(session, area, () => scrollLine(session, line, speed))) {
            return false
        }
    }
    return true
}

/**
 * `mobile: flingGesture` of UiAutomator2: a fast swipe over the whole
 * element or area, as `fling` of UiAutomator, so that the content flings
 * on after the finger lifts.
 * - `down` shows what is further down, so the finger moves up.
 * - `speed` is in pixels a second, 7500 times the density without it, and
 *   at least `MIN_FLING_SPEED`.
 * - It returns whether the content can scroll further: `false` when the
 *   fling did not move the content, see `moves`.
 * Mobilewright: `screen.swipe()`. mobilecli: `device.io.swipe`,
 * `device.dump.ui`
 */
export async function mobileFlingGesture (session: Session, params: ScriptParams = {}) {
    const name = 'mobile: flingGesture'
    const direction = getScriptDirection(name, params.direction)
    const speed = getScriptSpeed(session, name, params.speed, DEFAULT_FLING_SPEED)
    if (speed < MIN_FLING_SPEED) {
        throw new Error(`The 'speed' of "${name}" is less than the minimum fling velocity ${MIN_FLING_SPEED}, got ${speed}`)
    }
    const area = await getScriptArea(session, name, params)
    const { from, to } = getSwipeRectLine(area, REVERSE[direction], 1)
    return moves(session, area, async () => {
        await act(session, 'device.io.swipe', { x1: from.x, y1: from.y, x2: to.x, y2: to.y, duration: getMoveDuration(from, to, speed) })
    })
}

/**
 * The most swipes of `mobile: scroll` and `mobile: scrollBackTo` of
 * UiAutomator2 without `maxSwipes`
 */
export const DEFAULT_MAX_SWIPES = 30

/**
 * The scrollable element of `mobile: scroll` and `mobile: scrollBackTo`:
 * the one of the id, else the first scrollable element on the screen, with
 * an id for it. Its direction is `down`, or `right` for a
 * `HorizontalScrollView`, as in UiAutomator2.
 */
async function getScrollable (session: Session, name: string, elementId?: string): Promise<{ id: string, direction: Direction }> {
    if (elementId) {
        const { type } = (await waitForVisible(session, elementId))
        return { id: elementId, direction: type === 'android.widget.HorizontalScrollView' ? 'right' : 'down' }
    }
    const { node, tree } = await findFirstScrollable(session, name)
    const index = findNodes(tree, 'android', 'class name', node.type).indexOf(node)
    return {
        id: session.elements.register({ using: 'class name', value: node.type, index }),
        direction: node.type === 'android.widget.HorizontalScrollView' ? 'right' : 'down'
    }
}

/**
 * `mobile: scroll` of UiAutomator2: swipe in the scrollable element until
 * the element of `strategy` and `selector` is on the screen, as
 * `scrollIntoView()`. Nothing happens if it is on the screen already.
 * - The scrollable element is the one of `elementId`, else the first
 *   scrollable element on the screen. Unlike UiAutomator2, which only looks
 *   inside the scrollable element, the first match on the whole screen
 *   counts, as for the `name` of `mobile: scroll` on iOS.
 * - `direction` is the way the content scrolls: `down` shows what is
 *   further down, and is the default, or `right` in a
 *   `HorizontalScrollView`.
 * - At most `maxSwipes` swipes, 30 by default, then it fails with `no such
 *   element`.
 * - Only the strategies of the driver; `fromStart` is not supported.
 * Mobilewright: `locator.scrollIntoViewIfNeeded()`. mobilecli:
 * `device.dump.ui`, `device.io.swipe`, `device.io.scrollUntil`
 */
export async function mobileScrollToSelector (session: Session, params: ScriptParams = {}) {
    const name = 'scroll'
    const { strategy, selector, maxSwipes = DEFAULT_MAX_SWIPES, fromStart } = params
    if (typeof strategy !== 'string' || typeof selector !== 'string') {
        throw new Error(`"mobile: ${name}" needs a strategy and a selector`)
    }
    const query = toTreeSelector(strategy, selector, 'android')
    if (!query) {
        throw new Error(`The strategy "${strategy}" of "mobile: ${name}" is not supported by ${PACKAGE_NAME}`)
    }
    if (!Number.isInteger(maxSwipes) || (maxSwipes as number) < 0) {
        throw new Error(`The 'maxSwipes' of "mobile: ${name}" must be a whole number of at least 0, got ${JSON.stringify(maxSwipes)}`)
    }
    if (fromStart) {
        throw new Error(`The 'fromStart' of "mobile: ${name}" is not supported by ${PACKAGE_NAME}`)
    }
    const scrollable = await getScrollable(session, name, getElementId(name, params))
    const direction = params.direction === undefined ? scrollable.direction : getScriptDirection(`mobile: ${name}`, params.direction)
    const targetId = session.elements.register({ ...query, index: 0 })

    const result = await scrollTo(session, targetId, maxSwipes as number, REVERSE[direction], scrollable.id)
    if (!result.found) {
        throw new ElementError('no such element', `"mobile: ${name}" did not find the element with the selector "${selector}" (${strategy}) ${getSwipesMessage(session, result, maxSwipes as number)}`)
    }
    return null
}

/**
 * `mobile: scrollBackTo` of UiAutomator2: swipe in the element of
 * `elementId` until the element of `elementToId` is on the screen, as
 * `scrollIntoView()`. As `UiScrollable.scrollIntoView` of UiAutomator2,
 * which finds the element above and below the screen:
 * - nothing happens if the element is on the screen already;
 * - else it swipes back to the start of the list, at most
 *   `DEFAULT_MAX_SWIPES` times, and stops there or at the element;
 * - then it swipes forward, at most `DEFAULT_MAX_SWIPES` times past the
 *   place where it started: the swipes back and `DEFAULT_MAX_SWIPES`. The
 *   content scrolls `down`, or `right` in a `HorizontalScrollView`.
 * UiAutomator2 flings back to the start; the driver swipes, as forward, so
 * it may not reach the start of a long list, and the swipes forward first
 * go back to where it started. An Android swipe takes about 2.6 s with the
 * looks, so the 90 swipes at most could take longer than a test may: no
 * swipe starts later than `TEST_TIMEOUT_MARGIN` before the test timeout,
 * counted from the start of the command, see `getDeadline`.
 * Mobilewright: `locator.scrollIntoViewIfNeeded()`. mobilecli:
 * `device.dump.ui`, `device.io.swipe`, `device.io.scrollUntil`
 */
export async function mobileScrollBackTo (session: Session, params: ScriptParams = {}) {
    const name = 'scrollBackTo'
    const elementId = getElementId(name, params)
    const elementToId = getElementId(name, params, 'elementToId')
    if (!elementId || !elementToId) {
        throw new Error(`"mobile: ${name}" needs an elementId and an elementToId`)
    }
    const deadline = getDeadline(session)
    const scrollable = await getScrollable(session, name, elementId)
    // the finger goes the way the content scrolls: back to the start
    const back = { swipes: 0, outOfTime: false }
    if ((await scrollTo(session, elementToId, DEFAULT_MAX_SWIPES, scrollable.direction, scrollable.id, { stopAtEnd: true, deadline, progress: back })).found) {
        return null
    }
    const forward = { swipes: 0, outOfTime: back.outOfTime }
    if (!back.outOfTime && (await scrollTo(session, elementToId, back.swipes + DEFAULT_MAX_SWIPES, REVERSE[scrollable.direction], scrollable.id, { deadline, progress: forward })).found) {
        return null
    }
    const swipes = `${back.swipes} swipes back and ${forward.swipes} forward`
    throw new ElementError('no such element', forward.outOfTime
        ? `"mobile: ${name}" did not bring the element onto the screen before the test timeout of ${session.testTimeout}ms, in ${swipes}`
        : `"mobile: ${name}" did not bring the element onto the screen in ${swipes}`)
}

