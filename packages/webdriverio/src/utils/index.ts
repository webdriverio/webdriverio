import cssValue from 'css-value'
import rgb2hex from 'rgb2hex'
import logger from '@wdio/logger'
import { isPlainObject } from './isPlainObject.js'
import { splitGraphemes } from './graphemes.js'
import { type remote, ELEMENT_KEY } from 'webdriver'
import { UNICODE_CHARACTERS, WDIO_KIND, getBrowserObject, isLoadedElement, isStaleElementError } from '@wdio/utils'
import type { ElementReference } from '@wdio/protocols'

import * as browserCommands from '../commands/browser.js'
import * as elementCommands from '../commands/element.js'
import querySelectorAllDeep from './thirdParty/querySelectorShadowDom.js'
import { checkElementsContainedIn, checkElementsConnected, checkLinksMatchText } from './elementChecks.js'
import { SCRIPT_PREFIX, SCRIPT_SUFFIX } from '../commands/constant.js'
import { DEEP_SELECTOR, ROLE_SELECTOR, Key } from '../constants.js'
import { findStrategy, getAriaXPathSelector, type RoleSelector } from './findStrategy.js'
import findByRole, { ACCESSIBILITY_API_MISSING } from '../scripts/findByRole.js'
import { accessibilityScript } from '../commands/constant.js'
import { getShadowRootManager, type ShadowRootManager } from '../session/shadowRoot.js'
import { getContextManager } from '../session/context.js'
import { contextIdOf, foreignContextId, heldBrowsingContext } from '../session/browsingContext.js'
import { findLinksInContext, foreignContext, withKnownElement } from './foreignContext.js'
import { bidiGetRect, isBidiCommandsEnabled } from './bidi/elementCommands.js'
import { isParallelContextActive, locateRelativeXPath } from './bidi/locate.js'
import { createBidiFunctionDeclaration } from './bidi/serialize.js'
import { LocalValue } from './bidi/value.js'
import { parseScriptResult } from './bidi/index.js'
import { ElementArray } from '../element/array.js'
import { findElementAgain } from './findElementAgain.js'
import { describeSelector } from './describeSelector.js'
import { waitedFor } from './elementNotFound.js'
import type { ElementFunction, Selector, ParsedCSSValue, CustomLocatorReturnValue } from '../types.js'
import type { CustomStrategyReference, ExtendedElementReference } from '../types.js'

const log = logger('webdriverio')
const INVALID_SELECTOR_ERROR = 'selector needs to be typeof `string` or `function`'
const IGNORED_COMMAND_FILE_EXPORTS = ['SESSION_MOCKS', 'CDP_SESSIONS']

declare global {
    interface Window { __wdio_element: Record<string, HTMLElement> }
}

const scopes = {
    browser: browserCommands,
    element: elementCommands
}

const applyScopePrototype = (
    prototype: Record<string, PropertyDescriptor>,
    scope: 'browser' | 'element') => {
    Object.entries(scopes[scope])
        .filter(([exportName]) => !IGNORED_COMMAND_FILE_EXPORTS.includes(exportName))
        .forEach(([commandName, command]) => {
            prototype[commandName] = { value: command }
        })
}

/**
 * enhances objects with element commands
 */
export const getPrototype = (scope: 'browser' | 'element') => {
    const prototype: Record<string | symbol, PropertyDescriptor> = {
        /**
         * used to store the puppeteer instance in the browser scope
         */
        puppeteer: { value: null, writable: true }
    }

    if (scope === 'browser') {
        /**
         * Returns a boolean if the current context is the Mobile native context
         */
        prototype.isNativeContext = {
            get: function (this: WebdriverIO.Browser) {
                const context = getContextManager(this)
                return context.isNativeContext
            }
        }
        /**
         * Returns the current mobile context which could be `NATIVE_APP` or `WEBVIEW_***`
         */
        prototype.mobileContext = {
            get: function (this: WebdriverIO.Browser) {
                const context = getContextManager(this)
                return context.mobileContext
            }
        }
    }

    /**
     * register action commands
     */
    applyScopePrototype(prototype, scope)
    prototype.strategies = { value: new Map() }
    /**
     * brand the instance as a browser or an element, see `@wdio/utils` `kind.ts`
     */
    prototype[WDIO_KIND] = { value: scope, configurable: true }

    return prototype
}

/**
 * get element id from WebDriver response
 * @param  {?Object|undefined} res         body object from response or null
 * @return {?string}   element id or null if element couldn't be found
 */
export const getElementFromResponse = (res?: ElementReference) => {
    /**
     * a function selector can return null
     */
    if (!res) {
        return null
    }

    if (res[ELEMENT_KEY]) {
        return res[ELEMENT_KEY]
    }

    return null
}

