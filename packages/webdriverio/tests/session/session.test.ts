import { beforeEach, describe, expect, it, vi } from 'vitest'

import { SessionManager } from '../../src/session/session.js'
import { ContextManager } from '../../src/session/context.js'

describe('SessionManager', () => {
    const browser ={
        sessionId: '123',
        on: vi.fn(),
    } as unknown as WebdriverIO.Browser

    beforeEach(()=>{
        vi.mocked(browser.on).mockClear()
    })

    it('should listener registered', ()=>{
        new SessionManager(browser, 'dummy')
        expect(browser.on).toHaveBeenCalledTimes(1)
    })

    it('should listener registered only once when initialized multiple times', ()=>{
        browser.sessionId = '456'
        new SessionManager(browser, 'dummy')
        new SessionManager(browser, 'dummy')
        expect(browser.on).toHaveBeenCalledTimes(1)
    })

    it('should allow to remove event listeners', () => {
        const browser = {
            on: vi.fn(),
            off: vi.fn(),
            sessionId: '1234'
        } as any as WebdriverIO.Browser
        const sm = new SessionManager(browser, 'scope')
        const listener = vi.mocked(browser.on).mock.calls[0][1]
        sm.removeListeners()
        expect(browser.off).toBeCalledWith('command', listener)
    })

    it('registers a listener again for a manager created after the previous one was removed', () => {
        const browser = {
            on: vi.fn(),
            off: vi.fn(),
            sessionId: 'reused-session'
        } as any as WebdriverIO.Browser

        const first = new SessionManager(browser, 'scope')
        expect(browser.on).toHaveBeenCalledTimes(1)
        first.removeListeners()

        /**
         * a manager for the same session and scope may be created again, e.g.
         * after the previous one removed itself on `deleteSession`; without a
         * listener it can never clean itself up in turn
         */
        new SessionManager(browser, 'scope')
        expect(browser.on).toHaveBeenCalledTimes(2)
    })

    it('does not release the registration of another manager that owns the same key', () => {
        const browser = {
            on: vi.fn(),
            off: vi.fn(),
            sessionId: 'shared-session'
        } as any as WebdriverIO.Browser

        const owner = new SessionManager(browser, 'scope')
        const passenger = new SessionManager(browser, 'scope')
        expect(browser.on).toHaveBeenCalledTimes(1)

        /**
         * the passenger never registered a listener, so its `off()` cannot
         * detach the owner's one - releasing the key here would let the next
         * manager add a second listener alongside it
         */
        passenger.removeListeners()
        new SessionManager(browser, 'scope')
        expect(browser.on).toHaveBeenCalledTimes(1)

        owner.removeListeners()
        new SessionManager(browser, 'scope')
        expect(browser.on).toHaveBeenCalledTimes(2)
    })

    it('keeps managers apart when a minifier gives their classes the same name', () => {
        const browser = {
            on: vi.fn(),
            off: vi.fn(),
            sessionId: 'minified-session'
        } as any as WebdriverIO.Browser
        const createManager = (scope: string) => class extends SessionManager {
            static readonly name = 'a'
            constructor (browser: WebdriverIO.Browser) {
                super(browser, scope)
            }
        }
        const First = createManager('first')
        const Second = createManager('second')

        const first = SessionManager.getSessionManager(browser, First)
        const second = SessionManager.getSessionManager(browser, Second)
        expect(first).toBeInstanceOf(First)
        expect(second).toBeInstanceOf(Second)
        expect(SessionManager.getSessionManager(browser, First)).toBe(first)

        /**
         * each manager still removes itself when the session ends
         */
        for (const [, listener] of vi.mocked(browser.on).mock.calls) {
            (listener as Function)({ command: 'deleteSession' })
        }
        expect(browser.off).toHaveBeenCalledTimes(2)
        expect(SessionManager.getSessionManager(browser, First)).not.toBe(first)
        expect(SessionManager.getSessionManager(browser, Second)).not.toBe(second)
    })

    it('should remove ContextManager listeners using the same references as they were registered', () => {
        const browser = {
            sessionId: '1234',
            capabilities: {},
            isBidi: false,
            isMobile: true,
            isAndroid: false,
            on: vi.fn(),
            off: vi.fn(),
            sessionSubscribe: vi.fn(),
            browsingContextGetTree: vi.fn(),
            switchToWindow: vi.fn(),
        } as any as WebdriverIO.Browser

        const cm = new ContextManager(browser)

        const onCalls = vi.mocked(browser.on).mock.calls
        const commandListeners = onCalls.filter(([event]) => event === 'command').map(([, listener]) => listener)
        const resultListeners = onCalls.filter(([event]) => event === 'result').map(([, listener]) => listener)
        const baseCommandListener = commandListeners[0]
        const contextCommandListener = commandListeners[1]

        expect(baseCommandListener).toBeTypeOf('function')
        expect(contextCommandListener).toBeTypeOf('function')
        expect(resultListeners).toHaveLength(2)
        expect(resultListeners[0]).toBeTypeOf('function')
        expect(resultListeners[1]).toBeTypeOf('function')

        cm.removeListeners()

        expect(browser.off).toHaveBeenCalledWith('command', baseCommandListener)
        expect(browser.off).toHaveBeenCalledWith('command', contextCommandListener)
        expect(browser.off).toHaveBeenCalledWith('result', resultListeners[0])
        expect(browser.off).toHaveBeenCalledWith('result', resultListeners[1])
    })
})
