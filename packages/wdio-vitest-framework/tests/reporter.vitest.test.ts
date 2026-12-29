import fs from 'node:fs/promises'
import http from 'node:http'
import os from 'node:os'
import path from 'node:path'

import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { startVitest } from 'vitest/node'

import { WdioBridgeReporter } from '../src/reporter.js'
import { ATTACHMENT_DIR_KEY } from '../src/types.js'

const SPEC = `
test('top level', () => {})
describe('block', () => {
    test('passes', () => {})
    test('fails', () => { throw new Error('boom') })
    test.skip('skipped', () => {})
    describe('nested', () => {
        test('deep', () => {})
    })
})
describe('parallel', () => {
    const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms))
    test.concurrent('slow', async () => { await sleep(60) })
    test.concurrent('fast', async () => { await sleep(10) })
})
`

const recorded: [string, Record<string, any>, string | undefined][] = []

class RecorderReporter {
    isSynchronised = true
    resolver?: () => string | undefined
    constructor(public options: Record<string, unknown>) {}
    setContextIdResolver(resolver: () => string | undefined) {
        this.resolver = resolver
    }
    emit(event: string, payload: Record<string, any>) {
        recorded.push([event, { ...payload }, this.resolver?.()])
    }
}

describe('WdioBridgeReporter with a real Vitest run', () => {
    let dir: string

    beforeAll(async () => {
        dir = await fs.mkdtemp(path.join(os.tmpdir(), 'wdio-vitest-bridge-'))
        await fs.writeFile(path.join(dir, 'a.spec.js'), SPEC)
    })

    afterAll(() => fs.rm(dir, { recursive: true, force: true }))

    it('streams a valid, fully settled event sequence', async () => {
        recorded.length = 0
        const events: any[] = []
        const errors: unknown[] = []
        const config = { reporters: [[RecorderReporter, {}]] } as unknown as WebdriverIO.Config
        const bridge = new WdioBridgeReporter(config, (event) => events.push(event), (err) => errors.push(err))

        const vitest = await startVitest([], { run: true, watch: false, config: false }, {
            root: dir,
            test: {
                include: ['a.spec.js'],
                reporters: [bridge],
                pool: 'forks',
                globals: true,
                provide: { wdioCapabilities: { browserName: 'chrome' } }
            }
        } as never)
        try {
            // nothing may still be in flight once Vitest resolved
            const countAtResolve = recorded.length
            expect(events.some(({ type }) => type === 'job:end')).toBe(true)
            await new Promise((resolve) => setTimeout(resolve, 50))
            expect(recorded).toHaveLength(countAtResolve)
        } finally {
            await vitest.close()
        }

        expect(errors).toEqual([])
        expect(events.filter(({ type }) => type === 'job:start')).toHaveLength(1)
        expect(events.at(-1)).toMatchObject({ type: 'job:end', passed: false })

        const stack: string[] = []
        const open = new Set<string>()
        const seenSuites = new Set<string>()
        const seenTests = new Set<string>()
        const ended: string[] = []
        for (const [name, payload, contextId] of recorded) {
            if (name === 'runner:start' || name === 'runner:end') {
                expect(contextId).toBeUndefined()
            } else if (name === 'suite:start') {
                expect(contextId).toBeUndefined()
                expect(payload.parentUid).toBe(stack.at(-1) ?? null)
                expect(seenSuites.has(payload.uid)).toBe(false)
                seenSuites.add(payload.uid)
                stack.push(payload.uid)
            } else if (name === 'suite:end') {
                expect(contextId).toBeUndefined()
                expect(stack.pop()).toBe(payload.uid)
            } else if (name === 'test:start') {
                expect(contextId).toBe(payload.contextId)
                expect(seenTests.has(payload.uid)).toBe(false)
                seenTests.add(payload.uid)
                open.add(payload.uid)
            } else if (name === 'test:end') {
                expect(contextId).toBe(payload.contextId)
                expect(open.delete(payload.uid)).toBe(true)
                ended.push(payload.fullTitle)
            }
        }
        expect(stack).toEqual([])
        expect(open.size).toBe(0)
        expect(recorded[0][0]).toBe('runner:start')
        expect(recorded.at(-1)![0]).toBe('runner:end')
        expect(recorded.at(-1)![1]).toMatchObject({ failures: 1 })
        expect(recorded.filter(([name]) => name === 'test:fail').map(([, payload]) => payload.fullTitle)).toEqual(['block fails'])
        expect(recorded.filter(([name]) => name === 'test:pending').map(([, payload]) => payload.fullTitle)).toEqual(['block skipped'])
        expect(ended.toSorted()).toEqual([
            'a.spec.js top level', 'block fails', 'block nested deep', 'block passes', 'block skipped', 'parallel fast', 'parallel slow'
        ])
    })

    it('reports a failing beforeAll and afterAll as failed hooks of their suite, and nothing for passing hooks', async () => {
        recorded.length = 0
        const hookDir = await fs.mkdtemp(path.join(os.tmpdir(), 'wdio-vitest-hooks-'))
        await fs.writeFile(path.join(hookDir, 'h.spec.js'), `
describe('after', () => { afterAll(() => { throw new Error('after boom') }); test('t1', () => {}) })
describe('before', () => { beforeAll(() => { throw new Error('before boom') }); test('t2', () => {}) })
describe('fine', () => { beforeAll(() => {}); afterAll(() => {}); test('t3', () => {}) })
`)
        const config = { reporters: [[RecorderReporter, {}]] } as unknown as WebdriverIO.Config
        const bridge = new WdioBridgeReporter(config, () => {})
        const vitest = await startVitest([], { run: true, watch: false, config: false }, {
            root: hookDir,
            test: { include: ['h.spec.js'], reporters: [bridge], pool: 'forks', globals: true, provide: { wdioCapabilities: { browserName: 'chrome' } } }
        } as never)
        await vitest.close()
        await fs.rm(hookDir, { recursive: true, force: true })

        const hookEnds = recorded.filter(([name]) => name === 'hook:end').map(([, payload]) => payload)
        expect(hookEnds.map(({ title, state, parent, error }) => ({ title, state, parent, message: error.message }))).toEqual([
            { title: '"after all" hook for after', state: 'fail', parent: 'after', message: 'after boom' },
            { title: '"before all" hook for before', state: 'fail', parent: 'before', message: 'before boom' }
        ])
        expect(recorded.filter(([name]) => name === 'hook:start').map(([, payload]) => payload.uid)).toEqual(hookEnds.map(({ uid }) => uid))
    })

    const runHookSpec = async (spec: string, setup?: string) => {
        recorded.length = 0
        const hookDir = await fs.mkdtemp(path.join(os.tmpdir(), 'wdio-vitest-hooks2-'))
        await fs.writeFile(path.join(hookDir, 'h.spec.js'), spec)
        if (setup) {
            await fs.writeFile(path.join(hookDir, 'setup.js'), setup)
        }
        const config = { reporters: [[RecorderReporter, {}]] } as unknown as WebdriverIO.Config
        const bridge = new WdioBridgeReporter(config, () => {})
        const vitest = await startVitest([], { run: true, watch: false, config: false }, {
            root: hookDir,
            test: { include: ['h.spec.js'], setupFiles: setup ? ['setup.js'] : [], reporters: [bridge], pool: 'forks', globals: true, provide: { wdioCapabilities: { browserName: 'chrome' } } }
        } as never)
        await vitest.close()
        await fs.rm(hookDir, { recursive: true, force: true })
        const hookEnds = recorded.filter(([name]) => name === 'hook:end').map(([, payload]) => payload)
        expect(new Set(hookEnds.map(({ uid }) => uid)).size).toBe(hookEnds.length)
        return hookEnds.map(({ title, error }) => [title, error.message])
    }

    it('keeps a failed beforeAll next to a passing or failing afterAll of the same suite', async () => {
        expect(await runHookSpec(`
describe('passing after', () => { beforeAll(() => { throw new Error('b1') }); afterAll(() => {}); test('t1', () => {}) })
describe('failing both', () => { beforeAll(() => { throw new Error('b2') }); afterAll(() => { throw new Error('a2') }); test('t2', () => {}) })
`)).toEqual([
            ['"before all" hook for passing after', 'b1'],
            ['"before all" hook for failing both', 'b2'],
            ['"after all" hook for failing both', 'a2']
        ])
    })

    it('keeps a failed session style beforeAll next to the module level afterAll of a setup file', async () => {
        expect(await runHookSpec('test(\'t1\', () => {})', `
import { afterAll, beforeAll } from 'vitest'
beforeAll(() => { throw new Error('session boom') })
afterAll(() => {})
`)).toEqual([['"before all" hook in "{root}"', 'session boom']])
    })

    it('emits runner:start and suite:start outside any test context when a root beforeAll fails with test.concurrent', async () => {
        expect(await runHookSpec(`
beforeAll(() => { throw new Error('root boom') })
describe('s', () => {
    test.concurrent('c1', () => {})
})
`)).toEqual([['"before all" hook in "{root}"', 'root boom']])

        const lifecycle = recorded.filter(([name]) => (
            name === 'runner:start' || name === 'runner:end' || name === 'suite:start' || name === 'suite:end'
        ))
        expect(lifecycle.length).toBeGreaterThanOrEqual(4)
        for (const [, , contextId] of lifecycle) {
            expect(contextId).toBeUndefined()
        }
        const testStarts = recorded.filter(([name]) => name === 'test:start')
        expect(testStarts).toHaveLength(1)
        expect(testStarts[0][2]).toBe(testStarts[0][1].contextId)
    })

    it('reports test.fails outcomes accurately across afterTest and reporter events with real Vitest flip timing', async () => {
        recorded.length = 0
        const server = http.createServer((req, res) => {
            res.setHeader('Content-Type', 'application/json')
            if (req.method === 'POST' && req.url === '/session') {
                res.end(JSON.stringify({ value: { sessionId: 'sess-fails', capabilities: { browserName: 'chrome' } } }))
                return
            }
            if (req.method === 'DELETE' && req.url === '/session/sess-fails') {
                res.end(JSON.stringify({ value: null }))
                return
            }
            res.statusCode = 404
            res.end(JSON.stringify({ value: null }))
        })
        await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve))
        const { port } = server.address() as { port: number }
        const runDir = await fs.mkdtemp(path.join(os.tmpdir(), 'wdio-vitest-fails-'))
        const logPath = path.join(runDir, 'after-test.jsonl')
        const confPath = path.join(runDir, 'wdio.conf.mjs')
        const setupPath = path.resolve(import.meta.dirname, '../src/setup.ts')

        await fs.writeFile(confPath, `
import fs from 'node:fs/promises'
export const config = {
    protocol: 'http',
    hostname: '127.0.0.1',
    port: ${port},
    path: '/',
    logLevel: 'silent',
    connectionRetryCount: 0,
    capabilities: [{ browserName: 'chrome' }],
    async afterTest(test, _context, result) {
        await fs.appendFile(${JSON.stringify(logPath)}, JSON.stringify({
            title: test.title,
            passed: result.passed,
            status: result.status,
            error: result.error?.message ?? null,
            attempts: result.retries.attempts
        }) + '\\n')
    }
}
`)
        await fs.writeFile(path.join(runDir, 'fails.spec.mjs'), `
let attempt = 0
describe('test.fails', () => {
    test.fails('expected failure', () => { throw new Error('expected boom') })
    test.fails('unexpected pass', () => {})
    test.fails('soft assertion failure', async () => { await expect.soft(1).toBe(2) })
    test.fails('retry pass then fail', { retry: 1 }, () => {
        if (attempt++ === 0) { return }
        throw new Error('fail on retry')
    })
})
`)

        try {
            const errors: unknown[] = []
            const bridge = new WdioBridgeReporter({
                reporters: [[RecorderReporter, {}]]
            } as unknown as WebdriverIO.Config, () => {}, (err) => errors.push(err))

            const vitest = await startVitest([], { run: true, watch: false, config: false }, {
                root: runDir,
                test: {
                    include: ['fails.spec.mjs'],
                    setupFiles: [setupPath],
                    reporters: [bridge],
                    pool: 'forks',
                    globals: true,
                    provide: {
                        wdioConfigFile: confPath,
                        wdioArgs: {},
                        wdioCapabilities: { browserName: 'chrome' },
                        wdioProjectIndex: 0,
                        [ATTACHMENT_DIR_KEY]: null
                    }
                }
            } as never)
            const unhandled = vitest.state.getUnhandledErrors()
            const modErrors = vitest.state.getTestModules().flatMap((m) => m.errors())
            await vitest.close()

            expect(unhandled).toEqual([])
            expect(modErrors).toEqual([])
            expect(errors).toEqual([])
            const afterTests = (await fs.readFile(logPath, 'utf8'))
                .trim()
                .split('\n')
                .map((line) => JSON.parse(line))
            expect(afterTests).toEqual([
                { title: 'expected failure', passed: true, status: 'passed', error: null, attempts: 0 },
                { title: 'unexpected pass', passed: false, status: 'failed', error: 'Expect test to fail', attempts: 0 },
                { title: 'soft assertion failure', passed: true, status: 'passed', error: null, attempts: 0 },
                { title: 'retry pass then fail', passed: false, status: 'failed', error: 'Expect test to fail', attempts: 0 },
                { title: 'retry pass then fail', passed: true, status: 'passed', error: null, attempts: 1 }
            ])

            expect(recorded.filter(([name]) => name === 'test:pass').map(([, payload]) => payload.title)).toEqual([
                'expected failure',
                'soft assertion failure',
                'retry pass then fail'
            ])
            expect(recorded.filter(([name]) => name === 'test:fail').map(([, payload]) => payload.title)).toEqual([
                'unexpected pass'
            ])
        } finally {
            server.close()
            await fs.rm(runDir, { recursive: true, force: true })
        }
    }, 30_000)

    it('reports each concurrent test once when bail stops a describe.concurrent block', async () => {
        recorded.length = 0
        const bailDir = await fs.mkdtemp(path.join(os.tmpdir(), 'wdio-vitest-bail-'))
        try {
            await fs.writeFile(path.join(bailDir, 'bail.spec.js'), `
describe.concurrent('bail group', () => {
    test('fails fast', () => { throw new Error('bail boom') })
    test('slow 1', async () => { await new Promise((resolve) => setTimeout(resolve, 200)) })
    test('slow 2', async () => { await new Promise((resolve) => setTimeout(resolve, 200)) })
})
`)
            const config = { reporters: [[RecorderReporter, {}]] } as unknown as WebdriverIO.Config
            const bridge = new WdioBridgeReporter(config, () => {})
            const vitest = await startVitest([], { run: true, watch: false, config: false }, {
                root: bailDir,
                test: {
                    include: ['bail.spec.js'],
                    bail: 1,
                    reporters: [bridge],
                    pool: 'forks',
                    globals: true,
                    provide: { wdioCapabilities: { browserName: 'chrome' } }
                }
            } as never)
            await vitest.close()
        } finally {
            await fs.rm(bailDir, { recursive: true, force: true })
        }

        expect(recorded.filter(([name]) => name === 'test:start')).toHaveLength(3)
        expect(recorded.filter(([name]) => name === 'test:fail')).toHaveLength(1)
        expect(recorded.filter(([name]) => name === 'test:end')).toHaveLength(3)
        expect(recorded.filter(([name]) => name === 'context:end')).toHaveLength(3)
        expect(recorded.find(([name]) => name === 'runner:end')![1]).toMatchObject({ failures: 1 })
    })
})
