import { ELEMENT_KEY } from 'webdriver'

import { PACKAGE_NAME } from './constants.js'
import { getCenter, waitForInView } from './screen.js'
import type { Session } from './types.js'

/**
 * `browser.action('pointer')`, and with it `swipe()`, `scrollIntoView()` and
 * `dragAndDrop()`, send the actions of the WebDriver protocol. mobilecli
 * plays a gesture with one call, `device.io.gesture`. The two look alike,
 * but mean something else in four places:
 * - WebDriver plays the actions of all fingers in ticks: the first action of
 *   every finger, then the second, and a tick takes as long as its longest
 *   action. In mobilecli every finger has its own timeline. So a finger that
 *   is done before the others in a tick holds still for the rest of it.
 * - A finger of mobilecli touches the screen only once. A pointer that goes
 *   down twice (a double tap) becomes two fingers, the second starts later,
 *   at least `MIN_TOUCH_GAP` ms after the first lifted. iOS takes two
 *   fingers that close together as a two-finger tap.
 * - mobilecli adds a `pause` after a move to the time of that move, which
 *   makes the move slower. A finger that holds still is therefore sent as a
 *   move to the place where it already is.
 * - mobilecli lifts every finger at the end of the gesture.
 * - A gesture of mobilecli starts with the first touch and ends with the
 *   last lift. The time of the actions before the first touch is skipped:
 *   nothing touches the screen then, so waiting would only be slower
 *   (WebdriverIO moves the finger to its start in 100 ms). The time after
 *   the last lift is waited, as WebDriver does: a test only has it when it
 *   asks for a pause after `up()`.
 */

interface PointerAction {
    type: string
    duration?: number
    x?: number
    y?: number
    button?: number
    origin?: 'viewport' | 'pointer' | Record<string, string>
}

/**
 * one input source of `performActions`
 */
export interface ActionSource {
    type: string
    id?: string
    actions?: PointerAction[]
}

/**
 * An action of `device.io.gesture`: whole numbers, `duration` in ms, and
 * `button` is the number of the finger
 */
export interface GestureAction {
    type: 'pause' | 'pointerMove' | 'pointerDown' | 'pointerUp'
    button: number
    x?: number
    y?: number
    duration?: number
}

interface Point {
    x: number
    y: number
}

/**
 * a finger from the moment it touches the screen until it lifts
 */
interface Touch {
    /**
     * ms after the start of the actions
     */
    downAt: number
    upAt?: number
    from: Point
    moves: (Point & { duration: number })[]
}

/**
 * a pointer while its actions are played
 */
interface Pointer {
    actions: PointerAction[]
    position: Point
    touch?: Touch
    /**
     * when the last touch of the pointer lifted
     */
    upAt?: number
}

const getDuration = (action?: PointerAction) => action?.duration ?? 0

/**
 * The least time between the lift of a pointer and its next touch. A pointer
 * that touches again is a new finger for mobilecli, and iOS takes two
 * fingers that follow each other within about 50 ms as one two-finger tap:
 * `doubleClick()` of WebdriverIO waits 10 ms, and Apple Maps zoomed out.
 * Measured on 2026-12-26 on Apple Maps, 4 times per gap: 10, 30 and 50 ms
 * zoomed out, 80, 100 and 150 ms zoomed in. Android takes two taps within
 * 300 ms as a double tap, so 100 ms is one there too. A shorter wait is
 * made longer: the actions of all pointers wait for it.
 */
export const MIN_TOUCH_GAP = 100

/**
 * The place a move goes to. The origin is the screen, the place of the
 * pointer, or the middle of the part of an element that is on the screen.
 * The driver waits until the element is visible, enabled, does not move
 * and a part of it is on the screen, as for a tap. WebDriver does not wait,
 * and fails for an element that is not in view.
 */
async function getTarget (session: Session, { x = 0, y = 0, origin = 'viewport' }: PointerAction, position: Point): Promise<Point> {
    if (origin === 'viewport') {
        return { x, y }
    }
    if (origin === 'pointer') {
        return { x: position.x + x, y: position.y + y }
    }
    const center = getCenter((await waitForInView(session, origin[ELEMENT_KEY])).inView)
    return { x: center.x + x, y: center.y + y }
}

/**
 * play the actions of all pointers, tick by tick
 * @return what every finger did, in the order in which they touched the
 *         screen, and how long all actions take
 */
