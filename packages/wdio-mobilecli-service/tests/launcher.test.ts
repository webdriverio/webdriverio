import path from 'node:path'
import { EventEmitter } from 'node:events'
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import getPort from 'get-port'
import logger from '@wdio/logger'
import { SevereServiceError } from 'webdriverio'
import { findMobilecli, MobilecliNotFoundError } from '@wdio/mobilecli-driver'
import type { Capabilities, Options } from '@wdio/types'

import MobilecliLauncher from '../src/launcher.js'
import type * as Protocol from '../src/protocol.js'
import type * as Server from '../src/server.js'
import type * as Daemon from '../src/daemon.js'
import type * as Run from '../src/run.js'
import { askToSetProtocol, canAsk, resolveDriver } from '../src/protocol.js'
import { startServer, stopServer } from '../src/server.js'
import { prepareDevices, shutdownDevices } from '../src/devices.js'
import {
    copyDaemonLog, createDaemonHome, isDaemonRunning, removeDaemonHome, removeDaemonHomeSync, stopDaemon
} from '../src/daemon.js'
import { runMobilecliSync } from '../src/run.js'

vi.mock('@wdio/logger', () => import(path.join(process.cwd(), '__mocks__', '@wdio/logger')))
vi.mock('get-port', () => ({ default: vi.fn() }))

const rpcCall = vi.fn()
vi.mock('@wdio/mobilecli-driver', () => ({
    findMobilecli: vi.fn(),
    MobilecliNotFoundError: class extends Error {},
    RpcClient: class {
        url: string
        call = rpcCall
        constructor (url: string) {
            this.url = url
        }
    }
}))
vi.mock('../src/protocol.js', async (importOriginal) => ({
    ...await importOriginal<typeof Protocol>(),
    resolveDriver: vi.fn(),
    isDriverProtocol: vi.fn(async (protocol?: string) => protocol === '@wdio/mobilecli-driver'),
    canAsk: vi.fn(),
    askToSetProtocol: vi.fn()
}))
vi.mock('../src/server.js', async (importOriginal) => ({
    ...await importOriginal<typeof Server>(),
    startServer: vi.fn(),
    stopServer: vi.fn()
}))
vi.mock('../src/devices.js', () => ({
    prepareDevices: vi.fn(),
    shutdownDevices: vi.fn()
}))
vi.mock('../src/daemon.js', async (importOriginal) => ({
    HOME_ENV: (await importOriginal<typeof Daemon>()).HOME_ENV,
    createDaemonHome: vi.fn(),
    isDaemonRunning: vi.fn(),
    stopDaemon: vi.fn(),
    copyDaemonLog: vi.fn(),
    removeDaemonHome: vi.fn(),
    removeDaemonHomeSync: vi.fn(),
}))
vi.mock('../src/run.js', async (importOriginal) => ({
    ...await importOriginal<typeof Run>(),
    runMobilecliSync: vi.fn()
}))

const log = logger('@wdio/mobilecli-service')
const DRIVER = '@wdio/mobilecli-driver'
const HOME = '/tmp/wdio-mobilecli-abc123'
const binary = { path: '/project/node_modules/.bin/mobilecli-darwin-arm64', source: 'project' as const, shell: false }

let server: EventEmitter & { exitCode: number | null, signalCode: NodeJS.Signals | null, kill: ReturnType<typeof vi.fn> }
let exitListeners: number

const config = (overrides: Partial<Options.Testrunner> = {}) => ({
    rootDir: '/project',
    outputDir: '/project/logs',
    automationProtocol: DRIVER,
    ...overrides
}) as Options.Testrunner

async function prepare (options: ConstructorParameters<typeof MobilecliLauncher>[0], caps: unknown, conf = config()) {
    const launcher = new MobilecliLauncher(options, caps as Capabilities.TestrunnerCapabilities, conf)
    await launcher.onPrepare(conf, caps as Capabilities.TestrunnerCapabilities)
    return launcher
}

