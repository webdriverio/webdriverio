import path from 'node:path'
import { describe, it, expect, vi, afterEach } from 'vitest'

import { executeScript } from '../../../src/commands/browser/executeScript.js'
import { TAP_GAP, TAP_HOLD, TOUCH_SPACING, mobileRotateElement, mobileTapWithNumberOfTaps, mobileTwoFingerTap } from '../../../src/commands/mobile/touches.js'
import type { GestureAction } from '../../../src/gestures.js'
import type { TreeNode } from '../../../src/tree.js'
import { IOS_DEVICE, getRequests, mockServer } from '../../__fixtures__/server.js'
import { NO_WAIT, createSession, findElementId } from '../../__fixtures__/session.js'

vi.mock('@wdio/logger', () => import(path.join(process.cwd(), '__mocks__', '@wdio/logger')))

afterEach(() => {
    vi.unstubAllGlobals()
})

const map = (extra: Partial<TreeNode> = {}): TreeNode[] => [{ ref: '@e1', type: 'Map', identifier: 'map', rect: { x: 100, y: 200, width: 200, height: 100 }, ...extra }]

async function setUp (tree = map(), wait?: { timeout: number, interval: number }) {
    const session = createSession(IOS_DEVICE, wait)
    const fetchMock = mockServer({
        'device.dump.ui': () => ({ elements: tree }),
        'device.info': () => ({ device: IOS_DEVICE }),
        'device.io.gesture': () => ({ status: 'ok' }),
        'device.io.scrollUntil': () => ({ found: false, scrolls: 10 })
    })
    const elementId = await findElementId(session, 'accessibility id', 'map')
    fetchMock.mockClear()
    return { session, fetchMock, elementId }
}

const getGestures = (fetchMock: ReturnType<typeof mockServer>) => getRequests(fetchMock)
    .filter(({ method }) => method === 'device.io.gesture')
    .map(({ params }) => params.actions as GestureAction[])

/**
 * the actions of one finger that taps a place, after a pause
 */
const tap = (button: number, x: number, y: number, after = 0): GestureAction[] => [
    ...(after ? [{ type: 'pause' as const, duration: after, button }] : []),
    { type: 'pointerMove', x, y, button },
    { type: 'pointerDown', button },
    { type: 'pointerMove', x, y, duration: 50, button },
    { type: 'pointerUp', button }
]

describe('mobile: tapWithNumberOfTaps of XCUITest', () => {
    it('taps once with one finger in the middle of the element by default', async () => {
        const { session, fetchMock, elementId } = await setUp()

        await expect(mobileTapWithNumberOfTaps(session, { elementId })).resolves.toBeNull()

        expect(TAP_HOLD).toBe(50)
        expect(getGestures(fetchMock)).toEqual([tap(0, 200, 250)])
    })

    it('taps numberOfTaps times with numberOfTouches fingers 40 points apart, a finger for every touch of every tap', async () => {
        const { session, fetchMock, elementId } = await setUp()

        await mobileTapWithNumberOfTaps(session, { elementId, numberOfTaps: 2, numberOfTouches: 2 })

        expect(TOUCH_SPACING).toBe(40)
        expect(TAP_GAP).toBe(100)
        expect(getGestures(fetchMock)).toEqual([[
            ...tap(0, 180, 250), ...tap(1, 220, 250),
            ...tap(2, 180, 250, 150), ...tap(3, 220, 250, 150)
        ]])
    })

    it('needs whole numbers of at least 1, without a tap', async () => {
        const { session, fetchMock, elementId } = await setUp()

        await expect(mobileTapWithNumberOfTaps(session, { elementId, numberOfTaps: 0 })).rejects.toThrow('The \'numberOfTaps\' of "mobile: tapWithNumberOfTaps" must be a whole number of at least 1, got 0')
        await expect(mobileTapWithNumberOfTaps(session, { elementId, numberOfTouches: 1.5 })).rejects.toThrow('The \'numberOfTouches\' of "mobile: tapWithNumberOfTaps" must be a whole number of at least 1, got 1.5')
        await expect(mobileTapWithNumberOfTaps(session, { elementId: 42 })).rejects.toThrow('The elementId of "mobile: tapWithNumberOfTaps" must be the id of an element, got 42')

        expect(getGestures(fetchMock)).toEqual([])
    })

    it('waits until the element is enabled', async () => {
        const { session, fetchMock, elementId } = await setUp(map({ enabled: false }), NO_WAIT)

        await expect(mobileTapWithNumberOfTaps(session, { elementId })).rejects.toThrow('element found but not enabled')

        expect(getGestures(fetchMock)).toEqual([])
    })
})

