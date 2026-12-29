import path from 'node:path'
import { describe, it, expect, vi, afterEach } from 'vitest'

import { executeScript } from '../../../src/commands/browser/executeScript.js'
import {
    DEFAULT_FLING_SPEED, DEFAULT_MAX_SWIPES, DEFAULT_SCROLL_SPEED, IOS_SCROLL_SPEED, MAX_SCROLLS_TO_ELEMENT, MIN_FLING_SPEED, SCROLL_HOLD,
    mobileFlingGesture, mobileScroll, mobileScrollBackTo, mobileScrollGesture, mobileScrollToElement, mobileScrollToSelector, mobileSwipe
} from '../../../src/commands/mobile/scrollScripts.js'
import type { TreeNode } from '../../../src/tree.js'
import { ANDROID_DEVICE, IOS_DEVICE, getRequests, mockServer } from '../../__fixtures__/server.js'
import { createSession, findElementId } from '../../__fixtures__/session.js'

vi.mock('@wdio/logger', () => import(path.join(process.cwd(), '__mocks__', '@wdio/logger')))

afterEach(() => {
    vi.unstubAllGlobals()
})

type Rect = TreeNode['rect']
const node = (type: string, name: string, rect: Rect, extra: Partial<TreeNode> = {}): TreeNode => ({ type, identifier: name, label: name, rect, ...extra })

/**
 * the swipe screen of the demo app on iOS: the screen of the app above the
 * tab bar with the carousel and the logo far below, and a toolbar over the
 * whole screen, as mobilecli has them
 */
const iosScreen = (logoY = 1374, parentType = 'Other'): TreeNode[] => [
    node(parentType, 'Swipe-screen', { x: 0, y: 0, width: 402, height: 784 }, {
        children: [
            node('Other', 'Carousel', { x: 0, y: 200, width: 402, height: 300 }),
            node('Image', 'logo', { x: 76, y: logoY, width: 250, height: 250 })
        ]
    }),
    node('Toolbar', 'Toolbar', { x: 0, y: 0, width: 402, height: 874 })
]

/**
 * a list on Android whose rows show other texts after every gesture, until
 * `end` gestures were made
 */
const androidList = (gestures: number, extra: Partial<TreeNode> = {}, type = 'android.widget.ScrollView'): TreeNode[] => [
    node(type, 'list', { x: 0, y: 400, width: 1080, height: 1600 }, {
        ...extra,
        children: [node('android.widget.TextView', `row ${gestures}`, { x: 0, y: 400, width: 1080, height: 200 }, { identifier: undefined })]
    })
]

/**
 * a mock of mobilecli where every gesture and swipe changes the screen
 * until `end` of them were made
 */
function mockScreen (device: typeof IOS_DEVICE, screen: (moves: number) => TreeNode[], { end = Infinity, scrollUntil }: { end?: number, scrollUntil?: (params: Record<string, unknown>) => unknown } = {}) {
    let moves = 0
    const move = () => {
        moves = Math.min(moves + 1, end)
        return { status: 'ok' }
    }
    return mockServer({
        'device.dump.ui': () => ({ elements: screen(moves) }),
        'device.info': () => ({ device }),
        'device.io.gesture': move,
        'device.io.swipe': move,
        ...(scrollUntil ? { 'device.io.scrollUntil': scrollUntil } : {})
    })
}

/**
 * the calls to mobilecli that do something on the screen, without the device
 */
const getActions = (fetchMock: ReturnType<typeof mockServer>) => getRequests(fetchMock)
    .filter(({ method }) => method.startsWith('device.io.'))
    .map(({ method, params: { deviceId: _deviceId, ...params } }) => ({ method: method.replace('device.io.', ''), ...params }))

/**
 * a scroll of one finger: move, hold still and lift
 */
const scroll = (x1: number, y1: number, x2: number, y2: number, duration: number) => ({
    method: 'gesture',
    actions: [
        { type: 'pointerMove', x: x1, y: y1, button: 0 },
        { type: 'pointerDown', button: 0 },
        { type: 'pointerMove', x: x2, y: y2, duration, button: 0 },
        { type: 'pointerMove', x: x2, y: y2, duration: 250, button: 0 },
        { type: 'pointerUp', button: 0 }
    ]
})

