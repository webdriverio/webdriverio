import type { GestureAction } from '../../gestures.js'
import { waitForReachableInView } from '../element/reachable.js'
import { act, getScreenSize } from '../../screen.js'
import type { Session } from '../../types.js'
import { type GestureArea, withGestureMargins } from './swipe.js'

/**
 * an element of WebdriverIO
 */
interface PinchElement {
    elementId?: string
    waitForExist (): Promise<unknown>
}

/**
 * the options of `pinch()` and `zoom()` of WebdriverIO
 */
export interface PinchAndZoomOptions {
    duration?: number
    scale?: number
}

type Gesture = 'pinch' | 'zoom'

const DEFAULT_SCALE = 0.5
const DEFAULT_DURATION = 1500
const MIN_SCALE = 0
const MAX_SCALE = 1
const MIN_DURATION_MS = 500
const MAX_DURATION_MS = 10000

/**
 * How far from the middle each finger of `mobile: pinch` touches the
 * screen to zoom in, or lifts to zoom out, in points: as `pinchStartGap` of
 * mobilecli, so that a zoom factor is a distance.
 */
export const PINCH_START_GAP = 30

/**
 * How long the fingers hold still at the end of a pinch that brings them
 * together, before they lift: the `pause(250)` of `pinchClose` of
 * UiAutomator. Without it the content can still move on with the fingers.
 */
export const PINCH_CLOSE_PAUSE = 250

/**
 * The `duration` and `scale` of `pinch()` and `zoom()`, with the defaults,
 * the checks and the errors of `validatePinchAndZoomOptions` of
 * WebdriverIO. A `duration` or `scale` that is not a number takes the
 * default, as in WebdriverIO.
 */
function getOptions (options: PinchAndZoomOptions | undefined): { duration: number, scale: number } {
    if (typeof options !== 'undefined' && (typeof options !== 'object' || options === null || Array.isArray(options))) {
        throw new TypeError('Options must be an object')
    }
    const { scale = DEFAULT_SCALE, duration = DEFAULT_DURATION } = Object.fromEntries(
        Object.entries(options ?? {}).filter(([, value]) => typeof value === 'number')
    ) as PinchAndZoomOptions

    /**
     * `NaN` fails these checks, unlike in WebdriverIO, where it reaches
     * Appium: mobilecli would get `null`
     */
    if (!(scale >= MIN_SCALE && scale <= MAX_SCALE)) {
        throw new Error(`The 'scale' option must be a number between ${MIN_SCALE} and ${MAX_SCALE}`)
    }
    if (!(duration >= MIN_DURATION_MS && duration <= MAX_DURATION_MS)) {
        throw new Error(`The 'duration' option must be between ${MIN_DURATION_MS} and ${MAX_DURATION_MS} ms (${MIN_DURATION_MS/1000} and ${MAX_DURATION_MS/1000}  seconds)`)
    }
    return { duration, scale }
}

type Direction = 'in' | 'out'

interface Point {
    x: number
    y: number
}

/**
 * where a finger touches the screen and where it lifts
 */
type FingerPath = [from: Point, to: Point]

/**
 * The part of an element that is on the screen, without a margin of 10% on
 * each side, as `getVisibleBoundsForGestures` of UiAutomator2, once it is
 * visible, enabled and not moving, as for every finger that goes to an
 * element, and at least a part of it is on the screen: on iOS the UI tree
 * also has the elements that are scrolled away, and both fingers have to
 * touch the screen, so such an element is swiped onto the screen first, as
 * XCTest does before `pinch`, see `waitForReachableInView`. On Android `isOnScreen` does not look, and the whole
 * element is the fallback for a part that the driver can not find.
 */
async function getElementArea (session: Session, elementId: string): Promise<GestureArea> {
    return withGestureMargins((await waitForReachableInView(session, elementId)).inView)
}

