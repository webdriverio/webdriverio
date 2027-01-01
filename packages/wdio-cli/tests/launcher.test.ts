import path from 'node:path'
import { spawn } from 'node:child_process'
import { pathToFileURL } from 'node:url'
import { vi, describe, it, expect, afterEach, beforeEach } from 'vitest'
import logger from '@wdio/logger'
import { sleep, enableFileLogging, initializePlugin, initializeLauncherService } from '@wdio/utils'
import { setupDriver } from '@wdio/utils/node'
import { SevereServiceError } from 'webdriverio'
import type { Frameworks } from '@wdio/types'
import Launcher from '../src/launcher.js'

const caps: WebdriverIO.Capabilities = {
    'wdio:maxInstances': 1,
    browserName: 'chrome'
}

vi.mock('node:fs/promises', () => ({
    default: {
        access: vi.fn().mockRejectedValue(new Error('ENOENT')),
        mkdir: vi.fn()
    }
}))
vi.mock('@wdio/utils', () => import(path.join(process.cwd(), '__mocks__', '@wdio/utils')))
vi.mock('@wdio/utils/node', () => ({
    setupDriver: vi.fn(),
    setupBrowser: vi.fn()
}))
vi.mock('@wdio/config', () => import(path.join(process.cwd(), '__mocks__', '@wdio/config')))
vi.mock('@wdio/config/node', () => import(path.join(process.cwd(), '__mocks__', '@wdio/config/node')))
vi.mock('@wdio/logger', () => import(path.join(process.cwd(), '__mocks__', '@wdio/logger')))
vi.mock('../src/interface', () => ({
    default: class {
        totalWorkerCnt: number
        hasAnsiSupport = true
        emit = vi.fn()
        on = vi.fn()
        sigintTrigger = vi.fn()
        globalTimeoutTrigger = vi.fn()
        onMessage = vi.fn()
        logHookError = vi.fn()
        finalise = vi.fn()

        constructor (public _config: WebdriverIO.Config, totalWorkerCnt: number) {
            this.totalWorkerCnt = totalWorkerCnt
        }
    }
}))

const shard = { current: 1, total: 1 }

