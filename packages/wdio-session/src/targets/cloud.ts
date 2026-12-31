import fs from 'node:fs'
import path from 'node:path'
import { pathToFileURL } from 'node:url'

import { requirePackage } from '../deps.js'
import { SessionError, usage } from '../errors.js'
import type { OpenPlan } from '../types.js'
import type { SessionResult } from './launch.js'
import type { OpenArgs } from './utils.js'

export const SAUCE_REGIONS = ['us-west-1', 'eu-central-1', 'apac-southeast-1'] as const
export type SauceRegion = typeof SAUCE_REGIONS[number]

export type CloudProviderId = 'browserstack' | 'saucelabs' | 'testingbot' | 'testmu'

interface Hub {
    protocol: 'https'
    hostname: string
    port: number
    path: string
}

interface UploadSpec {
    url: string
    fileField: string
    fields?: Record<string, string>
    appUrl: (body: Record<string, unknown>, filename: string) => string
}

interface MarkSession {
    id: string
    user: string
    key: string
    hostname: string
    mobile: boolean
    app: boolean | undefined
    browser?: WebdriverIO.Browser
    result: SessionResult
    signal: AbortSignal
}

interface Provider {
    id: CloudProviderId
    label: string
    userEnv: string
    keyEnv: string
    optionsKey: string
    userField: string
    keyField: string
    tunnelPackage: string
    hub: (region: string, mobile: boolean) => Hub
    upload: (region: string, filename: string) => UploadSpec
    markResult: (session: MarkSession) => Promise<Response | undefined>
}

const PROVIDERS: Record<CloudProviderId, Provider> = {
    browserstack: {
        id: 'browserstack',
        label: 'BrowserStack',
        userEnv: 'BROWSERSTACK_USERNAME',
        keyEnv: 'BROWSERSTACK_ACCESS_KEY',
        optionsKey: 'bstack:options',
        userField: 'userName',
        keyField: 'accessKey',
        tunnelPackage: 'browserstack-local',
        hub: () => ({ protocol: 'https', hostname: 'hub.browserstack.com', port: 443, path: '/wd/hub' }),
        upload: () => ({
            url: `${BROWSERSTACK_APP_AUTOMATE}/upload`,
            fileField: 'file',
            appUrl: (body) => String(body.app_url || '')
        }),
        markResult: markBrowserStack
    },
    saucelabs: {
        id: 'saucelabs',
        label: 'Sauce Labs',
        userEnv: 'SAUCE_USERNAME',
        keyEnv: 'SAUCE_ACCESS_KEY',
        optionsKey: 'sauce:options',
        userField: 'username',
        keyField: 'accessKey',
        tunnelPackage: 'saucectl',
        hub: (region) => ({ protocol: 'https', hostname: `ondemand.${region}.saucelabs.com`, port: 443, path: '/wd/hub' }),
        upload: (region, filename) => ({
            url: `https://api.${region}.saucelabs.com/v1/storage/upload`,
            fileField: 'payload',
            fields: { name: filename },
            appUrl: (body) => {
                const item = body.item as { id?: string } | undefined
                return item?.id ? `storage:${item.id}` : ''
            }
        }),
        markResult: ({ id, user, key, hostname, result, signal }) => {
            const region = /^ondemand\.([a-z0-9.-]+\.saucelabs\.com)$/i.exec(hostname)?.[1]
            if (!region) {
                throw new SessionError('NOT_SUPPORTED', `Sauce Labs result marking needs the Sauce Labs hub host (ondemand.<region>.saucelabs.com), not ${hostname}.`)
            }
            return fetch(
                `https://api.${region}/rest/v1/${encodeURIComponent(user)}/jobs/${id}`,
                {
                    method: 'PUT',
                    headers: { Authorization: basicAuth(user, key), 'Content-Type': 'application/json' },
                    body: JSON.stringify({ passed: result.passed }),
                    signal
                }
            )
        }
    },
    testingbot: {
        id: 'testingbot',
        label: 'TestingBot',
        userEnv: 'TESTINGBOT_KEY',
        keyEnv: 'TESTINGBOT_SECRET',
        optionsKey: 'tb:options',
        userField: 'key',
        keyField: 'secret',
        tunnelPackage: 'testingbot-tunnel-launcher',
        hub: () => ({ protocol: 'https', hostname: 'hub.testingbot.com', port: 443, path: '/wd/hub' }),
        upload: () => ({
            url: 'https://api.testingbot.com/v1/storage',
            fileField: 'file',
            appUrl: (body) => String(body.app_url || '')
        }),
        markResult: ({ id, user, key, result, signal }) => fetch(`https://api.testingbot.com/v1/tests/${id}`, {
            method: 'PUT',
            headers: { Authorization: basicAuth(user, key) },
            body: new URLSearchParams({
                'test[success]': result.passed ? '1' : '0',
                ...(result.reason ? { 'test[status_message]': result.reason } : {})
            }),
            signal
        })
    },
    testmu: {
        id: 'testmu',
        label: 'TestMu AI',
        userEnv: 'LT_USERNAME',
        keyEnv: 'LT_ACCESS_KEY',
        optionsKey: 'LT:Options',
        userField: 'user',
        keyField: 'accessKey',
        tunnelPackage: '@lambdatest/node-tunnel',
        hub: (_region, mobile) => ({
            protocol: 'https',
            hostname: mobile ? 'mobile-hub.lambdatest.com' : 'hub.lambdatest.com',
            port: 443,
            path: '/wd/hub'
        }),
        upload: (_region, filename) => ({
            url: 'https://manual-api.lambdatest.com/app/upload/realDevice',
            fileField: 'appFile',
            fields: { name: filename },
            appUrl: (body) => String(body.app_url || '')
        }),
        markResult: async ({ id, user, key, mobile, browser, result, signal }) => {
            if (mobile) {
                if (!browser) {
                    throw usage('Marking a TestMu AI mobile session needs the browser object; it runs the lambda-status executor.')
                }
                await untilAborted(() => browser.execute(`lambda-status=${statusOf(result.passed)}`), signal)
                return undefined
            }
            return fetch(`https://api.lambdatest.com/automation/api/v1/sessions/${id}`, {
                method: 'PATCH',
                headers: { Authorization: basicAuth(user, key), 'Content-Type': 'application/json' },
                body: JSON.stringify({ status_ind: statusOf(result.passed) }),
                signal
            })
        }
    }
}