describe('mobile: swipe of XCUITest', () => {
    it('swipes on the line of browser.swipe() in the element, or on the whole screen without one', async () => {
        const session = createSession()
        const fetchMock = mockScreen(IOS_DEVICE, () => iosScreen())
        const elementId = await findElementId(session, 'accessibility id', 'Carousel')

        await expect(mobileSwipe(session, { elementId, direction: 'left' })).resolves.toBeNull()
        await mobileSwipe(session, { direction: 'UP', velocity: 1000 })

        expect(getActions(fetchMock)).toEqual([
            { method: 'swipe', x1: 392, y1: 350, x2: 10, y2: 350 },
            { method: 'swipe', x1: 201, y1: 852, x2: 201, y2: 22, duration: 830 }
        ])
    })

    it('needs a direction and a velocity above 0, without a swipe', async () => {
        const session = createSession()
        const fetchMock = mockScreen(IOS_DEVICE, () => iosScreen())

        await expect(mobileSwipe(session, { direction: 'sideways' })).rejects.toThrow('The \'direction\' of "mobile: swipe" must be up, down, left or right, got "sideways"')
        await expect(mobileSwipe(session, { direction: 'up', velocity: 0 })).rejects.toThrow('The \'velocity\' of "mobile: swipe" must be a number above 0, got 0')

        expect(getActions(fetchMock)).toEqual([])
    })
})

describe('mobile: scroll of XCUITest', () => {
    it('scrolls distance of the screen height in the screen of the app, without margins, slowly and holding still at the end', async () => {
        const session = createSession()
        const fetchMock = mockScreen(IOS_DEVICE, () => iosScreen())

        await expect(mobileScroll(session, { direction: 'down', distance: 0.25 })).resolves.toBeNull()

        // the screen of the app is 0..784, without the margins 78..706: a quarter of 874 is 218 points up, at 400 a second
        expect(IOS_SCROLL_SPEED).toBe(400)
        expect(SCROLL_HOLD).toBe(250)
        expect(getActions(fetchMock)).toEqual([scroll(201, 706, 201, 488, 545)])
    })

    it('scrolls at most over the element of elementId without its margins, one screen by default', async () => {
        const session = createSession()
        const fetchMock = mockScreen(IOS_DEVICE, () => iosScreen())
        const elementId = await findElementId(session, 'accessibility id', 'Carousel')
        fetchMock.mockClear()

        await mobileScroll(session, { elementId, direction: 'right' })

        // the carousel without its margins is 40..362 by 230..470: right shows more to the right, so the finger goes left
        expect(getActions(fetchMock)).toEqual([scroll(362, 350, 40, 350, 805)])
    })

    it('swipes until the child of name is on the screen, in the element of elementId', async () => {
        const session = createSession()
        const scrollUntil = vi.fn(() => ({ found: true, scrolls: 2 }))
        const fetchMock = mockScreen(IOS_DEVICE, () => iosScreen(), { scrollUntil })
        const elementId = await findElementId(session, 'accessibility id', 'Swipe-screen')

        await expect(mobileScroll(session, { elementId, name: 'logo' })).resolves.toBeNull()

        expect(MAX_SCROLLS_TO_ELEMENT).toBe(10)
        expect(scrollUntil).toHaveBeenCalledWith(expect.objectContaining({
            strategy: 'accessibility id', value: 'logo', direction: 'up', maxScrolls: 10, area: { x: 0, y: 0, width: 402, height: 784 }
        }))
        expect(getActions(fetchMock).map(({ method }) => method)).toEqual(['scrollUntil'])
    })

    it('swipes until the element of elementId is on the screen with toVisible, in its parent', async () => {
        const session = createSession()
        const scrollUntil = vi.fn(() => ({ found: true, scrolls: 1 }))
        mockScreen(IOS_DEVICE, () => iosScreen(), { scrollUntil })
        const elementId = await findElementId(session, 'accessibility id', 'logo')

        await mobileScroll(session, { elementId, toVisible: true })

        expect(scrollUntil).toHaveBeenCalledWith(expect.objectContaining({ value: 'logo', area: { x: 0, y: 0, width: 402, height: 784 } }))
    })

    it('fails when the swipes did not bring the child onto the screen', async () => {
        const session = createSession()
        mockScreen(IOS_DEVICE, () => iosScreen(), { scrollUntil: () => ({ found: false, scrolls: 10 }) })

        await expect(mobileScroll(session, { name: 'logo' })).rejects.toThrow('"mobile: scroll" did not bring the element "logo" onto the screen in 10 swipes')
    })

    it('does not support predicateString, and needs a strategy', async () => {
        const session = createSession()
        const fetchMock = mockScreen(IOS_DEVICE, () => iosScreen())

        await expect(mobileScroll(session, { predicateString: 'label == "logo"' })).rejects.toThrow('The \'predicateString\' of "mobile: scroll" is not supported by @wdio/mobilecli-driver')
        await expect(mobileScroll(session, { toVisible: true })).rejects.toThrow('"mobile: scroll" with \'toVisible\' needs an elementId')
        await expect(mobileScroll(session, {})).rejects.toThrow('"mobile: scroll" needs a name, direction, predicateString or toVisible')
        await expect(mobileScroll(session, { direction: 'down', distance: 0 })).rejects.toThrow('The \'distance\' of "mobile: scroll" must be a number above 0, got 0')

        expect(getActions(fetchMock)).toEqual([])
    })
})