beforeEach(() => {
    vi.clearAllMocks()
    exitListeners = process.listenerCount('exit')
    server = Object.assign(new EventEmitter(), { exitCode: null, signalCode: null, kill: vi.fn() })
    vi.mocked(getPort).mockResolvedValue(12000)
    vi.mocked(resolveDriver).mockResolvedValue({ entry: '/project/node_modules/@wdio/mobilecli-driver/build/index.js', specifier: DRIVER })
    vi.mocked(findMobilecli).mockResolvedValue(binary)
    vi.mocked(createDaemonHome).mockResolvedValue(HOME)
    vi.mocked(startServer).mockResolvedValue(server as never)
    vi.mocked(prepareDevices).mockResolvedValue(undefined)
    vi.mocked(canAsk).mockReturnValue(false)
})

afterEach(() => {
    // a test that ends without onComplete leaves its exit handler behind
    for (const listener of process.listeners('exit').slice(exitListeners)) {
        process.off('exit', listener)
    }
})

describe('onPrepare', () => {
    it('starts the server for the sessions on the driver and points them to it', async () => {
        const caps = [{ platformName: 'Android', 'mobilecli:udid': 'emulator-5554' }]

        await prepare({}, caps)

        expect(caps[0]).toEqual({
            platformName: 'Android', 'mobilecli:udid': 'emulator-5554',
            protocol: 'http', hostname: '127.0.0.1', port: 12000, path: '/'
        })
        expect(findMobilecli).toHaveBeenCalledWith({ command: undefined, cwd: '/project' })
        expect(startServer).toHaveBeenCalledWith({
            binary,
            address: '127.0.0.1',
            port: 12000,
            args: {},
            env: expect.objectContaining({ MOBILECLI_HOME: HOME }),
            timeout: 30_000,
            logFile: path.resolve('/project/logs', 'wdio-mobilecli.log')
        })
        expect(prepareDevices).toHaveBeenCalledWith(
            expect.objectContaining({ url: 'http://127.0.0.1:12000/rpc' }),
            [expect.objectContaining({ capabilities: caps[0] })],
            {
                bootDevices: true,
                headed: false,
                installAgent: true,
                provisioningProfile: undefined,
                binary,
                env: expect.objectContaining({ MOBILECLI_HOME: HOME }),
                cwd: '/project'
            },
            []
        )
    })

    it('passes the options of the service on', async () => {
        vi.mocked(getPort).mockResolvedValue(13000)
        await prepare({
            command: './bin/mobilecli',
            args: { address: '0.0.0.0', port: 13000, cors: true },
            logPath: '/var/log/mobilecli.log',
            startTimeout: 60_000,
            headed: true,
            bootDevices: false,
            installAgent: false,
            provisioningProfile: 'dev.mobileprovision'
        }, [{ platformName: 'iOS' }])

        expect(findMobilecli).toHaveBeenCalledWith({ command: './bin/mobilecli', cwd: '/project' })
        expect(startServer).toHaveBeenCalledWith(expect.objectContaining({
            address: '0.0.0.0',
            args: { address: '0.0.0.0', port: 13000, cors: true },
            timeout: 60_000,
            logFile: path.resolve('/var/log/mobilecli.log')
        }))
        expect(vi.mocked(prepareDevices).mock.calls[0][2]).toEqual(expect.objectContaining({
            bootDevices: false, headed: true, installAgent: false, provisioningProfile: 'dev.mobileprovision'
        }))
    })

    it('connects the sessions to the loopback address of a server on every address', async () => {
        const caps = [{ platformName: 'iOS' }]
        await prepare({ args: { address: '0.0.0.0' } }, caps)
        expect(caps[0]).toEqual(expect.objectContaining({ hostname: '127.0.0.1' }))
    })

    it('stops the run for any error, not only for its own', async () => {
        vi.mocked(startServer).mockRejectedValueOnce(Object.assign(new Error('EISDIR: illegal operation on a directory, open \'/logs\''), { code: 'EISDIR' }))

        const error = await prepare({}, [{ 'mobilecli:udid': 'emulator-5554' }]).catch((err: Error) => err)

        // WebdriverIO only stops the run for a SevereServiceError of a service
        expect(error).toBeInstanceOf(SevereServiceError)
        expect((error as Error).message).toBe('The mobilecli service could not prepare the run: EISDIR: illegal operation on a directory, open \'/logs\'')
    })

    it('fails if the port of args.port is in use', async () => {
        vi.mocked(getPort).mockResolvedValue(12001)

        await expect(prepare({ args: { port: 12000 } }, [{ platformName: 'iOS' }])).rejects.toThrow(
            'Port 12000 of "args.port" is in use. Set another port, or leave "args.port" out to get a free port.'
        )
        expect(startServer).not.toHaveBeenCalled()
    })

    it('takes 12000, or a free port near it', async () => {
        await prepare({}, [{ platformName: 'iOS' }])
        expect(getPort).toHaveBeenCalledWith({ port: 12000 })
    })

    it('wants args as an object', async () => {
        await expect(prepare({ args: ['--cors'] as never }, [{ platformName: 'iOS' }]))
            .rejects.toThrow('The "args" option of the mobilecli service must be an object, e.g. { port: 12000 }.')
    })

    it('fails if the driver is not installed', async () => {
        vi.mocked(resolveDriver).mockRejectedValueOnce(new Error('@wdio/mobilecli-driver is not installed.'))

        await expect(prepare({}, [{ platformName: 'iOS' }])).rejects.toThrow('@wdio/mobilecli-driver is not installed.')
        expect(startServer).not.toHaveBeenCalled()
    })

    it('says how to point to mobilecli if it is not installed', async () => {
        vi.mocked(findMobilecli).mockRejectedValueOnce(new MobilecliNotFoundError('mobilecli is not installed. Install it in your project with "npm i -D mobilecli".'))

        await expect(prepare({}, [{ platformName: 'iOS' }])).rejects.toThrow(
            'mobilecli is not installed. Install it in your project with "npm i -D mobilecli". ' +
            'The mobilecli service needs mobilecli to start its server. ' +
            'To use a mobilecli that is installed elsewhere, set the "command" option of the mobilecli service to its path.'
        )
    })

    it('starts nothing without a session for mobilecli', async () => {
        await prepare({}, [{ browserName: 'chrome' }], config({ automationProtocol: 'webdriver' }))

        expect(log.warn).toHaveBeenCalledWith('Could not find a capability for mobilecli, the mobilecli server is not started')
        expect(startServer).not.toHaveBeenCalled()
    })

    it('leaves sessions on a device cloud alone', async () => {
        const caps = [{ platformName: 'Android', 'bstack:options': {} }, { platformName: 'Android' }]
        await prepare({}, caps)

        expect(caps[0]).not.toHaveProperty('port')
        expect(caps[1]).toHaveProperty('port', 12000)
    })

    it('logs when the server stops during the run', async () => {
        await prepare({}, [{ platformName: 'iOS' }])
        server.emit('exit', 1, null)
        expect(log.error).toHaveBeenCalledWith('The mobilecli server stopped during the run (exit code 1)')
    })
})

