/* eslint-disable @typescript-eslint/no-explicit-any */
import type { ChildProcess } from 'node:child_process'

import logger from '@wdio/logger'

import { webdriverMonad, sessionEnvironmentDetector, startWebDriver, isBidi } from '@wdio/utils'
import { validateConfig } from '@wdio/config'
import type { Capabilities, Options } from '@wdio/types'

import command from './command.js'
import { DEFAULTS, DEFAULT_CONNECT_TIMEOUT } from './constants.js'
import type { BidiHandler } from './bidi/handler.js'
import { environment as environmentValue } from './environment.js'
import { startWebDriverSession, getPrototype, getEnvironmentVars, setupDirectConnect, initiateBidi, parseBidiMessage, getBidiRequestOptions, discardBidiWithoutBrowsingContext, getAppiumBidiAdvice } from './utils.js'
import type { Client, AttachOptions, SessionFlags } from './types.js'

const log = logger('webdriver')

/**
 * Listen to the events of a connected Bidi handler. A browser session of Appium first checks
 * that the server can run browser commands, else it continues with WebDriver Classic and
 * drops `webSocketUrl`, so a later `attach()` does not connect again. A native app session
 * that asks for WebDriver Bidi keeps the events of Appium's own server.
 */
async function listenToBidiEvents (
    client: Client,
    handler: BidiHandler,
    capabilities: WebdriverIO.Capabilities,
    requestedCapabilities: Capabilities.RequestedStandaloneCapabilities,
    isMobile: boolean | undefined,
    checkTimeout: number
) {
    if (
        isMobile && capabilities.browserName &&
        !await discardBidiWithoutBrowsingContext(handler, checkTimeout, getAppiumBidiAdvice(capabilities, requestedCapabilities))
    ) {
        delete capabilities.webSocketUrl
        return
    }
    handler.socket?.on('message', parseBidiMessage.bind(client))
}

export default class WebDriver {
    static async newSession(
        options: Capabilities.RemoteConfig,
        modifier?: (...args: any[]) => any,
        userPrototype = {},
        customCommandWrapper?: (...args: any[]) => any,
        implicitWaitExclusionList: string[] = []
    ): Promise<Client> {
        const envLogLevel = environmentValue.value.variables.WDIO_LOG_LEVEL
        options.logLevel = envLogLevel ?? options.logLevel
        const params = validateConfig(DEFAULTS, options)

        if (params.logLevel && (!options.logLevels || !options.logLevels.webdriver)) {
            logger.setLevel('webdriver', params.logLevel)
        }

        log.info('Initiate new session using the WebDriver protocol')
        const driverProcess = await startWebDriver(params)
        const requestedCapabilities = { ...params.capabilities }
        let sessionId: string
        let capabilities: WebdriverIO.Capabilities
        try {
            ({ sessionId, capabilities } = await startWebDriverSession(params))
        } catch (err) {
            driverProcess?.kill?.('SIGKILL')
            throw err
        }
        const environment = sessionEnvironmentDetector({ capabilities, requestedCapabilities })
        const environmentPrototype = getEnvironmentVars(environment)
        const protocolCommands = getPrototype(environment)

        /**
         * attach driver process to instance capabilities so we can kill the driver process
         * even after attaching to this session
         */
        if (driverProcess?.pid) {
            capabilities['wdio:driverPID'] = driverProcess.pid
        }

        /**
         * initiate WebDriver Bidi
         */
        const bidiPrototype: PropertyDescriptorMap = {}
        if (isBidi(capabilities)) {
            log.info(`Register BiDi handler for session with id ${sessionId}`)
            Object.assign(bidiPrototype, initiateBidi(
                capabilities.webSocketUrl as unknown as string,
                options.strictSSL,
                options.headers,
                params.bidiResponseTimeout,
                params.bidiConnectTimeout
            ))
        }

        const monad = webdriverMonad(
            { ...params, requestedCapabilities },
            modifier,
            {
                ...protocolCommands,
                ...environmentPrototype,
                ...userPrototype,
                ...bidiPrototype
            }
        )
        const client = monad(sessionId, customCommandWrapper, implicitWaitExclusionList)

        /**
         * parse and propagate all Bidi events to the browser instance
         */
        if (isBidi(capabilities)) {
            /**
             * make sure the Bidi connection is established before returning
             */
            if (await client._bidiHandler.waitForConnected()) {
                await listenToBidiEvents(client, client._bidiHandler, capabilities, requestedCapabilities, environment.isMobile, params.bidiConnectTimeout ?? DEFAULT_CONNECT_TIMEOUT)
            }
        }

        /**
         * if the server responded with direct connect information, update the
         * client options to speak directly to the appium host instead of a load
         * balancer (see https://github.com/appium/python-client#direct-connect-urls
         * for example). But only do this if the user has enabled this
         * behavior in the first place.
         */
        if (params.enableDirectConnect) {
            setupDirectConnect(client)
        }

        return client
    }

