import path from 'node:path'
import { describe, it, expect, vi, beforeEach } from 'vitest'

import { prepareDevices, shutdownDevices, type ListedDevice, type PrepareOptions } from '../src/devices.js'
import { runMobilecli } from '../src/run.js'
import type * as Run from '../src/run.js'
import type { Target } from '../src/capabilities.js'

vi.mock('@wdio/logger', () => import(path.join(process.cwd(), '__mocks__', '@wdio/logger')))
vi.mock('../src/run.js', async (importOriginal) => ({
    ...await importOriginal<typeof Run>(),
    runMobilecli: vi.fn()
}))
vi.mock('node:timers/promises', () => ({ setTimeout: vi.fn().mockResolvedValue(undefined) }))

const EMULATOR: ListedDevice = { id: 'Pixel_8_API_35', name: 'Pixel 8 API 35', platform: 'android', type: 'emulator', state: 'offline' }
const SIMULATOR: ListedDevice = { id: 'B5A7-SIM', name: 'iPhone 17', platform: 'ios', type: 'simulator', state: 'online' }
const PHONE: ListedDevice = { id: '00008110-REAL', name: 'iPhone of Wim', platform: 'ios', type: 'real', state: 'offline' }

const target = (capabilities: WebdriverIO.Capabilities): Target => ({ capabilities, options: capabilities, isMultiRemoteInstance: false })

const binary = { path: '/usr/local/bin/mobilecli', source: 'path' as const, shell: false }
const options = (overrides: Partial<PrepareOptions> = {}): PrepareOptions => ({
    bootDevices: true,
    headed: false,
    installAgent: true,
    binary,
    env: { MOBILECLI_HOME: '/tmp/home' },
    cwd: '/project',
    ...overrides
})

/**
 * a server that knows `devices`; `device.boot` brings a device online
 */
function createRpc (devices: ListedDevice[], resolve?: () => Promise<unknown>) {
    const state = devices.map((device) => ({ ...device }))
    return {
        call: vi.fn(async (method: string, params: Record<string, unknown> = {}) => {
            switch (method) {
            case 'devices.list':
                return { devices: state.map((device) => ({ ...device })) }
            case 'device.boot':
                state.find((device) => device.id === params.deviceId)!.state = 'online'
                return { message: 'booted' }
            case 'device.resolve':
                return resolve ? resolve() : { id: state[0].id, platform: state[0].platform, type: state[0].type }
            case 'device.shutdown':
                return { message: 'shut down' }
            }
            throw new Error(`unexpected ${method}`)
        })
    }
}

beforeEach(() => {
    vi.mocked(runMobilecli).mockReset()
    vi.mocked(runMobilecli).mockResolvedValue({ code: 0, stdout: '{"status":"ok","data":{"message":"Agent is already installed"}}', stderr: '' })
})

