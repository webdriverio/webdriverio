import { spawn, spawnSync, type ChildProcessByStdio } from 'node:child_process'
import type { Readable } from 'node:stream'
import { promisify } from 'node:util'

import treeKill from 'tree-kill'
import type { MobilecliBinary } from '@wdio/mobilecli-driver'

export type MobilecliProcess = ChildProcessByStdio<null, Readable, Readable>

/**
 * the part of a child process that `killProcess` and `waitForExit` use
 */
type ExitingProcess = Pick<MobilecliProcess, 'pid' | 'exitCode' | 'signalCode'> & {
    once: (event: 'exit', cb: () => void) => unknown
}

const killTree = promisify<number, string>(treeKill)

/**
 * Quote an argument for `cmd.exe`. Only a Windows `.cmd` or `.bat` file is
 * started through a shell, and Node.js does not quote its arguments then.
 */
export function quoteForShell (arg: string) {
    return /[\s"&|<>^()%!]/.test(arg) ? `"${arg.replace(/"/g, '""')}"` : arg
}

/**
 * the command, arguments and options to start mobilecli with
 */
function getSpawnArgs (binary: MobilecliBinary, args: string[], env: NodeJS.ProcessEnv) {
    return [
        binary.shell ? quoteForShell(binary.path) : binary.path,
        binary.shell ? args.map(quoteForShell) : args,
        { env, shell: binary.shell, windowsHide: true }
    ] as const
}

/**
 * Start mobilecli with `args`. The environment always has `MOBILECLI_HOME`
 * of the run, so every call reaches the same daemon.
 */
export function spawnMobilecli (binary: MobilecliBinary, args: string[], env: NodeJS.ProcessEnv): MobilecliProcess {
    const [command, commandArgs, options] = getSpawnArgs(binary, args, env)
    return spawn(command, commandArgs, { ...options, stdio: ['ignore', 'pipe', 'pipe'] })
}

/**
 * Run a command of mobilecli in the `exit` event of the process, where only
 * synchronous work runs: the run was stopped (Ctrl+C) before `onComplete`.
 */
export function runMobilecliSync (binary: MobilecliBinary, args: string[], env: NodeJS.ProcessEnv, timeout: number) {
    const [command, commandArgs, options] = getSpawnArgs(binary, args, env)
    spawnSync(command, commandArgs, { ...options, timeout, stdio: 'ignore' })
}

/**
 * how a process ended, for messages
 */
export function describeExit (code: number | null, signal: NodeJS.Signals | null) {
    return signal ? `signal ${signal}` : `exit code ${code}`
}

export interface RunResult {
    code: number | null
    stdout: string
    stderr: string
}

/**
 * Run a command of mobilecli that ends by itself, e.g. `daemon stop`.
 * @throws if mobilecli can not be started or does not end within `timeout`
 */
export function runMobilecli (binary: MobilecliBinary, args: string[], env: NodeJS.ProcessEnv, timeout: number): Promise<RunResult> {
    return new Promise((resolve, reject) => {
        const child = spawnMobilecli(binary, args, env)
        let stdout = ''
        let stderr = ''
        child.stdout.on('data', (data: Buffer) => { stdout += data.toString() })
        child.stderr.on('data', (data: Buffer) => { stderr += data.toString() })

        const timer = setTimeout(() => {
            if (child.pid) {
                killTree(child.pid, 'SIGKILL').catch(() => child.kill('SIGKILL'))
            }
            reject(new Error(`"mobilecli ${args.join(' ')}" did not end within ${timeout}ms`))
        }, timeout)

        child.once('error', (err) => {
            clearTimeout(timer)
            reject(new Error(`Could not start mobilecli (${binary.path}): ${err.message}`, { cause: err }))
        })
        child.once('close', (code) => {
            clearTimeout(timer)
            resolve({ code, stdout, stderr })
        })
    })
}

/**
 * What a command of mobilecli prints: `{ status, data }`, or
 * `{ status: 'error', error }`
 */
export interface Envelope<T = unknown> {
    status?: string
    data?: T
    error?: string
}

export function parseEnvelope<T = unknown> (stdout: string): Envelope<T> | undefined {
    try {
        const body = JSON.parse(stdout)
        return body && typeof body === 'object' ? body : undefined
    } catch {
        return undefined
    }
}

/**
 * Stop a process and the processes it started: `SIGTERM` first, `SIGKILL`
 * if it is still running after `timeout`. On Windows both end the process
 * at once (`taskkill /T /F`).
 */
export async function killProcess (child: ExitingProcess, timeout: number) {
    if (!child.pid || hasExited(child)) {
        return
    }
    await killTree(child.pid, 'SIGTERM').catch(() => undefined)
    if (await waitForExit(child, timeout)) {
        return
    }
    await killTree(child.pid, 'SIGKILL').catch(() => undefined)
}

export function hasExited (child: Pick<ExitingProcess, 'exitCode' | 'signalCode'>) {
    return child.exitCode !== null || child.signalCode !== null
}

/**
 * @return whether the process ended within `timeout`
 */
export function waitForExit (child: ExitingProcess, timeout: number) {
    if (hasExited(child)) {
        return Promise.resolve(true)
    }
    return new Promise<boolean>((resolve) => {
        const timer = setTimeout(() => resolve(false), timeout)
        child.once('exit', () => {
            clearTimeout(timer)
            resolve(true)
        })
    })
}
