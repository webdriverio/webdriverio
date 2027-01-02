import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import threads from 'node:worker_threads'
import { describe, it, expect, afterEach, vi } from 'vitest'

import { buildPlan } from '../../src/targets/index.js'
import { electronPlan, launchElectron } from '../../src/targets/electron.js'
import type { OpenPlan } from '../../src/types.js'

/**
 * Vitest runs this file in a worker thread and leaves `workerData` unset.
 * `@wdio/electron-service` loads `web-worker`, which treats a missing payload
 * as its own worker entry and throws. An empty payload makes it export the
 * Worker constructor instead. The planner never starts a worker.
 */
if (!threads.isMainThread && threads.workerData === undefined) {
    threads.workerData = {}
}

const dirs: string[] = []

function tempDir () {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'wdio-electron-plan-'))
    dirs.push(dir)
    return dir
}

function write (dir: string, name: string) {
    const file = path.join(dir, name)
    fs.mkdirSync(path.dirname(file), { recursive: true })
    fs.writeFileSync(file, 'module.exports = {}\n')
    return file
}

/**
 * A stand-in for @wdio/electron-service in the temp dir. `detects` decides
 * whether auto-detection finds a binary; the call's directory is recorded on
 * globalThis so tests can assert on it.
 */
function installService (dir: string, detects: boolean, detectLog?: string, delayMs = 0) {
    const pkg = path.join(dir, 'node_modules', '@wdio', 'electron-service')
    fs.mkdirSync(pkg, { recursive: true })
    fs.writeFileSync(path.join(pkg, 'package.json'), JSON.stringify({ name: '@wdio/electron-service', type: 'module', main: 'index.js' }))
    fs.writeFileSync(path.join(pkg, 'index.js'), [
        'export function createElectronCapabilities (options) {',
        '    return { browserName: \'electron\', \'wdio:electronServiceOptions\': options, ...(options.appBinaryPath ? { \'goog:chromeOptions\': { binary: options.appBinaryPath, args: [] } } : {}) }',
        '}',
        'export async function getElectronBinaryPath (appDir) {',
        '    globalThis.__electronDetectDir = appDir',
        ...(detectLog ? [`    process.stdout.write(${JSON.stringify(detectLog + '\n')})`] : []),
        `    await new Promise((r) => setTimeout(r, ${delayMs}))`,
        `    if (!${detects}) throw new Error('no build')`,
        '    return appDir + \'/out/my-app\'',
        '}',
        'export async function startWdioSession (...args) { globalThis.__electronStartArgs = args; return { capabilities: {} } }',
        'export async function cleanupWdioSession () {}'
    ].join('\n'))
}

function installElectron (dir: string, version = '44.4.5') {
    const pkg = path.join(dir, 'node_modules', 'electron')
    fs.mkdirSync(pkg, { recursive: true })
    fs.writeFileSync(path.join(pkg, 'package.json'), JSON.stringify({ name: 'electron', version, main: 'index.js' }))
    fs.writeFileSync(path.join(pkg, 'index.js'), 'export {}\n')
}

const ctx = (cwd: string, env: NodeJS.ProcessEnv = { DISPLAY: ':1' }) => ({
    cwd,
    artifactsDir: path.join(cwd, 'artifacts'),
    env,
    platform: 'linux' as const
})

afterEach(() => {
    for (const dir of dirs.splice(0)) {
        fs.rmSync(dir, { recursive: true, force: true })
    }
})

