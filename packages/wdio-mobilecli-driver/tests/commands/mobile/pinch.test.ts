import path from 'node:path'
import { describe, it, expect, vi, afterEach } from 'vitest'

import { DEFAULT_PINCH_SPEED, mobilePinch, mobilePinchGesture, pinch, zoom } from '../../../src/commands/mobile/pinch.js'
import type { TreeNode } from '../../../src/tree.js'
import type { Session } from '../../../src/types.js'
import { ANDROID_DEVICE, IOS_DEVICE, getRequests, mockServer } from '../../__fixtures__/server.js'
import { NO_WAIT, createSession, findElementId } from '../../__fixtures__/session.js'

vi.mock('@wdio/logger', () => import(path.join(process.cwd(), '__mocks__', '@wdio/logger')))

afterEach(() => {
    vi.useRealTimers()
    vi.unstubAllGlobals()
})

/**
 * a map on an iPhone (402 by 874 points)
 */
const mapTree = (rect: TreeNode['rect'], extra: Partial<TreeNode> = {}): TreeNode[] => [{
    ref: '@e1',
    type: 'Map',
    identifier: 'map',
    rect,
    ...extra
}]

const IOS_MAP = mapTree({ x: 0, y: 200, width: 402, height: 400 })

const mockPinch = (tree: TreeNode[], device = IOS_DEVICE) => mockServer({
    'device.dump.ui': () => ({ elements: tree }),
    'device.info': () => ({ device }),
    'device.io.pinch': () => ({ message: 'Pinched' })
})

const getPinches = (fetchMock: ReturnType<typeof mockServer>) => getRequests(fetchMock)
    .filter(({ method }) => method === 'device.io.pinch')
    .map(({ params: { deviceId: _deviceId, ...params } }) => params)

/**
 * an element of WebdriverIO
 */
const element = (elementId?: string) => ({ elementId, waitForExist: vi.fn() })

/**
 * a session with the map found, and the pinches that the server got
 */
async function setUp (tree = IOS_MAP, device = IOS_DEVICE, wait?: Session['wait']) {
    const session = createSession(device, wait)
    const fetchMock = mockPinch(tree, device)
    const map = element(await findElementId(session, 'accessibility id', 'map'))
    fetchMock.mockClear()
    return { session, fetchMock, map }
}

