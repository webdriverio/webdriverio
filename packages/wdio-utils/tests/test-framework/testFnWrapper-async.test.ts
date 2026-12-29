import type { MockedFunction } from 'vitest'
import { vi, describe, it, expect, beforeEach, afterEach } from 'vitest'

import * as shim from '../../src/shim.js'
import { testFnWrapper, testFrameworkFnWrapper, filterStackTrace } from '../../src/test-framework/testFnWrapper.js'
import { setDebugAgentPause } from '../../src/test-framework/debugAgent.js'

vi.mock('../../src/shim', () => ({
    executeHooksWithArgs: vi.fn(),
    followFrameworkTimer: vi.fn(),
    executeAsync: async (fn: Function, { limit, attempts }: any, args = []) => fn('async', limit, attempts, ...args),
    runSync: null,
}))

const executeHooksWithArgs = shim.executeHooksWithArgs as MockedFunction<any>

describe('testFnWrapper', () => {
    const origFn = (mode: string, limit: number, attempts: number, arg: any) => `${mode}: Foo${arg} ${limit} ${attempts}`
    const buildArgs = (specFn: Function, retries?: number, beforeFnArgs?: Function, afterFnArgs?: Function) => [
        'Foo',
        { specFn, specFnArgs: ['Bar'] },
        { beforeFn: 'beforeFn', beforeFnArgs },
        { afterFn: 'afterFn', afterFnArgs },
        '0-9',
        retries
    ]

    it('should run fn in async mode if not runSync', async () => {
        const args = buildArgs(origFn, undefined, () => [], () => []) as any[]
        // @ts-expect-error
        const result = await testFnWrapper(...args)

        expect(result).toBe('async: FooBar 0 0')
        expect(executeHooksWithArgs).toBeCalledTimes(2)
        expect(executeHooksWithArgs).toBeCalledWith('beforeFoo', 'beforeFn', [])
        expect(executeHooksWithArgs).toBeCalledWith('afterFoo', 'afterFn', [{
            duration: expect.any(Number),
            error: undefined,
            result: 'async: FooBar 0 0',
            passed: true,
            retries: {
                limit: 0,
                attempts: 0
            },
            skipped: false
        }])
    })

    it('should run fn in async mode if specFn is async', async () => {
        // @ts-expect-error
        const args = buildArgs(async (...args: any[]) => origFn(...args), 11, () => ['beforeFnArgs'], () => ['afterFnArgs'])
        // @ts-expect-error
        const result = await testFnWrapper(...args)

        expect(result).toBe('async: FooBar 11 0')
        expect(executeHooksWithArgs).toBeCalledTimes(2)
        expect(executeHooksWithArgs).toBeCalledWith('beforeFoo', 'beforeFn', ['beforeFnArgs'])
        expect(executeHooksWithArgs).toBeCalledWith('afterFoo', 'afterFn', ['afterFnArgs', {
            duration: expect.any(Number),
            error: undefined,
            result: 'async: FooBar 11 0',
            passed: true,
            retries: {
                limit: 11,
                attempts: 0
            },
            skipped: false,
        }])
    })

    it('should throw on error', async () => {
        let expectedError
        const args = buildArgs((mode: string, repeatTest: boolean, arg: any) => {
            expectedError = new Error(`${mode}: Foo${arg} ${repeatTest}`)
            throw expectedError
        }, undefined, () => ['beforeFnArgs'], () => ['afterFnArgs'])

        let error
        try {
            // @ts-expect-error
            await testFnWrapper(...args)
        } catch (err) {
            error = err
        }

        expect(error).toBe(expectedError)
        expect(executeHooksWithArgs).toBeCalledTimes(2)
        expect(executeHooksWithArgs).toBeCalledWith('beforeFoo', 'beforeFn', ['beforeFnArgs'])
        expect(executeHooksWithArgs).toBeCalledWith('afterFoo', 'afterFn', ['afterFnArgs', {
            duration: expect.any(Number),
            error: expectedError,
            result: undefined,
            passed: false,
            retries: {
                limit: 0,
                attempts: 0
            },
            skipped: false,
        }])
    })

    it('should throw on error on skip test', async () => {
        const args = buildArgs((mode: string, repeatTest: boolean, arg: any) => {
            throw new Error('sync skip; aborting execution')
        }, undefined, () => ['beforeFnArgs'], () => ['afterFnArgs'])

        let error
        try {
            // @ts-expect-error
            await testFnWrapper(...args)
        } catch (err) {
            error = err
        }

        expect(error).toBeDefined()
        expect((error as Error).message).toBe('sync skip; aborting execution')
        expect(executeHooksWithArgs).toBeCalledTimes(2)
        expect(executeHooksWithArgs).toBeCalledWith('beforeFoo', 'beforeFn', ['beforeFnArgs'])
        expect(executeHooksWithArgs).toBeCalledWith('afterFoo', 'afterFn', ['afterFnArgs', {
            duration: expect.any(Number),
            error: undefined,
            result: undefined,
            passed: false,
            retries: {
                limit: 0,
                attempts: 0
            },
            skipped: true,
        }])
    })

    it('should throw on error on pending test (Jasmine)', async () => {
        const pendingError = new Error('=> marked Pending: because')
        const args = buildArgs((mode: string, repeatTest: boolean, arg: any) => {
            throw pendingError
        }, undefined, () => ['beforeFnArgs'], () => ['afterFnArgs'])

        let error
        try {
            // @ts-expect-error
            await testFnWrapper(...args)
        } catch (err) {
            error = err
        }

        expect(error).toBe(pendingError)
        expect(executeHooksWithArgs).toBeCalledTimes(2)
        expect(executeHooksWithArgs).toBeCalledWith('beforeFoo', 'beforeFn', ['beforeFnArgs'])
        expect(executeHooksWithArgs).toBeCalledWith('afterFoo', 'afterFn', ['afterFnArgs', {
            duration: expect.any(Number),
            error: undefined,
            result: undefined,
            passed: false,
            retries: {
                limit: 0,
                attempts: 0
            },
            skipped: true,
        }])
    })

    it('emits the after-hook with the identity captured BEFORE the await, not a mutated one', async () => {
        // Simulate a timeout: the framework advances context.test to the NEXT runnable while the
        // spec body runs. afterFnArgs reads the (mutable) current identity, mocha-style:
        // [identityObject, context]. The snapshot must freeze the ORIGINAL identity.
        const original = { title: 'timed-out test', parent: 'suite' }
        const next = { title: 'next test', parent: 'suite' }
        let currentIdentity = original
        const sharedContext = { kind: 'context' }
        const afterFnArgs = () => [currentIdentity, sharedContext]

        // The spec body 'advances the pointer' the way mocha does on timeout.
        const specFn = () => {
            currentIdentity = next
            return 'done'
        }

        const args = [
            'Test',
            { specFn, specFnArgs: [] },
            { beforeFn: 'beforeFn', beforeFnArgs: () => [] },
            { afterFn: 'afterFn', afterFnArgs },
            '0-9',
            0
        ] as any[]

        // @ts-expect-error
        await testFnWrapper(...args)

        const afterCall = executeHooksWithArgs.mock.calls.find((c: any[]) => c[0] === 'afterTest')
        expect(afterCall).toBeDefined()
        const emittedArgs = afterCall![2]
        // identity (index 0) must be the ORIGINAL runnable, never the mutated 'next' one.
        expect(emittedArgs[0]).toBe(original)
        expect(emittedArgs[0].title).toBe('timed-out test')
        // the live context (index 1) is still forwarded.
        expect(emittedArgs[1]).toBe(sharedContext)
    })

    it('falls back to an empty args array when afterFnArgs is undefined', async () => {
        const args = [
            'Test',
            { specFn: () => 'ok', specFnArgs: [] },
            { beforeFn: 'beforeFn', beforeFnArgs: () => [] },
            { afterFn: 'afterFn', afterFnArgs: undefined },
            '0-9',
            0
        ] as any[]

        // @ts-expect-error
        const result = await testFnWrapper(...args)
        expect(result).toBe('ok')
        const afterCall = executeHooksWithArgs.mock.calls.find((c: any[]) => c[0] === 'afterTest')
        expect(afterCall).toBeDefined()
        // only the pushed result object should be present (no identity since afterFnArgs was absent).
        expect(afterCall![2]).toHaveLength(1)
        expect(afterCall![2][0]).toMatchObject({ result: 'ok', passed: true })
    })

    it('should apply a framework spec result and filter its expectation stack', async () => {
        const failure = {
            matcherName: 'toBe',
            stack: [
                '    at spec (/foo/bar/baz/example.e2e.js:27:9)',
                '    at Context.testFrameworkFnWrapper (/foo/bar/baz/node_modules/@wdio/utils/build/test-framework/testFnWrapper.js:50:32)'
            ].join('\n')
        }
        const specResult = { id: 'spec-1', failedExpectations: [failure] }
        const args = [
            'Test',
            {
                specFn: () => 'body',
                specFnArgs: [],
                frameworkResult: () => ({ result: specResult, errors: specResult.failedExpectations })
            },
            { beforeFn: 'beforeFn', beforeFnArgs: () => [] },
            { afterFn: 'afterFn', afterFnArgs: () => [] },
            '0-9',
            0
        ] as any[]

        // @ts-expect-error
        const result = await testFnWrapper(...args)

        expect(result).toBe(specResult)
        expect(failure.stack).not.toContain('node_modules/@wdio/utils')
        expect(failure.stack).toContain('example.e2e.js')
        const afterCall = executeHooksWithArgs.mock.calls.find((c: any[]) => c[0] === 'afterTest')
        expect(afterCall![2][0]).toMatchObject({
            result: specResult,
            error: failure,
            passed: false
        })
    })

    it('does not rethrow a framework failure whose matcherName is empty or absent', async () => {
        for (const failure of [
            {
                matcherName: '',
                message: 'Failed: first',
                passed: false,
                expected: '',
                actual: '',
                stack: 'Error: Failed: first\n    at spec (/foo/bar/spec.js:3:9)'
            },
            {
                message: 'expectationResultHandlerError: custom check failed',
                passed: false,
                stack: 'Error: custom check failed\n    at handler (/foo/bar/wdio.conf.js:12:11)'
            }
        ]) {
            executeHooksWithArgs.mockClear()
            const specResult = { id: 'spec-1', failedExpectations: [failure] }
            const args = [
                'Test',
                {
                    specFn: () => 'body',
                    specFnArgs: [],
                    frameworkResult: () => ({ result: specResult, errors: specResult.failedExpectations })
                },
                { beforeFn: 'beforeFn', beforeFnArgs: () => [] },
                { afterFn: 'afterFn', afterFnArgs: () => [] },
                '0-9',
                0
            ] as any[]

            // @ts-expect-error test args
            const result = await testFnWrapper(...args)

            expect(result).toBe(specResult)
            const afterCall = executeHooksWithArgs.mock.calls.find((c: any[]) => c[0] === 'afterTest')
            expect(afterCall![2][0]).toMatchObject({
                result: specResult,
                error: failure,
                passed: false
            })
        }
    })

    it('still throws if debug agent pause fails on a framework expectation error', async () => {
        setDebugAgentPause(async () => {
            throw new Error('Session closed from wdio session')
        })
        const failure = {
            matcherName: '',
            message: 'Failed: first',
            passed: false,
            stack: 'Error: Failed: first'
        }
        const specResult = { id: 'spec-1', failedExpectations: [failure] }
        const args = [
            'Test',
            {
                specFn: () => 'body',
                specFnArgs: [],
                frameworkResult: () => ({ result: specResult, errors: specResult.failedExpectations })
            },
            { beforeFn: 'beforeFn', beforeFnArgs: () => [{ title: 'fails via fail()', file: '/tmp/spec.ts' }] },
            { afterFn: 'afterFn', afterFnArgs: () => [{ title: 'fails via fail()', file: '/tmp/spec.ts' }] },
            '0-0',
            0
        ] as any[]

        // @ts-expect-error test args
        await expect(testFnWrapper(...args)).rejects.toThrow('Session closed from wdio session')
    })

    it('pauses a failed test before afterTest and close fails the test', async () => {
        const order: string[] = []
        executeHooksWithArgs.mockImplementation(async (name: string) => {
            order.push(name)
            return []
        })
        setDebugAgentPause(async () => {
            order.push('pause')
            throw new Error('Session closed from wdio session')
        })
        const failure = new Error('assertion failed')
        const args = [
            'Test',
            { specFn: () => { throw failure }, specFnArgs: [] },
            { beforeFn: 'beforeFn', beforeFnArgs: () => [{ title: 'reads the title', file: '/tmp/spec.ts' }] },
            { afterFn: 'afterFn', afterFnArgs: () => [{ title: 'reads the title', file: '/tmp/spec.ts' }] },
            '0-0',
            0
        ] as any[]

        // @ts-expect-error test args
        await expect(testFnWrapper(...args)).rejects.toThrow('Session closed from wdio session')
        expect(order).toEqual(['beforeTest', 'pause', 'afterTest'])
        const afterCall = executeHooksWithArgs.mock.calls.find((call) => call[0] === 'afterTest')
        const report = (afterCall?.[2] as { error?: Error, passed?: boolean }[])[1]
        expect(report.error?.message).toBe('Session closed from wdio session')
        expect(report.passed).toBe(false)
    })

    it('pauses a failed cucumber step', async () => {
        setDebugAgentPause(async () => {
            throw new Error('paused on step')
        })
        const args = [
            'Step',
            { specFn: () => { throw new Error('step failed') }, specFnArgs: [] },
            { beforeFn: 'beforeFn', beforeFnArgs: () => [{ title: 'a step', file: '/tmp/spec.ts' }] },
            { afterFn: 'afterFn', afterFnArgs: () => [{ title: 'a step', file: '/tmp/spec.ts' }] },
            '0-0',
            0
        ] as any[]

        // @ts-expect-error test args
        await expect(testFnWrapper(...args)).rejects.toThrow('paused on step')
    })

    describe('SevereServiceError in a test hook', () => {
        const severeError = (message = 'ups') => Object.assign(new Error(message), { name: 'SevereServiceError' })
        const hookResults = (results: Record<string, unknown[]>) => {
            executeHooksWithArgs.mockImplementation(async (hookName: string) => results[hookName] || [])
        }
        const afterHookResult = (hookName = 'afterTest') => {
            const call = executeHooksWithArgs.mock.calls.find(([name]: [string]) => name === hookName)
            return call[2][call[2].length - 1]
        }
        const run = (specFn: Function, type = 'Test', frameworkResult?: Function) => testFnWrapper(
            type,
            // @ts-expect-error mock spec
            { specFn, specFnArgs: [], frameworkResult },
            { beforeFn: 'beforeFn', beforeFnArgs: () => [{ title: 'foo' }] },
            { afterFn: 'afterFn', afterFnArgs: () => [{ title: 'foo' }] },
            '0-9',
            0
        )

        beforeEach(() => {
            process.send = vi.fn()
        })

        it('fails the test without running it if thrown in beforeTest', async () => {
            const error = severeError()
            hookResults({ beforeTest: [undefined, error] })
            const specFn = vi.fn()

            await expect(run(specFn)).rejects.toBe(error)
            expect(specFn).not.toBeCalled()
            // afterTest runs nevertheless and gets the failure
            expect(afterHookResult()).toMatchObject({ error, passed: false, skipped: false })
        })

        it('fails a passed test if thrown in afterTest', async () => {
            const error = severeError()
            hookResults({ afterTest: [error] })
            const specFn = vi.fn()

            await expect(run(specFn)).rejects.toBe(error)
            expect(specFn).toBeCalledTimes(1)
        })

        it('reports it as test failure only, other hook errors are still logged', async () => {
            hookResults({ afterTest: [severeError()] })
            await expect(run(vi.fn())).rejects.toThrow('ups')
            expect(process.send).not.toBeCalled()

            hookResults({ beforeTest: [severeError(), new Error('foobar')] })
            await expect(run(vi.fn())).rejects.toThrow('ups')
            expect(process.send).toBeCalledTimes(1)
            expect(vi.mocked(process.send!).mock.calls[0][0]).toMatchObject({
                name: 'printFailureMessage',
                content: { fullTitle: 'BeforeTest Hook', error: { message: 'foobar' } }
            })
        })

        it('keeps the error of a failed test if thrown in afterTest', async () => {
            const error = new Error('test failed')
            hookResults({ afterTest: [severeError()] })

            await expect(run(() => { throw error })).rejects.toBe(error)
            // not the failure of the test, so it is logged like any other hook error
            expect(vi.mocked(process.send!).mock.calls[0][0]).toMatchObject({
                content: { fullTitle: 'AfterTest Hook', error: { message: 'ups' } }
            })
        })

        it('keeps a failed Jasmine expectation if thrown in afterTest', async () => {
            const spec = { failedExpectations: [{ matcherName: 'toBe', stack: '' }] }
            hookResults({ afterTest: [severeError()] })

            // Jasmine fails the spec itself, the wrapper has nothing to throw
            await expect(run(vi.fn(), 'Test', () => ({ result: spec, errors: spec.failedExpectations }))).resolves.toBe(spec)
        })

        it('keeps a skipped test skipped if thrown in afterTest', async () => {
            const skip = new Error('sync skip; aborting execution')
            hookResults({ afterTest: [severeError()] })

            await expect(run(() => { throw skip })).rejects.toBe(skip)
        })

        it('does not fail the test for any other hook error', async () => {
            hookResults({ beforeTest: [new Error('foobar')], afterTest: [new Error('foobar')] })

            await expect(run(() => 'done')).resolves.toBe('done')
            expect(process.send).toBeCalledTimes(2)
        })

        it('only applies to tests', async () => {
            for (const type of ['Step', 'Hook']) {
                hookResults({ [`before${type}`]: [severeError()], [`after${type}`]: [severeError()] })
                await expect(run(() => 'done', type)).resolves.toBe('done')
            }
        })

        afterEach(() => {
            executeHooksWithArgs.mockReset()
        })
    })

    afterEach(() => {
        executeHooksWithArgs.mockClear()
        setDebugAgentPause(undefined)
    })
})

