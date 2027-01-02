import fsp from 'node:fs/promises'
import cp from 'node:child_process'
import fs from 'node:fs'
import http from 'node:http'
import os from 'node:os'
import path from 'node:path'
import { describe, it, expect, vi, beforeEach, afterEach, type Mock } from 'vitest'

import readline from 'node:readline'
import { start as startSafaridriver } from 'safaridriver'
import { start as startGeckodriver } from 'geckodriver'
import { start as startEdgedriver, download as downloadEdgedriver } from 'edgedriver'
import { install, canDownload, resolveBuildId } from '@puppeteer/browsers'

import { startWebDriver } from '../../src/node/index.js'
import { waitForPort } from '../../src/node/waitForPort.js'
import { DEFAULT_EDGEDRIVER_CDN_URL, setupChromedriver, setupEdgedriver } from '../../src/node/utils.js'
import { SUPPORTED_BROWSERNAMES } from '../../src/constants.js'

vi.mock('node:readline', () => ({
    default: { createInterface: vi.fn().mockReturnValue({ on: vi.fn() }) }
}))

vi.mock('node:fs/promises', () => ({
    default: {
        access: vi.fn().mockRejectedValue(new Error('boom')),
        mkdir: vi.fn()
    }
}))

vi.mock('node:fs', () => ({
    default: {
        createWriteStream: vi.fn(),
        openSync: vi.fn().mockReturnValue(42),
        closeSync: vi.fn()
    }
}))

vi.mock('node:os', async (origMod) => {
    const actual = await origMod<any>()
    const platformMock = vi.fn().mockReturnValue('linux')

    return {
        default: {
            ...actual,
            platform: platformMock,
            __setPlatform: (val: string) => platformMock.mockReturnValue(val)
        }
    }
})

vi.mock('node:child_process', () => ({
    default: {
        spawn: vi.fn().mockReturnValue({
            stdout: { pipe: vi.fn().mockReturnValue({ on: vi.fn() }) },
            stderr: { pipe: vi.fn().mockReturnValue({ on: vi.fn() }) }
        }),
        execSync: vi.fn().mockReturnValue(Buffer.from('115.0.5790.171'))
    }
}))

vi.mock('@wdio/logger', () => import(path.join(process.cwd(), '__mocks__', '@wdio/logger')))
const { logMock } = await import(path.join(process.cwd(), '__mocks__', '@wdio/logger')) as { logMock: Record<string, Mock> }
vi.mock('webdriver', () => ({ default: 'webdriver package' }))
vi.mock('safaridriver', () => ({
    start: vi.fn().mockReturnValue({
        stdout: { pipe: vi.fn().mockReturnValue({ on: vi.fn() }) },
        stderr: { pipe: vi.fn().mockReturnValue({ on: vi.fn() }) }
    })
}))
vi.mock('edgedriver', () => ({
    download: vi.fn().mockResolvedValue('/foo/bar/edgedriver'),
    start: vi.fn().mockResolvedValue('edgedriver'),
    findEdgePath: vi.fn().mockReturnValue('/foo/bar/executable')
}))
vi.mock('geckodriver', () => ({ start: vi.fn().mockResolvedValue('geckodriver') }))
vi.mock('../../src/node/waitForPort.js', () => ({ waitForPort: vi.fn().mockResolvedValue(true) }))
vi.mock('get-port', () => ({ default: vi.fn().mockResolvedValue(1234) }))

vi.mock('@puppeteer/browsers', () => ({
    Browser: { CHROME: 'chrome', CHROMEDRIVER: 'chromedriver' },
    ChromeReleaseChannel: { STABLE: 'stable' },
    BrowserPlatform: { LINUX: 'linux', LINUX_ARM: 'linux_arm', MAC: 'mac', MAC_ARM: 'mac_arm', WIN32: 'win32', WIN64: 'win64' },
    detectBrowserPlatform: vi.fn().mockReturnValue('mac_arm'),
    resolveBuildId: vi.fn().mockReturnValue('115.0.5790.171'),
    canDownload: vi.fn().mockResolvedValue(true),
    computeExecutablePath: vi.fn().mockReturnValue('/foo/bar/executable'),
    getInstalledBrowsers: vi.fn().mockResolvedValue([]),
    install: vi.fn().mockResolvedValue({})
}))

/**
 * the atomic install has its own tests (`atomicInstall.test.ts`) on real files
 */
vi.mock('../../src/node/atomicInstall.js', () => ({
    installAtomically: vi.fn(async (target: { cacheDir: string, executablePath: string }, install: (cacheDir: string) => Promise<void>) => {
        await install(target.cacheDir)
        return target.executablePath
    })
}))

vi.mock('../../src/node/utils.js', async (actualMod) => ({
    ...(await actualMod() as any),
    setupPuppeteerBrowser: vi.fn().mockResolvedValue({
        executablePath: '/path/to/browser',
        browserVersion: '1.2.3'
    })
}))

