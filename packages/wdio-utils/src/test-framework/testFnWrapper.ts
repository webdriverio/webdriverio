import { logHookError, getSevereServiceError } from './errorHandler.js'
import { executeHooksWithArgs, executeAsync, followFrameworkTimer } from '../shim.js'
import { fullTestNameFrom, getDebugAgentPause, runnableFrom, setCurrentRunnable } from './debugAgent.js'

import type {
    WrapperMethods,
    SpecFunction,
    BeforeHookParam,
    AfterHookParam
} from './types.js'

const STACKTRACE_FILTER = [
    'node_modules/webdriver/',
    'node_modules/webdriverio/',
    'node_modules/@wdio/',
    '(internal/process/task',
    '(node:internal/process/task'
]

/**
 * wraps test framework spec/hook function with WebdriverIO before/after hooks
 *
 * @param   {string} type           Test/Step or Hook
 * @param   {object} spec           specFn and specFnArgs
 * @param   {object} before         beforeFn and beforeFnArgs
 * @param   {object} after          afterFn and afterFnArgs
 * @param   {string} cid            cid
 * @param   {number} repeatTest     number of retries if test fails
 * @param   {string} hookName       the hook name
 * @param   {number} timeout        the maximum time (in milliseconds) to wait for
 * @return  {*}                     specFn result
 */
export const testFnWrapper = function (
    this: unknown,
    ...args: [
        string,
        SpecFunction,
        BeforeHookParam<unknown>,
        AfterHookParam<unknown>,
        string,
        number,
        string?,
        number?
    ]
) {
    return testFrameworkFnWrapper.call(this, { executeHooksWithArgs, executeAsync }, ...args)
}

/** Jasmine hook names as words, as in Mocha hook titles */
const HOOK_LABELS = new Map([
    ['beforeEach', 'before each'], ['afterEach', 'after each'], ['beforeAll', 'before all'], ['afterAll', 'after all']
])

/**
 * Name of a Jasmine test or hook for a WDIO timeout error, as Jasmine has no runnable
 * (Mocha: `undefined`, its runnable title is used): `'before each' hook: <function> for
 * '<full spec name>'`. Single quotes, as the error quotes the name with `JSON.stringify`.
 * The identity of a `beforeAll` / `afterAll` is the previous spec, so it gets no spec.
 */
function timeoutTitleOf (type: string, hookName: string | undefined, identity: unknown, fnName?: string) {
    if (type === 'Test') {
        return fullTestNameFrom(identity)
    }
    const label = type === 'Hook' && hookName ? HOOK_LABELS.get(hookName) : undefined
    if (!label) {
        return undefined
    }
    const hook = `'${label}' hook${fnName ? `: ${fnName}` : ''}`
    const spec = hookName?.endsWith('Each') ? fullTestNameFrom(identity) : undefined
    return spec ? `${hook} for '${spec}'` : hook
}

/**
 * wraps test framework spec/hook function with WebdriverIO before/after hooks
 *
 * @param   {object} wrapFunctions  executeHooksWithArgs, executeAsync, runSync
 * @param   {string} type           Test/Step or Hook
 * @param   {object} spec           specFn and specFnArgs array
 * @param   {object} before         beforeFn and beforeFnArgs function
 * @param   {object} after          afterFn and afterFnArgs function
 * @param   {string} cid            cid
 * @param   {number} repeatTest     number of retries if test fails
 * @param   {string} hookName       the hook name
 * @param   {number} timeout        the maximum time (in milliseconds) to wait for
 * @return  {*}                     specFn result
 */
