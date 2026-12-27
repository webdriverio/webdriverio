import { type local } from 'webdriver'
import { SessionManager } from './session.js'

export function getNetworkManager(browser: WebdriverIO.Browser) {
    return SessionManager.getSessionManager(browser, NetworkManager)
}

type Context = string
const UNKNOWN_NAVIGATION_ID = 'UNKNOWN_NAVIGATION_ID'
const SUPPORTED_NAVIGATION_PROTOCOLS = ['http', 'https', 'data', 'file']

export function isTrackedNavigationUrl(url: string) {
    return SUPPORTED_NAVIGATION_PROTOCOLS.some((protocol) => url.startsWith(protocol))
}

/**
 * This class is responsible for managing shadow roots and their elements.
 * It allows to do deep element lookups and pierce into shadow DOMs across
 * all components of a page.
 */
export class NetworkManager extends SessionManager {
    #browser: WebdriverIO.Browser
    #initialize: Promise<boolean>
    #requests = new Map<Context, WebdriverIO.Request>()
    #pending = new Map<string, WebdriverIO.Request>()
    #readers = new Map<Context, { count: number, retired: Set<string> }>()
    #lastNetworkId?: string
    #lastNavigationByContext = new Map<Context, string>()

    #navigationStartedListener = this.#navigationStarted.bind(this)
    #contextDestroyedListener = ({ context }: local.BrowsingContextInfo) => this.#retireNavigation(context)
    #responseCompletedListener = this.#responseCompleted.bind(this)
    #beforeRequestSentListener = this.#beforeRequestSent.bind(this)
    #fetchErrorListener = this.#fetchError.bind(this)

