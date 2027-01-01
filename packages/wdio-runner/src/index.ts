/* eslint-disable @typescript-eslint/no-explicit-any */
import { EventEmitter } from 'node:events'
import util from 'node:util'

import logger from '@wdio/logger'
import { initializeWorkerService, initializePlugin, executeHooksWithArgs, sleep, specFilePath, TimingTracker } from '@wdio/utils'
import { ConfigParser } from '@wdio/config/node'
import { _setGlobal } from '@wdio/globals'
import { expect, setDefaultOptions, getDefaultOptions, wdioCustomMatchers, SnapshotService, SoftAssertionService } from 'expect-webdriverio'
import WebDriver from 'webdriver'
import { attach, PARALLEL_CONTEXT_STORE_KEY, type AttachOptions } from 'webdriverio'
import type { Browser, Selector } from 'webdriverio'
import type { Options, Capabilities, CustomCommands } from '@wdio/types'

import BrowserFramework from './browser.js'
import BaseReporter from './reporter.js'
import { sendToParent } from './ipc.js'
import { initializeInstance, getInstancesData, type InstanceSessionData } from './utils.js'
import type {
    BeforeArgs, AfterArgs, BeforeSessionArgs, AfterSessionArgs, RunParams,
    TestFramework, SessionStartedMessage, SessionEndedMessage, SnapshotResultMessage,
    WorkerTimingsMessage, CustomStubCommand
} from './types.js'

const log = logger('@wdio/runner')

function getContextIdPayload(browser: WebdriverIO.Browser) {
    const store = (browser as unknown as Record<string, { getStore?: () => unknown } | undefined>)[PARALLEL_CONTEXT_STORE_KEY]
    const contextId = store?.getStore?.()
    return typeof contextId === 'string' ? { contextId } : {}
}

/**
 * Jasmine and Cucumber keep no error listener after their run: without one, Node ends the worker
 * on a late error (e.g. a command without await in the last hook) before the reports are written
 */
let lateErrorHandler: ((err: unknown, origin: NodeJS.UncaughtExceptionOrigin) => void) | undefined
function onLateError (err: unknown, origin: NodeJS.UncaughtExceptionOrigin) {
    if (hasFrameworkListener()) {
        return
    }
    // without the parent, the report itself fails (`process.send`) and comes back here: end the worker, as without this listener (Node exits with code 7)
    if (process.connected === false) {
        throw err
    }
    lateErrorHandler?.(err, origin)
}

/**
 * a listener other than this one handles the error (Node's domain module adds one that handles nothing)
 */
function hasFrameworkListener () {
    return process.listeners('uncaughtException').some((listener) => (
        listener !== onLateError && listener.name !== 'domainUncaughtExceptionClear'
    ))
}

/**
 * this runs in an error listener, so a URL that names no path must not throw
 */
function toPath (spec: string) {
    try {
        return specFilePath(spec)
    } catch {
        return spec
    }
}

const LATE_REJECTION_TIMEOUT = 60_000
// more messages add no information, and a report that fails again would feed a loop
const LATE_ERROR_REPORT_LIMIT = 10
const CLOSE_SESSION_TIMEOUT = 5_000
/** how long the worker waits for its log file to be written before it exits */
const LOG_FLUSH_TIMEOUT = 5_000

export default class Runner extends EventEmitter {
    private _browser?: WebdriverIO.Browser | WebdriverIO.MultiRemoteBrowser
    private _configParser?: ConfigParser
    private _sigintWasCalled = false
    private _isMultiRemote = false
    private _specFileRetryAttempts = 0

    private _reporter?: BaseReporter
    private _framework?: TestFramework
    private _config?: WebdriverIO.Config
    private _cid?: string
    private _specs?: string[]
    private _caps?: Capabilities.RequestedStandaloneCapabilities | Capabilities.RequestedMultiRemoteCapabilities
    private _sessionInitError?: Error
    private _timingTracker?: TimingTracker
    private _lateErrors = 0
    private _lateRejectionSince = 0
    private _lateRejectionTimer?: NodeJS.Timeout
    private _shutdownStarted = false
    private _endWorkerRun?: Promise<number>
    private _frameworkFailures = 0
    private _testsStarted = false
    private _sessionStarting = false
    private _runnerStarted = false
    private _watch = false
    private _sessionReported = false
    private _closingSessions?: Promise<void>
    private _retries = 0

