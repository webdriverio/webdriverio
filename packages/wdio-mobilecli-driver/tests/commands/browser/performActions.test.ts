import path from 'node:path'
import { describe, it, expect, vi, afterEach } from 'vitest'

import { performActions } from '../../../src/commands/browser/performActions.js'
import { releaseActions } from '../../../src/commands/browser/releaseActions.js'
import { MIN_TOUCH_GAP, type ActionSource } from '../../../src/gestures.js'
import { IOS_DEVICE, getRequests, mockServer } from '../../__fixtures__/server.js'
import { IOS_TREE } from '../../__fixtures__/trees.js'
import { ELEMENT_KEY, NO_WAIT, createSession, findElementId, getMethods } from '../../__fixtures__/session.js'

vi.mock('@wdio/logger', () => import(path.join(process.cwd(), '__mocks__', '@wdio/logger')))

afterEach(() => {
    vi.useRealTimers()
    vi.unstubAllGlobals()
})

const mockGestures = (tree = IOS_TREE) => mockServer({
    'device.dump.ui': () => ({ elements: tree }),
    'device.info': () => ({ device: IOS_DEVICE }),
    'device.io.gesture': () => ({ status: 'ok' })
})

/**
 * the Settings app scrolled so far that the lower part of the button
 * General is under the screen (874 points high)
 */
const LOW_TREE = structuredClone(IOS_TREE)
Object.assign(LOW_TREE[1].children![0], { rect: { x: 16, y: 800, width: 370, height: 150 } })

const DISABLED_TREE = structuredClone(IOS_TREE)
Object.assign(DISABLED_TREE[1].children![0], { enabled: false })

const finger = (id: string, ...actions: ActionSource['actions'] & object): ActionSource => ({ type: 'pointer', id, actions })
const move = (x: number, y: number, duration = 0, origin?: 'viewport' | 'pointer' | Record<string, string>) => ({ type: 'pointerMove', x, y, duration, origin })
const pause = (duration: number) => ({ type: 'pause', duration })
const DOWN = { type: 'pointerDown', button: 0 }
const UP = { type: 'pointerUp', button: 0 }

/**
 * the actions that mobilecli gets for the actions of WebDriver
 */
async function play (...sources: ActionSource[]) {
    const fetchMock = mockGestures()
    expect(await performActions(createSession(), sources)).toBe(null)
    const [{ method, params }] = getRequests(fetchMock)
    expect(method).toBe('device.io.gesture')
    expect(params.deviceId).toBe(IOS_DEVICE.id)
    return params.actions
}

