import path from 'node:path'
import { describe, it, expect, vi, afterEach } from 'vitest'

import { executeScript } from '../../../src/commands/browser/executeScript.js'
import { ANDROID_DEVICE, getRequests, mockServer } from '../../__fixtures__/server.js'
import { createSession, findElementId } from '../../__fixtures__/session.js'

vi.mock('@wdio/logger', () => import(path.join(process.cwd(), '__mocks__', '@wdio/logger')))

afterEach(() => {
    vi.unstubAllGlobals()
})

const MAP = [{ ref: '@e1', type: 'Map', identifier: 'map', label: 'map', rect: { x: 0, y: 200, width: 402, height: 400 } }]

const mockPinch = () => mockServer({
    'device.dump.ui': () => ({ elements: MAP }),
    'device.info': () => ({ device: ANDROID_DEVICE }),
    'device.io.gesture': () => ({ status: 'ok' })
})

/**
 * `in` for a pinch whose fingers hold still before they lift: 5 actions
 * each, `out` for one with 4
 */
const getPinchDirections = (fetchMock: ReturnType<typeof mockServer>) => getRequests(fetchMock)
    .filter(({ method }) => method === 'device.io.gesture')
    .map(({ params }) => (params.actions as unknown[]).length === 10 ? 'in' : 'out')

describe('executeScript', () => {
    it('runs mobile: pinch on iOS with the params of the first argument, and returns null', async () => {
        const session = createSession()
        const fetchMock = mockPinch()
        const elementId = await findElementId(session, 'accessibility id', 'map')

        expect(await executeScript(session, 'mobile: pinch', [{ elementId, scale: 0.5, velocity: 1 }])).toBe(null)
        expect(await executeScript(session, 'mobile:pinch', [{ elementId, scale: 2, velocity: 1 }])).toBe(null)

        expect(getPinchDirections(fetchMock)).toEqual(['in', 'out'])
    })

    it('runs mobile: pinchOpenGesture and mobile: pinchCloseGesture on Android', async () => {
        const session = createSession(ANDROID_DEVICE)
        const fetchMock = mockPinch()
        const elementId = await findElementId(session, 'accessibility id', 'map')

        await executeScript(session, 'mobile: pinchOpenGesture', [{ elementId, percent: 0.5 }])
        await executeScript(session, 'mobile: pinchCloseGesture', [{ elementId, percent: 0.5 }])

        expect(getPinchDirections(fetchMock)).toEqual(['out', 'in'])
    })

    it('does not run a script of the other platform, as Appium', async () => {
        await expect(executeScript(createSession(ANDROID_DEVICE), 'mobile: pinch', [{ scale: 2, velocity: 1 }]))
            .rejects.toThrow('The command "executeScript" with the script "mobile: pinch" is not supported by @wdio/mobilecli-driver. Supported on Android: "mobile: pinchOpenGesture", "mobile: pinchCloseGesture"')
        await expect(executeScript(createSession(), 'mobile: pinchOpenGesture', [{ percent: 0.5 }]))
            .rejects.toThrow('Supported on iOS: "mobile: pinch"')
    })

    it('says that other scripts and JavaScript are not supported', async () => {
        const session = createSession()

        await expect(executeScript(session, 'mobile: siriCommand', [{ text: 'Hello' }]))
            .rejects.toThrow('The command "executeScript" with the script "mobile: siriCommand" is not supported by @wdio/mobilecli-driver')
        await expect(executeScript(session, 'mobile: toString', []))
            .rejects.toThrow('with the script "mobile: toString" is not supported')
        await expect(executeScript(session, 'return document.title', []))
            .rejects.toThrow('The command "executeScript" with JavaScript is not supported by @wdio/mobilecli-driver')
    })

    it('needs the params as an object', async () => {
        await expect(executeScript(createSession(), 'mobile: pinch', ['fast']))
            .rejects.toThrow(new TypeError('The params of "mobile: pinch" must be an object'))
    })
})