function untilAborted<T> (run: () => Promise<T>, signal: AbortSignal): Promise<T> {
    return new Promise((resolve, reject) => {
        if (signal.aborted) {
            reject(signal.reason)
            return
        }
        const onAbort = () => reject(signal.reason)
        signal.addEventListener('abort', onAbort, { once: true })
        new Promise<T>((settle) => settle(run())).then(resolve, reject).finally(() => signal.removeEventListener('abort', onAbort))
    })
}

function basicAuth (user: string, key: string) {
    return `Basic ${Buffer.from(`${user}:${key}`).toString('base64')}`
}

function statusOf (passed: boolean) {
    return passed ? 'passed' : 'failed'
}

const BROWSERSTACK_AUTOMATE = 'https://api.browserstack.com/automate'
const BROWSERSTACK_APP_AUTOMATE = 'https://api-cloud.browserstack.com/app-automate'

async function markBrowserStack (session: MarkSession): Promise<Response> {
    const { id, user, key, mobile, app, result, signal } = session
    const put = (base: string) => fetch(`${base}/sessions/${id}.json`, {
        method: 'PUT',
        headers: { Authorization: basicAuth(user, key), 'Content-Type': 'application/json' },
        body: JSON.stringify({ status: statusOf(result.passed), ...(result.reason ? { reason: result.reason } : {}) }),
        signal
    })
    if (app !== undefined) {
        return put(app ? BROWSERSTACK_APP_AUTOMATE : BROWSERSTACK_AUTOMATE)
    }
    const [first, second] = mobile ? [BROWSERSTACK_APP_AUTOMATE, BROWSERSTACK_AUTOMATE] : [BROWSERSTACK_AUTOMATE, BROWSERSTACK_APP_AUTOMATE]
    const response = await put(first)
    if (response.status !== 404) {
        return response
    }
    const fallback = await put(second)
    if (fallback.status === 404) {
        throw new SessionError('INTERNAL', 'session not found on Automate or App Automate')
    }
    return fallback
}

