import fs from 'node:fs/promises'
import exitHook from 'async-exit-hook'

import logger from '@wdio/logger'
import { validateConfig, DEFAULT_MAX_INSTANCES_PER_CAPABILITY_VALUE } from '@wdio/config'
import { ConfigParser } from '@wdio/config/node'
import { initializePlugin, initializeLauncherService, sleep, enableFileLogging, specFilePath } from '@wdio/utils'
import { setupDriver, setupBrowser } from '@wdio/utils/node'
import type { Capabilities, Frameworks, Services } from '@wdio/types'

import CLInterface from './interface.js'
import { runLauncherHook, runOnCompleteHook, runServiceHook, type HookError, shouldEnableTsx, enableTsx } from './utils.js'
import { TESTRUNNER_DEFAULTS, TS_FILE_EXTENSIONS, WORKER_GROUPLOGS_MESSAGES, MAX_TIMER_DELAY, WORKER_TERMINATION_TIMEOUT } from './constants.js'
import type { RunCommandArguments } from './types.js'
const log = logger('@wdio/cli:launcher')

const LAUNCHER_FRAMEWORKS = new Set(['vitest', '@wdio/vitest-framework'])

interface Schedule {
    cid: number
    caps: WebdriverIO.Capabilities
    specs: WorkerSpecs[]
    availableInstances: number
    runningInstances: number
}

interface WorkerSpecs {
    files: string[]
    retries: number
    rid?: string
}

/** Vitest `provide` structured-clones the args into forked workers, and programmatic callers may pass functions or classes */
function cloneableEntries<T extends object>(args: T): Partial<T> {
    return Object.fromEntries(Object.entries(args).filter(([, value]) => {
        try {
            structuredClone(value)
            return true
        } catch {
            return false
        }
    })) as Partial<T>
}

export interface EndMessage {
    cid: string, // is actually rid
    exitCode: number,
    specs: string[],
    retries: number,
    /**
     * set if the worker was terminated by a signal instead of exiting on its
     * own, in which case `exitCode` is derived from that signal
     */
    signal?: NodeJS.Signals | null
}

class Launcher {
    #isInitialized: boolean = false
    #globalTimeoutTimer?: ReturnType<typeof setTimeout>
    #hasExceededGlobalTimeout = false
    #resolveWorkersEnded?: () => void
    #pendingWorkerEnds = 0

    public configParser: ConfigParser
    public isMultiRemote = false
    public isParallelMultiRemote = false
    public runner?: Services.RunnerInstance
    public interface?: CLInterface

    private _exitCode = 0
    private _hasTriggeredExitRoutine = false
    private _schedule: Schedule[] = []
    private _rid: number[] = []
    private _runnerStarted = 0
    private _runnerFailed = 0
    private _hasLoggedProfiling = false

    private _launcher?: Services.ServiceInstance[]
    private _resolve?: Function
    #frameworkAbort = new AbortController()
    #frameworkLaunch?: Promise<number>
    #runConfig?: Required<WebdriverIO.Config>
    #runCaps?: Capabilities.TestrunnerCapabilities
    #hasStartedOnPrepare = false
    #onPreparePromise?: Promise<void>
    #wasInterrupted = false
    #cleanupPromise?: Promise<void>
    #shutdownPromise?: Promise<boolean>
    #onCompletePromise?: Promise<number>
    #disposePromise?: Promise<void>
    #pendingEndHandlers = new Set<Promise<unknown>>()
    /**
     * resolves with a failing exit code if the framework does not return after
     * `globalTimeout` cancelled its run
     */
    #resolveFrameworkNotStopped: (exitCode: number) => void = () => {}
    #frameworkNotStopped = new Promise<number>((resolve) => { this.#resolveFrameworkNotStopped = resolve })

    constructor(
        private _configFilePath: string,
        private _args: Partial<RunCommandArguments> = {},
        private _isWatchMode = false
    ) {
        this.configParser = new ConfigParser(this._configFilePath, this._args)
    }

