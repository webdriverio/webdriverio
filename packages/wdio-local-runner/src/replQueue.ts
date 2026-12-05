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

        const finish = () => {
            const ev = {
                origin: 'debugger',
                name: 'stop'
            }
            if (runningRepl.childProcess.connected !== false) {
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

        onStart()
        runningRepl.start().then(finish, (err) => {
            log.error(`Failed to run debug session: ${(err as Error)?.message ?? err}`)
            finish()
        })
    }

    get isRunning () {
        return Boolean(this.runningRepl)
    }
}
