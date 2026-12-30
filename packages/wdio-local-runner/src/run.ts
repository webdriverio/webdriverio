import { asyncExitHook, gracefulExit } from 'exit-hook'

import logger from '@wdio/logger'
import Runner from '@wdio/runner'
import type { Workers } from '@wdio/types'

import { SHUTDOWN_TIMEOUT, INTERRUPT_COMMAND } from './constants.js'

const log = logger('@wdio/local-runner')

/**
 * ToDo(Christian): remove when @wdio/runner got typed
 */
interface RunnerInterface extends NodeJS.EventEmitter {
    sigintWasCalled: boolean
    [key: string]: unknown
}

/**
 * send ready event to testrunner to start receive command messages
 */
if (typeof process.send === 'function') {
    process.send(<Workers.WorkerMessage>{
        name: 'ready',
        origin: 'worker'
    })
}

export const runner = new Runner() as unknown as RunnerInterface

/**
 * resolves once the runner is done, i.e. its reporters have finished
 */
let resolveRunnerDone = () => {}
const runnerDone = new Promise<void>((resolve) => { resolveRunnerDone = resolve })
runner.on('exit', (code = 0) => {
    resolveRunnerDone()
    gracefulExit(code)
})
runner.on('error', ({ name, message, stack }) => process.send!({
    origin: 'worker',
    name: 'error',
    content: { name, message, stack }
}))

/**
 * stop the worker, but leave it `SHUTDOWN_TIMEOUT` ms to finish, see the exit hook below
 */
function interrupt () {
    runner.sigintWasCalled = true
    gracefulExit(130)
}

process.on('message', (m: Workers.WorkerCommand) => {
    /**
     * the launcher interrupts its workers with a message rather than a signal,
     * because a signal ends the process at once on Windows
     */
    if (m?.command === INTERRUPT_COMMAND) {
        log.info('Worker was interrupted by the launcher')
        return interrupt()
    }

    if (!m || !m.command || !runner[m.command] || typeof runner[m.command] !== 'function') {
        return
    }

    log.info(`Run worker command: ${m.command}`)
    ;(runner[m.command] as Function)(m).then(
        (result: unknown) => process.send!({
            origin: 'worker',
            name: 'finishedCommand',
            content: {
                command: m.command,
                result
            }
        }),
        (e: Error) => {
            log.error(`Failed launching test session: ${e.stack}`)
            setTimeout(() => gracefulExit(1), 10)
        }
    )
})

process.once('SIGINT', interrupt)

/**
 * registers an asynchronous exit hook to allow graceful shutdown
 * if the process is being terminated due to SIGINT, delays exit for up to SHUTDOWN_TIMEOUT ms to allow
 * cleanup, and exits as soon as the runner is done; otherwise, exits immediately without delay
 */
asyncExitHook(
    async () => {
        if (runner.sigintWasCalled) {
            log.info(`Received SIGINT, giving process ${SHUTDOWN_TIMEOUT}ms to shutdown gracefully`)

            let timer: ReturnType<typeof setTimeout> | undefined
            await Promise.race([
                new Promise((resolve) => { timer = setTimeout(resolve, SHUTDOWN_TIMEOUT) }),
                runnerDone
            ])
            return clearTimeout(timer)
        }
    }, {
        wait: SHUTDOWN_TIMEOUT
    }
)