describe('mobile: scrollToElement of XCUITest', () => {
    it('swipes in the nearest parent that scrolls, else in the screen of the app the element is in', async () => {
        const session = createSession()
        const scrollUntil = vi.fn(() => ({ found: true, scrolls: 1 }))
        mockScreen(IOS_DEVICE, () => iosScreen(1374, 'ScrollView'), { scrollUntil })
        const elementId = await findElementId(session, 'accessibility id', 'logo')

        await expect(mobileScrollToElement(session, { elementId })).resolves.toBeNull()

        expect(scrollUntil).toHaveBeenCalledWith(expect.objectContaining({ value: 'logo', maxScrolls: 10, area: { x: 0, y: 0, width: 402, height: 784 } }))
    })

    it('does nothing for an element on the screen, and fails after 10 swipes', async () => {
        const session = createSession()
        const fetchMock = mockScreen(IOS_DEVICE, () => iosScreen(300), { scrollUntil: () => ({ found: false, scrolls: 10 }) })
        const elementId = await findElementId(session, 'accessibility id', 'logo')

        await mobileScrollToElement(session, { elementId })
        expect(getActions(fetchMock)).toEqual([])

        mockScreen(IOS_DEVICE, () => iosScreen(), { scrollUntil: () => ({ found: false, scrolls: 10 }) })
        await expect(mobileScrollToElement(session, { elementId })).rejects.toThrow('"mobile: scrollToElement" did not bring the element onto the screen in 10 swipes')
        await expect(mobileScrollToElement(session, {})).rejects.toThrow('"mobile: scrollToElement" needs an elementId')
    })
})

