import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { EventEmitter } from 'node:events'
import { PassThrough } from 'node:stream'
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'

import { getClientHostname, getListenAddress, getServerArgs, startServer, stopServer } from '../src/server.js'
import { killProcess, spawnMobilecli, type MobilecliProcess } from '../src/run.js'
import type * as Run from '../src/run.js'

vi.mock('@wdio/logger', () => import(path.join(process.cwd(), '__mocks__', '@wdio/logger')))
vi.mock('../src/run.js', async (importOriginal) => ({
    ...await importOriginal<typeof Run>(),
    spawnMobilecli: vi.fn(),
    killProcess: vi.fn()
}))

const binary = { path: '/usr/local/bin/mobilecli', source: 'path' as const, shell: false }

class FakeServer extends EventEmitter {
    pid = 4242
    exitCode: number | null = null
    signalCode: NodeJS.Signals | null = null
    stdout = new PassThrough()
    stderr = new PassThrough()

    exit (code: number) {
        this.exitCode = code
        this.emit('exit', code, null)
        this.emit('close', code, null)
    }
}

let server: FakeServer

beforeEach(() => {
    server = new FakeServer()
    vi.mocked(spawnMobilecli).mockReturnValue(server as unknown as MobilecliProcess)
    vi.mocked(killProcess).mockReset()
})

afterEach(() => {
    vi.unstubAllGlobals()
})

const ready = () => vi.fn().mockResolvedValue({ ok: true, json: async () => ({ status: 'ok' }) })
const options = (overrides = {}) => ({ binary, address: '127.0.0.1', port: 12000, args: {}, env: { MOBILECLI_HOME: '/tmp/home' }, timeout: 2000, ...overrides })

describe('addresses', () => {
    it('always gives --listen a host, so the server does not listen on every address', () => {
        expect(getListenAddress('127.0.0.1', 12000)).toBe('127.0.0.1:12000')
        expect(getListenAddress('::1', 12000)).toBe('[::1]:12000')
    })

    it('connects the sessions to the loopback address of a server on every address', () => {
        expect(getClientHostname('0.0.0.0')).toBe('127.0.0.1')
        expect(getClientHostname('::')).toBe('[::1]')
        expect(getClientHostname('::1')).toBe('[::1]')
        expect(getClientHostname('192.168.1.20')).toBe('192.168.1.20')
    })

    it('passes the flags of the args option', () => {
        expect(getServerArgs('127.0.0.1', 12000, {})).toEqual(['server', 'start', '--listen', '127.0.0.1:12000'])
        expect(getServerArgs('0.0.0.0', 13000, { cors: true, verbose: true, insecureStorage: true })).toEqual([
            'server', 'start', '--listen', '0.0.0.0:13000', '--cors', '--verbose', '--insecure-storage'
        ])
    })
})

