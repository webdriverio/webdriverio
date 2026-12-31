import fs from 'node:fs'
import path from 'node:path'

import { LOCAL_REPOS_ENV, getLocalRepos, getRootDir } from '@wdio/repo-utils'

import { DIOXUS_DOCS_CONFIG, generateDioxusDocs } from './dioxusDocs.js'
import { ELECTRON_DOCS_CONFIG, generateElectronDocs } from './electronDocs.js'
import { MOBILECLI_DOCS_CONFIG, generateMobilecliDocs } from './mobilecliDocs.js'
import { TAURI_DOCS_CONFIG, generateTauriDocs } from './tauriDocs.js'

/**
 * The docs that come from a folder of another repo, with what writes their
 * pages. A new set of external docs is one line here.
 */
const EXTERNAL_DOCS: { name: string, config: { githubRepo: string, docsSourceDir: string }, generate: (rootDir: string) => Promise<unknown> }[] = [
    { name: 'Mobilecli engine', config: MOBILECLI_DOCS_CONFIG, generate: generateMobilecliDocs },
    { name: 'Electron service', config: ELECTRON_DOCS_CONFIG, generate: generateElectronDocs },
    { name: 'Tauri service', config: TAURI_DOCS_CONFIG, generate: generateTauriDocs },
    { name: 'Dioxus service', config: DIOXUS_DOCS_CONFIG, generate: generateDioxusDocs }
]

/**
 * Write the pages of external docs again every time a file of them changes
 * in a local checkout of their repo, so that `docusaurus start` shows docs
 * that are not pushed yet. The checkouts are those of `DOCS_LOCAL_REPOS`:
 *
 *     DOCS_LOCAL_REPOS="webdriverio/driver=../driver" pnpm watch:docs
 *     DOCS_LOCAL_REPOS="webdriverio/driver=../driver" pnpm watch:docs:local
 *
 * The first starts the site with everything read from the checkouts, the
 * second runs next to it. Only the pages of the docs that changed are
 * written again. What a whole run makes of these repos (a line on the API
 * pages, the README of a service) needs the first command again.
 */
const rootDir = getRootDir()
const localRepos = getLocalRepos()
const watched = EXTERNAL_DOCS
    .filter(({ config }) => localRepos[config.githubRepo.toLowerCase()])
    .map((docs) => ({ ...docs, folder: path.join(localRepos[docs.config.githubRepo.toLowerCase()], docs.config.docsSourceDir) }))

if (!watched.length) {
    throw new Error(
        `Nothing to watch: set ${LOCAL_REPOS_ENV} to "owner/repo=folder" for one or more of ` +
        `${[...new Set(EXTERNAL_DOCS.map(({ config }) => config.githubRepo))].join(', ')}`
    )
}

/**
 * one run per set of docs at a time, and one more when a file changed while it ran
 */
function watch ({ name, folder, generate }: typeof watched[number]) {
    if (!fs.existsSync(folder)) {
        throw new Error(`The docs of the ${name} are not in ${folder}`)
    }
    let running = false
    let again = false
    let timer: NodeJS.Timeout | undefined
    const run = async () => {
        if (running) {
            again = true
            return
        }
        running = true
        try {
            await generate(rootDir)
        } catch (err) {
            // a page that is half saved: the next change writes it again
            console.error(`Could not write the docs of the ${name}: ${(err as Error).message}`)
        }
        running = false
        if (again) {
            again = false
            await run()
        }
    }
    fs.watch(folder, { recursive: true }, () => {
        // an editor saves a file in more than one step
        clearTimeout(timer)
        timer = setTimeout(run, 100)
    })
    console.log(`Watching the docs of the ${name} in ${folder}`)
    return run()
}

await Promise.all(watched.map(watch))
