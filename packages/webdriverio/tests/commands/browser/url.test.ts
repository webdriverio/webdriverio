import path from 'node:path'
import { expect, describe, it, beforeAll, beforeEach, afterEach, vi, type MockInstance } from 'vitest'

import { remote } from '../../../src/index.js'
import WebDriverInterception from '../../../src/utils/interception/index.js'
import { getNetworkManager } from '../../../src/session/networkManager.js'
import { getContextManager, getParallelContextStore } from '../../../src/session/context.js'

vi.mock('fetch')
vi.mock('@wdio/logger', () => import(path.join(process.cwd(), '__mocks__', '@wdio/logger')))

vi.mock('../../../src/session/networkManager.js', () => {
    const networkManagerMock = {
        getPendingRequests: vi.fn().mockReturnValue([]),
        initialize: vi.fn(),
        getRequestResponseData: vi.fn().mockResolvedValue({
            some: 'request'
        })
    }
    return {
        getNetworkManager: vi.fn().mockReturnValue(networkManagerMock),
        isTrackedNavigationUrl: (url: string) => /^(https?|data|file):/.test(url)
    }
})

vi.mock('../../../src/session/context.js', async () => {
    const { AsyncLocalStorage } = await import('node:async_hooks')
    const parallelContextStore = new AsyncLocalStorage<string>()
    return {
        getContextManager: vi.fn().mockImplementation(() => ({
            initialize: vi.fn(),
            getCurrentContext: vi.fn().mockResolvedValue({
                context: '123'
            }),
            getContext: vi.fn().mockResolvedValue({})
        })),
        getParallelContextStore: () => parallelContextStore
    }
})