    /**
     * run sequence
     * @return  {Promise}  that only gets resolved with either an exitCode or an error
     */
    async run(): Promise<undefined | number> {
        await this.initialize()
        const config = this.configParser.getConfig()

        const capabilities = this.configParser.getCapabilities()
        this._setMultiRemoteMode(capabilities)
        validateConfig(TESTRUNNER_DEFAULTS, { ...config, capabilities })

        await enableFileLogging(config.outputDir)
        logger.setLogLevelsConfig(config.logLevels, config.logLevel)

        const [runnerName, runnerOptions] = Array.isArray(config.runner) ? config.runner : [config.runner, {} as WebdriverIO.BrowserRunnerOptions]
        const Runner = (await initializePlugin(runnerName, 'runner') as Services.RunnerPlugin).default
        this.runner = new Runner(runnerOptions, config)

        /**
         * catches ctrl+c event
         */
        exitHook(this._exitHandler.bind(this))
        let exitCode = 0
        let error: HookError | undefined = undefined
        const caps = this.configParser.getCapabilities() as Capabilities.TestrunnerCapabilities

        // Rejecting here keeps every hook, service and runner shutdown from running for a run that never starts
        const framework = await this.#loadFrameworkLauncher(config)
        if (framework) {
            // ConfigParser keeps the --repeat CLI flag on the config, outside of its declared type
            this.#assertFrameworkSupportsRun(config.framework, caps, (config as { repeat?: number }).repeat)
        }

        try {
            this.#runConfig = config
            this.#runCaps = caps
            this.#hasStartedOnPrepare = false
            this.#onPreparePromise = undefined
            this.#wasInterrupted = false
            this.#cleanupPromise = undefined
            this.#shutdownPromise = undefined
            this.#onCompletePromise = undefined
            this.#disposePromise = undefined
            this.#pendingEndHandlers.clear()

            const { ignoredWorkerServices, launcherServices } = await initializeLauncherService(config, caps)
            this._launcher = launcherServices
            this._args.ignoredWorkerServices = ignoredWorkerServices

            /**
             * run pre test tasks for runner plugins
             * (e.g. deploy Lambda function to AWS)
             */
            await this.runner.initialize()

            /**
             * run onPrepare hook
             */
            log.info('Run onPrepare hook')
            this.#hasStartedOnPrepare = true
            const onPreparePromise = (async () => {
                await runLauncherHook(config.onPrepare, config, caps)
                await runServiceHook(launcherServices, 'onPrepare', config, caps)
            })()
            this.#onPreparePromise = onPreparePromise
            try {
                await onPreparePromise
            } finally {
                if (this.#onPreparePromise === onPreparePromise) {
                    this.#onPreparePromise = undefined
                }
            }

            if (!this._hasTriggeredExitRoutine) {
                /**
                 * For parallel multi-remote, only get the specs and excludes from the first object
                 */
                const totalWorkerCnt = Array.isArray(capabilities)
                    ? capabilities
                        .map((c) => {
                            if (this.isParallelMultiRemote) {
                                const keys = Object.keys(c as Capabilities.RequestedMultiRemoteCapabilities)
                                const caps = (c as Capabilities.RequestedMultiRemoteCapabilities)[keys[0]].capabilities as WebdriverIO.Capabilities
                                return this.configParser.getSpecs(caps['wdio:specs'], caps['wdio:exclude']).length
                            }
                            const standaloneCaps = c as Capabilities.RequestedStandaloneCapabilities
                            const cap = 'alwaysMatch' in standaloneCaps ? standaloneCaps.alwaysMatch : standaloneCaps
                            return this.configParser.getSpecs(cap['wdio:specs'], cap['wdio:exclude']).length
                        })
                        .reduce((a, b) => a + b, 0)
                    : 1

                if (framework && config.specFileRetries > 0) {
                    log.warn('specFileRetries is not supported with this framework and is ignored')
                }
                // The framework schedules specs itself, so no spec file is ever retried
                this.interface = new CLInterface(framework ? { ...config, specFileRetries: 0 } : config, totalWorkerCnt, this._isWatchMode)
                config.runnerEnv!.FORCE_COLOR = Number(this.interface.hasAnsiSupport).toString()

                /**
                 * pre-configure necessary driver for worker threads
                 */
                await Promise.all([
                    setupDriver(config, caps),
                    setupBrowser(config, caps)
                ])

                const cliInterface = this.interface
                if (framework) {
                    this.#frameworkLaunch = framework.launch({
                        // ConfigParser keeps capabilities outside of getConfig()
                        config: { ...config, capabilities: caps } as WebdriverIO.Config,
                        specs: this.configParser.getSpecs().flat().map(specFilePath),
                        configFile: this._configFilePath,
                        args: cloneableEntries(this._args),
                        signal: this.#frameworkAbort.signal,
                        onEvent: (event) => {
                            if (event.type === 'job:start') {
                                const { cid, caps, specs } = event
                                cliInterface.emit('job:start', { cid, caps, specs, hasTests: true })
                            } else if (event.type === 'job:end') {
                                cliInterface.emit('job:end', { cid: event.cid, passed: event.passed, retries: 0 })
                            } else {
                                cliInterface.onMessage(event.message as Parameters<CLInterface['onMessage']>[0])
                            }
                        }
                    })
                    /**
                     * the framework schedules the spec files itself, so the launcher can only
                     * cancel its run once `globalTimeout` elapsed
                     */
                    this.#startGlobalTimeout(config, (globalTimeout) => this.#onFrameworkGlobalTimeout(globalTimeout))
                }
                exitCode = this.#frameworkLaunch
                    ? Number(await Promise.race([this.#frameworkLaunch, this.#frameworkNotStopped]).finally(() => {
                        // the run has ended, so `globalTimeout` must not stop it while its logs are written
                        clearTimeout(this.#globalTimeoutTimer)
                    }).catch((err) => {
                        // onComplete hooks must not see a green exit code for a crashed run
                        exitCode = 1
                        throw err
                    }) > 0)
                    : await this._runMode(config, caps)
                if (this.#hasExceededGlobalTimeout) {
                    exitCode = 1
                }
                await logger.waitForBuffer()
                this.interface.finalise()
            }
        } catch (err) {
            error = err as HookError
        } finally {
            clearTimeout(this.#globalTimeoutTimer)
            let resolveCleanup!: () => void
            const cleanupPromise = new Promise<void>((resolve) => {
                resolveCleanup = resolve
            })
            if (!this.#cleanupPromise) {
                this.#cleanupPromise = cleanupPromise
            }
            try {
                try {
                    if (!this._hasTriggeredExitRoutine) {
                        this._hasTriggeredExitRoutine = true
                        const passesCodeCoverage = await this.#shutdownRunner()
                        if (!passesCodeCoverage) {
                            exitCode = exitCode || 1
                        }
                    } else if (this.#shutdownPromise) {
                        try {
                            await this.#shutdownPromise
                        } catch {
                            // Logged by _exitHandler; still run onComplete and dispose
                        }
                    }

                    if (this.#wasInterrupted) {
                        await this.#waitForPendingEndHandlers()
                    }

                    const hookExitCode = this.#wasInterrupted && !this._isWatchMode
                        ? (exitCode || 1)
                        : exitCode
                    exitCode = await this.#runOnCompleteHook(config, caps, hookExitCode)
                } finally {
                    await this.#disposeRunner()
                }
            } finally {
                resolveCleanup()
                if (this.#cleanupPromise === cleanupPromise) {
                    this.#cleanupPromise = undefined
                }
            }
        }

        if (error) {
            if (this.interface) {
                this.interface.logHookError(error)
            }
            throw error
        }

        return exitCode
    }

