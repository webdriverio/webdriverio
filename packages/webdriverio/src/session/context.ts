import type { local } from 'webdriver'
import logger from '@wdio/logger'

import { SessionManager } from './session.js'
import { getMobileContext, getNativeContext } from '../utils/mobile.js'
import { environment } from '../environment.js'
import { logBackgroundError } from '../utils/sessionEnded.js'
import { isBidiCaptureEvent } from '../utils/screenshotEvents.js'

const log = logger('webdriverio:context')
const COMMANDS_REQUIRING_RESET = ['deleteSession', 'refresh', 'switchToParentFrame']

/**
 * Any HTTP command (Classic, Chromium, Appium, Selenium) reaches the session's
 * single focused window/frame, which concurrent tests share. An allowlist fails
 * closed for any command not explicitly vetted. Safe means: does not read or
 * mutate the focused window/frame AND does not change state shared by every
 * concurrent test.
 */
export const PARALLEL_SAFE_CLASSIC_COMMANDS: readonly string[] = ['status', 'getTimeouts', 'getWindowHandles']

const SESSION_GLOBAL_COMMANDS: readonly string[] = ['deleteSession', 'newSession', 'setTimeouts']
const ALERT_COMMANDS: readonly string[] = ['acceptAlert', 'dismissAlert', 'getAlertText', 'sendAlertText']
const COMPUTED_A11Y_COMMANDS: readonly string[] = ['getElementComputedRole', 'getElementComputedLabel']

function parallelModeError(command: string) {
    if (SESSION_GLOBAL_COMMANDS.includes(command)) {
        return `${command} cannot run inside a parallel test: it changes the session that all concurrently running tests share ` +
            '(browser.reloadSession() sends deleteSession, browser.setTimeout() sends setTimeouts). ' +
            'Call it outside the test, e.g. in the `before` config hook.'
    }
    if (ALERT_COMMANDS.includes(command)) {
        return `${command} is not supported in parallel mode: alerts belong to a browsing context. ` +
            'Use the per-context API instead on the context `browser.url()` returns, e.g. `const page = await browser.url(url); await page.acceptAlert()` ' +
            '(also `dismissAlert()` and `getAlertText()` on the BrowsingContext).'
    }
    if (COMPUTED_A11Y_COMMANDS.includes(command)) {
        return `${command} is not supported in parallel mode: WebDriver BiDi has no command to read an element's computed role or label.`
    }
    return `${command} is not supported in parallel mode — ` +
        "WebDriver Classic commands act on the session's focused window, which concurrent tests share. " +
        `If you did not call ${command} yourself, a WebdriverIO command fell back to WebDriver Classic — please report it.`
}

/**
 * Per-test context override for parallel it() execution.
 *
 * When tests run in parallel (each in its own browsing context), the
 * framework sets a context ID here via `AsyncLocalStorage.run()`.
 * `getCurrentContext()` checks this first, so every command
 * (url, $, click, setValue, getText, etc.) automatically targets
 * the correct browsing context.
 *
 * Outside parallel execution (sequential mode), the store is empty
 * and behavior falls back to the session-global `#currentContext`.
 */
/** Key used to expose the parallel context store on the browser instance. */
export const PARALLEL_CONTEXT_STORE_KEY = '__parallelContextStore'

/** Key used to expose the set of framework-managed parallel contexts. */
export const PARALLEL_CONTEXTS_KEY = '__parallelContexts'

/**
 * Minimal surface of `AsyncLocalStorage<string>`. The browser bundle must not
 * import `node:async_hooks`, so the Node entry registers the real store.
 */
export interface ParallelContextStore {
    getStore(): string | undefined
    run<T>(contextId: string, fn: () => T): T
}

const noopParallelContextStore: ParallelContextStore = {
    getStore: () => undefined,
    run: (_contextId, fn) => fn()
}

let parallelContextStore: ParallelContextStore = noopParallelContextStore

export function setParallelContextStore(store: ParallelContextStore) {
    parallelContextStore = store
}

