export const SHUTDOWN_TIMEOUT = 5000

/**
 * how long an interrupted worker gets to exit on its own before it is force killed:
 * the worker allows itself `SHUTDOWN_TIMEOUT` to clean up, plus a margin to exit
 */
export const INTERRUPT_TIMEOUT = SHUTDOWN_TIMEOUT + 2000

/**
 * command the launcher sends to a worker to interrupt it, see `WorkerInstance.interrupt`
 */
export const INTERRUPT_COMMAND = 'interrupt'

export const DEBUGGER_MESSAGES = [
    'Debugger listening on',
    'Debugger attached',
    'Waiting for the debugger'
]

export const BUFFER_OPTIONS = {
    initialSize: (1000 * 1024),   // start at 100 kilobytes.
    incrementAmount: (100 * 1024) // grow by 10 kilobytes each time buffer overflows.
}
