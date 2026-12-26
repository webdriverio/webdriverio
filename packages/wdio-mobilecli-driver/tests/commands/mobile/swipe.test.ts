import path from 'node:path'
import { describe, it, expect, vi, afterEach } from 'vitest'
import logger from '@wdio/logger'

import { swipe } from '../../../src/commands/mobile/swipe.js'
import { STILL_SCREEN_WINDOW } from '../../../src/screen.js'
import type { TreeNode } from '../../../src/tree.js'
import type { Session } from '../../../src/types.js'
import { ANDROID_DEVICE, IOS_DEVICE, getRequests, mockServer } from '../../__fixtures__/server.js'
import { createSession, findElementId, getMethods } from '../../__fixtures__/session.js'

vi.mock('@wdio/logger', () => import(path.join(process.cwd(), '__mocks__', '@wdio/logger')))

afterEach(() => {
    vi.useRealTimers()
    vi.unstubAllGlobals()
    vi.mocked(logger('').warn).mockClear()
})

/**
 * the carousel of the swipe screen of the demo app on an iPhone
 */
const IOS_CAROUSEL: TreeNode[] = [{
    ref: '@e1',
    type: 'Other',
    name: 'Carousel',
    identifier: 'Carousel',
    rect: { x: 0, y: 367, width: 402, height: 306 }
}]

const ANDROID_SCROLL_VIEWS: TreeNode[] = [{
    ref: '@e1',
    type: 'android.widget.FrameLayout',
    rect: { x: 0, y: 0, width: 1080, height: 2424 },
    children: [{
        ref: '@e2',
        type: 'android.widget.ScrollView',
        rect: { x: 0, y: 400, width: 1080, height: 1600 }
    }, {
        ref: '@e3',
        type: 'android.widget.ScrollView',
        rect: { x: 0, y: 2000, width: 1080, height: 300 }
    }]
}]

const mockSwipes = (tree: TreeNode[], screenSize = IOS_DEVICE.screenSize) => mockServer({
    'device.dump.ui': () => ({ elements: tree }),
    'device.info': () => ({ device: { ...IOS_DEVICE, screenSize } }),
    'device.io.swipe': () => ({ status: 'ok' })
})

const getSwipes = (fetchMock: ReturnType<typeof mockServer>) => getRequests(fetchMock)
    .filter(({ method }) => method === 'device.io.swipe')
    .map(({ params: { deviceId: _deviceId, ...params } }) => params)

/**
 * an element of WebdriverIO
 */
const element = (elementId?: string) => ({ elementId, waitForExist: vi.fn() })

/**
 * a swipe on iOS, which waits until the screen holds still
 */
async function swipeOnIOS (session: Session, options?: Parameters<typeof swipe>[1]) {
    vi.useFakeTimers()
    const swiping = swipe(session, options)
    await vi.advanceTimersByTimeAsync(STILL_SCREEN_WINDOW + 100)
    await swiping
}