describe('startWebDriver', () => {
    const WDIO_SKIP_DRIVER_SETUP = process.env.WDIO_SKIP_DRIVER_SETUP
    const EDGEDRIVER_CDNURL = process.env.EDGEDRIVER_CDNURL
    const CHROMEDRIVER_CDNURL = process.env.CHROMEDRIVER_CDNURL
    beforeEach(() => {
        delete process.env.WDIO_SKIP_DRIVER_SETUP
        delete process.env.EDGEDRIVER_CDNURL
        delete process.env.CHROMEDRIVER_CDNURL
        vi.stubEnv('WAYLAND_DISPLAY', undefined)
        vi.mocked(canDownload).mockClear()
        /**
         * reset rather than clear so that a test which makes the install fail can
         * never leak its rejection into the tests that run after it
         */
        vi.mocked(install).mockReset()
        vi.mocked(install).mockResolvedValue({} as never)
        vi.mocked(resolveBuildId).mockReset()
        vi.mocked(resolveBuildId).mockReturnValue('115.0.5790.171')
        vi.mocked(logMock.error).mockClear()
        vi.mocked(logMock.warn).mockClear()
        vi.mocked(fsp.access).mockClear()
        vi.mocked(fsp.mkdir).mockClear()
        vi.mocked(cp.spawn).mockClear()
        vi.mocked(startGeckodriver).mockClear()
        vi.mocked(startEdgedriver).mockClear()
        vi.mocked(downloadEdgedriver).mockClear()
        vi.mocked(fs.createWriteStream).mockClear()
    })

    afterEach(() => {
        vi.unstubAllEnvs()
        process.env.WDIO_SKIP_DRIVER_SETUP = WDIO_SKIP_DRIVER_SETUP
        if (EDGEDRIVER_CDNURL) {
            process.env.EDGEDRIVER_CDNURL = EDGEDRIVER_CDNURL
        } else {
            delete process.env.EDGEDRIVER_CDNURL
        }
        if (CHROMEDRIVER_CDNURL !== undefined) {
            process.env.CHROMEDRIVER_CDNURL = CHROMEDRIVER_CDNURL
        } else {
            delete process.env.CHROMEDRIVER_CDNURL
        }
    })

    it('should start safari driver', async () => {
        const params = {
            capabilities: {
                browserName: 'safari',
                'wdio:safaridriverOptions': { foo: 'bar' }
            } as any
        }
        await expect(startWebDriver(params)).resolves.toEqual(expect.objectContaining({
            stdout: expect.any(Object),
            stderr: expect.any(Object)
        }))
        await expect(params).toEqual({
            hostname: 'localhost',
            port: 1234,
            capabilities: {
                browserName: 'safari',
                'wdio:safaridriverOptions': {
                    foo: 'bar'
                },
            }
        })
        expect(startSafaridriver).toBeCalledTimes(1)
        expect(startSafaridriver).toBeCalledWith({
            port: 1234,
            foo: 'bar',
            useTechnologyPreview: false
        })
        expect(readline.createInterface).toBeCalledTimes(2)
    })

    it('should start firefox driver', async () => {
        const params = {
            capabilities: {
                browserName: 'firefox',
                'wdio:geckodriverOptions': { foo: 'bar' }
            } as any
        }
        await expect(startWebDriver(params)).resolves.toBe('geckodriver')
        expect(params).toEqual({
            hostname: 'localhost',
            port: 1234,
            capabilities: {
                browserName: 'firefox',
                'moz:firefoxOptions': {
                    binary: '/path/to/browser'
                },
                'wdio:geckodriverOptions': {
                    foo: 'bar'
                },
            }
        })
        expect(startGeckodriver).toBeCalledTimes(1)
        expect(startGeckodriver).toBeCalledWith({
            port: 1234,
            foo: 'bar',
            cacheDir: expect.any(String),
            allowHosts: ['localhost'],
        })
    })

    describe('Firefox profiles on a Windows runner of GitHub Actions', () => {
        const setPlatform = (os as unknown as { __setPlatform: (val: string) => void }).__setPlatform
        const runnerTemp = process.env.RUNNER_TEMP
        const start = async (capabilities: WebdriverIO.Capabilities) => {
            vi.mocked(startGeckodriver).mockClear()
            await startWebDriver({ capabilities: { browserName: 'firefox', ...capabilities } } as never)
            return vi.mocked(startGeckodriver).mock.calls[0][0]
        }
        beforeEach(() => {
            vi.mocked(logMock.info).mockClear()
            setPlatform('win32')
            process.env.RUNNER_TEMP = 'D:\\a\\_temp'
        })
        afterEach(() => {
            setPlatform('linux')
            if (runnerTemp === undefined) {
                delete process.env.RUNNER_TEMP
            } else {
                process.env.RUNNER_TEMP = runnerTemp
            }
        })

        it('creates them in RUNNER_TEMP and says so one time', async () => {
            expect((await start({})).profileRoot).toBe('D:\\a\\_temp')
            expect((await start({})).profileRoot).toBe('D:\\a\\_temp')
            const said = vi.mocked(logMock.info).mock.calls.filter(([message]) => String(message).includes('RUNNER_TEMP'))
            expect(said).toEqual([["Create the Firefox profiles in RUNNER_TEMP (D:\\a\\_temp). To keep the default folder, set 'wdio:geckodriverOptions': { profileRoot: os.tmpdir() }"]])
        })

        it('also with a custom driver binary', async () => {
            const options = await start({ 'wdio:geckodriverOptions': { binary: '/path/to/geckodriver' } })
            expect(options).toEqual(expect.objectContaining({ profileRoot: 'D:\\a\\_temp', customGeckoDriverPath: '/path/to/geckodriver' }))
        })

        it('keeps the folder of the user', async () => {
            const capabilities = { 'wdio:geckodriverOptions': { profileRoot: 'C:\\Temp' } }
            expect((await start(capabilities)).profileRoot).toBe('C:\\Temp')
            expect(capabilities['wdio:geckodriverOptions']).toEqual({ profileRoot: 'C:\\Temp' })
            expect(logMock.info).not.toHaveBeenCalledWith(expect.stringContaining('RUNNER_TEMP'))
        })

        it('does not set it outside of GitHub Actions, on other platforms, or for Firefox on Android', async () => {
            delete process.env.RUNNER_TEMP
            expect((await start({})).profileRoot).toBe(undefined)
            process.env.RUNNER_TEMP = 'D:\\a\\_temp'
            expect((await start({ 'moz:firefoxOptions': { androidPackage: 'org.mozilla.firefox' } })).profileRoot).toBe(undefined)
            for (const platform of ['linux', 'darwin']) {
                setPlatform(platform)
                expect((await start({})).profileRoot).toBe(undefined)
            }
        })
    })

    it('should start edge driver', async () => {
        process.env.EDGEDRIVER_CDNURL = 'https://msedgedriver.azureedge.net'
        const options = {
            capabilities: {
                browserName: 'edge',
                'wdio:edgedriverOptions': { foo: 'bar' }
            } as any
        }
        await expect(startWebDriver(options)).resolves.toBe('edgedriver')
        expect(options).toEqual({
            hostname: 'localhost',
            port: 1234,
            capabilities: {
                browserName: 'MicrosoftEdge',
                'wdio:edgedriverOptions': {
                    foo: 'bar'
                },
                'ms:edgeOptions': {
                    binary: '/foo/bar/executable'
                }
            }
        })
        expect(startEdgedriver).toBeCalledTimes(1)
        expect(startEdgedriver).toBeCalledWith({
            foo: 'bar',
            port: 1234,
            cacheDir: expect.any(String),
            allowedIps: ['0.0.0.0'],
        })
        expect(process.env.EDGEDRIVER_CDNURL).toBe(DEFAULT_EDGEDRIVER_CDN_URL)
        expect(options.capabilities.browserName).toBe('MicrosoftEdge')
    })

    it('should set the supported edge driver CDN before downloading edge driver', async () => {
        await expect(setupEdgedriver('/foo/bar/cache', '148.0.3967.96')).resolves.toBe('/foo/bar/edgedriver')
        expect(downloadEdgedriver).toBeCalledWith('148.0.3967.96', '/foo/bar/cache')
        expect(process.env.EDGEDRIVER_CDNURL).toBe(DEFAULT_EDGEDRIVER_CDN_URL)
    })

    it('should replace the deprecated edge driver CDN before downloading edge driver', async () => {
        process.env.EDGEDRIVER_CDNURL = 'https://msedgedriver.azureedge.net/'
        await expect(setupEdgedriver('/foo/bar/cache', '148.0.3967.96')).resolves.toBe('/foo/bar/edgedriver')
        expect(downloadEdgedriver).toBeCalledWith('148.0.3967.96', '/foo/bar/cache')
        expect(process.env.EDGEDRIVER_CDNURL).toBe(DEFAULT_EDGEDRIVER_CDN_URL)
    })

    it('should start chrome driver', async () => {
        const options = {
            capabilities: {
                browserName: 'chrome',
                'wdio:chromedriverOptions': { foo: 'bar' }
            } as any
        }
        const res = await startWebDriver(options)
        expect(Boolean(res?.stdout)).toBe(true)
        expect(options).toEqual({
            hostname: 'localhost',
            port: 1234,
            capabilities: {
                browserName: 'chrome',
                'goog:chromeOptions': {
                    binary: expect.any(String),
                    prefs: { 'profile.password_manager_leak_detection': false }
                },
                'wdio:chromedriverOptions': {
                    allowedIps: ['0.0.0.0'],
                    allowedOrigins: ['*'],
                    'foo': 'bar',
                },
            }
        })
        expect(fsp.access).toBeCalledTimes(1)
        expect(cp.spawn).toBeCalledTimes(1)
        expect(cp.spawn).toBeCalledWith(
            '/foo/bar/executable',
            ['--port=1234', '--foo=bar', '--allowed-origins=*', '--allowed-ips=0.0.0.0'],
            expect.objectContaining({
                env: expect.objectContaining({
                    NODE_OPTIONS: ''
                })
            })
        )
    })

    it('should retry Chromedriver spawn on EBUSY', async () => {
        const busy = Object.assign(new Error('spawn EBUSY'), { code: 'EBUSY', errno: -4082, syscall: 'spawn' })
        const child = {
            stdout: { pipe: vi.fn().mockReturnValue({ on: vi.fn() }) },
            stderr: { pipe: vi.fn().mockReturnValue({ on: vi.fn() }) }
        }
        vi.mocked(cp.spawn)
            .mockImplementationOnce(() => { throw busy })
            .mockImplementationOnce(() => { throw busy })
            .mockImplementationOnce(() => child as never)

        const options = {
            capabilities: {
                browserName: 'chrome',
                'wdio:chromedriverOptions': { foo: 'bar' }
            } as any
        }
        const res = await startWebDriver(options)
        expect(Boolean(res?.stdout)).toBe(true)
        expect(cp.spawn).toBeCalledTimes(3)
        expect(logMock.warn).toHaveBeenCalled()
    })

    it('downloads Chromedriver once when the same build is set up together', async () => {
        let started = 0
        let release!: () => void
        const gate = new Promise<void>((resolve) => {
            release = resolve
        })
        vi.mocked(install).mockImplementation(() => {
            started += 1
            return gate.then(() => ({} as never))
        })

        const pending = Promise.all([
            setupChromedriver('/foo/bar/cache', '115.0.5790.171'),
            setupChromedriver('/foo/bar/cache', '115.0.5790.171')
        ])
        await vi.waitFor(() => {
            expect(started).toBe(1)
        })
        release()
        await pending
        expect(install).toHaveBeenCalledTimes(1)
    })

    it('still downloads a different requested Chromedriver version', async () => {
        /**
         * Sharing is keyed on the resolved build, not the raw request. These two
         * versions resolve to different builds, so each one is installed.
         */
        vi.mocked(resolveBuildId).mockImplementation((_browser, _platform, version) => version)
        await Promise.all([
            setupChromedriver('/foo/bar/cache', '115.0.5790.171'),
            setupChromedriver('/foo/bar/cache', '120.0.0.0')
        ])
        expect(install).toHaveBeenCalledTimes(2)
    })

    it('should download Chromedriver from the default CDN if no custom one is set', async () => {
        await setupChromedriver('/foo/bar/cache', '115.0.5790.171')
        expect(canDownload).toBeCalledWith(expect.objectContaining({ baseUrl: undefined }))
        expect(install).toBeCalledWith(expect.objectContaining({ baseUrl: undefined }))
    })

    it('should download Chromedriver from a custom CDN if CHROMEDRIVER_CDNURL is set', async () => {
        process.env.CHROMEDRIVER_CDNURL = 'https://artifactory.company.com/chrome-for-testing'
        await setupChromedriver('/foo/bar/cache', '115.0.5790.171')
        expect(canDownload).toBeCalledWith(expect.objectContaining({
            baseUrl: 'https://artifactory.company.com/chrome-for-testing'
        }))
        expect(install).toBeCalledWith(expect.objectContaining({
            baseUrl: 'https://artifactory.company.com/chrome-for-testing'
        }))
    })

    it.each(['', '   ', '\n'])('should ignore a blank CHROMEDRIVER_CDNURL (%j)', async (value) => {
        /**
         * an empty variable in a CI config must fall back to the default CDN
         * instead of building an invalid url
         */
        process.env.CHROMEDRIVER_CDNURL = value
        await setupChromedriver('/foo/bar/cache', '115.0.5790.171')
        expect(canDownload).toBeCalledWith(expect.objectContaining({ baseUrl: undefined }))
        expect(install).toBeCalledWith(expect.objectContaining({ baseUrl: undefined }))
    })

    it('should strip trailing slashes from CHROMEDRIVER_CDNURL', async () => {
        process.env.CHROMEDRIVER_CDNURL = 'https://artifactory.company.com/chrome-for-testing//'
        await setupChromedriver('/foo/bar/cache', '115.0.5790.171')
        expect(install).toBeCalledWith(expect.objectContaining({
            baseUrl: 'https://artifactory.company.com/chrome-for-testing'
        }))
    })

    it('should redact credentials of any length', async () => {
        /**
         * registry tokens are routinely longer than a few hundred characters, so
         * the userinfo part must not be capped or a long token would survive
         */
        const token = 'T'.repeat(513)
        process.env.CHROMEDRIVER_CDNURL = `https://svc-ci:${token}@artifactory.company.com/chrome-for-testing`
        vi.mocked(install).mockRejectedValueOnce(new Error(
            `Download failed: server returned code 403. URL: https://svc-ci:${token}@artifactory.company.com/chrome-for-testing/115.0.5790.171/win64/chromedriver-win64.zip`
        ))

        await setupChromedriver('/foo/bar/cache', '115.0.5790.171')

        const loggedError = vi.mocked(logMock.error).mock.calls.at(-1)?.[0] as string
        expect(loggedError).not.toContain(token)
        expect(loggedError).not.toContain('svc-ci')
        expect(loggedError).not.toContain('@artifactory.company.com')
        /**
         * only the scheme and everything from the host onwards may remain
         */
        expect(loggedError).toContain('https://artifactory.company.com/chrome-for-testing/115.0.5790.171/win64/chromedriver-win64.zip')
    })

    it.each([
        ['an access token', 'https://artifactory.company.com/cft?access_token=s3cr3t-token'],
        ['a signed url signature', 'https://acct.blob.core.windows.net/cft?sv=2022-11-02&sig=s3cr3t-token']
    ])('should redact a credential passed in the query string (%s)', async (_name, url) => {
        /**
         * a registry url can carry its credential in the query rather than in the
         * userinfo, and such a url always fails the download because the driver path
         * ends up inside the query string - so this path is hit every time
         */
        process.env.CHROMEDRIVER_CDNURL = url
        vi.mocked(install).mockRejectedValueOnce(new Error(
            `Download failed: server returned code 403. URL: ${url}/115.0.5790.171/win64/chromedriver-win64.zip`
        ))

        await setupChromedriver('/foo/bar/cache', '115.0.5790.171')

        const loggedError = vi.mocked(logMock.error).mock.calls.at(-1)?.[0] as string
        expect(loggedError).not.toContain('s3cr3t-token')
        expect(loggedError).toContain('[redacted]')
        /**
         * the serialized options must stay parseable - the redaction must not eat
         * the rest of the JSON after the url
         */
        expect(loggedError).toContain('"cacheDir"')
    })

    it('should redact a password that itself contains an @', async () => {
        /**
         * url parsers split userinfo at the *last* `@`, so `pa@ss` is a valid
         * password and the redaction has to consume all of it, not stop at the first
         */
        const url = 'https://svc-ci:pa@ss@artifactory.company.com/chrome-for-testing'
        process.env.CHROMEDRIVER_CDNURL = url
        vi.mocked(install).mockRejectedValueOnce(new Error(
            `Download failed: server returned code 403. URL: ${url}/115.0.5790.171/win64/chromedriver-win64.zip`
        ))

        await setupChromedriver('/foo/bar/cache', '115.0.5790.171')

        const loggedError = vi.mocked(logMock.error).mock.calls.at(-1)?.[0] as string
        expect(loggedError).not.toContain('pa@ss')
        expect(loggedError).not.toContain('ss@artifactory')
        expect(loggedError).not.toContain('svc-ci')
        expect(loggedError).toContain('https://artifactory.company.com/chrome-for-testing')
    })

    it('should not leak CHROMEDRIVER_CDNURL credentials when a download fails', async () => {
        process.env.CHROMEDRIVER_CDNURL = 'https://svc-ci:s3cr3t-token@artifactory.company.com/chrome-for-testing'
        /**
         * `@puppeteer/browsers` embeds the full download url in its error message,
         * so the credentials reach us through the error as well as through the options
         */
        vi.mocked(install).mockRejectedValueOnce(new Error(
            'Download failed: server returned code 403. URL: https://svc-ci:s3cr3t-token@artifactory.company.com/chrome-for-testing/115.0.5790.171/mac-arm64/chromedriver-mac-arm64.zip'
        ))

        await setupChromedriver('/foo/bar/cache', '115.0.5790.171')

        const loggedError = vi.mocked(logMock.error).mock.calls.at(-1)?.[0] as string
        expect(loggedError).toContain('Failed downloading chromedriver')
        expect(loggedError).not.toContain('s3cr3t-token')
        expect(loggedError).not.toContain('svc-ci')
        expect(loggedError).toContain('https://artifactory.company.com/chrome-for-testing')

        /**
         * the download itself must still use the credentials
         */
        expect(install).toBeCalledWith(expect.objectContaining({
            baseUrl: 'https://svc-ci:s3cr3t-token@artifactory.company.com/chrome-for-testing'
        }))
    })

    it('should leave urls without credentials untouched when a download fails', async () => {
        /**
         * the redaction runs on every failed install, also for users that never set a
         * custom CDN, so an `@` that is part of a path must survive. A query string is
         * dropped on purpose - it can carry a token - but the host and path it belongs
         * to stay readable so the failure is still diagnosable.
         */
        vi.mocked(install).mockRejectedValueOnce(new Error(
            'Download failed: server returned code 500. URL: https://storage.googleapis.com/cft?build=115@rev + https://registry.corp/npm/@scope/pkg'
        ))

        await setupChromedriver('/foo/bar/cache', '115.0.5790.171')

        const loggedError = vi.mocked(logMock.error).mock.calls.at(-1)?.[0] as string
        expect(loggedError).toContain('https://storage.googleapis.com/cft?[redacted]')
        expect(loggedError).toContain('https://registry.corp/npm/@scope/pkg')
    })

    it.each([
        ['a plain object', { code: 'ECONNRESET' }, '{"code":"ECONNRESET"}'],
        ['a string', 'ECONNRESET', 'ECONNRESET'],
        ['null', null, 'null'],
        ['undefined', undefined, 'undefined']
    ])('should describe an install rejection that is %s', async (_name, rejection, expected) => {
        /**
         * a rejection is not guaranteed to be an Error: neither assigning to
         * `message` nor `new Error(obj)` is safe, and the reason has to survive
         * into the thrown error rather than becoming `[object Object]`
         */
        vi.mocked(install).mockRejectedValue(rejection as never)

        const err = await setupChromedriver('/foo/bar/cache', '115.0.5790.171').catch((e: Error) => e) as Error

        expect(err).toBeInstanceOf(Error)
        expect(err.message).toContain('Failed downloading chromedriver')
        expect(err.message).toContain(expected)
        expect(err.message).not.toContain('[object Object]')
        expect(err.message).not.toContain('Cannot read properties')
    })

    it('should redact a large message without stalling', async () => {
        /**
         * an unbounded scheme quantifier backtracks quadratically, which turned a
         * 200kb message into a ~48s stall inside the error handler
         */
        const huge = `${'a'.repeat(200_000)}://${'b'.repeat(200_000)}`
        vi.mocked(install).mockRejectedValueOnce(new Error(huge))

        const start = Date.now()
        await setupChromedriver('/foo/bar/cache', '115.0.5790.171')
        expect(Date.now() - start).toBeLessThan(2_000)
    })

    it('should not leak CHROMEDRIVER_CDNURL credentials in the thrown error when the retry fails', async () => {
        process.env.CHROMEDRIVER_CDNURL = 'https://svc-ci:s3cr3t-token@artifactory.company.com/chrome-for-testing'
        vi.mocked(install).mockRejectedValue(new Error(
            'Download failed: server returned code 403. URL: https://svc-ci:s3cr3t-token@artifactory.company.com/chrome-for-testing/115.0.5790.171/mac-arm64/chromedriver-mac-arm64.zip'
        ))

        const err = await setupChromedriver('/foo/bar/cache', '115.0.5790.171').catch((e: Error) => e) as Error

        expect(err).toBeInstanceOf(Error)
        expect(err.message).not.toContain('s3cr3t-token')
        expect(err.message).not.toContain('svc-ci')
    })

    it('should start driver with no prefs if debuggerAddress is set', async () => {
        const options = {
            capabilities: {
                browserName: 'chrome',
                'goog:chromeOptions': { debuggerAddress: 'localhost:9222' }
            } as any
        }
        const res = await startWebDriver(options)
        expect(Boolean(res?.stdout)).toBe(true)
        expect(options).toEqual({
            hostname: 'localhost',
            port: 1234,
            capabilities: {
                browserName: 'chrome',
                'goog:chromeOptions': {
                    // no prefs should be set in this case
                    binary: expect.any(String),
                    debuggerAddress: 'localhost:9222'
                }
            }
        })
    })

    it('should start no driver or download chrome if binaries are defined', async () => {
        const options = {
            capabilities: {
                browserName: 'chrome',
                'wdio:chromedriverOptions': { binary: '/my/chromedriver' },
                'goog:chromeOptions': { binary: '/my/chrome' }
            } as any
        }
        const res = await startWebDriver(options)
        expect(Boolean(res?.stdout)).toBe(true)
        expect(options).toEqual({
            hostname: 'localhost',
            port: 1234,
            capabilities: {
                browserName: 'chrome',
                'goog:chromeOptions': {
                    binary: '/my/chrome',
                    prefs: { 'profile.password_manager_leak_detection': false }
                },
                'wdio:chromedriverOptions': {
                    allowedIps: ['0.0.0.0'],
                    allowedOrigins: ['*'],
                    binary: '/my/chromedriver'
                },
            }
        })
        expect(cp.spawn).toBeCalledTimes(1)
        expect(cp.spawn).toBeCalledWith(
            '/my/chromedriver',
            ['--port=1234', '--binary=/my/chromedriver', '--allowed-origins=*', '--allowed-ips=0.0.0.0'],
            expect.objectContaining({
                env: expect.objectContaining({
                    NODE_OPTIONS: ''
                })
            })
        )
    })

    it('should start no driver or download geckodriver if binaries are defined', async () => {
        const options = {
            capabilities: {
                browserName: 'firefox',
                'wdio:geckodriverOptions': { binary: '/my/geckodriver' },
                'moz:firefoxOptions': { binary: '/my/firefox' }
            } as any
        }
        const res = await startWebDriver(options)
        expect(res).toBe('geckodriver')
        expect(startGeckodriver).toBeCalledWith({
            cacheDir: expect.any(String),
            allowHosts: ['localhost'],
            customGeckoDriverPath: '/my/geckodriver',
            port: 1234
        })
    })

    it('should start no driver or download edgedriver if binaries are defined', async () => {
        const options = {
            capabilities: {
                browserName: 'edge',
                'wdio:edgedriverOptions': { binary: '/my/edgedriver' },
                'ms:edgeOptions': { binary: '/my/edge' }
            } as any
        }
        const res = await startWebDriver(options)
        expect(res).toBe('edgedriver')
        expect(startEdgedriver).toBeCalledWith({
            cacheDir: expect.any(String),
            allowedIps: ['0.0.0.0'],
            customEdgeDriverPath: '/my/edgedriver',
            port: 1234
        })
    })

    it('should not fail if the driver does not accept connections in time', async () => {
        const options = {
            capabilities: {
                browserName: 'chrome',
                'wdio:chromedriverOptions': { foo: 'bar' }
            } as any
        }
        vi.mocked(waitForPort).mockResolvedValueOnce(false)
        await expect(startWebDriver(options)).resolves.toBeDefined()
        expect(waitForPort).toBeCalledWith(1234, expect.objectContaining({ timeout: 10 * 1000 }))
    })

    it('should install Chromedriver for the resolved build id', async () => {
        const options = {
            capabilities: {
                browserName: 'chrome',
                browserVersion: '115.0.5790.171',
                'wdio:chromedriverOptions': { foo: 'bar' }
            } as any
        }
        vi.mocked(install)
            .mockResolvedValueOnce({} as any)
            .mockResolvedValue({} as any)
        await startWebDriver(options)
        expect(install).toBeCalledTimes(1)
        expect(install).toBeCalledWith(expect.objectContaining({
            buildId: '115.0.5790.171',
            browser: 'chromedriver'
        }))
    })

    it('should name the custom CDN when the driver could not be found there', async () => {
        process.env.CHROMEDRIVER_CDNURL = 'https://svc-ci:s3cr3t-token@artifactory.company.com/chrome-for-testing'
        vi.mocked(canDownload).mockResolvedValueOnce(false)

        await setupChromedriver('/foo/bar/cache', '115.0.5790.171')

        const warning = vi.mocked(logMock.warn).mock.calls.at(-1)?.[0] as string
        expect(warning).toContain('CHROMEDRIVER_CDNURL')
        expect(warning).toContain('https://artifactory.company.com/chrome-for-testing')
        expect(warning).not.toContain('s3cr3t-token')

        /**
         * the known good version has to come from the mirror as well, otherwise the
         * fallback would quietly download from the public CDN
         */
        expect(install).toBeCalledWith(expect.objectContaining({
            baseUrl: 'https://svc-ci:s3cr3t-token@artifactory.company.com/chrome-for-testing'
        }))
    })

    it('should not mention a custom CDN when none is configured', async () => {
        vi.mocked(canDownload).mockResolvedValueOnce(false)

        await setupChromedriver('/foo/bar/cache', '115.0.5790.171')

        const warning = vi.mocked(logMock.warn).mock.calls.at(-1)?.[0] as string
        expect(warning).toContain('trying to find known good version')
        expect(warning).not.toContain('CHROMEDRIVER_CDNURL')
    })

    it('should pipe logs into a file', async () => {
        const options: any = {
            outputDir: '/foo/bar',
            capabilities: {
                browserName: 'chrome',
                'wdio:chromedriverOptions': { foo: 'bar' }
            } as any
        }

        await startWebDriver(options)
        expect(fs.createWriteStream).toBeCalledTimes(1)
        expect(fs.createWriteStream).toBeCalledWith(
            expect.stringContaining('wdio-chromedriver-1234.log'),
            { flags: 'w' }
        )

        process.env.WDIO_WORKER_ID = '1-2'
        delete options.hostname
        delete options.port
        await startWebDriver(options)
        expect(fs.createWriteStream).toBeCalledTimes(2)
        expect(fs.createWriteStream).toBeCalledWith(
            expect.stringContaining('wdio-1-2-chromedriver.log'),
            { flags: 'w' }
        )
    })

    it('should skip desktop Firefox download and binary injection when androidPackage is set', async () => {
        const { setupPuppeteerBrowser } = await import('../../src/node/utils.js')
        vi.mocked(setupPuppeteerBrowser).mockClear()

        const params = {
            capabilities: {
                browserName: 'firefox',
                'moz:firefoxOptions': {
                    androidPackage: 'org.mozilla.fenix',
                    androidDeviceSerial: 'emulator-5554'
                }
            } as any
        }
        const res = await startWebDriver(params)
        expect(res).toBe('geckodriver')
        expect(setupPuppeteerBrowser).not.toBeCalled()
        expect(params.capabilities['moz:firefoxOptions']).not.toHaveProperty('binary')
        expect(params.capabilities['moz:firefoxOptions'].androidPackage).toBe('org.mozilla.fenix')
        expect(startGeckodriver).toBeCalledTimes(1)
    })

    it('should skip desktop Chrome download and binary injection when androidPackage is set', async () => {
        const { setupPuppeteerBrowser } = await import('../../src/node/utils.js')
        vi.mocked(setupPuppeteerBrowser).mockClear()
        vi.mocked(cp.spawn).mockClear()

        const params = {
            capabilities: {
                browserName: 'chrome',
                'wdio:chromedriverOptions': { binary: '/my/chromedriver' },
                'goog:chromeOptions': {
                    androidPackage: 'com.android.chrome',
                    androidDeviceSerial: 'emulator-5554'
                }
            } as any
        }
        const res = await startWebDriver(params)
        expect(Boolean(res?.stdout)).toBe(true)
        expect(setupPuppeteerBrowser).not.toBeCalled()
        expect(params.capabilities['goog:chromeOptions']).not.toHaveProperty('binary')
        expect(params.capabilities['goog:chromeOptions'].androidPackage).toBe('com.android.chrome')
        expect(cp.spawn).toBeCalledTimes(1)
    })

    it('should not start or download driver for appium capabilities', async () => {
        const options = {
            hostname: 'localhost',
            protocol: 'http',
            path: '/',
            capabilities: {
                'appium:automationName': 'appium'
            } as any
        }
        const res = await startWebDriver(options)
        expect(res).toBe(undefined)
        expect(options).toEqual({
            hostname: 'localhost',
            protocol: 'http',
            path: '/',
            capabilities: {
                'appium:automationName': 'appium'
            }
        })
        expect(cp.spawn).not.toBeCalled()
        expect(fs.createWriteStream).not.toBeCalled()
    })

    it('should throw an error if the provided capabilities do not include browserName', async () => {
        const options = {
            capabilities: {
                browserVersion: '100'
            } as any
        }
        await expect(async () => await startWebDriver(options)).rejects.toThrow(
            new Error(
                'No "browserName" defined in capabilities nor hostname or port found!\n' +
                'If you like to run a local browser session make sure to pick from one of ' +
                `the following browser names: ${Object.values(SUPPORTED_BROWSERNAMES).flat(Infinity)}`
            )
        )
    })

    describe('with Wayland but no X server', () => {
        const originalPlatform = process.platform

        beforeEach(() => {
            Object.defineProperty(process, 'platform', { value: 'linux', writable: true, configurable: true })
            vi.stubEnv('WAYLAND_DISPLAY', 'wayland-0')
            vi.stubEnv('DISPLAY', undefined)
        })

        afterEach(() => {
            Object.defineProperty(process, 'platform', { value: originalPlatform, writable: true, configurable: true })
        })

        const browserArgs = async (browserName: 'chrome' | 'MicrosoftEdge', args?: string[]) => {
            const key = browserName === 'chrome' ? 'goog:chromeOptions' : 'ms:edgeOptions'
            const options: any = { capabilities: { browserName, [key]: args ? { args } : {} } }
            await startWebDriver(options)
            return options.capabilities[key].args
        }

        it.each(['chrome', 'MicrosoftEdge'] as const)('adds --ozone-platform=wayland for %s', async (browserName) => {
            expect(await browserArgs(browserName)).toEqual(['--ozone-platform=wayland'])
        })

        it('adds it after a platform hint, which falls back to X11 without a Wayland session', async () => {
            expect(await browserArgs('chrome', ['--ozone-platform-hint=auto']))
                .toEqual(['--ozone-platform-hint=auto', '--ozone-platform=wayland'])
        })

        it.each([
            ['an X server is available', 'DISPLAY', ':99'],
            ['there is no Wayland display', 'WAYLAND_DISPLAY', undefined],
        ])('leaves the args alone when %s', async (_, name, value) => {
            vi.stubEnv(name, value)
            expect(await browserArgs('chrome')).toBeUndefined()
        })

        it.each(['--ozone-platform=x11', 'ozone-platform=x11', '--headless=new', 'headless'])('keeps the user\'s %s', async (arg) => {
            expect(await browserArgs('chrome', [arg])).toEqual([arg])
        })
    })

    describe('Chrome profile on Windows', () => {
        const originalPlatform = process.platform
        const setPlatform = (value: string) => Object.defineProperty(process, 'platform', { value, writable: true, configurable: true })
        const userDataDirArgs = (caps: { 'goog:chromeOptions'?: { args?: string[] } }) =>
            (caps['goog:chromeOptions']?.args || []).filter((arg) => arg.includes('user-data-dir'))

        beforeEach(() => {
            vi.mocked(logMock.info).mockClear()
            setPlatform('win32')
            process.env.WDIO_WORKER_ID = '0-1'
        })

        afterEach(() => {
            delete process.env.WDIO_WORKER_ID
            setPlatform(originalPlatform)
        })

        /**
         * ChromeDriver gives each session its own temporary profile and deletes
         * it at quit, as on Linux and macOS
         */
        it('adds no --user-data-dir for a worker session', async () => {
            const options: any = { capabilities: { browserName: 'chrome' } }
            await startWebDriver(options)
            expect(userDataDirArgs(options.capabilities)).toEqual([])
        })

        it('adds none for two sessions that start in the same millisecond', async () => {
            const now = vi.spyOn(Date, 'now').mockReturnValue(1761400000000)
            try {
                const first: any = { capabilities: { browserName: 'chrome' } }
                const second: any = { capabilities: { browserName: 'chrome' } }
                await Promise.all([startWebDriver(first), startWebDriver(second)])
                expect(userDataDirArgs(first.capabilities)).toEqual([])
                expect(userDataDirArgs(second.capabilities)).toEqual([])
            } finally {
                now.mockRestore()
            }
        })

        it('adds none with W3C alwaysMatch capabilities', async () => {
            const options: any = { capabilities: { alwaysMatch: { browserName: 'chrome' } } }
            await startWebDriver(options)
            expect(userDataDirArgs(options.capabilities.alwaysMatch)).toEqual([])
        })

        it.each(['--user-data-dir=C:\\profiles\\mine', 'user-data-dir=C:\\profiles\\mine'])('keeps the user\'s %s', async (arg) => {
            const options: any = { capabilities: { browserName: 'chrome', 'goog:chromeOptions': { args: [arg] } } }
            await startWebDriver(options)
            expect(userDataDirArgs(options.capabilities)).toEqual([arg])
        })

        it('adds none on Linux', async () => {
            setPlatform('linux')
            const options: any = { capabilities: { browserName: 'chrome' } }
            await startWebDriver(options)
            expect(userDataDirArgs(options.capabilities)).toEqual([])
        })
    })

    describe('watch mode driver lifecycle', () => {
        beforeEach(() => {
            vi.stubEnv('WDIO_WATCH_MODE', '1')
            vi.mocked(readline.createInterface).mockClear()
            vi.mocked(fs.openSync).mockClear()
            vi.mocked(fs.closeSync).mockClear()
            vi.mocked(startSafaridriver).mockClear()
        })

        it('spawns chromedriver detached with ignored stdio and unrefs it in watch mode', async () => {
            const unref = vi.fn()
            const kill = vi.fn()
            vi.mocked(cp.spawn).mockReturnValueOnce({ stdout: null, stderr: null, unref, kill } as any)

            const options: any = { capabilities: { browserName: 'chrome' } }
            await startWebDriver(options)

            expect(cp.spawn).toHaveBeenCalledWith(
                '/foo/bar/executable',
                expect.any(Array),
                expect.objectContaining({
                    detached: true,
                    windowsHide: true,
                    stdio: 'ignore',
                    env: expect.objectContaining({ NODE_OPTIONS: '' })
                })
            )
            expect(readline.createInterface).not.toHaveBeenCalled()
            expect(fs.createWriteStream).not.toHaveBeenCalled()
            expect(unref).toHaveBeenCalledTimes(1)
        })

        it('redirects detached driver stdio directly to a log file descriptor when outputDir is set', async () => {
            const unref = vi.fn()
            vi.mocked(cp.spawn).mockReturnValueOnce({ stdout: null, stderr: null, unref } as any)

            const options: any = {
                outputDir: '/foo/bar',
                capabilities: { browserName: 'chrome' }
            }
            await startWebDriver(options)

            expect(fs.openSync).toHaveBeenCalledWith(expect.stringContaining('wdio-chromedriver-1234.log'), 'w')
            expect(cp.spawn).toHaveBeenCalledWith(
                '/foo/bar/executable',
                expect.any(Array),
                expect.objectContaining({
                    detached: true,
                    windowsHide: true,
                    stdio: ['ignore', 42, 42]
                })
            )
            expect(fs.closeSync).toHaveBeenCalledWith(42)
            expect(fs.createWriteStream).not.toHaveBeenCalled()
            expect(unref).toHaveBeenCalledTimes(1)
        })

        it('passes detached spawnOpts to geckodriver, edgedriver, and safaridriver in watch mode', async () => {
            const geckoUnref = vi.fn()
            vi.mocked(startGeckodriver).mockResolvedValueOnce({ stdout: null, stderr: null, unref: geckoUnref } as any)
            await startWebDriver({ capabilities: { browserName: 'firefox' } } as any)
            expect(startGeckodriver).toHaveBeenCalledWith(expect.objectContaining({
                spawnOpts: { detached: true, windowsHide: true, stdio: 'ignore' }
            }))
            expect(geckoUnref).toHaveBeenCalledTimes(1)

            const edgeUnref = vi.fn()
            vi.mocked(startEdgedriver).mockResolvedValueOnce({ stdout: null, stderr: null, unref: edgeUnref } as any)
            await startWebDriver({ capabilities: { browserName: 'edge' } } as any)
            expect(startEdgedriver).toHaveBeenCalledWith(expect.objectContaining({
                spawnOpts: { detached: true, windowsHide: true, stdio: 'ignore' }
            }))
            expect(edgeUnref).toHaveBeenCalledTimes(1)

            const safariUnref = vi.fn()
            vi.mocked(startSafaridriver).mockReturnValueOnce({ stdout: null, stderr: null, unref: safariUnref } as any)
            await startWebDriver({ capabilities: { browserName: 'safari' } } as any)
            expect(startSafaridriver).toHaveBeenCalledWith(expect.objectContaining({
                spawnOpts: { detached: true, windowsHide: true, stdio: 'ignore' }
            }))
            expect(safariUnref).toHaveBeenCalledTimes(1)
        })

        it('kills the detached driver process if waitForPort rejects and unrefs if port wait returns false', async () => {
            const kill = vi.fn()
            const unref = vi.fn()
            vi.mocked(cp.spawn).mockReturnValueOnce({ stdout: null, stderr: null, unref, kill } as any)
            vi.mocked(waitForPort).mockRejectedValueOnce(new Error('timeout'))

            await expect(startWebDriver({ capabilities: { browserName: 'chrome' } } as any))
                .rejects.toThrow('timeout')
            expect(kill).toHaveBeenCalledWith('SIGKILL')
            expect(unref).not.toHaveBeenCalled()

            const killSlow = vi.fn()
            const unrefSlow = vi.fn()
            vi.mocked(cp.spawn).mockReturnValueOnce({ stdout: null, stderr: null, unref: unrefSlow, kill: killSlow } as any)
            vi.mocked(waitForPort).mockResolvedValueOnce(false)

            await expect(startWebDriver({ capabilities: { browserName: 'chrome' } } as any))
                .resolves.toBeDefined()
            expect(killSlow).not.toHaveBeenCalled()
            expect(unrefSlow).toHaveBeenCalledTimes(1)
        })

        it('enforces detached stdio over user spawnOpts while keeping other user options in watch mode', async () => {
            const unref = vi.fn()
            vi.mocked(cp.spawn).mockReturnValueOnce({ stdout: null, stderr: null, unref } as any)

            await startWebDriver({
                capabilities: {
                    browserName: 'chrome',
                    'wdio:chromedriverOptions': {
                        spawnOpts: { stdio: 'pipe', cwd: '/custom/dir' }
                    }
                }
            } as any)

            expect(cp.spawn).toHaveBeenCalledWith(
                '/foo/bar/executable',
                expect.any(Array),
                expect.objectContaining({
                    cwd: '/custom/dir',
                    detached: true,
                    windowsHide: true,
                    stdio: 'ignore'
                })
            )
            expect(readline.createInterface).not.toHaveBeenCalled()
            expect(unref).toHaveBeenCalledTimes(1)
        })

        it('drains driver output streams in watch mode if a launcher still returns piped stdio', async () => {
            const stdout = {}
            const stderr = {}
            const unref = vi.fn()
            vi.mocked(startGeckodriver).mockResolvedValueOnce({
                stdout,
                stderr,
                unref
            } as any)

            await startWebDriver({
                capabilities: {
                    browserName: 'firefox',
                    'wdio:geckodriverOptions': {
                        spawnOpts: { stdio: 'pipe', cwd: '/gecko/dir' }
                    }
                }
            } as any)

            expect(startGeckodriver).toHaveBeenCalledWith(expect.objectContaining({
                spawnOpts: { cwd: '/gecko/dir', detached: true, windowsHide: true, stdio: 'ignore' }
            }))
            expect(readline.createInterface).toHaveBeenCalledTimes(2)
            expect(readline.createInterface).toHaveBeenCalledWith({ input: stdout })
            expect(readline.createInterface).toHaveBeenCalledWith({ input: stderr })
            expect(unref).toHaveBeenCalledTimes(1)
        })

        it('keeps a real detached driver process alive after the child worker exits and terminates it cleanly on shutdown', async () => {
            const realFs = await vi.importActual<typeof fs>('node:fs')
            const realOs = await vi.importActual<typeof os>('node:os')
            const realCp = await vi.importActual<typeof cp>('node:child_process')
            const { createRequire } = await import('node:module')
            const { pathToFileURL } = await import('node:url')

            const isWindows = process.platform === 'win32'
            const tmpDir = realFs.mkdtempSync(path.join(realOs.tmpdir(), 'wdio-watch-driver-'))
            const serverScript = path.join(tmpDir, 'fake-driver.mjs')
            const driverBinary = isWindows ? path.join(tmpDir, 'fake-driver.cmd') : serverScript
            const workerScript = path.join(tmpDir, 'watch-worker.mjs')

            const isProcessAlive = (pid: number) => {
                try {
                    process.kill(pid, 0)
                    return true
                } catch (err) {
                    return (err as NodeJS.ErrnoException).code === 'EPERM'
                }
            }

            const waitUntilDead = async (pid: number, timeoutMs = 5_000) => {
                const deadline = Date.now() + timeoutMs
                while (Date.now() < deadline) {
                    if (!isProcessAlive(pid)) {
                        return true
                    }
                    await new Promise((resolve) => setTimeout(resolve, 50))
                }
                return !isProcessAlive(pid)
            }

            const getStatus = (targetPort: number) => new Promise<{ statusCode?: number, headers: http.IncomingHttpHeaders, body: string }>((resolve, reject) => {
                const req = http.get({ hostname: '127.0.0.1', port: targetPort, path: '/status', timeout: 3_000 }, (res) => {
                    let body = ''
                    res.setEncoding('utf8')
                    res.on('data', (chunk) => { body += chunk })
                    res.on('end', () => resolve({ statusCode: res.statusCode, headers: res.headers, body }))
                })
                req.once('timeout', () => req.destroy(new Error('HTTP request timed out')))
                req.once('error', reject)
            })

            const forceTerminatePid = (pid?: number) => {
                if (!pid || !isProcessAlive(pid)) {
                    return
                }
                if (isWindows) {
                    realCp.spawnSync('taskkill', ['/pid', String(pid), '/T', '/F'], {
                        stdio: 'ignore',
                        windowsHide: true
                    })
                }
                if (isProcessAlive(pid)) {
                    try {
                        process.kill(pid, 'SIGKILL')
                    } catch {
                        // already exited
                    }
                }
            }

            realFs.writeFileSync(serverScript, [
                '#!/usr/bin/env node',
                "import http from 'node:http'",
                "const portArg = process.argv.find((arg) => arg.startsWith('--port='))",
                "const port = Number(portArg ? portArg.slice('--port='.length) : 0)",
                'const safetyTimer = setTimeout(() => process.exit(0), 30_000)',
                'const server = http.createServer((req, res) => {',
                "    if (req.url === '/status') {",
                '        res.writeHead(200, {',
                "            'content-type': 'application/json',",
                "            'x-driver-pid': String(process.pid)",
                '        })',
                '        res.end(JSON.stringify({ value: { ready: true } }))',
                '        return',
                '    }',
                '    res.writeHead(404)',
                '    res.end()',
                '})',
                "server.listen(port, '127.0.0.1')",
                'const shutdown = () => {',
                '    clearTimeout(safetyTimer)',
                '    server.close(() => process.exit(0))',
                '}',
                "process.on('SIGTERM', shutdown)",
                "process.on('SIGINT', shutdown)",
                ''
            ].join('\n'), { mode: 0o755 })

            if (isWindows) {
                realFs.writeFileSync(
                    driverBinary,
                    '@echo off\r\n"%WDIO_TEST_NODE%" "%WDIO_TEST_DRIVER%" %*\r\n'
                )
            }

            const startWebDriverUrl = new URL('../../src/node/startWebDriver.ts', import.meta.url).href
            realFs.writeFileSync(workerScript, [
                `import { startWebDriver } from ${JSON.stringify(startWebDriverUrl)}`,
                'const options = {',
                '    capabilities: {',
                "        browserName: 'chrome',",
                "        'goog:chromeOptions': { androidPackage: 'com.test.watch' },",
                "        'wdio:chromedriverOptions': {",
                `            binary: ${JSON.stringify(isWindows ? path.basename(driverBinary) : driverBinary)},`,
                ...(isWindows ? [`            spawnOpts: { shell: true, cwd: ${JSON.stringify(tmpDir)} }`] : []),
                '        }',
                '    }',
                '}',
                'const driverProcess = await startWebDriver(options)',
                "process.stdout.write(JSON.stringify({ pid: driverProcess?.pid, port: options.port }) + '\\n')",
                ''
            ].join('\n'))

            let workerChild: ReturnType<typeof realCp.spawn> | undefined
            let driverPid: number | undefined
            let serverPid: number | undefined

            try {
                const tsxLoader = pathToFileURL(createRequire(import.meta.url).resolve('tsx')).href
                const workerEnv: NodeJS.ProcessEnv = {
                    ...process.env,
                    PATH: `${path.dirname(process.execPath)}${path.delimiter}${process.env.PATH ?? ''}`,
                    WDIO_WATCH_MODE: '1',
                    WDIO_TEST_NODE: process.execPath,
                    WDIO_TEST_DRIVER: serverScript
                }
                delete workerEnv.WDIO_SKIP_DRIVER_SETUP
                delete workerEnv.NODE_OPTIONS

                workerChild = realCp.spawn(
                    process.execPath,
                    ['--import', tsxLoader, workerScript],
                    { env: workerEnv, stdio: ['ignore', 'pipe', 'pipe'], windowsHide: true }
                )

                let stdout = ''
                let stderr = ''
                workerChild.stdout?.on('data', (chunk: Buffer) => { stdout += chunk.toString() })
                workerChild.stderr?.on('data', (chunk: Buffer) => { stderr += chunk.toString() })

                const exitCode = await new Promise<number | null>((resolve, reject) => {
                    const timer = setTimeout(() => reject(new Error(`Worker timed out. stdout=${stdout} stderr=${stderr}`)), 15_000)
                    workerChild!.once('error', (err) => { clearTimeout(timer); reject(err) })
                    workerChild!.once('exit', (code) => { clearTimeout(timer); resolve(code) })
                })

                expect(exitCode, `worker stderr: ${stderr}`).toBe(0)
                const lastLine = stdout.trim().split(/\r?\n/).pop() || ''
                const started = JSON.parse(lastLine) as { pid?: number, port?: number }
                driverPid = started.pid
                const port = started.port

                expect(driverPid).toBeTypeOf('number')
                expect(port).toBeTypeOf('number')
                expect(isProcessAlive(driverPid!)).toBe(true)

                // Verify the detached driver continues answering /status after the worker exited
                const statusResponse = await getStatus(port!)
                expect(statusResponse.statusCode).toBe(200)
                const headerPid = Number(statusResponse.headers['x-driver-pid'])
                if (Number.isInteger(headerPid) && headerPid > 0) {
                    serverPid = headerPid
                }
                expect(JSON.parse(statusResponse.body)).toEqual({ value: { ready: true } })

                // Shut down the detached driver cleanly and verify termination
                if (isWindows) {
                    forceTerminatePid(driverPid)
                    if (serverPid && serverPid !== driverPid) {
                        forceTerminatePid(serverPid)
                    }
                } else {
                    process.kill(driverPid!, 'SIGTERM')
                }

                expect(await waitUntilDead(driverPid!)).toBe(true)
                if (serverPid && serverPid !== driverPid) {
                    expect(await waitUntilDead(serverPid)).toBe(true)
                }
                await expect(getStatus(port!)).rejects.toThrow()
            } finally {
                if (workerChild?.pid) {
                    forceTerminatePid(workerChild.pid)
                }
                forceTerminatePid(driverPid)
                if (serverPid && serverPid !== driverPid) {
                    forceTerminatePid(serverPid)
                }
                realFs.rmSync(tmpDir, { recursive: true, force: true })
            }
        }, 20_000)
    })
})