describe('automationProtocol', () => {
    it('fails without the driver as protocol if it can not ask', async () => {
        await expect(prepare({}, [{ platformName: 'Android' }], config({ automationProtocol: undefined }))).rejects.toThrow(
            'The mobilecli service found 1 capability for mobilecli, but "automationProtocol" is not "@wdio/mobilecli-driver". ' +
            'Add automationProtocol: \'@wdio/mobilecli-driver\' to your config.'
        )
        expect(startServer).not.toHaveBeenCalled()
    })

    it('sets the protocol in the arguments of every worker if the user agrees', async () => {
        vi.mocked(canAsk).mockReturnValue(true)
        vi.mocked(askToSetProtocol).mockResolvedValue(true)
        const caps = [{ 'mobilecli:udid': 'emulator-5554' }, { alwaysMatch: { platformName: 'iOS' } }]

        const launcher = await prepare({}, caps, config({ automationProtocol: undefined }))

        expect(askToSetProtocol).toHaveBeenCalledWith(2)
        expect(caps[0]).toHaveProperty('port', 12000)

        /**
         * the CLI starts workers at the same time and passes them one
         * arguments object, so no worker may take the protocol out again
         */
        const args: Record<string, unknown> = {}
        launcher.onWorkerStart('0-0', caps[0], [], args)
        launcher.onWorkerStart('1-0', caps[1] as WebdriverIO.Capabilities, [], args)
        expect(args.automationProtocol).toBe(DRIVER)
    })

    it('does not set the protocol for a run that also has capabilities for other drivers', async () => {
        vi.mocked(canAsk).mockReturnValue(true)
        vi.mocked(askToSetProtocol).mockResolvedValue(true)

        await expect(prepare({}, [{ 'mobilecli:udid': 'emulator-5554' }, { browserName: 'chrome' }], config({ automationProtocol: undefined })))
            .rejects.toThrow(
                'The mobilecli service found 1 capability for mobilecli, but "automationProtocol" is not "@wdio/mobilecli-driver". ' +
                'The run also has capabilities that do not run on mobilecli, and "automationProtocol" in a config applies to all of them. ' +
                'Put the capabilities for mobilecli in a config file of their own, with automationProtocol: \'@wdio/mobilecli-driver\'.'
            )
        expect(askToSetProtocol).not.toHaveBeenCalled()
        expect(startServer).not.toHaveBeenCalled()
    })

    it('sets the protocol on a multi-remote instance next to an instance with its own protocol', async () => {
        vi.mocked(canAsk).mockReturnValue(true)
        vi.mocked(askToSetProtocol).mockResolvedValue(true)
        const caps = {
            phone: { capabilities: { platformName: 'Android' } },
            browser: { automationProtocol: 'webdriver', capabilities: { browserName: 'chrome' } }
        }

        const launcher = await prepare({}, caps, config({ automationProtocol: undefined }))

        expect(caps.phone).toEqual(expect.objectContaining({ automationProtocol: DRIVER, port: 12000 }))
        expect(caps.browser).not.toHaveProperty('port')
        const args: Record<string, unknown> = {}
        launcher.onWorkerStart('0-0', {}, [], args)
        expect(args).toEqual({})
    })

    it('sets the protocol on a multi-remote instance', async () => {
        vi.mocked(canAsk).mockReturnValue(true)
        vi.mocked(askToSetProtocol).mockResolvedValue(true)
        const caps = { phone: { capabilities: { platformName: 'Android' } } }

        const launcher = await prepare({}, caps, config({ automationProtocol: undefined }))

        expect(caps.phone).toEqual(expect.objectContaining({ automationProtocol: DRIVER, port: 12000 }))
        const args: Record<string, unknown> = {}
        launcher.onWorkerStart('0-0', {}, [], args)
        expect(args).toEqual({})
    })

    it('starts nothing for the sessions if the user says no', async () => {
        vi.mocked(canAsk).mockReturnValue(true)
        vi.mocked(askToSetProtocol).mockResolvedValue(false)

        await prepare({}, [{ platformName: 'Android' }], config({ automationProtocol: undefined }))

        expect(log.warn).toHaveBeenCalledWith('1 capability does not run on the Mobilecli engine, the mobilecli server is not started for them')
        expect(startServer).not.toHaveBeenCalled()
    })

    it('does not ask when the protocol is the driver', async () => {
        await prepare({}, [{ platformName: 'Android' }])
        expect(askToSetProtocol).not.toHaveBeenCalled()
    })
})