function sanitizeCSS(value?: string) {
    /* istanbul ignore next */
    if (!value) {
        return value
    }

    return value.trim().replace(/'/g, '').replace(/"/g, '').toLowerCase()
}

/**
 * parse css values to a better format
 * @param  {string} cssPropertyValue result of WebDriver call
 * @param  {string} cssProperty      name of css property to parse
 * @return {object}                  parsed css property
 */
export function parseCSS(cssPropertyValue: string, cssProperty?: string): ParsedCSSValue {
    if (cssProperty?.startsWith('--')) {
        return { property: cssProperty, value: cssPropertyValue, parsed: {} }
    }

    const parsedValue: ParsedCSSValue = {
        property: cssProperty,
        value: cssPropertyValue.toLowerCase().trim(),
        parsed: {}
    }

    if (parsedValue.value?.indexOf('rgb') === 0) {
        /**
         * remove whitespace in rgb values
         */
        parsedValue.value = parsedValue.value.replace(/\s/g, '')

        /**
         * parse color values
         */
        const color = parsedValue.value
        parsedValue.parsed = rgb2hex(parsedValue.value)
        parsedValue.parsed.type = 'color'

        const colorType = /[rgba]+/g.exec(color) || []
        parsedValue.parsed[colorType[0] as 'rgb' | 'rgba'] = color
    } else if (parsedValue.property === 'font-family') {
        const font = cssValue(cssPropertyValue)
        const string = parsedValue.value
        const families = ['']

        for (const token of font) {
            if (token.type === 'comma') {
                families.push('')
            } else {
                families[families.length - 1] += `${token.string} `
            }
        }

        const value = families.map(sanitizeCSS)

        parsedValue.value = sanitizeCSS(font[0].value as string || font[0].string)
        parsedValue.parsed = { value, type: 'font', string }
    } else {
        /**
         * parse other css properties
         */
        try {
            const value = cssValue(cssPropertyValue)

            if (value.length === 1) {
                parsedValue.parsed = value[0]
            }

            if (parsedValue.parsed.type && parsedValue.parsed.type === 'number' && parsedValue.parsed.unit === '') {
                parsedValue.value = parsedValue.parsed.value
            }
        } catch {
            // TODO improve css-parse lib to handle properties like
            // `-webkit-animation-timing-function :  cubic-bezier(0.25, 0.1, 0.25, 1)
        }
    }

    return parsedValue
}

/**
 * check for unicode character or split string into literals
 * @param  {string} value  text
 * @return {Array}         set of characters or unicode symbols
 */
export function checkUnicode(value: string) {
    /**
     * "Ctrl" key is specially handled based on OS in action class
     */
    if (value === Key.Ctrl) {
        return [value]
    }
    /**
     * when sending emoji characters like 😄 or a value that is not a special character defined
     * by the WebDriver protocol
     */
    if (!Object.prototype.hasOwnProperty.call(UNICODE_CHARACTERS, value)) {
        return splitGraphemes(value)
    }

    return [UNICODE_CHARACTERS[value as keyof typeof UNICODE_CHARACTERS]]
}

/**
 * The object that runs a custom strategy: the browser or the held browsing context
 * that queries, so the strategy runs in that context and not in the session's current
 * one. On an element, the element is an argument of the strategy, which routes the
 * script to its own context, as `fetchElementByJSFunction` does.
 */
function strategyScope (scope: WebdriverIO.Browser | WebdriverIO.Element, browserObject: WebdriverIO.Browser) {
    return 'elementId' in scope ? browserObject : scope as WebdriverIO.Browser
}

function fetchElementByJSFunction(
    selector: ElementFunction,
    scope: WebdriverIO.Browser | WebdriverIO.Element,
    referenceId?: string
): Promise<ElementReference | ElementReference[]> {
    if (!('elementId' in scope)) {
        // eslint-disable-next-line @typescript-eslint/no-explicit-any
        return scope.execute(selector as any, referenceId)
    }
    /**
     * use a regular function because IE does not understand arrow functions
     */
    const script = (function (elem: HTMLElement, id: string) {
        return (selector as unknown as Function).call(elem, id)
    }).toString().replace('selector', `(${selector.toString()})`)
    const args: (WebdriverIO.Element | string)[] = [scope as WebdriverIO.Element]
    if (referenceId) {
        args.push(referenceId)
    }
    /**
     * Classic Execute Script only sees the session's current context. An
     * element of another held context (a frame or a tab) runs the function in
     * its own context; `execute` passes the element as first argument.
     */
    const browser = getBrowserObject(scope)
    if (browser.isBidi && (heldBrowsingContext(scope) || isParallelContextActive())) {
        /**
         * Classic serializes a `NodeList` (e.g. from `querySelectorAll`) as a
         * list of elements; make that an array here so BiDi does the same.
         */
        return (scope as WebdriverIO.Element).execute(
            `const result = (${script}).apply(null, arguments); ` +
            'return result && typeof result.length === "number" && typeof result !== "string" && !result.nodeType ? Array.from(result) : result',
            ...args.slice(1)
        ) as unknown as Promise<ElementReference | ElementReference[]>
    }
    return browser.executeScript(`return (${script}).apply(null, arguments)`, args)
}

export function isElement(o: Selector) {
    return (
        typeof HTMLElement === 'object'
            ? o instanceof HTMLElement
            : o && typeof o === 'object' && o !== null && (o as HTMLElement).nodeType === 1 && typeof (o as HTMLElement).nodeName === 'string'
    )
}

/**
 * A stale element error that the element middleware handles: it finds the element again and
 * runs the command again. The "element wasn't found" error of a wait (an element that was not
 * found again, or never found) is not one, also when its message has that text (a selector like
 * `[data-error="stale element reference"]`).
 */
export function isStaleElementToFindAgain(err: unknown): err is Error {
    /**
     * also an error of another realm, which is not an `Error` instance
     */
    if (!err || typeof err !== 'object' || waitedFor(err)) {
        return false
    }
    const { name, message } = err as Partial<Error>
    return name === 'stale element reference' || (typeof message === 'string' && isStaleElementError(err as Error))
}

/**
 * handle promise result (resolved or rejected promises)
 * @param handle browsing context
 * @param shadowRootManager instance of ShadowRootManager
 * @param shadowRootId shadow root id that was inspected
 * @returns a function to handle the result of a shadow root inspection
 */
export function elementPromiseHandler<T extends object>(handle: string, shadowRootManager: ShadowRootManager, shadowRootId?: string) {
    return (el: T | Error) => {
        const errorString = 'error' in el && typeof el.error === 'string'
            ? el.error
            : 'message' in el && typeof el.message === 'string'
                ? el.message
                : undefined

        if (errorString) {
            /**
             * clear up shadow root if it's not attached to the DOM anymore
             */
            if (shadowRootId && errorString.includes('detached shadow root')) {
                shadowRootManager.deleteShadowRoot(shadowRootId, handle)
            }
            return
        }
        return el as T
    }
}

export function transformClassicToBidiSelector(using: string, value: string): remote.BrowsingContextLocator {
    if (using === 'role') {
        const { role, name } = JSON.parse(value) as RoleSelector
        return {
            type: 'accessibility',
            value: name === undefined ? { role } : { role, name }
        }
    }

    if (using === 'css selector' || using === 'tag name') {
        return { type: 'css', value }
    }

    if (using === 'xpath') {
        return { type: 'xpath', value }
    }

    /**
     * The `innerText` locator matches any element, the link text strategies only
     * `<a>` elements. Find all links, `filterLinksByText` then compares their text.
     */
    if (using === 'link text' || using === 'partial link text') {
        return { type: 'css', value: 'a' }
    }

    if (using === 'aria') {
        return {
            type: 'accessibility',
            value: {
                name: value,
            },
        }
    }

    throw new Error(`Can't transform classic selector ${using} to Bidi selector`)
}

/**
 * Convert a selector strategy into something WebDriver Classic understands.
 * BiDi-only strategies such as `aria` fall back to the XPath approximation.
 */
function toClassicSelector(using: string, value: string): { using: string, value: string } {
    if (using === 'aria') {
        return { using: 'xpath', value: getAriaXPathSelector(value) }
    }
    return { using, value }
}

function toAriaXPathLocator(value: string): remote.BrowsingContextLocator {
    return { type: 'xpath', value: getAriaXPathSelector(value) }
}

/**
 * Keep only the links whose rendered text matches a link text selector. Other
 * strategies are returned as is.
 */
async function filterLinksByText<T extends ElementReference>(
    browser: WebdriverIO.Browser,
    context: string,
    nodes: T[],
    using: string,
    value: string
): Promise<T[]> {
    if ((using !== 'link text' && using !== 'partial link text') || nodes.length === 0) {
        return nodes
    }
    const matches = await checkLinksMatchText(browser, nodes.map((node) => node[ELEMENT_KEY]), using, value, context)
    return nodes.filter((_, i) => matches[i])
}

function getScopedElementId(ctx: WebdriverIO.Browser | WebdriverIO.Element) {
    return ctx && 'elementId' in ctx ? ctx.elementId : undefined
}

/**
 * `role/` selector without the BiDi accessibility locator: compute role and
 * accessible name in the page.
 */
async function findRoleElementsByScript(
    ctx: WebdriverIO.Browser | WebdriverIO.Element,
    browser: WebdriverIO.Browser,
    value: string
): Promise<ElementReference[]> {
    const { role, name } = JSON.parse(value) as RoleSelector
    if (browser.isMobile && await browser.isNativeContext) {
        throw new Error(
            `The role selector "role/${role}" is not supported in a native app context. ` +
            'Use an accessibility id (`~id`) or a platform selector instead.'
        )
    }
    const root = getScopedElementId(ctx) ? ctx as WebdriverIO.Element : null
    const find = () => browser.execute(
        findByRole as unknown as (...args: unknown[]) => ElementReference[] | string,
        role,
        name ?? null,
        -1,
        root
    )
    let result = await find()
    if (result === ACCESSIBILITY_API_MISSING) {
        await browser.execute(accessibilityScript)
        result = await find()
    }
    return (Array.isArray(result) ? result : []).filter((elem) => getElementFromResponse(elem))
}

/**
 * WebDriver's "find from element" XPath endpoint cannot evaluate against a
 * ShadowRoot (#document-fragment). Browser-side XPath accepts an Element
 * context, however, so evaluate relative selectors once per shadow-root child.
 * Include the child itself: XPath ".//button" would otherwise skip a directly
 * shadow-rooted <button>. Keep lookups within the current element scope.
 */
async function findRelativeXPathInShadowRoots(
    ctx: WebdriverIO.Browser | WebdriverIO.Element,
    browser: WebdriverIO.Browser,
    xpath: string
): Promise<ElementReference[]> {
    if (!xpath.startsWith('.//')) {
        return []
    }
    const scope = getScopedElementId(ctx) ? ctx as WebdriverIO.Element : null
    try {
        const nodes = await browser.execute((expression: string, element: Element | null): Element[] => {
            // Only top-level pipes separate XPath branches. Labels and nested
            // predicates can contain pipes too, including inside concat().
            const branches: string[] = []
            let quote = ''
            let depth = 0
            let start = 0
            for (let i = 0; i < expression.length; i++) {
                const char = expression[i]
                if (quote) {
                    if (char === quote) {
                        quote = ''
                    }
                    continue
                }
                if (char === '"' || char === "'") {
                    quote = char
                } else if (char === '[' || char === '(') {
                    depth++
                } else if (char === ']' || char === ')') {
                    if (--depth < 0) {
                        return []
                    }
                } else if (char === '|' && depth === 0) {
                    branches.push(expression.slice(start, i).trim())
                    start = i + 1
                }
            }
            branches.push(expression.slice(start).trim())
            // Absolute paths have different document-root semantics.
            if (quote || depth !== 0 || !branches.every((branch) => branch.startsWith('.//'))) {
                return []
            }
            const relative = branches.map((branch) =>
                'descendant-or-self::' + branch.slice(3)).join(' | ')
            const found: Element[] = []
            const seen = new Set<Element>()

            const visit = (parent: Document | Element | ShadowRoot) => {
                const hosts: Element[] = parent instanceof Element
                    ? [parent, ...Array.from(parent.querySelectorAll('*'))]
                    : Array.from(parent.querySelectorAll('*'))
                for (const host of hosts) {
                    const shadow = host.shadowRoot
                    if (!shadow) {
                        continue
                    }
                    for (const child of Array.from(shadow.children)) {
                        try {
                            const snapshot = document.evaluate(
                                relative, child, null,
                                XPathResult.ORDERED_NODE_SNAPSHOT_TYPE, null
                            )
                            for (let i = 0; i < snapshot.snapshotLength; i++) {
                                const node = snapshot.snapshotItem(i)
                                if (node instanceof Element && !seen.has(node)) {
                                    seen.add(node)
                                    found.push(node)
                                }
                            }
                        } catch {
                            // Unsupported XPath on this root must not abort others.
                        }
                    }
                    visit(shadow)
                }
            }
            visit(element ?? document)
            return found
        }, xpath, scope)
        return Array.isArray(nodes)
            ? nodes.filter((node) => getElementFromResponse(node))
            : []
    } catch {
        // A stale scope or driver without script support retains classic behavior.
        return []
    }
}

/**
 * Classic XPath cannot cross shadow boundaries. After searching the
 * document or host, also query each known shadow root so legacy-only
 * `aria/` matches (e.g. aria-describedby, title, generic text) stay
 * findable inside Shadow DOM.
 */
async function findElementViaClassic(
    ctx: WebdriverIO.Browser | WebdriverIO.Element,
    browser: WebdriverIO.Browser,
    using: string,
    value: string,
    shadowRoots: string[] = []
) {
    const classic = toClassicSelector(using, value)
    const elementId = getScopedElementId(ctx)

    let lightDom: ElementReference | undefined
    let lightDomError: unknown
    try {
        lightDom = await (elementId
            ? ctx.findElementFromElement(elementId, classic.using, classic.value)
            : browser.findElement(classic.using, classic.value)) as ElementReference
    } catch (err) {
        lightDomError = err
    }

    if (getElementFromResponse(lightDom)) {
        return lightDom
    }

    const relativeXPath = classic.using === 'xpath' && classic.value.startsWith('.//')
    if (relativeXPath && shadowRoots.length) {
        const [found] = await findRelativeXPathInShadowRoots(ctx, browser, classic.value)
        if (found) {
            return found
        }
    }

    for (const rootId of shadowRoots.filter((id) => id !== elementId)) {
        if (relativeXPath) {
            // The XPath root is a DocumentFragment, invalid for WebDriver Classic.
            continue
        }
        try {
            const result = await browser.findElementFromElement(rootId, classic.using, classic.value) as ElementReference
            if (getElementFromResponse(result)) {
                return result
            }
        } catch {
            // stale or detached shadow root — keep looking
        }
    }

    if (lightDomError) {
        throw lightDomError
    }
    return lightDom
}

async function findElementsViaClassic(
    ctx: WebdriverIO.Browser | WebdriverIO.Element,
    browser: WebdriverIO.Browser,
    using: string,
    value: string,
    shadowRoots: string[] = []
) {
    const classic = toClassicSelector(using, value)
    const elementId = getScopedElementId(ctx)
    const collected: ElementReference[] = []
    let lightDomError: unknown

    try {
        const lightDom = await (elementId
            ? ctx.findElementsFromElement(elementId, classic.using, classic.value)
            : browser.findElements(classic.using, classic.value))
        if (Array.isArray(lightDom)) {
            collected.push(...lightDom.filter((node) => getElementFromResponse(node)))
        }
    } catch (err) {
        lightDomError = err
    }

    const relativeXPath = classic.using === 'xpath' && classic.value.startsWith('.//')
    if (relativeXPath && shadowRoots.length) {
        collected.push(...await findRelativeXPathInShadowRoots(ctx, browser, classic.value))
    }

    for (const rootId of shadowRoots.filter((id) => id !== elementId)) {
        if (relativeXPath) {
            continue
        }
        try {
            const result = await browser.findElementsFromElement(rootId, classic.using, classic.value)
            if (Array.isArray(result)) {
                collected.push(...result.filter((node) => getElementFromResponse(node)))
            }
        } catch {
            // stale or detached shadow root — keep looking
        }
    }

    const ids = new Set<string>()
    const unique = collected.filter((node) => {
        const id = node[ELEMENT_KEY]
        return Boolean(id) && !ids.has(id) && ids.add(id)
    })

    if (unique.length === 0 && lightDomError) {
        throw lightDomError
    }
    return unique
}

/**
 * `browsingContext.locateNodes` does not search a child frame. A classic
 * `findElement` would search the session pointer instead, so query the frame
 * document directly.
 */
async function findInFrameByScript (
    scope: WebdriverIO.Browser | WebdriverIO.Element,
    browser: WebdriverIO.Browser,
    using: string,
    value: string,
    index: number | null
): Promise<ElementReference | number | undefined> {
    const held = heldBrowsingContext(scope)
    if (!held || (!held.isFrame && !await foreignContextId(scope))) {
        return undefined
    }

    /**
     * Return one node, or a count. An array of nodes loses its browsing-context
     * identity on the way back, so later commands reject the shared id.
     */
    const query = function (strategy: string, selector: string, at: number | null, root: ParentNode | null) {
        const css = strategy === 'id'
            ? `#${CSS.escape(selector)}`
            : strategy === 'class name'
                ? `.${selector.split(/\s+/).map((part) => CSS.escape(part)).join('.')}`
                : strategy === 'name'
                    ? `[name="${selector.replace(/"/g, '\\"')}"]`
                    : strategy === 'tag name'
                        ? selector
                        : selector
        const matches = (base: ParentNode): Node[] => {
            if (strategy === 'xpath') {
                const snapshot = document.evaluate(selector, base, null, XPathResult.ORDERED_NODE_SNAPSHOT_TYPE, null)
                const found: Node[] = []
                for (let i = 0; i < snapshot.snapshotLength; i++) {
                    const node = snapshot.snapshotItem(i)
                    if (node) {
                        found.push(node)
                    }
                }
                return found
            }
            const scope = 'querySelectorAll' in base ? base : document
            if (strategy === 'link text' || strategy === 'partial link text') {
                return Array.from(scope.querySelectorAll('a')).filter((link) => (
                    strategy === 'link text'
                        ? link.textContent === selector
                        : (link.textContent || '').includes(selector)
                ))
            }
            const found: Node[] = Array.from(scope.querySelectorAll(css))
            for (const element of Array.from(scope.querySelectorAll('*'))) {
                if (element.shadowRoot) {
                    found.push(...matches(element.shadowRoot))
                }
            }
            return found
        }
        const nodes = matches(root && 'querySelectorAll' in root ? root : document)
        if (at === null) {
            return nodes.length
        }
        return nodes[at] || null
    }
    const rootId = (scope as { [ELEMENT_KEY]?: string })[ELEMENT_KEY]
    if (using === 'role') {
        const { role, name } = JSON.parse(value) as RoleSelector
        const roleParams: remote.ScriptCallFunctionParameters = {
            functionDeclaration: createBidiFunctionDeclaration(withKnownElement(findByRole as unknown as Function, 3)),
            awaitPromise: true,
            arguments: [
                LocalValue.getArgument(role),
                LocalValue.getArgument(name ?? null),
                LocalValue.getArgument(index),
                rootId ? { sharedId: rootId } : LocalValue.getArgument(null)
            ] as remote.ScriptLocalValue[],
            target: { context: held.contextId }
        }
        let found = parseScriptResult(roleParams, await browser.scriptCallFunction(roleParams))
        if (found === ACCESSIBILITY_API_MISSING) {
            await browser.scriptEvaluate({ expression: accessibilityScript, target: { context: held.contextId }, awaitPromise: false })
            found = parseScriptResult(roleParams, await browser.scriptCallFunction(roleParams))
        }
        if (typeof found === 'number') {
            return found
        }
        return found && typeof found === 'object' && ELEMENT_KEY in found ? found as ElementReference : undefined
    }
    const resolved = using === 'aria'
        ? { using: 'xpath', value: getAriaXPathSelector(value) }
        : { using, value }
    const params: remote.ScriptCallFunctionParameters = {
        functionDeclaration: createBidiFunctionDeclaration(withKnownElement(query as unknown as Function, 3)),
        awaitPromise: true,
        arguments: [
            LocalValue.getArgument(resolved.using),
            LocalValue.getArgument(resolved.value),
            LocalValue.getArgument(index),
            rootId ? { sharedId: rootId } : LocalValue.getArgument(null)
        ] as remote.ScriptLocalValue[],
        target: { context: held.contextId }
    }
    const parsed = parseScriptResult(params, await browser.scriptCallFunction(params))
    if (typeof parsed === 'number') {
        return parsed
    }
    if (parsed && typeof parsed === 'object' && ELEMENT_KEY in parsed) {
        return parsed as ElementReference
    }
    return undefined
}

async function findAllInFrame (
    scope: WebdriverIO.Browser | WebdriverIO.Element,
    browser: WebdriverIO.Browser,
    using: string,
    value: string
): Promise<ElementReference[]> {
    const count = await findInFrameByScript(scope, browser, using, value, null)
    const total = typeof count === 'number' ? count : 0
    const nodes: ElementReference[] = []
    for (let i = 0; i < total; i++) {
        const node = await findInFrameByScript(scope, browser, using, value, i)
        if (node && typeof node === 'object') {
            nodes.push(node)
        }
    }
    return nodes
}

type BidiStartNode = { sharedId: string }

/**
 * Retry an `aria/` lookup with the XPath heuristic, searching the same
 * shadow-root start nodes as the primary BiDi query. Classic XPath is
 * used when BiDi rejects the relative expression or finds nothing, except in
 * a parallel scope where classic would search the session's main window.
 */
async function findAriaElementViaXPathFallback(
    ctx: WebdriverIO.Browser | WebdriverIO.Element,
    browser: WebdriverIO.Browser,
    using: string,
    value: string,
    context: string,
    startNodes: BidiStartNode[] | undefined,
    shadowRoots: string[]
) {
    const xpathLocator = toAriaXPathLocator(value)
    const bidiOnly = isParallelContextActive()
    if (bidiOnly || (startNodes && startNodes.length > 0)) {
        try {
            const result = await browser.browsingContextLocateNodes({
                locator: xpathLocator,
                context,
                startNodes
            })
            const nodes = returnUniqueNodes(
                result.nodes.filter((node) => Boolean(node.sharedId)).map((node) => ({
                    [ELEMENT_KEY]: node.sharedId as string,
                    locator: xpathLocator
                }))
            )
            if (nodes[0]) {
                return nodes[0]
            }
        } catch (err) {
            if (bidiOnly) {
                throw err
            }
            log.warn(`BiDi XPath fallback for "aria/${value}" failed due to ${err}, using Classic`)
        }
    }
    if (bidiOnly) {
        return undefined
    }
    return findElementViaClassic(ctx, browser, using, value, shadowRoots)
}

async function findAriaElementsViaXPathFallback(
    ctx: WebdriverIO.Browser | WebdriverIO.Element,
    browser: WebdriverIO.Browser,
    using: string,
    value: string,
    context: string,
    startNodes: BidiStartNode[] | undefined,
    shadowRoots: string[]
) {
    const xpathLocator = toAriaXPathLocator(value)
    const bidiOnly = isParallelContextActive()
    if (bidiOnly || (startNodes && startNodes.length > 0)) {
        try {
            const result = await browser.browsingContextLocateNodes({
                locator: xpathLocator,
                context,
                startNodes
            })
            const nodes = returnUniqueNodes(
                result.nodes.filter((node) => Boolean(node.sharedId)).map((node) => ({
                    [ELEMENT_KEY]: node.sharedId as string,
                    locator: xpathLocator
                }))
            )
            if (nodes.length > 0) {
                return nodes
            }
        } catch (err) {
            if (bidiOnly) {
                throw err
            }
            log.warn(`BiDi XPath fallback for "aria/${value}" failed due to ${err}, using Classic`)
        }
    }
    if (bidiOnly) {
        return []
    }
    return findElementsViaClassic(ctx, browser, using, value, shadowRoots)
}

/**
 * Returns true when the connected Firefox browser is older than v150, which has a BiDi bug
 * where browsingContext.locateNodes returns empty nodes for CSS root selectors (issue #15233).
 */
function isFirefoxBidiRootSelectorBug(browser: WebdriverIO.Browser): boolean {
    if (!browser.isFirefox) { return false }
    const version = browser.capabilities?.browserVersion ?? ''
    const major = parseInt(version.match(/\d+/)?.[0] ?? '0', 10)
    return !isNaN(major) && major > 0 && major < 150
}

/**
 * Applies the Firefox < 150 BiDi root selector workaround: converts CSS 'html' / ':root'
 * to the absolute XPath '/html' for unscoped top-level lookups only.
 * '/html' is anchored to the document root, making it semantically equivalent to ':root'.
 * '//html' is intentionally avoided as it matches html elements at any depth.
 */
function applyFirefoxRootSelectorWorkaround(
    using: string,
    value: string,
    isScopedContext: boolean,
    browser: WebdriverIO.Browser
): { using: string, value: string } {
    if (using === 'css selector' && (value === 'html' || value === ':root') &&
        !isScopedContext && isFirefoxBidiRootSelectorBug(browser)) {
        return { using: 'xpath', value: '/html' }
    }
    return { using, value }
}

/**
 * Parallel look up of a selector within multiple shadow roots
 * @param this WebdriverIO Browser or Element instance
 * @param selector selector to look up
 * @param isMulti set to true if you call from `$$` command
 * @returns a list of shadow root ids with their corresponding matches or undefined if not found
 */
export async function findDeepElement(
    this: WebdriverIO.Browser | WebdriverIO.Element,
    selector: Selector
): Promise<ElementReference | undefined> {
    const browser = getBrowserObject(this)
    const shadowRootManager = getShadowRootManager(browser)
    const context = await contextIdOf(this)

    let shadowRoots = await shadowRootManager.getShadowElementsByContextId(
        context,
        (this as WebdriverIO.Element).elementId
    )
    let { using, value } = findStrategy(selector as string, this.isMobile, this.isBidi)
    if (using === 'link text' || using === 'partial link text') {
        const held = await foreignContext(this)
        if (held) {
            const [first] = await findLinksInContext(held, using, value, (this as WebdriverIO.Element).elementId, 1)
            return first as ElementReference | undefined
        }
    }
    if (heldBrowsingContext(this)?.isFrame) {
        return findInFrameByScript(this, browser, using, value, 0) as Promise<ElementReference | undefined>
    }

    /**
     * if we are using a relative xpath selector and we have a parent element
     * we need to fall back to the regular WebDriver Classic command as BiDi
     * does not support relative xpath selectors with a start node
     */
    if (using === 'xpath' && typeof selector === 'string' && /^(?:xpath:)?(?:\.\/|\.\.)/.test(selector) && (this as WebdriverIO.Element).elementId) {
        if (isParallelContextActive()) {
            const [first] = await locateRelativeXPath(browser, context, (this as WebdriverIO.Element).elementId, value)
            return first
        }
        return this.findElementFromElement((this as WebdriverIO.Element).elementId, using, value)
    }

    const isScopedContext = shadowRoots.length > 0 || Boolean((this as WebdriverIO.Element).elementId)
    ;({ using, value } = applyFirefoxRootSelectorWorkaround(using, value, isScopedContext, browser))

    const locator = transformClassicToBidiSelector(using, value)

    /**
     * Look up selector within document/scope and all shadow roots found under it.
     * When scoped to an element, always include the element itself alongside any
     * shadow roots — otherwise a plain light-DOM descendant of a scope that also
     * happens to contain (or be) a shadow host would never be searched, since
     * shadow roots don't automatically get pierced from a plain startNode and vice
     * versa. Extra candidates from the scope itself are safe: they're narrowed
     * back down by the containment check below.
     */
    const startNodes = (this as WebdriverIO.Element).elementId
        ? [
            { sharedId: (this as WebdriverIO.Element).elementId },
            ...shadowRoots.map((shadowRootNodeId) => ({ sharedId: shadowRootNodeId }))
        ]
        : shadowRoots.length > 0
            ? shadowRoots.map((shadowRootNodeId) => ({ sharedId: shadowRootNodeId }))
            : undefined
    /**
     * The shadow roots tracked for a context can belong to a document that is
     * no longer shown, e.g. after Firefox restored a page from its
     * back-forward cache without a `navigationCommitted` event. Drop them and
     * search the current document instead of falling back to classic.
     */
    const locateNodes = () => browser.browsingContextLocateNodes({ locator, context, startNodes }).catch(async (err: Error) => {
        /**
         * Only a tracked node the error names is gone. A stale scope element
         * is retried by the element middleware instead.
         */
        const message = String(err?.message)
        const staleNodes = message.includes('no such node')
            ? shadowRoots.filter((root) => message.includes(root))
            : []
        if (staleNodes.length === 0) {
            throw err
        }
        for (const node of staleNodes) {
            shadowRootManager.forgetNode(context, node)
        }
        const scope = (this as WebdriverIO.Element).elementId
        shadowRoots = await shadowRootManager.getShadowElementsByContextId(context, scope)
        return browser.browsingContextLocateNodes({
            locator,
            context,
            startNodes: scope
                ? [{ sharedId: scope }, ...shadowRoots.map((sharedId) => ({ sharedId }))]
                : shadowRoots.length > 0 ? shadowRoots.map((sharedId) => ({ sharedId })) : undefined
        })
    })
    const deepElementResult = await locateNodes().then(async (result) => {
        let nodes: ExtendedElementReference[] = result.nodes.filter((node) => Boolean(node.sharedId)).map((node) => ({
            [ELEMENT_KEY]: node.sharedId as string,
            locator
        }))

        nodes = returnUniqueNodes(nodes)
        nodes = await filterLinksByText(browser, context, nodes, using, value)

        if (!(this as WebdriverIO.Element).elementId) {
            /**
             * When searching via shadow root startNodes, validate that returned
             * elements are connected to the live DOM. In SPAs using client-side
             * routing, stale shadow root entries can cause browsingContextLocateNodes
             * to return references to elements in detached DOM trees.
             */
            if (shadowRoots.length > 0 && nodes.length > 0) {
                const connected = await checkElementsConnected(
                    browser, nodes.map((node) => node[ELEMENT_KEY] as string), context)
                nodes.forEach((node, i) => {
                    if (!connected[i]) {
                        shadowRootManager.deleteShadowRoot(node[ELEMENT_KEY] as string, context)
                    }
                })
                const firstConnected = nodes.find((_, i) => connected[i])
                if (firstConnected) {
                    return firstConnected
                }
                log.warn(`All ${nodes.length} BiDi results for "${value}" are detached, removed stale entries from shadow root tree`)
                return undefined
            }
            return nodes[0]
        }

        /**
         * determine if node is within tree of current element (batched into a single
         * round trip, with per-element fallback for stale references)
         */
        const containment = await checkElementsContainedIn(
            browser,
            (this as WebdriverIO.Element).elementId,
            nodes.map((node) => node[ELEMENT_KEY] as string),
            context
        )
        const scopedNodes = nodes.filter((_, i) => containment[i])

        /**
         * Validate that the first scoped node is connected to the live DOM.
         * Only needed when shadow roots are involved — regular DOM elements
         * (e.g. <option> inside <select>) may not have resolvable BiDi sharedId
         * references for script execution, causing false "stale" detection.
         */
        if (shadowRoots.length > 0) {
            const connected = await checkElementsConnected(
                browser, scopedNodes.map((node) => node[ELEMENT_KEY] as string), context)
            scopedNodes.forEach((node, i) => {
                if (!connected[i]) {
                    shadowRootManager.deleteShadowRoot(node[ELEMENT_KEY] as string, context)
                }
            })
            const firstConnected = scopedNodes.find((_, i) => connected[i])
            if (firstConnected) {
                return firstConnected
            }
            if (scopedNodes.length > 0) {
                log.warn(`All ${scopedNodes.length} scoped BiDi results for "${value}" are detached, removed stale entries from shadow root tree`)
                return undefined
            }
        }
        return scopedNodes[0]
    }).then(async (found) => {
        /**
         * BiDi accessibility locators use the computed accessible name, which
         * does not cover every case the Classic XPath heuristic matches
         * (e.g. generic text nodes, title fallbacks, aria-describedby).
         * Fall back so existing `aria/` selectors keep working, including
         * matches inside known shadow roots that Classic document XPath
         * cannot reach.
         */
        if (using === 'aria' && !found) {
            log.info(`BiDi accessibility locator found no nodes for "aria/${value}", falling back to XPath`)
            return findAriaElementViaXPathFallback(
                this, browser, using, value, context, startNodes, shadowRoots
            )
        }
        return found
    }, async (err) => {
        log.warn(`Failed to execute browser.browsingContextLocateNodes({ ... }) due to ${err}, falling back to regular WebDriver Classic command`)
        if (using === 'role') {
            return (await findRoleElementsByScript(this, browser, value))[0]
        }
        if (using === 'aria') {
            return findAriaElementViaXPathFallback(
                this, browser, using, value, context, startNodes, shadowRoots
            )
        }
        /**
         * Classic only searches the session's current context.
         */
        if (heldBrowsingContext(this)?.isFrame || await foreignContextId(this)) {
            return findInFrameByScript(this, browser, using, value, 0) as Promise<ElementReference | undefined>
        }
        if (isParallelContextActive()) {
            throw err
        }
        return findElementViaClassic(this, browser, using, value, shadowRoots)
    })

    return deepElementResult
}

/**
 * Parallel look up of a selector within multiple shadow roots
 * @param this WebdriverIO Browser or Element instance
 * @param selector selector to look up
 * @param isMulti set to true if you call from `$$` command
 * @returns a list of shadow root ids with their corresponding matches or undefined if not found
 */
export async function findDeepElements(
    this: WebdriverIO.Browser | WebdriverIO.Element,
    selector: Selector
): Promise<ElementReference[]> {
    const browser = getBrowserObject(this)
    const shadowRootManager = getShadowRootManager(browser)
    const context = await contextIdOf(this)

    let shadowRoots = await shadowRootManager.getShadowElementsByContextId(
        context,
        (this as WebdriverIO.Element).elementId
    )
    let { using, value } = findStrategy(selector as string, this.isMobile, this.isBidi)
    if (using === 'link text' || using === 'partial link text') {
        const held = await foreignContext(this)
        if (held) {
            return findLinksInContext(held, using, value, (this as WebdriverIO.Element).elementId) as Promise<ElementReference[]>
        }
    }
    if (heldBrowsingContext(this)?.isFrame) {
        return findAllInFrame(this, browser, using, value)
    }

    /**
     * if we are using a relative xpath selector and we have a parent element
     * we need to fall back to the regular WebDriver Classic command as BiDi
     * does not support relative xpath selectors with a start node
     */
    if (using === 'xpath' && typeof selector === 'string' && /^(?:xpath:)?(?:\.\/|\.\.)/.test(selector) && (this as WebdriverIO.Element).elementId) {
        if (isParallelContextActive()) {
            return locateRelativeXPath(browser, context, (this as WebdriverIO.Element).elementId, value)
        }
        return this.findElementsFromElement((this as WebdriverIO.Element).elementId, using, value)
    }

    const isScopedContext = shadowRoots.length > 0 || Boolean((this as WebdriverIO.Element).elementId)
    ;({ using, value } = applyFirefoxRootSelectorWorkaround(using, value, isScopedContext, browser))

    const locator = transformClassicToBidiSelector(using, value)

    /**
     * Look up selector within document/scope and all shadow roots found under it.
     * When scoped to an element, always include the element itself alongside any
     * shadow roots — otherwise a plain light-DOM descendant of a scope that also
     * happens to contain (or be) a shadow host would never be searched, since
     * shadow roots don't automatically get pierced from a plain startNode and vice
     * versa. Extra candidates from the scope itself are safe: they're narrowed
     * back down by the containment check below.
     */
    const startNodes = (this as WebdriverIO.Element).elementId
        ? [
            { sharedId: (this as WebdriverIO.Element).elementId },
            ...shadowRoots.map((shadowRootNodeId) => ({ sharedId: shadowRootNodeId }))
        ]
        : shadowRoots.length > 0
            ? shadowRoots.map((shadowRootNodeId) => ({ sharedId: shadowRootNodeId }))
            : undefined
    /**
     * The shadow roots tracked for a context can belong to a document that is
     * no longer shown, e.g. after Firefox restored a page from its
     * back-forward cache without a `navigationCommitted` event. Drop them and
     * search the current document instead of falling back to classic.
     */
    const locateNodes = () => browser.browsingContextLocateNodes({ locator, context, startNodes }).catch(async (err: Error) => {
        /**
         * Only a tracked node the error names is gone. A stale scope element
         * is retried by the element middleware instead.
         */
        const message = String(err?.message)
        const staleNodes = message.includes('no such node')
            ? shadowRoots.filter((root) => message.includes(root))
            : []
        if (staleNodes.length === 0) {
            throw err
        }
        for (const node of staleNodes) {
            shadowRootManager.forgetNode(context, node)
        }
        const scope = (this as WebdriverIO.Element).elementId
        shadowRoots = await shadowRootManager.getShadowElementsByContextId(context, scope)
        return browser.browsingContextLocateNodes({
            locator,
            context,
            startNodes: scope
                ? [{ sharedId: scope }, ...shadowRoots.map((sharedId) => ({ sharedId }))]
                : shadowRoots.length > 0 ? shadowRoots.map((sharedId) => ({ sharedId })) : undefined
        })
    })
    const deepElementResult = await locateNodes().then(async (result) => {
        let nodes: ExtendedElementReference[] = result.nodes.filter((node) => Boolean(node.sharedId))
            .map((node) => ({
                [ELEMENT_KEY]: node.sharedId as string,
                locator
            }))

        nodes = returnUniqueNodes(nodes)
        nodes = await filterLinksByText(browser, context, nodes, using, value)

        if (!(this as WebdriverIO.Element).elementId) {
            /**
             * When searching via shadow root startNodes, filter out stale elements
             * from detached DOM trees (common in SPA client-side navigation).
             */
            if (shadowRoots.length > 0 && nodes.length > 0) {
                const connected = await checkElementsConnected(
                    browser, nodes.map((node) => node[ELEMENT_KEY] as string), context)
                nodes.forEach((node, i) => {
                    if (!connected[i]) {
                        shadowRootManager.deleteShadowRoot(node[ELEMENT_KEY] as string, context)
                    }
                })
                const validNodes = nodes.filter((_, i) => connected[i])
                if (validNodes.length > 0) { return validNodes }
                // All BiDi results are detached, fall back to Classic WebDriver
                return []
            }
            return nodes
        }

        /**
         * determine if node is within tree of current element (batched into a single
         * round trip, with per-element fallback for stale references)
         */
        const containment = await checkElementsContainedIn(
            browser,
            (this as WebdriverIO.Element).elementId,
            nodes.map((node) => node[ELEMENT_KEY] as string),
            context
        )
        const scopedNodes = nodes.filter((_, i) => containment[i])

        /**
         * Filter out detached scoped nodes. Only needed when shadow roots are
         * involved — regular DOM elements (e.g. <option> inside <select>) may
         * not have resolvable BiDi sharedId references for script execution,
         * causing false "stale" detection and an empty result.
         */
        if (shadowRoots.length > 0) {
            const connected = await checkElementsConnected(
                browser, scopedNodes.map((node) => node[ELEMENT_KEY] as string), context)
            scopedNodes.forEach((node, i) => {
                if (!connected[i]) {
                    shadowRootManager.deleteShadowRoot(node[ELEMENT_KEY] as string, context)
                }
            })
            const connectedScopedNodes = scopedNodes.filter((_, i) => connected[i])
            if (connectedScopedNodes.length > 0) { return connectedScopedNodes }
            if (scopedNodes.length > 0) {
                return []
            }
        }
        return scopedNodes
    }).then(async (found) => {
        if (using === 'aria' && (!found || found.length === 0)) {
            log.info(`BiDi accessibility locator found no nodes for "aria/${value}", falling back to XPath`)
            return findAriaElementsViaXPathFallback(
                this, browser, using, value, context, startNodes, shadowRoots
            )
        }
        return found
    }, async (err) => {
        log.warn(`Failed to execute browser.browsingContextLocateNodes({ ... }) due to ${err}, falling back to regular WebDriver Classic command`)
        if (using === 'role') {
            return findRoleElementsByScript(this, browser, value)
        }
        if (using === 'aria') {
            return findAriaElementsViaXPathFallback(
                this, browser, using, value, context, startNodes, shadowRoots
            )
        }
        /**
         * Classic only searches the session's current context.
         */
        if (heldBrowsingContext(this)?.isFrame || await foreignContextId(this)) {
            return findAllInFrame(this, browser, using, value)
        }
        if (isParallelContextActive()) {
            throw err
        }
        return findElementsViaClassic(this, browser, using, value, shadowRoots)
    })
    return deepElementResult as ElementReference[]
}

/**
* Temporary patch for https://github.com/mozilla/geckodriver/issues/2223
*/
function returnUniqueNodes(nodes: ExtendedElementReference[]): ExtendedElementReference[] {
    const ids = new Set()
    return nodes.filter((node) => !ids.has(node[ELEMENT_KEY]) && ids.add(node[ELEMENT_KEY]))
}

/**
 * build a selector-type-specific "element not found" error, mirroring the
 * messages `findElement` produces below for each selector shape. Shared with
 * `findStrictElement` (strictMode.ts) so a zero-match strict `$` surfaces the
 * same level of detail as the non-strict lookup instead of a generic message.
 */
export function buildNotFoundError(selector: Selector): Error {
    if (typeof selector === 'string' && selector.startsWith(DEEP_SELECTOR)) {
        return new Error(`shadow selector "${selector.slice(DEEP_SELECTOR.length)}" did not return an HTMLElement`)
    }

    if (selector && typeof selector === 'object' && typeof (selector as CustomStrategyReference).strategy === 'function') {
        const { strategyName } = selector as CustomStrategyReference
        return new Error(`Custom Strategy "${strategyName}" did not return an HTMLElement`)
    }

    if (typeof selector === 'function') {
        return new Error(`Function selector "${selector.toString()}" did not return an HTMLElement`)
    }

    if (isElement(selector)) {
        return new Error('DOM Node couldn\'t be found anymore')
    }

    return new Error(`Couldn't find element with selector "${String(selector)}"`)
}

/**
 * logic to find an element
 * Note: the order of if statements matters
 */
export async function findElement(
    this: WebdriverIO.Browser | WebdriverIO.Element,
    selector: Selector
) {
    const browserObject = getBrowserObject(this)
    const shadowRootManager = getShadowRootManager(browserObject)

    /**
     * do a deep lookup if
     * - we are using Bidi
     * - have a string selector
     * - that is not a deep selector
     * - and we are not in an iframe (because it is currently not supported to locate nodes in an iframe via Bidi)
     */
    if (this.isBidi && typeof selector === 'string' && !selector.startsWith(DEEP_SELECTOR) && !shadowRootManager.isWithinFrame()) {
        const notFoundError = new Error(`Couldn't find element with selector "${selector}"`)
        const elem = await findDeepElement.call(this, selector)
        return getElementFromResponse(elem) ? elem : notFoundError
    }

    /**
     * check if shadow DOM integration is used
     */
    if (typeof selector === 'string' && selector.startsWith(DEEP_SELECTOR)) {
        const notFoundError = new Error(`shadow selector "${selector.slice(DEEP_SELECTOR.length)}" did not return an HTMLElement`)
        let elem: ElementReference | ElementReference[] = await browserObject.execute(
            querySelectorAllDeep,
            false,
            selector.slice(DEEP_SELECTOR.length),
            // hard conversion from element id to Element is done by browser driver
            ((this as WebdriverIO.Element).elementId ? this : undefined) as unknown as Element | Document
        )
        elem = Array.isArray(elem) ? elem[0] : elem
        return getElementFromResponse(elem) ? elem : notFoundError
    }

    /**
     * fetch element using custom strategy function
     */
    if (selector && typeof selector === 'object' && typeof (selector as CustomStrategyReference).strategy === 'function') {
        const { strategy, strategyName, strategyArguments } = selector as CustomStrategyReference
        const notFoundError = new Error(`Custom Strategy "${strategyName}" did not return an HTMLElement`)
        let elem = await strategyScope(this, browserObject).execute(strategy, ...strategyArguments)
        elem = Array.isArray(elem) ? elem[0] : elem
        return getElementFromResponse(elem) ? elem : notFoundError
    }

    /**
     * fetch element by role and accessible name in the page
     */
    if (typeof selector === 'string' && selector.startsWith(ROLE_SELECTOR)) {
        const { value } = findStrategy(selector, this.isMobile)
        const [elem] = await findRoleElementsByScript(this, browserObject, value)
        return elem || new Error(`Couldn't find element with selector "${selector}"`)
    }

    /**
     * fetch element using regular protocol command
     */
    if (typeof selector === 'string' || isPlainObject(selector)) {
        const { using, value } = findStrategy(selector as string, this.isMobile)
        return (this as WebdriverIO.Element).elementId
            // casting to any necessary given weak type support of protocol commands
            ? this.findElementFromElement((this as WebdriverIO.Element).elementId, using, value) as unknown as ElementReference
            : this.findElement(using, value) as unknown as ElementReference
    }

    /**
     * fetch element with JS function
     */
    if (typeof selector === 'function') {
        const notFoundError = new Error(`Function selector "${selector.toString()}" did not return an HTMLElement`)
        let elem = await fetchElementByJSFunction(selector, this)
        elem = Array.isArray(elem) ? elem[0] : elem
        return getElementFromResponse(elem) ? elem : notFoundError
    }

    /**
     * handle DOM element transformation
     * Note: this runs in the browser
     */
    if (isElement(selector)) {
        if (!window.__wdio_element) {
            window.__wdio_element = {}
        }
        const notFoundError = new Error('DOM Node couldn\'t be found anymore')
        const uid = Math.random().toString().slice(2)
        window.__wdio_element[uid] = selector as HTMLElement
        selector = ((id: string) => window.__wdio_element[id]) as unknown as ElementFunction
        let elem = await fetchElementByJSFunction(selector, this, uid).catch((err) => {
            /**
             * WebDriver throws a stale element reference error if the element is not found
             * and therefor can't be serialized
             */
            if (isStaleElementError(err)) {
                return undefined
            }
            throw err
        })
        elem = Array.isArray(elem) ? elem[0] : elem
        return getElementFromResponse(elem) ? elem : notFoundError
    }

    throw new Error(`${INVALID_SELECTOR_ERROR}, but found: \`${typeof selector}\``)
}

/**
 * logic to find a elements
 */
export async function findElements(
    this: WebdriverIO.Browser | WebdriverIO.Element,
    selector: Selector
) {
    const browserObject = getBrowserObject(this)

    /**
     * check if shadow DOM integration is used
     */
    if (typeof selector === 'string' && selector.startsWith(DEEP_SELECTOR)) {
        const elems: ElementReference | ElementReference[] = await browserObject.execute(
            querySelectorAllDeep,
            true,
            selector.slice(DEEP_SELECTOR.length),
            // hard conversion from element id to Element is done by browser driver
            ((this as WebdriverIO.Element).elementId ? this : undefined) as unknown as Element | Document
        )
        const elemArray = Array.isArray(elems) ? elems : [elems]
        return elemArray.filter((elem) => elem && getElementFromResponse(elem))
    }

    /**
     * fetch elements using custom strategy function
     */
    if (isPlainObject(selector) && typeof (selector as CustomStrategyReference).strategy === 'function') {
        const { strategy, strategyArguments } = selector as CustomStrategyReference
        const elems = await strategyScope(this, browserObject).execute(strategy, ...strategyArguments)
        const elemArray = Array.isArray(elems) ? elems as ElementReference[] : [elems]
        return elemArray.filter((elem) => elem && getElementFromResponse(elem))
    }

    /**
     * fetch elements by role and accessible name in the page
     */
    if (typeof selector === 'string' && selector.startsWith(ROLE_SELECTOR)) {
        const { value } = findStrategy(selector, this.isMobile)
        return findRoleElementsByScript(this, browserObject, value)
    }

    /**
     * fetch element using regular protocol command
     */
    if (typeof selector === 'string' || isPlainObject(selector)) {
        const { using, value } = findStrategy(selector as string, this.isMobile)
        return (this as WebdriverIO.Element).elementId
            // casting to any necessary given weak type support of protocol commands
            ? this.findElementsFromElement((this as WebdriverIO.Element).elementId, using, value) as unknown as ElementReference[]
            : this.findElements(using, value) as unknown as ElementReference[]
    }

    /**
     * fetch element with JS function
     */
    if (typeof selector === 'function') {
        const elems = await fetchElementByJSFunction(selector, this)
        const elemArray = Array.isArray(elems) ? elems as ElementReference[] : [elems]
        return elemArray.filter((elem) => elem && getElementFromResponse(elem))
    }

    throw new Error(`${INVALID_SELECTOR_ERROR}, but found: \`${typeof selector}\``)
}

/**
 * Strip an element down to its W3C element reference. A chainable `$()` is not
 * loaded yet, so it is not stripped (see `@wdio/utils` `kind.ts`).
 */
export function verifyArgsAndStripIfElement(args: unknown) {
    function verify(arg: unknown) {
        if (isLoadedElement(arg)) {
            if (!arg.elementId) {
                throw new Error(`The element with selector "${describeSelector(arg)}" you are trying to pass into the execute method wasn't found`)
            }

            return {
                [ELEMENT_KEY]: arg.elementId
            }
        }

        return arg
    }

    return !Array.isArray(args) ? verify(args) : args.map(verify)
}

/**
 * getElementRect
 */
export async function getElementRect(scope: WebdriverIO.Element) {
    const rect = isBidiCommandsEnabled(getBrowserObject(scope) as WebdriverIO.Browser)
        ? await bidiGetRect(scope)
        : await scope.getElementRect(scope.elementId)

    const defaults = { x: 0, y: 0, width: 0, height: 0 }

    /**
     * getElementRect workaround for Safari 12.0.3
     * if one of [x, y, height, width] is undefined get rect with javascript
     */
    if (Object.keys(defaults).some((key: keyof typeof defaults) => rect[key] === undefined)) {
        /* istanbul ignore next */
        const rectJs = await getBrowserObject(scope).execute(function (this: Window, el: HTMLElement) {
            if (!el || !el.getBoundingClientRect) {
                return
            }
            const { left, top, width, height } = el.getBoundingClientRect()
            return {
                x: left + this.scrollX,
                y: top + this.scrollY,
                width,
                height
            }
        }, scope as unknown as HTMLElement)

        // try set proper value
        Object.keys(defaults).forEach((key: keyof typeof defaults) => {
            if (typeof rect[key] !== 'undefined') {
                return
            }
            if (rectJs && typeof rectJs[key] === 'number') {
                rect[key] = Math.floor(rectJs[key])
            } else {
                log.error('getElementRect', { rect, rectJs, key })
                throw new Error('Failed to receive element rects via execute command')
            }
        })
    }

    return rect
}

/**
 * check if urls are valid and fix them if necessary
 * @param  {string}  url                url to navigate to
 * @param  {Boolean} [retryCheck=false] true if an url was already check and still failed with fix applied
 * @return {string}                     fixed url
 */
export function validateUrl(url: string, origError?: Error): string {
    try {
        const urlObject = new URL(url)
        return urlObject.href
    } catch {
        /**
         * if even adding http:// doesn't help, fail with original error
         */
        if (origError) {
            throw origError
        }

        return validateUrl(`http://${url}`, new Error(`Invalid URL: ${url}`))
    }
}

export async function hasElementId(element: WebdriverIO.Element) {
    /*
     * This is only necessary as isDisplayed is on the exclusion list for the middleware
     */
    if (!element.elementId) {
        element.elementId = (await findElementAgain(element))?.elementId as string

        if (element.elementId) {
            element[ELEMENT_KEY] = element.elementId
            delete element.error
        }
    }

    /*
     * if element was still not found it also is not displayed
     */
    if (!element.elementId) {
        return false
    }
    return true
}

export function addLocatorStrategyHandler(scope: WebdriverIO.Browser | WebdriverIO.MultiRemoteBrowser) {
    return (name: string, func: (selector: string, root?: HTMLElement) => CustomLocatorReturnValue) => {
        if (scope.strategies.get(name)) {
            throw new Error(`Strategy ${name} already exists`)
        }

        scope.strategies.set(name, func)

        /**
         * Multi-remote dispatches commands to each instance individually, so
         * `custom$` / `custom$$` resolve strategies on the instances rather
         * than on the wrapper client — propagate the strategy to all of them
         */
        if ((scope as WebdriverIO.MultiRemoteBrowser).isMultiRemote) {
            const multiRemoteScope = scope as WebdriverIO.MultiRemoteBrowser
            for (const instanceName of multiRemoteScope.instances) {
                const instance = multiRemoteScope.getInstance(instanceName)
                instance?.strategies?.set(name, func)
            }
        }
    }
}

/**
 * Enhance elements array with data required to refetch it
 * @param   {object[]}          elements    elements
 * @param   {object}            parent      element or browser
 * @param   {string|Function}   selector    string or function, or strategy name for `custom$$`
 * @param   {string}            foundWith   name of the command elements were found with, ex `$$`, `react$$`, etc
 * @param   {Array}             props       additional properties required to fetch elements again
 * @returns {object[]}  elements
 */
export function enhanceElementsArray(
    elements: WebdriverIO.Element[],
    parent: WebdriverIO.Browser | WebdriverIO.Element,
    selector: Selector | ElementReference[] | WebdriverIO.Element[],
    foundWith?: string,
    props?: unknown[]
): WebdriverIO.ElementArray
/**
 * On a multi-remote browser every entry is a `MultiRemoteElement`, so the array
 * that comes back is a `MultiRemoteElementArray`. The body is the same; only the
 * element and parent types differ.
 */
export function enhanceElementsArray(
    elements: WebdriverIO.MultiRemoteElement[],
    parent: WebdriverIO.MultiRemoteBrowser | WebdriverIO.MultiRemoteElement,
    selector: Selector,
    foundWith?: string,
    props?: unknown[]
): WebdriverIO.MultiRemoteElementArray
export function enhanceElementsArray(
    elements: WebdriverIO.Element[] | WebdriverIO.MultiRemoteElement[],
    parent: WebdriverIO.Browser | WebdriverIO.Element | WebdriverIO.MultiRemoteBrowser | WebdriverIO.MultiRemoteElement,
    selector: Selector | ElementReference[] | WebdriverIO.Element[],
    foundWith = '$$',
    props: unknown[] = []
): WebdriverIO.ElementArray | WebdriverIO.MultiRemoteElementArray {
    return ElementArray.fromResolved(elements, {
        selector: selector as Selector,
        parent,
        foundWith,
        props
    })
}

/**
 * is protocol stub
 * @param {string} automationProtocol
 */
export const isStub = (automationProtocol?: string) => automationProtocol === './protocol-stub.js'

/**
 * compare if an object (`base`) contains the same values as another object (`match`)
 * @param {object} base  object to compare to
 * @param {object} match object that needs to match thebase
 */
export const containsHeaderObject = (
    base: Record<string, string>,
    match: Record<string, string>
) => {
    for (const [key, value] of Object.entries(match)) {
        if (typeof base[key] === 'undefined' || base[key] !== value) {
            return false
        }
    }

    return true
}

export function createFunctionDeclarationFromString(userScript: Function | string) {
    if (typeof userScript === 'string') {
        return `(${SCRIPT_PREFIX}function () {\n${userScript.toString()}\n}${SCRIPT_SUFFIX}).apply(this, arguments);`
    }
    return new Function(`return (${SCRIPT_PREFIX}${userScript.toString()}${SCRIPT_SUFFIX}).apply(this, arguments);`).toString()
}