/**
 * The fingers of a pinch of UiAutomator2, `calcPinchCoordinates` of
 * `Gestures`: on the diagonal from the bottom left to the top right corner
 * of the area. Each finger moves between its corner and `percent` of the
 * way to the middle, `in` from the corner, `out` to it. With `percent` 1
 * both fingers meet in the middle.
 */
function getPinchPaths ({ left, top, right, bottom }: GestureArea, direction: Direction, percent: number): FingerPath[] {
    const offsetX = Math.trunc(Math.trunc((right - left) / 2) * percent)
    const offsetY = Math.trunc(Math.trunc((bottom - top) / 2) * percent)
    const outer: Point[] = [{ x: left, y: bottom }, { x: right, y: top }]
    const inner: Point[] = [{ x: left + offsetX, y: bottom - offsetY }, { x: right - offsetX, y: top + offsetY }]
    return outer.map((corner, finger) => direction === 'in' ? [corner, inner[finger]] : [inner[finger], corner])
}

/**
 * One `device.io.gesture` with two fingers that move at the same time, for
 * `duration` ms. A pinch `in` holds them still for `PINCH_CLOSE_PAUSE` ms
 * before they lift, as UiAutomator2 does. A duration of 0 is 1 ms, so the
 * move is not skipped.
 */
async function playPinch (session: Session, paths: FingerPath[], direction: Direction, duration: number) {
    const ms = Math.max(1, Math.round(duration))
    const at = ({ x, y }: Point) => ({ x: Math.round(x), y: Math.round(y) })
    const actions = paths.flatMap(([from, to], button): GestureAction[] => [
        { type: 'pointerMove', ...at(from), button },
        { type: 'pointerDown', button },
        { type: 'pointerMove', ...at(to), duration: ms, button },
        ...(direction === 'in' ? [{ type: 'pointerMove' as const, ...at(to), duration: PINCH_CLOSE_PAUSE, button }] : []),
        { type: 'pointerUp', button }
    ])
    await act(session, 'device.io.gesture', { actions })
}

/**
 * `$(selector).pinch()` and `$(selector).zoom()`: one `device.io.gesture`
 * with two fingers, the pinch of UiAutomator2 on both platforms, in place
 * of the Appium script that WebdriverIO sends (`mobile: pinch` on iOS,
 * `mobile: pinchCloseGesture` and `mobile: pinchOpenGesture` on Android).
 * - The fingers move on the diagonal from the bottom left to the top right
 *   corner of the element, see `getPinchPaths`. `pinch()` brings them
 *   together and zooms out, and holds them still for `PINCH_CLOSE_PAUSE`
 *   ms before they lift; `zoom()` spreads them and zooms in.
 * - `scale` is the size of the pinch as a part of the element, as
 *   `percent` of UiAutomator2, on iOS too: with 1 the fingers go from the
 *   corners to the middle, or the other way. On iOS WebdriverIO sends
 *   `scale` to XCUITest as a zoom factor.
 * - `duration` is how long the fingers move. On iOS WebdriverIO sends it to
 *   XCUITest as a velocity, on Android it makes a speed of it.
 * - The element is the part of it that is on the screen without a margin
 *   of 10% on each side, as UiAutomator2 takes it, so that both fingers
 *   touch the screen inside the element.
 * - It waits until the element is visible, enabled and not moving, as for
 *   every finger that goes to an element, and until at least a part of it
 *   is on the screen. An element that stays scrolled away fails when the
 *   time is up.
 * Mobilewright: `screen.gesture()` with two fingers. mobilecli:
 * `device.io.gesture`
 */
export async function pinchElement (session: Session, gesture: Gesture, element: PinchElement, options?: PinchAndZoomOptions) {
    const { duration, scale } = getOptions(options)
    /**
     * A replaced command does not get the wait of WebdriverIO for an
     * element that is not on the screen yet. The wait command finds it and
     * gives the element its id.
     */
    if (!element.elementId) {
        await element.waitForExist()
    }
    const direction: Direction = gesture === 'pinch' ? 'in' : 'out'
    const area = await getElementArea(session, element.elementId!)
    await playPinch(session, getPinchPaths(area, direction, scale), direction, duration)
}

