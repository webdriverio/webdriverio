import path from 'node:path'
import { describe, it, expect, vi, afterEach } from 'vitest'

import { executeScript } from '../../../src/commands/browser/executeScript.js'
import { DRAG_FOR_DURATION_MOVE, DRAG_GESTURE_HOLD, mobileDragFromToForDuration, mobileDragFromToWithVelocity, mobileDragGesture } from '../../../src/commands/mobile/drag.js'
import { DEFAULT_SWIPE_GESTURE_SPEED, mobileSwipeGesture } from '../../../src/commands/mobile/swipe.js'
import { mobileLongPress } from '../../../src/commands/mobile/tap.js'
import type { TreeNode } from '../../../src/tree.js'
import { ANDROID_DEVICE, IOS_DEVICE, getRequests, mockServer } from '../../__fixtures__/server.js'
import { NO_WAIT, createSession, findElementId } from '../../__fixtures__/session.js'

vi.mock('@wdio/logger', () => import(path.join(process.cwd(), '__mocks__', '@wdio/logger')))

afterEach(() => {
    vi.unstubAllGlobals()
})

const node = (label: string, rect: TreeNode['rect'], extra: Partial<TreeNode> = {}): TreeNode => ({
    ref: `@${label}`, type: 'Other', identifier: label, label, rect, ...extra
})

const IOS_TREE = [
    node('piece', { x: 50, y: 100, width: 40, height: 40 }),
    node('slot', { x: 250, y: 500, width: 60, height: 60 })
]

const ANDROID_TREE = [
    node('carousel', { x: 0, y: 1000, width: 1080, height: 600 }, { identifier: undefined, type: 'android.view.ViewGroup' })
]

const mockGestures = (tree: TreeNode[], device: typeof IOS_DEVICE) => mockServer({
    'device.dump.ui': () => ({ elements: tree }),
    'device.info': () => ({ device }),
    'device.io.longpress': () => ({ message: 'ok' }),
    'device.io.gesture': () => ({ status: 'ok' }),
    'device.io.swipe': () => ({ status: 'ok' }),
    'device.io.drag': () => ({ message: 'ok' }),
    'device.io.scrollUntil': () => ({ found: false, scrolls: 10 })
})

/**
 * the calls to mobilecli that do something on the screen, without the device
 */
const getActions = (fetchMock: ReturnType<typeof mockServer>) => getRequests(fetchMock)
    .filter(({ method }) => method.startsWith('device.io.'))
    .map(({ method, params: { deviceId: _deviceId, ...params } }) => ({ method: method.replace('device.io.', ''), ...params }))

async function setUp (device: typeof IOS_DEVICE = IOS_DEVICE, tree = device === IOS_DEVICE ? IOS_TREE : ANDROID_TREE, wait?: { timeout: number, interval: number }) {
    const session = createSession(device, wait)
    const fetchMock = mockGestures(tree, device)
    const ids: Record<string, string> = {}
    for (const { label } of tree) {
        ids[label!] = await findElementId(session, 'accessibility id', label!)
    }
    fetchMock.mockClear()
    return { session, fetchMock, ids }
}

describe('mobile: touchAndHold of XCUITest', () => {
    it('presses the middle of the element for duration seconds with one device.io.longpress', async () => {
        const { session, fetchMock, ids } = await setUp()

        await expect(mobileLongPress(session, 'touchAndHold', { elementId: ids.piece, duration: 1.5 })).resolves.toBeNull()
        await mobileLongPress(session, 'touchAndHold', { elementId: ids.piece, duration: 0.5, x: 5, y: 10 })
        await mobileLongPress(session, 'touchAndHold', { duration: 2 })

        expect(getActions(fetchMock)).toEqual([
            { method: 'longpress', x: 70, y: 120, duration: 1500 },
            { method: 'longpress', x: 55, y: 110, duration: 500 },
            { method: 'longpress', x: 201, y: 437, duration: 2000 }
        ])
    })

    it('needs a duration of 0 or more seconds', async () => {
        const { session, fetchMock, ids } = await setUp()

        await expect(mobileLongPress(session, 'touchAndHold', { elementId: ids.piece })).rejects.toThrow('The \'duration\' of "mobile: touchAndHold" must be a number of seconds, at least 0, got undefined')
        await expect(mobileLongPress(session, 'touchAndHold', { duration: -1 })).rejects.toThrow('at least 0, got -1')

        expect(getActions(fetchMock)).toEqual([])
    })
})

