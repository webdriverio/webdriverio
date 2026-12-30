import fs from 'node:fs/promises'
import path from 'node:path'
import { downloadFromGitHub, getRootDir } from '@wdio/repo-utils'

/**
 * The Mobilecli engine (`@wdio/mobilecli-driver`) and its docs live in
 * `webdriverio/driver`. The pages and the support list are read from that
 * repo at `docsSha`, as the docs of the desktop services are read from
 * `webdriverio/desktop-mobile`. Move `docsSha` to the release commit with
 * every release of the driver.
 */
export const MOBILECLI_DOCS_CONFIG = {
    githubRepo: 'webdriverio/driver',
    docsSha: '4e3d714dc386bdfa32166be95d7125cf15007692',
    docsSourceDir: 'packages/mobilecli-driver/docs',
    websiteDocsPath: ['website', 'docs', 'mobile-testing'],
    publishedUrl: '/docs/mobile-testing/mobilecli',
    supportFile: 'support.json',
    /**
     * the page that `publishedUrl` shows, the other pages are below it
     */
    mainPage: 'mobilecli.md',
    pages: ['configuration.md', 'writing-tests.md', 'waiting.md', 'commands.md', 'coming-from-mobilewright.md']
}

const WEBSITE = 'https://webdriver.io'

/**
 * The support list of `@wdio/mobilecli-driver` (`docs/support.json`, made
 * from its `src/support.ts`), the source of the "Mobilecli engine (beta)"
 * line on the API pages.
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

function download (file: string, config = MOBILECLI_DOCS_CONFIG) {
    return downloadFromGitHub(`https://raw.githubusercontent.com/${config.githubRepo}`, config.docsSha, `${config.docsSourceDir}/${file}`)
}

/**
 * Read the support list of the driver.
 */
export async function loadMobilecliSupport (config = MOBILECLI_DOCS_CONFIG): Promise<MobilecliSupport> {
    const raw = await download(config.supportFile, config)
    try {
        return JSON.parse(raw) as MobilecliSupport
    } catch {
        throw new Error(`Could not read ${config.supportFile} of ${config.githubRepo} at ${config.docsSha}: ${raw.slice(0, 100)}`)
    }
}

/**
 * A page of the driver repo as a page of this site:
 * - a link to another page of the docs of the driver (`./waiting.md#timeouts`)
 *   becomes its address here
 * - a link to this site loses the host, so that it is checked as an
 *   internal link
 * - the front matter gets the address of the source, for "Edit this page"
 * - the marker lines of the generated table are left out
 */
export function transformMobilecliPage (raw: string, file: string, config = MOBILECLI_DOCS_CONFIG) {
    const editUrl = `https://github.com/${config.githubRepo}/edit/main/${config.docsSourceDir}/${file}`
    const content = raw
        .replace(/\]\(\.\/([\w-]+\.md)(#[\w-]+)?\)/g, (match, target: string, anchor = '') => {
            if (target === config.mainPage) {
                return `](${config.publishedUrl}${anchor})`
            }
            return config.pages.includes(target) ? `](${config.publishedUrl}/${target.replace(/\.md$/, '')}${anchor})` : match
        })
        .replaceAll(`](${WEBSITE}/docs/`, '](/docs/')
        .replace(/^<!-- supported-commands:.*-->\n\n?/gm, '')

    if (!content.startsWith('---\n')) {
        throw new Error(`${file} of ${config.githubRepo} has no front matter`)
    }
    return content.replace('---\n', `---\ncustom_edit_url: ${editUrl}\n`)
}

/**
 * Write the pages of the Mobilecli engine: the main page next to the folder
 * with the other pages, which is where the sidebar expects them.
 */
export async function generateMobilecliDocs (rootDir = getRootDir(), config = MOBILECLI_DOCS_CONFIG) {
    const docsPath = path.join(rootDir, ...config.websiteDocsPath)
    await fs.mkdir(path.join(docsPath, 'mobilecli'), { recursive: true })

    for (const file of [config.mainPage, ...config.pages]) {
        const output = file === config.mainPage
            ? path.join(docsPath, 'Mobilecli.md')
            : path.join(docsPath, 'mobilecli', file)
        await fs.writeFile(output, transformMobilecliPage(await download(file, config), file, config))
        console.log(`Generated docs for ${output}`)
    }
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
