import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import type { acquireTunnel as AcquireTunnel, TunnelPlan } from '../../src/targets/tunnels.js'

let acquireTunnel: typeof AcquireTunnel

const warn = vi.hoisted(() => vi.fn())
vi.mock('@wdio/logger', () => ({ default: () => ({ warn, info: vi.fn(), debug: vi.fn(), error: vi.fn() }) }))

interface Call { op: 'start' | 'stop', opts?: Record<string, unknown> }
const fake = globalThis as unknown as { __bsCalls: Call[], __bsStartError?: Error, __bsStartDelayMs?: number, __bsStopHold?: Promise<void> }
const CREDS = { user: 'bs-user', key: 'bs-key' }
const ops = () => fake.__bsCalls.map((c) => c.op)
const starts = () => fake.__bsCalls.filter((c) => c.op === 'start')

let dir: string
let entry: string

beforeEach(async () => {
    vi.resetModules()
    acquireTunnel = (await import('../../src/targets/tunnels.js')).acquireTunnel
})
const tunnelPlan = (name: string, extra: Partial<TunnelPlan> = {}): TunnelPlan => ({ provider: 'browserstack', package: 'browserstack-local', entry, name, ...extra })

beforeEach(() => {
    dir = fs.mkdtempSync(path.join(os.tmpdir(), 'wdio-tunnel-'))
    entry = path.join(dir, 'named.cjs')
    fs.writeFileSync(entry, `class Local {
    start (opts, cb) {
        globalThis.__bsCalls.push({ op: 'start', opts })
        setTimeout(() => cb(globalThis.__bsStartError), globalThis.__bsStartDelayMs ?? 0)
    }
    stop (cb) {
        globalThis.__bsCalls.push({ op: 'stop' })
        const hold = globalThis.__bsStopHold
        if (hold) { hold.then(() => cb()) } else { cb() }
    }
}
module.exports = { Local }\n`)
    fs.writeFileSync(path.join(dir, 'default.cjs'), `class Local {
    start (opts, cb) {
        globalThis.__bsCalls.push({ op: 'start', opts })
        setTimeout(() => cb(globalThis.__bsStartError), globalThis.__bsStartDelayMs ?? 0)
    }
    stop (cb) {
        globalThis.__bsCalls.push({ op: 'stop' })
        const hold = globalThis.__bsStopHold
        if (hold) { hold.then(() => cb()) } else { cb() }
    }
}
module.exports = (() => ({ Local }))()\n`)
    fake.__bsCalls = []
    delete fake.__bsStartError
    delete fake.__bsStartDelayMs
    delete fake.__bsStopHold
    warn.mockClear()
})

afterEach(() => {
    fs.rmSync(dir, { recursive: true, force: true })
})

