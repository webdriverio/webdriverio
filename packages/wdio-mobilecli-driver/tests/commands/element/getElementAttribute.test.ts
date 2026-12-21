import path from 'node:path'
import { describe, it, expect, vi, afterEach } from 'vitest'

import { getElementAttribute } from '../../../src/commands/element/getElementAttribute.js'
import type { TreeNode } from '../../../src/tree.js'
import { ANDROID_DEVICE, mockServer } from '../../__fixtures__/server.js'
import { createSession, findElementId, getMethods } from '../../__fixtures__/session.js'

vi.mock('@wdio/logger', () => import(path.join(process.cwd(), '__mocks__', '@wdio/logger')))

afterEach(() => {
    vi.unstubAllGlobals()
})

const rect = { x: 131, y: 1196, width: 122, height: 71 }

/**
 * A session on a screen with these elements, and the id of the first one.
 * `version` is what `server.info` says.
 */
async function onScreen (elements: TreeNode[], { android = false, version = '1.0.30', select = elements[0] } = {}) {
    const session = createSession(android ? ANDROID_DEVICE : undefined)
    const fetchMock = mockServer({
        'device.dump.ui': () => ({ elements }),
        'server.info': () => ({ name: 'mobilecli', version })
    })
    const using = android ? (select.label ? 'accessibility id' : 'class name') : 'accessibility id'
    const value = android ? (select.label ?? select.type) : (select.identifier ?? select.label)!
    const elementId = await findElementId(session, using, value, { justNow: true })
    fetchMock.mockClear()
    return { session, fetchMock, elementId, read: (name: string) => getElementAttribute(session, elementId, name) }
}

describe('getElementAttribute on Android', () => {
    const SWITCH: TreeNode = { type: 'android.widget.Switch', text: '', label: 'switch', clickable: true, rect }

    it('reads checked as UiAutomator2 does, with what the find saw', async () => {
        expect(await (await onScreen([{ ...SWITCH, checked: true }], { android: true })).read('checked')).toBe('true')

        const { read, fetchMock } = await onScreen([SWITCH], { android: true })
        expect(await read('checked')).toBe('false')
        expect(fetchMock).not.toHaveBeenCalled()
    })

    it('reads the states, the ids and the class, with their aliases', async () => {
        const { read } = await onScreen([{ ...SWITCH, enabled: false, selected: true, focused: true, identifier: 'com.example:id/toggle' }], { android: true })

        expect(await read('enabled')).toBe('false')
        expect(await read('selected')).toBe('true')
        expect(await read('focused')).toBe('true')
        expect(await read('clickable')).toBe('true')
        expect(await read('class')).toBe('android.widget.Switch')
        expect(await read('className')).toBe('android.widget.Switch')
        expect(await read('content-desc')).toBe('switch')
        expect(await read('contentDescription')).toBe('switch')
        expect(await read('resource-id')).toBe('com.example:id/toggle')
        expect(await read('resourceId')).toBe('com.example:id/toggle')
        expect(await read('bounds')).toBe('[131,1196][253,1267]')
    })

    it('returns the string "null" for a value that the element does not have, as UiAutomator2 does', async () => {
        const { read } = await onScreen([SWITCH], { android: true })

        expect(await read('resource-id')).toBe('null')
        expect(await read('hint')).toBe('null')
        expect(await (await onScreen([{ type: 'android.widget.TextView', text: 'Hello', rect }], { android: true })).read('content-desc')).toBe('null')
    })

    it('returns the hint as the text of an empty field, as UiAutomator2 does', async () => {
        const field: TreeNode = { type: 'android.widget.EditText', text: '', label: 'input-email', placeholder: 'Email', rect }

        const empty = await onScreen([field], { android: true })
        expect(await empty.read('text')).toBe('Email')
        expect(await empty.read('name')).toBe('Email')
        expect(await empty.read('hint')).toBe('Email')

        expect(await (await onScreen([{ ...field, text: 'me@example.com' }], { android: true })).read('text')).toBe('me@example.com')
        expect(await (await onScreen([SWITCH], { android: true })).read('text')).toBe('')
    })

    it('reads what newer mobilecli versions have, and asks the version once', async () => {
        const field: TreeNode = {
            type: 'android.widget.EditText', text: '', label: 'input-password', password: true, focusable: true,
            longClickable: true, package: 'com.wdiodemoapp', visible: false, rect
        }
        const { read, fetchMock } = await onScreen([field], { android: true, version: 'dev' })

        expect(await read('password')).toBe('true')
        expect(await read('focusable')).toBe('true')
        expect(await read('long-clickable')).toBe('true')
        expect(await read('longClickable')).toBe('true')
        expect(await read('scrollable')).toBe('false')
        expect(await read('checkable')).toBe('false')
        expect(await read('package')).toBe('com.wdiodemoapp')
        expect(await read('displayed')).toBe('false')
        expect(getMethods(fetchMock).filter((method) => method === 'server.info')).toHaveLength(1)
    })

    it('says that an element without visible: false is displayed', async () => {
        expect(await (await onScreen([SWITCH], { android: true, version: '1.0.31' })).read('displayed')).toBe('true')
    })

    it('fails for those with an older mobilecli, instead of returning a wrong "false"', async () => {
        const { read } = await onScreen([SWITCH], { android: true, version: '1.0.29' })

        await expect(read('password')).rejects.toThrow('The attribute "password" needs mobilecli 1.0.30 or later, the mobilecli server is 1.0.29.')
        expect(await read('checked')).toBe('false')
    })

    it('asks for the version again if the server did not answer the first time', async () => {
        const { read, session } = await onScreen([{ ...SWITCH, checkable: true }], { android: true })
        const call = vi.spyOn(session.rpc, 'call').mockRejectedValueOnce(new Error('Could not reach the mobilecli server'))

        await expect(read('checkable')).rejects.toThrow('Could not reach the mobilecli server')
        expect(await read('checkable')).toBe('true')
        expect(await read('checkable')).toBe('true')
        expect(call.mock.calls.filter(([method]) => method === 'server.info')).toHaveLength(2)
    })

    it('fails for an attribute that the UI tree does not have, without looking at the screen', async () => {
        const { read, fetchMock } = await onScreen([SWITCH], { android: true })

        await expect(read('selection-start')).rejects.toThrow('The attribute "selection-start" is not supported by @wdio/mobilecli-driver on Android: the UI tree of mobilecli does not have it.')
        await expect(read('value')).rejects.toThrow('The attribute "value" is not known on Android. Supported are: checkable, checked, class,')
        expect(fetchMock).not.toHaveBeenCalled()
    })
})

