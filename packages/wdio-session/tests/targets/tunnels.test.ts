import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import type { acquireTunnel as AcquireTunnel, TunnelPlan } from '../../src/targets/tunnels.js'

let acquireTunnel: typeof AcquireTunnel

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
const tunnelPlan = (name: string, extra: Partial<TunnelPlan> = {}): TunnelPlan => ({ provider: 'browserstack', package: 'browserstack-local', entry, name, force: true, ...extra })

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
})

afterEach(() => {
    fs.rmSync(dir, { recursive: true, force: true })
})

describe('acquireTunnel (BrowserStack)', () => {
    it('starts Local with the identifier and force, so it replaces other running Local instances', async () => {
        const release = await acquireTunnel(tunnelPlan('wdio-session-1'), CREDS)
        expect(starts()).toEqual([{ op: 'start', opts: { key: 'bs-key', localIdentifier: 'wdio-session-1', force: true, onlyAutomate: true } }])
        await release()
    })

    it('starts a generated tunnel without force, so concurrent generated names coexist', async () => {
        const release = await acquireTunnel(tunnelPlan('wdio-session-2', { force: false }), CREDS)
        expect(starts()).toEqual([{ op: 'start', opts: { key: 'bs-key', localIdentifier: 'wdio-session-2', force: false, onlyAutomate: true } }])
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

    it('rejects when another client holds the key instead of reusing it', async () => {
        const error = new Error('Another BrowserStack Local client is running with this key')
        fake.__bsStartError = error
        await expect(acquireTunnel(tunnelPlan('taken'), CREDS)).rejects.toBe(error)
        expect(ops()).toEqual(['start'])
    })

    it('rejects other start errors as-is and retries on the next acquire', async () => {
        const error = new Error('boom')
        fake.__bsStartError = error
        await expect(acquireTunnel(tunnelPlan('broken'), CREDS)).rejects.toBe(error)
        expect(starts()).toHaveLength(1)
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
