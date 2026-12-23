import path from 'node:path'
import { describe, it, expect, vi, afterEach } from 'vitest'

import { getElementRect } from '../../../src/commands/element/getElementRect.js'
import { IOS_TREE } from '../../__fixtures__/trees.js'
import { NO_WAIT, createSession, findElementId, getMethods, mockScreen } from '../../__fixtures__/session.js'

vi.mock('@wdio/logger', () => import(path.join(process.cwd(), '__mocks__', '@wdio/logger')))

afterEach(() => {
    vi.useRealTimers()
    vi.unstubAllGlobals()
})

describe('getElementRect', () => {
    it('returns the place and the size of the element, with one look at the screen', async () => {
        const session = createSession()
        const { fetchMock } = mockScreen(IOS_TREE)
        const general = await findElementId(session, 'accessibility id', 'com.apple.settings.general')
        fetchMock.mockClear()

        expect(await getElementRect(session, general)).toEqual({ x: 16, y: 293, width: 370, height: 52 })
        expect(getMethods(fetchMock)).toEqual(['dump.ui'])
    })

    it('uses what the find saw right before', async () => {
        const session = createSession()
        const { fetchMock } = mockScreen(IOS_TREE)
        const general = await findElementId(session, 'accessibility id', 'com.apple.settings.general', { justNow: true })
        fetchMock.mockClear()

        expect(await getElementRect(session, general)).toEqual({ x: 16, y: 293, width: 370, height: 52 })
        expect(fetchMock).not.toHaveBeenCalled()
    })

    it('does not read an element that is not visible, and fails when the time is up', async () => {
        const session = createSession(undefined, NO_WAIT)
        const hidden = structuredClone(IOS_TREE)
        Object.assign(hidden[1].children![0], { rect: { x: 16, y: 293, width: 0, height: 0 } })
        const { fetchMock } = mockScreen(hidden)
        const general = await findElementId(session, 'accessibility id', 'com.apple.settings.general')
        fetchMock.mockClear()

        await expect(getElementRect(session, general)).rejects.toThrow('element found but not visible')
        expect(getMethods(fetchMock)).toEqual(['dump.ui'])
    })

    it('fails if the element is not on the screen when the time is up', async () => {
        const session = createSession(undefined, NO_WAIT)
        const { screen } = mockScreen(IOS_TREE)
        const general = await findElementId(session, 'accessibility id', 'com.apple.settings.general')

        screen.tree = undefined

        await expect(getElementRect(session, general)).rejects.toThrow(expect.objectContaining({ name: 'MobilecliTimeoutError' }))
    })
})
