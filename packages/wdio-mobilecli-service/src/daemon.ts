import fs from 'node:fs'
import fsp from 'node:fs/promises'
import os from 'node:os'
import path from 'node:path'

import logger from '@wdio/logger'
import type { MobilecliBinary } from '@wdio/mobilecli-driver'

import { MAX_SOCKET_PATH_LENGTH, PACKAGE_NAME, STOP_TIMEOUT } from './constants.js'
import { parseEnvelope, runMobilecli } from './run.js'

const log = logger(PACKAGE_NAME)

/**
 * the variable that points mobilecli to the folder of its daemon
 */
export const HOME_ENV = 'MOBILECLI_HOME'

const HOME_PREFIX = 'wdio-mobilecli-'
const SOCKET_FILE = 'daemon.sock'
const LOG_FILE = 'daemon.log'
/**
 * Windows can hold on to a file of a process that just ended for a moment,
 * hence the retries.
 */
const REMOVE_OPTIONS = { recursive: true, force: true, maxRetries: 5, retryDelay: 200 }

/**
 * whether the socket of a daemon in `dir` fits in the path length of a unix
 * socket
 */
export function socketPathFits (dir: string, platform = process.platform as string) {
    const max = MAX_SOCKET_PATH_LENGTH[platform] ?? MAX_SOCKET_PATH_LENGTH.default
    return Buffer.byteLength(path.join(dir, SOCKET_FILE)) <= max
}

/**
 * A new folder for the daemon of this test run. Every mobilecli that the
 * service starts gets it as `MOBILECLI_HOME`, so they all reach the same
 * daemon, and no other one. The folder is in the temp folder of the system.
 * If the socket path does not fit there (a long `TMPDIR`), it is in `/tmp`.
 */
export async function createDaemonHome (platform = process.platform as string) {
    const home = await fsp.mkdtemp(path.join(os.tmpdir(), HOME_PREFIX))
    if (socketPathFits(home, platform) || platform === 'win32') {
        return home
    }
    await fsp.rm(home, { recursive: true, force: true })
    return fsp.mkdtemp(path.join('/tmp', HOME_PREFIX))
}

/**
 * Whether a daemon runs in the folder of `env`. A daemon that the service
 * did not start is left running when the run ends.
 */
export async function isDaemonRunning (binary: MobilecliBinary, env: NodeJS.ProcessEnv) {
    try {
        const { stdout } = await runMobilecli(binary, ['daemon', 'status'], env, STOP_TIMEOUT)
        return (parseEnvelope(stdout) as { running?: boolean } | undefined)?.running === true
    } catch (err) {
        log.debug(`Could not read the status of the mobilecli daemon: ${(err as Error).message}`)
        return false
    }
}

/**
 * Stop the daemon of mobilecli. It keeps the devices, the iOS tunnels and
 * the agents, and runs on after the server stops.
 */
export async function stopDaemon (binary: MobilecliBinary, env: NodeJS.ProcessEnv) {
    try {
        const { code, stdout, stderr } = await runMobilecli(binary, ['daemon', 'stop'], env, STOP_TIMEOUT)
        if (code === 0) {
            log.info('The mobilecli daemon stopped')
            return
        }
        log.warn(`Could not stop the mobilecli daemon (exit code ${code}): ${(stderr || stdout).trim()}`)
    } catch (err) {
        log.warn(`Could not stop the mobilecli daemon: ${(err as Error).message}`)
    }
}

/**
 * Keep the log of a daemon of this run: its folder is removed when the run
 * ends.
 */
export async function copyDaemonLog (home: string, target: string) {
    const source = path.join(home, LOG_FILE)
    if (!fs.existsSync(source)) {
        return
    }
    try {
        await fsp.mkdir(path.dirname(target), { recursive: true })
        await fsp.copyFile(source, target)
        log.info(`The log of the mobilecli daemon is written to ${target}`)
    } catch (err) {
        log.warn(`Could not keep the log of the mobilecli daemon: ${(err as Error).message}`)
    }
}

/**
 * remove the folder of a daemon of this run
 */
export async function removeDaemonHome (home: string) {
    await fsp.rm(home, REMOVE_OPTIONS)
        .catch((err: Error) => log.warn(`Could not remove ${home}: ${err.message}`))
}

export function removeDaemonHomeSync (home: string) {
    try {
        fs.rmSync(home, REMOVE_OPTIONS)
    } catch {
        // the process exits: nothing left to report to
    }
}
