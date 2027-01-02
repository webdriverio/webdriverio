import os from 'node:os'
import fs from 'node:fs'
import fsp from 'node:fs/promises'
import path from 'node:path'
import { execFileSync, spawn, type ChildProcessByStdio } from 'node:child_process'
import { type Readable } from 'node:stream'
import { promisify } from 'node:util'

import logger from '@wdio/logger'
import getPort from 'get-port'
import { isCloudCapability } from '@wdio/config'
import { SevereServiceError } from 'webdriverio'
import type { Services, Capabilities, Options } from '@wdio/types'
import { isAppiumCapability } from '@wdio/utils'
import { resolveOptionalDependency } from '@wdio/utils/node'

import { getFilePath, formatCliArgs } from './utils.js'
import type { AppiumServerArguments, AppiumServiceConfig } from './types.js'
import treeKill from 'tree-kill'
import { aggregateSelectorPerformanceData } from './mobileSelectorPerformanceOptimizer/aggregator.js'
import { determineReportDirectory } from './mobileSelectorPerformanceOptimizer/utils/index.js'

const log = logger('@wdio/appium-service')
const DEFAULT_APPIUM_PORT = 4723
const DEFAULT_LOG_FILENAME = 'wdio-appium.log'
const DEFAULT_CONNECTION = {
    protocol: 'http',
    hostname: '127.0.0.1',
    path: '/'
}
const APPIUM_START_TIMEOUT = 30 * 1000
const MIN_APPIUM_MAJOR = 3
const APPIUM3_UPGRADE_HINT =
    'WebdriverIO 10 requires Appium 3. Install or upgrade with `npm i -D appium@^3`, ' +
    'then run `appium driver update installed`. Stay on WebdriverIO 9 if you cannot upgrade the server.'

export default class AppiumLauncher implements Services.ServiceInstance {
    private readonly _logPath?: string
    private readonly _appiumCliArgs: string[] = []
    private readonly _args: AppiumServerArguments
    private _process?: ChildProcessByStdio<null, Readable, Readable>
    private _isShuttingDown: boolean = false

    constructor(
        private _options: AppiumServiceConfig,
        private _capabilities: Capabilities.TestrunnerCapabilities,
        private _config?: Options.Testrunner
    ) {
        this._args = {
            basePath: DEFAULT_CONNECTION.path,
            ...(this._options.args || {})
        }
        this._logPath = _options.logPath || this._config?.outputDir
    }

    private async _getCommand(command?: string) {
        /**
         * Explicitly set node as command and appium
         * module path as it's first argument if it's not defined
         */
        if (!command) {
            command = 'node'
            this._appiumCliArgs.unshift(await AppiumLauncher._getAppiumCommand())
        }

        /**
         * Windows needs to be started through `cmd` and the command needs to be an arg
         */
        if (os.platform() === 'win32') {
            this._appiumCliArgs.unshift('/c', command)
            command = 'cmd'
        }

        return command
    }

    /**
     * update capability connection options to connect
     * to Appium server
     */
    private _setCapabilities(port: number) {
        let capabilityWasUpdated = false

        /**
         * Multi-remote sessions
         */
        if (!Array.isArray(this._capabilities)) {
            for (const [, capability] of Object.entries(this._capabilities)) {
                const cap = (capability.capabilities as Capabilities.W3CCapabilities) || capability
                const c = (cap as Capabilities.W3CCapabilities).alwaysMatch || cap
                if (!isCloudCapability(c) && isAppiumCapability(c)) {
                    capabilityWasUpdated = true
                    Object.assign(
                        capability,
                        DEFAULT_CONNECTION,
                        { path: this._args.basePath, port },
                        { ...capability }
                    )
                }
            }
            return capabilityWasUpdated
        }

        this._capabilities.forEach((cap) => {
            const w3cCap = cap as Capabilities.W3CCapabilities

            /**
             * Parallel multi-remote
             */
            if (Object.values(cap).length > 0 && Object.values(cap).every(c => typeof c === 'object' && c.capabilities)) {
                Object.values(cap).forEach(c => {
                    const capability = (c.capabilities as Capabilities.W3CCapabilities).alwaysMatch || (c.capabilities as Capabilities.W3CCapabilities) || c
                    if (!isCloudCapability(capability) && isAppiumCapability(capability)) {
                        capabilityWasUpdated = true
                        Object.assign(
                            c,
                            DEFAULT_CONNECTION,
                            { path: this._args.basePath, port },
                            { ...c }
                        )
                    }
                }
                )
            } else if (!isCloudCapability(w3cCap.alwaysMatch || cap) && isAppiumCapability(w3cCap.alwaysMatch || cap)) {
                capabilityWasUpdated = true
                Object.assign(
                    cap,
                    DEFAULT_CONNECTION,
                    { path: this._args.basePath, port },
                    { ...cap }
                )
            }
        })

        return capabilityWasUpdated
    }

