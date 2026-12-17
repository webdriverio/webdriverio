import { getBrowserObject, getLoadedWdioKind, getWdioKind } from '@wdio/utils'
import { BIDI_SCRIPT_TIMEOUT, type remote } from 'webdriver'

import { verifyArgsAndStripIfElement } from '../../utils/index.js'
import { LocalValue } from '../../utils/bidi/value.js'
import { parseScriptResult } from '../../utils/bidi/index.js'
import { createBidiFunctionDeclaration } from '../../utils/bidi/serialize.js'
import { scriptTimeoutOf } from '../../utils/scriptTimeout.js'
import { contextIdOf, heldBrowsingContext, assertFrameAttached } from '../../session/browsingContext.js'
import { polyfillFn } from '../../scripts/polyfill.js'
import type { TransformElement, TransformReturn } from '../../types.js'

/**
 *
 * Inject a snippet of JavaScript into the page for execution in the context of the currently selected frame.
 * The executed script is assumed to be synchronous and the result of evaluating the script is returned to
 * the client. An `async` function is awaited on both WebDriver Classic and BiDi, which replaces `executeAsync`.
 *
 * The script argument defines the script to execute in the form of a function body. The value returned by
 * that function will be returned to the client. The function will be invoked with the provided args array
 * and the values may be accessed via the arguments object in the order specified.
 *
 * Arguments may be any JSON-primitive, array, or JSON object. JSON objects that define a WebElement
 * reference will be converted to the corresponding DOM element. Likewise, any WebElements in the script
 * result will be returned to the client as WebElement JSON objects.
 *
 * BiDi sessions preserve `Blob` and `File` results. The value arrives in the test as a `Blob` or
 * `File`; read it with `text()` or `arrayBuffer()`. A `Blob` or `File` nested in an array, plain
 * object, class instance, `Map`, or `Set` is preserved the same way. A `FileList` that contains
 * files is returned as an array of `File` objects. A cyclic reference inside a value that also
 * contains a `Blob` or `File` is returned as `null`.
 *
 * A script that runs while a navigation that the page started is in progress, for example directly after
 * `location.href = '/next'` or a form submit, runs on the page that the browser shows at that time, as on
 * WebDriver Classic. Chrome runs it on the new page as soon as that page exists, and the page can still be
 * loading. Firefox runs it on the old page. To read the new page, first wait for something that only the new page
 * has, for example with `await $('#next-page-title').waitForExist()`.
 *
 * <example>
    :execute.js
    it('should inject javascript on the page', async () => {
        const result = await browser.execute((a, b, c, d) => {
            // browser context - you may not access client or console
            return a + b + c + d
        }, 1, 2, 3, 4)
        // node.js context - client and console are available
        console.log(result) // outputs: 10
    });

    :blob.js
    it('should return a blob from the browser', async () => {
        const blob = await browser.execute(() => new Blob(['hello'], { type: 'text/plain' }))
        console.log(blob.type) // outputs: text/plain
        console.log(await blob.text()) // outputs: hello
    });
 * </example>
 *
 * @param {String|Function} script     The script to execute.
 * @param {*=}              arguments  script arguments
 *
 * @return {*}             The script result.
 *
 * @see  https://w3c.github.io/webdriver/webdriver-spec.html#dfn-execute-script
 * @type protocol
 *
 */
