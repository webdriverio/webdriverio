import path from 'node:path'
import { describe, it, expect, vi, afterEach } from 'vitest'
import { UNICODE_CHARACTERS as KEY } from '@wdio/utils'

import { keys } from '../../../src/commands/mobile/keys.js'
import { ANDROID_DEVICE, IOS_DEVICE, getRequests, mockServer } from '../../__fixtures__/server.js'
import { createSession } from '../../__fixtures__/session.js'

vi.mock('@wdio/logger', () => import(path.join(process.cwd(), '__mocks__', '@wdio/logger')))

afterEach(() => {
    vi.useRealTimers()
    vi.unstubAllGlobals()
})

const NOT_A_MAC = { options: { hostname: 'grid.example.com' } }
const A_MAC = { capabilities: { platformName: 'macOS' } }

const mockKeys = () => mockServer({
    'device.io.text': () => ({ status: 'ok' }),
    'device.io.keys': () => ({ status: 'ok' })
})

/**
 * what mobilecli gets for `browser.keys(value)`, without the device id
 */
async function send (value: unknown, { device = IOS_DEVICE, browser = NOT_A_MAC }: { device?: typeof IOS_DEVICE, browser?: object } = {}) {
    const fetchMock = mockKeys()
    await keys(createSession(device), value, browser)
    return getRequests(fetchMock).map(({ method, params: { deviceId, ...params } }) => {
        expect(deviceId).toBe(device.id)
        return [method.replace('device.io.', ''), params]
    })
}

