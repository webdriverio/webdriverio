/* eslint-disable @typescript-eslint/no-explicit-any */
import logger from '@wdio/logger'

import WebDriver, { DEFAULTS } from 'webdriver'
import { validateConfig } from '@wdio/config'
import { enableFileLogging, wrapCommand, isBidi, resolveCustomCommandOptions } from '@wdio/utils'
import type { Options, Capabilities } from '@wdio/types'
import type * as WebDriverTypes from 'webdriver'

import MultiRemote from './multiRemote.js'
import SevereServiceErrorImport from './utils/SevereServiceError.js'
import detectBackend from './utils/detectBackend.js'
import { getProtocolDriver } from './utils/driver.js'
import { WDIO_DEFAULTS, Key as KeyConstant } from './constants.js'
import { getPrototype, addLocatorStrategyHandler, isStub } from './utils/index.js'
import { registerSessionManager } from './session/index.js'
import { markAttachedSession } from './utils/scriptTimeout.js'
import { enableBrowsingContextCommands } from './browsingContext.js'
import { environment } from './environment.js'

import { applyBidiBrowserOverwrites } from './utils/bidi/browserOverwrites.js'
import type { AttachOptions, CustomCommandOptions } from './types.js'
import { IMPLICIT_WAIT_EXCLUSION_LIST } from './middlewares.js'

export * from './types.js'
export { PARALLEL_CONTEXT_STORE_KEY } from './session/context.js'
export const Key = KeyConstant
export const SevereServiceError = SevereServiceErrorImport
/**
 * Thrown by `$` when the selector matches more than one element and strict mode
 * is enabled, see https://webdriver.io/docs/selectors#strict-mode
 */
export { StrictSelectorError } from './utils/strictMode.js'
/**
 * The session's context pointer. The session REPL uses this to aim
 * `browser.$` and `browser.execute` at a frame it is holding. Public
 * commands do not move that pointer.
 */
export { getContextManager } from './session/context.js'
/**
 * Device descriptors used by `browser.emulate('device', name)`
 */
export { deviceDescriptorsSource, type DeviceName } from './deviceDescriptorsSource.js'
/**
 * Brands of WebdriverIO objects: `value[WDIO_KIND]` is `'browser'`, `'element'`,
 * `'element-array'`, `'mock'` or `'browsing-context'`, and `value[WDIO_CHAINABLE]` is
 * `true` on an unresolved `$()`.
 * They are `Symbol.for('wdio.kind')` and `Symbol.for('wdio.chainable')`, so other
 * packages can read them without an import.
 */
export { WDIO_KIND, WDIO_CHAINABLE, type WdioKind } from '@wdio/utils'

/**
 * A method to create a new session with WebdriverIO.
 *
 * <b>
 * NOTE: If you hit "error TS2694: Namespace 'global.WebdriverIO' has no exported member 'Browser'" when using typescript,
 * add "@wdio/globals/types" into tsconfig.json's "types" array will solve it: <code> { "compilerOptions": { "types": ["@wdio/globals/types"] } } </code>
 * </b>
 *
 * @param params Options to create the session with
 * @param remoteModifier Modifier function to change the monad object
 * @return browser object with sessionId
 * @see <a href="https://webdriver.io/docs/typescript">Typescript setup</a>
 */
export const remote = async function (
    params: Capabilities.WebdriverIOConfig,
    remoteModifier?: (client: WebDriverTypes.Client, options: Capabilities.WebdriverIOConfig) => WebDriverTypes.Client
): Promise<WebdriverIO.Browser> {
    // `userCommandEvents` is a boolean or an object, so it is kept here and not in the typed defaults table
    const keysToKeep = (environment.value.variables.WDIO_WORKER_ID ? Object.keys(params) : [...Object.keys(DEFAULTS), 'userCommandEvents']) as (keyof Capabilities.WebdriverIOConfig)[]
    const config = validateConfig<Capabilities.WebdriverIOConfig>(WDIO_DEFAULTS, params, keysToKeep)

    /**
     * in a worker, keep its log file
     */
    await enableFileLogging(config.outputDir, { keepLogPath: true })
    logger.setLogLevelsConfig(config.logLevels, config.logLevel)

    const modifier = (client: WebDriverTypes.Client, options: Capabilities.WebdriverIOConfig) => {
        /**
         * overwrite instance options with default values of the protocol
         * package (without undefined properties)
         */
        Object.assign(options, Object.entries(config)
            .reduce((a, [k, v]) => (typeof v === 'undefined' ? a : { ...a, [k]: v }), {}))

        if (typeof remoteModifier === 'function') {
            client = remoteModifier(client, options)
        }

        return client
    }

    const { Driver, options } = await getProtocolDriver({ ...params, ...config })
    const prototype = getPrototype('browser')
    const instance = await Driver.newSession(options, modifier, prototype, wrapCommand, IMPLICIT_WAIT_EXCLUSION_LIST) as WebdriverIO.Browser
    if (!isStub(options.automationProtocol)) {
        enableBrowsingContextCommands(instance)
    }

    /**
     * we need to overwrite the original addCommand and overwriteCommand
     */
    if ((params as Options.Testrunner).framework && !isStub(params.automationProtocol)) {
        instance.addCommand = instance.addCommand.bind(instance)
        instance.overwriteCommand = instance.overwriteCommand.bind(instance)
    }

    instance.addLocatorStrategy = addLocatorStrategyHandler(instance)

    /**
     * protocol stub sessions are used before the real session starts (e.g. spec filtering).
     * They don't have full command coverage, so skip session manager initialization.
     */
    if (!isStub(options.automationProtocol)) {
        await registerSessionManager(instance)
    }

    applyBidiBrowserOverwrites(instance)

    return instance
}

