import path from 'node:path'
import url from 'node:url'

import supportsColor from './supportsColor.js'
import { COLORS } from './constants.js'
import type { HookKind } from './types.js'

const FIRST_FUNCTION_REGEX = /function (\w+)/

/**
 * @experimental a failed hook that is a failure of its own: its error is not already the failure of a test
 * (`failedTestUid`, e.g. a Vitest `beforeEach`) or of an attempt that the framework ran again (`retried`)
 */
export function hookCountsAsFailure(hook: { error?: unknown, retried?: boolean, failedTestUid?: string }): boolean {
    return Boolean(hook.error) && !hook.retried && !hook.failedTestUid
}

/**
 * @experimental a `beforeAll` / `afterAll` hook with `hookKind` and no context: it belongs to its suite, not to a unit.
 * A hook with no `hookKind` keeps the owner of today
 */
export function isContextlessAllHook(hook: { contextId?: string, hookKind?: HookKind }): boolean {
    return !hook.contextId && (hook.hookKind === 'beforeAll' || hook.hookKind === 'afterAll')
}

// a hook with no hookKind: the Mocha title rule (`"after each" hook ...`)
export function isAfterEachHook(hook: { hookKind?: HookKind, title?: string }): boolean {
    return hook.hookKind ? hook.hookKind === 'afterEach' : /^"after each" hook/.test(hook.title ?? '')
}

/**
 * the path of a spec file: a framework or the runner can send a file:// URL
 * (Jasmine with ESM specs, Mocha parallel mode, the specs of the runner);
 * a URL that names no path stays as it is, so that a reporter does not fail; `@wdio/utils` has
 * the same conversion, but the CommonJS build of a reporter cannot load it
 */
export function specFilePath(file: string): string {
    if (!file.startsWith('file://')) {
        return file
    }
    try {
        return url.fileURLToPath(file)
    } catch {
        return file
    }
}

/**
 * the path of a spec file from the working folder, to show it; `undefined` for a file outside it
 * (a prefix search would cut `/app/application/…` with the working folder `/app`); path.relative
 * also matches another drive letter case and `/` on Windows
 */
export function relativeSpecFile(file: string, cwd = process.cwd()): string | undefined {
    const relative = path.isAbsolute(file) ? path.relative(cwd, file) : ''
    return relative && relative !== '..' && !relative.startsWith('..' + path.sep) && !path.isAbsolute(relative)
        ? relative
        : undefined
}

/**
 * the framework of a runner config, from its short name in any case or its scoped package, as
 * `initializePlugin` loads them (`'Cucumber'`, `'@wdio/cucumber-framework'`); `undefined` for another
 * framework, and for a path or a `file://` URL (the name of the framework is not known there)
 */
