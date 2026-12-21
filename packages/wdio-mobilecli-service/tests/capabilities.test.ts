import { describe, it, expect } from 'vitest'
import type { Capabilities } from '@wdio/types'

import { findTargets, isMobilecliCapability, listSessions, setConnection } from '../src/capabilities.js'

const isDriver = (protocol?: string) => protocol === '@wdio/mobilecli-driver'

describe('listSessions', () => {
    it('lists single sessions with the protocol of the config', () => {
        const caps = [{ platformName: 'Android' }, { browserName: 'chrome' }]
        const sessions = listSessions(caps as Capabilities.TestrunnerCapabilities, '@wdio/mobilecli-driver')

        expect(sessions).toHaveLength(2)
        expect(sessions[0]).toEqual({
            capabilities: caps[0],
            options: caps[0],
            automationProtocol: '@wdio/mobilecli-driver',
            isMultiRemoteInstance: false
        })
        expect(sessions[0].options).toBe(caps[0])
    })

    it('reads alwaysMatch, where the testrunner reads the connection options', () => {
        const alwaysMatch = { platformName: 'iOS', 'mobilecli:udid': 'abc' }
        const [session] = listSessions([{ alwaysMatch, firstMatch: [] }] as unknown as Capabilities.TestrunnerCapabilities)

        expect(session.capabilities).toBe(alwaysMatch)
        expect(session.options).toBe(alwaysMatch)
    })

    it('lists the instances of a multi-remote session with their own protocol', () => {
        const caps = {
            phone: { automationProtocol: '@wdio/mobilecli-driver', capabilities: { platformName: 'Android' } },
            web: { capabilities: { browserName: 'chrome' } }
        }
        const sessions = listSessions(caps as unknown as Capabilities.TestrunnerCapabilities, 'webdriver')

        expect(sessions.map((session) => session.automationProtocol)).toEqual(['@wdio/mobilecli-driver', 'webdriver'])
        expect(sessions[0].options).toBe(caps.phone)
        expect(sessions[0].capabilities).toBe(caps.phone.capabilities)
        expect(sessions.every((session) => session.isMultiRemoteInstance)).toBe(true)
    })

    it('lists the instances of parallel multi-remote sessions', () => {
        const caps = [
            { a: { capabilities: { platformName: 'Android' } }, b: { capabilities: { platformName: 'iOS' } } },
            { c: { capabilities: { alwaysMatch: { platformName: 'iOS' } } } }
        ]
        const sessions = listSessions(caps as unknown as Capabilities.TestrunnerCapabilities)

        expect(sessions.map((session) => session.capabilities.platformName)).toEqual(['Android', 'iOS', 'iOS'])
        expect(sessions.every((session) => session.isMultiRemoteInstance)).toBe(true)
    })
})

describe('isMobilecliCapability', () => {
    it('is true for a capability with the mobilecli prefix, whatever the protocol', () => {
        expect(isMobilecliCapability({ 'mobilecli:udid': 'abc' }, 'webdriver')).toBe(true)
    })

    it('is true for a mobile capability without a protocol, a browser or Appium', () => {
        expect(isMobilecliCapability({ platformName: 'Android' })).toBe(true)
    })

    it('is false for a browser, an Appium capability, or a protocol that the user chose', () => {
        expect(isMobilecliCapability({ browserName: 'chrome' })).toBe(false)
        expect(isMobilecliCapability({ platformName: 'Android', 'appium:automationName': 'UiAutomator2' })).toBe(false)
        expect(isMobilecliCapability({ platformName: 'Android' }, 'webdriver')).toBe(false)
    })
})

describe('findTargets', () => {
    it('takes the sessions on the driver and the ones meant for mobilecli', () => {
        const sessions = listSessions([
            { platformName: 'Android' },
            { browserName: 'chrome' },
            { platformName: 'iOS', 'appium:automationName': 'XCUITest' }
        ] as Capabilities.TestrunnerCapabilities, '@wdio/mobilecli-driver')

        // with the driver as protocol, every session runs on mobilecli
        expect(findTargets(sessions, isDriver)).toHaveLength(3)
    })

    it('leaves out sessions on a device cloud', () => {
        const sessions = listSessions([
            { platformName: 'Android', 'bstack:options': {} },
            { platformName: 'iOS', 'sauce:options': {} },
            { platformName: 'Android' }
        ] as Capabilities.TestrunnerCapabilities, '@wdio/mobilecli-driver')

        expect(findTargets(sessions, isDriver).map((target) => target.capabilities.platformName)).toEqual(['Android'])
    })

    it('finds the mobilecli sessions of a mixed run without a protocol', () => {
        const sessions = listSessions([
            { 'mobilecli:udid': 'emulator-5554' },
            { browserName: 'chrome' },
            { 'appium:udid': 'emulator-5556' }
        ] as Capabilities.TestrunnerCapabilities)

        expect(findTargets(sessions, isDriver).map((target) => target.capabilities)).toEqual([{ 'mobilecli:udid': 'emulator-5554' }])
    })
})

describe('setConnection', () => {
    it('points a session to the server of the service', () => {
        const caps = { platformName: 'Android' }
        const [target] = listSessions([caps] as Capabilities.TestrunnerCapabilities)

        setConnection(target, '127.0.0.1', 12001)

        expect(caps).toEqual({ platformName: 'Android', protocol: 'http', hostname: '127.0.0.1', port: 12001, path: '/' })
    })

    it('keeps the connection options that the user set', () => {
        const caps = { platformName: 'Android', hostname: 'device-lab', port: 4000 }
        const [target] = listSessions([caps] as Capabilities.TestrunnerCapabilities)

        setConnection(target, '127.0.0.1', 12001)

        expect(caps).toEqual({ platformName: 'Android', protocol: 'http', hostname: 'device-lab', port: 4000, path: '/' })
    })

    it('sets the options of a multi-remote instance, next to its capabilities', () => {
        const instance = { capabilities: { platformName: 'iOS' } }
        const [target] = listSessions({ phone: instance } as unknown as Capabilities.TestrunnerCapabilities)

        setConnection(target, '127.0.0.1', 12000)

        expect(instance).toEqual({ capabilities: { platformName: 'iOS' }, protocol: 'http', hostname: '127.0.0.1', port: 12000, path: '/' })
    })
})
