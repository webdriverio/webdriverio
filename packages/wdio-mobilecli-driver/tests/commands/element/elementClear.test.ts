import path from 'node:path'
import { describe, it, expect, vi, afterEach } from 'vitest'

import { elementClear } from '../../../src/commands/element/elementClear.js'
import { IOS_DEVICE, getRequests, mockServer } from '../../__fixtures__/server.js'
import { INPUT, NO_WAIT, createSession, findElementId, getMethods, mockInput, mockScrolledForm } from '../../__fixtures__/session.js'

vi.mock('@wdio/logger', () => import(path.join(process.cwd(), '__mocks__', '@wdio/logger')))

afterEach(() => {
    vi.useRealTimers()
    vi.unstubAllGlobals()
})

describe('elementClear', () => {
    it('taps the element for the focus, empties the field that has it and checks that it is empty', async () => {
        const session = createSession()
        const fetchMock = mockInput()
        const input = await findElementId(session, 'accessibility id', 'text-input')

        expect(await elementClear(session, input)).toBe(null)

        expect(getMethods(fetchMock)).toEqual(['dump.ui', 'dump.ui', 'dump.ui', 'io.tap', 'io.fill', 'dump.ui'])
        expect(getRequests(fetchMock).at(-2)).toEqual({ method: 'device.io.fill', params: { deviceId: IOS_DEVICE.id, text: '' } })
    })

    it('does not tap an element that has the focus: on iOS the tap opens the edit menu and the clear is lost', async () => {
        const session = createSession()
        const fetchMock = mockInput({ focused: true })

        await elementClear(session, await findElementId(session, 'accessibility id', 'text-input'))

        expect(getMethods(fetchMock)).toEqual(['dump.ui', 'dump.ui', 'dump.ui', 'io.fill', 'dump.ui'])
    })

    it('fails if the field still has a value after the clear', async () => {
        const session = createSession()
        const fetchMock = mockServer({
            'device.dump.ui': () => ({ elements: [{ ...INPUT, value: 'Hello' }] }),
            'device.io.tap': () => undefined,
            'device.io.fill': () => undefined
        })
        const input = await findElementId(session, 'accessibility id', 'text-input')

        await expect(elementClear(session, input)).rejects.toThrow(
            'Failed to clear the element with the selector "text-input" (accessibility id): it still has the value "Hello"'
        )
        expect(getMethods(fetchMock).slice(-2)).toEqual(['io.fill', 'dump.ui'])
    })

    it('does not fail if the element is gone after the clear', async () => {
        const session = createSession()
        const screen = { elements: [INPUT] as object[] }
        mockServer({
            'device.dump.ui': () => screen,
            'device.io.tap': () => undefined,
            'device.io.fill': () => {
                screen.elements = []
            }
        })

        expect(await elementClear(session, await findElementId(session, 'accessibility id', 'text-input'))).toBe(null)
    })

    it('fails if the element is not on the screen when the time is up', async () => {
        const session = createSession(undefined, NO_WAIT)
        mockInput()
        const input = await findElementId(session, 'accessibility id', 'text-input')
        const fetchMock = mockServer({ 'device.dump.ui': () => ({}) })

        await expect(elementClear(session, input)).rejects.toThrow(expect.objectContaining({ name: 'MobilecliTimeoutError' }))
        expect(getMethods(fetchMock)).toEqual(['dump.ui'])
    })
})

describe('elementClear of a field that is scrolled away on iOS', () => {
    function setUp (fieldY: number, options?: { found?: boolean }) {
        return { ...mockScrolledForm(fieldY, options), session: createSession() }
    }

    it('clears a field in the lower half of the screen without a look at the size of the screen', async () => {
        const { fetchMock, scrollUntil, session } = setUp(600)
        const field = await findElementId(session, 'accessibility id', 'input-email', { justNow: true })
        fetchMock.mockClear()

        await elementClear(session, field)

        expect(getMethods(fetchMock)).toEqual(['dump.ui', 'io.tap', 'io.fill', 'dump.ui'])
        expect(scrollUntil).not.toHaveBeenCalled()
    })

    it('swipes the field onto the screen first, in its nearest parent that scrolls, as XCTest does, and taps it there', async () => {
        const { fetchMock, scrollUntil, session } = setUp(1200)
        const field = await findElementId(session, 'accessibility id', 'input-email')

        await elementClear(session, field)

        expect(scrollUntil).toHaveBeenCalledWith(expect.objectContaining({ value: 'input-email', maxScrolls: 10, area: { x: 0, y: 0, width: 402, height: 784 } }))
        const actions = getRequests(fetchMock).filter(({ method }) => method === 'device.io.tap' || method === 'device.io.fill')
        expect(actions).toEqual([
            { method: 'device.io.tap', params: { deviceId: IOS_DEVICE.id, x: 201, y: 620 } },
            { method: 'device.io.fill', params: { deviceId: IOS_DEVICE.id, text: '' } }
        ])
    })

    it('fails without a fill when 10 swipes do not bring the field onto the screen', async () => {
        const { fetchMock, session } = setUp(1200, { found: false })
        const field = await findElementId(session, 'accessibility id', 'input-email')

        await expect(elementClear(session, field)).rejects.toThrow('Element with the selector "input-email" (accessibility id): element found but not on the screen, and 10 swipes did not bring it there')
        expect(getMethods(fetchMock)).not.toContain('io.fill')
    })
})
