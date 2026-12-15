import path from 'node:path'
import { Writable } from 'node:stream'
import { describe, expect, it, vi, test, afterEach, onTestFinished } from 'vitest'

import BaseReporter from '../src/reporter.js'

vi.mock('@wdio/utils', () => import(path.join(process.cwd(), '__mocks__', '@wdio/utils')))
vi.mock('@wdio/logger', () => import(path.join(process.cwd(), '__mocks__', '@wdio/logger')))
vi.mock('@wdio/config', () => import(path.join(process.cwd(), '__mocks__', '@wdio/config')))

class CustomReporter {
    public emit = vi.fn()
    public isCustom = true
    public inSync = false

    constructor (public options: WebdriverIO.ServiceOption) {}

    get isSynchronised () {
        return this.inSync
    }
}

const capability: WebdriverIO.Capabilities = { browserName: 'foo' }

process.send = vi.fn()

describe('BaseReporter', () => {
    it('should load all reporters', async () => {
        const reporter = new BaseReporter({
            outputDir: '/foo/bar',
            reporters: [
                'dot',
                ['dot', { foo: 'bar' }]
            ]
        } as WebdriverIO.Config, '0-0', capability)
        await reporter.initReporters()

        expect(reporter['_reporters']).toHaveLength(2)
    })

    it('should forward the context id resolver to reporters that support it', () => {
        const reporter = new BaseReporter({ reporters: [] } as unknown as WebdriverIO.Config, '0-0', capability)
        const withMethod = { setContextIdResolver: vi.fn() }
        const withoutMethod = {}
        reporter['_reporters'] = [withMethod, withoutMethod] as any
        const resolver = () => 'ctx-a'

        expect(() => reporter.setContextIdResolver(resolver)).not.toThrow()
        expect(withMethod.setContextIdResolver).toHaveBeenCalledWith(resolver)
    })

    it('should make "dot" reporter default', async () => {
        const reporter = new BaseReporter({
            outputDir: '/foo/bar',
            reporters: [],
        } as WebdriverIO.Config, '0-0', capability)
        await reporter.initReporters()

        expect(reporter['_reporters']).toHaveLength(1)
        expect(reporter['_reporters'][0].constructor.name).toBe('DotReporter')
    })

    it('getLogFile', async () => {
        const reporter = new BaseReporter({
            outputDir: '/foo/bar',
            reporters: [
                'dot',
                ['dot', { foo: 'bar' }]
            ]
        } as WebdriverIO.Config, '0-0', capability)
        await reporter.initReporters()

        expect(reporter.getLogFile('foobar'))
            .toMatch(/(\\|\/)foo(\\|\/)bar(\\|\/)wdio-0-0-foobar-reporter.log/)
    })

    it('can set custom logFile property', async () => {
        const reporter = new BaseReporter({
            outputDir: '/foo/bar',
            reporters: [
                [CustomReporter, { foo: 'bar', logFile: '/barfoo.log' }],
                ['dot', { foo: 'bar', logFile: '/foobar.log' }]
            ],
            capabilities: [capability]
        } as WebdriverIO.Config, '0-0', capability)
        await reporter.initReporters()

        // @ts-expect-error
        expect(reporter['_reporters'][0].options.logFile)
            .toBe('/barfoo.log')
        // @ts-expect-error
        expect(reporter['_reporters'][1].options.logFile)
            .toBe('/foobar.log')
    })

    it('should output log file to custom outputDir', async () => {
        const reporter = new BaseReporter({
            outputDir: '/foo/bar',
            reporters: [
                ['dot', {
                    foo: 'bar',
                    outputDir: '/foo/bar/baz'
                }]
            ],
            capabilities: [capability]
        } as WebdriverIO.Config, '0-0', capability)
        await reporter.initReporters()
        expect(reporter.getLogFile('dot'))
            .toMatch(/(\\|\/)foo(\\|\/)bar(\\|\/)baz(\\|\/)wdio-0-0-dot-reporter.log/)
    })

    it('should return custom log file name using cid and capabilities', async () => {
        const reporter = new BaseReporter({
            outputDir: '/foo/bar',
            reporters: [
                'dot',
                ['dot', {
                    foo: 'bar',
                    outputFileFormat: (options) => {
                        const { cid, capabilities } = options
                        expect(cid).toBe('0-0')
                        expect(capabilities).toBe(capability)
                        if ('browserName' in capabilities) {
                            const { browserName } = capabilities
                            return `wdio-results-${cid}-${browserName}.log`
                        }
                    }
                }]
            ]
        } as WebdriverIO.Config, '0-0', capability)
        await reporter.initReporters()
        expect(reporter.getLogFile('dot'))
            .toMatch(/(\\|\/)foo(\\|\/)bar(\\|\/)wdio-results-0-0-foo.log/)
    })

    it('should throw error if outputFileFormat is not a function', async () => {
        await expect(async () => {
            const reporter = new BaseReporter({
                outputDir: '/foo/bar',
                reporters: [
                    'dot',
                    ['dot', {
                        foo: 'bar',
                        outputFileFormat: 'foo'
                    }]
                ]
            } as WebdriverIO.Config, '0-0', capability)
            await reporter.initReporters()
        }).rejects.toThrow('outputFileFormat must be a function')
    })

    test('getLogFile returns undefined if outputDir is not defined', () => {
        const reporter = new BaseReporter({
            reporters: [
                'dot',
                ['dot', { foo: 'bar' }]
            ]
        } as WebdriverIO.Config, '0-0', capability)

        expect(reporter.getLogFile('foobar')).toBe(undefined)
    })

    it('should emit events to all reporters', async () => {
        const reporter = new BaseReporter({
            outputDir: '/foo/bar',
            reporters: [
                'dot',
                ['dot', { foo: 'bar' }]
            ]
        } as WebdriverIO.Config, '0-0', capability)
        await reporter.initReporters()

        const payload: any = { foo: [1, 2, 3] }
        reporter.emit('runner:start', payload)
        expect(reporter['_reporters'].map((r) => vi.mocked(r.emit).mock.calls)).toEqual([
            [['runner:start', Object.assign(payload, { cid: '0-0' })]],
            [['runner:start', Object.assign(payload, { cid: '0-0' })]]
        ])
        expect(process.send).not.toBeCalled()
    })

    it('keeps the time of the last event', async () => {
        const reporter = new BaseReporter({ reporters: [] } as unknown as WebdriverIO.Config, '0-0', capability)
        expect(reporter.lastEventTime).toBe(0)
        const before = Date.now()
        reporter.emit('client:beforeCommand', {})
        expect(reporter.lastEventTime).toBeGreaterThanOrEqual(before)
    })

    it('should send printFailureMessage on `test:fail`', async () => {
        const reporter = new BaseReporter({
            outputDir: '/foo/bar',
            reporters: [
                'dot',
                ['dot', { foo: 'bar' }]
            ]
        } as WebdriverIO.Config, '0-0', capability)
        await reporter.initReporters()

        const payload: any = { foo: [1, 2, 3] }
        reporter.emit('test:fail', payload)

        reporter['_reporters'].forEach((reporter) => {
            expect(reporter.emit).toHaveBeenCalledWith('test:fail', { ...payload,  cid: '0-0' })
        })
        expect(process.send).toBeCalledTimes(1)
        expect(process.send).toHaveBeenCalledWith(expect.objectContaining({ name: 'printFailureMessage' }))
    })

    it('should send printFailureMessage on `hook:end`', async () => {
        const reporter = new BaseReporter({
            outputDir: '/foo/bar',
            reporters: [
                'dot',
                ['dot', { foo: 'bar' }]
            ]
        } as WebdriverIO.Config, '0-0', capability)
        await reporter.initReporters()
        const error = new Error('foobar')

        const payload = { foo: [1, 2, 3], error, title: '"before all" hook' }
        reporter.emit('hook:end', payload)

        reporter['_reporters'].forEach((reporter) => {
            expect(reporter.emit).toHaveBeenCalledWith('hook:end', { ...payload,  cid: '0-0' })
        })
        expect(process.send).toBeCalledTimes(1)
        expect(process.send).toHaveBeenCalledWith(expect.objectContaining({ name: 'printFailureMessage' }))
    })

    it('should send printFailureMessage and continue when reporter throws an error', async () => {
        const faultyReporter = 'dot'
        const workingReporter = ['dot', { foo: 'bar' }]
        const reporter = new BaseReporter({
            outputDir: '/foo/bar',
            reporters: [faultyReporter, workingReporter] } as WebdriverIO.Config, '0-0', capability)

        await reporter.initReporters()
        const faultyReporterInstance = reporter['_reporters'][0]
        const workingReporterInstance = reporter['_reporters'][1]
        vi.spyOn(faultyReporterInstance, 'emit').mockImplementation(() => {
            throw new Error('Reporter throws an error')
        })

        const payload: any = { foo: [1] }
        reporter.emit('any', payload)

        expect(faultyReporterInstance.emit).toBeCalledTimes(1)
        expect(workingReporterInstance.emit).toBeCalledTimes(1)
        expect(process.send).toBeCalledTimes(1)
        expect(process.send).toHaveBeenCalledWith({
            'content': {
                'cid': '0-0',
                'error': {
                    'message': 'Reporter throws an error',
                    'stack': expect.stringContaining('Error: Reporter throws an error\n    at DotReporter.<anonymous>')

                },
                'fullTitle': 'reporter DotReporter',
            },
            'name': 'printFailureMessage',
            'origin': 'reporter',
        })

    })

    it('should allow to load custom reporters', async () => {
        const reporter = new BaseReporter({
            outputDir: '/foo/bar',
            reporters: [CustomReporter] as any,
            capabilities: [capability]
        } as WebdriverIO.Config, '0-0', capability)
        await reporter.initReporters()
        expect(reporter['_reporters']).toHaveLength(1)
        // @ts-ignore
        expect(reporter['_reporters'][0].isCustom).toBe(true)
    })

    it('should allow to write to output directory with custom reporter', async () => {
        const reporter = new BaseReporter({
            outputDir: '/foo/bar',
            reporters: [[CustomReporter, {
                outputDir: '/foo/baz/bar'
            }]] as any,
            capabilities: [capability]
        } as WebdriverIO.Config, '0-0', capability)
        await reporter.initReporters()

        expect(reporter.getLogFile('CustomReporter')).toMatch(/(\\|\/)foo(\\|\/)baz(\\|\/)bar(\\|\/)wdio-0-0-CustomReporter-reporter.log/)
    })

    it('should throw if reporters are in a wrong format', async () => {
        expect.hasAssertions()
        try {
            const reporter = new BaseReporter({
                outputDir: '/foo/bar',
                reporters: [{ foo: 'bar' } as any],
                capabilities: [capability]
            } as WebdriverIO.Config, '0-0', capability)
            await reporter.initReporters()
        } catch (err: any) {
            expect(err.message).toBe('Invalid reporters config')
        }
    })

    it.each([false, true])('resolves without a polling timer when all reporters are ready (with reporter: %s)', async (withReporter) => {
        class ReadyReporter extends CustomReporter {
            get isSynchronised () { return true }
        }
        const reporter = new BaseReporter({
            outputDir: '/foo/bar',
            reporters: withReporter ? [ReadyReporter] as any : [],
            reporterSyncInterval: 100,
            capabilities: [capability]
        } as WebdriverIO.Config, '0-0', capability)
        await reporter.initReporters()

        vi.useFakeTimers()
        onTestFinished(() => {
            vi.clearAllTimers()
            vi.useRealTimers()
        })
        const syncing = reporter.waitForSync()
        expect(vi.getTimerCount()).toBe(0)
        await expect(syncing).resolves.toBe(true)
    })

    it('keeps a ready reporter alive until its last log entry has been written', async () => {
        let finishWrite!: () => void
        const stream = new Writable({ write(_chunk, _encoding, callback) { finishWrite = callback } })
        class FileReporter extends CustomReporter {
            outputStream = stream
            get isSynchronised () { return true }
        }
        const reporter = new BaseReporter({
            reporters: [FileReporter] as any,
            reporterSyncInterval: 10,
            reporterSyncTimeout: 1000
        } as WebdriverIO.Config, '0-0', capability)
        await reporter.initReporters()
        stream.write('onRunnerEnd\n')
        vi.useFakeTimers()
        try {
            const syncing = reporter.waitForSync()
            expect(vi.getTimerCount()).toBe(1)
            await vi.advanceTimersByTimeAsync(10)
            expect(vi.getTimerCount()).toBe(1)
            finishWrite()
            await vi.advanceTimersByTimeAsync(10)
            await expect(syncing).resolves.toBe(true)
        } finally {
            vi.useRealTimers()
            stream.destroy()
        }
    })

    it('should have a waitForSync method to allow reporters to sync stuff', async () => {
        const reporter = new BaseReporter({
            outputDir: '/foo/bar',
            reporters: [CustomReporter, CustomReporter] as any,
            reporterSyncInterval: 10,
            reporterSyncTimeout: 1000,
            capabilities: [capability]
        } as WebdriverIO.Config, '0-0', capability)
        await reporter.initReporters()

        vi.useFakeTimers()
        onTestFinished(() => {
            vi.clearAllTimers()
            vi.useRealTimers()
        })

        // @ts-ignore test reporter param
        setTimeout(() => (reporter['_reporters'][0].inSync = true), 100)
        // @ts-ignore test reporter param
        setTimeout(() => (reporter['_reporters'][1].inSync = true), 200)
        const onSynced = vi.fn()
        const syncing = reporter.waitForSync().then(onSynced)

        await vi.advanceTimersByTimeAsync(100)
        expect(onSynced).not.toHaveBeenCalled()
        await vi.advanceTimersByTimeAsync(99)
        expect(onSynced).not.toHaveBeenCalled()
        await vi.advanceTimersByTimeAsync(1)
        await syncing
        expect(onSynced).toHaveBeenCalledWith(true)
    })

    it('it should fail if waitForSync times out', async () => {
        expect.hasAssertions()

        const reporter = new BaseReporter({
            outputDir: '/foo/bar',
            reporters: [CustomReporter] as any,
            reporterSyncInterval: 10,
            reporterSyncTimeout: 100,
            capabilities: [capability]
        } as WebdriverIO.Config, '0-0', capability)
        await reporter.initReporters()

        // @ts-ignore test reporter param
        setTimeout(() => (reporter['_reporters'][0].inSync = true), 500)
        await expect(reporter.waitForSync())
            .rejects.toEqual(new Error('Some reporters are still unsynced: CustomReporter'))
    })

    afterEach(() => {
        vi.mocked(process.send)!.mockClear()
    })
})