function isMobilePlan (plan: OpenPlan) {
    return plan.platform === 'mobile' || plan.applies.includes('M')
}

function providerOf (value: unknown): Provider {
    const id = String(value || '')
    if (!Object.hasOwn(PROVIDERS, id)) {
        throw usage(`Unknown provider "${id}".`, 'Use browserstack, saucelabs, testingbot or testmu.')
    }
    return PROVIDERS[id as CloudProviderId]
}

function credentials (provider: Provider, env: NodeJS.ProcessEnv) {
    const user = env[provider.userEnv]
    const key = env[provider.keyEnv]
    if (!user || !key) {
        throw new SessionError(
            'MISSING_CREDENTIALS',
            `${provider.label} needs ${provider.userEnv} and ${provider.keyEnv}.`,
            { hint: `Export ${provider.userEnv} and ${provider.keyEnv}, then run the command again.` }
        )
    }
    return { user, key }
}

function regionOf (provider: Provider, value: unknown) {
    const region = typeof value === 'string' && value ? value : 'us-west-1'
    if (provider.id === 'saucelabs' && !SAUCE_REGIONS.includes(region as SauceRegion)) {
        throw usage(`Unknown Sauce Labs region "${region}".`, `Use ${SAUCE_REGIONS.join(', ')}.`)
    }
    return region
}

function isRemoteApp (value: string) {
    return /^(https?:|bs:|tb:|lt:|storage:)/i.test(value)
}

function stripLocalBrowserOptions (caps: Record<string, unknown>) {
    for (const key of ['goog:chromeOptions', 'ms:edgeOptions', 'moz:firefoxOptions'] as const) {
        const options = caps[key] as { args?: string[], binary?: string } | undefined
        if (!options) {
            continue
        }
        const args = (options.args || []).filter((arg) =>
            !arg.startsWith('--headless') &&
            !arg.startsWith('--window-size') &&
            !arg.startsWith('--user-data-dir') &&
            arg !== '--disable-gpu' &&
            arg !== '--enable-unsafe-swiftshader' &&
            arg !== '--disable-blink-features=AutomationControlled' &&
            arg !== '-headless' &&
            !arg.startsWith('--width') &&
            !arg.startsWith('--height') &&
            arg !== '-profile'
        )
        if (!args.length && !options.binary) {
            delete caps[key]
        } else {
            options.args = args
        }
    }
}

function optionFields (provider: Provider, args: OpenArgs, creds: { user: string, key: string }, tunnelName?: string, useTunnel = false) {
    const options: Record<string, unknown> = {
        [provider.userField]: creds.user,
        [provider.keyField]: creds.key
    }
    const name = typeof args.name === 'string' ? args.name : undefined
    const build = typeof args.build === 'string' ? args.build : undefined
    const project = typeof args.project === 'string' ? args.project : undefined
    if (provider.id === 'browserstack') {
        if (typeof args.os === 'string' && args.os) {
            options.os = args.os
        }
        if (typeof args.osVersion === 'string' && args.osVersion) {
            options.osVersion = args.osVersion
        }
        if (project) {
            options.projectName = project
        }
        if (build) {
            options.buildName = build
        }
        if (name) {
            options.sessionName = name
        }
        if (typeof args.device === 'string' && args.device) {
            options.deviceName = args.device
        }
        if (useTunnel) {
            options.local = true
            if (tunnelName) {
                options.localIdentifier = tunnelName
            }
        }
    } else if (provider.id === 'saucelabs') {
        if (name) {
            options.name = name
        }
        if (build) {
            options.build = build
        }
        if (useTunnel && tunnelName) {
            options.tunnelName = tunnelName
        }
    } else if (provider.id === 'testingbot') {
        if (name) {
            options.name = name
        }
        if (build) {
            options.build = build
        }
        if (useTunnel && tunnelName) {
            options.tunnelIdentifier = tunnelName
        }
    } else {
        options.w3c = true
        if (name) {
            options.name = name
        }
        if (build) {
            options.build = build
        }
        if (project) {
            options.project = project
        }
        if (typeof args.os === 'string' && args.os) {
            options.platformName = args.osVersion ? `${args.os} ${args.osVersion}` : args.os
        }
        if (typeof args.device === 'string' && args.device) {
            options.deviceName = args.device
            options.isRealMobile = true
        }
        if (useTunnel) {
            options.tunnel = true
            if (tunnelName) {
                options.tunnelName = tunnelName
            }
        }
    }
    return options
}

