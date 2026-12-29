import { vi, describe, it, afterEach, expect } from 'vitest'
import { logHookError, getSevereServiceError } from '../../src/test-framework/errorHandler.js'

process.send = vi.fn()

describe('logHookError', () => {
    it('should send message if there is Error in results', () => {
        logHookError('BeforeStep', [undefined, true, new Error('foobar')], '0-1')
        expect(process.send).toBeCalledTimes(1)
        expect(process.send).toBeCalledWith({
            name: 'printFailureMessage',
            origin: 'reporter',
            content: {
                cid: '0-1',
                fullTitle: 'BeforeStep Hook',
                state: 'fail',
                type: 'hook',
                error: expect.objectContaining({ message: 'foobar' }),
            },
        })
    })

    afterEach(() => {
        vi.mocked(process.send!).mockClear()
    })
})

describe('getSevereServiceError', () => {
    const severeError = () => Object.assign(new Error('ups'), { name: 'SevereServiceError' })

    it('should return the first SevereServiceError', () => {
        const first = severeError()
        expect(getSevereServiceError([undefined, new Error('foobar'), first, severeError()])).toBe(first)
    })

    it('should return nothing if no hook threw one', () => {
        expect(getSevereServiceError([undefined, true, new Error('foobar')])).toBeUndefined()
        expect(getSevereServiceError([{ name: 'SevereServiceError' }, 'SevereServiceError'])).toBeUndefined()
        expect(getSevereServiceError()).toBeUndefined()
    })
})
