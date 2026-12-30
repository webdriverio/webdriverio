import path from 'node:path'
import { describe, it, expect, vi, afterEach } from 'vitest'

import { executeScript } from '../../../src/commands/browser/executeScript.js'
import { doubleClickElement, mobileDoubleTap, mobileTap, tapElement, validateTapOptions } from '../../../src/commands/mobile/tap.js'
import type { TreeNode } from '../../../src/tree.js'
import { ANDROID_DEVICE, IOS_DEVICE, getRequests, mockServer } from '../../__fixtures__/server.js'
import { NO_WAIT, createSession, findElementId } from '../../__fixtures__/session.js'

vi.mock('@wdio/logger', () => import(path.join(process.cwd(), '__mocks__', '@wdio/logger')))

afterEach(() => {
    vi.unstubAllGlobals()
})

/**
 * a button on a screen of iOS (402 by 874 points), or of Android
 */
const button = (rect: TreeNode['rect'], extra: Partial<TreeNode> = {}): TreeNode[] => [{
    ref: '@e1',
    type: 'Button',
    identifier: 'button',
    label: 'button',
    rect,
    ...extra
}]

const BUTTON = button({ x: 100, y: 200, width: 80, height: 40 })

const mockTaps = (tree: TreeNode[], device = IOS_DEVICE) => mockServer({
    'device.dump.ui': () => ({ elements: tree }),
    'device.info': () => ({ device }),
    'device.io.tap': () => ({ message: 'Tapped' }),
    'device.io.doubletap': () => ({ message: 'Double tapped' }),
    'device.io.scrollUntil': () => ({ found: false, scrolls: 10 })
})

/**
 * the taps and double taps that the server got
 */
const getTapCalls = (fetchMock: ReturnType<typeof mockServer>) => getRequests(fetchMock)
    .filter(({ method }) => method === 'device.io.tap' || method === 'device.io.doubletap')
    .map(({ method, params: { x, y } }) => ({ method: method.replace('device.io.', ''), x, y }))

/**
 * a session with the button found, and the taps that the server got
 */
async function setUp (tree = BUTTON, device = IOS_DEVICE, wait?: { timeout: number, interval: number }) {
    const session = createSession(device, wait)
    const fetchMock = mockTaps(tree, device)
    const elementId = await findElementId(session, 'accessibility id', 'button')
    fetchMock.mockClear()
    return { session, fetchMock, elementId }
}

describe('validateTapOptions', () => {
    it('has the checks and the errors of WebdriverIO', () => {
        expect(() => validateTapOptions()).not.toThrow()
        expect(() => validateTapOptions({ x: 0, y: 0 })).not.toThrow()
        expect(() => validateTapOptions({ direction: 'up', maxScrolls: 3 })).not.toThrow()
        expect(() => validateTapOptions('fast' as never)).toThrow(new TypeError('Options must be an object.'))
        expect(() => validateTapOptions([] as never)).toThrow(new TypeError('Options must be an object.'))
        expect(() => validateTapOptions({ x: 1 })).toThrow(new TypeError('If x is set, then y must also be set.'))
        expect(() => validateTapOptions({ y: 1 })).toThrow(new TypeError('If y is set, then x must also be set.'))
        expect(() => validateTapOptions({ x: 1, y: 1, maxScrolls: 2 })).toThrow(new TypeError('If x and y are provided, no other arguments are allowed. Found: maxScrolls'))
        expect(() => validateTapOptions({ x: -1, y: 1 })).toThrow(new TypeError('The x value must be positive.'))
        expect(() => validateTapOptions({ x: -1, y: -1 })).toThrow(new TypeError('The x and y values must be positive.'))
    })
})

