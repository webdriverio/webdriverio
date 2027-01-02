import path from 'node:path'
import { describe, it, expect, vi, afterEach } from 'vitest'
import type { Capabilities, Options } from '@wdio/types'

import '../src/browser.js'

// @ts-expect-error mock feature
import { logMock } from '@wdio/logger'
import { environment } from '../src/environment.js'
import {
    isSuccessfulResponse, getPrototype, getSessionError,
    startWebDriverSession, setupDirectConnect, validateCapabilities, getBidiRequestOptions,
    initiateBidi, discardBidiWithoutBrowsingContext, getAppiumBidiAdvice
} from '../src/utils.js'
import type { Client, RemoteConfig } from '../src/types.js'

vi.mock('@wdio/logger', () => import(path.join(process.cwd(), '__mocks__', '@wdio/logger')))
vi.mock('@wdio/utils')
vi.mock('fetch')

describe('utils', () => {
    it('isSuccessfulResponse', () => {
        expect(isSuccessfulResponse(200, { value: { some: 'result' } })).toBe(true)
        expect(isSuccessfulResponse(404, { value: { error: new Error('foobar' ) } })).toBe(false)
        expect(isSuccessfulResponse(404, { value: { error: 'no such element' } })).toBe(true)
        expect(isSuccessfulResponse(404, { value: {
            message: 'An element could not be located on the page using the given search parameters.' }
        })).toBe(true)
        expect(isSuccessfulResponse(
            200,
            { value: { message: 'Unable to find element with xpath == //foobar' } }
        )).toBe(true)
    })

    it('getPrototype', () => {
        const isChromium = false
        const isMobile = false
        const isSauce = false
        const isIOS = false
        const isAndroid = false
        const isSeleniumStandalone = false

        const webdriverPrototype = getPrototype({
            isChromium, isMobile, isSauce, isSeleniumStandalone, isIOS, isAndroid
        })
        expect(webdriverPrototype instanceof Object).toBe(true)
        expect(typeof webdriverPrototype.sendKeys).toBe('undefined')
        expect(typeof webdriverPrototype.sendCommand).toBe('undefined')
        expect(typeof webdriverPrototype.performActions.value).toBe('function')
        expect(typeof webdriverPrototype.lock).toBe('undefined')

        const chromiumPrototype = getPrototype({
            isChromium: true, isMobile, isSauce, isSeleniumStandalone, isIOS, isAndroid
        })
        expect(chromiumPrototype instanceof Object).toBe(true)
        expect(typeof chromiumPrototype.sessionStatus.value).toBe('function')
        expect(typeof chromiumPrototype.sendCommand.value).toBe('function')
        expect(typeof chromiumPrototype.getElementValue.value).toBe('function')
        expect(typeof chromiumPrototype.elementSendKeys.value).toBe('function')
        expect(typeof chromiumPrototype.lock).toBe('undefined')

        const geckoPrototype = getPrototype({
            isChromium: false, isFirefox: true, isMobile, isSauce, isSeleniumStandalone, isIOS, isAndroid
        })
        expect(geckoPrototype instanceof Object).toBe(true)
        expect(typeof geckoPrototype.setMozContext.value).toBe('function')
        expect(typeof geckoPrototype.installAddOn.value).toBe('function')
        expect(typeof geckoPrototype.elementSendKeys.value).toBe('function')
        expect(typeof geckoPrototype.lock).toBe('undefined')

        const mobilePrototype = getPrototype({
            isChromium: false, isMobile: true, isSauce, isSeleniumStandalone, isIOS, isAndroid
        })
        expect(mobilePrototype instanceof Object).toBe(true)
        expect(typeof mobilePrototype.performActions.value).toBe('function')
        expect(typeof mobilePrototype.installApp.value).toBe('function')
        expect(typeof mobilePrototype.getGeoLocation.value).toBe('function')

        const mobileChromePrototype = getPrototype({
            isChromium: true, isMobile: true, isSauce, isSeleniumStandalone, isIOS, isAndroid
        })
        expect(mobileChromePrototype instanceof Object).toBe(true)
        expect(typeof mobileChromePrototype.sendCommand.value).toBe('function')
        expect(typeof mobileChromePrototype.performActions.value).toBe('function')
        expect(typeof mobileChromePrototype.installApp.value).toBe('function')
        expect(typeof mobileChromePrototype.getNetworkConnection.value).toBe('function')

        /**
         * Appium sessions that are not mobile, e.g. with an Appium browser driver,
         * have the Appium commands too
         */
        const appiumPrototype = getPrototype({
            isChromium, isMobile, isAppium: true, isSauce, isSeleniumStandalone, isIOS, isAndroid
        })
        expect(typeof appiumPrototype.performActions.value).toBe('function')
        expect(typeof appiumPrototype.getAppiumCommands.value).toBe('function')
        expect(typeof appiumPrototype.getSettings.value).toBe('function')
        expect(typeof appiumPrototype.sendCommand).toBe('undefined')
        expect(typeof webdriverPrototype.getAppiumCommands).toBe('undefined')
        expect(typeof webdriverPrototype.getSettings).toBe('undefined')

        const saucePrototype = getPrototype({
            isChromium, isMobile, isSauce: true, isSeleniumStandalone, isIOS, isAndroid
        })
        expect(saucePrototype instanceof Object).toBe(true)
        expect(typeof saucePrototype.getPageLogs.value).toBe('function')
    })

    describe('getBidiRequestOptions', () => {
        it('should always include followRedirects and maxRedirects', () => {
            expect(getBidiRequestOptions()).toEqual({
                followRedirects: true,
                maxRedirects: 10
            })
        })

        it('should include rejectUnauthorized false when strictSSL is false', () => {
            expect(getBidiRequestOptions(false)).toEqual({
                followRedirects: true,
                maxRedirects: 10,
                rejectUnauthorized: false
            })
        })

        it('should include provided headers', () => {
            const headers = { Authorization: 'Bearer token' }
            expect(getBidiRequestOptions(true, headers)).toEqual({
                followRedirects: true,
                maxRedirects: 10,
                headers
            })
        })

        it('should include all options when strictSSL is false and headers are passed', () => {
            const headers = { Authorization: 'Bearer token' }
            expect(getBidiRequestOptions(false, headers)).toEqual({
                followRedirects: true,
                maxRedirects: 10,
                rejectUnauthorized: false,
                headers
            })
        })
    })

    describe('initiateBidi', () => {
        it('logs a failed connection instead of an unhandled rejection (#16240)', async () => {
            const { createBidiConnection } = environment.value
            const onUnhandledRejection = vi.fn()
            process.on('unhandledRejection', onUnhandledRejection)
            environment.value.createBidiConnection = vi.fn().mockRejectedValue(new TypeError('Invalid URL'))
            try {
                const { _bidiHandler } = initiateBidi('not a url')
                await expect(_bidiHandler.value.waitForConnected()).resolves.toBe(false)
                await new Promise((resolve) => setTimeout(resolve, 10))

                expect(onUnhandledRejection).not.toHaveBeenCalled()
                expect(logMock.error).toHaveBeenCalledWith(
                    'Could not connect to WebDriver Bidi interface at not a url: Invalid URL'
                )
            } finally {
                environment.value.createBidiConnection = createBidiConnection
                process.off('unhandledRejection', onUnhandledRejection)
            }
        })
    })

    describe('discardBidiWithoutBrowsingContext', () => {
        it('keeps a connection that can run browser commands', async () => {
            const handler = { browsingContextGetTree: vi.fn().mockResolvedValue({ contexts: [] }), discard: vi.fn() }
            expect(await discardBidiWithoutBrowsingContext(handler as never, 10_000)).toBe(true)
            expect(handler.browsingContextGetTree).toHaveBeenCalledWith({ maxDepth: 0 })
            expect(handler.discard).not.toHaveBeenCalled()
        })

        it('discards the connection of a server without the browsingContext module', async () => {
            vi.mocked(logMock.warn).mockClear()
            const error = new Error('WebDriver Bidi command "browsingContext.getTree" failed with error: unknown command')
            const handler = { browsingContextGetTree: vi.fn().mockRejectedValue(error), discard: vi.fn() }
            expect(await discardBidiWithoutBrowsingContext(handler as never, 10_000)).toBe(false)
            expect(handler.discard).toHaveBeenCalledOnce()
            expect(logMock.warn).toHaveBeenCalledWith(expect.stringContaining(`(${error.message}), continue with WebDriver Classic`))
        })

        it('discards the connection of a server that does not answer within the given time', async () => {
            vi.useFakeTimers()
            try {
                const handler = { browsingContextGetTree: vi.fn().mockReturnValue(new Promise(() => {})), discard: vi.fn() }
                const result = discardBidiWithoutBrowsingContext(handler as never, 30_000)
                await vi.advanceTimersByTimeAsync(29_999)
                expect(handler.discard).not.toHaveBeenCalled()
                await vi.advanceTimersByTimeAsync(1)
                expect(await result).toBe(false)
                expect(handler.discard).toHaveBeenCalledOnce()
                expect(logMock.warn).toHaveBeenCalledWith(expect.stringContaining('(no answer within 30000ms)'))
            } finally {
                vi.useRealTimers()
            }
        })

        it('adds the advice to the warning', async () => {
            vi.mocked(logMock.warn).mockClear()
            const handler = { browsingContextGetTree: vi.fn().mockRejectedValue(new Error('unknown command')), discard: vi.fn() }
            await discardBidiWithoutBrowsingContext(handler as never, 10_000, 'Do this. ')
            expect(logMock.warn).toHaveBeenCalledWith(expect.stringContaining('continue with WebDriver Classic. Do this. To skip this check'))
        })
    })

    describe('getAppiumBidiAdvice', () => {
        const android = { platformName: 'Android', browserName: 'Chrome' }

        it('names the forward capability when the user set it to false', () => {
            for (const requested of [
                { 'appium:chromedriverForwardBiDi': false },
                { 'appium:options': { chromedriverForwardBiDi: false } },
                { alwaysMatch: { 'appium:chromedriverForwardBiDi': false }, firstMatch: [{}] }
            ]) {
                expect(getAppiumBidiAdvice(android, requested as never)).toContain('"appium:chromedriverForwardBiDi" is false')
            }
        })

        it('uses the value in appium:options over the top-level one, as Appium does', () => {
            const requested = { 'appium:chromedriverForwardBiDi': false, 'appium:options': { chromedriverForwardBiDi: true } }
            expect(getAppiumBidiAdvice(android, requested as never)).toContain('Appium 3.9.0 or later')
        })

        it('gives the versions for Android, and nothing for other platforms', () => {
            expect(getAppiumBidiAdvice(android, {})).toContain('Appium 3.9.0 or later with the UiAutomator2 driver 8.7.3 or later')
            expect(getAppiumBidiAdvice({ platformName: 'iOS', browserName: 'Safari' }, {})).toBe('')
        })
    })

    describe('setupDirectConnect', () => {
        class TestClient implements Client {
            // @ts-expect-error
            sessionId?: string
            // @ts-expect-error
            requestedCapabilities?: WebdriverIO.Capabilities | Capabilities.W3CCapabilities

            constructor(
                public capabilities: WebdriverIO.Capabilities | Capabilities.W3CCapabilities,
                public options: Options.WebDriver
            ) {
                this.capabilities = capabilities
                this.options = options
            }
        }

        it('should do nothing if params contain no direct connect caps', function () {
            const client = new TestClient({ platformName: 'baz' }, { hostname: 'bar' } as any) as Client
            setupDirectConnect(client)
            expect(client.options.hostname).toEqual('bar')
        })

        it('should do nothing if params contain incomplete direct connect caps', function () {
            const client = new TestClient({ platformName: 'baz', 'appium:directConnectHost': 'baz' }, { hostname: 'bar' } as any) as Client
            setupDirectConnect(client)
            expect(client.options.hostname).toEqual('bar')
        })

        it('should update connection params if caps contain all direct connect fields', function () {
            const client = new TestClient({
                platformName: 'baz',
                'appium:directConnectProtocol': 'https',
                'appium:directConnectHost': 'bar',
                'appium:directConnectPort': 4321,
                'appium:directConnectPath': '/'
            }, {
                protocol: 'http',
                hostname: 'foo',
                port: 1234,
                path: ''
            } as any) as Client
            setupDirectConnect(client)
            expect(client.options.protocol).toBe('https')
            expect(client.options.hostname).toBe('bar')
            expect(client.options.port).toBe(4321)
            expect(client.options.path).toBe('/')
        })

        it('should update connection params even if path is empty string', function () {
            const client = new TestClient({
                platformName: 'baz',
                'appium:directConnectProtocol': 'https',
                'appium:directConnectHost': 'bar',
                'appium:directConnectPort': 4321,
                'appium:directConnectPath': ''
            }, {
                protocol: 'http',
                hostname: 'foo',
                port: 1234,
                path: ''
            } as any) as Client
            setupDirectConnect(client)
            expect(client.options.protocol).toBe('https')
            expect(client.options.hostname).toBe('bar')
            expect(client.options.port).toBe(4321)
            expect(client.options.path).toBe('')
        })
    })

    describe('getSessionError', () => {
        it('should return unchanged message', () => {
            expect(getSessionError({ message: 'foobar', name: 'Error' }, {})).toEqual('foobar')
        })

        it('should return "more info" if no message', () => {
            expect(getSessionError({ message: '', name: 'Error' }, {})).toEqual('See wdio.* logs for more information.')
        })

        it('should handle not properly set paths', () => {
            expect(getSessionError({ message: 'unhandled request', name: 'Error' }, {}))
                .toContain('Make sure you have set the "path" correctly!')
        })

        it('ECONNREFUSED', () => {
            expect(getSessionError({
                name: 'Some Error',
                code: 'ECONNREFUSED',
                message: 'ECONNREFUSED 127.0.0.1:4444'
            }, {
                protocol: 'https',
                hostname: 'foobar',
                port: 1234,
                path: '/foo/bar'
            })).toContain('Unable to connect to "https://foobar:1234/foo/bar"')
        })

        it('path: selenium-standalone path', () => {
            expect(
                getSessionError(
                    new Error('Whoops! The URL specified routes to this help page.'),
                    {}
                )
            ).toContain("set `path: '/wd/hub'` in")
        })

        it('path: chromedriver, geckodriver, etc', () => {
            expect(getSessionError(new Error('HTTP method not allowed'))).toContain("set `path: '/'` in")
        })

        it('edge driver localhost issue', () => {
            expect(
                getSessionError(new Error('Bad Request - Invalid Hostname 400 <br> HTTP Error 400'))
            ).toContain('127.0.0.1 instead of localhost')
        })

        it('illegal w3c cap passed to selenium standalone', () => {
            const message = getSessionError(
                new Error('Illegal key values seen in w3c capabilities: [chromeOptions]')
            )
            expect(message).toContain('[chromeOptions]')
            expect(message).toContain('add vendor prefix')
        })

        it('wrong host port, port in use, illegal w3c cap passed to grid', () => {
            const message = getSessionError(new Error('Response has empty body'))
            expect(message).toContain('valid hostname:port or the port is not in use')
            expect(message).toContain('add vendor prefix')
        })

        it('should hint for region issues for free-trial users', () => {
            const message = getSessionError(
                new Error('unknown error: failed serving request POST /wd/hub/session: Unauthorized'),
                { hostname: 'https://ondemand.eu-central-1.saucelabs.com' })
            expect(message).toContain('Ensure this region is set in your configuration')
        })
    })

    describe('startWebDriverSession', () => {
        const mockedFetch = vi.mocked(fetch)

        afterEach(() => {
            mockedFetch.mockClear()
        })

        it('attaches capabilities to the params object', async () => {
            const params: RemoteConfig = {
                hostname: 'localhost',
                port: 4444,
                path: '/',
                protocol: 'http',
                logLevel: 'warn',
                capabilities: {
                    browserName: 'chrome',
                    // @ts-expect-error test invalid cap
                    platform: 'Windows'
                }
            }
            const { sessionId, capabilities } = await startWebDriverSession(params)
            expect(sessionId).toBe('foobar-123')
            expect(capabilities.browserName)
                .toBe('mockBrowser')
            expect(JSON.parse(mockedFetch.mock.calls[0][1]?.body as string).capabilities.alwaysMatch.webSocketUrl)
                .toBe(true)
        })

        it('should allow to opt-out from bidi', async () => {
            const params: RemoteConfig = {
                hostname: 'localhost',
                port: 4444,
                path: '/',
                protocol: 'http',
                capabilities: {
                    browserName: 'chrome',
                    'wdio:enforceWebDriverClassic': true
                }
            }
            await startWebDriverSession(params)
            expect(JSON.parse(mockedFetch.mock.calls[0][1]?.body as string).capabilities.alwaysMatch.webSocketUrl)
                .toBe(undefined)
        })

        it('should not opt-in for Safari as it is not supported', async () => {
            for (const browserName of ['safari', 'Safari']) {
                mockedFetch.mockClear()
                const params: RemoteConfig = {
                    hostname: 'localhost',
                    port: 4444,
                    path: '/',
                    protocol: 'http',
                    capabilities: {
                        browserName
                    }
                }
                await startWebDriverSession(params)
                expect(JSON.parse(mockedFetch.mock.calls[0][1]?.body as string).capabilities.alwaysMatch.webSocketUrl)
                    .toBe(undefined)
            }
        })

        describe('Chrome on Android through Appium', () => {
            const requested = async (capabilities: WebdriverIO.Capabilities) => {
                mockedFetch.mockClear()
                await startWebDriverSession({ hostname: 'localhost', port: 4723, path: '/', protocol: 'http', capabilities })
                return JSON.parse(mockedFetch.mock.calls[0][1]?.body as string).capabilities.alwaysMatch
            }
            const android = { platformName: 'Android', 'appium:automationName': 'UiAutomator2' }

            it('asks Appium to forward WebDriver Bidi to Chromedriver', async () => {
                for (const browserName of ['Chrome', 'chrome', 'Chromium']) {
                    const caps = await requested({ ...android, browserName })
                    expect(caps.webSocketUrl).toBe(true)
                    expect(caps['appium:chromedriverForwardBiDi']).toBe(true)
                }
                const caps = await requested({ platformName: 'android', browserName: 'chrome', 'appium:options': { automationName: 'uiautomator2' } })
                expect(caps['appium:chromedriverForwardBiDi']).toBe(true)
                // Appium uses the value in `appium:options` over the top-level one
                const nested = await requested({
                    platformName: 'Android', browserName: 'Chrome', 'appium:automationName': 'Chromium',
                    'appium:options': { automationName: 'UiAutomator2' }
                })
                expect(nested['appium:chromedriverForwardBiDi']).toBe(true)
            })

            it('keeps the value of the user', async () => {
                expect((await requested({ ...android, browserName: 'Chrome', 'appium:chromedriverForwardBiDi': false }))['appium:chromedriverForwardBiDi'])
                    .toBe(false)
                expect((await requested({ ...android, browserName: 'Chrome', 'appium:chromedriverForwardBiDi': undefined }))['appium:chromedriverForwardBiDi'])
                    .toBe(true)
                const caps = await requested({
                    platformName: 'Android', browserName: 'Chrome',
                    'appium:options': { automationName: 'UiAutomator2', chromedriverForwardBiDi: false }
                })
                expect(caps['appium:chromedriverForwardBiDi']).toBe(undefined)
                expect(caps['appium:options'].chromedriverForwardBiDi).toBe(false)
            })

            it('does not add it to other sessions', async () => {
                const others: WebdriverIO.Capabilities[] = [
                    { ...android, browserName: 'Chrome', 'wdio:enforceWebDriverClassic': true },
                    { ...android, browserName: 'firefox' },
                    { platformName: 'Android', browserName: 'Chrome', 'appium:automationName': 'Chromium' },
                    { ...android, browserName: 'Chrome', 'appium:options': { automationName: 'Chromium' } },
                    { platformName: 'iOS', browserName: 'Chrome', 'appium:automationName': 'XCUITest' },
                    { browserName: 'chrome', platformName: 'linux' },
                    // an `appium:` capability next to an unprefixed one makes the session invalid
                    { platformName: 'Android', browserName: 'Chrome', automationName: 'UiAutomator2' } as WebdriverIO.Capabilities,
                    { browserName: 'chrome' }
                ]
                for (const capabilities of others) {
                    expect((await requested(capabilities))['appium:chromedriverForwardBiDi']).toBe(undefined)
                }
            })
        })

        it('should allow to opt-out from bidi when using alwaysMatch', async () => {
            const params: RemoteConfig = {
                hostname: 'localhost',
                port: 4444,
                path: '/',
                protocol: 'http',
                capabilities: {
                    alwaysMatch: {
                        browserName: 'chrome',
                        'wdio:enforceWebDriverClassic': true
                    },
                    firstMatch: []
                }
            }
            await startWebDriverSession(params)
            expect(JSON.parse(mockedFetch.mock.calls[0][1]?.body as string).capabilities.alwaysMatch.webSocketUrl)
                .toBe(undefined)
        })

        describe('unhandledPromptBehavior', () => {
            const sendCapabilities = async (capabilities: Capabilities.RequestedStandaloneCapabilities) => {
                await startWebDriverSession({ hostname: 'localhost', port: 4444, path: '/', protocol: 'http', capabilities })
                return JSON.parse(mockedFetch.mock.calls[0][1]?.body as string).capabilities
            }

            it('replaces a value set in alwaysMatch', async () => {
                const { alwaysMatch } = await sendCapabilities({ browserName: 'chrome', unhandledPromptBehavior: 'dismiss and notify' })
                expect(alwaysMatch.unhandledPromptBehavior).toEqual({ default: 'ignore' })
            })

            it.each([
                ['"ignore"', 'ignore'],
                ['{ default: "ignore" }', { default: 'ignore' }],
                ['"dismiss and notify"', 'dismiss and notify']
            ] as const)('replaces %s set in firstMatch', async (_, unhandledPromptBehavior) => {
                const { alwaysMatch, firstMatch } = await sendCapabilities({
                    alwaysMatch: { browserName: 'chrome' },
                    firstMatch: [{ unhandledPromptBehavior }, {}]
                })
                expect(alwaysMatch.unhandledPromptBehavior).toEqual({ default: 'ignore' })
                expect(firstMatch).toEqual([{}, {}])
            })

            it('keeps the value when WebDriver Classic is enforced', async () => {
                const { alwaysMatch } = await sendCapabilities({
                    browserName: 'chrome',
                    unhandledPromptBehavior: 'dismiss and notify',
                    'wdio:enforceWebDriverClassic': true
                })
                expect(alwaysMatch.unhandledPromptBehavior).toBe('dismiss and notify')
            })
        })

        it('should handle sessionRequest error', async () => {
            const error = await startWebDriverSession({
                logLevel: 'warn',
                capabilities: {}
            }).catch((err) => err)
            expect(error.message).toContain('Invalid URL')
        })

        it('should reject vendor capabilities mixed with unknown keys', async () => {
            const params: RemoteConfig = {
                hostname: 'localhost',
                port: 4444,
                path: '/',
                protocol: 'http',
                logLevel: 'warn',
                capabilities: {
                    browserName: 'chrome',
                    'sauce:options': {},
                    // @ts-expect-error test invalid cap
                    platform: 'Windows',
                    // @ts-ignore test invalid cap
                    foo: 'bar'
                }
            }
            const err: Error = await startWebDriverSession(params).catch((err) => err)
            expect(err.message).toContain(
                'Invalid or unsupported WebDriver capabilities found ' +
                '("platform", "foo").'
            )
        })

        describe('overlapping capabilities normalization', () => {
            it('should remove duplicate keys from firstMatch when they match alwaysMatch', async () => {
                const params: RemoteConfig = {
                    hostname: 'localhost',
                    port: 4444,
                    path: '/',
                    protocol: 'http',
                    capabilities: {
                        alwaysMatch: {
                            browserName: 'chrome',
                            // @ts-expect-error test vendor cap
                            'requester:project-id': 'my-project',
                            'requester:project-branch-id': 'main'
                        },
                        firstMatch: [
                            {
                                browserName: 'chrome',
                                // @ts-expect-error test vendor cap
                                'requester:project-id': 'my-project',
                                'requester:project-branch-id': 'main'
                            }
                        ]
                    }
                }

                await startWebDriverSession(params)

                const body = mockedFetch.mock.calls[0]?.[1]?.body as string
                expect(body).toBeTruthy()
                const payload = JSON.parse(body)
                const am = payload.capabilities.alwaysMatch
                const fm0 = payload.capabilities.firstMatch[0]

                // Keys should remain in alwaysMatch
                expect(am.browserName).toBe('chrome')
                expect(am['requester:project-id']).toBe('my-project')
                expect(am['requester:project-branch-id']).toBe('main')

                // Keys should be removed from firstMatch to avoid overlap
                expect(fm0.browserName).toBeUndefined()
                expect(fm0['requester:project-id']).toBeUndefined()
                expect(fm0['requester:project-branch-id']).toBeUndefined()
            })

            it('should handle conflicting values by moving them to firstMatch', async () => {
                const params: RemoteConfig = {
                    hostname: 'localhost',
                    port: 4444,
                    path: '/',
                    protocol: 'http',
                    capabilities: {
                        alwaysMatch: {
                            browserName: 'chrome',
                            // @ts-expect-error test vendor cap
                            'my:option': 'default'
                        },
                        firstMatch: [
                            {
                                // @ts-expect-error test vendor cap
                                'my:option': 'special'
                            }
                        ]
                    }
                }

                await startWebDriverSession(params)

                const body = mockedFetch.mock.calls[0]?.[1]?.body as string
                expect(body).toBeTruthy()
                const payload = JSON.parse(body)

                // Conflicting key should be removed from alwaysMatch
                expect(payload.capabilities.alwaysMatch['my:option']).toBeUndefined()

                // Conflicting key should remain in firstMatch with its specific value
                expect(payload.capabilities.firstMatch[0]['my:option']).toBe('special')
            })

            it('should handle multiple firstMatch entries with conflicts', async () => {
                const params: RemoteConfig = {
                    hostname: 'localhost',
                    port: 4444,
                    path: '/',
                    protocol: 'http',
                    capabilities: {
                        alwaysMatch: {
                            browserName: 'chrome',
                            // @ts-expect-error test vendor cap
                            'my:option': 'default'
                        },
                        firstMatch: [
                            {
                                // @ts-expect-error test vendor cap
                                'my:option': 'option1'
                            },
                            {
                                // @ts-expect-error test vendor cap
                                'my:option': 'option2'
                            },
                            {}
                        ]
                    }
                }

                await startWebDriverSession(params)

                const body = mockedFetch.mock.calls[0]?.[1]?.body as string
                expect(body).toBeTruthy()
                const payload = JSON.parse(body)

                // Conflicting key should be removed from alwaysMatch
                expect(payload.capabilities.alwaysMatch['my:option']).toBeUndefined()

                // Each firstMatch should have the key with its specific value
                expect(payload.capabilities.firstMatch[0]['my:option']).toBe('option1')
                expect(payload.capabilities.firstMatch[1]['my:option']).toBe('option2')
                // Empty firstMatch should get the default value from alwaysMatch
                expect(payload.capabilities.firstMatch[2]['my:option']).toBe('default')
            })

            it('should handle complex object values when checking for conflicts', async () => {
                const params: RemoteConfig = {
                    hostname: 'localhost',
                    port: 4444,
                    path: '/',
                    protocol: 'http',
                    capabilities: {
                        alwaysMatch: {
                            browserName: 'chrome',
                            'goog:chromeOptions': {
                                args: ['--headless']
                            }
                        },
                        firstMatch: [
                            {
                                'goog:chromeOptions': {
                                    args: ['--headless']
                                }
                            }
                        ]
                    }
                }

                await startWebDriverSession(params)

                const body = mockedFetch.mock.calls[0]?.[1]?.body as string
                expect(body).toBeTruthy()
                const payload = JSON.parse(body)

                // Identical objects should be treated as non-conflicting
                expect(payload.capabilities.alwaysMatch['goog:chromeOptions']).toEqual({
                    args: ['--headless']
                })
                expect(payload.capabilities.firstMatch[0]['goog:chromeOptions']).toBeUndefined()
            })

            it('should detect structurally equal objects as conflicts', async () => {
                const params: RemoteConfig = {
                    hostname: 'localhost',
                    port: 4444,
                    path: '/',
                    protocol: 'http',
                    capabilities: {
                        alwaysMatch: {
                            browserName: 'chrome',
                            'goog:chromeOptions': {
                                args: ['--headless']
                            }
                        },
                        firstMatch: [
                            {
                                'goog:chromeOptions': {
                                    args: ['--headless', '--disable-gpu']
                                }
                            }
                        ]
                    }
                }

                await startWebDriverSession(params)

                const body = mockedFetch.mock.calls[0]?.[1]?.body as string
                expect(body).toBeTruthy()
                const payload = JSON.parse(body)

                // Different objects should be treated as conflicting
                expect(payload.capabilities.alwaysMatch['goog:chromeOptions']).toBeUndefined()
                expect(payload.capabilities.firstMatch[0]['goog:chromeOptions']).toEqual({
                    args: ['--headless', '--disable-gpu']
                })
            })

            it('should handle mixed scenarios with some overlapping and some unique keys', async () => {
                const params: RemoteConfig = {
                    hostname: 'localhost',
                    port: 4444,
                    path: '/',
                    protocol: 'http',
                    capabilities: {
                        alwaysMatch: {
                            browserName: 'chrome',
                            platformName: 'linux',
                            // @ts-expect-error test vendor cap
                            'my:sharedOption': 'value'
                        },
                        firstMatch: [
                            {
                                browserName: 'chrome',
                                // @ts-expect-error test vendor cap
                                'my:uniqueOption': 'special'
                            }
                        ]
                    }
                }

                await startWebDriverSession(params)

                const body = mockedFetch.mock.calls[0]?.[1]?.body as string
                expect(body).toBeTruthy()
                const payload = JSON.parse(body)

                // Non-conflicting keys should stay in alwaysMatch
                expect(payload.capabilities.alwaysMatch.platformName).toBe('linux')
                expect(payload.capabilities.alwaysMatch['my:sharedOption']).toBe('value')

                // Duplicate key should be removed from firstMatch
                expect(payload.capabilities.firstMatch[0].browserName).toBeUndefined()

                // Unique keys in firstMatch should remain
                expect(payload.capabilities.firstMatch[0]['my:uniqueOption']).toBe('special')
            })

            it('should handle empty firstMatch array', async () => {
                const params: RemoteConfig = {
                    hostname: 'localhost',
                    port: 4444,
                    path: '/',
                    protocol: 'http',
                    capabilities: {
                        alwaysMatch: {
                            browserName: 'chrome'
                        },
                        firstMatch: []
                    }
                }

                await startWebDriverSession(params)

                const body = mockedFetch.mock.calls[0]?.[1]?.body as string
                expect(body).toBeTruthy()
                const payload = JSON.parse(body)

                // alwaysMatch should remain unchanged
                expect(payload.capabilities.alwaysMatch.browserName).toBe('chrome')
                expect(payload.capabilities.firstMatch).toEqual([])
            })

            it('should handle vendor-specific capabilities when duplicated', async () => {
                const params: RemoteConfig = {
                    hostname: 'localhost',
                    port: 4444,
                    path: '/',
                    protocol: 'http',
                    capabilities: {
                        alwaysMatch: {
                            browserName: 'chrome',
                            'sauce:options': {
                                build: 'my-build'
                            }
                        },
                        firstMatch: [
                            {
                                'sauce:options': {
                                    build: 'my-build'
                                }
                            }
                        ]
                    }
                }

                await startWebDriverSession(params)

                const body = mockedFetch.mock.calls[0]?.[1]?.body as string
                expect(body).toBeTruthy()
                const payload = JSON.parse(body)

                // Vendor caps should stay in alwaysMatch (no conflict) and be removed from firstMatch
                expect(payload.capabilities.alwaysMatch['sauce:options']).toEqual({
                    build: 'my-build'
                })
                expect(payload.capabilities.firstMatch[0]['sauce:options']).toBeUndefined()
            })
        })
    })

    describe('validateCapabilities', () => {
        it('should throw an error if incognito is defined', () => {
            expect(() => {
                validateCapabilities({
                    browserName: 'chrome',
                    'goog:chromeOptions': {
                        args: ['--incognito']
                    }
                })
            }).toThrow('Please remove "incognito" from `"goog:chromeOptions".args`')
        })

        it('should throw an error if incognito is defined as string', () => {
            expect(() => {
                validateCapabilities({
                    browserName: 'chrome',
                    'goog:chromeOptions': {
                        args: ['incognito']
                    }
                })
            }).toThrow('Please remove "incognito" from `"goog:chromeOptions".args`')
        })

        it('should not throw an error if incognito is not defined', () => {
            expect(() => {
                validateCapabilities({
                    browserName: 'chrome'
                })
            }).not.toThrow()
        })
    })
})
