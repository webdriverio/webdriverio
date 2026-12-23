import { waitForVisible } from '../../screen.js'
import type { Session } from '../../types.js'

/**
 * `getSize()` and `getLocation()`: the place and size of an element, in
 * points on iOS and in pixels on Android. It waits until the element is
 * visible, the same as Mobilewright, and never reads an element that can
 * not be seen. WebDriver does not wait, and also gives the rect of an
 * element that is not visible.
 * Mobilewright: `locator.boundingBox()`. mobilecli: `device.dump.ui`
 */
export async function getElementRect (session: Session, elementId: string) {
    const { rect: { x, y, width, height } } = await waitForVisible(session, elementId)
    return { x, y, width, height }
}
