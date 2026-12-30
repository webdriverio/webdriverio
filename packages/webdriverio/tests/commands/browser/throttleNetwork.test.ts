import path from 'node:path'
import { describe, expect, test, beforeEach, vi } from 'vitest'
import puppeteer from 'puppeteer-core'

import { AsyncLocalStorage } from 'node:async_hooks'
import { remote } from '../../../src/index.js'
import { setParallelContextStore, getParallelContextStore } from '../../../src/session/context.js'

vi.mock('fetch')
vi.mock('puppeteer-core')
/**
 * Given that Puppeteer is not a direct dependency of this package, we can't mock
 * it and dynamically import it. Instead, we mock the "userImport" helper and make
 * it resolve to the mocked Puppeteer.
 */
vi.mock('@wdio/utils', async (origMod) => {
    const orig = await origMod() as any
    // resolve the mocked puppeteer-core
    const puppeteer = await import('puppeteer-core')
    return {
        ...orig,
        userImport: vi.fn().mockResolvedValue(puppeteer.default)
    }
})
vi.mock('@wdio/logger', () => import(path.join(process.cwd(), '__mocks__', '@wdio/logger')))

const noopParallelContextStore = getParallelContextStore()

// @ts-ignore mock feature
const cdpSession = new puppeteer.CDPSessionMock()

beforeEach(() => {
    vi.mocked(fetch).mockClear()
    cdpSession.send.mockClear()
})

test('should fail if wrong params applied', async () => {
    const browser = await remote({
        capabilities: {
            browserName: 'devtools'
        }
    })

    // @ts-expect-error wrong parameter
    let err: Error = await browser.throttleNetwork().catch((err: Error) => err)
    expect(err.message).toContain('Invalid parameter for "throttleNetwork"')
    // @ts-expect-error wrong parameter
    err = await browser.throttleNetwork(123).catch((err: Error) => err)
    expect(err.message).toContain('Invalid parameter for "throttleNetwork"')
    // @ts-expect-error wrong parameter
    err = await browser.throttleNetwork('FOOBAR').catch((err: Error) => err)
    expect(err.message).toContain('Invalid parameter for "throttleNetwork"')
})

test('should use WebDriver extension if run on Sauce', async () => {
    const browser = await remote({
        capabilities: {
            browserName: 'foobar',
            'sauce:options': {
                extendedDebugging: true
            }
        }
    })

    await browser.throttleNetwork('Regular3G')
    // @ts-expect-error mock implementation
    expect(vi.mocked(fetch).mock.calls[1][0].href)
        .toContain('/sauce/ondemand/throttle/network')
})

test('should allow to send strings as param', async () => {
    const browser = await remote({
        capabilities: {
            browserName: 'devtools'
        }
    })

    await browser.throttleNetwork('Regular3G')
    expect(cdpSession.send.mock.calls).toMatchSnapshot()
})

test('should allow to send objects as param', async () => {
    const browser = await remote({
        capabilities: {
            browserName: 'devtools'
        }
    })

    // @ts-expect-error wrong parameter
    await browser.throttleNetwork({ foo: 'bar' })
    expect(cdpSession.send).toBeCalledWith(
        'Network.emulateNetworkConditions',
        { foo: 'bar' })
})

test('should apply throttling to registered service workers', async () => {
    const browser = await remote({
        capabilities: {
            browserName: 'devtools'
        }
    })

    const serviceWorkerSession = { send: vi.fn() }
    const serviceWorkerTarget = {
        type: vi.fn().mockReturnValue('service_worker'),
        createCDPSession: vi.fn().mockResolvedValue(serviceWorkerSession)
    }
    /**
     * every connect call creates a new mock instance without a `connected`
     * flag, so pin `puppeteer.connect` to a single instance we control
     */
    const puppeteerMock = new (puppeteer as any).PuppeteerMock()
    puppeteerMock.targets = vi.fn().mockReturnValue([serviceWorkerTarget])
    vi.mocked(puppeteer.connect).mockResolvedValue(puppeteerMock)

    await browser.throttleNetwork('offline')

    expect(serviceWorkerTarget.createCDPSession).toBeCalledTimes(1)
    expect(serviceWorkerSession.send).toBeCalledWith('Network.enable')
    expect(serviceWorkerSession.send).toBeCalledWith('Network.emulateNetworkConditions', {
        offline: true,
        downloadThroughput: 0,
        uploadThroughput: 0,
        latency: 1
    })
})

