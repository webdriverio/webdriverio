import fs from 'node:fs'
import path from 'node:path'
import url from 'node:url'

import { config as baseConfig } from './config.js'

const __dirname = path.dirname(url.fileURLToPath(import.meta.url))

// Cucumber gives `after` its exit code, so count the scenarios
let failedScenarios

export const config = Object.assign({}, baseConfig, {
    cucumberOpts: {
        ...baseConfig.cucumberOpts,
        require: [path.resolve(__dirname, '..', 'cucumber', 'soft-assertions', 'steps.js')]
    },
    beforeFeature: () => {
        failedScenarios = 0
    },
    afterScenario: (world, result) => {
        failedScenarios += result.passed ? 0 : 1
    },
    after: (failures) => {
        fs.writeFileSync(path.resolve(__dirname, 'soft-assertions.log'), String(failedScenarios ?? failures))
    }
})
