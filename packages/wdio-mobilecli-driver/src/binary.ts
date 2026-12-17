import fs from 'node:fs'
import path from 'node:path'
import url from 'node:url'

import { installCommand, resolveOptionalDependency } from '@wdio/utils/node'

/**
 * The npm package `mobilecli` is a small Node.js script that starts the
 * binary of the platform package below. The binary is started directly,
 * without the script: on Windows a stop of the script does not reach the
 * binary, which then keeps running.
 */
const PACKAGE_NAME = 'mobilecli'

/**
 * `process.platform` and `process.arch` to the name parts of the platform
 * packages of mobilecli (`publish/npm/index.js` of mobilecli). mobilecli
 * runs its Linux binary on Android (Termux).
 */
const PLATFORMS: Record<string, string> = {
    darwin: 'darwin',
    linux: 'linux',
    android: 'linux',
    win32: 'windows'
}
const ARCHITECTURES: Record<string, string> = {
    x64: 'amd64',
    arm64: 'arm64'
}

export interface FindMobilecliOptions {
    /**
     * The mobilecli binary to use: a path, or a command on the `PATH`.
     * Wins over the lookup in the project and on the `PATH`.
     */
    command?: string
    /**
     * the project whose `node_modules` is searched for mobilecli
     * @default process.cwd()
     */
    cwd?: string
    /**
     * @internal for tests, default `process.platform`
     */
    platform?: string
    /**
     * @internal for tests, default `process.arch`
     */
    arch?: string
    /**
     * @internal for tests, default `process.env`
     */
    env?: NodeJS.ProcessEnv
}

export interface MobilecliBinary {
    /**
     * absolute path of the binary, or the command as the user gave it
     */
    path: string
    /**
     * where it was found: the `command` option, the `mobilecli` package of
     * the project, or the `PATH`
     */
    source: 'command' | 'project' | 'path'
    /**
     * `true` for a Windows `.cmd` or `.bat` file, which Node.js can only
     * start through a shell (`spawn(path, args, { shell: true })`)
     */
    shell: boolean
}

/**
 * mobilecli is not installed, or not for this platform
 */
export class MobilecliNotFoundError extends Error {
    constructor (message: string) {
        super(message)
        this.name = 'MobilecliNotFoundError'
    }
}

/**
 * The platform package of mobilecli for a platform and architecture, and the
 * name of the binary in it.
 */
export function getBinaryPackage (platform = process.platform as string, arch = process.arch as string) {
    const os = PLATFORMS[platform]
    const cpu = ARCHITECTURES[arch]
    if (!os || !cpu) {
        return undefined
    }
    return {
        packageName: `@mobilenext/mobilecli-${os}-${cpu}`,
        binaryName: `mobilecli-${os}-${cpu}${os === 'windows' ? '.exe' : ''}`
    }
}

/**
 * Find the mobilecli binary. In this order:
 * 1. the `command` option
 * 2. the `mobilecli` package of the project (`npm install --save-dev mobilecli`)
 * 3. `mobilecli` on the `PATH`: a global npm install, Homebrew or a binary
 *    of the mobilecli releases
 *
 * @throws a `MobilecliNotFoundError` that says how to install mobilecli
 */
export async function findMobilecli (options: FindMobilecliOptions = {}): Promise<MobilecliBinary> {
    const cwd = options.cwd || process.cwd()
    const platform = options.platform || process.platform
    const arch = options.arch || process.arch
    const env = options.env || process.env

    if (options.command) {
        const command = path.resolve(cwd, options.command)
        const found = isFile(command) ? command : findOnPath(options.command, env, platform)
        if (!found) {
            throw new MobilecliNotFoundError(`The mobilecli binary "${options.command}" does not exist, and it is not a command on the PATH.`)
        }
        return { path: found, source: 'command', shell: isWindowsScript(found, platform) }
    }

    const packageJson = await resolveOptionalDependency(`${PACKAGE_NAME}/package.json`, { cwd, from: import.meta.url })
    if (packageJson) {
        return { path: await getPackageBinary(packageJson, platform, arch), source: 'project', shell: false }
    }

    const found = findOnPath(PACKAGE_NAME, env, platform)
    if (found) {
        const binary = await getBinaryOfNpmLink(found, platform, arch)
        return binary
            ? { path: binary, source: 'path', shell: false }
            : { path: found, source: 'path', shell: isWindowsScript(found, platform) }
    }

    if (!getBinaryPackage(platform, arch)) {
        throw new MobilecliNotFoundError(`mobilecli has no binary for ${platform}-${arch}.`)
    }
    throw new MobilecliNotFoundError(
        `mobilecli is not installed. Install it in your project with "${installCommand(PACKAGE_NAME, { cwd })}".`
    )
}