describe('sessions', () => {
    const createTarget = (type: string) => {
        const sessions: { send: ReturnType<typeof vi.fn> }[] = []
        return {
            sessions,
            type: vi.fn().mockReturnValue(type),
            createCDPSession: vi.fn().mockImplementation(async () => {
                const session = { send: vi.fn() }
                sessions.push(session)
                return session
            })
        }
    }

    const startBrowser = async (pageTarget: object, serviceWorkerTarget: object) => {
        const puppeteerMock = new (puppeteer as any).PuppeteerMock()
        puppeteerMock.pages = vi.fn().mockResolvedValue([{ target: () => pageTarget }])
        puppeteerMock.targets = vi.fn().mockReturnValue([pageTarget, serviceWorkerTarget])
        vi.mocked(puppeteer.connect).mockResolvedValue(puppeteerMock)
        return remote({
            capabilities: {
                browserName: 'devtools'
            }
        })
    }

    const getOfflineValues = (session: { send: ReturnType<typeof vi.fn> }) => session.send.mock.calls
        .filter(([method]) => method === 'Network.emulateNetworkConditions')
        .map(([, params]) => params.offline)

    test('should send later conditions on the same sessions so that they replace the earlier ones', async () => {
        const targets = [createTarget('page'), createTarget('service_worker')] as const
        const browser = await startBrowser(...targets)

        await browser.throttleNetwork('offline')
        await browser.throttleNetwork('online')

        for (const { sessions } of targets) {
            expect(sessions).toHaveLength(1)
            expect(getOfflineValues(sessions[0])).toEqual([true, false])
        }
    })

    test('should share the sessions between calls at the same time', async () => {
        const targets = [createTarget('page'), createTarget('service_worker')] as const
        const browser = await startBrowser(...targets)

        await Promise.all([browser.throttleNetwork('offline'), browser.throttleNetwork('offline')])
        await browser.throttleNetwork('online')

        for (const { sessions } of targets) {
            expect(sessions).toHaveLength(1)
            expect(getOfflineValues(sessions[0])).toEqual([true, true, false])
        }
    })

    test('should open a new session if an earlier one could not be created', async () => {
        const pageTarget = createTarget('page')
        pageTarget.createCDPSession.mockRejectedValueOnce(new Error('ups'))
        const browser = await startBrowser(pageTarget, createTarget('service_worker'))

        await expect(browser.throttleNetwork('offline')).rejects.toThrow('ups')
        await browser.throttleNetwork('offline')

        expect(pageTarget.sessions).toHaveLength(1)
        expect(getOfflineValues(pageTarget.sessions[0])).toEqual([true])
    })
})

test('should not touch sessions of non service worker targets', async () => {
    const browser = await remote({
        capabilities: {
            browserName: 'devtools'
        }
    })

    const otherSession = { send: vi.fn() }
    const otherTarget = {
        type: vi.fn().mockReturnValue('iframe'),
        createCDPSession: vi.fn().mockResolvedValue(otherSession)
    }
    const puppeteerMock = new (puppeteer as any).PuppeteerMock()
    puppeteerMock.targets = vi.fn().mockReturnValue([otherTarget])
    vi.mocked(puppeteer.connect).mockResolvedValue(puppeteerMock)

    await browser.throttleNetwork('offline')

    expect(otherTarget.createCDPSession).not.toBeCalled()
    expect(otherSession.send).not.toBeCalled()
})

test('should throw inside a parallel test scope and not touch the first tab', async () => {
    const browser = await remote({
        capabilities: {
            browserName: 'devtools'
        }
    })
    const store = new AsyncLocalStorage<string>()
    setParallelContextStore(store)
    try {
        await expect(store.run('ctx-1', () => browser.throttleNetwork('Regular3G'))).rejects.toThrow(
            '"throttleNetwork" is not supported inside parallel mode tests because it targets the whole browser'
        )
        expect(cdpSession.send).not.toHaveBeenCalled()
    } finally {
        setParallelContextStore(noopParallelContextStore)
    }
})
