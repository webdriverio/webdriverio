import path from 'node:path'
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'

import logger from '@wdio/logger'
import { CommandRuntimeOptions } from 'webdriver'

import { addApiCommands, getProtocolCommands, getShownArgs } from '../../src/commands/index.js'
import type { Session } from '../../src/types.js'
import { ANDROID_DEVICE, IOS_DEVICE, getRequests, mockServer } from '../__fixtures__/server.js'
import { createSession, findElementId, getMethods, mockInput } from '../__fixtures__/session.js'

vi.mock('@wdio/logger', () => import(path.join(process.cwd(), '__mocks__', '@wdio/logger')))

afterEach(() => {
    vi.useRealTimers()
    vi.unstubAllGlobals()
})

type Commands = Record<string, (...args: unknown[]) => Promise<unknown>>

describe('getProtocolCommands', () => {
    let session: Session
    let client: Commands & { emit: ReturnType<typeof vi.fn> }

    beforeEach(() => {
        session = createSession()
        client = Object.create({}, {
            ...getProtocolCommands(session),
            emit: { value: vi.fn() }
        })
    })

    it('has the browser and the element commands of the driver', () => {
        for (const name of [
            'deleteSession', 'findElement', 'findElements', 'getPageSource', 'getTimeouts', 'getWindowHandle', 'hideKeyboard',
            'isKeyboardShown', 'performActions', 'releaseActions', 'setTimeouts', 'elementClear', 'elementClick', 'elementSendKeys',
            'getElementAttribute', 'getElementProperty', 'getElementRect', 'getElementText', 'isElementDisplayed', 'isElementEnabled'
        ]) {
            expect(client[name]).toEqual(expect.any(Function))
        }
    })

    it('calls a command with the session and its parameters', async () => {
        expect(await client.setTimeouts(1000)).toBe(null)
        expect(session.timeouts).toEqual({ implicit: 1000 })
    })

    it('says that a WebDriver or Appium command is not supported', async () => {
        await expect(client.navigateTo('https://webdriver.io'))
            .rejects.toThrow('The command "navigateTo" is not supported by @wdio/mobilecli-driver')
        await expect(client.getAppiumContexts())
            .rejects.toThrow('The command "getAppiumContexts" is not supported by @wdio/mobilecli-driver')
        await expect(client.executeScript('mobile: siriCommand', [{ text: 'Hello' }]))
            .rejects.toThrow('The command "executeScript" with the script "mobile: siriCommand" is not supported by @wdio/mobilecli-driver')
    })

    it('waits as long as WebdriverIO says with waitforTimeout and waitforInterval', async () => {
        await client.getTimeouts()
        expect(session.wait).toEqual({ timeout: 5000, interval: 100 })

        Object.defineProperty(client, 'options', { value: { waitforTimeout: 10000, waitforInterval: 250 } })
        await client.getTimeouts()
        expect(session.wait).toEqual({ timeout: 10000, interval: 250 })
    })

    it('waits as long as the settings of the driver say, before what WebdriverIO says', async () => {
        Object.defineProperty(client, 'options', { value: { waitforTimeout: 10000, waitforInterval: 250 } })
        session.settings.actionTimeout = 2000
        session.settings.pollInterval = 20

        await client.getTimeouts()
        expect(session.wait).toEqual({ timeout: 2000, interval: 20 })
    })

    it('waits as long as setTimeouts said for the commands after it', async () => {
        session.settings.actionTimeout = 2000

        await client.setTimeouts(8000)
        expect(await client.getTimeouts()).toEqual({ implicit: 8000 })
        expect(session.wait).toEqual({ timeout: 8000, interval: 100 })
    })

    it('does not run a command after the session has ended', async () => {
        await client.deleteSession()
        await expect(client.setTimeouts(1)).rejects.toThrow('Can not run "setTimeouts": the session session-1 has ended')
    })

    it('emits the command and its result, as reporters and services listen to them', async () => {
        await client.setTimeouts(1000)

        const event = {
            command: 'setTimeouts',
            method: 'POST',
            endpoint: 'http://localhost:12000/rpc',
            body: { args: [1000] }
        }
        expect(client.emit.mock.calls).toEqual([
            ['command', event],
            ['result', { ...event, result: { value: null } }]
        ])
    })

    it('hides the text of addValue(text, { mask: true }) in the log and the events, and types it', async () => {
        const fetchMock = mockInput({ focused: true })
        const input = await findElementId(session, 'accessibility id', 'text-input')
        const log = logger('test')
        vi.mocked(log.info).mockClear()
        vi.mocked(log.debug).mockClear()

        await client.elementSendKeys(input, 'secret', new CommandRuntimeOptions({ mask: true }))

        expect(client.emit.mock.calls.map(([, event]) => event.body.args)).toEqual([[input, '**MASKED**'], [input, '**MASKED**']])
        const logged = JSON.stringify([...vi.mocked(log.info).mock.calls, ...vi.mocked(log.debug).mock.calls])
        expect(logged).not.toContain('secret')
        expect(logged).toContain('**MASKED**')
        expect(getRequests(fetchMock).at(-1)).toEqual({ method: 'device.io.text', params: { deviceId: IOS_DEVICE.id, text: 'secret' } })
    })

    it('emits the error of a command', async () => {
        const error = await client.navigateTo('https://webdriver.io').catch((err) => err)

        expect(client.emit).toHaveBeenLastCalledWith('result', expect.objectContaining({
            command: 'navigateTo',
            result: { error }
        }))
    })
})