describe('acquireTunnel (BrowserStack)', () => {
    it('starts Local with the identifier and without force', async () => {
        const release = await acquireTunnel(tunnelPlan('wdio-session-1'), CREDS)
        expect(starts()).toEqual([{ op: 'start', opts: { key: 'bs-key', localIdentifier: 'wdio-session-1', onlyAutomate: true } }])
        await release()
    })

    it('passes force only when the plan asks for it', async () => {
        const release = await acquireTunnel(tunnelPlan('forced', { force: true }), CREDS)
        expect(starts()[0].opts).toMatchObject({ force: true })
        await release()
    })

    it('shares one tunnel between launches with the same name and stops it on the last release', async () => {
        const first = await acquireTunnel(tunnelPlan('shared'), CREDS)
        const second = await acquireTunnel(tunnelPlan('shared'), CREDS)
        await first()
        expect(ops()).toEqual(['start'])
        await second()
        expect(ops()).toEqual(['start', 'stop'])
    })

    it('starts once for concurrent acquires while the start is pending', async () => {
        fake.__bsStartDelayMs = 20
        const releases = await Promise.all([acquireTunnel(tunnelPlan('pending'), CREDS), acquireTunnel(tunnelPlan('pending'), CREDS)])
        expect(starts()).toHaveLength(1)
        await Promise.all(releases.map((release) => release()))
        expect(ops()).toEqual(['start', 'stop'])
    })

    it('keeps the tunnel up for a launch that joins before the release runs', async () => {
        const releaseA = await acquireTunnel(tunnelPlan('joined'), CREDS)
        const next = acquireTunnel(tunnelPlan('joined'), CREDS)
        await Promise.resolve()
        await releaseA()
        expect(ops()).toEqual(['start'])
        await (await next)()
        expect(ops()).toEqual(['start', 'stop'])
    })

    it('a same-tick acquire keeps the tunnel up and starts no second one', async () => {
        const releaseA = await acquireTunnel(tunnelPlan('same-tick'), CREDS)
        const next = acquireTunnel(tunnelPlan('same-tick'), CREDS)
        await releaseA()
        expect(starts()).toHaveLength(1)
        expect(ops()).toEqual(['start'])
        await (await next)()
        expect(ops()).toEqual(['start', 'stop'])
    })

    it('starts a separate tunnel for each name', async () => {
        const a = await acquireTunnel(tunnelPlan('a'), CREDS)
        const b = await acquireTunnel(tunnelPlan('b'), CREDS)
        expect(starts()).toHaveLength(2)
        await Promise.all([a(), b()])
    })

    it('reuses a tunnel another process already runs without stopping it', async () => {
        fake.__bsStartError = new Error('Another BrowserStack Local client is running with this key')
        const release = await acquireTunnel(tunnelPlan('taken'), CREDS)
        await release()
        expect(ops()).toEqual(['start'])
        expect(warn).toHaveBeenCalledWith(expect.stringContaining('this is not confirmed'))
    })

    it('fails a generated name instead of reusing a tunnel it cannot confirm', async () => {
        fake.__bsStartError = new Error('Another BrowserStack Local client is running with this key')
        await expect(acquireTunnel(tunnelPlan('wdio-session-0a1b2c3d', { generatedName: true }), CREDS)).rejects.toMatchObject({
            code: 'SESSION_START_FAILED',
            message: expect.stringMatching(/Another BrowserStack Local client is running with this key\..*--tunnel-name.*--tunnel-force/)
        })
        expect(ops()).toEqual(['start'])
    })

    it('rejects other start errors and retries on the next acquire', async () => {
        fake.__bsStartError = new Error('boom')
        await expect(acquireTunnel(tunnelPlan('broken'), CREDS)).rejects.toMatchObject({ code: 'SESSION_START_FAILED' })
        delete fake.__bsStartError
        const release = await acquireTunnel(tunnelPlan('broken'), CREDS)
        expect(starts()).toHaveLength(2)
        await release()
    })

    it('waits for a pending stop before starting the same name again', async () => {
        let finishStop: () => void = () => {}
        fake.__bsStopHold = new Promise<void>((resolve) => { finishStop = () => resolve() })
        const release = await acquireTunnel(tunnelPlan('restart'), CREDS)
        const stopping = release()
        const next = acquireTunnel(tunnelPlan('restart'), CREDS)
        await new Promise((resolve) => setTimeout(resolve, 20))
        expect(starts()).toHaveLength(1)
        finishStop()
        await stopping
        const again = await next
        expect(starts()).toHaveLength(2)
        expect(ops()).toEqual(['start', 'stop', 'start'])
        await again()
    })

    it('reads Local from a default export', async () => {
        const release = await acquireTunnel(tunnelPlan('interop', { entry: path.join(dir, 'default.cjs') }), CREDS)
        expect(starts()).toHaveLength(1)
        await release()
    })
})

interface LibCall { lib: string, op: string, opts?: Record<string, unknown> }
const rec = globalThis as unknown as { __tunnelCalls: LibCall[], __sauceStartErrors: string[], __ltMode?: 'false' | 'reject', __tbExited?: boolean }
const libOps = (lib: string) => rec.__tunnelCalls.filter((c) => c.lib === lib).map((c) => c.op)
const libStarts = (lib: string) => rec.__tunnelCalls.filter((c) => c.lib === lib && c.op === 'start')
const libPlan = (provider: TunnelPlan['provider'], file: string, name: string, extra: Partial<TunnelPlan> = {}): TunnelPlan => ({ provider, package: file, entry: path.join(dir, file), name, ...extra })

// checkBinary searches java.cmd on win32 (PATHEXT) and plain java elsewhere
const stubJavaOnPath = () => {
    const bin = path.join(dir, 'bin')
    fs.mkdirSync(bin)
    const win = process.platform === 'win32'
    fs.writeFileSync(path.join(bin, win ? 'java.cmd' : 'java'), win ? '@echo off\r\n' : '#!/bin/sh\n', { mode: 0o755 })
    vi.stubEnv('PATH', bin)
}

