import { waitForReachableInView } from '../element/reachable.js'
import { act, getCenter, getInViewInLastLook } from '../../screen.js'
import type { Session } from '../../types.js'
import { performActions } from '../browser/performActions.js'

/**
 * the params of a `mobile:` script, as an object
 */
type ScriptParams = Record<string, unknown>

const isNumber = (value: unknown): value is number => typeof value === 'number' && Number.isFinite(value)

/**
 * the most seconds of `pressDuration` and `holdDuration`, as in XCUITest
 */
const MAX_DRAG_SECONDS = 60

/**
 * the part of an element that is on the screen, once it is visible,
 * enabled, not moving and on the screen. On iOS one that is scrolled away
 * is swiped there first, as XCTest does, see `waitForReachableInView`
 */
async function reachElement (session: Session, name: string, elementId: unknown) {
    if (typeof elementId !== 'string') {
        throw new TypeError(`The element of "mobile: ${name}" must be the id of an element, got ${JSON.stringify(elementId)}`)
    }
    return waitForReachableInView(session, elementId)
}

/**
 * The middles of the parts of two elements that are on the screen, see
 * `reachElement`, for a drag from one to the other.
 * - When the second element had to be swiped onto the screen, the swipes
 *   moved the first one too, if they share a parent that scrolls. So its
 *   place is read again, from the look of the second wait, without a new
 *   call.
 * - When the swipes took the first element off the screen, it fails: the
 *   two have to be on the screen together. XCTest presses the place where
 *   the first element was before the swipes and drags from there, which
 *   moves other content (checked on 2026-12-27 with Appium and the demo
 *   app; decided on 2026-12-27 to fail instead).
 */
async function getElementCenters (session: Session, name: string, fromElementId: unknown, toElementId: unknown) {
    const from = await reachElement(session, name, fromElementId)
    const to = await reachElement(session, name, toElementId)
    let fromInView: typeof from.inView | undefined = from.inView
    if (to.swiped) {
        fromInView = await getInViewInLastLook(session, fromElementId as string)
    }
    if (!fromInView) {
        const { using, value } = session.elements.getQuery(fromElementId as string)
        throw new Error(`"mobile: ${name}": the element of fromElementId with the selector "${value}" (${using}) left the screen when the element of toElementId was swiped onto it. Both elements have to be on the screen together`)
    }
    return { from: getCenter(fromInView), to: getCenter(to.inView) }
}

/**
 * `mobile: dragFromToWithVelocity` of XCUITest: one finger presses for
 * `pressDuration` seconds, moves to the other place at `velocity` points a
 * second, holds there for `holdDuration` seconds, and lifts, as
 * `pressForDuration:thenDragToCoordinate:withVelocity:thenHoldForDuration:`
 * of XCTest. One `device.io.gesture`, as `browser.action('pointer')`.
 * - From `fromElementId` to `toElementId`, the middle of each, or from
 *   `fromX`, `fromY` to `toX`, `toY` on the screen.
 * - Both elements have to be on the screen together: when the swipe to
 *   `toElementId` takes `fromElementId` off the screen, it fails without a
 *   gesture, where XCTest drags from the old place, see `getElementCenters`.
 * Mobilewright: `screen.gesture()`. mobilecli: `device.io.gesture`
 */
export async function mobileDragFromToWithVelocity (session: Session, params: ScriptParams = {}) {
    const name = 'dragFromToWithVelocity'
    const { pressDuration, holdDuration, velocity, fromElementId, toElementId, fromX, fromY, toX, toY } = params
    for (const [option, value] of Object.entries({ pressDuration, holdDuration })) {
        if (!isNumber(value) || value < 0 || value > MAX_DRAG_SECONDS) {
            throw new Error(`The '${option}' of "mobile: ${name}" must be a number of seconds from 0 to ${MAX_DRAG_SECONDS}, got ${JSON.stringify(value)}`)
        }
    }
    if (!isNumber(velocity) || velocity <= 0) {
        throw new Error(`The 'velocity' of "mobile: ${name}" must be a number above 0, got ${JSON.stringify(velocity)}`)
    }

    let from: { x: number, y: number }
    let to: { x: number, y: number }
    if (fromElementId !== undefined) {
        if (toElementId === undefined) {
            throw new Error(`"mobile: ${name}" needs a toElementId together with the fromElementId`)
        }
        ({ from, to } = await getElementCenters(session, name, fromElementId, toElementId))
    } else {
        if (![fromX, fromY, toX, toY].every(isNumber)) {
            throw new Error(`"mobile: ${name}" needs a fromElementId and a toElementId, or the numbers fromX, fromY, toX and toY`)
        }
        from = { x: fromX as number, y: fromY as number }
        to = { x: toX as number, y: toY as number }
    }

    const moveMs = Math.hypot(to.x - from.x, to.y - from.y) / velocity * 1000
    await performActions(session, [{
        type: 'pointer',
        id: 'finger1',
        actions: [
            { type: 'pointerMove', duration: 0, x: from.x, y: from.y, origin: 'viewport' },
            { type: 'pointerDown', button: 0 },
            { type: 'pause', duration: (pressDuration as number) * 1000 },
            { type: 'pointerMove', duration: moveMs, x: to.x, y: to.y, origin: 'viewport' },
            { type: 'pause', duration: (holdDuration as number) * 1000 },
            { type: 'pointerUp', button: 0 }
        ]
    }])
    return null
}

/**
 * the press of `mobile: dragFromToForDuration`, in seconds, as in XCUITest
 */
const MIN_PRESS_SECONDS = 0.5

/**
 * How long the finger of `mobile: dragFromToForDuration` moves, in ms:
 * XCTest does not say, so the default of `device.io.drag` of mobilecli.
 */
