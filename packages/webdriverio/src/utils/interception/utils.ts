import type { URLPattern } from 'urlpattern-polyfill'
import type { local, remote } from 'webdriver'
import type { RequestWithOptions, RespondWithOptions } from './types.js'
import { encodeBase64, decodeBase64 } from '../base64.js'

type Overwrite<T> = Omit<T extends RequestWithOptions ? remote.NetworkContinueRequestParameters : remote.NetworkContinueResponseParameters, 'request'>

/**
 * parse request or response overwrites to make it compatible with Bidis protocol
 * @param overwrite request or response overwrite
 * @returns object to pass to the protocol
 */
export function parseOverwrite<
    T extends RequestWithOptions | RespondWithOptions
>(
    overwrite: T,
    request: local.NetworkBeforeRequestSentParameters | local.NetworkResponseCompletedParameters
): Overwrite<T> {
    const result: Overwrite<T> = {} as unknown as Overwrite<T>
    if ('body' in overwrite && overwrite.body) {
        const bodyOverwrite = typeof overwrite.body === 'function'
            ? overwrite.body(request as local.NetworkBeforeRequestSentParameters & local.NetworkResponseCompletedParameters)
            : overwrite.body
        result.body = (bodyOverwrite?.type === 'string' || bodyOverwrite?.type === 'base64')
            ? bodyOverwrite
            : typeof bodyOverwrite === 'string'
                ? { type: 'string', value: bodyOverwrite }
                : { type: 'base64', value: encodeBase64(new TextEncoder().encode(JSON.stringify(bodyOverwrite || ''))) }
    }

    if ('headers' in overwrite) {
        const headersOverwrite = typeof overwrite.headers === 'function'
            ? overwrite.headers(request as local.NetworkBeforeRequestSentParameters & local.NetworkResponseCompletedParameters)
            : overwrite.headers
        result.headers = Object.entries(headersOverwrite || {}).map(([name, value]) => ({
            name,
            value: { type: 'string', value }
        }))
    }

    if ('cookies' in overwrite && overwrite.cookies) {
        const cookieOverwrite = typeof overwrite.cookies === 'function'
            ? overwrite.cookies(request as local.NetworkBeforeRequestSentParameters & local.NetworkResponseCompletedParameters) || []
            : overwrite.cookies
        result.cookies = cookieOverwrite.map((cookie) => ({
            name: cookie.name,
            value: <remote.NetworkStringValue>{
                type: 'string',
                value: cookie.value
            },
            domain: cookie.domain,
            path: cookie.path,
            expires: cookie.expiry,
            httpOnly: cookie.httpOnly,
            secure: cookie.secure,
            sameSite: cookie.sameSite?.toLowerCase() as remote.NetworkSetCookieHeader['sameSite'],
        }))
    }

    if ('statusCode' in overwrite && overwrite.statusCode) {
        const statusCodeOverwrite = typeof overwrite.statusCode === 'function'
            ? overwrite.statusCode(request as local.NetworkResponseCompletedParameters)
            : overwrite.statusCode
            ; (result as RespondWithOptions).statusCode = statusCodeOverwrite
    }

    if ('method' in overwrite) {
        result.method = typeof overwrite.method === 'function'
            ? overwrite.method(request as local.NetworkBeforeRequestSentParameters)
            : overwrite.method
    }

    if ('url' in overwrite) {
        result.url = typeof overwrite.url === 'function'
            ? overwrite.url(request as local.NetworkBeforeRequestSentParameters)
            : overwrite.url
    }

    return result
}

const URL_PATTERN_SYNTAX = /[*:(){}?+\\]/

// they describe the bytes of the body, which `respond()` always replaces
const BODY_HEADERS = ['content-length', 'content-encoding', 'transfer-encoding']

/**
 * The headers to answer a fetched response with: its own headers, with a header
 * of the overwrite replacing every header of the same name (in any case).
 * Without them the browser answers with no headers at all, so for example the
 * CORS headers are gone and a cross-origin `fetch()` fails.
 *
 * A header the response repeats is sent once, with its values joined by commas:
 * Chrome reports the values joined by line breaks, and refuses a header value
 * with a line break, which leaves the request paused. `Set-Cookie`, whose values
 * cannot be joined, is left out: the browser has stored those cookies already.
 * @param responseHeaders headers of the fetched response
 * @param headersOverwrite headers of the overwrite, if any
 */
export function mergeResponseHeaders(
    responseHeaders: remote.NetworkHeader[],
    headersOverwrite: remote.NetworkHeader[] = []
): remote.NetworkHeader[] {
    const replaced = new Set([...BODY_HEADERS, 'set-cookie', ...headersOverwrite.map(({ name }) => name.toLowerCase())])
    const kept = new Map<string, remote.NetworkHeader>()
    for (const { name, value } of responseHeaders) {
        const key = name.toLowerCase()
        if (replaced.has(key)) {
            continue
        }
        const text = headerText(value)
        const previous = kept.get(key)
        kept.set(key, previous
            ? { name: previous.name, value: { type: 'string', value: `${headerText(previous.value)}, ${text}` } }
            : { name, value: { type: 'string', value: text } })
    }
    return [...kept.values(), ...headersOverwrite]
}

function headerText(value: remote.NetworkBytesValue) {
    const text = value.type === 'base64' ? new TextDecoder().decode(decodeBase64(value.value)) : value.value
    return text.split('\n').map((part) => part.trim()).filter(Boolean).join(', ')
}

export function getPatternParam(pattern: URLPattern, key: keyof Omit<remote.NetworkUrlPatternPattern, 'type'>) {
    const value = pattern[key]
    if (URL_PATTERN_SYNTAX.test(value)) {
        return
    }

    if (key === 'port' && pattern.port === '') {
        return pattern.protocol === 'https' ? '443' : '80'
    }

    return value
}
