import { config as baseConfig } from '../spec-change/wdio.conf.js'

const browser = () => ({ capabilities: { browserName: 'chrome', 'wdio:enforceWebDriverClassic': true } })
const pair = { browserA: browser(), browserB: browser() }

export const config = {
    ...baseConfig,
    capabilities: process.env.WDIO_WATCH_PARALLEL
        ? [pair, { browserC: browser(), browserD: browser() }]
        : pair,
    specs: JSON.parse(process.env.WDIO_WATCH_SPECS),
    filesToWatch: process.env.WDIO_WATCH_FILE ? [process.env.WDIO_WATCH_FILE] : []
}
