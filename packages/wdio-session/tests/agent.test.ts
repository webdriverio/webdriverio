import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'

import { fileURLToPath } from 'node:url'
import { EventEmitter } from 'node:events'

import { afterEach, describe, expect, it, vi } from 'vitest'
import type { SnapshotNode } from '@wdio/snapshot'

import { createAgentSession, type AgentActionEvent, SessionError } from '../src/agent.js'
import { IMPLEMENTATIONS } from '../src/actions/index.js'
import { DEFAULT_EXEC_TIMEOUT } from '../src/constants.js'

const contextManager = vi.hoisted(() => ({ current: 'page', getCurrentContext: vi.fn(), setCurrentContext: vi.fn() }))
vi.mock('webdriverio', () => ({
    getContextManager: () => contextManager
}))

function mockBrowser (overrides: Record<string, unknown> = {}) {
    return {
        capabilities: { browserName: 'chrome' },
        isBidi: true,
        sessionSubscribe: vi.fn().mockResolvedValue(undefined),
        on: vi.fn(),
        off: vi.fn(),
        deleteSession: vi.fn(),
        getUrl: vi.fn().mockResolvedValue('https://example.com/shop'),
        ...overrides
    } as unknown as WebdriverIO.Browser
}

const ANDROID_XML = fs.readFileSync(fileURLToPath(new URL('../../wdio-snapshot/tests/__fixtures__/pagesource/android.xml', import.meta.url)), 'utf-8')

const document = (name: string, children: SnapshotNode[]): SnapshotNode => ({ role: 'document', name, children })
const pay = { role: 'button', name: 'Pay', ref: 'e1', interactive: true }

/** a page whose tree and URL are whatever `page` holds right now */
function pageBrowser (page: { url: string, tree: SnapshotNode }) {
    return mockBrowser({
        isBidi: false,
        getUrl: vi.fn(async () => page.url),
        getWindowHandles: vi.fn(async () => ['w1']),
        execute: vi.fn(async () => ({ tree: page.tree, refs: [{ id: 'e1', role: 'button', name: 'Pay', candidates: [{ selector: '#pay' }] }], counter: 1 }))
    })
}

