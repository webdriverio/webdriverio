import { waitForOnScreen } from '../../screen.js'
import type { Session } from '../../types.js'

/**
 * `getSize()` and `getLocation()`: the place and size of an element, in
 * points on iOS and in pixels on Android. It waits until the element is
 * visible and at least a part of it is on the screen, so it never reads an
 * element that can not be seen. On iOS that is also an element that is
 * scrolled away: it is in the UI tree, but `isDisplayed()` is false for it.
 * Mobilewright waits until the element is visible, but takes one that is
 * scrolled away. WebDriver does not wait, and also gives the rect of an
 * element that is not visible.
 * Mobilewright: `locator.boundingBox()`. mobilecli: `device.dump.ui`
 */
export async function getElementRect (session: Session, elementId: string) {
    const { rect: { x, y, width, height } } = await waitForOnScreen(session, elementId)
    return { x, y, width, height }
}
