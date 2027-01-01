import { config as base, RESULTS_DIR } from './wdio.conf.js'
import { checkJunit, removeJunit } from './junit-check.js'

const JUNIT_FILE = `${RESULTS_DIR}/vitest-userContexts-junit.xml`

export const config: WebdriverIO.Config = {
    ...base,
    specs: ['./user-contexts/*.test.ts'],
    vitestOpts: {
        ...base.vitestOpts,
        parallelMode: 'userContexts',
        reporters: ['default', ['junit', { outputFile: JUNIT_FILE }]]
    },
    onPrepare: () => removeJunit(JUNIT_FILE),
    onComplete: process.env.CI ? () => checkJunit(JUNIT_FILE, [
        'user contexts > alpha sees only its own storage key',
        'user contexts > beta sees only its own storage key'
    ]) : undefined
}
