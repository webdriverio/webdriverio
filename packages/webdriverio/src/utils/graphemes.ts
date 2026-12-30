let segmenter: Intl.Segmenter | undefined

/**
 * `Intl.Segmenter` is not available in every environment WebdriverIO runs in, e.g. in
 * Firefox before v125 when running through the browser runner
 */
export function canSegmentGraphemes () {
    return typeof Intl !== 'undefined' && typeof Intl.Segmenter === 'function'
}

/**
 * split a string into its graphemes, the characters as a user perceives them, e.g. an emoji
 * that consists of multiple code points is a single grapheme
 * @param  value  string to split
 * @return        list of graphemes, or of code points if the environment can't segment graphemes
 */
export function splitGraphemes (value: string): string[] {
    if (!canSegmentGraphemes()) {
        return Array.from(value)
    }
    segmenter ??= new Intl.Segmenter()
    return Array.from(segmenter.segment(value), ({ segment }) => segment)
}
