import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { describe, it, expect, beforeEach, afterEach } from 'vitest'

import { findMobilecli, findOnPath, getBinaryPackage, MobilecliNotFoundError } from '../src/binary.js'

/**
 * Real folders on disk, laid out the way npm, pnpm and a global install lay
 * out mobilecli, so the lookup runs through the real module resolution.
 */
let root: string

beforeEach(() => {
    root = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), 'wdio-mobilecli-binary-')))
})

afterEach(() => {
    fs.rmSync(root, { recursive: true, force: true })
})

function writeFile (file: string, content = '', mode = 0o644) {
    fs.mkdirSync(path.dirname(file), { recursive: true })
    fs.writeFileSync(file, content, { mode })
    return file
}

/**
 * a project that pins npm, so the install hint does not depend on the
 * package manager that runs the tests
 */
function createProject () {
    const project = path.join(root, 'project')
    writeFile(path.join(project, 'package.json'), JSON.stringify({ name: 'project', packageManager: 'npm@11.0.0' }))
    return project
}

function writeMobilecliPackage (dir: string) {
    writeFile(path.join(dir, 'package.json'), JSON.stringify({ name: 'mobilecli', version: '1.0.26', bin: { mobilecli: 'index.js' } }))
    return writeFile(path.join(dir, 'index.js'), '#!/usr/bin/env node\n', 0o755)
}

function writePlatformPackage (nodeModules: string, platform: string, arch: string) {
    const { packageName, binaryName } = getBinaryPackage(platform, arch)!
    const dir = path.join(nodeModules, packageName)
    writeFile(path.join(dir, 'package.json'), JSON.stringify({ name: packageName, version: '1.0.26' }))
    return writeFile(path.join(dir, binaryName), 'binary', 0o755)
}

describe('getBinaryPackage', () => {
    it.each([
        ['darwin', 'arm64', '@mobilenext/mobilecli-darwin-arm64', 'mobilecli-darwin-arm64'],
        ['darwin', 'x64', '@mobilenext/mobilecli-darwin-amd64', 'mobilecli-darwin-amd64'],
        ['linux', 'x64', '@mobilenext/mobilecli-linux-amd64', 'mobilecli-linux-amd64'],
        ['linux', 'arm64', '@mobilenext/mobilecli-linux-arm64', 'mobilecli-linux-arm64'],
        ['android', 'arm64', '@mobilenext/mobilecli-linux-arm64', 'mobilecli-linux-arm64'],
        ['win32', 'x64', '@mobilenext/mobilecli-windows-amd64', 'mobilecli-windows-amd64.exe'],
        ['win32', 'arm64', '@mobilenext/mobilecli-windows-arm64', 'mobilecli-windows-arm64.exe']
    ])('maps %s-%s to the package of mobilecli', (platform, arch, packageName, binaryName) => {
        expect(getBinaryPackage(platform, arch)).toEqual({ packageName, binaryName })
    })

    it.each([['linux', 'ia32'], ['freebsd', 'x64'], ['win32', 'ia32']])('has no package for %s-%s', (platform, arch) => {
        expect(getBinaryPackage(platform, arch)).toBeUndefined()
    })
})

/**
 * These tests look up a macOS or Linux PATH on the files of this machine:
 * a PATH split by ":", the executable bit and symbolic links. Windows has
 * none of them, so they only run on macOS and Linux. The Windows layouts
 * have tests of their own, which run everywhere.
 */
const isWindows = process.platform === 'win32'

