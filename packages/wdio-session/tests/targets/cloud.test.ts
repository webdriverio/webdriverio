import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import { buildPlan } from '../../src/targets/index.js'
import { type CloudProviderId, markCloudResult, markCloudSessionResult, resolveCloudHub } from '../../src/targets/cloud.js'

const ctx = {
    name: 'default',
    cwd: '/repo',
    runtimeDir: '/run',
    artifactsDir: '/artifacts',
    argv: ['open'],
    env: {} as NodeJS.ProcessEnv,
    platform: 'linux' as const
}

const env = {
    BROWSERSTACK_USERNAME: 'bs-user',
    BROWSERSTACK_ACCESS_KEY: 'bs-key',
    SAUCE_USERNAME: 'sauce-user',
    SAUCE_ACCESS_KEY: 'sauce-key',
    TESTINGBOT_KEY: 'tb-key',
    TESTINGBOT_SECRET: 'tb-secret',
    LT_USERNAME: 'lt-user',
    LT_ACCESS_KEY: 'lt-key'
}

function plan (args: Record<string, unknown>, extraEnv: NodeJS.ProcessEnv = env) {
    return buildPlan(args as { target: string }, { ...ctx, env: extraEnv })
}

afterEach(() => {
    vi.unstubAllGlobals()
})