describe('tap() of an element', () => {
    const ANDROID = createSession(ANDROID_DEVICE)

    /**
     * an element of WebdriverIO, with or without an id
     */
    const element = (elementId?: string) => ({
        elementId,
        click: vi.fn().mockResolvedValue(undefined),
        scrollIntoView: vi.fn(async function (this: { elementId?: string }) {
            this.elementId = 'found'
        })
    })

    it('taps an element that WebdriverIO found, without scrolling, and does not use x and y', async () => {
        const el = element('button')
        await tapElement(ANDROID, el, { x: 5, y: 5 })
        expect(el.click).toHaveBeenCalledTimes(1)
        expect(el.scrollIntoView).not.toHaveBeenCalled()
    })

    it('scrolls to an element that is not on the screen first, with direction, maxScrolls and scrollableElement', async () => {
        const el = element()
        const scrollableElement = { elementId: 'list' }
        await tapElement(ANDROID, el, { direction: 'left', maxScrolls: 3, scrollableElement } as never)
        expect(el.scrollIntoView).toHaveBeenCalledWith({ direction: 'left', maxScrolls: 3, scrollableElement })
        expect(el.click).toHaveBeenCalledTimes(1)
    })

    it('scrolls without options as scrollIntoView() does', async () => {
        const el = element()
        await tapElement(ANDROID, el)
        expect(el.scrollIntoView).toHaveBeenCalledWith({})
    })

    it('scrolls when the tap says that the element is not there', async () => {
        const el = element('stale')
        el.click.mockRejectedValueOnce(new Error('no such element'))
        await tapElement(ANDROID, el)
        expect(el.scrollIntoView).toHaveBeenCalledTimes(1)
        expect(el.click).toHaveBeenCalledTimes(2)
    })

    it('throws another error of the tap as it is', async () => {
        const el = element('button')
        const error = new Error('element found but not enabled')
        el.click.mockRejectedValueOnce(error)
        await expect(tapElement(ANDROID, el)).rejects.toBe(error)
        expect(el.scrollIntoView).not.toHaveBeenCalled()
    })

    it('fails with the errors of WebdriverIO when it can not scroll to the element', async () => {
        const limit = element()
        limit.scrollIntoView.mockRejectedValue(new Error('Element not found within scroll limit of 10 scrolls by scrolling "up".'))
        await expect(tapElement(ANDROID, limit)).rejects.toThrow('Element not found within the automatic \'tap\' scroll limit of 10 scrolls by scrolling "down". ')
        await expect(tapElement(ANDROID, limit, { maxScrolls: 4, direction: 'left' })).rejects.toThrow('scroll limit of 4 scrolls by scrolling "left"')

        const noScrollView = element()
        noScrollView.scrollIntoView.mockRejectedValue(new Error('Default scrollable element \'//android.widget.ScrollView\' was not found. Our advice is ...'))
        await expect(tapElement(ANDROID, noScrollView)).rejects.toThrow('The \'tap\' method tried to automatically scroll to the element but couldn\'t find the default scrollable element. \'//android.widget.ScrollView\' ')

        const other = element()
        const error = new Error('strict mode')
        other.scrollIntoView.mockRejectedValue(error)
        await expect(tapElement(ANDROID, other)).rejects.toBe(error)
    })

    describe('on iOS, where the UI tree also has the elements that are scrolled away', () => {
        /**
         * an element of WebdriverIO for the button at a place on the screen
         */
        async function iosElement (rect: TreeNode['rect'], extra: Partial<TreeNode> = {}) {
            const session = createSession()
            mockTaps(button(rect, extra))
            return { session, el: element(await findElementId(session, 'accessibility id', 'button')) }
        }

        it('scrolls to an element that is below the screen first, which WebdriverIO found', async () => {
            const { session, el } = await iosElement({ x: 100, y: 1200, width: 80, height: 40 })
            await tapElement(session, el, { maxScrolls: 3 })
            expect(el.scrollIntoView).toHaveBeenCalledWith({ maxScrolls: 3 })
            expect(el.click).toHaveBeenCalledTimes(1)
        })

        it('does not scroll to an element that is on the screen, or that is not visible', async () => {
            const onScreen = await iosElement({ x: 100, y: 200, width: 80, height: 40 })
            await tapElement(onScreen.session, onScreen.el)
            expect(onScreen.el.scrollIntoView).not.toHaveBeenCalled()

            const hidden = await iosElement({ x: 100, y: 1200, width: 0, height: 0 })
            await tapElement(hidden.session, hidden.el)
            expect(hidden.el.scrollIntoView).not.toHaveBeenCalled()
            expect(hidden.el.click).toHaveBeenCalledTimes(1)
        })
    })

    it('checks the options before it taps or scrolls', async () => {
        const el = element()
        await expect(tapElement(ANDROID, el, { x: 1 })).rejects.toThrow('If x is set, then y must also be set.')
        expect(el.click).not.toHaveBeenCalled()
        expect(el.scrollIntoView).not.toHaveBeenCalled()
    })
})

