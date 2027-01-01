import type * as NodeModule from 'node:module'
import type * as UtilsNode from '@wdio/utils/node'
import { beforeEach, describe, expect, it, vi } from 'vitest'

const state = vi.hoisted(() => ({ requireCalls: [] as string[] }))

vi.mock('node:module', async (importActual) => {
    const actual = await importActual<typeof NodeModule>()
    const createRequire = () => ((id: string) => {
        state.requireCalls.push(id)
        return { expect: Object.assign((v: unknown) => `matchers:${v}`, { soft: 'soft' }), setDefaultOptions: vi.fn() }
    }) as unknown as NodeJS.Require
    return { ...actual, default: { ...actual, createRequire }, createRequire }
})

const resolveOptionalDependency = vi.hoisted(() => vi.fn())
vi.mock('@wdio/utils/node', async (importActual) => ({
    ...await importActual<typeof UtilsNode>(),
    resolveOptionalDependency
}))

import vm from 'node:vm'
import { getExecContext, type ExecOptions } from '../../src/exec/context.js'
import { IMPORT_FN } from '../../src/exec/transform.js'
import type { Session } from '../../src/session.js'

const makeSession = (execOptions?: ExecOptions) => {
    const store = new Map<string, unknown>()
    return {
        name: 'test',
        cwd: process.cwd(),
        artifactsDir: '/tmp',
        browser: { options: { waitforTimeout: 1234 }, $: vi.fn(), $$: vi.fn() },
        execOptions,
        get: (key: string) => store.get(key),
        set: (key: string, value: unknown) => store.set(key, value)
    } as unknown as Session
}

describe('exec context expect', () => {
    beforeEach(() => {
        state.requireCalls.length = 0
        resolveOptionalDependency.mockReset()
    })

    it('does not load expect-webdriverio when code does not use it', async () => {
        resolveOptionalDependency.mockResolvedValue('/p/expect-webdriverio/index.js')
        const ctx = await getExecContext(makeSession())
        expect(vm.runInContext('1 + 1', ctx.context)).toBe(2)
        expect(state.requireCalls).toEqual([])
    })

    it('loads it on first use of expect', async () => {
        resolveOptionalDependency.mockResolvedValue('/p/expect-webdriverio/index.js')
        const ctx = await getExecContext(makeSession())
        expect(vm.runInContext('expect(5)', ctx.context)).toBe('matchers:5')
        expect(vm.runInContext('expect.soft', ctx.context)).toBe('soft')
        expect(state.requireCalls).toEqual(['/p/expect-webdriverio/index.js'])
    })

    it('fails with MISSING_DEPENDENCY only when expect is used and the package is missing', async () => {
        resolveOptionalDependency.mockResolvedValue(null)
        const ctx = await getExecContext(makeSession())
        expect(vm.runInContext('1 + 1', ctx.context)).toBe(2)
        expect(() => vm.runInContext('expect(1)', ctx.context)).toThrow(expect.objectContaining({
            code: 'MISSING_DEPENDENCY',
            package: 'expect-webdriverio'
        }))
    })

    it('routes $ and $$ selector queries to the held BiDi frame when active', async () => {
        resolveOptionalDependency.mockResolvedValue(null)
        const s = makeSession()
        Object.assign(s.browser, {
            $: vi.fn((sel: string) => `top:${sel}`),
            $$: vi.fn((sel: string) => [`top:${sel}`])
        })
        const ctx = await getExecContext(s)
        expect(vm.runInContext("$('h1')", ctx.context)).toBe('top:h1')
        expect(vm.runInContext("$$('li')", ctx.context)).toEqual(['top:li'])

        s.set('activeContext', {
            $: (sel: string) => `frame:${sel}`,
            $$: (sel: string) => [`frame:${sel}`]
        })
        expect(vm.runInContext("$('h2')", ctx.context)).toBe('frame:h2')
        expect(vm.runInContext("$$('button')", ctx.context)).toEqual(['frame:button'])
    })

    it('exposes process, fetch globals, and Buffer by default', async () => {
        const ctx = await getExecContext(makeSession())
        expect(vm.runInContext(
            '[typeof process, typeof fetch, typeof Headers, typeof Request, typeof Response, typeof FormData, typeof Buffer]',
            ctx.context
        )).toEqual(['object', 'function', 'function', 'function', 'function', 'function', 'function'])
    })

    it('omits process, fetch, Buffer, and imports in restricted mode while keeping browser, timers, pure globals, and expect', async () => {
        resolveOptionalDependency.mockResolvedValue('/p/expect-webdriverio/index.js')
        const ctx = await getExecContext(makeSession({ restricted: true }))
        expect(vm.runInContext(
            '[typeof process, typeof fetch, typeof Headers, typeof Request, typeof Response, typeof FormData, typeof Buffer]',
            ctx.context
        )).toEqual(['undefined', 'undefined', 'undefined', 'undefined', 'undefined', 'undefined', 'undefined'])
        expect(vm.runInContext(
            '[typeof browser, typeof $, typeof $$, typeof ref, typeof console.log, typeof setTimeout, typeof URL, typeof structuredClone, typeof TextEncoder, expect(3)]',
            ctx.context
        )).toEqual(['object', 'function', 'function', 'function', 'function', 'function', 'function', 'function', 'function', 'matchers:3'])
        await expect(
            vm.runInContext(`${IMPORT_FN}('node:fs')`, ctx.context)
        ).rejects.toThrow(/Imports are disabled in restricted exec mode/)
    })
})
