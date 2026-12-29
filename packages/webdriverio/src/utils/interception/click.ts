import type { local } from 'webdriver'

import { getBrowsingContext } from '../../browsingContext.js'
import { getContextManager } from '../../session/context.js'
import { heldBrowsingContext } from '../../session/browsingContext.js'
import { clickInContext } from '../foreignContext.js'
import { pageLoadTimeout } from '../traverseHistory.js'

/**
 * A classic command sent while the click's navigation is loading can block
 * the intercept just like a classic click. Observe navigation before sending
 * the pointer actions, including loads that finish before the actions return.
 */
export async function clickWithMock (element: WebdriverIO.Element, browser: WebdriverIO.Browser) {
    let target = heldBrowsingContext(element)
    if (!target) {
        const manager = getContextManager(browser)
        const context = await manager.getCurrentContext()
        target = getBrowsingContext(browser, context, {
            isFrame: context !== manager.getCurrentWindowHandle(),
            url: ''
        })
    }

    const { contextId } = target
    const timeout = await pageLoadTimeout(browser)
    const endEvents = [
        browser.capabilities.pageLoadStrategy === 'eager' ? 'browsingContext.domContentLoaded' : 'browsingContext.load',
        'browsingContext.fragmentNavigated',
        'browsingContext.navigationAborted'
    ] as const
    const { subscription } = await browser.sessionSubscribe({
        events: ['browsingContext.navigationStarted', 'browsingContext.navigationFailed', ...endEvents],
        contexts: [contextId]
    })

    let pending: string | null = null
    let failure: Error | undefined
    let finish: (() => void) | undefined
    const onStart = (event: local.BrowsingContextNavigationInfo) => {
        if (event.context === contextId && !failure) {
            pending = event.navigation
        }
    }
    const onEnd = (event: local.BrowsingContextNavigationInfo) => {
        if (event.context === contextId && pending === event.navigation) {
            pending = null
            finish?.()
        }
    }
    const onFailure = (event: local.BrowsingContextNavigationInfo) => {
        if (pending && event.context === contextId && pending === event.navigation) {
            // The failure can arrive before the pointer actions return and the wait starts.
            failure = new Error('Click navigation failed')
            onEnd(event)
        }
    }
    browser.on('browsingContext.navigationStarted', onStart)
    browser.on('browsingContext.navigationFailed', onFailure)
    for (const event of endEvents) {
        browser.on(event, onEnd)
    }
    let timer: ReturnType<typeof setTimeout> | undefined
    try {
        await clickInContext(target, element.elementId, { skipRelease: true })
        if (!pending && !failure) {
            // Chrome can deliver navigationStarted just after input.performActions returns.
            // Query only top-level contexts for this round trip. A parent navigation
            // may already have destroyed the frame that received the click.
            await browser.browsingContextGetTree({ maxDepth: 0 })
        }
        if (pending) {
            await new Promise<void>((resolve, reject) => {
                finish = resolve
                timer = setTimeout(() => reject(new Error(`Click navigation timed out after ${timeout}ms`)), timeout)
            })
        }
        if (failure) {
            throw failure
        }
    } finally {
        clearTimeout(timer)
        browser.off('browsingContext.navigationStarted', onStart)
        browser.off('browsingContext.navigationFailed', onFailure)
        for (const event of endEvents) {
            browser.off(event, onEnd)
        }
        void browser.sessionUnsubscribe({ subscriptions: [subscription] }).catch(() => undefined)
    }
}
