import path from 'node:path'
import { describe, it, expect, vi } from 'vitest'

import { scrollIntoView } from '../../../src/commands/mobile/scrollIntoView.js'
import { isElementDisplayed } from '../../../src/commands/element/isElementDisplayed.js'
import { ANDROID_DEVICE, IOS_DEVICE, mockServer } from '../../__fixtures__/server.js'
import { createSession, findElementId } from '../../__fixtures__/session.js'

vi.mock('@wdio/logger', () => import(path.join(process.cwd(), '__mocks__', '@wdio/logger')))

/**
 * an element of WebdriverIO that is displayed after `swipes` swipes, and its browser
 */
function createElement (swipes: number) {
    const browser = { swipe: vi.fn().mockResolvedValue(undefined) }
    const element = {
        parent: browser,
        isDisplayed: vi.fn(async () => browser.swipe.mock.calls.length >= swipes)
    }
    return { browser, element }
}

const SCROLL_LIMIT = 'Element not found within scroll limit of'

describe('scrollIntoView', () => {
    it('does not swipe an element that is displayed', async () => {
        const { browser, element } = createElement(0)

        await scrollIntoView(createSession(ANDROID_DEVICE), element)

        expect(browser.swipe).not.toHaveBeenCalled()
        expect(element.isDisplayed).toHaveBeenCalledTimes(1)
    })

    it('swipes up until the element is displayed, and returns without a pause', async () => {
        const { browser, element } = createElement(3)
        const setTimeout = vi.spyOn(globalThis, 'setTimeout')

        await scrollIntoView(createSession(ANDROID_DEVICE), element)

        expect(browser.swipe.mock.calls).toEqual([[{ direction: 'up' }], [{ direction: 'up' }], [{ direction: 'up' }]])
        expect(element.isDisplayed).toHaveBeenCalledTimes(4)
        expect(setTimeout).not.toHaveBeenCalled()
        setTimeout.mockRestore()
    })

    it('passes direction, duration, percent and scrollableElement to swipe(), as WebdriverIO does', async () => {
        const { browser, element } = createElement(1)
        const scrollableElement = { elementId: 'list' }

        await scrollIntoView(createSession(ANDROID_DEVICE), element, { direction: 'left', duration: 500, percent: 0.5, scrollableElement, maxScrolls: 3 } as never)

        expect(browser.swipe).toHaveBeenCalledWith({ direction: 'left', duration: 500, percent: 0.5, scrollableElement })
    })

    it('fails after 10 swipes with the error of WebdriverIO, without a look after the last swipe', async () => {
        const { browser, element } = createElement(11)

        await expect(scrollIntoView(createSession(ANDROID_DEVICE), element)).rejects.toThrow(`${SCROLL_LIMIT} 10 scrolls by scrolling "up". Are you sure`)
        expect(browser.swipe).toHaveBeenCalledTimes(10)
        expect(element.isDisplayed).toHaveBeenCalledTimes(10)
    })

    it('swipes at most maxScrolls times', async () => {
        const { browser, element } = createElement(5)

        await expect(scrollIntoView(createSession(ANDROID_DEVICE), element, { maxScrolls: 2, direction: 'down' })).rejects.toThrow(`${SCROLL_LIMIT} 2 scrolls by scrolling "down"`)
        expect(browser.swipe).toHaveBeenCalledTimes(2)
    })

    it('takes the defaults for true, false and the options of the web, as WebdriverIO does', async () => {
        for (const options of [true, false, { block: 'center' }]) {
            const { browser, element } = createElement(1)
            await scrollIntoView(createSession(ANDROID_DEVICE), element, options as never)
            expect(browser.swipe).toHaveBeenCalledWith({ direction: 'up' })
        }
    })

    it('treats an error of isDisplayed() as not displayed, but throws a strict-mode error', async () => {
        const { browser, element } = createElement(1)
        element.isDisplayed.mockRejectedValueOnce(new Error('no such element'))
        await scrollIntoView(createSession(ANDROID_DEVICE), element)
        expect(browser.swipe).toHaveBeenCalledTimes(1)

        const strict = Object.assign(new Error('2 elements'), { name: 'StrictSelectorError' })
        const other = createElement(1)
        other.element.isDisplayed.mockRejectedValueOnce(strict)
        await expect(scrollIntoView(createSession(ANDROID_DEVICE), other.element)).rejects.toBe(strict)
        expect(other.browser.swipe).not.toHaveBeenCalled()
    })

    describe('on iOS, where the UI tree has the elements that are scrolled away', () => {
        const SCREEN = { width: 402, height: 874, scale: 3 }

        /**
         * a field at a place on a screen of iOS, which every swipe moves the
         * way the finger goes (800 points, or the distances of `moves`), and
         * an element of WebdriverIO for it
         */
        async function setup (place: { x?: number, y?: number } | undefined, device = IOS_DEVICE, moves: number[] = []) {
            const session = createSession(device)
            const rect = { x: 16, y: 300, width: 370, height: 44, ...place }
            const swipes: string[] = []
            mockServer({
                'device.dump.ui': () => ({ elements: place ? [{ type: 'TextField', label: 'field', rect: { ...rect } }] : [] }),
                'device.info': () => ({ device: { ...device, screenSize: SCREEN } })
            })
            const elementId = place ? await findElementId(session, 'accessibility id', 'field') : undefined
            const browser = {
                swipe: vi.fn(async ({ direction }: { direction: string }) => {
                    swipes.push(direction)
                    const distance = moves.shift() ?? 800
                    const step = { up: [0, -distance], down: [0, distance], left: [-distance, 0], right: [distance, 0] }[direction]!
                    rect.x += step[0]
                    rect.y += step[1]
                })
            }
            const element = {
                elementId,
                parent: browser,
                isDisplayed: () => elementId ? isElementDisplayed(session, elementId) : Promise.resolve(false)
            }
            return { session, element, swipes, rect }
        }

        it('swipes up to an element below the screen, also when the option says down', async () => {
            const { session, element, swipes } = await setup({ y: 2000 })
            await scrollIntoView(session, element, { direction: 'down' })
            expect(swipes).toEqual(['up', 'up'])
        })

        it('swipes up to an element below the screen when the look of isDisplayed() is older than screenFreshTime', async () => {
            // isDisplayed() also reads the size of the screen, which can take longer than screenFreshTime
            const { session, element, swipes } = await setup({ y: 2000 })
            session.settings.screenFreshTime = 0
            await scrollIntoView(session, element, { direction: 'down' })
            expect(swipes).toEqual(['up', 'up'])
        })

        it('swipes down to an element above the screen', async () => {
            const { session, element, swipes } = await setup({ y: -1000 })
            await scrollIntoView(session, element)
            expect(swipes).toEqual(['down', 'down'])
        })

        it('swipes left to an element right of the screen, and right to one left of it', async () => {
            const right = await setup({ x: 900 })
            await scrollIntoView(right.session, right.element)
            expect(right.swipes).toEqual(['left'])

            const left = await setup({ x: -500 })
            await scrollIntoView(left.session, left.element)
            expect(left.swipes).toEqual(['right'])
        })

        it('swipes back when a swipe went past the element', async () => {
            // above the screen, the first swipe down moves it 1500 points: below the screen
            const { session, element, swipes, rect } = await setup({ y: -500 }, IOS_DEVICE, [1500])
            await scrollIntoView(session, element)
            expect(swipes).toEqual(['down', 'up'])
            expect(rect.y).toBe(200)
        })

        it('swipes in the direction of the option for an element that is not in the UI tree', async () => {
            const { session, element, swipes } = await setup(undefined)
            await expect(scrollIntoView(session, element, { direction: 'left', maxScrolls: 2 })).rejects.toThrow('scroll limit of 2')
            expect(swipes).toEqual(['left', 'left'])
        })

        it('always swipes in the direction of the option on Android', async () => {
            // on Android a scrolled-away element is not in the tree: here it is, but not displayed yet
            const { session, element, swipes } = await setup({ y: 300 }, ANDROID_DEVICE)
            element.isDisplayed = vi.fn(async () => {
                await isElementDisplayed(session, element.elementId!)
                return swipes.length >= 2
            })
            await scrollIntoView(session, element, { direction: 'right' })
            expect(swipes).toEqual(['right', 'right'])
        })
    })
})
