import { PACKAGE_NAME } from '../../constants.js'
import type { Session } from '../../types.js'
import { mobilePinch, mobilePinchGesture } from '../mobile/pinch.js'
import { mobileDragFromToForDuration, mobileDragFromToWithVelocity, mobileDragGesture } from '../mobile/drag.js'
import {
    mobileFlingGesture, mobileScroll, mobileScrollBackTo, mobileScrollGesture, mobileScrollToElement, mobileScrollToSelector, mobileSwipe
} from '../mobile/scrollScripts.js'
import { mobileSwipeGesture } from '../mobile/swipe.js'
import { mobileDoubleTap, mobileLongPress, mobileTap } from '../mobile/tap.js'
import { mobileRotateElement, mobileTapWithNumberOfTaps, mobileTwoFingerTap } from '../mobile/touches.js'

type MobileScript = (session: Session, params?: Record<string, unknown>) => Promise<unknown>

/**
 * The `mobile:` scripts of Appium that the driver runs with mobilecli, by
 * platform: the scripts of XCUITest on iOS and of UiAutomator2 on Android,
 * as Appium only knows the scripts of the driver of the platform.
 */
export const MOBILE_SCRIPTS: Record<'ios' | 'android', Record<string, MobileScript>> = {
    ios: {
        pinch: mobilePinch,
        tap: (session, params) => mobileTap(session, 'tap', params),
        doubleTap: (session, params) => mobileDoubleTap(session, 'doubleTap', params),
        touchAndHold: (session, params) => mobileLongPress(session, 'touchAndHold', params),
        dragFromToWithVelocity: mobileDragFromToWithVelocity,
        dragFromToForDuration: mobileDragFromToForDuration,
        swipe: mobileSwipe,
        scroll: mobileScroll,
        scrollToElement: mobileScrollToElement,
        twoFingerTap: mobileTwoFingerTap,
        tapWithNumberOfTaps: mobileTapWithNumberOfTaps,
        rotateElement: mobileRotateElement
    },
    android: {
        pinchOpenGesture: (session, params) => mobilePinchGesture(session, 'out', params),
        pinchCloseGesture: (session, params) => mobilePinchGesture(session, 'in', params),
        clickGesture: (session, params) => mobileTap(session, 'clickGesture', params),
        doubleClickGesture: (session, params) => mobileDoubleTap(session, 'doubleClickGesture', params),
        longClickGesture: (session, params) => mobileLongPress(session, 'longClickGesture', params),
        swipeGesture: mobileSwipeGesture,
        dragGesture: mobileDragGesture,
        scrollGesture: mobileScrollGesture,
        flingGesture: mobileFlingGesture,
        scroll: mobileScrollToSelector,
        scrollBackTo: mobileScrollBackTo
    }
}

/**
 * `browser.execute('mobile: <name>', params)`: an Appium script, run with
 * mobilecli. As in Appium, the name may have spaces after `mobile:`, and
 * the params are the first argument. JavaScript can not run in a native
 * app, and a `mobile:` script that is not in `MOBILE_SCRIPTS` fails with
 * the scripts that are supported.
 * mobilecli: see the script
 */
export async function executeScript (session: Session, script: string, args: unknown[] = []) {
    const platform = session.device.platform === 'android' ? 'android' : 'ios'
    const scripts = MOBILE_SCRIPTS[platform]
    const name = /^mobile:\s*(\S+)\s*$/.exec(script)?.[1]
    const run = name !== undefined && Object.hasOwn(scripts, name) ? scripts[name] : undefined

    if (!run) {
        const supported = Object.keys(scripts).map((key) => `"mobile: ${key}"`).join(', ')
        const what = name === undefined ? 'JavaScript' : `the script "mobile: ${name}"`
        throw new Error(`The command "executeScript" with ${what} is not supported by ${PACKAGE_NAME}. Supported on ${platform === 'ios' ? 'iOS' : 'Android'}: ${supported}`)
    }

    const [params] = args
    if (params !== undefined && (typeof params !== 'object' || params === null || Array.isArray(params))) {
        throw new TypeError(`The params of "mobile: ${name}" must be an object`)
    }
    return run(session, params as Record<string, unknown> | undefined)
}
