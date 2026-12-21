import { checkAttributeSupport, getAttributeDefinition } from '../../attributes.js'
import { readNode } from '../../screen.js'
import type { Session } from '../../types.js'

/**
 * `getAttribute(name)`: an attribute of the element, as Appium returns it,
 * see `attributes.ts`. It does not wait: the element is read as it is on
 * the screen, so `displayed` and `visible` can be `'false'`.
 * Mobilewright has no counterpart for every attribute, only
 * `locator.isChecked()`, `isSelected()` and `isFocused()`. mobilecli:
 * `device.dump.ui`
 */
export async function getElementAttribute (session: Session, elementId: string, name: string) {
    const attribute = getAttributeDefinition(session, name)
    await checkAttributeSupport(session, name, attribute)
    return attribute.read(await readNode(session, elementId), session)
}
