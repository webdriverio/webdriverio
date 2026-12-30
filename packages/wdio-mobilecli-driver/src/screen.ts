import logger from '@wdio/logger'
import { ELEMENT_KEY } from 'webdriver'

import { PACKAGE_NAME, SUPPORTED_STRATEGIES } from './constants.js'
import { ElementError, type Observation } from './elements.js'
import { findNodes, isNodeEnabled, isNodeOnScreen, isNodeVisible, toTreeSelector, type DumpResult, type TreeNode } from './tree.js'
import type { DeviceInfo, DeviceInfoResult, Session, TextOptions } from './types.js'

const log = logger(PACKAGE_NAME)

/**
 * What the commands share. mobilecli only knows the screen, not elements:
 * every command reads the UI tree (`device.dump.ui`) and looks up its
 * element in it.
 *
 * The commands wait the way Mobilewright does (`locator.ts` of
 * `mobilewright-core`), so that a test does not need waits of its own:
 * - an action (tap, type, clear) waits until the element is visible, is
 *   enabled and has stable bounds
 * - a read (text, value) waits until the element is visible
 * How long they wait is a setting of the session, see `getWaitOptions`.
 *
 * A look at the screen is the slow part (100 to 250 ms), so the driver
 * remembers what it saw of an element, see `Observation`. WebdriverIO finds
 * an element and sends the command for it right after: the command uses
 * what the find saw.
 */

export const sleep = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms))

/**
 * the UI tree of what is on the screen now
 */
export async function dumpUI (session: Session) {
    const result = await session.rpc.call<DumpResult>('device.dump.ui', { deviceId: session.device.id })
    const dump = { ...result, elements: result?.elements || [] }
    session.lastDump = { tree: dump.elements, at: Date.now(), served: new Map() }
    return dump
}

/**
 * forget what the driver saw of the screen
 */
export function forgetScreen (session: Session) {
    session.elements.forgetObservations()
    session.lastDump = undefined
}

/**
 * Do something on the screen. What the driver saw of the elements is not
 * true anymore after it.
 * @param  options.mask  hide the `text` or `value` of the call in the log,
 *                       see `RpcClient.call`
 */
export async function act (
    session: Session,
    method: string,
    params: Record<string, unknown> = {},
    timeout?: number,
    { mask = false }: { mask?: boolean } = {}
) {
    forgetScreen(session)
    try {
        return await session.rpc.call(method, { deviceId: session.device.id, ...params }, timeout, { mask })
    } finally {
        forgetScreen(session)
    }
}

/**
 * Find elements on the screen and give them an id. It does not wait:
 * WebdriverIO waits for an element that a command needs.
 *
 * Finds share a look at the screen. A test often finds several elements in
 * a row to read from them (`expect($(a)).toHaveText()`, then `$(b)`, ...),
 * and every look takes 100 to 250 ms. A find uses the last look if
 * - it is less than `screenFreshTime` ms old and the driver did nothing on
 *   the screen since,
 * - the selector matches in it: an element that is not there may have come
 *   since, and a wait for an element needs a new look every time,
 * - and this selector was searched in it less than `maxSearchesPerScreen`
 *   times. WebdriverIO searches a second time right after its wait found
 *   the element. More often is a wait until the element is gone, which
 *   needs a new look every time.
 * @return the element references, in the order of the UI tree
 */
export async function findElementReferences (session: Session, requestedUsing: string, requestedValue: string) {
    const selector = toTreeSelector(requestedUsing, requestedValue, session.device.platform)
    if (!selector) {
        const error = new Error(
            `The selector "${requestedValue}" uses the strategy "${requestedUsing}", which ${PACKAGE_NAME} does not support. ` +
            `Supported are: ${SUPPORTED_STRATEGIES.join(', ')}, and a css selector that is only a class, such as "android.webkit.WebView".`
        )
        error.name = 'invalid selector'
        throw error
    }

    const { using, value } = selector
    session.elements.rememberSearch(using, value)
    const key = JSON.stringify([using, value])
    const platform = session.device.platform
    const { screenFreshTime, maxSearchesPerScreen, stabilityWindow } = session.settings
    let dump = session.lastDump
    let nodes = dump && Date.now() - dump.at < screenFreshTime && (dump.served.get(key) || 0) < maxSearchesPerScreen
        ? findNodes(dump.tree, platform, using, value)
        : []
    if (nodes.length === 0) {
        await dumpUI(session)
        dump = session.lastDump!
        nodes = findNodes(dump.tree, platform, using, value)
    }
    dump!.served.set(key, (dump!.served.get(key) || 0) + 1)

    return nodes.map((node, index) => {
        const elementId = session.elements.register({ using, value, index })
        session.elements.observe(elementId, node, stabilityWindow, dump!.at)
        return { [ELEMENT_KEY]: elementId }
    })
}

