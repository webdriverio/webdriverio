import path from 'node:path'
import { Writable } from 'node:stream'
import { EventEmitter } from 'node:events'
import type * as ChildProcessModule from 'node:child_process'
import { expect, test, vi, beforeEach } from 'vitest'

import LocalRunner from '../src/index.js'

const sleep = (ms = 100) => new Promise((resolve) => setTimeout(resolve, ms))

beforeEach(async () => {
    vi.clearAllMocks()
})

vi.mock(
    '@wdio/logger',
    () => import(path.join(process.cwd(), '__mocks__', '@wdio/logger'))
)

const childProcessMock = {
    on: vi.fn(),
    send: vi.fn(),
    kill: vi.fn(),
    stdout: { pipe: vi.fn() },
    stderr: { pipe: vi.fn() },
}

vi.mock('node:child_process', async (importOriginal) => {
    const actual = await importOriginal<typeof ChildProcessModule>()
    return {
        ...actual,
        fork: vi.fn().mockImplementation(() => childProcessMock),
    }
})

vi.mock('@wdio/display-server', () => ({
    startDisplayDaemonFromConfig: vi.fn().mockResolvedValue(null), // No daemon by default, so tests that don't need one can ignore initialize().
}))

test('should fork a new process', async () => {
    const runner = new LocalRunner(
        {} as never,
        {
            outputDir: '/foo/bar',
            runnerEnv: { FORCE_COLOR: 1 },
            displayServerEnabled: true
        } as any
    )
    const worker = await runner.run({
        cid: '0-5',
        command: 'run',
        configFile: '/path/to/wdio.conf.js',
        args: {},
        caps: {},
        specs: ['/foo/bar.test.js'],
        execArgv: [],
        retries: 0,
    })
    worker['_handleMessage']({ name: 'ready' } as any)
    await sleep()

    expect(worker.isBusy).toBe(true)
    expect(worker.childProcess?.on).toHaveBeenCalled()

    expect(worker.childProcess?.send).toHaveBeenCalledWith({
        args: {},
        caps: {},
        cid: '0-5',
        command: 'run',
        configFile: '/path/to/wdio.conf.js',
        retries: 0,
        specs: ['/foo/bar.test.js'],
    })
})

/**
 * a stream as `process.stdout` that keeps what is written until `release()`
 */
function mockStdout () {
    const held: (() => void)[] = []
    const stream = new Writable({ write: (_chunk, _encoding, done) => { held.push(done) } })
    const spy = vi.spyOn(process, 'stdout', 'get').mockReturnValue(stream as unknown as typeof process.stdout)
    return {
        stream,
        release: () => held.splice(0).forEach((done) => done()),
        restore: () => {
            spy.mockRestore()
            stream.destroy()
        }
    }
}

test('shuts down without waiting when no worker is busy', async () => {
    const runner = new LocalRunner({} as never, {} as WebdriverIO.Config)
    vi.useFakeTimers()
    try {
        const shutdown = runner.shutdown()
        // no polling interval and no timeout: nothing has to advance the fake clock
        expect(vi.getTimerCount()).toBe(0)
        expect(await shutdown).toBe(true)
    } finally {
        vi.useRealTimers()
    }
})

test('writes pending output before an idle shutdown returns', async () => {
    const stdout = mockStdout()
    vi.useFakeTimers()
    try {
        stdout.stream.write('report of the last worker')
        const runner = new LocalRunner({} as never, {} as WebdriverIO.Config)
        const onShutdown = vi.fn()
        const shutdown = runner.shutdown().then(onShutdown)

        // the 250 ms that the shutdown took before do not replace the flush
        await vi.advanceTimersByTimeAsync(1000)
        expect(onShutdown).not.toHaveBeenCalled()

        stdout.release()
        // the flush checks again, which writes once more
        await vi.advanceTimersByTimeAsync(0)
        stdout.release()
        await shutdown
        expect(onShutdown).toHaveBeenCalledWith(true)
        expect(vi.getTimerCount()).toBe(0)
    } finally {
        vi.useRealTimers()
        stdout.restore()
    }
})

test('waits for the output of a worker that has exited before an idle shutdown returns', async () => {
    const runner = new LocalRunner({} as never, {} as WebdriverIO.Config)
    let closeOutput!: () => void
    // a worker whose process has exited with output still in its pipes
    runner.workerPool['0-0'] = {
        isBusy: false,
        outputClosed: new Promise<void>((resolve) => { closeOutput = resolve })
    } as any

    const onShutdown = vi.fn()
    const shutdown = runner.shutdown().then(onShutdown)
    await sleep(300)
    expect(onShutdown).not.toHaveBeenCalled()

    closeOutput()
    await shutdown
    expect(onShutdown).toHaveBeenCalledWith(true)
})

