import logger from '@wdio/logger'
import { WritableStreamBuffer } from 'stream-buffers'
import { startDisplayDaemonFromConfig, type RunningDaemon } from '@wdio/display-server'
import type { Workers } from '@wdio/types'

import WorkerInstance from './worker.js'
import { SHUTDOWN_TIMEOUT, INTERRUPT_TIMEOUT, BUFFER_OPTIONS } from './constants.js'

const log = logger('@wdio/local-runner')

export type { WorkerInstance }

/**
 * resolves when everything written to the stream so far left the process, or when
 * the stream fails
 */
async function flushStream (stream: NodeJS.WriteStream) {
    let failed = false
    while (!failed && stream.writable && stream.writableLength > 0) {
        // a stream runs its write callbacks in order, so this one runs after all earlier output
        await new Promise<void>((resolve) => stream.write('', (err) => {
            failed = Boolean(err)
            resolve()
        }))
    }
}

export interface RunArgs extends Workers.WorkerRunPayload {
    command: string
    args: Workers.WorkerMessageArgs
    cid: string
}

export default class LocalRunner {
    workerPool: Record<string, WorkerInstance> = {}
    private daemon: RunningDaemon | null = null

    stdout = new WritableStreamBuffer(BUFFER_OPTIONS)
    stderr = new WritableStreamBuffer(BUFFER_OPTIONS)

    constructor(
        private _options: never,
        protected config: WebdriverIO.Config
    ) {}

    /**
     * Runs before any service `onPrepare`, so drivers those services start inherit the display.
     */
    async initialize() {
        try {
            this.daemon = await startDisplayDaemonFromConfig(this.config)
        } catch (error) {
            log.warn('Failed to start a display server; continuing without a virtual display:', error)
        }
    }

    getWorkerCount() {
        return Object.keys(this.workerPool).length
    }

    async run({ command, args, ...workerOptions }: RunArgs) {
        /**
         * adjust max listeners on stdout/stderr when creating listeners
         */
        const workerCnt = this.getWorkerCount()
        if (workerCnt >= process.stdout.getMaxListeners() - 2) {
            process.stdout.setMaxListeners(workerCnt + 2)
            process.stderr.setMaxListeners(workerCnt + 2)
        }

        const worker = new WorkerInstance(
            this.config,
            workerOptions,
            this.stdout,
            this.stderr,
        )
        this.workerPool[workerOptions.cid] = worker
        await worker.postMessage(command, args)
        return worker
    }

