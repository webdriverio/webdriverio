import fs from 'node:fs'
import path from 'node:path'
import url from 'node:url'
import { describe, expect, it } from 'vitest'
import { Eta } from 'eta'
import { getRootDir } from '@wdio/repo-utils'
import { PROTOCOLS } from '@wdio/repo-utils/protocols'

import {
    loadMobilecliSupport, getProtocolCommandSupport, getWdioCommandSupport,
    renderMobilecliCommandsTable, type MobilecliSupport
} from '../src/mobilecliDocs.js'

const __dirname = path.dirname(url.fileURLToPath(import.meta.url))
const eta = new Eta({ views: path.join(__dirname, '..', 'src', 'templates'), autoEscape: false })

const SUPPORT: MobilecliSupport = {
    SUPPORTED_PROTOCOL_COMMANDS: ['elementClick', 'hideKeyboard', 'getPageSource', 'getElementProperty'],
    PROTOCOL_COMMAND_NOTES: { getElementProperty: 'Only the property `value`.' },
    SUPPORTED_COMMANDS: [
        { scope: 'browser', command: '$', usage: '$(selector)', note: 'Accessibility id.' },
        { scope: 'element', command: 'click', note: 'A tap | no options.' },
        { scope: 'element', command: 'clearValue' },
        { scope: 'appium', command: 'hideKeyboard', note: 'Takes no strategy.' },
        { scope: 'webdriver', command: 'getPageSource' }
    ]
}

describe('getProtocolCommandSupport', () => {
    it('marks a WebDriver or Appium command that the driver implements as supported, with its note', () => {
        expect(getProtocolCommandSupport(SUPPORT, 'webdriver', 'elementClick')).toEqual({ supported: true, note: undefined })
        expect(getProtocolCommandSupport(SUPPORT, 'appium', 'hideKeyboard')).toEqual({ supported: true, note: 'Takes no strategy.' })
    })

    it('adds the protocol note of a command that is not in the table of supported commands', () => {
        expect(getProtocolCommandSupport(SUPPORT, 'webdriver', 'getElementProperty'))
            .toEqual({ supported: true, note: 'Only the property `value`.' })
    })

    it('marks an Appium command that the driver does not implement as not supported yet', () => {
        expect(getProtocolCommandSupport(SUPPORT, 'appium', 'lock')).toEqual({ supported: false })
    })

    it('says nothing about a WebDriver command that the driver does not implement, or about other protocols', () => {
        expect(getProtocolCommandSupport(SUPPORT, 'webdriver', 'navigateTo')).toBeUndefined()
        expect(getProtocolCommandSupport(SUPPORT, 'chromium', 'elementClick')).toBeUndefined()
    })

    it('says nothing without a support list', () => {
        expect(getProtocolCommandSupport(undefined, 'appium', 'hideKeyboard')).toBeUndefined()
    })
})

describe('getWdioCommandSupport', () => {
    it('marks a command on the list as supported, with its note', () => {
        expect(getWdioCommandSupport(SUPPORT, 'element', 'click', undefined)).toEqual({ supported: true, note: 'A tap | no options.' })
        expect(getWdioCommandSupport(SUPPORT, 'element', 'clearValue', undefined)).toEqual({ supported: true, note: undefined })
    })

    it('marks a mobile command, or one that supports iOS or Android, that is not on the list as not supported yet', () => {
        expect(getWdioCommandSupport(SUPPORT, 'mobile', 'swipe', ['ios', 'android'])).toEqual({ supported: false })
        expect(getWdioCommandSupport(SUPPORT, 'element', 'longPress', ['android'])).toEqual({ supported: false })
    })

    it('says nothing about other commands', () => {
        expect(getWdioCommandSupport(SUPPORT, 'browser', 'url', undefined)).toBeUndefined()
        expect(getWdioCommandSupport(undefined, 'element', 'click', undefined)).toBeUndefined()
    })

    it('matches the scope as well as the name', () => {
        expect(getWdioCommandSupport(SUPPORT, 'element', '$', undefined)).toBeUndefined()
    })
})

