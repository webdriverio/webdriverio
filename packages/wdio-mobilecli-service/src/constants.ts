export const PACKAGE_NAME = '@wdio/mobilecli-service'

/**
 * the driver that runs the commands of a session through mobilecli
 */
export const DRIVER_PACKAGE = '@wdio/mobilecli-driver'

/**
 * where `mobilecli server start` listens by default. The service binds to
 * the IPv4 loopback address, not to `localhost`, so the address that the
 * server listens on and the one that the sessions connect to are the same
 * on every system.
 */
export const DEFAULT_ADDRESS = '127.0.0.1'
export const DEFAULT_PORT = 12000

export const DEFAULT_LOG_FILENAME = 'wdio-mobilecli.log'
export const DAEMON_LOG_FILENAME = 'wdio-mobilecli-daemon.log'

export const DEFAULT_SETTINGS = {
    startTimeout: 30_000,
    isolateDaemon: true,
    bootDevices: true,
    headed: false,
    shutdownDevices: true,
    installAgent: true
}

/**
 * how often the service asks the server whether it is ready
 */
export const READY_INTERVAL = 100

/**
 * How long the server and the daemon may take to stop. The server gives its
 * open requests 10 seconds.
 */
export const STOP_TIMEOUT = 15_000

/**
 * How long a call to the server or the daemon may take. The first call to a
 * device can start the agent of mobilecli on it.
 */
export const REQUEST_TIMEOUT = 60_000

/**
 * how long an emulator or simulator may take to boot, the time that the
 * server gives `device.boot`
 */
export const BOOT_TIMEOUT = 180_000
export const BOOT_INTERVAL = 1_000

/**
 * how long the install of the iOS agent may take: mobilecli downloads it
 * first
 */
export const AGENT_INSTALL_TIMEOUT = 300_000

/**
 * The daemon of mobilecli listens on a socket in its folder. The path of a
 * socket can not be longer than this (`maxSocketPathLen` in mobilecli).
 */
export const MAX_SOCKET_PATH_LENGTH: Record<string, number> = {
    darwin: 103,
    default: 107
}
