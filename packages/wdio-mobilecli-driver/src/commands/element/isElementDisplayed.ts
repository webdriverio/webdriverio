import { getNode, getScreenSize } from '../../screen.js'
import { isNodeOnScreen, isNodeVisible } from '../../tree.js'
import type { Session } from '../../types.js'

/**
 * `isDisplayed()`, and with it `waitForDisplayed()`, `toBeDisplayed()` and
 * `scrollIntoView()`: the element is visible now. It does not wait, and an
 * element that is not on the screen is not displayed.
 *
 * On iOS the UI tree also has the elements that are scrolled away, so the
 * driver looks whether the element is on the screen, as XCUITest does.
 * Mobilewright does not: its `isVisible()` is true for such an element, and
 * its `scrollIntoViewIfNeeded()` has a check of its own. On Android these
 * elements are not in the tree.
 * Mobilewright: `locator.isVisible()`, and `waitFor()` with the state
 * `visible` or `hidden`. mobilecli: `device.dump.ui`, and `device.info` if
 * the size of the screen matters
 */
export async function isElementDisplayed (session: Session, elementId: string) {
    const node = await getNode(session, elementId)
    if (node === null || !isNodeVisible(node)) {
        return false
    }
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