describe('getElementAttribute on iOS', () => {
    it('reads the type with its prefix, and the name, label and states', async () => {
        const { read } = await onScreen([{ type: 'Button', name: 'Forms', label: 'Forms', selected: true, rect: { x: 172, y: 796, width: 57, height: 42 } }])

        expect(await read('type')).toBe('XCUIElementTypeButton')
        expect(await read('name')).toBe('Forms')
        expect(await read('label')).toBe('Forms')
        expect(await read('selected')).toBe('true')
        expect(await read('enabled')).toBe('true')
        expect(await read('focused')).toBe('false')
        expect(await read('rect')).toBe('{"y":796,"x":172,"width":57,"height":42}')
    })

    it('returns null for a value that the element does not have, as XCUITest does', async () => {
        const { read } = await onScreen([{ type: 'Switch', identifier: 'switch', name: 'switch', value: '0', rect }])

        expect(await read('label')).toBeNull()
        expect(await read('placeholderValue')).toBeNull()
    })

    it('returns an empty label for a text field, as XCUITest does', async () => {
        const field: TreeNode = { type: 'TextField', identifier: 'input-email', name: 'input-email', placeholder: 'Email', rect }

        expect(await (await onScreen([field])).read('label')).toBe('')
        expect(await (await onScreen([{ ...field, type: 'SecureTextField' }])).read('label')).toBe('')
        expect(await (await onScreen([{ type: 'Button', label: '', identifier: 'forms-tab', name: 'forms-tab', rect }])).read('label')).toBeNull()
    })

    it('reads the value as XCUITest does', async () => {
        const text: TreeNode = { type: 'StaticText', label: 'Switch:', name: 'Switch:', rect }
        const field: TreeNode = { type: 'TextField', identifier: 'text-input', name: 'text-input', placeholder: 'Type something', rect }
        const tab: TreeNode = { type: 'Button', label: 'Home', name: 'Home', selected: true, rect }
        const link: TreeNode = { type: 'Link', label: 'WebdriverIO', name: 'WebdriverIO', value: '', rect }
        const toggle: TreeNode = { type: 'Switch', identifier: 'switch', name: 'switch', value: '1', rect }

        expect(await (await onScreen([text])).read('value')).toBe('Switch:')
        expect(await (await onScreen([field])).read('value')).toBe('Type something')
        expect(await (await onScreen([{ ...field, value: 'Hello' }])).read('value')).toBe('Hello')
        expect(await (await onScreen([tab])).read('value')).toBe('1')
        expect(await (await onScreen([{ ...tab, selected: undefined }])).read('value')).toBeNull()
        expect(await (await onScreen([link])).read('value')).toBeNull()
        expect(await (await onScreen([toggle])).read('value')).toBe('1')
        expect(await (await onScreen([toggle])).read('wdValue')).toBe('1')
    })

    it('says that an element is visible when it is on the screen', async () => {
        const onIt: TreeNode = { type: 'Button', label: 'Get Started', name: 'Get Started', rect: { x: 20, y: 500, width: 120, height: 40 } }

        expect(await (await onScreen([onIt])).read('visible')).toBe('true')
        expect(await (await onScreen([{ ...onIt, rect: { ...onIt.rect, y: 1200 } }])).read('visible')).toBe('false')
        expect(await (await onScreen([{ ...onIt, rect: { ...onIt.rect, width: 0 } }])).read('visible')).toBe('false')
    })

    it('fails for an attribute that the UI tree does not have, and for one that XCUITest does not know', async () => {
        const { read, fetchMock } = await onScreen([{ type: 'Switch', identifier: 'switch', name: 'switch', value: '1', rect }])

        await expect(read('hittable')).rejects.toThrow('The attribute "hittable" is not supported by @wdio/mobilecli-driver on iOS: the UI tree of mobilecli does not have it.')
        await expect(read('wdTraits')).rejects.toThrow('The attribute "wdTraits" is not supported')
        await expect(read('checked')).rejects.toThrow('The attribute "checked" is not known on iOS. Supported are: type, name, label, value,')
        expect(fetchMock).not.toHaveBeenCalled()
    })

    it('says that the element is stale if it is not on the screen anymore', async () => {
        const session = createSession()
        const screen = { elements: [{ type: 'Button', label: 'General', name: 'General', identifier: 'General', rect }] as TreeNode[] }
        mockServer({ 'device.dump.ui': () => screen })
        const general = await findElementId(session, 'accessibility id', 'General')

        screen.elements = []

        await expect(getElementAttribute(session, general, 'label')).rejects.toThrow(expect.objectContaining({ name: 'stale element reference' }))
    })
})