describe('filterStackTrace', () => {
    it('should remove internal webdriverio lines only', () => {
        const stackTraces = [
            {
                fullStack : `
                    at Context.<anonymous> (/foo/bar/baz/example.e2e.js:27:9)
                    at Context.executeAsync (/foo/bar/baz/node_modules/@wdio/utils/build/shim.js:331:27)
                    at Context.testFrameworkFnWrapper (/foo/bar/baz/node_modules/@wdio/utils/build/test-framework/testFnWrapper.js:50:32)
                    at processTicksAndRejections (internal/process/task_queues.js:95:5)
                `,
                filteredStack : `
                    at Context.<anonymous> (/foo/bar/baz/example.e2e.js:27:9)
                `
            },
            {
                fullStack : `
                    at implicitWait (/foo/bar/node_modules/webdriverio/build/utils/implicitWait.js:34:19)
                    at async Element.elementErrorHandlerCallbackFn (/foo/bar/node_modules/webdriverio/build/middlewares.js:20:29)
                    at async Element.wrapCommandFn (/foo/bar/node_modules/@wdio/utils/build/shim.js:137:29)
                    at async Element.wrapCommandFn (/foo/bar/node_modules/some/fake/lib/bar.js:137:29)
                    at async Context.<anonymous> (/foo/bar/test/specs/example.e2e.ts:8:9)
                    at processTicksAndRejections (internal/process/task_queues.js:95:5)
                `,
                filteredStack : `
                    at async Element.wrapCommandFn (/foo/bar/node_modules/some/fake/lib/bar.js:137:29)
                    at async Context.<anonymous> (/foo/bar/test/specs/example.e2e.ts:8:9)
                `
            }
        ]

        for (const { fullStack, filteredStack } of stackTraces) {
            expect(filteredStack).toBe(filterStackTrace(fullStack))
        }
    })

    it('should remove invalidateCache', () => {
        const stacktrace = `
            at async Context.<anonymous> (/foo/bar/test/specs/example.e2e.ts:8:9)
            at Context.testFrameworkFnWrapper (/foo/bar/baz/testFnWrapper.js?invalidateCache=0.2342342342334:50:32)
        `

        const filteredStack = `
            at async Context.<anonymous> (/foo/bar/test/specs/example.e2e.ts:8:9)
            at Context.testFrameworkFnWrapper (/foo/bar/baz/testFnWrapper.js:50:32)
        `

        expect(filteredStack).toBe(filterStackTrace(stacktrace))
    })
})

