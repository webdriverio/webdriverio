import path from 'node:path'
import { describe, it, expect, vi, afterEach } from 'vitest'

import { performActions } from '../../../src/commands/browser/performActions.js'
import { mobileDragFromToForDuration, mobileDragFromToWithVelocity } from '../../../src/commands/mobile/drag.js'
import { zoom } from '../../../src/commands/mobile/pinch.js'
import { doubleClickElement, mobileLongPress, mobileTap } from '../../../src/commands/mobile/tap.js'
import { mobileTwoFingerTap } from '../../../src/commands/mobile/touches.js'
import type { ActionSource, GestureAction } from '../../../src/gestures.js'
import type { TreeNode } from '../../../src/tree.js'
import { ANDROID_DEVICE, IOS_DEVICE, getRequests, mockServer } from '../../__fixtures__/server.js'
import { ELEMENT_KEY, NO_WAIT, createSession, findElementId, getMethods } from '../../__fixtures__/session.js'

vi.mock('@wdio/logger', () => import(path.join(process.cwd(), '__mocks__', '@wdio/logger')))

afterEach(() => {
    vi.useRealTimers()
    vi.unstubAllGlobals()
})

/**
 * A form that scrolls, with a target at `targetY` until mobilecli scrolled
 * it onto the screen at y 600. With `sourceY`, a source in the same form
 * that the swipe moves the same distance.
 */
function setUp (targetY: number, { device = IOS_DEVICE, wait, sourceY }: { device?: typeof IOS_DEVICE, wait?: { timeout: number, interval: number }, sourceY?: number } = {}) {
    const state = { scrolled: false }
    const scrollUntil = vi.fn(() => {
        state.scrolled = true
        return { found: true, scrolls: 1 }
    })
    const form = (): TreeNode[] => [{
        type: 'ScrollView', identifier: 'form', label: 'form', rect: { x: 0, y: 0, width: 402, height: 784 },
        children: [
            { type: 'Button', identifier: 'target', label: 'target', rect: { x: 100, y: state.scrolled ? 600 : targetY, width: 200, height: 40 } },
            ...(sourceY === undefined ? [] : [{
                type: 'Button', identifier: 'source', label: 'source',
                rect: { x: 100, y: state.scrolled ? sourceY - (targetY - 600) : sourceY, width: 200, height: 40 }
            }])
        ]
    }]
    const fetchMock = mockServer({
        'device.dump.ui': () => ({ elements: form() }),
        'device.info': () => ({ device }),
        'device.io.tap': () => ({ message: 'ok' }),
        'device.io.doubletap': () => ({ message: 'ok' }),
        'device.io.longpress': () => ({ message: 'ok' }),
        'device.io.gesture': () => ({ status: 'ok' }),
        'device.io.drag': () => ({ message: 'ok' }),
        'device.io.scrollUntil': scrollUntil
    })
    return { fetchMock, scrollUntil, session: createSession(device, wait) }
}

/**
 * the calls that do something on the screen, in their order
 */
const getActions = (fetchMock: ReturnType<typeof mockServer>) => getRequests(fetchMock)
    .filter(({ method }) => method.startsWith('device.io.'))
    .map(({ method, params: { deviceId: _deviceId, ...params } }) => ({ method: method.replace('device.io.', ''), ...params }))

const SWIPE = { method: 'scrollUntil', value: 'target', maxScrolls: 10, area: { x: 0, y: 0, width: 402, height: 784 } }