describe('cloud providers', () => {
    it('builds a hub, options and labels for each provider', async () => {
        const browserstack = await plan({ target: 'chrome', provider: 'browserstack', os: 'Windows', osVersion: '11', project: 'wdio', build: '42', name: 'home' })
        expect(browserstack.remote).toMatchObject({ protocol: 'https', hostname: 'hub.browserstack.com', port: 443, path: '/wd/hub', user: 'bs-user', key: 'bs-key' })
        expect(browserstack.capabilities).toMatchObject({
            'bstack:options': {
                userName: 'bs-user',
                accessKey: 'bs-key',
                os: 'Windows',
                osVersion: '11',
                projectName: 'wdio',
                buildName: '42',
                sessionName: 'home'
            }
        })
        expect(browserstack.label).toBe('chrome (BrowserStack)')
        expect(browserstack.capabilities).not.toHaveProperty('goog:chromeOptions')
        expect(browserstack.bidi).toBe(false)

        const sauce = await plan({ target: 'chrome', provider: 'saucelabs', region: 'eu-central-1', name: 'home', build: '42', tunnel: 'external', tunnelName: 'ci' })
        expect(sauce.remote.hostname).toBe('ondemand.eu-central-1.saucelabs.com')
        expect(sauce.capabilities).toMatchObject({ 'sauce:options': { username: 'sauce-user', accessKey: 'sauce-key', name: 'home', build: '42', tunnelName: 'ci' } })
        expect(sauce.label).toContain('Sauce Labs')

        const us = await plan({ target: 'chrome', provider: 'saucelabs' })
        expect(us.remote.hostname).toBe('ondemand.us-west-1.saucelabs.com')
        const apac = await plan({ target: 'chrome', provider: 'saucelabs', region: 'apac-southeast-1' })
        expect(apac.remote.hostname).toBe('ondemand.apac-southeast-1.saucelabs.com')

        const testingbot = await plan({ target: 'chrome', provider: 'testingbot', name: 'home', build: '42' })
        expect(testingbot.remote).toMatchObject({ hostname: 'hub.testingbot.com', path: '/wd/hub', user: 'tb-key', key: 'tb-secret' })
        expect(testingbot.capabilities).toMatchObject({ 'tb:options': { key: 'tb-key', secret: 'tb-secret', name: 'home', build: '42' } })

        const browsers = await plan({ target: 'chrome', provider: 'testmu', os: 'Windows', osVersion: '11' })
        expect(browsers.remote.hostname).toBe('hub.lambdatest.com')
        expect(browsers.capabilities).toMatchObject({ 'LT:Options': { user: 'lt-user', accessKey: 'lt-key', platformName: 'Windows 11', w3c: true } })

        const apps = await plan({ target: 'android', provider: 'testmu', package: 'com.example', device: 'Pixel 8' })
        expect(apps.remote.hostname).toBe('mobile-hub.lambdatest.com')
        expect(apps.capabilities).toMatchObject({ 'LT:Options': { deviceName: 'Pixel 8', isRealMobile: true } })
    })

    it('keeps an explicit hostname and names missing credentials', async () => {
        const overridden = await plan({ target: 'chrome', provider: 'browserstack', hostname: '127.0.0.1', port: 4321 })
        expect(overridden.remote).toMatchObject({ hostname: '127.0.0.1', port: 4321, user: 'bs-user', key: 'bs-key' })
        expect(overridden.remote.path).toBeUndefined()

        await expect(plan({ target: 'chrome', provider: 'browserstack' }, {})).rejects.toMatchObject({
            code: 'MISSING_CREDENTIALS',
            message: expect.stringContaining('BROWSERSTACK_USERNAME')
        })
        await expect(plan({ target: 'chrome', provider: 'saucelabs' }, { SAUCE_USERNAME: 'only-user' })).rejects.toMatchObject({
            code: 'MISSING_CREDENTIALS',
            message: expect.stringContaining('SAUCE_ACCESS_KEY')
        })
        await expect(plan({ target: 'chrome', provider: 'saucelabs', region: 'moon' })).rejects.toMatchObject({ code: 'USAGE' })
    })

    it.each(['saucelabs', 'testingbot', 'browserstack'] as const)('treats --tunnel false as no tunnel on %s', async (provider) => {
        const off = await plan({ target: 'chrome', provider, tunnel: 'false' })
        expect(off.tunnel).toBeUndefined()
        expect(JSON.stringify(off.capabilities)).not.toMatch(/"false"|tunnel-identifier|localIdentifier|tunnelName/)
    })

    it('records tunnel flags and requires browserstack-local when starting one', async () => {
        const external = await plan({ target: 'chrome', provider: 'browserstack', tunnel: 'external', tunnelName: 'ci' })
        expect(external.capabilities).toMatchObject({ 'bstack:options': { local: true, localIdentifier: 'ci' } })
        expect(external.tunnel).toBeUndefined()

        await expect(plan({ target: 'chrome', provider: 'browserstack', tunnel: 'ci' })).rejects.toMatchObject({
            code: 'MISSING_DEPENDENCY',
            package: 'browserstack-local'
        })

        await expect(plan({ target: 'chrome', provider: 'saucelabs', tunnel: 'ci' })).rejects.toMatchObject({
            code: 'MISSING_DEPENDENCY',
            package: 'saucelabs'
        })
    })

    it('names each provider tunnel by default and honours an explicit name and force', async () => {
        const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'wdio-cloud-tunnel-'))
        for (const name of ['browserstack-local', 'saucelabs', 'testingbot-tunnel-launcher', '@lambdatest/node-tunnel']) {
            const pkg = path.join(dir, 'node_modules', name)
            fs.mkdirSync(pkg, { recursive: true })
            fs.writeFileSync(path.join(pkg, 'package.json'), JSON.stringify({ name, main: 'index.js' }))
            fs.writeFileSync(path.join(pkg, 'index.js'), 'module.exports = {}\n')
        }
        try {
            const generated = await buildPlan({ target: 'chrome', provider: 'browserstack', tunnel: 'true' }, { ...ctx, cwd: dir, env })
            expect(generated.tunnel).toMatchObject({ name: expect.stringMatching(/^wdio-session-[0-9a-f]{8}$/), force: false })
            expect(generated.capabilities).toMatchObject({ 'bstack:options': { local: true, localIdentifier: generated.tunnel?.name } })

            const named = await buildPlan({ target: 'chrome', provider: 'browserstack', tunnel: 'true', tunnelName: 'ci' }, { ...ctx, cwd: dir, env })
            expect(named.tunnel).toMatchObject({ name: 'ci', force: true })
            expect(named.capabilities).toMatchObject({ 'bstack:options': { localIdentifier: 'ci' } })

            const external = await buildPlan({ target: 'chrome', provider: 'browserstack', tunnel: 'external' }, { ...ctx, cwd: dir, env })
            expect(external.tunnel).toBeUndefined()
            expect(external.capabilities['bstack:options']).not.toHaveProperty('localIdentifier')

            const sauce = await buildPlan({ target: 'chrome', provider: 'saucelabs', tunnel: 'true' }, { ...ctx, cwd: dir, env })
            expect(sauce.tunnel).toMatchObject({ package: 'saucelabs', region: 'us-west-1', name: expect.stringMatching(/^wdio-session-[0-9a-f]{8}$/) })
            expect(sauce.capabilities).toMatchObject({ 'sauce:options': { tunnelName: sauce.tunnel?.name } })
            expect(sauce.notes.join('\n')).not.toContain('Start the')
            expect(sauce.tunnel?.force).toBeUndefined()

            const testingbot = await buildPlan({ target: 'chrome', provider: 'testingbot', tunnel: 'true' }, { ...ctx, cwd: dir, env })
            expect(testingbot.tunnel).toMatchObject({ package: 'testingbot-tunnel-launcher' })
            expect(testingbot.capabilities).toMatchObject({ 'tb:options': { 'tunnel-identifier': testingbot.tunnel?.name } })

            const testmu = await buildPlan({ target: 'chrome', provider: 'testmu', tunnel: 'true' }, { ...ctx, cwd: dir, env })
            expect(testmu.tunnel).toMatchObject({ package: '@lambdatest/node-tunnel' })
            expect(testmu.capabilities).toMatchObject({ 'LT:Options': { tunnel: true, tunnelName: testmu.tunnel?.name } })

            await expect(plan({ target: 'chrome', provider: 'testingbot', tunnel: 'true' })).rejects.toMatchObject({
                code: 'MISSING_DEPENDENCY',
                package: 'testingbot-tunnel-launcher'
            })
        } finally {
            fs.rmSync(dir, { recursive: true, force: true })
        }
    })

    it('rejects a local app given in capabilities before uploading the --app file', async () => {
        const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'wdio-cloud-'))
        const app = path.join(dir, 'app.apk')
        const other = path.join(dir, 'other.apk')
        fs.writeFileSync(app, 'apk')
        fs.writeFileSync(other, 'apk')
        const fetchMock = vi.fn(async () => new Response(JSON.stringify({ app_url: 'bs://uploaded' }), { status: 200 }))
        vi.stubGlobal('fetch', fetchMock)
        await expect(plan({ target: 'android', provider: 'browserstack', app, capabilities: JSON.stringify({ 'appium:app': other }) })).rejects.toMatchObject({ code: 'USAGE' })
        expect(fetchMock).not.toHaveBeenCalled()
    })

    it('uploads a local app and rewrites the capability', async () => {
        const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'wdio-cloud-'))
        const app = path.join(dir, 'app.apk')
        fs.writeFileSync(app, 'apk')
        const calls: { url: string, init: RequestInit }[] = []
        vi.stubGlobal('fetch', async (url: string, init: RequestInit) => {
            calls.push({ url: String(url), init })
            return new Response(JSON.stringify({ app_url: 'bs://uploaded' }), { status: 200 })
        })
        const uploaded = await plan({ target: 'android', provider: 'browserstack', app })
        expect(uploaded.capabilities).toMatchObject({ 'appium:app': 'bs://uploaded' })
        expect(calls[0].url).toBe('https://api-cloud.browserstack.com/app-automate/upload')
        expect(calls[0].init.method).toBe('POST')
        expect((calls[0].init.headers as Record<string, string>).Authorization).toBe(`Basic ${Buffer.from('bs-user:bs-key').toString('base64')}`)
        const form = calls[0].init.body as FormData
        expect(form.get('file')).toBeTruthy()

        calls.length = 0
        vi.stubGlobal('fetch', async (url: string, init: RequestInit) => {
            calls.push({ url: String(url), init })
            return new Response(JSON.stringify({ item: { id: 'file-1' } }), { status: 200 })
        })
        const sauce = await plan({ target: 'android', provider: 'saucelabs', region: 'us-west-1', app })
        expect(sauce.capabilities).toMatchObject({ 'appium:app': 'storage:file-1' })
        expect(calls[0].url).toBe('https://api.us-west-1.saucelabs.com/v1/storage/upload')
        expect((calls[0].init.body as FormData).get('payload')).toBeTruthy()
        expect((calls[0].init.body as FormData).get('name')).toBe('app.apk')

        calls.length = 0
        vi.stubGlobal('fetch', async (url: string, init: RequestInit) => {
            calls.push({ url: String(url), init })
            return new Response(JSON.stringify({ app_url: 'lt://APP1' }), { status: 200 })
        })
        const testmu = await plan({ target: 'android', provider: 'testmu', app })
        expect(testmu.capabilities).toMatchObject({ 'appium:app': 'lt://APP1' })
        expect(calls[0].url).toBe('https://manual-api.lambdatest.com/app/upload/realDevice')
        expect((calls[0].init.body as FormData).get('appFile')).toBeTruthy()

        calls.length = 0
        vi.stubGlobal('fetch', async (url: string, init: RequestInit) => {
            calls.push({ url: String(url), init })
            return new Response(JSON.stringify({ app_url: 'tb://1' }), { status: 200 })
        })
        const tb = await plan({ target: 'android', provider: 'testingbot', app })
        expect(tb.capabilities).toMatchObject({ 'appium:app': 'tb://1' })
        expect((calls[0].init.body as FormData).get('file')).toBeTruthy()
        fs.rmSync(dir, { recursive: true, force: true })
    })
})