/**
 * look at the screen for an element and remember what was seen
 * @return `null` if the element is not on the screen
 * @throws `no such element` if the id is not of this session
 */
async function look (session: Session, elementId: string): Promise<Observation | null> {
    const { elements: tree } = await dumpUI(session)
    try {
        const node = session.elements.resolve(elementId, tree, session.device.platform)
        return session.elements.observe(elementId, node, session.settings.stabilityWindow, session.lastDump!.at)
    } catch (error) {
        if (error instanceof ElementError && error.name === 'stale element reference') {
            session.elements.forgetObservation(elementId)
            return null
        }
        throw error
    }
}

/**
 * an element as it is on the screen now, without waiting
 * @return `null` if the element is not on the screen
 * @throws `no such element` if the id is not of this session
 */
export async function getNode (session: Session, elementId: string): Promise<TreeNode | null> {
    return (await look(session, elementId))?.node ?? null
}

/**
 * An element as it is on the screen, without waiting: what the find saw of
 * it right before, else a new look.
 * @throws `stale element reference` if the element is not on the screen,
 *         so that WebdriverIO finds it again, and `no such element` if the
 *         id is not of this session
 */
export async function readNode (session: Session, elementId: string): Promise<TreeNode> {
    const seen = session.elements.getObservation(elementId, session.settings.screenFreshTime) || await look(session, elementId)
    if (!seen) {
        const { using, value } = session.elements.getQuery(elementId)
        throw new ElementError('stale element reference', `The element with the selector "${value}" (${using}) is not on the screen anymore`)
    }
    return seen.node
}

/**
 * The part of an element that is on the screen in the last look, without
 * a new one, `undefined` if no part of it is on the screen or the look
 * does not have it. Only right after a wait for an element, whose last
 * look showed a screen that holds still. Without a last look, a new one.
 * @throws `no such element` if the id is not of this session
 */
export async function getInViewInLastLook (session: Session, elementId: string): Promise<TreeNode['rect'] | undefined> {
    let node: TreeNode | null
    if (session.lastDump) {
        try {
            node = session.elements.resolve(elementId, session.lastDump.tree, session.device.platform)
        } catch (error) {
            if (error instanceof ElementError && error.name === 'stale element reference') {
                return undefined
            }
            throw error
        }
    } else {
        node = await getNode(session, elementId)
    }
    return node && isNodeVisible(node) ? getInViewRect(session, node.rect) : undefined
}

/**
 * The size of the screen as the device is held now. `session.device` has
 * the size of `device.info` at the start of the session, and the driver
 * keeps it there: it only changes when the device turns, and a turn shows
 * in the UI tree. After a turn the screen is wider or taller than before,
 * and so is the element at the top of the tree, the app or the screen
 * itself. A dialog or a part of the screen never is.
 * - With a last look at the screen that shows no turn: the size that the
 *   driver has, without a call. A wait for an element looks at the screen
 *   before every gesture, so a gesture on an element costs no call.
 * - Without a last look, as after an action (the driver forgets the screen
 *   then), or after a turn: `device.info` again, and the driver keeps the
 *   new size.
 * A turn from outside the driver (the app, adb, simctl) between the last
 * look and a command that does not look itself is not seen.
 */
export async function getScreenSize (session: Session): Promise<NonNullable<DeviceInfo['screenSize']>> {
    const known = session.device.screenSize
    if (known && session.lastDump && !hasTurned(session.lastDump.tree, known)) {
        return known
    }
    const { device } = await session.rpc.call<DeviceInfoResult>('device.info', { deviceId: session.device.id })
    if (device.screenSize) {
        session.device = { ...session.device, screenSize: { ...known, ...device.screenSize } }
    }
    return session.device.screenSize ?? { width: Infinity, height: Infinity }
}

/**
 * Whether an element at the top of the UI tree is wider or taller than the
 * screen of that size: then the device turned. A pixel more is rounding.
 */
function hasTurned (tree: TreeNode[], { width, height }: NonNullable<DeviceInfo['screenSize']>) {
    return tree.some(({ rect }) => rect.width > width + 1 || rect.height > height + 1)
}

/**
 * the place and size of every element, to see whether the screen moves
 */