/**
 * Contexts created by the parallel framework adapters (one tab per test).
 * The session-global ContextManager must not re-anchor on navigations that
 * happen inside these: each test owns its context via the ALS store, and
 * re-anchoring (browsingContextGetTree + switchToWindow) would add a round
 * trip per test navigation and mutate shared session-global state across
 * concurrent tests.
 */
const parallelContexts = new Set<string>()

export function registerParallelContext(contextId: string) {
    parallelContexts.add(contextId)
}

export function unregisterParallelContext(contextId: string) {
    parallelContexts.delete(contextId)
}

export function isParallelContext(contextId: string): boolean {
    return parallelContexts.has(contextId)
}

/**
 * Returns the parallel context store. The framework uses this to
 * create per-test scopes:
 *
 *   parallelContextStore.run(contextId, async () => {
 *       await test.fn()  // all commands target contextId
 *   })
 */
export function getParallelContextStore() {
    return parallelContextStore
}

export function getContextManager(browser: WebdriverIO.Browser) {
    return SessionManager.getSessionManager(browser, ContextManager)
}

/**
 * The instances of multi-remote browsers and their instance names. A browser
 * remains an instance of a multi-remote browser when its session manager is
 * recreated by reloadSession().
 */
const multiRemoteInstances = new WeakMap<WebdriverIO.Browser, string>()

export function registerMultiRemoteInstance(browser: WebdriverIO.Browser, instanceName: string) {
    multiRemoteInstances.set(browser, instanceName)
}

export type FlatContextTree = Omit<local.BrowsingContextInfo, 'children'> & { children: string[] }

interface WindowSwitches {
    /**
     * the `switchToWindow` commands without a result yet, in the order they were sent. A switch
     * is superseded when one sent after it succeeds, or a newer transition sets the context.
     */
    pending: { handle: string, body: unknown, superseded?: boolean }[]
    /**
     * the context to go back to when the pending switches fail: the one before the switches
     * (or that a newer transition set), then the handle of each switch that succeeds, in the
     * order of the results
     */
    context?: string
}

/**
 * The context that `switchToWindow` commands give: the target of the last one without a
 * result yet that is not superseded, or else the context to go back to.
 */
function windowSwitchTarget ({ pending, context }: WindowSwitches) {
    for (let i = pending.length - 1; i >= 0; i--) {
        if (!pending[i].superseded) {
            return pending[i].handle
        }
    }
    return context
}

/**
 * The pending switch a result is for. The command and the result event of a request share
 * its body, so a switch to a handle that is pending more than once is still the right one.
 */
function findWindowSwitch ({ pending }: WindowSwitches, body: unknown, handle: string) {
    const index = pending.findIndex((pendingSwitch) => pendingSwitch.body === body)
    return index > -1 ? index : pending.findIndex((pendingSwitch) => pendingSwitch.handle === handle)
}

/**
 * This class is responsible for managing context in a WebDriver session. Many BiDi commands
 * require to be executed in a specific context. This class is responsible for keeping track
 * of the current context and providing the current context the user is in.
 */
export class ContextManager extends SessionManager {
    #browser: WebdriverIO.Browser
    #currentContext?: string
    #mobileContext?: string
    #isNativeContext: boolean
    #getContextSupport = true
    #currentWindowHandle?: string
    /**
     * the `switchToWindow` commands without a result yet, and the context to go back to when they fail
     */
    #windowSwitches?: WindowSwitches
    /**
     * the tabs a successful `switchToWindow` selected, until a find there returns elements
     */
    #switchedWindows = new Set<string>()
    // only BiDi finds use (and clear) the mark
    #markSwitchedWindows: boolean
    #onCommandResultBidiAndClassicListener: (event: { command: string, result: unknown, body: unknown }) => void
    #onCommandListener: (event: { command: string, body: unknown, endpoint?: string }) => void
    #onCommandResultMobileListener: (event: { command: string, result: unknown }) => void
    #navigationStartedListener: (nav: local.BrowsingContextNavigationInfo) => void
    #destroyedListener: (destroyed: local.BrowsingContextInfo) => void