describe('markCloudResult', () => {
    const basic = `Basic ${Buffer.from('bs-user:bs-key').toString('base64')}`
    const browser = { sessionId: 'abc', execute: vi.fn() } as unknown as WebdriverIO.Browser
    let fetchMock: ReturnType<typeof vi.fn>

    beforeEach(() => {
        browser.execute = vi.fn()
        fetchMock = vi.fn(async () => new Response(null, { status: 200 }))
        vi.stubGlobal('fetch', fetchMock)
    })

    it('marks a BrowserStack web session with a PUT and a basic auth header', async () => {
        const bs = await plan({ target: 'chrome', provider: 'browserstack' })
        await markCloudResult(bs, browser, { passed: false, reason: 'boom' })

        expect(fetchMock).toHaveBeenCalledWith('https://api.browserstack.com/automate/sessions/abc.json', expect.objectContaining({
            method: 'PUT',
            headers: expect.objectContaining({ Authorization: basic, 'Content-Type': 'application/json' }),
            body: JSON.stringify({ status: 'failed', reason: 'boom' })
        }))
    })

    it('marks a BrowserStack mobile session on app-automate', async () => {
        const bs = await plan({ target: 'android', provider: 'browserstack', package: 'com.example', device: 'Pixel 8' })
        await markCloudResult(bs, browser, { passed: true })

        expect(fetchMock).toHaveBeenCalledWith('https://api-cloud.browserstack.com/app-automate/sessions/abc.json', expect.objectContaining({
            method: 'PUT',
            body: JSON.stringify({ status: 'passed' })
        }))
    })

    it('marks a BrowserStack mobile browser session on automate', async () => {
        const bs = await plan({ target: 'ios', provider: 'browserstack', browser: 'safari', device: 'iPhone 15' })
        await markCloudResult(bs, browser, { passed: true })

        expect(fetchMock).toHaveBeenCalledWith('https://api.browserstack.com/automate/sessions/abc.json', expect.objectContaining({
            method: 'PUT',
            body: JSON.stringify({ status: 'passed' })
        }))
    })

    it('marks a Sauce Labs session in the plan region', async () => {
        const sauce = await plan({ target: 'chrome', provider: 'saucelabs', region: 'eu-central-1' })
        await markCloudResult(sauce, browser, { passed: false })

        expect(fetchMock).toHaveBeenCalledWith('https://api.eu-central-1.saucelabs.com/rest/v1/sauce-user/jobs/abc', expect.objectContaining({
            method: 'PUT',
            body: JSON.stringify({ passed: false })
        }))
    })

    it('marks a TestMu web session with a PATCH', async () => {
        const lt = await plan({ target: 'chrome', provider: 'testmu' })
        await markCloudResult(lt, browser, { passed: false })

        expect(fetchMock).toHaveBeenCalledWith('https://api.lambdatest.com/automation/api/v1/sessions/abc', expect.objectContaining({
            method: 'PATCH',
            body: JSON.stringify({ status_ind: 'failed' })
        }))
    })

    it('marks a TestMu mobile session through the lambda-status executor', async () => {
        const lt = await plan({ target: 'android', provider: 'testmu', package: 'com.example', device: 'Pixel 8' })
        await markCloudResult(lt, browser, { passed: true })

        expect(browser.execute).toHaveBeenCalledWith('lambda-status=passed')
        expect(fetchMock).not.toHaveBeenCalled()
    })

    it('marks a TestingBot session with a form body including the reason', async () => {
        const tb = await plan({ target: 'chrome', provider: 'testingbot' })
        await markCloudResult(tb, browser, { passed: false, reason: 'boom' })

        expect(fetchMock).toHaveBeenCalledWith('https://api.testingbot.com/v1/tests/abc', expect.objectContaining({ method: 'PUT' }))
        const body = String(fetchMock.mock.calls[0][1].body)
        expect(body).toContain('test%5Bsuccess%5D=0')
        expect(body).toContain('test%5Bstatus_message%5D=boom')
    })

    it('aborts a stalled mark request so the session can shut down', async () => {
        const timeout = vi.spyOn(AbortSignal, 'timeout').mockReturnValue(AbortSignal.abort())
        fetchMock.mockImplementation(async (_url: string, init: RequestInit) => {
            if (init.signal?.aborted) {
                throw init.signal.reason
            }
            return new Response(null, { status: 200 })
        })
        const bs = await plan({ target: 'chrome', provider: 'browserstack' })

        await expect(markCloudResult(bs, browser, { passed: true })).rejects.toMatchObject({ code: 'INTERNAL' })
        timeout.mockRestore()
    })

    it('aborts a stalled TestMu lambda-status executor so the session can shut down', async () => {
        const timeout = vi.spyOn(AbortSignal, 'timeout').mockReturnValue(AbortSignal.abort())
        browser.execute = vi.fn(() => new Promise<never>(() => {}))
        const lt = await plan({ target: 'android', provider: 'testmu', package: 'com.example', device: 'Pixel 8' })

        await expect(markCloudResult(lt, browser, { passed: true })).rejects.toMatchObject({ code: 'INTERNAL' })
        timeout.mockRestore()
    })

    it('refuses to mark a Sauce Labs session on a user-supplied host and sends no credentials', async () => {
        const sauce = await plan({ target: 'chrome', provider: 'saucelabs' })
        const proxied = { ...sauce, remote: { ...sauce.remote, hostname: 'ondemand.proxy.example.com' } }

        await expect(markCloudResult(proxied, browser, { passed: true })).rejects.toMatchObject({
            code: 'NOT_SUPPORTED',
            message: expect.stringContaining('ondemand.proxy.example.com')
        })
        expect(fetchMock).not.toHaveBeenCalled()
    })

    it('wraps a TestMu mobile lambda-status failure as INTERNAL naming the provider', async () => {
        browser.execute = vi.fn(async () => {
            throw new Error('executor down')
        })
        const lt = await plan({ target: 'android', provider: 'testmu', package: 'com.example', device: 'Pixel 8' })

        await expect(markCloudResult(lt, browser, { passed: true })).rejects.toMatchObject({
            code: 'INTERNAL',
            message: 'Marking the testmu session failed: executor down'
        })
    })

    it('throws a SessionError naming the provider and HTTP status when the API rejects', async () => {
        fetchMock.mockResolvedValue(new Response('nope', { status: 500 }))
        const bs = await plan({ target: 'chrome', provider: 'browserstack' })

        await expect(markCloudResult(bs, browser, { passed: true })).rejects.toMatchObject({
            code: 'INTERNAL',
            message: 'Marking the browserstack session failed: HTTP 500'
        })
    })

    it('throws a SessionError naming the provider when the request cannot be sent', async () => {
        fetchMock.mockRejectedValue(new TypeError('fetch failed'))
        const bs = await plan({ target: 'chrome', provider: 'browserstack' })

        await expect(markCloudResult(bs, browser, { passed: true })).rejects.toMatchObject({
            code: 'INTERNAL',
            message: 'Marking the browserstack session failed: fetch failed'
        })
    })
})