    async onPrepare() {
        /**
         * Throws an error if `this._options.args` is defined and is an array.
         * @throws {Error} If `this._options.args` is an array.
         */
        if (Array.isArray(this._options.args)) {
            throw new Error('Args should be an object')
        }

        /**
         * Use port from service option or get a random port
         */
        this._args.port = typeof this._args.port === 'number' ? this._args.port
            : await getPort({ port: DEFAULT_APPIUM_PORT })

        /**
         * only actually start Appium server if we detect a capability that
         * would indicate a that a local Appium session is needed
         */
        const capabilityWasUpdated = this._setCapabilities(this._args.port)
        if (!capabilityWasUpdated) {
            log.warn('Could not identify any capability that indicates a local Appium session, skipping Appium launch')
            return
        }

        /**
         * Append cli arguments
         */
        this._appiumCliArgs.push(...formatCliArgs({ ...this._args }))

        await AppiumLauncher.ensureAppiumVersion(this._options.command)

        /**
         * start Appium
         */
        const command = await this._getCommand(this._options.command)

        const timeout = this._options.appiumStartTimeout ?? APPIUM_START_TIMEOUT
        this._process = await this._startAppium(command, this._appiumCliArgs, timeout)

        if (this._logPath) {
            await this._redirectLogStream(this._logPath)
        } else {
            log.info('Appium logs written to stdout')
            this._process.stdout.on('data', this.#logStdout)
            this._process.stderr.on('data', this.#logStderr)
        }
    }

    #logStdout = (data: Buffer) => {
        log.debug(data.toString())
    }

    #logStderr = (data: Buffer) => {
        log.warn(data.toString())
    }