describe('prepareDevices', () => {
    it('starts an emulator that is not running and returns its id', async () => {
        const rpc = createRpc([EMULATOR])
        const booted: string[] = []

        await prepareDevices(rpc, [target({ 'mobilecli:udid': EMULATOR.id })], options({ headed: true }), booted)

        expect(rpc.call).toHaveBeenCalledWith('device.boot', { deviceId: EMULATOR.id, headed: true }, 180_000)
        expect(booted).toEqual([EMULATOR.id])
        // Android needs no agent
        expect(runMobilecli).not.toHaveBeenCalled()
    })

    it('leaves a running device alone', async () => {
        const rpc = createRpc([{ ...EMULATOR, state: 'online' }])
        const booted: string[] = []

        await prepareDevices(rpc, [target({ 'mobilecli:udid': EMULATOR.id }), target({ 'mobilecli:udid': EMULATOR.id })], options(), booted)

        expect(rpc.call).not.toHaveBeenCalledWith('device.boot', expect.anything(), expect.anything())
        expect(booted).toEqual([])
    })

    it('names the devices that mobilecli knows if the udid is not one of them', async () => {
        const rpc = createRpc([EMULATOR, SIMULATOR])

        await expect(prepareDevices(rpc, [target({ 'mobilecli:udid': 'nope' })], options())).rejects.toThrow(
            'mobilecli does not know the device "nope" of "mobilecli:udid". The devices it knows: ' +
            'Pixel 8 API 35 (Pixel_8_API_35, android emulator, offline), iPhone 17 (B5A7-SIM, ios simulator, online).'
        )
    })

    it('can not start a real device', async () => {
        await expect(prepareDevices(createRpc([PHONE]), [target({ 'mobilecli:udid': PHONE.id })], options()))
            .rejects.toThrow('The device iPhone of Wim (00008110-REAL) is not connected. Connect it and unlock it.')
    })

    it('does not start a device if bootDevices is off', async () => {
        await expect(prepareDevices(createRpc([EMULATOR]), [target({ 'mobilecli:udid': EMULATOR.id })], options({ bootDevices: false })))
            .rejects.toThrow('The emulator Pixel 8 API 35 (Pixel_8_API_35) is not running. Start it, or set "bootDevices: true" in the options of the mobilecli service.')
    })

    it('fails if a started device does not come online, and keeps it for the shutdown', async () => {
        const rpc = createRpc([EMULATOR])
        rpc.call.mockImplementation(async (method: string) => method === 'devices.list' ? { devices: [EMULATOR] } : {})
        const now = vi.spyOn(Date, 'now')
        now.mockReturnValueOnce(0).mockReturnValueOnce(0).mockReturnValue(200_000)
        const booted: string[] = []

        await expect(prepareDevices(rpc, [target({ 'mobilecli:udid': EMULATOR.id })], options(), booted))
            .rejects.toThrow('The emulator Pixel 8 API 35 (Pixel_8_API_35) was started, but did not come online within 180000ms.')
        expect(booted).toEqual([EMULATOR.id])
        now.mockRestore()
    })

    it('keeps a device for the shutdown while its boot runs', async () => {
        const rpc = createRpc([EMULATOR])
        const booted: string[] = []
        rpc.call.mockImplementation(async (method: string) => {
            if (method === 'devices.list') {
                return { devices: [EMULATOR] }
            }
            // the run is stopped (Ctrl+C) or the call fails while the device boots
            expect(booted).toEqual([EMULATOR.id])
            throw new Error('socket hang up')
        })

        await expect(prepareDevices(rpc, [target({ 'mobilecli:udid': EMULATOR.id })], options(), booted)).rejects.toThrow('socket hang up')
        expect(booted).toEqual([EMULATOR.id])
    })

    it('does not keep a device that it does not start', async () => {
        const booted: string[] = []
        await expect(prepareDevices(createRpc([EMULATOR]), [target({ 'mobilecli:udid': EMULATOR.id })], options({ bootDevices: false }), booted))
            .rejects.toThrow('is not running')
        expect(booted).toEqual([])
    })

    it('keeps the ids of started devices if a later step fails', async () => {
        const rpc = createRpc([EMULATOR, PHONE])
        const booted: string[] = []

        await expect(prepareDevices(rpc, [target({ 'mobilecli:udid': EMULATOR.id }), target({ 'mobilecli:udid': PHONE.id })], options(), booted))
            .rejects.toThrow('is not connected')
        expect(booted).toEqual([EMULATOR.id])
    })

    it('checks that a session without udid finds one device', async () => {
        const rpc = createRpc([SIMULATOR], async () => {
            throw new Error('multiple devices found (2), please specify --device or MOBILECLI_DEVICE with one of: a, b')
        })

        await expect(prepareDevices(rpc, [target({ platformName: 'iOS' })], options())).rejects.toThrow(
            'mobilecli could not pick a device for the capabilities without "mobilecli:udid": multiple devices found (2), ' +
            'please specify --device or MOBILECLI_DEVICE with one of: a, b. Set "mobilecli:udid" to the id of a device, see "mobilecli devices".'
        )
    })

    it('installs the agent on an iOS device', async () => {
        const rpc = createRpc([SIMULATOR])

        await prepareDevices(rpc, [target({ platformName: 'iOS' })], options())

        expect(runMobilecli).toHaveBeenCalledWith(binary, ['agent', 'install', '--device', SIMULATOR.id], { MOBILECLI_HOME: '/tmp/home' }, 300_000)
    })

    it('passes the provisioning profile, relative to the project', async () => {
        await prepareDevices(createRpc([SIMULATOR]), [target({ 'mobilecli:udid': SIMULATOR.id })], options({ provisioningProfile: 'certs/dev.mobileprovision' }))

        expect(vi.mocked(runMobilecli).mock.calls[0][1]).toEqual([
            'agent', 'install', '--device', SIMULATOR.id, '--provisioning-profile', path.resolve('/project', 'certs/dev.mobileprovision')
        ])
    })

    it('does not touch the agent if installAgent is off', async () => {
        await prepareDevices(createRpc([SIMULATOR]), [target({ platformName: 'iOS' })], options({ installAgent: false }))
        expect(runMobilecli).not.toHaveBeenCalled()
    })

    it('says to set provisioningProfile for a real iOS device without the agent', async () => {
        vi.mocked(runMobilecli).mockResolvedValueOnce({
            code: 1,
            stdout: '{"status":"error","error":"--provisioning-profile is required for real iOS devices"}',
            stderr: ''
        })
        const rpc = createRpc([{ ...PHONE, state: 'online' }])

        await expect(prepareDevices(rpc, [target({ 'mobilecli:udid': PHONE.id })], options())).rejects.toThrow(
            'The mobilecli agent is not installed on the real iOS device 00008110-REAL. ' +
            'Set "provisioningProfile" in the options of the mobilecli service to a .mobileprovision file to install it.'
        )
    })

    it('passes on another error of the agent install', async () => {
        vi.mocked(runMobilecli).mockResolvedValueOnce({ code: 1, stdout: '', stderr: 'download failed' })

        await expect(prepareDevices(createRpc([SIMULATOR]), [target({ platformName: 'iOS' })], options()))
            .rejects.toThrow('Could not install the mobilecli agent on B5A7-SIM: download failed')
    })
})

describe('shutdownDevices', () => {
    it('shuts down every device and goes on after a failure', async () => {
        const rpc = { call: vi.fn().mockRejectedValueOnce(new Error('gone')).mockResolvedValueOnce({}) }

        await shutdownDevices(rpc, ['a', 'b'])

        expect(rpc.call).toHaveBeenCalledWith('device.shutdown', { deviceId: 'a' }, 180_000)
        expect(rpc.call).toHaveBeenCalledWith('device.shutdown', { deviceId: 'b' }, 180_000)
    })
})