function thrown (fn: () => unknown) {
    try {
        fn()
    } catch (err) {
        return err
    }
    throw new Error('expected a throw')
}

describe('resolveCloudHub', () => {
    beforeEach(() => {
        vi.stubGlobal('fetch', vi.fn())
    })

    it('returns the hub and credentials for each provider', () => {
        expect(resolveCloudHub('browserstack', env)).toEqual({ protocol: 'https', hostname: 'hub.browserstack.com', port: 443, path: '/wd/hub', user: 'bs-user', key: 'bs-key' })
        expect(resolveCloudHub('saucelabs', env)).toEqual({ protocol: 'https', hostname: 'ondemand.us-west-1.saucelabs.com', port: 443, path: '/wd/hub', user: 'sauce-user', key: 'sauce-key' })
        expect(resolveCloudHub('testingbot', env)).toEqual({ protocol: 'https', hostname: 'hub.testingbot.com', port: 443, path: '/wd/hub', user: 'tb-key', key: 'tb-secret' })
        expect(resolveCloudHub('testmu', env)).toEqual({ protocol: 'https', hostname: 'hub.lambdatest.com', port: 443, path: '/wd/hub', user: 'lt-user', key: 'lt-key' })
    })

    it('picks the Sauce Labs region, defaulting to us-west-1, and the TestMu mobile hub', () => {
        expect(resolveCloudHub('saucelabs', env, { region: 'eu-central-1' }).hostname).toBe('ondemand.eu-central-1.saucelabs.com')
        expect(resolveCloudHub('saucelabs', env).hostname).toBe('ondemand.us-west-1.saucelabs.com')
        expect(resolveCloudHub('testmu', env, { mobile: true }).hostname).toBe('mobile-hub.lambdatest.com')
    })

    it('names missing credentials and rejects an unknown provider or region with USAGE', () => {
        expect(thrown(() => resolveCloudHub('testmu', {}))).toMatchObject({ code: 'MISSING_CREDENTIALS', message: expect.stringContaining('LT_USERNAME') })
        expect(thrown(() => resolveCloudHub('nope' as CloudProviderId, env))).toMatchObject({ code: 'USAGE' })
        expect(thrown(() => resolveCloudHub('saucelabs', env, { region: 'moon' }))).toMatchObject({ code: 'USAGE' })
    })

    it('needs no browserstack-local package and never touches the network', () => {
        expect(resolveCloudHub('browserstack', env).hostname).toBe('hub.browserstack.com')
        expect(fetch).not.toHaveBeenCalled()
    })
})

