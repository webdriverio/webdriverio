import fsp from 'node:fs/promises'
import path from 'node:path'
import { setTimeout as sleep } from 'node:timers/promises'

import logger from '@wdio/logger'
import { SevereServiceError } from 'webdriverio'
import type { MobilecliBinary } from '@wdio/mobilecli-driver'

import { PACKAGE_NAME, READY_INTERVAL, STOP_TIMEOUT } from './constants.js'
import { describeExit, hasExited, killProcess, spawnMobilecli, waitForExit, type MobilecliProcess } from './run.js'
import type { MobilecliServerArguments } from './types.js'

const log = logger(PACKAGE_NAME)

/**
 * how much of the output of the server an error shows
 */
const OUTPUT_TAIL = 4096

export interface StartServerOptions {
    binary: MobilecliBinary
    address: string
    port: number
    args: MobilecliServerArguments
    env: NodeJS.ProcessEnv
    timeout: number
    /**
     * file for the output of the server, else it goes to the log of
     * WebdriverIO
     */
    logFile?: string
}

/**
 * `--listen` of `mobilecli server start`. A port without a host would make
 * the server listen on every address, so the host is always given.
 */
export function getListenAddress (address: string, port: number) {
    return address.includes(':') ? `[${address}]:${port}` : `${address}:${port}`
}

/**
 * The host name that the sessions connect to. A server that listens on
 * every address is reached on the loopback address.
 */
export function getClientHostname (address: string) {
    if (address === '0.0.0.0') {
        return '127.0.0.1'
    }
    if (address === '::') {
        return '[::1]'
    }
    return address.includes(':') ? `[${address}]` : address
}

export function getServerArgs (address: string, port: number, args: MobilecliServerArguments) {
    return [
        'server', 'start',
        '--listen', getListenAddress(address, port),
        ...(args.cors ? ['--cors'] : []),
        ...(args.verbose ? ['--verbose'] : []),
        ...(args.insecureStorage ? ['--insecure-storage'] : [])
    ]
}

/**
 * Start `mobilecli server start` and wait until it answers. The server logs
 * "Starting server" before it listens, and logs everything to stderr, so its
 * output does not say that it is ready: the service asks `GET /`, which
 * answers `{"status":"ok"}`.
 */
export async function startServer (options: StartServerOptions): Promise<MobilecliProcess> {
    const args = getServerArgs(options.address, options.port, options.args)
    const url = `http://${getClientHostname(options.address)}:${options.port}/`
    log.info(`Starting the mobilecli server: ${options.binary.path} ${args.join(' ')}`)
    const child = spawnMobilecli(options.binary, args, options.env)

    let output = ''
    const keepOutput = (data: Buffer) => {
        output = (output + data.toString()).slice(-OUTPUT_TAIL)
    }
    child.stdout.on('data', keepOutput)
    child.stderr.on('data', keepOutput)

    /**
     * Listen before the first `await`: a binary that can not be started
     * emits `error` right away, and an `error` without a listener would end
     * the process of the launcher.
     */
    const stopped = new Promise<string>((resolve) => {
        child.once('error', (err) => resolve(`Could not start mobilecli (${options.binary.path}): ${err.message}`))
        // `close` comes after the last output, so the message has all of it
        child.once('close', (code, signal) => resolve(getExitMessage(code, signal, output, options.port)))
    })

    try {
        await writeOutput(child, options.logFile)
        await waitUntilReady(url, options.timeout, stopped, () => output)
    } catch (err) {
        // the launcher only gets the server when it is ready, so it would not stop it
        await killProcess(child, STOP_TIMEOUT)
        throw err
    } finally {
        child.stdout.off('data', keepOutput)
        child.stderr.off('data', keepOutput)
    }

    log.info(`The mobilecli server (pid ${child.pid}) listens on ${url}`)
    return child
}

function getExitMessage (code: number | null, signal: NodeJS.Signals | null, output: string, port: number) {
    const trimmed = output.trim()
    const reason = trimmed.includes('address already in use')
        ? ` Port ${port} is in use: set another port with "args.port" of the mobilecli service, or leave it out to get a free port.`
        : ''
    return (
        `The mobilecli server stopped before it was ready (${describeExit(code, signal)}).${reason}` +
        (trimmed ? `\n${trimmed}` : '')
    )
}

/**
 * The output of the server goes to a file, or line by line to the log of
 * WebdriverIO. mobilecli writes everything to stderr, its errors too, so the
 * output is logged as debug.
 */
async function writeOutput (child: MobilecliProcess, logFile?: string) {
    if (!logFile) {
        const logLines = (data: Buffer) => {
            for (const line of data.toString().split(/\r?\n/).filter(Boolean)) {
                log.debug(line)
            }
        }
        child.stdout.on('data', logLines)
        child.stderr.on('data', logLines)
        return
    }

    /**
     * Open the file before the stream: a file that can not be opened then
     * fails the start, instead of an `error` event without a listener that
     * would end the launcher.
     */
    await fsp.mkdir(path.dirname(logFile), { recursive: true })
    const stream = (await fsp.open(logFile, 'w')).createWriteStream()
    stream.on('error', (err) => log.warn(`Could not write the log of the mobilecli server to ${logFile}: ${err.message}`))
    // two sources write to the file, so neither may close it
    child.stdout.pipe(stream, { end: false })
    child.stderr.pipe(stream, { end: false })
    child.once('close', () => stream.end())
    log.info(`The log of the mobilecli server is written to ${logFile}`)
}

async function waitUntilReady (url: string, timeout: number, stopped: Promise<string>, getOutput: () => string) {
    let failure: string | undefined
    void stopped.then((message) => { failure = message })

    const deadline = Date.now() + timeout
    while (!failure && Date.now() < deadline) {
        if (await isReady(url)) {
            return
        }
        await Promise.race([sleep(READY_INTERVAL), stopped])
    }
    if (failure) {
        throw new SevereServiceError(failure)
    }
    const output = getOutput().trim()
    throw new SevereServiceError(
        `The mobilecli server did not answer on ${url} within ${timeout}ms. ` +
        'Raise "startTimeout" of the mobilecli service if it needs more time.' +
        (output ? `\n${output}` : '')
    )
}

async function isReady (url: string) {
    try {
        const response = await fetch(url, { signal: AbortSignal.timeout(1000) })
        const body = await response.json() as { status?: string }
        return response.ok && body?.status === 'ok'
    } catch {
        return false
    }
}

/**
 * Stop the server with its own `server.shutdown` call, which works the same
 * on every system: Windows has no `SIGTERM`. A server that does not stop is
 * killed.
 */
export async function stopServer (child: MobilecliProcess, shutdown: () => Promise<unknown>) {
    if (hasExited(child)) {
        return
    }
    await shutdown().catch((err: Error) => log.debug(`"server.shutdown" failed: ${err.message}`))
    if (await waitForExit(child, STOP_TIMEOUT)) {
        log.info('The mobilecli server stopped')
        return
    }
    log.warn(`The mobilecli server did not stop within ${STOP_TIMEOUT}ms, killing it`)
    await killProcess(child, STOP_TIMEOUT)
}
