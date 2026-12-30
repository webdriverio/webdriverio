import { waitForReachable } from './reachable.js'
import { tapNode } from '../../screen.js'
import type { Session } from '../../types.js'

/**
 * `click()` and `tap()`: mobilecli has no click, both are a tap in the
 * middle of the element. It waits until the element is visible, enabled
 * and not moving, and on iOS swipes an element that is scrolled away onto
 * the screen first, as XCTest does, see `waitForReachable`.
 * Mobilewright: `locator.tap()`. mobilecli: `device.io.tap`, and
 * `device.io.scrollUntil` or `device.io.swipe` to scroll
 */
export async function elementClick (session: Session, elementId: string) {
    await tapNode(session, await waitForReachable(session, elementId))
    return null
}