describe('mobile: scrollGesture of UiAutomator2', () => {
    it('scrolls from the edge of the element without its margins, holds still, and is true while the content moves', async () => {
        const session = createSession(ANDROID_DEVICE)
        const fetchMock = mockScreen(ANDROID_DEVICE, (moves) => androidList(moves))
        const elementId = await findElementId(session, 'accessibility id', 'list')
        fetchMock.mockClear()

        await expect(mobileScrollGesture(session, { elementId, direction: 'down', percent: 0.5, speed: 1000 })).resolves.toBe(true)

        // the list without its margins is 108..972 by 560..1840: down shows more below, so the finger goes up
        expect(getActions(fetchMock)).toEqual([scroll(540, 1840, 540, 1200, 640)])
    })

    it('scrolls percent above 1 in more scrolls, and is false when the content stops moving', async () => {
        const session = createSession(ANDROID_DEVICE)
        const fetchMock = mockScreen(ANDROID_DEVICE, (moves) => androidList(moves), { end: 1 })
        const elementId = await findElementId(session, 'accessibility id', 'list')
        fetchMock.mockClear()

        await expect(mobileScrollGesture(session, { elementId, direction: 'up', percent: 2.5 })).resolves.toBe(false)

        // up from the top edge, 1500 pixels a second with a density of 1; the second scroll did not move the content
        expect(DEFAULT_SCROLL_SPEED).toBe(1500)
        expect(getActions(fetchMock)).toEqual([scroll(540, 560, 540, 1840, 853), scroll(540, 560, 540, 1840, 853)])
    })

    it('scrolls the first scrollable element without an element or an area, else the first ScrollView', async () => {
        const session = createSession(ANDROID_DEVICE)
        const fetchMock = mockScreen(ANDROID_DEVICE, (moves) => androidList(moves, { scrollable: true }, 'androidx.recyclerview.widget.RecyclerView'))

        await expect(mobileScrollGesture(session, { direction: 'down', percent: 0.5, speed: 1000 })).resolves.toBe(true)
        mockScreen(ANDROID_DEVICE, (moves) => androidList(moves))
        await expect(mobileScrollGesture(session, { direction: 'down', percent: 0.5, speed: 1000 })).resolves.toBe(true)

        expect(getActions(fetchMock)).toEqual([scroll(540, 1840, 540, 1200, 640)])
    })

    it('takes an area as it is, and checks its params', async () => {
        const session = createSession(ANDROID_DEVICE)
        const fetchMock = mockScreen(ANDROID_DEVICE, (moves) => androidList(moves), { end: 0 })

        await expect(mobileScrollGesture(session, { left: 0, top: 500, width: 1000, height: 1000, direction: 'left', percent: 1, speed: 1000 })).resolves.toBe(false)
        expect(getActions(fetchMock)).toEqual([scroll(0, 1000, 1000, 1000, 1000)])

        await expect(mobileScrollGesture(session, { direction: 'down', percent: 0 })).rejects.toThrow('The \'percent\' of "mobile: scrollGesture" must be a number above 0, got 0')
        await expect(mobileScrollGesture(session, { direction: 'forward', percent: 1 })).rejects.toThrow('The \'direction\' of "mobile: scrollGesture" must be up, down, left or right, got "forward"')
        mockScreen(ANDROID_DEVICE, () => [])
        await expect(mobileScrollGesture(session, { direction: 'down', percent: 1 })).rejects.toThrow('"mobile: scrollGesture" found no scrollable element on the screen: give it an elementId')
    })
})

describe('mobile: flingGesture of UiAutomator2', () => {
    it('swipes over the whole area at 7500 dp a second, and is true while the content moves', async () => {
        const session = createSession(ANDROID_DEVICE)
        const fetchMock = mockScreen(ANDROID_DEVICE, (moves) => androidList(moves), { end: 1 })
        const area = { left: 0, top: 500, width: 1000, height: 1000 }

        await expect(mobileFlingGesture(session, { ...area, direction: 'down' })).resolves.toBe(true)
        await expect(mobileFlingGesture(session, { ...area, direction: 'down' })).resolves.toBe(false)

        expect(DEFAULT_FLING_SPEED).toBe(7500)
        expect(getActions(fetchMock)).toEqual([
            { method: 'swipe', x1: 500, y1: 1500, x2: 500, y2: 500, duration: 133 },
            { method: 'swipe', x1: 500, y1: 1500, x2: 500, y2: 500, duration: 133 }
        ])
    })

    it('needs a speed of at least the minimum fling velocity, and an element or an area', async () => {
        const session = createSession(ANDROID_DEVICE)
        const fetchMock = mockScreen(ANDROID_DEVICE, (moves) => androidList(moves))

        expect(MIN_FLING_SPEED).toBe(50)
        await expect(mobileFlingGesture(session, { left: 0, top: 0, width: 100, height: 100, direction: 'up', speed: 40 })).rejects.toThrow('The \'speed\' of "mobile: flingGesture" is less than the minimum fling velocity 50, got 40')
        await expect(mobileFlingGesture(session, { direction: 'up' })).rejects.toThrow('"mobile: flingGesture" needs an elementId, or left, top, width and height')

        expect(getActions(fetchMock)).toEqual([])
    })
})

