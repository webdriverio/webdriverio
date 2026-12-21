import path from 'node:path'

import logger from '@wdio/logger'
import getPort from 'get-port'
import { SevereServiceError } from 'webdriverio'
import type { Capabilities, Options, Services } from '@wdio/types'
import type * as MobilecliDriver from '@wdio/mobilecli-driver'
import type { MobilecliBinary } from '@wdio/mobilecli-driver'

import { findTargets, listSessions, setConnection, type Target } from './capabilities.js'
import {
    BOOT_TIMEOUT, DAEMON_LOG_FILENAME, DEFAULT_ADDRESS, DEFAULT_LOG_FILENAME, DEFAULT_PORT, DEFAULT_SETTINGS, PACKAGE_NAME, STOP_TIMEOUT
} from './constants.js'
import {
    HOME_ENV, copyDaemonLog, createDaemonHome, isDaemonRunning, removeDaemonHome, removeDaemonHomeSync, stopDaemon
} from './daemon.js'
import { prepareDevices, shutdownDevices, type Rpc } from './devices.js'
import {
    askToSetProtocol, canAsk, countCapabilities, getMissingProtocolMessage, getMixedProtocolMessage, isDriverProtocol, resolveDriver,
    type ResolvedDriver
} from './protocol.js'
import { getClientHostname, startServer, stopServer } from './server.js'
import { describeExit, hasExited, runMobilecliSync, type MobilecliProcess } from './run.js'
import type { MobilecliServiceOptions } from './types.js'

const log = logger(PACKAGE_NAME)

type Driver = typeof MobilecliDriver

/**
 * Starts the mobilecli server before the test run and stops it after: the
 * launcher part of `@wdio/mobilecli-service`. On the way it
 * - checks that the sessions run on `@wdio/mobilecli-driver`
 * - gives the run its own mobilecli daemon (`isolateDaemon`)
 * - starts the emulators and simulators of the sessions (`bootDevices`)
 * - installs the iOS agent (`installAgent`)
 * and undoes all of it when the run ends.
 */
export default class MobilecliLauncher implements Services.ServiceInstance {
    private readonly _options: MobilecliServiceOptions & typeof DEFAULT_SETTINGS
    private _binary?: MobilecliBinary
    private _rpc?: Rpc
    private _server?: MobilecliProcess
    private _env: NodeJS.ProcessEnv = process.env
    private _home?: string
    private _stopDaemonAtEnd = false
    private _bootedDevices: string[] = []
    private _protocolForWorkers?: string
    private _exitHandler?: () => void
    private _isStopping = false

    constructor (
        options: MobilecliServiceOptions = {},
        private _capabilities?: Capabilities.TestrunnerCapabilities,
        private _config?: Options.Testrunner
    ) {
        this._options = { ...DEFAULT_SETTINGS, ...options }
    }

    /**
     * WebdriverIO only stops the run for a `SevereServiceError` of a
     * service; for any other error it starts the workers, which then fail
     * one by one without the server. So every error stops the run.
     */
    async onPrepare (config: Options.Testrunner = this._config!, capabilities: Capabilities.TestrunnerCapabilities = this._capabilities!) {
        try {
            await this._prepare(config, capabilities)
        } catch (err) {
            if (err instanceof SevereServiceError) {
                throw err
            }
            throw new SevereServiceError(`The mobilecli service could not prepare the run: ${(err as Error).message}`)
        }
    }

