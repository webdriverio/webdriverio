/**
 * `Intl.Segmenter` is newer than what the browser bundle is compiled for. It is missing in
 * Firefox before v125, which the browser runner supports. It is therefore typed here and only
 * used if the environment has it.
 */
interface GraphemeSegmenter {
    segment (input: string): Iterable<{ segment: string }>
}
type GraphemeSegmenterConstructor = new () => GraphemeSegmenter

let segmenter: GraphemeSegmenter | undefined

function getSegmenterConstructor () {
    const intl = typeof Intl !== 'undefined'
        ? Intl as { Segmenter?: GraphemeSegmenterConstructor }
        : undefined
    return typeof intl?.Segmenter === 'function' ? intl.Segmenter : undefined
}

/**
 * check if the environment is able to split a string into its graphemes
 */
export function canSegmentGraphemes () {
    return Boolean(getSegmenterConstructor())
}

/**
 * split a string into its graphemes, the characters as a user perceives them, e.g. an emoji
 * that consists of multiple code points is a single grapheme
 * @param  value  string to split
 * @return        list of graphemes, or of code points if the environment can't segment graphemes
 */
export function splitGraphemes (value: string): string[] {
    const Segmenter = getSegmenterConstructor()
    if (!Segmenter) {
        return Array.from(value)
    }
    segmenter ??= new Segmenter()
    return Array.from(segmenter.segment(value), ({ segment }) => segment)
}
