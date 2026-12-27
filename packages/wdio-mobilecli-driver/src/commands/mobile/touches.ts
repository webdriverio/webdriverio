import type { GestureAction } from '../../gestures.js'
import { MIN_TOUCH_GAP } from '../../gestures.js'
import { waitForReachableInView } from '../element/reachable.js'
import { act, getScreenSize } from '../../screen.js'
import type { Session } from '../../types.js'

/**
 * the params of a `mobile:` script, as an object
 */
type ScriptParams = Record<string, unknown>

interface Point {
    x: number
    y: number
}

interface Rect extends Point {
    width: number
    height: number
}

const isNumber = (value: unknown): value is number => typeof value === 'number' && Number.isFinite(value)
const isCount = (value: unknown): value is number => Number.isInteger(value) && (value as number) >= 1

/**
 * How far apart the fingers of one tap with more touches are, in points:
 * XCTest does not say. Far enough apart for iOS to see two fingers, close
 * enough to stay on a small element.
 */
export const TOUCH_SPACING = 40

/**
 * How long a finger of a tap touches the screen, in ms: XCTest does not
 * say. The hold of `device.io.doubletap` of mobilecli.
 */
export const TAP_HOLD = 50

/**
 * The time between the lift of one tap and the next one, in ms: XCTest
 * does not say. `MIN_TOUCH_GAP`: iOS takes taps that follow each other
 * sooner as one tap with more fingers.
 */
export const TAP_GAP = MIN_TOUCH_GAP

/**
 * The part of the element that is on the screen, once it is visible,
 * enabled, not moving and on the screen (on iOS one that is scrolled away
 * is swiped there first, see `waitForReachableInView`), or
 * the whole screen without an element, as XCUITest takes the app then.
 */
async function getTarget (session: Session, name: string, params: ScriptParams): Promise<Rect> {
    const elementId = params.elementId ?? params.element
    if (elementId === undefined) {
        const { width, height } = await getScreenSize(session)
        return { x: 0, y: 0, width, height }
    }
    if (typeof elementId !== 'string') {
        throw new TypeError(`The elementId of "mobile: ${name}" must be the id of an element, got ${JSON.stringify(elementId)}`)
    }
    return (await waitForReachableInView(session, elementId)).inView
}

const middleOf = ({ x, y, width, height }: Rect): Point => ({ x: x + width / 2, y: y + height / 2 })
const at = ({ x, y }: Point) => ({ x: Math.round(x), y: Math.round(y) })

/**
 * `numberOfTaps` taps with `numberOfTouches` fingers each, around a place.
 * A finger of mobilecli touches the screen once, so every tap has its own
 * fingers, which start `TAP_HOLD` + `TAP_GAP` ms after the ones before.
 */
async function tapWithFingers (session: Session, middle: Point, numberOfTaps: number, numberOfTouches: number) {
    const actions: GestureAction[] = []
    for (let tap = 0; tap < numberOfTaps; tap++) {
        for (let touch = 0; touch < numberOfTouches; touch++) {
            const button = tap * numberOfTouches + touch
            const place = at({ x: middle.x + (touch - (numberOfTouches - 1) / 2) * TOUCH_SPACING, y: middle.y })
            actions.push(
                ...(tap > 0 ? [{ type: 'pause' as const, duration: tap * (TAP_HOLD + TAP_GAP), button }] : []),
                { type: 'pointerMove', ...place, button },
                { type: 'pointerDown', button },
                { type: 'pointerMove', ...place, duration: TAP_HOLD, button },
                { type: 'pointerUp', button }
            )
        }
    }
    await act(session, 'device.io.gesture', { actions })
}

/**
 * `mobile: tapWithNumberOfTaps` of XCUITest: `numberOfTaps` taps with
 * `numberOfTouches` fingers each, both 1 by default, in the middle of the
 * element or of the screen without one. One `device.io.gesture`.
 * - The fingers of a tap are `TOUCH_SPACING` points apart on a horizontal
 *   line, they touch for `TAP_HOLD` ms, and the next tap comes `TAP_GAP` ms
 *   after the lift: XCTest does not say how it places and times them.
 * Mobilewright: `screen.gesture()`. mobilecli: `device.io.gesture`
 */