export const testFrameworkFnWrapper = async function (
    this: unknown,
    { executeHooksWithArgs, executeAsync }: WrapperMethods,
    type: string,
    { specFn, specFnArgs, frameworkResult: readFrameworkResult }: SpecFunction,
    { beforeFn, beforeFnArgs }: BeforeHookParam<unknown>,
    { afterFn, afterFnArgs }: AfterHookParam<unknown>,
    cid: string,
    repeatTest = 0,
    hookName?: string,
    timeout?: number
) {
    /**
     * before the first `await`: Mocha starts the timeout of this test or hook
     * as soon as this function returns its promise
     */
    followFrameworkTimer((this as { _runnable?: unknown } | undefined)?._runnable)
    const retries = { attempts: 0, limit: repeatTest }
    const beforeArgs = beforeFnArgs(this)
    if (type === 'Test') {
        setCurrentRunnable({ cid, ...runnableFrom(beforeArgs[0]) })
    }
    if (type === 'Hook' && hookName) {
        beforeArgs.push(hookName)
    }
    const beforeResults = await executeHooksWithArgs(`before${type}`, beforeFn, beforeArgs)
    /**
     * A `SevereServiceError` from `beforeTest` fails the test: its body is not run, and
     * the error is reported as the test failure instead of as a hook failure.
     */
    const beforeTestFailure = type === 'Test' ? getSevereServiceError(beforeResults) : undefined
    await logHookError(`Before${type}`, beforeTestFailure ? beforeResults.filter((result) => result !== beforeTestFailure) : beforeResults, cid)

    /**
     * Snapshot the runnable identity BEFORE running the spec/hook body.
     *
     * On a timeout, the framework's own race timer can fire fractionally before the framework
     * records the failure, after which the framework synchronously advances its runnable pointer
     * to the NEXT runnable. The awaited continuation below would then read a stale `context.test`
     * and emit the after-hook with the WRONG (next) identity, leaving the runnable that actually
     * timed out without a matching finish event.
     *
     * `afterFnArgs(this)` returns `[identityObject, context]` (see HookFnArgs). We capture that
     * array here and reuse its identity element (index 0) at emit time; the result/error/duration
     * args are still computed post-await, so result data stays accurate. Framework-agnostic: this
     * path also serves jasmine, and `afterFnArgs` is guarded in case it is undefined.
     */
    const identitySnapshot = typeof afterFnArgs === 'function' ? afterFnArgs(this) : undefined
    const timeoutTitle = (this as { _runnable?: unknown } | undefined)?._runnable
        ? undefined
        : timeoutTitleOf(type, hookName, identitySnapshot?.[0], (specFn as Function | undefined)?.name)

    let result
    let error: { stack?: string, matcherName?: string } | undefined
    let isFrameworkError = false
    let skip = false
    let autoSkipError: unknown

    const testStart = Date.now()
    try {
        if (beforeTestFailure) {
            throw beforeTestFailure
        }
        result = await executeAsync.call(this, specFn, retries, specFnArgs, timeout, timeoutTitle)
        const frameworkResult = readFrameworkResult?.()
        if (frameworkResult) {
            if (frameworkResult.result !== undefined) {
                result = frameworkResult.result
            }
            const frameworkError = frameworkResult.errors?.[0]
            if (frameworkError) {
                if (typeof frameworkError.stack === 'string') {
                    frameworkError.stack = filterStackTrace(frameworkError.stack)
                }
                error = frameworkError
                isFrameworkError = true
            }
        }
    } catch (_err: unknown) {
        /**
         * To address skipping tests for Mocha and Jasmine
         */
        const errMessage = _err instanceof Error
            ? _err.message
            : (typeof _err === 'string' ? _err : '')
        const isFrameworkSkip = (
            errMessage.includes('sync skip; aborting execution') ||
            errMessage.includes('marked Pending')
        )
        if (!isFrameworkSkip) {
            const err = _err instanceof Error
                ? _err
                : new Error(
                    typeof _err === 'string'
                        ? _err
                        : `An unknown error occurred: ${JSON.stringify(_err)}`
                )
            if (err.stack) {
                err.stack = filterStackTrace(err.stack)
            }

            error = err
        } else {
            skip = true
            autoSkipError = _err
        }
    }
    const duration = Date.now() - testStart
    /**
     * Reuse the pre-await identity snapshot so a timed-out runnable reports its OWN identity.
     *
     * The snapshot is `[identityObject, context]`. We keep the snapshotted identity (index 0,
     * the `{...context.test, parent}` object that may have gone stale post-await) but re-read the
     * live `context` (index 1) so anything the after-hook derives from the live framework context
     * stays current. If `afterFnArgs` was undefined we fall back to an empty args array.
     *
     * `identitySnapshot` and `liveAfterArgs` both come from the same `afterFnArgs` callback, so when
     * it is a function they share the same 2-tuple shape — `slice(1)` can never drop a context that
     * was present; and when it is not a function both are absent (`undefined`/`[]`), so this branch
     * is not taken and no context is lost.
     */
    const liveAfterArgs = typeof afterFnArgs === 'function' ? afterFnArgs(this) : []
    const afterArgs = (identitySnapshot && identitySnapshot.length > 0)
        ? [identitySnapshot[0], ...liveAfterArgs.slice(1)]
        : liveAfterArgs
    afterArgs.push({
        retries,
        error,
        result,
        duration,
        passed: !error && !skip,
        skipped: skip
    })

    if (type === 'Hook' && hookName) {
        afterArgs.push(hookName)
    }

    /**
     * `wdio run --debug=agent` pauses a failed test before user `afterTest`
     * hooks. `close` from that session fails the test.
     */
    if ((type === 'Test' || type === 'Step') && error && !skip) {
        const pause = getDebugAgentPause()
        if (pause) {
            const identity = runnableFrom(afterArgs[0])
            try {
                await pause({ cid, spec: identity.spec, test: identity.test })
            } catch (closeErr) {
                const closed = closeErr instanceof Error ? closeErr : new Error(String(closeErr))
                error = closed
                isFrameworkError = false
                const report = afterArgs[afterArgs.length - 1] as { error?: unknown, passed?: boolean }
                if (report && typeof report === 'object') {
                    report.error = closed
                    report.passed = false
                }
            }
        }
    }

    const afterResults = await executeHooksWithArgs(`after${type}`, afterFn, [...afterArgs])
    /**
     * A `SevereServiceError` from `afterTest` fails a test that passed. A test that failed
     * keeps its own error (also a Jasmine expectation failure, which is not thrown below),
     * and a skipped test stays skipped; the hook error is then only logged.
     */
    const afterTestFailure = type === 'Test' && !error && !skip ? getSevereServiceError(afterResults) : undefined
    await logHookError(`After${type}`, afterTestFailure ? afterResults.filter((result) => result !== afterTestFailure) : afterResults, cid)

    /**
     * Framework-recorded failures (e.g. Jasmine `expect()`, `fail()`, or a
     * throwing `expectationResultHandler`) were already recorded by the
     * framework itself. Rethrowing them here would cause the framework to
     * record the first failure a second time as an uncaught exception.
     */
    if (error && !isFrameworkError && !error.matcherName) {
        throw error
    }
    if (afterTestFailure) {
        if (afterTestFailure.stack) {
            afterTestFailure.stack = filterStackTrace(afterTestFailure.stack)
        }
        throw afterTestFailure
    }
    if (skip && autoSkipError) {
        throw autoSkipError
    }
    return result
}

/**
 * Filter out internal stacktraces. exporting to allow testing of the function
 * @param   {string} stack Stacktrace
 * @returns {string}
 */
export const filterStackTrace = (stack: string): string => {
    return stack
        .split('\n')
        .filter(line => !STACKTRACE_FILTER.some(l => line.includes(l)))
        .map(line => line.replace(/\?invalidateCache=(\d\.\d+|\d)/g, ''))
        .join('\n')
}
