import path from 'node:path'
import { describe, it, expect, vi, afterEach } from 'vitest'

import logger from '@wdio/logger'

import { setElementValue } from '../../../src/commands/element/setElementValue.js'
import { IOS_DEVICE, getRequests, mockServer } from '../../__fixtures__/server.js'
import { NO_WAIT, createSession, findElementId, getMethods, mockInput, mockScrolledForm } from '../../__fixtures__/session.js'
import type { TreeNode } from '../../../src/tree.js'

vi.mock('@wdio/logger', () => import(path.join(process.cwd(), '__mocks__', '@wdio/logger')))

const PICKER_WHEEL: TreeNode = {
    ref: '@e9',
    type: 'PickerWheel',
    value: 'Select an item...',
    rect: { x: 9, y: 621, width: 384, height: 291 }
}

function mockPickerWheel () {
    return mockServer({
        'device.dump.ui': () => ({ elements: [PICKER_WHEEL] }),
        'device.io.picker.set': () => undefined
    })
}

afterEach(() => {
    vi.useRealTimers()
    vi.unstubAllGlobals()
})

describe('setElementValue', () => {
    const find = (session: ReturnType<typeof createSession>, options?: { justNow: boolean }) => (
        findElementId(session, 'accessibility id', 'text-input', options)
    )

    it('taps the element for the focus and sets the text in one call, as locator.fill() of Mobilewright', async () => {
        const session = createSession()
        const fetchMock = mockInput()
        const input = await find(session, { justNow: true })
        fetchMock.mockClear()

        expect(await setElementValue(session, input, 'Hello')).toBe(null)

        expect(getRequests(fetchMock)).toEqual([
            { method: 'device.dump.ui', params: { deviceId: IOS_DEVICE.id } },
            { method: 'device.io.tap', params: { deviceId: IOS_DEVICE.id, x: 201, y: 224 } },
            { method: 'device.io.fill', params: { deviceId: IOS_DEVICE.id, text: 'Hello' } }
        ])
    })

    it('fills at the speed of the setting typingFrequency, and leaves the speed to mobilecli without it', async () => {
        const session = createSession(undefined, undefined, { typingFrequency: 30 })
        const fetchMock = mockInput({ focused: true })

        await setElementValue(session, await find(session), 'Hello')

        expect(getRequests(fetchMock).at(-1)).toEqual({
            method: 'device.io.fill',
            params: { deviceId: IOS_DEVICE.id, text: 'Hello', typingFrequency: 30 }
        })
    })

    it('does not wait for the focus: mobilecli fills the field itself', async () => {
        const session = createSession()
        const fetchMock = mockInput()

        await setElementValue(session, await find(session), 'Hello')

        expect(getMethods(fetchMock).slice(-2)).toEqual(['io.tap', 'io.fill'])
    })

    it('does not tap an element that has the focus: on iOS the tap opens the edit menu and the fill is lost', async () => {
        const session = createSession()
        const fetchMock = mockInput({ focused: true })

        await setElementValue(session, await find(session), 'Hello')

        expect(getMethods(fetchMock)).not.toContain('io.tap')
        expect(getMethods(fetchMock).at(-1)).toBe('io.fill')
    })

    it('fills a number as text', async () => {
        const session = createSession()
        const fetchMock = mockInput({ focused: true })

        await setElementValue(session, await find(session), 42 as unknown as string)

        expect(getRequests(fetchMock).at(-1)).toEqual({ method: 'device.io.fill', params: { deviceId: IOS_DEVICE.id, text: '42' } })
    })

    it('fails if the element is not on the screen when the time is up', async () => {
        const session = createSession(undefined, NO_WAIT)
        mockInput()
        const input = await find(session)
        const fetchMock = mockServer({ 'device.dump.ui': () => ({}) })

        await expect(setElementValue(session, input, 'Hello')).rejects.toThrow(expect.objectContaining({ name: 'MobilecliTimeoutError' }))
        expect(getMethods(fetchMock)).toEqual(['dump.ui'])
    })

    it('turns an iOS picker wheel to the text instead of typing, as XCUITest does', async () => {
        const session = createSession()
        const fetchMock = mockPickerWheel()
        const wheel = await findElementId(session, 'class name', 'XCUIElementTypePickerWheel')

        expect(await setElementValue(session, wheel, 'webdriver.io is awesome')).toBe(null)

        expect(getMethods(fetchMock)).not.toContain('io.tap')
        expect(getRequests(fetchMock).at(-1)).toEqual({
            method: 'device.io.picker.set',
            params: { deviceId: IOS_DEVICE.id, x: 201, y: 767, value: 'webdriver.io is awesome' }
        })
    })

    it('hides the value of a picker wheel in the log with { mask: true }', async () => {
        const session = createSession()
        const fetchMock = mockPickerWheel()
        const wheel = await findElementId(session, 'class name', 'XCUIElementTypePickerWheel')
        const log = logger('test')
        vi.mocked(log.debug).mockClear()

        await setElementValue(session, wheel, 'secret', { mask: true })

        const logged = JSON.stringify(vi.mocked(log.debug).mock.calls)
        expect(logged).toContain('**MASKED**')
        expect(logged).not.toContain('secret')
        expect(getRequests(fetchMock).at(-1)?.params).toEqual(expect.objectContaining({ value: 'secret' }))
    })
})

describe('setElementValue of a field that is scrolled away on iOS', () => {
    function setUp (fieldY: number, options?: { found?: boolean }) {
        return { ...mockScrolledForm(fieldY, options), session: createSession() }
    }

    it('fills a field in the lower half of the screen without a look at the size of the screen', async () => {
        const { fetchMock, scrollUntil, session } = setUp(600)
        const field = await findElementId(session, 'accessibility id', 'input-email', { justNow: true })
        fetchMock.mockClear()

        await setElementValue(session, field, 'Hello')

        expect(getMethods(fetchMock)).toEqual(['dump.ui', 'io.tap', 'io.fill'])
        expect(scrollUntil).not.toHaveBeenCalled()
    })

    it('swipes the field onto the screen first, in its nearest parent that scrolls, as XCTest does before it types, and taps it there', async () => {
        const { fetchMock, scrollUntil, session } = setUp(1200)
        const field = await findElementId(session, 'accessibility id', 'input-email')

        await setElementValue(session, field, 'Hello')

        expect(scrollUntil).toHaveBeenCalledWith(expect.objectContaining({ value: 'input-email', maxScrolls: 10, area: { x: 0, y: 0, width: 402, height: 784 } }))
        const actions = getRequests(fetchMock).filter(({ method }) => method === 'device.io.tap' || method === 'device.io.fill')
        expect(actions).toEqual([
            { method: 'device.io.tap', params: { deviceId: IOS_DEVICE.id, x: 201, y: 620 } },
            { method: 'device.io.fill', params: { deviceId: IOS_DEVICE.id, text: 'Hello' } }
        ])
    })

    it('fails without a fill when 10 swipes do not bring the field onto the screen', async () => {
        const { fetchMock, session } = setUp(1200, { found: false })
        const field = await findElementId(session, 'accessibility id', 'input-email')

        await expect(setElementValue(session, field, 'Hello')).rejects.toThrow('Element with the selector "input-email" (accessibility id): element found but not on the screen, and 10 swipes did not bring it there')
        expect(getMethods(fetchMock)).not.toContain('io.fill')
    })
})
