import { it, describe, expect } from 'vitest'
import { mask, parseMaskingPatterns } from '../src/utils.js'

describe('wdio-logger utils', () => {
    describe('parseMaskingPatterns', () => {

        it('should works when undefined', () => {
            const patterns = parseMaskingPatterns(undefined)

            expect(patterns).toEqual(undefined)
        })

        it('should skip when pattern is empty', () => {
            const patterns = parseMaskingPatterns('')

            expect(patterns).toEqual([])
        })

        it('should works when pattern has space', () => {
            const patterns = parseMaskingPatterns(' ')

            expect(patterns).toEqual([])
        })

        it('should parse one pattern with no flag', () => {
            const stringPatterns = '/--key=[^ ]*/'

            const patterns = parseMaskingPatterns(stringPatterns)

            expect(patterns).toEqual([/--key=[^ ]*/])
        })

        it('should parse one pattern no flag and no slash', () => {
            const stringPatterns = '--key=[^ ]*'

            const patterns = parseMaskingPatterns(stringPatterns)

            expect(patterns).toEqual([/--key=[^ ]*/])
        })

        it('should parse one pattern having 0 group and case insensitive', () => {
            const stringPatterns = '/--key=[^ ]*/i'

            const patterns = parseMaskingPatterns(stringPatterns)

            expect(patterns).toEqual([/--key=[^ ]*/i])
        })

        it('should parse one pattern having 0 group and global flag', () => {
            const stringPatterns = '/--key=[^ ]*/g'

            const patterns = parseMaskingPatterns(stringPatterns)

            expect(patterns).toEqual([/--key=[^ ]*/g])
        })

        it('should parse one pattern ex having 1 group', () => {
            const stringPatterns = '/--key=([^ ]*)/g'

            const patterns = parseMaskingPatterns(stringPatterns)

            expect(patterns).toEqual([/--key=([^ ]*)/g])
        })

        it('should parse one pattern having 2 group', () => {
            const stringPatterns = '(--key=)([^ ]*)'

            const patterns = parseMaskingPatterns(stringPatterns)

            expect(patterns).toEqual([/(--key=)([^ ]*)/])
        })

        it('should "parse" one pattern having more than 2 group', () => {
            const stringPatterns = '(--key)(=)([^ ]*)'

            const patterns = parseMaskingPatterns(stringPatterns)

            expect(patterns).toEqual([/(--key)(=)([^ ]*)/])
        })

        it('should parse two patterns having 2 groups each', () => {
            const stringPatterns = '(--key=)([^ ]*),/(TOKEN=)([^ ]*)/i'

            const patterns = parseMaskingPatterns(stringPatterns)

            expect(patterns).toEqual([/(--key=)([^ ]*)/, /(TOKEN=)([^ ]*)/i])
        })

        it('skipped regex when it is invalid', () => {
            const stringPatterns = '(--key=)([^ ]*,/(TOKEN=)([^ ]*)/i'

            const patterns = parseMaskingPatterns(stringPatterns)

            expect(patterns).toEqual([/(TOKEN=)([^ ]*)/i])
        })

        it('should support human error with comma-space separation', () => {
            const stringPatterns = '(--key=)([^ ]*), /(TOKEN=)([^ ]*)/i'

            const patterns = parseMaskingPatterns(stringPatterns)

            expect(patterns).toEqual([/(--key=)([^ ]*)/, /(TOKEN=)([^ ]*)/i])
        })

        it('empty when all invalid', () => {
            const stringPatterns = '(--key=)([^ ]*'

            const patterns = parseMaskingPatterns(stringPatterns)

            expect(patterns).toEqual([])
        })

        it('undefined when wrong type', () => {
            const stringPatterns = [] as unknown as string

            const patterns = parseMaskingPatterns(stringPatterns)

            expect(patterns).toEqual(undefined)
        })

        it('empty when invalid empty pattern string ', () => {
            const stringPatterns = '//'

            const patterns = parseMaskingPatterns(stringPatterns)

            expect(patterns).toEqual([])
        })

        it('rejects unsafe regular expressions', () => {
            expect(parseMaskingPatterns('(a+)+')).toEqual([])
            expect(parseMaskingPatterns('/(a+)+/i')).toEqual([])
            expect(parseMaskingPatterns('(a+)+,/--key=[^ ]*/')).toEqual([/--key=[^ ]*/])
        })

    })

    describe('mask', () => {

        it('should not mask when nothing to mask', () => {
            const arg = 'mask nothing'
            const patterns = [/--key=[^ ]*/]

            const maskedValue = mask(arg, patterns)

            expect(maskedValue).toEqual(arg)
        })

        it('should mask when there is something to mask', () => {
            const arg = '--key=mySecretKey'
            const patterns = [/--key=[^ ]*/]

            const maskedValue = mask(arg, patterns)

            expect(maskedValue).toEqual('**MASKED**')
        })

        it('should mask and keep the rest of the string', () => {
            const arg = 'before --key=mySecretKey after'
            const patterns = [/--key=[^ ]*/]

            const maskedValue = mask(arg, patterns)

            expect(maskedValue).toEqual('before **MASKED** after')
        })

        it('should mask the captured group only when having one capturing group', () => {
            const arg = 'before --key=mySecretKey after'
            const patterns = [/--key=([^ ]*)/]

            const maskedValue = mask(arg, patterns)

            expect(maskedValue).toEqual('before --key=**MASKED** after')
        })

        it('should mask all captured groups when having 2 groups', () => {
            const arg = 'before --key=mySecretKey after'
            const patterns = [/(--key)=([^ ]*)/]

            const maskedValue = mask(arg, patterns)

            expect(maskedValue).toEqual('before **MASKED**=**MASKED** after')
        })

        it('should masked multiple occurrences with the global flag', () => {
            const arg = 'before --key=mySecretKey1 --key=mySecretKey2 after'
            const patterns = [/--key=([^ ]*)/g]

            const maskedValue = mask(arg, patterns)

            expect(maskedValue).toEqual('before --key=**MASKED** --key=**MASKED** after')
        })

        it('should masked properly when having case insensitive flag', () => {
            const arg = 'before --KEY=mySecretKey1 --key=mySecretKey2 after'
            const patterns = [/--key=([^ ]*)/ig]

            const maskedValue = mask(arg, patterns)

            expect(maskedValue).toEqual('before --KEY=**MASKED** --key=**MASKED** after')
        })

        it('should keep trailing new line if one existed', () => {
            const arg = 'RESULT test\n'
            // The match includes the newline, so only the restore step can put it back.
            const patterns = [/RESULT [\s\S]*/]

            const maskedValue = mask(arg, patterns)

            expect(maskedValue).toEqual('**MASKED**\n')
        })

        it('should mask the captured group position even when the secret is a substring of the prefix', () => {
            expect(mask('password=pass', [/password=([^ ]*)/])).toEqual('password=**MASKED**')
            expect(mask('--key=key --other=1', [/--key=([^ ]*)/])).toEqual('--key=**MASKED** --other=1')
            expect(mask('token=tok secret=sec', [/token=([^ ]*)/g, /secret=([^ ]*)/g])).toEqual('token=**MASKED** secret=**MASKED**')
        })

        it('should mask named capturing groups without corrupting numeric offsets', () => {
            expect(mask('0123456789token10=secret', [/token10=(?<secret>[^ ]+)/])).toEqual('0123456789token10=**MASKED**')
            expect(mask('--key=007', [/(?<flag>--key)=(?<val>[^ ]+)/])).toEqual('**MASKED**=**MASKED**')
        })

        it('should mask adjacent capturing groups individually', () => {
            expect(mask('before --key=mySecretKey after', [/(--key=)([^ ]*)/])).toEqual('before **MASKED****MASKED** after')
        })

        it('should ignore unmatched optional capturing groups instead of replacing literal "undefined"', () => {
            const patterns = [/(?:token=([^ ]+)|undefined_key=([^ ]+))/g]
            expect(mask('undefined_key=mySecret', patterns)).toEqual('undefined_key=**MASKED**')
        })

        it('should not prepend mask text when a capturing group matches an empty string', () => {
            expect(mask('wdio.conf.ts --key= --spec test.ts', [/--key=([^ ]*)/g]))
                .toEqual('wdio.conf.ts --key= --spec test.ts')
        })

        it('should handle nested capturing groups cleanly', () => {
            expect(mask('auth=(secret123)', [/auth=\(((secret\d+))\)/])).toEqual('auth=(**MASKED**)')
        })

        it('should advance past surrogate pairs on zero-length global Unicode matches without hanging', () => {
            expect(mask('😀', [/(?=.)/gu])).toEqual('**MASKED**😀')
            expect(mask('😀a', [/(?=.)/gu])).toEqual('**MASKED**😀**MASKED**a')
            expect(mask('😀', [/(?=.)/gv])).toEqual('**MASKED**😀')
        })

        it('should mask captures inside lookbehind and lookahead assertions without duplicating text', () => {
            expect(mask('secretsecret', [/(?<=(secret))secret/])).toEqual('**MASKED**secret')
            expect(mask('ab_secret', [/(?<=(ab))_secret/])).toEqual('**MASKED**_secret')
            expect(mask('prefix_secret', [/prefix_(?=(secret))/])).toEqual('prefix_**MASKED**')
            expect(mask('password=s1 token=s2', [/(?<=password=)([^ ]+)/g])).toEqual('password=**MASKED** token=s2')
        })
    })
})
