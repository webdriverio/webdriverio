import { afterEach, describe, expect, it, vi } from 'vitest'
import { SoftAssertService } from 'expect-webdriverio'
import { executeAsync, setAttemptListener } from '@wdio/utils'
import type { Frameworks } from '@wdio/types'

import { RunnerSoftAssertionService } from '../src/softAssertions.js'

const test = { title: 'foo', parent: 'bar', file: 'foo.js' } as Frameworks.Test
const step = { text: 'I do' } as Frameworks.PickleStep
const scenario = { uri: 'foo.feature', name: 'bar' } as Frameworks.Scenario
const store = SoftAssertService.getInstance()
const fail = () => store.addFailure(new Error('soft'), 'toBe')
const newResult = () => ({ passed: true, error: undefined }) as unknown as Frameworks.TestResult

describe('RunnerSoftAssertionService', () => {
    afterEach(() => {
        setAttemptListener(undefined)
        store.failureMap.clear()
        store.clearCurrentTest()
    })

    it('sets the soft failures on the result of a test', () => {
        const service = new RunnerSoftAssertionService({ autoAssertOnTestEnd: true })
        const result = newResult()
        service.beforeTest(test)
        fail()
        service.afterTest(test, undefined, result)
        expect(result.passed).toBe(false)
        expect(result.error.message).toContain('1 soft assertion failure')
    })

    it('drops the soft failures of a failed attempt when the framework runs the test again', () => {
        const service = new RunnerSoftAssertionService({ autoAssertOnTestEnd: true })
        service.beforeTest(test)
        fail()
        service.afterTest(test, undefined, { ...newResult(), passed: false, error: new Error('hard') })

        const result = newResult()
        service.beforeTest(test)
        service.afterTest(test, undefined, result)
        expect(result).toEqual({ passed: true, error: undefined })
    })

    it('drops the soft failures of a failed step when the scenario runs again', () => {
        const service = new RunnerSoftAssertionService({ autoAssertOnTestEnd: true })
        service.beforeStep(step, scenario)
        fail()
        service.afterStep(step, scenario, { passed: false, error: new Error('hard') })

        const result = { passed: true }
        service.beforeStep(step, scenario)
        service.afterStep(step, scenario, result)
        expect(result).toEqual({ passed: true })
    })

    it('drops the soft failures of a failed attempt when WebdriverIO runs the test again', async () => {
        const service = new RunnerSoftAssertionService({ autoAssertOnTestEnd: true })
        const result = newResult()
        const specFn = vi.fn()
            .mockImplementationOnce(async () => {
                fail()
                throw new Error('hard')
            })
        service.beforeTest(test)
        await executeAsync.call({} as WebdriverIO.Browser, specFn, { limit: 1, attempts: 0 })
        service.afterTest(test, undefined, result)
        expect(specFn).toBeCalledTimes(2)
        expect(result).toEqual({ passed: true, error: undefined })
    })

    describe('a test with a WebdriverIO retry that only fails softly', () => {
        const run = async (specFn: Function, autoAssertOnTestEnd = true) => {
            const service = new RunnerSoftAssertionService({ autoAssertOnTestEnd })
            const result = newResult()
            service.beforeTest(test)
            await executeAsync.call({} as WebdriverIO.Browser, specFn, { limit: 1, attempts: 0 })
            service.afterTest(test, undefined, result)
            return result
        }

        it('runs again', async () => {
            const specFn = vi.fn().mockImplementationOnce(async () => fail())
            expect((await run(specFn)).passed).toBe(true)
            expect(specFn).toBeCalledTimes(2)
        })

        it('fails with the soft failures of the last attempt', async () => {
            const specFn = vi.fn(async () => fail())
            expect((await run(specFn)).error.message).toContain('1 soft assertion failure')
            expect(specFn).toBeCalledTimes(2)
        })

        it.each(['pending', 'skipped'])('does not run again when a Cucumber step returns %s', async (value) => {
            const specFn = vi.fn(async () => {
                fail()
                return value
            })
            const service = new RunnerSoftAssertionService({ autoAssertOnTestEnd: true })
            service.beforeStep(step, scenario)
            await executeAsync.call({} as WebdriverIO.Browser, specFn, { limit: 1, attempts: 0 })
            expect(specFn).toBeCalledTimes(1)

            // it has no meaning in a Mocha or Jasmine test
            await run(specFn)
            expect(specFn).toBeCalledTimes(3)
        })

        it('does not run again without autoAssertOnTestEnd', async () => {
            const specFn = vi.fn(async () => fail())
            expect((await run(specFn, false)).passed).toBe(true)
            expect(specFn).toBeCalledTimes(1)
        })
    })

    it('does not fail a hook that can be retried', async () => {
        new RunnerSoftAssertionService({ autoAssertOnTestEnd: true })
        const hook = vi.fn(async () => fail())
        await executeAsync.call({} as WebdriverIO.Browser, hook, { limit: 1, attempts: 0 })
        expect(hook).toBeCalledTimes(1)
    })
})