function getLayout (nodes: TreeNode[]): string {
    const rects: string[] = []
    const visit = ({ rect, children }: TreeNode) => {
        rects.push(`${rect.x},${rect.y},${rect.width},${rect.height}`)
        children?.forEach(visit)
    }
    nodes.forEach(visit)
    return rects.join(' ')
}

/**
 * how long `waitForStillScreen` waits at most, for a screen with an
 * animation that never stops
 */
export const STILL_SCREEN_TIMEOUT = 2000

/**
 * How long every element has to stay at its place. Two looks right after
 * each other are not enough: a carousel holds still for about 100 ms after
 * the finger lifts, and then moves on to its next card.
 */
export const STILL_SCREEN_WINDOW = 300

/**
 * Wait until the screen does not move anymore: the looks at the screen show
 * every element at the same place for `STILL_SCREEN_WINDOW` ms. On iOS
 * `device.io.swipe` returns while the content still scrolls on. The last
 * look is kept, so the find of the next command can use it.
 *
 * On Android one look is enough: `device.dump.ui` itself waits until the
 * UI was quiet for 500 ms (`waitForIdle` in `UiTreeSerializer.java` of
 * mobilecli). Without it a command that does not look at the screen, such
 * as a screenshot or a tap at a place, would come while the content still
 * moves: `device.io.swipe` returns when the finger lifts, and a carousel
 * snaps to its card after that. The look is kept for the next command.
 */
export async function waitForStillScreen (session: Session) {
    if (session.device.platform === 'android') {
        await dumpUI(session)
        return
    }
    const deadline = Date.now() + STILL_SCREEN_TIMEOUT
    let layout = getLayout((await dumpUI(session)).elements)
    let stillSince = Date.now()

    while (Date.now() < deadline) {
        await sleep(session.settings.stabilityDelay)
        const next = getLayout((await dumpUI(session)).elements)
        if (next !== layout) {
            layout = next
            stillSince = Date.now()
        } else if (Date.now() - stillSince >= STILL_SCREEN_WINDOW) {
            return
        }
    }
}

type Check = 'visible' | 'onScreen' | 'actionable' | 'inView'

/**
 * whether a check needs the element to be enabled and not moving
 */
const isActionCheck = (check: Check) => check === 'actionable' || check === 'inView'

/**
 * an element that passed a check, with the part of it that is on the
 * screen for `inView`
 */
interface Found {
    node: TreeNode
    inView?: TreeNode['rect']
}

/**
 * Why an element that Appium finds may not be in the UI tree of mobilecli,
 * for the error of an element that is not found
 */
export const NOT_IN_TREE_HINT = 'Mobilecli leaves the on-screen keyboard and the status bar out of its UI tree, ' +
    'and elements without a label, an id or a text that can not be tapped.'

/**
 * why an element does not pass a check, `undefined` if it does
 */
function getReason (node: TreeNode | undefined, check: Check) {
    if (!node) {
        return 'no matching element found'
    }
    if (!isNodeVisible(node)) {
        return 'element found but not visible'
    }
    if (isActionCheck(check) && !isNodeEnabled(node)) {
        return 'element found but not enabled'
    }
}

/**
 * Wait until an element passes a check.
 * - `visible`, for a command that reads from the element. It is
 *   `locator.resolveVisible()` of Mobilewright.
 * - `onScreen`, for a command that reads where the element is: it is
 *   visible, and at least a part of it is on the screen, see `isOnScreen`.
 * - `actionable`, for a command that uses the element: it is visible,
 *   enabled, and at the same place in two looks at the screen, so it is not
 *   moving. It is `locator.resolveActionable()` of Mobilewright.
 * - `inView`, for a finger that goes to the element: `actionable`, and at
 *   least a part of it is on the screen, which it gives. On iOS the UI tree
 *   also has the elements that are scrolled away, and a finger that goes
 *   there would touch outside the screen.
 *
 * Mobilewright looks at the screen itself, twice for `actionable`. The
 * driver counts the looks of WebdriverIO: it found the element right before
 * the command (one look), or it waited for the element and then found it
 * (two looks). So a command mostly needs one more look or none.
 * The place on the screen is looked at once the element does not move, so
 * a look that is followed by another one costs no call for it.
 * @return the element as it is on the screen
 */