    /**
     * shutdown all worker processes
     *
     * @return {Promise}  resolves when all worker have been shutdown or
     *                    a timeout was reached
     */
    async shutdown() {
        log.info('Shutting down spawned worker')

        // also the workers that have exited: `shutdown` removes them from the pool below
        const workers = Object.values(this.workerPool)

        // Track workers that need potential forced termination
        const workersToShutdown: [string, WorkerInstance][] = []

        for (const [cid, worker] of Object.entries(this.workerPool)) {
            const {
                capabilities,
                server,
                sessionId,
                config,
                isMultiRemote,
                instances,
            } = worker
            let payload: Partial<Workers.WorkerMessageArgs> = {}

            /**
             * put connection information to payload if in watch mode
             * in order to attach to browser session and kill it
             */
            if (config && config.watch && (sessionId || isMultiRemote)) {
                payload = {
                    /**
                     * The worker's own session id wins over any id stored on
                     * config. Workers used to share one config object, so the
                     * last session started would otherwise be deleted twice
                     * and the others left open.
                     */
                    config: { ...server, ...config, ...(sessionId ? { sessionId } : {}) },
                    capabilities,
                    watch: true,
                    isMultiRemote,
                    instances,
                } as unknown as Workers.WorkerMessageArgs
            } else if (!worker.isBusy) {
                delete this.workerPool[cid]
                continue
            }

            // Track this worker for potential forced shutdown
            if (worker.isBusy) {
                workersToShutdown.push([cid, worker])
            }

            await worker.postMessage('endSession', payload)
        }

        /**
         * no worker to wait for, e.g. at the end of a run where every worker has exited
         */
        if (!this.#hasBusyWorker()) {
            await this.#flushOutput(workers)
            log.info('shutting down')
            return true
        }

        const shutdownResult = await new Promise<boolean>((resolve) => {
            const timeout = setTimeout(() => {
                /**
                 * Force kill any workers that are still busy after timeout.
                 * This prevents async operations (like polling loops) from
                 * polluting subsequent test runs.
                 * @see https://github.com/webdriverio/webdriverio/discussions/14686
                 */
                for (const [cid, worker] of workersToShutdown) {
                    if (worker.isBusy && !worker.isKilled) {
                        log.warn(`Worker ${cid} did not shut down gracefully, force killing with SIGKILL`)
                        worker.kill('SIGKILL')
                    }
                }
                resolve(false)
            }, SHUTDOWN_TIMEOUT)
            const interval = setInterval(() => {
                const busyWorker = Object.entries(this.workerPool).filter(
                    ([, worker]) => worker.isBusy
                ).length

                log.info(`Waiting for ${busyWorker} to shut down gracefully`)
                if (busyWorker === 0) {
                    clearTimeout(timeout)
                    clearInterval(interval)
                    log.info('shutting down')
                    return resolve(true)
                }
            }, 250)
        })

        if (shutdownResult) {
            await this.#flushOutput(workers)
        }
        return shutdownResult
    }

    #hasBusyWorker () {
        return Object.values(this.workerPool).some((worker) => worker.isBusy)
    }

    /**
     * The output of the workers is piped to `process.stdout` and `process.stderr`. A worker
     * can exit with output still in its pipes, and the streams of the launcher can buffer it
     * (pipes, and terminals on Windows): a `process.exit()` of the launcher drops both. Wait
     * until all of it is written, but no longer than a worker gets to shut down.
     */
    async #flushOutput (workers: WorkerInstance[]) {
        const closing = workers.map((worker) => worker.outputClosed).filter((closed) => closed !== undefined)
        const streams = [process.stdout, process.stderr]
        if (closing.length === 0 && streams.every((stream) => !stream.writable || stream.writableLength === 0)) {
            return
        }

        let timer: NodeJS.Timeout | undefined
        await Promise.race([
            (async () => {
                if (closing.length) {
                    await Promise.all(closing)
                    // the last lines pass the transform streams of the worker before the next turn of the event loop
                    await new Promise((resolve) => setImmediate(resolve))
                }
                await Promise.all(streams.map(flushStream))
            })(),
            new Promise((resolve) => { timer = setTimeout(resolve, SHUTDOWN_TIMEOUT) })
        ])
        clearTimeout(timer)
    }

    /**
     * Stop the workers that are still running after `shutdown`, e.g. because their test
     * does not wait on the browser. Every worker is interrupted the way ctrl+c does, so
     * it gets a moment to finish reporting, and is force killed if it doesn't exit.
     *
     * @return {Promise}  resolves when all workers have exited
     */
    async terminateWorkers() {
        const runningWorkers = Object.entries(this.workerPool).filter(([, worker]) => worker.childProcess)
        await Promise.all(runningWorkers.map(([cid, worker]) => new Promise<void>((resolve) => {
            const forceKill = setTimeout(() => {
                log.warn(`Worker ${cid} did not exit after it was interrupted, force killing with SIGKILL`)
                worker.kill('SIGKILL')
            }, INTERRUPT_TIMEOUT)
            worker.once('exit', () => {
                clearTimeout(forceKill)
                resolve()
            })
            worker.interrupt()
        })))
    }

    /**
     * Stop the display daemon. Runs after `onComplete`, so a driver or app a
     * service started in `onPrepare` still has its display while it is torn down.
     */
    async dispose() {
        await this.daemon?.stop()
    }
}
