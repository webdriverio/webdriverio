import path from 'node:path'
import { Writable } from 'node:stream'
import { describe, expect, it, vi, test, afterEach, onTestFinished } from 'vitest'

import BaseReporter from '../src/reporter.js'
import { sendToParent } from '../src/ipc.js'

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

/**
 * a reporter as one that extends the current `@wdio/reporter`: the runner sees its
 * output stream and the promise of its `onRunnerEnd`
 */
const RUNNER_END_WORK = Symbol.for('wdio.reporter.runnerEndWork')
class ObservableReporter extends CustomReporter {
    public inSync = true
    public outputStream: unknown
    public [RUNNER_END_WORK]: Promise<void> | undefined = undefined

    constructor (options: WebdriverIO.ServiceOption) {
        super(options)
        this.outputStream = (options as { writeStream: unknown }).writeStream
    }
}

/**
 * a stream as the log file of a reporter that keeps what is written until `release()`
 */
function heldStream () {
    const held: (() => void)[] = []
    const stream = new Writable({ write: (_chunk, _encoding, done) => { held.push(done) } })
    return { stream, release: () => held.splice(0).forEach((done) => done()) }
}

function useFakeTimers () {
    vi.useFakeTimers()
    onTestFinished(() => {
        vi.clearAllTimers()
        vi.useRealTimers()
    })
}

/**
 * Node calls the callback of `process.send` when it wrote the message to the IPC channel
 */
