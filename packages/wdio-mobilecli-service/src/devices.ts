import path from 'node:path'
import { setTimeout as sleep } from 'node:timers/promises'

import logger from '@wdio/logger'
import { SevereServiceError } from 'webdriverio'
import type { MobilecliBinary, ResolvedDevice, RpcClient } from '@wdio/mobilecli-driver'

import { AGENT_INSTALL_TIMEOUT, BOOT_INTERVAL, BOOT_TIMEOUT, PACKAGE_NAME, REQUEST_TIMEOUT } from './constants.js'
import { parseEnvelope, runMobilecli } from './run.js'
import type { Target } from './capabilities.js'

const log = logger(PACKAGE_NAME)

/**
 * `devices.list` of mobilecli
 */
export interface ListedDevice {
    id: string
    name: string
    platform: string
    type: 'real' | 'simulator' | 'emulator' | string
    version?: string
    state: 'online' | 'offline' | string
}

/**
 * the calls of the server that the service makes
 */
export type Rpc = Pick<RpcClient, 'call'>

export interface PrepareOptions {
    bootDevices: boolean
    headed: boolean
    installAgent: boolean
    provisioningProfile?: string
    binary: MobilecliBinary
    env: NodeJS.ProcessEnv
    /**
     * the folder that a relative `provisioningProfile` is relative to
     */
    cwd?: string
}

/**
 * Get the devices of the sessions ready before the first worker starts:
 * - start the emulator or simulator of a `mobilecli:udid` that is not running
 * - check that a session without `mobilecli:udid` finds exactly one device
 * - install or update the agent of mobilecli on iOS devices
 *
 * @param booted  gets the ids of the devices that the service starts, also
 *                when a later step fails
 * @throws a `SevereServiceError` if a session would not find its device
 */
export async function prepareDevices (rpc: Rpc, targets: Target[], options: PrepareOptions, booted: string[] = []) {
    const ready = new Map<string, ResolvedDevice>()
    const udids = [...new Set(targets.map((target) => target.capabilities['mobilecli:udid']).filter((udid): udid is string => Boolean(udid)))]

    if (udids.length > 0) {
        const devices = await listDevices(rpc)
        for (const udid of udids) {
            const device = devices.find((candidate) => candidate.id === udid)
            if (!device) {
                throw new SevereServiceError(
                    `mobilecli does not know the device "${udid}" of "mobilecli:udid". ` +
                    `The devices it knows: ${describeDevices(devices)}.`
                )
            }
            if (device.state !== 'online') {
                await bootDevice(rpc, device, options, booted)
            }
            ready.set(device.id, device)
        }
    }

    if (targets.some((target) => !target.capabilities['mobilecli:udid'])) {
        const device = await rpc.call<ResolvedDevice>('device.resolve', {}, REQUEST_TIMEOUT).catch((err: Error) => {
            throw new SevereServiceError(
                `mobilecli could not pick a device for the capabilities without "mobilecli:udid": ${err.message}. ` +
                'Set "mobilecli:udid" to the id of a device, see "mobilecli devices".'
            )
        })
        ready.set(device.id, device)
    }

    if (options.installAgent) {
        for (const device of ready.values()) {
            if (device.platform === 'ios') {
                await installAgent(device, options)
            }
        }
    }
}

async function listDevices (rpc: Rpc) {
    const result = await rpc.call<{ devices?: ListedDevice[] }>('devices.list', { includeOffline: true }, REQUEST_TIMEOUT)
    return result?.devices || []
}

function describeDevices (devices: ListedDevice[]) {
    if (devices.length === 0) {
        return 'none'
    }
    return devices.map((device) => `${device.name} (${device.id}, ${device.platform} ${device.type}, ${device.state})`).join(', ')
}

function describe (device: ListedDevice) {
    return `${device.name} (${device.id})`
}

/**
 * Start an emulator or simulator and wait until mobilecli reports it as
 * online. A real device can only be connected by hand. The device goes in
 * `booted` before the boot starts, so a boot that fails or is stopped on the
 * way is shut down too.
 */
async function bootDevice (rpc: Rpc, device: ListedDevice, options: PrepareOptions, booted: string[]) {
    if (device.type === 'real') {
        throw new SevereServiceError(`The device ${describe(device)} is not connected. Connect it and unlock it.`)
    }
    if (!options.bootDevices) {
        throw new SevereServiceError(
            `The ${device.type} ${describe(device)} is not running. Start it, or set "bootDevices: true" in the options of the mobilecli service.`
        )
    }

    log.info(`Starting the ${device.type} ${describe(device)}${options.headed ? ' with a window' : ''}`)
    booted.push(device.id)
    await rpc.call('device.boot', { deviceId: device.id, headed: options.headed }, BOOT_TIMEOUT)

    const deadline = Date.now() + BOOT_TIMEOUT
    while (Date.now() < deadline) {
        const current = (await listDevices(rpc)).find((candidate) => candidate.id === device.id)
        if (current?.state === 'online') {
            log.info(`The ${device.type} ${describe(device)} is running`)
            return
        }
        await sleep(BOOT_INTERVAL)
    }
    throw new SevereServiceError(`The ${device.type} ${describe(device)} was started, but did not come online within ${BOOT_TIMEOUT}ms.`)
}

/**
 * `mobilecli agent install` installs the agent, updates an agent of another
 * version, and does nothing if the right agent is there. The server has no
 * call for it, so the service runs the command, with the `MOBILECLI_HOME` of
 * the run, which makes it use the daemon of the server.
 */
async function installAgent (device: ResolvedDevice, options: PrepareOptions) {
    const args = ['agent', 'install', '--device', device.id]
    if (options.provisioningProfile) {
        args.push('--provisioning-profile', path.resolve(options.cwd || process.cwd(), options.provisioningProfile))
    }

    log.info(`Checking the mobilecli agent on ${device.id}`)
    const { code, stdout, stderr } = await runMobilecli(options.binary, args, options.env, AGENT_INSTALL_TIMEOUT)
    const envelope = parseEnvelope<{ message?: string }>(stdout)
    if (code === 0 && envelope?.status === 'ok') {
        log.info(`mobilecli agent on ${device.id}: ${envelope.data?.message || 'ready'}`)
        return
    }

    const reason = envelope?.error || envelope?.data?.message || stderr.trim() || stdout.trim() || `exit code ${code}`
    if (reason.includes('--provisioning-profile is required')) {
        throw new SevereServiceError(
            `The mobilecli agent is not installed on the real iOS device ${device.id}. ` +
            'Set "provisioningProfile" in the options of the mobilecli service to a .mobileprovision file to install it.'
        )
    }
    throw new SevereServiceError(`Could not install the mobilecli agent on ${device.id}: ${reason}`)
}

/**
 * Shut down the emulators and simulators that the service started. A
 * failure is logged: the run is over.
 */
export async function shutdownDevices (rpc: Rpc, ids: string[]) {
    for (const id of ids) {
        try {
            await rpc.call('device.shutdown', { deviceId: id }, BOOT_TIMEOUT)
            log.info(`Shut down ${id}`)
        } catch (err) {
            log.warn(`Could not shut down ${id}: ${(err as Error).message}`)
        }
    }
}
