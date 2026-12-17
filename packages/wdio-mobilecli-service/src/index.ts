/* istanbul ignore file */

import MobilecliLauncher from './launcher.js'

/**
 * The service only has a launcher: it works before and after the test run.
 * Without a default export, WebdriverIO does not load it in the workers.
 */
export const launcher = MobilecliLauncher

export * from './types.js'
