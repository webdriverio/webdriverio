import path from 'node:path'
import { describe, it, expect, beforeAll, vi, beforeEach } from 'vitest'

import { remote } from '../../../src/index.js'

vi.mock('@wdio/logger', () => import(path.join(process.cwd(), '__mocks__', '@wdio/logger')))
vi.mock('fetch')

describe('scroll', () => {
    let browser: WebdriverIO.Browser

    beforeEach(() => {
        vi.mocked(fetch).mockClear()
    })

    describe('desktop', () => {
        beforeAll(async () => {
            browser = await remote({
                baseUrl: 'http://foobar.com',
                capabilities: {
                    browserName: 'foobar'
                }
            })
        })

        it('should be able to scroll', async () => {
            await browser.scroll(10, 100)

            const calls = vi.mocked(fetch).mock.calls
            expect(calls).toHaveLength(2)

            const [
                [performActionUrl, performActionParam],
                [releaseActionUrl, releaseActionParam]
            ] = calls as any
            expect(performActionUrl.pathname).toBe('/session/foobar-123/actions')
            expect(releaseActionUrl.pathname).toBe('/session/foobar-123/actions')
            expect(performActionParam.method).toBe('POST')
            expect(releaseActionParam.method).toBe('DELETE')
            expect(JSON.parse(performActionParam.body)).toMatchSnapshot()
        })

        it('should do nothing if no parameters or values are 0', async () => {
            await browser.scroll()
            await browser.scroll(0, 0)
            expect(vi.mocked(fetch).mock.calls).toHaveLength(0)
        })
    })

    describe('mobile', () => {
        beforeAll(async () => {
            browser = await remote({
                baseUrl: 'http://foobar.com',
                capabilities: {
                    browserName: 'foobar',
                    mobileMode: true
                } as any
            })
            // @ts-expect-error mock feature
            global.window = { scrollBy: vi.fn() }
        })

        it('should be able to scroll', async () => {
            await browser.scroll(10, 100)

            const calls = vi.mocked(fetch).mock.calls
            expect(calls).toHaveLength(1)

            const [
                [executeCallUrl, executeCallOptions]
            ] = calls as any
            expect(executeCallUrl.pathname).toEqual('/session/foobar-123/execute/sync')
            expect(JSON.parse(executeCallOptions.body).script).toEqual(
                expect.stringContaining('return ((x2, y2) => window.scrollBy(x2, y2)).apply(null, arguments)'))
            expect(JSON.parse(executeCallOptions.body).args).toHaveLength(2)
            expect(JSON.parse(executeCallOptions.body).args[0]).toEqual(10)
            expect(JSON.parse(executeCallOptions.body).args[1]).toEqual(100)
        })

        it('should do nothing if no parameters or values are 0', async () => {
            await browser.scroll()
            await browser.scroll(0, 0)
            expect(vi.mocked(fetch).mock.calls).toHaveLength(0)
        })
    })

    describe('mobile native', () => {
        beforeAll(async () => {
            browser = await remote({
                baseUrl: 'http://foobar.com',
                capabilities: {
                    browserName: 'foobar',
                    platformName: 'Android',
                    app: 'app',
                    mobileMode: true,
                    nativeAppMode: true
                } as any
            })
            vi.spyOn(browser, 'getWindowRect').mockResolvedValue({ x: 0, y: 0, width: 1000, height: 2000 })
        })

        it('should use W3C touch pointer actions instead of window.scrollBy', async () => {
            await browser.scroll(10, 100)

            const calls = vi.mocked(fetch).mock.calls
            expect(calls).toHaveLength(2)

            const [
                [performActionUrl, performActionParam],
                [releaseActionUrl, releaseActionParam]
            ] = calls as any
            expect(performActionUrl.pathname).toBe('/session/foobar-123/actions')
            expect(releaseActionUrl.pathname).toBe('/session/foobar-123/actions')
            expect(performActionParam.method).toBe('POST')
            expect(releaseActionParam.method).toBe('DELETE')

            const payload = JSON.parse(performActionParam.body)
            expect(payload.actions).toHaveLength(1)
            expect(payload.actions[0].type).toBe('pointer')
            expect(payload.actions[0].parameters).toEqual({ pointerType: 'touch' })

            const moves = payload.actions[0].actions.filter((a: any) => a.type === 'pointerMove')
            expect(moves).toHaveLength(2)
            // Scroll (+10, +100) drags finger opposite direction (-10, -100) around screen center (500, 1000)
            expect(moves[0]).toMatchObject({ x: 505, y: 1050 })
            expect(moves[1]).toMatchObject({ x: 495, y: 950 })
        })

        it('should clamp touch scroll coordinates inside the safe-area viewport inset', async () => {
            await browser.scroll(5000, 5000)

            const [[, performActionParam]] = vi.mocked(fetch).mock.calls as any
            const payload = JSON.parse(performActionParam.body)
            const moves = payload.actions[0].actions.filter((a: any) => a.type === 'pointerMove')
            // 95% safe area (matching swipe.ts): 2.5% inset per edge -> [25, 975] x [50, 1950]
            expect(moves[0]).toMatchObject({ x: 975, y: 1950 })
            expect(moves[1]).toMatchObject({ x: 25, y: 50 })

            vi.mocked(fetch).mockClear()
            await browser.scroll(0, -5000)

            const [[, reverseActionParam]] = vi.mocked(fetch).mock.calls as any
            const reversePayload = JSON.parse(reverseActionParam.body)
            const reverseMoves = reversePayload.actions[0].actions.filter((a: any) => a.type === 'pointerMove')
            expect(reverseMoves[0]).toMatchObject({ x: 500, y: 50 })
            expect(reverseMoves[1]).toMatchObject({ x: 500, y: 1950 })
        })

        it('should do nothing if no parameters or values are 0', async () => {
            await browser.scroll()
            await browser.scroll(0, 0)
            expect(vi.mocked(fetch).mock.calls).toHaveLength(0)
        })
    })
})
