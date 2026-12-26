import { MAX_SCROLLS_TO_ELEMENT, scrollToVisible } from '../mobile/scrollScripts.js'
import { act, getCenter, isScrolledAway, tapNode, waitForActionable, waitForInView } from '../../screen.js'
import type { Session } from '../../types.js'

/**
 * `click()` and `tap()`: mobilecli has no click, both are a tap in the
 * middle of the element. It waits until the element is visible, enabled
 * and not moving.
 * - On iOS the UI tree also has the elements that are scrolled away. Such
 *   an element is swiped onto the screen first, as XCTest scrolls an
 *   element into view before it taps it: toward the element, in its
 *   nearest parent that scrolls, at most `MAX_SCROLLS_TO_ELEMENT` times,
 *   see `scrollToVisible`. Without that, the tap went outside the screen.
 *   The swipes can stop when only a part of the element is on the screen,
 *   so the tap then goes to the middle of that part.
 * - An element on the screen costs no extra call, see `isScrolledAway`.
 * Mobilewright: `locator.tap()`. mobilecli: `device.io.tap`, and
 * `device.io.scrollUntil` or `device.io.swipe` to scroll
 */
export async function elementClick (session: Session, elementId: string) {
    const node = await waitForActionable(session, elementId)
    if (!await isScrolledAway(session, node)) {
        await tapNode(session, node)
        return null
    }
    if (!await scrollToVisible(session, elementId)) {
        const { using, value } = session.elements.getQuery(elementId)
        throw new Error(`Element with the selector "${value}" (${using}): element found but not on the screen, and ${MAX_SCROLLS_TO_ELEMENT} swipes did not bring it there`)
    }
    const { x, y } = getCenter((await waitForInView(session, elementId)).inView)
    await act(session, 'device.io.tap', { x, y })
    return null
}