async function uploadApp (spec: UploadSpec, file: string, creds: { user: string, key: string }) {
    const filename = path.basename(file)
    const bytes = fs.readFileSync(file)
    const form = new FormData()
    form.append(spec.fileField, new File([bytes], filename))
    for (const [key, value] of Object.entries(spec.fields || {})) {
        form.append(key, value)
    }
    const response = await fetch(spec.url, {
        method: 'POST',
        headers: { Authorization: basicAuth(creds.user, creds.key) },
        body: form
    })
    const text = await response.text()
    let body: Record<string, unknown> = {}
    try {
        body = text ? JSON.parse(text) : {}
    } catch {
        body = {}
    }
    if (!response.ok) {
        throw new SessionError('SESSION_START_FAILED', `App upload failed (${response.status}): ${text.slice(0, 300)}`)
    }
    const appUrl = spec.appUrl(body, filename)
    if (!appUrl) {
        throw new SessionError('SESSION_START_FAILED', `App upload did not return an app URL: ${text.slice(0, 300)}`)
    }
    return appUrl
}

/**
 * Point a plan at a cloud provider: hub, credentials, vendor options and,
 * for a local app file, an upload that rewrites `appium:app`.
 */
export async function applyCloudProvider (plan: OpenPlan, args: OpenArgs, env: NodeJS.ProcessEnv): Promise<OpenPlan> {
    const provider = providerOf(args.provider)
    const creds = credentials(provider, env)
    const region = regionOf(provider, args.region)
    const mobile = isMobilePlan(plan)
    const caps = { ...(plan.capabilities as Record<string, unknown>) }
    stripLocalBrowserOptions(caps)
    caps['wdio:enforceWebDriverClassic'] = true

    const tunnel = args.tunnel
    const useTunnel = tunnel !== undefined && tunnel !== false && tunnel !== ''
    const tunnelValue = typeof tunnel === 'string' ? tunnel : ''
    const external = tunnelValue === 'external'
    const tunnelName = (typeof args.tunnelName === 'string' && args.tunnelName) || (!external && tunnelValue ? tunnelValue : undefined)
    if (useTunnel && !external && provider.id === 'browserstack') {
        const entry = await requirePackage(provider.tunnelPackage, {
            cwd: plan.cwd,
            feature: `open a ${provider.label} tunnel`,
            from: import.meta.url
        })
        plan.tunnel = { package: provider.tunnelPackage, entry, name: tunnelName }
    } else if (useTunnel && !external) {
        plan.notes.push(`Start the ${provider.tunnelPackage} tunnel${tunnelName ? ` "${tunnelName}"` : ''} before this session, or pass --tunnel external once it is running.`)
    }

    const app = caps['appium:app']
    if (typeof app === 'string' && app && !isRemoteApp(app)) {
        if (!fs.existsSync(app)) {
            throw usage(`App not found: ${app}`)
        }
        const spec = provider.upload(region, path.basename(app))
        caps['appium:app'] = await uploadApp(spec, app, creds)
    }

    caps[provider.optionsKey] = {
        ...(caps[provider.optionsKey] as Record<string, unknown> || {}),
        ...optionFields(provider, args, creds, tunnelName, useTunnel)
    }

    const remote = { ...plan.remote, user: creds.user, key: creds.key }
    if (!plan.remote.hostname) {
        Object.assign(remote, provider.hub(region, mobile))
    }
    return {
        ...plan,
        provider: provider.id,
        label: `${plan.label} (${provider.label})`,
        bidi: false,
        display: false,
        capabilities: caps as OpenPlan['capabilities'],
        remote,
        notes: plan.notes
    }
}