async function waitFor (session: Session, elementId: string, check: Check): Promise<Found> {
    const { timeout, interval } = session.wait
    const { screenFreshTime, stabilityDelay } = session.settings
    const deadline = Date.now() + timeout
    let seen = session.elements.getObservation(elementId, screenFreshTime) || null

    while (true) {
        seen = seen || await look(session, elementId)
        let reason = getReason(seen?.node, check)

        if (seen && !reason) {
            /**
             * an element that keeps moving is used where it is when the
             * time is up, the same as in Mobilewright
             */
            if (isActionCheck(check) && !seen.stable && Date.now() < deadline) {
                await sleep(stabilityDelay)
                seen = null
                continue
            }
            const found = await getFound(session, seen.node, check)
            if (found) {
                return found
            }
            reason = 'element found but not on the screen'
        }
        if (Date.now() >= deadline) {
            const { using, value } = session.elements.getQuery(elementId)
            const hint = seen ? '' : `. ${NOT_IN_TREE_HINT}`
            const error = new Error(`Element with the selector "${value}" (${using}): ${reason} after ${timeout}ms${hint}`)
            /**
             * Not a WebDriver error name on purpose: for `stale element
             * reference` and `element not interactable` WebdriverIO
             * waits a second time.
             */
            error.name = 'MobilecliTimeoutError'
            throw error
        }
        await sleep(interval)
        seen = null
    }
}

/**
 * The element of a check that it passed, `undefined` if it is not on the
 * screen for `onScreen` or `inView`.
 * - `onScreen` uses `isOnScreen`.
 * - `inView` reads the part on the screen with `getInViewRect`, which also
 *   says whether there is one: one look at the size of the screen at most.
 *   On Android, and without the size of the screen, `isOnScreen` counts an
 *   element as on the screen, so the whole element is the part when
 *   `getInViewRect` finds none.
 */
async function getFound (session: Session, node: TreeNode, check: Check): Promise<Found | undefined> {
    if (check === 'onScreen') {
        return await isOnScreen(session, node) ? { node } : undefined
    }
    if (check !== 'inView') {
        return { node }
    }
    const inView = await getInViewRect(session, node.rect)
    if (inView) {
        return { node, inView }
    }
    return session.device.platform === 'android' || !session.device.screenSize ? { node, inView: node.rect } : undefined
}

export async function waitForVisible (session: Session, elementId: string) {
    return (await waitFor(session, elementId, 'visible')).node
}

export async function waitForOnScreen (session: Session, elementId: string) {
    return (await waitFor(session, elementId, 'onScreen')).node
}

export async function waitForActionable (session: Session, elementId: string) {
    return (await waitFor(session, elementId, 'actionable')).node
}

/**
 * Wait until a finger can go to an element: it is visible, enabled, not
 * moving, and a part of it is on the screen, see `waitFor`.
 * @return the element, and the part of it that is on the screen
 */
export async function waitForInView (session: Session, elementId: string) {
    const { node, inView } = await waitFor(session, elementId, 'inView')
    return { node, inView: inView! }
}

/**
 * Whether at least a part of an element is on the screen. On iOS the UI
 * tree also has the elements that are scrolled away, so the driver looks
 * whether the element is on the screen, as XCUITest does. On Android these
 * elements are not in the tree.
 */
export async function isOnScreen (session: Session, node: TreeNode) {
    const size = session.device.screenSize
    if (session.device.platform === 'android' || !size) {
        return true
    }
    /**
     * most elements are on the screen in portrait and in landscape, which
     * saves a call
     */
    const shortest = Math.min(size.width, size.height)
    return isNodeOnScreen(node, { width: shortest, height: shortest }) || isNodeOnScreen(node, await getScreenSize(session))
}

/**
 * Whether an element is scrolled away on iOS: visible in the UI tree, but
 * not on the screen. On Android such an element is not in the tree.
 * An element on the screen of the size that the driver has, as most are, is
 * on the screen. Only for one outside it the driver checks the size of the
 * screen as it is now, as the device may have turned since, see
 * `getScreenSize`. So an element that only a turn took off the screen counts
 * as on the screen.
 */
export async function isScrolledAway (session: Session, node: TreeNode) {
    const size = session.device.screenSize
    if (session.device.platform !== 'ios' || !size || !isNodeVisible(node) || isNodeOnScreen(node, size)) {
        return false
    }
    return !await isOnScreen(session, node)
}

/**
 * The middle of the part of an element that is on the screen, from
 * `waitForInView`: the "in-view center point" of WebDriver. A finger that
 * moves to an element that is partly scrolled away goes to the part that
 * can be seen.
 */
export function getCenter ({ x, y, width, height }: TreeNode['rect']) {
    return { x: Math.floor(x + width / 2), y: Math.floor(y + height / 2) }
}

/**
 * The part of an element that is on the screen, `undefined` if no part of
 * it is.
 */