async function getTouches (session: Session, sources: ActionSource[]): Promise<{ touches: Touch[], duration: number }> {
    const touches: Touch[] = []
    const pointers: Pointer[] = sources
        .filter(({ type }) => type === 'pointer')
        .map(({ actions = [] }) => ({ actions, position: { x: 0, y: 0 } }))
    const ticks = Math.max(0, ...sources.map(({ actions = [] }) => actions.length))
    let now = 0

    for (let tick = 0; tick < ticks; tick++) {
        const tickDuration = Math.max(...sources.map(({ actions = [] }) => getDuration(actions[tick])))

        /**
         * a pointer that touches the screen again waits `MIN_TOUCH_GAP`
         * after its last lift, and all other pointers with it
         */
        const wait = Math.max(0, ...pointers
            .filter(({ actions, upAt }) => actions[tick]?.type === 'pointerDown' && upAt !== undefined)
            .map(({ upAt }) => upAt! + MIN_TOUCH_GAP - now))
        if (wait > 0) {
            for (const pointer of pointers) {
                pointer.touch?.moves.push({ ...pointer.position, duration: wait })
            }
            now += wait
        }

        for (const pointer of pointers) {
            const action = pointer.actions[tick]
            let moved = 0

            if (action?.type === 'pointerMove') {
                pointer.position = await getTarget(session, action, pointer.position)
                moved = action.duration ?? tickDuration
                pointer.touch?.moves.push({ ...pointer.position, duration: moved })
            } else if (action?.type === 'pointerDown') {
                if (action.button) {
                    throw new Error(`The button ${action.button} of a pointer is not supported by ${PACKAGE_NAME}: a finger on the screen has no buttons.`)
                }
                pointer.touch = { downAt: now, from: pointer.position, moves: [] }
                touches.push(pointer.touch)
            } else if (action?.type === 'pointerUp') {
                if (pointer.touch) {
                    pointer.touch.upAt = now
                    pointer.upAt = now
                }
                pointer.touch = undefined
            } else if (action && action.type !== 'pause') {
                throw new Error(`The pointer action "${action.type}" is not supported by ${PACKAGE_NAME}.`)
            }

            if (tickDuration > moved) {
                pointer.touch?.moves.push({ ...pointer.position, duration: tickDuration - moved })
            }
        }
        now += tickDuration
    }

    if (pointers.some(({ touch }) => touch)) {
        throw new Error(`The actions end with a finger on the screen, which ${PACKAGE_NAME} does not support: end them with "up()".`)
    }
    return { touches, duration: now }
}

/**
 * Turn the actions of `performActions` into the actions of
 * `device.io.gesture`. mobilecli wants all actions of a finger after each
 * other. The gesture starts when the first finger touches the screen: a
 * touch screen does not see what a pointer does before that.
 * @return the actions, an empty list if no finger touches the screen, and
 *         the ms to wait after the gesture
 */
export async function toGesture (session: Session, sources: ActionSource[]): Promise<{ actions: GestureAction[], after: number }> {
    const unsupported = sources.find(({ type }) => type !== 'pointer' && type !== 'none')
    if (unsupported) {
        const hint = unsupported.type === 'key' ? ' To press keys, use browser.keys().' : ''
        throw new Error(`Actions of the type "${unsupported.type}" are not supported by ${PACKAGE_NAME}, only "pointer" is.${hint}`)
    }

    const { touches, duration } = await getTouches(session, sources)
    if (touches.length === 0) {
        return { actions: [], after: Math.round(duration) }
    }
    const start = Math.min(...touches.map(({ downAt }) => downAt))
    const end = Math.max(...touches.map(({ upAt = duration }) => upAt))
    const at = ({ x, y }: Point) => ({ x: Math.round(x), y: Math.round(y) })

    const actions = touches.flatMap(({ downAt, from, moves }, button): GestureAction[] => [
        ...(downAt > start ? [{ type: 'pause' as const, duration: Math.round(downAt - start), button }] : []),
        { type: 'pointerMove', ...at(from), button },
        { type: 'pointerDown', button },
        ...moves.map((move) => ({ type: 'pointerMove' as const, ...at(move), duration: Math.round(move.duration), button })),
        { type: 'pointerUp', button }
    ])
    return { actions, after: Math.round(duration - end) }
}