describe('pinch and zoom', () => {
    it('pinches in the middle of the element with one device.io.pinch, with the defaults of WebdriverIO', async () => {
        const { session, fetchMock, map } = await setUp()

        await pinch(session, map)

        expect(getPinches(fetchMock)).toEqual([{ x: 201, y: 400, direction: 'in', distance: 86, duration: 1500 }])
    })

    it('zooms with the fingers going apart', async () => {
        const { session, fetchMock, map } = await setUp()

        await zoom(session, map)

        expect(getPinches(fetchMock)).toEqual([{ x: 201, y: 400, direction: 'out', distance: 86, duration: 1500 }])
    })

    it('takes scale as the part of the element the fingers move over, and duration as how long they move', async () => {
        const { session, fetchMock, map } = await setUp()

        await zoom(session, map, { scale: 1, duration: 4000 })
        await pinch(session, map, { scale: 0.2, duration: 500 })

        expect(getPinches(fetchMock)).toEqual([
            { x: 201, y: 400, direction: 'out', distance: 171, duration: 4000 },
            { x: 201, y: 400, direction: 'in', distance: 34, duration: 500 }
        ])
    })

    it('takes scale the same way on Android, as percent of UiAutomator2', async () => {
        /**
         * the accessibility id is the content-desc on Android
         */
        const tree = mapTree({ x: 0, y: 400, width: 1080, height: 1600 }, { type: 'android.view.View', identifier: undefined, label: 'map' })
        const { session, fetchMock, map: element } = await setUp(tree, ANDROID_DEVICE)

        await zoom(session, element, { scale: 1 })

        expect(getPinches(fetchMock)).toEqual([{ x: 540, y: 1200, direction: 'out', distance: 510, duration: 1500 }])
    })

    it('pinches in the part of the element that is on the screen', async () => {
        const tree = mapTree({ x: 0, y: 700, width: 402, height: 400 })
        const { session, fetchMock, map: element } = await setUp(tree)

        await pinch(session, element)

        expect(getPinches(fetchMock)).toEqual([{ x: 201, y: 787, direction: 'in', distance: 86, duration: 1500 }])
    })

    it('moves the fingers at least 1, as mobilecli picks a distance itself for 0', async () => {
        const { session, fetchMock, map } = await setUp(mapTree({ x: 100, y: 200, width: 40, height: 40 }))

        await pinch(session, map, { scale: 0 })

        expect(getPinches(fetchMock)).toEqual([{ x: 120, y: 220, direction: 'in', distance: 1, duration: 1500 }])
    })

    it('takes the default for a scale or a duration that is not a number, as WebdriverIO', async () => {
        const { session, fetchMock, map } = await setUp()

        await pinch(session, map, { scale: '1' as never, duration: '4000' as never })

        expect(getPinches(fetchMock)).toEqual([{ x: 201, y: 400, direction: 'in', distance: 86, duration: 1500 }])
    })

    it('fails with the errors of WebdriverIO for a scale or a duration out of range, without a pinch', async () => {
        const { session, fetchMock, map } = await setUp()

        await expect(pinch(session, map, { scale: 1.5 })).rejects.toThrow("The 'scale' option must be a number between 0 and 1")
        await expect(zoom(session, map, { scale: -0.1 })).rejects.toThrow("The 'scale' option must be a number between 0 and 1")
        await expect(pinch(session, map, { duration: 499 })).rejects.toThrow("The 'duration' option must be between 500 and 10000 ms (0.5 and 10  seconds)")
        await expect(zoom(session, map, { duration: 10001 })).rejects.toThrow("The 'duration' option must be between 500 and 10000 ms (0.5 and 10  seconds)")
        await expect(pinch(session, map, 'fast' as never)).rejects.toThrow(new TypeError('Options must be an object'))
        await expect(pinch(session, map, [] as never)).rejects.toThrow(new TypeError('Options must be an object'))

        expect(getPinches(fetchMock)).toEqual([])
    })

    it('fails for a scale or a duration that is NaN, with the errors of WebdriverIO, without a pinch', async () => {
        const { session, fetchMock, map } = await setUp()

        await expect(pinch(session, map, { scale: Number.NaN })).rejects.toThrow("The 'scale' option must be a number between 0 and 1")
        await expect(zoom(session, map, { duration: Number.NaN })).rejects.toThrow("The 'duration' option must be between 500 and 10000 ms (0.5 and 10  seconds)")

        expect(getPinches(fetchMock)).toEqual([])
    })

    it('waits for an element that is not on the screen yet', async () => {
        const session = createSession()
        const fetchMock = mockPinch(IOS_MAP)
        const map = element()
        map.waitForExist.mockImplementation(async () => {
            map.elementId = await findElementId(session, 'accessibility id', 'map')
        })

        await zoom(session, map)

        expect(map.waitForExist).toHaveBeenCalledTimes(1)
        expect(getPinches(fetchMock)).toHaveLength(1)
    })

    it('does not pinch on an element that is scrolled away, on iOS, where the UI tree also has it', async () => {
        const tree = mapTree({ x: 0, y: 900, width: 402, height: 400 })
        const { session, fetchMock, map: element } = await setUp(tree, IOS_DEVICE, NO_WAIT)

        await expect(zoom(session, element)).rejects.toThrow('element found but not on the screen')
        await expect(mobilePinch(session, { elementId: element.elementId, scale: 2, velocity: 1 })).rejects.toThrow('element found but not on the screen')

        expect(getPinches(fetchMock)).toEqual([])
    })

    it('waits until a part of the element is on the screen', async () => {
        const session = createSession(IOS_DEVICE, { timeout: 1000, interval: 10 })
        let looks = 0
        const fetchMock = mockServer({
            'device.dump.ui': () => ({ elements: looks++ < 4 ? mapTree({ x: 0, y: 900, width: 402, height: 400 }) : IOS_MAP }),
            'device.info': () => ({ device: IOS_DEVICE }),
            'device.io.pinch': () => ({ message: 'Pinched' })
        })
        const map = element(await findElementId(session, 'accessibility id', 'map'))

        await zoom(session, map)

        expect(getPinches(fetchMock)).toEqual([{ x: 201, y: 400, direction: 'out', distance: 86, duration: 1500 }])
    })

    it('does not pinch on an element that is not enabled', async () => {
        const tree = mapTree({ x: 0, y: 200, width: 402, height: 400 }, { enabled: false })
        const { session, fetchMock, map: element } = await setUp(tree, IOS_DEVICE, NO_WAIT)

        await expect(pinch(session, element)).rejects.toThrow('element found but not enabled')

        expect(getPinches(fetchMock)).toEqual([])
    })
})

