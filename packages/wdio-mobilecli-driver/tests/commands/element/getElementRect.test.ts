import path from 'node:path'
import { describe, it, expect, vi, afterEach } from 'vitest'

import { getElementRect } from '../../../src/commands/element/getElementRect.js'
import { IOS_TREE } from '../../__fixtures__/trees.js'
import { ANDROID_DEVICE, mockServer } from '../../__fixtures__/server.js'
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

    it('does not read an element that is scrolled away on iOS, as isDisplayed() is false for it', async () => {
        const session = createSession(undefined, NO_WAIT)
        const scrolled = structuredClone(IOS_TREE)
        Object.assign(scrolled[1].children![0], { rect: { x: 16, y: 1293, width: 370, height: 52 } })
        const fetchMock = mockServer({
            'device.dump.ui': () => ({ elements: scrolled }),
            'device.info': () => ({ device: { screenSize: { width: 402, height: 874, scale: 3 } } })
        })
        const general = await findElementId(session, 'accessibility id', 'com.apple.settings.general')
        fetchMock.mockClear()

        await expect(getElementRect(session, general)).rejects.toThrow('element found but not on the screen')
        expect(getMethods(fetchMock)).toEqual(['dump.ui', 'info'])
    })

    it('reads an element that is partly on the screen', async () => {
        const session = createSession(undefined, NO_WAIT)
        const partly = structuredClone(IOS_TREE)
        Object.assign(partly[1].children![0], { rect: { x: 16, y: 850, width: 370, height: 52 } })
        mockServer({
            'device.dump.ui': () => ({ elements: partly }),
            'device.info': () => ({ device: { screenSize: { width: 402, height: 874, scale: 3 } } })
        })
        const general = await findElementId(session, 'accessibility id', 'com.apple.settings.general')

        expect(await getElementRect(session, general)).toEqual({ x: 16, y: 850, width: 370, height: 52 })
    })

    it('does not look at the place on Android, where an element that is scrolled away is not in the UI tree', async () => {
        const session = createSession(ANDROID_DEVICE, NO_WAIT)
        const fetchMock = mockServer({
            'device.dump.ui': () => ({ elements: [{ type: 'android.widget.Button', label: 'far', rect: { x: 0, y: 5000, width: 100, height: 100 } }] })
        })
        const far = await findElementId(session, 'accessibility id', 'far')
        fetchMock.mockClear()

        expect(await getElementRect(session, far)).toEqual({ x: 0, y: 5000, width: 100, height: 100 })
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
