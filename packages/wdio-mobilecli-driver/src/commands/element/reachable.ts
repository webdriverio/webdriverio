import { MAX_SCROLLS_TO_ELEMENT, scrollToVisible } from '../mobile/scrollScripts.js'
import { isScrolledAway, waitForActionable, waitForInView } from '../../screen.js'
import type { TreeNode } from '../../tree.js'
import type { Session } from '../../types.js'

/**
 * Wait until an element can be tapped: visible, enabled and not moving, see
 * `waitForActionable`. For `click()`, `setValue()`, `addValue()` and
 * `clearValue()`.
 * - On iOS the UI tree also has the elements that are scrolled away. Such
 *   an element is swiped onto the screen first, as XCTest scrolls an
 *   element into view before it taps it or types into it: toward the
 *   element, in its nearest parent that scrolls, at most
 *   `MAX_SCROLLS_TO_ELEMENT` times, see `scrollToVisible`. Without that,
 *   the tap went outside the screen.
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
    if (!await scrollToVisible(session, elementId)) {
        const { using, value } = session.elements.getQuery(elementId)
        throw new Error(`Element with the selector "${value}" (${using}): element found but not on the screen, and ${MAX_SCROLLS_TO_ELEMENT} swipes did not bring it there`)
    }
    const { node: scrolled, inView } = await waitForInView(session, elementId)
    return { ...scrolled, rect: inView }
}