describe('launcher', () => {
    const emitSpy = vi.spyOn(process, 'emit')
    let launcher: Launcher

    beforeEach(() => {
        global.console.log = vi.fn()
        emitSpy.mockClear()
        launcher = new Launcher('./')
        launcher.interface = {
            onMessage: vi.fn(),
            finalise: vi.fn(),
            emit: vi.fn(),
            sigintTrigger: vi.fn()
        } as any
    })

    it('should have default for the argv parameter', () => {
        expect(launcher['_args']).toEqual({})
    })

    it.each([
        [{ browserA: { capabilities: { browserName: 'chrome' } }, browserB: { capabilities: { browserName: 'chrome' } } }, true, false],
        [[{ browserA: { capabilities: { browserName: 'chrome' } }, browserB: { capabilities: { browserName: 'chrome' } } }], true, true],
        [[{ browserName: 'chrome' }], false, false],
        [[{ browserName: 'chrome' }, { browserName: 'firefox' }], false, false],
        [[{ alwaysMatch: { browserName: 'chrome' }, firstMatch: [{}] }], false, false],
        [{}, true, false],
        [[], false, false],
        [[{}], false, false]
    ])('should detect the browser mode during initialization for %j', async (capabilities, isMultiRemote, isParallelMultiRemote) => {
        vi.mocked(launcher.configParser.initialize).mockImplementationOnce(async () => {
            vi.mocked(launcher.configParser.getCapabilities).mockReturnValue(capabilities as any)
        })

        await launcher.initialize()

        expect(launcher.isMultiRemote).toBe(isMultiRemote)
        expect(launcher.isParallelMultiRemote).toBe(isParallelMultiRemote)
    })

    it('should calculate total worker count after onPrepare added specs', async () => {
        const localLauncher = new Launcher('./') as any
        const onPrepare = vi.fn((config: any) => {
            config.specs.push('./dynamic.test.js')
        })
        const config: any = {
            runnerEnv: {},
            shard: { current: 1, total: 1 },
            runner: 'local',
            outputDir: './tempDir',
            maxInstances: 1,
            specs: [],
            onPrepare: [onPrepare],
            onComplete: [],
            onWorkerStart: [],
            onWorkerEnd: []
        }

        localLauncher.configParser.getConfig = vi.fn().mockReturnValue(config)
        localLauncher.configParser.getCapabilities = vi.fn().mockReturnValue([{ browserName: 'chrome' }])
        const getSpecs = vi.fn().mockImplementation(() => config.specs)
        localLauncher.configParser.getSpecs = getSpecs

        localLauncher._runMode = vi.fn().mockResolvedValue(0)
        await localLauncher.run()

        expect(onPrepare).toHaveBeenCalledTimes(1)
        expect(getSpecs).toHaveBeenCalledTimes(1)
        expect(onPrepare.mock.invocationCallOrder[0]).toBeLessThan(getSpecs.mock.invocationCallOrder[0])
        expect(localLauncher.interface.totalWorkerCnt).toBe(1)
    })

    describe('capabilities', () => {
        it('should NOT fail when capabilities are passed', async () => {
            launcher['_runSpecs'] = vi.fn().mockReturnValue(1)
            const exitCode = await launcher['_runMode']({ specs: ['./'] } as any, [caps])
            expect(launcher['_runSpecs']).toBeCalled()
            expect(exitCode).toEqual(0)
            expect(logger('').error).not.toBeCalled()
        })

        it('should fail if no specs were found', async () => {
            launcher['_runSpecs'] = vi.fn()
            launcher.configParser.getSpecs = vi.fn().mockReturnValue([])
            const exitCode = await launcher['_runMode']({ specs: ['./'], shard } as any, [caps])
            expect(launcher['_runSpecs']).toBeCalledTimes(0)
            expect(exitCode).toBe(1)
        })

        it('should fail when no capabilities are passed', async () => {
            launcher['_runSpecs'] = vi.fn().mockReturnValue(1)
            // @ts-ignore test invalid parameter
            const exitCode = await launcher['_runMode']({ specs: ['./'] as any, shard })
            expect(exitCode).toEqual(1)
            expect(logger('').error).toBeCalledWith('Missing capabilities, exiting with failure')
        })

        it('should fail when no capabilities are set (empty capabilities array)', async () => {
            launcher['_runSpecs'] = vi.fn().mockReturnValue(1)
            const exitCode = await launcher['_runMode']({ specs: ['./'], shard } as any, [])
            expect(exitCode).toEqual(1)
            expect(logger('').error).toBeCalledWith('Missing capabilities, exiting with failure')
        })

        it('should fail when capabilities are an empty object', async () => {
            launcher['_runSpecs'] = vi.fn().mockReturnValue(1)
            const exitCode = await launcher['_runMode']({ specs: ['./'], shard } as any, {})
            expect(exitCode).toEqual(1)
            expect(logger('').error).toBeCalledWith('Missing capabilities, exiting with failure')
        })

        it('should start instance in multi-remote', () => {
            launcher['_runSpecs'] = vi.fn()
            launcher.isMultiRemote = true
            launcher['_runMode'](
                { specs: ['./'], specFileRetries: 2 } as any,
                { foo: { capabilities: { browserName: 'chrome' } } }
            )

            expect(launcher['_schedule']).toHaveLength(1)
            expect(launcher['_schedule'][0].specs[0].retries).toBe(-1)

            expect(typeof launcher['_resolve']).toBe('function')
            expect(launcher['_runSpecs']).toBeCalledTimes(1)
        })

        it('should start instances with parallel multi-remote', () => {
            launcher['_runSpecs'] = vi.fn()
            launcher.isMultiRemote = true
            launcher.isParallelMultiRemote = true
            launcher['_runMode'](
                { specs: ['./'], specFileRetries: 2 } as any,
                [
                    { foo: { capabilities: { browserName: 'chrome' } } },
                    { foo: { capabilities: { browserName: 'chrome' } } }
                ]
            )

            expect(launcher['_schedule']).toHaveLength(2)
            expect(launcher['_schedule'][0].specs[0].retries).toBe(-1)
            expect(launcher['_schedule'][1].specs[0].retries).toBe(-1)

            expect(typeof launcher['_resolve']).toBe('function')
            expect(launcher['_runSpecs']).toBeCalledTimes(1)
        })

        it('should start instance with grouped specs', () => {
            launcher['_runSpecs'] = vi.fn()
            launcher.isMultiRemote = false
            launcher['_runMode'](
                { specs: [['/a.js', '/b.js']], specFileRetries: 2 } as any,
                [caps]
            )

            expect(launcher['_schedule']).toHaveLength(1)
            expect(launcher['_schedule'][0].specs[0].retries).toBe(-1)

            expect(typeof launcher['_resolve']).toBe('function')
            expect(launcher['_runSpecs']).toBeCalledTimes(1)
        })

        it('should start instance in multi-remote with grouped specs', () => {
            launcher['_runSpecs'] = vi.fn()
            launcher.isMultiRemote = true
            launcher['_runMode'](
                { specs: [['/a.js', '/b.js']], specFileRetries: 2 } as any,
                { foo: { capabilities: { browserName: 'chrome' } } }
            )

            expect(launcher['_schedule']).toHaveLength(1)
            expect(launcher['_schedule'][0].specs[0].retries).toBe(-1)

            expect(typeof launcher['_resolve']).toBe('function')
            expect(launcher['_runSpecs']).toBeCalledTimes(1)
        })

        it('should ignore specFileRetries in watch mode', () => {
            launcher['_runSpecs'] = vi.fn()
            launcher['_isWatchMode'] = true
            launcher['_runMode']({ specs: ['./'], specFileRetries: 2 } as any, [caps, caps])

            expect(launcher['_schedule']).toHaveLength(2)
            expect(launcher['_schedule'][0].specs[0].retries).toBe(0)
            expect(launcher['_schedule'][1].specs[0].retries).toBe(0)

            expect(launcher['_runSpecs']).toBeCalledTimes(1)
        })

        it('should apply maxInstancesPerCapability if maxInstances is not passed', () => {
            launcher['_runSpecs'] = vi.fn()
            launcher['_runMode'](
                { specs: ['./'], specFileRetries: 3, maxInstancesPerCapability: 4 } as any,
                [{ browserName: 'chrome' }]
            )

            expect(launcher['_schedule']).toHaveLength(1)
            expect(launcher['_schedule'][0].specs[0].retries).toBe(-1)
            expect(launcher['_schedule'][0].availableInstances).toBe(4)

            expect(launcher['_runSpecs']).toBeCalledTimes(1)
        })

        it('should mixin wdio:maxInstances per capability + precedence over maxInstancesPerCapability', () => {
            const wdioPrefixMaxInstances = [
                {
                    browserName: 'chrome',
                    'wdio:maxInstances': 11
                },
                {
                    browserName: 'safari',
                    'wdio:maxInstances': 22
                }
            ]
            launcher['_runSpecs'] = vi.fn()
            launcher['_runMode'](
                { specs: ['./'], maxInstancesPerCapability: 3 } as any,
                wdioPrefixMaxInstances
            )

            expect(launcher['_schedule']).toHaveLength(2)
            expect(launcher['_schedule'][0].availableInstances).toBe(11)
            expect(launcher['_schedule'][1].availableInstances).toBe(22)
        })

        it('should apply default maxInstancesPerCapability for dynamically added capabilities without wdio:maxInstances', () => {
            launcher['_runSpecs'] = vi.fn()
            launcher['_runMode'](
                { specs: ['./'], specFileRetries: 2 } as any,
                [
                    { browserName: 'chrome', platformName: 'Android' },
                    { browserName: 'chrome', platformName: 'iOS' }
                ]
            )

            expect(launcher['_schedule']).toHaveLength(2)
            expect(launcher['_schedule'][0].availableInstances).toBe(100)
            expect(launcher['_schedule'][1].availableInstances).toBe(100)
        })

        it('should apply config maxInstancesPerCapability for dynamically added capabilities', () => {
            launcher['_runSpecs'] = vi.fn()
            launcher['_runMode'](
                { specs: ['./'], maxInstancesPerCapability: 2 } as any,
                [
                    { browserName: 'chrome', platformName: 'Android' },
                    { browserName: 'chrome', platformName: 'iOS' }
                ]
            )

            expect(launcher['_schedule']).toHaveLength(2)
            expect(launcher['_schedule'][0].availableInstances).toBe(2)
            expect(launcher['_schedule'][1].availableInstances).toBe(2)
        })
    })

    describe('globalTimeout', () => {
        beforeEach(() => {
            vi.useFakeTimers()
            launcher.configParser.getSpecs = vi.fn().mockReturnValue(['/a.js', '/b.js', '/c.js'])
            launcher.interface!.globalTimeoutTrigger = vi.fn()
            launcher['_launcher'] = []
        })

        afterEach(() => {
            vi.useRealTimers()
        })

        it('should stop the run with exit code 1 once the timeout elapsed', async () => {
            launcher.runner = { shutdown: vi.fn().mockResolvedValue(true) } as any
            launcher['_runSpecs'] = vi.fn().mockReturnValue(false)
            const run = launcher['_runMode']({ specs: ['./'], globalTimeout: 1000, shard } as any, [caps])

            await vi.advanceTimersByTimeAsync(999)
            expect(launcher.runner!.shutdown).not.toBeCalled()

            await vi.advanceTimersByTimeAsync(1)
            expect(await run).toBe(1)
            expect(launcher.runner!.shutdown).toBeCalledTimes(1)
            expect(launcher.interface!.globalTimeoutTrigger).toBeCalledWith(1000, 3)
            expect(launcher['_getNumberOfSpecsLeft']()).toBe(0)
            expect(launcher['_hasTriggeredExitRoutine']).toBe(true)
        })

        it('should fail the run even if a worker ending during the shutdown passed', async () => {
            launcher.configParser.getConfig = vi.fn().mockReturnValue({ onWorkerEnd: vi.fn() })
            launcher.runner = {
                shutdown: vi.fn().mockImplementation(async () => {
                    /**
                     * the worker that was running when the timeout elapsed ends while
                     * the runner shuts down, and its spec file happened to pass
                     */
                    await launcher['_endHandler']({ cid: '0-0', exitCode: 0, specs: ['/a.js'], retries: 0 })
                    return true
                })
            } as any
            const run = launcher['_runMode']({ specs: ['./'], globalTimeout: 1000, shard } as any, [caps])
            launcher['_schedule'][0].runningInstances = 1

            await vi.advanceTimersByTimeAsync(1000)
            expect(await run).toBe(1)
        })

        it('should have the runner stop running workers and wait for them to end', async () => {
            launcher.configParser.getConfig = vi.fn().mockReturnValue({ onWorkerEnd: vi.fn() })
            const terminateWorkers = vi.fn().mockResolvedValue(undefined)
            launcher.runner = {
                shutdown: vi.fn().mockResolvedValue(true),
                terminateWorkers
            } as any
            launcher['_runSpecs'] = vi.fn().mockReturnValue(false)
            const run = launcher['_runMode']({ specs: ['./'], globalTimeout: 1000, shard } as any, [caps])
            launcher['_schedule'][0].runningInstances = 1
            const onSettled = vi.fn()
            run.then(onSettled)

            await vi.advanceTimersByTimeAsync(1000)
            expect(terminateWorkers).toBeCalledTimes(1)
            expect(onSettled).not.toBeCalled()

            // like the real `_runSpecs` once the exit routine was triggered
            launcher['_runSpecs'] = vi.fn().mockReturnValue(true)
            await launcher['_endHandler']({ cid: '0-0', exitCode: 130, specs: ['/a.js'], retries: 0 })
            expect(await run).toBe(1)
        })

        it('should not start a worker whose onWorkerStart hook ends after the timeout', async () => {
            let releaseHook = () => {}
            const hook = vi.fn(() => new Promise<void>((resolve) => { releaseHook = resolve }))
            launcher.configParser.getConfig = vi.fn().mockReturnValue({
                maxInstances: 1,
                onWorkerStart: [hook],
                onWorkerEnd: vi.fn()
            })
            const run = vi.fn()
            launcher.runner = { run, shutdown: vi.fn().mockResolvedValue(true), workerPool: {} } as any
            const result = launcher['_runMode']({ specs: ['./'], globalTimeout: 1000, shard } as any, [caps])
            await vi.advanceTimersByTimeAsync(0)
            expect(hook).toBeCalledTimes(1)
            expect(launcher['_getNumberOfRunningInstances']()).toBe(1)

            await vi.advanceTimersByTimeAsync(1000)
            releaseHook()

            expect(await result).toBe(1)
            expect(run).not.toBeCalled()
            expect(launcher['_getNumberOfRunningInstances']()).toBe(0)
        })

        it('should wait for the onWorkerEnd hooks of an ended worker before ending the run', async () => {
            let releaseWorkerEnd = () => {}
            const onWorkerEnd = vi.fn(() => new Promise<void>((resolve) => { releaseWorkerEnd = resolve }))
            let releaseWorkerStart = () => {}
            const onWorkerStart = vi.fn(() => new Promise<void>((resolve) => { releaseWorkerStart = resolve }))
            launcher.configParser.getConfig = vi.fn().mockReturnValue({ maxInstances: 2, onWorkerStart: [onWorkerStart], onWorkerEnd: [onWorkerEnd] })
            const run = vi.fn()
            launcher.runner = { run, shutdown: vi.fn().mockResolvedValue(true), workerPool: {} } as any
            launcher['_runSpecs'] = vi.fn().mockReturnValue(false)
            const result = launcher['_runMode']({ specs: ['./'], globalTimeout: 1000, shard } as any, [caps])
            // one worker is running, a second one is still starting
            launcher['_schedule'][0].runningInstances = 2
            const starting = launcher['_startInstance'](['/b.js'], caps as any, 0, '0-1', 0)
            const onSettled = vi.fn()
            result.then(onSettled)

            await vi.advanceTimersByTimeAsync(1000)
            launcher['_runSpecs'] = vi.fn().mockReturnValue(true)
            // the running worker ends and its onWorkerEnd hook is still busy ...
            const ending = launcher['_endHandler']({ cid: '0-0', exitCode: 130, specs: ['/a.js'], retries: 0 })
            await vi.advanceTimersByTimeAsync(0)
            expect(onWorkerEnd).toBeCalledTimes(1)
            // ... while the start that was still pending is cancelled
            releaseWorkerStart()
            await starting
            await vi.advanceTimersByTimeAsync(0)
            expect(run).not.toBeCalled()
            expect(launcher['_getNumberOfRunningInstances']()).toBe(0)
            expect(onSettled).not.toBeCalled()

            releaseWorkerEnd()
            await ending
            expect(await result).toBe(1)
        })

        it('should end the run if a worker can not be stopped', async () => {
            // e.g. a runner without `terminateWorkers` whose worker keeps running
            launcher.runner = { shutdown: vi.fn().mockResolvedValue(true) } as any
            launcher['_runSpecs'] = vi.fn().mockReturnValue(false)
            const run = launcher['_runMode']({ specs: ['./'], globalTimeout: 1000, shard } as any, [caps])
            launcher['_schedule'][0].runningInstances = 1
            const onSettled = vi.fn()
            run.then(onSettled)

            await vi.advanceTimersByTimeAsync(1000 + 9999)
            expect(onSettled).not.toBeCalled()

            await vi.advanceTimersByTimeAsync(1)
            expect(await run).toBe(1)
            expect(logger('@wdio/cli:launcher').warn).toBeCalledWith(expect.stringContaining('1 worker(s) did not stop'))
        })

        it('should wait for a pending onWorkerEnd hook if no worker runs when the timeout elapses', async () => {
            let releaseWorkerEnd = () => {}
            const onWorkerEnd = vi.fn(() => new Promise<void>((resolve) => { releaseWorkerEnd = resolve }))
            launcher.configParser.getConfig = vi.fn().mockReturnValue({ maxInstances: 1, onWorkerEnd: [onWorkerEnd] })
            launcher.runner = { shutdown: vi.fn().mockResolvedValue(true) } as any
            launcher['_runSpecs'] = vi.fn().mockReturnValue(false)
            const run = launcher['_runMode']({ specs: ['./'], globalTimeout: 1000, shard } as any, [caps])
            launcher['_schedule'][0].runningInstances = 1
            const onSettled = vi.fn()
            run.then(onSettled)

            // the only worker has ended, its onWorkerEnd hook is still busy
            const ending = launcher['_endHandler']({ cid: '0-0', exitCode: 0, specs: ['/a.js'], retries: 0 })
            await vi.advanceTimersByTimeAsync(0)
            expect(launcher['_getNumberOfRunningInstances']()).toBe(0)

            launcher['_runSpecs'] = vi.fn().mockReturnValue(true)
            await vi.advanceTimersByTimeAsync(1000)
            expect(onSettled).not.toBeCalled()

            releaseWorkerEnd()
            await ending
            expect(await run).toBe(1)
        })

        it('should not retry a spec file that was stopped by the timeout', async () => {
            launcher.configParser.getConfig = vi.fn().mockReturnValue({ onWorkerEnd: vi.fn() })
            launcher.runner = { shutdown: vi.fn().mockResolvedValue(true) } as any
            launcher['_runSpecs'] = vi.fn().mockReturnValue(false)
            const run = launcher['_runMode']({ specs: ['./'], globalTimeout: 1000, shard } as any, [caps])
            launcher['_schedule'][0].runningInstances = 1
            launcher.interface!.emit = vi.fn()

            await vi.advanceTimersByTimeAsync(1000)
            launcher['_runSpecs'] = vi.fn().mockReturnValue(true)
            await launcher['_endHandler']({ cid: '0-0', exitCode: 130, specs: ['/a.js'], retries: 2 })

            expect(await run).toBe(1)
            expect(launcher['_getNumberOfSpecsLeft']()).toBe(0)
            expect(launcher['_runnerFailed']).toBe(1)
            expect(launcher.interface!.emit).toBeCalledWith('job:end', { cid: '0-0', passed: false, retries: 2, willRetry: false })
        })

        it('should not stop a run that has already ended', async () => {
            launcher.runner = { shutdown: vi.fn() } as any
            launcher['_runSpecs'] = vi.fn().mockReturnValue(false)
            const run = launcher['_runMode']({ specs: ['./'], globalTimeout: 1000, shard } as any, [caps])
            launcher['_resolve']!(0)

            await vi.advanceTimersByTimeAsync(1000)
            expect(await run).toBe(0)
            expect(launcher.runner!.shutdown).not.toBeCalled()
            expect(launcher.interface!.globalTimeoutTrigger).not.toBeCalled()
        })

        it('should treat an infinite globalTimeout as no limit', async () => {
            launcher.runner = { shutdown: vi.fn() } as any
            launcher['_runSpecs'] = vi.fn().mockReturnValue(false)
            launcher['_runMode']({ specs: ['./'], globalTimeout: Infinity, shard } as any, [caps])

            await vi.advanceTimersByTimeAsync(24 * 60 * 60 * 1000)
            expect(launcher.runner!.shutdown).not.toBeCalled()
        })

        it('should wait the full time of a globalTimeout longer than a timer supports', async () => {
            launcher.runner = { shutdown: vi.fn().mockResolvedValue(true) } as any
            launcher['_runSpecs'] = vi.fn().mockReturnValue(false)
            // 30 days, a single timer supports about 24.8 days
            const globalTimeout = 30 * 24 * 60 * 60 * 1000
            const run = launcher['_runMode']({ specs: ['./'], globalTimeout, shard } as any, [caps])

            await vi.advanceTimersByTimeAsync(globalTimeout - 1)
            expect(launcher.runner!.shutdown).not.toBeCalled()

            await vi.advanceTimersByTimeAsync(1)
            expect(await run).toBe(1)
            expect(launcher.interface!.globalTimeoutTrigger).toBeCalledWith(globalTimeout, 3)
        })

        it('should not stop the run if no globalTimeout is set', async () => {
            launcher.runner = { shutdown: vi.fn() } as any
            launcher['_runSpecs'] = vi.fn().mockReturnValue(false)
            launcher['_runMode']({ specs: ['./'], globalTimeout: 0, shard } as any, [caps])

            await vi.advanceTimersByTimeAsync(24 * 60 * 60 * 1000)
            expect(launcher.runner!.shutdown).not.toBeCalled()
            expect(launcher['_getNumberOfSpecsLeft']()).toBe(3)
        })

        it('should not stop the run in watch mode', async () => {
            launcher['_isWatchMode'] = true
            launcher.runner = { shutdown: vi.fn() } as any
            launcher['_runSpecs'] = vi.fn().mockReturnValue(false)
            launcher['_runMode']({ specs: ['./'], globalTimeout: 1000, shard } as any, [caps])

            await vi.advanceTimersByTimeAsync(1000)
            expect(launcher.runner!.shutdown).not.toBeCalled()
        })

        it('should do nothing if the run is already ending', async () => {
            launcher.runner = { shutdown: vi.fn() } as any
            launcher['_runSpecs'] = vi.fn().mockReturnValue(false)
            launcher['_runMode']({ specs: ['./'], globalTimeout: 1000, shard } as any, [caps])
            launcher['_hasTriggeredExitRoutine'] = true

            await vi.advanceTimersByTimeAsync(1000)
            expect(launcher.runner!.shutdown).not.toBeCalled()
            expect(launcher.interface!.globalTimeoutTrigger).not.toBeCalled()
        })

        it('should fail the run if the shutdown fails', async () => {
            launcher.runner = { shutdown: vi.fn().mockRejectedValue(new Error('boom')) } as any
            launcher['_runSpecs'] = vi.fn().mockReturnValue(false)
            const run = launcher['_runMode']({ specs: ['./'], globalTimeout: 1000, shard } as any, [caps])

            await vi.advanceTimersByTimeAsync(1000)
            expect(await run).toBe(1)
            expect(logger('@wdio/cli:launcher').error).toBeCalledWith(
                'Failed to stop the test run after the globalTimeout: boom')
        })
    })

    describe('hasTriggeredExitRoutine', () => {
        it('should return false if there are specs left of running when hasTriggeredExitRoutine is false', () => {
            launcher['_getNumberOfRunningInstances'] = vi.fn().mockReturnValue(1)
            launcher['_hasTriggeredExitRoutine'] = false
            const returnValue = launcher['_runSpecs']()
            expect(returnValue).toEqual(false)
        })

        it('should return true when hasTriggeredExitRoutine is true', () => {
            launcher['_getNumberOfRunningInstances'] = vi.fn().mockReturnValue(1)
            launcher['_hasTriggeredExitRoutine'] = true
            const returnValue = launcher['_runSpecs']()
            expect(returnValue).toEqual(true)
        })
    })

    describe('endHandler', () => {
        const config = { onWorkerEnd: vi.fn() }

        beforeEach(() => {
            launcher['_launcher'] = []
            launcher.configParser.getConfig = vi.fn().mockReturnValue(config)
        })

        it('should emit and resolve failed status', async () => {
            launcher['_getNumberOfRunningInstances'] = vi.fn().mockReturnValue(1)
            launcher['_runSpecs'] = vi.fn().mockReturnValue(1)
            launcher['_schedule'] = [{ cid: 1 } as any, { cid: 2 }]
            launcher['_resolve'] = vi.fn()
            await launcher['_endHandler']({ cid: '0-1', exitCode: 1, specs: [], retries: 0 } as any)
            expect(launcher.interface!.emit).toBeCalledWith('job:end', { cid: '0-1', passed: false, retries: 0 })
            expect(launcher['_resolve']).toBeCalledWith(1)
            expect(config.onWorkerEnd).toBeCalledWith('0-1', 1, [], 0, undefined)
        })

        it('should pass the terminating signal on to the onWorkerEnd hook', async () => {
            launcher['_getNumberOfRunningInstances'] = vi.fn().mockReturnValue(1)
            launcher['_runSpecs'] = vi.fn().mockReturnValue(1)
            launcher['_schedule'] = [{ cid: 1 } as any, { cid: 2 }]
            launcher['_resolve'] = vi.fn()
            await launcher['_endHandler']({ cid: '0-1', exitCode: 139, specs: [], retries: 0, signal: 'SIGSEGV' })
            expect(config.onWorkerEnd).toBeCalledWith('0-1', 139, [], 0, 'SIGSEGV')
        })

        it('should emit and resolve passed status', async () => {
            launcher['_getNumberOfRunningInstances'] = vi.fn().mockReturnValue(1)
            launcher['_runSpecs'] = vi.fn().mockReturnValue(1)
            launcher['_schedule'] = [{ cid: 1 } as any, { cid: 2 }]
            launcher['_resolve'] = vi.fn()
            await launcher['_endHandler']({ cid: '0-1', exitCode: 0 } as any)
            expect(launcher.interface!.emit).toBeCalledWith('job:end', { cid: '0-1', passed: true })
            expect(launcher['_resolve']).toBeCalledWith(0)
        })

        it('should do nothing if not all specs are run', async () => {
            launcher['_getNumberOfRunningInstances'] = vi.fn().mockReturnValue(1)
            launcher['_runSpecs'] = vi.fn().mockReturnValue(0)
            launcher['_schedule'] = [{ cid: 1 } as any, { cid: 2 }]
            launcher['_resolve'] = vi.fn()
            await launcher['_endHandler']({ cid: '0-1', exitCode: 0 } as any)
            expect(launcher.interface!.emit).toBeCalledWith('job:end', { cid: '0-1', passed: true })
            expect(launcher.interface?.finalise).toBeCalledTimes(0)
            expect(launcher['_resolve']).toBeCalledTimes(0)
        })

        it('should do nothing if watch mode is still running', async () => {
            launcher['_getNumberOfRunningInstances'] = vi.fn().mockReturnValue(1)
            launcher['_isWatchMode'] = true
            launcher['_runSpecs'] = vi.fn().mockReturnValue(1)
            launcher['_schedule'] = [{ cid: 1 } as any, { cid: 2 }]
            launcher['_resolve'] = vi.fn()
            await launcher['_endHandler']({ cid: '0-1', exitCode: 1 } as any)
            expect(launcher.interface!.emit).toBeCalledWith('job:end', { cid: '0-1', passed: false })
            expect(launcher.interface?.finalise).toBeCalledTimes(1)
            expect(launcher['_resolve']).toBeCalledTimes(0)
        })

        it('should resolve and not emit on watch mode stop', async () => {
            launcher['_getNumberOfRunningInstances'] = vi.fn().mockReturnValue(1)
            launcher['_isWatchMode'] = true
            launcher['_hasTriggeredExitRoutine'] = true
            launcher['_runSpecs'] = vi.fn().mockReturnValue(1)
            launcher['_schedule'] = [{ cid: 1 } as any, { cid: 2 }]
            launcher['_resolve'] = vi.fn()
            await launcher['_endHandler']({ cid: '0-1', exitCode: 1 } as any)
            expect(launcher.interface!.emit).not.toBeCalled()
            expect(launcher['_resolve']).toBeCalledWith(0)
        })

        it('should reschedule when runner failed and retries remain', async () => {
            launcher['_schedule'] = [{ cid: 0, specs: [] }] as any
            await launcher['_endHandler']({ cid: '0-5', exitCode: 1, retries: 1, specs: ['a.js'] })
            expect(launcher['_schedule']).toMatchObject([{ cid: 0, specs: [{ rid: '0-5', files: ['a.js'], retries: 0 }] }])
        })

        it('should requeue retried specfiles at beginning of queue', async () => {
            launcher.configParser.getConfig = vi.fn().mockReturnValue({ specFileRetriesDeferred: false, onWorkerEnd: vi.fn() })
            launcher['_schedule'] = [{ cid: 0, specs: [{ files: ['b.js'] }] }] as any
            await launcher['_endHandler']({ cid: '0-5', exitCode: 1, retries: 1, specs: ['a.js'] })
            expect(launcher['_schedule']).toMatchObject([{ cid: 0, specs: [{ rid: '0-5', files: ['a.js'], retries: 0 }, { files: ['b.js'] }] }])
        })

        it('should requeue retried specfiles at end of queue', async () => {
            launcher['_schedule'] = [{ cid: 0, specs: [{ files: ['b.js'] }] }] as any
            await launcher['_endHandler']({ cid: '0-5', exitCode: 1, retries: 1, specs: ['a.js'] })
            expect(launcher['_schedule']).toMatchObject([{
                cid: 0,
                specs: [{
                    files: ['a.js']
                }, {
                    files: ['b.js'],
                }]
            }])
        })
    })

    describe('exitHandler', () => {
        it('should do nothing if no callback is given', () => {
            launcher['_hasTriggeredExitRoutine'] = false
            launcher.runner = {
                shutdown: vi.fn()
                    .mockReturnValue(Promise.resolve())
            } as any

            launcher['_exitHandler']()

            expect(launcher['_hasTriggeredExitRoutine']).toBe(false)
            expect(launcher.interface!.sigintTrigger).toBeCalledTimes(0)
            expect(launcher.runner?.shutdown).toBeCalledTimes(0)
        })

        it('should do nothing if shutdown was called before', () => {
            launcher['_hasTriggeredExitRoutine'] = true
            launcher.runner = { shutdown: vi.fn().mockReturnValue(Promise.resolve()) } as any

            expect(launcher['_exitHandler'](() => 'foo')).toBe('foo')

            expect(launcher['_hasTriggeredExitRoutine']).toBe(true)
            expect(launcher.interface!.sigintTrigger).toBeCalledTimes(0)
            expect(launcher.runner?.shutdown).toBeCalledTimes(0)
        })

        it('should shutdown', () => {
            launcher['_hasTriggeredExitRoutine'] = false
            launcher.runner = { shutdown: vi.fn().mockReturnValue(Promise.resolve()) } as any

            launcher['_exitHandler'](vi.fn())

            expect(launcher['_hasTriggeredExitRoutine']).toBe(true)
            expect(launcher.interface!.sigintTrigger).toBeCalledTimes(1)
            expect(launcher.runner?.shutdown).toBeCalledTimes(1)
        })
    })

    describe('getRunnerId', () => {
        it('should return increasing cid numbers', () => {
            expect(launcher['_getRunnerId'](0)).toBe('0-0')
            expect(launcher['_getRunnerId'](0)).toBe('0-1')
            expect(launcher['_getRunnerId'](0)).toBe('0-2')
            expect(launcher['_getRunnerId'](2)).toBe('2-0')
            expect(launcher['_getRunnerId'](0)).toBe('0-3')
            expect(launcher['_getRunnerId'](2)).toBe('2-1')
        })
    })

    describe('getNumberOfSpecsLeft', () => {
        it('should return number of spec', () => {
            launcher['_schedule'] = [{ specs: [1, 2, [3, 4, 5]] }, { specs: [1, 2] }] as any
            expect(launcher['_getNumberOfSpecsLeft']()).toBe(5)
        })
    })

    describe('getNumberOfRunningInstances', () => {
        it('should return number of spec', () => {
            launcher['_schedule'] = [{ runningInstances: 3 }, { runningInstances: 2 }] as any
            expect(launcher['_getNumberOfRunningInstances']()).toBe(5)
        })
    })

    describe('formatSpecs', () => {
        it('should return correctly formatted specs', () => {
            const capabilities = {
                'wdio:specs': ['/a.js', ['/b.js', '/c.js', '/d.js'], '/e.js'],
                'wdio:exclude': ['/skip.js']
            }
            const specFileRetries = 17
            const expected = [
                { 'files': ['/a.js'], 'retries': 17 },
                { 'files': ['/b.js', '/c.js', '/d.js'], 'retries': 17 },
                { 'files': ['/e.js'], 'retries': 17 },
            ]
            const getSpecs = vi.fn().mockReturnValue(
                ['/a.js', ['/b.js', '/c.js', '/d.js'], '/e.js']
            )
            launcher.configParser = { getSpecs } as any
            expect(launcher['_formatSpecs'](capabilities as any, specFileRetries)).toStrictEqual(expected)
            expect(getSpecs).toHaveBeenCalledWith(capabilities['wdio:specs'], capabilities['wdio:exclude'])
        })

        it('should ignore unprefixed specs and exclude on a capability', () => {
            const capabilities = {
                browserName: 'chrome',
                specs: ['/legacy.js'],
                exclude: ['/legacy-skip.js']
            }
            const getSpecs = vi.fn().mockReturnValue(['/from-config.js'])
            launcher.configParser = { getSpecs } as any
            expect(launcher['_formatSpecs'](capabilities as any, 0)).toStrictEqual([
                { files: ['/from-config.js'], retries: 0 }
            ])
            expect(getSpecs).toHaveBeenCalledWith(undefined, undefined)
        })
    })

    describe('_runSpecs', () => {
        beforeEach(() => {
            launcher['_startInstance'] = vi.fn()
        })

        it('should not start running anything if exit routine is triggered', () => {
            launcher.configParser = {
                getConfig: vi.fn().mockReturnValue({
                    maxInstances: 100
                })
            } as any
            launcher['_hasTriggeredExitRoutine'] = true
            expect(launcher['_runSpecs']()).toBe(true)
            expect(launcher['_startInstance']).toBeCalledTimes(0)
        })

        it('should run all specs', () => {
            launcher.configParser = {
                getConfig: vi.fn().mockReturnValue({
                    maxInstances: 100
                })
            } as any
            launcher['_schedule'] = [{
                cid: 0,
                caps: { browserName: 'chrome' },
                specs: ['/a.js', 'b.js', 'c.js'],
                availableInstances: 50,
                runningInstances: 0,
                seleniumServer: {}
            }, {
                cid: 1,
                caps: { browserName: 'chrome2' },
                specs: ['/a.js', 'b.js', 'c.js', 'd.js'],
                availableInstances: 60,
                runningInstances: 0,
                seleniumServer: {}
            }, {
                cid: 1,
                caps: { browserName: 'chrome2' },
                specs: ['/a.js', 'b.js'],
                availableInstances: 70,
                runningInstances: 0,
                seleniumServer: {}
            }] as any
            expect(launcher['_runSpecs']()).toBe(false)
            expect(launcher['_getNumberOfRunningInstances']()).toBe(9)
            expect(launcher['_getNumberOfSpecsLeft']()).toBe(0)
            expect(launcher['_schedule'][0].runningInstances).toBe(3)
            expect(launcher['_schedule'][0].availableInstances).toBe(47)
            expect(launcher['_schedule'][1].runningInstances).toBe(4)
            expect(launcher['_schedule'][1].availableInstances).toBe(56)
            expect(launcher['_schedule'][2].runningInstances).toBe(2)
            expect(launcher['_schedule'][2].availableInstances).toBe(68)
        })

        it('should run arrayed specs in a single instance', () => {
            launcher.configParser = {
                getConfig: vi.fn().mockReturnValue({
                    maxInstances: 100
                })
            } as any
            launcher['_schedule'] = [{
                cid: 0,
                caps: { browserName: 'chrome' },
                specs: ['/a.js', ['b.js', 'c.js']],
                availableInstances: 50,
                runningInstances: 0,
                seleniumServer: {}
            }, {
                cid: 1,
                caps: { browserName: 'chrome2' },
                specs: [['/a.js', 'b.js', 'c.js', 'd.js']],
                availableInstances: 60,
                runningInstances: 0,
                seleniumServer: {}
            }, {
                cid: 1,
                caps: { browserName: 'chrome2' },
                specs: [['/a.js'], 'b.js'],
                availableInstances: 70,
                runningInstances: 0,
                seleniumServer: {}
            }] as any
            expect(launcher['_runSpecs']()).toBe(false)
            expect(launcher['_getNumberOfRunningInstances']()).toBe(5)
            expect(launcher['_getNumberOfSpecsLeft']()).toBe(0)
            expect(launcher['_schedule'][0].runningInstances).toBe(2)
            expect(launcher['_schedule'][0].availableInstances).toBe(48)
            expect(launcher['_schedule'][1].runningInstances).toBe(1)
            expect(launcher['_schedule'][1].availableInstances).toBe(59)
            expect(launcher['_schedule'][2].runningInstances).toBe(2)
            expect(launcher['_schedule'][2].availableInstances).toBe(68)
        })

        it('should not run anything if runner failed', () => {
            launcher['_runnerFailed'] = 2
            launcher.configParser = {
                getConfig: vi.fn().mockReturnValue({
                    maxInstances: 100,
                    bail: 1
                })
            } as any
            launcher['_schedule'] = [{
                cid: 0,
                caps: { browserName: 'chrome' },
                specs: ['/a.js', 'b.js', 'c.js'],
                availableInstances: 50,
                runningInstances: 0,
                seleniumServer: {}
            }, {
                cid: 1,
                caps: { browserName: 'chrome2' },
                specs: ['/a.js', 'b.js', 'c.js', 'd.js'],
                availableInstances: 60,
                runningInstances: 0,
                seleniumServer: {}
            }, {
                cid: 1,
                caps: { browserName: 'chrome2' },
                specs: ['/a.js', 'b.js'],
                availableInstances: 70,
                runningInstances: 0,
                seleniumServer: {}
            }] as any
            expect(launcher['_runSpecs']()).toBe(true)
            expect(launcher['_getNumberOfRunningInstances']()).toBe(0)
            expect(launcher['_getNumberOfSpecsLeft']()).toBe(0)
        })

        it('should run as much as maxInstances allows', () => {
            launcher.configParser = {
                getConfig: vi.fn().mockReturnValue({
                    maxInstances: 5
                })
            } as any
            launcher['_schedule'] = [{
                cid: 0,
                caps: { browserName: 'chrome' },
                specs: ['/a.js', 'b.js', 'c.js'],
                availableInstances: 50,
                runningInstances: 0,
                seleniumServer: {}
            }, {
                cid: 1,
                caps: { browserName: 'chrome2' },
                specs: ['/a.js', 'b.js', 'c.js', 'd.js'],
                availableInstances: 60,
                runningInstances: 0,
                seleniumServer: {}
            }, {
                cid: 2,
                caps: { browserName: 'chrome2' },
                specs: ['/a.js', 'b.js'],
                availableInstances: 70,
                runningInstances: 0,
                seleniumServer: {}
            }] as any
            expect(launcher['_runSpecs']()).toBe(false)
            expect(launcher['_getNumberOfRunningInstances']()).toBe(5)
            expect(launcher['_getNumberOfSpecsLeft']()).toBe(4)
        })

        it('should not allow to schedule more runner if no instances are available', () => {
            launcher.configParser = {
                getConfig: vi.fn().mockReturnValue({
                    maxInstances: 100
                })
            } as any
            launcher['_schedule'] = [{
                cid: 0,
                caps: { browserName: 'chrome' },
                specs: ['/a.js', 'b.js', 'c.js'],
                availableInstances: 1,
                runningInstances: 10,
                seleniumServer: {}
            }, {
                cid: 1,
                caps: { browserName: 'chrome2' },
                specs: ['/a.js', 'b.js', 'c.js', 'd.js'],
                availableInstances: 2,
                runningInstances: 4,
                seleniumServer: {}
            }, {
                cid: 1,
                caps: { browserName: 'chrome2' },
                specs: ['/a.js', 'b.js'],
                availableInstances: 0,
                runningInstances: 2,
                seleniumServer: {}
            }] as any
            expect(launcher['_runSpecs']()).toBe(false)
            expect(launcher['_getNumberOfRunningInstances']()).toBe(19)
            expect(launcher['_getNumberOfSpecsLeft']()).toBe(6)
            expect(launcher['_schedule'][0].runningInstances).toBe(11)
            expect(launcher['_schedule'][0].availableInstances).toBe(0)
            expect(launcher['_schedule'][1].runningInstances).toBe(6)
            expect(launcher['_schedule'][1].availableInstances).toBe(0)
            expect(launcher['_schedule'][2].runningInstances).toBe(2)
            expect(launcher['_schedule'][2].availableInstances).toBe(0)
        })

        it('should not run if all specs were executed', () => {
            launcher.configParser = {
                getConfig: vi.fn().mockReturnValue({
                    maxInstances: 100
                })
            } as any
            launcher['_schedule'] = [{
                cid: 0,
                caps: { browserName: 'chrome' },
                specs: [],
                availableInstances: 10,
                runningInstances: 0,
                seleniumServer: {}
            }] as any
            expect(launcher['_runSpecs']()).toBe(true)
            expect(launcher['_getNumberOfRunningInstances']()).toBe(0)
            expect(launcher['_getNumberOfSpecsLeft']()).toBe(0)
        })
    })

    describe('startInstance', () => {
        beforeEach(() => {
            // launcher.runner?.run = vi.fn().mockReturnValue({ on: () => {} })
            launcher['_launcher'] = []
            launcher.runner = {
                run: vi.fn().mockReturnValue({
                    on: vi.fn()
                })
            } as any
        })

        it('should start an instance', async () => {
            const onWorkerStartMock = vi.fn()
            const caps = {
                browserName: 'chrome'
            }
            launcher.configParser.getConfig = () => ({ onWorkerStart: onWorkerStartMock }) as any
            launcher['_args'].hostname = '127.0.0.2'

            expect(launcher['_runnerStarted']).toBe(0)
            await launcher['_startInstance'](
                ['/foo.test.js'],
                caps,
                0,
                '0-5',
                0
            )

            expect(sleep).not.toHaveBeenCalled()
            expect(launcher['_runnerStarted']).toBe(1)
            // eslint-disable-next-line @typescript-eslint/no-non-null-asserted-optional-chain
            expect(vi.mocked(launcher.runner?.run!).mock.calls[0][0]).toHaveProperty('cid', '0-5')
            expect(launcher['_getRunnerId'](0)).toBe('0-0')

            expect(onWorkerStartMock).toHaveBeenCalledWith(
                '0-5',
                caps,
                ['/foo.test.js'],
                { hostname: '127.0.0.2' },
                []
            )
        })

        it('should start an instance with different capability worker by worker', async () => {
            const hostname = '127.0.0.2'
            const caps = {
                browserName: 'chrome'
            }
            const expectedCaps = Object.assign({}, caps, {
                'goog:chromeOptions': {
                    args: `--inspect=${hostname}:50000`,
                }
            })
            const onWorkerStartMock = vi.fn().mockImplementation((_runnerId, caps) => {
                caps['goog:chromeOptions'] = {
                    args: `--inspect=${hostname}:50000`
                }
            })
            launcher.configParser.getConfig = () => ({ onWorkerStart: onWorkerStartMock }) as any
            launcher['_args'].hostname = hostname

            expect(launcher['_runnerStarted']).toBe(0)
            await launcher['_startInstance'](
                ['/foo.test.js'],
                caps,
                0,
                '0-5',
                0
            )

            expect(onWorkerStartMock).toHaveBeenCalledWith(
                '0-5',
                expectedCaps,
                ['/foo.test.js'],
                { hostname: '127.0.0.2' },
                []
            )

            expect(caps).toStrictEqual({
                browserName: 'chrome'
            })
        })

        it('should wait before starting an instance on retry', async () => {
            const onWorkerStartMock = vi.fn()
            const caps = {
                browserName: 'chrome'
            }
            launcher.configParser = {
                getConfig: vi.fn().mockReturnValue({
                    onWorkerStart: onWorkerStartMock,
                    specFileRetries: 2,
                    specFileRetriesDelay: 0.01
                })
            } as any
            launcher['_args'].hostname = '127.0.0.3'

            await launcher['_startInstance'](
                ['/foo.test.js'],
                caps,
                0,
                '0-6',
                3
            )

            expect(sleep).toHaveBeenCalledTimes(1)
            expect(sleep).toHaveBeenCalledWith(10)

            expect(onWorkerStartMock).toHaveBeenCalledWith(
                '0-6',
                caps,
                ['/foo.test.js'],
                { hostname: '127.0.0.3' },
                []
            )
        })

        it('should wait before the last retry (retries=0)', async () => {
            launcher.configParser = {
                getConfig: vi.fn().mockReturnValue({
                    onWorkerStart: vi.fn(),
                    specFileRetries: 2,
                    specFileRetriesDelay: 0.01
                })
            } as any

            await launcher['_startInstance'](['/foo.test.js'], { browserName: 'chrome' }, 0, '0-8', 0)

            expect(sleep).toHaveBeenCalledWith(10)
        })

        it('should not wait in watch mode', async () => {
            launcher['_isWatchMode'] = true
            launcher.configParser = {
                getConfig: vi.fn().mockReturnValue({
                    onWorkerStart: vi.fn(),
                    specFileRetries: 2,
                    specFileRetriesDelay: 0.01
                })
            } as any

            await launcher['_startInstance'](['/foo.test.js'], { browserName: 'chrome' }, 0, '0-9', 0)

            expect(sleep).not.toHaveBeenCalled()
        })

        it('should not wait before starting an instance on the first run', async () => {
            const onWorkerStartMock = vi.fn()
            const caps = {
                browserName: 'chrome'
            }
            launcher.configParser = {
                getConfig: vi.fn().mockReturnValue({
                    onWorkerStart: onWorkerStartMock,
                    specFileRetries: 4,
                    specFileRetriesDelay: 0.01
                })
            } as any
            launcher['_args'].hostname = '127.0.0.4'

            await launcher['_startInstance'](
                ['/foo.test.js'],
                caps,
                0,
                '0-7',
                -1
            )

            expect(sleep).not.toHaveBeenCalled()

            expect(onWorkerStartMock).toHaveBeenCalledWith(
                '0-7',
                caps,
                ['/foo.test.js'],
                { hostname: '127.0.0.4' },
                []
            )
        })
    })

    describe('run', () => {
        let config: WebdriverIO.Config = { capabilities: [{}] }

        beforeEach(() => {
            global.console.error = vi.fn()

            config = {
                // ConfigParser.addFileConfig() will return onPrepare and onComplete as arrays of functions
                onPrepare: [vi.fn()],
                onComplete: [vi.fn()],
                capabilities: [{}],
                runner: 'local',
                runnerEnv: {},
                outputDir: 'tempDir',
                shard
            }
            launcher.configParser = {
                getCapabilities: vi.fn().mockReturnValue({}),
                getConfig: vi.fn().mockReturnValue(config),
                initialize: vi.fn()
            } as any
            launcher.runner = { initialize: vi.fn(), shutdown: vi.fn() } as any
            launcher['_runMode'] = vi.fn().mockImplementation(() => 0)
        })

        it('exit code 0', async () => {
            expect(await launcher.run()).toEqual(0)
            expect(launcher['configParser'].initialize).toBeCalledTimes(1)
            expect(launcher.runner!.shutdown).toBeCalled()
            expect(enableFileLogging).toHaveBeenCalledWith('tempDir')

            expect(launcher.configParser.getCapabilities).toBeCalledTimes(4)
            expect(launcher.configParser.getConfig).toBeCalledTimes(2)
            expect(launcher.runner!.initialize).toBeCalledTimes(1)
            // @ts-ignore
            expect(config.onPrepare![0]).toBeCalledTimes(1)
            expect(launcher['_runMode']).toBeCalledTimes(1)
            // @ts-ignore
            expect(config.onPrepare![0]).toBeCalledTimes(1)
            expect(launcher.interface!.finalise).toBeCalledTimes(1)
        })

        it.each([
            [[{ browserName: 'chrome' }], { browserA: { capabilities: { browserName: 'chrome' } } }, true, false],
            [{ browserA: { capabilities: { browserName: 'chrome' } } }, [{ browserName: 'chrome' }], false, false],
            [[{ browserName: 'chrome' }], [{ browserA: { capabilities: { browserName: 'chrome' } } }], true, true]
        ])('should use updated capabilities after initialization for %j -> %j', async (initial, updated, isMultiRemote, isParallelMultiRemote) => {
            vi.mocked(launcher.configParser.getCapabilities).mockReturnValue(initial as any)
            launcher.configParser.getSpecs = vi.fn().mockReturnValue(['./example.test.js'])
            await launcher.initialize()

            vi.mocked(launcher.configParser.getCapabilities).mockReturnValue(updated as any)
            await launcher.run()

            expect(launcher.isMultiRemote).toBe(isMultiRemote)
            expect(launcher.isParallelMultiRemote).toBe(isParallelMultiRemote)
        })

        it('should not shutdown runner if was called before', async () => {
            launcher['_hasTriggeredExitRoutine'] = true
            expect(await launcher.run()).toEqual(0)
            expect(launcher.runner!.shutdown).not.toBeCalled()
        })

        const mockRunner = (runner: { shutdown: () => Promise<unknown>, dispose: () => unknown }) =>
            vi.mocked(initializePlugin).mockResolvedValueOnce({
                default: class {
                    initialize = vi.fn()
                    shutdown = runner.shutdown
                    dispose = runner.dispose
                },
            } as never)

        it('disposes the runner even when shutdown fails', async () => {
            const dispose = vi.fn()
            mockRunner({ shutdown: vi.fn().mockRejectedValue(new Error('shutdown failed')), dispose })

            await expect(launcher.run()).rejects.toThrow('shutdown failed')
            expect(dispose).toBeCalledTimes(1)
        })

        it('warns instead of failing the run when the runner dispose rejects', async () => {
            mockRunner({ shutdown: vi.fn().mockResolvedValue(true), dispose: vi.fn().mockRejectedValue(new Error('dispose failed')) })

            expect(await launcher.run()).toEqual(0)
            expect(vi.mocked(logger('@wdio/cli:launcher').warn)).toHaveBeenCalledWith('Failed to dispose the runner:', expect.any(Error))
        })

        it('disposes the runner after the onComplete hooks, including launcher services', async () => {
            const dispose = vi.fn()
            mockRunner({ shutdown: vi.fn().mockResolvedValue(true), dispose })
            const serviceOnComplete = vi.fn()
            vi.mocked(initializeLauncherService).mockReturnValueOnce({
                launcherServices: [{ onComplete: serviceOnComplete }],
                ignoredWorkerServices: [],
            } as never)

            expect(await launcher.run()).toEqual(0)

            const onComplete = (config.onComplete as unknown as ReturnType<typeof vi.fn>[])[0]
            expect(dispose).toBeCalledTimes(1)
            expect(dispose.mock.invocationCallOrder[0]).toBeGreaterThan(onComplete.mock.invocationCallOrder[0])
            expect(dispose.mock.invocationCallOrder[0]).toBeGreaterThan(serviceOnComplete.mock.invocationCallOrder[0])
        })

        describe('SIGINT / exitHandler onComplete cleanup', () => {
            const isProcessAlive = (pid: number) => {
                try {
                    process.kill(pid, 0)
                    return true
                } catch {
                    return false
                }
            }

            it('runs and awaits async onComplete hooks before invoking the exit callback without duplicating them', async () => {
                const order: string[] = []
                let resolveRunMode!: (code: number) => void
                let resolveServiceOnComplete!: () => void

                launcher['_runMode'] = vi.fn(() => new Promise<number>((resolve) => {
                    resolveRunMode = resolve
                }))
                const shutdown = vi.fn(async () => {
                    order.push('shutdown')
                    // Simulate worker exiting as part of shutdown, which unblocks _runMode()
                    resolveRunMode(0)
                    return true
                })
                const dispose = vi.fn(async () => {
                    order.push('dispose')
                })
                mockRunner({ shutdown, dispose })

                const userOnComplete = vi.fn(async () => {
                    order.push('userOnCompleteStart')
                    await new Promise((resolve) => setTimeout(resolve, 20))
                    order.push('userOnCompleteEnd')
                })
                config.onComplete = [userOnComplete]

                const serviceOnComplete = vi.fn(() => new Promise<void>((resolve) => {
                    order.push('serviceOnCompleteStart')
                    resolveServiceOnComplete = () => {
                        order.push('serviceOnCompleteEnd')
                        resolve()
                    }
                }))
                vi.mocked(initializeLauncherService).mockReturnValueOnce({
                    launcherServices: [{ onComplete: serviceOnComplete }],
                    ignoredWorkerServices: [],
                } as never)

                const running = launcher.run()
                await vi.waitFor(() => expect(launcher['_runMode']).toBeCalled())

                const callback = vi.fn(() => order.push('callback'))
                const exiting = launcher['_exitHandler'](callback as any) as Promise<void>

                await vi.waitFor(() => expect(serviceOnComplete).toBeCalledTimes(1))
                expect(callback).not.toBeCalled()

                resolveServiceOnComplete()
                await exiting
                await running

                expect(order).toEqual([
                    'shutdown',
                    'userOnCompleteStart',
                    'userOnCompleteEnd',
                    'serviceOnCompleteStart',
                    'serviceOnCompleteEnd',
                    'dispose',
                    'callback'
                ])
                expect(userOnComplete).toBeCalledTimes(1)
                expect(userOnComplete).toHaveBeenCalledWith(1, expect.anything(), expect.anything(), expect.anything())
                expect(serviceOnComplete).toBeCalledTimes(1)
                expect(serviceOnComplete).toHaveBeenCalledWith(1, expect.anything(), expect.anything())
                expect(dispose).toBeCalledTimes(1)
                expect(callback).toBeCalledTimes(1)
            })

            it('waits for runner.shutdown() to finish before running onComplete or dispose when _runMode resolves early', async () => {
                const order: string[] = []
                let resolveRunMode!: (code: number) => void

                launcher['_runMode'] = vi.fn(() => new Promise<number>((resolve) => {
                    resolveRunMode = resolve
                }))
                const shutdown = vi.fn(async () => {
                    order.push('shutdownStart')
                    // Unblock _runMode while runner.shutdown() still has async teardown work
                    resolveRunMode(0)
                    await new Promise((resolve) => setTimeout(resolve, 25))
                    order.push('shutdownEnd')
                    return true
                })
                const dispose = vi.fn(async () => {
                    order.push('dispose')
                })
                mockRunner({ shutdown, dispose })

                const userOnComplete = vi.fn(async () => {
                    order.push('userOnComplete')
                })
                config.onComplete = [userOnComplete]

                const serviceOnComplete = vi.fn(async () => {
                    order.push('serviceOnComplete')
                })
                vi.mocked(initializeLauncherService).mockReturnValueOnce({
                    launcherServices: [{ onComplete: serviceOnComplete }],
                    ignoredWorkerServices: [],
                } as never)

                const running = launcher.run()
                await vi.waitFor(() => expect(launcher['_runMode']).toBeCalled())

                const callback = vi.fn(() => order.push('callback'))
                await launcher['_exitHandler'](callback as any)
                await running

                expect(order).toEqual([
                    'shutdownStart',
                    'shutdownEnd',
                    'userOnComplete',
                    'serviceOnComplete',
                    'dispose',
                    'callback'
                ])
                expect(shutdown).toBeCalledTimes(1)
                expect(userOnComplete).toBeCalledTimes(1)
                expect(serviceOnComplete).toBeCalledTimes(1)
                expect(dispose).toBeCalledTimes(1)
                expect(callback).toBeCalledTimes(1)
            })

            it('stops a detached daemon process started in onPrepare before exit callback fires (cloud-free repro)', async () => {
                let daemonPid: number | undefined
                let resolveRunMode!: (code: number) => void
                let aliveAtExitCallback: boolean | undefined

                launcher['_runMode'] = vi.fn(() => new Promise<number>((resolve) => {
                    resolveRunMode = resolve
                }))
                mockRunner({
                    shutdown: vi.fn(async () => {
                        resolveRunMode(0)
                        return true
                    }),
                    dispose: vi.fn()
                })

                const fakeTunnelService = {
                    onPrepare: vi.fn(() => {
                        const daemon = spawn(process.execPath, ['-e', 'setInterval(() => {}, 1000)'], {
                            detached: true,
                            stdio: 'ignore'
                        })
                        daemon.unref()
                        daemonPid = daemon.pid
                    }),
                    onComplete: vi.fn(async () => {
                        // Simulate asynchronous tunnel teardown (e.g. BrowserStackLocal.stop())
                        await new Promise((resolve) => setTimeout(resolve, 40))
                        if (daemonPid && isProcessAlive(daemonPid)) {
                            process.kill(daemonPid)
                            await vi.waitFor(() => expect(isProcessAlive(daemonPid!)).toBe(false))
                        }
                    })
                }
                vi.mocked(initializeLauncherService).mockReturnValueOnce({
                    launcherServices: [fakeTunnelService],
                    ignoredWorkerServices: [],
                } as never)

                try {
                    const running = launcher.run()
                    await vi.waitFor(() => expect(launcher['_runMode']).toBeCalled())
                    expect(daemonPid).toBeTypeOf('number')
                    expect(isProcessAlive(daemonPid!)).toBe(true)

                    const callback = vi.fn(() => {
                        aliveAtExitCallback = isProcessAlive(daemonPid!)
                    })
                    await launcher['_exitHandler'](callback as any)
                    await running

                    expect(fakeTunnelService.onComplete).toBeCalledTimes(1)
                    expect(callback).toBeCalledTimes(1)
                    expect(aliveAtExitCallback).toBe(false)
                } finally {
                    if (daemonPid && isProcessAlive(daemonPid)) {
                        try {
                            process.kill(daemonPid, 'SIGKILL')
                        } catch {
                            /* ignore */
                        }
                    }
                }
            })

            it('waits for in-flight onPrepare to finish before running onComplete on SIGINT and does not start workers afterward', async () => {
                let resolveOnPrepare!: () => void
                let tunnelHandle: string | undefined
                let closedHandle: string | undefined
                const dispose = vi.fn()
                mockRunner({ shutdown: vi.fn().mockResolvedValue(true), dispose })

                const serviceOnComplete = vi.fn(async () => {
                    closedHandle = tunnelHandle
                    await new Promise((resolve) => setTimeout(resolve, 20))
                })
                vi.mocked(initializeLauncherService).mockReturnValueOnce({
                    launcherServices: [{
                        onPrepare: () => new Promise<void>((resolve) => {
                            resolveOnPrepare = () => {
                                tunnelHandle = 'tunnel-pid-42'
                                resolve()
                            }
                        }),
                        onComplete: serviceOnComplete
                    }],
                    ignoredWorkerServices: [],
                } as never)

                launcher.interface = undefined
                const running = launcher.run()
                await vi.waitFor(() => expect(resolveOnPrepare).toBeTypeOf('function'))

                const callback = vi.fn()
                const exiting = launcher['_exitHandler'](callback as any) as Promise<void>
                await Promise.resolve()
                await new Promise((resolve) => setTimeout(resolve, 15))
                // onComplete must wait for onPrepare so handles created in onPrepare are initialized
                expect(serviceOnComplete).not.toBeCalled()
                expect(callback).not.toBeCalled()

                resolveOnPrepare()
                await exiting
                const exitCode = await running

                expect(exitCode).toBe(1)
                expect(closedHandle).toBe('tunnel-pid-42')
                expect(serviceOnComplete).toBeCalledTimes(1)
                expect(serviceOnComplete).toHaveBeenCalledWith(1, expect.anything(), expect.anything())
                expect(launcher['_runMode']).not.toBeCalled()
                expect(dispose).toBeCalledTimes(1)
                expect(callback).toBeCalledTimes(1)
            })

            it('still runs onComplete and disposes runner if in-flight onPrepare rejects after SIGINT', async () => {
                let rejectOnPrepare!: (err: Error) => void
                const dispose = vi.fn()
                mockRunner({ shutdown: vi.fn().mockResolvedValue(true), dispose })

                const serviceOnComplete = vi.fn()
                vi.mocked(initializeLauncherService).mockReturnValueOnce({
                    launcherServices: [{
                        onPrepare: () => new Promise<void>((_resolve, reject) => {
                            rejectOnPrepare = reject
                        }),
                        onComplete: serviceOnComplete
                    }],
                    ignoredWorkerServices: [],
                } as never)

                const running = launcher.run()
                const runningHandled = running.catch((err) => err)
                await vi.waitFor(() => expect(rejectOnPrepare).toBeTypeOf('function'))

                const callback = vi.fn()
                const exiting = launcher['_exitHandler'](callback as any) as Promise<void>
                await Promise.resolve()
                expect(serviceOnComplete).not.toBeCalled()

                rejectOnPrepare(new SevereServiceError('tunnel failed to start'))
                await exiting
                const err = await runningHandled

                expect(err).toBeInstanceOf(Error)
                expect(serviceOnComplete).toBeCalledTimes(1)
                expect(launcher['_runMode']).not.toBeCalled()
                expect(dispose).toBeCalledTimes(1)
                expect(callback).toBeCalledTimes(1)
            })

            it('waits for an already running finally cleanup if SIGINT arrives during normal onComplete', async () => {
                let resolveServiceOnComplete!: () => void
                const dispose = vi.fn()
                mockRunner({ shutdown: vi.fn().mockResolvedValue(true), dispose })

                const serviceOnComplete = vi.fn(() => new Promise<void>((resolve) => {
                    resolveServiceOnComplete = resolve
                }))
                vi.mocked(initializeLauncherService).mockReturnValueOnce({
                    launcherServices: [{ onComplete: serviceOnComplete }],
                    ignoredWorkerServices: [],
                } as never)

                const running = launcher.run()
                await vi.waitFor(() => expect(serviceOnComplete).toBeCalledTimes(1))

                const callback = vi.fn()
                const exiting = launcher['_exitHandler'](callback as any) as Promise<void>
                await Promise.resolve()
                expect(callback).not.toBeCalled()

                resolveServiceOnComplete()
                await exiting
                await running

                expect(callback).toBeCalledTimes(1)
                expect(serviceOnComplete).toBeCalledTimes(1)
                expect(dispose).toBeCalledTimes(1)
            })

            it('passes exitCode 0 to onComplete when watch mode is halted via SIGINT', async () => {
                let resolveRunMode!: (code: number) => void
                launcher['_isWatchMode'] = true
                launcher['_runMode'] = vi.fn(() => new Promise<number>((resolve) => {
                    resolveRunMode = resolve
                }))
                mockRunner({
                    shutdown: vi.fn(async () => {
                        resolveRunMode(0)
                        return true
                    }),
                    dispose: vi.fn()
                })

                const serviceOnComplete = vi.fn()
                vi.mocked(initializeLauncherService).mockReturnValueOnce({
                    launcherServices: [{ onComplete: serviceOnComplete }],
                    ignoredWorkerServices: [],
                } as never)

                const running = launcher.run()
                await vi.waitFor(() => expect(launcher['_runMode']).toBeCalled())

                const callback = vi.fn()
                await launcher['_exitHandler'](callback as any)
                await running

                expect(config.onComplete![0]).toHaveBeenCalledWith(0, expect.anything(), expect.anything(), expect.anything())
                expect(serviceOnComplete).toHaveBeenCalledWith(0, expect.anything(), expect.anything())
                expect(callback).toBeCalledTimes(1)
            })

            it('still runs onComplete, disposes runner, and calls callback when shutdown or onComplete rejects', async () => {
                let resolveRunMode!: (code: number) => void
                launcher['_runMode'] = vi.fn(() => new Promise<number>((resolve) => {
                    resolveRunMode = resolve
                }))
                const dispose = vi.fn()
                mockRunner({
                    shutdown: vi.fn(async () => {
                        resolveRunMode(1)
                        throw new Error('shutdown boom')
                    }),
                    dispose
                })

                const serviceOnComplete = vi.fn(() => {
                    throw new SevereServiceError('severe teardown failure')
                })
                vi.mocked(initializeLauncherService).mockReturnValueOnce({
                    launcherServices: [{ onComplete: serviceOnComplete }],
                    ignoredWorkerServices: [],
                } as never)

                const running = launcher.run().catch(() => undefined)
                await vi.waitFor(() => expect(launcher['_runMode']).toBeCalled())

                const callback = vi.fn()
                await launcher['_exitHandler'](callback as any)
                await running

                expect(serviceOnComplete).toBeCalledTimes(1)
                expect(dispose).toBeCalledTimes(1)
                expect(callback).toBeCalledTimes(1)
            })

            it('waits for pending async onWorkerEnd hooks to finish before starting onComplete on interruption', async () => {
                const order: string[] = []
                let resolveRunMode!: (code: number) => void
                let resolveLauncherOnWorkerEnd!: () => void
                let resolveServiceOnWorkerEnd!: () => void

                launcher['_runMode'] = vi.fn(() => {
                    launcher['_schedule'] = [{
                        cid: 0,
                        caps: { browserName: 'chrome' },
                        specs: [],
                        availableInstances: 0,
                        runningInstances: 1
                    }]
                    return new Promise<number>((resolve) => {
                        resolveRunMode = resolve
                    })
                })

                const shutdown = vi.fn(async () => {
                    order.push('shutdownStart')
                    // Simulate worker exiting and clearing isBusy before _endHandler finishes awaiting onWorkerEnd
                    void launcher['_endHandler']({ cid: '0-0', exitCode: 1, specs: ['/a.js'], retries: 0 })
                    resolveRunMode(1)
                    order.push('shutdownEnd')
                    return true
                })
                const dispose = vi.fn(async () => {
                    order.push('dispose')
                })
                mockRunner({ shutdown, dispose })

                const launcherOnWorkerEnd = vi.fn(() => new Promise<void>((resolve) => {
                    order.push('launcherOnWorkerEndStart')
                    resolveLauncherOnWorkerEnd = () => {
                        order.push('launcherOnWorkerEndEnd')
                        resolve()
                    }
                }))
                const userOnComplete = vi.fn(async () => {
                    order.push('userOnComplete')
                })
                config.onWorkerEnd = [launcherOnWorkerEnd]
                config.onComplete = [userOnComplete]

                const serviceOnWorkerEnd = vi.fn(() => new Promise<void>((resolve) => {
                    order.push('serviceOnWorkerEndStart')
                    resolveServiceOnWorkerEnd = () => {
                        order.push('serviceOnWorkerEndEnd')
                        resolve()
                    }
                }))
                const serviceOnComplete = vi.fn(async () => {
                    order.push('serviceOnComplete')
                })
                vi.mocked(initializeLauncherService).mockReturnValueOnce({
                    launcherServices: [{
                        onWorkerEnd: serviceOnWorkerEnd,
                        onComplete: serviceOnComplete
                    }],
                    ignoredWorkerServices: [],
                } as never)

                const running = launcher.run()
                await vi.waitFor(() => expect(launcher['_runMode']).toBeCalled())

                const callback = vi.fn(() => order.push('callback'))
                const exiting = launcher['_exitHandler'](callback as any) as Promise<void>

                await vi.waitFor(() => expect(launcherOnWorkerEnd).toBeCalledTimes(1))
                await new Promise((resolve) => setTimeout(resolve, 15))
                expect(userOnComplete).not.toBeCalled()
                expect(serviceOnComplete).not.toBeCalled()
                expect(callback).not.toBeCalled()

                resolveLauncherOnWorkerEnd()
                await vi.waitFor(() => expect(serviceOnWorkerEnd).toBeCalledTimes(1))
                await new Promise((resolve) => setTimeout(resolve, 15))
                expect(userOnComplete).not.toBeCalled()
                expect(serviceOnComplete).not.toBeCalled()
                expect(callback).not.toBeCalled()

                resolveServiceOnWorkerEnd()
                await exiting
                await running

                expect(order).toEqual([
                    'shutdownStart',
                    'launcherOnWorkerEndStart',
                    'shutdownEnd',
                    'launcherOnWorkerEndEnd',
                    'serviceOnWorkerEndStart',
                    'serviceOnWorkerEndEnd',
                    'userOnComplete',
                    'serviceOnComplete',
                    'dispose',
                    'callback'
                ])
                expect(userOnComplete).toBeCalledTimes(1)
                expect(serviceOnComplete).toBeCalledTimes(1)
                expect(dispose).toBeCalledTimes(1)
                expect(callback).toBeCalledTimes(1)
            })
        })

        describe('framework with launch export', () => {
            const launch = vi.fn()
            const defaultPlugin = vi.mocked(initializePlugin).getMockImplementation()!
            const [specA, specB, specC] = ['/repo/a.ts', '/repo/b.ts', '/repo/c.ts'].map((spec) => path.resolve(spec))

            const mockFramework = (framework: () => Promise<unknown>) => vi.mocked(initializePlugin).mockImplementation(
                (name, type) => type === 'framework' ? framework() as never : defaultPlugin(name, type)
            )

            beforeEach(() => {
                launch.mockReset()
                launcher.interface!.logHookError = vi.fn()
                config.framework = 'vitest'
                launcher['_configFilePath'] = '/repo/wdio.conf.ts'
                launcher.configParser.getSpecs = vi.fn().mockReturnValue([pathToFileURL(specA).href, [specB, pathToFileURL(specC).href]])
            })

            afterEach(() => {
                vi.mocked(initializePlugin).mockImplementation(defaultPlugin)
            })

            it('delegates to launch instead of scheduling workers', async () => {
                mockFramework(async () => ({ launch }))
                launch.mockResolvedValue(0)

                expect(await launcher.run()).toEqual(0)
                expect(launch).toHaveBeenCalledWith({
                    config: { ...config, capabilities: {} },
                    specs: [specA, specB, specC],
                    configFile: '/repo/wdio.conf.ts',
                    args: launcher['_args'],
                    signal: expect.any(AbortSignal),
                    onEvent: expect.any(Function)
                })
                expect(launcher['_runMode']).not.toBeCalled()
                expect(config.onComplete![0]).toBeCalledTimes(1)
            })

            it('maps framework events onto the CLI interface', async () => {
                mockFramework(async () => ({ launch }))
                launch.mockImplementation(async ({ onEvent }: Frameworks.FrameworkLaunchParams) => {
                    onEvent!({ type: 'job:start', cid: '0-0', caps: { browserName: 'chrome' }, specs: ['/repo/a.ts'] })
                    onEvent!({ type: 'message', message: { origin: 'reporter', name: 'x', cid: '0-0' } })
                    onEvent!({ type: 'job:end', cid: '0-0', passed: false })
                    return 1
                })

                await launcher.run()

                expect(launcher.interface!.emit).toHaveBeenCalledWith('job:start', { cid: '0-0', caps: { browserName: 'chrome' }, specs: ['/repo/a.ts'], hasTests: true })
                expect(launcher.interface!.onMessage).toHaveBeenCalledWith({ origin: 'reporter', name: 'x', cid: '0-0' })
                expect(launcher.interface!.emit).toHaveBeenCalledWith('job:end', { cid: '0-0', passed: false, retries: 0 })
            })

            describe('globalTimeout', () => {
                beforeEach(() => {
                    vi.useFakeTimers()
                    config.globalTimeout = 1000
                })

                afterEach(() => {
                    vi.useRealTimers()
                    delete config.globalTimeout
                })

                it('cancels the framework run and still runs onComplete', async () => {
                    mockFramework(async () => ({ launch }))
                    launch.mockImplementation(({ signal }: Frameworks.FrameworkLaunchParams) => new Promise<number>((resolve) => {
                        signal!.addEventListener('abort', () => resolve(0))
                    }))

                    const run = launcher.run()
                    await vi.advanceTimersByTimeAsync(999)
                    expect(launch.mock.calls[0][0].signal.aborted).toBe(false)
                    await vi.advanceTimersByTimeAsync(1)

                    expect(await run).toEqual(1)
                    expect(launcher.interface!.globalTimeoutTrigger).toBeCalledWith(1000, 0)
                    expect(launcher.runner!.shutdown).toBeCalledTimes(1)
                    expect(config.onComplete![0]).toBeCalledWith(1, expect.anything(), expect.anything(), expect.anything())
                })

                it('ends the run if the framework does not stop', async () => {
                    mockFramework(async () => ({ launch }))
                    launch.mockReturnValue(new Promise(() => {}))

                    const run = launcher.run()
                    await vi.advanceTimersByTimeAsync(1000)
                    expect(config.onComplete![0]).not.toBeCalled()
                    await vi.advanceTimersByTimeAsync(10000)

                    expect(await run).toEqual(1)
                    expect(config.onComplete![0]).toBeCalledTimes(1)
                })

                it('does not cancel a framework run that ended in time', async () => {
                    mockFramework(async () => ({ launch }))
                    launch.mockResolvedValue(0)

                    expect(await launcher.run()).toEqual(0)
                    await vi.advanceTimersByTimeAsync(2000)

                    expect(launch.mock.calls[0][0].signal.aborted).toBe(false)
                    expect(launcher.interface!.globalTimeoutTrigger).not.toBeCalled()
                })
            })

            it('does not report a globalTimeout while the logs of a finished framework run are written', async () => {
                vi.useFakeTimers()
                config.globalTimeout = 1000
                const waitForBuffer = logger.waitForBuffer
                logger.waitForBuffer = () => new Promise<void>((resolve) => setTimeout(resolve, 2000))
                mockFramework(async () => ({ launch }))
                launch.mockResolvedValue(0)

                try {
                    const run = launcher.run()
                    await vi.advanceTimersByTimeAsync(2000)

                    expect(await run).toEqual(0)
                    expect(launch.mock.calls[0][0].signal.aborted).toBe(false)
                    expect(launcher.interface!.globalTimeoutTrigger).not.toBeCalled()
                } finally {
                    logger.waitForBuffer = waitForBuffer
                    delete config.globalTimeout
                    vi.useRealTimers()
                }
            })

            it('creates the CLI interface without spec file retries and warns once', async () => {
                mockFramework(async () => ({ launch }))
                launch.mockResolvedValue(0)
                config.specFileRetries = 2
                const warn = vi.mocked(logger('@wdio/cli:launcher').warn)
                warn.mockClear()

                await launcher.run()

                expect((launcher.interface as any)._config.specFileRetries).toBe(0)
                expect(config.specFileRetries).toBe(2)
                expect(warn.mock.calls.filter(([message]) => String(message).includes('specFileRetries'))).toHaveLength(1)
            })

            it('keeps spec file retries for frameworks without launch', async () => {
                mockFramework(async () => ({}))
                config.specFileRetries = 2

                await launcher.run()

                expect((launcher.interface as any)._config.specFileRetries).toBe(2)
            })

            it('turns a failure count into exit code 1', async () => {
                mockFramework(async () => ({ launch }))
                launch.mockResolvedValue(3)

                expect(await launcher.run()).toEqual(1)
                expect(launcher['_runMode']).not.toBeCalled()
                expect(config.onComplete![0]).toBeCalledTimes(1)
            })

            it('reports exit code 1 to onComplete and rethrows when launch throws', async () => {
                mockFramework(async () => ({ launch }))
                launch.mockRejectedValue(new Error('vitest crashed'))

                await expect(launcher.run()).rejects.toThrow('vitest crashed')
                expect(vi.mocked(config.onComplete![0])).toBeCalledWith(1, expect.anything(), expect.anything(), expect.anything())
            })

            it('aborts the signal on exit and waits for launch before calling the callback', async () => {
                mockFramework(async () => ({ launch }))
                const order: string[] = []
                let finish!: () => void
                launch.mockImplementation(({ signal }: Frameworks.FrameworkLaunchParams) => new Promise<number>((resolve) => {
                    finish = () => { order.push('settled'); resolve(0) }
                    signal!.addEventListener('abort', () => order.push('aborted'))
                }))
                const running = launcher.run()
                await vi.waitFor(() => expect(launch).toBeCalled())
                const callback = vi.fn(() => order.push('callback'))

                const exiting = launcher['_exitHandler'](callback as any) as Promise<void>
                await Promise.resolve()
                expect(order).toEqual(['aborted'])
                expect(callback).not.toBeCalled()
                finish()
                await exiting
                await running

                expect(order).toEqual(['aborted', 'settled', 'callback'])
            })

            it('awaits async service onComplete hooks before calling callback when aborted', async () => {
                mockFramework(async () => ({ launch }))
                const order: string[] = []
                let finish!: () => void
                launch.mockImplementation(({ signal }: Frameworks.FrameworkLaunchParams) => new Promise<number>((resolve) => {
                    finish = () => { order.push('settled'); resolve(0) }
                    signal!.addEventListener('abort', () => order.push('aborted'))
                }))
                const serviceOnComplete = vi.fn(async () => {
                    await new Promise((resolve) => setTimeout(resolve, 20))
                    order.push('serviceOnComplete')
                })
                vi.mocked(initializeLauncherService).mockReturnValueOnce({
                    launcherServices: [{ onComplete: serviceOnComplete }],
                    ignoredWorkerServices: [],
                } as never)

                const running = launcher.run()
                await vi.waitFor(() => expect(launch).toBeCalled())
                const callback = vi.fn(() => order.push('callback'))

                const exiting = launcher['_exitHandler'](callback as any) as Promise<void>
                finish()
                await exiting
                await running

                expect(order).toEqual(['aborted', 'settled', 'serviceOnComplete', 'callback'])
                expect(serviceOnComplete).toBeCalledTimes(1)
            })

            it('drops args that cannot be structured-cloned', async () => {
                mockFramework(async () => ({ launch }))
                launch.mockResolvedValue(0)
                launcher['_args'] = { baseUrl: 'http://x', reporters: [class {}], onComplete: () => {} } as never

                await launcher.run()
                expect(launch.mock.calls[0][0].args).toEqual({ baseUrl: 'http://x', ignoredWorkerServices: [] })
            })

            it('passes a signal that is already aborted when exit was triggered before launch', async () => {
                mockFramework(async () => ({ launch }))
                launch.mockResolvedValue(0)
                vi.mocked(setupDriver).mockImplementationOnce(() => { launcher['_exitHandler'](vi.fn() as any) })

                await launcher.run()
                expect(launch.mock.calls[0][0].signal.aborted).toBe(true)
            })

            it('still calls the callback when launch rejects after abort', async () => {
                mockFramework(async () => ({ launch }))
                launch.mockImplementation(({ signal }: Frameworks.FrameworkLaunchParams) => new Promise<number>((_, reject) => {
                    signal!.addEventListener('abort', () => reject(new Error('cancelled')))
                }))
                const running = launcher.run().catch(() => undefined)
                await vi.waitFor(() => expect(launch).toBeCalled())
                const callback = vi.fn()

                await launcher['_exitHandler'](callback as any)
                await running

                expect(callback).toBeCalledTimes(1)
            })

            it('rejects watch mode before starting the launcher services', async () => {
                mockFramework(async () => ({ launch }))
                launcher['_isWatchMode'] = true

                await expect(launcher.run()).rejects.toThrow('--watch is not supported by the vitest framework yet')
                expect(launch).not.toBeCalled()
                expect(config.onPrepare![0]).not.toBeCalled()
            })

            it('rejects --repeat before starting the launcher services', async () => {
                mockFramework(async () => ({ launch }))
                ;(config as { repeat?: number }).repeat = 3

                await expect(launcher.run()).rejects.toThrow('--repeat is not supported by the vitest framework yet')
                expect(launch).not.toBeCalled()
                expect(config.onPrepare![0]).not.toBeCalled()
            })

            it.each([
                ['flat', 'wdio:specs', { 'wdio:specs': ['a.ts'] }],
                ['flat', 'wdio:exclude', { 'wdio:exclude': ['a.ts'] }],
                ['alwaysMatch', 'wdio:specs', { alwaysMatch: { 'wdio:specs': ['a.ts'] } }],
                ['firstMatch', 'wdio:specs', { alwaysMatch: {}, firstMatch: [{}, { 'wdio:specs': ['a.ts'] }] }],
                ['firstMatch', 'wdio:exclude', { alwaysMatch: {}, firstMatch: [{ 'wdio:exclude': ['a.ts'] }] }]
            ])('rejects %s capabilities with %s', async (_shape, key, cap) => {
                mockFramework(async () => ({ launch }))
                vi.mocked(launcher.configParser.getCapabilities).mockReturnValue([cap] as any)

                await expect(launcher.run()).rejects.toThrow(new RegExp(`"${key}".*vitest framework`))
                expect(launch).not.toBeCalled()
                expect(config.onPrepare![0]).not.toBeCalled()
            })

            it('keeps scheduling workers when the framework has no launch export', async () => {
                mockFramework(async () => ({ default: {} }))

                expect(await launcher.run()).toEqual(0)
                expect(launcher['_runMode']).toBeCalledTimes(1)
            })

            it('throws when the framework cannot be imported in the launcher', async () => {
                mockFramework(async () => { throw new Error('not found') })

                await expect(launcher.run()).rejects.toThrow('not found')
                expect(launcher['_runMode']).not.toBeCalled()
            })

            it('runs no hook, service or shutdown when the run is rejected', async () => {
                mockFramework(async () => ({ launch }))
                launcher['_isWatchMode'] = true

                await expect(launcher.run()).rejects.toThrow('--watch is not supported')
                expect(config.onPrepare![0]).not.toBeCalled()
                expect(config.onComplete![0]).not.toBeCalled()
                expect(launcher.runner!.initialize).not.toBeCalled()
                expect(launcher.runner!.shutdown).not.toBeCalled()
            })

            it('does not import frameworks outside the launcher allowlist', async () => {
                config.framework = 'mocha'
                mockFramework(async () => ({ launch }))

                expect(await launcher.run()).toEqual(0)
                expect(vi.mocked(initializePlugin).mock.calls.some(([, type]) => type === 'framework')).toBe(false)
                expect(launch).not.toBeCalled()
                expect(launcher['_runMode']).toBeCalledTimes(1)
            })
        })

        it('onComplete error', async () => {
            // ConfigParser.addFileConfig() will return onComplete as an array of functions
            config.onComplete = [() => { throw new Error() }]

            expect(await launcher.run()).toEqual(1)
            expect(launcher.runner!.shutdown).toBeCalled()
        })

        it('should shutdown runner on error', async () => {
            logger.waitForBuffer = () => Promise.reject(new Error('ups'))

            let error
            try {
                await launcher.run()
            } catch (err: any) {
                error = err
            }
            expect(launcher.runner!.shutdown).toBeCalled()
            expect(error).toBeInstanceOf(Error)
        })

        afterEach(() => {
            vi.mocked(global.console.error).mockRestore()
        })
    })

    afterEach(() => {
        vi.mocked(global.console.log).mockRestore()
        vi.mocked(sleep).mockClear()
    })
})