    private async _prepare (config: Options.Testrunner, capabilities: Capabilities.TestrunnerCapabilities) {
        if (this._options.args !== undefined && (typeof this._options.args !== 'object' || Array.isArray(this._options.args))) {
            throw new SevereServiceError('The "args" option of the mobilecli service must be an object, e.g. { port: 12000 }.')
        }

        const cwd = config?.rootDir || process.cwd()
        const driver = await resolveDriver(cwd)
        const sessions = listSessions(capabilities, config?.automationProtocol)
        const targets = await this._checkProtocol(sessions, driver, cwd)
        if (targets.length === 0) {
            log.warn('Could not find a capability for mobilecli, the mobilecli server is not started')
            return
        }

        const { findMobilecli, RpcClient } = await import(driver.specifier) as Driver
        try {
            this._binary = await findMobilecli({ command: this._options.command, cwd })
        } catch (err) {
            throw new SevereServiceError(
                `${(err as Error).message} The mobilecli service needs mobilecli to start its server. ` +
                'To use a mobilecli that is installed elsewhere, set the "command" option of the mobilecli service to its path.'
            )
        }
        log.info(`Using mobilecli from ${this._binary.path}`)

        await this._prepareDaemon()
        this._exitHandler = () => this._cleanUpSync()
        process.once('exit', this._exitHandler)

        const address = this._options.args?.address || DEFAULT_ADDRESS
        const port = await getServerPort(this._options.args?.port)
        const hostname = getClientHostname(address)
        for (const target of targets) {
            setConnection(target, hostname, port)
        }

        this._server = await startServer({
            binary: this._binary,
            address,
            port,
            args: this._options.args || {},
            env: this._env,
            timeout: this._options.startTimeout,
            logFile: this._getLogFile(config, DEFAULT_LOG_FILENAME)
        })
        this._server.once('exit', (code, signal) => {
            if (!this._isStopping) {
                log.error(`The mobilecli server stopped during the run (${describeExit(code, signal)})`)
            }
        })

        this._rpc = new RpcClient(`http://${hostname}:${port}/rpc`)
        // devices that start before an error are in the list too, onComplete shuts them down
        await prepareDevices(this._rpc, targets, {
            bootDevices: this._options.bootDevices,
            headed: this._options.headed,
            installAgent: this._options.installAgent,
            provisioningProfile: this._options.provisioningProfile,
            binary: this._binary,
            env: this._env,
            cwd
        }, this._bootedDevices)
    }

    /**
     * The user agreed to run the standalone sessions on mobilecli, and every
     * session of the run takes the protocol of the config, so every worker
     * gets the driver. A worker reads the config file again, so a change of
     * the config in `onPrepare` does not reach it, its arguments do. The CLI
     * starts workers at the same time and shares one arguments object
     * between them, so every worker gets the same value.
     */
    onWorkerStart (_cid: string, _capabilities: WebdriverIO.Capabilities, _specs: string[], args: Record<string, unknown>) {
        if (this._protocolForWorkers) {
            args.automationProtocol = this._protocolForWorkers
        }
    }

    async onComplete () {
        this._isStopping = true
        if (this._rpc && this._options.shutdownDevices && this._bootedDevices.length > 0) {
            await shutdownDevices(this._rpc, this._bootedDevices)
        }
        if (this._server) {
            const rpc = this._rpc
            await stopServer(this._server, () => rpc ? rpc.call('server.shutdown', {}, STOP_TIMEOUT) : Promise.resolve())
        }
        if (this._binary && this._stopDaemonAtEnd) {
            await stopDaemon(this._binary, this._env)
        }
        if (this._home) {
            const daemonLog = this._getLogFile(this._config, DAEMON_LOG_FILENAME)
            if (daemonLog) {
                await copyDaemonLog(this._home, daemonLog)
            }
            await removeDaemonHome(this._home)
        }
        if (this._exitHandler) {
            process.off('exit', this._exitHandler)
        }
    }

