import { toGesture, type ActionSource } from '../../gestures.js'
import { act, sleep } from '../../screen.js'
import type { Session } from '../../types.js'

/**
 * `browser.action('pointer')` and `browser.actions()`: play a gesture with
 * one or more fingers. `dragAndDrop()`, `longPress()` and `click()` with a
 * `duration` of WebdriverIO use it. A move to an element waits until the element is
 * visible, enabled, not moving and on the screen. The time of the actions after the last
 * lift is waited, as with WebDriver; the time before the first touch is
 * skipped, as nothing touches the screen then.
 * Mobilewright: `screen.gesture()`. mobilecli: `device.io.gesture`
 */
export async function performActions (session: Session, sources: ActionSource[]) {
    const { actions, after } = await toGesture(session, sources)
    if (actions.length > 0) {
        await act(session, 'device.io.gesture', { actions })
    }
    if (after > 0) {
        await sleep(after)
    }
    return null
}