describe('mobile: pinch of XCUITest', () => {
    it('takes scale as the zoom factor, the distance between the fingers at the end against the start', async () => {
        const { session, fetchMock, map } = await setUp()

        await mobilePinch(session, { elementId: map.elementId, scale: 3, velocity: 2 })
        await mobilePinch(session, { elementId: map.elementId, scale: 0.5, velocity: -1 })

        expect(getPinches(fetchMock)).toEqual([
            { x: 201, y: 400, direction: 'out', distance: 60, duration: 1000 },
            { x: 201, y: 400, direction: 'in', distance: 30, duration: 500 }
        ])
    })

    it('moves the fingers at most to the edge of the element', async () => {
        const { session, fetchMock, map } = await setUp()

        await mobilePinch(session, { elementId: map.elementId, scale: 10, velocity: 9 })

        expect(getPinches(fetchMock)).toEqual([{ x: 201, y: 400, direction: 'out', distance: 171, duration: 1000 }])
    })

    it('takes element, the name of elementId before Appium 1.22', async () => {
        const { session, fetchMock, map } = await setUp()

        await mobilePinch(session, { element: map.elementId, scale: 2, velocity: 1 })

        expect(getPinches(fetchMock)).toEqual([{ x: 201, y: 400, direction: 'out', distance: 30, duration: 1000 }])
    })

    it('pinches in the middle of the screen without an element, as XCUITest pinches on the app', async () => {
        const { session, fetchMock } = await setUp()

        await mobilePinch(session, { scale: 2, velocity: 1 })

        expect(getPinches(fetchMock)).toEqual([{ x: 201, y: 437, direction: 'out', distance: 30, duration: 1000 }])
    })

    it('needs a scale above 0 and a velocity other than 0, without a pinch', async () => {
        const { session, fetchMock, map } = await setUp()

        await expect(mobilePinch(session, { elementId: map.elementId, velocity: 1 })).rejects.toThrow('The \'scale\' of "mobile: pinch" must be a number above 0')
        await expect(mobilePinch(session, { scale: 0, velocity: 1 })).rejects.toThrow('The \'scale\' of "mobile: pinch" must be a number above 0')
        await expect(mobilePinch(session, { scale: 2 })).rejects.toThrow('The \'velocity\' of "mobile: pinch" must be a number other than 0')
        await expect(mobilePinch(session, { scale: 2, velocity: 0 })).rejects.toThrow('The \'velocity\' of "mobile: pinch" must be a number other than 0')
        await expect(mobilePinch(session, { elementId: 42, scale: 2, velocity: 1 })).rejects.toThrow('The elementId of the script must be the id of an element')

        expect(getPinches(fetchMock)).toEqual([])
    })
})

