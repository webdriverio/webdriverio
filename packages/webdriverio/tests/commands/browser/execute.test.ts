import path from 'node:path'
import { expect, describe, it, vi } from 'vitest'
import { ELEMENT_KEY } from 'webdriver'

import { remote } from '../../../src/index.js'

vi.mock('fetch')
vi.mock('@wdio/logger', () => import(path.join(process.cwd(), '__mocks__', '@wdio/logger')))

describe('execute test', () => {
    it('should execute the script', async () => {
        const browser = await remote({
            baseUrl: 'http://foobar.com',
            capabilities: {
                browserName: 'foobar'
            }
        })

        await browser.execute((a, b, c) => a + b + c, 1, 2, 3)
        expect((vi.mocked(fetch).mock.calls[1][0] as any).pathname)
            .toBe('/session/foobar-123/execute/sync')
        expect(JSON.parse(vi.mocked(fetch).mock.calls[1][1]?.body as string)).toEqual(expect.objectContaining({
            script: expect.stringContaining('return ((a, b, c) => a + b + c).apply(null, arguments)'),
            args: [1, 2, 3]
        }))
    })

    it('should return correct value', async () => {
        const browser = await remote({
            baseUrl: 'http://foobar.com',
            capabilities: {
                browserName: 'foobar'
            }
        })

        const result = await browser.execute((value) => value, 'foobar')
        expect(result).toEqual('foobar')
    })

    it('should await an async function via execute/async', async () => {
        const browser = await remote({
            baseUrl: 'http://foobar.com',
            capabilities: {
                browserName: 'foobar'
            }
        })

        vi.mocked(fetch).mockClear()
        await browser.execute(async (value: string) => value, 'foobar')
        const [requestUrl, request] = vi.mocked(fetch).mock.calls.at(-1)!
        expect((requestUrl as URL).pathname).toBe('/session/foobar-123/execute/async')
        expect(JSON.parse((request as { body: string }).body).script).toContain('async (value)')
    })

    it('should return objects that mention __wdioError without throwing', async () => {
        const browser = await remote({
            baseUrl: 'http://foobar.com',
            capabilities: {
                browserName: 'foobar'
            }
        })

        vi.mocked(fetch).mockClear()
        const result = await browser.execute(async () => ({ __wdioError: false, data: 1 }))
        expect(result).toEqual({ __wdioError: false, data: 1 })
    })

    it('should return the value of an async function that awaits', async () => {
        const browser = await remote({
            baseUrl: 'http://foobar.com',
            capabilities: {
                browserName: 'foobar'
            }
        })

        vi.mocked(fetch).mockClear()
        const result = await browser.execute(async () => {
            await Promise.resolve()
            await Promise.resolve()
            return 7
        })
        expect(result).toBe(7)
    })

    it('should load an element and an element list that were not awaited', async () => {
        const browser = await remote({
            baseUrl: 'http://foobar.com',
            capabilities: {
                browserName: 'foobar'
            }
        })

        await browser.execute((el, list) => [el, list], await browser.$('#foo'), await browser.$$('.foo'))
        const awaited = JSON.parse(vi.mocked(fetch).mock.calls.at(-1)![1]?.body as string).args

        vi.mocked(fetch).mockClear()
        await browser.execute((el, list) => [el, list], browser.$('#foo'), browser.$$('.foo'))
        const [requestUrl, request] = vi.mocked(fetch).mock.calls.at(-1)!
        expect((requestUrl as URL).pathname).toBe('/session/foobar-123/execute/sync')
        const args = JSON.parse((request as { body: string }).body).args
        expect(args).toEqual(awaited)
        expect(args[0]).toEqual({ [ELEMENT_KEY]: 'some-elem-123' })
        expect(args[1].length).toBeGreaterThan(0)
        expect(args[1]).toEqual(args[1].map(() => expect.objectContaining({ [ELEMENT_KEY]: expect.any(String) })))
    })

    it('should load elements that were not awaited inside an array', async () => {
        const browser = await remote({
            baseUrl: 'http://foobar.com',
            capabilities: {
                browserName: 'foobar'
            }
        })

        await browser.execute((items) => items, [await browser.$('#foo'), [await browser.$$('.foo')]])
        const awaited = JSON.parse(vi.mocked(fetch).mock.calls.at(-1)![1]?.body as string).args

        vi.mocked(fetch).mockClear()
        await browser.execute((items) => items, [browser.$('#foo'), [browser.$$('.foo')]])
        const args = JSON.parse(vi.mocked(fetch).mock.calls.at(-1)![1]?.body as string).args
        expect(args).toEqual(awaited)
        expect(args[0][0]).toEqual(expect.objectContaining({ [ELEMENT_KEY]: 'some-elem-123' }))
        expect(args[0][1][0].length).toBeGreaterThan(0)
    })

    it('should keep sending empty slots of a sparse array as null', async () => {
        const browser = await remote({
            baseUrl: 'http://foobar.com',
            capabilities: {
                browserName: 'foobar'
            }
        })

        // eslint-disable-next-line no-sparse-arrays
        await browser.execute((items) => items, new Array(2), [1, , 3])
        const args = JSON.parse(vi.mocked(fetch).mock.calls.at(-1)![1]?.body as string).args
        expect(args).toEqual([[null, null], [1, null, 3]])
    })

    it('should throw that an element that was not awaited and not found can not be passed', async () => {
        const browser = await remote({
            baseUrl: 'http://foobar.com',
            capabilities: {
                browserName: 'foobar'
            }
        })

        await expect(browser.execute((el) => el, browser.$('#nonexisting')))
            .rejects.toThrow('The element with selector "#nonexisting" you are trying to pass into the execute method wasn\'t found')
    })

    it('should throw if an element inside an array was not found', async () => {
        const browser = await remote({
            baseUrl: 'http://foobar.com',
            capabilities: {
                browserName: 'foobar'
            }
        })

        await expect(browser.execute((items) => items, [browser.$('#nonexisting')]))
            .rejects.toThrow('The element with selector "#nonexisting" you are trying to pass into the execute method wasn\'t found')
    })

    it('should throw if script is wrong type', async () => {
        const browser = await remote({
            baseUrl: 'http://foobar.com',
            capabilities: {
                browserName: 'foobar'
            }
        })

        // @ts-expect-error
        await expect(() => browser.execute(null)).rejects.toThrow()
        // @ts-expect-error
        await expect(() => browser.execute(1234)).rejects.toThrow()
    })
})
