import fs from 'node:fs'
import path from 'node:path'
import url from 'node:url'

import { SevereServiceError } from 'webdriverio'
import { config as baseConfig } from './config.js'

const __dirname = path.dirname(url.fileURLToPath(import.meta.url))

/**
 * the test hook that throws: `beforeTest` or `afterTest`
 */
const hookName = process.env.WDIO_SEVERE_TEST_HOOK

export const config = Object.assign({}, baseConfig, {
    [hookName]: (test) => {
        // Mocha has the title in `title`, Jasmine in `description`
        if ((test.title || test.description) === 'is failed by the hook') {
            throw new SevereServiceError(`${hookName} found a problem`)
        }
    },
    after: (failures) => {
        fs.writeFileSync(
            path.resolve(__dirname, 'severe-test-hook.log'),
            JSON.stringify({ failures, bodyRan: Boolean(globalThis.WDIO_SEVERE_TEST_HOOK_BODY_RAN) })
        )
    }
})