describe('getShownArgs', () => {
    it('hides the text of a command that types, with { mask: true }', () => {
        expect(getShownArgs('elementSendKeys', ['element-1', 'secret', new CommandRuntimeOptions({ mask: true })])).toEqual(['element-1', '**MASKED**'])
        expect(getShownArgs('setElementValue', ['element-1', 'secret', new CommandRuntimeOptions({ mask: true })])).toEqual(['element-1', '**MASKED**'])
    })

    it('shows the text without { mask: true }, and not the options', () => {
        expect(getShownArgs('elementSendKeys', ['element-1', 'Hello', new CommandRuntimeOptions({ mask: false })])).toEqual(['element-1', 'Hello'])
        expect(getShownArgs('elementSendKeys', ['element-1', 'Hello'])).toEqual(['element-1', 'Hello'])
    })

    it('does not hide an empty text or the parameters of other commands', () => {
        expect(getShownArgs('elementSendKeys', ['element-1', '', new CommandRuntimeOptions({ mask: true })])).toEqual(['element-1', ''])
        expect(getShownArgs('elementClick', ['element-1', new CommandRuntimeOptions({ mask: true })])).toEqual(['element-1'])
    })
})

describe('addApiCommands', () => {
    /**
     * the commands that the driver replaces, of an element or of the browser
     */
    const getReplaced = (session: Session, attachToElement: boolean) => {
        const client = { overwriteCommand: vi.fn(), swipe: vi.fn(), keys: vi.fn() }
        expect(addApiCommands(client, session)).toBe(client)
        return Object.fromEntries(client.overwriteCommand.mock.calls
            .filter(([, , options]) => options.attachToElement === attachToElement)
            .map(([name, command]) => [name, command]))
    }
    const getCommands = (session = createSession()) => getReplaced(session, true)
    const getBrowserCommands = (session = createSession()) => getReplaced(session, false)

    it('changes swipe() and keys() of the browser and no other command of the browser', () => {
        expect(Object.keys(getBrowserCommands())).toEqual(['swipe', 'keys'])
    })

    it('makes keys() of the browser device.io.text and device.io.keys, and not the key actions of WebdriverIO', async () => {
        const session = createSession(ANDROID_DEVICE)
        const fetchMock = mockServer({ 'device.io.text': () => ({ status: 'ok' }), 'device.io.keys': () => ({ status: 'ok' }) })
        const original = vi.fn()

        await getBrowserCommands(session).keys.call({ emit: vi.fn(), options: { hostname: 'example.com' } }, original, ['hi', 'Enter'])

        expect(getRequests(fetchMock)).toEqual([
            { method: 'device.io.text', params: { deviceId: ANDROID_DEVICE.id, text: 'hi' } },
            { method: 'device.io.keys', params: { deviceId: ANDROID_DEVICE.id, keys: ['return'] } }
        ])
        expect(original).not.toHaveBeenCalled()
    })

    it('does not change swipe() of a client that does not have it, as one of the webdriver package', () => {
        const client = { overwriteCommand: vi.fn() }
        addApiCommands(client, createSession())
        expect(client.overwriteCommand.mock.calls.map(([name]) => name)).toEqual(['tap', 'setValue', 'scrollIntoView', 'pinch', 'zoom', 'doubleClick'])
    })

    it('makes swipe() of the browser one device.io.swipe and not the actions of WebdriverIO', async () => {
        const session = createSession(ANDROID_DEVICE)
        const fetchMock = mockServer({ 'device.io.swipe': () => ({ status: 'ok' }), 'device.dump.ui': () => ({ elements: [] }) })
        const original = vi.fn()

        await getBrowserCommands(session).swipe.call({ emit: vi.fn() }, original, { from: { x: 10, y: 20 }, to: { x: 30, y: 40 } })

        expect(getRequests(fetchMock)[0]).toEqual({ method: 'device.io.swipe', params: { deviceId: ANDROID_DEVICE.id, x1: 10, y1: 20, x2: 30, y2: 40 } })
        expect(original).not.toHaveBeenCalled()
    })

    it('runs swipe() and keys() of the browser as a command of the session: logged, with the timeout of now', async () => {
        const session = createSession(ANDROID_DEVICE)
        session.timeouts.implicit = 0
        mockServer({ 'device.io.swipe': () => ({ status: 'ok' }), 'device.dump.ui': () => ({ elements: [] }), 'device.io.text': () => ({ status: 'ok' }) })
        const browser = { emit: vi.fn(), options: { hostname: 'example.com' } }
        const commands = getBrowserCommands(session)

        await commands.swipe.call(browser, vi.fn(), { from: { x: 10, y: 20 }, to: { x: 30, y: 40 } })
        expect(session.wait.timeout).toBe(0)
        await commands.keys.call(browser, vi.fn(), 'hi')

        expect(browser.emit.mock.calls.map(([event, { command }]) => `${event} ${command}`))
            .toEqual(['command swipe', 'result swipe', 'command keys', 'result keys'])
    })

    it('does not run swipe() or keys() of the browser after the session has ended', async () => {
        const session = createSession(ANDROID_DEVICE)
        const fetchMock = mockServer({})
        session.ended = true
        const commands = getBrowserCommands(session)
        const browser = { emit: vi.fn() }

        await expect(commands.swipe.call(browser, vi.fn(), { from: { x: 10, y: 20 }, to: { x: 30, y: 40 } }))
            .rejects.toThrow('Can not run "swipe": the session session-1 has ended')
        await expect(commands.keys.call(browser, vi.fn(), 'hi')).rejects.toThrow('Can not run "keys": the session session-1 has ended')
        expect(fetchMock).not.toHaveBeenCalled()
    })

    /**
     * an element of WebdriverIO, for the commands that the driver replaces
     */
    const createElement = (elementId?: string) => ({
        elementId,
        emit: vi.fn(),
        click: vi.fn().mockResolvedValue(undefined),
        waitForExist: vi.fn()
    })

    it('changes tap(), setValue(), scrollIntoView(), pinch(), zoom() and doubleClick() of an element and no other command', () => {
        expect(Object.keys(getCommands())).toEqual(['tap', 'setValue', 'scrollIntoView', 'pinch', 'zoom', 'doubleClick'])
    })

    it('makes pinch() and zoom() of an element one device.io.gesture, run as a command of the session', async () => {
        const session = createSession()
        const fetchMock = mockServer({
            'device.dump.ui': () => ({ elements: [{ ref: '@e1', type: 'Map', identifier: 'map', rect: { x: 0, y: 200, width: 402, height: 400 } }] }),
            'device.info': () => ({ device: IOS_DEVICE }),
            'device.io.gesture': () => ({ status: 'ok' })
        })
        const element = createElement(await findElementId(session, 'accessibility id', 'map'))
        const original = vi.fn()

        await getCommands(session).pinch.call(element, original)
        await getCommands(session).zoom.call(element, original, { scale: 1 })

        // a pinch holds the fingers still before they lift: 5 actions each, a zoom 4
        expect(getRequests(fetchMock).filter(({ method }) => method === 'device.io.gesture').map(({ params }) => (params.actions as unknown[]).length)).toEqual([10, 8])
        expect(element.emit.mock.calls.map(([name, event]) => [name, event.command])).toEqual([
            ['command', 'pinch'],
            ['result', 'pinch'],
            ['command', 'zoom'],
            ['result', 'zoom']
        ])
        expect(original).not.toHaveBeenCalled()
    })

    it('does not run pinch() or zoom() after the session has ended', async () => {
        const session = createSession()
        session.ended = true
        const element = createElement('element-1')

        await expect(getCommands(session).pinch.call(element, vi.fn())).rejects.toThrow('Can not run "pinch"')
        await expect(getCommands(session).zoom.call(element, vi.fn())).rejects.toThrow('Can not run "zoom"')
    })

    it('makes tap() of an element that WebdriverIO found the same as click()', async () => {
        const element = createElement('element-1')
        const original = vi.fn()

        await getCommands().tap.call(element, original)

        expect(element.click).toHaveBeenCalledWith()
        expect(original).not.toHaveBeenCalled()
    })

    it('makes tap() of an element that is not on the screen scroll to it first, with the options', async () => {
        const element = { ...createElement(), scrollIntoView: vi.fn() }

        await getCommands().tap.call(element, vi.fn(), { direction: 'left', maxScrolls: 2 })

        expect(element.scrollIntoView).toHaveBeenCalledWith({ direction: 'left', maxScrolls: 2 })
        expect(element.click).toHaveBeenCalledWith()
    })

    it('makes doubleClick() of an element one device.io.doubletap, run as a command of the session', async () => {
        const session = createSession()
        const fetchMock = mockServer({
            'device.dump.ui': () => ({ elements: [{ ref: '@e1', type: 'Button', identifier: 'button', rect: { x: 100, y: 200, width: 80, height: 40 } }] }),
            'device.info': () => ({ device: IOS_DEVICE }),
            'device.io.doubletap': () => ({ message: 'Double tapped' })
        })
        const element = createElement(await findElementId(session, 'accessibility id', 'button'))
        const original = vi.fn()

        await getCommands(session).doubleClick.call(element, original)

        expect(getRequests(fetchMock).filter(({ method }) => method === 'device.io.doubletap').map(({ params: { x, y } }) => ({ x, y }))).toEqual([{ x: 140, y: 220 }])
        expect(element.emit.mock.calls.map(([name, event]) => [name, event.command])).toEqual([['command', 'doubleClick'], ['result', 'doubleClick']])
        expect(original).not.toHaveBeenCalled()
    })

    it('makes setValue() of an element one fill', async () => {
        const session = createSession()
        const fetchMock = mockInput()
        const element = createElement(await findElementId(session, 'accessibility id', 'text-input'))
        const original = vi.fn()
        fetchMock.mockClear()

        await getCommands(session).setValue.call(element, original, 'Hello')
        await getCommands(session).setValue.call(element, original, 42)

        expect(getMethods(fetchMock).filter((method) => method.startsWith('io.'))).toEqual(['io.tap', 'io.fill', 'io.tap', 'io.fill'])
        expect(original).not.toHaveBeenCalled()
    })

    it('logs the fill and tells the reporters about it, as a command', async () => {
        const session = createSession()
        mockInput()
        const element = createElement(await findElementId(session, 'accessibility id', 'text-input'))

        await getCommands(session).setValue.call(element, vi.fn(), 'Hello')

        expect(element.emit.mock.calls.map(([name, event]) => [name, event.command])).toEqual([
            ['command', 'setElementValue'],
            ['result', 'setElementValue']
        ])
    })

    it('does not make the fill a command of the session', () => {
        const client = Object.create({}, getProtocolCommands(createSession()))
        expect(client.setElementValue).toBe(undefined)
        expect(client.mobilecliFill).toBe(undefined)
    })

    it('hides the text of setValue(text, { mask: true }) in the log and the events, and fills it', async () => {
        const session = createSession()
        const fetchMock = mockInput()
        const element = createElement(await findElementId(session, 'accessibility id', 'text-input'))
        const log = logger('test')
        vi.mocked(log.info).mockClear()
        vi.mocked(log.debug).mockClear()

        await getCommands(session).setValue.call(element, vi.fn(), 'secret', { mask: true })

        expect(element.emit.mock.calls.map(([, event]) => event.body.args)).toEqual([
            [element.elementId, '**MASKED**'],
            [element.elementId, '**MASKED**']
        ])
        const logged = JSON.stringify([...vi.mocked(log.info).mock.calls, ...vi.mocked(log.debug).mock.calls])
        expect(logged).not.toContain('secret')
        expect(getRequests(fetchMock).at(-1)).toEqual({ method: 'device.io.fill', params: { deviceId: IOS_DEVICE.id, text: 'secret' } })
    })

    it('waits for an element that is not on the screen yet before setValue() fills it', async () => {
        const session = createSession()
        const fetchMock = mockInput()
        const element = createElement()
        element.waitForExist.mockImplementation(async () => {
            element.elementId = await findElementId(session, 'accessibility id', 'text-input')
        })

        await getCommands(session).setValue.call(element, vi.fn(), 'Hello')

        expect(element.waitForExist).toHaveBeenCalledTimes(1)
        expect(getMethods(fetchMock).at(-1)).toBe('io.fill')
    })

    it('does not wait in setValue() for an element that was found', async () => {
        const session = createSession()
        mockInput()
        const element = createElement(await findElementId(session, 'accessibility id', 'text-input'))

        await getCommands(session).setValue.call(element, vi.fn(), 'Hello')

        expect(element.waitForExist).not.toHaveBeenCalled()
    })

    it('only takes a string or a number for setValue()', async () => {
        const fetchMock = mockInput()
        const element = createElement('element-1')

        await expect(getCommands().setValue.call(element, vi.fn(), ['a']))
            .rejects.toThrow('The setValue command only takes string or number values.')
        expect(fetchMock).not.toHaveBeenCalled()
    })
})