describe('onComplete', () => {
    it('undoes everything onPrepare did, in order', async () => {
        vi.mocked(prepareDevices).mockImplementation(async (_rpc, _targets, _options, booted = []) => {
            booted.push('Pixel_8_API_35')
        })
        const launcher = await prepare({}, [{ 'mobilecli:udid': 'Pixel_8_API_35' }])
        expect(process.listenerCount('exit')).toBe(exitListeners + 1)

        await launcher.onComplete()

        expect(shutdownDevices).toHaveBeenCalledWith(expect.objectContaining({ url: 'http://127.0.0.1:12000/rpc' }), ['Pixel_8_API_35'])
        expect(stopServer).toHaveBeenCalledWith(server, expect.any(Function))
        expect(stopDaemon).toHaveBeenCalledWith(binary, expect.objectContaining({ MOBILECLI_HOME: HOME }))
        expect(copyDaemonLog).toHaveBeenCalledWith(HOME, path.resolve('/project/logs', 'wdio-mobilecli-daemon.log'))
        expect(removeDaemonHome).toHaveBeenCalledWith(HOME)
        expect(process.listenerCount('exit')).toBe(exitListeners)

        const order = [shutdownDevices, stopServer, stopDaemon, removeDaemonHome]
            .map((fn) => vi.mocked(fn).mock.invocationCallOrder[0])
        expect(order).toEqual([...order].sort((a, b) => a - b))

        // the server is stopped with its own shutdown call
        await vi.mocked(stopServer).mock.calls[0][1]()
        expect(rpcCall).toHaveBeenCalledWith('server.shutdown', {}, 15_000)
    })

    it('keeps the devices running with shutdownDevices off', async () => {
        vi.mocked(prepareDevices).mockImplementation(async (_rpc, _targets, _options, booted = []) => {
            booted.push('Pixel_8_API_35')
        })
        const launcher = await prepare({ shutdownDevices: false }, [{ 'mobilecli:udid': 'Pixel_8_API_35' }])
        await launcher.onComplete()
        expect(shutdownDevices).not.toHaveBeenCalled()
    })

    it('shuts down the devices it started before onPrepare failed', async () => {
        vi.mocked(prepareDevices).mockImplementation(async (_rpc, _targets, _options, booted = []) => {
            booted.push('Pixel_8_API_35')
            throw new Error('the agent could not be installed')
        })
        const launcher = new MobilecliLauncher({}, [{ 'mobilecli:udid': 'Pixel_8_API_35' }] as never, config())
        await expect(launcher.onPrepare(config(), [{ 'mobilecli:udid': 'Pixel_8_API_35' }] as never)).rejects.toThrow('the agent could not be installed')

        await launcher.onComplete()
        expect(shutdownDevices).toHaveBeenCalledWith(expect.anything(), ['Pixel_8_API_35'])
        expect(stopServer).toHaveBeenCalled()
    })

    it('does nothing when nothing was started', async () => {
        const launcher = await prepare({}, [{ browserName: 'chrome' }], config({ automationProtocol: 'webdriver' }))
        await launcher.onComplete()

        expect(stopServer).not.toHaveBeenCalled()
        expect(stopDaemon).not.toHaveBeenCalled()
        expect(removeDaemonHome).not.toHaveBeenCalled()
    })

    it('writes no daemon log without logPath and outputDir', async () => {
        const launcher = await prepare({}, [{ platformName: 'iOS' }], config({ outputDir: undefined }))
        await launcher.onComplete()

        expect(vi.mocked(startServer).mock.calls[0][0].logFile).toBeUndefined()
        expect(copyDaemonLog).not.toHaveBeenCalled()
        expect(removeDaemonHome).toHaveBeenCalledWith(HOME)
    })
})