describe('doubleClick()', () => {
    it('double taps in the middle of the element with one device.io.doubletap', async () => {
        const { session, fetchMock, elementId } = await setUp()

        await doubleClickElement(session, { elementId, waitForExist: vi.fn() })

        expect(getTapCalls(fetchMock)).toEqual([{ method: 'doubletap', x: 140, y: 220 }])
    })

    it('waits for an element that is not on the screen yet', async () => {
        const session = createSession()
        const fetchMock = mockTaps(BUTTON)
        const el: { elementId?: string, waitForExist: ReturnType<typeof vi.fn> } = { waitForExist: vi.fn() }
        el.waitForExist.mockImplementation(async () => {
            el.elementId = await findElementId(session, 'accessibility id', 'button')
        })

        await doubleClickElement(session, el)

        expect(el.waitForExist).toHaveBeenCalledTimes(1)
        expect(getTapCalls(fetchMock)).toHaveLength(1)
    })

    it('does not double tap an element that is not enabled', async () => {
        const { session, fetchMock, elementId } = await setUp(button({ x: 100, y: 200, width: 80, height: 40 }, { enabled: false }), IOS_DEVICE, NO_WAIT)

        await expect(doubleClickElement(session, { elementId, waitForExist: vi.fn() })).rejects.toThrow('element found but not enabled')

        expect(getTapCalls(fetchMock)).toEqual([])
    })
})

describe('mobile: tap and mobile: doubleTap of XCUITest', () => {
    it('taps x and y on the screen, as browser.tap({ x, y }) sends it', async () => {
        const { session, fetchMock } = await setUp()

        await expect(mobileTap(session, 'tap', { x: 10.4, y: 20.6 })).resolves.toBeNull()

        expect(getTapCalls(fetchMock)).toEqual([{ method: 'tap', x: 10, y: 21 }])
    })

    it('takes x and y from the top left corner of an element, also as "element"', async () => {
        const { session, fetchMock, elementId } = await setUp()

        await mobileTap(session, 'tap', { elementId, x: 0, y: 0 })
        await mobileTap(session, 'tap', { element: elementId, x: 5, y: 10 })

        expect(getTapCalls(fetchMock)).toEqual([{ method: 'tap', x: 100, y: 200 }, { method: 'tap', x: 105, y: 210 }])
    })

    it('taps the middle of an element without x and y, and the middle of the screen without either', async () => {
        const { session, fetchMock, elementId } = await setUp()

        await mobileTap(session, 'tap', { elementId })
        await mobileTap(session, 'tap')

        expect(getTapCalls(fetchMock)).toEqual([{ method: 'tap', x: 140, y: 220 }, { method: 'tap', x: 201, y: 437 }])
    })

    it('double taps with one device.io.doubletap', async () => {
        const { session, fetchMock, elementId } = await setUp()

        await expect(mobileDoubleTap(session, 'doubleTap', { elementId })).resolves.toBeNull()
        await mobileDoubleTap(session, 'doubleTap', { x: 50, y: 60 })

        expect(getTapCalls(fetchMock)).toEqual([{ method: 'doubletap', x: 140, y: 220 }, { method: 'doubletap', x: 50, y: 60 }])
    })

    it('fails for x without y, for coordinates that are not numbers, and for an elementId that is not a string', async () => {
        const { session, fetchMock } = await setUp()

        await expect(mobileTap(session, 'tap', { x: 1 })).rejects.toThrow('"mobile: tap" needs both x and y, or neither')
        await expect(mobileTap(session, 'tap', { x: '1', y: 2 })).rejects.toThrow('The x and y of "mobile: tap" must be numbers, got "1" and 2')
        await expect(mobileDoubleTap(session, 'doubleTap', { elementId: 5 })).rejects.toThrow('The elementId of "mobile: doubleTap" must be the id of an element, got 5')

        expect(getTapCalls(fetchMock)).toEqual([])
    })

    it('waits until the element is enabled', async () => {
        const { session, fetchMock, elementId } = await setUp(button({ x: 100, y: 200, width: 80, height: 40 }, { enabled: false }), IOS_DEVICE, NO_WAIT)

        await expect(mobileTap(session, 'tap', { elementId })).rejects.toThrow('element found but not enabled')

        expect(getTapCalls(fetchMock)).toEqual([])
    })
})

