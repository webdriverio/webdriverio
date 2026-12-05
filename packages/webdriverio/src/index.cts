/**
 * Load the ESM entry with `require()` (supported by every Node.js version in
 * `engines`), so `require('webdriverio')` has every export of `import 'webdriverio'`
 * with the same values, e.g. errors thrown by WebdriverIO pass `instanceof` checks.
 * Don't also `import('./node.js')` in this file: a `require()` of a module that is
 * still being imported throws `ERR_REQUIRE_ESM_RACE_CONDITION`.
 * The exports are copied, so they stay writable as before.
 */
// eslint-disable-next-line @typescript-eslint/no-require-imports
Object.assign(exports, require('./node.js'))
