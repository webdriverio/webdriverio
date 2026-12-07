import { EventEmitter } from 'node:events'
import { spawn } from 'node:child_process'
import { describe, it, expect, vi, beforeEach } from 'vitest'
import treeKill from 'tree-kill'

import { hasExited, killProcess, parseEnvelope, quoteForShell, runMobilecli, spawnMobilecli, waitForExit } from '../src/run.js'

vi.mock('tree-kill', () => ({
    default: vi.fn((_pid: number, _signal: string, cb: (err?: Error) => void) => cb())
}))

/**
 * Node.js itself as the "mobilecli binary": `-e` runs the script in the
 * first argument, so the tests start real processes on every system.
 */
const node = { path: process.execPath, source: 'command' as const, shell: false }

describe('quoteForShell', () => {
    it('leaves a plain argument alone', () => {
        expect(quoteForShell('--device')).toBe('--device')
        expect(quoteForShell('C:\\mobilecli\\mobilecli.cmd')).toBe('C:\\mobilecli\\mobilecli.cmd')
    })

    it('quotes an argument with a space or a character that cmd.exe reads', () => {
        expect(quoteForShell('C:\\Program Files\\mobilecli.cmd')).toBe('"C:\\Program Files\\mobilecli.cmd"')
        expect(quoteForShell('a&b')).toBe('"a&b"')
        expect(quoteForShell('say "hi"')).toBe('"say ""hi"""')
    })
})

describe('spawnMobilecli', () => {
    it('passes the arguments and the environment', async () => {
        const child = spawnMobilecli(node, ['-e', 'process.stdout.write(process.env.MOBILECLI_HOME)'], { ...process.env, MOBILECLI_HOME: '/tmp/home' })
        let stdout = ''
        child.stdout.on('data', (data: Buffer) => { stdout += data.toString() })
        await new Promise((resolve) => child.once('close', resolve))
        expect(stdout).toBe('/tmp/home')
    })
})

describe('runMobilecli', () => {
    it('returns the exit code and the output', async () => {
        const result = await runMobilecli(node, ['-e', 'console.log("{}"); console.error("log"); process.exit(3)'], process.env, 10_000)
        expect(result).toEqual({ code: 3, stdout: '{}\n', stderr: 'log\n' })
    })

    it('fails if mobilecli does not end in time', async () => {
        await expect(runMobilecli(node, ['-e', 'setTimeout(() => {}, 10000)'], process.env, 100))
            .rejects.toThrow('did not end within 100ms')
    })

    it('fails if mobilecli can not be started', async () => {
        await expect(runMobilecli({ ...node, path: '/does/not/exist/mobilecli' }, ['daemon', 'status'], process.env, 10_000))
            .rejects.toThrow('Could not start mobilecli (/does/not/exist/mobilecli)')
    })
})

describe('parseEnvelope', () => {
    it('reads what a command of mobilecli prints', () => {
        expect(parseEnvelope('{"status":"ok","data":{"message":"done"}}')).toEqual({ status: 'ok', data: { message: 'done' } })
        expect(parseEnvelope('not json')).toBeUndefined()
        expect(parseEnvelope('null')).toBeUndefined()
    })
})

describe('waitForExit and hasExited', () => {
    it('knows a process that ended', async () => {
        const child = spawn(process.execPath, ['-e', ''])
        expect(await waitForExit(child, 10_000)).toBe(true)
        expect(hasExited(child)).toBe(true)
        expect(await waitForExit(child, 10_000)).toBe(true)
    })

    it('gives up after the timeout', async () => {
        const child = Object.assign(new EventEmitter(), { exitCode: null, signalCode: null })
        expect(await waitForExit(child, 10)).toBe(false)
    })
})

describe('killProcess', () => {
    beforeEach(() => {
        vi.mocked(treeKill).mockClear()
    })

    const fakeProcess = () => Object.assign(new EventEmitter(), { pid: 42, exitCode: null as number | null, signalCode: null })

    it('stops the process tree with SIGTERM', async () => {
        const child = fakeProcess()
        vi.mocked(treeKill).mockImplementationOnce((_pid, _signal, cb) => {
            child.exitCode = 0
            child.emit('exit')
            cb?.()
        })

        await killProcess(child, 1000)
        expect(vi.mocked(treeKill).mock.calls.map((call) => call[1])).toEqual(['SIGTERM'])
    })

    it('uses SIGKILL if SIGTERM does not stop it', async () => {
        await killProcess(fakeProcess(), 10)
        expect(vi.mocked(treeKill).mock.calls.map((call) => call[1])).toEqual(['SIGTERM', 'SIGKILL'])
    })

    it('does nothing for a process that ended', async () => {
        await killProcess({ ...fakeProcess(), exitCode: 0 }, 10)
        expect(treeKill).not.toHaveBeenCalled()
    })
})
