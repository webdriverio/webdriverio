import { parse } from 'acorn'
import { describe, expect, it } from 'vitest'

import { argsUses, inlineArgs, toJsonArgs } from '../../src/exec/args.js'

describe('toJsonArgs', () => {
    it('is undefined without args and a copy of JSON values otherwise', () => {
        expect(toJsonArgs(undefined)).toBeUndefined()
        expect(toJsonArgs([{ a: [1, null, true, 'x'] }])).toEqual([{ a: [1, null, true, 'x'] }])
    })

    it('rejects a __proto__ key with its path', () => {
        expect(() => toJsonArgs([JSON.parse('{"__proto__": 1}')])).toThrow('"exec" args[0].__proto__ is reserved; args cannot have that key.')
    })

    it('accepts an object without a prototype', () => {
        expect(toJsonArgs([Object.assign(Object.create(null), { a: 1 })])).toEqual([{ a: 1 }])
    })
})

describe('argsUses', () => {
    it('finds declarations and writes, and ignores member names and keys', () => {
        expect(argsUses('const args = 1').declares).toBe(true)
        expect(argsUses('const f = (args) => args').declares).toBe(true)
        expect(argsUses('try {} catch (args) {}').declares).toBe(true)
        expect(argsUses('args = []').writes).toBe(true)
        expect(argsUses('[args] = x').writes).toBe(true)
        expect(argsUses('args++').writes).toBe(true)
        expect(argsUses('args.push(1)')).toMatchObject({ declares: false, writes: false })
        expect(argsUses('x.args; ({ args: 1 })').edits).toEqual([])
    })

    it('finds writes through the root of a member chain', () => {
        expect(argsUses('args[0].x = 2').writes).toBe(true)
        expect(argsUses('args.a.b++').writes).toBe(true)
        expect(argsUses('x.args.y = 1').writes).toBe(false)
    })

    it('treats delete through a member chain rooted at args as a write', () => {
        expect(argsUses('delete args[0]').writes).toBe(true)
        expect(argsUses('delete args.x.y').writes).toBe(true)
        expect(argsUses('delete x.args').writes).toBe(false)
        expect(argsUses('delete args?.[0]').writes).toBe(true)
        expect(argsUses('delete args?.x.y').writes).toBe(true)
    })

    it('finds writes inside destructuring patterns', () => {
        expect(argsUses('[args[0]] = x').writes).toBe(true)
        expect(argsUses('({ a: args[0] } = y)').writes).toBe(true)
        expect(argsUses('({ a: x.args } = y)').writes).toBe(false)
    })

    it('keeps the semicolon out of a braceless body', () => {
        for (const [source, type] of [['if (a) args.push(1)', 'IfStatement'], ['while (c) args.pop()', 'WhileStatement'], ['do args.x(); while (c)', 'DoWhileStatement']]) {
            const inlined = inlineArgs(source, ['a'])
            expect(inlined).not.toContain(';(')
            expect((parse(inlined, { ecmaVersion: 'latest' }).body[0] as { type: string }).type).toBe(type)
        }
    })

    it('keeps positions of TypeScript source', () => {
        const source = 'const n: number = args[0] as number; n'
        const [edit] = argsUses(source).edits
        expect(source.slice(edit.start, edit.end)).toBe('args[0]')
        expect(edit.index).toBe(0)
    })
})

describe('inlineArgs', () => {
    it('returns the source when no args are passed', () => {
        expect(inlineArgs('return args', undefined)).toBe('return args')
    })

    it('quotes strings and keeps the other values as JSON', () => {
        expect(inlineArgs('return args[0]', ['it\'s "x"'])).toBe('return \'it\\\'s "x"\'')
        expect(inlineArgs('return args[0].a', [{ a: 1 }])).toBe('return ({"a":1}).a')
        expect(inlineArgs('return args[0]', [-1])).toBe('return (-1)')
    })

    it('parenthesizes numbers so a member access binds to the value', () => {
        expect(inlineArgs('return args[0].toFixed(2)', [5])).toBe('return (5).toFixed(2)')
    })

    it('puts a semicolon before a statement-leading value, also when it starts the source', () => {
        expect(inlineArgs('await foo()\nargs.forEach(f)', [[1]])).toBe('await foo()\n;([[1]]).forEach(f)')
        expect(inlineArgs('args.forEach(f)', [[1]])).toBe(';([[1]]).forEach(f)')
    })

    it('replaces an out-of-range index with undefined and keeps the array for other uses', () => {
        expect(inlineArgs('return args[5]', ['a'])).toBe('return undefined')
        expect(inlineArgs('return args.length', ['a'])).toBe('return (["a"]).length')
    })

    it('inlines inside template literals and next to ref()', () => {
        expect(inlineArgs('return `x${args[0]}`', ['a'])).toBe("return `x${'a'}`")
        expect(inlineArgs("await ref('e3').click(); return args[0]", ['x'])).toBe("await ref('e3').click(); return 'x'")
    })

    it('escapes ref( in inlined values, and still rewrites ref(args[0])', () => {
        expect(inlineArgs('return args[0]', ['ref(x)'])).toBe("return 'ref\\u0028x)'")
        expect(inlineArgs('return args[0]', ['ref (x)'])).toBe("return 'ref \\u0028x)'")
        expect(inlineArgs('return args[0]', [['ref(x)']])).toBe('return (["ref\\u0028x)"])')
        expect(inlineArgs('await ref(args[0]).click()', ['e3'])).toBe("await ref('e3').click()")
    })
})