    constructor(browser: WebdriverIO.Browser) {
        super(browser, 'ContextManager')
        this.#browser = browser
        const capabilities = this.#browser.capabilities
        /**
         * Expose the parallel context store and experimental Bidi flag
         * on the browser instance so the Mocha framework adapter can
         * access them without importing from 'webdriverio'.
         */
        ;(browser as unknown as Record<string, unknown>)[PARALLEL_CONTEXT_STORE_KEY] = parallelContextStore
        // Expose the parallel-context registry so the framework adapters can
        // register/unregister the tabs they create per test.
        ;(browser as unknown as Record<string, unknown>)[PARALLEL_CONTEXTS_KEY] = parallelContexts
        // Cache the capability flag so per-command checks are O(1)
        const reqCaps = browser.requestedCapabilities as unknown as Record<string, unknown> | undefined
        const sessCaps = browser.capabilities as unknown as Record<string, unknown> | undefined
        ;(browser as unknown as Record<string, unknown>).__bidiCommandsEnabled = !!(
            reqCaps?.['wdio:experimentalBiDiCommands'] || sessCaps?.['wdio:experimentalBiDiCommands']
        )

        this.#isNativeContext = getNativeContext({ capabilities, isMobile: this.#browser.isMobile })
        this.#mobileContext = getMobileContext({
            capabilities,
            isAndroid: this.#browser.isAndroid,
            isNativeContext: this.#isNativeContext
        })

        this.#markSwitchedWindows = this.isEnabled()
        this.#onCommandResultBidiAndClassicListener = this.#onCommandResultBidiAndClassic.bind(this)
        this.#onCommandListener = this.#onCommand.bind(this)
        this.#onCommandResultMobileListener = this.#onCommandResultMobile.bind(this)
        this.#navigationStartedListener = this.#navigationStarted.bind(this)
        this.#destroyedListener = this.#contextDestroyed.bind(this)

        /**
         * Listens for the 'getWindowHandle' and 'switchToWindow' browser commands
         * to cache the current window handle. (classic + bidi)
         */
        this.#browser.on('result', this.#onCommandResultBidiAndClassicListener)

        // only listen to command events if we are in a bidi session or a mobile session
        // Adding the check for mobile in the `this.isEnabled()` method breaking the method and throws
        // `Test execution failed: TypeError: __privateGet(...).sessionSubscribe is not a function`
        if (!this.isEnabled() && !this.#browser.isMobile) {
            return
        }

        /**
         * Listens for the 'switchToWindow' browser command to handle context changes.
         * Updates the browsingContext with the context passed in 'switchToWindow'.
         */
        this.#browser.on('command', this.#onCommandListener)

        /**
         * Listens for the 'closeWindow' browser command to handle context changes.
         */
        if (this.#browser.isMobile) {
            this.#browser.on('result', this.#onCommandResultMobileListener)
        } else {
            /**
             * Listen to the 'browsingContext.navigationStarted' event to handle context changes
             * through navigation within e.g. frames.
             */
            /**
             * not awaited: an error has no caller, e.g. when the session ends at once
             */
            this.#browser.sessionSubscribe({
                events: ['browsingContext.navigationStarted', 'browsingContext.contextDestroyed']
            }).catch((err) => logBackgroundError(log, 'Failed to subscribe to the navigation events of the context manager', err, this.#browser))
            this.#browser.on('browsingContext.navigationStarted', this.#navigationStartedListener)
            this.#browser.on('browsingContext.contextDestroyed', this.#destroyedListener)
        }
    }

    removeListeners(): void {
        super.removeListeners()
        this.#browser.off('result', this.#onCommandResultBidiAndClassicListener)
        this.#browser.off('command', this.#onCommandListener)
        if (this.#browser.isMobile) {
            this.#browser.off('result', this.#onCommandResultMobileListener)
        } else {
            this.#browser.off('browsingContext.navigationStarted', this.#navigationStartedListener)
            this.#browser.off('browsingContext.contextDestroyed', this.#destroyedListener)
        }
    }

    async #navigationStarted(nav: local.BrowsingContextNavigationInfo) {
        /**
         * no need to do anything as we navigate within the same context
         */
        if (!this.#currentContext || nav.context === this.#currentContext) {
            return
        }

        /**
         * Parallel test tabs are owned by their ALS-scoped test. Do not
         * re-anchor the session-global context on their navigations — that
         * would trigger a browsingContextGetTree + switchToWindow per test
         * navigation and mutate shared state across concurrent tests.
         */
        if (isParallelContext(nav.context)) {
            return
        }

        /**
         * a navigation event may have changed the tree structure, so we need to get the
         * current tree and see if our context is still there, if not, we need to reset
         * the context to the first context in the tree.
         */
        try {
            const { contexts } = await this.#browser.browsingContextGetTree({})
            /**
             * check if the context is still in the tree, if not, switch to...
             */
            const hasContext = this.findContext(this.#currentContext, contexts, 'byContextId')
            /**
             * ...the context we are navigating to
             */
            const newContext = contexts.find((context) => context.context === nav.context)
            if (!hasContext && newContext) {
                this.setCurrentContext(newContext.context)
                await this.#browser.switchToWindow(this.#currentContext)
                return
            }
        } catch (err) {
            /**
             * an event handler has no caller to give the error to, e.g. when the
             * session ends while the tree is requested
             */
            logBackgroundError(log, `Failed to update the context after a navigation in "${nav.context}"`, err, this.#browser)
        }
    }

    async #contextDestroyed(destroyed: local.BrowsingContextInfo) {
        this.#switchedWindows.delete(destroyed.context)

        /**
         * A `switchToWindow` that fails goes back to the context from before it. If that
         * context is gone (e.g. the page removed the frame), the next command resolves the
         * window the driver is in instead.
         */
        const switches = this.#windowSwitches
        if (switches?.context && this.findContext(switches.context, [destroyed], 'byContextId')) {
            switches.context = undefined
        }

        /**
         * no need to do anything if the destroyed context is not the current one
         */
        if (!this.#currentContext || destroyed.context !== this.#currentContext) {
            return
        }

        /**
         * the current context was destroyed, e.g. when the user closes a tab or
         * popup window, so reset the current context and switch to a remaining
         * window to avoid running subsequent commands against a context that no
         * longer exists.
         */
        this.#currentWindowHandle = undefined
        this.#currentContext = undefined

        let handle: string | undefined
        try {
            /**
             * if the destroyed context is a child frame, resolve the top-level
             * context it belongs to rather than switching to a potentially
             * unrelated top-level window
             */
            if (destroyed.parent) {
                handle = await this.#getTopLevelContext(destroyed.parent)
            }

            if (!handle) {
                const windowHandles = await this.#browser.getWindowHandles()
                handle = windowHandles.find((windowHandle) => windowHandle !== destroyed.context) ?? windowHandles[0]
            }

            if (!handle) {
                return
            }

            /**
             * a newer context transition may have happened while the recovery
             * was resolving, in which case the cached context is already set
             * and must not be overwritten
             */
            if (this.#currentContext) {
                return
            }

            await this.#browser.switchToWindow(handle)

            /**
             * a newer context transition may also happen while the recovery
             * switch is pending, so only cache the handle if no other
             * transition took over in the meantime
             */
            if (this.#currentContext && this.#currentContext !== handle) {
                return
            }
            this.setCurrentContext(handle)
        } catch (err) {
            /**
             * the recovery switch failed (e.g. the target handle is already
             * gone), so clear the cached context to force a re-initialization
             * on the next `getCurrentContext()` call, unless a newer transition
             * already took over
             */
            if (!this.#currentContext || this.#currentContext === handle) {
                this.#currentContext = undefined
                this.#currentWindowHandle = undefined
            }
            logBackgroundError(log, `Failed to switch context after "${destroyed.context}" was destroyed`, err, this.#browser)
        }
    }

    /**
     * Resolve the top-level context of a given context id, e.g. the top-level
     * browsing context a child frame belongs to.
     * @param contextId the context id to resolve the top-level context for
     * @returns the top-level context id, or undefined if it can't be found
     */
    async #getTopLevelContext(contextId: string) {
        const { contexts } = await this.#browser.browsingContextGetTree({})
        // Child entries in getTree omit parent, so find the root containing the context.
        return contexts.find((context) =>
            this.findContext(contextId, [context], 'byContextId')
        )?.context
    }

    /**
     * Whether `switchToWindow` selected this tab and no find there returned elements yet.
     */
    isSwitchedWindow(context: string) {
        return this.#switchedWindows.has(context)
    }

    clearSwitchedWindow(context: string) {
        this.#switchedWindows.delete(context)
    }

    #onCommandResultBidiAndClassic(event: { command: string, result: unknown, body: unknown }) {
        /**
         * Update current window handle when 'getWindowHandle' succeeds
         */
        if (event.command === 'getWindowHandle') {
            const windowHandle = (event.result as { value?: string }).value || undefined
            this.#currentWindowHandle = windowHandle
        }

        /**
         * `switchToWindow` returns null on success, so the handle comes from the request body
         */
        if (event.command === 'switchToWindow') {
            // the result of a wrapper, e.g. of an overwritten `switchToWindow`, has no body
            const handle = (event.body as { handle?: unknown } | undefined)?.handle
            if (typeof handle !== 'string') {
                return
            }
            const err = (event.result as { error?: unknown }).error || undefined
            // Only update current window handle when 'switchToWindow' has no error
            if (!err) {
                if (handle !== this.#currentWindowHandle && this.#markSwitchedWindows) {
                    this.#switchedWindows.add(handle)
                }
                this.#currentWindowHandle = handle
            }

            const switches = this.#windowSwitches
            const index = switches ? findWindowSwitch(switches, event.body, handle) : -1
            if (switches && index > -1) {
                // no newer transition changed the context while the switch ran
                const unchanged = this.#currentContext === windowSwitchTarget(switches)
                if (!err) {
                    /**
                     * The driver is in this window now. The results can come in another order
                     * than the switches were sent, so a switch sent before this one is not where
                     * commands go until its own result shows where the driver is.
                     */
                    switches.context = handle
                    switches.pending.slice(0, index).forEach((pending) => { pending.superseded = true })
                }
                switches.pending.splice(index, 1)
                /**
                 * A switch that fails (e.g. the handle is of a closed tab) leaves the driver in the
                 * window it was in, so BiDi commands go there again instead of to the handle that
                 * failed, or to the target of a later switch that has no result yet.
                 */
                if (unchanged) {
                    this.#setWindowSwitchContext(windowSwitchTarget(switches))
                }
                if (switches.pending.length === 0) {
                    this.#windowSwitches = undefined
                }
            }
        }
    }

    #onCommand(event: { command: string, body: unknown, endpoint?: string }) {
        // wrapper events also fire for BiDi overrides; only the HTTP request (with `endpoint`) reaches the focused window,
        // except the reporter events of a BiDi capture, which copy the Classic `endpoint`
        if (
            typeof event.endpoint === 'string' &&
            parallelContextStore.getStore() &&
            !PARALLEL_SAFE_CLASSIC_COMMANDS.includes(event.command) &&
            !isBidiCaptureEvent(event)
        ) {
            throw new Error(parallelModeError(event.command))
        }

        /**
         * update frame context if user switches using 'switchToParentFrame'
         */
        if (event.command === 'switchToParentFrame') {
            if (!this.#currentContext) {
                return
            }

            return this.#browser.browsingContextGetTree({}).then(({ contexts }) => {
                const parentContext = this.findParentContext(this.#currentContext!, contexts)
                if (!parentContext) {
                    /**
                     * Nothing in the tree has this context as a child, which means one of
                     * two very different things. If the context is still in the tree it is
                     * simply a top-level one and there is nowhere to step up to, so this
                     * stays a no-op. If it is gone from the tree the page destroyed it,
                     * and keeping it cached would send every following BiDi command to a
                     * frame that does not exist with no way for a user to clear it, so
                     * drop it and let the next command resolve the context again.
                     */
                    const stillInTree = this.findContext(this.#currentContext!, contexts, 'byContextId')
                    if (stillInTree) {
                        return
                    }

                    this.#currentContext = undefined
                    this.#currentWindowHandle = undefined
                    return
                }
                this.setCurrentContext(parentContext.context)
            }).catch((err: Error) => {
                logBackgroundError(log, 'Failed to update the context after switchToParentFrame', err, this.#browser)
            })
        }

        /**
         * update frame context if user switches using 'switchToWindow'
         * which is WebDriver Classic only
         */
        if (event.command === 'switchToWindow') {
            /**
             * The event of a wrapper, e.g. of an overwritten `switchToWindow`, has the arguments
             * as its body. The request it sends has the handle and gets a result.
             */
            const handle = (event.body as { handle?: unknown } | undefined)?.handle
            if (typeof handle === 'string') {
                const switches = this.#windowSwitches ??= { pending: [], context: this.#currentContext }
                /**
                 * Switches can overlap, e.g. when one is not awaited. While the context is still
                 * the one the pending switches give, the driver is in `switches.context`, and the
                 * target of a switch without a result is not known to be valid. Otherwise a newer
                 * transition set the context after the pending switches were sent.
                 */
                if (this.#currentContext !== windowSwitchTarget(switches)) {
                    switches.context = this.#currentContext
                    switches.pending.forEach((pending) => { pending.superseded = true })
                }
                switches.pending.push({ handle, body: event.body })
                this.setCurrentContext(handle)
            }
        }

        /**
         * reset current context if:
         *   - user uses 'switchToParentFrame' which only impacts WebDriver Classic commands
         *   - user uses 'refresh' which resets the context in Classic and so should in Bidi
         *   - user uses 'reload' to reload the session
         */
        if (COMMANDS_REQUIRING_RESET.includes(event.command)) {
            this.#currentContext = undefined
        }

        /**
         * Keep track of the context to which we switch
         */
        if (this.#browser.isMobile && event.command === 'switchAppiumContext') {
            this.#mobileContext = (event.body as { name: string }).name
        }
    }

    #onCommandResultMobile(event: { command: string, result: unknown }) {
        if (event.command === 'getAppiumContext') {
            this.#setAppiumContext((event.result as { value: string }).value)
        }
        if (
            event.command === 'switchAppiumContext' &&
            (event.result as { value: string | null }).value === null &&
            this.#mobileContext
        ) {
            this.#setAppiumContext(this.#mobileContext, true)
        }
    }

    /**
     * Track the Appium context name (`NATIVE_APP`, `CHROMIUM`, `WEBVIEW_<pkg>`).
     * In a BiDi session that name is not a browsing context id, so it does not
     * become the current context: when the Appium context changes, the current
     * context is reset and `getCurrentContext()` resolves the window handle again.
     */
    #setAppiumContext (name: string, switched = false) {
        if (!this.#browser.isBidi) {
            return this.setCurrentContext(name)
        }

        const changed = switched || name !== this.#mobileContext
        this.#isNativeContext = name ? name === 'NATIVE_APP' : this.#isNativeContext
        this.#mobileContext = name || undefined
        if (changed) {
            this.#currentContext = undefined
        }
    }

    /**
     * set context at the start of the session
     */
    async initialize () {
        /**
         * don't run this in unit tests
         */
        if (environment.value.variables.WDIO_UNIT_TESTS) {
            return ''
        }

        /**
         * If we're in a mobile context, we need to get the current context if it's not already set.
         */
        if (
            this.#browser.isMobile &&
            !this.#isNativeContext &&
            !this.#mobileContext &&
            this.#getContextSupport
        ) {
            const context = await this.#browser.getContext().catch((err) => {
                log.warn(
                    `Error getting context: ${err}\n\n` +
                    `WebDriver capabilities: ${JSON.stringify(this.#browser.capabilities)}\n` +
                    `Requested WebDriver capabilities: ${JSON.stringify(this.#browser.requestedCapabilities)}`
                )

                /**
                 * Avoid continuing fetching the context if the environment does not support it
                 */
                if (err.message.includes('Request failed with status code 405')) {
                    this.#getContextSupport = false
                }

                return undefined
            })
            this.#mobileContext = typeof context === 'string'
                ? context
                : typeof context === 'object'
                    ? context.id
                    : undefined
        }

        /**
         * in a BiDi session a web context is addressed by its window handle, the
         * Appium context name (e.g. `CHROMIUM`) is not a browsing context id
         */
        const useWindowHandle = this.#browser.isBidi && !this.#isNativeContext
        const windowHandle = (!useWindowHandle && this.#mobileContext) || await this.#browser.getWindowHandle()
        this.setCurrentContext(windowHandle)
        return windowHandle
    }

    /**
     * Set the context that `switchToWindow` results give. The switch set it through
     * `setCurrentContext`, so going back does the same, e.g. for the Appium context of a
     * Classic session. Without a context, the next command resolves the window again.
     */
    #setWindowSwitchContext (context?: string) {
        if (context) {
            this.setCurrentContext(context)
        } else {
            this.#currentContext = undefined
        }
    }

    /**
     * Set the context that BiDi commands target. In a BiDi session this is a
     * browsing context id (window handle), never an Appium context name, so it
     * does not change the tracked Appium context.
     */
    setCurrentContext (context: string) {
        this.#currentContext = context
        if (this.#browser.isMobile && !this.#browser.isBidi) {
            this.#isNativeContext = context ? context === 'NATIVE_APP' : this.#isNativeContext
            this.#mobileContext = context || undefined
        }
    }

    async getCurrentContext () {
        /**
         * If a parallel test scope is active, return that test's
         * assigned context instead of the session-global one.
         * Commands that resolve their target through the
         * ContextManager (url, $, click, setValue, getText, etc.)
         * pick up the correct context this way. Commands without
         * a context parameter — the classic element endpoints in
         * the element command files, url.ts and actions/base.ts —
         * need explicit Bidi branches instead. No Proxy is used.
         */
        const parallelCtx = parallelContextStore.getStore()
        if (parallelCtx) {
            return parallelCtx
        }

        if (!this.#currentContext) {
            return this.initialize()
        }
        return this.#currentContext
    }

    /**
     * Browsing context id the emulation commands target. Several BiDi emulation
     * commands reject a call that is not aimed at a top-level traversable, and
     * a child frame id is not one. Resolve the frame the user is in to the
     * top-level context that contains it.
     */
    async getCurrentTopLevelContext () {
        const current = await this.getCurrentContext()
        if (!current) {
            return current
        }
        return await this.#getTopLevelContext(current) ?? current
    }

    /**
     * Sets the cached current window handle value.
     * @param handle current window handle to set
     */
    setCurrentWindowHandle (handle?: string) {
        this.#currentWindowHandle = handle
    }

    /**
     * Returns the cached window handle.
     *
     * @returns the current window handle, or undefined if the current window is closed.
     */
    getCurrentWindowHandle() {
        return this.#currentWindowHandle
    }

    /**
     * Select the first remaining window after `closeWindow`. The `closeWindow`
     * command awaits it, so a WebDriver Classic command after it does not run
     * in the closed window.
     * @param windowHandles the remaining window handles that `closeWindow` returns
     */
    async switchToRemainingWindow (windowHandles?: string[]) {
        this.#currentWindowHandle = undefined
        if (!windowHandles?.length) {
            this.#currentContext = undefined
            this.#windowSwitches = undefined

            /**
             * Each multi-remote instance owns a separate session. Ending one
             * must leave the other instances available to the test (#15043).
             * A protocol failure rejects before this method is called.
             */
            const instanceName = multiRemoteInstances.get(this.#browser)
            if (typeof instanceName === 'string') {
                log.warn(
                    `All windows of the multi-remote instance "${instanceName}" (session "${this.#browser.sessionId}") ` +
                    'were closed, so its session ended. The other instances keep running, but a command on the ' +
                    'multi-remote browser still runs on this instance and fails. Use the other instances directly ' +
                    'or through `select()`.'
                )
                return
            }
            throw new Error('All window handles were removed, causing WebdriverIO to close the session.')
        }
        this.#currentContext = windowHandles[0]
        try {
            await this.#browser.switchToWindow(this.#currentContext)
        } catch (err) {
            /**
             * the window is closed, so a failed switch does not fail `closeWindow`, e.g. when the session ends at once
             */
            logBackgroundError(log, `Failed to switch to window "${windowHandles[0]}" after closeWindow`, err, this.#browser)
        }
    }

    get isNativeContext() {
        return this.#isNativeContext
    }

    get mobileContext() {
        return this.#mobileContext
    }

    /**
     * Get the flat context tree for the current session
     * @returns a flat list of all contexts in the current session
     */
    async getFlatContextTree (): Promise<Record<string, FlatContextTree>> {
        const tree = await this.#browser.browsingContextGetTree({})

        const mapContext = (context: local.BrowsingContextInfo): string[] => [
            context.context,
            ...(context.children || []).map(mapContext).flat(Infinity) as string[]
        ]

        /**
         * transform context tree into a flat list of context objects with references
         * to children
         */
        const allContexts: Record<string, FlatContextTree> = tree.contexts.map(mapContext).flat(Infinity)
            .reduce((acc, ctx: string) => {
                const context = this.findContext(ctx, tree.contexts, 'byContextId')
                acc[ctx] = context as unknown as FlatContextTree
                return acc
            }, {} as Record<string, FlatContextTree>)
        return allContexts
    }

    /**
     * Find the parent context of a given context id
     * @param contextId the context id you want to find the parent of
     * @param contexts  the list of contexts to search through returned from `browsingContextGetTree`
     * @returns         the parent context of the context with the given id
     */
    findParentContext (contextId: string, contexts: local.BrowsingContextInfoList): local.BrowsingContextInfo | undefined {
        for (const context of contexts) {
            if (context.children?.some((child) => child.context === contextId)) {
                return context
            }

            if (Array.isArray(context.children) && context.children.length > 0) {
                const result = this.findParentContext(contextId, context.children)
                if (result) {
                    return result
                }
            }
        }

        return undefined
    }

    /**
     * Find a context by URL or ID
     * @param urlOrId     The URL or ID of the context to find
     * @param contexts    The list of contexts to search through returned from `browsingContextGetTree`
     * @param matcherType The type of matcher to use to find the context
     * @returns           The context with the given URL or ID
     */
    findContext (
        urlOrId: string,
        contexts: local.BrowsingContextInfoList | null,
        matcherType: 'byUrl' | 'byUrlContaining' | 'byContextId'
    ): local.BrowsingContextInfo | undefined {
        const matcher = {
            byUrl,
            byUrlContaining,
            byContextId
        }[matcherType]
        for (const context of contexts || []) {
            if (matcher(context, urlOrId)) {
                return context
            }

            if (Array.isArray(context.children) && context.children.length > 0) {
                const result = this.findContext(urlOrId, context.children, matcherType)
                if (result) {
                    return result
                }
            }
        }

        return undefined
    }
}

function byUrl (context: local.BrowsingContextInfo, url: string) {
    return context.url === url
}

function byUrlContaining (context: local.BrowsingContextInfo, url: string) {
    return context.url.includes(url)
}

function byContextId (context: local.BrowsingContextInfo, contextId: string) {
    return context.context === contextId
}