describe('performActions', () => {
    it('plays the swipe of WebdriverIO', async () => {
        expect(await play(finger('finger1', move(362, 520, 100), DOWN, pause(10), move(40, 520, 1500), UP))).toEqual([
            { type: 'pointerMove', x: 362, y: 520, button: 0 },
            { type: 'pointerDown', button: 0 },
            { type: 'pointerMove', x: 362, y: 520, duration: 10, button: 0 },
            { type: 'pointerMove', x: 40, y: 520, duration: 1500, button: 0 },
            { type: 'pointerUp', button: 0 }
        ])
    })

    it('holds the finger still for a pause after a move, as mobilecli would make the move slower', async () => {
        const actions = await play(finger('finger1', move(10, 10), DOWN, move(50, 60, 300), pause(500), UP))

        expect(actions.slice(2)).toEqual([
            { type: 'pointerMove', x: 50, y: 60, duration: 300, button: 0 },
            { type: 'pointerMove', x: 50, y: 60, duration: 500, button: 0 },
            { type: 'pointerUp', button: 0 }
        ])
    })

    it('makes a second finger of a pointer that goes down twice, which starts when the first has lifted', async () => {
        expect(await play(finger('finger1', move(10, 20), DOWN, pause(50), UP, pause(100), DOWN, pause(50), UP))).toEqual([
            { type: 'pointerMove', x: 10, y: 20, button: 0 },
            { type: 'pointerDown', button: 0 },
            { type: 'pointerMove', x: 10, y: 20, duration: 50, button: 0 },
            { type: 'pointerUp', button: 0 },
            { type: 'pause', duration: 150, button: 1 },
            { type: 'pointerMove', x: 10, y: 20, button: 1 },
            { type: 'pointerDown', button: 1 },
            { type: 'pointerMove', x: 10, y: 20, duration: 50, button: 1 },
            { type: 'pointerUp', button: 1 }
        ])
    })

    it('starts the second touch of a pointer 100 ms after the first lifted, as iOS takes it for a two-finger tap sooner', async () => {
        // the double click of WebdriverIO: down, up, pause 10, down, up
        expect(MIN_TOUCH_GAP).toBe(100)
        expect(await play(finger('finger1', move(10, 20), DOWN, UP, pause(10), DOWN, UP))).toEqual([
            { type: 'pointerMove', x: 10, y: 20, button: 0 },
            { type: 'pointerDown', button: 0 },
            { type: 'pointerUp', button: 0 },
            { type: 'pause', duration: 100, button: 1 },
            { type: 'pointerMove', x: 10, y: 20, button: 1 },
            { type: 'pointerDown', button: 1 },
            { type: 'pointerUp', button: 1 }
        ])
    })

    it('lets the other fingers wait for the second touch of a pointer', async () => {
        expect(await play(
            finger('finger1', move(10, 20), DOWN, UP, pause(30), DOWN, UP),
            finger('finger2', move(200, 100), DOWN, pause(0), pause(30), pause(0), UP)
        )).toEqual([
            { type: 'pointerMove', x: 10, y: 20, button: 0 },
            { type: 'pointerDown', button: 0 },
            { type: 'pointerUp', button: 0 },
            { type: 'pointerMove', x: 200, y: 100, button: 1 },
            { type: 'pointerDown', button: 1 },
            { type: 'pointerMove', x: 200, y: 100, duration: 30, button: 1 },
            { type: 'pointerMove', x: 200, y: 100, duration: 70, button: 1 },
            { type: 'pointerUp', button: 1 },
            { type: 'pause', duration: 100, button: 2 },
            { type: 'pointerMove', x: 10, y: 20, button: 2 },
            { type: 'pointerDown', button: 2 },
            { type: 'pointerUp', button: 2 }
        ])
    })

    it('plays two fingers at the same time, and lets the faster one wait for the other in a tick', async () => {
        expect(await play(
            finger('finger1', move(100, 100), DOWN, move(50, 100, 200), UP),
            finger('finger2', move(200, 100), DOWN, move(300, 100, 500), UP)
        )).toEqual([
            { type: 'pointerMove', x: 100, y: 100, button: 0 },
            { type: 'pointerDown', button: 0 },
            { type: 'pointerMove', x: 50, y: 100, duration: 200, button: 0 },
            { type: 'pointerMove', x: 50, y: 100, duration: 300, button: 0 },
            { type: 'pointerUp', button: 0 },
            { type: 'pointerMove', x: 200, y: 100, button: 1 },
            { type: 'pointerDown', button: 1 },
            { type: 'pointerMove', x: 300, y: 100, duration: 500, button: 1 },
            { type: 'pointerUp', button: 1 }
        ])
    })

    it('counts the pauses of a source without a pointer', async () => {
        const actions = await play(
            { type: 'none', id: 'wait', actions: [pause(0), pause(0), pause(250)] },
            finger('finger1', move(1, 2), DOWN, pause(0), UP)
        )

        expect(actions[2]).toEqual({ type: 'pointerMove', x: 1, y: 2, duration: 250, button: 0 })
    })

    it('moves from where the pointer is with the origin pointer, and rounds at the end', async () => {
        const actions = await play(finger('finger1', move(10.4, 10.4), DOWN, move(10.4, 0, 100, 'pointer'), UP))

        expect(actions[0]).toEqual({ type: 'pointerMove', x: 10, y: 10, button: 0 })
        expect(actions[2]).toEqual({ type: 'pointerMove', x: 21, y: 10, duration: 100, button: 0 })
    })

    it('moves to the middle of an element with an element as the origin, when it does not move', async () => {
        const session = createSession()
        const fetchMock = mockGestures()
        const general = await findElementId(session, 'accessibility id', 'com.apple.settings.general')
        fetchMock.mockClear()

        await performActions(session, [finger('finger1', move(5, -10, 0, { [ELEMENT_KEY]: general }), DOWN, UP)])

        expect(getMethods(fetchMock)).toEqual(['dump.ui', 'dump.ui', 'io.gesture'])
        /**
         * rect: { x: 16, y: 293, width: 370, height: 52 }
         */
        expect(getRequests(fetchMock)[2].params.actions[0]).toEqual({ type: 'pointerMove', x: 206, y: 309, button: 0 })
    })

    it('moves to the middle of the part of an element that is on the screen', async () => {
        const session = createSession()
        const fetchMock = mockGestures(LOW_TREE)
        const general = await findElementId(session, 'accessibility id', 'com.apple.settings.general')
        fetchMock.mockClear()

        await performActions(session, [finger('finger1', move(0, 0, 0, { [ELEMENT_KEY]: general }), DOWN, UP)])

        expect(getMethods(fetchMock)).toEqual(['dump.ui', 'dump.ui', 'info', 'io.gesture'])
        /**
         * x from 16 to 386, y from 800 to the bottom of the screen at 874
         */
        expect(getRequests(fetchMock)[3].params.actions[0]).toEqual({ type: 'pointerMove', x: 201, y: 837, button: 0 })
    })

    it('waits until an element is on the screen before it moves to it, on iOS, where the UI tree also has an element that is scrolled away', async () => {
        const session = createSession(undefined, NO_WAIT)
        const tree = structuredClone(IOS_TREE)
        Object.assign(tree[1].children![0], { rect: { x: 16, y: 900, width: 370, height: 52 } })
        const fetchMock = mockGestures(tree)
        const general = await findElementId(session, 'accessibility id', 'com.apple.settings.general')

        await expect(performActions(session, [finger('finger1', move(0, 0, 0, { [ELEMENT_KEY]: general }), DOWN, UP)]))
            .rejects.toThrow('element found but not on the screen')
        expect(getMethods(fetchMock)).not.toContain('io.gesture')
    })

    it('waits until an element is enabled before it moves to it, and fails when the time is up', async () => {
        const session = createSession(undefined, NO_WAIT)
        const fetchMock = mockGestures(DISABLED_TREE)
        const general = await findElementId(session, 'accessibility id', 'com.apple.settings.general')

        await expect(performActions(session, [finger('finger1', move(0, 0, 0, { [ELEMENT_KEY]: general }), DOWN, UP)]))
            .rejects.toThrow('element found but not enabled')
        expect(getMethods(fetchMock)).not.toContain('io.gesture')
    })

    it('skips the time before the first touch, and waits for the time after the last lift', async () => {
        const fetchMock = mockGestures()
        const timeout = vi.spyOn(globalThis, 'setTimeout')

        await performActions(createSession(), [finger('finger1', move(10, 10, 60), DOWN, pause(20), UP, pause(80))])

        const waits = timeout.mock.calls.map(([, ms]) => ms)
        timeout.mockRestore()
        expect(waits).toContain(80)
        expect(waits).not.toContain(60)
        expect(getRequests(fetchMock)[0].params.actions).toEqual([
            { type: 'pointerMove', x: 10, y: 10, button: 0 },
            { type: 'pointerDown', button: 0 },
            { type: 'pointerMove', x: 10, y: 10, duration: 20, button: 0 },
            { type: 'pointerUp', button: 0 }
        ])
    })

    it('forgets what it saw of the screen', async () => {
        const session = createSession()
        mockGestures()
        await findElementId(session, 'accessibility id', 'com.apple.settings.general', { justNow: true })
        expect(session.lastDump).toBeDefined()

        await performActions(session, [finger('finger1', move(1, 1), DOWN, UP)])

        expect(session.lastDump).toBeUndefined()
    })

    it('only waits if no finger touches the screen', async () => {
        const fetchMock = mockGestures()
        const timeout = vi.spyOn(globalThis, 'setTimeout')

        expect(await performActions(createSession(), [finger('finger1', move(1, 1, 100))])).toBe(null)
        const waits = timeout.mock.calls.map(([, ms]) => ms)
        timeout.mockRestore()
        expect(waits).toContain(100)
        expect(await performActions(createSession(), [])).toBe(null)
        expect(fetchMock).not.toHaveBeenCalled()
    })

    it.each([
        ['keys', [{ type: 'key', actions: [{ type: 'keyDown' }] }], 'Actions of the type "key" are not supported by @wdio/mobilecli-driver, only "pointer" is. To press keys, use browser.keys().'],
        ['a wheel', [{ type: 'wheel', actions: [] }], 'Actions of the type "wheel" are not supported by @wdio/mobilecli-driver, only "pointer" is.'],
        ['a mouse button', [finger('finger1', move(1, 1), { type: 'pointerDown', button: 2 }, UP)], 'The button 2 of a pointer is not supported by @wdio/mobilecli-driver: a finger on the screen has no buttons.'],
        ['a cancel', [finger('finger1', move(1, 1), DOWN, { type: 'pointerCancel' })], 'The pointer action "pointerCancel" is not supported by @wdio/mobilecli-driver.'],
        ['a finger that does not lift', [finger('finger1', move(1, 1), DOWN)], 'The actions end with a finger on the screen, which @wdio/mobilecli-driver does not support: end them with "up()".']
    ])('fails for %s, and sends nothing', async (_name, sources, message) => {
        const fetchMock = mockGestures()

        await expect(performActions(createSession(), sources as ActionSource[])).rejects.toThrow(message)
        expect(fetchMock).not.toHaveBeenCalled()
    })
})

describe('releaseActions', () => {
    it('has nothing to release', async () => {
        expect(await releaseActions()).toBe(null)
    })
})
