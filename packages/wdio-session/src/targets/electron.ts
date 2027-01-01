import fs from 'node:fs'
import path from 'node:path'

import { importOptionalDependency, resolveOptionalDependency } from '@wdio/utils/node'

import { HINT_DOCTOR, checkDisplayServer, findPackageRoot, requirePackage } from '../deps.js'
import { usage } from '../errors.js'
import { hasDisplay, isPlainObject, parseCapabilitiesFlag, toArray, type OpenArgs } from './utils.js'
import type { OpenPlan, TargetPlan } from '../types.js'

const ENTRY_POINT = /\.(?:mjs|cjs|js)$/i
const ELECTRON_SERVICE = '@wdio/electron-service'

interface ElectronContext {
    cwd: string
    artifactsDir: string
    env?: NodeJS.ProcessEnv
    platform?: NodeJS.Platform
}

interface ElectronModule {
    startWdioSession: (capabilities: unknown, globalOptions?: { rootDir?: string }) => Promise<WebdriverIO.Browser>
    cleanupWdioSession: (browser: WebdriverIO.Browser) => Promise<void>
    createElectronCapabilities: (options: Record<string, unknown>) => Record<string, unknown>
    getElectronBinaryPath: (appDir: string) => Promise<string>
}

/**
 * The service's loggers bind console methods when it loads, so swapping console.* has no effect;
 * its lines reach process.stdout.write, which carries the command's JSON payload.
 */
let redirects = 0
let stdoutWrite: typeof process.stdout.write | undefined

/**
 * Nested or concurrent calls share one redirect; the last to finish restores stdout.
 */
async function withStdoutOnStderr<T> (run: () => Promise<T>): Promise<T> {
    if (redirects++ === 0) {
        stdoutWrite = process.stdout.write
        process.stdout.write = process.stderr.write.bind(process.stderr) as typeof process.stdout.write
    }
    try {
        return await run()
    } finally {
        if (--redirects === 0) {
            process.stdout.write = stdoutWrite!
            stdoutWrite = undefined
        }
    }
}

function isDirectory (dir: string) {
    return fs.existsSync(dir) && fs.statSync(dir).isDirectory()
}

/**
 * Directory to resolve `@wdio/electron-service` from: the Electron project when
 * it has the service, else the working directory.
 */
async function serviceDir (rootDir: string, cwd: string) {
    if (await resolveOptionalDependency(ELECTRON_SERVICE, { cwd: rootDir })) {
        return rootDir
    }
    return (await resolveOptionalDependency(ELECTRON_SERVICE, { cwd })) ? cwd : rootDir
}

function appArgs (args: OpenArgs) {
    return toArray(args.appArg)
}

async function installedElectronVersion (cwd: string) {
    const resolved = await resolveOptionalDependency('electron', { cwd, from: import.meta.url })
    if (!resolved) {
        return undefined
    }
    const root = findPackageRoot(resolved, 'electron')
    if (!root) {
        return undefined
    }
    try {
        const pkg = JSON.parse(fs.readFileSync(path.join(root, 'package.json'), 'utf-8')) as { version?: string }
        return pkg.version
    } catch {
        return undefined
    }
}

/**
 * Plan an Electron session. A path ending in `.js`, `.mjs` or `.cjs` is an
 * unpackaged entry point; anything else is a packaged binary.
 */
