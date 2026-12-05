import path from 'node:path'
import { AsyncLocalStorage } from 'node:async_hooks'
import { expect, describe, it, vi, afterEach, beforeEach, beforeAll, type MockInstance } from 'vitest'
import { remote } from '../../../src/index.js'
import { getContextManager, setParallelContextStore } from '../../../src/session/context.js'

const parallelStore = new AsyncLocalStorage<string>()

vi.mock('fetch')
vi.mock('@wdio/logger', () => import(path.join(process.cwd(), '__mocks__', '@wdio/logger')))

describe('getCookies', () => {
    let browser: WebdriverIO.Browser

    describe('classic', () => {
        beforeAll(async () => {
            browser = await remote({
                baseUrl: 'http://foobar.com',
                capabilities: {
                    browserName: 'foobar'
                }
            })
        })

        beforeEach(() => {
            vi.mocked(fetch).mockClear()
        })

        it('should return all cookies', async () => {
            const cookies = await browser.getCookies()
            expect(vi.mocked(fetch).mock.calls[0][1]!.method).toBe('GET')
            // @ts-expect-error mock implementation
            expect(vi.mocked(fetch).mock.calls[0][0]!.pathname)
                .toBe('/session/foobar-123/cookie')
            expect(cookies).toEqual([
                { name: 'cookie1', value: 'dummy-value-1' },
                { name: 'cookie2', value: 'dummy-value-2' },
                { name: 'cookie3', value: 'dummy-value-3' },
            ])
        })

        it('should reject a string filter', async () => {
            // @ts-expect-error removed string filter
            await expect(browser.getCookies('cookie1')).rejects.toThrow(
                'Passing a string or string array to `getCookies` was removed in WebdriverIO v10.'
            )
        })

        it('should reject a string array filter', async () => {
            // @ts-expect-error removed string array filter
            await expect(browser.getCookies(['cookie1', 'cookie3'])).rejects.toThrow(
                'Passing a string or string array to `getCookies` was removed in WebdriverIO v10.'
            )
        })

        it('should filter cookies by name', async () => {
            const cookies = await browser.getCookies({ name: 'cookie1' })

            expect(vi.mocked(fetch).mock.calls[0][1]!.method).toBe('GET')
            // @ts-expect-error mock implementation
            expect(vi.mocked(fetch).mock.calls[0][0]!.pathname)
                .toBe('/session/foobar-123/cookie')
            expect(cookies).toEqual([{ name: 'cookie1', value: 'dummy-value-1' }])
        })

        it('should require all attributes in an object filter to match', async () => {
            vi.mocked(fetch).setMockResponse([[
                { name: 'session', value: 'matching', domain: 'webdriver.io' },
                { name: 'session', value: 'wrong-domain', domain: 'example.com' },
                { name: 'another', value: 'wrong-name', domain: 'webdriver.io' },
            ]])

            const cookies = await browser.getCookies({
                name: 'session',
                domain: 'webdriver.io'
            })

            expect(cookies).toEqual([
                { name: 'session', value: 'matching', domain: 'webdriver.io' }
            ])
        })

        it('should decode base64 values in an object filter', async () => {
            vi.mocked(fetch).setMockResponse([[
                { name: 'session', value: 'matching', domain: 'webdriver.io' },
            ]])

            const cookies = await browser.getCookies({
                name: 'session',
                value: { type: 'base64', value: btoa('matching') },
                domain: 'webdriver.io'
            })

            expect(cookies).toEqual([
                { name: 'session', value: 'matching', domain: 'webdriver.io' }
            ])
        })

        it('should decode UTF-8 base64 filter values without a global Buffer', async () => {
            const utf8Base64 = Buffer.from('café🍪', 'utf-8').toString('base64')
            vi.spyOn(browser, 'getAllCookies').mockResolvedValueOnce([
                { name: 'session', value: 'café🍪', domain: 'webdriver.io' },
            ])

            const originalBuffer = globalThis.Buffer
            ;(globalThis as unknown as { Buffer?: typeof Buffer }).Buffer = undefined
            try {
                const cookies = await browser.getCookies({
                    name: 'session',
                    value: { type: 'base64', value: utf8Base64 },
                    domain: 'webdriver.io'
                })
                expect(cookies).toEqual([
                    { name: 'session', value: 'café🍪', domain: 'webdriver.io' }
                ])
            } finally {
                globalThis.Buffer = originalBuffer
            }
        })

        it('should preserve leading UTF-8 BOM when decoding base64 filter values', async () => {
            const bomBase64 = Buffer.from('\uFEFFmatching', 'utf-8').toString('base64')
            vi.spyOn(browser, 'getAllCookies').mockResolvedValueOnce([
                { name: 'session', value: '\uFEFFmatching', domain: 'webdriver.io' },
            ])

            const cookies = await browser.getCookies({
                name: 'session',
                value: { type: 'base64', value: bomBase64 },
                domain: 'webdriver.io'
            })
            expect(cookies).toEqual([
                { name: 'session', value: '\uFEFFmatching', domain: 'webdriver.io' }
            ])
        })

        // WebDriver Classic returns "Strict", the BiDi filter type is lowercase
        it('should match a sameSite filter in any spelling', async () => {
            vi.spyOn(browser, 'getAllCookies').mockResolvedValueOnce([{ name: 'a', value: '1', sameSite: 'Strict' }])
            expect(await browser.getCookies({ sameSite: 'strict' })).toEqual([{ name: 'a', value: '1', sameSite: 'Strict' }])
        })

        it('should not match a null sameSite filter', async () => {
            vi.spyOn(browser, 'getAllCookies').mockResolvedValueOnce([{ name: 'a', value: '1', sameSite: 'Strict' }])
            expect(await browser.getCookies({ sameSite: null as never })).toEqual([])
        })

        it('should throw error if invalid arguments are passed', async () => {
            // @ts-expect-error test invalid input
            await expect(browser.getCookies([2])).rejects.toThrow(
                'Passing a string or string array to `getCookies` was removed in WebdriverIO v10.'
            )
        })

        it('should not throw for an invalid cookie value filter', async () => {
            // @ts-expect-error test invalid input
            const cookies = await browser.getCookies({ value: null })
            expect(cookies).toEqual([])
        })

        afterEach(() => {
            vi.mocked(fetch).mockClear()
        })
    })

    describe('bidi', () => {
        let storageGetCookies: MockInstance

        beforeAll(async () => {
            browser = await remote({
                baseUrl: 'http://foobar.com',
                capabilities: {
                    browserName: 'bidi'
                }
            })

            storageGetCookies =  vi.spyOn(browser, 'storageGetCookies')
            storageGetCookies.mockImplementation((() => ({
                cookies: [{
                    name: 'cookie',
                    value: {
                        type: 'base64',
                        value: btoa('hello world')
                    }
                }]
            }) as any))
            vi.spyOn(browser, 'getUrl').mockResolvedValue('https://webdriver.io')
            setParallelContextStore(parallelStore)
        })

        beforeEach(() => {
            vi.mocked(fetch).mockClear()
            storageGetCookies.mockClear()
        })

        const page = (url: string, userContext = 'uc-1') => vi.spyOn(browser, 'browsingContextGetTree').mockResolvedValue({
            contexts: [{ context: 'ctx-1', url, userContext, children: [] }]
        } as any)
        const cookie = (name: string, extra: Record<string, unknown>) => ({ name, value: { type: 'string', value: name }, path: '/', ...extra })
        const hostCookies = {
            cookies: [
                cookie('page', { domain: 'app.example.com' }),
                cookie('parent', { domain: '.example.com' }),
                cookie('other', { domain: 'other.example' })
            ]
        }

        it('should read the context partition on about:blank without classic fallback', async () => {
            page('about:blank')
            const getAllCookies = vi.spyOn(browser, 'getAllCookies')
            getAllCookies.mockClear()
            const cookies = await parallelStore.run('ctx-1', () => browser.getCookies())
            expect(getAllCookies).not.toBeCalled()
            // a page with no host has no cookies
            expect(cookies).toEqual([])
        })

        it('should decode UTF-8 base64 BiDi cookie values without a global Buffer', async () => {
            const utf8Base64 = Buffer.from('héllo 🌍', 'utf-8').toString('base64')
            const getAllCookies = vi.spyOn(browser, 'getAllCookies')
            getAllCookies.mockClear()
            storageGetCookies.mockResolvedValueOnce({
                cookies: [{
                    name: 'cookie',
                    value: { type: 'base64', value: utf8Base64 }
                }]
            })
            const originalBuffer = globalThis.Buffer
            ;(globalThis as unknown as { Buffer?: typeof Buffer }).Buffer = undefined
            try {
                const cookies = await browser.getCookies()
                expect(getAllCookies).not.toBeCalled()
                expect(cookies).toEqual([{ name: 'cookie', value: 'héllo 🌍' }])
            } finally {
                globalThis.Buffer = originalBuffer
            }
        })

        it('should preserve leading UTF-8 BOM when decoding base64 BiDi cookie values', async () => {
            const bomBase64 = Buffer.from('\uFEFFmatching', 'utf-8').toString('base64')
            storageGetCookies.mockResolvedValueOnce({
                cookies: [{
                    name: 'cookie',
                    value: { type: 'base64', value: bomBase64 }
                }]
            })

            const cookies = await browser.getCookies()
            expect(cookies).toEqual([{ name: 'cookie', value: '\uFEFFmatching' }])
        })

        it('should read the jar of the test window and keep the cookies of the page host inside a parallel scope', async () => {
            const getTree = page('https://app.example.com/page')
            storageGetCookies.mockResolvedValueOnce(hostCookies)
            const cookies = await parallelStore.run('ctx-1', () => browser.getCookies())
            expect(getTree).toBeCalledWith({ root: 'ctx-1', maxDepth: 0 })
            expect(storageGetCookies).toBeCalledWith({ partition: { type: 'storageKey', userContext: 'uc-1' } })
            expect(cookies.map((c) => c.name)).toEqual(['page', 'parent'])
        })

        // Firefox limits the "context" partition to the origin of the page
        it('should read the jar of the window through its user context, or the context partition without one', async () => {
            page('https://app.example.com/page', '')
            storageGetCookies.mockResolvedValueOnce(hostCookies)
            await parallelStore.run('ctx-1', () => browser.getCookies())
            expect(storageGetCookies).toBeCalledWith({ partition: { type: 'context', context: 'ctx-1' } })
        })

        it('should read the BiDi partition of an explicit sourceOrigin in the user context of the window inside a parallel scope', async () => {
            page('https://app.example.com/page')
            storageGetCookies.mockResolvedValueOnce(hostCookies)
            const cookies = await parallelStore.run('ctx-1', () => browser.getCookies(undefined, 'https://other.example'))
            expect(storageGetCookies).toBeCalledWith({
                partition: { type: 'storageKey', sourceOrigin: 'https://other.example', userContext: 'uc-1' }
            })
            expect(cookies.map((c) => c.name)).toEqual(['page', 'parent', 'other'])
        })

        it('should use the page for an empty sourceOrigin inside a parallel scope', async () => {
            page('https://app.example.com/page')
            storageGetCookies.mockResolvedValueOnce(hostCookies)
            const cookies = await parallelStore.run('ctx-1', () => browser.getCookies(undefined, ''))
            expect(storageGetCookies).toBeCalledWith({ partition: { type: 'storageKey', userContext: 'uc-1' } })
            expect(cookies.map((c) => c.name)).toEqual(['page', 'parent'])
        })

        // a BiDi filter with a domain matches that domain, as Puppeteer deletes a cookie of an explicit domain
        it('should keep the cookies of a domain filter whatever page is open inside a parallel scope', async () => {
            page('https://app.example.com/page')
            storageGetCookies.mockResolvedValueOnce({ cookies: [hostCookies.cookies[2]] })
            const cookies = await parallelStore.run('ctx-1', () => browser.getCookies({ domain: 'other.example' }))
            expect(storageGetCookies).toBeCalledWith({ partition: { type: 'storageKey', userContext: 'uc-1' }, filter: { domain: 'other.example' } })
            expect(cookies.map((c) => c.name)).toEqual(['other'])
        })

        // WebDriver BiDi only accepts a lowercase sameSite; the type also allows the Classic spelling
        it('should send a sameSite filter in lowercase to BiDi inside a parallel scope', async () => {
            page('https://app.example.com/page')
            storageGetCookies.mockResolvedValueOnce({ cookies: [] })
            await parallelStore.run('ctx-1', () => browser.getCookies({ sameSite: 'Lax' as never }))
            expect(storageGetCookies).toBeCalledWith({ partition: { type: 'storageKey', userContext: 'uc-1' }, filter: { sameSite: 'lax' } })
        })

        it('should send a sameSite filter as given to BiDi in a sequential run', async () => {
            await browser.getCookies({ sameSite: 'Lax' as never })
            expect(storageGetCookies.mock.calls[0][0].filter).toEqual({ sameSite: 'Lax' })
        })

        it('should keep only the cookies of the page path inside a parallel scope', async () => {
            page('https://app.example.com/page')
            storageGetCookies.mockResolvedValueOnce({ cookies: [
                cookie('root', { domain: 'app.example.com' }),
                cookie('exact', { domain: 'app.example.com', path: '/page' }),
                cookie('deeper', { domain: 'app.example.com', path: '/page/sub' }),
                cookie('prefix', { domain: 'app.example.com', path: '/pa' })
            ] })
            const cookies = await parallelStore.run('ctx-1', () => browser.getCookies())
            expect(cookies.map((c) => c.name)).toEqual(['root', 'exact'])
        })

        it('should not filter by secure, as WebDriver BiDi and Puppeteer', async () => {
            page('http://app.example.com/')
            storageGetCookies.mockResolvedValueOnce({ cookies: [cookie('plain', { domain: 'app.example.com' }), cookie('secure', { domain: 'app.example.com', secure: true })] })
            const cookies = await parallelStore.run('ctx-1', () => browser.getCookies())
            expect(cookies.map((c) => c.name)).toEqual(['plain', 'secure'])
        })

        it('should match a host-only cookie only on its own host inside a parallel scope', async () => {
            page('https://app.example.com/')
            storageGetCookies.mockResolvedValueOnce({ cookies: [
                cookie('parentHostOnly', { domain: 'example.com' }),
                cookie('parentDomain', { domain: '.example.com' })
            ] })
            const cookies = await parallelStore.run('ctx-1', () => browser.getCookies())
            expect(cookies.map((c) => c.name)).toEqual(['parentDomain'])
        })

        it('should match a domain cookie on an IP address host only by the same address', async () => {
            page('http://10.0.0.1/')
            storageGetCookies.mockResolvedValueOnce({ cookies: [
                cookie('same', { domain: '10.0.0.1' }),
                cookie('suffix', { domain: '.0.0.1' })
            ] })
            const cookies = await parallelStore.run('ctx-1', () => browser.getCookies())
            expect(cookies.map((c) => c.name)).toEqual(['same'])
        })

        it('should keep a partitioned cookie of the page host', async () => {
            page('https://app.example.com/')
            const partitioned = cookie('chips', { domain: 'app.example.com', 'goog:partitionKey': { topLevelSite: 'https://other.example' } })
            storageGetCookies.mockResolvedValueOnce({ cookies: [partitioned] })
            const cookies = await parallelStore.run('ctx-1', () => browser.getCookies())
            expect(cookies).toEqual([{ ...partitioned, value: 'chips' }])
        })

        it('should keep all cookies of the jar for a null sourceOrigin inside a parallel scope', async () => {
            page('https://app.example.com/page')
            storageGetCookies.mockResolvedValueOnce(hostCookies)
            const cookies = await parallelStore.run('ctx-1', () => browser.getCookies(undefined, null))
            expect(storageGetCookies).toBeCalledWith({ partition: { type: 'storageKey', userContext: 'uc-1' } })
            expect(cookies.map((c) => c.name)).toEqual(['page', 'parent', 'other'])
        })

        it('should propagate a browsingContext.getTree error inside a parallel scope', async () => {
            vi.spyOn(browser, 'browsingContextGetTree').mockRejectedValueOnce(new Error('no such frame'))
            await expect(parallelStore.run('ctx-1', () => browser.getCookies())).rejects.toThrow('no such frame')
            expect(storageGetCookies).not.toBeCalled()
        })

        it('should not fall back to classic on an empty origin partition inside a parallel scope', async () => {
            page('https://app.example.com/page')
            storageGetCookies.mockResolvedValueOnce({ cookies: [] })
            const getAllCookies = vi.spyOn(browser, 'getAllCookies')
            getAllCookies.mockClear()
            const cookies = await parallelStore.run('ctx-1', () => browser.getCookies())
            expect(getAllCookies).not.toBeCalled()
            expect(cookies).toEqual([])
        })

        describe('with wdio:experimentalBiDiCommands', () => {
            beforeEach(() => {
                (browser as unknown as Record<string, unknown>).__bidiCommandsEnabled = true
                vi.spyOn(getContextManager(browser), 'getCurrentContext').mockResolvedValue('ctx-1')
            })

            afterEach(() => {
                (browser as unknown as Record<string, unknown>).__bidiCommandsEnabled = false
                vi.mocked(getContextManager(browser).getCurrentContext).mockRestore()
            })

            it('should read the jar of the current window and keep the cookies of the page host', async () => {
                page('https://app.example.com/page')
                storageGetCookies.mockResolvedValueOnce(hostCookies)
                const cookies = await browser.getCookies()
                expect(storageGetCookies).toBeCalledWith({ partition: { type: 'storageKey', userContext: 'uc-1' } })
                expect(cookies.map((c) => c.name)).toEqual(['page', 'parent'])
            })

            it('should not fall back to classic when BiDi fails', async () => {
                page('https://app.example.com/page')
                storageGetCookies.mockRejectedValueOnce(new Error('boom'))
                const getAllCookies = vi.spyOn(browser, 'getAllCookies')
                getAllCookies.mockClear()
                await expect(browser.getCookies()).rejects.toThrow('boom')
                expect(getAllCookies).not.toBeCalled()
            })
        })

        it('should return all cookies', async () => {
            const cookies = await browser.getCookies()
            expect(storageGetCookies).toBeCalledTimes(1)
            expect(storageGetCookies).toBeCalledWith({
                partition: {
                    type: 'storageKey',
                    sourceOrigin: 'https://webdriver.io'
                }
            })
            expect(cookies).toEqual([
                {
                    name: 'cookie',
                    value: 'hello world'
                }
            ])
        })

        afterEach(() => {
            vi.mocked(fetch).mockClear()
        })
    })
})