describe('timeout title', () => {
    // an array element keeps an arrow function without a name, like an inline hook
    const [anonymous] = [() => {}]
    const titleOf = async (type: string, identity: unknown, hookName?: string, specFn: Function = anonymous, scope: object = {}) => {
        const executeAsync = vi.fn(async () => undefined)
        await testFrameworkFnWrapper.call(
            scope, { executeHooksWithArgs: vi.fn(), executeAsync } as any, type,
            { specFn, specFnArgs: [] },
            { beforeFn: [], beforeFnArgs: () => [] },
            { afterFn: [], afterFnArgs: (ctx: unknown) => [identity, ctx] },
            '0-0', 0, hookName, 5000
        )
        return (executeAsync.mock.calls[0] as unknown[])[4]
    }
    const spec = { description: 'pays the order', fullName: 'checkout pays the order' }

    it('gives the full name of a Jasmine spec', async () => {
        expect(await titleOf('Test', spec)).toBe('checkout pays the order')
        expect(await titleOf('Test', { description: 'pays the order' })).toBe('pays the order')
        expect(await titleOf('Test', { fullName: 42, description: 'pays the order' })).toBe('pays the order')
    })

    it('names a Jasmine hook, with the full spec name only for a beforeEach / afterEach', async () => {
        function loginAsAdmin () {}
        expect(await titleOf('Hook', spec, 'beforeEach')).toBe("'before each' hook for 'checkout pays the order'")
        expect(await titleOf('Hook', spec, 'beforeEach', loginAsAdmin)).toBe("'before each' hook: loginAsAdmin for 'checkout pays the order'")
        expect(await titleOf('Hook', spec, 'afterEach')).toBe("'after each' hook for 'checkout pays the order'")
        expect(await titleOf('Hook', { description: 'pays the order' }, 'beforeEach')).toBe("'before each' hook for 'pays the order'")
        expect(await titleOf('Hook', {}, 'beforeEach')).toBe("'before each' hook")
        // the identity of a beforeAll / afterAll is the previous spec
        expect(await titleOf('Hook', spec, 'beforeAll')).toBe("'before all' hook")
        expect(await titleOf('Hook', spec, 'afterAll', loginAsAdmin)).toBe("'after all' hook: loginAsAdmin")
        expect(await titleOf('Hook', spec, 'toString')).toBeUndefined()
    })

    it('reports a hook with no function as an error, not as a TypeError of the wrapper', async () => {
        expect(await titleOf('Hook', spec, 'beforeEach', null as unknown as Function)).toBe("'before each' hook for 'checkout pays the order'")
    })

    it('gives no title with a Mocha runnable, for a Cucumber step or hook, or an identity without a name', async () => {
        expect(await titleOf('Test', spec, undefined, anonymous, { _runnable: { title: 'pays the order' } })).toBeUndefined()
        expect(await titleOf('Hook', spec, 'beforeEach', anonymous, { _runnable: { title: 'hook' } })).toBeUndefined()
        expect(await titleOf('Step', { text: 'I pay the order' })).toBeUndefined()
        expect(await titleOf('Hook', { text: 'I pay the order' })).toBeUndefined()
        expect(await titleOf('Test', {})).toBeUndefined()
        expect(await titleOf('Test', undefined)).toBeUndefined()
    })
})