    /**
     * allows user to attach to existing sessions
     */
    static attachToSession(
        options?: AttachOptions,
        modifier?: (...args: any[]) => any,
        userPrototype = {},
        commandWrapper?: (...args: any[]) => any
    ): Client {
        if (!options || typeof options.sessionId !== 'string') {
            throw new Error('sessionId is required to attach to existing session')
        }

        // logLevel can be undefined in watch mode when SIGINT is called
        if (options.logLevel) {
            logger.setLevel('webdriver', options.logLevel)
        }

        options.capabilities = options.capabilities || {}
        options.protocol = options.protocol || DEFAULTS.protocol.default
        options.hostname = options.hostname || DEFAULTS.hostname.default
        options.port = options.port || DEFAULTS.port.default
        options.path = options.path || DEFAULTS.path.default
        const environment = sessionEnvironmentDetector({
            capabilities: options.capabilities,
            requestedCapabilities: options.requestedCapabilities || options.capabilities
        })
        const attachOptions = { ...options }
        delete (attachOptions as { isW3C?: boolean }).isW3C
        options = Object.assign(environment, attachOptions)

        const environmentPrototype = getEnvironmentVars(options as Partial<SessionFlags>)
        const protocolCommands = getPrototype(options as Partial<SessionFlags>)

        /**
         * initiate WebDriver Bidi
         */
        const bidiPrototype: PropertyDescriptorMap = {}
        if (isBidi(options.capabilities || {})) {
            const webSocketUrl = options.capabilities?.webSocketUrl as unknown as string
            log.info(`Register BiDi handler for session with id ${options.sessionId}`)
            Object.assign(bidiPrototype, initiateBidi(
                webSocketUrl as string,
                options.strictSSL,
                options.headers,
                options.bidiResponseTimeout,
                options.bidiConnectTimeout
            ))
        }

        const prototype = { ...protocolCommands, ...environmentPrototype, ...userPrototype, ...bidiPrototype }
        const monad = webdriverMonad(options, modifier, prototype)
        const client = monad(options.sessionId, commandWrapper)

        /**
         * parse and propagate all Bidi events to the browser instance
         */
        if (isBidi(options.capabilities || {})) {
            /**
             * attaching doesn't wait for the connection: when it fails, there is no socket
             * to listen on, and an error here would crash the process (#16240)
             */
            client._bidiHandler?.waitForConnected().then((isConnected: boolean) => {
                if (isConnected) {
                    client._bidiHandler?.socket?.on('message', parseBidiMessage.bind(client))
                }
            })
        }
        return client
    }

    /**
     * Changes The instance session id and browser capabilities for the new session
     * directly into the passed in browser object
     *
     * @param   {object} instance  the object we get from a new browser session.
     * @returns {string}           the new session id of the browser
     */
    static async reloadSession(instance: Client & { _bidiHandler?: BidiHandler }, newCapabilities?: WebdriverIO.Capabilities) {
        const capabilities = newCapabilities ? newCapabilities : Object.assign({}, instance.requestedCapabilities) as WebdriverIO.Capabilities
        let params: Capabilities.RemoteConfig = { ...instance.options, capabilities }

        for (const prop of ['protocol', 'hostname', 'port', 'path', 'queryParams', 'user', 'key'] as (keyof Options.Connection)[]) {
            if (prop in capabilities) {
                params = { ...params, [prop]: capabilities[prop] }
                delete capabilities[prop]
            }
        }

        /**
         * if we have been running a local session before, delete connection details
         * in order to start a new session on a potential new driver
         */
        let driverProcess: ChildProcess | undefined
        if (params.hostname === 'localhost' && newCapabilities?.browserName) {
            delete params.port
            delete params.hostname
            driverProcess = await startWebDriver(params)
        }

        let sessionId: string
        let newSessionCapabilities: WebdriverIO.Capabilities
        try {
            ({ sessionId, capabilities: newSessionCapabilities } = await startWebDriverSession(params))
        } catch (err) {
            driverProcess?.kill?.('SIGKILL')
            throw err
        }

        /**
         * attach driver process to instance capabilities so we can kill the driver process
         * even after attaching to this session
         */
        if (driverProcess?.pid) {
            newSessionCapabilities['wdio:driverPID'] = driverProcess.pid
        }

        for (const prop of ['protocol', 'hostname', 'port', 'path', 'queryParams', 'user', 'key'] as (keyof Options.Connection)[]) {
            if (prop in params) {
                (<typeof prop>instance.options[prop]) = params[prop] as typeof prop
            }
        }
        for (const prop in instance.requestedCapabilities) {
            delete instance.requestedCapabilities[prop as keyof typeof instance.requestedCapabilities]
        }

        const driverPid = instance.capabilities['wdio:driverPID']
        instance.sessionId = sessionId
        instance.capabilities = newSessionCapabilities
        if (!driverProcess?.pid) {
            instance.capabilities['wdio:driverPID'] = driverPid
        }
        Object.assign(instance.requestedCapabilities, capabilities)

        /**
         * reconnect to new Bidi session
         */
        if (isBidi(instance.capabilities || {})) {
            const bidiReqOpts = getBidiRequestOptions(instance.options.strictSSL, instance.options.headers)
            const isConnected = await instance._bidiHandler?.reconnect(newSessionCapabilities.webSocketUrl as unknown as string, bidiReqOpts)
            if (instance._bidiHandler && isConnected) {
                const { isMobile } = sessionEnvironmentDetector({ capabilities: newSessionCapabilities, requestedCapabilities: capabilities })
                await listenToBidiEvents(instance, instance._bidiHandler, newSessionCapabilities, capabilities, isMobile, instance.options.bidiConnectTimeout ?? DEFAULT_CONNECT_TIMEOUT)
            }
        }

        return sessionId
    }

    static get WebDriver() {
        return WebDriver
    }
}

/**
 * Helper methods consumed by webdriverio package
 */
export { getPrototype, DEFAULTS, command, getEnvironmentVars, initiateBidi, parseBidiMessage, WebDriver }
export { runClassicProtocolCommand, type ClassicHistoryCommand, type ClassicProtocolCommand } from './classicProtocolCommand.js'
export * from './types.js'
export * from './constants.js'
export * from './bidi/handler.js'
export { BIDI_MASK, BIDI_SCRIPT_TIMEOUT } from './bidi/core.js'
export { isSessionEndedError, isBidiConnectionClosed } from './sessionEnded.js'
export * as local from './bidi/localTypes.js'
export * as remote from './bidi/remoteTypes.js'