const MARK_RESULT_TIMEOUT_MS = 15_000

async function sendMark (provider: Provider, session: Omit<MarkSession, 'signal'>) {
    let response: Response | undefined
    try {
        response = await provider.markResult({ ...session, signal: AbortSignal.timeout(MARK_RESULT_TIMEOUT_MS) })
    } catch (err) {
        if (err instanceof SessionError) {
            throw err
        }
        throw new SessionError('INTERNAL', `Marking the ${provider.id} session failed: ${(err as Error).message}`, { cause: err })
    }
    if (response && !response.ok) {
        throw new SessionError('INTERNAL', `Marking the ${provider.id} session failed: HTTP ${response.status}`)
    }
}

export async function markCloudResult (plan: OpenPlan, browser: WebdriverIO.Browser, result: SessionResult) {
    await sendMark(providerOf(plan.provider), {
        id: browser.sessionId,
        user: plan.remote.user ?? '',
        key: plan.remote.key ?? '',
        hostname: plan.remote.hostname ?? '',
        mobile: isMobilePlan(plan),
        app: plan.applies.includes('M'),
        browser,
        result
    })
}

export interface CloudHub extends Hub {
    user: string
    key: string
}

export interface CloudHubOptions {
    region?: string
    mobile?: boolean
}

export interface MarkCloudSessionOptions {
    region?: string
    hostname?: string
    mobile?: boolean
    app?: boolean
    browser?: WebdriverIO.Browser
}

export function resolveCloudHub (provider: CloudProviderId, env: NodeJS.ProcessEnv, opts: CloudHubOptions = {}): CloudHub {
    const p = providerOf(provider)
    const creds = credentials(p, env)
    const region = regionOf(p, opts.region)
    return { ...p.hub(region, Boolean(opts.mobile)), user: creds.user, key: creds.key }
}

export async function markCloudSessionResult (provider: CloudProviderId, sessionId: string, result: SessionResult, env: NodeJS.ProcessEnv, opts: MarkCloudSessionOptions = {}): Promise<void> {
    const p = providerOf(provider)
    const creds = credentials(p, env)
    const mobile = Boolean(opts.mobile)
    await sendMark(p, {
        id: sessionId,
        user: creds.user,
        key: creds.key,
        hostname: opts.hostname ?? p.hub(regionOf(p, opts.region), mobile).hostname,
        mobile,
        app: opts.app,
        browser: opts.browser,
        result
    })
}

/**
 * Start a BrowserStack Local tunnel. Other providers print a note at plan
 * time and expect the tunnel to be running already.
 */
export async function startCloudTunnel (plan: OpenPlan): Promise<() => Promise<void>> {
    const tunnel = plan.tunnel
    if (!tunnel || tunnel.package !== 'browserstack-local') {
        return async () => {}
    }
    const mod = await import(pathToFileURL(tunnel.entry).href) as { Local?: new () => { start: (opts: Record<string, unknown>, cb: (err?: Error) => void) => void, stop: (cb: () => void) => void } }
    const Local = mod.Local
    if (!Local) {
        throw new SessionError('SESSION_START_FAILED', 'browserstack-local did not export Local.')
    }
    const client = new Local()
    await new Promise<void>((resolve, reject) => {
        client.start({ key: plan.remote.key, localIdentifier: tunnel.name, force: true, onlyAutomate: true }, (err) => err ? reject(err) : resolve())
    })
    return () => new Promise((resolve) => client.stop(() => resolve()))
}
