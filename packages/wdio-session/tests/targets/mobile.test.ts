import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'

import { describe, it, expect, beforeAll, afterAll } from 'vitest'

import { buildPlan } from '../../src/targets/index.js'

const ctx = {
    name: 'default',
    cwd: '/repo',
    runtimeDir: '/run',
    artifactsDir: '/repo/.wdio/session/default',
    argv: ['open', 'android'],
    env: {} as NodeJS.ProcessEnv,
    platform: 'linux' as const
}

describe('mobile targets', () => {
    it('builds Android capabilities for an app, an installed package and mobile web', async () => {
        const app = await buildPlan({ target: 'android', appiumUrl: 'http://127.0.0.1:4723/', app: 'https://example.com/app.apk', device: 'Pixel', platformVersion: '14', orientation: 'portrait', fullReset: true }, ctx)
        expect(app.capabilities).toMatchObject({
            platformName: 'Android',
            'appium:automationName': 'UiAutomator2',
            'appium:deviceName': 'Pixel',
            'appium:platformVersion': '14',
            'appium:app': 'https://example.com/app.apk',
            'appium:autoGrantPermissions': true,
            'appium:ignoreHiddenApiPolicyError': true,
            'appium:disableWindowAnimation': true,
            'appium:adbExecTimeout': 60_000,
            'appium:uiautomator2ServerInstallTimeout': 180_000,
            'appium:uiautomator2ServerLaunchTimeout': 240_000,
            'appium:newCommandTimeout': 3600,
            'appium:orientation': 'PORTRAIT',
            'appium:fullReset': true
        })
        expect(app).toMatchObject({ platform: 'mobile', applies: ['M'], label: 'android (UiAutomator2)', launchTimeout: 480_000, remote: { hostname: '127.0.0.1', port: 4723, path: '/', connectionRetryTimeout: 480_000, connectionRetryCount: 0 } })
        expect(app.appium?.main).toBeUndefined()

        const installed = await buildPlan({ target: 'android', appiumUrl: 'http://localhost:4723', package: 'com.example', activity: '.Main', reset: false }, ctx)
        expect(installed.capabilities).toMatchObject({ 'appium:appPackage': 'com.example', 'appium:appActivity': '.Main', 'appium:noReset': true })

        const web = await buildPlan({ target: 'android', appiumUrl: 'http://localhost:4723/', browser: 'chrome' }, ctx)
        expect(web.capabilities).toMatchObject({ browserName: 'chrome' })
        expect(web.applies).toEqual(['W'])

        const uploaded = await buildPlan({ target: 'android', appiumUrl: 'http://127.0.0.1:4723/', app: 'bs://uploaded' }, ctx)
        expect(uploaded.capabilities).toMatchObject({ 'appium:app': 'bs://uploaded' })
    })

    it('builds iOS capabilities', async () => {
        const plan = await buildPlan({ target: 'ios', appiumUrl: 'http://localhost:4723/', bundleId: 'com.example.app', udid: 'abc' }, ctx)
        expect(plan.capabilities).toMatchObject({
            platformName: 'iOS',
            'appium:automationName': 'XCUITest',
            'appium:deviceName': 'iPhone 16',
            'appium:bundleId': 'com.example.app',
            'appium:udid': 'abc',
            'appium:autoAcceptAlerts': false
        })
    })

    it('requires an app, package or browser', async () => {
        await expect(buildPlan({ target: 'android', appiumUrl: 'http://localhost:4723/' }, ctx)).rejects.toMatchObject({ code: 'USAGE' })
        await expect(buildPlan({ target: 'ios', appiumUrl: 'http://localhost:4723/' }, ctx)).rejects.toMatchObject({ code: 'USAGE' })
        await expect(buildPlan({ target: 'android', appiumUrl: 'http://localhost:4723/', capabilities: '{"appium:udid":"abc"}' }, ctx)).rejects.toMatchObject({ code: 'USAGE' })
    })

    it('accepts appium:appPackage and the nested appium:options form given only in capabilities', async () => {
        const pkg = await buildPlan({ target: 'android', appiumUrl: 'http://localhost:4723/', capabilities: '{"appium:appPackage":"com.example"}' }, ctx)
        expect(pkg.capabilities).toMatchObject({ 'appium:appPackage': 'com.example' })

        const nestedAndroid = await buildPlan({ target: 'android', appiumUrl: 'http://localhost:4723/', capabilities: '{"appium:options":{"appPackage":"com.example"}}' }, ctx)
        expect(nestedAndroid.capabilities).toMatchObject({ 'appium:options': { appPackage: 'com.example' } })

        const nestedIos = await buildPlan({ target: 'ios', appiumUrl: 'http://localhost:4723/', capabilities: '{"appium:options":{"bundleId":"com.example.app"}}' }, ctx)
        expect(nestedIos.capabilities).toMatchObject({ 'appium:options': { bundleId: 'com.example.app' } })
    })

    it('skips the app check when a browser is given in capabilities', async () => {
        const plan = await buildPlan({ target: 'android', appiumUrl: 'http://localhost:4723/', url: 'https://example.com', capabilities: '{"browserName":"chrome"}' }, ctx)
        expect(plan.capabilities).toMatchObject({ browserName: 'chrome' })
        expect(plan.applies).toEqual(['W'])
        expect(plan.url).toBe('https://example.com')
    })

    it('accepts remote scheme apps given with --app', async () => {
        const tb = await buildPlan({ target: 'android', appiumUrl: 'http://localhost:4723/', app: 'tb://abc' }, ctx)
        expect(tb.capabilities).toMatchObject({ 'appium:app': 'tb://abc' })

        const storage = await buildPlan({ target: 'android', appiumUrl: 'http://localhost:4723/', app: 'sauce-storage:app.apk' }, ctx)
        expect(storage.capabilities).toMatchObject({ 'appium:app': 'sauce-storage:app.apk' })
    })

    it('accepts sauce-storage given in capabilities', async () => {
        const plan = await buildPlan({ target: 'android', appiumUrl: 'http://localhost:4723/', capabilities: '{"appium:app":"sauce-storage:app.apk"}' }, ctx)
        expect(plan.capabilities).toMatchObject({ 'appium:app': 'sauce-storage:app.apk' })
    })

    describe('with a cloud provider', () => {
        const cloudCtx = { ...ctx, env: { SAUCE_USERNAME: 'user', SAUCE_ACCESS_KEY: 'key' } as NodeJS.ProcessEnv }
        let dir = ''
        beforeAll(() => {
            dir = fs.mkdtempSync(path.join(os.tmpdir(), 'wdio-session-s10-'))
            fs.writeFileSync(path.join(dir, 'app.apk'), '')
        })
        afterAll(() => fs.rmSync(dir, { recursive: true, force: true }))

        it('rejects an existing local file given in capabilities', async () => {
            const apk = path.join(dir, 'app.apk')
            await expect(buildPlan({ target: 'android', appiumUrl: 'http://localhost:4723/', provider: 'saucelabs', capabilities: JSON.stringify({ 'appium:app': apk }) }, cloudCtx)).rejects.toMatchObject({ code: 'USAGE' })
            await expect(buildPlan({ target: 'android', appiumUrl: 'http://localhost:4723/', provider: 'saucelabs', capabilities: JSON.stringify({ 'appium:options': { app: apk } }) }, cloudCtx)).rejects.toMatchObject({ code: 'USAGE' })
        })

        it('accepts a custom id that is not a file', async () => {
            const plan = await buildPlan({ target: 'android', appiumUrl: 'http://localhost:4723/', provider: 'saucelabs', capabilities: '{"appium:app":"MyApp"}' }, cloudCtx)
            expect(plan.capabilities).toMatchObject({ 'appium:app': 'MyApp' })
        })

        it('accepts a remote app reference given in capabilities', async () => {
            const plan = await buildPlan({ target: 'android', appiumUrl: 'http://localhost:4723/', provider: 'saucelabs', capabilities: '{"appium:app":"bs://abc"}' }, cloudCtx)
            expect(plan.capabilities).toMatchObject({ 'appium:app': 'bs://abc' })
        })

        it('accepts sauce-storage in --app and in --capabilities', async () => {
            const flag = await buildPlan({ target: 'android', appiumUrl: 'http://localhost:4723/', provider: 'saucelabs', app: 'sauce-storage:app.apk' }, cloudCtx)
            expect(flag.capabilities).toMatchObject({ 'appium:app': 'sauce-storage:app.apk' })

            const caps = await buildPlan({ target: 'android', appiumUrl: 'http://localhost:4723/', provider: 'saucelabs', capabilities: '{"appium:app":"sauce-storage:app.apk"}' }, cloudCtx)
            expect(caps.capabilities).toMatchObject({ 'appium:app': 'sauce-storage:app.apk' })
        })
    })

    it('keeps an app session when --capabilities names a browser and an app is given', async () => {
        const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'wdio-session-app-'))
        fs.writeFileSync(path.join(dir, 'app.apk'), '')
        const plan = await buildPlan({ target: 'android', appiumUrl: 'http://localhost:4723/', app: './app.apk', capabilities: '{"browserName":"Chrome"}' }, { ...ctx, cwd: dir })
        expect(plan.applies).toEqual(['M'])
        expect(plan.capabilities).toMatchObject({ 'appium:app': path.join(dir, 'app.apk'), browserName: 'Chrome' })
    })

    it('reports an unknown target before invalid --capabilities JSON', async () => {
        await expect(buildPlan({ target: 'netscape', capabilities: '{' }, ctx)).rejects.toMatchObject({ message: 'Unknown target "netscape".' })
    })

    it('reports a missing app before invalid --capabilities JSON', async () => {
        await expect(buildPlan({ target: 'android', appiumUrl: 'http://localhost:4723/', capabilities: '{' }, ctx)).rejects.toThrow('Pass --app, --package or --browser')
    })

    it('reports a missing app before missing cloud credentials', async () => {
        await expect(buildPlan({ target: 'android', appiumUrl: 'http://localhost:4723/', provider: 'saucelabs' }, ctx)).rejects.toThrow('Pass --app, --package or --browser')
    })

    it('accepts an app given only in capabilities', async () => {
        const android = await buildPlan({ target: 'android', appiumUrl: 'http://localhost:4723/', capabilities: '{"appium:app":"bs://uploaded"}' }, ctx)
        expect(android.capabilities).toMatchObject({ 'appium:app': 'bs://uploaded' })

        const ios = await buildPlan({ target: 'ios', appiumUrl: 'http://localhost:4723/', capabilities: '{"appium:bundleId":"com.example.app"}' }, ctx)
        expect(ios.capabilities).toMatchObject({ 'appium:bundleId': 'com.example.app' })
    })

    it('accepts noReset with an installed app and no app path', async () => {
        const ios = await buildPlan({ target: 'ios', appiumUrl: 'http://localhost:4723/', bundleId: 'com.example.app', reset: false }, ctx)
        expect(ios.capabilities).toMatchObject({ 'appium:bundleId': 'com.example.app', 'appium:noReset': true })
        expect(ios.capabilities).not.toHaveProperty('appium:app')

        const android = await buildPlan({ target: 'android', appiumUrl: 'http://localhost:4723/', package: 'com.example', reset: false }, ctx)
        expect(android.capabilities).toMatchObject({ 'appium:appPackage': 'com.example', 'appium:noReset': true })
        expect(android.capabilities).not.toHaveProperty('appium:app')
    })
})
