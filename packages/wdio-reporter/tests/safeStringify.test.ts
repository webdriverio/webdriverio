import { describe, it, expect } from 'vitest'

import { safeStringify } from '../src/utils.js'

describe('safeStringify', () => {
    it('serializes like JSON.stringify', () => {
        const value = { a: 1, b: ['c', null, { d: true }], e: undefined, f: new Date(0) }
        expect(safeStringify(value)).toBe(JSON.stringify(value))
        expect(safeStringify(value, 2)).toBe(JSON.stringify(value, null, 2))
        expect(safeStringify('foo')).toBe('"foo"')
    })

    it('replaces circular references', () => {
        const value: Record<string, unknown> = { name: 'foo', list: [] }
        value.self = value
        ;(value.list as unknown[]).push({ parent: value, list: value.list })
        expect(JSON.parse(safeStringify(value))).toEqual({
            name: 'foo',
            list: [{ parent: '[Circular]', list: '[Circular]' }],
            self: '[Circular]'
        })
    })

    it('keeps objects that are referenced more than once', () => {
        const shared = { foo: 'bar' }
        expect(JSON.parse(safeStringify({ a: shared, b: shared, c: [shared, { shared }] }))).toEqual({
            a: shared, b: shared, c: [shared, { shared }]
        })
    })
})