    #assertFrameworkSupportsRun(framework: string, caps: Capabilities.TestrunnerCapabilities, repeat?: number) {
        if (this._isWatchMode) {
            throw new Error(`--watch is not supported by the ${framework} framework yet`)
        }
        // the framework gets the specs as a set of files, so the copies --repeat adds would run once
        if (repeat) {
            throw new Error(`--repeat is not supported by the ${framework} framework yet`)
        }
        const capList = (Array.isArray(caps) ? caps : [caps]) as unknown as Record<string, unknown>[]
        for (const cap of capList) {
            const matches = cap && 'alwaysMatch' in cap
                ? [cap.alwaysMatch, ...(Array.isArray(cap.firstMatch) ? cap.firstMatch : [])]
                : [cap]
            for (const match of matches as (Record<string, unknown> | undefined)[]) {
                for (const key of ['wdio:specs', 'wdio:exclude']) {
                    if (match && key in match) {
                        throw new Error(`Capability "${key}" is set, but per-capability specs are not supported by the ${framework} framework yet`)
                    }
                }
            }
        }
    }

    /**
     * Only frameworks in {@link LAUNCHER_FRAMEWORKS} may export `launch` to
     * schedule specs themselves; all others run in WDIO workers and are never
     * imported here. A listed framework that fails to load is a hard error.
     */
    async #loadFrameworkLauncher(config: Required<WebdriverIO.Config>) {
        if (!config.framework || !LAUNCHER_FRAMEWORKS.has(config.framework)) {
            return
        }
        const plugin = await initializePlugin(config.framework, 'framework') as Partial<Frameworks.FrameworkLauncher>
        return typeof plugin.launch === 'function' ? plugin as Frameworks.FrameworkLauncher : undefined
    }

    /**
     * initialize launcher by loading `tsx` only when TypeScript is involved
     */
    async initialize() {
        /**
         * only initialize once
         */
        if (this.#isInitialized) {
            return
        }

        /**
         * Load tsx before parsing a TypeScript config (or when a custom
         * tsconfig path was provided). For plain JS configs, wait until after
         * config load so we can inspect specs / require hooks.
         */
        if (shouldEnableTsx(this._configFilePath, this._args)) {
            const tsxPath = await enableTsx()
            if (TS_FILE_EXTENSIONS.some((ext) => this._configFilePath.endsWith(ext))) {
                await import(tsxPath)
            }
        }

        this.#isInitialized = true

        /**
         * initialize config parser — a JS config may still import TypeScript
         * helpers, so retry once with tsx if the first load fails.
         */
        try {
            await this.configParser.initialize(this._args)
        } catch (err) {
            const alreadyHasTsx = Boolean(process.env.NODE_OPTIONS?.includes('tsx'))
            if (alreadyHasTsx) {
                throw err
            }
            log.info('Config load failed without tsx; enabling tsx and retrying once')
            const tsxPath = await enableTsx()
            await import(tsxPath)
            await this.configParser.initialize(this._args)
        }

        /**
         * Specs or framework require entries may still need tsx in workers
         * even when the config file itself is JavaScript.
         */
        if (shouldEnableTsx(
            this._configFilePath,
            this._args,
            this.configParser.getConfig(),
            this.configParser.getCapabilities() as Capabilities.TestrunnerCapabilities
        )) {
            await enableTsx()
        }

        this._setMultiRemoteMode(this.configParser.getCapabilities())
    }

    private _setMultiRemoteMode(capabilities: ReturnType<ConfigParser['getCapabilities']>) {
        this.isParallelMultiRemote = Array.isArray(capabilities) &&
            capabilities.length > 0 &&
            capabilities.every(cap => Object.values(cap).length > 0 && Object.values(cap).every(c => typeof c === 'object' && (c as { capabilities: WebdriverIO.Capabilities }).capabilities))
        this.isMultiRemote = this.isParallelMultiRemote || !Array.isArray(capabilities)
    }

    /**
     * run onComplete hook
     * Even if it fails we still want to see result and end logger stream.
     * Also ensure that user hooks are run before service hooks so that e.g.
     * a user can use plugin service, e.g. shared store service is still
     * available running hooks in this order
     */
    #shutdownRunner(waitForFramework = false): Promise<boolean> {
        if (this.#shutdownPromise) {
            return this.#shutdownPromise
        }

        const runner = this.runner!
        const shutdown = async (): Promise<boolean> => {
            if (waitForFramework && this.#frameworkLaunch) {
                await this.#frameworkLaunch.then(() => undefined, () => undefined)
            }
            return runner.shutdown()
        }

        this.#shutdownPromise = shutdown()
        return this.#shutdownPromise
    }

    #runOnCompleteHook(
        config: Required<WebdriverIO.Config>,
        caps: Capabilities.TestrunnerCapabilities,
        exitCode: number
    ): Promise<number> {
        if (this.#onCompletePromise) {
            return this.#onCompletePromise
        }

        this.#onCompletePromise = (async () => {
            if (this.#onPreparePromise) {
                await this.#onPreparePromise.then(() => undefined, () => undefined)
            }
            log.info('Run onComplete hook')
            const onCompleteResults = await runOnCompleteHook(config.onComplete!, config, caps, exitCode, this.interface?.result || { finished: 0, passed: 0, retries: 0, failed: 0 })
            if (this._launcher) {
                await runServiceHook(this._launcher, 'onComplete', exitCode, config, caps)
            }

            // if any of the onComplete hooks failed, update the exit code
            return onCompleteResults.includes(1) ? 1 : exitCode
        })()

        return this.#onCompletePromise
    }

    #disposeRunner(): Promise<void> {
        if (this.#disposePromise) {
            return this.#disposePromise
        }

        this.#disposePromise = (async () => {
            // A failing dispose must not replace the run's own error or exit code.
            try {
                await this.runner?.dispose?.()
            } catch (err) {
                log.warn('Failed to dispose the runner:', err)
            }
        })()

        return this.#disposePromise
    }

    /**
     * run without triggering onPrepare/onComplete hooks
     */
    private _runMode(config: Required<WebdriverIO.Config>, caps?: Capabilities.TestrunnerCapabilities): Promise<number> {
        /**
         * fail if
         */
        if (
            /**
             * no caps were provided
             */
            !caps ||
            /**
             * capability array is empty
             */
            (Array.isArray(caps) && caps.length === 0) ||
            /**
             * user wants to use multi-remote but capability object is empty
             */
            (!Array.isArray(caps) && Object.keys(caps).length === 0)
        ) {
            return new Promise((resolve) => {
                log.error('Missing capabilities, exiting with failure')
                return resolve(1)
            })
        }

        /**
         * Avoid retries in watch mode. Otherwise, initialize with -1 which is "unknown". It will be updated when the
         * worker ends (this allows the value to be read from the config after the beforeSession hook has run).
         */
        const specFileRetries = this._isWatchMode ? 0 : -1

        /**
         * schedule test runs
         */
        let cid = 0
        if (this.isMultiRemote && !this.isParallelMultiRemote) {
            /**
             * Multi-remote mode
             */
            this._schedule.push({
                cid: cid++,
                caps: caps as Capabilities.RequestedMultiRemoteCapabilities,
                specs: this._formatSpecs(caps as Capabilities.RequestedMultiRemoteCapabilities, specFileRetries),
                availableInstances: config.maxInstances || 1,
                runningInstances: 0
            })
        } else {
            /**
             * Regular mode & parallel multi-remote
             */
            for (const capabilities of caps as Capabilities.RequestedStandaloneCapabilities[]) {
                /**
                 * when using browser runner we only allow one session per browser
                 */
                const availableInstances = this.isParallelMultiRemote ? config.maxInstances || 1 : config.runner === 'browser'
                    ? 1
                    : (capabilities as WebdriverIO.Capabilities)['wdio:maxInstances'] || config.maxInstancesPerCapability || DEFAULT_MAX_INSTANCES_PER_CAPABILITY_VALUE

                this._schedule.push({
                    cid: cid++,
                    caps: capabilities as WebdriverIO.Capabilities,
                    specs: this._formatSpecs(capabilities, specFileRetries),
                    availableInstances,
                    runningInstances: 0
                })
            }
        }

        return new Promise<number>((resolve) => {
            /**
             * the run has ended, so `globalTimeout` must not stop it anymore
             */
            this._resolve = (exitCode: number) => {
                clearTimeout(this.#globalTimeoutTimer)
                resolve(exitCode)
            }

            /**
             * fail if no specs were found or specified
             */
            if (Object.values(this._schedule).reduce((specCnt, schedule) => specCnt + schedule.specs.length, 0) === 0) {
                const { total, current } = config.shard
                if (total > 1) {
                    log.info(`No specs to execute in shard ${current}/${total}, exiting!`)
                    return resolve(0)
                }

                log.error('No specs found to run, exiting with failure')
                return resolve(1)
            }

            this.#startGlobalTimeout(config, (globalTimeout) => this.#onGlobalTimeout(globalTimeout))

            /**
             * return immediately if no spec was run
             */
            if (this._runSpecs()) {
                resolve(0)
            }
        })
    }

    /**
     * Stop the run once it took longer than `globalTimeout`. The timer starts with the first
     * spec file, so `onPrepare` and driver setup do not count against it, and `onComplete`
     * still runs afterwards, e.g. for reporters that generate their report there.
     */
    #startGlobalTimeout(config: Required<WebdriverIO.Config>, onTimeout: (globalTimeout: number) => Promise<void>) {
        const { globalTimeout } = config
        if (this._isWatchMode || typeof globalTimeout !== 'number' || !Number.isFinite(globalTimeout) || globalTimeout <= 0) {
            return
        }

        /**
         * Node.js runs a timer with a delay above `MAX_TIMER_DELAY` after 1ms, so wait
         * for a longer `globalTimeout` in several steps
         */
        const wait = (remaining: number) => {
            this.#globalTimeoutTimer = setTimeout(() => {
                if (remaining > MAX_TIMER_DELAY) {
                    return wait(remaining - MAX_TIMER_DELAY)
                }

                onTimeout(globalTimeout).catch((err) => {
                    log.error(`Failed to stop the test run after the globalTimeout: ${(err as Error).message}`)
                    this._resolve?.(1)
                    this.#resolveFrameworkNotStopped(1)
                })
            }, Math.min(remaining, MAX_TIMER_DELAY))
        }
        wait(globalTimeout)
    }

    /**
     * A framework with a `launch` export runs the spec files itself: cancel its run and let
     * `run` continue with `onComplete` once the framework returns. A framework that does not
     * return in time must not keep the run from ending either.
     */
    async #onFrameworkGlobalTimeout(globalTimeout: number) {
        /**
         * the run is already ending, e.g. after a SIGINT
         */
        if (this._hasTriggeredExitRoutine) {
            return
        }

        log.info(`The test run exceeded the globalTimeout of ${globalTimeout}ms, cancelling the ${this.configParser.getConfig().framework} run`)
        this.#hasExceededGlobalTimeout = true
        this.interface?.globalTimeoutTrigger(globalTimeout, 0)
        this.#frameworkAbort.abort()

        const deadline = setTimeout(() => {
            log.warn(
                `The framework did not stop within ${WORKER_TERMINATION_TIMEOUT}ms after the globalTimeout, ` +
                'ending the test run without waiting for it'
            )
            this.#resolveFrameworkNotStopped(1)
        }, WORKER_TERMINATION_TIMEOUT)
        await this.#frameworkLaunch?.then(() => undefined, () => undefined)
        clearTimeout(deadline)
    }

    async #onGlobalTimeout(globalTimeout: number) {
        /**
         * the run is already ending, e.g. after a SIGINT
         */
        if (this._hasTriggeredExitRoutine) {
            return
        }

        const specsNotStarted = this._schedule.flatMap((schedule) => schedule.specs.map((spec) => spec.files.join(', ')))
        const specsLeft = specsNotStarted.length
        log.info(
            `The test run exceeded the globalTimeout of ${globalTimeout}ms, ${specsLeft} spec file(s) will not be started` +
            (specsLeft > 0 ? `:\n${specsNotStarted.join('\n')}` : '')
        )
        this.#hasExceededGlobalTimeout = true
        this._hasTriggeredExitRoutine = true
        this._schedule.forEach((schedule) => { schedule.specs = [] })
        this.interface?.globalTimeoutTrigger(globalTimeout, specsLeft)

        /**
         * spec files that end from now on report through `_endHandler`, which leaves
         * resolving the run to this method
         */
        const workersEnded = this.#isIdle()
            ? Promise.resolve()
            : new Promise<void>((resolve) => { this.#resolveWorkersEnded = resolve })

        await this.runner?.shutdown()

        /**
         * `shutdown` ends the WebDriver sessions, but a test that does not wait on the
         * browser keeps its worker running. Have the runner interrupt these workers the way
         * ctrl+c does and wait for them to exit before `onComplete` runs. As with ctrl+c, a
         * worker that is not waiting on the browser may exit before its reporters have
         * written a report.
         *
         * A worker that can't be stopped, or an `onWorkerEnd` hook that doesn't return, must
         * not keep the run from ending, as `globalTimeout` exists to reach `onComplete` in time.
         */
        let deadline: ReturnType<typeof setTimeout> | undefined
        const hasStopped = await Promise.race([
            Promise.all([this.runner?.terminateWorkers?.(), workersEnded]).then(() => true),
            new Promise<boolean>((resolve) => { deadline = setTimeout(() => resolve(false), WORKER_TERMINATION_TIMEOUT) })
        ])
        clearTimeout(deadline)
        if (!hasStopped) {
            log.warn(
                `${this._getNumberOfRunningInstances()} worker(s) did not stop within ${WORKER_TERMINATION_TIMEOUT}ms ` +
                'after the globalTimeout, ending the test run without waiting for them'
            )
        }
        this._resolve?.(1)
    }

    /**
     * no worker runs anymore and every `_endHandler` finished its `onWorkerEnd` hooks
     */
    #isIdle() {
        return this._getNumberOfRunningInstances() === 0 && this.#pendingWorkerEnds === 0
    }

    /**
     * after `globalTimeout` elapsed: let the run end once no worker runs anymore and
     * every `_endHandler` finished its `onWorkerEnd` hooks
     */
    #resolveWorkersEndedIfIdle() {
        if (this.#isIdle()) {
            this.#resolveWorkersEnded?.()
        }
    }

    /**
     * Format the specs into an array of objects with files and retries
     */
    private _formatSpecs(capabilities: (Capabilities.RequestedMultiRemoteCapabilities | Capabilities.RequestedStandaloneCapabilities), specFileRetries: number) {
        let caps: WebdriverIO.Capabilities
        if ('alwaysMatch' in capabilities) {
            caps = capabilities.alwaysMatch as WebdriverIO.Capabilities
        } else if (typeof Object.keys(capabilities)[0] === 'object' && 'capabilities' in (capabilities as Capabilities.RequestedMultiRemoteCapabilities)[Object.keys(capabilities)[0]]) {
            caps = {} as WebdriverIO.Capabilities
        } else {
            caps = capabilities as WebdriverIO.Capabilities
        }
        const specs = caps['wdio:specs']
        const excludes = caps['wdio:exclude']
        const files = this.configParser.getSpecs(specs, excludes)

        return files.map((file: string | string[]) => {
            if (typeof file === 'string') {
                return { files: [file], retries: specFileRetries }
            } else if (Array.isArray(file)) {
                return { files: file, retries: specFileRetries }
            }
            log.warn('Unexpected entry in specs that is neither string nor array: ', file)
            // Returning an empty structure to avoid undefined
            return { files: [], retries: specFileRetries }
        })
    }

    /**
     * run multiple single remote tests
     * @return {Boolean} true if all specs have been run and all instances have finished
     */
    private _runSpecs(): boolean {
        /**
         * stop spawning new processes when CTRL+C was triggered
         */
        if (this._hasTriggeredExitRoutine) {
            return true
        }

        const config = this.configParser.getConfig()

        while (this._getNumberOfRunningInstances() < config.maxInstances) {
            const schedulableCaps = this._schedule
                /**
                 * bail if number of errors exceeds allowed
                 */
                .filter((session) => {
                    const filter = typeof config.bail !== 'number' || config.bail < 1 ||
                        config.bail > this._runnerFailed

                    /**
                     * clear number of specs when filter is false
                     */
                    if (!filter) {
                        this._schedule.forEach((t) => { t.specs = [] })
                        return false
                    }

                    /**
                     * make sure complete number of running instances is not higher than general maxInstances number
                     */
                    if (this._getNumberOfRunningInstances() >= config.maxInstances) {
                        return false
                    }

                    /**
                     * make sure the capability has available capacities and still has caps to run
                     */
                    return session.availableInstances > 0 && session.specs.length > 0
                })
                /**
                 * make sure we are running caps with less running instances first
                 */
                .sort((a, b) => a.runningInstances - b.runningInstances)

            /**
             * continue if no capability were schedulable
             */
            if (schedulableCaps.length === 0) {
                break
            }

            const specs = schedulableCaps[0].specs.shift() as NonNullable<WorkerSpecs>
            this._startInstance(
                specs.files,
                schedulableCaps[0].caps as Capabilities.ResolvedTestrunnerCapabilities,
                schedulableCaps[0].cid,
                specs.rid,
                specs.retries
            )
            schedulableCaps[0].availableInstances--
            schedulableCaps[0].runningInstances++
        }

        return this._getNumberOfRunningInstances() === 0 && this._getNumberOfSpecsLeft() === 0
    }

    /**
     * gets number of all running instances
     * @return {number} number of running instances
     */
    private _getNumberOfRunningInstances(): number {
        return this._schedule.map((a) => a.runningInstances).reduce((a, b) => a + b)
    }

    /**
     * get number of total specs left to complete whole suites
     * @return {number} specs left to complete suite
     */
    private _getNumberOfSpecsLeft(): number {
        return this._schedule.map((a) => a.specs.length).reduce((a, b) => a + b)
    }

    /**
     * Start instance in a child process.
     * @param  {Array} specs  Specs to run
     * @param  {number} cid  Capabilities ID
     * @param  {string} rid  Runner ID override
     * @param  {number} retries  Number of retries remaining
     */
    private async _startInstance(
        specs: string[],
        caps: Capabilities.ResolvedTestrunnerCapabilities,
        cid: number,
        rid: string | undefined,
        retries: number
    ) {
        if (!this.runner || !this.interface) {
            throw new Error('Internal Error: no runner initialized, call run() first')
        }

        const config = this.configParser.getConfig()

        // wait before retrying the spec file, first attempts start with retries=-1 ("unknown") and must not wait
        if (typeof config.specFileRetriesDelay === 'number' && config.specFileRetries > 0 && !this._isWatchMode && retries >= 0) {
            await sleep(config.specFileRetriesDelay * 1000)
        }

        // Retried tests receive the cid of the failing test as rid
        // so they can run with the same cid of the failing test.
        const runnerId = rid || this._getRunnerId(cid)
        const processNumber = this._runnerStarted + 1

        // process.debugPort defaults to 5858 and is set even when process
        // is not being debugged.
        const debugArgs = []
        let debugType
        let debugHost = ''
        const debugPort = process.debugPort
        for (const arg of process.execArgv) {
            const debugArgs = arg.match('--(debug|inspect)(?:-brk)?(?:=(.*):)?')
            if (debugArgs) {
                const [, type, host] = debugArgs
                if (type) {
                    debugType = type
                }
                if (host) {
                    debugHost = `${host}:`
                }
            }
        }

        if (debugType) {
            debugArgs.push(`--${debugType}=${debugHost}${(debugPort + processNumber)}`)
        }

        // if you would like to add --debug-brk, use a different port, etc...
        const capExecArgs = [...(config.execArgv || [])]
        const profilingArgs: string[] = []
        const enableCpuProf = Boolean(this._args.cpuProf || config.cpuProf)
        const enableHeapProf = Boolean(this._args.heapProf || config.heapProf)
        const profileOutputDir = config.profileOutputDir || './profiles'

        if (enableCpuProf || enableHeapProf) {
            try {
                await fs.mkdir(profileOutputDir, { recursive: true })
            } catch (err) {
                log.warn(`Failed to create profiling output directory "${profileOutputDir}": ${(err as Error).message}`)
            }

            if (!this._hasLoggedProfiling) {
                const enabled = [
                    enableCpuProf ? 'CPU' : undefined,
                    enableHeapProf ? 'Heap' : undefined
                ].filter(Boolean).join(' + ')
                log.info(`Profiling enabled (${enabled}). Output: ${profileOutputDir}`)
                this._hasLoggedProfiling = true
            }
        }

        const hasExecArg = (argPrefix: string) => capExecArgs.some((arg) => (
            arg === `--${argPrefix}` || arg.startsWith(`--${argPrefix}=`)
        ))

        if (enableCpuProf) {
            if (!hasExecArg('cpu-prof')) {
                profilingArgs.push('--cpu-prof')
            }
            if (!hasExecArg('cpu-prof-dir')) {
                profilingArgs.push(`--cpu-prof-dir=${profileOutputDir}`)
            }
        }

        if (enableHeapProf) {
            if (!hasExecArg('heap-prof')) {
                profilingArgs.push('--heap-prof')
            }
            if (!hasExecArg('heap-prof-dir')) {
                profilingArgs.push(`--heap-prof-dir=${profileOutputDir}`)
            }
        }

        capExecArgs.push(...profilingArgs)

        // The default value for child.fork execArgs is process.execArgs,
        // so continue to use this unless another value is specified in config.
        const defaultArgs = (capExecArgs.length) ? process.execArgv : []

        // If an arg appears multiple times the last occurrence is used
        const execArgv = [...defaultArgs, ...debugArgs, ...capExecArgs]

        // bump up worker count
        this._runnerStarted++

        // Prepare to pass different capability objects for each worker
        const workerCaps = structuredClone(caps)

        // run worker hook to allow modify runtime and capabilities of a specific worker
        log.info('Run onWorkerStart hook')
        await runLauncherHook(config.onWorkerStart, runnerId, workerCaps, specs, this._args, execArgv)
            .catch((error) => this._workerHookError(error))
        await runServiceHook(this._launcher!, 'onWorkerStart', runnerId, workerCaps, specs, this._args, execArgv)
            .catch((error) => this._workerHookError(error))

        /**
         * `globalTimeout` elapsed while this start waited for the retry delay or the
         * `onWorkerStart` hooks; the worker is not running yet, so give its slot back
         */
        if (this.#hasExceededGlobalTimeout) {
            log.info(`Not starting worker ${runnerId}, the test run exceeded its globalTimeout`)
            this._schedule[cid].availableInstances++
            this._schedule[cid].runningInstances--
            this.#resolveWorkersEndedIfIdle()
            return
        }

        // prefer launcher settings in capabilities over general launcher
        const worker = await this.runner.run({
            cid: runnerId,
            command: 'run',
            configFile: this._configFilePath,
            args: {
                ...this._args,
                /**
                 * Pass on user and key values to ensure they are available in the worker process when using
                 * environment variables that were locally exported but not part of the environment.
                 */
                user: config.user,
                key: config.key
            },
            caps: workerCaps,
            specs,
            execArgv,
            retries
        })
        worker.on('message', this.interface.onMessage.bind(this.interface))
        worker.on('error', this.interface.onMessage.bind(this.interface))
        worker.on('exit', (code) => {
            if (!this.configParser.getConfig().groupLogsByTestSpec) {
                return
            }
            if (code.exitCode === 0) {
                console.log(WORKER_GROUPLOGS_MESSAGES.normalExit(code.cid))
            } else {
                console.log(WORKER_GROUPLOGS_MESSAGES.exitWithError(code.cid))
            }
            worker.logsAggregator.forEach((logLine) => {
                console.log(logLine.replace(new RegExp('\\n$'), ''))
            })
        })
        worker.on('exit', this._endHandler.bind(this))
    }

    private _workerHookError(error: HookError) {
        if (!this.interface) {
            throw new Error('Internal Error: no interface initialized, call run() first')
        }

        this.interface.logHookError(error)
        if (this._resolve) {
            this._resolve(1)
        }
    }

    /**
     * generates a runner id
     * @param  {number} cid capability id (unique identifier for a capability)
     * @return {String}     runner id (combination of cid and test id e.g. 0a, 0b, 1a, 1b ...)
     */
    private _getRunnerId(cid: number): string {
        if (!this._rid[cid]) {
            this._rid[cid] = 0
        }
        return `${cid}-${this._rid[cid]++}`
    }

    /**
     * Close test runner process once all child processes have exited
     * @param  {number} cid       Capabilities ID
     * @param  {number} exitCode  exit code of child process
     * @param  {Array} specs      Specs that were run
     * @param  {number} retries   Number or retries remaining
     * @param  {string} signal    signal that terminated the worker, if any
     */
    private _endHandler(message: EndMessage): Promise<void> {
        const promise: Promise<void> = this.#handleWorkerEnd(message).finally(() => {
            this.#pendingEndHandlers.delete(promise)
        })
        this.#pendingEndHandlers.add(promise)
        return promise
    }

    async #handleWorkerEnd({ cid: rid, exitCode, specs, retries, signal }: EndMessage): Promise<void> {
        const passed = this._isWatchModeHalted() || exitCode === 0

        /**
         * a spec file that was stopped by `globalTimeout` is not run again, so it has failed
         */
        const isStopped = this.#hasExceededGlobalTimeout

        if (!passed && retries > 0 && !isStopped) {
            // Default is true, so test for false explicitly
            const requeue = this.configParser.getConfig().specFileRetriesDeferred ? 'push' : 'unshift'
            this._schedule[parseInt(rid, 10)].specs[requeue]({ files: specs, retries: retries - 1, rid })
        } else {
            this._exitCode = this._isWatchModeHalted() ? 0 : this._exitCode || exitCode
            this._runnerFailed += !passed ? 1 : 0
        }

        /**
         * avoid emitting job:end if watch mode has been stopped by user
         */
        if (!this._isWatchModeHalted() && this.interface) {
            this.interface.emit('job:end', { cid: rid, passed, retries, ...(isStopped ? { willRetry: false } : {}) })
        }

        /**
         * Update schedule now this process has ended
         * get cid (capability id) from rid (runner id)
         */
        const cid = parseInt(rid, 10)

        this._schedule[cid].availableInstances++
        this._schedule[cid].runningInstances--

        log.info('Run onWorkerEnd hook')
        const config = this.configParser.getConfig()
        /**
         * the instance no longer counts as running, but a run stopped by `globalTimeout`
         * must still wait for its `onWorkerEnd` hooks before `onComplete`
         */
        this.#pendingWorkerEnds++
        try {
            await runLauncherHook(config.onWorkerEnd, rid, exitCode, specs, retries, signal)
                .catch((error) => this._workerHookError(error))
            await runServiceHook(this._launcher!, 'onWorkerEnd', rid, exitCode, specs, retries, signal)
                .catch((error) => this._workerHookError(error))
        } finally {
            this.#pendingWorkerEnds--
        }

        /**
         * do nothing if
         * - there are specs to be executed
         * - we are running watch mode
         */
        const shouldRunSpecs = this._runSpecs()
        const inWatchMode = this._isWatchMode && !this._hasTriggeredExitRoutine
        if (!shouldRunSpecs || inWatchMode) {
            /**
             * print reporter results when in watch mode
             */
            if (inWatchMode) {
                this.interface?.finalise()
            }

            return
        }

        /**
         * a run stopped by `globalTimeout` resolves once all workers have ended
         */
        if (this.#hasExceededGlobalTimeout) {
            this.#resolveWorkersEndedIfIdle()
            return
        }

        if (this._resolve) {
            this._resolve(passed ? this._exitCode : 1)
        }
    }

    async #waitForPendingEndHandlers(): Promise<void> {
        while (this.#pendingEndHandlers.size > 0) {
            await Promise.allSettled([...this.#pendingEndHandlers])
        }
    }

    /**
     * We need exitHandler to catch SIGINT / SIGTERM / SIGBREAK events.
     * Make sure all started selenium sessions get closed properly and launcher
     * `onComplete` hooks finish before exiting so services (such as local
     * tunnels or daemons started in `onPrepare`) do not leave orphan processes.
     */
    private _exitHandler(callback?: (value: boolean) => void): void | Promise<void> {
        this.#frameworkAbort.abort()
        if (!callback || !this.runner) {
            return
        }

        if (this._hasTriggeredExitRoutine) {
            if (this.#cleanupPromise) {
                return this.#cleanupPromise.then(() => callback(true))
            }
            return callback(true)
        }

        this._hasTriggeredExitRoutine = true
        this.#wasInterrupted = true
        clearTimeout(this.#globalTimeoutTimer)
        this.interface?.sigintTrigger()

        const shutdown = async (): Promise<boolean> => {
            let shutdownResult = true
            try {
                shutdownResult = await this.#shutdownRunner(true)
            } catch (err) {
                log.error('Failed to shut down runner during exit:', err)
                shutdownResult = false
            }

            await this.#waitForPendingEndHandlers()

            if (this.#onPreparePromise) {
                await this.#onPreparePromise.then(() => undefined, () => undefined)
            }

            if (this.#hasStartedOnPrepare && this.#runConfig && this.#runCaps) {
                const hookExitCode = this._isWatchMode ? this._exitCode : (this._exitCode || 1)
                try {
                    await this.#runOnCompleteHook(this.#runConfig, this.#runCaps, hookExitCode)
                } catch (err) {
                    log.error('Error in onComplete hook during exit:', err)
                }
            }

            await this.#disposeRunner()
            return shutdownResult
        }

        const cleanupPromise = shutdown().then((result) => {
            if (this.#cleanupPromise === cleanupPromise) {
                this.#cleanupPromise = undefined
            }
            callback(result)
        })
        this.#cleanupPromise = cleanupPromise
        return cleanupPromise
    }

    /**
     * returns true if user stopped watch mode, ex with ctrl+c
     * @returns {boolean}
     */
    private _isWatchModeHalted(): boolean {
        return this._isWatchMode && this._hasTriggeredExitRoutine
    }
}

export default Launcher
