import path from 'node:path'
import { expect, describe, it, beforeEach, vi } from 'vitest'

import { BIDI_MASK, ELEMENT_KEY } from 'webdriver'

import { remote } from '../../../src/index.js'
import { getBrowsingContext } from '../../../src/browsingContext.js'
import { getContextManager } from '../../../src/session/context.js'
import { getElement } from '../../../src/utils/getElementObject.js'
import { findElement, findElements, isStaleElementToFindAgain } from '../../../src/utils/index.js'
import { StrictSelectorError } from '../../../src/utils/strictSelectorError.js'

vi.mock('fetch')
vi.mock('@wdio/logger', () => import(path.join(process.cwd(), '__mocks__', '@wdio/logger')))

vi.mock('../../../src/session/context.js', () => ({
    getContextManager: vi.fn().mockImplementation(() => ({
        initialize: vi.fn(),
        getCurrentContext: vi.fn().mockResolvedValue('top-context'),
        setCurrentContext: vi.fn(),
        findParentContext: vi.fn().mockReturnValue(undefined),
        findContext: vi.fn()
    })),
    getParallelContextStore: () => ({ getStore: () => undefined })
}))

/**
 * An `execute` script (string or function) that contains `text`
 */
const scriptContaining = (text: string) => expect.toSatisfy((script: unknown) => String(script).includes(text))

vi.mock('../../../src/session/networkManager.js', () => ({
    getNetworkManager: vi.fn().mockReturnValue({
        initialize: vi.fn(),
        retainNavigations: vi.fn().mockReturnValue(vi.fn()),
        getPendingRequests: vi.fn().mockReturnValue([]),
        getRequestResponseData: vi.fn().mockResolvedValue({ url: 'https://example.com' })
    })
}))