describe('mobile: longClickGesture of UiAutomator2', () => {
    it('presses for duration ms, 500 without it, on the element or on x and y', async () => {
        const { session, fetchMock, ids } = await setUp(ANDROID_DEVICE)

        await mobileLongPress(session, 'longClickGesture', { elementId: ids.carousel })
        await mobileLongPress(session, 'longClickGesture', { x: 100, y: 200, duration: 1200 })

        expect(getActions(fetchMock)).toEqual([
            { method: 'longpress', x: 540, y: 1300, duration: 500 },
            { method: 'longpress', x: 100, y: 200, duration: 1200 }
        ])
    })

    it('needs an element or x and y, and a duration that is a number', async () => {
        const { session, fetchMock } = await setUp(ANDROID_DEVICE)

        await expect(mobileLongPress(session, 'longClickGesture', {})).rejects.toThrow('"mobile: longClickGesture" needs an elementId, or x and y')
        await expect(mobileLongPress(session, 'longClickGesture', { x: 1, y: 2, duration: '1s' })).rejects.toThrow('must be a number of ms, at least 0, got "1s"')

        expect(getActions(fetchMock)).toEqual([])
    })
})

describe('mobile: dragFromToWithVelocity of XCUITest', () => {
    it('presses, moves at velocity points a second, holds and lifts, in one device.io.gesture', async () => {
        const { session, fetchMock, ids } = await setUp()

        await expect(mobileDragFromToWithVelocity(session, {
            fromElementId: ids.piece, toElementId: ids.slot, pressDuration: 0.5, holdDuration: 0.1, velocity: 500
        })).resolves.toBeNull()

        // from (70, 120) to (280, 530): 460.76 points at 500 a second
        expect(getActions(fetchMock)).toEqual([{
            method: 'gesture',
            actions: [
                { type: 'pointerMove', x: 70, y: 120, button: 0 },
                { type: 'pointerDown', button: 0 },
                { type: 'pointerMove', x: 70, y: 120, duration: 500, button: 0 },
                { type: 'pointerMove', x: 280, y: 530, duration: 921, button: 0 },
                { type: 'pointerMove', x: 280, y: 530, duration: 100, button: 0 },
                { type: 'pointerUp', button: 0 }
            ]
        }])
    })

    it('drags from fromX, fromY to toX, toY on the screen without elements', async () => {
        const { session, fetchMock } = await setUp()

        await mobileDragFromToWithVelocity(session, { fromX: 10, fromY: 20, toX: 10, toY: 420, pressDuration: 0, holdDuration: 0, velocity: 400 })

        expect(getActions(fetchMock)).toEqual([{
            method: 'gesture',
            actions: [
                { type: 'pointerMove', x: 10, y: 20, button: 0 },
                { type: 'pointerDown', button: 0 },
                { type: 'pointerMove', x: 10, y: 420, duration: 1000, button: 0 },
                { type: 'pointerUp', button: 0 }
            ]
        }])
    })

    it('checks its params as XCUITest does, without a gesture', async () => {
        const { session, fetchMock, ids } = await setUp()
        const base = { pressDuration: 0.5, holdDuration: 0.1, velocity: 400, fromX: 1, fromY: 2, toX: 3, toY: 4 }

        await expect(mobileDragFromToWithVelocity(session, { ...base, pressDuration: 61 })).rejects.toThrow('The \'pressDuration\' of "mobile: dragFromToWithVelocity" must be a number of seconds from 0 to 60, got 61')
        await expect(mobileDragFromToWithVelocity(session, { ...base, holdDuration: undefined })).rejects.toThrow('The \'holdDuration\'')
        await expect(mobileDragFromToWithVelocity(session, { ...base, velocity: 0 })).rejects.toThrow('The \'velocity\' of "mobile: dragFromToWithVelocity" must be a number above 0, got 0')
        await expect(mobileDragFromToWithVelocity(session, { ...base, fromElementId: ids.piece })).rejects.toThrow('needs a toElementId together with the fromElementId')
        await expect(mobileDragFromToWithVelocity(session, { ...base, toY: undefined })).rejects.toThrow('needs a fromElementId and a toElementId, or the numbers fromX, fromY, toX and toY')

        expect(getActions(fetchMock)).toEqual([])
    })

    it('waits until the element is enabled', async () => {
        const tree = [node('piece', { x: 50, y: 100, width: 40, height: 40 }, { enabled: false }), IOS_TREE[1]]
        const { session, fetchMock, ids } = await setUp(IOS_DEVICE, tree, NO_WAIT)

        await expect(mobileDragFromToWithVelocity(session, { fromElementId: ids.piece, toElementId: ids.slot, pressDuration: 0, holdDuration: 0, velocity: 400 }))
            .rejects.toThrow('element found but not enabled')

        expect(getActions(fetchMock)).toEqual([])
    })
})