type SendCallback = (err: Error | null) => void
const confirmSend = (_message: unknown, _handle: unknown, _options: unknown, callback?: SendCallback) => {
    callback?.(null)
    return true
}
process.send = vi.fn(confirmSend) as unknown as typeof process.send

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
        expect(vi.mocked(process.send!).mock.calls[0][0]).toEqual(expect.objectContaining({ name: 'printFailureMessage' }))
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
        expect(vi.mocked(process.send!).mock.calls[0][0]).toEqual(expect.objectContaining({ name: 'printFailureMessage' }))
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
        expect(vi.mocked(process.send!).mock.calls[0][0]).toEqual({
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

    describe('waitForSync without an idle wait', () => {
        const config = {
            reporterSyncInterval: 100,
            reporterSyncTimeout: 5000,
            capabilities: [capability]
        }

        async function initReporter (reporters: unknown[]) {
            const reporter = new BaseReporter({ ...config, reporters } as unknown as WebdriverIO.Config, '0-0', capability)
            await reporter.initReporters()
            return reporter
        }

        it('resolves at once when every reporter is observable and in sync', async () => {
            const reporter = await initReporter([ObservableReporter, [ObservableReporter, { logFile: '/foo/bar.log' }]])
            const { stream } = heldStream()
            ;(reporter['_reporters'][1] as unknown as ObservableReporter).outputStream = stream

            useFakeTimers()
            const syncing = reporter.waitForSync()
            // nothing advances the fake clock: an interval would never fire
            await expect(syncing).resolves.toBe(true)
            expect(vi.getTimerCount()).toBe(0)
        })

        it('waits until a reporter has written its buffered output to its log file', async () => {
            const reporter = await initReporter([ObservableReporter])
            const { stream, release } = heldStream()
            ;(reporter['_reporters'][0] as unknown as ObservableReporter).outputStream = stream
            stream.write('<testsuites />')

            useFakeTimers()
            const onSynced = vi.fn()
            const syncing = reporter.waitForSync().then(onSynced)

            // the interval that every worker waited before does not replace the flush
            await vi.advanceTimersByTimeAsync(1000)
            expect(onSynced).not.toHaveBeenCalled()

            // continues with the write, and not at the next interval
            release()
            await vi.advanceTimersByTimeAsync(0)
            release()
            await syncing
            expect(onSynced).toHaveBeenCalledWith(true)
            expect(vi.getTimerCount()).toBe(0)
        })

        it('does not wait for a log file stream that was destroyed', async () => {
            const reporter = await initReporter([ObservableReporter])
            const { stream } = heldStream()
            ;(reporter['_reporters'][0] as unknown as ObservableReporter).outputStream = stream
            stream.on('error', () => {})
            stream.write('<testsuites />')
            stream.destroy(new Error('ENOSPC'))

            useFakeTimers()
            await expect(reporter.waitForSync()).resolves.toBe(true)
        })

        it('waits until the launcher got the reporter output and other worker messages', async () => {
            const reporter = await initReporter([ObservableReporter])
            const callbacks: SendCallback[] = []
            vi.mocked(process.send!).mockImplementation(((_message: unknown, _handle: unknown, _options: unknown, callback: SendCallback) => {
                callbacks.push(callback)
                return false
            }) as unknown as typeof process.send)
            onTestFinished(() => {
                vi.mocked(process.send!).mockImplementation(confirmSend as unknown as typeof process.send)
            })

            // what a reporter with `stdout: true` does on `runner:end`
            ;(reporter['_reporters'][0] as unknown as { outputStream: { write: (content: unknown) => boolean } })
                .outputStream.write('1 passing')
            sendToParent({ origin: 'worker', name: 'workerTimings' })
            expect(callbacks).toHaveLength(2)

            useFakeTimers()
            const onSynced = vi.fn()
            const syncing = reporter.waitForSync().then(onSynced)

            await vi.advanceTimersByTimeAsync(1000)
            expect(onSynced).not.toHaveBeenCalled()
            callbacks[0](null)
            await vi.advanceTimersByTimeAsync(1000)
            expect(onSynced).not.toHaveBeenCalled()

            callbacks[1](null)
            await syncing
            expect(onSynced).toHaveBeenCalledWith(true)
            expect(vi.getTimerCount()).toBe(0)
        })

        it('waits for an onRunnerEnd that returns a promise', async () => {
            const reporter = await initReporter([ObservableReporter])
            let endWork!: () => void
            const instance = reporter['_reporters'][0] as unknown as ObservableReporter
            // `@wdio/reporter` keeps the promise here and removes it once it settled
            instance[RUNNER_END_WORK] = new Promise<void>((resolve) => { endWork = resolve }).then(() => {
                instance[RUNNER_END_WORK] = undefined
            })

            useFakeTimers()
            const onSynced = vi.fn()
            const syncing = reporter.waitForSync().then(onSynced)
            await vi.advanceTimersByTimeAsync(1000)
            expect(onSynced).not.toHaveBeenCalled()

            endWork()
            await syncing
            expect(onSynced).toHaveBeenCalledWith(true)
        })

        it('still polls isSynchronised and then waits for the output', async () => {
            const reporter = await initReporter([ObservableReporter])
            const instance = reporter['_reporters'][0] as unknown as ObservableReporter
            const { stream, release } = heldStream()
            instance.outputStream = stream
            instance.inSync = false

            useFakeTimers()
            // the reporter ends its async work with a write to its log file
            setTimeout(() => {
                stream.write('report')
                instance.inSync = true
            }, 250)
            const onSynced = vi.fn()
            const syncing = reporter.waitForSync().then(onSynced)

            await vi.advanceTimersByTimeAsync(1000)
            expect(onSynced).not.toHaveBeenCalled()
            release()
            await vi.advanceTimersByTimeAsync(0)
            release()
            await syncing
            expect(onSynced).toHaveBeenCalledWith(true)
        })

        it.each([
            ['does not extend @wdio/reporter', () => class ForeignReporter extends CustomReporter {
                public inSync = true
            }],
            ['extends a @wdio/reporter that does not track onRunnerEnd', () => class OldBaseReporter extends CustomReporter {
                public inSync = true
                public outputStream = (this.options as { writeStream: unknown }).writeStream
            }],
            ['replaced its output stream', () => class OwnStreamReporter extends ObservableReporter {
                public outputStream = { write: () => true }
            }]
        ])('gives a reporter that %s one interval as before', async (_, getReporter) => {
            const reporter = await initReporter([ObservableReporter, getReporter()])

            useFakeTimers()
            const onSynced = vi.fn()
            const syncing = reporter.waitForSync().then(onSynced)

            await vi.advanceTimersByTimeAsync(99)
            expect(onSynced).not.toHaveBeenCalled()
            await vi.advanceTimersByTimeAsync(1)
            await syncing
            expect(onSynced).toHaveBeenCalledWith(true)
        })

        it('fails after reporterSyncTimeout if a reporter does not write its output', async () => {
            const reporter = await initReporter([ObservableReporter])
            const { stream } = heldStream()
            ;(reporter['_reporters'][0] as unknown as ObservableReporter).outputStream = stream
            stream.write('<testsuites />')

            useFakeTimers()
            const onError = vi.fn()
            const syncing = reporter.waitForSync().catch(onError)
            await vi.advanceTimersByTimeAsync(5000)
            expect(onError).not.toHaveBeenCalled()
            await vi.advanceTimersByTimeAsync(1)
            await syncing
            expect(onError).toHaveBeenCalledWith(new Error('Some reporters are still unsynced: ObservableReporter'))
        })

        it('does not wait longer than reporterSyncTimeout for a message to the launcher', async () => {
            const reporter = await initReporter([ObservableReporter])
            let confirm!: SendCallback
            vi.mocked(process.send!).mockImplementationOnce(((_message: unknown, _handle: unknown, _options: unknown, callback: SendCallback) => {
                confirm = callback
                return false
            }) as unknown as typeof process.send)
            sendToParent({ origin: 'worker', name: 'workerTimings' })
            onTestFinished(() => confirm(null))

            useFakeTimers()
            const onSynced = vi.fn()
            const syncing = reporter.waitForSync().then(onSynced)
            await vi.advanceTimersByTimeAsync(5000)
            expect(onSynced).not.toHaveBeenCalled()
            await vi.advanceTimersByTimeAsync(1)
            await syncing
            expect(onSynced).toHaveBeenCalledWith(true)
        })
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