describe('electron targets', () => {
    it('treats a .js path as an entry point and records the log directory', async () => {
        const dir = tempDir()
        installElectron(dir)
        const entry = write(dir, 'app/main.js')
        const plan = await electronPlan({ target: 'electron', url: 'app/main.js', appArg: '--debug' }, ctx(dir))
        expect(plan.electron).toMatchObject({
            appEntryPoint: entry,
            appArgs: ['--debug'],
            logDir: path.join(dir, 'artifacts', 'electron-logs')
        })
        expect(plan.capabilities).toMatchObject({
            browserName: 'electron',
            webSocketUrl: false,
            browserVersion: '44.4.5',
            'wdio:electronServiceOptions': {
                appEntryPoint: entry,
                logDir: path.join(dir, 'artifacts', 'electron-logs'),
                captureMainProcessLogs: true,
                appArgs: ['--debug']
            }
        })
        expect(plan).toMatchObject({ platform: 'electron', mode: 'electron', headless: false, display: false, bidi: false })
    })

    it('treats other paths as a binary and honors chromedriver and version flags', async () => {
        const dir = tempDir()
        const binary = write(dir, 'dist/my-app')
        const plan = await electronPlan({
            target: 'electron',
            url: binary,
            chromedriver: 'drivers/chromedriver',
            electronVersion: '30.0.0',
            bidi: false
        }, ctx(dir))
        expect(plan.electron).toMatchObject({
            appBinaryPath: binary,
            chromedriver: path.join(dir, 'drivers', 'chromedriver'),
            electronVersion: '30.0.0'
        })
        expect(plan.capabilities).toMatchObject({
            browserVersion: '30.0.0',
            'wdio:chromedriverOptions': { binary: path.join(dir, 'drivers', 'chromedriver') },
            'goog:chromeOptions': { binary, args: [] }
        })
        expect(plan.capabilities).not.toHaveProperty('webSocketUrl', true)
        expect((plan.capabilities as Record<string, unknown>).webSocketUrl).toBe(false)
    })

    it('does not pin browserVersion from the electron package for a packaged binary', async () => {
        const dir = tempDir()
        installElectron(dir)
        const binary = write(dir, 'dist/my-app')
        const plan = await electronPlan({ target: 'electron', url: binary }, ctx(dir))
        expect(plan.capabilities).not.toHaveProperty('browserVersion')
        expect(plan.electron).not.toHaveProperty('electronVersion')
        expect((plan.capabilities as Record<string, unknown>)['goog:chromeOptions']).toMatchObject({ args: [] })
    })

    it('requires the electron package for an entry point', async () => {
        const dir = tempDir()
        write(dir, 'main.js')
        await expect(electronPlan({ target: 'electron', url: 'main.js' }, ctx(dir)))
            .rejects.toMatchObject({ code: 'MISSING_DEPENDENCY', package: 'electron' })
    })

    it('requires a detectable app when no path is given, and a file that exists', async () => {
        const dir = tempDir()
        installService(dir, false)
        await expect(electronPlan({ target: 'electron' }, ctx(dir)))
            .rejects.toMatchObject({ code: 'USAGE', message: expect.stringContaining('no build') })
        await expect(electronPlan({ target: 'electron', url: 'missing' }, ctx(dir))).rejects.toMatchObject({ code: 'USAGE' })
    })

    it('plans from a project directory and lets the service find the app', async () => {
        const dir = tempDir()
        installService(dir, true)
        const plan = await electronPlan({ target: 'electron', url: '.' }, ctx(dir))
        expect(plan.electron).toMatchObject({ rootDir: dir })
        expect(plan.electron).not.toHaveProperty('appBinaryPath')
        expect(plan.capabilities).not.toHaveProperty('goog:chromeOptions')
        expect((plan.capabilities as Record<string, unknown>)['wdio:electronServiceOptions']).not.toHaveProperty('appBinaryPath')
        expect(plan.notes).toContain(`Detected app binary: ${dir}/out/my-app`)
        expect((globalThis as { __electronDetectDir?: string }).__electronDetectDir).toBe(dir)
    })

    it('sends electron service output during detection to stderr, then restores stdout', async () => {
        const dir = tempDir()
        installElectron(dir)
        installService(dir, true, 'INFO electron-service:config: x')
        const stdout = vi.spyOn(process.stdout, 'write').mockImplementation(() => true)
        const stderr = vi.spyOn(process.stderr, 'write').mockImplementation(() => true)
        try {
            await electronPlan({ target: 'electron' }, ctx(dir))
            expect(stdout).not.toHaveBeenCalledWith('INFO electron-service:config: x\n')
            expect(stderr).toHaveBeenCalledWith('INFO electron-service:config: x\n')
            expect(process.stdout.write).toBe(stdout)
        } finally {
            vi.restoreAllMocks()
        }
    })

    it('restores stdout after concurrent detections finish in either order', async () => {
        const [a, b] = [tempDir(), tempDir()]
        installElectron(a)
        installService(a, true, 'INFO electron-service:config: x', 20)
        installElectron(b)
        installService(b, true, 'INFO electron-service:config: x', 80)
        const stdout = vi.spyOn(process.stdout, 'write').mockImplementation(() => true)
        vi.spyOn(process.stderr, 'write').mockImplementation(() => true)
        try {
            await Promise.all([electronPlan({ target: 'electron' }, ctx(a)), electronPlan({ target: 'electron' }, ctx(b))])
            expect(process.stdout.write).toBe(stdout)
            expect(stdout).not.toHaveBeenCalled()
        } finally {
            vi.restoreAllMocks()
        }
    })

    it('restores stdout when electron service detection throws', async () => {
        const dir = tempDir()
        installElectron(dir)
        installService(dir, false, 'INFO electron-service:config: x')
        const stdout = vi.spyOn(process.stdout, 'write').mockImplementation(() => true)
        vi.spyOn(process.stderr, 'write').mockImplementation(() => true)
        try {
            await expect(electronPlan({ target: 'electron' }, ctx(dir))).rejects.toMatchObject({ code: 'USAGE' })
            expect(process.stdout.write).toBe(stdout)
        } finally {
            vi.restoreAllMocks()
        }
    })

    it('plans a macOS app bundle directory as the app binary, not the project root', async () => {
        const dir = tempDir()
        installService(dir, true)
        const app = path.join(dir, 'MyApp.app')
        fs.mkdirSync(app)
        const plan = await electronPlan({ target: 'electron', url: 'MyApp.app' }, ctx(dir))
        expect(plan.electron).toMatchObject({ rootDir: dir, appBinaryPath: app })
        expect(plan.capabilities).toMatchObject({ 'goog:chromeOptions': { binary: app } })
    })

    it('resolves the service from the project directory when only the project has it', async () => {
        const dir = tempDir()
        const root = path.join(dir, 'app')
        installService(root, true)
        delete (globalThis as { __electronDetectDir?: string }).__electronDetectDir
        const plan = await electronPlan({ target: 'electron', url: 'app' }, ctx(dir))
        expect(plan.electron).toMatchObject({ rootDir: root })
        expect((globalThis as { __electronDetectDir?: string }).__electronDetectDir).toBe(root)
    })

    it('still resolves the service from the working directory when only the working directory has it', async () => {
        const dir = tempDir()
        installService(dir, true)
        const root = tempDir()
        delete (globalThis as { __electronDetectDir?: string }).__electronDetectDir
        const plan = await electronPlan({ target: 'electron', url: root }, ctx(dir))
        expect(plan.electron).toMatchObject({ rootDir: root })
        expect((globalThis as { __electronDetectDir?: string }).__electronDetectDir).toBe(root)
    })

    it('takes the service root from --root-dir for an entry point', async () => {
        const dir = tempDir()
        installService(dir, true)
        const root = path.join(dir, 'app')
        installElectron(root, '44.4.5')
        const entry = write(root, 'main.js')
        const plan = await electronPlan({ target: 'electron', url: 'app/main.js', rootDir: 'app' }, ctx(dir))
        expect(plan.electron).toMatchObject({ rootDir: root, appEntryPoint: entry })
        expect(plan.capabilities).toMatchObject({ browserVersion: '44.4.5' })
    })

    it('reads a service binary path from --capabilities relative to the working directory', async () => {
        const dir = tempDir()
        installService(dir, true)
        const binary = write(dir, 'dist/my-app')
        const plan = await electronPlan({
            target: 'electron',
            capabilities: JSON.stringify({ 'wdio:electronServiceOptions': { appBinaryPath: 'dist/my-app' } })
        }, ctx(dir))
        expect(plan.electron).toMatchObject({ appBinaryPath: binary })
        expect(plan.capabilities).toMatchObject({ 'goog:chromeOptions': { binary } })
    })

    it('requires the electron package for an entry point given in --capabilities', async () => {
        const dir = tempDir()
        installService(dir, true)
        write(dir, 'main.js')
        await expect(electronPlan({
            target: 'electron',
            capabilities: JSON.stringify({ 'wdio:electronServiceOptions': { appEntryPoint: 'main.js' } })
        }, ctx(dir))).rejects.toMatchObject({ code: 'MISSING_DEPENDENCY', package: 'electron' })
    })

    it('skips early detection when electronBuilderConfig is set', async () => {
        const dir = tempDir()
        installService(dir, false)
        delete (globalThis as { __electronDetectDir?: string }).__electronDetectDir
        const plan = await electronPlan({
            target: 'electron',
            capabilities: JSON.stringify({ 'wdio:electronServiceOptions': { electronBuilderConfig: { directories: {} } } })
        }, ctx(dir))
        expect(plan.capabilities).toMatchObject({ browserName: 'electron' })
        expect((globalThis as { __electronDetectDir?: string }).__electronDetectDir).toBeUndefined()
    })

    it('rejects a directory positional together with --root-dir', async () => {
        const dir = tempDir()
        installService(dir, true)
        await expect(electronPlan({ target: 'electron', url: '.', rootDir: '.' }, ctx(dir))).rejects.toMatchObject({ code: 'USAGE' })
    })

    it('requires --root-dir to be an existing directory', async () => {
        const dir = tempDir()
        installService(dir, true)
        write(dir, 'file.txt')
        await expect(electronPlan({ target: 'electron', url: '.', rootDir: 'missing' }, ctx(dir))).rejects.toMatchObject({ code: 'USAGE' })
        await expect(electronPlan({ target: 'electron', url: '.', rootDir: 'file.txt' }, ctx(dir))).rejects.toMatchObject({ code: 'USAGE' })
    })

    it('asks for a virtual display on Linux without one', async () => {
        const dir = tempDir()
        const binary = write(dir, 'MyApp')
        const bin = path.join(dir, 'bin')
        fs.mkdirSync(bin)
        fs.writeFileSync(path.join(bin, 'Xvfb'), '#!/bin/sh\n', { mode: 0o755 })
        const plan = await electronPlan({ target: 'electron', url: binary }, ctx(dir, { PATH: bin }))
        expect(plan.display).toBe(true)
    })
})