describe('mobile: dragFromToForDuration of XCUITest', () => {
    it('presses duration seconds and moves in 800 ms, from and to places from the top left corner of the element, in one device.io.drag', async () => {
        const { session, fetchMock, ids } = await setUp()

        await expect(mobileDragFromToForDuration(session, { elementId: ids.piece, duration: 1, fromX: 5, fromY: 10, toX: 200, toY: 400 })).resolves.toBeNull()
        await mobileDragFromToForDuration(session, { duration: 0.5, fromX: 70, fromY: 120, toX: 280, toY: 530 })

        expect(DRAG_FOR_DURATION_MOVE).toBe(800)
        expect(getActions(fetchMock)).toEqual([
            { method: 'drag', from: { x: 55, y: 110 }, to: { x: 250, y: 500 }, hold: 1000, duration: 800 },
            { method: 'drag', from: { x: 70, y: 120 }, to: { x: 280, y: 530 }, hold: 500, duration: 800 }
        ])
    })

    it('checks its params as XCUITest does, without a drag', async () => {
        const { session, fetchMock } = await setUp()
        const places = { fromX: 1, fromY: 2, toX: 3, toY: 4 }

        await expect(mobileDragFromToForDuration(session, { ...places, duration: 0.4 })).rejects.toThrow('The \'duration\' of "mobile: dragFromToForDuration" must be a number of seconds from 0.5 to 60, got 0.4')
        await expect(mobileDragFromToForDuration(session, { ...places })).rejects.toThrow('got undefined')
        await expect(mobileDragFromToForDuration(session, { ...places, toY: undefined, duration: 1 })).rejects.toThrow('"mobile: dragFromToForDuration" needs the numbers fromX, fromY, toX and toY')
        await expect(mobileDragFromToForDuration(session, { ...places, duration: 1, elementId: 42 })).rejects.toThrow('must be the id of an element, got 42')

        expect(getActions(fetchMock)).toEqual([])
    })
})