    private _onLateError = (err: unknown, origin: NodeJS.UncaughtExceptionOrigin) => {
        const uncaught = origin !== 'unhandledRejection'
        // before the tests there is no report to keep, and the run would go on (session, hooks): end as without this listener
        if (uncaught && !this._testsStarted) {
            throw err
        }
        this._lateErrors++
        if (this._lateErrors <= LATE_ERROR_REPORT_LIMIT) {
            const kind = uncaught
                ? 'Uncaught error that no test reports, for example of a timer that throws in a hook'
                : 'Unhandled promise rejection that no test reports, for example of a command without await in the last hook'
            this.#reportLateError(`${kind} (${this.#lateErrorPlace()}): ${err instanceof Error ? err.stack || err.message : util.inspect(err)}`)
        }
        if (uncaught) {
            // the state of the process can be broken after an uncaught exception, so do not go on with the run
            void this.#startEndWorker()
            return
        }
        this.#watchLateRejection()
    }

    /**
     * the stack of a command has no test line, so name where the error comes from
     */
    #lateErrorPlace () {
        const specs = (this._specs ?? []).map(toPath)
        const last = this._reporter?.lastEndedTitle
        return `spec file: ${specs.join(', ')}${last ? `, last test or hook: "${last}"` : ''}`
    }

    #reportLateError (message: string) {
        log.error(message)
        this.emit('error', new Error(message))
    }

    /**
     * A hook can wait for the rejected promise and never end: end the worker when no framework
     * runs user code and no reporter event came for a while
     */
    #watchLateRejection () {
        if (this._lateRejectionTimer || this._shutdownStarted) {
            return
        }
        this._lateRejectionSince = Date.now()
        const check = () => {
            const idle = Date.now() - Math.max(this._lateRejectionSince, this._reporter?.lastEventTime ?? 0)
            if (hasFrameworkListener() || this._sessionStarting || idle < LATE_REJECTION_TIMEOUT) {
                this._lateRejectionTimer = setTimeout(check, Math.max(LATE_REJECTION_TIMEOUT - idle, 1_000)).unref()
                return
            }
            this.#reportLateError(
                `The worker did not finish ${LATE_REJECTION_TIMEOUT / 1000}s after an unhandled rejection that no test reports: ` +
                'a hook can wait for the rejected promise. The worker ends now.'
            )
            void this.#startEndWorker()
        }
        this._lateRejectionTimer = setTimeout(check, LATE_REJECTION_TIMEOUT).unref()
    }

    /**
     * once per run; `run()` waits for it at its next step instead of going on
     */
    #startEndWorker () {
        this._endWorkerRun ??= this.#endWorker()
        return this._endWorkerRun
    }

    /**
     * end the worker with its reports; closing the session can be what does not answer
     */
    async #endWorker () {
        if (this._shutdownStarted) {
            return 1
        }
        // watch mode keeps the session for the next run, as `run()` does, once the parent knows it
        if (!(this._watch && this._sessionReported) && this.#hasSessions()) {
            await Promise.race([this.#closeSessions(), sleep(CLOSE_SESSION_TIMEOUT)])
        }
        // no reporter yet (e.g. a service fails before the session): there is no report to write
        if (!this._reporter) {
            this._shutdownStarted = true
            await this.#flushLog()
            this.emit('exit', 1)
            return 1
        }
        // before `runner:start` (e.g. in the `before` hook) the reporters need it to write `runner:end`
        return this._shutdown(this._frameworkFailures, this._retries, !this._runnerStarted)
    }

    /**
     * run test suite
     * @param  {string}    cid            worker id (e.g. `0-0`)
     * @param  {Object}    args           config arguments passed into worker process
     * @param  {string[]}  specs          list of spec files to run
     * @param  {Object}    caps           capabilities to run session with
     * @param  {string}    configFile      path to config file to get config from
     * @param  {number}    retries        number of retries remaining
     * @return {Promise}                  resolves in number of failures for testrun
     */
    async run({ cid, args, specs, caps, configFile, retries }: RunParams) {
        this._sessionInitError = undefined
        this._lateErrors = 0
        this._shutdownStarted = false
        this._endWorkerRun = undefined
        this._frameworkFailures = 0
        this._testsStarted = false
        this._runnerStarted = false
        this._watch = Boolean(args.watch)
        // a watch rerun attaches to the session(s) that the parent already saved
        this._sessionReported = Boolean((args as { sessionId?: string }).sessionId || (args as { instances?: object }).instances)
        this._closingSessions = undefined
        this._retries = retries
        clearTimeout(this._lateRejectionTimer)
        this._lateRejectionTimer = undefined
        this._configParser = new ConfigParser(configFile, args)
        this._cid = cid
        this._specs = specs

        /**
         * add config file
         */
        try {
            await this._configParser.initialize(args)
        } catch (err: any) {
            log.error(`Failed to read config file: ${err.stack}`)
            return this._shutdown(1, retries, true)
        }

        this._config = this._configParser.getConfig()
        lateErrorHandler = this._onLateError
        // the browser runner ends the worker itself on a failed state check, through an unhandled rejection
        const runnerName = Array.isArray(this._config.runner) ? this._config.runner[0] : this._config.runner
        if (runnerName !== 'browser' && !process.listeners('uncaughtException').includes(onLateError)) {
            process.on('uncaughtException', onLateError)
        }
        if (args.debug === 'agent') {
            const { applyDebugAgentTimeouts } = await import('@wdio/session')
            applyDebugAgentTimeouts(this._config)
        }

        /**
         * Track setup / execution / teardown wall-clock for the worker.
         * CPU and Heap profiling is handled natively by Node.js via execArgv flags.
         */
        this._timingTracker = new TimingTracker()
        this._timingTracker.markTiming('setupStart')

        logger.setLogLevelsConfig(this._config.logLevels, this._config.logLevel)
        if (this._config.maskingPatterns) {
            logger.setMaskingPatterns(this._config.maskingPatterns)
        }

        const capabilities = this._configParser.getCapabilities()
        const isMultiRemote = this._isMultiRemote = !Array.isArray(capabilities) ||
            (Object.values(caps).length > 0 && Object.values(caps).every(c => typeof c === 'object' && c.capabilities))

        /**
         * add built-in services
         */
        const softAssertionService = new SoftAssertionService({
            autoAssertOnTestEnd: this._config.autoAssertOnTestEnd ?? true
        })

        const snapshotService = SnapshotService.initiate({
            updateState: this._config.updateSnapshots,
            resolveSnapshotPath: this._config.resolveSnapshotPath
        })
        this._configParser.addService(softAssertionService)
        this._configParser.addService(snapshotService)
        this._caps = this._isMultiRemote
            /**
             * Filter driver instances based on 'wdio:exclude' capability and allow
             * user to exclude them if not needed for given spec file
             */
            ? Object.entries(caps).reduce((filteredCaps, [browserName, browserCaps]) => {
                const ex = browserCaps.capabilities['wdio:exclude']
                if (ex) {
                    const sp = this._configParser?.getInstanceSpecs(specs, ex)
                    if (sp && sp.length === 0) {
                        return filteredCaps
                    }
                }
                filteredCaps[browserName] = browserCaps
                return filteredCaps
            }, {} as Capabilities.RequestedMultiRemoteCapabilities)
            : caps

        /**
         * create `browser` stub only if `specFiltering` feature is enabled
         */
        let browser = await this._startSession({
            ...this._config,
            automationProtocol: './protocol-stub.js'
        }, this._caps)

        /**
         * run `beforeSession` command before framework and browser are initiated
         */
        ;(await initializeWorkerService(
            this._config as WebdriverIO.Config,
            this._caps as WebdriverIO.Capabilities,
            args.ignoredWorkerServices
        )).map(this._configParser.addService.bind(this._configParser))

        const beforeSessionParams: BeforeSessionArgs = [this._config, this._caps, this._specs, this._cid]
        await executeHooksWithArgs('beforeSession', this._config.beforeSession, beforeSessionParams)
        // the worker ends already (the watchdog, while this hook waited): do not start a session
        if (this._endWorkerRun) {
            return this._endWorkerRun
        }
        this._specFileRetryAttempts = (this._config.specFileRetries || 0) - (retries || 0)

        this._reporter = new BaseReporter(this._config, this._cid, { ...this._caps })
        await this._reporter.initReporters()

        /**
         * initialize framework
         */
        this._framework = await this.#initFramework(cid, this._config, this._caps, this._reporter, specs)
        /**
         * `specFileRetries` is sent along so the worker can resolve its retry budget
         * before the session is requested — it reflects `beforeSession` overrides as
         * `this._specFileRetryAttempts` is computed after the hook ran. If only sent
         * with `sessionStarted`, a failed session start would leave the budget
         * unresolved and the spec file would never be retried.
         */
        process.send!({ name: 'testFrameworkInit', content: { cid, caps: this._caps, specs, hasTests: this._framework.hasTests() }, specFileRetries: this._specFileRetryAttempts })
        if (!this._framework.hasTests()) {
            return this._shutdown(0, retries, true)
        }

        // a session start can wait long in a grid queue: the watchdog must not end the worker meanwhile, or the session leaks
        this._sessionStarting = true
        try {
            browser = await this._initSession(this._config, this._caps)
        } finally {
            this._sessionStarting = false
            this._lateRejectionSince = Date.now()
        }

        /**
         * return if session initialization failed
         */
        if (!browser) {
            const afterArgs: AfterArgs = [1, this._caps, this._specs]
            await executeHooksWithArgs('after', this._config.after as Function, afterArgs)
            await this.endSession()
            return this._shutdown(1, retries, true)
        }

        if (args.debug === 'agent' && !isMultiRemote) {
            const { enableDebugAgent } = await import('@wdio/session')
            enableDebugAgent({ browser: browser as WebdriverIO.Browser, cid, specs })
        }

        this._reporter.caps = browser.capabilities
        this._reporter.setContextIdResolver(() => (getContextIdPayload(browser as WebdriverIO.Browser) as { contextId?: string }).contextId)

        const beforeArgs: BeforeArgs = [this._caps, this._specs, browser]
        await executeHooksWithArgs('before', this._config.before, beforeArgs)
        // the watchdog ended the worker while this hook waited for a rejected promise: do not start the tests
        if (this._endWorkerRun) {
            return this._endWorkerRun
        }

        /**
         * kill session of SIGINT signal showed up while trying to
         * get a session ID
         */
        if (this._sigintWasCalled) {
            log.info('SIGINT signal detected while starting session, shutting down...')
            await this.endSession()
            return this._shutdown(0, retries, true)
        }

        /**
         * initialization successful, send start message
         */
        const multiRemoteBrowser = browser as unknown as WebdriverIO.MultiRemoteBrowser
        this._reporter.emit('runner:start', {
            cid,
            specs,
            config: browser.options,
            isMultiRemote,
            instanceOptions: isMultiRemote
                ? multiRemoteBrowser.instances.reduce((prev: any, browserName: string) => {
                    prev[multiRemoteBrowser.getInstance(browserName).sessionId] = multiRemoteBrowser.getInstance(browserName).options as Options.WebdriverIO
                    return prev
                }, {} as Record<string, Options.WebdriverIO>)
                : {
                    [browser.sessionId]: browser.options
                },
            sessionId: browser.sessionId,
            capabilities: isMultiRemote
                ? multiRemoteBrowser.instances.reduce((caps: any, browserName: string) => {
                    caps[browserName] = multiRemoteBrowser.getInstance(browserName).capabilities
                    caps[browserName].sessionId = multiRemoteBrowser.getInstance(browserName).sessionId
                    return caps
                }, {} as Capabilities.RequestedMultiRemoteCapabilities)
                : { ...browser.capabilities, sessionId: browser.sessionId },
            retry: this._specFileRetryAttempts
        } as Options.RunnerStart)
        this._runnerStarted = true

        this.#reportSession(browser, isMultiRemote)
        this._sessionReported = true

        /**
         * Mark setup phase complete, execution phase start
         */
        this._timingTracker?.markTiming('setupEnd')
        this._timingTracker?.markTiming('executionStart')

        /**
         * kick off tests in framework
         */
        let failures = 0
        try {
            if (!this._isMultiRemote) {
                this._framework.setBrowser?.(browser as WebdriverIO.Browser)
            }
            this._testsStarted = true
            failures = await this._framework.run()
        } catch (err: any) {
            log.error(err)
            this.emit('error', err)
            failures = 1
        }
        this._frameworkFailures = failures

        /**
         * Mark execution phase complete, teardown phase start
         */
        this._timingTracker?.markTiming('executionEnd')
        this._timingTracker?.markTiming('teardownStart')

        /**
         * in watch mode we don't close the session and leave current page opened
         */
        if (!args.watch && !this._endWorkerRun) {
            await this.endSession()
        }
        if (this._endWorkerRun) {
            return this._endWorkerRun
        }

        /**
         * send snapshot result upstream; `waitForSync` in `_shutdown` waits until the launcher got it
         */
        sendToParent(<SnapshotResultMessage>{
            origin: 'worker',
            name: 'snapshot',
            content: snapshotService.results
        })

        return this._shutdown(failures, retries)
    }

    async #initFramework (
        cid: string,
        config: WebdriverIO.Config,
        capabilities: Capabilities.RequestedStandaloneCapabilities | Capabilities.RequestedMultiRemoteCapabilities,
        reporter: BaseReporter,
        specs: string[]
    ): Promise<TestFramework> {
        const runner = Array.isArray(config.runner) ? config.runner[0] : config.runner

        /**
         * initialize framework adapter when running remote browser tests
         */
        if (runner === 'local') {
            const framework = (await initializePlugin(config.framework as string, 'framework')).default as unknown as TestFramework
            const frameworkInstance = await framework.init(cid, config, specs, capabilities, reporter)
            if (frameworkInstance.setupExpect) {
                await frameworkInstance.setupExpect(expect, wdioCustomMatchers, getDefaultOptions)
            }
            return frameworkInstance
        }

        /**
         * for embedded browser tests the `@wdio/browser-runner` already has the environment
         * setup so we can just run through the tests
         */
        if (runner === 'browser') {
            return BrowserFramework.init(cid, config, specs, capabilities, reporter)
        }

        throw new Error(`Unknown runner "${runner}"`)
    }

    /**
     * init protocol session
     * @param  {object}  config        configuration of sessions
     * @param  {Object}  caps          desired capabilities of session
     * @param  {Object}  browserStub   stubbed `browser` object with only capabilities, config and env flags
     * @return {Promise}               resolves with browser object or null if session couldn't get established
     */
    private async _initSession (
        config: WebdriverIO.Config,
        caps: Capabilities.RequestedStandaloneCapabilities | Capabilities.RequestedMultiRemoteCapabilities
    ) {
        const browser = await this._startSession(config, caps) as WebdriverIO.Browser

        // return null if session couldn't get established
        if (!browser) {
            return
        }

        /**
         * register global helper method to fetch elements
         */
        _setGlobal('$', (...args: Parameters<WebdriverIO.Browser['$']>) => browser.$(...args), config.injectGlobals)
        _setGlobal('$$', (selector: Selector) => browser.$$(selector), config.injectGlobals)

        /**
         * register command event
         */
        browser.on('command', (command: any) => this._reporter?.emit(
            'client:beforeCommand',
            Object.assign(command, { sessionId: browser.sessionId }, getContextIdPayload(browser))
        ))

        /**
         * register result event
         */
        browser.on('result', (result: any) => this._reporter?.emit(
            'client:afterCommand',
            Object.assign(result, { sessionId: browser.sessionId }, getContextIdPayload(browser))
        ))

        return browser
    }

    /**
     * start protocol session
     * @param  {object}  config        configuration of sessions
     * @param  {Object}  caps          desired capabilities of session
     * @return {Promise}               resolves with browser object or null if session couldn't get established
     */
    private async _startSession (
        config: WebdriverIO.Config,
        caps: Capabilities.RequestedStandaloneCapabilities | Capabilities.RequestedMultiRemoteCapabilities
    ) {
        try {
            /**
             * get all custom or overwritten commands users tried to register before the
             * test started, e.g. after all imports
             */
            const customStubCommands: CustomStubCommand[] = (this._browser as any | undefined)?.customCommands || []
            const overwrittenCommands: [any, (...args: any[]) => any, CustomCommands.CustomCommandOptions<boolean>][] = (this._browser as any | undefined)?.overwrittenCommands || []

            const browser = await initializeInstance(config, caps, this._isMultiRemote)
            this._browser = browser
            _setGlobal('browser', this._browser, config.injectGlobals)
            _setGlobal('driver', this._browser, config.injectGlobals)

            /**
             * for Jasmine we extend the Jasmine matchers instead of injecting the assertion
             * library ourselves
             */
            if (config.framework !== 'jasmine') {
                _setGlobal('expect', expect, config.injectGlobals)
            }

            /**
             * re-assign previously registered custom commands to the actual instance.
             * Casting to Browser since union & generic types cause too much issues with type inference and overload resolution
             */
            const commandTarget: Browser = browser as unknown as Browser
            for (const [name, func, options] of customStubCommands) {
                commandTarget.addCommand(name, func, options)
            }
            for (const params of overwrittenCommands) {
                browser.overwriteCommand(...params)
            }

            /**
             * import and set options for `expect-webdriverio` assertion lib once
             * the browser was initiated
             */
            setDefaultOptions({
                wait: config.waitforTimeout, // ms to wait for expectation to succeed
                interval: config.waitforInterval, // interval between attempts
                beforeAssertion: async (params) => {
                    await Promise.all([
                        this._reporter?.emit('client:beforeAssertion', { ...params, sessionId: (this._browser as WebdriverIO.Browser)?.sessionId }),
                        executeHooksWithArgs('beforeAssertion', config.beforeAssertion, [params])
                    ])
                },
                afterAssertion: async (params) => {
                    await Promise.all([
                        this._reporter?.emit('client:afterAssertion', { ...params, sessionId: (this._browser as WebdriverIO.Browser)?.sessionId }),
                        executeHooksWithArgs('afterAssertion', config.afterAssertion, [params])
                    ])
                }
            })

            /**
             * attach browser to `multiRemoteBrowser` so user have better typing support
             */
            if (this._isMultiRemote) {
                _setGlobal('multiRemoteBrowser', this._browser, config.injectGlobals)
            }
        } catch (error: any) {
            log.error(error)
            this._sessionInitError = error
            return
        }

        this._sessionInitError = undefined
        return this._browser
    }

    /**
     * kill worker session
     */
    private async _shutdown (
        failures: number,
        retries: number,
        initiationFailed = false
    ) {
        // Node reports an unhandled rejection after the current task: let the one of the last hook arrive
        await new Promise((resolve) => setImmediate(resolve))
        if (this._shutdownStarted) {
            return failures
        }
        this._shutdownStarted = true
        clearTimeout(this._lateRejectionTimer)
        const hiddenLateErrors = this._lateErrors - LATE_ERROR_REPORT_LIMIT
        if (hiddenLateErrors > 0) {
            this.#reportLateError(`${hiddenLateErrors} more late errors that no test reports were not shown`)
        }
        const lateErrors = this._lateErrors
        failures += lateErrors

        /**
         * Mark teardown phase complete and log timing metrics
         * Note: CPU and Heap profiles are generated by Node.js automatically
         * when the worker process exits (via --cpu-prof / --heap-prof flags)
         */
        this._timingTracker?.markTiming('teardownEnd')

        if (this._timingTracker) {
            const timings = this._timingTracker.getTimings()
            // `waitForSync` below waits until the launcher got it
            sendToParent(<WorkerTimingsMessage>{
                origin: 'worker',
                name: 'workerTimings',
                cid: this._cid,
                content: timings
            })

            if (this._config?.cpuProf || this._config?.heapProf) {
                const output = this._timingTracker.formatTimingOutput()
                if (output) {
                    log.info(output)
                }
            }
        }

        /**
         * In case of initialization failed, the sessionId is undefined and the runner:start is not triggered.
         * So, to be able to perform the runner:end into the reporters, we need to launch the runner:start just before the runner:end.
         */
        if (this._reporter && initiationFailed) {
            this._reporter.emit('runner:start', {
                cid: this._cid,
                specs: this._specs,
                config: this._config,
                isMultiRemote: this._isMultiRemote,
                instanceOptions: {},
                capabilities: this._caps,
                retry: this._specFileRetryAttempts
            })
        }

        // a reloadSession during the run changed the session the parent saved at its start
        if (this._watch && this._sessionReported && this.#hasSessions()) {
            this.#reportSession(this._browser as WebdriverIO.Browser, this._isMultiRemote)
        }

        this._reporter!.emit('runner:end', {
            failures,
            cid: this._cid,
            retries,
            ...(this._sessionInitError instanceof Error ? { error: this._sessionInitError.message } : {})
        } as Options.RunnerEnd)
        try {
            await this._reporter!.waitForSync()
        } catch (err: any) {
            log.error(err)
        }
        // Node reports an unhandled rejection after the current task: let the one of a reporter arrive, e.g. of an `onRunnerEnd` that rejects
        await new Promise((resolve) => setImmediate(resolve))
        // a late error can also come while the reporters write
        failures += this._lateErrors - lateErrors
        await this.#flushLog()
        this.emit('exit', failures === 0 ? 0 : 1)
        return failures
    }

    /**
     * With `outputDir` the logger writes to a file stream, and `process.exit()` drops what the
     * stream still holds, e.g. the log lines of the last hook, the last command or the reporter
     * sync. Wait until they are written, but not for a stream that does not answer.
     */
    async #flushLog () {
        let timer: NodeJS.Timeout | undefined
        await Promise.race([
            Promise.resolve(logger.waitForBuffer()).catch(() => {}),
            new Promise((resolve) => { timer = setTimeout(resolve, LOG_FLUSH_TIMEOUT) })
        ])
        clearTimeout(timer)
    }

    /**
     * end WebDriver session, a config object can be applied if object has changed
     * within a hook by the user
     */
    async endSession(payload?: any) {
        const hasSessionId = this.#hasSessions()

        /**
         * in watch mode we create a new child process to kill the
         * session, see packages/wdio-local-runner/src/index.ts,
         * therefore we need to attach to the session to kill it
         */
        const payloadConfig = payload?.args?.config
        const payloadInstances = payload?.args?.instances ?? payloadConfig?.instances
        const multiRemoteSessions = (payload?.args?.isMultiRemote || payloadConfig?.instances) &&
            payloadInstances &&
            typeof payloadInstances === 'object'
            ? Object.entries(payloadInstances as Record<string, InstanceSessionData>)
                .filter(([, session]) => Boolean(session?.sessionId))
            : []

        let fallbackCapabilities: WebdriverIO.Capabilities | Capabilities.RequestedMultiRemoteCapabilities | undefined

        if (!hasSessionId && multiRemoteSessions.length > 0) {
            const { instances: _ignoredInstances, capabilities: _ignoredCaps, ...baseConfig } = payloadConfig ?? {}
            const rawCaps = (payload?.args?.capabilities ?? payload?.caps) as Record<string, any> | undefined
            const perInstanceCaps: Record<string, WebdriverIO.Capabilities> = {}
            const attachedInstances = new Map<string, WebdriverIO.Browser>()

            await Promise.all(multiRemoteSessions.map(async ([browserName, session]) => {
                const rawInstanceCaps = rawCaps?.[browserName]
                const instanceConfig = rawInstanceCaps && typeof rawInstanceCaps === 'object' && 'capabilities' in rawInstanceCaps
                    ? { ...baseConfig, ...rawInstanceCaps }
                    : {
                        ...baseConfig,
                        ...(rawInstanceCaps && typeof rawInstanceCaps === 'object' ? { capabilities: rawInstanceCaps } : {})
                    }
                const params = { ...instanceConfig, ...session } as AttachOptions
                if (params.capabilities) {
                    perInstanceCaps[browserName] = params.capabilities as WebdriverIO.Capabilities
                }
                const attached = await this.#attachSessionForShutdown({ ...params, options: params }, browserName)
                if (attached) {
                    attachedInstances.set(browserName, attached)
                }
            }))

            const instances = multiRemoteSessions
                .map(([browserName]) => browserName)
                .filter((browserName) => attachedInstances.has(browserName))
            this._browser = {
                instances,
                getInstance: (browserName: string) => attachedInstances.get(browserName)!
            } as unknown as WebdriverIO.MultiRemoteBrowser
            this._isMultiRemote = true
            fallbackCapabilities = perInstanceCaps as unknown as Capabilities.RequestedMultiRemoteCapabilities
        } else if (!hasSessionId && payloadConfig?.sessionId) {
            const params = {
                ...payloadConfig,
                capabilities: payload?.args.capabilities
            } as AttachOptions
            fallbackCapabilities = params.capabilities as WebdriverIO.Capabilities | undefined
            this._browser = await this.#attachSessionForShutdown(params)
        } else if (!hasSessionId) {
            /**
             * don't do anything if test framework returns after SIGINT
             * if endSession is called without payload we expect a session id
             */
            return
        }

        /**
         * store updated capabilities for afterSession hook
         */
        const capabilities = (this._browser?.capabilities as WebdriverIO.Capabilities) ||
            (fallbackCapabilities ? { ...fallbackCapabilities } : ({} as Capabilities.RequestedMultiRemoteCapabilities))
        if (this._isMultiRemote && this._browser) {
            const multiRemoteBrowser = this._browser as WebdriverIO.MultiRemoteBrowser
            multiRemoteBrowser.instances.forEach((browserName: string) => {
                const instanceCaps = multiRemoteBrowser.getInstance(browserName)?.capabilities
                if (fallbackCapabilities) {
                    if (instanceCaps && Object.keys(instanceCaps).length > 0) {
                        (capabilities as Capabilities.RequestedMultiRemoteCapabilities)[browserName] = {
                            ...((fallbackCapabilities as Record<string, any>)[browserName] ?? {}),
                            ...instanceCaps
                        } as any
                    }
                } else {
                    (capabilities as Capabilities.RequestedMultiRemoteCapabilities)[browserName] = instanceCaps as any
                }
            })
        }

        await this.#closeSessions()

        const config = this._config ?? payload?.args?.config
        const afterSessionArgs: AfterSessionArgs = [config!, capabilities, (this._specs ?? payload?.specs) as string[]]
        await executeHooksWithArgs('afterSession', config?.afterSession ?? [], afterSessionArgs)
    }

    async #attachSessionForShutdown (params: AttachOptions, browserName?: string): Promise<WebdriverIO.Browser | undefined> {
        try {
            return await attach(params)
        } catch (err) {
            const reason = err instanceof Error ? err.message : String(err)
            const automationProtocol = (params as { automationProtocol?: string }).automationProtocol
            if (!automationProtocol || automationProtocol === 'webdriver') {
                log.warn(
                    `Failed to attach to session${browserName ? ` of "${browserName}"` : ''} (${reason}); ` +
                    'falling back to raw WebDriver session teardown.'
                )
                try {
                    const { webSocketUrl: _ignoredBidiUrl, ...restCaps } = (params.capabilities ?? {}) as WebdriverIO.Capabilities & { webSocketUrl?: unknown }
                    return WebDriver.attachToSession({
                        ...params,
                        capabilities: restCaps
                    } as any) as unknown as WebdriverIO.Browser
                } catch (fallbackErr) {
                    const fallbackReason = fallbackErr instanceof Error ? fallbackErr.message : String(fallbackErr)
                    log.error(
                        `Failed to attach to session${browserName ? ` of "${browserName}"` : ''}: ${fallbackReason}\n` +
                        'The browser may still be running (for example on a cloud service). Close it manually if needed.'
                    )
                    return undefined
                }
            }
            log.error(
                `Failed to attach to session${browserName ? ` of "${browserName}"` : ''}: ${reason}\n` +
                'The browser may still be running (for example on a cloud service). Close it manually if needed.'
            )
            return undefined
        }
    }

    #reportSession (browser: WebdriverIO.Browser, isMultiRemote: boolean) {
        const { protocol, hostname, port, path, queryParams, automationProtocol, headers } = browser.options
        const { sessionId } = browser
        const instances = getInstancesData(browser, isMultiRemote)
        process.send!(<SessionStartedMessage>{
            origin: 'worker',
            name: 'sessionStarted',
            specFileRetries: this._specFileRetryAttempts,
            content: {
                automationProtocol, sessionId, protocol, hostname, port, path, queryParams, isMultiRemote, instances,
                capabilities: browser.capabilities,
                injectGlobals: this._config?.injectGlobals,
                headers
            }
        })
    }

    /**
     * make sure instance(s) exist and have `sessionId`
     */
    #hasSessions () {
        const multiRemoteBrowser = this._browser as WebdriverIO.MultiRemoteBrowser
        return Boolean(this._browser) && Boolean(this._isMultiRemote
            /**
             * every multi-remote instance should exist and should have `sessionId`
             */
            ? !multiRemoteBrowser.instances.some((browserName: string) => (
                multiRemoteBrowser.getInstance(browserName) &&
                !multiRemoteBrowser.getInstance(browserName).sessionId)
            )

            /**
             * browser object should have `sessionId` in regular mode
             */
            : (this._browser as WebdriverIO.Browser).sessionId
        )
    }

    /**
     * once per run: `endSession` and the early end of a late error can both close the sessions
     */
    #closeSessions () {
        this._closingSessions ??= this.#deleteAndForgetSessions()
        return this._closingSessions
    }

    async #deleteAndForgetSessions () {
        await this.#deleteSessions()
        process.send!(<SessionEndedMessage>{
            origin: 'worker',
            name: 'sessionEnded',
            cid: this._cid
        })

        /**
         * delete session(s)
         */
        if (this._isMultiRemote) {
            const multiRemoteBrowser = this._browser as WebdriverIO.MultiRemoteBrowser
            multiRemoteBrowser.instances.forEach((browserName: string) => {
                // @ts-ignore sessionId is usually required
                delete multiRemoteBrowser.getInstance(browserName).sessionId
            })
        } else if (this._browser) {
            (this._browser as WebdriverIO.Browser).sessionId = undefined as unknown as string
        }
    }

    /**
     * Delete the session of every browser. A session can already be gone (a
     * browser crash, a cloud timeout, a lost network): then `deleteSession`
     * fails. Log it and go on, so the worker still sends `sessionEnded`, runs
     * the `afterSession` hook and gives the reporters `runner:end`. Otherwise
     * no report is written.
     */
    async #deleteSessions () {
        const multiRemoteBrowser = this._browser as WebdriverIO.MultiRemoteBrowser
        const sessions = this._isMultiRemote
            ? multiRemoteBrowser.instances.map((browserName: string) => ({
                browserName,
                browser: multiRemoteBrowser.getInstance(browserName) as WebdriverIO.Browser
            }))
            : [{ browserName: undefined, browser: this._browser as WebdriverIO.Browser }]

        const results = await Promise.allSettled(sessions.map(({ browser }) => browser?.deleteSession()))
        results.forEach((result, i) => {
            if (result.status === 'fulfilled') {
                return
            }
            const { browserName } = sessions[i]
            const reason = result.reason instanceof Error ? result.reason.message : String(result.reason)
            log.error(
                `Failed to end the session${browserName ? ` of "${browserName}"` : ''}: ${reason}\n` +
                'The browser may still be running (for example on a cloud service). Close it manually if needed.'
            )
        })
    }
}

export { default as BaseReporter } from './reporter.js'
export * from './types.js'
