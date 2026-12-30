import assert from 'node:assert/strict'
import fs from 'node:fs/promises'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

import { runWatchModeTest } from '../utils.js'

const directory = path.dirname(fileURLToPath(import.meta.url))
const configPath = path.join(directory, 'wdio.conf.js')
const specPath = path.join(directory, 'watch.test.js')

function assertSessionHistory(driver, names, steps) {
    assert.equal(driver.created.length, names.length, 'Each browser must start exactly one session')
    assert.deepEqual(driver.deleted, [], 'Sessions must stay alive between runs')

    // Session creation order is nondeterministic. The first navigation identifies
    // each browser so swapping two sessions on a rerun cannot pass.
    const sessions = new Set()
    for (const name of names) {
        const urls = steps.map(step => `http://watch-mode.test/${name}/${step}`)
        const sessionId = driver.navigations.find(entry => entry.url === urls[0])?.sessionId
        assert.ok(sessionId, `Missing first navigation for ${name}`)
        sessions.add(sessionId)
        const visits = driver.navigations.filter(entry => entry.sessionId === sessionId)
        assert.deepEqual(visits.map(entry => entry.url), urls, `${name} must reuse its original session`)
        assert.equal(driver.titles.filter(id => id === sessionId).length, steps.length)
    }
    assert.deepEqual(sessions, new Set(driver.created))
}

async function runMultiRemoteWatchTest(parallel) {
    const names = parallel ? ['browserA', 'browserB', 'browserC', 'browserD'] : ['browserA', 'browserB']
    const workerCount = parallel ? 2 : 1
    const source = await fs.readFile(specPath, 'utf8')
    let watchedSpec

    await runWatchModeTest({
        name: parallel ? 'Parallel multi-remote watch mode' : 'Multi-remote watch mode',
        temporaryDirectoryPrefix: 'wdio-watch-multi-remote-',
        configPath,
        async setup({ temporaryDirectory }) {
            watchedSpec = path.join(temporaryDirectory, 'watch.test.mjs')
            await fs.writeFile(watchedSpec, source)
            return {
                WDIO_WATCH_SPECS: JSON.stringify([watchedSpec]),
                WDIO_WATCH_PARALLEL: parallel ? '1' : ''
            }
        },
        async execute({ driver, waitForWorkerRuns }) {
            await waitForWorkerRuns(workerCount, [0])
            assertSessionHistory(driver, names, ['first'])

            const failingSource = source.replace("'first'", "'failing'").replace("'Watch mode'", "'Unexpected title'")
            await fs.writeFile(watchedSpec, failingSource)
            await waitForWorkerRuns(workerCount, [0, 1])

            await fs.writeFile(watchedSpec, source.replace("'first'", "'second'"))
            await waitForWorkerRuns(workerCount, [0, 1, 0])
            assertSessionHistory(driver, names, ['first', 'failing', 'second'])
        }
    })
}

export async function watchMultiRemote() {
    await runMultiRemoteWatchTest(false)
}

export async function watchParallelMultiRemote() {
    await runMultiRemoteWatchTest(true)
}

export async function watchMultiRemoteFilesToWatch() {
    let watchedFile

    await runWatchModeTest({
        name: 'Multi-remote filesToWatch',
        temporaryDirectoryPrefix: 'wdio-watch-multi-remote-files-',
        configPath,
        async setup({ temporaryDirectory }) {
            const source = await fs.readFile(specPath, 'utf8')
            const first = path.join(temporaryDirectory, 'first.test.mjs')
            const second = path.join(temporaryDirectory, 'second.test.mjs')
            watchedFile = path.join(temporaryDirectory, 'watched-file.txt')
            await Promise.all([
                fs.writeFile(first, source),
                fs.writeFile(second, source.replace("'first'", "'second'")),
                fs.writeFile(watchedFile, 'initial')
            ])
            // Both specs share one worker and the same pair of sessions.
            return {
                WDIO_WATCH_SPECS: JSON.stringify([[first, second]]),
                WDIO_WATCH_FILE: watchedFile
            }
        },
        async execute({ driver, waitForWorkerRuns }) {
            const names = ['browserA', 'browserB']
            await waitForWorkerRuns(1, [0])
            assertSessionHistory(driver, names, ['first', 'second'])

            await fs.writeFile(watchedFile, 'changed')
            await waitForWorkerRuns(1, [0, 0])
            assertSessionHistory(driver, names, ['first', 'second', 'first', 'second'])
        }
    })
}
