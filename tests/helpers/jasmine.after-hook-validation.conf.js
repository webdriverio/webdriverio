import path from 'node:path'
import url from 'node:url'
import fs from 'node:fs/promises'

import { config as baseConfig } from './config.js'

const __dirname = path.dirname(url.fileURLToPath(import.meta.url))

export const config = {
    ...baseConfig,
    reporters: [
        ['spec', {
            addConsoleLogs: true
        }]
    ],
    framework: 'jasmine',
    jasmineOpts: {
        ...baseConfig.jasmineOpts,
    },
    afterTest: async function (
        test,
        context,
        { error, result, duration, passed, retries }
    ) {
        const actualTestResult = {
            test: test,
            context: context,
            error: error,
            result: result,
            duration: duration,
            passed: passed,
            retries: retries
        }

        // wait for the file: the worker can exit right after the last hook
        const file = test.description.includes('pass') ? 'actualResultsPassed.log' : 'actualResultsFailed.log'
        await fs.writeFile(path.resolve(__dirname, file), JSON.stringify(actualTestResult))
    }
}
