import { fileURLToPath } from 'node:url'

import { checkJunit, removeJunit } from './junit-check.js'

const fromHere = (file: string) => fileURLToPath(new URL(file, import.meta.url))
export const RESULTS_DIR = fromHere('./results')
const VITEST_JUNIT_FILE = `${RESULTS_DIR}/vitest-junit.xml`
const EXPECTED_TESTCASES = [
    'todo list in separate windows > adds alpha',
    'todo list in separate windows > does not see the alpha item of the other window',
    'fixture runs in the window of its test',
    'todo page fixtures > shows the add button',
    'todo page fixtures > keeps the seeded item',
    'todo page fixtures > runs the file fixture once',
    'todo page fixtures > reuses the file fixture',
    'mocking > replaces a helper',
    'mocking > spies on a browser command',
    'runs on Chrome only',
    'matches the default todo list',
    'adds buy milk to the list',
    'adds write tests to the list',
    'adds ship release to the list',
    'default item milk > shows the item',
    'default item tests > shows the item',
    'finds the milk item',
    'finds the tests item',
    'passes on the retry',
    'fails because the default list has items'
]

export const config: WebdriverIO.Config = {
    runner: 'local',
    framework: 'vitest',
    specs: ['./*.test.ts'],
    capabilities: [{
        browserName: 'chrome',
        webSocketUrl: true,
        'wdio:experimentalBiDiCommands': true,
        'goog:chromeOptions': { args: ['--headless=new'] }
    }],
    reporters: [['junit', { outputDir: RESULTS_DIR }]],
    onPrepare: () => removeJunit(VITEST_JUNIT_FILE),
    onComplete: process.env.CI ? () => checkJunit(VITEST_JUNIT_FILE, EXPECTED_TESTCASES) : undefined,
    vitestOpts: {
        parallelMode: 'contexts',
        maxParallelContexts: 3,
        globalSetup: [fromHere('./global-setup.ts')],
        setupFiles: [fromHere('./setup.ts')],
        reporters: ['default', ['junit', { outputFile: VITEST_JUNIT_FILE }]]
    }
}
