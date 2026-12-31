import net from 'node:net'

/**
 * time to wait for a single connection attempt
 */
const CONNECT_TIMEOUT = 1000

interface WaitForPortOptions {
    /**
     * host to connect to
     * @default 'localhost'
     */
    host?: string
    /**
     * time in ms to wait for the port to accept connections
     */
    timeout: number
    /**
     * time in ms to wait between two connection attempts
     */
    interval: number
}

/**
 * try to open a connection to the given port
 * @return true if the port accepted the connection
 */
function canConnect (port: number, host: string) {
    return new Promise<boolean>((resolve) => {
        const socket = net.createConnection({ port, host })
        const done = (isOpen: boolean) => {
            socket.destroy()
            resolve(isOpen)
        }
        socket.setTimeout(CONNECT_TIMEOUT, () => done(false))
        socket.once('connect', () => done(true))
        socket.once('error', () => done(false))
    })
}

/**
 * wait until a port accepts connections
 * @param  port     port to connect to
 * @param  options  timeout and interval of the connection attempts
 * @return          true if the port accepts connections, false if it didn't within the timeout
 */
export async function waitForPort (port: number, { host = 'localhost', timeout, interval }: WaitForPortOptions) {
    const start = Date.now()
    while (true) {
        if (await canConnect(port, host)) {
            return true
        }
        if (Date.now() - start > timeout) {
            return false
        }
        await new Promise((resolve) => setTimeout(resolve, interval))
    }
}
