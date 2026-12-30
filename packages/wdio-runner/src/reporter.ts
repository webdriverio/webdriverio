import path from 'node:path'
import { Writable, finished } from 'node:stream'
import logger from '@wdio/logger'
import DotReporter from '@wdio/dot-reporter'
import { initializePlugin } from '@wdio/utils'
import type { Options, Capabilities, Reporters } from '@wdio/types'

import { sendToParent, hasUnsentParentMessages, parentMessagesSent } from './ipc.js'

const log = logger('@wdio/runner')
const mochaAllHooks = ['"before all" hook', '"after all" hook']

/**
 * Where `@wdio/reporter` keeps the promise of an `onRunnerEnd` that is still running.
 * A reporter has this property when its base class is a `@wdio/reporter` that tracks
 * that promise. `Symbol.for`, so that it also works with another copy of that package.
 */
const RUNNER_END_WORK = Symbol.for('wdio.reporter.runnerEndWork')

type ObservedReporter = Reporters.ReporterInstance & {
    outputStream?: unknown
    [RUNNER_END_WORK]?: Promise<void>
}

/**
 * the stream of a reporter (its log file) while it holds output that is not written yet
 */
function getStreamWithOutput (reporter: ObservedReporter) {
    const stream = reporter.outputStream
    return stream instanceof Writable && stream.writableLength > 0 && !stream.destroyed
        ? stream
        : undefined
}

/**
 * resolves when everything written to the stream so far was handed to the file system
 */
function streamFlushed (stream: Writable) {
    return new Promise<void>((resolve) => {
        if (stream.writableEnded) {
            finished(stream, () => resolve())
            return
        }
        // a stream runs its write callbacks in order, so this one runs after all earlier output
        stream.write('', () => resolve())
    })
}

/**
 * BaseReporter
 * responsible for initializing reporters for every testrun and propagating events
 * to all these reporters
 */
export default class BaseReporter {
    private _reporters: Reporters.ReporterInstance[] = []
    private listeners: ((ev: unknown) => void)[] = []
    /** the write streams of `getWriteStreamObject`: their output goes to the launcher through `process.send` */
    #launcherStreams = new WeakSet<object>()
    /** time of the last event, to see that the worker still makes progress */
    lastEventTime = 0
    /** title of the last test or hook that ended, to name where a late error comes from */
    lastEndedTitle?: string

    constructor(
        private _config: Options.Testrunner,
        private _cid: string,
        public caps: Capabilities.RequestedStandaloneCapabilities | Capabilities.RequestedMultiRemoteCapabilities
    ) {

        /**
         * make sure there is at least on default reporter set up (dot reporter is default)
         */
        this._config.reporters = this._config.reporters || []
        if (this._config.reporters.length === 0) {
            this._config.reporters.push([DotReporter, {}])
        }
    }

    async initReporters () {
        this._reporters = await Promise.all(
            this._config.reporters!.map(this._loadReporter.bind(this))
        )
    }