    /**
     * The sessions that run on mobilecli. A session whose
     * `automationProtocol` is not the driver yet gets it if the user agrees.
     */
    private async _checkProtocol (sessions: Target[], driver: ResolvedDriver, cwd: string) {
        const isDriver = new Map<string | undefined, boolean>()
        for (const protocol of new Set(sessions.map((session) => session.automationProtocol))) {
            isDriver.set(protocol, await isDriverProtocol(protocol, driver, cwd))
        }
        const targets = findTargets(sessions, (protocol) => Boolean(isDriver.get(protocol)))
        const withoutProtocol = targets.filter((target) => !isDriver.get(target.automationProtocol))
        if (withoutProtocol.length === 0) {
            return targets
        }

        /**
         * The service sets the protocol for the whole run, so it can not do
         * that if a session that is not for mobilecli takes the protocol of
         * the config as well.
         */
        const otherSessions = sessions.filter((session) => (
            !targets.includes(session) && (!session.isMultiRemoteInstance || session.options.automationProtocol === undefined)
        ))
        if (withoutProtocol.some((target) => !target.isMultiRemoteInstance) && otherSessions.length > 0) {
            throw new SevereServiceError(getMixedProtocolMessage(withoutProtocol.length))
        }
        if (!canAsk()) {
            throw new SevereServiceError(getMissingProtocolMessage(withoutProtocol.length))
        }
        if (!await askToSetProtocol(withoutProtocol.length)) {
            log.warn(
                `${countCapabilities(withoutProtocol.length)} ${withoutProtocol.length === 1 ? 'does' : 'do'} ` +
                'not run on the Mobilecli engine, the mobilecli server is not started for them'
            )
            return targets.filter((target) => isDriver.get(target.automationProtocol))
        }

        for (const target of withoutProtocol) {
            if (target.isMultiRemoteInstance) {
                target.options.automationProtocol = driver.specifier
            } else {
                this._protocolForWorkers = driver.specifier
            }
            target.automationProtocol = driver.specifier
        }
        log.info(
            '"automationProtocol" is set to the Mobilecli engine for this run. ' +
            "Add automationProtocol: '@wdio/mobilecli-driver' to your config to skip the question."
        )
        return targets
    }

    /**
     * Give the run its own daemon folder, or note whether a daemon already
     * runs in the shared one: only a daemon that the service started is
     * stopped at the end, as the Appium service only stops the Appium that
     * it started.
     */
    private async _prepareDaemon () {
        if (this._options.isolateDaemon) {
            this._home = await createDaemonHome()
            this._env = { ...process.env, [HOME_ENV]: this._home }
            this._stopDaemonAtEnd = true
            log.info(`mobilecli runs in its own folder for this run: ${this._home}`)
            return
        }

        this._env = process.env
        this._stopDaemonAtEnd = !await isDaemonRunning(this._binary!, this._env)
        if (!this._stopDaemonAtEnd) {
            log.info('A mobilecli daemon already runs, it is left running when the run ends')
        }
    }

    /**
     * A run that is stopped (Ctrl+C) ends without `onComplete`. The server
     * gets the signal from the terminal, but the daemon runs in its own
     * process group, and an emulator or simulator in its own process: both
     * would keep running. Only synchronous work runs in the `exit` event, so
     * this calls the commands of mobilecli instead of the server.
     */
    private _cleanUpSync () {
        /**
         * the server only gets the signal of a terminal, not a signal that
         * was sent to this process alone, e.g. by a CI job that is cancelled
         */
        if (this._server && !hasExited(this._server)) {
            this._server.kill()
        }
        const binary = this._binary
        if (!binary) {
            return
        }
        if (this._options.shutdownDevices) {
            for (const id of this._bootedDevices) {
                runMobilecliSync(binary, ['device', 'shutdown', '--device', id], this._env, BOOT_TIMEOUT)
            }
        }
        if (this._stopDaemonAtEnd) {
            runMobilecliSync(binary, ['daemon', 'stop'], this._env, STOP_TIMEOUT)
        }
        if (this._home) {
            removeDaemonHomeSync(this._home)
        }
    }

    /**
     * the log file in `logPath`, else in `outputDir`, else none
     */
    private _getLogFile (config: Options.Testrunner | undefined, filename: string) {
        const logPath = this._options.logPath || config?.outputDir
        if (!logPath) {
            return undefined
        }
        if (filename === DEFAULT_LOG_FILENAME && path.extname(logPath)) {
            return path.resolve(logPath)
        }
        const dir = path.extname(logPath) ? path.dirname(logPath) : logPath
        return path.resolve(dir, filename)
    }
}

/**
 * The port of `args.port`, which must be free, or 12000, or a free port if
 * 12000 is in use.
 */
async function getServerPort (port?: number) {
    if (typeof port !== 'number') {
        return getPort({ port: DEFAULT_PORT })
    }
    if (await getPort({ port }) !== port) {
        throw new SevereServiceError(
            `Port ${port} of "args.port" is in use. Set another port, or leave "args.port" out to get a free port.`
        )
    }
    return port
}