describe('buildPlan with electron', () => {
    it('keeps the user service options from --capabilities in the merged plan', async () => {
        const dir = tempDir()
        const binary = write(dir, 'dist/app')
        const plan = await buildPlan({
            target: 'electron',
            capabilities: JSON.stringify({ 'wdio:electronServiceOptions': { appBinaryPath: binary, appArgs: ['--x'] } })
        }, { name: 'default', runtimeDir: dir, argv: [], ...ctx(dir) })
        expect(plan.capabilities).toMatchObject({
            'wdio:electronServiceOptions': { appBinaryPath: binary, appArgs: ['--x'], captureMainProcessLogs: true }
        })
    })

    it('resolves relative service paths from --capabilities against the working directory', async () => {
        const dir = tempDir()
        installElectron(dir)
        const binary = write(dir, 'dist/my-app')
        const entry = write(dir, 'main.js')
        const env = { DISPLAY: ':1' }
        const binPlan = await buildPlan({
            target: 'electron',
            capabilities: JSON.stringify({ 'wdio:electronServiceOptions': { appBinaryPath: 'dist/my-app' } })
        }, { name: 'default', runtimeDir: dir, argv: [], ...ctx(dir, env) })
        expect(binPlan.capabilities).toMatchObject({
            'wdio:electronServiceOptions': { appBinaryPath: binary },
            'goog:chromeOptions': { binary }
        })
        const entryPlan = await buildPlan({
            target: 'electron',
            capabilities: JSON.stringify({ 'wdio:electronServiceOptions': { appEntryPoint: 'main.js' } })
        }, { name: 'default', runtimeDir: dir, argv: [], ...ctx(dir, env) })
        expect(entryPlan.capabilities).toMatchObject({
            'wdio:electronServiceOptions': { appEntryPoint: entry }
        })
    })
})