describe('the element of the drag and swipe scripts', () => {
    it('is swiped onto the screen first on iOS, where the UI tree also has an element that is scrolled away, and fails without a gesture when the swipes do not bring it there', async () => {
        const tree = [node('piece', { x: 50, y: 900, width: 40, height: 40 }), IOS_TREE[1]]
        const { session, fetchMock, ids } = await setUp(IOS_DEVICE, tree, NO_WAIT)
        const notThere = 'element found but not on the screen, and 10 swipes did not bring it there'

        await expect(mobileLongPress(session, 'touchAndHold', { elementId: ids.piece, duration: 1 })).rejects.toThrow(notThere)
        await expect(mobileDragFromToWithVelocity(session, { fromElementId: ids.piece, toElementId: ids.slot, pressDuration: 0.5, holdDuration: 0.1, velocity: 500 })).rejects.toThrow(notThere)
        await expect(mobileDragFromToWithVelocity(session, { fromElementId: ids.slot, toElementId: ids.piece, pressDuration: 0.5, holdDuration: 0.1, velocity: 500 })).rejects.toThrow(notThere)
        await expect(mobileDragFromToForDuration(session, { elementId: ids.piece, duration: 1, fromX: 0, fromY: 0, toX: 10, toY: 10 })).rejects.toThrow(notThere)
        await expect(mobileDragGesture(session, { elementId: ids.piece, endX: 10, endY: 10 })).rejects.toThrow(notThere)

        expect(getActions(fetchMock).map(({ method }) => method)).toEqual(Array(5).fill('scrollUntil'))
    })

    it('swipes in its element, so the element of a swipe script is not swiped to: it has to be on the screen', async () => {
        const tree = [node('piece', { x: 50, y: 900, width: 40, height: 40 }), IOS_TREE[1]]
        const { session, fetchMock, ids } = await setUp(IOS_DEVICE, tree, NO_WAIT)

        await expect(mobileSwipeGesture(session, { elementId: ids.piece, direction: 'up', percent: 0.5 })).rejects.toThrow('element found but not on the screen')

        expect(getActions(fetchMock)).toEqual([])
    })
})

describe('mobile: dragGesture of UiAutomator2', () => {
    it('long-presses the middle of the element for 600 ms and moves at 2500 dp a second, in one device.io.drag', async () => {
        const { session, fetchMock, ids } = await setUp(ANDROID_DEVICE)

        await expect(mobileDragGesture(session, { elementId: ids.carousel, endX: 100, endY: 200 })).resolves.toBeNull()

        // from (540, 1300) to (100, 200) is 1185 pixels, at 2500 pixels a second with a density of 1
        expect(DRAG_GESTURE_HOLD).toBe(600)
        expect(getActions(fetchMock)).toEqual([{ method: 'drag', from: { x: 540, y: 1300 }, to: { x: 100, y: 200 }, hold: 600, duration: 474 }])
    })

    it('starts at startX, startY from the top left corner of the element, or on the screen without one, at speed', async () => {
        const { session, fetchMock, ids } = await setUp(ANDROID_DEVICE)

        await mobileDragGesture(session, { elementId: ids.carousel, startX: 10, startY: 20, endX: 10, endY: 2020, speed: 1000 })
        await mobileDragGesture(session, { startX: 100, startY: 200, endX: 100, endY: 700, speed: 500 })

        expect(getActions(fetchMock)).toEqual([
            { method: 'drag', from: { x: 10, y: 1020 }, to: { x: 10, y: 2020 }, hold: 600, duration: 1000 },
            { method: 'drag', from: { x: 100, y: 200 }, to: { x: 100, y: 700 }, hold: 600, duration: 1000 }
        ])
    })

    it('checks its params, without a drag', async () => {
        const { session, fetchMock } = await setUp(ANDROID_DEVICE)

        await expect(mobileDragGesture(session, { startX: 1, startY: 2, endX: 3 })).rejects.toThrow('"mobile: dragGesture" needs the numbers endX and endY')
        await expect(mobileDragGesture(session, { endX: 3, endY: 4 })).rejects.toThrow('"mobile: dragGesture" needs an elementId, or startX and startY')
        await expect(mobileDragGesture(session, { startX: 1, endX: 3, endY: 4 })).rejects.toThrow('The startX and startY of "mobile: dragGesture" must both be numbers, got 1 and undefined')
        await expect(mobileDragGesture(session, { startX: 1, startY: 2, endX: 3, endY: 4, speed: 0 })).rejects.toThrow('The \'speed\' of "mobile: dragGesture" must be a number above 0, got 0')

        expect(getActions(fetchMock)).toEqual([])
    })
})