describe('a gesture on an element that is scrolled away on iOS', () => {
    it('double taps, after one swipe in the nearest parent that scrolls, as XCTest does before doubleTap', async () => {
        const { fetchMock, session } = setUp(1200)
        const target = await findElementId(session, 'accessibility id', 'target')

        await doubleClickElement(session, { elementId: target, waitForExist: vi.fn() })

        expect(getActions(fetchMock)).toEqual([expect.objectContaining(SWIPE), { method: 'doubletap', x: 200, y: 620 }])
    })

    it('taps and long-presses with a tap script on the element once it is on the screen', async () => {
        const { fetchMock, session } = setUp(1200)
        const target = await findElementId(session, 'accessibility id', 'target')

        await mobileTap(session, 'tap', { elementId: target })
        await mobileLongPress(session, 'touchAndHold', { elementId: target, duration: 1 })

        const actions = getActions(fetchMock)
        expect(actions[0]).toEqual(expect.objectContaining(SWIPE))
        expect(actions[1]).toEqual({ method: 'tap', x: 200, y: 620 })
        expect(actions[2]).toEqual(expect.objectContaining({ method: 'longpress', x: 200, y: 620 }))
        expect(actions).toHaveLength(3)
    })

    it('taps with two fingers, pinches and drags on the element once it is on the screen', async () => {
        const { fetchMock, session } = setUp(1200)
        const target = await findElementId(session, 'accessibility id', 'target')

        await mobileTwoFingerTap(session, { elementId: target })
        await zoom(session, { elementId: target, waitForExist: vi.fn() })
        await mobileDragFromToForDuration(session, { elementId: target, duration: 1, fromX: 5, fromY: 10, toX: 50, toY: 20 })

        const actions = getActions(fetchMock)
        expect(actions.map(({ method }) => method)).toEqual(['scrollUntil', 'gesture', 'gesture', 'drag'])
        const ys = [actions[1], actions[2]].flatMap(({ actions }) => (actions as GestureAction[]).filter(({ type }) => type === 'pointerMove').map(({ y }) => y))
        expect(ys.every((y) => y! >= 600 && y! <= 640)).toBe(true)
        expect(actions[3]).toEqual(expect.objectContaining({ from: { x: 105, y: 610 }, to: { x: 150, y: 620 } }))
    })

    it('costs no swipe and no extra call for an element on the screen', async () => {
        const { fetchMock, scrollUntil, session } = setUp(600)
        const target = await findElementId(session, 'accessibility id', 'target', { justNow: true })
        fetchMock.mockClear()

        await doubleClickElement(session, { elementId: target, waitForExist: vi.fn() })

        expect(getMethods(fetchMock)).toEqual(['dump.ui', 'info', 'io.doubletap'])
        expect(scrollUntil).not.toHaveBeenCalled()
    })

    it('does not swipe for a finger of a pointer action: WebDriver does not scroll there', async () => {
        const { fetchMock, scrollUntil, session } = setUp(1200, { wait: NO_WAIT })
        const target = await findElementId(session, 'accessibility id', 'target')
        const source: ActionSource = {
            type: 'pointer',
            id: 'finger1',
            parameters: { pointerType: 'touch' },
            actions: [
                { type: 'pointerMove', duration: 0, x: 0, y: 0, origin: { [ELEMENT_KEY]: target } },
                { type: 'pointerDown', button: 0 },
                { type: 'pointerUp', button: 0 }
            ]
        } as ActionSource

        await expect(performActions(session, [source])).rejects.toThrow('element found but not on the screen')

        expect(scrollUntil).not.toHaveBeenCalled()
        expect(getMethods(fetchMock)).not.toContain('io.gesture')
    })

    it('does not swipe on Android, where an element that is scrolled away is not in the UI tree', async () => {
        const { fetchMock, scrollUntil, session } = setUp(600, { device: ANDROID_DEVICE })
        const target = await findElementId(session, 'accessibility id', 'target')

        await doubleClickElement(session, { elementId: target, waitForExist: vi.fn() })

        expect(scrollUntil).not.toHaveBeenCalled()
        expect(getMethods(fetchMock)).not.toContain('info')
    })
})

describe('a drag from one element to another that is scrolled away on iOS', () => {
    const drag = { pressDuration: 0.5, holdDuration: 0.1, velocity: 500 }

    it('starts the drag where the swipe moved the source to, without an extra call', async () => {
        // the swipe moves the form up 600 points: the source from y 700 to 100
        const { fetchMock, session } = setUp(1200, { sourceY: 700 })
        const source = await findElementId(session, 'accessibility id', 'source')
        const target = await findElementId(session, 'accessibility id', 'target')
        fetchMock.mockClear()

        await mobileDragFromToWithVelocity(session, { fromElementId: source, toElementId: target, ...drag })

        // the same calls as before the source was read again: it comes from the last look of the target's wait
        expect(getMethods(fetchMock)).toEqual([
            'dump.ui', 'dump.ui', 'info', 'dump.ui', 'dump.ui', 'info', 'dump.ui', 'dump.ui', 'info', 'dump.ui',
            'io.scrollUntil', 'dump.ui', 'dump.ui', 'info', 'io.gesture'
        ])
        const actions = getActions(fetchMock)
        expect(actions.map(({ method }) => method)).toEqual(['scrollUntil', 'gesture'])
        const moves = (actions[1].actions as GestureAction[]).filter(({ type }) => type === 'pointerMove')
        expect(moves[0]).toEqual(expect.objectContaining({ x: 200, y: 120 }))
        expect(moves.at(-1)).toEqual(expect.objectContaining({ x: 200, y: 620 }))
    })

    it('fails without a gesture when the swipe takes the source off the screen: both have to be on the screen together', async () => {
        // the swipe moves the source from y 100 to -500
        const { fetchMock, session } = setUp(1200, { sourceY: 100 })
        const source = await findElementId(session, 'accessibility id', 'source')
        const target = await findElementId(session, 'accessibility id', 'target')

        await expect(mobileDragFromToWithVelocity(session, { fromElementId: source, toElementId: target, ...drag }))
            .rejects.toThrow('"mobile: dragFromToWithVelocity": the element of fromElementId with the selector "source" (accessibility id) left the screen when the element of toElementId was swiped onto it. Both elements have to be on the screen together')

        expect(getActions(fetchMock).map(({ method }) => method)).toEqual(['scrollUntil'])
    })

    it('keeps the place of the source when the target needs no swipe', async () => {
        const { fetchMock, session } = setUp(600, { sourceY: 100 })
        const source = await findElementId(session, 'accessibility id', 'source')
        const target = await findElementId(session, 'accessibility id', 'target')

        await mobileDragFromToWithVelocity(session, { fromElementId: source, toElementId: target, ...drag })

        const actions = getActions(fetchMock)
        expect(actions.map(({ method }) => method)).toEqual(['gesture'])
        const moves = (actions[0].actions as GestureAction[]).filter(({ type }) => type === 'pointerMove')
        expect(moves[0]).toEqual(expect.objectContaining({ x: 200, y: 120 }))
        expect(moves.at(-1)).toEqual(expect.objectContaining({ x: 200, y: 620 }))
    })
})
