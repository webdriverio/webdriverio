import { waitForReachable } from './reachable.js'
import { act, focusElement, isPickerWheel, textParams, turnPickerWheel } from '../../screen.js'
import type { Session, TextOptions } from '../../types.js'

/**
 * `addValue()`: add text to what is in the field. Wait until the element
 * is visible, enabled and not moving, tap it, wait until it has the focus,
 * then type. On iOS a field that is scrolled away is swiped onto the screen
 * first, as XCTest does before it types, see `waitForReachable`.
 * Mobilewright has no counterpart on a locator, it is `screen.keyboard`
 * typing after a tap. mobilecli: `device.io.text`, at the speed of the
 * setting `typingFrequency`
 *
 * On an iOS picker wheel it turns the wheel to the text, as XCUITest does.
 * mobilecli: `device.io.picker.set`
 * @param  options  the `CommandRuntimeOptions` of WebdriverIO, for
 *                  `addValue(text, { mask: true })`: the text is not logged
 */
export async function elementSendKeys (session: Session, elementId: string, text: string, options?: TextOptions) {
    const node = await waitForReachable(session, elementId)
    if (isPickerWheel(node)) {
        await turnPickerWheel(session, node, String(text), options)
        return null
    }

    await focusElement(session, elementId, node)
    if (text !== undefined && text !== null && String(text) !== '') {
        await act(session, 'device.io.text', textParams(session, String(text)), undefined, { mask: options?.mask === true })
    }
    return null
}