export function pinch (session: Session, element: PinchElement, options?: PinchAndZoomOptions) {
    return pinchElement(session, 'pinch', element, options)
}

export function zoom (session: Session, element: PinchElement, options?: PinchAndZoomOptions) {
    return pinchElement(session, 'zoom', element, options)
}

/**
 * the params of a `mobile:` script, as an object
 */
type ScriptParams = Record<string, unknown>

/**
 * the element of a `mobile:` script: `elementId`, or `element`, its name
 * before Appium 1.22
 */
function getScriptElementId ({ elementId, element }: ScriptParams): string | undefined {
    const id = elementId ?? element
    if (id === undefined) {
        return undefined
    }
    if (typeof id !== 'string') {
        throw new TypeError(`The elementId of the script must be the id of an element, got ${JSON.stringify(id)}`)
    }
    return id
}

const isNumber = (value: unknown): value is number => typeof value === 'number' && Number.isFinite(value)

/**
 * The whole screen as it is held now, without the margins, for a script
 * without an element: XCUITest pinches on the app, which is the whole
 * screen, and the margins keep the fingers away from the edges, where iOS
 * has gestures of its own.
 */
async function getScreenArea (session: Session): Promise<GestureArea> {
    const { width, height } = await getScreenSize(session)
    return withGestureMargins({ x: 0, y: 0, width, height })
}

/**
 * The fingers of `mobile: pinch`: on the diagonal of the area through its
 * middle, as the other pinches, from `near` to `far` from the middle or
 * the other way.
 */
function getDiagonalPaths ({ left, top, right, bottom }: GestureArea, direction: Direction, near: number, far: number): FingerPath[] {
    const middle = { x: (left + right) / 2, y: (top + bottom) / 2 }
    const half = Math.hypot(right - left, bottom - top) / 2 || 1
    const unit = { x: (right - left) / 2 / half, y: (bottom - top) / 2 / half }
    const point = (sign: number, distance: number) => ({ x: middle.x + sign * unit.x * distance, y: middle.y - sign * unit.y * distance })
    return [-1, 1].map((sign) => direction === 'out'
        ? [point(sign, near), point(sign, far)]
        : [point(sign, far), point(sign, near)])
}

/**
 * `mobile: pinch` of XCUITest (iOS): one `device.io.gesture` with two
 * fingers on the element, or on the whole screen without one, as XCUITest
 * pinches on the app then. Both without a margin of 10% on each side.
 * - The fingers move on the diagonal from the bottom left to the top right
 *   corner, as the other pinches, see `getDiagonalPaths`.
 * - `scale` is the zoom factor of XCUITest: the distance between the
 *   fingers at the end against the start. Below 1 they come together, above
 *   1 they go apart. The fingers start or stop `PINCH_START_GAP` from the
 *   middle, so each one travels `PINCH_START_GAP` × (`scale` − 1) to zoom
 *   in and `PINCH_START_GAP` × (1 / `scale` − 1) to zoom out. At most to
 *   the corner: a bigger factor zooms as far as the element allows.
 * - `velocity` is in scale factor per second, as in XCUITest: the fingers
 *   move |`scale` − 1| / |`velocity`| seconds. Its sign is ignored.
 * - Fingers that come together hold still for `PINCH_CLOSE_PAUSE` ms
 *   before they lift, as with the other pinches.
 * Mobilewright: `screen.gesture()` with two fingers. mobilecli:
 * `device.io.gesture`
 */