export function knownFramework(name?: string): 'cucumber' | 'mocha' | 'jasmine' | 'vitest' | undefined {
    const short = name?.toLowerCase().replace(/^@wdio\//, '').replace(/-framework$/, '')
    return short === 'cucumber' || short === 'mocha' || short === 'jasmine' || short === 'vitest' ? short : undefined
}

/**
 * replaces whitespaces with underscore and removes dots
 * @param  {string} str  variable to sanitize
 * @return {String}      sanitized variable
 */
/**
 * `JSON.stringify` that doesn't throw on circular references, these are replaced by `[Circular]`
 * @param  value  value to serialize
 * @param  space  indentation of the result, see `JSON.stringify`
 * @return        JSON string
 */
export function safeStringify (value: unknown, space?: string | number) {
    /**
     * objects from the root to the one that currently gets serialized
     */
    const ancestors: unknown[] = []
    return JSON.stringify(value, function (this: unknown, _key: string, val: unknown) {
        if (typeof val !== 'object' || val === null) {
            return val
        }

        /**
         * `this` is the object that holds `val`, everything after it is no ancestor anymore
         */
        while (ancestors.length > 0 && ancestors.at(-1) !== this) {
            ancestors.pop()
        }
        if (ancestors.includes(val)) {
            return '[Circular]'
        }
        ancestors.push(val)
        return val
    }, space)
}

export function sanitizeString (str?: string) {
    if (!str) {
        return ''
    }

    return String(str)
        .replace(/^.*\/([^/]+)\/?$/, '$1')
        .replace(/\./g, '_')
        .replace(/\s/g, '')
        .toLowerCase()
}

// an app URL can hold credentials or a token: only its file name stays, else its host
export function appFileName<T> (app: T): T | string {
    if (typeof app !== 'string') {
        return app
    }
    try {
        const url = new URL(app)
        if (['http:', 'https:', 'ftp:'].includes(url.protocol)) {
            const file = url.pathname.split('/').filter(Boolean).pop()
            if (!file) {
                return url.hostname
            }
            try {
                return decodeURIComponent(file)
            } catch {
                return file
            }
        }
    } catch {
        // not a URL
    }
    return app
}

/**
 * @experimental formats capability object into sanitized string for e.g.filenames
 * @param {object} caps  Selenium capabilities
 */
export function sanitizeCaps (caps?: WebdriverIO.Capabilities) {
    if (!caps) {
        return ''
    }

    let result

    /**
     * mobile caps
     */
    // @ts-expect-error legacy capability names
    result = caps['appium:deviceName'] || caps.deviceName
        ? [
            sanitizeString(caps.platformName),
            // @ts-expect-error legacy capability names
            sanitizeString(caps['appium:deviceName'] || caps.deviceName),
            sanitizeString(caps['appium:platformVersion']),
            sanitizeString(appFileName(caps['appium:app']))
        ]
        : [
            sanitizeString(caps.browserName),
            // @ts-expect-error legacy capability names
            sanitizeString(caps.version || caps.browserVersion),
            // @ts-expect-error legacy capability names
            sanitizeString(caps.platform || caps.platformName),
            sanitizeString(appFileName(caps['appium:app']))
        ]

    result = result.filter(n => n !== undefined && n !== '')
    return result.join('.')
}

/**
 * Takes a event emitted by a framework and extracts
 * an array of errors representing test or hook failures.
 * This exists to maintain compatibility between frameworks
 * with have a soft assertion model (Jasmine) and those that
 * have a hard assertion model (Mocha)
 * @param {*} e  An event emitted by a framework adapter
 */
export function getErrorsFromEvent(e: { errors?: Error[]; error?: Error }) {
    if (e.errors) {
        return e.errors
    }
    if (e.error) {
        return [e.error]
    }
    return []
}

/**
 * Pads the given `str` to `len`.
 *
 * @private
 * @param {string} str
 * @param {number} len
 * @return {string}
 */
export function pad (str: string, len: number) {
    return Array(len - str.length + 1).join(' ') + str
}

export function color (type: keyof typeof COLORS, content: string) {
    if (!supportsColor.stdout) {
        return String(content)
    }
    return `\u001b[${COLORS[type]}m${content}\u001b[0m`
}

/**
 * Colors lines for `str`, using the color `name`.
 *
 * @private
 * @param {string} name
 * @param {string} str
 * @return {string}
 */
export function colorLines (name: keyof typeof COLORS, str: string) {
    return str
        .split('\n')
        .map((str) => color(name, str))
        .join('\n')
}

/**
 * Transforms WebDriver execute command scripts to avoid accumulating
 * long scripts in the default TestStats.
 * @param script WebDriver command script
 */
export function transformCommandScript (script?: string|Function) {
    if (!script) {
        return script
    }
    let name = undefined
    if (typeof script === 'string') {
        name = FIRST_FUNCTION_REGEX.exec(script)
        // reset the static RegExp globals to avoid leaking `script`
        FIRST_FUNCTION_REGEX.exec('')
    } else if (typeof script === 'function') {
        name = script.name
        script = script.toString()
    } else {
        return `<${typeof script}>`
    }

    if (typeof name === 'string' && name) {
        return `<script fn ${name}(...)> [${Buffer.byteLength(script, 'utf-8')} bytes]`
    }
    return `<script> [${Buffer.byteLength(script, 'utf-8')} bytes]`
}

/**
 * Strings of a command or its result that are longer than this are not kept in
 * the `output` of a test or hook: the stats live until the worker ends, so
 * screenshots, page sources and uploaded files would add up for the whole spec file.
 */
export const MAX_OUTPUT_STRING_LENGTH = 10 * 1024
// plain objects and arrays deeper than this are kept as they are
const MAX_OUTPUT_DEPTH = 10

function isPlainObject (value: object): value is Record<string, unknown> {
    const proto = Object.getPrototypeOf(value)
    return proto === Object.prototype || proto === null
}

/**
 * The value to keep in the `output` of the stats: a string longer than
 * `MAX_OUTPUT_STRING_LENGTH` becomes `<string> [N characters]`, a typed array
 * (e.g. a `Buffer`) of more bytes becomes `<Buffer> [N bytes]`. Plain objects
 * and arrays that contain such a value are copied, all other values are
 * returned as they are, so the value of the command event does not change.
 * @param value value of a command or result event
 */
export function shortenOutputValue (value: unknown, depth = 0): unknown {
    if (typeof value === 'string') {
        return value.length > MAX_OUTPUT_STRING_LENGTH
            ? `<string> [${value.length} characters]`
            : value
    }
    if (!value || typeof value !== 'object' || depth >= MAX_OUTPUT_DEPTH) {
        return value
    }
    if (ArrayBuffer.isView(value)) {
        return value.byteLength > MAX_OUTPUT_STRING_LENGTH
            ? `<${value.constructor.name}> [${value.byteLength} bytes]`
            : value
    }
    if (Array.isArray(value)) {
        if (Object.getPrototypeOf(value) !== Array.prototype) {
            return value
        }
        let copy: unknown[] | undefined
        for (let i = 0; i < value.length; i++) {
            const item = value[i]
            const shortened = shortenOutputValue(item, depth + 1)
            if (!Object.is(shortened, item)) {
                copy ??= value.slice()
                copy[i] = shortened
            }
        }
        return copy ?? value
    }
    if (!isPlainObject(value)) {
        return value
    }
    let copy: Record<string, unknown> | undefined
    for (const key of Object.keys(value)) {
        const item = value[key]
        const shortened = shortenOutputValue(item, depth + 1)
        if (!Object.is(shortened, item)) {
            copy ??= { ...value }
            copy[key] = shortened
        }
    }
    return copy ?? value
}
