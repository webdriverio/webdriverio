import { BASE_64_REGEX } from '../constants.js'

const BASE_64_BODY_REGEX = /^[A-Za-z0-9+/]*$/

export function isBase64Safe(str: string): boolean {
    if (typeof str !== 'string') {
        return false
    }

    const length = str.length
    if (length === 0) {
        return true
    }

    if (length % 4 !== 0) {
        return false
    }

    /**
     * Validate the body without capturing-group repetition so multi-megabyte
     * strings cannot overflow the regex stack or accept `=` padding before the
     * final 4-character quantum.
     */
    return BASE_64_BODY_REGEX.test(str.slice(0, length - 4)) && BASE_64_REGEX.test(str.slice(length - 4))
}