describe('mobile: scroll of UiAutomator2', () => {
    it('swipes in the first scrollable element until the element is on the screen, showing what is further down by default', async () => {
        const session = createSession(ANDROID_DEVICE)
        const scrollUntil = vi.fn(() => ({ found: true, scrolls: 3 }))
        mockScreen(ANDROID_DEVICE, (moves) => androidList(moves), { scrollUntil })

        await expect(mobileScrollToSelector(session, { strategy: 'accessibility id', selector: 'logo' })).resolves.toBeNull()

        expect(DEFAULT_MAX_SWIPES).toBe(30)
        expect(scrollUntil).toHaveBeenCalledWith(expect.objectContaining({
            strategy: 'accessibility id', value: 'logo', direction: 'up', maxScrolls: 30, area: { x: 0, y: 400, width: 1080, height: 1600 }
        }))
    })

    it('takes the element of elementId, direction, maxSwipes, and right in a HorizontalScrollView', async () => {
        const session = createSession(ANDROID_DEVICE)
        const scrollUntil = vi.fn(() => ({ found: true, scrolls: 1 }))
        mockScreen(ANDROID_DEVICE, (moves) => androidList(moves, {}, 'android.widget.HorizontalScrollView'), { scrollUntil })
        const elementId = await findElementId(session, 'accessibility id', 'list')

        await mobileScrollToSelector(session, { strategy: 'id', selector: 'logo', elementId })
        await mobileScrollToSelector(session, { strategy: 'class name', selector: 'android.widget.ImageView', elementId, direction: 'UP', maxSwipes: 5 })

        expect(scrollUntil.mock.calls.map(([params]) => [params.strategy, params.direction, params.maxScrolls])).toEqual([
            ['id', 'left', 30],
            ['class name', 'down', 5]
        ])
    })

    it('fails with no such element when the swipes did not bring the element onto the screen', async () => {
        const session = createSession(ANDROID_DEVICE)
        mockScreen(ANDROID_DEVICE, (moves) => androidList(moves), { scrollUntil: () => ({ found: false, scrolls: 2 }) })

        const error = await mobileScrollToSelector(session, { strategy: 'accessibility id', selector: 'logo', maxSwipes: 2 }).catch((error) => error)

        expect(error.name).toBe('no such element')
        expect(error.message).toBe('"mobile: scroll" did not find the element with the selector "logo" (accessibility id) in 2 swipes')
    })

    it('supports only the strategies of the driver, and not fromStart', async () => {
        const session = createSession(ANDROID_DEVICE)
        const fetchMock = mockScreen(ANDROID_DEVICE, (moves) => androidList(moves))

        await expect(mobileScrollToSelector(session, { strategy: '-android uiautomator', selector: 'new UiSelector()' })).rejects.toThrow('The strategy "-android uiautomator" of "mobile: scroll" is not supported by @wdio/mobilecli-driver')
        await expect(mobileScrollToSelector(session, { strategy: 'id', selector: 'logo', fromStart: true })).rejects.toThrow('The \'fromStart\' of "mobile: scroll" is not supported by @wdio/mobilecli-driver')
        await expect(mobileScrollToSelector(session, { selector: 'logo' })).rejects.toThrow('"mobile: scroll" needs a strategy and a selector')
        await expect(mobileScrollToSelector(session, { strategy: 'id', selector: 'logo', maxSwipes: -1 })).rejects.toThrow('The \'maxSwipes\' of "mobile: scroll" must be a whole number of at least 0, got -1')

        expect(getActions(fetchMock)).toEqual([])
    })
})