test('does not wait longer than the shutdown timeout for output that is never written', async () => {
    const stdout = mockStdout()
    vi.useFakeTimers()
    try {
        stdout.stream.write('report of the last worker')
        const runner = new LocalRunner({} as never, {} as WebdriverIO.Config)
        const onShutdown = vi.fn()
        const shutdown = runner.shutdown().then(onShutdown)

        await vi.advanceTimersByTimeAsync(4999)
        expect(onShutdown).not.toHaveBeenCalled()
        await vi.advanceTimersByTimeAsync(1)
        await shutdown
        expect(onShutdown).toHaveBeenCalledWith(true)
    } finally {
        vi.useRealTimers()
        stdout.restore()
    }
})

test('writes pending output after the last busy worker has shut down', async () => {
    const runner = new LocalRunner({} as never, {} as WebdriverIO.Config)
    const worker = await runner.run({
        cid: '0-3',
        command: 'run',
        configFile: '/path/to/wdio.conf.js',
        args: {},
        caps: {},
        specs: ['/foo/bar.test.js'],
        execArgv: [],
        retries: 0,
    })
    worker['_handleMessage']({ name: 'ready' } as any)
    await sleep()
    expect(worker.isBusy).toBe(true)

    const stdout = mockStdout()
    vi.useFakeTimers()
    try {
        const onShutdown = vi.fn()
        const shutdown = runner.shutdown().then(onShutdown)
        await vi.advanceTimersByTimeAsync(250)
        expect(onShutdown).not.toHaveBeenCalled()

        worker.isBusy = false
        stdout.stream.write('report of the last worker')
        await vi.advanceTimersByTimeAsync(250)
        expect(onShutdown).not.toHaveBeenCalled()

        stdout.release()
        await vi.advanceTimersByTimeAsync(0)
        stdout.release()
        await shutdown
        expect(onShutdown).toHaveBeenCalledWith(true)
    } finally {
        vi.useRealTimers()
        stdout.restore()
    }
})

test('should shut down worker processes', async () => {
    const runner = new LocalRunner(
        {} as never,
        {
            outputDir: '/foo/bar',
            runnerEnv: { FORCE_COLOR: 1 },
            displayServerEnabled: true
        } as any
    )
    const worker1 = await runner.run({
        cid: '0-4',
        command: 'run',
        configFile: '/path/to/wdio.conf.js',
        args: {},
        caps: {},
        specs: ['/foo/bar2.test.js'],
        execArgv: [],
        retries: 0,
    })
    worker1['_handleMessage']({ name: 'ready' } as any)
    await sleep()
    const worker2 = await runner.run({
        cid: '0-5',
        command: 'run',
        configFile: '/path/to/wdio.conf.js',
        args: {},
        caps: {},
        specs: ['/foo/bar.test.js'],
        execArgv: [],
        retries: 0,
    })
    worker2['_handleMessage']({ name: 'ready' } as any)
    await sleep()

    // fake timers: with real timers, a pause of the process over 20 ms moves the checks after worker 2 is free
    vi.useFakeTimers()
    try {
        setTimeout(() => {
            worker1.isBusy = false
            setTimeout(() => {
                worker2.isBusy = false
            }, 260)
        }, 260)

        let resolved = false
        const shutdown = runner.shutdown().then((result) => {
            resolved = true
            return result
        })

        // checks every 250 ms: worker 2 is still busy at 500 ms and free at 750 ms
        await vi.advanceTimersByTimeAsync(500)
        expect(resolved).toBe(false)
        await vi.advanceTimersByTimeAsync(250)
        expect(resolved).toBe(true)
        expect(await shutdown).toBe(true)
    } finally {
        vi.useRealTimers()
    }

    const call1: any = vi.mocked(worker1.childProcess?.send)!.mock.calls.pop()![0]
    expect(call1.cid).toBe('0-5')
    expect(call1.command).toBe('endSession')
    const call2: any = vi
        .mocked(worker1.childProcess?.send)!
        .mock.calls.pop()![0]
    expect(call2.cid).toBe('0-4')
    expect(call2.command).toBe('endSession')
})