describe('mobile: swipeGesture of UiAutomator2', () => {
    it('swipes from the edge of the element, inside a margin of 10%, percent of it, at 5000 dp a second', async () => {
        const { session, fetchMock, ids } = await setUp(ANDROID_DEVICE)

        await expect(mobileSwipeGesture(session, { elementId: ids.carousel, direction: 'left', percent: 0.8 })).resolves.toBeNull()
        await mobileSwipeGesture(session, { elementId: ids.carousel, direction: 'UP', percent: 0.5, speed: 1000 })

        // the area is 108..972 by 1060..1540; 0.8 of 864 is 691 pixels at 5000 a second
        expect(getActions(fetchMock)).toEqual([
            { method: 'swipe', x1: 972, y1: 1300, x2: 281, y2: 1300, duration: 138 },
            { method: 'swipe', x1: 540, y1: 1540, x2: 540, y2: 1300, duration: 240 }
        ])
    })

    it('swipes right and down from the left and the top edge, and takes an area as it is', async () => {
        const { session, fetchMock } = await setUp(ANDROID_DEVICE)
        const area = { left: 0, top: 400, width: 1000, height: 1000 }

        await mobileSwipeGesture(session, { ...area, direction: 'right', percent: 0.5 })
        await mobileSwipeGesture(session, { ...area, direction: 'down', percent: 1 })

        expect(getActions(fetchMock)).toEqual([
            { method: 'swipe', x1: 0, y1: 900, x2: 500, y2: 900, duration: 100 },
            { method: 'swipe', x1: 500, y1: 400, x2: 500, y2: 1400, duration: 200 }
        ])
    })

    it('takes the speed times the density of the screen without speed', async () => {
        const device = { ...ANDROID_DEVICE, screenSize: { ...ANDROID_DEVICE.screenSize, density: 2.5 } }
        const { session, fetchMock } = await setUp(device as never, ANDROID_TREE)

        await mobileSwipeGesture(session, { left: 0, top: 0, width: 1250, height: 100, direction: 'left', percent: 1 })

        expect(DEFAULT_SWIPE_GESTURE_SPEED).toBe(5000)
        expect(getActions(fetchMock)).toEqual([{ method: 'swipe', x1: 1250, y1: 50, x2: 0, y2: 50, duration: 100 }])
    })

    it('checks its params, without a swipe', async () => {
        const { session, fetchMock } = await setUp(ANDROID_DEVICE)
        const area = { left: 0, top: 0, width: 100, height: 100 }

        await expect(mobileSwipeGesture(session, { ...area, direction: 'sideways', percent: 0.5 })).rejects.toThrow('The \'direction\' of "mobile: swipeGesture" must be up, down, left or right, got "sideways"')
        await expect(mobileSwipeGesture(session, { ...area, direction: 'up', percent: 1.5 })).rejects.toThrow('The \'percent\' of "mobile: swipeGesture" must be a number above 0 and at most 1, got 1.5')
        await expect(mobileSwipeGesture(session, { ...area, direction: 'up', percent: 0.5, speed: 0 })).rejects.toThrow('The \'speed\' of "mobile: swipeGesture" must be a number above 0, got 0')
        await expect(mobileSwipeGesture(session, { direction: 'up', percent: 0.5 })).rejects.toThrow('"mobile: swipeGesture" needs an elementId, or left, top, width and height')

        expect(getActions(fetchMock)).toEqual([])
    })
})

describe('executeScript', () => {
    it('runs the long press, drag and swipe scripts of the platform', async () => {
        const ios = await setUp()
        await executeScript(ios.session, 'mobile: touchAndHold', [{ x: 1, y: 2, duration: 1 }])
        await executeScript(ios.session, 'mobile: dragFromToWithVelocity', [{ fromX: 1, fromY: 2, toX: 3, toY: 4, pressDuration: 0, holdDuration: 0, velocity: 100 }])
        expect(getActions(ios.fetchMock).map(({ method }) => method)).toEqual(['longpress', 'gesture'])

        const android = await setUp(ANDROID_DEVICE)
        await executeScript(android.session, 'mobile: longClickGesture', [{ x: 1, y: 2 }])
        await executeScript(android.session, 'mobile: swipeGesture', [{ left: 0, top: 0, width: 100, height: 100, direction: 'up', percent: 0.5 }])
        expect(getActions(android.fetchMock).map(({ method }) => method)).toEqual(['longpress', 'swipe'])
    })
})