describe('mobile: pinchOpenGesture and mobile: pinchCloseGesture of UiAutomator2', () => {
    const ANDROID_MAP = mapTree({ x: 0, y: 400, width: 1080, height: 1600 }, { type: 'android.view.View', identifier: undefined, label: 'map' })

    it('takes percent as the part of the element the fingers move over, and speed in pixels a second', async () => {
        const { session, fetchMock, map } = await setUp(ANDROID_MAP, ANDROID_DEVICE)

        await mobilePinchGesture(session, 'out', { elementId: map.elementId, percent: 1, speed: 1020 })
        await mobilePinchGesture(session, 'in', { elementId: map.elementId, percent: 0.5, speed: 255 })

        expect(getPinches(fetchMock)).toEqual([
            { x: 540, y: 1200, direction: 'out', distance: 510, duration: 500 },
            { x: 540, y: 1200, direction: 'in', distance: 255, duration: 1000 }
        ])
    })

    it('moves the fingers 1000 times the density of the screen in pixels a second without a speed, as UiAutomator2', async () => {
        const device = { ...ANDROID_DEVICE, screenSize: { ...ANDROID_DEVICE.screenSize, density: 2.55 } }
        const { session, fetchMock, map } = await setUp(ANDROID_MAP, device)

        await mobilePinchGesture(session, 'out', { elementId: map.elementId, percent: 1 })

        expect(DEFAULT_PINCH_SPEED).toBe(1000)
        expect(getPinches(fetchMock)).toEqual([{ x: 540, y: 1200, direction: 'out', distance: 510, duration: 200 }])
    })

    it('takes a density of 1 without a density from mobilecli', async () => {
        const { session, fetchMock, map } = await setUp(ANDROID_MAP, ANDROID_DEVICE)

        await mobilePinchGesture(session, 'out', { elementId: map.elementId, percent: 1 })

        expect(getPinches(fetchMock)).toEqual([{ x: 540, y: 1200, direction: 'out', distance: 510, duration: 510 }])
    })

    it('pinches in the area of left, top, width and height without an element, and without a wait', async () => {
        const { session, fetchMock } = await setUp(ANDROID_MAP, ANDROID_DEVICE)

        await mobilePinchGesture(session, 'in', { left: 100, top: 200, width: 400, height: 600, percent: 1, speed: 170 })

        expect(fetchMock.mock.calls).toHaveLength(1)
        expect(getPinches(fetchMock)).toEqual([{ x: 300, y: 500, direction: 'in', distance: 170, duration: 1000 }])
    })

    it('takes the element over the area, as UiAutomator2', async () => {
        const { session, fetchMock, map } = await setUp(ANDROID_MAP, ANDROID_DEVICE)

        await mobilePinchGesture(session, 'in', { elementId: map.elementId, left: 100, top: 200, width: 400, height: 600, percent: 1, speed: 510 })

        expect(getPinches(fetchMock)).toEqual([{ x: 540, y: 1200, direction: 'in', distance: 510, duration: 1000 }])
    })

    it('needs a percent above 0 and at most 1, a speed above 0, and an element or an area, without a pinch', async () => {
        const { session, fetchMock, map } = await setUp(ANDROID_MAP, ANDROID_DEVICE)
        const elementId = map.elementId

        await expect(mobilePinchGesture(session, 'out', { elementId })).rejects.toThrow('The \'percent\' of "mobile: pinchOpenGesture" must be a number above 0 and at most 1')
        await expect(mobilePinchGesture(session, 'in', { elementId, percent: 0 })).rejects.toThrow('The \'percent\' of "mobile: pinchCloseGesture" must be a number above 0 and at most 1')
        await expect(mobilePinchGesture(session, 'in', { elementId, percent: 1.1 })).rejects.toThrow('must be a number above 0 and at most 1')
        await expect(mobilePinchGesture(session, 'out', { elementId, percent: 0.5, speed: 0 })).rejects.toThrow('The \'speed\' of "mobile: pinchOpenGesture" must be a number above 0')
        await expect(mobilePinchGesture(session, 'out', { percent: 0.5, left: 0, top: 0 })).rejects.toThrow('"mobile: pinchOpenGesture" needs an elementId, or left, top, width and height')

        expect(getPinches(fetchMock)).toEqual([])
    })
})