describe('findMobilecli', () => {
    it('takes the binary of the mobilecli package in the project', async () => {
        const project = createProject()
        writeMobilecliPackage(path.join(project, 'node_modules', 'mobilecli'))
        const binary = writePlatformPackage(path.join(project, 'node_modules'), 'darwin', 'arm64')

        expect(await findMobilecli({ cwd: project, platform: 'darwin', arch: 'arm64', env: {} }))
            .toEqual({ path: binary, source: 'project', shell: false })
    })

    it('finds the binary in the layout of pnpm', async () => {
        const project = createProject()
        const store = path.join(project, 'node_modules', '.pnpm', 'mobilecli@1.0.26', 'node_modules')
        writeMobilecliPackage(path.join(store, 'mobilecli'))
        const binary = writePlatformPackage(path.join(project, 'node_modules', '.pnpm', 'platform', 'node_modules'), 'linux', 'x64')
        fs.mkdirSync(path.join(store, '@mobilenext'), { recursive: true })
        fs.symlinkSync(path.dirname(binary), path.join(store, '@mobilenext', 'mobilecli-linux-amd64'))
        fs.symlinkSync(path.join(store, 'mobilecli'), path.join(project, 'node_modules', 'mobilecli'))

        const found = await findMobilecli({ cwd: project, platform: 'linux', arch: 'x64', env: {} })
        expect(fs.realpathSync(found.path)).toBe(binary)
        expect(found.source).toBe('project')
    })

    it('says to install mobilecli again if its binary for this platform is missing', async () => {
        const project = createProject()
        writeMobilecliPackage(path.join(project, 'node_modules', 'mobilecli'))

        const error = await findMobilecli({ cwd: project, platform: 'darwin', arch: 'arm64', env: {} }).catch((err) => err)
        expect(error).toBeInstanceOf(MobilecliNotFoundError)
        expect(error.message).toBe(
            `mobilecli is installed in ${path.join(project, 'node_modules', 'mobilecli')}, ` +
            'but not its binary for darwin-arm64 ("@mobilenext/mobilecli-darwin-arm64"). ' +
            'Install mobilecli again: the package manager may have skipped the optional dependency with the binary.'
        )
    })

    it('says that mobilecli has no binary for a platform it does not support', async () => {
        const project = createProject()
        writeMobilecliPackage(path.join(project, 'node_modules', 'mobilecli'))

        await expect(findMobilecli({ cwd: project, platform: 'linux', arch: 'ia32', env: {} })).rejects.toThrow(
            `mobilecli is installed in ${path.join(project, 'node_modules', 'mobilecli')}, but it has no binary for linux-ia32.`
        )
    })

    it.skipIf(isWindows)('takes a binary on the PATH', async () => {
        const project = createProject()
        const binary = writeFile(path.join(root, 'homebrew', 'bin', 'mobilecli'), 'binary', 0o755)

        expect(await findMobilecli({ cwd: project, platform: 'darwin', arch: 'arm64', env: { PATH: `/nowhere:${path.dirname(binary)}` } }))
            .toEqual({ path: binary, source: 'path', shell: false })
    })

    it.skipIf(isWindows)('skips a file on the PATH that can not be run', async () => {
        const project = createProject()
        writeFile(path.join(root, 'first', 'mobilecli'), 'not executable', 0o644)
        const binary = writeFile(path.join(root, 'second', 'mobilecli'), 'binary', 0o755)

        const env = { PATH: [path.join(root, 'first'), path.join(root, 'second')].join(':') }
        expect((await findMobilecli({ cwd: project, platform: 'linux', arch: 'x64', env })).path).toBe(binary)
    })

    it.skipIf(isWindows)('starts the binary, not the script, of a global npm install on macOS and Linux', async () => {
        const project = createProject()
        const globalModules = path.join(root, 'global', 'lib', 'node_modules')
        const script = writeMobilecliPackage(path.join(globalModules, 'mobilecli'))
        const binary = writePlatformPackage(path.join(globalModules, 'mobilecli', 'node_modules'), 'darwin', 'x64')
        const bin = path.join(root, 'global', 'bin')
        fs.mkdirSync(bin, { recursive: true })
        fs.symlinkSync(script, path.join(bin, 'mobilecli'))

        expect(await findMobilecli({ cwd: project, platform: 'darwin', arch: 'x64', env: { PATH: bin } }))
            .toEqual({ path: binary, source: 'path', shell: false })
    })

    it('starts the binary, not the .cmd file, of a global npm install on Windows', async () => {
        const project = createProject()
        const prefix = path.join(root, 'AppData', 'Roaming', 'npm')
        writeFile(path.join(prefix, 'mobilecli.cmd'), '@ECHO off\r\n')
        writeMobilecliPackage(path.join(prefix, 'node_modules', 'mobilecli'))
        const binary = writePlatformPackage(path.join(prefix, 'node_modules', 'mobilecli', 'node_modules'), 'win32', 'x64')

        expect(await findMobilecli({ cwd: project, platform: 'win32', arch: 'x64', env: { PATH: prefix, PATHEXT: '.COM;.EXE;.BAT;.CMD' } }))
            .toEqual({ path: binary, source: 'path', shell: false })
    })

    it('starts a .cmd file on Windows through a shell if it is not a link of npm', async () => {
        const project = createProject()
        const script = writeFile(path.join(root, 'tools', 'mobilecli.cmd'), '@ECHO off\r\n')

        expect(await findMobilecli({ cwd: project, platform: 'win32', arch: 'x64', env: { PATH: path.dirname(script) } }))
            .toEqual({ path: script, source: 'path', shell: true })
    })

    it('takes the binary of the command option first', async () => {
        const project = createProject()
        writeMobilecliPackage(path.join(project, 'node_modules', 'mobilecli'))
        writePlatformPackage(path.join(project, 'node_modules'), 'darwin', 'arm64')
        const binary = writeFile(path.join(project, 'bin', 'mobilecli'), 'binary', 0o755)

        expect(await findMobilecli({ command: './bin/mobilecli', cwd: project, platform: 'darwin', arch: 'arm64', env: {} }))
            .toEqual({ path: binary, source: 'command', shell: false })
    })

    it.skipIf(isWindows)('looks the command option up on the PATH', async () => {
        const project = createProject()
        const binary = writeFile(path.join(root, 'bin', 'mobilecli-nightly'), 'binary', 0o755)

        expect(await findMobilecli({ command: 'mobilecli-nightly', cwd: project, platform: 'linux', arch: 'x64', env: { PATH: path.dirname(binary) } }))
            .toEqual({ path: binary, source: 'command', shell: false })
    })

    it('fails if the binary of the command option does not exist', async () => {
        const project = createProject()

        await expect(findMobilecli({ command: './missing/mobilecli', cwd: project, platform: 'linux', arch: 'x64', env: {} }))
            .rejects.toThrow('The mobilecli binary "./missing/mobilecli" does not exist, and it is not a command on the PATH.')
    })

    it('says how to install mobilecli if it is nowhere', async () => {
        const project = createProject()

        const error = await findMobilecli({ cwd: project, platform: 'darwin', arch: 'arm64', env: { PATH: path.join(root, 'empty') } }).catch((err) => err)
        expect(error).toBeInstanceOf(MobilecliNotFoundError)
        expect(error.message).toBe('mobilecli is not installed. Install it in your project with "npm i -D mobilecli".')
    })
})

describe('findOnPath', () => {
    it('tries the extensions of PATHEXT on Windows, in their order', () => {
        const dir = path.join(root, 'bin')
        writeFile(path.join(dir, 'mobilecli.cmd'))
        const exe = writeFile(path.join(dir, 'mobilecli.exe'))

        expect(findOnPath('mobilecli', { PATH: dir, PATHEXT: '.EXE;.CMD' }, 'win32')).toBe(exe)
    })

    it('reads the Path variable that Windows uses', () => {
        const exe = writeFile(path.join(root, 'bin', 'mobilecli.exe'))
        expect(findOnPath('mobilecli', { Path: path.dirname(exe) }, 'win32')).toBe(exe)
    })

    it('does not add an extension to a command that has one', () => {
        const script = writeFile(path.join(root, 'bin', 'mobilecli.cmd'))
        expect(findOnPath('mobilecli.cmd', { PATH: path.dirname(script), PATHEXT: '.EXE' }, 'win32')).toBe(script)
    })

    it('returns undefined if the command is not on the PATH', () => {
        expect(findOnPath('mobilecli', { PATH: path.join(root, 'nothing') }, 'linux')).toBeUndefined()
        expect(findOnPath('mobilecli', {}, 'linux')).toBeUndefined()
    })
})
