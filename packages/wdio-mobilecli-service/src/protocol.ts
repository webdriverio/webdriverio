import fs from 'node:fs'
import path from 'node:path'
import url from 'node:url'
import readline from 'node:readline/promises'

import { SevereServiceError } from 'webdriverio'
import { installCommand, resolveOptionalDependency } from '@wdio/utils/node'

import { DRIVER_PACKAGE } from './constants.js'

export interface ResolvedDriver {
    /**
     * absolute path of the entry file of the driver
     */
    entry: string
    /**
     * What the service sets as `automationProtocol` when the user agrees: the
     * file URL of the driver. WebdriverIO imports the driver from its own
     * folder, which does not find the package name when `webdriverio` is
     * linked or installed globally, the file URL it always finds.
     */
    specifier: string
}

/**
 * Find `@wdio/mobilecli-driver` in the project.
 * @throws a `SevereServiceError` that says how to install it
 */
export async function resolveDriver (cwd = process.cwd()): Promise<ResolvedDriver> {
    const entry = await resolveOptionalDependency(DRIVER_PACKAGE, { cwd, from: import.meta.url })
    if (!entry) {
        throw new SevereServiceError(
            `${DRIVER_PACKAGE} is not installed. The mobilecli service starts the server that this driver runs the tests on. ` +
            `Install it with "${installCommand(DRIVER_PACKAGE, { cwd })}".`
        )
    }
    return { entry, specifier: url.pathToFileURL(entry).href }
}

/**
 * Whether an `automationProtocol` value loads the driver: its package name,
 * or a path or file URL of the same file.
 */
export async function isDriverProtocol (protocol: string | undefined, driver: ResolvedDriver, cwd = process.cwd()) {
    if (!protocol) {
        return false
    }
    if (protocol === DRIVER_PACKAGE) {
        return true
    }

    let file: string | null
    if (protocol.startsWith('file:')) {
        file = url.fileURLToPath(protocol)
    } else if (path.isAbsolute(protocol) || protocol.startsWith('.')) {
        file = path.resolve(cwd, protocol)
    } else {
        file = await resolveOptionalDependency(protocol, { cwd })
    }
    return Boolean(file) && realpath(file!) === realpath(driver.entry)
}

function realpath (file: string) {
    try {
        return fs.realpathSync(file)
    } catch {
        return path.resolve(file)
    }
}

/**
 * Whether the service can ask a question: only in a terminal, never in CI
 */
export function canAsk (stdin: { isTTY?: boolean } = process.stdin, stdout: { isTTY?: boolean } = process.stdout, env = process.env) {
    return Boolean(stdin.isTTY && stdout.isTTY) && !env.CI
}

/**
 * "1 capability", "2 capabilities"
 */
export function countCapabilities (count: number) {
    return count === 1 ? '1 capability' : `${count} capabilities`
}

function getProtocolFinding (count: number) {
    return `The mobilecli service found ${countCapabilities(count)} for mobilecli, but "automationProtocol" is not "${DRIVER_PACKAGE}"`
}

export function getProtocolQuestion (count: number) {
    return `${getProtocolFinding(count)}, so ${count === 1 ? 'it' : 'they'} would not run on the Mobilecli engine. Set it for this run? (Y/n) `
}

/**
 * Ask whether the service sets `automationProtocol` for this run. Enter
 * means yes.
 */
export async function askToSetProtocol (count: number, input: NodeJS.ReadableStream = process.stdin, output: NodeJS.WritableStream = process.stdout) {
    const rl = readline.createInterface({ input, output })
    try {
        const answer = await rl.question(getProtocolQuestion(count))
        return !/^n(o)?$/i.test(answer.trim())
    } finally {
        rl.close()
    }
}

export function getMissingProtocolMessage (count: number) {
    return `${getProtocolFinding(count)}. Add automationProtocol: '${DRIVER_PACKAGE}' to your config.`
}

/**
 * The run also has capabilities that are not for mobilecli. They take the
 * `automationProtocol` of the config too, so the service can not set it for
 * the run.
 */
export function getMixedProtocolMessage (count: number) {
    return (
        `${getProtocolFinding(count)}. The run also has capabilities that do not run on mobilecli, and "automationProtocol" ` +
        `in a config applies to all of them. Put the capabilities for mobilecli in a config file of their own, with automationProtocol: '${DRIVER_PACKAGE}'.`
    )
}
