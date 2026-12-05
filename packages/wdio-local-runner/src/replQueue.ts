import type { ChildProcess } from 'node:child_process'
import type { ReplConfig } from '@wdio/repl'
import logger from '@wdio/logger'

import WDIORepl from './repl.js'

const log = logger('@wdio/local-runner')

interface Repl {
    childProcess: ChildProcess
    options: ReplConfig
    onStart: Function
    onEnd: Function
}

function isWorkerClosed (childProcess: ChildProcess) {
    return childProcess.connected === false
        || (childProcess.exitCode !== null && childProcess.exitCode !== undefined)
        || (childProcess.signalCode !== null && childProcess.signalCode !== undefined)
}

/**
 * repl queue class
 * allows to run debug commands in mutliple workers one after another
 */
export default class ReplQueue {
    private _repls: Repl[] = []
    runningRepl?: WDIORepl

    add (childProcess: ChildProcess, options: ReplConfig, onStart: Function, onEnd: Function) {
        this._repls.push({ childProcess, options, onStart, onEnd })
    }

    next () {
        if (this.isRunning || this._repls.length === 0) {
            return
        }

        const nextRepl = this._repls.shift()
        if (!nextRepl) {
            return
        }

        const { childProcess, options, onStart, onEnd } = nextRepl
        const runningRepl = this.runningRepl = new WDIORepl(childProcess, options)
        let isFinished = false

        const cleanupListeners = () => {
            if (typeof childProcess.off === 'function') {
                childProcess.off('disconnect', onWorkerClose)
                childProcess.off('exit', onWorkerClose)
            } else if (typeof childProcess.removeListener === 'function') {
                childProcess.removeListener('disconnect', onWorkerClose)
                childProcess.removeListener('exit', onWorkerClose)
            }
        }

        const finish = (sendStop = true) => {
            if (isFinished) {
                return
            }
            isFinished = true
            cleanupListeners()

            const ev = {
                origin: 'debugger',
                name: 'stop'
            }
            if (sendStop && runningRepl.childProcess.connected !== false) {
                try {
                    runningRepl.childProcess.send(ev)
                } catch (err) {
                    log.error(`Failed to send debugger stop message to worker: ${(err as Error)?.message ?? err}`)
                }
            }
            onEnd(ev)

            delete this.runningRepl
            this.next()
        }

        const onWorkerClose = () => {
            try {
                runningRepl.close?.()
            } catch (err) {
                log.error(`Failed to close debug session: ${(err as Error)?.message ?? err}`)
            }
            finish(false)
        }

        if (isWorkerClosed(childProcess)) {
            finish(false)
            return
        }

        if (typeof childProcess.once === 'function') {
            childProcess.once('disconnect', onWorkerClose)
            childProcess.once('exit', onWorkerClose)
        }

        onStart()
        let startPromise: Promise<unknown>
        try {
            startPromise = runningRepl.start()
        } catch (err) {
            log.error(`Failed to run debug session: ${(err as Error)?.message ?? err}`)
            finish()
            return
        }

        startPromise.then(() => finish(), (err) => {
            log.error(`Failed to run debug session: ${(err as Error)?.message ?? err}`)
            finish()
        })
    }

    get isRunning () {
        return Boolean(this.runningRepl)
    }
}
