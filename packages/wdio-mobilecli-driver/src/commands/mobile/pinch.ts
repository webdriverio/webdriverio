import { act, getInViewRect, getScreenSize, waitForActionableOnScreen } from '../../screen.js'
import type { Session } from '../../types.js'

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
 * How far from the middle each finger of `device.io.pinch` touches the
 * screen ("out") or lifts ("in"): `pinchStartGap` of mobilecli. A pinch
 * with `scale` 1 brings the fingers to the edges of the element.
 */
export const PINCH_START_GAP = 30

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

/**
 * a part of the screen to pinch in
 */
interface Area {
    x: number
    y: number
    width: number
    height: number
}

type Direction = 'in' | 'out'

/**
 * The part of an element that is on the screen, once it is visible,
 * enabled and not moving, as for every finger that goes to an element, and
 * at least a part of it is on the screen: on iOS the UI tree also has the
 * elements that are scrolled away, and both fingers have to touch the
 * screen. On Android `isOnScreen` does not look, and the whole element is
 * the fallback for a part that the driver can not find.
 */
async function getElementArea (session: Session, elementId: string): Promise<Area> {
    const { rect } = await waitForActionableOnScreen(session, elementId)
    return await getInViewRect(session, rect) ?? rect
}

/**
 * the most each finger can travel in an area: from its edge to
 * `PINCH_START_GAP` from its middle
 */
const getMaxDistance = ({ width }: Area) => width / 2 - PINCH_START_GAP

/**
 * One `device.io.pinch` in the middle of an area. The distance is at least
 * 1: mobilecli picks a distance itself for 0. The same goes for a duration
 * of 0.
 */
async function pinchArea (session: Session, { x, y, width, height }: Area, direction: Direction, distance: number, duration: number) {
    await act(session, 'device.io.pinch', {
        x: Math.round(x + width / 2),
        y: Math.round(y + height / 2),
        direction,
        distance: Math.max(1, Math.round(distance)),
        duration: Math.max(1, Math.round(duration))
    })
}

/**
 * `$(selector).pinch()` and `$(selector).zoom()`: one `device.io.pinch` in
 * the middle of the element, in place of the Appium script that WebdriverIO
 * sends (`mobile: pinch` on iOS, `mobile: pinchCloseGesture` and
 * `mobile: pinchOpenGesture` on Android).
 * - Two fingers on a horizontal line through the middle of the element.
 *   `pinch()` brings them together and zooms out, `zoom()` spreads them and
 *   zooms in.
 * - `scale` is the size of the pinch as a part of the element, as
 *   `percent` of UiAutomator2, on iOS too: with 1 the fingers go from the
 *   edges of the element to `PINCH_START_GAP` from its middle, or the
 *   other way. On iOS WebdriverIO sends `scale` to XCUITest as a zoom
 *   factor, which mobilecli has no option for.
 * - `duration` is how long the fingers move. On iOS WebdriverIO sends it to
 *   XCUITest as a velocity. mobilecli holds both fingers still for 50 ms
 *   before they move.
 * - The element is the part of it that is on the screen, as UiAutomator2
 *   takes its visible bounds, so that both fingers touch the screen.
 * - It waits until the element is visible, enabled and not moving, as for
 *   every finger that goes to an element, and until at least a part of it
 *   is on the screen. An element that stays scrolled away fails when the
 *   time is up.
 * Mobilewright: `screen.gesture()` with two fingers. mobilecli:
 * `device.io.pinch`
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
    const area = await getElementArea(session, element.elementId!)
    await pinchArea(session, area, gesture === 'pinch' ? 'in' : 'out', scale * getMaxDistance(area), duration)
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
 * The whole screen as it is held now, for a script without an element:
 * XCUITest pinches on the app, which is the whole screen.
 */
async function getScreenArea (session: Session): Promise<Area> {
    const { width, height } = await getScreenSize(session)
    return { x: 0, y: 0, width, height }
}

/**
 * `mobile: pinch` of XCUITest (iOS): one `device.io.pinch` on the element,
 * or on the whole screen without one, as XCUITest pinches on the app then.
 * - `scale` is the zoom factor of XCUITest: the distance between the
 *   fingers at the end against the start. Below 1 they come together, above
 *   1 they go apart. The fingers of mobilecli start or stop
 *   `PINCH_START_GAP` from the middle, so each one travels
 *   `PINCH_START_GAP` × (`scale` − 1) to zoom in and `PINCH_START_GAP` ×
 *   (1 / `scale` − 1) to zoom out. At most to the edge of the element: a
 *   bigger factor zooms as far as the element allows.
 * - `velocity` is in scale factor per second, as in XCUITest: the fingers
 *   move |`scale` − 1| / |`velocity`| seconds. Its sign is ignored.
 * Mobilewright: `screen.gesture()` with two fingers. mobilecli:
 * `device.io.pinch`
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

    await pinchArea(session, area, direction, Math.min(distance, getMaxDistance(area)), Math.abs(scale - 1) / Math.abs(velocity) * 1000)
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
 * UiAutomator2 (Android): one `device.io.pinch` on the element, or on the
 * area of `left`, `top`, `width` and `height`.
 * - `percent` is the part of the element or area that the fingers move
 *   over, as `scale` of `zoom()` and `pinch()`.
 * - `speed` is how many pixels a second each finger moves, see
 *   `DEFAULT_PINCH_SPEED` for the default: 1000 times the density.
 * - The element wins over the area, as in UiAutomator2. An area is used as
 *   it is, without a wait.
 * Mobilewright: `screen.gesture()` with two fingers. mobilecli:
 * `device.io.pinch`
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
    let area: Area
    if (elementId) {
        area = await getElementArea(session, elementId)
    } else if (isNumber(left) && isNumber(top) && isNumber(width) && isNumber(height)) {
        area = { x: left, y: top, width, height }
    } else {
        throw new Error(`"${name}" needs an elementId, or left, top, width and height`)
    }
    const distance = percent * getMaxDistance(area)

    await pinchArea(session, area, direction, distance, distance / speed * 1000)
    return null
}