export const attach = async function (attachOptions: AttachOptions): Promise<WebdriverIO.Browser> {
    /**
     * copy instances properties into new object
     */
    const params: Capabilities.WebdriverIOConfig & { requestedCapabilities: Capabilities.RequestedStandaloneCapabilities } = {
        automationProtocol: 'webdriver',
        ...detectBackend(attachOptions.options),
        ...attachOptions.options,
        ...attachOptions,
        capabilities: attachOptions.capabilities || {},
        requestedCapabilities: attachOptions.requestedCapabilities || {}
    }
    const prototype = getPrototype('browser')
    const { Driver } = await getProtocolDriver(params)

    const driver = Driver.attachToSession(
        params,
        undefined,
        prototype,
        wrapCommand
    ) as WebdriverIO.Browser
    enableBrowsingContextCommands(driver)
    driver.addLocatorStrategy = addLocatorStrategyHandler(driver)
    markAttachedSession(driver)

    /**
     * Wait for the Bidi handler to be connected before registering the session manager
     */
    const bidiHandler = isBidi(driver.capabilities) && '_bidiHandler' in driver
        ? driver['_bidiHandler'] as WebDriverTypes.BidiHandler
        : undefined
    try {
        await bidiHandler?.waitForConnected()
        await registerSessionManager(driver)
    } catch (err) {
        /**
         * nothing references the instance once this rejects, so close its
         * BiDi socket; the session stays open, it belongs to the caller
         */
        bidiHandler?.close()
        throw err
    }

    applyBidiBrowserOverwrites(driver)

    return driver
}

/**
 * WebdriverIO allows you to run multiple automated sessions in a single test.
 * This is handy when you're testing features that require multiple users (for example, chat or WebRTC applications).
 *
 * Instead of creating a couple of remote instances where you need to execute common commands like newSession() or url() on each instance,
 * you can simply create a multi-remote instance and control all browsers at the same time.
 *
 * <b>
 * NOTE: Multi-remote is not meant to execute all your tests in parallel.
 * It is intended to help coordinate multiple browsers and/or mobile devices for special integration tests (e.g. chat applications).
 * </b>
 *
 * @param params capabilities to choose desired devices.
 * @param automationProtocol
 * @return All remote instances, the first result represents the capability defined first in the capability object,
 * the second result the second capability and so on.
 *
 * @see <a href="https://webdriver.io/docs/multiremote">External document and example usage</a>.
 */
export const multiRemote = async function (
    params: Capabilities.RequestedMultiRemoteCapabilities,
    { automationProtocol }: { automationProtocol?: string } = {}
): Promise<WebdriverIO.MultiRemoteBrowser> {
    const browserNames = Object.keys(params)

    /**
     * create all instance sessions, then register them in capability order.
     * `Promise.all` keeps result order even when the sessions resolve out of order.
     * The first failure closes sessions that already started and rejects
     * immediately. A session that is still connecting closes itself when it
     * starts, so a live browser is not left open for the rest of that retry.
     */
    const started: WebdriverIO.Browser[] = []
    let startupFailed = false
    const pending = browserNames.map(async (browserName) => {
        const instance = await remote(params[browserName])
        if (startupFailed) {
            await instance.deleteSession()
            return [browserName, instance] as const
        }
        started.push(instance)
        return [browserName, instance] as const
    })
    let sessions: (readonly [string, WebdriverIO.Browser])[]
    try {
        sessions = await Promise.all(pending)
    } catch (err) {
        startupFailed = true
        const orphaned = started.splice(0)
        void Promise.allSettled(pending).then(() => {
            return Promise.allSettled(started.splice(0).map((instance) => instance.deleteSession()))
        })
        await Promise.allSettled(orphaned.map((instance) => instance.deleteSession()))
        throw err
    }
    return composeMultiRemote(sessions, automationProtocol)
}