describe('browsing context', () => {
    let browser: WebdriverIO.Browser

    beforeEach(async () => {
        browser = await remote({
            baseUrl: 'http://foobar.com',
            capabilities: {
                browserName: 'bidi'
            }
        })
    })

    it('returns the initial context from url() and navigates that same context again', async () => {
        vi.spyOn(browser, 'browsingContextNavigate').mockResolvedValue({ navigation: 'nav-1', url: 'https://example.com/' })
        const first = await browser.url('https://example.com')
        const second = await browser.url('https://example.com/next')
        expect(first?.contextId).toBe('top-context')
        expect(second?.contextId).toBe('top-context')
        expect(first?.request).toEqual({ url: 'https://example.com' })
        expect(browser.browsingContextNavigate).toHaveBeenCalledWith(expect.objectContaining({
            context: 'top-context'
        }))
        expect(getContextManager(browser).setCurrentContext).not.toHaveBeenCalled()
    })

    it('opens a window without switching to it', async () => {
        vi.spyOn(browser, 'browsingContextCreate').mockResolvedValue({ context: 'new-tab', type: 'tab' } as never)
        vi.spyOn(browser, 'browsingContextNavigate').mockResolvedValue({ navigation: null, url: 'https://webdriver.io/' })
        const switchToWindow = vi.spyOn(browser, 'switchToWindow')
        const created = await browser.newWindow('https://webdriver.io', {
            type: 'tab',
            referenceContext: 'top-context'
        })
        expect(created).toMatchObject({ contextId: 'new-tab', isFrame: false, url: 'https://webdriver.io' })
        expect(switchToWindow).not.toHaveBeenCalled()
        expect(getContextManager(browser).setCurrentContext).not.toHaveBeenCalled()
        expect(browser.browsingContextCreate).toHaveBeenCalledWith({
            type: 'tab',
            referenceContext: 'top-context'
        })
    })

    it('rejects a frame as referenceContext', async () => {
        const frame = getBrowsingContext(browser, 'frame-1', { isFrame: true, url: 'https://child.example' })
        await expect(browser.newWindow('https://webdriver.io', { referenceContext: frame }))
            .rejects.toThrow('top-level browsing context')
    })

    it('lists top-level contexts and finds a nested frame with its parent', async () => {
        vi.spyOn(browser, 'browsingContextGetTree').mockImplementation(async (params) => {
            if (params && 'root' in params && params.root === 'child') {
                return {
                    contexts: [{
                        context: 'child',
                        url: 'https://child.example',
                        children: [{ context: 'nested', url: 'https://nested.example', children: [] }]
                    }]
                } as never
            }
            return {
                contexts: [{
                    context: 'top-context',
                    url: 'https://example.com',
                    children: [{
                        context: 'child',
                        url: 'https://child.example',
                        children: [{ context: 'nested', url: 'https://nested.example', children: [] }]
                    }]
                }]
            } as never
        })
        const pages = await browser.browsingContexts()
        expect(pages.map((page) => page.contextId)).toEqual(['top-context'])
        expect(pages[0]?.parent).toBeUndefined()

        const child = await pages[0]!.frame('https://child.example')
        expect(child.contextId).toBe('child')
        expect(child.isFrame).toBe(true)
        expect(child.parent?.contextId).toBe('top-context')

        const nested = await child.frame('https://nested.example')
        expect(nested.contextId).toBe('nested')
        expect(nested.parent?.contextId).toBe('child')
    })

    it('runs execute and a frame query in the held context', async () => {
        const page = getBrowsingContext(browser, 'top-context', { isFrame: false, url: 'https://example.com' })
        const scriptCallFunction = vi.spyOn(browser, 'scriptCallFunction').mockResolvedValue({
            type: 'success',
            result: { type: 'string', value: 'Example' }
        } as never)
        await expect(page.getTitle()).resolves.toBe('Example')
        expect(scriptCallFunction).toHaveBeenCalledWith(expect.objectContaining({
            target: { context: 'top-context' }
        }))
    })

    it('rejects top-level commands on a frame and custom commands on any context', async () => {
        const frame = getBrowsingContext(browser, 'frame-1', { isFrame: true, url: 'https://child.example' })
        const page = getBrowsingContext(browser, 'top-context', { isFrame: false, url: 'https://example.com' })
        await expect(frame.setViewport({ width: 100, height: 100 })).rejects.toThrow('top-level')
        await expect(frame.closeWindow()).rejects.toThrow('top-level')
        await expect(frame.back()).rejects.toThrow('top-level')
        await expect(page.addCommand('nope', () => {})).rejects.toThrow('only available on the browser')
        await expect(browser.switchWindow('https://example.com')).rejects.toThrow('switchWindow')
        await expect(browser.switchFrame(null)).rejects.toThrow('switchFrame')
    })

    it('keeps the cookies that the page of a frame sees with wdio:experimentalBiDiCommands', async () => {
        (browser as unknown as Record<string, unknown>).__bidiCommandsEnabled = true
        const frame = getBrowsingContext(browser, 'frame-1', { isFrame: true, url: 'https://child.example/' })
        vi.spyOn(browser, 'browsingContextGetTree').mockResolvedValue({
            contexts: [{ context: 'frame-1', url: 'https://child.example/', userContext: 'default', children: [] }]
        } as never)
        const cookie = (name: string, domain: string) => ({ name, domain, path: '/', value: { type: 'string', value: name } })
        vi.spyOn(browser, 'storageGetCookies').mockResolvedValue({
            cookies: [cookie('child', 'child.example'), cookie('top', 'example.com')]
        } as never)
        vi.spyOn(browser, 'storageDeleteCookies').mockResolvedValue({} as never)
        await expect(frame.getCookies()).resolves.toMatchObject([{ name: 'child', value: 'child' }])
        await frame.deleteCookies()
        expect(browser.storageDeleteCookies).toHaveBeenCalledTimes(1)
        expect(browser.storageDeleteCookies).toHaveBeenCalledWith({
            filter: { name: 'child', domain: 'child.example', path: '/' },
            partition: { type: 'storageKey', userContext: 'default' }
        })
    })

    it('sends a sameSite cookie filter of a held context in lowercase to BiDi', async () => {
        const page = getBrowsingContext(browser, 'top-context', { isFrame: false, url: 'https://example.com/' })
        vi.spyOn(browser, 'storageGetCookies').mockResolvedValue({ cookies: [] } as never)
        vi.spyOn(browser, 'storageDeleteCookies').mockResolvedValue({} as never)
        await page.getCookies({ sameSite: 'Strict' as never })
        expect(browser.storageGetCookies).toHaveBeenCalledWith({ partition: { type: 'context', context: 'top-context' }, filter: { sameSite: 'strict' } })
        await page.deleteCookies({ name: 'a', sameSite: 'Lax' as never })
        expect(browser.storageDeleteCookies).toHaveBeenCalledWith({ partition: { type: 'context', context: 'top-context' }, filter: { name: 'a', sameSite: 'lax' } })
    })

    it('scopes navigation, cookies, history, and prompts to the held context', async () => {
        const page = getBrowsingContext(browser, 'top-context', { isFrame: false, url: 'https://example.com/' })
        vi.spyOn(browser, 'storageGetCookies').mockResolvedValue({
            cookies: [{
                name: 'a',
                value: { type: 'string', value: '1' },
                domain: 'example.com',
                path: '/',
                secure: false,
                httpOnly: false,
                sameSite: 'none',
                size: 1
            }]
        } as never)
        vi.spyOn(browser, 'storageSetCookie').mockResolvedValue({} as never)
        vi.spyOn(browser, 'storageDeleteCookies').mockResolvedValue({} as never)
        await expect(page.getCookies()).resolves.toMatchObject([{ name: 'a', value: '1' }])
        expect(browser.storageGetCookies).toHaveBeenCalledWith({
            partition: { type: 'context', context: 'top-context' }
        })
        await page.setCookies([{ name: 'b', value: '2' }])
        expect(browser.storageSetCookie).toHaveBeenCalledWith(expect.objectContaining({
            partition: { type: 'context', context: 'top-context' }
        }))
        await page.deleteCookies('b')
        expect(browser.storageDeleteCookies).toHaveBeenCalledWith(expect.objectContaining({
            partition: { type: 'context', context: 'top-context' }
        }))

        vi.spyOn(browser, 'browsingContextNavigate').mockResolvedValue({ navigation: 'nav-2', url: 'https://example.com/next' })
        const navigated = await page.navigate('/next')
        expect(navigated.contextId).toBe('top-context')
        expect(page.url).toBe('http://foobar.com/next')
        expect(browser.browsingContextNavigate).toHaveBeenCalledWith(expect.objectContaining({
            context: 'top-context',
            url: 'http://foobar.com/next'
        }))

        vi.spyOn(browser, 'browsingContextActivate').mockResolvedValue({} as never)
        vi.spyOn(browser, 'browsingContextTraverseHistory').mockResolvedValue({} as never)
        vi.spyOn(browser, 'browsingContextReload').mockResolvedValue({} as never)
        /**
         * `none` skips the readiness wait, which is covered in traverseHistory tests
         */
        browser.capabilities.pageLoadStrategy = 'none'
        await page.activate()
        await page.forward()
        await page.refresh()
        expect(browser.browsingContextActivate).toHaveBeenCalledWith({ context: 'top-context' })
        expect(browser.browsingContextTraverseHistory).toHaveBeenCalledWith({ context: 'top-context', delta: 1 })
        expect(browser.browsingContextReload).toHaveBeenCalledWith({ context: 'top-context', wait: 'complete' })

        vi.spyOn(browser, 'browsingContextHandleUserPrompt').mockResolvedValue({} as never)
        await page.acceptAlert('ok')
        expect(browser.browsingContextHandleUserPrompt).toHaveBeenCalledWith({
            context: 'top-context',
            accept: true,
            userText: 'ok'
        })
    })

    it('registers onBeforeLoad in a held tab that is not the focused window', async () => {
        const tab = getBrowsingContext(browser, 'new-tab', { isFrame: false, url: 'https://example.com' })
        vi.spyOn(browser, 'browsingContextNavigate').mockResolvedValue({ navigation: null, url: 'https://example.com/next' })
        vi.spyOn(browser, 'sessionSubscribe').mockResolvedValue(undefined as never)
        vi.spyOn(browser, 'scriptRemovePreloadScript').mockResolvedValue({} as never)
        const preload = vi.spyOn(browser, 'scriptAddPreloadScript').mockResolvedValue({ script: 'preload-1' } as never)

        await tab.navigate('https://example.com/next', { onBeforeLoad: () => {} })

        expect(preload).toHaveBeenCalledWith(expect.objectContaining({ contexts: ['new-tab'] }))
    })

    it('sends input actions to the held context', async () => {
        const page = getBrowsingContext(browser, 'top-context', { isFrame: false, url: 'https://example.com' })
        const perform = vi.spyOn(browser, 'inputPerformActions').mockResolvedValue({})
        const release = vi.spyOn(browser, 'inputReleaseActions').mockResolvedValue({})
        await page.keys('a')
        expect(perform).toHaveBeenCalledWith(expect.objectContaining({ context: 'top-context' }))
        expect(release).not.toHaveBeenCalled()
    })

    it('resolves an XPath frame selector without waiting for the frame tree', async () => {
        const page = getBrowsingContext(browser, 'top-context', { isFrame: false, url: 'https://example.com' })
        page.options.waitforTimeout = 60_000
        page.options.waitforInterval = 10
        vi.spyOn(browser, 'browsingContextGetTree').mockResolvedValue({
            contexts: [{ context: 'top-context', url: 'https://example.com', children: [] }]
        } as never)
        const frameElement = getElement.call(page, '//iframe', { [ELEMENT_KEY]: 'iframe-1' })
        vi.spyOn(frameElement, 'isExisting').mockResolvedValue(true)
        vi.spyOn(frameElement, 'waitForExist').mockResolvedValue(true)
        vi.spyOn(page, '$').mockReturnValue(frameElement as never)
        vi.spyOn(page, 'execute').mockResolvedValue({ context: 'frame-1' })

        const child = await page.frame('//iframe')
        expect(child.contextId).toBe('frame-1')
        expect(child.parent?.contextId).toBe('top-context')
    })

    it('sets a value in a held context through Element Clear and Element Send Keys, like classic', async () => {
        const frame = getBrowsingContext(browser, 'frame-1', { isFrame: true, url: 'https://child.example' })
        const elem = getElement.call(frame, '#input', { [ELEMENT_KEY]: 'elem-1' })
        vi.spyOn(frame, 'execute').mockResolvedValue(null)
        const clear = vi.spyOn(elem, 'elementClear')
        const sendKeys = vi.spyOn(elem, 'elementSendKeys')
        const perform = vi.spyOn(browser, 'inputPerformActions').mockResolvedValue({})
        const release = vi.spyOn(browser, 'inputReleaseActions').mockResolvedValue({})
        const classic = vi.spyOn(browser, 'elementSendKeys')

        await elem.setValue('ab')
        expect(clear).toHaveBeenCalledWith('elem-1')
        expect(sendKeys).toHaveBeenCalledWith('elem-1', 'ab')
        expect(classic).not.toHaveBeenCalled()
        expect(perform).toHaveBeenCalledWith({
            context: 'frame-1',
            actions: [{
                id: 'keyboard',
                type: 'key',
                actions: [
                    { type: 'keyDown', value: 'a' },
                    { type: 'keyUp', value: 'a' },
                    { type: 'keyDown', value: 'b' },
                    { type: 'keyUp', value: 'b' }
                ]
            }]
        })
        expect(release).toHaveBeenCalledWith({ context: 'frame-1' })

        perform.mockClear()
        await elem.setValue('')
        expect(perform).not.toHaveBeenCalled()
    })

    it('marks setValue key actions in a held context for masking', async () => {
        const frame = getBrowsingContext(browser, 'frame-1', { isFrame: true, url: 'https://child.example' })
        const elem = getElement.call(frame, '#password', { [ELEMENT_KEY]: 'elem-1' })
        vi.spyOn(frame, 'execute').mockResolvedValue(undefined)
        const perform = vi.spyOn(browser, 'inputPerformActions').mockResolvedValue({})
        vi.spyOn(browser, 'inputReleaseActions').mockResolvedValue({})

        const masked = (call: number) => (perform.mock.calls[call][0] as unknown as Record<symbol, unknown>)[BIDI_MASK]
        expect(typeof BIDI_MASK).toBe('symbol')

        await elem.setValue('secret', { mask: true })
        expect(masked(0)).toBe(true)

        await elem.setValue('visible')
        expect(masked(1)).toBeUndefined()
    })

    it('returns a chainable element from $', () => {
        const page = getBrowsingContext(browser, 'top-context', { isFrame: false, url: 'https://example.com' })
        const element = page.$('#parent') as { moveTo?: unknown, then?: unknown }
        expect(typeof element.then).toBe('function')
        expect(typeof element.moveTo).toBe('function')
    })

    it('finds an element by role and name inside a held frame', async () => {
        const frame = getBrowsingContext(browser, 'frame-1', { isFrame: true, url: 'https://pay.example' })
        const scriptCallFunction = vi.spyOn(browser, 'scriptCallFunction')
            .mockResolvedValue({ type: 'success', result: { type: 'node', sharedId: 'pay-button', value: { nodeType: 1 } } } as never)

        const button = await frame.$('role/button[name="Pay now"]')

        expect(button.elementId).toBe('pay-button')
        const [params] = scriptCallFunction.mock.calls[0]
        expect(params.target).toEqual({ context: 'frame-1' })
        expect(params.functionDeclaration).toContain('inAccessibilityTree')
        expect(params.arguments).toEqual([
            { type: 'string', value: 'button' },
            { type: 'string', value: 'Pay now' },
            { type: 'number', value: 0 },
            { type: 'null' }
        ])
    })

    it('puts the accessibility script into a held frame when it is missing', async () => {
        const frame = getBrowsingContext(browser, 'frame-1', { isFrame: true, url: 'https://pay.example' })
        const scriptCallFunction = vi.spyOn(browser, 'scriptCallFunction')
            .mockResolvedValueOnce({ type: 'success', result: { type: 'string', value: '__wdio_a11y_missing__' } } as never)
            .mockResolvedValueOnce({ type: 'success', result: { type: 'node', sharedId: 'pay-button', value: { nodeType: 1 } } } as never)
        const scriptEvaluate = vi.spyOn(browser, 'scriptEvaluate').mockResolvedValue({ type: 'success', result: { type: 'undefined' } } as never)

        const button = await frame.$('role/button[name="Pay now"]')

        expect(button.elementId).toBe('pay-button')
        expect(scriptEvaluate).toHaveBeenCalledWith(expect.objectContaining({ target: { context: 'frame-1' }, awaitPromise: false }))
        expect(scriptCallFunction).toHaveBeenCalledTimes(2)
    })

    describe('custom commands', () => {
        type ContextWith<T extends string> = WebdriverIO.BrowsingContext & Record<T, (...args: unknown[]) => Promise<unknown>>

        it('adds a command to contexts from url(), newWindow(), browsingContexts() and frame()', async () => {
            browser.addCommand('whereAmI', async function (this: WebdriverIO.BrowsingContext) {
                return this.contextId
            }, { attachToBrowsingContext: true })

            vi.spyOn(browser, 'browsingContextNavigate').mockResolvedValue({ navigation: 'nav-1', url: 'https://example.com/' })
            vi.spyOn(browser, 'browsingContextCreate').mockResolvedValue({ context: 'new-tab', type: 'tab' } as never)
            vi.spyOn(browser, 'browsingContextGetTree').mockResolvedValue({
                contexts: [{
                    context: 'top-context',
                    url: 'https://example.com',
                    children: [{ context: 'child', url: 'https://child.example', children: [] }]
                }]
            } as never)

            const page = await browser.url('https://example.com') as ContextWith<'whereAmI'>
            const tab = await browser.newWindow('https://webdriver.io', { type: 'tab' }) as ContextWith<'whereAmI'>
            const [listed] = await browser.browsingContexts() as ContextWith<'whereAmI'>[]
            const frame = await listed.frame('https://child.example') as ContextWith<'whereAmI'>

            expect(await page.whereAmI()).toBe('top-context')
            expect(await tab.whereAmI()).toBe('new-tab')
            expect(await listed.whereAmI()).toBe('top-context')
            expect(await frame.whereAmI()).toBe('child')
        })

        it('adds a command to a context that was created before the command was registered', async () => {
            const page = getBrowsingContext(browser, 'top-context', { isFrame: false, url: 'https://example.com' }) as ContextWith<'late'>
            expect(page.late).toBeUndefined()

            browser.addCommand('late', async function (this: WebdriverIO.BrowsingContext, value: string) {
                return `${this.contextId}:${value}`
            }, { attachToBrowsingContext: true })

            expect(await page.late('arg')).toBe('top-context:arg')
        })

        it('does not add a command to a context that was garbage-collected', () => {
            const collected = new Set<object>()
            class FakeWeakRef<T extends object> {
                #target: T
                constructor (target: T) {
                    this.#target = target
                }
                deref () {
                    return collected.has(this.#target) ? undefined : this.#target
                }
            }
            const OriginalWeakRef = globalThis.WeakRef
            globalThis.WeakRef = FakeWeakRef as unknown as WeakRefConstructor
            try {
                const kept = getBrowsingContext(browser, 'kept', { isFrame: false, url: 'https://kept.example' }) as ContextWith<'afterCollect'>
                const gone = getBrowsingContext(browser, 'gone', { isFrame: false, url: 'https://gone.example' }) as ContextWith<'afterCollect'>
                collected.add(gone)

                browser.addCommand('afterCollect', async () => 'ok', { attachToBrowsingContext: true })

                expect(typeof kept.afterCollect).toBe('function')
                expect(gone.afterCollect).toBeUndefined()
            } finally {
                globalThis.WeakRef = OriginalWeakRef
            }
        })

        it('drops the reference of a context once it was garbage-collected, without waiting for another command', () => {
            const finalizers: { cleanup: (held: unknown) => void, held: unknown[] }[] = []
            class FakeFinalizationRegistry<T> {
                #entry: { cleanup: (held: unknown) => void, held: unknown[] }
                constructor (cleanup: (held: T) => void) {
                    this.#entry = { cleanup: cleanup as (held: unknown) => void, held: [] }
                    finalizers.push(this.#entry)
                }
                register (_target: object, held: T) {
                    this.#entry.held.push(held)
                }
            }
            const OriginalRegistry = globalThis.FinalizationRegistry
            globalThis.FinalizationRegistry = FakeFinalizationRegistry as unknown as FinalizationRegistryConstructor
            try {
                const page = getBrowsingContext(browser, 'finalized', { isFrame: false, url: 'https://example.com' }) as ContextWith<'afterFinalize'>
                const [entry] = finalizers
                expect(entry.held).toHaveLength(1)

                /**
                 * the garbage collector reports the context: its reference
                 * leaves the registry right away
                 */
                entry.cleanup(entry.held[0])
                browser.addCommand('afterFinalize', async () => 'ok', { attachToBrowsingContext: true })
                expect(page.afterFinalize).toBeUndefined()
            } finally {
                globalThis.FinalizationRegistry = OriginalRegistry
            }
        })

        it('binds this to the context and gives access to the browser and the parent frame', async () => {
            browser.addCommand('describeContext', async function (this: WebdriverIO.BrowsingContext) {
                return {
                    contextId: this.contextId,
                    isFrame: this.isFrame,
                    parent: this.parent?.contextId,
                    sameBrowser: this.browser === browser
                }
            }, { attachToBrowsingContext: true })

            const page = getBrowsingContext(browser, 'top-context', { isFrame: false, url: 'https://example.com' })
            const frame = getBrowsingContext(browser, 'frame-1', { isFrame: true, url: 'https://child.example', parent: page }) as ContextWith<'describeContext'>
            expect(await frame.describeContext()).toEqual({
                contextId: 'frame-1',
                isFrame: true,
                parent: 'top-context',
                sameBrowser: true
            })
        })

        it('keeps context commands off the browser and off elements', async () => {
            browser.addCommand('contextOnly', async () => 'context', { attachToBrowsingContext: true })
            const page = getBrowsingContext(browser, 'top-context', { isFrame: false, url: 'https://example.com' }) as ContextWith<'contextOnly'>
            const element = getElement.call(browser, '#foo', { [ELEMENT_KEY]: 'el-1' })

            expect(await page.contextOnly()).toBe('context')
            expect((browser as unknown as Record<string, unknown>).contextOnly).toBeUndefined()
            expect((element as unknown as Record<string, unknown>).contextOnly).toBeUndefined()
        })

        it('rejects attaching to elements and contexts at once, and names that a context already has', () => {
            expect(() => browser.addCommand('both', async () => {}, { attachToElement: true, attachToBrowsingContext: true } as never))
                .toThrow('cannot attach a command to elements and browsing contexts at once')
            expect(() => browser.addCommand('getTitle', async () => {}, { attachToBrowsingContext: true }))
                .toThrow('"getTitle" is already a property of every browsing context')
            expect(() => browser.addCommand('contextId', async () => {}, { attachToBrowsingContext: true }))
                .toThrow('"contextId" is already a property of every browsing context')
            expect(() => browser.addCommand('notAFunction', 'nope' as never, { attachToBrowsingContext: true }))
                .toThrow('must be a function')
        })

        it('rejects names that would make contexts thenable or clash with WebdriverIO internals', () => {
            for (const name of ['then', 'catch', 'finally']) {
                expect(() => browser.addCommand(name, async () => {}, { attachToBrowsingContext: true }))
                    .toThrow(`addCommand: a browsing context command cannot be named "${name}"`)
                expect(() => browser.overwriteCommand(name, async () => {}, { attachToBrowsingContext: true }))
                    .toThrow(`overwriteCommand: a browsing context command cannot be named "${name}"`)
            }
            for (const name of ['__propertiesObject__', '__elementOverrides__', 'constructor', '__proto__']) {
                expect(() => browser.addCommand(name, async () => {}, { attachToBrowsingContext: true }))
                    .toThrow(`a browsing context command cannot be named "${name}"`)
            }
            const page = getBrowsingContext(browser, 'top-context', { isFrame: false, url: 'https://example.com' })
            expect('then' in page).toBe(false)
        })

        it('overwrites a built-in command on new and existing contexts, including frames', async () => {
            const scriptCallFunction = vi.spyOn(browser, 'scriptCallFunction').mockResolvedValue({
                type: 'success',
                result: { type: 'string', value: 'Original Title' }
            } as never)
            const existing = getBrowsingContext(browser, 'top-context', { isFrame: false, url: 'https://example.com' })
            /**
             * a script runs in a frame only while the frame is still in the tree
             */
            vi.spyOn(browser, 'browsingContextGetTree').mockResolvedValue({
                contexts: [{ context: 'top-context', url: 'https://example.com', children: [{ context: 'frame-1', url: 'https://child.example', children: [] }] }]
            } as never)

            browser.overwriteCommand('getTitle', async function (this: WebdriverIO.BrowsingContext, origGetTitle) {
                const title = await origGetTitle()
                return `${this.contextId}: ${title}`
            }, { attachToBrowsingContext: true })

            const frame = getBrowsingContext(browser, 'frame-1', { isFrame: true, url: 'https://child.example' })
            expect(await existing.getTitle()).toBe('top-context: Original Title')
            expect(await frame.getTitle()).toBe('frame-1: Original Title')
            expect(scriptCallFunction).toHaveBeenCalledWith(expect.objectContaining({ target: { context: 'frame-1' } }))
        })

        it('composes several overrides and overwrites custom context commands', async () => {
            browser.addCommand('greet', async (name: string) => `hello ${name}`, { attachToBrowsingContext: true })
            browser.overwriteCommand('greet' as keyof WebdriverIO.BrowsingContext, async (orig: (name: string) => Promise<string>, name: string) => `${await orig(name)}!`, { attachToBrowsingContext: true })
            browser.overwriteCommand('greet' as keyof WebdriverIO.BrowsingContext, async (orig: (name: string) => Promise<string>, name: string) => (await orig(name)).toUpperCase(), { attachToBrowsingContext: true })

            const page = getBrowsingContext(browser, 'top-context', { isFrame: false, url: 'https://example.com' }) as ContextWith<'greet'>
            expect(await page.greet('wdio')).toBe('HELLO WDIO!')
        })

        it('throws when overwriting a command that contexts do not have', () => {
            expect(() => browser.overwriteCommand('doesNotExist' as keyof WebdriverIO.BrowsingContext, async () => {}, { attachToBrowsingContext: true }))
                .toThrow('overwriteCommand: no browsing context command to be overwritten: doesNotExist')
        })

        it('keeps the commands of one browser off the contexts of another browser', async () => {
            const other = await remote({ capabilities: { browserName: 'bidi' } })
            browser.addCommand('mine', async () => 'mine', { attachToBrowsingContext: true })

            const own = getBrowsingContext(browser, 'top-context', { isFrame: false, url: 'https://example.com' }) as ContextWith<'mine'>
            const foreign = getBrowsingContext(other, 'top-context', { isFrame: false, url: 'https://example.com' }) as ContextWith<'mine'>
            expect(await own.mine()).toBe('mine')
            expect(foreign.mine).toBeUndefined()
        })

        it('runs custom context commands through the command hooks and keeps their errors', async () => {
            const beforeCommand = vi.fn()
            const afterCommand = vi.fn()
            browser.options.beforeCommand = beforeCommand
            browser.options.afterCommand = afterCommand
            browser.addCommand('hooked', async (value: string) => `got ${value}`, { attachToBrowsingContext: true })
            browser.addCommand('broken', async () => {
                throw new Error('boom')
            }, { attachToBrowsingContext: true })

            const page = getBrowsingContext(browser, 'top-context', { isFrame: false, url: 'https://example.com' }) as ContextWith<'hooked' | 'broken'>
            expect(await page.hooked('it')).toBe('got it')
            expect(beforeCommand).toHaveBeenCalledWith('hooked', ['it'])
            expect(afterCommand).toHaveBeenCalledWith('hooked', ['it'], 'got it', undefined)
            await expect(page.broken()).rejects.toThrow('boom')
        })

        it('points context.addCommand to the browser option', async () => {
            const page = getBrowsingContext(browser, 'top-context', { isFrame: false, url: 'https://example.com' })
            await expect(page.addCommand('nope', () => {})).rejects.toThrow(
                'Use `browser.addCommand(name, fn, { attachToBrowsingContext: true })`'
            )
            await expect(page.overwriteCommand('nope', () => {})).rejects.toThrow(
                'Use `browser.overwriteCommand(name, fn, { attachToBrowsingContext: true })`'
            )
        })
    })

    describe('commands on another held context', () => {
        /**
         * The session's current context is `top-context` (see the mock above).
         * `tab-2` and `frame-1` are held contexts other than that one.
         */
        const heldElement = (contextId: string, isFrame = false) => {
            const context = getBrowsingContext(browser, contextId, { isFrame, url: 'https://child.example' })
            const elem = getElement.call(context, '#target', { [ELEMENT_KEY]: 'elem-1' })
            return { context, elem }
        }

        it('reads element state in the element\'s own document, not over classic WebDriver', async () => {
            const { context, elem } = heldElement('frame-1', true)
            const execute = vi.spyOn(context, 'execute')
            const classic = {
                isElementEnabled: vi.spyOn(browser, 'isElementEnabled'),
                isElementSelected: vi.spyOn(browser, 'isElementSelected'),
                getElementTagName: vi.spyOn(browser, 'getElementTagName'),
                elementClear: vi.spyOn(browser, 'elementClear')
            }

            execute.mockResolvedValueOnce(false)
            await expect(elem.isEnabled()).resolves.toBe(false)
            execute.mockResolvedValueOnce(true)
            await expect(elem.isSelected()).resolves.toBe(true)
            execute.mockResolvedValueOnce('select')
            await expect(elem.getTagName()).resolves.toBe('select')
            execute.mockResolvedValueOnce(null).mockResolvedValueOnce(undefined)
            await elem.clearValue()

            /**
             * Element Clear checks the element before it clears it.
             */
            expect(execute).toHaveBeenCalledTimes(5)
            for (const call of execute.mock.calls) {
                expect(call[1]).toEqual({ [ELEMENT_KEY]: 'elem-1' })
            }
            for (const spy of Object.values(classic)) {
                expect(spy).not.toHaveBeenCalled()
            }
        })

        it('keeps classic WebDriver for an element of the current context', async () => {
            const elem = getElement.call(browser, '#target', { [ELEMENT_KEY]: 'elem-1' })
            const enabled = vi.spyOn(elem, 'isElementEnabled').mockResolvedValue(true)
            await expect(elem.isEnabled()).resolves.toBe(true)
            expect(enabled).toHaveBeenCalledWith('elem-1')
        })

        it('reports the computed CSS value unchanged outside Chromium, like geckodriver', async () => {
            const { context, elem } = heldElement('tab-2')
            vi.spyOn(context, 'execute').mockResolvedValue('rgb(255, 0, 0)')
            expect(browser.isChromium).toBe(false)
            await expect(elem.getElementCSSValue('elem-1', 'color')).resolves.toBe('rgb(255, 0, 0)')
        })

        it('appends with addValue after the current value', async () => {
            const { context, elem } = heldElement('frame-1', true)
            const execute = vi.spyOn(context, 'execute').mockResolvedValue(null)
            const perform = vi.spyOn(browser, 'inputPerformActions').mockResolvedValue({})
            vi.spyOn(browser, 'inputReleaseActions').mockResolvedValue({})

            await elem.addValue('b')
            /**
             * the element did not have focus, so the caret moves to the end
             */
            expect(execute).toHaveBeenLastCalledWith(expect.any(Function), { [ELEMENT_KEY]: 'elem-1' })
            expect(perform).toHaveBeenCalledWith(expect.objectContaining({
                context: 'frame-1',
                actions: [expect.objectContaining({
                    actions: [{ type: 'keyDown', value: 'b' }, { type: 'keyUp', value: 'b' }]
                })]
            }))

            perform.mockClear()
            await elem.addValue('')
            expect(perform).not.toHaveBeenCalled()
        })

        it('uploads files to a file input of another context with input.setFiles', async () => {
            const { context, elem } = heldElement('frame-1', true)
            vi.spyOn(context, 'execute').mockResolvedValueOnce('files')
            const setFiles = vi.spyOn(browser, 'inputSetFiles').mockResolvedValue({})
            const perform = vi.spyOn(browser, 'inputPerformActions')

            await elem.addValue('/tmp/a.png\n/tmp/b.png')
            expect(setFiles).toHaveBeenCalledWith({
                context: 'frame-1',
                element: { sharedId: 'elem-1' },
                files: ['/tmp/a.png', '/tmp/b.png']
            })
            expect(perform).not.toHaveBeenCalled()

            vi.spyOn(context, 'execute').mockResolvedValueOnce('file')
            await expect(elem.addValue('/tmp/a.png\n/tmp/b.png')).rejects.toThrow('invalid argument')
        })

        it('selects an option by clicking it in the element\'s own document', async () => {
            const { context, elem } = heldElement('tab-2')
            const classicClick = vi.spyOn(browser, 'elementClick')
            const locate = vi.spyOn(browser, 'browsingContextLocateNodes').mockResolvedValue({
                nodes: [{ type: 'node', sharedId: 'opt-0' }, { type: 'node', sharedId: 'opt-1' }]
            } as never)
            const execute = vi.spyOn(context, 'execute').mockImplementation((async (_fn: unknown, ...args: unknown[]) => (
                args[1] === 'click' ? null : true
            )) as never)

            await elem.selectByIndex(1)
            expect(locate).toHaveBeenCalledWith({
                context: 'tab-2',
                locator: { type: 'css', value: 'option' },
                startNodes: [{ sharedId: 'elem-1' }]
            })
            expect(execute).toHaveBeenLastCalledWith(expect.any(Function), { [ELEMENT_KEY]: 'opt-1' })
            expect(classicClick).not.toHaveBeenCalled()
        })

        it('finds elements below an element of another context with browsingContext.locateNodes', async () => {
            const { context, elem } = heldElement('frame-1', true)
            const locate = vi.spyOn(browser, 'browsingContextLocateNodes').mockResolvedValue({
                nodes: [{ type: 'node', sharedId: 'child-1' }]
            } as never)
            const staleCheck = vi.spyOn(context, 'execute').mockResolvedValue(null)

            await expect(elem.findElementFromElement('elem-1', 'css selector', 'span')).resolves.toEqual({ [ELEMENT_KEY]: 'child-1' })
            expect(staleCheck).toHaveBeenCalledWith(expect.any(Function), { [ELEMENT_KEY]: 'elem-1' })
            expect(locate).toHaveBeenCalledWith({
                context: 'frame-1',
                locator: { type: 'css', value: 'span' },
                startNodes: [{ sharedId: 'elem-1' }],
                maxNodeCount: 1
            })

            locate.mockResolvedValueOnce({ nodes: [] } as never)
            await expect(elem.findElementFromElement('elem-1', 'css selector', '.missing')).rejects.toThrow('no such element')
        })

        /**
         * W3C "get a known element": BiDi still resolves a detached root element
         */
        it.each([
            ['$$', () => findElements.call(heldElement('frame-1', true).elem, 'li')],
            ['$', () => findElement.call(heldElement('frame-1', true).elem, 'li')],
            ['$ by role', () => findElement.call(heldElement('frame-1', true).elem, 'role/button')]
        ])('throws stale element reference for %s below a detached element of a held frame', async (_name, find) => {
            const doc: { defaultView?: { document: unknown } } = {}
            doc.defaultView = { document: doc }
            const detached = { isConnected: false, ownerDocument: doc }
            vi.spyOn(browser, 'browsingContextGetTree').mockResolvedValue({
                contexts: [{ context: 'top-context', url: 'https://example.com', children: [{ context: 'frame-1', url: 'https://child.example', children: [] }] }]
            } as never)
            /**
             * runs the BiDi script here, with `detached` for the root element
             */
            vi.spyOn(browser, 'scriptCallFunction').mockImplementation(async (params) => {
                const args = (params.arguments ?? []).map((arg) => 'sharedId' in arg ? detached : (arg as { value?: unknown }).value ?? null)
                try {
                    await (0, eval)(`(${params.functionDeclaration})`)(...args)
                    return { type: 'success', result: { type: 'number', value: 0 } } as never
                } catch (err) {
                    return { type: 'exception', exceptionDetails: { text: String(err) } } as never
                }
            })
            const err = await find().catch((e: Error) => e)
            expect(isStaleElementToFindAgain(err)).toBe(true)
        })

        it('evaluates a relative XPath with the element as context node', async () => {
            const { context, elem } = heldElement('frame-1', true)
            const locate = vi.spyOn(browser, 'browsingContextLocateNodes')
            const execute = vi.spyOn(context, 'execute').mockResolvedValue([{ [ELEMENT_KEY]: 'child-1' }])

            await expect(elem.findElementFromElement('elem-1', 'xpath', './/span')).resolves.toEqual({ [ELEMENT_KEY]: 'child-1' })
            expect(execute).toHaveBeenCalledWith(expect.any(Function), { [ELEMENT_KEY]: 'elem-1' }, './/span')
            expect(locate).not.toHaveBeenCalled()
        })

        it('rejects a malformed XPath with invalid selector, like the drivers', async () => {
            const { context, elem } = heldElement('frame-1', true)
            vi.spyOn(context, 'execute').mockResolvedValue({ error: 'invalid selector', message: 'Unable to locate an element with the xpath expression .//[: not a valid XPath expression' })

            const error = await elem.findElementsFromElement('elem-1', 'xpath', './/[').catch((err: Error) => err) as Error
            expect(error.name).toBe('invalid selector')
            expect(error.message).toContain('xpath expression .//[')
        })

        it('reports interactability errors with the classic error codes', async () => {
            const { context, elem } = heldElement('frame-1', true)
            vi.spyOn(context, 'execute').mockResolvedValueOnce({
                error: 'element click intercepted',
                message: 'Element <button> is not clickable at point (1, 2). Other element would receive the click: <div>'
            })
            const perform = vi.spyOn(browser, 'inputPerformActions')

            const error = await elem.elementClick('elem-1').catch((err: Error) => err) as Error
            expect(error.name).toBe('element click intercepted')
            expect(error.message).toContain('Other element would receive the click: <div>')
            expect(perform).not.toHaveBeenCalled()
        })

        it('returns "true" or null for boolean attributes, like Get Element Attribute', async () => {
            const { context, elem } = heldElement('frame-1', true)
            const execute = vi.spyOn(context, 'execute').mockResolvedValue('true')
            await expect(elem.getElementAttribute('elem-1', 'disabled')).resolves.toBe('true')
            expect(execute).toHaveBeenCalledWith(expect.any(Function), { [ELEMENT_KEY]: 'elem-1' }, 'disabled', expect.objectContaining({
                input: expect.arrayContaining(['disabled', 'checked'])
            }))
        })

        it('finds links by their rendered text in another context, like the link text strategy', async () => {
            const context = getBrowsingContext(browser, 'tab-2', { isFrame: false, url: 'https://child.example' })
            const locate = vi.spyOn(browser, 'browsingContextLocateNodes')
            const execute = vi.spyOn(context, 'execute').mockResolvedValue([{ [ELEMENT_KEY]: 'link-1' }])

            const link = await context.$('=Done link')
            expect(link.elementId).toBe('link-1')
            expect(execute).toHaveBeenCalledWith(scriptContaining('querySelectorAll(\'a\')'), null, false, 'Done link')
            expect(locate).not.toHaveBeenCalled()
        })

        it('reads text with the getVisibleText atom', async () => {
            const { context, elem } = heldElement('tab-2')
            const execute = vi.spyOn(context, 'execute').mockResolvedValue('Hello')
            await expect(elem.getText()).resolves.toBe('Hello')
            expect(execute).toHaveBeenCalledWith(scriptContaining('return (function(){return (function(){'), { [ELEMENT_KEY]: 'elem-1' })
        })

        it('scrolls an element into view before clicking it in another context', async () => {
            const { context, elem } = heldElement('frame-1', true)
            const execute = vi.spyOn(context, 'execute').mockResolvedValue(false)
            vi.spyOn(elem, 'waitForExist').mockResolvedValue(true)
            const perform = vi.spyOn(browser, 'inputPerformActions').mockResolvedValue({})
            vi.spyOn(browser, 'inputReleaseActions').mockResolvedValue({})

            await elem.click()
            /**
             * the interactability check scrolls it, then the option check
             */
            expect(execute).toHaveBeenCalledTimes(2)
            expect(execute.mock.invocationCallOrder[0]).toBeLessThan(perform.mock.invocationCallOrder[0])
            expect(perform).toHaveBeenCalledWith(expect.objectContaining({ context: 'frame-1' }))
        })

        it('scrolls an element of a held frame into view before moving to it', async () => {
            const { context, elem } = heldElement('frame-1', true)
            const execute = vi.spyOn(context, 'execute').mockResolvedValue(undefined)
            vi.spyOn(elem, 'waitForExist').mockResolvedValue(true)
            const perform = vi.spyOn(browser, 'inputPerformActions').mockResolvedValue({})
            vi.spyOn(browser, 'inputReleaseActions').mockResolvedValue({})

            await elem.moveTo()
            expect(execute).toHaveBeenCalledWith(expect.any(Function), elem)
            expect(execute.mock.invocationCallOrder[0]).toBeLessThan(perform.mock.invocationCallOrder[0])
            expect(perform).toHaveBeenCalledWith(expect.objectContaining({ context: 'frame-1' }))
        })

        it('rejects computed role and label for an element of another context', async () => {
            const { elem } = heldElement('tab-2')
            await expect(elem.getComputedRole()).rejects.toThrow('not supported for an element of another browsing context')
            await expect(elem.getComputedLabel()).rejects.toThrow('not supported for an element of another browsing context')
        })

        it('emulates in the held tab instead of the current one', async () => {
            const tab = getBrowsingContext(browser, 'tab-2', { isFrame: false, url: 'https://child.example' })
            const override = vi.spyOn(browser, 'emulationSetUserAgentOverride').mockResolvedValue({})
            const restore = await tab.emulate('userAgent', 'agent')
            expect(override).toHaveBeenCalledWith({ userAgent: 'agent', contexts: ['tab-2'] })
            await restore()
            expect(override).toHaveBeenLastCalledWith({ userAgent: null, contexts: ['tab-2'] })
        })

        it('limits a mock of a held tab to that tab and restores it without the window handle', async () => {
            const tab = getBrowsingContext(browser, 'tab-2', { isFrame: false, url: 'https://child.example' })
            vi.spyOn(browser, 'sessionSubscribe').mockResolvedValue({} as never)
            vi.spyOn(browser, 'networkAddDataCollector').mockResolvedValue({ collector: 'c' } as never)
            const addIntercept = vi.spyOn(browser, 'networkAddIntercept').mockResolvedValue({ intercept: 'i-1' })
            vi.spyOn(browser, 'networkRemoveIntercept').mockResolvedValue({})
            const windowHandle = vi.spyOn(browser, 'getWindowHandle')

            const mock = await tab.mock('**/api')
            expect(addIntercept).toHaveBeenCalledWith(expect.objectContaining({ contexts: ['tab-2'] }))
            await expect(mock.restore()).resolves.not.toThrow()
            expect(windowHandle).not.toHaveBeenCalled()

            addIntercept.mockClear()
            await browser.mock('**/session-wide')
            expect(addIntercept.mock.calls[0][0]).not.toHaveProperty('contexts')
        })

        it('restores a mock of a held tab when the tab closes', async () => {
            const tab = getBrowsingContext(browser, 'tab-3', { isFrame: false, url: 'https://child.example' })
            vi.spyOn(browser, 'sessionSubscribe').mockResolvedValue({} as never)
            vi.spyOn(browser, 'networkAddDataCollector').mockResolvedValue({ collector: 'c' } as never)
            vi.spyOn(browser, 'networkAddIntercept').mockResolvedValue({ intercept: 'i-3' })
            const remove = vi.spyOn(browser, 'networkRemoveIntercept').mockResolvedValue({})

            await tab.mock('**/api')
            browser.emit('browsingContext.contextDestroyed', { context: 'other-tab' } as never)
            expect(remove).not.toHaveBeenCalled()
            browser.emit('browsingContext.contextDestroyed', { context: 'tab-3' } as never)
            await vi.waitFor(() => expect(remove).toHaveBeenCalledWith({ intercept: 'i-3' }))
        })

        it('stops watching the tab once a mock of it is restored', async () => {
            const tab = getBrowsingContext(browser, 'tab-3', { isFrame: false, url: 'https://child.example' })
            vi.spyOn(browser, 'sessionSubscribe').mockResolvedValue({} as never)
            vi.spyOn(browser, 'networkAddDataCollector').mockResolvedValue({ collector: 'c' } as never)
            vi.spyOn(browser, 'networkAddIntercept').mockResolvedValue({ intercept: 'i-4' })
            vi.spyOn(browser, 'networkRemoveIntercept').mockResolvedValue({})
            const on = vi.spyOn(browser, 'on')
            const off = vi.spyOn(browser, 'off')

            const mock = await tab.mock('**/api')
            const watch = on.mock.calls.find(([event]) => event === 'browsingContext.contextDestroyed')
            expect(watch).toBeDefined()
            await mock.restore()
            expect(off).toHaveBeenCalledWith('browsingContext.contextDestroyed', watch![1])
        })

        it('treats a plain string as a selector before matching frame urls', async () => {
            const page = getBrowsingContext(browser, 'top-context', { isFrame: false, url: 'https://example.com' })
            const tree = vi.spyOn(browser, 'browsingContextGetTree').mockResolvedValue({
                contexts: [{ context: 'top-context', url: 'https://example.com', children: [
                    { context: 'frame-1', url: 'https://example.com/plain', children: [
                        { context: 'frame-2', url: 'https://example.com/iframe-nested', children: [] }
                    ] }
                ] }]
            } as never)
            const frameElement = getElement.call(page, 'iframe', { [ELEMENT_KEY]: 'iframe-1' })
            vi.spyOn(frameElement, 'isExisting').mockResolvedValue(true)
            vi.spyOn(frameElement, 'waitForExist').mockResolvedValue(true)
            vi.spyOn(frameElement, 'getTagName').mockResolvedValue('iframe')
            const $ = vi.spyOn(page, '$').mockReturnValue(frameElement as never)
            vi.spyOn(page, 'execute').mockResolvedValue({ context: 'frame-1' })

            const child = await page.frame('iframe')
            expect(child.contextId).toBe('frame-1')
            expect(tree).not.toHaveBeenCalled()

            $.mockImplementation(() => {
                throw new StrictSelectorError('iframe', 2)
            })
            await expect(page.frame('iframe')).rejects.toThrow('strict mode violation')
        })

        it('falls back to frame urls when a string selector finds a non-frame element', async () => {
            const page = getBrowsingContext(browser, 'top-context', { isFrame: false, url: 'https://example.com' })
            vi.spyOn(browser, 'browsingContextGetTree').mockResolvedValue({
                contexts: [{ context: 'top-context', url: 'https://example.com', children: [
                    { context: 'frame-1', url: 'https://example.com/results.html', children: [] }
                ] }]
            } as never)
            const results = getElement.call(page, 'results', { [ELEMENT_KEY]: 'results-1' })
            vi.spyOn(results, 'isExisting').mockResolvedValue(true)
            vi.spyOn(results, 'getTagName').mockResolvedValue('results')
            vi.spyOn(page, '$').mockReturnValue(results as never)

            const frame = await page.frame('results')
            expect(frame.contextId).toBe('frame-1')
        })

        it('installs the clock in the held tab it was emulated on', async () => {
            const tab = getBrowsingContext(browser, 'tab-2', { isFrame: false, url: 'https://child.example' })
            const execute = vi.spyOn(tab, 'execute').mockResolvedValue(undefined)
            const addInitScript = vi.spyOn(tab, 'addInitScript').mockResolvedValue({ remove: vi.fn() } as never)
            const preload = vi.spyOn(browser, 'scriptAddPreloadScript').mockResolvedValue({ script: 'preload-1' })
            const classic = vi.spyOn(browser, 'executeScript')

            const clock = await tab.emulate('clock', { now: 0 })
            await clock.tick(100)

            expect(preload).toHaveBeenCalledWith(expect.objectContaining({ contexts: ['tab-2'] }))
            expect(addInitScript).toHaveBeenCalledTimes(1)
            expect(execute).toHaveBeenLastCalledWith(expect.any(Function), 100)
            expect(classic).not.toHaveBeenCalled()
        })

        it('reloads a frame from inside it, so the frame keeps its context', async () => {
            const frame = getBrowsingContext(browser, 'frame-1', { isFrame: true, url: 'https://child.example' })
            const reload = vi.spyOn(browser, 'browsingContextReload')
            vi.spyOn(frame, 'execute')
                .mockResolvedValueOnce('token')
                .mockResolvedValue({ marker: undefined, ready: 'complete' })

            await frame.refresh()
            expect(reload).not.toHaveBeenCalled()
            expect(frame.execute).toHaveBeenCalledTimes(2)
        })

        it('rejects running a script in a frame whose page navigated away', async () => {
            const page = getBrowsingContext(browser, 'top-context', { isFrame: false, url: 'https://example.com' })
            const frame = getBrowsingContext(browser, 'frame-1', { isFrame: true, url: 'https://child.example', parent: page })
            vi.spyOn(browser, 'browsingContextGetTree').mockResolvedValue({
                contexts: [{ context: 'top-context', url: 'https://example.com/next', children: [] }]
            } as never)
            const scriptCallFunction = vi.spyOn(browser, 'scriptCallFunction')

            await expect(frame.execute(() => document.title)).rejects.toThrow('no such frame')
            expect(scriptCallFunction).not.toHaveBeenCalled()
        })
    })
})
