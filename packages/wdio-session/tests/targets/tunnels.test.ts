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
