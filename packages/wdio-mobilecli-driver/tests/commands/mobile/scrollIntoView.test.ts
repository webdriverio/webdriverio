import path from 'node:path'
import { describe, it, expect, vi } from 'vitest'

import { scrollIntoView } from '../../../src/commands/mobile/scrollIntoView.js'
import { isElementDisplayed } from '../../../src/commands/element/isElementDisplayed.js'
import { findElement } from '../../../src/commands/browser/findElement.js'
import { ANDROID_DEVICE, IOS_DEVICE, ServerError, getRequests, mockServer } from '../../__fixtures__/server.js'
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

    it('starts no swipe later than 5 s before the test timeout, and fails with an error that says so', async () => {
        const { browser, element } = createElement(Infinity)
        const session = createSession(ANDROID_DEVICE)
        session.testTimeout = 20000
        // every swipe takes 1 s
        const start = Date.now()
        const now = vi.spyOn(Date, 'now').mockImplementation(() => start + browser.swipe.mock.calls.length * 1000)

        await expect(scrollIntoView(session, element, { maxScrolls: 30 })).rejects.toThrow(
            'Element not found before the test timeout of 20000ms: stopped after 15 of 30 scrolls by scrolling "up", 5000ms before the timeout')
        expect(browser.swipe).toHaveBeenCalledTimes(15)
        now.mockRestore()
    })

    it('swipes at most maxScrolls times', async () => {
        const { browser, element } = createElement(5)

        await expect(scrollIntoView(createSession(ANDROID_DEVICE), element, { maxScrolls: 2, direction: 'down' })).rejects.toThrow(`${SCROLL_LIMIT} 2 scrolls by scrolling "down"`)
        expect(browser.swipe).toHaveBeenCalledTimes(2)
    })

    it('takes the defaults for true, false, the options of the web and an undefined direction, as WebdriverIO does', async () => {
        for (const options of [true, false, { block: 'center' }, { direction: undefined }]) {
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

    describe('where mobilecli scrolls until the element is displayed in one call', () => {
        const LIST = { type: 'android.widget.ScrollView', label: 'list', rect: { x: 0, y: 373, width: 1080, height: 1988 } }

        /**
         * An element that is not on the screen, which WebdriverIO has no id
         * for: its first look searches for it. `answer` is what
         * `device.io.scrollUntil` says, or how it fails.
         */
        function setup (answer: () => unknown = () => ({ found: true, scrolls: 2, endReached: false, matches: 1 }), device = ANDROID_DEVICE) {
            const session = createSession(device)
            const fetchMock = mockServer({
                'device.dump.ui': () => ({ elements: [LIST] }),
                'device.io.scrollUntil': answer,
                'device.io.swipe': () => undefined
            })
            const browser = { swipe: vi.fn().mockResolvedValue(undefined) }
            const element = {
                parent: browser,
                isDisplayed: vi.fn(async () => {
                    await findElement(session, 'accessibility id', 'logo')
                    return false
                })
            }
            const scrollUntilCalls = () => getRequests(fetchMock).filter(({ method }) => method === 'device.io.scrollUntil').map(({ params }) => params)
            return { session, browser, element, scrollUntilCalls }
        }

        it('swipes to the element that its first look searched for, in one call', async () => {
            const { session, browser, element, scrollUntilCalls } = setup()

            await scrollIntoView(session, element)

            expect(scrollUntilCalls()).toEqual([{
                deviceId: ANDROID_DEVICE.id, strategy: 'accessibility id', value: 'logo', index: 0,
                direction: 'up', maxScrolls: 10, percent: 0.95, timeout: 110_000
            }])
            expect(element.isDisplayed).toHaveBeenCalledTimes(1)
            expect(browser.swipe).not.toHaveBeenCalled()
        })

        it('makes the same one call on iOS, which swipes toward the element on the device', async () => {
            const { session, browser, element, scrollUntilCalls } = setup(undefined, IOS_DEVICE)

            await scrollIntoView(session, element, { direction: 'down', maxScrolls: 5 })

            expect(scrollUntilCalls()).toEqual([{
                deviceId: IOS_DEVICE.id, strategy: 'accessibility id', value: 'logo', index: 0,
                direction: 'down', maxScrolls: 5, percent: 0.95, timeout: 55_000
            }])
            expect(element.isDisplayed).toHaveBeenCalledTimes(1)
            expect(browser.swipe).not.toHaveBeenCalled()
        })

        it('swipes one call at a time with an iOS agent without it', async () => {
            const { session, browser, element } = setup(() => {
                throw new ServerError(undefined, -32000, `failed to scroll on device ${IOS_DEVICE.id}: scroll until is not supported by the agent on this device, run \`mobilecli agent install --force\``)
            }, IOS_DEVICE)
            element.isDisplayed.mockImplementation(async () => {
                await findElement(session, 'accessibility id', 'logo')
                return browser.swipe.mock.calls.length >= 1
            })

            await scrollIntoView(session, element)

            expect(browser.swipe).toHaveBeenCalledTimes(1)
        })

        it('swipes to a found element by how it was found', async () => {
            const { session, element, scrollUntilCalls } = setup()
            const elementId = session.elements.register({ using: 'id', value: 'title', index: 2 })

            await scrollIntoView(session, { ...element, elementId })

            expect(scrollUntilCalls()[0]).toMatchObject({ strategy: 'id', value: 'title', index: 2 })
        })

        it('passes direction, duration, percent, maxScrolls and the place of the scrollable element', async () => {
            const { session, element, scrollUntilCalls } = setup()
            const scrollableElement = { elementId: await findElementId(session, 'accessibility id', 'list') }

            await scrollIntoView(session, element, { direction: 'down', duration: 1500.4, percent: 0.8, maxScrolls: 3, scrollableElement } as never)

            expect(scrollUntilCalls()[0]).toMatchObject({
                direction: 'down', duration: 1500, percent: 0.8, maxScrolls: 3, area: LIST.rect, timeout: 3 * 11_500
            })
        })

        it('scrolls up for a direction that is undefined, as WebdriverIO does', async () => {
            const { session, element, scrollUntilCalls } = setup()

            await scrollIntoView(session, element, { direction: undefined })

            expect(scrollUntilCalls()[0]).toMatchObject({ direction: 'up' })
        })

        it('asks for 5 minutes at most, the limit of mobilecli', async () => {
            const { session, element, scrollUntilCalls } = setup()

            await scrollIntoView(session, element, { maxScrolls: 100 })

            expect(scrollUntilCalls()[0]).toMatchObject({ maxScrolls: 100, timeout: 300_000 })
        })

        it('gives a call the time that is left before the test timeout', async () => {
            let now = 1_000_000
            const clock = vi.spyOn(Date, 'now').mockImplementation(() => now)
            const { session, element, scrollUntilCalls } = setup(() => {
                now += 15_000
                return { found: false, scrolls: 4, timedOut: true, matches: 0 }
            })
            session.testTimeout = 20000

            await expect(scrollIntoView(session, element, { maxScrolls: 30 })).rejects.toThrow(
                'Element not found before the test timeout of 20000ms: stopped after 4 of 30 scrolls by scrolling "up"')
            expect(scrollUntilCalls().map(({ timeout }) => timeout)).toEqual([15000])
            clock.mockRestore()
        })

        it('sends the swipes above the 100 of one call in the next call', async () => {
            const { session, browser, element, scrollUntilCalls } = setup(() => ({ found: false, scrolls: 100, endReached: true, matches: 0 }))

            await expect(scrollIntoView(session, element, { maxScrolls: 150 })).rejects.toThrow(`${SCROLL_LIMIT} 150 scrolls`)
            expect(scrollUntilCalls().map(({ maxScrolls }) => maxScrolls)).toEqual([100, 50])
            expect(browser.swipe).not.toHaveBeenCalled()
        })

        it('swipes as often as the loop of WebdriverIO for a maxScrolls with a fraction', async () => {
            const { session, element, scrollUntilCalls } = setup(() => ({ found: false, scrolls: 3, endReached: false, matches: 0 }))

            await expect(scrollIntoView(session, element, { maxScrolls: 2.5 })).rejects.toThrow(SCROLL_LIMIT)
            expect(scrollUntilCalls()[0]).toMatchObject({ maxScrolls: 3 })
        })

        it('fails with the error of WebdriverIO when the swipes did not bring the element', async () => {
            const { session, browser, element } = setup(() => ({ found: false, scrolls: 10, endReached: true, matches: 0 }))

            await expect(scrollIntoView(session, element)).rejects.toThrow(`${SCROLL_LIMIT} 10 scrolls by scrolling "up". Are you sure`)
            expect(browser.swipe).not.toHaveBeenCalled()
        })

        it('fails with the error of swipe() for a screen without a ScrollView', async () => {
            const { session, element } = setup(() => ({ found: false, scrolls: 0, endReached: false, matches: 0, noScrollArea: true }))

            await expect(scrollIntoView(session, element)).rejects.toThrow('Default scrollable element \'//android.widget.ScrollView\' was not found')
        })

        it('fails with the error of swipe() for a direction it does not know, before it swipes', async () => {
            const { session, element, scrollUntilCalls } = setup()

            await expect(scrollIntoView(session, element, { direction: 'sideways' as never })).rejects.toThrow('Unknown direction: sideways')
            expect(scrollUntilCalls()).toEqual([])
        })

        it('goes on with the swipes that are left when a call took its 5 minutes', async () => {
            const answers = [
                { found: false, scrolls: 4, endReached: false, matches: 0, timedOut: true },
                { found: true, scrolls: 1, endReached: false, matches: 1 }
            ]
            const { session, element, scrollUntilCalls } = setup(() => answers.shift())

            await scrollIntoView(session, element, { maxScrolls: 10, duration: 5000 })

            expect(scrollUntilCalls().map(({ maxScrolls }) => maxScrolls)).toEqual([10, 6])
        })

        it('says when one swipe took longer than a call may take', async () => {
            const { session, element } = setup(() => ({ found: false, scrolls: 0, endReached: false, matches: 0, timedOut: true }))

            await expect(scrollIntoView(session, element)).rejects.toThrow('a scroll by scrolling "up" took longer than 110000ms')
        })

        it('swipes to the element at the index of $$() that its first look searched for', async () => {
            const { session, element, scrollUntilCalls } = setup()

            await scrollIntoView(session, Object.assign(element, { index: 2 }))

            expect(scrollUntilCalls()[0]).toMatchObject({ strategy: 'accessibility id', value: 'logo', index: 2 })
        })

        it('uses the swipe loop when a hook of isDisplayed() also finds an element, before or after it', async () => {
            for (const order of ['before', 'after']) {
                const { session, browser, element, scrollUntilCalls } = setup()
                element.isDisplayed.mockImplementation(async () => {
                    if (order === 'before') {
                        await findElement(session, 'accessibility id', 'status')
                    }
                    await findElement(session, 'accessibility id', 'logo')
                    if (order === 'after') {
                        await findElement(session, 'accessibility id', 'status')
                    }
                    return browser.swipe.mock.calls.length > 0
                })

                await scrollIntoView(session, element)

                expect(scrollUntilCalls()).toEqual([])
                expect(browser.swipe).toHaveBeenCalledTimes(1)
            }
        })

        it('swipes one call at a time with a mobilecli without it, and does not ask again', async () => {
            const { session, browser, element, scrollUntilCalls } = setup(() => {
                throw new ServerError(undefined, -32601, 'Method not found')
            })
            element.isDisplayed.mockImplementation(async () => {
                await findElement(session, 'accessibility id', 'logo')
                return browser.swipe.mock.calls.length >= 2
            })

            // the call that was turned away forgot the screen: the loop looks again before its first swipe
            await scrollIntoView(session, element)
            expect(browser.swipe).toHaveBeenCalledTimes(2)
            expect(element.isDisplayed).toHaveBeenCalledTimes(4)

            // the next time it does not ask, and its first look is enough
            element.isDisplayed.mockClear()

            browser.swipe.mockClear()
            await scrollIntoView(session, element)
            expect(scrollUntilCalls()).toHaveLength(1)
            expect(browser.swipe).toHaveBeenCalledTimes(2)
            expect(element.isDisplayed).toHaveBeenCalledTimes(3)
        })

        it('swipes one call at a time on a device that can not do it', async () => {
            const { session, browser, element } = setup(() => {
                throw new ServerError(undefined, -32000, 'scroll until is not supported on remote-1 (android)')
            })
            element.isDisplayed.mockImplementation(async () => {
                await findElement(session, 'accessibility id', 'logo')
                return browser.swipe.mock.calls.length >= 1
            })

            await scrollIntoView(session, element)

            expect(browser.swipe).toHaveBeenCalledTimes(1)
        })

        it('throws any other error of mobilecli', async () => {
            const { session, element } = setup(() => {
                throw new ServerError(undefined, -32000, 'failed to scroll on device emulator-5554: agent timed out')
            })

            await expect(scrollIntoView(session, element)).rejects.toThrow('agent timed out')
        })

        it('does not look or swipe with maxScrolls 0, as WebdriverIO', async () => {
            const { session, element, scrollUntilCalls } = setup()

            await expect(scrollIntoView(session, element, { maxScrolls: 0 })).rejects.toThrow(`${SCROLL_LIMIT} 0 scrolls`)
            expect(element.isDisplayed).not.toHaveBeenCalled()
            expect(scrollUntilCalls()).toEqual([])
        })
    })

    describe('in the loop of the driver, on iOS where the UI tree has the elements that are scrolled away', () => {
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
                'device.info': () => ({ device: { ...device, screenSize: SCREEN } }),
                // a mobilecli or an agent without it: the driver swipes one call at a time
                'device.io.scrollUntil': () => {
                    throw new ServerError(undefined, -32000, `scroll until is not supported on ${device.id} (${device.platform})`)
                }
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