describe('url', () => {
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

        it('should accept a full url', async () => {
            await browser.url('http://google.com')
            expect(fetch).toHaveBeenNthCalledWith(
                1,
                expect.objectContaining({ pathname: '/session/foobar-123/url' }),
                expect.objectContaining({ body: JSON.stringify({ url: 'http://google.com/' }) })
            )
        })

        it('should accept a relative url', async () => {
            await browser.url('/foobar')
            expect(fetch).toHaveBeenNthCalledWith(
                1,
                expect.anything(),
                expect.objectContaining({ body: JSON.stringify({ url: 'http://foobar.com/foobar' }) })
            )
        })

        it('returns a context that runs shared commands on the browser', async () => {
            const page = await browser.url('http://google.com')
            expect(page.url).toBe('http://google.com/')
            expect(page.isFrame).toBe(false)
            expect(page.parent).toBeUndefined()
            expect(page.contextId).toBeUndefined()
            expect(page.browser).toBe(browser)

            const getTitle = vi.spyOn(browser, 'getTitle').mockResolvedValue('Google')
            await expect(page.getTitle()).resolves.toBe('Google')
            expect(getTitle.mock.contexts[0]).toBe(browser)
        })

        it('updates url when getUrl reads the current one, like a BiDi context', async () => {
            const page = await browser.url('http://google.com')
            vi.spyOn(browser, 'getUrl').mockResolvedValue('http://google.com/redirected')
            await expect(page.getUrl()).resolves.toBe('http://google.com/redirected')
            expect(page.url).toBe('http://google.com/redirected')
        })

        it('rejects BiDi-only commands with the Classic alternative', async () => {
            const page = await browser.url('http://google.com')
            await expect(page.frame('iframe')).rejects.toThrow(/`frame\(\)` needs a WebDriver BiDi session[\s\S]*browser\.switchFrame\(\)/)
            await expect(page.navigate('/foo')).rejects.toThrow(/`navigate\(\)` needs a WebDriver BiDi session[\s\S]*browser\.url\(\)/)
            await expect(page.activate()).rejects.toThrow(/`activate\(\)` needs a WebDriver BiDi session[\s\S]*browser\.switchWindow\(\)/)
        })

        it('should throw an exception when a non-string value passed in', async () => {
            // @ts-ignore uses expect-webdriverio
            expect.assertions(1)

            try {
                // @ts-ignore test invalid parameter
                await browser.url(true)
            } catch (err: any) {
                expect(err.message).toContain('command needs to be type of string')
            }
        })

        it('should not fail with empty baseurl', async () => {
            browser = await remote({
                baseUrl: '',
                capabilities: {
                    browserName: 'foobar'
                }
            })

            await browser.url('/foobar')
            expect(fetch).toHaveBeenNthCalledWith(
                2,
                expect.anything(),
                expect.objectContaining({ body: JSON.stringify({ url: 'http://foobar/' }) })
            )
        })

        afterEach(() => {
            vi.mocked(fetch).mockClear()
        })
    })

    describe('bidi', () => {
        let browsingContextNavigate: MockInstance
        let url: MockInstance
        let addInitScript: MockInstance
        let mock: MockInstance
        let networkManager: any

        const mockMock = {
            requestOnce: vi.fn(),
            restore: vi.fn().mockResolvedValue(undefined)
        }

        beforeAll(async () => {
            browser = await remote({
                baseUrl: 'http://foobar.com',
                capabilities: {
                    browserName: 'bidi'
                }
            })
            browsingContextNavigate =  vi.spyOn(browser, 'browsingContextNavigate')
            browsingContextNavigate.mockImplementation((async () => ({
                navigation: '123'
            })) as any)
            url = vi.spyOn(browser, 'url')
            addInitScript = vi.spyOn(browser, 'addInitScript').mockImplementation(() => Promise.resolve({
                remove: vi.fn()
            } as any))
            mock = vi.spyOn(WebDriverInterception, 'initiate').mockImplementation(() => Promise.resolve(mockMock) as any)
            networkManager = getNetworkManager(browser)
        })

        beforeEach(() => {
            browsingContextNavigate.mockClear()
            url.mockClear()
            addInitScript.mockClear()
            mock.mockClear()
            mockMock.requestOnce.mockClear()
            mockMock.restore.mockClear()
            networkManager.getPendingRequests.mockClear()
            networkManager.getRequestResponseData.mockClear()
        })

        it('should use browsingContextNavigate', async () => {
            const req = await browser.url('http://google.com')
            expect(browsingContextNavigate).toBeCalledTimes(1)
            expect(browsingContextNavigate).toBeCalledWith({
                context: { context: '123' },
                url: 'http://google.com/',
                wait: 'complete'
            })
            expect(req?.request).toEqual({ some: 'request' })
            expect(req?.contextId).toBe('123')
            expect(req?.isFrame).toBe(false)
        })

        it('allows to define different page load strategy', async () => {
            browser.capabilities.pageLoadStrategy = 'eager'
            await browser.url('http://google.com')
            expect(browsingContextNavigate).toBeCalledWith(expect.objectContaining({
                wait: 'interactive'
            }))
        })

        it('supports to call init script', async () => {
            await browser.url('http://google.com', {
                onBeforeLoad: () => {
                    console.log('onBeforeLoad')
                }
            })
            expect(addInitScript).toBeCalledTimes(1)
            expect(addInitScript).toBeCalledWith(expect.any(Function))
        })

        it('should call addInitScript BEFORE navigation so onBeforeLoad takes effect', async () => {
            await browser.url('http://google.com', {
                onBeforeLoad: () => {}
            })
            const initOrder = addInitScript.mock.invocationCallOrder[0]
            const navOrder = browsingContextNavigate.mock.invocationCallOrder[0]
            expect(initOrder).toBeLessThan(navOrder)
        })

        it('should call mock BEFORE navigation so headers take effect', async () => {
            await browser.url('http://google.com', {
                headers: { 'X-Custom': 'value' }
            })
            const mockOrder = mock.mock.invocationCallOrder[0]
            const navOrder = browsingContextNavigate.mock.invocationCallOrder[0]
            expect(mockOrder).toBeLessThan(navOrder)
        })

        it('supports to pass auth credentials', async () => {
            await browser.url('http://google.com', {
                auth: {
                    user: 'test',
                    pass: 'test'
                }
            })
            expect(mock).toBeCalledTimes(1)
            const [pattern, filterOptions, mockBrowser, scope] = mock.mock.calls[0]
            expect(pattern.test('http://google.com/')).toBe(true)
            expect(filterOptions).toEqual({})
            expect(mockBrowser).toBe(browser)
            expect(scope).toEqual({ contexts: [expect.any(String)], sessionKey: expect.any(String) })
            expect(mockMock.requestOnce).toBeCalledTimes(1)
            expect(mockMock.requestOnce).toBeCalledWith({
                headers: {
                    Authorization: 'Basic dGVzdDp0ZXN0'
                }
            })
            expect(mockMock.restore).toBeCalledTimes(1)
        })

        it('should match a url with a pattern character in its query literally and leave the mocks of the user alone', async () => {
            const userMock = vi.spyOn(browser, 'mock')
            await browser.url('http://google.com/page?q=a+b&t=10:30', { headers: { 'X-Custom': 'value' } })

            const pattern = mock.mock.calls[0][0]
            expect(pattern.test('http://google.com/page?q=a+b&t=10:30')).toBe(true)
            expect(pattern.test('http://google.com/page?q=a&t=10:30')).toBe(false)
            expect(userMock).not.toBeCalled()
            expect(mockMock.restore).toBeCalledTimes(1)
            userMock.mockRestore()
        })

        it('should match the request of a url with a fragment or credentials, which the request has not', async () => {
            await browser.url('http://user:pass@google.com/page?q=1#section', { headers: { 'X-Custom': 'value' } })

            const pattern = mock.mock.calls[0][0]
            expect(pattern.test('http://google.com/page?q=1')).toBe(true)
            expect(pattern.test('http://google.com/page?q=2')).toBe(false)
        })

        it('should restore the headers mock when the navigation fails', async () => {
            browsingContextNavigate.mockImplementationOnce((async () => {
                throw new Error('net::ERR_FAILED')
            }) as any)
            await expect(browser.url('http://google.com', { headers: { 'X-Custom': 'value' } })).rejects.toThrow('net::ERR_FAILED')
            expect(mockMock.restore).toBeCalledTimes(1)
        })

        it('should throw the navigation error when restoring the headers mock fails too', async () => {
            browsingContextNavigate.mockImplementationOnce((async () => {
                throw new Error('net::ERR_FAILED')
            }) as any)
            mockMock.restore.mockRejectedValueOnce(new Error('no such intercept'))
            await expect(browser.url('http://google.com', { headers: { 'X-Custom': 'value' } })).rejects.toThrow('net::ERR_FAILED')
            expect(mockMock.restore).toBeCalledTimes(1)
        })

        it('should not fail a navigation that succeeded when restoring the headers mock fails', async () => {
            mockMock.restore.mockRejectedValueOnce(new Error('no such intercept'))
            await expect(browser.url('http://google.com', { headers: { 'X-Custom': 'value' } })).resolves.toBeDefined()
            expect(mockMock.restore).toBeCalledTimes(1)
        })

        it('should fallback to url on concurrent navigation', async () => {
            browsingContextNavigate.mockImplementation((async () => {
                throw new Error('navigation canceled by concurrent navigation')
            }) as any)
            await browser.url('http://google.com')
            expect(browsingContextNavigate).toBeCalledTimes(1)
            expect(url).toBeCalledTimes(1)
            expect(url).toBeCalledWith('http://google.com')
        })

        it('should not fallback to navigateTo for a navigation with headers, which hangs on the headers mock', async () => {
            browsingContextNavigate.mockImplementation((async () => {
                throw new Error('WebDriver Bidi command "browsingContext.navigate" failed with error: unknown error - net::ERR_CONNECTION_REFUSED')
            }) as any)
            const navigateTo = vi.spyOn(browser, 'navigateTo')
            await expect(browser.url('http://google.com', { headers: { 'X-Custom': 'value' } }))
                .rejects.toThrow('net::ERR_CONNECTION_REFUSED')
            expect(navigateTo).not.toBeCalled()
            expect(browsingContextNavigate).toBeCalledTimes(1)
            expect(mockMock.restore).toBeCalledTimes(1)
            navigateTo.mockRestore()
        })

        it('should not fallback to navigateTo for a navigation with auth credentials', async () => {
            browsingContextNavigate.mockImplementation((async () => {
                throw new Error('navigation canceled by concurrent navigation')
            }) as any)
            const navigateTo = vi.spyOn(browser, 'navigateTo')
            await expect(browser.url('http://google.com', { auth: { user: 'test', pass: 'test' } }))
                .rejects.toThrow('navigation canceled by concurrent navigation')
            expect(navigateTo).not.toBeCalled()
            expect(mockMock.restore).toBeCalledTimes(1)
            navigateTo.mockRestore()
        })

        it('should still fallback to navigateTo when a navigation without headers fails the same way', async () => {
            browsingContextNavigate.mockImplementation((async () => {
                throw new Error('WebDriver Bidi command "browsingContext.navigate" failed with error: unknown error - net::ERR_CONNECTION_REFUSED')
            }) as any)
            const navigateTo = vi.spyOn(browser, 'navigateTo')
            await browser.url('http://google.com', { wait: 'interactive' })
            expect(navigateTo).toBeCalledTimes(1)
            expect(navigateTo).toBeCalledWith('http://google.com/')
            expect(mock).not.toBeCalled()
            navigateTo.mockRestore()
        })

        it('should retry over BiDi with the same wait state on concurrent navigation in a parallel test scope', async () => {
            let callCount = 0
            browsingContextNavigate.mockImplementation((async () => {
                callCount++
                if (callCount === 1) {
                    throw new Error('navigation canceled by concurrent navigation')
                }
                return { navigation: 'nav-1' }
            }) as any)
            const navigateTo = vi.spyOn(browser, 'navigateTo')
            await getParallelContextStore().run('123', () => browser.url('http://google.com'))
            expect(browsingContextNavigate).toBeCalledTimes(2)
            expect(browsingContextNavigate).toHaveBeenNthCalledWith(2, expect.objectContaining({
                url: 'http://google.com/',
                wait: browsingContextNavigate.mock.calls[0][0].wait
            }))
            expect(navigateTo).not.toBeCalled()
            navigateTo.mockRestore()
        })

        it('should not retry when the parallel test context was disposed', async () => {
            browsingContextNavigate.mockImplementation((async () => {
                throw new Error('WebDriver Bidi command "browsingContext.navigate" failed with error: unknown error - navigation canceled by context disposal')
            }) as any)
            await expect(getParallelContextStore().run('123', () => browser.url('http://google.com')))
                .rejects.toThrow('navigation canceled by context disposal')
            expect(browsingContextNavigate).toBeCalledTimes(1)
        })

        it('navigates the parallel test context over BiDi for a data: url', async () => {
            browsingContextNavigate.mockImplementation((async () => ({ navigation: 'nav-1' })) as any)
            vi.mocked(getContextManager).mockImplementationOnce(() => ({
                getCurrentContext: vi.fn().mockResolvedValue('parallel-tab')
            }) as any)
            const navigateTo = vi.spyOn(browser, 'navigateTo')
            await getParallelContextStore().run('parallel-tab', () => browser.url('data:text/html,<title>T</title>'))
            expect(browsingContextNavigate).toBeCalledWith(expect.objectContaining({
                context: 'parallel-tab',
                url: 'data:text/html,<title>T</title>'
            }))
            expect(navigateTo).not.toBeCalled()
            navigateTo.mockRestore()
        })

        it('should throw error if navigation fails', async () => {
            browsingContextNavigate.mockImplementation((async () => {
                throw new Error('navigation failed')
            }) as any)
            await expect(browser.url('http://google.com')).rejects.toThrow('navigation failed')
        })

        it('should wait for network idle using navigation ID', async () => {
            // Restore implementation for success
            browsingContextNavigate.mockImplementation((async () => ({
                navigation: 'nav-123'
            })) as any)

            await browser.url('http://google.com', { wait: 'networkIdle' })

            expect(networkManager.getPendingRequests).toBeCalledWith('nav-123')
            expect(browsingContextNavigate).toBeCalledWith(expect.objectContaining({
                wait: 'complete' // Default fallback for networkIdle in browsingContextNavigate
            }))
        })

        it('should skip network idle wait for urls the network manager does not track', async () => {
            browsingContextNavigate.mockImplementation((async () => ({
                navigation: 'nav-about'
            })) as any)

            const page = await getParallelContextStore().run('123', () => browser.url('about:blank', { wait: 'networkIdle' }))
            expect(page?.contextId).toBe('123')
            expect(networkManager.getPendingRequests).not.toHaveBeenCalled()
            expect(networkManager.getRequestResponseData).not.toHaveBeenCalled()
        })

        it('should skip network idle wait when navigation id is null', async () => {
            browsingContextNavigate.mockImplementation((async () => ({
                navigation: null
            })) as any)

            const page = await browser.url('http://google.com', { wait: 'networkIdle' })
            expect(page?.request).toBeUndefined()
            expect(page?.contextId).toBe('123')
            expect(networkManager.getPendingRequests).not.toHaveBeenCalled()
            expect(networkManager.getRequestResponseData).not.toHaveBeenCalled()
        })

        it('should remove preload script when navigation falls back to classic', async () => {
            const remove = vi.fn()
            addInitScript.mockResolvedValue({ remove } as any)
            browsingContextNavigate.mockImplementation((async () => {
                throw new Error('navigation canceled by concurrent navigation')
            }) as any)

            const page = await browser.url('http://google.com', {
                onBeforeLoad: () => {
                    console.log('onBeforeLoad')
                }
            })
            expect(page?.request).toBeUndefined()

            expect(addInitScript).toBeCalledTimes(1)
            expect(remove).toHaveBeenCalledTimes(1)
        })

        it('should remove preload script when navigation fails', async () => {
            const remove = vi.fn()
            addInitScript.mockResolvedValue({ remove } as any)
            browsingContextNavigate.mockImplementation((async () => {
                throw new Error('navigation failed')
            }) as any)

            await expect(browser.url('http://google.com', {
                onBeforeLoad: () => {
                    console.log('onBeforeLoad')
                }
            })).rejects.toThrow('navigation failed')

            expect(remove).toHaveBeenCalledTimes(1)
        })

        it('should preserve the navigation error when preload cleanup also fails', async () => {
            const remove = vi.fn().mockRejectedValue(new Error('script.removePreloadScript'))
            addInitScript.mockResolvedValue({ remove } as any)
            browsingContextNavigate.mockImplementation((async () => {
                throw new Error('navigation failed')
            }) as any)

            await expect(browser.url('http://google.com', {
                onBeforeLoad: () => {
                    console.log('onBeforeLoad')
                }
            })).rejects.toThrow('navigation failed')

            expect(remove).toHaveBeenCalledTimes(1)
        })
    })
})
