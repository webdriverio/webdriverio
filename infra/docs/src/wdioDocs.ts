/* eslint-disable @typescript-eslint/no-explicit-any */
import fs from 'node:fs'
import url from 'node:url'
import path from 'node:path'
import { parse } from 'comment-parser'
import { Eta } from 'eta'
import { getRootDir } from '@wdio/repo-utils'

import formatter from './utils/formatter.js'
import compiler from './utils/compiler.js'
import { getWdioCommandSupport, type MobilecliSupport } from './mobilecliDocs.js'

const __dirname = path.dirname(url.fileURLToPath(import.meta.url))
const TEMPLATE_PATH = path.join(__dirname, 'templates')

const eta = new Eta({
    views: TEMPLATE_PATH,
    autoEscape: false,
})

interface SidebarItem {
    type: string
    label: string
    link?: { type: string; id: string }
    items?: string[]
}

export interface WdioDocsOptions {
    rootDir?: string
    /**
     * the support list of the Mobilecli engine, for the line about it in
     * the Support section of a command
     */
    mobilecli?: MobilecliSupport
}

/**
 * Generate WebdriverIO docs
 * @param {object} sidebars website/sidebars
 */
export async function generateWdioDocs (sidebars: any, options: WdioDocsOptions = {}) {
    const rootDir = options.rootDir ?? getRootDir()
    const COMMAND_DIR = path.join(rootDir, 'packages', 'webdriverio', 'src', 'commands')
    const COMMANDS = {
        browser: ['api/browser', fs.readdirSync(path.join(COMMAND_DIR, 'browser'))],
        browsingContext: ['api/browsingContext', fs.readdirSync(path.join(COMMAND_DIR, 'browsingContext'))],
        element: ['api/element', fs.readdirSync(path.join(COMMAND_DIR, 'element'))],
        mobile: ['api/mobile', fs.readdirSync(path.join(COMMAND_DIR, 'mobile'))],
        mock: ['api/mock', fs.readdirSync(path.join(COMMAND_DIR, 'mock'))],
        dialog: ['api/dialog', fs.readdirSync(path.join(COMMAND_DIR, 'dialog'))],
        clock: ['api/clock', fs.readdirSync(path.join(COMMAND_DIR, 'clock'))],
    }

    const apiDocs: SidebarItem[] = []
    for (const [scope, [id, files]] of Object.entries(COMMANDS)) {
        /**
         * add scope to sidebar
         */
        apiDocs.push({
            type: 'category',
            label: scope,
            link: {
                type: 'doc',
                id
            },
            items: []
        })

        for (const file of files) {
            const docDir = path.join(rootDir, 'website', 'docs', 'api', scope)
            if (!fs.existsSync(docDir)){
                fs.mkdirSync(docDir)
            }

            const filepath = path.join(COMMAND_DIR, scope, file)
            const output = path.join(docDir, `_${file.replace(/(js|ts)$/, 'md')}`)

            const raw = fs.readFileSync(filepath, 'utf-8')
            const data = compiler(raw)
            const doc = parse(data, { spacing: 'preserve' })
            const docfile = {
                filename: filepath,
                javadoc: doc,
            }
            const formatedDocfile = formatter(docfile)
            const mobilecli = getWdioCommandSupport(
                options.mobilecli,
                scope,
                file.replace(/\.(js|ts)$/, ''),
                Array.isArray(formatedDocfile.support) ? formatedDocfile.support : undefined
            )
            const processedDoc = eta.render('./template', { ...formatedDocfile, mobilecli, path })
            fs.writeFileSync(output, processedDoc.replace(/\n{3,}/g, '\n\n'))
            console.log(`Generated docs for ${scope}/${file} - ${output}`)

            apiDocs[apiDocs.length - 1].items?.push(`api/${scope}/${file.replace(/\.(js|ts)/, '')}`)
        }
    }

    /**
     * Have API intro page first, then protocol commands, then these and lastly
     * general API docs
     */
    const [api, protocol, ...rest] = sidebars.api
    sidebars.api = [api, protocol, ...apiDocs, ...rest]
}