describe('renderMobilecliCommandsTable', () => {
    const table = renderMobilecliCommandsTable(SUPPORT)

    it('is an unlisted page', () => {
        expect(table.startsWith('---\nunlisted: true\n')).toBe(true)
    })

    it('links every command to its API page and shows how a test calls it', () => {
        expect(table).toContain('| [`$(selector)`](/docs/api/browser/$) | Accessibility id. |')
        expect(table).toContain('| [`$(selector).click()`](/docs/api/element/click) | A tap \\| no options. |')
        expect(table).toContain('| [`$(selector).clearValue()`](/docs/api/element/clearValue) |  |')
        expect(table).toContain('| [`browser.hideKeyboard()`](/docs/api/appium#hidekeyboard) | Takes no strategy. |')
        expect(table).toContain('| [`browser.getPageSource()`](/docs/api/webdriver#getpagesource) |  |')
    })

    it('escapes a pipe in a note once, also when the note escapes it already', () => {
        const escaped = renderMobilecliCommandsTable({
            SUPPORTED_PROTOCOL_COMMANDS: [],
            SUPPORTED_COMMANDS: [{ scope: 'element', command: 'setValue', note: '`string \\| number`, not `a | b`.' }]
        })
        expect(escaped).toContain('| `string \\| number`, not `a \\| b`. |')
    })
})

describe('Support section of the API page template', () => {
    const render = (data: Record<string, unknown>) => eta.render('./template', {
        command: 'click',
        description: 'Click an element.',
        paramTags: [],
        examples: [],
        exampleReferences: [],
        throwsTags: [],
        isSkipUsage: true,
        hasDocusaurusHeader: true,
        path,
        ...data
    })

    it('adds a Support section with the Mobilecli line to a command without platform support', () => {
        const page = render({ mobilecli: { supported: true, note: 'A tap in the middle.' } })
        expect(page).toContain('## Support')
        expect(page).toContain('**[Mobilecli engine](/docs/mobile-testing/mobilecli/commands) (beta):** supported. A tap in the middle.')
    })

    it('adds the line after the platforms of a mobile command', () => {
        const page = render({ support: ['ios', 'android'], mobilecli: { supported: false } })
        expect(page.indexOf('**Supported platforms:** iOS, Android')).toBeLessThan(page.indexOf('**[Mobilecli engine]'))
        expect(page).toContain('(beta):** not supported yet. Run tests that use this command with [Appium](/docs/appium).')
    })

    it('ends the line with a blank line, so the --- after a command on a protocol page is not read as a heading', () => {
        const page = render({ hasDocusaurusHeader: false, hasHeader: true, mobilecli: { supported: true } })
        expect(page).toMatch(/\(beta\):\*\* supported\.\n\n/)
    })

    it('has no Support section without platform support or a Mobilecli line', () => {
        expect(render({})).not.toContain('Support')
    })
})

describe('support list of @wdio/mobilecli-driver', async () => {
    const rootDir = getRootDir()
    const support = await loadMobilecliSupport(rootDir)

    it('is read from the driver', () => {
        expect(support?.SUPPORTED_COMMANDS.length).toBeGreaterThan(0)
    })

    it('only lists commands that have an API page', () => {
        const protocolCommands = (protocol: keyof typeof PROTOCOLS) => new Set(
            Object.values(PROTOCOLS[protocol]).flatMap((methods) => Object.values(methods).map((endpoint) => endpoint.command))
        )
        for (const { scope, command } of support!.SUPPORTED_COMMANDS) {
            const exists = scope === 'webdriver' || scope === 'appium'
                ? protocolCommands(scope).has(command)
                : fs.existsSync(path.join(rootDir, 'packages', 'webdriverio', 'src', 'commands', scope, `${command}.ts`))
            expect(exists, `${scope}/${command} has no API page`).toBe(true)
        }
    })
})
