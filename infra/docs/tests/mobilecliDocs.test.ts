import path from 'node:path'
import url from 'node:url'
import { describe, expect, it } from 'vitest'
import { Eta } from 'eta'

import {
    MOBILECLI_DOCS_CONFIG, getProtocolCommandSupport, getWdioCommandSupport,
    transformMobilecliPage, type MobilecliSupport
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

describe('transformMobilecliPage', () => {
    const page = (body: string) => `---\nid: commands\ntitle: Supported Commands\n---\n\n${body}\n`
    const transform = (body: string) => transformMobilecliPage(page(body), 'commands.md')

    it('adds the address of the source in the driver repo to the front matter', () => {
        expect(transform('Text')).toMatch(
            /^---\ncustom_edit_url: https:\/\/github\.com\/webdriverio\/driver\/edit\/main\/packages\/mobilecli-driver\/docs\/commands\.md\nid: commands\n/
        )
    })

    it('fails for a page without front matter', () => {
        expect(() => transformMobilecliPage('# Commands', 'commands.md')).toThrow('commands.md of webdriverio/driver has no front matter')
    })

    it('turns a link to another page of the driver docs into its address on this site', () => {
        expect(transform('See [Selectors](./writing-tests.md#selectors) and [Waiting](./waiting.md).'))
            .toContain('See [Selectors](/docs/mobile-testing/mobilecli/writing-tests#selectors) and [Waiting](/docs/mobile-testing/mobilecli/waiting).')
        expect(transform('[Quick start](./mobilecli.md#quick-start), [the engine](./mobilecli.md)'))
            .toContain('[Quick start](/docs/mobile-testing/mobilecli#quick-start), [the engine](/docs/mobile-testing/mobilecli)')
    })

    it('leaves a link to a file that is not a page as it is', () => {
        expect(transform('[other](./other.md)')).toContain('[other](./other.md)')
    })

    it('makes a link to this site an internal link', () => {
        expect(transform('[`click()`](https://webdriver.io/docs/api/element/click), [Appium](https://webdriver.io/docs/appium)'))
            .toContain('[`click()`](/docs/api/element/click), [Appium](/docs/appium)')
        expect(transform('[mobilecli](https://github.com/mobile-next/mobilecli)')).toContain('[mobilecli](https://github.com/mobile-next/mobilecli)')
    })

    it('leaves out the marker lines of the generated table', () => {
        const result = transform([
            '## Supported',
            '',
            '<!-- supported-commands:start, generated from src/support.ts with "pnpm run docs:generate" -->',
            '',
            '| Command | Notes |',
            '|---|---|',
            '',
            '<!-- supported-commands:end -->',
            '',
            'After'
        ].join('\n'))
        expect(result).not.toContain('supported-commands')
        expect(result).toContain('## Supported\n\n| Command | Notes |\n|---|---|\n\nAfter')
    })

    it('knows the pages that the sidebar lists', () => {
        expect(MOBILECLI_DOCS_CONFIG.pages.map((file) => file.replace('.md', ''))).toEqual([
            'configuration', 'writing-tests', 'waiting', 'commands', 'coming-from-mobilewright'
        ])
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
