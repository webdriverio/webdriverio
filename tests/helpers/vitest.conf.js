import path from 'node:path'
import url from 'node:url'

const __dirname = path.dirname(url.fileURLToPath(import.meta.url))

export const config = {
    capabilities: [{
        browserName: 'chrome'
    }],

    logLevel: 'warn',
    framework: 'vitest',
    outputDir: __dirname,

    reporters: ['spec'],
    services: ['webdriver-mock'],
    maxInstances: 1,

    vitestOpts: {}
}