    /**
     * emit events to all registered reporter and wdio launcer
     *
     * @param  {string} e       event name
     * @param  {object} payload event payload
     */
    emit (e: string, payload: {
        cid?: string
        specs?: string[]
        uid?: string
        file?: string
        title?: string
        fullTitle?: string
        error?: string
        sessionId?: string
        config?: unknown
        isMultiRemote?: boolean
        instanceOptions?: Options.Testrunner
        capabilities?: unknown
        retry?: number,
        contextId?: string
    }) {
        payload.cid = this._cid
        this.lastEventTime = Date.now()
        if (e === 'test:end' || e === 'hook:end') {
            this.lastEndedTitle = payload.fullTitle || payload.title
        }

        /**
         * Send failure message (only once) in case of test or hook failure
         */
        const isTestError = e === 'test:fail'
        const isHookError = (
            e === 'hook:end' &&
            payload.error &&
            mochaAllHooks.some(hook => payload.title?.startsWith(hook))
        )
        if (isTestError || isHookError) {
            this.#emitData({
                origin: 'reporter',
                name: 'printFailureMessage',
                content: payload
            })
        }

        this._reporters.forEach((reporter) => {
            try {
                reporter.emit(e, payload)
            } catch (err) {
                const error = err instanceof Error ? err : new Error(`An unknown error occurred: ${err}`)

                /**
                 * When reporter throws an exception, log the error and continue with the next reporter
                 */
                this.#emitData({
                    origin: 'reporter',
                    name: 'printFailureMessage',
                    content: {
                        cid: this._cid,
                        // Destructing of message and stack is required else nothing is outputted
                        error: { message: error.message, stack: error.stack },
                        fullTitle: `reporter ${reporter.constructor.name}`,
                    }
                })
            }
        })
    }

    setContextIdResolver (resolver: () => string | undefined) {
        this._reporters.forEach((reporter) => {
            if (typeof reporter.setContextIdResolver === 'function') {
                reporter.setContextIdResolver(resolver)
            }
        })
    }

    onMessage (listener: (ev: unknown) => void) {
        this.listeners.push(listener)
    }

    getLogFile (name: string) {
        // clone the config to avoid changing original properties
        const options = Object.assign({}, this._config) as Options.Testrunner & {
            cid: string
            capabilities: Capabilities.RequestedStandaloneCapabilities | Capabilities.RequestedMultiRemoteCapabilities
        }
        let filename = `wdio-${this._cid}-${name}-reporter.log`

        const reporterOptions = this._config.reporters!.find((reporter) => (
            Array.isArray(reporter) &&
            (
                reporter[0] === name ||
                typeof reporter[0] === 'function' && reporter[0].name === name
            )
        ))

        if (reporterOptions && Array.isArray(reporterOptions)) {
            const fileformat = reporterOptions[1].outputFileFormat

            options.cid = this._cid
            options.capabilities = this.caps
            Object.assign(options, reporterOptions[1])

            if (fileformat) {
                if (typeof fileformat !== 'function') {
                    throw new Error('outputFileFormat must be a function')
                }

                filename = fileformat(options)
            }
        }

        if (!options.outputDir) {
            return
        }

        return path.join(options.outputDir, filename)
    }

    /**
     * return write stream object based on reporter name
     */
    getWriteStreamObject (reporter: string) {
        const stream = {
            write: /* istanbul ignore next */ (content: unknown) => this.#emitData({
                origin: 'reporter',
                name: reporter,
                content
            })
        }
        this.#launcherStreams.add(stream)
        return stream
    }

    /**
     * emit data either through process or listener
     */
    #emitData (payload: unknown) {
        if (typeof process.send === 'function') {
            return sendToParent(payload)
        }

        this.listeners.forEach((fn) => fn(payload))
        return true
    }

    /**
     * `true` if the runner sees all output of the reporter: an `onRunnerEnd` that returns a
     * promise, and a stream that is its log file or goes to the launcher. Otherwise, e.g. for a
     * class that does not extend `@wdio/reporter`, extends a version that does not track
     * `onRunnerEnd`, or replaced `outputStream`, the runner can only ask `isSynchronised`.
     */
    #isObservable (reporter: ObservedReporter) {
        return RUNNER_END_WORK in reporter && (
            reporter.outputStream instanceof Writable ||
            (typeof reporter.outputStream === 'object' && reporter.outputStream !== null && this.#launcherStreams.has(reporter.outputStream))
        )
    }

    /**
     * a promise for the output that is on its way (to a log file or to the launcher),
     * or `undefined` if there is none
     */
    #pendingOutput (reporters: ObservedReporter[]) {
        const pending: Promise<unknown>[] = []
        for (const reporter of reporters) {
            const stream = getStreamWithOutput(reporter)
            if (stream) {
                pending.push(streamFlushed(stream))
            }
            if (reporter[RUNNER_END_WORK]) {
                pending.push(reporter[RUNNER_END_WORK])
            }
        }
        if (hasUnsentParentMessages()) {
            pending.push(parentMessagesSent())
        }
        return pending.length ? Promise.all(pending) : undefined
    }

    /**
     * Wait until the worker can exit without losing a report: until every reporter is
     * synchronised (e.g. when sending data asynchronous to a server like the sumo reporter),
     * wrote its buffered output to its log file, and until the launcher got the reporter
     * output and other worker messages. `process.exit()` waits for none of these.
     *
     * Resolves at once when nothing is pending. A reporter that the runner can not observe
     * (see `#isObservable`) gets one `reporterSyncInterval` first, as every reporter did
     * before, because that wait was all the time it had for work it does not report.
     */
    async waitForSync () {
        const startTime = Date.now()
        const reporters = this._reporters as ObservedReporter[]
        const isTimedOut = () => (Date.now() - startTime) > this._config.reporterSyncTimeout!
        let waitForInterval = reporters.some((reporter) => !this.#isObservable(reporter))

        while (true) {
            if (waitForInterval) {
                await new Promise((resolve) => setTimeout(resolve, this._config.reporterSyncInterval))
            }
            waitForInterval = true

            const unsyncedReporter = reporters.filter((reporter) => !reporter.isSynchronised)
            const writingReporter = reporters.filter((reporter) => (
                !unsyncedReporter.includes(reporter) &&
                Boolean(getStreamWithOutput(reporter) || reporter[RUNNER_END_WORK])
            ))

            if (isTimedOut() && (unsyncedReporter.length || writingReporter.length)) {
                const names = [...unsyncedReporter, ...writingReporter].map((reporter) => reporter.constructor.name)
                throw new Error(`Some reporters are still unsynced: ${names.join(', ')}`)
            }

            /**
             * `isSynchronised` is a getter, so ask again after the interval
             */
            if (unsyncedReporter.length) {
                log.info(`Wait for ${unsyncedReporter.length} reporter to synchronize`)
                continue
            }

            /**
             * no reporter are in need to sync anymore, continue once their output is written
             */
            const output = this.#pendingOutput(reporters)
            if (!output) {
                return true
            }
            if (isTimedOut()) {
                log.warn('Some messages to the launcher were not sent in time, the output of this worker can be incomplete')
                return true
            }

            /**
             * no interval here: continue as soon as the output is written, then check again
             * as a reporter can write more in the meantime
             */
            let timer: NodeJS.Timeout | undefined
            const timeLeft = this._config.reporterSyncTimeout! - (Date.now() - startTime)
            await Promise.race([
                output,
                // without a timeout in the config there is no limit, as for `isSynchronised`
                new Promise((resolve) => {
                    if (Number.isFinite(timeLeft)) {
                        timer = setTimeout(resolve, Math.max(timeLeft, 0) + 1)
                    }
                })
            ])
            clearTimeout(timer)
            waitForInterval = false
        }
    }

    /**
     * initialize reporters
     */
    private async _loadReporter (reporter: Reporters.ReporterEntry) {
        let ReporterClass: Reporters.ReporterClass
        let options: Partial<Reporters.Options> = {}

        /**
         * check if reporter has custom options
         */
        if (Array.isArray(reporter)) {
            options = Object.assign({}, options, reporter[1])
            reporter = reporter[0]
        }

        /**
         * check if reporter was passed in from a file, e.g.
         *
         * ```js
         * import MyCustomReporter from '/some/path/MyCustomReporter.js'
         * export const config = {
         *     //...
         *     reporters: [
         *         MyCustomReporter, // or
         *         [MyCustomReporter, { custom: 'option' }]
         *     ]
         *     //...
         * }
         * ```
         */
        if (typeof reporter === 'function') {
            ReporterClass = reporter as Reporters.ReporterClass
            options.logFile = options.setLogFile
                ? options.setLogFile(this._cid, ReporterClass.name)
                : typeof options.logFile === 'string'
                    ? options.logFile
                    : this.getLogFile(ReporterClass.name)
            options.writeStream = this.getWriteStreamObject(ReporterClass.name)
            return new ReporterClass(options)
        }

        /**
         * check if reporter is a node package, e.g. wdio-dot reporter
         *
         * ```js
         * export const config = {
         *     //...
         *     reporters: [
         *         'dot', // or
         *         ['dot', { custom: 'option' }]
         *     ]
         *     //...
         * }
         * ```
         */
        if (typeof reporter === 'string') {
            ReporterClass = (await initializePlugin(reporter, 'reporter')).default as Reporters.ReporterClass
            options.logFile = options.setLogFile
                ? options.setLogFile(this._cid, reporter)
                : typeof options.logFile === 'string'
                    ? options.logFile
                    : this.getLogFile(reporter)
            options.writeStream = this.getWriteStreamObject(reporter)
            return new ReporterClass(options)
        }

        /**
         * throw error if reporter property was invalid
         */
        throw new Error('Invalid reporters config')
    }
}