describe('startServer', () => {
    it('starts the server and waits until GET / answers', async () => {
        const fetchMock = vi.fn()
            .mockRejectedValueOnce(new TypeError('fetch failed'))
            .mockResolvedValueOnce({ ok: true, json: async () => ({ status: 'ok' }) })
        vi.stubGlobal('fetch', fetchMock)

        const child = await startServer(options())

        expect(child).toBe(server)
        expect(spawnMobilecli).toHaveBeenCalledWith(binary, ['server', 'start', '--listen', '127.0.0.1:12000'], { MOBILECLI_HOME: '/tmp/home' })
        expect(fetchMock).toHaveBeenCalledTimes(2)
        expect(fetchMock.mock.calls[0][0]).toBe('http://127.0.0.1:12000/')
    })

    it('does not take another server on the port for its own', async () => {
        vi.stubGlobal('fetch', vi.fn()
            .mockResolvedValueOnce({ ok: true, json: async () => ({ status: 'busy' }) })
            .mockResolvedValueOnce({ ok: true, json: async () => ({ status: 'ok' }) }))

        await startServer(options())
        expect(fetch).toHaveBeenCalledTimes(2)
    })

    it('fails with the output of the server if it stops before it is ready', async () => {
        vi.stubGlobal('fetch', vi.fn().mockRejectedValue(new TypeError('fetch failed')))

        const started = startServer(options())
        server.stderr.write('server error: listen tcp 127.0.0.1:12000: bind: address already in use\n')
        await new Promise((resolve) => setTimeout(resolve, 10))
        server.exit(1)

        await expect(started).rejects.toThrow(
            'The mobilecli server stopped before it was ready (exit code 1). Port 12000 is in use: set another port with ' +
            '"args.port" of the mobilecli service, or leave it out to get a free port.\n' +
            'server error: listen tcp 127.0.0.1:12000: bind: address already in use'
        )
    })

    it('fails if mobilecli can not be started', async () => {
        vi.stubGlobal('fetch', vi.fn().mockRejectedValue(new TypeError('fetch failed')))

        const started = startServer(options())
        server.emit('error', new Error('spawn EACCES'))

        await expect(started).rejects.toThrow('Could not start mobilecli (/usr/local/bin/mobilecli): spawn EACCES')
    })

    it('fails and stops the server if it does not answer in time', async () => {
        vi.stubGlobal('fetch', vi.fn().mockRejectedValue(new TypeError('fetch failed')))

        await expect(startServer(options({ timeout: 250 }))).rejects.toThrow(
            'The mobilecli server did not answer on http://127.0.0.1:12000/ within 250ms. ' +
            'Raise "startTimeout" of the mobilecli service if it needs more time.'
        )
        // the launcher never gets this server, so startServer stops it
        expect(killProcess).toHaveBeenCalledWith(server, 15_000)
    })

    it('fails and stops the server if the log file can not be written', async () => {
        vi.stubGlobal('fetch', ready())
        const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'wdio-mobilecli-server-'))

        // a folder where the log file should be: opening it fails
        await expect(startServer(options({ logFile: dir }))).rejects.toThrow(/EISDIR/)
        expect(killProcess).toHaveBeenCalledWith(server, 15_000)

        // a file where the folder of the log file should be
        const file = path.join(dir, 'file')
        fs.writeFileSync(file, '')
        await expect(startServer(options({ logFile: path.join(file, 'wdio-mobilecli.log') }))).rejects.toThrow(/EEXIST|ENOTDIR/)
        fs.rmSync(dir, { recursive: true, force: true })
    })

    it('writes the output of the server to the log file', async () => {
        vi.stubGlobal('fetch', ready())
        const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'wdio-mobilecli-server-'))
        const logFile = path.join(dir, 'logs', 'wdio-mobilecli.log')

        await startServer(options({ logFile }))
        server.stderr.write('[INFO] Starting server\n')
        server.stdout.write('{"status":"ok"}\n')
        server.exit(0)
        await new Promise((resolve) => setTimeout(resolve, 50))

        const content = fs.readFileSync(logFile, 'utf-8')
        expect(content).toContain('[INFO] Starting server')
        expect(content).toContain('{"status":"ok"}')
        fs.rmSync(dir, { recursive: true, force: true })
    })
})

describe('stopServer', () => {
    it('stops the server with server.shutdown', async () => {
        const shutdown = vi.fn(async () => {
            setTimeout(() => server.exit(0), 10)
        })

        await stopServer(server as unknown as MobilecliProcess, shutdown)

        expect(shutdown).toHaveBeenCalled()
        expect(killProcess).not.toHaveBeenCalled()
    })

    it('does nothing for a server that stopped', async () => {
        server.exit(0)
        const shutdown = vi.fn()

        await stopServer(server as unknown as MobilecliProcess, shutdown)
        expect(shutdown).not.toHaveBeenCalled()
    })

    it('kills a server that does not stop', async () => {
        vi.useFakeTimers()
        const stopped = stopServer(server as unknown as MobilecliProcess, vi.fn().mockRejectedValue(new Error('fetch failed')))
        await vi.advanceTimersByTimeAsync(15_000)
        await stopped
        vi.useRealTimers()

        expect(killProcess).toHaveBeenCalledWith(server, 15_000)
    })
})
