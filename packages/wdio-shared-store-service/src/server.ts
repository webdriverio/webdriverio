import type { AddressInfo } from 'node:net'
import polka from 'polka'
import { json } from '@polka/parse'

import type { JsonCompatible, JsonPrimitive, JsonObject, JsonArray } from '@wdio/types'

const MAX_TIMEOUT = 15000
const DEFAULT_TIMEOUT = 1000
type ReceiveResource = (value: JsonArray[number]) => void

/**
 * the client encodes the key as one path segment, polka passes it on as is
 */
const decodeKey = (key: string) => {
    try {
        return decodeURIComponent(key)
    } catch {
        return undefined
    }
}

export const startServer = () => new Promise<{ port: number, app: PolkaInstance }>((resolve, reject) => {
    const store: JsonObject = {}
    const resourcePoolStore: Map<string, JsonArray> = new Map()
    const waitersByKey = new Map<string, Set<ReceiveResource>>()

    function wakeWaiters(key: string, pool: JsonArray) {
        const waiters = waitersByKey.get(key)
        if (!waiters) {
            return
        }
        for (const receive of waiters) {
            if (pool.length === 0) {
                break
            }
            receive(pool.shift()!)
        }
    }

    const app = polka()
        /**
         * middleware
         * `json` middleware transforms body to json for every request or returns empty object
         */
        .use(json())

        // routes
        .post('/', (req, res) => {
            const key = req.body.key as string

            if (key === '*') {
                throw new Error('You can\'t set a value with key "*" as this is a reserved key')
            }

            store[key] = req.body.value as JsonCompatible | JsonPrimitive
            return res.end()
        })
        .get('/:key', (req, res, next) => {
            const key = decodeKey(req.params.key as string)
            if (key === undefined) {
                return next(`Invalid key '${req.params.key}'`)
            }
            const value = key === '*'
                ? store
                : store[key]
            res.end(JSON.stringify({ value }))
        })
        .post('/pool', (req, res, next) => {
            const key = req.body.key as string
            const value = req.body.value as JsonCompatible | JsonPrimitive

            if (!Array.isArray(value)) {
                return next('Resource pool must be an array of values')
            }

            resourcePoolStore.set(key, value)
            wakeWaiters(key, value)
            return res.end()
        })
        .get('/pool/:key', (req, res, next) => {
            const key = decodeKey(req.params.key as string)
            if (key === undefined) {
                return next(`Invalid key '${req.params.key}'`)
            }

            const pool = resourcePoolStore.get(key)
            if (!pool) {
                return next(`'${key}' resource pool does not exist. Set it first using 'setResourcePool'`)
            }

            if (pool.length > 0) {
                return res.end(JSON.stringify({ value: pool.shift() }))
            }

            const timeout = Math.min(parseInt(req.query.timeout as string) || DEFAULT_TIMEOUT, MAX_TIMEOUT)
            const waiters = waitersByKey.get(key) ?? new Set<ReceiveResource>()
            const cleanup = () => {
                clearTimeout(timer)
                res.off('close', cleanup)
                waiters.delete(receive)
                if (waiters.size === 0) {
                    waitersByKey.delete(key)
                }
            }
            function receive(value: JsonArray[number]) {
                cleanup()
                res.end(JSON.stringify({ value }))
            }
            const timer = setTimeout(() => {
                cleanup()
                next(`'${key}' resource pool is empty. Set values to it first using 'setResourcePool' or 'addValueToPool'`)
            }, timeout)
            waiters.add(receive)
            waitersByKey.set(key, waiters)
            res.once('close', cleanup)
        })
        .post('/pool/:key', (req, res, next) => {
            const key = decodeKey(req.params.key as string)
            if (key === undefined) {
                return next(`Invalid key '${req.params.key}'`)
            }
            const value = req.body.value as JsonCompatible | JsonPrimitive
            const pool = resourcePoolStore.get(key)

            if (!pool) {
                return next(`'${key}' resource pool does not exist. Set it first using 'setResourcePool'`)
            }

            pool.push(value)
            wakeWaiters(key, pool)
            return res.end()
        })

    /**
     * run server on a random port, `0` stands for random port
     * > If port is omitted or is 0, the operating system will assign
     * > an arbitrary unused port, which can be retrieved by using `server.address().port`
     * https://nodejs.org/api/net.html#net_server_listen_port_host_backlog_callback
     */
    app.listen(0, '127.0.0.1', (err: Error) => {
        /* istanbul ignore next */
        if (err) {
            return reject(err)
        }
        resolve({ app, port: (app.server.address() as AddressInfo).port })
    })
})
