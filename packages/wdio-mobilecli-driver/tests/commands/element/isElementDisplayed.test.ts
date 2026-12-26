import path from 'node:path'
import { describe, it, expect, vi, afterEach } from 'vitest'

import { isElementDisplayed } from '../../../src/commands/element/isElementDisplayed.js'
import { ANDROID_DEVICE, IOS_DEVICE, mockServer } from '../../__fixtures__/server.js'
import { IOS_TREE } from '../../__fixtures__/trees.js'
import { INPUT, createSession, findElementId, getMethods, mockScreen } from '../../__fixtures__/session.js'

vi.mock('@wdio/logger', () => import(path.join(process.cwd(), '__mocks__', '@wdio/logger')))

afterEach(() => {
    vi.useRealTimers()
    vi.unstubAllGlobals()
})

describe('isElementDisplayed', () => {
    it('says that an element with a size is displayed, with one look at the screen', async () => {
        const session = createSession()
        const { fetchMock } = mockScreen(IOS_TREE)
        const general = await findElementId(session, 'accessibility id', 'com.apple.settings.general')
        fetchMock.mockClear()

        expect(await isElementDisplayed(session, general)).toBe(true)
        expect(getMethods(fetchMock)).toEqual(['dump.ui'])
    })

    it('says that an element without a size is not displayed', async () => {
        const session = createSession()
        const { screen } = mockScreen(IOS_TREE)
        const general = await findElementId(session, 'accessibility id', 'com.apple.settings.general')

        const tree = structuredClone(IOS_TREE)
        tree[1].children![0].rect = { x: 0, y: 0, width: 0, height: 0 }
        screen.tree = tree

        expect(await isElementDisplayed(session, general)).toBe(false)
    })

    it('takes what mobilecli says about the element over its size', async () => {
        const session = createSession()
        const { screen } = mockScreen(IOS_TREE)
        const general = await findElementId(session, 'accessibility id', 'com.apple.settings.general')

        const tree = structuredClone(IOS_TREE)
        tree[1].children![0].visible = false
        screen.tree = tree

        expect(await isElementDisplayed(session, general)).toBe(false)
    })

    it('says that an element that is gone is not displayed, and does not wait for it', async () => {
        const session = createSession()
        const { screen, fetchMock } = mockScreen(IOS_TREE)
        const general = await findElementId(session, 'accessibility id', 'com.apple.settings.general')
        fetchMock.mockClear()

        screen.tree = undefined

        expect(await isElementDisplayed(session, general)).toBe(false)
        expect(getMethods(fetchMock)).toEqual(['dump.ui'])
    })

    it('throws a no such element error for an id of another session', async () => {
        mockScreen(IOS_TREE)

        await expect(isElementDisplayed(createSession(), 'nope')).rejects.toThrow(expect.objectContaining({ name: 'no such element' }))
    })

    describe('an element that is scrolled away', () => {
        const PORTRAIT = { width: 402, height: 874, scale: 3 }
        const LANDSCAPE = { width: 874, height: 402, scale: 3 }

        /**
         * whether a field at this place is displayed, and the calls for it
         */
        async function isDisplayedAt (rect: Partial<typeof INPUT.rect>, screenSize = PORTRAIT, device = IOS_DEVICE) {
            const session = createSession(device)
            const fetchMock = mockServer({
                'device.dump.ui': () => ({ elements: [{ ...INPUT, label: 'text-input', rect: { ...INPUT.rect, ...rect } }] }),
                'device.info': () => ({ device: { ...device, screenSize } })
            })
            const input = await findElementId(session, 'accessibility id', 'text-input')
            fetchMock.mockClear()
            return { displayed: await isElementDisplayed(session, input), methods: getMethods(fetchMock) }
        }

        it('is not displayed on iOS, where it is in the UI tree', async () => {
            expect(await isDisplayedAt({ y: 1374 })).toEqual({ displayed: false, methods: ['dump.ui', 'info'] })
            expect(await isDisplayedAt({ y: 874 })).toEqual({ displayed: false, methods: ['dump.ui', 'info'] })
            expect(await isDisplayedAt({ x: -302 })).toEqual({ displayed: false, methods: ['dump.ui', 'info'] })
        })

        it('is displayed on iOS when a part of it is on the screen', async () => {
            expect((await isDisplayedAt({ y: 873 })).displayed).toBe(true)
        })

        it('is looked up with the size of the screen as the device is held now', async () => {
            expect((await isDisplayedAt({ x: 500 }, LANDSCAPE)).displayed).toBe(true)
            expect((await isDisplayedAt({ y: 500 }, LANDSCAPE)).displayed).toBe(false)
        })

        it('does not ask for the size for an element that is on the screen in both orientations', async () => {
            expect(await isDisplayedAt({ y: 204 })).toEqual({ displayed: true, methods: ['dump.ui'] })
        })

        it('is not in the UI tree of Android, so the driver does not look at the place', async () => {
            expect(await isDisplayedAt({ y: 5000 }, PORTRAIT, ANDROID_DEVICE)).toEqual({ displayed: true, methods: ['dump.ui'] })
        })
    })
})