describe('the element of the touch scripts', () => {
    it('is swiped onto the screen first on iOS, where the UI tree also has an element that is scrolled away, and fails without a touch when the swipes do not bring it there', async () => {
        const { session, fetchMock, elementId } = await setUp(map({ rect: { x: 100, y: 900, width: 200, height: 100 } }), NO_WAIT)
        const notThere = 'element found but not on the screen, and 10 swipes did not bring it there'

        await expect(mobileTapWithNumberOfTaps(session, { elementId })).rejects.toThrow(notThere)
        await expect(mobileTwoFingerTap(session, { elementId })).rejects.toThrow(notThere)
        await expect(mobileRotateElement(session, { elementId, rotation: 1, velocity: 1 })).rejects.toThrow(notThere)

        expect(getGestures(fetchMock)).toEqual([])
    })

    it('touches the part that is on the screen of an element that is partly scrolled away', async () => {
        const { session, fetchMock, elementId } = await setUp(map({ rect: { x: 100, y: 774, width: 200, height: 200 } }))

        await mobileTapWithNumberOfTaps(session, { elementId })

        expect(getGestures(fetchMock)).toEqual([tap(0, 200, 824)])
    })
})

describe('mobile: twoFingerTap of XCUITest', () => {
    it('taps with two fingers in the middle of the element, or of the screen without one', async () => {
        const { session, fetchMock, elementId } = await setUp()

        await expect(mobileTwoFingerTap(session, { elementId })).resolves.toBeNull()
        await mobileTwoFingerTap(session, {})

        expect(getGestures(fetchMock)).toEqual([
            [...tap(0, 180, 250), ...tap(1, 220, 250)],
            [...tap(0, 181, 437), ...tap(1, 221, 437)]
        ])
    })
})

describe('mobile: rotateElement of XCUITest', () => {
    it('turns two fingers around the middle of the element, clockwise for a negative rotation, in steps of at most 15 degrees', async () => {
        const { session, fetchMock, elementId } = await setUp()

        await expect(mobileRotateElement(session, { elementId, rotation: -Math.PI / 2, velocity: Math.PI / 2 })).resolves.toBeNull()

        // a quarter of the height of 100 from the middle (200, 250), 6 steps in 1000 ms
        const [actions] = getGestures(fetchMock)
        const fingers = [0, 1].map((button) => actions.filter((action) => action.button === button))
        for (const finger of fingers) {
            expect(finger.map(({ type }) => type)).toEqual(['pointerMove', 'pointerDown', ...Array(6).fill('pointerMove'), 'pointerUp'])
            expect(finger.slice(2, 8).map(({ duration }) => duration)).toEqual(Array(6).fill(167))
        }
        // the right finger goes down, the left one up
        expect(fingers.map((finger) => [finger[0].x, finger[0].y, finger[7].x, finger[7].y])).toEqual([[225, 250, 200, 275], [175, 250, 200, 225]])
        // 45 degrees on the way
        expect([fingers[0][4].x, fingers[0][4].y]).toEqual([218, 268])
    })

    it('turns counterclockwise for a positive rotation, in the middle of the screen without an element', async () => {
        const { session, fetchMock } = await setUp()

        await mobileRotateElement(session, { rotation: Math.PI / 12, velocity: -1 })

        // a quarter of 402 from the middle (201, 437): the right finger goes up
        const [actions] = getGestures(fetchMock)
        expect(actions.filter(({ button }) => button === 0)).toEqual([
            { type: 'pointerMove', x: 302, y: 437, button: 0 },
            { type: 'pointerDown', button: 0 },
            { type: 'pointerMove', x: 298, y: 411, duration: 262, button: 0 },
            { type: 'pointerUp', button: 0 }
        ])
    })

    it('needs a rotation and a velocity other than 0, without a gesture', async () => {
        const { session, fetchMock, elementId } = await setUp()

        await expect(mobileRotateElement(session, { elementId, velocity: 1 })).rejects.toThrow('The \'rotation\' of "mobile: rotateElement" must be a number of radians, got undefined')
        await expect(mobileRotateElement(session, { elementId, rotation: 1, velocity: 0 })).rejects.toThrow('The \'velocity\' of "mobile: rotateElement" must be a number of radians a second other than 0, got 0')

        expect(getGestures(fetchMock)).toEqual([])
    })
})

describe('executeScript', () => {
    it('runs the tap and rotate scripts of iOS', async () => {
        const { session, fetchMock, elementId } = await setUp()

        await executeScript(session, 'mobile: twoFingerTap', [{ elementId }])
        await executeScript(session, 'mobile: tapWithNumberOfTaps', [{ elementId }])
        await executeScript(session, 'mobile: rotateElement', [{ elementId, rotation: 1, velocity: 1 }])

        expect(getGestures(fetchMock)).toHaveLength(3)
    })
})
