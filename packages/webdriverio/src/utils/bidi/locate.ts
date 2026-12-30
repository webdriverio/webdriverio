import { ELEMENT_KEY } from 'webdriver'
import { sleep } from '@wdio/utils'
import type { ElementReference } from '@wdio/protocols'

import { getParallelContextStore } from '../../session/context.js'

/**
 * Classic element endpoints (find from element, shadow root, execute script)
 * target the session's top-level window. A parallel test runs in its own tab,
 * so while its context store is active they must be replaced by BiDi commands.
 */
export function isParallelContextActive(): boolean {
    return Boolean(getParallelContextStore().getStore())
}

/**
 * Relative XPath (`./x`, `../x`) evaluated from `elementId` in `context`.
 */
export async function locateRelativeXPath(
    browser: WebdriverIO.Browser,
    context: string,
    elementId: string,
    expression: string
): Promise<ElementReference[]> {
    const result = await browser.browsingContextLocateNodes({
        locator: { type: 'xpath', value: expression },
        context,
        startNodes: [{ sharedId: elementId }]
    })
    return result.nodes
        .filter((node) => Boolean(node.sharedId))
        .map((node) => ({ [ELEMENT_KEY]: node.sharedId as string }))
}

// Chrome returns `f.UNKNOWN.` sharedIds while a new page loads; Classic fails on them: https://issues.chromium.org/issues/601433069
const UNKNOWN_CONTEXT_PREFIX = 'f.UNKNOWN.'
const UNKNOWN_CONTEXT_INTERVAL = 100
const UNKNOWN_CONTEXT_TIMEOUT = 3000

/**
 * Locate again while a returned sharedId has no context, up to 3 seconds.
 */
export async function locateNodesInKnownContext<T extends { nodes: { sharedId?: string }[] }>(
    locate: () => Promise<T>
): Promise<T> {
    const start = Date.now()
    let result = await locate()
    while (
        result.nodes.some((node) => node.sharedId?.startsWith(UNKNOWN_CONTEXT_PREFIX)) &&
        Date.now() - start < UNKNOWN_CONTEXT_TIMEOUT
    ) {
        await sleep(UNKNOWN_CONTEXT_INTERVAL)
        result = await locate()
    }
    return result
}