export async function mobilePinch (session: Session, params: ScriptParams = {}) {
    const { scale, velocity } = params
    if (!isNumber(scale) || scale <= 0) {
        throw new Error(`The 'scale' of "mobile: pinch" must be a number above 0, got ${JSON.stringify(scale)}`)
    }
    if (!isNumber(velocity) || velocity === 0) {
        throw new Error(`The 'velocity' of "mobile: pinch" must be a number other than 0, got ${JSON.stringify(velocity)}`)
    }
    const elementId = getScriptElementId(params)
    const area = elementId ? await getElementArea(session, elementId) : await getScreenArea(session)
    const direction: Direction = scale < 1 ? 'in' : 'out'
    const distance = direction === 'out' ? PINCH_START_GAP * (scale - 1) : PINCH_START_GAP * (1 / scale - 1)
    const maxDistance = Math.max(0, Math.hypot(area.right - area.left, area.bottom - area.top) / 2 - PINCH_START_GAP)
    const paths = getDiagonalPaths(area, direction, PINCH_START_GAP, PINCH_START_GAP + Math.min(distance, maxDistance))

    await playPinch(session, paths, direction, Math.abs(scale - 1) / Math.abs(velocity) * 1000)
    return null
}

/**
 * The speed of `mobile: pinchOpenGesture` and `mobile: pinchCloseGesture`
 * without `speed`, in dp a second: the pixels a second are this times the
 * density of the screen, as in UiAutomator2. The density is the one of
 * `device.info` at the start of the session; a mobilecli that does not give
 * it counts as a density of 1, so the fingers move slower than with Appium.
 */
export const DEFAULT_PINCH_SPEED = 1000

/**
 * `mobile: pinchOpenGesture` and `mobile: pinchCloseGesture` of
 * UiAutomator2 (Android): one `device.io.gesture` with two fingers, as
 * `pinchOpen` and `pinchClose` of UiAutomator, on the element or on the
 * area of `left`, `top`, `width` and `height`.
 * - The fingers move on the diagonal from the bottom left to the top right
 *   corner, see `getPinchPaths`. `pinchCloseGesture` holds them still for
 *   `PINCH_CLOSE_PAUSE` ms before they lift.
 * - `percent` is the part of the way from the corners to the middle that
 *   the fingers move, as `scale` of `zoom()` and `pinch()`.
 * - `speed` is how many pixels a second each finger moves, see
 *   `DEFAULT_PINCH_SPEED` for the default: 1000 times the density.
 * - The element wins over the area, as in UiAutomator2. The element is the
 *   part of it on the screen without a margin of 10% on each side; an area
 *   is used as it is, without a wait.
 * Mobilewright: `screen.gesture()` with two fingers. mobilecli:
 * `device.io.gesture`
 */
export async function mobilePinchGesture (session: Session, direction: Direction, params: ScriptParams = {}) {
    const name = `mobile: ${direction === 'out' ? 'pinchOpenGesture' : 'pinchCloseGesture'}`
    const { percent, speed = DEFAULT_PINCH_SPEED * (session.device.screenSize?.density || 1), left, top, width, height } = params
    if (!isNumber(percent) || percent <= 0 || percent > 1) {
        throw new Error(`The 'percent' of "${name}" must be a number above 0 and at most 1, got ${JSON.stringify(percent)}`)
    }
    if (!isNumber(speed) || speed <= 0) {
        throw new Error(`The 'speed' of "${name}" must be a number above 0, got ${JSON.stringify(speed)}`)
    }
    const elementId = getScriptElementId(params)
    let area: GestureArea
    if (elementId) {
        area = await getElementArea(session, elementId)
    } else if (isNumber(left) && isNumber(top) && isNumber(width) && isNumber(height)) {
        area = { left: Math.round(left), top: Math.round(top), right: Math.round(left + width), bottom: Math.round(top + height) }
    } else {
        throw new Error(`"${name}" needs an elementId, or left, top, width and height`)
    }
    const paths = getPinchPaths(area, direction, percent)
    const [[from, to]] = paths

    await playPinch(session, paths, direction, Math.hypot(to.x - from.x, to.y - from.y) / speed * 1000)
    return null
}
