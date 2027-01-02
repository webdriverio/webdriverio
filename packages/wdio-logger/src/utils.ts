import safeRegexTest from 'safe-regex2'

export const SENSITIVE_DATA_REPLACER = '**MASKED**'

const skipError = (aFunction: Function) => {
    try {
        return aFunction()
    } catch {
        return undefined
    }
}

/**
 * Parses a comma-separated string of regular expressions into an array of RegExp objects.
 * Supports both `/pattern/flags` and plain pattern formats.
 *
 * @param {string | undefined} maskingRegexString - The string containing regex patterns.
 * @returns {(RegExp[] | undefined)} Array of RegExp objects or undefined if input is invalid.
 */
export const parseMaskingPatterns = (maskingRegexString: string | undefined) => {
    if (typeof maskingRegexString !== 'string') { return undefined }
    const regexStrings = maskingRegexString?.split(/,\s*/).filter((regexStr) => regexStr.trim() !== '')

    return regexStrings?.map((regexStr) => {
        const regexParts = regexStr.match(/^\/(.*?)\/([gimsuy]*)$/)
        if (!regexParts && safeRegexTest(regexStr)) {
            // When passing only a simple string without `/` or flags, aka `(--key=)([^ ]*)`
            return skipError(() => new RegExp(regexStr))
        }

        if (regexParts?.[1] && safeRegexTest(regexParts[1])) {
            // Case with flag `/(--key=)([^ ]*)/i` or without flag `/(--key=)([^ ]*)/`
            return  skipError(() => (
                regexParts[2]
                    ? new RegExp(regexParts[1], regexParts[2])
                    : new RegExp(regexParts[1])))
        }

        return undefined
    }).filter((regex) => regex !== undefined)
}

const maskPattern = (text: string, maskingRegex: RegExp): string => {
    const flags = maskingRegex.flags.includes('d') ? maskingRegex.flags : `${maskingRegex.flags}d`
    const regex = new RegExp(maskingRegex.source, flags)
    const ranges: [number, number][] = []

    let match: RegExpExecArray | null
    while ((match = regex.exec(text)) !== null) {
        const { indices } = match
        if (!indices) {
            break
        }

        const spans = indices.length === 1 ? indices : indices.slice(1)
        for (const span of spans) {
            if (span && span[0] < span[1]) {
                ranges.push(span)
            }
        }

        if (!regex.global) {
            break
        }

        if (match[0].length === 0) {
            const isUnicode = regex.unicode || regex.flags.includes('v')
            regex.lastIndex += isUnicode && (text.codePointAt(regex.lastIndex) ?? 0) > 0xffff ? 2 : 1
        }
    }

    if (ranges.length === 0) {
        return text
    }

    ranges.sort((a, b) => a[0] - b[0] || b[1] - a[1])

    let result = ''
    let cursor = 0
    for (const [start, end] of ranges) {
        if (end <= cursor) {
            continue
        }
        result += text.slice(cursor, Math.max(start, cursor)) + SENSITIVE_DATA_REPLACER
        cursor = end
    }

    return result + text.slice(cursor)
}

/**
 * Masks sensitive data in a string using the provided masking patterns.
 *
 * - If a pattern has no capturing groups, the whole match is replaced with the mask.
 * - If a pattern has capturing groups, each group is replaced with the mask, preserving the rest of the match.
 *
 * @param {string} text - The text to mask.
 * @param {RegExp[] | undefined} maskingPatterns - Array of RegExp patterns to use for masking.
 * @returns {string} The masked text, or the original text when no patterns are provided.
 */
export const mask = (text: string, maskingPatterns: RegExp[] | undefined) => {
    if (!maskingPatterns) { return text }

    const endsWithNewline = text.endsWith('\n')
    const maskedText = maskingPatterns.reduce(maskPattern, text)

    // Ensure a trailing newline is preserved if present in the original text
    return endsWithNewline && !maskedText.endsWith('\n') ? `${maskedText}\n` : maskedText
}
