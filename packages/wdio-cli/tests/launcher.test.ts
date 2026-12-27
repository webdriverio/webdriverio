import path from 'node:path'
import { vi, describe, it, expect, afterEach, beforeEach } from 'vitest'
import logger from '@wdio/logger'
import { sleep, enableFileLogging, initializePlugin, initializeLauncherService } from '@wdio/utils'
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
        onMessage = vi.fn()
        logHookError = vi.fn()
        finalise = vi.fn()

        constructor (_config: WebdriverIO.Config, totalWorkerCnt: number) {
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

        it('should not fire early for a globalTimeout longer than a timer supports', async () => {
            launcher.runner = { shutdown: vi.fn() } as any
            launcher['_runSpecs'] = vi.fn().mockReturnValue(false)
            launcher['_runMode']({ specs: ['./'], globalTimeout: 2 ** 31, shard } as any, [caps])

            await vi.advanceTimersByTimeAsync(24 * 60 * 60 * 1000)
            expect(launcher.runner!.shutdown).not.toBeCalled()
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

            expect(launcher.configParser.getCapabilities).toBeCalledTimes(3)
            expect(launcher.configParser.getConfig).toBeCalledTimes(2)
            expect(launcher.runner!.initialize).toBeCalledTimes(1)
            // @ts-ignore
            expect(config.onPrepare![0]).toBeCalledTimes(1)
            expect(launcher['_runMode']).toBeCalledTimes(1)
            // @ts-ignore
            expect(config.onPrepare![0]).toBeCalledTimes(1)
            expect(launcher.interface!.finalise).toBeCalledTimes(1)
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