describe('launchElectron', () => {
    it('passes one capability object to startWdioSession, as @wdio/electron-service 11 requires', async () => {
        const dir = tempDir()
        const pkg = path.join(dir, 'node_modules', '@wdio', 'electron-service')
        fs.mkdirSync(pkg, { recursive: true })
        fs.writeFileSync(path.join(pkg, 'package.json'), JSON.stringify({ name: '@wdio/electron-service', type: 'module', main: 'index.js' }))
        fs.writeFileSync(path.join(pkg, 'index.js'), [
            'export async function startWdioSession (...args) { globalThis.__electronStartArgs = args; return { capabilities: {} } }',
            'export async function cleanupWdioSession () {}',
            'export function createElectronCapabilities () { return {} }'
        ].join('\n'))
        const capabilities = { browserName: 'electron', 'wdio:electronServiceOptions': { appBinaryPath: '/app' } }

        await launchElectron({ cwd: dir, capabilities } as unknown as OpenPlan)

        expect((globalThis as { __electronStartArgs?: unknown }).__electronStartArgs).toEqual([capabilities, { rootDir: dir }])
    })

    it('starts the service from the plan root directory', async () => {
        const dir = tempDir()
        const root = path.join(dir, 'app')
        installService(root, true)
        delete (globalThis as { __electronStartArgs?: unknown }).__electronStartArgs
        await launchElectron({ cwd: dir, capabilities: {}, electron: { rootDir: root } } as unknown as OpenPlan)
        expect((globalThis as { __electronStartArgs?: unknown }).__electronStartArgs).toEqual([{}, { rootDir: root }])
    })
})
