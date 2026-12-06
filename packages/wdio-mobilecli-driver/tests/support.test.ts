import path from 'node:path'
import { describe, it, expect, vi } from 'vitest'

import { BROWSER_COMMANDS, ELEMENT_COMMANDS, getApiCommands } from '../src/commands/index.js'
import { PROTOCOL_COMMAND_NOTES, SUPPORTED_COMMANDS, SUPPORTED_PROTOCOL_COMMANDS } from '../src/support.js'
import type { Session } from '../src/types.js'

vi.mock('@wdio/logger', () => import(path.join(process.cwd(), '__mocks__', '@wdio/logger')))

describe('support list for the docs', () => {
    it('lists the protocol commands that the driver implements', () => {
        expect([...SUPPORTED_PROTOCOL_COMMANDS].sort())
            .toEqual(Object.keys({ ...BROWSER_COMMANDS, ...ELEMENT_COMMANDS }).sort())
    })

    it('only lists protocol commands as supported commands that the driver implements', () => {
        const protocolCommands = SUPPORTED_COMMANDS
            .filter(({ scope }) => scope === 'webdriver' || scope === 'appium')
            .map(({ command }) => command)
        expect(protocolCommands.length).toBeGreaterThan(0)
        for (const command of protocolCommands) {
            expect(SUPPORTED_PROTOCOL_COMMANDS).toContain(command)
        }
    })

    it('only has protocol notes for protocol commands that the driver implements', () => {
        for (const command of Object.keys(PROTOCOL_COMMAND_NOTES)) {
            expect(SUPPORTED_PROTOCOL_COMMANDS).toContain(command)
        }
    })

    it('lists the WebdriverIO commands that the driver replaces', () => {
        const commands = SUPPORTED_COMMANDS.map(({ command }) => command)
        for (const command of Object.keys(getApiCommands({} as Session))) {
            expect(commands).toContain(command)
        }
    })

    it('lists every command once', () => {
        const keys = SUPPORTED_COMMANDS.map(({ scope, command }) => `${scope}/${command}`)
        expect(new Set(keys).size).toBe(keys.length)
    })
})