describe('a shared daemon (isolateDaemon: false)', () => {
    it('stops a daemon that it started', async () => {
        vi.mocked(isDaemonRunning).mockResolvedValue(false)
        const launcher = await prepare({ isolateDaemon: false }, [{ platformName: 'iOS' }])

        expect(createDaemonHome).not.toHaveBeenCalled()
        expect(vi.mocked(startServer).mock.calls[0][0].env).toBe(process.env)
        await launcher.onComplete()
        expect(stopDaemon).toHaveBeenCalledWith(binary, process.env)
        expect(removeDaemonHome).not.toHaveBeenCalled()
    })

    it('leaves a daemon running that was there before the run', async () => {
        vi.mocked(isDaemonRunning).mockResolvedValue(true)
        const launcher = await prepare({ isolateDaemon: false }, [{ platformName: 'iOS' }])

        await launcher.onComplete()
        expect(stopDaemon).not.toHaveBeenCalled()
        expect(log.info).toHaveBeenCalledWith('A mobilecli daemon already runs, it is left running when the run ends')
    })
})

describe('a run that is stopped (Ctrl+C)', () => {
    it('stops its server, shuts down its devices, stops its daemon and removes its folder when the process exits', async () => {
        vi.mocked(prepareDevices).mockImplementation(async (_rpc, _targets, _options, booted = []) => {
            booted.push('Pixel_8_API_35')
        })
        await prepare({}, [{ 'mobilecli:udid': 'Pixel_8_API_35' }])

        const handler = process.listeners('exit').at(-1) as () => void
        handler()

        const env = expect.objectContaining({ MOBILECLI_HOME: HOME })
        expect(server.kill).toHaveBeenCalled()
        expect(runMobilecliSync).toHaveBeenNthCalledWith(1, binary, ['device', 'shutdown', '--device', 'Pixel_8_API_35'], env, 180_000)
        expect(runMobilecliSync).toHaveBeenNthCalledWith(2, binary, ['daemon', 'stop'], env, 15_000)
        expect(removeDaemonHomeSync).toHaveBeenCalledWith(HOME)
    })
})