    constructor(browser: WebdriverIO.Browser) {
        super(browser, NetworkManager.name)
        this.#browser = browser

        /**
         * don't run setup when Bidi is not supported or running unit tests
         */
        if (!this.isEnabled()) {
            this.#initialize = Promise.resolve(true)
            return
        }

        /**
         * listen on required bidi events
         */
        this.#initialize = this.#browser.sessionSubscribe({
            events: [
                'browsingContext.navigationStarted',
                'browsingContext.fragmentNavigated',
                'browsingContext.contextDestroyed',
                'network.responseCompleted',
                'network.beforeRequestSent',
                'network.fetchError'
            ]
        }).then(() => true, () => false)
        this.#browser.on('browsingContext.navigationStarted', this.#navigationStartedListener)
        this.#browser.on('browsingContext.fragmentNavigated', this.#navigationStartedListener)
        this.#browser.on('browsingContext.contextDestroyed', this.#contextDestroyedListener)
        this.#browser.on('network.responseCompleted', this.#responseCompletedListener)
        this.#browser.on('network.beforeRequestSent', this.#beforeRequestSentListener)
        this.#browser.on('network.fetchError', this.#fetchErrorListener)
    }

    removeListeners(): void {
        super.removeListeners()
        this.#browser.off('browsingContext.navigationStarted', this.#navigationStartedListener)
        this.#browser.off('browsingContext.fragmentNavigated', this.#navigationStartedListener)
        this.#browser.off('browsingContext.contextDestroyed', this.#contextDestroyedListener)
        this.#browser.off('network.responseCompleted', this.#responseCompletedListener)
        this.#browser.off('network.beforeRequestSent', this.#beforeRequestSentListener)
        this.#browser.off('network.fetchError', this.#fetchErrorListener)
        this.#pending.clear()
        this.#requests.clear()
        this.#lastNavigationByContext.clear()
        this.#readers.clear()
        this.#lastNetworkId = undefined
    }

    async initialize () {
        return this.#initialize
    }

    /**
     * A page can navigate again before the command receives its navigation id
     * or finishes waiting for network idle. Keep its requests until then.
     */
    retainNavigations(context: Context) {
        const readers = this.#readers.get(context) ?? { count: 0, retired: new Set<string>() }
        readers.count++
        this.#readers.set(context, readers)
        return () => {
            if (--readers.count === 0) {
                this.#readers.delete(context)
                readers.retired.forEach((id) => this.#dropRequest(id))
            }
        }
    }

    #retireNavigation(context: Context) {
        const id = this.#lastNavigationByContext.get(context)
        if (!id) {
            return
        }
        this.#lastNavigationByContext.delete(context)
        const readers = this.#readers.get(context)
        if (readers) {
            readers.retired.add(id)
        } else {
            this.#dropRequest(id)
        }
    }

    #dropRequest(id: string) {
        for (const child of this.#requests.get(id)?.children ?? []) {
            if (child.id && this.#pending.get(child.id) === child) {
                this.#pending.delete(child.id)
            }
        }
        this.#requests.delete(id)
    }

    #beforeRequestSent(log: local.NetworkBeforeRequestSentParameters) {
        /**
         * for events with navigation id we skip this step as we pull information
         * from the `navigationStarted` event
         */
        if (log.navigation) {
            return
        }

        const request = this.#findRootRequest(log.navigation, log.context)
        if (!request) {
            return
        }

        const { request: id, headers, cookies, url } = log.request
        const child = {
            id,
            url,
            headers: headerListToObject(headers),
            cookies: cookies.map((cookie: local.NetworkCookie) => ({
                name: cookie.name,
                value: cookie.value.type === 'string' ? cookie.value.value : atob(cookie.value.value),
                domain: cookie.domain,
                path: cookie.path,
                size: cookie.size,
                httpOnly: cookie.httpOnly,
                secure: cookie.secure,
                sameSite: cookie.sameSite,
                expiry: cookie.expiry,
            })),
            timestamp: log.timestamp
        }
        request.children?.push(child)
        this.#pending.set(id, child)
    }

    #navigationStarted(log: local.BrowsingContextNavigationInfo) {
        if (
            /**
             * we need a navigation id to identify the request
             */
            !log.navigation ||
            /**
             * ignore urls that users wouldn't navigate to
             */
            !isTrackedNavigationUrl(log.url)
        ) {
            /**
             * Chrome v127 and below does not support yet navigation ids, hence we have to
             * accept that we have to accept the event without it
             */
            if (log.navigation === null && log.url === '') {
                this.#dropRequest(UNKNOWN_NAVIGATION_ID)
                this.#lastNetworkId = UNKNOWN_NAVIGATION_ID
                return this.#requests.set(UNKNOWN_NAVIGATION_ID, {
                    url: '',
                    headers: {},
                    timestamp: log.timestamp,
                    redirectChain: [],
                    children: []
                })
            }

            return
        }

        if (this.#lastNavigationByContext.get(log.context) === log.navigation) {
            return
        }
        this.#retireNavigation(log.context)
        this.#lastNetworkId = log.navigation
        this.#lastNavigationByContext.set(log.context, log.navigation)
        this.#requests.set(log.navigation, {
            url: log.url,
            headers: {},
            timestamp: log.timestamp,
            navigation: log.navigation,
            redirectChain: [],
            children: []
        })
    }

    #takePending(id: string) {
        const request = this.#pending.get(id)
        this.#pending.delete(id)
        return request
    }

    #fetchError (log: local.NetworkFetchErrorParameters) {
        const request = this.#takePending(log.request.request)
        if (request) {
            request.error = log.errorText
        }
    }

    #findRootRequest (navigationId: string | null, context?: string | null) {
        const response = this.#requests.get(navigationId || UNKNOWN_NAVIGATION_ID)
        if (response) {
            return response
        }

        /**
         * Subresources carry no navigation id: attribute them to the last navigation
         * of their own context so parallel tabs don't share one. Iframe contexts are
         * not tracked and fall through to the global fallback below.
         */
        const contextNavigation = context ? this.#lastNavigationByContext.get(context) : undefined
        const contextRequest = contextNavigation ? this.#requests.get(contextNavigation) : undefined
        if (contextRequest) {
            return contextRequest
        }

        /**
         * Chrome v127 and below does not support yet navigation ids, hence we have to
         * just pick the first request object and assume it is the root request. This
         * will break if the user operates on multiple windows at the same time.
         *
         * @see https://github.com/GoogleChromeLabs/chromium-bidi/issues/1054
         */
        const firstRequest = this.#requests.values().next().value
        return this.#lastNetworkId
            ? this.#requests.get(this.#lastNetworkId) || firstRequest
            : firstRequest
    }

    #responseCompleted (log: local.NetworkResponseCompletedParameters) {
        /**
         * A subrequest can finish after the next navigation has already started.
         * Match the original child before looking up the current document.
         */
        const child = this.#takePending(log.request.request)
        const request = child ?? this.#findRootRequest(log.navigation, log.context)
        if (!request) {
            return
        }

        if (!child) {
            // Chrome v127 and below can report the first navigation without an id.
            if (!request.navigation && request.url === '') {
                request.url = log.request.url
                request.navigation = log.navigation as string
            }
            if (log.navigation !== request.navigation) {
                return
            }
            if (request.url !== log.response.url) {
                request.redirectChain?.push(request.url)
            }
            request.url = log.response.url
            request.headers = headerListToObject(log.request.headers)
        }
        const { fromCache, headers, mimeType, status } = log.response
        request.response = { fromCache, headers: headerListToObject(headers), mimeType, status }
    }

    getRequestResponseData(navigationId: string) {
        return this.#requests.get(navigationId)
    }

    /**
     * Returns the number of requests that are currently pending.
     * @param context browsing context id
     * @returns the number of requests that are currently pending
     */
    getPendingRequests(navigationId: string): WebdriverIO.Request[] {
        const request = this.#requests.get(navigationId)
        if (!request) {
            throw new Error(`Couldn't find request for navigation with id ${navigationId}`)
        }

        const subRequests = (request.children || [])
        /**
         * A request is pending, if:
         */
        return subRequests.filter((child) => (
            /**
             * either the request has no response yet
             */
            !child.response &&
            /**
             * and there was no request error
             */
            !child.error
        ))
    }
}

function headerListToObject(headers: local.NetworkHeader[]) {
    return headers.reduce((acc: Record<string, string>, { name, value }) => {
        acc[name] = value.value
        return acc
    }, {} as Record<string, string>)
}
