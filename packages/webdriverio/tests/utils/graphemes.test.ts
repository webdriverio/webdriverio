import { describe, it, expect, vi, afterEach } from 'vitest'

import { canSegmentGraphemes, splitGraphemes } from '../../src/utils/graphemes.js'

describe('graphemes', () => {
    afterEach(() => {
        vi.unstubAllGlobals()
    })

    it('splits a string into its graphemes', () => {
        expect(canSegmentGraphemes()).toBe(true)
        expect(splitGraphemes('')).toEqual([])
        expect(splitGraphemes('foo')).toEqual(['f', 'o', 'o'])
        expect(splitGraphemes('a😀👍🏽🇫🇷👨‍👩‍👧é')).toEqual(['a', '😀', '👍🏽', '🇫🇷', '👨‍👩‍👧', 'é'])
    })

    it('splits into code points if Intl.Segmenter is not available', () => {
        vi.stubGlobal('Intl', { ...Intl, Segmenter: undefined })
        expect(canSegmentGraphemes()).toBe(false)
        expect(splitGraphemes('a😀𠮷')).toEqual(['a', '😀', '𠮷'])
        expect(splitGraphemes('👍🏽')).toEqual(['👍', '🏽'])
    })
})