/**
 * the binary of the platform package that a `mobilecli` package installed
 * next to it
 */
async function getPackageBinary (packageJson: string, platform: string, arch: string) {
    const packageDir = path.dirname(packageJson)
    const target = getBinaryPackage(platform, arch)
    if (!target) {
        throw new MobilecliNotFoundError(`mobilecli is installed in ${packageDir}, but it has no binary for ${platform}-${arch}.`)
    }

    const platformPackageJson = await resolveOptionalDependency(`${target.packageName}/package.json`, {
        cwd: packageDir,
        from: url.pathToFileURL(packageJson)
    })
    const binary = platformPackageJson && path.join(path.dirname(platformPackageJson), target.binaryName)
    if (!binary || !isFile(binary)) {
        throw new MobilecliNotFoundError(
            `mobilecli is installed in ${packageDir}, but not its binary for ${platform}-${arch} ("${target.packageName}"). ` +
            'Install mobilecli again: the package manager may have skipped the optional dependency with the binary.'
        )
    }
    return binary
}

/**
 * A global npm install puts a link to the script of the `mobilecli` package
 * on the `PATH`: a symbolic link on macOS and Linux, a `.cmd` file next to a
 * `node_modules` folder on Windows. Return the binary of that package, or
 * `undefined` if the file on the `PATH` is not such a link.
 */
async function getBinaryOfNpmLink (found: string, platform: string, arch: string) {
    let target = found
    try {
        target = fs.realpathSync(found)
    } catch {
        // a link that points nowhere: use the file as it is
    }

    const candidates = [
        path.join(path.dirname(target), 'package.json'),
        path.join(path.dirname(found), 'node_modules', PACKAGE_NAME, 'package.json')
    ]
    for (const packageJson of candidates) {
        if (readPackageName(packageJson) !== PACKAGE_NAME) {
            continue
        }
        try {
            return await getPackageBinary(packageJson, platform, arch)
        } catch {
            // the package has no binary for this platform: start the script
            return undefined
        }
    }
    return undefined
}

/**
 * Look a command up on the `PATH`, with the extensions of `PATHEXT` on
 * Windows.
 */
export function findOnPath (command: string, env: NodeJS.ProcessEnv = process.env, platform = process.platform as string) {
    const isWindows = platform === 'win32'
    const dirs = (env.PATH || env.Path || '').split(isWindows ? ';' : ':').filter(Boolean)
    const extensions = isWindows && !path.extname(command)
        ? (env.PATHEXT || '.EXE;.CMD;.BAT;.COM').split(';').filter(Boolean).map((ext) => ext.toLowerCase())
        : ['']

    for (const dir of dirs) {
        for (const ext of extensions) {
            const candidate = path.join(dir, command + ext)
            if (isFile(candidate) && (isWindows || isExecutable(candidate))) {
                return candidate
            }
        }
    }
    return undefined
}

function isWindowsScript (file: string, platform: string) {
    return platform === 'win32' && /\.(cmd|bat)$/i.test(file)
}

function isFile (file: string) {
    try {
        return fs.statSync(file).isFile()
    } catch {
        return false
    }
}

function isExecutable (file: string) {
    try {
        fs.accessSync(file, fs.constants.X_OK)
        return true
    } catch {
        return false
    }
}

function readPackageName (packageJson: string) {
    try {
        return (JSON.parse(fs.readFileSync(packageJson, 'utf-8')) as { name?: string }).name
    } catch {
        return undefined
    }
}