export async function execute<ReturnValue, InnerArguments extends unknown[]> (
    this: WebdriverIO.Browser | WebdriverIO.MultiRemoteBrowser | WebdriverIO.Element | WebdriverIO.BrowsingContext,
    script: string | ((...innerArgs: TransformElement<InnerArguments>) => ReturnValue | Promise<ReturnValue>),
    ...args: InnerArguments
): Promise<TransformReturn<Awaited<ReturnValue>>> {
    /**
     * parameter check
     */
    if ((typeof script !== 'string' && typeof script !== 'function')) {
        throw new Error('number or type of arguments don\'t agree with execute protocol command')
    }

    /**
     * a `$()` or `$$()` passed without `await` is still a promise, which would be
     * sent as `{}` or `[]`: load it first, as the argument types promise
     */
    args = await loadPendingElements(args)

    const browser = getBrowserObject(this as WebdriverIO.Element)
    const multiRemote = 'isMultiRemote' in this && this.isMultiRemote
    if (this.isBidi && !multiRemote) {
        const held = heldBrowsingContext(this) ?? args.reduce<WebdriverIO.BrowsingContext | undefined>(
            (found, arg) => found ?? heldBrowsingContext(arg),
            undefined
        )
        if (held?.isFrame) {
            await assertFrameAttached(held)
        }
        const context = held ? held.contextId : await contextIdOf(this)
        const functionDeclaration = createBidiFunctionDeclaration(script)
        const params: remote.ScriptCallFunctionParameters = {
            functionDeclaration,
            awaitPromise: true,
            /**
             * like in Classic, an element becomes its reference, and an element that was
             * not found throws a clear error: the serializer would read it as a plain
             * object and fail on its first command ("Unsupported type: function")
             */
            arguments: (verifyArgsAndStripIfElement(args) as unknown[]).map((arg) => LocalValue.getArgument(arg)) as remote.ScriptLocalValue[],
            target: {
                context
            }
        }
        const scriptTimeout = await scriptTimeoutOf(browser)
        if (scriptTimeout !== null) {
            Object.assign(params, { [BIDI_SCRIPT_TIMEOUT]: scriptTimeout })
        }
        const result = await browser.scriptCallFunction(params)
        return parseScriptResult(params, result)
    }

    /**
     * instances started as multibrowserinstance can't getting called with
     * a function parameter, therefore we need to check if it starts with "function () {"
     *
     * Classic Execute Script does not wait for a returned promise. Async functions
     * go through Execute Async Script so `await` inside the script still resolves.
     */
    const isAsyncFn = typeof script === 'function' && script.constructor.name === 'AsyncFunction'
    if (typeof script === 'function') {
        script = isAsyncFn
            ? `
            ${polyfillFn}
            webdriverioPolyfill();
            var done = arguments[arguments.length - 1];
            var args = Array.prototype.slice.call(arguments, 0, -1);
            Promise.resolve((${script}).apply(null, args)).then(function (result) {
                done(result)
            }, function (error) {
                done({
                    __wdioError: true,
                    message: error && error.message ? error.message : String(error),
                    stack: error && error.stack,
                    name: error && error.name
                })
            })
        `
            : `
            ${polyfillFn}
            webdriverioPolyfill();
            return (${script}).apply(null, arguments)
        `
    }

    const scriptArgs = verifyArgsAndStripIfElement(args) as (string | number | boolean)[]
    if (isAsyncFn) {
        const result = await browser.executeAsyncScript(script, scriptArgs)
        if (isScriptError(result)) {
            const error = new Error(result.message)
            if (result.name) {
                error.name = result.name
            }
            if (result.stack) {
                error.stack = result.stack
            }
            throw error
        }
        return result as TransformReturn<Awaited<ReturnValue>>
    }

    return browser.executeScript(script, scriptArgs)
}

async function loadPendingElements<T extends unknown[]> (args: T): Promise<T> {
    /**
     * `Array.from` visits empty slots of sparse arrays too (as `undefined`), `map` would skip them
     */
    const loaded = await Promise.all(Array.from(args, loadPendingElement))
    return loaded.map(({ arg }) => arg) as T
}

/**
 * wrapped in an object so that the loaded value is not resolved again as a thenable
 */
async function loadPendingElement (arg: unknown): Promise<{ arg: unknown }> {
    const kind = getWdioKind(arg)
    if ((kind === 'element' || kind === 'element-array') && !getLoadedWdioKind(arg)) {
        return { arg: await arg }
    }
    /**
     * elements can also be passed inside a plain array
     */
    if (!kind && Array.isArray(arg)) {
        return { arg: await loadPendingElements(arg) }
    }
    return { arg }
}

function isScriptError (result: unknown): result is { __wdioError: true, message: string, name?: string, stack?: string } {
    return Boolean(
        result &&
        typeof result === 'object' &&
        (result as { __wdioError?: unknown }).__wdioError === true
    )
}
