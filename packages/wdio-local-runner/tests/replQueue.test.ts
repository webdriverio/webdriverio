import { EventEmitter } from 'node:events'
import type { ChildProcess } from 'node:child_process'
import { expect, test, vi, afterEach } from 'vitest'

import ReplQueue from '../src/replQueue.js'
import WDIORunnerRepl from '../src/repl.js'

afterEach(() => {
    vi.restoreAllMocks()
})

test('runs debug sessions one at a time', async () => {
    const start = vi.spyOn(WDIORunnerRepl.prototype, 'start').mockResolvedValue(undefined as never)
    const queue = new ReplQueue()
    const onStart = vi.fn()
    const onEnd = vi.fn()
    const onStart2 = vi.fn()
    const onEnd2 = vi.fn()
    const childProcess = { send: vi.fn() } as unknown as ChildProcess
    const childProcess2 = { send: vi.fn() } as unknown as ChildProcess

    queue.add(childProcess, { prompt: 'a' } as any, onStart, onEnd)
    queue.add(childProcess2, { prompt: 'b' } as any, onStart2, onEnd2)

    expect(queue.isRunning).toBe(false)
    queue.next()
    expect(queue.runningRepl?.childProcess).toBe(childProcess)
    expect(onStart).toHaveBeenCalledTimes(1)
    expect(onStart2).not.toHaveBeenCalled()
    expect(queue.isRunning).toBe(true)
    expect(start).toHaveBeenCalledTimes(1)

    queue.next()
    expect(onStart2).not.toHaveBeenCalled()

    await Promise.resolve()
    expect(childProcess.send).toHaveBeenCalledWith({ origin: 'debugger', name: 'stop' })
    expect(onEnd).toHaveBeenCalledWith({ origin: 'debugger', name: 'stop' })
    expect(onStart2).toHaveBeenCalledTimes(1)
    expect(queue.runningRepl?.childProcess).toBe(childProcess2)
    expect(onEnd2).not.toHaveBeenCalled()
    expect(queue.isRunning).toBe(true)

    await Promise.resolve()
    expect(childProcess2.send).toHaveBeenCalledWith({ origin: 'debugger', name: 'stop' })
    expect(onEnd2).toHaveBeenCalledTimes(1)
    expect(queue.isRunning).toBe(false)

    queue.next()
    expect(start).toHaveBeenCalledTimes(2)
})

test('advances the queue when a debug session rejects', async () => {
    const start = vi.spyOn(WDIORunnerRepl.prototype, 'start')
        .mockRejectedValueOnce(new Error('repl boom'))
        .mockResolvedValueOnce(undefined as never)
    const queue = new ReplQueue()
    const onStart1 = vi.fn()
    const onEnd1 = vi.fn()
    const onStart2 = vi.fn()
    const onEnd2 = vi.fn()
    const childProcess1 = { send: vi.fn(), connected: true } as unknown as ChildProcess
    const childProcess2 = { send: vi.fn(), connected: true } as unknown as ChildProcess

    queue.add(childProcess1, { prompt: 'a' } as any, onStart1, onEnd1)
    queue.add(childProcess2, { prompt: 'b' } as any, onStart2, onEnd2)

    queue.next()
    await new Promise((resolve) => setTimeout(resolve, 0))

    expect(onStart1).toHaveBeenCalledTimes(1)
    expect(childProcess1.send).toHaveBeenCalledWith({ origin: 'debugger', name: 'stop' })
    expect(onEnd1).toHaveBeenCalledWith({ origin: 'debugger', name: 'stop' })
    expect(onStart2).toHaveBeenCalledTimes(1)
    expect(childProcess2.send).toHaveBeenCalledWith({ origin: 'debugger', name: 'stop' })
    expect(onEnd2).toHaveBeenCalledWith({ origin: 'debugger', name: 'stop' })
    expect(queue.isRunning).toBe(false)
    expect(start).toHaveBeenCalledTimes(2)
})

test('advances the queue when a worker disconnects before stop is sent', async () => {
    const disconnectedChild = {
        connected: true,
        send: vi.fn(() => { throw new Error('ERR_IPC_CHANNEL_CLOSED') })
    } as unknown as ChildProcess
    const start = vi.spyOn(WDIORunnerRepl.prototype, 'start')
        .mockImplementationOnce(async () => {
            ;(disconnectedChild as any).connected = false
        })
        .mockResolvedValueOnce(undefined as never)
    const queue = new ReplQueue()
    const onStart1 = vi.fn()
    const onEnd1 = vi.fn()
    const onStart2 = vi.fn()
    const onEnd2 = vi.fn()
    const childProcess2 = { send: vi.fn(), connected: true } as unknown as ChildProcess

    queue.add(disconnectedChild, { prompt: 'a' } as any, onStart1, onEnd1)
    queue.add(childProcess2, { prompt: 'b' } as any, onStart2, onEnd2)

    queue.next()
    await new Promise((resolve) => setTimeout(resolve, 0))

    expect(disconnectedChild.send).not.toHaveBeenCalled()
    expect(onEnd1).toHaveBeenCalledWith({ origin: 'debugger', name: 'stop' })
    expect(onStart2).toHaveBeenCalledTimes(1)
    expect(childProcess2.send).toHaveBeenCalledWith({ origin: 'debugger', name: 'stop' })
    expect(onEnd2).toHaveBeenCalledWith({ origin: 'debugger', name: 'stop' })
    expect(queue.isRunning).toBe(false)
    expect(start).toHaveBeenCalledTimes(2)
})