test('should avoid shutting down if worker is not busy', async () => {
    const runner = new LocalRunner(
        {} as never,
        {
            outputDir: '/foo/bar',
            runnerEnv: { FORCE_COLOR: 1 },
            displayServerEnabled: true
        } as any
    )

    await runner.run({
        cid: '0-8',
        command: 'run',
        configFile: '/path/to/wdio.conf.js',
        args: { sessionId: 'abc' } as any,
        caps: {},
        specs: ['/foo/bar2.test.js'],
        execArgv: [],
        retries: 0,
    })
    runner.workerPool['0-8'].isBusy = false

    await runner.shutdown()

    expect(runner.workerPool['0-8']).toBeFalsy()
})

test('should shut down worker processes in watch mode - regular', async () => {
    const runner = new LocalRunner(
        {} as never,
        {
            outputDir: '/foo/bar',
            runnerEnv: { FORCE_COLOR: 1 },
            watch: true,
            displayServerEnabled: true
        } as any
    )

    const worker = await runner.run({
        cid: '0-6',
        command: 'run',
        configFile: '/path/to/wdio.conf.js',
        args: { sessionId: 'abc' } as any,
        caps: {},
        specs: ['/foo/bar2.test.js'],
        execArgv: [],
        retries: 0,
    })
    worker['_handleMessage']({ name: 'ready' } as any)
    runner.workerPool['0-6'].sessionId = 'abc'
    runner.workerPool['0-6'].server = { host: 'foo' }
    runner.workerPool['0-6'].caps = { browser: 'chrome' } as any

    setTimeout(() => {
        worker.isBusy = false
    }, 260)

    const before = Date.now()
    await runner.shutdown()
    const after = Date.now()

    expect(after - before).toBeGreaterThanOrEqual(300)

    const call: any = vi
        .mocked(worker.childProcess?.send)!
        .mock.calls.pop()![0]
    expect(call.cid).toBe('0-6')
    expect(call.command).toBe('endSession')
    expect(call.args.watch).toBe(true)
    expect(call.args.isMultiRemote).toBeFalsy()
    expect(call.args.config.sessionId).toBe('abc')
    expect(call.args.config.host).toEqual('foo')
})

test('watch mode shutdown keeps each worker session when config is shared', async () => {
    const sharedConfig = {
        outputDir: '/foo/bar',
        runnerEnv: { FORCE_COLOR: 1 },
        watch: true,
        displayServerEnabled: true
    } as any
    const runner = new LocalRunner({} as never, sharedConfig)

    const runArgs = (cid: string, spec: string) => ({
        cid,
        command: 'run',
        configFile: '/path/to/wdio.conf.js',
        args: {} as any,
        caps: {},
        specs: [spec],
        execArgv: [],
        retries: 0,
    })
    const workerA = await runner.run(runArgs('0-0', '/tmp/first.test.js'))
    const workerB = await runner.run(runArgs('0-1', '/tmp/second.test.js'))
    workerA['_handleMessage']({ name: 'ready' } as any)
    workerB['_handleMessage']({ name: 'ready' } as any)
    workerA['_handleMessage']({
        name: 'sessionStarted',
        content: { sessionId: 'session-a', hostname: '127.0.0.1', port: 1 }
    } as any)
    workerB['_handleMessage']({
        name: 'sessionStarted',
        content: { sessionId: 'session-b', hostname: '127.0.0.1', port: 2 }
    } as any)
    expect(sharedConfig).not.toHaveProperty('sessionId')

    delete workerA.childProcess
    delete workerB.childProcess
    setTimeout(() => {
        workerA.isBusy = false
        workerB.isBusy = false
    }, 260)

    await runner.shutdown()

    const endSessions = vi.mocked(childProcessMock.send).mock.calls
        .map((call) => call[0] as { command?: string, args?: { config?: { sessionId?: string, port?: number } } })
        .filter((message) => message.command === 'endSession')
    expect(endSessions.map((message) => message.args?.config?.sessionId).sort()).toEqual(['session-a', 'session-b'])
    expect(endSessions.find((message) => message.args?.config?.sessionId === 'session-a')?.args?.config?.port).toBe(1)
    expect(endSessions.find((message) => message.args?.config?.sessionId === 'session-b')?.args?.config?.port).toBe(2)
})