/**
 * Creates a multi-remote browser from sessions that are already running, e.g. to
 * reuse them in a later test run. When attaching fails, the sessions stay open:
 * they belong to the caller.
 *
 * @param params attach options of each instance, by instance name
 * @param automationProtocol
 * @return multi-remote browser with the attached instances in the order of `params`
 */
export const attachMultiRemote = async function (
    params: Record<string, AttachOptions>,
    { automationProtocol }: { automationProtocol?: string } = {}
): Promise<WebdriverIO.MultiRemoteBrowser> {
    const browserNames = Object.keys(params)
    const results = await Promise.allSettled(browserNames.map((browserName) => attach(params[browserName])))
    const failure = results.find((result): result is PromiseRejectedResult => result.status === 'rejected')
    if (failure) {
        /**
         * nothing references the attached instances once this rejects, so
         * close their BiDi sockets; their sessions stay open
         */
        for (const result of results) {
            if (result.status === 'fulfilled') {
                (result.value as { _bidiHandler?: WebDriverTypes.BidiHandler })._bidiHandler?.close()
            }
        }
        throw failure.reason
    }
    const sessions = browserNames.map((browserName, i) => (
        [browserName, (results[i] as PromiseFulfilledResult<WebdriverIO.Browser>).value] as const
    ))
    return composeMultiRemote(sessions, automationProtocol)
}

async function composeMultiRemote (
    sessions: (readonly [string, WebdriverIO.Browser])[],
    automationProtocol?: string
): Promise<WebdriverIO.MultiRemoteBrowser> {
    const multibrowser = new MultiRemote()
    for (const [browserName, instance] of sessions) {
        await multibrowser.addInstance(browserName, instance)
    }

    /**
     * use attachToSession capability to wrap instances around blank pod
     */
    const prototype = getPrototype('browser')
    const firstBrowser = sessions[0]?.[1]
    const sessionParams = isStub(automationProtocol) || !firstBrowser ? undefined : {
        sessionId: '',
        logLevel: firstBrowser.options.logLevel
    }

    const ProtocolDriver = typeof automationProtocol === 'string'
        ? (await import(/* @vite-ignore */automationProtocol)).default
        : WebDriver
    const driver = ProtocolDriver.attachToSession(
        sessionParams,
        multibrowser.modifier.bind(multibrowser),
        prototype,
        wrapCommand
    ) as WebdriverIO.MultiRemoteBrowser

    /**
     * in order to get custom command overwritten or added to multi-remote instance
     * we need to pass in the prototype of the multibrowser
     */
    if (!isStub(automationProtocol)) {
        const origAddCommand = driver.addCommand.bind(driver)
        driver.addCommand = function (name: string, fn: any, options?: CustomCommandOptions<boolean>): void {
            const resolved = resolveCustomCommandOptions('addCommand', options)

            driver.instances.forEach(instanceName =>
                driver.getInstance(instanceName).addCommand(name, fn, resolved)
            )

            /**
             * browsing contexts belong to the instances, the multi-remote
             * object has none
             */
            if (resolved.attachToBrowsingContext) {
                return
            }

            return origAddCommand(
                name,
                fn,
                {
                    attachToElement: resolved.attachToElement,
                    proto: Object.getPrototypeOf(multibrowser.baseInstance),
                    instances: Object.fromEntries(multibrowser.instances)
                }
            )
        }

        const origOverwriteCommand = driver.overwriteCommand.bind(driver) as Function
        driver.overwriteCommand = ((name: string, fn: Function, options?: CustomCommandOptions<boolean>) => {
            const resolved = resolveCustomCommandOptions('overwriteCommand', options)
            if (resolved.attachToBrowsingContext) {
                driver.instances.forEach(instanceName =>
                    (driver.getInstance(instanceName).overwriteCommand as Function)(name, fn, resolved)
                )
                return
            }
            return origOverwriteCommand(
                name,
                fn,
                {
                    attachToElement: resolved.attachToElement,
                    proto: Object.getPrototypeOf(multibrowser.baseInstance),
                    instances: Object.fromEntries(multibrowser.instances)
                }
            )
        }) as typeof driver.overwriteCommand
    }

    driver.addLocatorStrategy = addLocatorStrategyHandler(driver)
    return driver
}