describe('createAgentSession', () => {
    const dirs: string[] = []
    const tmp = () => {
        const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'wdio-agent-test-'))
        dirs.push(dir)
        return dir
    }

    afterEach(() => {
        for (const dir of dirs.splice(0)) {
            fs.rmSync(dir, { recursive: true, force: true })
        }
    })

    it('wraps a browser it does not own and keeps the history in memory', async () => {
        const artifactsDir = tmp()
        const browser = mockBrowser()
        const agent = await createAgentSession(browser, { artifactsDir })

        expect(agent.browser).toBe(browser)
        expect(agent.session.plan).toMatchObject({ target: 'agent', detach: true, platform: 'browser', label: 'chrome' })
        agent.session.history.append({ kind: 'action', code: 'await $(\'#a\').click()' })
        expect(agent.history.map((entry) => entry.code)).toEqual(['await $(\'#a\').click()'])
        expect(fs.existsSync(path.join(artifactsDir, 'history.json'))).toBe(false)
    })

    it('creates a temporary artifacts directory when none is given and removes it on dispose', async () => {
        const agent = await createAgentSession(pageBrowser({ url: 'http://x/', tree: document('Shop', [pay]) }))
        dirs.push(agent.session.artifactsDir)
        expect(fs.existsSync(agent.session.artifactsDir)).toBe(true)
        expect(agent.session.artifactsDir.startsWith(os.tmpdir())).toBe(true)
        const snapshot = await agent.snapshot({ fileOnly: true })
        expect(fs.existsSync(snapshot.file!)).toBe(true)

        await agent.dispose()
        expect(fs.existsSync(agent.session.artifactsDir)).toBe(false)
    })

    it('leaves a caller-supplied artifacts directory intact on dispose', async () => {
        const artifactsDir = tmp()
        const agent = await createAgentSession(pageBrowser({ url: 'http://x/', tree: document('Shop', [pay]) }), { artifactsDir })
        const snapshot = await agent.snapshot({ fileOnly: true })
        expect(fs.existsSync(snapshot.file!)).toBe(true)

        await agent.dispose()
        expect(fs.existsSync(artifactsDir)).toBe(true)
        expect(fs.existsSync(snapshot.file!)).toBe(true)
    })

    it('lists the actions that apply to the platform', async () => {
        const web = await createAgentSession(mockBrowser(), { artifactsDir: tmp() })
        const names = web.actions.map((spec) => spec.name)
        expect(names).toEqual(expect.arrayContaining(['click', 'fill', 'snapshot', 'navigate']))
        expect(names).not.toContain('tap')
        expect(names).not.toContain('swipe')

        const android = await createAgentSession(mockBrowser({
            capabilities: { platformName: 'Android' },
            isBidi: false
        }), { artifactsDir: tmp() })
        const mobile = android.actions.map((spec) => spec.name)
        expect(mobile).toEqual(expect.arrayContaining(['tap', 'swipe']))
        expect(mobile).not.toContain('navigate')
    })

    it('runs actions through the session dispatcher and returns their code', async () => {
        const agent = await createAgentSession(mockBrowser(), { artifactsDir: tmp() })
        const dispatch = vi.spyOn(agent.session, 'dispatch').mockResolvedValue({ text: 'Clicked e3', code: 'await $(\'#buy\').click()' })
        await expect(agent.run('click', { target: 'e3' })).resolves.toEqual({ text: 'Clicked e3', code: 'await $(\'#buy\').click()' })
        expect(dispatch).toHaveBeenCalledWith({ action: 'click', args: { target: 'e3' }, cwd: agent.session.cwd }, { detail: true })
    })

    it('looks up refs with or without the @ prefix', async () => {
        const agent = await createAgentSession(mockBrowser(), { artifactsDir: tmp() })
        agent.session.refs.set({ id: 'e3', kind: 'web', role: 'button', name: 'Buy', candidates: ['role/button[name="Buy"]'], generation: 1 })
        expect(agent.ref('e3')?.name).toBe('Buy')
        expect(agent.ref('@e3')?.candidates).toEqual(['role/button[name="Buy"]'])
        expect(agent.ref('e99')).toBeUndefined()
    })

    it('captures network events by default and console events only when asked', async () => {
        const networkOnly = mockBrowser()
        await createAgentSession(networkOnly, { artifactsDir: tmp() })
        expect(networkOnly.sessionSubscribe).toHaveBeenCalledWith({
            events: ['network.beforeRequestSent', 'network.responseCompleted', 'network.fetchError']
        })
        expect(networkOnly.on).not.toHaveBeenCalledWith('log.entryAdded', expect.any(Function))

        const quiet = mockBrowser()
        await createAgentSession(quiet, { artifactsDir: tmp(), captureNetwork: false })
        expect(quiet.sessionSubscribe).not.toHaveBeenCalled()

        const capturing = mockBrowser()
        await createAgentSession(capturing, { artifactsDir: tmp(), captureEvents: true })
        expect(capturing.sessionSubscribe).toHaveBeenCalledWith({
            events: ['log.entryAdded', 'network.beforeRequestSent', 'network.responseCompleted', 'network.fetchError']
        })
    })

    it('stops capturing on dispose and leaves the browser session open', async () => {
        const browser = mockBrowser()
        const agent = await createAgentSession(browser, { artifactsDir: tmp(), captureEvents: true })
        await agent.dispose()
        expect(browser.off).toHaveBeenCalledWith('log.entryAdded', expect.any(Function))
        expect(browser.deleteSession).not.toHaveBeenCalled()
    })

    it('pins an element as a ref the session can resolve', async () => {
        const execute = vi.fn().mockResolvedValue(undefined)
        const agent = await createAgentSession(mockBrowser({ execute }), { artifactsDir: tmp() })
        const element = { elementId: 'el-1', selector: '#products' } as unknown as WebdriverIO.Element
        const first = await agent.pin(element)
        const second = await agent.pin(element)
        expect(first).toMatch(/^e\d+$/)
        expect(second).not.toBe(first)
        expect(execute).toHaveBeenCalledWith(expect.any(Function), element, first)
        expect(agent.ref(first)).toMatchObject({ id: first, kind: 'web', role: 'scope', candidates: ['#products'] })
    })

    it('enters a held frame and goes back to the context before', async () => {
        contextManager.getCurrentContext.mockResolvedValue('page')
        contextManager.setCurrentContext.mockClear()
        const switchToWindow = vi.fn().mockResolvedValue(undefined)
        const agent = await createAgentSession(mockBrowser({ switchToWindow }), { artifactsDir: tmp() })
        const page = { contextId: 'page', isFrame: false } as unknown as WebdriverIO.BrowsingContext
        const frame = { contextId: 'frame-1', isFrame: true, url: 'https://pay.example/', parent: page } as unknown as WebdriverIO.BrowsingContext

        const leave = await agent.enter(frame)
        expect(contextManager.setCurrentContext).toHaveBeenLastCalledWith('page')
        expect(contextManager.setCurrentContext).not.toHaveBeenCalledWith('frame-1')
        expect(agent.session.get('activeContext')).toBe(frame)
        expect(agent.scope).toBe(frame)
        expect(switchToWindow).not.toHaveBeenCalled()

        await leave()
        expect(contextManager.setCurrentContext).toHaveBeenLastCalledWith('page')
        expect(agent.session.get('activeContext')).toBeUndefined()
        expect(agent.scope).toBe(agent.browser)
    })

    it('switches to a held tab and back', async () => {
        contextManager.getCurrentContext.mockResolvedValue('page')
        const switchToWindow = vi.fn().mockResolvedValue(undefined)
        const agent = await createAgentSession(mockBrowser({ switchToWindow }), { artifactsDir: tmp() })
        const tab = { contextId: 'tab-2', isFrame: false } as unknown as WebdriverIO.BrowsingContext

        const leave = await agent.enter(tab)
        expect(switchToWindow).toHaveBeenLastCalledWith('tab-2')
        expect(contextManager.setCurrentContext).toHaveBeenLastCalledWith('tab-2')
        await leave()
        expect(switchToWindow).toHaveBeenLastCalledWith('page')
        expect(contextManager.setCurrentContext).toHaveBeenLastCalledWith('page')
    })

    describe('exec', () => {
        it('returns the code it recorded, which is the last history entry', async () => {
            const agent = await createAgentSession(mockBrowser({ options: {} }), { artifactsDir: tmp() })
            const result = await agent.run('exec', { code: 'const n = 41; console.log(n + 1)' })
            expect(result.text).toBe('42')
            expect(result.code).toBe('const n = 41; console.log(n + 1)')
            expect(result.code).toBe(agent.history.at(-1)?.code)
        })

        it('returns no code and records nothing for read-only code or history: false', async () => {
            const agent = await createAgentSession(mockBrowser({ options: {} }), { artifactsDir: tmp() })
            const readOnly = await agent.run('exec', { code: 'args[0]', args: [1] })
            const unrecorded = await agent.run('exec', { code: 'console.log(3)', history: false })
            expect(readOnly.code).toBeUndefined()
            expect(unrecorded.code).toBeUndefined()
            expect(agent.history).toEqual([])
        })

        it('runs the e fallback and rejects empty input with USAGE', async () => {
            const agent = await createAgentSession(mockBrowser({ options: {} }), { artifactsDir: tmp() })
            await expect(agent.runAction('exec', { e: 'console.log(1)' })).resolves.toMatchObject({ text: '1' })
            await expect(agent.runAction('exec', {})).rejects.toMatchObject({ code: 'USAGE', message: 'No code given.' })
        })

        it('runs a file relative to cwd', async () => {
            const cwd = tmp()
            fs.writeFileSync(path.join(cwd, 'probe.js'), 'console.log(\'from file\')')
            const agent = await createAgentSession(mockBrowser({ options: {} }), { artifactsDir: tmp(), cwd })
            await expect(agent.runAction('exec', { file: 'probe.js' })).resolves.toMatchObject({ text: 'from file' })
        })

        it('puts the code on the after event', async () => {
            const events: AgentActionEvent[] = []
            const agent = await createAgentSession(mockBrowser({ options: {} }), { artifactsDir: tmp(), onAction: (event) => events.push(event) })
            await agent.run('exec', { code: 'console.log(1)' })
            expect(events.at(-1)).toMatchObject({ phase: 'after', code: 'console.log(1)' })
        })

        it('applies the 60 s default timeout, 0 for no limit, and prefers the option over $timeout', async () => {
            const agent = await createAgentSession(mockBrowser({ options: {} }), { artifactsDir: tmp() })
            const dispatch = vi.spyOn(agent.session, 'dispatch').mockResolvedValue({})
            await agent.run('exec', { code: 'x' })
            await agent.run('exec', { code: 'x' }, { timeout: 0 })
            await agent.runAction('exec', { code: 'x', $timeout: 5000 }, { timeout: 9000 })
            await agent.runAction('wait', { target: '1' })
            expect(dispatch.mock.calls.map(([, opts]) => opts)).toEqual([
                { detail: true, timeout: DEFAULT_EXEC_TIMEOUT },
                { detail: true, timeout: 0 },
                { detail: true, timeout: 9000 },
                { detail: true }
            ])
        })

        it('fails with TIMEOUT once the code runs past its timeout', async () => {
            const agent = await createAgentSession(mockBrowser({ options: {} }), { artifactsDir: tmp() })
            vi.useFakeTimers()
            try {
                const result = agent.run('exec', { code: 'await new Promise(() => {})' }, { timeout: 3000 })
                const failed = expect(result).rejects.toMatchObject({ code: 'TIMEOUT' })
                await vi.advanceTimersByTimeAsync(3000)
                await failed
            } finally {
                vi.useRealTimers()
            }
        })

        it('keeps what timed-out code prints later out of the next call', async () => {
            const agent = await createAgentSession(mockBrowser({ options: {} }), { artifactsDir: tmp() })
            vi.useFakeTimers()
            try {
                const first = agent.run('exec', { code: 'await new Promise((r) => { globalThis.release = r }); console.log(\'late\')' }, { timeout: 3000 })
                const failed = expect(first).rejects.toMatchObject({ code: 'TIMEOUT' })
                await vi.advanceTimersByTimeAsync(3000)
                await failed
            } finally {
                vi.useRealTimers()
            }
            const second = await agent.run('exec', { code: 'release(); for (let i = 0; i < 5; i++) await null; console.log(\'mine\')' })
            expect(second.text).toBe('mine')
        })

        it('shows what a listener prints when the event comes from outside the call', async () => {
            const emitter = new EventEmitter()
            let fire!: () => void
            const fired = new Promise<void>((resolve) => { fire = resolve })
            void fired.then(() => emitter.emit('probe'))
            const agent = await createAgentSession(mockBrowser({
                options: {},
                on: (event: string, fn: () => void) => emitter.on(event, fn),
                pause: () => {
                    fire()
                    return new Promise((resolve) => setImmediate(resolve))
                }
            }), { artifactsDir: tmp() })
            const result = await agent.run('exec', { code: 'browser.on(\'probe\', () => console.log(\'heard\')); await browser.pause()' })
            expect(result.text.split('\n')).toContain('heard')
        })

        it('stops collecting output for a call once it has returned', async () => {
            const agent = await createAgentSession(mockBrowser({ options: {} }), { artifactsDir: tmp() })
            const result = await agent.run('exec', { code: 'setTimeout(() => console.log(\'after\'), 0); console.log(\'now\')' })
            await new Promise((resolve) => setTimeout(resolve, 20))
            expect(result.data.logs).toEqual(['now'])
        })

        it('lets timeout 0 replace a $timeout the caller passed', async () => {
            const agent = await createAgentSession(mockBrowser({ options: {} }), { artifactsDir: tmp() })
            const exec = vi.spyOn(IMPLEMENTATIONS, 'exec').mockResolvedValue({ text: '' })
            try {
                await agent.runAction('exec', { code: 'x', $timeout: 5000 }, { timeout: 0 })
                expect(exec.mock.calls[0][1].$timeout).toBe(0)
            } finally {
                exec.mockRestore()
            }
        })

        it.each([-1, 0, 1500, 2000])('never times out an explicit timeout of %s', async (timeout) => {
            const agent = await createAgentSession(mockBrowser({ options: {} }), { artifactsDir: tmp() })
            vi.useFakeTimers()
            try {
                let settled = false
                agent.run('exec', { code: 'await new Promise(() => {})' }, { timeout }).then(() => { settled = true }, () => { settled = true })
                await vi.advanceTimersByTimeAsync(5000)
                expect(settled).toBe(false)
            } finally {
                vi.useRealTimers()
            }
        })

        it.each([Infinity, NaN, 2 ** 31])('rejects the timeout %s with USAGE', async (timeout) => {
            const agent = await createAgentSession(mockBrowser({ options: {} }), { artifactsDir: tmp() })
            await expect(agent.runAction('exec', { code: 'x' }, { timeout })).rejects.toMatchObject({ code: 'USAGE' })
        })

        it('records a carriage return as an escape that runs', async () => {
            const agent = await createAgentSession(mockBrowser({ options: {} }), { artifactsDir: tmp() })
            const result = await agent.run('exec', { code: 'return args[0]', args: ['a\rb'] })
            expect(result.code).toBe("return 'a\\rb'")
            await expect(agent.run('exec', { code: result.code!, history: false })).resolves.toMatchObject({ data: { value: 'a\rb' } })
        })

        it('puts a semicolon before a value that starts a statement after another statement', async () => {
            const agent = await createAgentSession(mockBrowser({ options: {} }), { artifactsDir: tmp() })
            const result = await agent.run('exec', { code: 'await Promise.resolve(0)\nargs.forEach((x) => x)', args: [[1, 2]] })
            expect(result.code).toBe('await Promise.resolve(0)\n;([[1,2]]).forEach((x) => x)')
            await expect(agent.run('exec', { code: result.code!, history: false })).resolves.toMatchObject({ text: '' })
        })

        it('binds args, records them inlined and copies them as arrays of the context', async () => {
            const agent = await createAgentSession(mockBrowser({ options: {} }), { artifactsDir: tmp() })
            const result = await agent.run('exec', { code: 'return [args[0], args.length, Array.isArray(args), args instanceof Array]', args: ['#pay', 2] })
            expect(result.data).toMatchObject({ value: ['#pay', 2, true, true] })
            expect(result.code).toBe('return [\'#pay\', (["#pay",2]).length, Array.isArray((["#pay",2])), (["#pay",2]) instanceof Array]')
            expect(result.code).toBe(agent.history.at(-1)?.code)
        })

        it('parses args given as a JSON string', async () => {
            const agent = await createAgentSession(mockBrowser({ options: {} }), { artifactsDir: tmp() })
            await expect(agent.runAction('exec', { code: 'return args', args: '["a"]' })).resolves.toMatchObject({ data: { value: ['a'] } })
        })

        it('inlines shorthand keys and leaves member names and keys alone', async () => {
            const agent = await createAgentSession(mockBrowser({ options: {} }), { artifactsDir: tmp() })
            const result = await agent.run('exec', { code: 'const o = { args: 1 }; return [o.args, ({ args }).args.length]', args: [1] })
            expect(result.data).toMatchObject({ value: [1, 1] })
            expect(result.code).toBe('const o = { args: 1 }; return [o.args, ({ args: ([1]) }).args.length]')
        })

        it('keeps a top-level variable of an earlier call when no args are passed', async () => {
            const agent = await createAgentSession(mockBrowser({ options: {} }), { artifactsDir: tmp() })
            await agent.run('exec', { code: 'const args = 7' })
            await expect(agent.run('exec', { code: 'return args' })).resolves.toMatchObject({ data: { value: 7 } })
        })

        it('rejects code that declares or writes args while args are passed', async () => {
            const agent = await createAgentSession(mockBrowser({ options: {} }), { artifactsDir: tmp() })
            for (const code of ['const args = 1', 'const f = (args) => args', 'args = []', 'args++', 'delete args[0]', 'delete args.x.y', 'delete args?.[0]', 'delete args?.x.y']) {
                await expect(agent.run('exec', { code, args: [1] })).rejects.toMatchObject({ code: 'USAGE' })
            }
        })

        it('allows mutating args, and the recorded code keeps the original values', async () => {
            const agent = await createAgentSession(mockBrowser({ options: {} }), { artifactsDir: tmp() })
            const result = await agent.run('exec', { code: 'args.push(1); return args.length', args: ['a'] })
            expect(result.data).toMatchObject({ value: 2 })
            expect(result.code).toBe(';(["a"]).push(1); return (["a"]).length')
        })

        it.each([
            ['a function', [() => 1], '"exec" args[0] is not a JSON value (function).'],
            ['undefined', [undefined], '"exec" args[0] is not a JSON value (undefined).'],
            ['NaN', [NaN], '"exec" args[0] is not a JSON value (NaN).'],
            ['a Date', [{ when: new Date(0) }], '"exec" args[0].when is not a JSON value (Date).'],
            ['a cycle', (() => { const cycle: unknown[] = []; cycle.push(cycle); return [cycle] })(), '"exec" args[0][0] is circular; args must be plain JSON.'],
            ['not JSON', 'a', '"exec" args must be a JSON array.'],
            ['JSON that is not an array', '{}', '"exec" args must be an array of JSON values.']
        ])('rejects %s with USAGE and the path', async (_, args, message) => {
            const agent = await createAgentSession(mockBrowser({ options: {} }), { artifactsDir: tmp() })
            await expect(agent.runAction('exec', { code: 'x', args })).rejects.toMatchObject({ code: 'USAGE', message })
        })
    })

    describe('snapshot', () => {
        it('returns the snapshot without writing an artifact', async () => {
            const artifactsDir = tmp()
            const agent = await createAgentSession(pageBrowser({ url: 'http://x/', tree: document('Shop', [pay]) }), { artifactsDir })
            const snapshot = await agent.snapshot({ interactive: true })
            expect(snapshot.text).toContain('button "Pay" [ref=e1]')
            expect(snapshot.file).toBeUndefined()
            expect(snapshot).toMatchObject({ lines: 2, refs: 1, tooBig: false, page: { url: 'http://x/', title: 'Shop' } })
            expect(snapshot.tree.role).toBe('document')
            expect(snapshot.chars).toBe(snapshot.text.length)
            expect(fs.existsSync(path.join(artifactsDir, 'snapshots'))).toBe(false)
            expect(agent.ref('e1')?.candidates).toEqual(['#pay'])
        })

        it('writes the full snapshot to a file when tooBig', async () => {
            const artifactsDir = tmp()
            const agent = await createAgentSession(pageBrowser({ url: 'http://x/', tree: document('Shop', [pay]) }), { artifactsDir })
            const snapshot = await agent.snapshot({ maxChars: 10 })
            expect(snapshot.tooBig).toBe(true)
            expect(snapshot.file?.startsWith(path.join(artifactsDir, 'snapshots'))).toBe(true)
            expect(fs.existsSync(snapshot.file!)).toBe(true)
            const written = fs.readFileSync(snapshot.file!, 'utf8')
            expect(written).toContain('button "Pay" [ref=e1]')
            expect(written.length).toBe(snapshot.chars + 1)
            expect(snapshot.text).toBe(`Snapshot: 2 lines, 1 refs, ${snapshot.chars} chars: too big to return (max 10). Full snapshot: ${snapshot.file}. Use \`wdio session find <text>\` or \`scope\`.`)
            expect(snapshot.tree.children).toHaveLength(1)
            expect(snapshot.refs).toBe(1)
            expect(agent.ref('e1')?.candidates).toEqual(['#pay'])
        })

        it('writes the snapshot and returns a summary when fileOnly is set', async () => {
            const artifactsDir = tmp()
            const agent = await createAgentSession(pageBrowser({ url: 'http://x/', tree: document('Shop', [pay]) }), { artifactsDir })
            const snapshot = await agent.snapshot({ fileOnly: true, maxChars: 10 })
            expect(snapshot.tooBig).toBe(false)
            expect(snapshot.file?.startsWith(path.join(artifactsDir, 'snapshots'))).toBe(true)
            expect(fs.existsSync(snapshot.file!)).toBe(true)
            const written = fs.readFileSync(snapshot.file!, 'utf8')
            expect(written).toContain('button "Pay" [ref=e1]')
            expect(written.length).toBe(snapshot.chars + 1)
            expect(snapshot.text).toBe(`Snapshot: 2 lines, 1 refs, ${snapshot.chars} chars → ${snapshot.file}`)
            expect(snapshot.tree.role).toBe('document')
            expect(agent.ref('e1')?.candidates).toEqual(['#pay'])
        })

        it('writes only the scoped subtree when fileOnly and scope are combined', async () => {
            const artifactsDir = tmp()
            const scopeEl = { elementId: 'el-checkout' } as unknown as WebdriverIO.Element
            const execute = vi.fn(async () => ({
                tree: { role: 'region', name: 'Checkout', children: [pay] } as SnapshotNode,
                refs: [{ id: 'e1', role: 'button', name: 'Pay', candidates: [{ selector: '#pay' }] }],
                counter: 1
            }))
            const $ = vi.fn(() => ({ getElement: vi.fn(async () => scopeEl) }))
            const agent = await createAgentSession(mockBrowser({
                isBidi: false,
                getUrl: vi.fn(async () => 'http://x/'),
                getWindowHandles: vi.fn(async () => ['w1']),
                execute,
                $
            }), { artifactsDir })
            const snapshot = await agent.snapshot({ fileOnly: true, scope: '#checkout' })
            expect($).toHaveBeenCalledWith('#checkout')
            expect(execute).toHaveBeenCalledWith(expect.any(String), expect.any(String), scopeEl)
            expect(snapshot.tooBig).toBe(false)
            expect(snapshot.file).toBeDefined()
            const written = fs.readFileSync(snapshot.file!, 'utf8')
            expect(written).toContain('region "Checkout"')
            expect(written).toContain('button "Pay" [ref=e1]')
            expect(snapshot.text).toBe(`Snapshot: ${snapshot.lines} lines, 1 refs, ${snapshot.chars} chars → ${snapshot.file}`)
            expect(agent.ref('e1')?.candidates).toEqual(['#pay'])
        })

        it('throws a SessionError with a hint when fileOnly cannot write the snapshot file', async () => {
            const agent = await createAgentSession(pageBrowser({ url: 'http://x/', tree: document('Shop', [pay]) }), { artifactsDir: tmp() })
            const write = vi.spyOn(fs, 'writeFileSync').mockImplementationOnce(() => {
                throw Object.assign(new Error('EROFS: read-only file system'), { code: 'EROFS' })
            })
            try {
                let caught: unknown
                try {
                    await agent.snapshot({ fileOnly: true })
                } catch (err) {
                    caught = err
                }
                expect(caught).toBeInstanceOf(SessionError)
                expect(caught).toMatchObject({
                    code: 'INTERNAL',
                    message: expect.stringContaining('Could not write snapshot'),
                    hint: expect.stringContaining('artifactsDir')
                })
            } finally {
                write.mockRestore()
            }
        })

        it('falls back to the plain summary when tooBig cannot write the snapshot file', async () => {
            const agent = await createAgentSession(pageBrowser({ url: 'http://x/', tree: document('Shop', [pay]) }), { artifactsDir: tmp() })
            const write = vi.spyOn(fs, 'writeFileSync').mockImplementationOnce(() => {
                throw Object.assign(new Error('ENOSPC: no space left on device'), { code: 'ENOSPC' })
            })
            try {
                const snapshot = await agent.snapshot({ maxChars: 10 })
                expect(snapshot.tooBig).toBe(true)
                expect(snapshot.file).toBeUndefined()
                expect(snapshot.text).toBe(`Snapshot: 2 lines, 1 refs, ${snapshot.chars} chars: too big to return (max 10). Use \`wdio session find <text>\` or \`scope\`.`)
                expect(agent.ref('e1')?.candidates).toEqual(['#pay'])
            } finally {
                write.mockRestore()
            }
        })

        it('names the hint of the caller in the summary', async () => {
            const hint = vi.fn((command: string) => command === 'find' ? 'find_text' : undefined)
            const agent = await createAgentSession(pageBrowser({ url: 'http://x/', tree: document('Shop', [pay]) }), { artifactsDir: tmp(), hint })
            expect((await agent.snapshot({ maxChars: 10 })).text).toContain('Use `find_text` or `scope`.')
        })

        it('works on a native app', async () => {
            const agent = await createAgentSession(mockBrowser({
                capabilities: { platformName: 'Android' },
                isBidi: false,
                getPageSource: vi.fn().mockResolvedValue(ANDROID_XML)
            }), { artifactsDir: tmp() })
            const snapshot = await agent.snapshot({ interactive: true })
            expect(snapshot.refs).toBeGreaterThan(0)
            expect(snapshot.text).toContain('button "save"')
            expect(snapshot.page).toBeUndefined()
            expect(agent.ref('e1')?.kind).toBe('native')
        })
    })

    describe('structured results', () => {
        it('carries the page change and page of an action', async () => {
            const page = { url: 'http://x/', tree: document('Shop', [pay]) }
            const agent = await createAgentSession(pageBrowser(page), { artifactsDir: tmp() })
            const click = vi.spyOn(IMPLEMENTATIONS, 'click').mockImplementation(async () => {
                page.url = 'http://x/done'
                page.tree = document('Done', [{ role: 'link', name: 'Back', ref: 'e2', interactive: true }])
                return { text: 'Clicked e1' }
            })
            try {
                const result = await agent.run('click', { target: 'e1' })
                expect(result.text).toBe('Clicked e1\nPage: http://x/done\n- document "Done"\n  - link "Back" [ref=e2]')
                expect(result.changes).toMatchObject({ kind: 'page', frame: false, url: 'http://x/done', title: 'Done', refs: 1 })
                expect(result.page).toEqual({ url: 'http://x/done', title: 'Done' })
                expect(result.noVisibleChange).toBeUndefined()
            } finally {
                click.mockRestore()
            }
        })

        it('flags a click after which the page did not change', async () => {
            const agent = await createAgentSession(pageBrowser({ url: 'http://x/', tree: document('Shop', [pay]) }), { artifactsDir: tmp() })
            const click = vi.spyOn(IMPLEMENTATIONS, 'click').mockResolvedValue({ text: 'Clicked e1' })
            try {
                const result = await agent.run('click', { target: 'e1' })
                expect(result.noVisibleChange).toBe(true)
                expect(result.text).toBe('Clicked e1\nNo visible change on the page.')
                expect(result.changes).toBeUndefined()
            } finally {
                click.mockRestore()
            }
        })

        describe('failed requests', () => {
            const REQUEST = { request: { request: 'r1', method: 'POST', url: 'https://algolia.shop.test/1/indexes/*/queries?k=1', initiatorType: 'fetch' }, response: { status: 403 } }

            /** a BiDi browser on a page that does not change, whose events the test fires */
            function eventBrowser () {
                const handlers: Record<string, (params: unknown) => void> = {}
                const browser = mockBrowser({
                    ...pageBrowser({ url: 'http://x/', tree: document('Shop', [pay]) }),
                    isBidi: true,
                    on: vi.fn((event: string, fn: (params: unknown) => void) => { handlers[event] = fn })
                })
                return { browser, emit: (event: string, params: unknown) => handlers[event](params) }
            }

            it('lists a request that failed during the action as a note and in the text', async () => {
                const { browser, emit } = eventBrowser()
                const agent = await createAgentSession(browser, { artifactsDir: tmp() })
                const click = vi.spyOn(IMPLEMENTATIONS, 'click').mockImplementation(async () => {
                    emit('network.responseCompleted', REQUEST)
                    emit('network.responseCompleted', { ...REQUEST, request: { ...REQUEST.request, request: 'r2' } })
                    emit('network.responseCompleted', { request: { request: 'r3', method: 'GET', url: 'https://cdn.test/a.png', initiatorType: 'img' }, response: { status: 404 } })
                    return { text: 'Clicked e1' }
                })
                try {
                    const result = await agent.run('click', { target: 'e1' })
                    const line = 'Requests failed: 403 POST algolia.shop.test/1/indexes/*/queries (×2)'
                    expect(result.notes).toEqual([line])
                    expect(result.text).toContain(`\n${line}`)
                } finally {
                    click.mockRestore()
                }
            })

            it('has no note when nothing failed', async () => {
                const { browser, emit } = eventBrowser()
                const agent = await createAgentSession(browser, { artifactsDir: tmp() })
                const click = vi.spyOn(IMPLEMENTATIONS, 'click').mockImplementation(async () => {
                    emit('network.responseCompleted', { ...REQUEST, response: { status: 200 } })
                    return { text: 'Clicked e1' }
                })
                try {
                    const result = await agent.run('click', { target: 'e1' })
                    expect(result.notes).toBeUndefined()
                    expect(result.text).not.toContain('Requests failed')
                } finally {
                    click.mockRestore()
                }
            })

            it('reports a failure from between actions with the next snapshot, once', async () => {
                const { browser, emit } = eventBrowser()
                const agent = await createAgentSession(browser, { artifactsDir: tmp() })
                emit('network.fetchError', { request: { request: 'r9', method: 'GET', url: 'https://shop.test/late', initiatorType: 'fetch' }, errorText: 'net::ERR_CONNECTION_RESET' })
                const first = await agent.snapshot()
                expect(first.notes).toEqual(['Requests failed: ERR GET shop.test/late'])
                expect((await agent.snapshot()).notes).toBeUndefined()
            })

            it('says nothing without capture, on classic sessions', async () => {
                const browser = pageBrowser({ url: 'http://x/', tree: document('Shop', [pay]) })
                const agent = await createAgentSession(browser, { artifactsDir: tmp() })
                expect((await agent.snapshot()).notes).toBeUndefined()
                expect(browser.sessionSubscribe).not.toHaveBeenCalled()
            })
        })

        it('lists the browser error page as a note, and in the text', async () => {
            const page = { url: 'chrome-error://chromewebdata/', tree: document('x', []) }
            page.tree = { role: 'document', name: 'x', url: page.url, children: [] } as SnapshotNode
            const agent = await createAgentSession(pageBrowser(page), { artifactsDir: tmp() })
            const snapshot = await agent.snapshot()
            expect(snapshot.notes).toHaveLength(1)
            expect(snapshot.notes![0]).toMatch(/^The page did not load/)
            expect(snapshot.text).toContain(snapshot.notes![0])
        })

        it('uses the hint of the caller in an error', async () => {
            const hint = (command: string) => command === 'snapshot' ? 'snapshot_tool' : undefined
            const agent = await createAgentSession(pageBrowser({ url: 'http://x/', tree: document('Shop', [pay]) }), { artifactsDir: tmp(), hint })
            await expect(agent.run('click', { target: 'e99' })).rejects.toMatchObject({ code: 'REF_NOT_FOUND', hint: 'Run `snapshot_tool` to get refs.' })
        })
    })

    describe('onAction', () => {
        const page = () => ({ url: 'http://x/', tree: document('Shop', [pay]) })

        it('emits a before and an after event with the same id for a successful action', async () => {
            const events: AgentActionEvent[] = []
            const agent = await createAgentSession(pageBrowser(page()), { artifactsDir: tmp(), onAction: (event) => events.push(event) })
            const click = vi.spyOn(IMPLEMENTATIONS, 'click').mockImplementation(async () => ({ text: 'Clicked e1', code: 'await $(\'#pay\').click()' }))
            try {
                const result = await agent.run('click', { target: 'e1' })
                expect(result.code).toBe('await $(\'#pay\').click()')
                expect(events.map((event) => event.phase)).toEqual(['before', 'after'])
                expect(events[0]).toMatchObject({ action: 'click', args: { target: 'e1' } })
                expect(events[1].id).toBe(events[0].id)
                expect(events[1].durationMs).toBeGreaterThanOrEqual(0)
                expect(events[1].code).toBe(result.code)
            } finally {
                click.mockRestore()
            }
        })

        it('reports a rejected action as an after event with its error code', async () => {
            const events: AgentActionEvent[] = []
            const agent = await createAgentSession(pageBrowser(page()), { artifactsDir: tmp(), onAction: (event) => events.push(event) })
            await expect(agent.runAction('nope')).rejects.toMatchObject({ code: 'USAGE' })
            expect(events.map((event) => event.phase)).toEqual(['before', 'after'])
            expect(events[1].error).toMatchObject({ code: 'USAGE' })
        })

        it('does not change the result when the handler throws', async () => {
            const plain = await createAgentSession(pageBrowser(page()), { artifactsDir: tmp() })
            const onAction = vi.fn(() => {
                throw new Error('boom')
            })
            const agent = await createAgentSession(pageBrowser(page()), { artifactsDir: tmp(), onAction })
            expect((await agent.snapshot({ interactive: true })).text).toBe((await plain.snapshot({ interactive: true })).text)
            expect(onAction).toHaveBeenCalledTimes(2)
            expect(onAction.mock.calls[1][0]).not.toHaveProperty('code')
        })

        it('ignores a rejected handler promise', async () => {
            const unhandled = vi.fn()
            process.on('unhandledRejection', unhandled)
            try {
                const calls: AgentActionEvent[] = []
                const agent = await createAgentSession(pageBrowser(page()), {
                    artifactsDir: tmp(),
                    onAction: async (event) => {
                        calls.push(event)
                        throw new Error('x')
                    }
                })
                await expect(agent.snapshot({ interactive: true })).resolves.toMatchObject({ text: expect.stringContaining('button "Pay"') })
                await new Promise((resolve) => setImmediate(resolve))
                expect(calls).toHaveLength(2)
                expect(unhandled).not.toHaveBeenCalled()
            } finally {
                process.off('unhandledRejection', unhandled)
            }
        })

        it('strips $-prefixed transport args from the event', async () => {
            const events: AgentActionEvent[] = []
            const agent = await createAgentSession(pageBrowser(page()), { artifactsDir: tmp(), onAction: (event) => events.push(event) })
            await agent.snapshot({ interactive: true })
            expect(events[0].args).toEqual({ interactive: true })
        })

        it('reports a non-SessionError failure as INTERNAL and rethrows the converted error', async () => {
            const events: AgentActionEvent[] = []
            const agent = await createAgentSession(pageBrowser(page()), { artifactsDir: tmp(), onAction: (event) => events.push(event) })
            const click = vi.spyOn(IMPLEMENTATIONS, 'click').mockRejectedValue(new Error('boom'))
            try {
                // #dispatch converts the error before the onAction wrapper sees it, so the rejection is a SessionError, not the original Error
                await expect(agent.run('click', { target: 'e1' })).rejects.toMatchObject({ code: 'INTERNAL', message: 'boom' })
                expect(events[1].error).toEqual({ code: 'INTERNAL', message: 'boom' })
            } finally {
                click.mockRestore()
            }
        })

        it('skips internal dispatches marked $internal', async () => {
            const events: AgentActionEvent[] = []
            const agent = await createAgentSession(pageBrowser(page()), { artifactsDir: tmp(), onAction: (event) => events.push(event) })
            const click = vi.spyOn(IMPLEMENTATIONS, 'click').mockImplementation(async () => ({ text: 'Clicked e1' }))
            try {
                await agent.session.dispatch({ action: 'click', args: { target: 'e1', $internal: true }, cwd: agent.session.cwd }, { detail: true })
                expect(events).toEqual([])
            } finally {
                click.mockRestore()
            }
        })
    })
})
