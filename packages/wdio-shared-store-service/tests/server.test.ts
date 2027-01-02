import { describe, expect, vi, beforeAll, afterAll, afterEach, it } from 'vitest'
import { startServer } from '../src/server.js'
import { setPort, getValue, setValue, setResourcePool, getValueFromPool, addValueToPool } from '../src/client.js'

const headers = {
    'Content-Type': 'application/json'
}

describe('shared store server', () => {
    let baseUrl = ''
    let closeServer: (() => Promise<void>) | undefined

    beforeAll(() => {
        vi.unstubAllGlobals()
    })

    afterEach(async () => {
        await closeServer?.()
        closeServer = undefined
    })

    async function listen() {
        const result = await startServer()
        baseUrl = `http://127.0.0.1:${result.port}`
        closeServer = () => new Promise((resolve) => {
            if (result.app.server.close) {
                result.app.server.close(() => resolve())
                return
            }
            resolve()
        })
    }

    function post(path: string, body: unknown) {
        return fetch(`${baseUrl}${path}`, {
            method: 'post',
            body: JSON.stringify(body),
            headers
        })
    }

    it('should not fail if payload has no key/value', async () => {
        await listen()
        const response = await post('/', {})
        expect(response.status).toBe(200)
        const stored = await fetch(`${baseUrl}/*`, { method: 'get', headers })
        expect(await stored.json()).toEqual({ value: {} })
    })

    it('should handle non json type', async () => {
        await listen()
        const response = await fetch(baseUrl, { method: 'post', body: 'foobar', headers })
        expect(response.status).toBe(422)
        expect(response.statusText).toBe('Unprocessable Entity')
        expect(await response.text()).toBe('Invalid JSON')
    })

    it('should ignore a body with another content type', async () => {
        await listen()
        await fetch(baseUrl, { method: 'post', body: JSON.stringify({ key: 'foo', value: 'bar' }), headers: { 'Content-Type': 'text/plain' } })
        const stored = await fetch(`${baseUrl}/*`, { method: 'get', headers })
        expect(await stored.json()).toEqual({ value: {} })
    })

    it('should handle 404', async () => {
        await listen()
        const response = await fetch(`${baseUrl}/foo/bar`, { method: 'get', headers })
        expect(response.status).toBe(404)
    })

    it('should set and get an entry', async () => {
        await listen()
        const response = await post('/', { key: 'foo', value: 'bar' })
        expect(response.status).toBe(200)
        const res = await fetch(`${baseUrl}/foo`, { method: 'get', headers })
        expect(await res.json()).toEqual({ value: 'bar' })
    })

    describe('resource pools', () => {
        it('should store an array and return its values in order', async () => {
            await listen()
            const response = await post('/pool', { key: 'foo', value: ['bar', 'baz'] })
            expect(response.status).toBe(200)
            const first = await fetch(`${baseUrl}/pool/foo`, { method: 'get', headers })
            expect(first.status).toBe(200)
            expect(await first.json()).toEqual({ value: 'bar' })
            const second = await fetch(`${baseUrl}/pool/foo`, { method: 'get', headers })
            expect(await second.json()).toEqual({ value: 'baz' })
        })

        it('should reject a resource pool that is not an array', async () => {
            await listen()
            const response = await post('/pool', { key: 'foo', value: 'bar' })
            expect(response.status).toBe(500)
            expect(await response.text()).toBe('Resource pool must be an array of values')
        })

        it('should replace an existing resource pool', async () => {
            await listen()
            await post('/pool', { key: 'foo', value: ['old'] })
            const response = await post('/pool', { key: 'foo', value: ['bar'] })
            expect(response.status).toBe(200)
            const first = await fetch(`${baseUrl}/pool/foo`, { method: 'get', headers })
            expect(await first.json()).toEqual({ value: 'bar' })
            const leftover = await fetch(`${baseUrl}/pool/foo?timeout=50`, { method: 'get', headers })
            expect(leftover.status).toBe(500)
            expect(await leftover.text()).toBe("'foo' resource pool is empty. Set values to it first using 'setResourcePool' or 'addValueToPool'")
        })

        it('should return a value within the specified timeout', async () => {
            await listen()
            await post('/pool', { key: 'foo', value: [] })
            const promise = fetch(`${baseUrl}/pool/foo?timeout=200`, { method: 'get', headers })
            await new Promise((resolve) => setTimeout(resolve, 10))
            expect((await post('/pool/foo', { value: 'bar' })).status).toBe(200)
            const response = await promise
            expect(response.status).toBe(200)
            expect(await response.json()).toEqual({ value: 'bar' })
            const leftover = await fetch(`${baseUrl}/pool/foo?timeout=50`, { method: 'get', headers })
            expect(leftover.status).toBe(500)
        })

        it('should return a value as soon as it is added, not when the timeout ends (#16420)', async () => {
            await listen()
            await post('/pool', { key: 'foo', value: [] })
            const start = Date.now()
            const promise = fetch(`${baseUrl}/pool/foo?timeout=2000`, { method: 'get', headers })
            await new Promise((resolve) => setTimeout(resolve, 20))
            await post('/pool/foo', { value: 'bar' })
            expect(await (await promise).json()).toEqual({ value: 'bar' })
            expect(Date.now() - start).toBeLessThan(1000)
        })

        it('should give added values to the waiting requests in the order they asked', async () => {
            await listen()
            await post('/pool', { key: 'foo', value: [] })
            const first = fetch(`${baseUrl}/pool/foo?timeout=2000`, { method: 'get', headers })
            await new Promise((resolve) => setTimeout(resolve, 20))
            const second = fetch(`${baseUrl}/pool/foo?timeout=2000`, { method: 'get', headers })
            await new Promise((resolve) => setTimeout(resolve, 20))
            await post('/pool/foo', { value: 'one' })
            await post('/pool/foo', { value: 'two' })
            expect(await (await first).json()).toEqual({ value: 'one' })
            expect(await (await second).json()).toEqual({ value: 'two' })
            // both values went to the waiting requests, none is left in the pool
            const leftover = await fetch(`${baseUrl}/pool/foo?timeout=50`, { method: 'get', headers })
            expect(leftover.status).toBe(500)
        })

        it('should give the values of a new resource pool to the waiting requests', async () => {
            await listen()
            await post('/pool', { key: 'foo', value: [] })
            const start = Date.now()
            const waiting = fetch(`${baseUrl}/pool/foo?timeout=2000`, { method: 'get', headers })
            await new Promise((resolve) => setTimeout(resolve, 20))
            await post('/pool', { key: 'foo', value: ['one', 'two'] })
            expect(await (await waiting).json()).toEqual({ value: 'one' })
            expect(Date.now() - start).toBeLessThan(1000)
            const next = await fetch(`${baseUrl}/pool/foo`, { method: 'get', headers })
            expect(await next.json()).toEqual({ value: 'two' })
        })

        it('should keep a value in the pool when the request that waited for it went away', async () => {
            await listen()
            await post('/pool', { key: 'foo', value: [] })
            const controller = new AbortController()
            const aborted = fetch(`${baseUrl}/pool/foo?timeout=2000`, { method: 'get', headers, signal: controller.signal })
            await new Promise((resolve) => setTimeout(resolve, 20))
            controller.abort()
            await expect(aborted).rejects.toThrow()
            await new Promise((resolve) => setTimeout(resolve, 20))
            await post('/pool/foo', { value: 'bar' })
            const got = await fetch(`${baseUrl}/pool/foo?timeout=50`, { method: 'get', headers })
            expect(await got.json()).toEqual({ value: 'bar' })
        })

        it('should return a value within the default timeout', async () => {
            await listen()
            await post('/pool', { key: 'foo', value: [] })
            const promise = fetch(`${baseUrl}/pool/foo`, { method: 'get', headers })
            await new Promise((resolve) => setTimeout(resolve, 10))
            expect((await post('/pool/foo', { value: 'bar' })).status).toBe(200)
            const response = await promise
            expect(response.status).toBe(200)
            expect(await response.json()).toEqual({ value: 'bar' })
        })

        it('should fail when the pool does not exist', async () => {
            await listen()
            const response = await fetch(`${baseUrl}/pool/foo`, { method: 'get', headers })
            expect(response.status).toBe(500)
            expect(response.statusText).toBe('Internal Server Error')
            expect(await response.text()).toBe("'foo' resource pool does not exist. Set it first using 'setResourcePool'")
        })

        it('should add a value to an existing pool', async () => {
            await listen()
            await post('/pool', { key: 'foo', value: [] })
            const response = await post('/pool/foo', { value: 'bar' })
            expect(response.status).toBe(200)
            const got = await fetch(`${baseUrl}/pool/foo`, { method: 'get', headers })
            expect(await got.json()).toEqual({ value: 'bar' })
        })

        it('should fail when adding to a missing pool', async () => {
            await listen()
            const response = await post('/pool/foo', { value: 'bar' })
            expect(response.status).toBe(500)
            expect(await response.text()).toBe("'foo' resource pool does not exist. Set it first using 'setResourcePool'")
        })
    })

    it('should reject a key that is not valid percent-encoding', async () => {
        await listen()
        const response = await fetch(`${baseUrl}/%E0%A4%A`, { method: 'get', headers })
        expect(response.status).toBe(500)
        expect(await response.text()).toBe("Invalid key '%E0%A4%A'")
    })

    describe('with the client', () => {
        const keys = ['simple', 'with/slash', 'with?query', 'with#hash', 'with%percent', 'with space', 'acentuação']
        let closeClientServer: (() => Promise<void>) | undefined

        beforeAll(async () => {
            const result = await startServer()
            setPort(result.port)
            closeClientServer = () => new Promise((resolve) => result.app.server.close(() => resolve()))
        })

        afterAll(async () => {
            await closeClientServer?.()
        })

        it.each(keys)('should get the value set under %j', async (key) => {
            await setValue(key, `value of ${key}`)
            expect(await getValue(key)).toBe(`value of ${key}`)
        })

        it.each(keys)('should fetch from and add to the resource pool set under %j', async (key) => {
            await setResourcePool(key, ['first'])
            expect(await addValueToPool(key, 'second')).toBe(200)
            expect(await getValueFromPool(key)).toBe('first')
            expect(await getValueFromPool(key, { timeout: 100 })).toBe('second')
        })

        it('should still return the whole store for the "*" key', async () => {
            const store = await getValue('*')
            expect(Object.keys(store as object)).toEqual(keys)
        })

        // Node.js reads a request body of this size in more than one chunk
        const largeValues: [string, string | number[]][] = [
            ['a string', 'a'.repeat(70_000)],
            ['a string with multi-byte characters', 'я'.repeat(70_000)],
            ['an array of numbers', Array.from({ length: 12_000 }, (_, i) => 100_000 + i)],
            ['a string of 1 MB', 'a'.repeat(1024 * 1024)]
        ]

        it.each(largeValues)('should keep a large value as it is: %s', async (_, value) => {
            expect(await setValue('large', value)).toBe(200)
            // no `toEqual`, it prints the whole value when it fails
            expect(JSON.stringify(await getValue('large')) === JSON.stringify(value)).toBe(true)
        })

        it.each(largeValues)('should keep a large value of a resource pool as it is: %s', async (_, value) => {
            expect(await setResourcePool('large', [value])).toBe(200)
            expect(await addValueToPool('large', value)).toBe(200)
            for (let i = 0; i < 2; i++) {
                expect(JSON.stringify(await getValueFromPool('large')) === JSON.stringify(value)).toBe(true)
            }
        })
    })
})