const SAUCE_FAKE = `class SauceLabs {
    constructor (opts) { globalThis.__tunnelCalls.push({ lib: 'saucelabs', op: 'new', opts }) }
    startSauceConnect (opts) {
        globalThis.__tunnelCalls.push({ lib: 'saucelabs', op: 'start', opts })
        const error = globalThis.__sauceStartErrors.shift()
        if (error) return Promise.reject(new Error(error))
        return Promise.resolve({ close: () => { globalThis.__tunnelCalls.push({ lib: 'saucelabs', op: 'stop' }); return Promise.resolve() } })
    }
}
module.exports = { __esModule: true, default: SauceLabs }
`
const TESTINGBOT_FAKE = `module.exports = (opts, cb) => {
    globalThis.__tunnelCalls.push({ lib: 'testingbot', op: 'start', opts })
    setImmediate(() => cb(null, { exitCode: globalThis.__tbExited ? 1 : null, signalCode: null, close: (done) => { globalThis.__tunnelCalls.push({ lib: 'testingbot', op: 'stop' }); done() } }))
}
`
const LAMBDATEST_FAKE = `class Tunnel {
    start (opts) {
        globalThis.__tunnelCalls.push({ lib: 'lambdatest', op: 'start', opts })
        this.proc = { exitCode: null, signalCode: null, kill: () => globalThis.__tunnelCalls.push({ lib: 'lambdatest', op: 'kill' }) }
        if (globalThis.__ltMode === 'false') return Promise.resolve(false)
        if (globalThis.__ltMode === 'reject') return Promise.reject(true)
        return Promise.resolve(true)
    }
    stop () { globalThis.__tunnelCalls.push({ lib: 'lambdatest', op: 'stop' }); return Promise.resolve(true) }
}
module.exports = Tunnel
module.exports.Tunnel = Tunnel
`