test('should shut down worker processes in watch mode - mutliremote', async () => {
    const runner = new LocalRunner(
        {} as never,
        {
            outputDir: '/foo/bar',
            runnerEnv: { FORCE_COLOR: 1 },
            watch: true,
            displayServerEnabled: true
        } as any
    )

    const worker = await runner.run({
        cid: '0-7',
        command: 'run',
        configFile: '/path/to/wdio.conf.js',
        args: {},
        caps: {},
        specs: ['/foo/bar.test.js'],
        execArgv: [],
        retries: 0,
    })
    worker['_handleMessage']({ name: 'ready' } as any)
    runner.workerPool['0-7'].isMultiRemote = true
    runner.workerPool['0-7'].instances = { foo: { sessionId: '123' } }
    runner.workerPool['0-7'].caps = {
        foo: {
            capabilities: { browser: 'chrome' },
        },
    } as any

    setTimeout(() => {
        worker.isBusy = false
    }, 260)

    const before = Date.now()
    await runner.shutdown()
    const after = Date.now()

    expect(after - before).toBeGreaterThanOrEqual(300)

    const call: any = vi
        .mocked(worker.childProcess?.send)!
        .mock.calls.pop()![0]
    expect(call.cid).toBe('0-7')
    expect(call.command).toBe('endSession')
    expect(call.args.watch).toBe(true)
    expect(call.args.isMultiRemote).toBe(true)
    expect(call.args.instances).toEqual({ foo: { sessionId: '123' } })
})

test('starts a display-server daemon during initialize() when one is needed', async () => {
    const displayServer = await import('@wdio/display-server')
    const stopSpy = vi.fn().mockResolvedValue(undefined)
    vi.mocked(displayServer.startDisplayDaemonFromConfig).mockResolvedValueOnce({ stop: stopSpy })

    const config = { displayServerEnabled: true } as WebdriverIO.Config
    const runner = new LocalRunner({} as never, config)
    await runner.initialize()

    expect(displayServer.startDisplayDaemonFromConfig).toHaveBeenCalledTimes(1)
    expect(displayServer.startDisplayDaemonFromConfig).toHaveBeenCalledWith(config)
})

test('continues without a display when starting the daemon throws', async () => {
    const displayServer = await import('@wdio/display-server')
    vi.mocked(displayServer.startDisplayDaemonFromConfig).mockRejectedValueOnce(new Error('mkdtemp ENOSPC'))

    const runner = new LocalRunner({} as never, { displayServerEnabled: true } as WebdriverIO.Config)

    await expect(runner.initialize()).resolves.toBeUndefined()
    expect(runner['daemon']).toBeNull()
})

test('keeps the daemon through shutdown() and stops it in dispose()', async () => {
    const displayServer = await import('@wdio/display-server')
    const stopSpy = vi.fn().mockResolvedValue(undefined)
    vi.mocked(displayServer.startDisplayDaemonFromConfig).mockResolvedValueOnce({ stop: stopSpy })

    const runner = new LocalRunner({} as never, { displayServerEnabled: true } as any)
    await runner.initialize()
    await runner.shutdown()

    expect(stopSpy).not.toHaveBeenCalled()

    await runner.dispose()

    expect(stopSpy).toHaveBeenCalledTimes(1)
})

test('terminateWorkers interrupts running workers and waits for them to exit', async () => {
    const runner = new LocalRunner({} as never, {} as any)
    const running = Object.assign(new EventEmitter(), { childProcess: {}, interrupt: vi.fn(), kill: vi.fn() })
    const exited = Object.assign(new EventEmitter(), { childProcess: undefined, interrupt: vi.fn(), kill: vi.fn() })
    runner.workerPool = { '0-0': running, '0-1': exited } as any

    let resolved = false
    const terminated = runner.terminateWorkers().then(() => { resolved = true })
    await sleep(10)
    expect(running.interrupt).toBeCalledTimes(1)
    expect(exited.interrupt).not.toBeCalled()
    expect(resolved).toBe(false)

    running.emit('exit', { cid: '0-0', exitCode: 130 })
    await terminated
    expect(running.kill).not.toBeCalled()
})

test('terminateWorkers force kills a worker that does not exit', async () => {
    vi.useFakeTimers()
    try {
        const runner = new LocalRunner({} as never, {} as any)
        const stuck = Object.assign(new EventEmitter(), { childProcess: {}, interrupt: vi.fn(), kill: vi.fn() })
        stuck.kill.mockImplementation(() => stuck.emit('exit', { cid: '0-0', exitCode: 137 }))
        runner.workerPool = { '0-0': stuck } as any

        const terminated = runner.terminateWorkers()
        await vi.advanceTimersByTimeAsync(6999)
        expect(stuck.kill).not.toBeCalled()
        await vi.advanceTimersByTimeAsync(1)
        expect(stuck.kill).toBeCalledWith('SIGKILL')
        await terminated
    } finally {
        vi.useRealTimers()
    }
})
