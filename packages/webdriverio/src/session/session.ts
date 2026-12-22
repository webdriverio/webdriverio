import { environment } from '../environment.js'

/**
 * keyed by the manager class, not by its name: a minifier can give two classes the same name or none
 */
const sessionManager = new Map<Function, Map<WebdriverIO.Browser, SessionManager>>()

const listenerRegisteredSession = new Set<string>()

export class SessionManager {
    #browser: WebdriverIO.Browser
    #scope: string
    /**
     * the marker this instance added, or undefined when another instance
     * already owned the key and this one registered no listener
     */
    #ownedRegistrationId?: string

    /**
     * SessionManager constructor
     * Logic in here should be executed for all session singletons, e.g. remove instance
     * of itself when a session was deleted.
     * @param browser WebdriverIO.Browser
     * @param scope   scope of the session manager, e.g. context, network etc.
     */
    constructor(browser: WebdriverIO.Browser, scope: string) {
        this.#browser = browser
        this.#scope = scope
        const registrationId = `${this.#browser.sessionId}-${this.#scope}`
        if (!listenerRegisteredSession.has(registrationId)) {
            this.#browser.on('command', this.#onCommandListener)
            listenerRegisteredSession.add(registrationId)
            this.#ownedRegistrationId = registrationId
        }
    }

    #onCommandListener = this.#onCommand.bind(this)

    #onCommand(ev: { command: string }) {
        if (ev.command === 'deleteSession') {
            const sessionManagerInstances = sessionManager.get(this.constructor)
            const sessionManagerInstance = sessionManagerInstances?.get(this.#browser)
            if (sessionManagerInstance && sessionManagerInstances) {
                sessionManagerInstance.removeListeners()
                sessionManagerInstances.delete(this.#browser)
            }
        }
    }

    removeListeners() {
        this.#browser.off('command', this.#onCommandListener)
        /**
         * Release the registration marker together with the listener it guards,
         * but only the marker this instance added. It is what stops a second
         * manager for the same session and scope from registering a duplicate
         * listener, so leaving it behind after the listener is gone means a
         * manager created later for that same session never registers one at
         * all - and then never cleans itself up on `deleteSession`. It also
         * keeps the set growing for the lifetime of the process, one entry per
         * session and scope.
         *
         * An instance that did not register the listener must not clear the
         * marker either: its `off()` does not detach the owner's listener, so
         * releasing the key would let a later instance add a second one and
         * have two handlers act on the same `deleteSession`.
         *
         * The id is the one used at registration time rather than one rebuilt
         * from the current `sessionId`, which can have changed since.
         */
        if (this.#ownedRegistrationId) {
            listenerRegisteredSession.delete(this.#ownedRegistrationId)
            this.#ownedRegistrationId = undefined
        }
    }

    initialize(): unknown {
        return undefined as unknown
    }

    /**
     * check if session manager should be enabled, if
     */
    isEnabled() {
        return (
            // we are in a Bidi session
            this.#browser.isBidi &&
            // we are not running unit tests
            !environment.value.variables.WDIO_UNIT_TESTS
        )
    }

    static getSessionManager<T extends SessionManager>(browser: WebdriverIO.Browser, Manager: new (browser: WebdriverIO.Browser) => T): T {
        let sessionManagerInstances = sessionManager.get(Manager)
        if (!sessionManagerInstances) {
            sessionManagerInstances = new Map()
            sessionManager.set(Manager, sessionManagerInstances)
        }

        let sessionManagerInstance = sessionManagerInstances.get(browser)
        if (!sessionManagerInstance) {
            sessionManagerInstance = new Manager(browser)
            sessionManagerInstances.set(browser, sessionManagerInstance)
        }

        return sessionManagerInstance as T
    }
}