export const DRAG_FOR_DURATION_MOVE = 800

/**
 * `mobile: dragFromToForDuration` of XCUITest: one finger presses for
 * `duration` seconds at `fromX`, `fromY`, moves to `toX`, `toY` and lifts,
 * as `pressForDuration:thenDragToElement:` of XCTest. One
 * `device.io.drag`.
 * - With an `elementId` the places are that far from the top left corner
 *   of the element, which has to be visible, enabled, not moving and on
 *   the screen first (on iOS one that is scrolled away is swiped there);
 *   without one they are places on the screen.
 * - The move takes `DRAG_FOR_DURATION_MOVE` ms: XCTest does not say how
 *   long it takes.
 * Mobilewright: `screen.gesture()`. mobilecli: `device.io.drag`
 */
export async function mobileDragFromToForDuration (session: Session, params: ScriptParams = {}) {
    const name = 'dragFromToForDuration'
    const { duration, fromX, fromY, toX, toY } = params
    if (!isNumber(duration) || duration < MIN_PRESS_SECONDS || duration > MAX_DRAG_SECONDS) {
        throw new Error(`The 'duration' of "mobile: ${name}" must be a number of seconds from ${MIN_PRESS_SECONDS} to ${MAX_DRAG_SECONDS}, got ${JSON.stringify(duration)}`)
    }
    if (![fromX, fromY, toX, toY].every(isNumber)) {
        throw new Error(`"mobile: ${name}" needs the numbers fromX, fromY, toX and toY`)
    }
    const elementId = params.elementId ?? params.element
    let origin = { x: 0, y: 0 }
    if (elementId !== undefined) {
        if (typeof elementId !== 'string') {
            throw new TypeError(`The element of "mobile: ${name}" must be the id of an element, got ${JSON.stringify(elementId)}`)
        }
        origin = (await waitForReachableInView(session, elementId)).node.rect
    }
    await act(session, 'device.io.drag', {
        from: { x: Math.round(origin.x + (fromX as number)), y: Math.round(origin.y + (fromY as number)) },
        to: { x: Math.round(origin.x + (toX as number)), y: Math.round(origin.y + (toY as number)) },
        hold: Math.round(duration * 1000),
        duration: DRAG_FOR_DURATION_MOVE
    })
    return null
}

/**
 * The speed of `mobile: dragGesture` without `speed`, in dp a second: the
 * pixels a second are this times the density of the screen, as
 * `DEFAULT_DRAG_SPEED` of `UiObject2`. A mobilecli that does not give the
 * density counts as a density of 1.
 */
export const DEFAULT_DRAG_SPEED = 2500

/**
 * How long the finger of `mobile: dragGesture` presses before it moves, in
 * ms. UiAutomator2 long-clicks first, for the long-press timeout of the
 * device times 1.5 (`LONG_PRESS_DURATION` of `Gestures`). The timeout is a
 * setting of the device that mobilecli does not read; it is 400 ms by
 * default, so 600 ms.
 */
export const DRAG_GESTURE_HOLD = 600

/**
 * `mobile: dragGesture` of UiAutomator2: one finger long-presses at the
 * start, moves to `endX`, `endY` at `speed` and lifts, as `drag` of
 * UiAutomator. One `device.io.drag`.
 * - The start is the middle of the part of the element that is on the
 *   screen, `startX`, `startY` from its top left corner with them, or
 *   `startX`, `startY` on the screen without an element. The element has
 *   to be visible, enabled, not moving and on the screen first; on iOS one
 *   that is scrolled away is swiped there first.
 * - The press takes `DRAG_GESTURE_HOLD` ms, see there.
 * - `speed` is in pixels a second, 2500 times the density without it.
 * Mobilewright: `screen.gesture()`. mobilecli: `device.io.drag`
 */
export async function mobileDragGesture (session: Session, params: ScriptParams = {}) {
    const name = 'dragGesture'
    const { startX, startY, endX, endY, speed = DEFAULT_DRAG_SPEED * (session.device.screenSize?.density || 1) } = params
    if (!isNumber(endX) || !isNumber(endY)) {
        throw new Error(`"mobile: ${name}" needs the numbers endX and endY`)
    }
    if (!isNumber(speed) || speed <= 0) {
        throw new Error(`The 'speed' of "mobile: ${name}" must be a number above 0, got ${JSON.stringify(speed)}`)
    }
    const hasStart = startX !== undefined || startY !== undefined
    if (hasStart && (!isNumber(startX) || !isNumber(startY))) {
        throw new Error(`The startX and startY of "mobile: ${name}" must both be numbers, got ${JSON.stringify(startX)} and ${JSON.stringify(startY)}`)
    }
    const elementId = params.elementId ?? params.element
    let from: { x: number, y: number }
    if (elementId !== undefined) {
        if (typeof elementId !== 'string') {
            throw new TypeError(`The element of "mobile: ${name}" must be the id of an element, got ${JSON.stringify(elementId)}`)
        }
        const { node: { rect }, inView } = await waitForReachableInView(session, elementId)
        from = hasStart ? { x: rect.x + (startX as number), y: rect.y + (startY as number) } : getCenter(inView)
    } else if (hasStart) {
        from = { x: startX as number, y: startY as number }
    } else {
        throw new Error(`"mobile: ${name}" needs an elementId, or startX and startY`)
    }
    await act(session, 'device.io.drag', {
        from: { x: Math.round(from.x), y: Math.round(from.y) },
        to: { x: Math.round(endX), y: Math.round(endY) },
        hold: DRAG_GESTURE_HOLD,
        duration: Math.max(1, Math.round(Math.hypot(endX - from.x, endY - from.y) / speed * 1000))
    })
    return null
}