describe('keys', () => {
    it('types text with one device.io.text, as setValue() types', async () => {
        expect(await send('Hello wörld 👍🏽')).toEqual([['text', { text: 'Hello wörld 👍🏽' }]])
    })

    it('presses the keys of WebDriver with device.io.keys, also by their name as WebdriverIO takes it', async () => {
        expect(await send([
            KEY.Backspace, KEY.Tab, KEY.Escape, KEY.Delete, KEY.Home, KEY.End, KEY.PageUp, KEY.PageDown,
            KEY.ArrowLeft, KEY.ArrowUp, KEY.ArrowRight, KEY.ArrowDown, KEY.F1, KEY.F12, 'Enter', 'Return'
        ])).toEqual([['keys', { keys: [
            'backspace', 'tab', 'escape', 'forwarddelete', 'home', 'end', 'pageup', 'pagedown',
            'left', 'up', 'right', 'down', 'f1', 'f12', 'return', 'enter'
        ] }]])
    })

    it('sends text and keys in the order of the value, with as few calls as it can', async () => {
        expect(await send(['ab', 'c', KEY.Tab, KEY.Tab, 'd'])).toEqual([
            ['text', { text: 'abc' }],
            ['keys', { keys: ['tab', 'tab'] }],
            ['text', { text: 'd' }]
        ])
    })

    it('types the characters of the space, semicolon, equals and numpad keys, as Appium does', async () => {
        expect(await send([KEY['Numpad 1'], KEY['Numpad 0'], KEY.Add, KEY.Decimal, KEY.Semicolon, KEY.Equals, 'Space'])).toEqual([
            ['text', { text: '10+.;= ' }]
        ])
    })

    it('holds a modifier for every key after it, as WebdriverIO presses all keys down before it lets them go', async () => {
        expect(await send([KEY.Control, 'a', 'c', KEY.ArrowLeft])).toEqual([['keys', { keys: ['ctrl+a', 'ctrl+c', 'ctrl+left'] }]])
        expect(await send([KEY.Control, KEY.Shift, KEY.Alt, KEY.Command, 'Z'])).toEqual([['keys', { keys: ['ctrl+shift+alt+cmd+z'] }]])
        expect(await send([KEY.Control, ' '])).toEqual([['keys', { keys: ['ctrl+space'] }]])
    })

    it('lets all modifiers go with the NULL key, as Appium does on Android', async () => {
        expect(await send([KEY.Control, 'a', KEY.NULL, 'b'])).toEqual([
            ['keys', { keys: ['ctrl+a'] }],
            ['text', { text: 'b' }]
        ])
    })

    it('types capitals with only shift held, and presses shift with a key that is not a character', async () => {
        expect(await send([KEY.Shift, 'hello', KEY.ArrowLeft])).toEqual([
            ['text', { text: 'HELLO' }],
            ['keys', { keys: ['shift+left'] }]
        ])
    })

    it('types the shifted character of a digit or punctuation with only shift held, as on a US keyboard of the WebDriver spec', async () => {
        expect(await send([KEY.Shift, '1;/', KEY.Semicolon, KEY.Equals, 'é'])).toEqual([['text', { text: '!:?:+É' }]])
        expect(await send([KEY.Shift, '`1234567890-=[]\\;\',./'])).toEqual([['text', { text: '~!@#$%^&*()_+{}|:"<>?' }]])
    })

    it('types the digits of the numpad with shift held, and the characters that have no shifted one', async () => {
        expect(await send([KEY.Shift, KEY['Numpad 1'], KEY.Add, '€'])).toEqual([['text', { text: '1+€' }]])
    })

    it('presses Command for Key.Ctrl on a Mac and Control elsewhere, as the key actions of WebdriverIO do', async () => {
        expect(await send(['WDIO_CONTROL', 'a'], { browser: A_MAC })).toEqual([['keys', { keys: ['cmd+a'] }]])
        expect(await send(['WDIO_CONTROL', 'a'], { browser: NOT_A_MAC })).toEqual([['keys', { keys: ['ctrl+a'] }]])
    })

    it('clears the field with the Clear key on iOS', async () => {
        expect(await send([KEY.Clear])).toEqual([['keys', { keys: ['clear'] }]])
    })

    it('presses any character with a modifier on iOS', async () => {
        expect(await send([KEY.Control, '!'])).toEqual([['keys', { keys: ['ctrl+!'] }]])
    })

    it('does nothing for an empty value', async () => {
        expect(await send('')).toEqual([])
        expect(await send([])).toEqual([])
    })

    it.each([
        ['a key that mobilecli does not have', ['abc', KEY.Insert], IOS_DEVICE, 'The key "Insert" is not supported by @wdio/mobilecli-driver.'],
        ['Help', [KEY.Help], IOS_DEVICE, 'The key "Help" is not supported by @wdio/mobilecli-driver.'],
        ['Clear on Android', ['abc', KEY.Clear], ANDROID_DEVICE, 'The key "Clear" is not supported by @wdio/mobilecli-driver on Android.'],
        ['Clear with a modifier', [KEY.Shift, KEY.Clear], IOS_DEVICE, 'The key "Clear" is not supported by @wdio/mobilecli-driver with a modifier.'],
        ['a sign with a modifier on Android', ['abc', KEY.Control, '!'], ANDROID_DEVICE, 'The key "!" together with ctrl is not supported by @wdio/mobilecli-driver on Android: only a to z and 0 to 9 can be pressed with a modifier.'],
        ['a value that is not text', 5, IOS_DEVICE, '"keys" command requires a string or array of strings as parameter'],
        ['a key that is not text', ['abc', 5], IOS_DEVICE, 'Invalid type for key input: "number", expected a string!']
    ])('fails for %s, and types nothing', async (_name, value, device, message) => {
        const fetchMock = mockKeys()

        await expect(keys(createSession(device), value, NOT_A_MAC)).rejects.toThrow(message)
        expect(fetchMock).not.toHaveBeenCalled()
    })

    it('presses a to z, 0 to 9 and space with a modifier on Android', async () => {
        expect(await send([KEY.Control, 'a', '7', ' '], { device: ANDROID_DEVICE })).toEqual([['keys', { keys: ['ctrl+a', 'ctrl+7', 'ctrl+space'] }]])
    })
})