    private promisifiedTreeKill = promisify<number, string>(treeKill)
    async onComplete(exitCode: number, config: Options.Testrunner, capabilities: Capabilities.TestrunnerCapabilities) {
        this._isShuttingDown = true

        const trackConfig = this._options.trackSelectorPerformance
        if (trackConfig && typeof trackConfig === 'object' && !Array.isArray(trackConfig)) {
            try {
                const reportDirectory = determineReportDirectory(
                    trackConfig.reportPath,
                    this._config,
                    this._options
                )
                const maxLineLength = trackConfig.maxLineLength || 100
                const enableCliReport = trackConfig.enableCliReport === true
                const enableMarkdownReport = trackConfig.enableMarkdownReport === true
                await aggregateSelectorPerformanceData(
                    capabilities,
                    maxLineLength,
                    undefined,
                    reportDirectory,
                    { enableCliReport, enableMarkdownReport }
                )
            } catch (err) {
                log.error('Failed to aggregate selector performance data:', err)
            }
        }

        /**
         * Kill appium and all process' spawned from it
         */
        if (this._process && this._process.pid) {
            /**
             * remove stdio event listener
             */
            this._process.stdout.off('data', this.#logStdout)
            this._process.stderr.off('data', this.#logStderr)
            /**
             * Ensure all child processes are also killed
            */
            log.info('Killing entire Appium tree')
            try {
                // First attempt with SIGTERM
                await this.promisifiedTreeKill(this._process.pid, 'SIGTERM')
                    .catch(async (err) => {
                        log.warn('SIGTERM failed, attempting SIGKILL:', err)
                        // If SIGTERM fails, try SIGKILL
                        await this.promisifiedTreeKill(this._process!.pid!, 'SIGKILL')
                    })
                log.info('Process and its children successfully terminated')
            } catch (err) {
                log.error('Failed to kill Appium process tree:', err)
                try {
                    this._process.kill('SIGKILL')
                    log.info('Killed main process directly')
                } catch (e) {
                    log.error('Failed to kill process directly:', e)
                }
            }
        }
    }
    private _startAppium(command: string, args: Array<string>, timeout = APPIUM_START_TIMEOUT) {
        log.info(`Will spawn Appium process: ${command} ${args.join(' ')}`)
        /**
         * We need to pass a clean NODE_OPTIONS to prevent the child process from inheriting
         * the tsx loader from the parent process (when running with TypeScript config).
         */
        const appiumEnv = { ...process.env, NODE_OPTIONS: '' }
        const appiumProcess: ChildProcessByStdio<null, Readable, Readable> = spawn(command, args, { stdio: ['ignore', 'pipe', 'pipe'], env: appiumEnv })
        // Track whether startup promise has settled (resolved or rejected)
        let settled = false
        // to set a timeout for the promise
        let timeoutId: NodeJS.Timeout
        // to store the first error message
        let error: string

        return new Promise<ChildProcessByStdio<null, Readable, Readable>>((resolve, reject) => {
            let outputBuffer = ''

            const cleanup = () => {
                clearTimeout(timeoutId)
                appiumProcess.stdout.off('data', onStdout)
                appiumProcess.stderr.off('data', onErrorMessage)
                appiumProcess.off('exit', onExit)
            }

            /**
             * reject promise if Appium does not start within given timeout,
             * e.g. if the port is already in use
             *
             * @param err - error to reject with
             */
            const rejectOnce = (err: Error) => {
                if (!settled) {
                    settled = true
                    cleanup()
                    reject(err)
                }
            }

            /**
             * Appium writes all log output (debug, info, warn, error) to stderr, so we cannot
             * distinguish real errors from normal log output in the data handler.
             * Accumulate stderr for error reporting and let the exit/timeout handlers detect failures.
             */
            const onErrorMessage = (data: Buffer) => {
                const message = data.toString()

                const isDebuggerMessage = message.includes('Debugger attached') ||
                    message.includes('Debugger listening on') ||
                    message.includes('For help, see: https://nodejs.org/en/docs/inspector')

                if (isDebuggerMessage) {
                    return
                }

                error = (error || '') + message
            }

            const onStdout = (data: Buffer) => {
                outputBuffer += data.toString()
                if (!settled && outputBuffer.includes('Appium REST http interface listener started')) {
                    outputBuffer = ''
                    settled = true
                    log.info(`Appium started with ID: ${appiumProcess.pid}`)
                    cleanup()
                    resolve(appiumProcess)
                }
            }

            // Keep this listener attached after settlement so late spawn/kill errors cannot crash the process.
            const onSpawnError = (err: Error) => {
                if (settled) {
                    log.warn(`Appium process emitted error after startup settled: ${err.message}`)
                    return
                }
                log.error(`Failed to spawn Appium: ${err.message}`)
                rejectOnce(err)
            }

            const onExit = (exitCode: number) => {
                if (settled || this._isShuttingDown) {
                    return
                }
                let errorMessage = `Appium exited before timeout (exit code: ${exitCode})`
                if (exitCode === 2) {
                    errorMessage += '\n' + (error || 'Check that you don\'t already have a running Appium service.')
                } else if (error) {
                    errorMessage += `\n${error}`
                }
                if (exitCode !== 0) {
                    log.error(errorMessage)
                }
                rejectOnce(new Error(errorMessage))
            }

            /**
             * set timeout for promise. If Appium does not start within given timeout,
             * e.g. if the port is already in use, terminate the orphaned process and reject.
             */
            timeoutId = setTimeout(async () => {
                if (settled) {
                    return
                }
                settled = true
                cleanup()
                const directKill = () => {
                    try {
                        appiumProcess.kill('SIGKILL')
                    } catch {
                        // Process may have already exited
                    }
                }
                try {
                    if (appiumProcess.pid) {
                        try {
                            await this.promisifiedTreeKill(appiumProcess.pid, 'SIGKILL')
                        } catch (killErr) {
                            log.warn('Failed to kill timed-out Appium process tree, attempting direct SIGKILL:', killErr)
                            directKill()
                        }
                    } else {
                        directKill()
                    }
                } finally {
                    reject(new Error('Timeout: Appium did not start within expected time'))
                }
            }, timeout)

            appiumProcess.stdout.on('data', onStdout)
            appiumProcess.stderr.on('data', onErrorMessage)
            appiumProcess.once('exit', onExit)
            appiumProcess.on('error', onSpawnError)
            // Synchronous mocks (e.g., emitting ready/exit inside .on/.once) may settle before later registrations.
            if (settled) {
                cleanup()
            }
        })
    }

    private async _redirectLogStream(logPath: string) {
        if (!this._process) {
            throw Error('No Appium process to redirect log stream')
        }
        const logFile = getFilePath(logPath, DEFAULT_LOG_FILENAME)

        // ensure file & directory exists
        await fsp.mkdir(path.dirname(logFile), { recursive: true })

        log.debug(`Appium logs written to: ${logFile}`)
        const logStream = fs.createWriteStream(logFile, { flags: 'w' })
        this._process.stdout.pipe(logStream)
        this._process.stderr.pipe(logStream)
    }

    /**
     * Refuse to launch Appium 1.x / 2.x. Prefer reading the local package version;
     * fall back to `<command> --version` when an explicit binary is configured.
     */
    static async ensureAppiumVersion(command?: string) {
        const version = command
            ? AppiumLauncher._readCommandVersion(command)
            : await AppiumLauncher._readLocalVersion()
        AppiumLauncher._assertMinVersion(version)
    }

    private static _assertMinVersion(version: string) {
        const major = Number.parseInt(version.replace(/^v/i, '').split('.')[0] || '', 10)
        if (Number.isNaN(major) || major < MIN_APPIUM_MAJOR) {
            const errorMessage =
                `Detected Appium ${version}, but ${APPIUM3_UPGRADE_HINT}`
            log.error(errorMessage)
            throw new SevereServiceError(errorMessage)
        }
    }

    private static _readCommandVersion(command: string) {
        try {
            /**
             * On Windows, `appium` is typically a `.cmd` shim. `execFileSync` cannot
             * run those directly, so mirror the launch path and invoke via `cmd /c`.
             */
            const useWindowsCmd = os.platform() === 'win32'
            const bin = useWindowsCmd ? 'cmd' : command
            const args = useWindowsCmd ? ['/c', command, '--version'] : ['--version']
            return execFileSync(bin, args, {
                encoding: 'utf8',
                stdio: ['ignore', 'pipe', 'pipe'],
                env: { ...process.env, NODE_OPTIONS: '' }
            }).trim().split(/\r?\n/).find(Boolean) || ''
        } catch (err) {
            const errorMessage =
                `Could not determine Appium version from \`${command} --version\`. ${APPIUM3_UPGRADE_HINT}\n\n` +
                (err as Error).stack
            log.error(errorMessage)
            throw new SevereServiceError(errorMessage)
        }
    }

    private static async _readLocalVersion() {
        const entryPath = await AppiumLauncher._getAppiumCommand()
        let dir = path.dirname(entryPath)
        for (let i = 0; i < 10; i++) {
            const pkgPath = path.join(dir, 'package.json')
            if (fs.existsSync(pkgPath)) {
                try {
                    const pkg = JSON.parse(fs.readFileSync(pkgPath, 'utf8')) as { name?: string, version?: string }
                    if (pkg.name === 'appium' && pkg.version) {
                        return pkg.version
                    }
                } catch {
                    // keep walking
                }
            }
            const parent = path.dirname(dir)
            if (parent === dir) {
                break
            }
            dir = parent
        }
        const errorMessage =
            `Could not read the local Appium package version. ${APPIUM3_UPGRADE_HINT}`
        log.error(errorMessage)
        throw new SevereServiceError(errorMessage)
    }

    private static async _getAppiumCommand(command = 'appium') {
        const entryPath = await resolveOptionalDependency(command, { from: import.meta.url })
        if (entryPath) {
            return entryPath
        }
        const errorMessage = (
            'Appium is not installed locally. Please install via e.g. `npm i --save-dev appium@^3`.\n' +
            'If you use globally installed appium please add: `appium: { command: \'appium\' }`\n' +
            'to your wdio.conf.js!'
        )
        log.error(errorMessage)
        throw new SevereServiceError(errorMessage)
    }
}
