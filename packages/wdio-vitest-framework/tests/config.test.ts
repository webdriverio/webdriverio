import os from 'node:os'
import path from 'node:path'
import { describe, expect, it, vi } from 'vitest'

import { DEFAULT_MAX_INSTANCES_PER_CAPABILITY_VALUE } from '@wdio/config'
import logger from '@wdio/logger'

import { resolveAttachmentDir, toVitestConfig } from '../src/config.js'
import { WdioBridgeReporter } from '../src/reporter.js'

vi.mock('@wdio/utils', () => ({
    resolveMaxContexts: vi.fn((value: unknown, fallback: number) => typeof value === 'number' ? value : fallback)
}))

vi.mock('@wdio/runner', () => ({ BaseReporter: class {} }))

const specs = ['/repo/a.spec.ts', '/repo/b.spec.ts']
const configFile = '/repo/wdio.conf.ts'
const build = async (config: Partial<WebdriverIO.Config>) => toVitestConfig({
    config: { capabilities: [{ browserName: 'chrome' }], ...config } as WebdriverIO.Config,
    specs,
    configFile
})

describe('toVitestConfig', () => {
    it('maps specs and the fixed Vitest options', async () => {
        const { test } = (await build({}))
        expect(test).toMatchObject({
            include: specs,
            pool: 'forks',
            isolate: true,
            globals: true,
            environment: 'node',
            testTimeout: 60_000,
            hookTimeout: 120_000
        })
        expect(test!.setupFiles).toEqual([expect.stringMatching(/setup\.js$/)])
        expect((await build({ connectionRetryTimeout: 30_000 })).test).toMatchObject({ hookTimeout: 30_000 })
    })

    it('keeps the setup file when vitestOpts.setupFiles is a string or an array', async () => {
        expect((await build({ vitestOpts: { setupFiles: './mine.ts' } })).test!.setupFiles).toEqual([expect.stringMatching(/setup\.js$/), './mine.ts'])
        expect((await build({ vitestOpts: { setupFiles: ['./a.ts', './b.ts'] } })).test!.setupFiles).toEqual([expect.stringMatching(/setup\.js$/), './a.ts', './b.ts'])
    })

    it('ignores vitestOpts.include and vitestOpts.pool', async () => {
        const { test } = (await build({ vitestOpts: { include: ['**/other.ts'], pool: 'threads' } }))
        expect(test).toMatchObject({ include: specs, pool: 'forks' })
    })

    it('maps maxInstances to maxWorkers only when it is a positive number', async () => {
        expect((await build({ maxInstances: 4 })).test!.maxWorkers).toBe(4)
        expect((await build({ maxInstances: 0 })).test).not.toHaveProperty('maxWorkers')
        expect((await build({ maxInstances: Infinity })).test).not.toHaveProperty('maxWorkers')
    })

    it('maps bail only when greater than 0', async () => {
        expect((await build({ bail: 2 })).test!.bail).toBe(2)
        expect((await build({ bail: 0 })).test).not.toHaveProperty('bail')
    })

    it('creates one project per capability with provided caps and config file', async () => {
        const caps = [
            { browserName: 'chrome', 'wdio:maxInstances': 2 },
            { browserName: 'firefox' },
            { 'wdio:maxInstances': 0 }
        ]
        const { projects } = (await build({ capabilities: caps as never })).test!
        expect(projects).toEqual([
            { extends: true, test: expect.objectContaining({ name: 'chrome-0', maxWorkers: 2, provide: { wdioCapabilities: caps[0], wdioConfigFile: configFile, wdioArgs: {}, wdioProjectIndex: 0, wdioAllureAttachmentDir: null } }) },
            { extends: true, test: expect.objectContaining({ name: 'firefox-1' }) },
            { extends: true, test: expect.objectContaining({ name: 'browser-2' }) }
        ])
        expect((projects![1] as { test: { maxWorkers: number } }).test.maxWorkers).toBe(DEFAULT_MAX_INSTANCES_PER_CAPABILITY_VALUE)
        for (const project of projects!) {
            expect((project as { test: object }).test).not.toHaveProperty('include')
            expect((project as { test: object }).test).not.toHaveProperty('setupFiles')
        }
    })

    it('falls back to maxInstancesPerCapability for the project maxWorkers', async () => {
        const { projects } = (await build({ maxInstances: 10, maxInstancesPerCapability: 1, capabilities: [{ browserName: 'chrome' }] as never })).test!
        expect((projects![0] as { test: { maxWorkers: number } }).test.maxWorkers).toBe(1)
    })

    it('caps the project maxWorkers at the global maxInstances', async () => {
        const { projects } = (await build({ maxInstances: 5, capabilities: [{ browserName: 'chrome', 'wdio:maxInstances': 20 }] as never })).test!
        expect((projects![0] as { test: { maxWorkers: number } }).test.maxWorkers).toBe(5)
    })

    it('puts capabilities with the same limit in one sequence group', async () => {
        const caps = [{ browserName: 'chrome', 'wdio:maxInstances': 2 }, { browserName: 'firefox', 'wdio:maxInstances': 2 }]
        const { projects } = (await build({ capabilities: caps as never })).test!
        expect(projects!.map((project) => (project as { test: { sequence: unknown } }).test.sequence)).toEqual([{ groupOrder: 1 }, { groupOrder: 1 }])
    })

    it('orders sequence groups by the first capability with each limit', async () => {
        const caps = [{ browserName: 'chrome', 'wdio:maxInstances': 2 }, { browserName: 'firefox', 'wdio:maxInstances': 3 }, { browserName: 'edge', 'wdio:maxInstances': 2 }]
        const { projects } = (await build({ capabilities: caps as never })).test!
        expect(projects!.map((project) => (project as { test: { sequence: unknown } }).test.sequence)).toEqual([{ groupOrder: 1 }, { groupOrder: 2 }, { groupOrder: 1 }])
    })

    it('gives capabilities with different limits different sequence groups', async () => {
        const caps = [{ browserName: 'chrome', 'wdio:maxInstances': 1 }, { browserName: 'firefox', 'wdio:maxInstances': 2 }]
        const { projects } = (await build({ capabilities: caps as never })).test!
        expect(projects!.map((project) => (project as { test: { sequence: unknown } }).test.sequence)).toEqual([{ groupOrder: 1 }, { groupOrder: 2 }])
    })

    it('groups capabilities by the limit after the global maxInstances cap', async () => {
        const caps = [{ browserName: 'chrome', 'wdio:maxInstances': 2 }, { browserName: 'firefox', 'wdio:maxInstances': 3 }]
        const { projects } = (await build({ maxInstances: 2, capabilities: caps as never })).test!
        expect(projects!.map((project) => (project as { test: { maxWorkers: number, sequence: unknown } }).test)).toEqual([
            expect.objectContaining({ maxWorkers: 2, sequence: { groupOrder: 1 } }),
            expect.objectContaining({ maxWorkers: 2, sequence: { groupOrder: 1 } })
        ])
    })

    it('provides the full W3C capabilities, keeping firstMatch, and names the project from alwaysMatch', async () => {
        const requested = { alwaysMatch: { browserName: 'chrome', 'wdio:maxInstances': 3 }, firstMatch: [{ platformName: 'linux' }] }
        const { projects } = (await build({ capabilities: [requested] as never })).test!
        const { test } = projects![0] as { test: { name: string, maxWorkers: number, provide: unknown } }
        expect(test).toMatchObject({ name: 'chrome-0', maxWorkers: 3 })
        expect(test.provide).toEqual({ wdioCapabilities: requested, wdioConfigFile: configFile, wdioArgs: {}, wdioProjectIndex: 0, wdioAllureAttachmentDir: null })
    })

    it('provides the launcher CLI args for the workers', async () => {
        const args = { baseUrl: 'http://x', waitforTimeout: 5 }
        const { projects } = (await toVitestConfig({ config: { capabilities: [{ browserName: 'chrome' }] } as WebdriverIO.Config, specs, configFile, args })).test!
        expect((projects![0] as { test: { provide: { wdioArgs: unknown } } }).test.provide.wdioArgs).toEqual(args)
    })

    it('escapes glob characters in spec paths and normalizes backslashes', async () => {
        const { test } = (await toVitestConfig({
            config: { capabilities: [{ browserName: 'chrome' }] } as WebdriverIO.Config,
            specs: ['/repo/(group)/a.spec.ts', 'C:\\repo\\[id]\\b!.spec.ts', '/repo/{x}/c*?.ts'],
            configFile
        }))
        expect(test!.include).toEqual(['/repo/\\(group\\)/a.spec.ts', 'C:/repo/\\[id\\]/b\\!.spec.ts', '/repo/\\{x\\}/c\\*\\?.ts'])
    })

    it.each([
        ['an object', { a: { capabilities: { browserName: 'chrome' } } }],
        ['parallel multi-remote entries', [{ a: { capabilities: { browserName: 'chrome' } } }]]
    ])('throws for multi-remote capabilities (%s)', async (_, capabilities) => {
        await expect(build({ capabilities: capabilities as never })).rejects.toThrow('@wdio/vitest-framework does not support multi-remote capabilities yet')
    })

    it('lets vitestOpts override root options without leaking WDIO-only keys', async () => {
        const { test } = (await build({ vitestOpts: { testTimeout: 5, globals: false, parallelMode: 'contexts', maxParallelContexts: 3 } }))
        expect(test).toMatchObject({ testTimeout: 5, globals: false, maxConcurrency: 3 })
        expect(test).not.toHaveProperty('parallelMode')
        expect(test).not.toHaveProperty('maxParallelContexts')
    })

    it('falls back to the CPU count for maxConcurrency and omits it without parallelMode', async () => {
        expect((await build({ vitestOpts: { parallelMode: 'userContexts' } })).test!.maxConcurrency).toBe(os.cpus().length)
        expect((await build({ vitestOpts: { maxParallelContexts: 3 } })).test).not.toHaveProperty('maxConcurrency')
    })

    describe('env', () => {
        it('passes runnerEnv to the Vitest workers with NODE_ENV defaulting to test', async () => {
            vi.stubEnv('NODE_ENV', '')
            expect((await build({ runnerEnv: { A: '1' } })).test!.env).toEqual({ NODE_ENV: 'test', A: '1' })
            vi.unstubAllEnvs()
        })

        it('keeps the launcher NODE_ENV and lets runnerEnv and vitestOpts.env override in that order', async () => {
            vi.stubEnv('NODE_ENV', 'staging')
            expect((await build({})).test!.env).toEqual({ NODE_ENV: 'staging' })
            expect((await build({ runnerEnv: { A: '1', B: '1', NODE_ENV: 'x' }, vitestOpts: { env: { B: '2' } } })).test!.env).toEqual({ NODE_ENV: 'x', A: '1', B: '2' })
            vi.unstubAllEnvs()
        })
    })

    describe('Allure attachment folder', () => {
        const provided = async (reporters: unknown[] | undefined) => {
            const { projects } = (await build({ reporters: reporters as never, capabilities: [{ browserName: 'chrome' }, { browserName: 'firefox' }] as never })).test!
            return projects!.map((project) => (project as { test: { provide: { wdioAllureAttachmentDir: unknown } } }).test.provide.wdioAllureAttachmentDir)
        }
        class CustomReporter {}
        class MockAllureReporter {}
        Object.defineProperty(MockAllureReporter, Symbol.for('@wdio/allure-reporter'), { value: true })
        class CustomAllureReporter extends MockAllureReporter {}

        it('provides the absolute folder of the only Allure entry to every project', async () => {
            expect(await provided([['allure', { outputDir: 'out/a' }]])).toEqual([path.resolve('out/a'), path.resolve('out/a')])
        })

        it('accepts the package name, any case, a string entry and resultsDir', async () => {
            expect(await resolveAttachmentDir(['Allure'])).toBe(path.resolve('allure-results'))
            expect(await resolveAttachmentDir([['@wdio/allure-reporter', { resultsDir: 'r' }]])).toBe(path.resolve('r'))
        })

        it.each([
            ['no reporter', undefined],
            ['no Allure entry', ['junit', ['json', {}]]],
            ['a custom class without Allure', [CustomReporter]],
            ['several Allure entries', [['allure', { outputDir: 'a' }], ['@wdio/allure-reporter', { outputDir: 'b' }]]],
            ['a class entry', [CustomReporter, ['allure', { outputDir: 'a' }]]]
        ])('provides null for %s', async (_, reporters) => {
            expect(await provided(reporters as never)).toEqual([null, null])
        })

        it('provides the absolute folder when AllureReporter is passed directly as a class', async () => {
            expect(await resolveAttachmentDir([MockAllureReporter])).toBe(path.resolve('allure-results'))
            expect(await provided([[MockAllureReporter, { outputDir: 'out/cls' }]])).toEqual([path.resolve('out/cls'), path.resolve('out/cls')])
            expect(await resolveAttachmentDir(['junit', [MockAllureReporter, { resultsDir: 'out/r' }]])).toBe(path.resolve('out/r'))
        })

        it('warns and keeps inline transport for an AllureReporter subclass because its constructor may override outputDir', async () => {
            const warn = vi.spyOn(logger('@wdio/vitest-framework'), 'warn')
            warn.mockClear()

            expect(await resolveAttachmentDir([CustomAllureReporter])).toBeNull()
            expect(await resolveAttachmentDir([[CustomAllureReporter, { outputDir: 'out/sub' }]])).toBeNull()
            expect(await resolveAttachmentDir([CustomAllureReporter, ['allure', { outputDir: 'a' }]])).toBeNull()
            expect(warn).toHaveBeenCalledTimes(3)
            expect(warn.mock.calls[0][0]).toContain('A custom reporter class is configured')
            expect(warn.mock.calls[2][0]).toContain('sending Allure attachments through the launcher instead')
        })

        it('warns and returns null when AllureReporter class is paired with another Allure entry', async () => {
            const warn = vi.spyOn(logger('@wdio/vitest-framework'), 'warn')
            warn.mockClear()

            expect(await resolveAttachmentDir([MockAllureReporter, ['allure', { outputDir: 'b' }]])).toBeNull()
            expect(await resolveAttachmentDir([[MockAllureReporter, { outputDir: 'a' }], [MockAllureReporter, { outputDir: 'b' }]])).toBeNull()
            expect(warn).toHaveBeenCalledTimes(2)
            expect(warn.mock.calls[0][0]).toContain('Several Allure reporters')
        })

        it('warns when a custom class is configured alone or alongside Allure, and stays quiet for built-in non-Allure reporters', async () => {
            const warn = vi.spyOn(logger('@wdio/vitest-framework'), 'warn')
            warn.mockClear()

            expect(await resolveAttachmentDir(undefined)).toBeNull()
            expect(await resolveAttachmentDir(['junit', ['json', {}]])).toBeNull()
            expect(warn).not.toHaveBeenCalled()

            expect(await resolveAttachmentDir([CustomReporter])).toBeNull()
            expect(await resolveAttachmentDir([[CustomReporter, {}]])).toBeNull()
            expect(warn).toHaveBeenCalledTimes(2)
            expect(warn.mock.calls[0][0]).toContain('A custom reporter class is configured')
            expect(warn.mock.calls[0][0]).toContain('sent through the launcher instead')

            warn.mockClear()
            expect(await resolveAttachmentDir([CustomReporter, ['allure', { outputDir: 'a' }]])).toBeNull()
            expect(await resolveAttachmentDir([CustomReporter, [MockAllureReporter, { outputDir: 'a' }]])).toBeNull()
            expect(warn).toHaveBeenCalledTimes(2)
            expect(warn.mock.calls[0][0]).toContain('sending Allure attachments through the launcher instead')
        })

        it('respects a reporter list that onPrepare changed', async () => {
            const configured = { reporters: ['spec'] }
            expect(await provided(configured.reporters)).toEqual([null, null])
            // the launcher hands the framework the config object after onPrepare ran
            configured.reporters = [['allure', { outputDir: 'late' }]] as never
            expect(await provided(configured.reporters)).toEqual([path.resolve('late'), path.resolve('late')])
        })
    })

    describe('reporters', () => {
        const buildWithEvents = async (config: Partial<WebdriverIO.Config>) => (await toVitestConfig({
            config: { capabilities: [{ browserName: 'chrome' }], ...config } as WebdriverIO.Config,
            specs,
            configFile,
            onEvent: vi.fn()
        })).test!.reporters as unknown[]

        it('leaves reporters alone without an event sink', async () => {
            expect((await build({})).test).not.toHaveProperty('reporters')
            expect((await build({ vitestOpts: { reporters: ['json'] } })).test!.reporters).toEqual(['json'])
        })

        it('keeps the default Vitest reporter next to the bridge', async () => {
            const reporters = (await buildWithEvents({}))
            expect(reporters).toEqual(['default', expect.any(WdioBridgeReporter)])
        })

        it('appends the bridge to the user reporters', async () => {
            expect((await buildWithEvents({ vitestOpts: { reporters: ['json'] } }))).toEqual(['json', expect.any(WdioBridgeReporter)])
            expect((await buildWithEvents({ vitestOpts: { reporters: [['json', { outputFile: 'a.json' }]] } }))).toEqual([['json', { outputFile: 'a.json' }], expect.any(WdioBridgeReporter)])
            expect((await buildWithEvents({ vitestOpts: { reporters: 'verbose' } }))).toEqual(['verbose', expect.any(WdioBridgeReporter)])
        })
    })
})
