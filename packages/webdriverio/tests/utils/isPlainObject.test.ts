import { describe, it, expect } from 'vitest'

import { isPlainObject } from '../../src/utils/isPlainObject.js'

describe('isPlainObject', () => {
    it('accepts plain objects', () => {
        expect(isPlainObject({})).toBe(true)
        expect(isPlainObject({ foo: 'bar' })).toBe(true)
        expect(isPlainObject(Object.create(null))).toBe(true)
        expect(isPlainObject(new Object())).toBe(true)
    })

    it('rejects everything else', () => {
        class Foo {}
        for (const value of [
            null, undefined, 'foo', 1, true, Symbol('foo'), () => {}, [], new Foo(), new Date(),
            new Map(), new Set(), /foo/, new Error('foo'), Promise.resolve(), Math, JSON,
            Object.create({}), (function () { return arguments })()
        ]) {
            expect(isPlainObject(value)).toBe(false)
        }
    })
})