describe('the element of the tap scripts and doubleClick()', () => {
    it('is swiped onto the screen first on iOS, where the UI tree also has an element that is scrolled away, and fails without a tap when the swipes do not bring it there', async () => {
        const { session, fetchMock, elementId } = await setUp(button({ x: 100, y: 900, width: 80, height: 40 }), IOS_DEVICE, NO_WAIT)
        const notThere = 'element found but not on the screen, and 10 swipes did not bring it there'

        await expect(mobileTap(session, 'tap', { elementId })).rejects.toThrow(notThere)
        await expect(mobileTap(session, 'tap', { elementId, x: 5, y: 5 })).rejects.toThrow(notThere)
        await expect(mobileDoubleTap(session, 'doubleTap', { elementId })).rejects.toThrow(notThere)
        await expect(doubleClickElement(session, { elementId, waitForExist: vi.fn() })).rejects.toThrow(notThere)

        expect(getTapCalls(fetchMock)).toEqual([])
    })
})

describe('mobile: clickGesture and mobile: doubleClickGesture of UiAutomator2', () => {
    const ANDROID_BUTTON = button({ x: 100, y: 400, width: 300, height: 120 }, { type: 'android.widget.Button', identifier: undefined })

    it('taps the middle of an element, or x and y from its top left corner, or x and y on the screen', async () => {
        const { session, fetchMock, elementId } = await setUp(ANDROID_BUTTON, ANDROID_DEVICE)

        await mobileTap(session, 'clickGesture', { elementId })
        await mobileTap(session, 'clickGesture', { elementId, x: 10, y: 20 })
        await mobileTap(session, 'clickGesture', { x: 540, y: 1200 })
        await mobileDoubleTap(session, 'doubleClickGesture', { elementId })

        expect(getTapCalls(fetchMock)).toEqual([
            { method: 'tap', x: 250, y: 460 },
            { method: 'tap', x: 110, y: 420 },
            { method: 'tap', x: 540, y: 1200 },
            { method: 'doubletap', x: 250, y: 460 }
        ])
    })

    it('needs an element, or x and y', async () => {
        const { session, fetchMock } = await setUp(ANDROID_BUTTON, ANDROID_DEVICE)

        await expect(mobileTap(session, 'clickGesture', {})).rejects.toThrow('"mobile: clickGesture" needs an elementId, or x and y')
        await expect(mobileDoubleTap(session, 'doubleClickGesture')).rejects.toThrow('"mobile: doubleClickGesture" needs an elementId, or x and y')

        expect(getTapCalls(fetchMock)).toEqual([])
    })
})

describe('executeScript', () => {
    it('runs the tap scripts of the platform', async () => {
        const ios = await setUp()
        await executeScript(ios.session, 'mobile: tap', [{ x: 1, y: 2 }])
        await executeScript(ios.session, 'mobile: doubleTap', [{ x: 3, y: 4 }])
        expect(getTapCalls(ios.fetchMock)).toEqual([{ method: 'tap', x: 1, y: 2 }, { method: 'doubletap', x: 3, y: 4 }])

        const android = await setUp(BUTTON, ANDROID_DEVICE)
        await executeScript(android.session, 'mobile: clickGesture', [{ x: 5, y: 6 }])
        await executeScript(android.session, 'mobile: doubleClickGesture', [{ x: 7, y: 8 }])
        expect(getTapCalls(android.fetchMock)).toEqual([{ method: 'tap', x: 5, y: 6 }, { method: 'doubletap', x: 7, y: 8 }])

        await expect(executeScript(android.session, 'mobile: tap', [{ x: 1, y: 2 }])).rejects.toThrow('with the script "mobile: tap" is not supported')
    })
})
