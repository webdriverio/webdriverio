import { MAX_SCROLLS_TO_ELEMENT, scrollToVisible } from '../mobile/scrollScripts.js'
import { isScrolledAway, waitForActionable, waitForInView } from '../../screen.js'
import type { TreeNode } from '../../tree.js'
import type { Session } from '../../types.js'

/**
 * Swipe an element that is scrolled away onto the screen, as XCTest
 * scrolls an element into view before it uses it: toward the element, in
 * its nearest parent that scrolls, at most `MAX_SCROLLS_TO_ELEMENT` times,
 * see `scrollToVisible`. Fails when the swipes do not bring it there.
 */
async function swipeOntoScreen (session: Session, elementId: string) {
    const result = await scrollToVisible(session, elementId)
    if (!result.found) {
        const { using, value } = session.elements.getQuery(elementId)
        throw new Error(`Element with the selector "${value}" (${using}): element found but not on the screen, and ` + (result.outOfTime
            ? `${result.swipes} swipes did not bring it there before the test timeout of ${session.testTimeout}ms`
            : `${MAX_SCROLLS_TO_ELEMENT} swipes did not bring it there`))
    }
}

/**
 * Wait until an element can be tapped: visible, enabled and not moving, see
 * `waitForActionable`. For `click()`, `setValue()`, `addValue()` and
 * `clearValue()`.
 * - On iOS the UI tree also has the elements that are scrolled away. Such
 *   an element is swiped onto the screen first, see `swipeOntoScreen`.
 *   Without that, the tap went outside the screen. On Android such an
 *   element is not in the tree, so WebdriverIO does not find it, as with
 *   Appium (decided on 2026-12-27: the driver can not tell an element below
 *   the screen from one that is not there yet).
 * - The swipes can stop when only a part of the element is on the screen,
 *   so after them the element has that part as its `rect`, and a tap in
 *   its middle hits it.
 * - An element on the screen costs no extra call, see `isScrolledAway`.
 */
export async function waitForReachable (session: Session, elementId: string): Promise<TreeNode> {
    const node = await waitForActionable(session, elementId)
    if (!await isScrolledAway(session, node)) {
        return node
    }
    await swipeOntoScreen(session, elementId)
    const { node: scrolled, inView } = await waitForInView(session, elementId)
    return { ...scrolled, rect: inView }
}

/**
 * Wait until a gesture can go to an element, as `waitForInView`: visible,
 * enabled, not moving, and a part of it on the screen, which it gives. On
 * iOS an element that is scrolled away is swiped onto the screen first, as
 * XCTest does before a gesture on an element (`doubleTap`, `press`,
 * `pinch`, `rotate`), see `swipeOntoScreen`. For `doubleClick()`,
 * `pinch()`, `zoom()` and the gesture scripts with an element.
 * Not for pointer actions: WebDriver does not scroll for them.
 * - The second wait uses the look of the first, so an element on the
 *   screen costs the same calls as `waitForInView`.
 * - `swiped` says whether it swiped: the swipes also move the other
 *   elements in the same parent, see `mobileDragFromToWithVelocity`.
 */
export async function waitForReachableInView (session: Session, elementId: string) {
    const node = await waitForActionable(session, elementId)
    const swiped = await isScrolledAway(session, node)
    if (swiped) {
        await swipeOntoScreen(session, elementId)
    }
    return { ...await waitForInView(session, elementId), swiped }
}