export async function mobileTapWithNumberOfTaps (session: Session, params: ScriptParams = {}) {
    const name = 'tapWithNumberOfTaps'
    const { numberOfTaps = 1, numberOfTouches = 1 } = params
    for (const [option, value] of Object.entries({ numberOfTaps, numberOfTouches })) {
        if (!isCount(value)) {
            throw new Error(`The '${option}' of "mobile: ${name}" must be a whole number of at least 1, got ${JSON.stringify(value)}`)
        }
    }
    const target = await getTarget(session, name, params)
    await tapWithFingers(session, middleOf(target), numberOfTaps as number, numberOfTouches as number)
    return null
}

/**
 * `mobile: twoFingerTap` of XCUITest: one tap with two fingers in the
 * middle of the element, or of the screen without one, see
 * `mobileTapWithNumberOfTaps` for how the fingers are placed.
 * Mobilewright: `screen.gesture()`. mobilecli: `device.io.gesture`
 */
export async function mobileTwoFingerTap (session: Session, params: ScriptParams = {}) {
    const target = await getTarget(session, 'twoFingerTap', params)
    await tapWithFingers(session, middleOf(target), 1, 2)
    return null
}

/**
 * The most a finger of `mobile: rotateElement` turns in one straight move,
 * in radians: mobilecli moves a finger on a straight line, so a turn is
 * cut in moves of at most 15 degrees.
 */
const ROTATE_STEP = Math.PI / 12

/**
 * `mobile: rotateElement` of XCUITest: two fingers turn `rotation` radians
 * around the middle of the element, or of the screen without one, at
 * `velocity` radians a second, as `rotate:withVelocity:` of XCTest. One
 * `device.io.gesture`.
 * - A positive `rotation` turns counterclockwise, a negative one clockwise,
 *   as in the docs of XCUITest. The sign of `velocity` is ignored.
 * - The fingers start left and right of the middle, a quarter of the
 *   shortest side of the element away from it: XCTest does not say where
 *   it places them. They move in steps of at most 15 degrees.
 * Mobilewright: `screen.gesture()`. mobilecli: `device.io.gesture`
 */
export async function mobileRotateElement (session: Session, params: ScriptParams = {}) {
    const name = 'rotateElement'
    const { rotation, velocity } = params
    if (!isNumber(rotation)) {
        throw new Error(`The 'rotation' of "mobile: ${name}" must be a number of radians, got ${JSON.stringify(rotation)}`)
    }
    if (!isNumber(velocity) || velocity === 0) {
        throw new Error(`The 'velocity' of "mobile: ${name}" must be a number of radians a second other than 0, got ${JSON.stringify(velocity)}`)
    }
    const target = await getTarget(session, name, params)
    const middle = middleOf(target)
    const radius = Math.min(target.width, target.height) / 4
    const steps = Math.max(1, Math.ceil(Math.abs(rotation) / ROTATE_STEP))
    const stepMs = Math.max(1, Math.round(Math.abs(rotation / velocity) * 1000 / steps))
    // y goes down on the screen, so a growing angle turns counterclockwise
    const place = (angle: number) => at({ x: middle.x + radius * Math.cos(angle), y: middle.y - radius * Math.sin(angle) })

    const actions = [0, Math.PI].flatMap((start, button): GestureAction[] => [
        { type: 'pointerMove', ...place(start), button },
        { type: 'pointerDown', button },
        ...Array.from({ length: steps }, (_, step): GestureAction => ({
            type: 'pointerMove', ...place(start + rotation * (step + 1) / steps), duration: stepMs, button
        })),
        { type: 'pointerUp', button }
    ])
    await act(session, 'device.io.gesture', { actions })
    return null
}
