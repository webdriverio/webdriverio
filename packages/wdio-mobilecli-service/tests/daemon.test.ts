import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'

import {
    copyDaemonLog, createDaemonHome, isDaemonRunning, removeDaemonHome, socketPathFits, stopDaemon
} from '../src/daemon.js'
import { runMobilecli } from '../src/run.js'
import type * as Run from '../src/run.js'

vi.mock('@wdio/logger', () => import(path.join(process.cwd(), '__mocks__', '@wdio/logger')))
vi.mock('../src/run.js', async (importOriginal) => ({
    ...await importOriginal<typeof Run>(),
    runMobilecli: vi.fn()
}))

const binary = { path: '/usr/local/bin/mobilecli', source: 'path' as const, shell: false }
const env = { MOBILECLI_HOME: '/tmp/home' }

let root: string

beforeEach(() => {
    root = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), 'wdio-mobilecli-daemon-test-')))
    vi.mocked(runMobilecli).mockReset()
})

afterEach(() => {
    // also after a failed test, so the mocked temp folder does not reach the next one
    vi.restoreAllMocks()
    fs.rmSync(root, { recursive: true, force: true })
})

describe('socketPathFits', () => {
    it('allows 103 bytes for the socket on macOS and 107 elsewhere', () => {
        const dir = (length: number) => '/' + 'a'.repeat(length - '/'.length - '/daemon.sock'.length)
        expect(socketPathFits(dir(103), 'darwin')).toBe(true)
        expect(socketPathFits(dir(104), 'darwin')).toBe(false)
        expect(socketPathFits(dir(107), 'linux')).toBe(true)
        expect(socketPathFits(dir(108), 'linux')).toBe(false)
    })
})

describe('createDaemonHome', () => {
    it('creates a new folder in the temp folder', async () => {
        const home = await createDaemonHome()
        expect(fs.statSync(home).isDirectory()).toBe(true)
        expect(path.basename(home)).toMatch(/^wdio-mobilecli-/)
        expect(fs.realpathSync(path.dirname(home))).toBe(fs.realpathSync(os.tmpdir()))
        fs.rmSync(home, { recursive: true })
    })

    // the fallback to /tmp is for the unix socket of macOS and Linux
    it.skipIf(process.platform === 'win32')('uses /tmp if the socket path does not fit in the temp folder', async () => {
        const longTmp = path.join(root, 'x'.repeat(100))
        fs.mkdirSync(longTmp)
        vi.spyOn(os, 'tmpdir').mockReturnValue(longTmp)

        const home = await createDaemonHome('darwin')

        expect(path.dirname(home)).toBe('/tmp')
        expect(fs.readdirSync(longTmp)).toEqual([])
        fs.rmSync(home, { recursive: true })
    })
})

describe('isDaemonRunning', () => {
    it('reads "daemon status"', async () => {
        vi.mocked(runMobilecli).mockResolvedValueOnce({ code: 0, stdout: '{"running":true,"pid":1}', stderr: '' })
        expect(await isDaemonRunning(binary, env)).toBe(true)
        expect(runMobilecli).toHaveBeenCalledWith(binary, ['daemon', 'status'], env, 15_000)

        vi.mocked(runMobilecli).mockResolvedValueOnce({ code: 0, stdout: '{"running":false}', stderr: '' })
        expect(await isDaemonRunning(binary, env)).toBe(false)
    })

    it('takes a failing status as not running', async () => {
        vi.mocked(runMobilecli).mockRejectedValueOnce(new Error('timeout'))
        expect(await isDaemonRunning(binary, env)).toBe(false)
    })
})

describe('stopDaemon', () => {
    it('runs "daemon stop" and does not throw if it fails', async () => {
        vi.mocked(runMobilecli).mockResolvedValueOnce({ code: 0, stdout: '{"status":"ok"}', stderr: '' })
        await stopDaemon(binary, env)
        expect(runMobilecli).toHaveBeenCalledWith(binary, ['daemon', 'stop'], env, 15_000)

        vi.mocked(runMobilecli).mockResolvedValueOnce({ code: 1, stdout: '', stderr: 'boom' })
        await expect(stopDaemon(binary, env)).resolves.toBeUndefined()

        vi.mocked(runMobilecli).mockRejectedValueOnce(new Error('timeout'))
        await expect(stopDaemon(binary, env)).resolves.toBeUndefined()
    })
})

describe('copyDaemonLog and removeDaemonHome', () => {
    it('keeps the log of the daemon and removes its folder', async () => {
        const home = path.join(root, 'home')
        fs.mkdirSync(home)
        fs.writeFileSync(path.join(home, 'daemon.log'), 'daemon 1.0.26 listening')
        const target = path.join(root, 'logs', 'wdio-mobilecli-daemon.log')

        await copyDaemonLog(home, target)
        await removeDaemonHome(home)

        expect(fs.readFileSync(target, 'utf-8')).toBe('daemon 1.0.26 listening')
        expect(fs.existsSync(home)).toBe(false)
    })

    it('does nothing without a log', async () => {
        const target = path.join(root, 'logs', 'wdio-mobilecli-daemon.log')
        await copyDaemonLog(path.join(root, 'nothing'), target)
        expect(fs.existsSync(target)).toBe(false)
    })
})