describe('swipe', () => {
    it('swipes through the middle of the scrollable element with one device.io.swipe, as WebdriverIO calculates it', async () => {
        const session = createSession()
        const fetchMock = mockSwipes(IOS_CAROUSEL)
        const carousel = await findElementId(session, 'accessibility id', 'Carousel')
        fetchMock.mockClear()

        await swipeOnIOS(session, { direction: 'left', percent: 0.8, scrollableElement: element(carousel) })

        expect(getSwipes(fetchMock)).toEqual([{ x1: 362, y1: 520, x2: 40, y2: 520 }])
        expect(getRequests(fetchMock).find(({ method }) => method === 'device.io.swipe')?.params.deviceId).toBe(IOS_DEVICE.id)
    })

    it('leaves the duration to mobilecli, and sends it in whole ms when it is given', async () => {
        const session = createSession(ANDROID_DEVICE)
        const fetchMock = mockSwipes(ANDROID_SCROLL_VIEWS)

        await swipe(session, { from: { x: 10, y: 20 }, to: { x: 30, y: 40 } })
        await swipe(session, { from: { x: 10, y: 20 }, to: { x: 30, y: 40 }, duration: 1500.4 })

        expect(getSwipes(fetchMock)).toEqual([
            { x1: 10, y1: 20, x2: 30, y2: 40 },
            { x1: 10, y1: 20, x2: 30, y2: 40, duration: 1500 }
        ])
    })

    it('waits on iOS until the screen holds still, as device.io.swipe returns while the content scrolls on', async () => {
        const session = createSession()
        const fetchMock = mockSwipes(IOS_CAROUSEL)
        const carousel = await findElementId(session, 'accessibility id', 'Carousel')
        fetchMock.mockClear()

        await swipeOnIOS(session, { scrollableElement: element(carousel) })

        expect(getMethods(fetchMock)).toEqual(['dump.ui', 'io.swipe', ...Array(STILL_SCREEN_WINDOW / 50 + 1).fill('dump.ui')])
    })

    it('looks once on Android after the swipe, as that look waits until the UI is quiet', async () => {
        const session = createSession(ANDROID_DEVICE)
        const fetchMock = mockSwipes(ANDROID_SCROLL_VIEWS)

        await swipe(session, { from: { x: 10.4, y: 20.6 }, to: { x: 30, y: 40 } })

        expect(getMethods(fetchMock)).toEqual(['io.swipe', 'dump.ui'])
        expect(getSwipes(fetchMock)).toEqual([{ x1: 10, y1: 21, x2: 30, y2: 40 }])
    })

    it('waits for a scrollable element that WebdriverIO did not find yet', async () => {
        const session = createSession()
        const fetchMock = mockSwipes(IOS_CAROUSEL)
        const carousel = await findElementId(session, 'accessibility id', 'Carousel')
        const notFoundYet = element()
        notFoundYet.waitForExist.mockImplementation(async () => {
            notFoundYet.elementId = carousel
        })

        await swipeOnIOS(session, { direction: 'right', percent: 0.8, scrollableElement: Promise.resolve(notFoundYet) })

        expect(notFoundYet.waitForExist).toHaveBeenCalledOnce()
        expect(getSwipes(fetchMock)).toEqual([{ x1: 40, y1: 520, x2: 362, y2: 520 }])
    })

    it('swipes up over the whole screen on iOS without a scrollable element, as the app is what WebdriverIO takes', async () => {
        const session = createSession()
        const fetchMock = mockSwipes(IOS_CAROUSEL)

        await swipeOnIOS(session)

        expect(getMethods(fetchMock)[0]).toBe('info')
        expect(getSwipes(fetchMock)).toEqual([{ x1: 201, y1: 852, x2: 201, y2: 22 }])
    })

    it('swipes in the first ScrollView on Android without a scrollable element, as WebdriverIO does', async () => {
        const session = createSession(ANDROID_DEVICE)
        const fetchMock = mockSwipes(ANDROID_SCROLL_VIEWS)

        await swipe(session, { direction: 'down', percent: 0.5 })

        expect(getSwipes(fetchMock)).toEqual([{ x1: 540, y1: 800, x2: 540, y2: 1600 }])
    })

    it('fails on Android without a scrollable element if there is no ScrollView', async () => {
        const session = createSession(ANDROID_DEVICE)
        const fetchMock = mockSwipes([{ ...ANDROID_SCROLL_VIEWS[0], children: [] }])

        await expect(swipe(session)).rejects.toThrow('Default scrollable element \'//android.widget.ScrollView\' was not found')
        expect(getSwipes(fetchMock)).toEqual([])
    })

    it('uses the scrollable element when only from or to is given, with the warning of WebdriverIO', async () => {
        const session = createSession()
        const fetchMock = mockSwipes(IOS_CAROUSEL)
        const carousel = await findElementId(session, 'accessibility id', 'Carousel')

        await swipeOnIOS(session, { direction: 'left', percent: 0.8, scrollableElement: element(carousel), from: { x: 1, y: 2 } })

        expect(logger('').warn).toHaveBeenCalledWith('`scrollableElement` is provided, so `from` and `to` will be ignored.')
        expect(getSwipes(fetchMock)).toEqual([{ x1: 362, y1: 520, x2: 40, y2: 520 }])
    })

    it('swipes from and to when both are given, also with a scrollable element, as WebdriverIO does despite its warning', async () => {
        const session = createSession()
        const fetchMock = mockSwipes(IOS_CAROUSEL)
        const carousel = await findElementId(session, 'accessibility id', 'Carousel')
        fetchMock.mockClear()

        await swipeOnIOS(session, { scrollableElement: element(carousel), from: { x: 300.4, y: 500 }, to: { x: 50, y: 500.6 } })

        expect(logger('').warn).toHaveBeenCalledWith('`scrollableElement` is provided, so `from` and `to` will be ignored.')
        expect(getSwipes(fetchMock)).toEqual([{ x1: 300, y1: 500, x2: 50, y2: 501 }])
        expect(getMethods(fetchMock)[0]).toBe('io.swipe')
    })

    it('swipes over 95% with a percentage that is not between 0 and 1', async () => {
        const session = createSession(ANDROID_DEVICE)
        const fetchMock = mockSwipes(ANDROID_SCROLL_VIEWS)

        await swipe(session, { direction: 'up', percent: 2 })
        await swipe(session, { direction: 'up', percent: NaN })

        expect(logger('').warn).toHaveBeenCalledWith('The percentage to swipe should be a number between 0 and 1.')
        expect(logger('').warn).toHaveBeenCalledWith('The percentage to swipe should be a number.')
        expect(getSwipes(fetchMock)).toEqual([
            { x1: 540, y1: 1960, x2: 540, y2: 440 },
            { x1: 540, y1: 1960, x2: 540, y2: 440 }
        ])
    })

    it('fails for a direction that does not exist', async () => {
        const session = createSession(ANDROID_DEVICE)
        mockSwipes(ANDROID_SCROLL_VIEWS)

        await expect(swipe(session, { direction: 'sideways' as 'up' })).rejects.toThrow('Unknown direction: sideways')
    })
})