export async function electronPlan (args: OpenArgs, ctx: ElectronContext): Promise<TargetPlan> {
    const flagRoot = typeof args.rootDir === 'string' && args.rootDir ? path.resolve(ctx.cwd, args.rootDir) : undefined
    if (flagRoot && !isDirectory(flagRoot)) {
        throw usage(`--root-dir is not a directory: ${flagRoot}`)
    }
    const app = typeof args.url === 'string' ? args.url : ''
    let appPath: string | undefined
    let rootDir = flagRoot ?? ctx.cwd
    if (app) {
        const resolved = path.resolve(ctx.cwd, app)
        if (!fs.existsSync(resolved)) {
            throw usage(`App not found: ${resolved}`)
        }
        if (isDirectory(resolved) && !resolved.endsWith('.app')) {
            if (flagRoot) {
                throw usage('Pass the project directory once.')
            }
            rootDir = resolved
        } else {
            appPath = resolved
        }
    }
    const extra = parseCapabilitiesFlag(args.capabilities, ctx.cwd)
    const serviceOptions: Record<string, unknown> = isPlainObject(extra['wdio:electronServiceOptions']) ? extra['wdio:electronServiceOptions'] : {}
    const capsApp = typeof serviceOptions.appEntryPoint === 'string' ? serviceOptions.appEntryPoint : serviceOptions.appBinaryPath
    if (!appPath && typeof capsApp === 'string') {
        appPath = path.resolve(ctx.cwd, capsApp)
        if (!fs.existsSync(appPath)) {
            throw usage(`App not found: ${appPath}`)
        }
    }
    const env = ctx.env || process.env
    const host = ctx.platform || process.platform
    const serviceCwd = await serviceDir(rootDir, ctx.cwd)
    await requirePackage(ELECTRON_SERVICE, {
        cwd: serviceCwd,
        feature: 'open an Electron session',
        from: import.meta.url,
        hint: HINT_DOCTOR('electron')
    })
    const entry = appPath !== undefined && ENTRY_POINT.test(appPath)
    if (entry) {
        await requirePackage('electron', {
            cwd: rootDir,
            feature: 'open an unpackaged Electron app',
            from: import.meta.url,
            hint: HINT_DOCTOR('electron')
        })
    }
    const mod = await importOptionalDependency(ELECTRON_SERVICE, {
        feature: 'open an Electron session',
        cwd: serviceCwd,
        from: import.meta.url
    }) as ElectronModule
    let detectedBinary: string | undefined
    if (appPath === undefined && !serviceOptions.electronBuilderConfig) {
        try {
            detectedBinary = await withStdoutOnStderr(() => mod.getElectronBinaryPath(rootDir))
        } catch (err) {
            throw usage(`No Electron app found from ${rootDir}: ${(err as Error).message}`, 'Build it with Electron Forge or electron-builder, pass the app path (`wdio session open electron ./main.js`), or set wdio:electronServiceOptions.appBinaryPath in --capabilities.')
        }
    }
    const pathKey = appPath === undefined ? {} : entry ? { appEntryPoint: appPath } : { appBinaryPath: appPath }
    const logDir = path.join(ctx.artifactsDir, 'electron-logs')
    const options: Record<string, unknown> = {
        ...pathKey,
        appArgs: appArgs(args),
        logDir,
        captureMainProcessLogs: true
    }
    // createElectronCapabilities throws without a path; with none, the service detects the binary from rootDir
    const capabilities = (appPath === undefined
        ? { browserName: 'electron', 'wdio:electronServiceOptions': options }
        : mod.createElectronCapabilities(options)) as TargetPlan['capabilities'] & Record<string, unknown>
    /**
     * `@wdio/electron-service` forces the classic protocol
     * (`wdio:enforceWebDriverClassic`). Requesting BiDi makes Chromedriver
     * navigate the app window to `data:,`, which replaces the page.
     */
    capabilities.webSocketUrl = false
    const version = typeof args.electronVersion === 'string' && args.electronVersion
        ? args.electronVersion
        : entry
            ? await installedElectronVersion(rootDir)
            : undefined
    if (version) {
        capabilities.browserVersion = version
    }
    if (typeof args.chromedriver === 'string' && args.chromedriver) {
        capabilities['wdio:chromedriverOptions'] = { binary: path.resolve(ctx.cwd, args.chromedriver) }
    }
    const display = host === 'linux' && !hasDisplay(env)
    if (display) {
        checkDisplayServer('open an Electron session', env, host)
    }
    return {
        capabilities,
        label: 'electron',
        platform: 'electron',
        applies: ['W'],
        mode: 'electron',
        headless: false,
        bidi: false,
        display,
        electron: {
            rootDir,
            ...pathKey,
            appArgs: appArgs(args),
            logDir,
            ...(typeof args.chromedriver === 'string' && args.chromedriver ? { chromedriver: path.resolve(ctx.cwd, args.chromedriver) } : {}),
            ...(typeof args.electronVersion === 'string' && args.electronVersion ? { electronVersion: args.electronVersion } : {})
        },
        notes: [
            'Electron sessions use the classic WebDriver protocol.',
            ...(detectedBinary ? [`Detected app binary: ${detectedBinary}`] : [])
        ]
    }
}

/**
 * Resolve `wdio:electronServiceOptions` app paths against the working
 * directory, so a relative path from `--capabilities` matches the absolute
 * `goog:chromeOptions.binary` that the plan sets.
 */
export function absolutizeElectronPaths (capabilities: Record<string, unknown>, cwd: string) {
    const options = capabilities['wdio:electronServiceOptions']
    if (!isPlainObject(options)) {
        return capabilities
    }
    const resolved = { ...options }
    for (const key of ['appBinaryPath', 'appEntryPoint'] as const) {
        if (typeof resolved[key] === 'string') {
            resolved[key] = path.resolve(cwd, resolved[key])
        }
    }
    return { ...capabilities, 'wdio:electronServiceOptions': resolved }
}

function driverPid (browser: WebdriverIO.Browser) {
    const pid = (browser.capabilities as Record<string, unknown>)['wdio:driverPID']
    return typeof pid === 'number' ? pid : undefined
}

/**
 * Start an Electron session through `@wdio/electron-service` standalone mode.
 */
export async function launchElectron (plan: OpenPlan): Promise<{ browser: WebdriverIO.Browser, end: (died?: boolean) => Promise<void> }> {
    const rootDir = plan.electron?.rootDir ?? plan.cwd
    const mod = await importOptionalDependency(ELECTRON_SERVICE, {
        feature: 'open an Electron session',
        cwd: await serviceDir(rootDir, plan.cwd),
        from: import.meta.url
    }) as ElectronModule
    // @wdio/electron-service 11 takes one capability object; 10 takes an object or an array
    const browser = await mod.startWdioSession(plan.capabilities, { rootDir })
    const end = async (died?: boolean) => {
        if (died) {
            const pid = driverPid(browser)
            if (pid !== undefined) {
                try {
                    process.kill(pid, 'SIGKILL')
                } catch {
                    // already gone
                }
            }
            return
        }
        await mod.cleanupWdioSession(browser).catch(() => undefined)
        await browser.deleteSession()
    }
    return { browser, end }
}
