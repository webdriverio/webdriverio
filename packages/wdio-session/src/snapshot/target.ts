import { locatorProviderNames, parseProviderSelector, queryAll, refId } from '@wdio/snapshot'

import { SessionError, usage } from '../errors.js'
import { quote } from '../quote.js'
import type { OpenPlan } from '../types.js'
import type { Session } from '../session.js'

export interface ResolvedTarget {
    element: WebdriverIO.Element
    /**
     * selector used in emitted code (stable selector for refs)
     */
    selector: string
    /**
     * `$('<selector>')`
     */
    code: string
    /**
     * short description for output, e.g. `e3 (button "Add to cart")`
     */
    label: string
}

/**
 * Where refs resolve and in-page scripts run: the frame the session holds,
 * otherwise the browser. A BiDi session holds a frame instead of pointing
 * the browser at it, so element commands know they run in another navigable
 * than the top-level page.
 */
export function scopeOf (session: Session): WebdriverIO.Browser {
    return (session.get?.<WebdriverIO.BrowsingContext>('activeContext') ?? session.browser) as unknown as WebdriverIO.Browser
}

/**
 * Variable name for the held browsing context when an earlier step declared
 * one, or `browser` on the top-level page.
 */
export function scopeTarget (session: Session) {
    const held = session.get?.<WebdriverIO.BrowsingContext>('activeContext')
    const name = held && session.get<{ names: Record<string, string> }>('contextVars')?.names[held.contextId]
    return name || 'browser'
}

/**
 * Code that queries the held frame through the variable an earlier step
 * declared for it, e.g. `frame.$('…')`.
 */
export function inScope (session: Session, code: string) {
    const target = scopeTarget(session)
    return target === 'browser' ? code : `${target}.${code}`
}

export function providerNames (plan?: OpenPlan) {
    return locatorProviderNames(plan?.selectorProviders)
}

/**
 * `<receiver>.custom$('name', arg)` for a `name:arg` selector of a loaded provider, else undefined.
 */
export function providerCode (selector: string, names: string[], receiver: string, method: 'custom$' | 'custom$$' = 'custom$') {
    const provider = parseProviderSelector(selector, names)
    return provider ? `${receiver}.${method}(${quote(provider.name)}, ${JSON.stringify(provider.arg)})` : undefined
}

/**
 * The code that finds a selector again, so a replay runs the provider's locator for a provider selector.
 */
export function selectorCode (session: Session, selector: string) {
    return providerCode(selector, providerNames(session.plan), scopeTarget(session)) ?? inScope(session, `$(${quote(selector)})`)
}

/**
 * Provider locators have no strict mode, so an ambiguous match is rejected here.
 */
export async function providerElements (session: Session, selector: string, names: string[]) {
    const elements = await queryAll(scopeOf(session), selector, names).getElements()
    if (elements.length > 1) {
        throw usage(`${elements.length} elements match ${JSON.stringify(selector)}.`, `Use a ref from \`${session.cmd('snapshot', undefined, 'wdio session snapshot')}\` or a narrower selector.`)
    }
    return elements
}

/**
 * The element of a ref or selector, without computing a selector for the
 * recorded code, e.g. for the scope of a snapshot.
 */
export async function resolveElement (session: Session, target: unknown): Promise<WebdriverIO.Element> {
    const id = typeof target === 'string' ? refId(target) : undefined
    if (id) {
        return session.refs.resolve(scopeOf(session), id)
    }
    return (await resolveTarget(session, target)).element
}

/**
 * Resolve an action target: a ref from the latest snapshot or any
 * WebdriverIO selector matching exactly one element (RFC §4.6).
 */
export async function resolveTarget (session: Session, target: unknown): Promise<ResolvedTarget> {
    if (typeof target !== 'string' || !target) {
        throw usage('This action needs a target: a ref like e3 or a selector like "aria/Sign in".')
    }
    const id = refId(target)
    if (id) {
        const element = await session.refs.resolve(scopeOf(session), id)
        const entry = session.refs.get(id)!
        const label = `${id} (${entry.role}${entry.name ? ` ${JSON.stringify(entry.name)}` : ''})`
        // a ref can have no selector at all, e.g. a nameless button repeated in shadow roots; the element
        // resolved, so act on it: a new snapshot would give the same ref without selectors again
        const selector = await session.refs.stableSelector(scopeOf(session), id, element).catch((err: unknown) => {
            if (entry.candidates.length > 0) {
                throw err
            }
        })
        if (!selector) {
            const ref = `ref(${quote(id)})`
            return { element, selector: ref, code: `${ref} /* no selector matches this element, this step only replays in this session */`, label }
        }
        return {
            element,
            selector,
            // a replay with a selector that misses the element would fail or act on another one
            code: selectorCode(session, selector) + (entry.unverified ? ' /* no selector matches only this element (closed shadow root?), this step may not replay */' : ''),
            label
        }
    }
    const names = providerNames(session.plan)
    let element: WebdriverIO.Element | undefined
    try {
        element = providerCode(target, names, 'browser')
            ? (await providerElements(session, target, names))[0]
            : await scopeOf(session).$(target).getElement()
    } catch (err) {
        if ((err as Error).name === 'StrictSelectorError') {
            throw new SessionError('ELEMENT_NOT_FOUND', (err as Error).message.split('\n')[0], {
                hint: `Use a ref from \`${session.cmd('snapshot', undefined, 'wdio session snapshot')}\` or a narrower selector.`
            })
        }
        throw err
    }
    if (!element?.elementId) {
        const findText = target.replace(/^aria\//, '')
        throw new SessionError('ELEMENT_NOT_FOUND', `No element matches ${JSON.stringify(target)}.`, {
            hint: `Run \`${session.cmd('find', { text: findText }, `wdio session find ${JSON.stringify(findText)}`)}\` or take a new snapshot.`
        })
    }
    return { element, selector: target, code: selectorCode(session, target), label: JSON.stringify(target) }
}
