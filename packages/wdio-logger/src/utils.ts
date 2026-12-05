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

const applyMaskingPattern = (text: string, maskingRegex: RegExp): string => {
    const flags = maskingRegex.flags.includes('d') ? maskingRegex.flags : `${maskingRegex.flags}d`
    const regex = new RegExp(maskingRegex.source, flags)
    let result = ''
    let cursor = 0
    let match: RegExpExecArray | null

    while ((match = regex.exec(text)) !== null) {
        const indices = match.indices
        const fullSpan = indices?.[0]
        if (!indices || !fullSpan) {
            break
        }

        const [matchStart, matchEnd] = fullSpan
        result += text.slice(cursor, matchStart)

        if (indices.length === 1) {
            // No capturing groups: mask the entire match
            result += SENSITIVE_DATA_REPLACER
        } else {
            // Mask each defined, non-empty captured group at its exact index span
            const spans = indices
                .slice(1)
                .filter((span): span is [number, number] => Boolean(span && span[1] > span[0]))
                .sort((a, b) => a[0] - b[0] || b[1] - a[1])

            const merged: [number, number][] = []
            for (const [start, end] of spans) {
                const prev = merged.at(-1)
                if (prev && start < prev[1]) {
                    prev[1] = Math.max(prev[1], end)
                } else {
                    merged.push([start, end])
                }
            }

            let groupCursor = matchStart
            for (const [start, end] of merged) {
                result += text.slice(groupCursor, start) + SENSITIVE_DATA_REPLACER
                groupCursor = end
            }
            result += text.slice(groupCursor, matchEnd)
        }

        cursor = matchEnd
        if (!regex.global) {
            break
        }
        if (matchEnd === matchStart) {
            if (regex.lastIndex >= text.length) {
                break
            }
            regex.lastIndex++
        }
    }

    if (cursor === 0 && result === '') {
        return text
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
    let maskedText = text
    maskingPatterns.forEach((maskingRegex) => {
        maskedText = applyMaskingPattern(maskedText, maskingRegex)
    })

    // Ensure a trailing newline is preserved if present in the original text
    if (endsWithNewline && !maskedText.endsWith('\n')) {
        maskedText += '\n'
    }

    return maskedText
}
