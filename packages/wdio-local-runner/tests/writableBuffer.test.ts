import { describe, it, expect } from 'vitest'

import WritableBuffer from '../src/writableBuffer.js'

describe('WritableBuffer', () => {
    it('keeps what was written to it', () => {
        const stream = new WritableBuffer()
        expect(stream.size()).toBe(0)
        expect(stream.getContents()).toBe(false)
        expect(stream.getContentsAsString()).toBe(false)

        stream.write('foo')
        stream.write(Buffer.from('bar'))
        expect(stream.size()).toBe(6)
        expect(stream.getContentsAsString()).toBe('foobar')
        expect(stream.size()).toBe(0)

        stream.write('loo')
        expect(stream.getContents()).toEqual(Buffer.from('loo'))
        expect(stream.getContents()).toBe(false)
    })
})
