import fs from 'node:fs'
import path from 'node:path'
import { toFileUrl } from '@wdio/repo-utils'

/**
 * The support list of `@wdio/mobilecli-driver` (`src/support.ts`), the
 * source of the "Mobilecli engine (beta)" line on the API pages and of
 * the table on the "Supported Commands" page.
 */
export interface MobilecliSupport {
    SUPPORTED_PROTOCOL_COMMANDS: readonly string[]
    PROTOCOL_COMMAND_NOTES?: Readonly<Record<string, string>>
    SUPPORTED_COMMANDS: readonly {
        scope: string
        command: string
        usage?: string
        note?: string
    }[]
}

/**
 * what the API page of a command says about the Mobilecli engine
 */
export interface MobilecliCommandSupport {
    supported: boolean
    note?: string
}

/**
 * the protocols whose commands the driver implements or reports as not
 * supported
 */
const DRIVER_PROTOCOLS = ['webdriver', 'appium']

/**
 * the protocol that has the mobile commands, which get "not supported yet"
 * when the driver does not implement them
 */
const MOBILE_PROTOCOL = 'appium'

const MOBILE_PLATFORMS = ['ios', 'android']

export const MOBILECLI_COMMANDS_TABLE = '_mobilecli-commands.md'

/**
 * Read the support list from the source of the driver. Without the driver
 * in the repo the API pages have no Mobilecli line.
 */
export async function loadMobilecliSupport (rootDir: string): Promise<MobilecliSupport | undefined> {
    const supportFile = path.join(rootDir, 'packages', 'wdio-mobilecli-driver', 'src', 'support.ts')
    if (!fs.existsSync(supportFile)) {
        return undefined
    }
    return import(toFileUrl(supportFile)) as Promise<MobilecliSupport>
}

function findNote (support: MobilecliSupport, scope: string, command: string) {
    return support.SUPPORTED_COMMANDS.find((entry) => entry.scope === scope && entry.command === command)?.note
}

/**
 * The mobilecli line of a protocol command, on the page of its protocol.
 * A WebDriver or Appium command that the driver implements is supported.
 * An Appium command that it does not implement is not supported yet. The
 * commands of other protocols, and WebDriver commands that the driver does
 * not implement, have no line: they are about browsers.
 */
export function getProtocolCommandSupport (
    support: MobilecliSupport | undefined,
    protocol: string,
    command: string
): MobilecliCommandSupport | undefined {
    if (!support || !DRIVER_PROTOCOLS.includes(protocol)) {
        return undefined
    }
    if (support.SUPPORTED_PROTOCOL_COMMANDS.includes(command)) {
        return {
            supported: true,
            note: findNote(support, protocol, command) ?? support.PROTOCOL_COMMAND_NOTES?.[command]
        }
    }
    if (protocol === MOBILE_PROTOCOL) {
        return { supported: false }
    }
    return undefined
}

/**
 * The mobilecli line of a WebdriverIO command. A command on the support
 * list is supported. A mobile command, or a command with support for iOS
 * or Android, that is not on the list is not supported yet. Other commands
 * have no line.
 */
export function getWdioCommandSupport (
    support: MobilecliSupport | undefined,
    scope: string,
    command: string,
    platforms: string[] | undefined
): MobilecliCommandSupport | undefined {
    if (!support) {
        return undefined
    }
    if (support.SUPPORTED_COMMANDS.some((entry) => entry.scope === scope && entry.command === command)) {
        return { supported: true, note: findNote(support, scope, command) }
    }
    if (scope === 'mobile' || (platforms || []).some((platform) => MOBILE_PLATFORMS.includes(platform))) {
        return { supported: false }
    }
    return undefined
}

/**
 * A GFM table cell: a pipe is escaped, unless the note escaped it already,
 * and line breaks are not allowed. Other backslashes stay as they are: the
 * notes are Markdown, and a doubled backslash would show in a code span.
 */
const cell = (value = '') => value.replace(/\\?\|/g, '\\|').replace(/\r?\n/g, ' ').trim()

/**
 * The table of supported commands, as the "Supported Commands" page shows
 * it. The page imports the file. It is a page of its own as well, as every
 * Markdown file in `website/docs`, so it is unlisted.
 */
export function renderMobilecliCommandsTable (support: MobilecliSupport) {
    const rows = support.SUPPORTED_COMMANDS.map(({ scope, command, usage, note }) => {
        const isProtocol = DRIVER_PROTOCOLS.includes(scope)
        const shown = usage ?? (scope === 'element' ? `$(selector).${command}()` : `browser.${command}()`)
        const link = isProtocol
            ? `/docs/api/${scope}#${command.toLowerCase()}`
            : `/docs/api/${scope}/${command}`
        return `| [\`${shown}\`](${link}) | ${cell(note)} |`
    })

    return [
        '---',
        'unlisted: true',
        'custom_edit_url: https://github.com/webdriverio/webdriverio/edit/main/packages/wdio-mobilecli-driver/src/support.ts',
        '---',
        '',
        '{/* Generated from packages/wdio-mobilecli-driver/src/support.ts by infra/docs. Do not edit. */}',
        '',
        '| Command | Notes |',
        '|---|---|',
        ...rows,
        ''
    ].join('\n')
}

export function generateMobilecliCommandsTable (support: MobilecliSupport | undefined, rootDir: string) {
    if (!support) {
        return
    }
    const output = path.join(rootDir, 'website', 'docs', MOBILECLI_COMMANDS_TABLE)
    fs.writeFileSync(output, renderMobilecliCommandsTable(support), 'utf-8')
    console.log(`Generated the Mobilecli commands table - ${output}`)
}