describe('markCloudSessionResult', () => {
    const basic = `Basic ${Buffer.from('bs-user:bs-key').toString('base64')}`
    let fetchMock: ReturnType<typeof vi.fn>

    beforeEach(() => {
        fetchMock = vi.fn(async () => new Response(null, { status: 200 }))
        vi.stubGlobal('fetch', fetchMock)
    })

    it('marks a BrowserStack web session with the same request as markCloudResult', async () => {
        await markCloudSessionResult('browserstack', 'abc', { passed: false, reason: 'boom' }, env, { app: false })

        expect(fetchMock).toHaveBeenCalledWith('https://api.browserstack.com/automate/sessions/abc.json', expect.objectContaining({
            method: 'PUT',
            headers: expect.objectContaining({ Authorization: basic, 'Content-Type': 'application/json' }),
            body: JSON.stringify({ status: 'failed', reason: 'boom' })
        }))
    })

    it('marks a Sauce Labs session in the requested region', async () => {
        await markCloudSessionResult('saucelabs', 'abc', { passed: false }, env, { region: 'eu-central-1' })

        expect(fetchMock).toHaveBeenCalledWith('https://api.eu-central-1.saucelabs.com/rest/v1/sauce-user/jobs/abc', expect.objectContaining({
            method: 'PUT',
            body: JSON.stringify({ passed: false })
        }))
    })

    it('takes the Sauce Labs region from a hostname when no region is given', async () => {
        await markCloudSessionResult('saucelabs', 'abc', { passed: true }, env, { hostname: 'ondemand.apac-southeast-1.saucelabs.com' })

        expect(fetchMock).toHaveBeenCalledWith('https://api.apac-southeast-1.saucelabs.com/rest/v1/sauce-user/jobs/abc', expect.anything())
    })

    it('rejects a custom Sauce Labs host with no request sent', async () => {
        await expect(markCloudSessionResult('saucelabs', 'abc', { passed: true }, env, { hostname: 'ondemand.proxy.example.com' })).rejects.toMatchObject({
            code: 'NOT_SUPPORTED',
            message: expect.stringContaining('ondemand.proxy.example.com')
        })
        expect(fetchMock).not.toHaveBeenCalled()
    })

    it('rejects a Sauce Labs hostname with URL metacharacters before any credentials are sent', async () => {
        await expect(markCloudSessionResult('saucelabs', 'abc', { passed: true }, env, { hostname: 'ondemand.attacker.example#.saucelabs.com' })).rejects.toMatchObject({
            code: 'NOT_SUPPORTED'
        })
        expect(fetchMock).not.toHaveBeenCalled()
    })

    it('marks a TestingBot session with a form body including the reason', async () => {
        await markCloudSessionResult('testingbot', 'abc', { passed: false, reason: 'boom' }, env)

        expect(fetchMock).toHaveBeenCalledWith('https://api.testingbot.com/v1/tests/abc', expect.objectContaining({ method: 'PUT' }))
        const body = String(fetchMock.mock.calls[0][1].body)
        expect(body).toContain('test%5Bsuccess%5D=0')
        expect(body).toContain('test%5Bstatus_message%5D=boom')
    })

    it('marks a TestMu web session with a PATCH', async () => {
        await markCloudSessionResult('testmu', 'abc', { passed: false }, env)

        expect(fetchMock).toHaveBeenCalledWith('https://api.lambdatest.com/automation/api/v1/sessions/abc', expect.objectContaining({
            method: 'PATCH',
            body: JSON.stringify({ status_ind: 'failed' })
        }))
    })

    it('marks a TestMu mobile session through the lambda-status executor when given the browser', async () => {
        const browser = { execute: vi.fn() } as unknown as WebdriverIO.Browser
        await markCloudSessionResult('testmu', 'abc', { passed: true }, env, { mobile: true, browser })

        expect(browser.execute).toHaveBeenCalledWith('lambda-status=passed')
        expect(fetchMock).not.toHaveBeenCalled()
    })

    it('requires the browser object for a TestMu mobile session', async () => {
        await expect(markCloudSessionResult('testmu', 'abc', { passed: true }, env, { mobile: true })).rejects.toMatchObject({ code: 'USAGE' })
    })

    it('tries App Automate first for a mobile session with no app flag, then Automate on 404', async () => {
        fetchMock.mockResolvedValueOnce(new Response(null, { status: 404 }))
        await markCloudSessionResult('browserstack', 'abc', { passed: true }, env, { mobile: true })

        expect(fetchMock.mock.calls.map(([url]) => url)).toEqual([
            'https://api-cloud.browserstack.com/app-automate/sessions/abc.json',
            'https://api.browserstack.com/automate/sessions/abc.json'
        ])
    })

    it('tries Automate first for a web session with no app flag, then App Automate on 404', async () => {
        fetchMock.mockResolvedValueOnce(new Response(null, { status: 404 }))
        await markCloudSessionResult('browserstack', 'abc', { passed: true }, env)

        expect(fetchMock.mock.calls.map(([url]) => url)).toEqual([
            'https://api.browserstack.com/automate/sessions/abc.json',
            'https://api-cloud.browserstack.com/app-automate/sessions/abc.json'
        ])
    })

    it('throws INTERNAL when both BrowserStack endpoints return 404', async () => {
        fetchMock.mockResolvedValue(new Response(null, { status: 404 }))

        await expect(markCloudSessionResult('browserstack', 'abc', { passed: true }, env, { mobile: true })).rejects.toMatchObject({
            code: 'INTERNAL',
            message: 'session not found on Automate or App Automate'
        })
        expect(fetchMock).toHaveBeenCalledTimes(2)
    })

    it('sends one request when app is false, even on 404', async () => {
        fetchMock.mockResolvedValue(new Response(null, { status: 404 }))

        await expect(markCloudSessionResult('browserstack', 'abc', { passed: true }, env, { mobile: true, app: false })).rejects.toMatchObject({
            code: 'INTERNAL',
            message: 'Marking the browserstack session failed: HTTP 404'
        })
        expect(fetchMock).toHaveBeenCalledTimes(1)
        expect(fetchMock.mock.calls[0][0]).toBe('https://api.browserstack.com/automate/sessions/abc.json')
    })

    it('rejects an unknown provider or region with USAGE', async () => {
        await expect(markCloudSessionResult('nope' as CloudProviderId, 'abc', { passed: true }, env)).rejects.toMatchObject({ code: 'USAGE' })
        await expect(markCloudSessionResult('saucelabs', 'abc', { passed: true }, env, { region: 'moon' })).rejects.toMatchObject({ code: 'USAGE' })
    })

    it('reads credentials from the env argument, not process.env', async () => {
        await expect(markCloudSessionResult('testingbot', 'abc', { passed: true }, {})).rejects.toMatchObject({
            code: 'MISSING_CREDENTIALS',
            message: expect.stringContaining('TESTINGBOT_KEY')
        })
        expect(fetchMock).not.toHaveBeenCalled()
    })

    it('aborts a stalled request with INTERNAL at the mark timeout', async () => {
        vi.useFakeTimers()
        const timeout = vi.spyOn(AbortSignal, 'timeout').mockImplementation((ms) => {
            const controller = new AbortController()
            setTimeout(() => controller.abort(new DOMException('timed out', 'TimeoutError')), ms)
            return controller.signal
        })
        fetchMock.mockImplementation((_url: string, init: RequestInit) => new Promise((_resolve, reject) => {
            init.signal?.addEventListener('abort', () => reject(init.signal?.reason))
        }))
        try {
            const pending = expect(markCloudSessionResult('browserstack', 'abc', { passed: true }, env, { app: false })).rejects.toMatchObject({ code: 'INTERNAL' })
            await vi.advanceTimersByTimeAsync(15_000)
            await pending
            expect(timeout).toHaveBeenCalledWith(15_000)
        } finally {
            timeout.mockRestore()
            vi.useRealTimers()
        }
    })
})
