import net from 'node:net'
import type { AddressInfo } from 'node:net'
import { describe, it, expect } from 'vitest'

import { waitForPort } from '../../src/node/waitForPort.js'

function listen (server: net.Server, port = 0) {
    return new Promise<number>((resolve) => server.listen(port, 'localhost', () => resolve((server.address() as AddressInfo).port)))
}

function close (server: net.Server) {
    return new Promise((resolve) => server.close(resolve))
}

describe('waitForPort', () => {
    it('resolves with true if the port accepts connections', async () => {
        const server = net.createServer()
        const port = await listen(server)
        expect(await waitForPort(port, { timeout: 1000, interval: 10 })).toBe(true)
        await close(server)
    })

    it('waits until the port accepts connections', async () => {
        const server = net.createServer()
        const port = await listen(server)
        await close(server)

        const isOpen = waitForPort(port, { timeout: 5000, interval: 10 })
        await new Promise((resolve) => setTimeout(resolve, 100))
        await listen(server, port)
        expect(await isOpen).toBe(true)
        await close(server)
    })

    it('resolves with false if the port does not accept connections in time', async () => {
        const server = net.createServer()
        const port = await listen(server)
        await close(server)
        expect(await waitForPort(port, { timeout: 50, interval: 10 })).toBe(false)
    })
})
