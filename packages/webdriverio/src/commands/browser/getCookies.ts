import logger from '@wdio/logger'
import type { Cookie } from '@wdio/protocols'
import type { remote } from 'webdriver'

import { isBrowsingContext } from '../../session/browsingContext.js'
import { cookieMatchesUrl, getCookiePartition, toBidiCookieFilter, windowCookieScope, type WindowCookieScope } from '../../utils/cookiePartition.js'

const log = logger('webdriverio')

/**
 *
 * Retrieve a [cookie](https://w3c.github.io/webdriver/webdriver-spec.html#cookies)
 * visible to the current page. You can query a specific cookie by providing the cookie name or
 * retrieve all.
 *
 * <example>
    :getCookies.js
    it('should return a cookie for me', async () => {
        await browser.setCookies([
            {name: 'test', value: '123'},
            {name: 'test2', value: '456'}
        ])
        const testCookie = await browser.getCookies({ name: 'test' })
        console.log(testCookie); // outputs: [{ name: 'test', value: '123' }]

        const allCookies = await browser.getCookies()
        console.log(allCookies);
        // outputs:
        // [
        //    { name: 'test', value: '123' },
        //    { name: 'test2', value: '456' }
        // ]

        // filter cookies by domain
        const stagingCookies = await browser.getCookies({
            domain: 'staging.myapplication.com'
        })
    })
 * </example>
 *
 * @alias browser.getCookies
 * @param {remote.StorageCookieFilter}  filter  an object that allows to filter for cookies with specific attributes
 * @param {string|null} sourceOrigin  an optional source origin to fetch cookies for, if not provided it will default to the current page's origin, if explicitly set to null it will fetch cookies without a partition (only supported in BiDi). With `wdio:experimentalBiDiCommands` and in a parallel test, the commands use the cookies of the window: without `sourceOrigin`, the cookies that the page sees (domain and path) or, with a `domain` in the filter, the cookies of that domain, with `sourceOrigin`, the WebDriver BiDi storage partition of that origin, and with null, all cookies of the window
 * @return {Cookie[]}                           requested cookies
 *
 */
export async function getCookies(
    this: WebdriverIO.Browser | WebdriverIO.BrowsingContext,
    filter?: remote.StorageCookieFilter,
    sourceOrigin?: string | null
): Promise<Cookie[]> {
    assertObjectCookieFilter(filter)

    if (!this.isBidi) {
        return getCookiesClassic.call(this, filter)
    }

    const scope = await windowCookieScope(this)
    if (scope) {
        return getWindowCookies(scope, filter, sourceOrigin)
    }

    if (isBrowsingContext(this)) {
        return readBidiCookies(this.browser, {
            ...(sourceOrigin === null ? {} : {
                partition: { type: 'context', context: this.contextId }
            }),
            ...(typeof filter !== 'undefined' ? { filter: toBidiCookieFilter(filter) } : {})
        }, filter)
    }

    const explicitPartition = sourceOrigin === null || !!sourceOrigin
    if (!explicitPartition) {
        try {
            const url = new URL(await this.getUrl())
            if (url.origin === 'null') {
                return getCookiesClassic.call(this, filter)
            }
            sourceOrigin = url.origin
        } catch {
            return getCookiesClassic.call(this, filter)
        }
    }

    // null intentionally omits the storage partition, regardless of the current page.
    const params: remote.StorageGetCookiesParameters = typeof sourceOrigin === 'string'
        ? { partition: getCookiePartition(sourceOrigin) }
        : {}

    if (typeof filter !== 'undefined') {
        params.filter = filter
    }

    return readBidiCookies(this, params, filter, explicitPartition)
}

async function getWindowCookies(
    { browser, partition, userContext, url }: WindowCookieScope,
    filter?: remote.StorageCookieFilter,
    sourceOrigin?: string | null
) {
    const params: remote.StorageGetCookiesParameters = {
        partition: sourceOrigin
            ? { type: 'storageKey', sourceOrigin, ...(userContext ? { userContext } : {}) }
            : partition,
        ...(typeof filter !== 'undefined' ? { filter: toBidiCookieFilter(filter) } : {})
    }
    const cookies = await readBidiCookies(browser, params, filter, true)
    /**
     * null and an explicit origin read all cookies of their jar, and a filter with a domain names the
     * cookies to read, whatever page is open
     */
    return sourceOrigin === null || sourceOrigin || filter?.domain ? cookies : cookies.filter(cookieMatchesUrl(url))
}

async function readBidiCookies (
    browser: WebdriverIO.Browser,
    params: remote.StorageGetCookiesParameters,
    filter?: remote.StorageCookieFilter,
    isolated = params.partition?.type === 'context'
): Promise<Cookie[]> {
    try {
        const { cookies } = await browser.storageGetCookies(params)
        /**
         * A context or explicit partition is authoritative. The Classic fallback
         * would read the focused window and could use a different partition.
         */
        if (cookies.length === 0 && !isolated) {
            log.debug('BiDi getCookies returned empty, falling back to classic')
            return getCookiesClassic.call(browser, filter)
        }
        return cookies.map((cookie) => ({
            ...cookie,
            value: cookie.value.type === 'base64'
                ? Buffer.from(cookie.value.value, 'base64').toString('utf-8')
                : cookie.value.value,
        }))
    } catch (err) {
        if (isolated) {
            throw err
        }
        log.warn(`BiDi getCookies failed, falling back to classic: ${(err as Error).message}`)
        return getCookiesClassic.call(browser, filter)
    }
}

const REMOVED_COOKIE_FILTER =
    'Passing a string or string array to `getCookies` was removed in WebdriverIO v10. ' +
    'Use an object filter, for example `await browser.getCookies({ name: \'session\' })`.'

function assertObjectCookieFilter(filter: unknown): asserts filter is remote.StorageCookieFilter | undefined {
    if (typeof filter === 'undefined') {
        return
    }

    if (typeof filter === 'string' || Array.isArray(filter)) {
        throw new Error(REMOVED_COOKIE_FILTER)
    }

    if (typeof filter !== 'object' || filter === null) {
        throw new Error('`getCookies` only accepts a cookie filter object.')
    }
}

/**
 * WebDriver Classic way to fetch cookies. BiDi sessions fall back to this
 * when the browsing context has no origin or the BiDi call cannot be used.
 */
async function getCookiesClassic(
    this: WebdriverIO.Browser,
    filter?: remote.StorageCookieFilter
): Promise<Cookie[]> {
    if (!filter) {
        return this.getAllCookies()
    }

    const allCookies = await this.getAllCookies()
    const filterValue = getCookieValue(filter.value)
    return allCookies.filter(cookie => (
        (filter.name === undefined || filter.name === cookie.name) &&
        (filter.value === undefined || filterValue === cookie.value) &&
        (filter.path === undefined || filter.path === cookie.path) &&
        (filter.domain === undefined || filter.domain === cookie.domain) &&
        (filter.sameSite === undefined || (typeof filter.sameSite === 'string'
            ? filter.sameSite.toLowerCase() === cookie.sameSite?.toLowerCase()
            : filter.sameSite === cookie.sameSite)) &&
        (filter.expiry === undefined || filter.expiry === cookie.expiry) &&
        (filter.httpOnly === undefined || filter.httpOnly === cookie.httpOnly) &&
        (filter.secure === undefined || filter.secure === cookie.secure)
    ))
}

function getCookieValue(value?: remote.NetworkBytesValue | null): string | undefined {
    if (!value) {
        return
    }

    return value.type === 'base64'
        ? Buffer.from(value.value, 'base64').toString('utf-8')
        : value.value
}