test('advances the queue when sending stop throws on a closing IPC channel', async () => {
    const start = vi.spyOn(WDIORunnerRepl.prototype, 'start').mockResolvedValue(undefined as never)
    const queue = new ReplQueue()
    const onStart1 = vi.fn()
    const onEnd1 = vi.fn()
    const onStart2 = vi.fn()
    const onEnd2 = vi.fn()
    const closingChild = {
        connected: true,
        send: vi.fn(() => { throw new Error('ERR_IPC_CHANNEL_CLOSED') })
    } as unknown as ChildProcess
    const childProcess2 = { send: vi.fn(), connected: true } as unknown as ChildProcess

    queue.add(closingChild, { prompt: 'a' } as any, onStart1, onEnd1)
    queue.add(childProcess2, { prompt: 'b' } as any, onStart2, onEnd2)

    queue.next()
    await new Promise((resolve) => setTimeout(resolve, 0))

    expect(closingChild.send).toHaveBeenCalledWith({ origin: 'debugger', name: 'stop' })
    expect(onEnd1).toHaveBeenCalledWith({ origin: 'debugger', name: 'stop' })
    expect(onStart2).toHaveBeenCalledTimes(1)
    expect(childProcess2.send).toHaveBeenCalledWith({ origin: 'debugger', name: 'stop' })
    expect(onEnd2).toHaveBeenCalledWith({ origin: 'debugger', name: 'stop' })
    expect(queue.isRunning).toBe(false)
    expect(start).toHaveBeenCalledTimes(2)
})

test('closes the active REPL and advances the queue when a worker disconnects while start() is pending', async () => {
    let resolveFirst!: () => void
    const firstStartPromise = new Promise<void>((resolve) => { resolveFirst = resolve })
    const start = vi.spyOn(WDIORunnerRepl.prototype, 'start')
        .mockReturnValueOnce(firstStartPromise as never)
        .mockResolvedValueOnce(undefined as never)
    const close = vi.spyOn(WDIORunnerRepl.prototype, 'close')
    const queue = new ReplQueue()
    const onStart1 = vi.fn()
    const onEnd1 = vi.fn()
    const onStart2 = vi.fn()
    const onEnd2 = vi.fn()

    const worker1 = Object.assign(new EventEmitter(), {
        connected: true,
        exitCode: null,
        signalCode: null,
        send: vi.fn()
    }) as unknown as ChildProcess
    const worker2 = Object.assign(new EventEmitter(), {
        connected: true,
        exitCode: null,
        signalCode: null,
        send: vi.fn()
    }) as unknown as ChildProcess

    queue.add(worker1, { prompt: 'a' } as any, onStart1, onEnd1)
    queue.add(worker2, { prompt: 'b' } as any, onStart2, onEnd2)

    queue.next()
    expect(onStart1).toHaveBeenCalledTimes(1)
    expect(onStart2).not.toHaveBeenCalled()
    expect(queue.isRunning).toBe(true)

    ;(worker1 as any).connected = false
    worker1.emit('disconnect')
    worker1.emit('exit', 1, null)
    resolveFirst()

    await new Promise((resolve) => setTimeout(resolve, 0))

    expect(close).toHaveBeenCalledTimes(1)
    expect(worker1.send).not.toHaveBeenCalled()
    expect(onEnd1).toHaveBeenCalledTimes(1)
    expect(onEnd1).toHaveBeenCalledWith({ origin: 'debugger', name: 'stop' })
    expect(onStart2).toHaveBeenCalledTimes(1)
    expect(worker2.send).toHaveBeenCalledWith({ origin: 'debugger', name: 'stop' })
    expect(onEnd2).toHaveBeenCalledTimes(1)
    expect(queue.isRunning).toBe(false)
    expect(start).toHaveBeenCalledTimes(2)
    expect(worker1.listenerCount('disconnect')).toBe(0)
    expect(worker1.listenerCount('exit')).toBe(0)
    expect(worker2.listenerCount('disconnect')).toBe(0)
    expect(worker2.listenerCount('exit')).toBe(0)
})

