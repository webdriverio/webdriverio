import { randomUUID } from 'node:crypto'
import { pathToFileURL } from 'node:url'

import logger from '@wdio/logger'

import { SessionError } from '../errors.js'
import type { CloudProviderId } from './cloud.js'

const log = logger('@wdio/session:tunnel')

export interface TunnelPlan {
    provider: CloudProviderId
    package: string
    entry: string
    name: string
    force?: boolean
    generatedName?: boolean
    region?: string
}

export interface TunnelCreds {
    user: string
    key: string
}

interface TunnelHandle {
    stop: () => Promise<void>
}

interface Starter {
    start: (plan: TunnelPlan, creds: TunnelCreds) => Promise<TunnelHandle | 'external'>
}

interface Tunnel {
    started: Promise<TunnelHandle | undefined>
    users: number
}

const BS_ALREADY_RUNNING = /another browserstack local client is running|server is listening on port/i

interface BrowserStackLocal {
    start: (opts: Record<string, unknown>, cb: (err?: Error) => void) => void
    stop: (cb: () => void) => void
}
type BrowserStackLocalCtor = new () => BrowserStackLocal

const STARTERS: Partial<Record<CloudProviderId, Starter>> = {
    browserstack: {
        start: async (plan, creds) => {
            const mod = await import(pathToFileURL(plan.entry).href) as { Local?: BrowserStackLocalCtor, default?: { Local?: BrowserStackLocalCtor } }
            const Local = mod.Local ?? mod.default?.Local
            if (!Local) {
                throw new SessionError('SESSION_START_FAILED', 'browserstack-local did not export Local.')
            }
            const client = new Local()
            try {
                await new Promise<void>((resolve, reject) => client.start({
                    key: creds.key,
                    localIdentifier: plan.name,
                    onlyAutomate: true,
                    ...(plan.force ? { force: true } : {})
                }, (err) => err ? reject(err) : resolve()))
            } catch (err) {
                if (!plan.force && BS_ALREADY_RUNNING.test((err as Error).message)) {
                    if (plan.generatedName) {
                        throw new SessionError('SESSION_START_FAILED', `BrowserStack Local could not start "${plan.name}": ${(err as Error).message}. Pass --tunnel-name <shared name> to reuse a tunnel started with that name, or --tunnel-force to replace the running one.`, { cause: err })
                    }
                    log.warn(`BrowserStack Local reported that another client or port is busy. Assuming it is a running "${plan.name}" tunnel and reusing it; this is not confirmed. It stops when the process that started it stops it.`)
                    return 'external'
                }
                throw new SessionError('SESSION_START_FAILED', `BrowserStack Local failed to start: ${(err as Error).message}`, { cause: err })
            }
            return { stop: () => new Promise((resolve) => client.stop(() => resolve())) }
        }
    }
}

// Tunnels are process-wide: launches in this process that name the same tunnel share one.
const running = new Map<string, Tunnel>()
const stopping = new Map<string, Promise<void>>()

export function defaultTunnelName () {
    return `wdio-session-${randomUUID().slice(0, 8)}`
}

export async function acquireTunnel (plan: TunnelPlan, creds: TunnelCreds): Promise<() => Promise<void>> {
    const starter = STARTERS[plan.provider]
    if (!starter) {
        throw new SessionError('INTERNAL', `No tunnel starter for ${plan.provider}.`)
    }
    const key = `${plan.provider}\0${creds.user}\0${plan.name}`
    while (stopping.has(key)) {
        await stopping.get(key)?.catch(() => undefined)
    }
    let tunnel = running.get(key)
    if (!tunnel) {
        const created: Tunnel = { users: 0, started: starter.start(plan, creds).then((started) => started === 'external' ? undefined : started) }
        tunnel = created
        running.set(key, created)
        created.started.catch(() => {
            if (running.get(key) === created) {
                running.delete(key)
            }
        })
    }
    const record = tunnel
    record.users++
    const handle = await record.started
    return async () => {
        if (--record.users > 0) {
            return
        }
        if (running.get(key) === record) {
            running.delete(key)
        }
        const done = handle?.stop() ?? Promise.resolve()
        stopping.set(key, done)
        try {
            await done
        } finally {
            if (stopping.get(key) === done) {
                stopping.delete(key)
            }
        }
    }
}