describe('acquireTunnel (Sauce Labs, TestingBot, LambdaTest)', () => {
    beforeEach(() => {
        rec.__tunnelCalls = []
        rec.__sauceStartErrors = []
        rec.__ltMode = undefined
        rec.__tbExited = false
        fs.writeFileSync(path.join(dir, 'sauce.cjs'), SAUCE_FAKE)
        fs.writeFileSync(path.join(dir, 'testingbot.cjs'), TESTINGBOT_FAKE)
        fs.writeFileSync(path.join(dir, 'lambdatest.cjs'), LAMBDATEST_FAKE)
    })

    afterEach(() => {
        vi.unstubAllEnvs()
    })

    it('starts Sauce Connect in the plan region with the tunnel name and stops it on the last release', async () => {
        const a = await acquireTunnel(libPlan('saucelabs', 'sauce.cjs', 'sc-1', { region: 'eu-central-1' }), CREDS)
        const b = await acquireTunnel(libPlan('saucelabs', 'sauce.cjs', 'sc-1', { region: 'eu-central-1' }), CREDS)
        expect(rec.__tunnelCalls[0]).toMatchObject({ op: 'new', opts: { user: 'bs-user', key: 'bs-key', region: 'eu-central-1' } })
        expect(libStarts('saucelabs')).toEqual([{ lib: 'saucelabs', op: 'start', opts: { tunnelName: 'sc-1', apiAddress: expect.stringMatching(/^:\d+$/), metadata: 'runner=wdio-session', logger: expect.any(Function) } }])
        await a()
        expect(libOps('saucelabs')).toEqual(['new', 'start'])
        await b()
        expect(libOps('saucelabs')).toEqual(['new', 'start', 'stop'])
    })

    it('retries Sauce Connect on ENOENT and gives up after three attempts in total', async () => {
        rec.__sauceStartErrors = ['ENOENT one', 'ENOENT two', 'ENOENT three']
        await expect(acquireTunnel(libPlan('saucelabs', 'sauce.cjs', 'sc-retry'), CREDS)).rejects.toMatchObject({
            code: 'SESSION_START_FAILED',
            message: expect.stringContaining('ENOENT three')
        })
        expect(libStarts('saucelabs')).toHaveLength(3)
    })

    it('succeeds when a retry after ENOENT succeeds', async () => {
        rec.__sauceStartErrors = ['ENOENT once']
        const release = await acquireTunnel(libPlan('saucelabs', 'sauce.cjs', 'sc-retry-ok'), CREDS)
        expect(libStarts('saucelabs')).toHaveLength(2)
        await release()
    })

    it('fails Sauce Connect at once on errors other than ENOENT', async () => {
        rec.__sauceStartErrors = ['bad credentials']
        await expect(acquireTunnel(libPlan('saucelabs', 'sauce.cjs', 'sc-bad'), CREDS)).rejects.toMatchObject({ code: 'SESSION_START_FAILED' })
        expect(libStarts('saucelabs')).toHaveLength(1)
    })

    it('fails TestingBot with MISSING_BINARY when java is not on PATH', async () => {
        vi.stubEnv('PATH', '')
        await expect(acquireTunnel(libPlan('testingbot', 'testingbot.cjs', 'tb-1'), CREDS)).rejects.toMatchObject({ code: 'MISSING_BINARY' })
        expect(libStarts('testingbot')).toHaveLength(0)
    })

    it('starts the TestingBot tunnel with its identifier and closes it on the last release', async () => {
        stubJavaOnPath()
        const a = await acquireTunnel(libPlan('testingbot', 'testingbot.cjs', 'tb-1'), CREDS)
        const b = await acquireTunnel(libPlan('testingbot', 'testingbot.cjs', 'tb-1'), CREDS)
        expect(libStarts('testingbot')).toEqual([{ lib: 'testingbot', op: 'start', opts: { apiKey: 'bs-user', apiSecret: 'bs-key', 'tunnel-identifier': 'tb-1', 'se-port': expect.any(Number), metricsPort: expect.any(Number) } }])
        await a()
        expect(libOps('testingbot')).toEqual(['start'])
        await b()
        expect(libOps('testingbot')).toEqual(['start', 'stop'])
    })

    it('starts the LambdaTest tunnel by name and stops it on the last release', async () => {
        const a = await acquireTunnel(libPlan('testmu', 'lambdatest.cjs', 'lt-1'), CREDS)
        const b = await acquireTunnel(libPlan('testmu', 'lambdatest.cjs', 'lt-1'), CREDS)
        expect(libStarts('lambdatest')).toEqual([{ lib: 'lambdatest', op: 'start', opts: { user: 'bs-user', key: 'bs-key', tunnelName: 'lt-1' } }])
        await a()
        expect(libOps('lambdatest')).toEqual(['start'])
        await b()
        expect(libOps('lambdatest')).toEqual(['start', 'stop'])
    })

    it('fails LambdaTest when start resolves anything but true', async () => {
        rec.__ltMode = 'false'
        await expect(acquireTunnel(libPlan('testmu', 'lambdatest.cjs', 'lt-false'), CREDS)).rejects.toMatchObject({
            code: 'SESSION_START_FAILED',
            message: 'LambdaTest Tunnel did not start.'
        })
        expect(libOps('lambdatest')).toEqual(['start', 'stop', 'kill'])
    })

    it('reads a non-Error LambdaTest rejection as a readable message', async () => {
        rec.__ltMode = 'reject'
        await expect(acquireTunnel(libPlan('testmu', 'lambdatest.cjs', 'lt-reject'), CREDS)).rejects.toMatchObject({
            code: 'SESSION_START_FAILED',
            message: 'LambdaTest Tunnel failed to start: true'
        })
        expect(libOps('lambdatest')).toEqual(['start', 'stop', 'kill'])
    })

    it('does not wait for a TestingBot tunnel that already exited', async () => {
        stubJavaOnPath()
        rec.__tbExited = true
        const release = await acquireTunnel(libPlan('testingbot', 'testingbot.cjs', 'tb-exited'), CREDS)
        await release()
        expect(libOps('testingbot')).toEqual(['start'])
    })

    it('starts a separate Sauce Connect for the same name in another region', async () => {
        const eu = await acquireTunnel(libPlan('saucelabs', 'sauce.cjs', 'sc-region', { region: 'eu-central-1' }), CREDS)
        const us = await acquireTunnel(libPlan('saucelabs', 'sauce.cjs', 'sc-region', { region: 'us-west-1' }), CREDS)
        expect(libStarts('saucelabs')).toHaveLength(2)
        await Promise.all([eu(), us()])
    })
})