test('closes the active REPL and advances the queue when a worker exits while start() is pending', async () => {
    const start = vi.spyOn(WDIORunnerRepl.prototype, 'start')
        .mockReturnValueOnce(new Promise(() => {}) as never)
        .mockResolvedValueOnce(undefined as never)
    const close = vi.spyOn(WDIORunnerRepl.prototype, 'close')
    const queue = new ReplQueue()
    const onStart1 = vi.fn()
    const onEnd1 = vi.fn()
    const onStart2 = vi.fn()
    const onEnd2 = vi.fn()

    const worker1 = Object.assign(new EventEmitter(), {
        connected: true,
        exitCode: null,
        signalCode: null,
        send: vi.fn()
    }) as unknown as ChildProcess
    const worker2 = Object.assign(new EventEmitter(), {
        connected: true,
        exitCode: null,
        signalCode: null,
        send: vi.fn()
    }) as unknown as ChildProcess

    queue.add(worker1, { prompt: 'a' } as any, onStart1, onEnd1)
    queue.add(worker2, { prompt: 'b' } as any, onStart2, onEnd2)

    queue.next()
    worker1.emit('exit', 1, null)

    await new Promise((resolve) => setTimeout(resolve, 0))

    expect(close).toHaveBeenCalledTimes(1)
    expect(worker1.send).not.toHaveBeenCalled()
    expect(onEnd1).toHaveBeenCalledTimes(1)
    expect(onStart2).toHaveBeenCalledTimes(1)
    expect(onEnd2).toHaveBeenCalledTimes(1)
    expect(queue.isRunning).toBe(false)
    expect(start).toHaveBeenCalledTimes(2)
})

test('skips an already-disconnected queued worker and advances to the next worker', async () => {
    const start = vi.spyOn(WDIORunnerRepl.prototype, 'start').mockResolvedValue(undefined as never)
    const queue = new ReplQueue()
    const onStart1 = vi.fn()
    const onEnd1 = vi.fn()
    const onStart2 = vi.fn()
    const onEnd2 = vi.fn()

    const deadWorker = Object.assign(new EventEmitter(), {
        connected: false,
        exitCode: 1,
        signalCode: null,
        send: vi.fn(() => { throw new Error('ERR_IPC_CHANNEL_CLOSED') })
    }) as unknown as ChildProcess
    const liveWorker = Object.assign(new EventEmitter(), {
        connected: true,
        exitCode: null,
        signalCode: null,
        send: vi.fn()
    }) as unknown as ChildProcess

    queue.add(deadWorker, { prompt: 'a' } as any, onStart1, onEnd1)
    queue.add(liveWorker, { prompt: 'b' } as any, onStart2, onEnd2)

    queue.next()
    await new Promise((resolve) => setTimeout(resolve, 0))

    expect(onStart1).not.toHaveBeenCalled()
    expect(deadWorker.send).not.toHaveBeenCalled()
    expect(onEnd1).toHaveBeenCalledTimes(1)
    expect(onStart2).toHaveBeenCalledTimes(1)
    expect(liveWorker.send).toHaveBeenCalledWith({ origin: 'debugger', name: 'stop' })
    expect(onEnd2).toHaveBeenCalledTimes(1)
    expect(queue.isRunning).toBe(false)
    expect(start).toHaveBeenCalledTimes(1)
})

test('advances the queue when start() throws synchronously', async () => {
    const start = vi.spyOn(WDIORunnerRepl.prototype, 'start')
        .mockImplementationOnce(() => { throw new Error('ERR_IPC_CHANNEL_CLOSED') })
        .mockResolvedValueOnce(undefined as never)
    const queue = new ReplQueue()
    const onStart1 = vi.fn()
    const onEnd1 = vi.fn()
    const onStart2 = vi.fn()
    const onEnd2 = vi.fn()

    const worker1 = Object.assign(new EventEmitter(), {
        connected: true,
        exitCode: null,
        signalCode: null,
        send: vi.fn()
    }) as unknown as ChildProcess
    const worker2 = Object.assign(new EventEmitter(), {
        connected: true,
        exitCode: null,
        signalCode: null,
        send: vi.fn()
    }) as unknown as ChildProcess

    queue.add(worker1, { prompt: 'a' } as any, onStart1, onEnd1)
    queue.add(worker2, { prompt: 'b' } as any, onStart2, onEnd2)

    queue.next()
    await new Promise((resolve) => setTimeout(resolve, 0))

    expect(onStart1).toHaveBeenCalledTimes(1)
    expect(onEnd1).toHaveBeenCalledTimes(1)
    expect(onStart2).toHaveBeenCalledTimes(1)
    expect(onEnd2).toHaveBeenCalledTimes(1)
    expect(queue.isRunning).toBe(false)
    expect(start).toHaveBeenCalledTimes(2)
})