export async function getInViewRect (session: Session, { x, y, width, height }: TreeNode['rect']): Promise<TreeNode['rect'] | undefined> {
    const size = session.device.screenSize
    /**
     * most elements are on the screen in portrait and in landscape, which
     * saves a call
     */
    const shortest = size ? Math.min(size.width, size.height) : 0
    const inSquare = x >= 0 && y >= 0 && x + width <= shortest && y + height <= shortest
    const screen = inSquare ? { width: shortest, height: shortest } : await getScreenSize(session)
    const left = Math.max(0, x)
    const right = Math.min(screen.width, x + width)
    const top = Math.max(0, y)
    const bottom = Math.min(screen.height, y + height)

    if (left >= right || top >= bottom) {
        return undefined
    }
    return { x: left, y: top, width: right - left, height: bottom - top }
}

/**
 * Tap in the middle of an element (`device.io.tap`). mobilecli taps on a
 * place on the screen and only takes whole numbers.
 */
export async function tapNode (session: Session, { rect }: TreeNode) {
    await act(session, 'device.io.tap', {
        x: Math.round(rect.x + rect.width / 2),
        y: Math.round(rect.y + rect.height / 2)
    })
}

/**
 * Only iOS has picker wheels, an Android dropdown is a list whose item is
 * tapped
 */
export function isPickerWheel ({ type }: TreeNode) {
    return type === 'PickerWheel'
}

/**
 * Turn a picker wheel to a value (`device.io.picker.set`), as XCUITest does
 * for `sendKeys` on a picker wheel: typing does not move a wheel. mobilecli
 * fails if the wheel has no such value.
 * Mobilewright has no counterpart.
 * @param  options  for `{ mask: true }`: the value is not logged
 */
export async function turnPickerWheel (session: Session, { rect }: TreeNode, value: string, options?: TextOptions) {
    await act(session, 'device.io.picker.set', {
        x: Math.round(rect.x + rect.width / 2),
        y: Math.round(rect.y + rect.height / 2),
        value
    }, undefined, { mask: options?.mask === true })
}

/**
 * The params of `device.io.fill` and `device.io.text`: the text, and the
 * speed of the setting `typingFrequency` when it is set. Without it
 * mobilecli picks the speed, 60 characters a second on iOS when the
 * keyboard is up. It is `maxTypingFrequency` of Appium. Only iOS types key
 * by key: mobilecli ignores it on Android, and a mobilecli without it
 * ignores it too.
 */
export function textParams (session: Session, text: string): { text: string, typingFrequency?: number } {
    const { typingFrequency } = session.settings
    return typingFrequency === undefined ? { text } : { text, typingFrequency }
}

/**
 * Give an element the focus for `device.io.fill`, which fills the field
 * that has the focus: wait until the element can be used, and tap it if it
 * does not have the focus yet.
 *
 * Mobilewright always taps (`locator._resolveAndTap()`). The driver does
 * not tap an element that has the focus, because of iOS: a tap on a field
 * that has the focus and text opens the edit menu (Select All, Paste), the
 * field loses the focus, and the fill after it changes nothing. Measured on
 * the iOS 27 simulator: a second fill of the same field, 2 s after the
 * first, kept the old text in 3 of 4 tries with the tap and in 0 of 4
 * without it.
 */
export async function focusForFill (session: Session, elementId: string, node?: TreeNode) {
    node ??= await waitForActionable(session, elementId)
    if (node.focused !== true) {
        await tapNode(session, node)
    }
}

/**
 * Give an element the focus for `device.io.text`, which types into the
 * field that has the focus. Mobilewright has no counterpart: its `fill()`
 * uses `device.io.fill`, which does not need this.
 * - an element that has the focus is not tapped, so the cursor stays where
 *   it is
 * - else it is tapped, and the driver waits until the UI tree says that the
 *   element has the focus: a field only has it some time after the tap,
 *   and text that is sent right away is lost. Not every element says so:
 *   after `focusTimeout` the driver goes on.
 */
export async function focusElement (session: Session, elementId: string, node?: TreeNode) {
    const { interval } = session.wait
    const { focusTimeout } = session.settings
    node ??= await waitForActionable(session, elementId)
    if (node.focused === true) {
        return
    }

    await tapNode(session, node)

    const deadline = Date.now() + focusTimeout
    while (Date.now() < deadline) {
        if ((await getNode(session, elementId))?.focused === true) {
            return
        }
        await sleep(interval)
    }
    log.debug(`The element ${elementId} did not get the focus within ${focusTimeout}ms after the tap`)
}