describe('mobile: scrollBackTo of UiAutomator2', () => {
    const setUp = async (scrollUntil: ReturnType<typeof vi.fn>, type?: string) => {
        const session = createSession(ANDROID_DEVICE)
        mockScreen(ANDROID_DEVICE, (moves) => androidList(moves, {}, type), { scrollUntil })
        const elementId = await findElementId(session, 'accessibility id', 'list')
        const elementToId = session.elements.register({ using: 'accessibility id', value: 'logo', index: 0 })
        return { session, elementId, elementToId }
    }
    const calls = (scrollUntil: ReturnType<typeof vi.fn>) => scrollUntil.mock.calls.map(([params]) => [params.direction, params.maxScrolls, params.stopAtEnd])

    it('swipes back to the start of the list first, and stops at the element there, as UiScrollable.scrollIntoView', async () => {
        const scrollUntil = vi.fn(() => ({ found: true, scrolls: 2 }))
        const { session, elementId, elementToId } = await setUp(scrollUntil)

        await expect(mobileScrollBackTo(session, { elementId, elementToId })).resolves.toBeNull()

        expect(scrollUntil).toHaveBeenCalledWith(expect.objectContaining({ value: 'logo', area: { x: 0, y: 400, width: 1080, height: 1600 } }))
        expect(calls(scrollUntil)).toEqual([['down', 30, true]])
    })

    it('swipes forward from the start of the list, showing what is further down, for an element below the screen', async () => {
        const scrollUntil = vi.fn()
            .mockReturnValueOnce({ found: false, scrolls: 3, endReached: true })
            .mockReturnValueOnce({ found: true, scrolls: 5 })
        const { session, elementId, elementToId } = await setUp(scrollUntil)

        await expect(mobileScrollBackTo(session, { elementId, elementToId })).resolves.toBeNull()

        // forward 30 past the place where it started
        expect(calls(scrollUntil)).toEqual([['down', 30, true], ['up', 33, undefined]])
    })

    it('swipes forward past the place where it started when 30 swipes back did not reach the start of a long list', async () => {
        const scrollUntil = vi.fn()
            .mockReturnValueOnce({ found: false, scrolls: 30 })
            .mockReturnValueOnce({ found: true, scrolls: 31 })
        const { session, elementId, elementToId } = await setUp(scrollUntil)

        await expect(mobileScrollBackTo(session, { elementId, elementToId })).resolves.toBeNull()

        expect(calls(scrollUntil)).toEqual([['down', 30, true], ['up', 60, undefined]])
    })

    it('swipes right and then left in a HorizontalScrollView', async () => {
        const scrollUntil = vi.fn()
            .mockReturnValueOnce({ found: false, scrolls: 1, endReached: true })
            .mockReturnValueOnce({ found: true, scrolls: 1 })
        const { session, elementId, elementToId } = await setUp(scrollUntil, 'android.widget.HorizontalScrollView')

        await mobileScrollBackTo(session, { elementId, elementToId })

        expect(calls(scrollUntil)).toEqual([['right', 30, true], ['left', 31, undefined]])
    })

    it('fails with no such element when neither way brought the element onto the screen', async () => {
        const scrollUntil = vi.fn()
            .mockReturnValueOnce({ found: false, scrolls: 4, endReached: true })
            .mockReturnValueOnce({ found: false, scrolls: 34 })
        const { session, elementId, elementToId } = await setUp(scrollUntil)

        const error = await mobileScrollBackTo(session, { elementId, elementToId }).catch((error) => error)

        expect(error.name).toBe('no such element')
        expect(error.message).toBe('"mobile: scrollBackTo" did not bring the element onto the screen in 4 swipes back and 34 forward')
        await expect(mobileScrollBackTo(session, { elementId })).rejects.toThrow('"mobile: scrollBackTo" needs an elementId and an elementToId')
    })

    it('stops going back once a swipe does not change the screen, with a mobilecli without device.io.scrollUntil', async () => {
        const session = createSession(ANDROID_DEVICE)
        // the rows keep their places and show other texts, until the 2nd swipe
        const fetchMock = mockScreen(ANDROID_DEVICE, (moves) => androidList(moves), { end: 2 })
        const elementId = await findElementId(session, 'accessibility id', 'list')
        const elementToId = session.elements.register({ using: 'accessibility id', value: 'logo', index: 0 })

        await expect(mobileScrollBackTo(session, { elementId, elementToId })).rejects.toThrow('in 3 swipes back and 33 forward')

        const swipes = getActions(fetchMock).filter(({ method }) => method !== 'scrollUntil')
        // back: 2 swipes that move the list and 1 that does not; forward: 30 past the start
        expect(swipes).toHaveLength(36)
    })

    describe('before the test timeout', () => {
        afterEach(() => {
            vi.restoreAllMocks()
        })

        it('gives a call the time that is left, and does not swipe forward when the time ran out going back', async () => {
            let now = 1_000_000
            vi.spyOn(Date, 'now').mockImplementation(() => now)
            const scrollUntil = vi.fn((params: Record<string, unknown>) => {
                now += params.timeout as number
                return { found: false, scrolls: 6, timedOut: true }
            })
            const { session, elementId, elementToId } = await setUp(scrollUntil)
            session.testTimeout = 20000

            const error = await mobileScrollBackTo(session, { elementId, elementToId }).catch((error) => error)

            // 30 swipes would get 300 s: the test timeout of 20 s without 5 s
            expect(scrollUntil.mock.calls.map(([params]) => params.timeout)).toEqual([15000])
            expect(error.name).toBe('no such element')
            expect(error.message).toBe('"mobile: scrollBackTo" did not bring the element onto the screen before the test timeout of 20000ms, in 6 swipes back and 0 forward')
        })

        it('stops swiping forward at the time that is left after going back', async () => {
            let now = 1_000_000
            vi.spyOn(Date, 'now').mockImplementation(() => now)
            const scrollUntil = vi.fn()
                .mockImplementationOnce(() => {
                    now += 4000
                    return { found: false, scrolls: 2, endReached: true }
                })
                .mockImplementationOnce((params: Record<string, unknown>) => {
                    now += params.timeout as number
                    return { found: false, scrolls: 5, timedOut: true }
                })
            const { session, elementId, elementToId } = await setUp(scrollUntil)
            session.testTimeout = 20000

            const error = await mobileScrollBackTo(session, { elementId, elementToId }).catch((error) => error)

            expect(scrollUntil.mock.calls.map(([params]) => [params.maxScrolls, params.timeout])).toEqual([[30, 15000], [32, 11000]])
            expect(error.message).toContain('before the test timeout of 20000ms, in 2 swipes back and 5 forward')
        })

        it('says in the error of mobile: scroll that the swipes stopped before the test timeout', async () => {
            let now = 1_000_000
            vi.spyOn(Date, 'now').mockImplementation(() => now)
            const scrollUntil = vi.fn(() => {
                now += 15_000
                return { found: false, scrolls: 7, timedOut: true }
            })
            const { session, elementId } = await setUp(scrollUntil)
            session.testTimeout = 20000

            const error = await mobileScrollToSelector(session, { strategy: 'accessibility id', selector: 'logo', elementId }).catch((error) => error)

            expect(error.name).toBe('no such element')
            expect(error.message).toBe('"mobile: scroll" did not find the element with the selector "logo" (accessibility id) before the test timeout of 20000ms, in 7 swipes')
        })

        it('takes at least half of a short test timeout', async () => {
            const now = 1_000_000
            vi.spyOn(Date, 'now').mockImplementation(() => now)
            const scrollUntil = vi.fn(() => ({ found: true, scrolls: 1 }))
            const { session, elementId, elementToId } = await setUp(scrollUntil)
            session.testTimeout = 6000

            await mobileScrollBackTo(session, { elementId, elementToId })

            expect(scrollUntil.mock.calls.map(([params]) => params.timeout)).toEqual([3000])
        })

        it('stops the swipes of a mobilecli without device.io.scrollUntil at the time that is left', async () => {
            const session = createSession(ANDROID_DEVICE)
            const fetchMock = mockScreen(ANDROID_DEVICE, (moves) => androidList(moves))
            const elementId = await findElementId(session, 'accessibility id', 'list')
            const elementToId = session.elements.register({ using: 'accessibility id', value: 'logo', index: 0 })
            session.testTimeout = 20000
            // every swipe takes 1 s
            const start = Date.now()
            const swipes = () => getActions(fetchMock).filter(({ method }) => method !== 'scrollUntil').length
            vi.spyOn(Date, 'now').mockImplementation(() => start + swipes() * 1000)

            await expect(mobileScrollBackTo(session, { elementId, elementToId }))
                .rejects.toThrow('before the test timeout of 20000ms, in 15 swipes back and 0 forward')

            expect(swipes()).toBe(15)
        })
    })
})

describe('executeScript', () => {
    it('runs the scroll scripts of the platform', async () => {
        const ios = createSession()
        const iosMock = mockScreen(IOS_DEVICE, () => iosScreen())
        await executeScript(ios, 'mobile: swipe', [{ direction: 'up' }])
        await executeScript(ios, 'mobile: scroll', [{ direction: 'down' }])
        expect(getActions(iosMock).map(({ method }) => method)).toEqual(['swipe', 'gesture'])

        const android = createSession(ANDROID_DEVICE)
        const androidMock = mockScreen(ANDROID_DEVICE, (moves) => androidList(moves))
        await executeScript(android, 'mobile: scrollGesture', [{ direction: 'down', percent: 1 }])
        await executeScript(android, 'mobile: flingGesture', [{ left: 0, top: 0, width: 100, height: 100, direction: 'down' }])
        expect(getActions(androidMock).map(({ method }) => method)).toEqual(['gesture', 'swipe'])
    })
})
