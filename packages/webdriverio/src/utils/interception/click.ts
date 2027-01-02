import type { local } from 'webdriver'

import { getBrowsingContext } from '../../browsingContext.js'
import { getContextManager } from '../../session/context.js'
import { heldBrowsingContext, isBrowsingContext } from '../../session/browsingContext.js'
import { clickInContext } from '../foreignContext.js'
import { evaluateString, historyReadiness, pageLoadTimeout, readyStateSatisfies, READY_STATE_RETRY_MS } from '../traverseHistory.js'

/**
 * How long the driver gets to answer the round trip that follows the click.
 * A click that opens a new tab while a request of that tab is intercepted
 * leaves ChromeDriver without an answer to any BiDi command. The click has
 * landed by then, so the command returns instead of waiting forever.
 */
const EVENT_FLUSH_TIMEOUT = 1000

/**
 * A classic command sent while the click's navigation is loading can block
 * the intercept just like a classic click. Observe navigation before sending
 * the pointer actions, including loads that finish before the actions return.
 *
 * Like the classic click, it waits for a navigation of the document that was
 * clicked or of one of its parents (a link with `target="_top"` in a frame),
 * and it does not fail when that navigation fails or is aborted.
 *
 * A click handler can also call `history.back()` or `history.forward()`. A page
 * that Chrome restores from the back-forward cache is complete when it commits
 * and gets no `load` event, so the committed document is asked for its state.
 */
export async function clickWithMock (element: WebdriverIO.Element, browser: WebdriverIO.Browser) {
    let target = heldBrowsingContext(element)
    const watched = new Set<string>()
    if (!target) {
        const manager = getContextManager(browser)
        const context = await manager.getCurrentContext()
        const windowHandle = manager.getCurrentWindowHandle()
        target = getBrowsingContext(browser, context, {
            isFrame: context !== windowHandle,
            url: ''
        })
        if (windowHandle) {
            watched.add(windowHandle)
        }
    }
    const { contextId } = target
    watched.add(contextId)
    for (let parent: unknown = target.parent; isBrowsingContext(parent); parent = parent.parent) {
        watched.add(parent.contextId)
    }

    const timeout = await pageLoadTimeout(browser)
    const endEvents = [
        browser.capabilities.pageLoadStrategy === 'eager' ? 'browsingContext.domContentLoaded' : 'browsingContext.load',
        'browsingContext.fragmentNavigated',
        'browsingContext.navigationAborted',
        'browsingContext.navigationFailed'
    ] as const
    // a subscription for a frame covers its whole tab, so also the parents
    const { subscription } = await browser.sessionSubscribe({
        events: ['browsingContext.navigationStarted', 'browsingContext.navigationCommitted', ...endEvents],
        contexts: [contextId]
    })

    let pending: string | null = null
    let finish: (() => void) | undefined
    const onStart = (event: local.BrowsingContextNavigationInfo) => {
        if (watched.has(event.context)) {
            pending = event.navigation
        }
    }
    const onEnd = (event: local.BrowsingContextNavigationInfo) => {
        if (watched.has(event.context) && pending === event.navigation) {
            pending = null
            finish?.()
        }
    }
    const readiness = historyReadiness(browser.capabilities.pageLoadStrategy)
    let done = false
    const onCommitted = async (event: local.BrowsingContextNavigationInfo) => {
        /**
         * The realm of a restored page can reject the script at the instant it
         * commits: retry until it answers. A page that is still loading gets
         * its `load` event.
         */
        while (!done && watched.has(event.context) && pending === event.navigation) {
            const state = await evaluateString(browser, event.context, 'document.readyState')
            if (state) {
                return readyStateSatisfies(readiness, state) && onEnd(event)
            }
            await new Promise((resolve) => setTimeout(resolve, READY_STATE_RETRY_MS))
        }
    }
    browser.on('browsingContext.navigationStarted', onStart)
    browser.on('browsingContext.navigationCommitted', onCommitted)
    for (const event of endEvents) {
        browser.on(event, onEnd)
    }
    const timers: ReturnType<typeof setTimeout>[] = []
    try {
        await clickInContext(target, element.elementId, { skipRelease: true })
        if (!pending) {
            /**
             * Chrome can deliver navigationStarted just after input.performActions returns.
             * Query only top-level contexts for this round trip. A parent navigation
             * may already have destroyed the frame that received the click.
             */
            await Promise.race([
                browser.browsingContextGetTree({ maxDepth: 0 }).catch(() => undefined),
                new Promise((resolve) => timers.push(setTimeout(resolve, EVENT_FLUSH_TIMEOUT)))
            ])
        }
        if (pending) {
            await new Promise<void>((resolve, reject) => {
                finish = resolve
                timers.push(setTimeout(() => {
                    const error = new Error(`timeout: the navigation started by the click did not finish within ${timeout}ms`)
                    error.name = 'timeout'
                    reject(error)
                }, timeout))
            })
        }
    } finally {
        done = true
        timers.forEach((timer) => clearTimeout(timer))
        browser.off('browsingContext.navigationStarted', onStart)
        browser.off('browsingContext.navigationCommitted', onCommitted)
        for (const event of endEvents) {
            browser.off(event, onEnd)
        }
        void browser.sessionUnsubscribe({ subscriptions: [subscription] }).catch(() => undefined)
    }
}
