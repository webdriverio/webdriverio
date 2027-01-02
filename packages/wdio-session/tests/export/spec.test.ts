import path from 'node:path'
import vm from 'node:vm'

import { describe, it, expect } from 'vitest'

import { generateSpec, getterName, pageClassName, pageInstanceName } from '../../src/export/spec.js'
import { inlineArgs } from '../../src/exec/args.js'
import { stripTypes } from '../../src/exec/transform.js'
import type { HistoryEntry } from '../../src/types.js'

const step = (partial: Partial<HistoryEntry> & Pick<HistoryEntry, 'code'>): HistoryEntry => ({
    n: 1,
    time: '2026-01-01T00:00:00.000Z',
    kind: 'action',
    ...partial
})

describe('names', () => {
    it('names pages from the path', () => {
        expect(pageClassName('/cart.html')).toBe('Cart')
        expect(pageClassName('/')).toBe('Home')
        expect(pageClassName('/shop/my-orders')).toBe('MyOrders')
        expect(pageClassName('/404.html')).toBe('Page404')
        expect(pageClassName('/new')).toBe('PageNew')
        expect(pageInstanceName('New')).toBe('newPage')
    })

    it('names getters from the accessible name or the selector', () => {
        expect(getterName('aria/Add to cart')).toBe('addToCart')
        expect(getterName('#email')).toBe('email')
        expect(getterName('[data-testid="add-blue"]')).toBe('addBlue')
        expect(getterName('button=Save')).toBe('save')
        expect(getterName('role/button[name="Add to cart"]')).toBe('addToCart')
        expect(getterName("role/link[name='Help']")).toBe('help')
        expect(getterName('role/button[name="Say \\"hi\\""]')).toBe('sayHi')
        expect(getterName('role/navigation')).toBe('navigation')
        expect(getterName('android=new UiSelector().resourceId("login_button")')).toBe('loginButton')
        expect(getterName('android=new UiSelector().text("Save").instance(1)')).toBe('save')
        expect(getterName('android=new UiSelector().description("go back")')).toBe('goBack')
        expect(getterName('id=login_button')).toBe('loginButton')
        expect(getterName('~Login')).toBe('login')
    })
})

/**
 * Runs a generated spec with stub globals, the way the test runner gives them through `@wdio/globals`.
 */
async function runSpec (contents: string, globals: Record<string, unknown>) {
    const results: unknown[] = []
    let pending: Promise<void> | undefined
    const source = contents.replace(/^import \{ (.+) \} from '@wdio\/globals'$/m, (_match, bindings: string) => (
        `const { ${bindings.replace(/\$\$ as (\w+)/g, (_alias, local: string) => `$$: ${local}`)} } = globals`
    ))
    // an ES module is strict, so the script is strict too
    vm.runInNewContext(`'use strict';\n${stripTypes(source)}`, {
        globals,
        results,
        describe: (_title: string, fn: () => void) => fn(),
        it: (_title: string, fn: () => Promise<void>) => { pending = fn() }
    })
    await pending
    return results
}

describe('generateSpec', () => {
    it.each([
        ["const select = $$; results.push((await select('a')).length)", 2],
        ["results.push((await $$.call(null, 'a')).length)", 2],
        ["const size: number = (await $$ /* comment */ ('a')).length; results.push(size)", 2],
        ["$$ = () => ['custom']; results.push($$()[0])", 'custom'],
        ["const saved = $$; $$ = (...args) => saved(...args); results.push((await $$('a')).length)", 2],
        ["$$ = null; $$ ||= () => ['fallback']; results.push($$()[0]); return", 'fallback'],
        ["let $$ = () => ['first']; $$ = () => ['local']; results.push($$()[0])", 'local'],
        ["function $$ () { return ['custom'] }; results.push($$()[0]); $$ = () => []", 'custom'],
        ["for ($$ of [() => ['loop']]) {} results.push($$()[0])", 'loop'],
        ["const __wdioDollarDollar = 'alias'; $$ = () => [__wdioDollarDollar]; results.push($$()[0])", 'alias']
    ])('replays selector reference: %s', async (code, expected) => {
        for (const pageObjects of [false, true]) {
            const [spec] = generateSpec([
                step({ kind: 'exec', code: String(code) })
            ], { title: 'selectors', pageObjects })
            const results = await runSpec(spec.contents, { browser: {}, $: () => {}, $$: async () => [1, 2], expect: () => {} })
            expect(results).toEqual([expected])
        }
    })

    it('exports steps whose args were inlined without declaring args', async () => {
        const [spec] = generateSpec([
            step({ kind: 'exec', code: "results.push('a')" }),
            step({ kind: 'exec', code: "results.push((['b']).length)" })
        ], { title: 'inlined args' })
        expect(spec.contents).not.toMatch(/(const|let|var) args\b/)
        expect(await runSpec(spec.contents, { browser: {}, $: () => {}, $$: () => [], expect: () => {} })).toEqual(['a', 1])
    })

    it('keeps a statement-leading inlined value apart from the step before it', async () => {
        const [spec] = generateSpec([
            step({ kind: 'exec', code: "results.push('a')" }),
            step({ kind: 'exec', code: inlineArgs('args.forEach((n) => results.push(n))', [1]) })
        ], { title: 'inlined args asi' })
        expect(await runSpec(spec.contents, { browser: {}, $: () => {}, $$: () => [], expect: () => {} })).toEqual(['a', 1])
    })

    it('exports an inlined value that contains ref (with a space) as text', async () => {
        const [spec] = generateSpec([
            step({ kind: 'exec', code: inlineArgs('results.push(args[0])', ['see ref (e3)']) })
        ], { title: 'inlined ref text' })
        expect(await runSpec(spec.contents, { browser: {}, $: () => {}, $$: () => [], expect: () => {} })).toEqual(['see ref (e3)'])
    })

    it('preserves an explicitly declared local $$', async () => {
        const [spec] = generateSpec([
            step({ kind: 'exec', code: "const $$ = () => ['local']; results.push($$()[0])" })
        ], { title: 'local selector' })
        const results = await runSpec(spec.contents, { browser: {}, $: () => {}, $$: () => [], expect: () => {} })
        expect(results).toEqual(['local'])
    })

    it('keeps the steps flat when a step assigns $$ and no step declares its own', () => {
        const [spec] = generateSpec([
            step({ kind: 'exec', code: 'const saved = $$; $$ = (...args) => saved(...args)' }),
            step({ kind: 'exec', code: "await $$('a')" })
        ], { title: 'wrap' })
        expect(spec.contents).toContain('        var $$ = __wdioDollarDollar;\n\n        const saved = $$;')
        expect(spec.contents).toContain("\n        await $$('a')")
    })

    it('ends the $$ copy, so a first step that starts with ( is not a call', async () => {
        const [spec] = generateSpec([
            step({ kind: 'exec', code: "(await $$('a')).forEach((n) => results.push(n))" }),
            step({ kind: 'exec', code: '$$ = () => []' })
        ], { title: 'paren' })
        const results = await runSpec(spec.contents, { browser: {}, $: () => {}, $$: async () => [1, 2], expect: () => {} })
        expect(results).toEqual([1, 2])
    })

    it('puts the steps in a block when a TypeScript step that cannot be stripped assigns $$', () => {
        const [spec] = generateSpec([
            step({ kind: 'exec', code: 'const { $$ } = <any>{ $$: () => [] }' }),
            step({ kind: 'exec', code: '$$ = () => [1]' })
        ], { title: 'fallback' })
        expect(spec.contents).toContain('        {\n            const { $$ } = <any>')
    })

    it('puts the steps in a block when a step declares its own $$', () => {
        const [spec] = generateSpec([
            step({ kind: 'exec', code: "await $$('a')" }),
            step({ kind: 'exec', code: 'let $$ = () => [1]; $$ = () => [2]' })
        ], { title: 'local' })
        expect(spec.contents).toContain("        var $$ = __wdioDollarDollar;\n\n        {\n            await $$('a')")
    })

    it.each([
        "await browser.$$('a')",
        "await $('ul').$$('li')",
        'const lookup = { $$: 1 }',
        'class Page { $$ () {} }',
        // stripTypes cannot remove an angle-bracket cast, so this step takes the text fallback
        "const n = <any>1; await browser.$$('a')"
    ])('does not import $$ for a member or a key named $$: %s', (code) => {
        const [spec] = generateSpec([step({ kind: 'exec', code })], { title: 'members' })
        expect(spec.contents).toContain("import { browser, $, expect } from '@wdio/globals'")
    })

    it.each([
        "(await $$('a'))[0].foo = 1",
        "const el = await $('ul'); el.$$ = await $$('li')",
        'for (const $$ of [() => []]) { $$() }',
        // stripTypes cannot remove an angle-bracket cast, so this step takes the text fallback
        'const n = <any>1; const pick = $$ => $$'
    ])('keeps the plain $$ import when a step does not assign the global $$: %s', (code) => {
        const [spec] = generateSpec([step({ kind: 'exec', code })], { title: 'reads' })
        expect(spec.contents).toContain("import { browser, $, $$, expect } from '@wdio/globals'")
        expect(spec.contents).not.toContain('__wdioDollarDollar')
        expect(spec.contents).not.toContain('var $$')
    })

    const entries: HistoryEntry[] = [
        step({ n: 1, kind: 'open', code: "await browser.url('http://localhost:3000/cart.html')", path: '/cart.html' }),
        step({ n: 2, kind: 'action', code: "await $('[data-testid=\"add-blue\"]').click()", path: '/cart.html' }),
        step({ n: 3, kind: 'exec', code: "await expect($('aria/Checkout')).toBeDisplayed()", path: '/cart.html' }),
        step({ n: 4, kind: 'marker', code: '// restart' })
    ]

    it('writes a mocha spec with the steps and no refs', () => {
        const [spec] = generateSpec(entries, { title: 'cart' })
        expect(spec.contents).toContain("import { browser, $, expect } from '@wdio/globals'")
        expect(spec.contents).toContain("describe('cart'")
        expect(spec.contents).toContain("it('cart'")
        expect(spec.contents).toContain("await browser.url('http://localhost:3000/cart.html')")
        expect(spec.contents).toContain("await $('[data-testid=\"add-blue\"]').click()")
        expect(spec.contents).toContain("await expect($('aria/Checkout')).toBeDisplayed()")
        expect(spec.contents).toContain('// restart')
        expect(spec.contents).not.toContain('ref(')
    })

    it('makes open URLs relative to baseUrl', () => {
        const [spec] = generateSpec(entries, { title: 'cart', baseUrl: 'http://localhost:3000' })
        expect(spec.contents).toContain("await browser.url('/cart.html')")
    })

    it('groups selectors into page objects', () => {
        const files = generateSpec(entries, { title: 'cart', pageObjects: true })
        const spec = files[0].contents
        const page = files.find((file) => file.path === 'pageobjects/Cart.page.ts')!.contents
        expect(spec).toContain("import CartPage from './pageobjects/Cart.page.ts'")
        expect(spec).toContain('const cart = new CartPage()')
        expect(spec).toContain('await cart.addBlue.click()')
        expect(spec).toContain('await expect(cart.checkout).toBeDisplayed()')
        expect(spec).not.toContain('ref(')
        expect(page).toContain('export default class CartPage')
        expect(page).toContain('get addBlue () { return $("[data-testid=\\"add-blue\\"]") }')
        expect(page).toContain('get checkout () { return $("aria/Checkout") }')
    })

    it('deduplicates getters on one page', () => {
        const files = generateSpec([
            step({ code: "await $('aria/Add to cart').click()\nawait $('button=Add to cart').click()", path: '/cart.html' })
        ], { title: 'cart', pageObjects: true })
        const page = files[1].contents
        expect(page).toContain('get addToCart ()')
        expect(page).toContain('get addToCart2 ()')
    })

    it('never names a getter constructor, which a class cannot have', () => {
        const files = generateSpec([
            step({ code: "await $('android=new UiSelector().text(\"Constructor\")').click()\nawait $('aria/constructor').click()", path: '/cart.html' })
        ], { title: 'cart', pageObjects: true })
        const page = files[1].contents
        expect(page).not.toContain('get constructor ')
        expect(page).toContain('get elConstructor ()')
        expect(page).toContain('get elConstructor2 ()')
    })

    it('fails when a ref() call survived', () => {
        expect(() => generateSpec([step({ n: 4, kind: 'exec', code: "await ref('e5').click()" })], { title: 'x' }))
            .toThrow('Step 4 still contains ref().')
    })

    it.each([undefined, false, true])('hoists static imports out of the test and leaves strings and $$ alone (pageObjects: %s)', (pageObjects) => {
        const [spec] = generateSpec([
            step({
                kind: 'exec',
                code: [
                    "import os from 'node:os'",
                    "const note = \"await $('x').click()\"",
                    "await $$('a')",
                    'await $(selector).click()'
                ].join('\n')
            })
        ], { title: 'imports', pageObjects })
        const bodyAt = spec.contents.indexOf('async () => {')
        expect(spec.contents.indexOf("import os from 'node:os'")).toBeLessThan(bodyAt)
        expect(spec.contents.slice(bodyAt)).not.toContain("import os from 'node:os'")
        expect(spec.contents).toContain("const note = \"await $('x').click()\"")
        expect(spec.contents).toContain("await $$('a')")
        expect(spec.contents).toContain('await $(selector).click()')
        expect(spec.contents).toContain('import { browser, $, $$, expect }')
        expect(spec.contents).not.toContain('pageobjects/')
    })

    it('does not duplicate an existing $$ import', () => {
        const [spec] = generateSpec([
            step({ kind: 'exec', code: "import { $$ } from '@wdio/globals'\nawait $$('a')" })
        ], { title: 'imports' })
        expect(spec.contents).toContain("import { browser, $, expect } from '@wdio/globals'")
        expect(spec.contents).toContain("import { $$ } from '@wdio/globals'")
    })

    it('imports $$ for a TypeScript step with a type annotation', () => {
        const [spec] = generateSpec([
            step({ kind: 'exec', code: "const buttons: WebdriverIO.ElementArray = await $$ ('button')" })
        ], { title: 'buttons' })
        expect(spec.contents).toContain("import { browser, $, $$, expect } from '@wdio/globals'")
    })

    // stripTypes cannot remove an angle-bracket cast, so these steps take the text fallback
    it.each([
        "const n = <any>1; await $$ ('button')",
        'const n = <any>1; send(...$$)'
    ])('imports $$ from the text of a step that cannot be stripped: %s', (code) => {
        const [spec] = generateSpec([step({ kind: 'exec', code })], { title: 'text' })
        expect(spec.contents).toContain("import { browser, $, $$, expect } from '@wdio/globals'")
    })

    it('does not read a postfix update on the line before $$ as an assignment', () => {
        const [spec] = generateSpec([
            step({ kind: 'exec', code: "const n = <any>1\nlet i = 0\ni++\n$$('a').length" })
        ], { title: 'postfix' })
        expect(spec.contents).toContain("import { browser, $, $$, expect } from '@wdio/globals'")
        expect(spec.contents).not.toContain('__wdioDollarDollar')
    })

    it('names a digit path as a valid page object', () => {
        const files = generateSpec([
            step({ code: "await $('h1').click()", path: '/404.html' })
        ], { title: 'missing', pageObjects: true })
        expect(files[0].contents).toContain('const page404 = new Page404Page()')
        expect(files[0].contents).toContain('await page404.h1.click()')
        expect(files[1].path).toBe('pageobjects/Page404.page.ts')
    })

    it('rewrites a relative import for the directory the spec is written to', () => {
        const [spec] = generateSpec([
            step({ kind: 'exec', code: "import { login } from './helpers/login.ts'\nawait login()\nawait import('./helpers/extra.ts')" })
        ], { title: 'login', cwd: path.resolve('proj'), outDir: path.resolve('proj', 'test', 'specs') })
        expect(spec.contents).toContain("from '../../helpers/login.ts'")
        expect(spec.contents).toContain("import('../../helpers/extra.ts')")
        expect(spec.contents).not.toContain("from './helpers/login.ts'")
    })

    it('turns repeated top-level const declarations across steps into valid reassignments', async () => {
        const entries: HistoryEntry[] = [
            step({ n: 1, kind: 'open', code: "await browser.url('https://example.com')" }),
            step({ n: 2, kind: 'exec', code: "const heading = await $('h1').getText(); results.push(heading)" }),
            step({ n: 3, kind: 'exec', code: "const heading = await $('h2').getText(); results.push(heading)" }),
            step({ n: 4, kind: 'exec', code: 'const heading = heading.toUpperCase(); results.push(heading)' }),
            step({ n: 5, kind: 'exec', code: 'const untouched = 1; results.push(untouched)' })
        ]
        for (const pageObjects of [false, true]) {
            const [spec] = generateSpec(entries, { title: 'recorded', pageObjects })
            expect(spec.contents).toContain('let heading = ')
            expect(spec.contents).not.toContain('const heading = ')
            expect(spec.contents).toContain('const untouched = 1;')
            if (!pageObjects) {
                const results = await runSpec(spec.contents, {
                    browser: { url: async () => {} },
                    $: (sel: string) => ({ getText: async () => sel === 'h1' ? 'First' : 'Second' }),
                    expect: () => {}
                })
                expect(results).toEqual(['First', 'Second', 'SECOND', 1])
            }
        }
    })

    it('handles repeated TypeScript annotations, destructuring and multi-declarators', async () => {
        const [spec] = generateSpec([
            step({ n: 1, kind: 'exec', code: "const heading: string = 'one'; results.push(heading)" }),
            step({ n: 2, kind: 'exec', code: "const heading: string = 'two'; results.push(heading)" }),
            step({ n: 3, kind: 'exec', code: 'const a = 1, b = 2' }),
            step({ n: 4, kind: 'exec', code: 'const { b, c }: { b: number; c: number } = { b: 20, c: 30 }' }),
            step({ n: 5, kind: 'exec', code: 'results.push(a, b, c)' }),
            step({ n: 6, kind: 'exec', code: 'const [a, c] = [10, 300]' }),
            step({ n: 7, kind: 'exec', code: 'results.push(a, c)' }),
            step({ n: 8, kind: 'exec', code: 'const { a: aVal, d } = { a: 99, d: 40 }' }),
            step({ n: 9, kind: 'exec', code: 'const d = d + 1, e = 50; results.push(aVal, d, e)' })
        ], { title: 'destructuring' })
        expect(spec.contents).toContain("let heading: string = 'one';")
        expect(spec.contents).toContain("heading = 'two';")
        const results = await runSpec(spec.contents, { browser: {}, $: () => {}, expect: () => {} })
        expect(results).toEqual(['one', 'two', 1, 20, 30, 10, 300, 99, 41, 50])
    })

    it('handles repeated let, var, function and class declarations and keeps block-scoped bindings untouched', async () => {
        const [spec] = generateSpec([
            step({ n: 1, kind: 'exec', code: "if (true) { const scoped = 'inner'; results.push(scoped) }" }),
            step({ n: 2, kind: 'exec', code: "const scoped = 'outer'; results.push(scoped)" }),
            step({ n: 3, kind: 'exec', code: 'function label () { return "v1" }\nresults.push(label())' }),
            step({ n: 4, kind: 'exec', code: 'function label () { return "v2" }\n(results.push(label()))' }),
            step({ n: 5, kind: 'exec', code: 'class Box { value = 1 }\nresults.push(new Box().value)' }),
            step({ n: 6, kind: 'exec', code: 'class Box { value = 2 }\n(results.push(new Box().value))' }),
            step({ n: 7, kind: 'exec', code: 'const mixed = () => "fn1"; results.push(mixed())' }),
            step({ n: 8, kind: 'exec', code: 'function mixed () { return "fn2" }\nresults.push(mixed())' }),
            step({ n: 9, kind: 'exec', code: 'var keep = 7' }),
            step({ n: 10, kind: 'exec', code: 'var keep\nresults.push(keep)' }),
            step({ n: 11, kind: 'exec', code: 'let reset = 9' }),
            step({ n: 12, kind: 'exec', code: 'let reset\nresults.push(reset)' }),
            step({ n: 13, kind: 'exec', code: 'const idx = 0' }),
            step({ n: 14, kind: 'exec', code: 'for (var idx = 1; idx < 3; idx++) { results.push(idx) }' })
        ], { title: 'mixed' })
        expect(spec.contents).toContain("const scoped = 'outer';")
        const results = await runSpec(spec.contents, { browser: {}, $: () => {}, expect: () => {} })
        expect(results).toEqual(['inner', 'outer', 'v1', 'v2', 1, 2, 'fn1', 'fn2', 7, undefined, 1, 2])
    })

    it('preserves control flow and function-level hoisting for nested single-statement var redeclarations', async () => {
        const [spec] = generateSpec([
            step({ n: 1, kind: 'exec', code: 'const a = 1' }),
            step({ n: 2, kind: 'exec', code: 'if (false) var a' }),
            step({ n: 3, kind: 'exec', code: "if (false) var a; else results.push('else-empty')" }),
            step({ n: 4, kind: 'exec', code: 'if (false) var { a } = { a: 2 }' }),
            step({ n: 5, kind: 'exec', code: 'if (false) var a = 3, b = 4; else results.push(a, b)' }),
            step({ n: 6, kind: 'exec', code: 'if (false) var { a, c } = { a: 5, c: 6 }' }),
            step({ n: 7, kind: 'exec', code: 'if (false) for (var { a, d } of [{ a: 7, d: 8 }]) { results.push("never") }' }),
            step({ n: 8, kind: 'exec', code: 'results.push(a, c, d)' }),
            step({ n: 9, kind: 'exec', code: 'if (true) { var { a, e } = { a: 9, e: 10 } }' }),
            step({ n: 10, kind: 'exec', code: 'results.push(a, e)' }),
            step({ n: 11, kind: 'exec', code: 'if (true) for (var { a, f } of [{ a: 11, f: 12 }]) {}' }),
            step({ n: 12, kind: 'exec', code: 'results.push(a, f)' })
        ], { title: 'nested-var' })
        const results = await runSpec(spec.contents, { browser: {}, $: () => {}, expect: () => {} })
        expect(results).toEqual(['else-empty', 1, undefined, 1, undefined, undefined, 9, 10, 11, 12])
    })

    it('preserves intra-step hoisting when FunctionDeclaration is redeclared across steps', async () => {
        const [spec] = generateSpec([
            step({ n: 1, kind: 'exec', code: 'results.push(helper())\nfunction helper () { return "v1" }' }),
            step({ n: 2, kind: 'exec', code: 'results.push(helper())\nfunction helper () { return "v2" }' }),
            step({ n: 3, kind: 'exec', code: 'const fn = () => "const-v1"\nresults.push(fn())' }),
            step({ n: 4, kind: 'exec', code: 'results.push(fn())\nfunction fn () { return "fn-v2" }' }),
            step({ n: 5, kind: 'exec', code: 'const x = 1\nfunction helper () { return "v3" }\n(results.push(helper(), x))' })
        ], { title: 'hoisted-fn' })
        const results = await runSpec(spec.contents, { browser: {}, $: () => {}, expect: () => {} })
        expect(results).toEqual(['v1', 'v2', 'const-v1', 'fn-v2', 'v3', 1])
    })

    it('keeps loop labels attached to loops so continue label remains valid after var deduping', async () => {
        const [spec] = generateSpec([
            step({ n: 1, kind: 'exec', code: 'const a = 0' }),
            step({
                n: 2,
                kind: 'exec',
                code: 'outer: for (var { a, b } of [{ a: 1, b: 10 }, { a: 2, b: 20 }]) {\n    if (a === 1) continue outer\n    results.push(a, b)\n}'
            }),
            step({
                n: 3,
                kind: 'exec',
                code: 'if (true) l1: l2: for (var { a, c } of [{ a: 3, c: 30 }, { a: 4, c: 40 }]) {\n    if (a === 3) continue l1\n    results.push(a, c)\n}'
            }),
            step({
                n: 4,
                kind: 'exec',
                code: 'loop: for (var a = 0, d = 100; a < 2; a++) {\n    if (a === 0) continue loop\n    results.push(a, d)\n}'
            })
        ], { title: 'labeled-loops' })
        const results = await runSpec(spec.contents, { browser: {}, $: () => {}, expect: () => {} })
        expect(results).toEqual([2, 20, 4, 40, 1, 100])
    })

    it('keeps a semicolon when dropping an empty repeated var so following bracket/paren lines do not join', async () => {
        const [spec] = generateSpec([
            step({ n: 1, kind: 'exec', code: 'var a = 1\nvar a;\n[1, 2].forEach((n) => results.push(n))' }),
            step({ n: 2, kind: 'exec', code: 'var b = 3' }),
            step({ n: 3, kind: 'exec', code: 'var b;\n(results.push(b))' })
        ], { title: 'empty-var-asi' })
        const results = await runSpec(spec.contents, { browser: {}, $: () => {}, expect: () => {} })
        expect(results).toEqual([1, 2, 3])
    })

    it('preserves parentheses around sequence and parenthesized initializers when deduping declarations', async () => {
        const [spec] = generateSpec([
            step({ n: 1, kind: 'exec', code: 'var value = 0; var value = (1, 2); results.push(value)' }),
            step({ n: 2, kind: 'exec', code: 'const picked = 0' }),
            step({ n: 3, kind: 'exec', code: "const picked = (results.push('seq'), 42); results.push(picked)" }),
            step({ n: 4, kind: 'exec', code: "var [value, extra] = (results.push('arr'), [10, 20]); results.push(value, extra)" }),
            step({ n: 5, kind: 'exec', code: "var { value, objExtra } = (results.push('obj'), { value: 30, objExtra: 40 }); results.push(value, objExtra)" }),
            step({ n: 6, kind: 'exec', code: "for (var value = (results.push('for'), 1), limit = (0, 3); value < limit; value++) { results.push(value) }" }),
            step({ n: 7, kind: 'exec', code: "for (var { value } = (results.push('for-obj'), { value: 5 }); value < 6; value++) { results.push(value) }" }),
            step({ n: 8, kind: 'exec', code: "for (var value = ('k' in { k: 1 }); value; value = false) { results.push(value) }" })
        ], { title: 'parenthesized-init' })
        expect(spec.contents).toContain('value = (1, 2);')
        const results = await runSpec(spec.contents, { browser: {}, $: () => {}, expect: () => {} })
        expect(results).toEqual([2, 'seq', 42, 'arr', 10, 20, 'obj', 30, 40, 'for', 1, 2, 'for-obj', 5, true])
    })

    it('terminates rewritten declarations with a single semicolon so bare let does not join following calls or brackets', async () => {
        const [spec] = generateSpec([
            step({ n: 1, kind: 'exec', code: 'let value = 1' }),
            step({ n: 2, kind: 'exec', code: 'let value\n(results.push(value))' }),
            step({ n: 3, kind: 'exec', code: 'let value = 2;\n(results.push(value))' }),
            step({ n: 4, kind: 'exec', code: 'let value\n[10, 20].forEach((n) => results.push(value, n))' }),
            step({ n: 5, kind: 'exec', code: 'let value\n;results.push(value)' })
        ], { title: 'bare-let-asi' })
        expect(spec.contents).not.toContain(';;')
        const results = await runSpec(spec.contents, { browser: {}, $: () => {}, expect: () => {} })
        expect(results).toEqual([undefined, 2, undefined, 10, undefined, 20, undefined])
    })

    it('keeps var hoisting for top-level mixed var destructuring read before declaration', async () => {
        const [spec] = generateSpec([
            step({ n: 1, kind: 'exec', code: 'var a = 1' }),
            step({ n: 2, kind: 'exec', code: 'results.push(b)\nvar { a, b } = { a: 2, b: 3 }\nresults.push(a, b)' }),
            step({ n: 3, kind: 'exec', code: 'results.push(c)\nvar [a, c] = [4, 5]\nresults.push(a, c)' })
        ], { title: 'top-level-mixed-var' })
        expect(spec.contents).toContain('var b;')
        expect(spec.contents).toContain('var c;')
        const results = await runSpec(spec.contents, { browser: {}, $: () => {}, expect: () => {} })
        expect(results).toEqual([undefined, 2, 3, undefined, 4, 5])
    })

    it('keeps a writable local binding per repeated FunctionDeclaration for both self-reassignment and saved references', async () => {
        const [spec] = generateSpec([
            step({ n: 1, kind: 'exec', code: 'results.push(typeof helper)' }),
            step({ n: 2, kind: 'exec', code: 'function helper () { return helper }\nconst saved1 = helper' }),
            step({ n: 3, kind: 'exec', code: 'function helper () { return helper }\nconst saved2 = helper' }),
            step({ n: 4, kind: 'exec', code: 'function helper () { return "v3" }\nresults.push(saved1() === saved1, saved2() === saved2, helper(), helper.name)' }),
            step({ n: 5, kind: 'exec', code: 'function load () { return 1 }\nresults.push(load())' }),
            step({ n: 6, kind: 'exec', code: 'function load () { load = () => 42; return load() }\nresults.push(load(), load())' }),
            step({ n: 7, kind: 'exec', code: 'async function fetchVal () { return "v1" }\nresults.push(await fetchVal())' }),
            step({ n: 8, kind: 'exec', code: 'async function fetchVal () { fetchVal = async () => "v2"; return await fetchVal() }\nresults.push(await fetchVal())' }),
            step({ n: 9, kind: 'exec', code: 'function* seq () { yield 1 }\nresults.push([...seq()])' }),
            step({ n: 10, kind: 'exec', code: 'function* seq () { seq = function* () { yield 2; yield 3 }; yield* seq() }\nresults.push([...seq()])' }),
            step({ n: 11, kind: 'exec', code: 'async function* stream () { yield "a" }\nfor await (const item of stream()) { results.push(item) }' }),
            step({ n: 12, kind: 'exec', code: 'async function* stream () { stream = async function* () { yield "b" }; yield* stream() }\nfor await (const item of stream()) { results.push(item) }' })
        ], { title: 'local-fn-binding' })
        expect(spec.contents).toContain('var helper = (() => {')
        expect(spec.contents).not.toContain('load = function load')
        expect(spec.contents).not.toContain('fetchVal = async function fetchVal')
        expect(spec.contents).not.toContain('seq = function* seq')
        expect(spec.contents).not.toContain('stream = async function* stream')
        const results = await runSpec(spec.contents, { browser: {}, $: () => {}, expect: () => {} })
        expect(results).toEqual(['undefined', true, true, 'v3', 'helper', 1, 42, 42, 'v1', 'v2', [1], [2, 3], 'a', 'b'])
    })
})

describe('selector providers', () => {
    it('registers a loaded provider locator before the steps', () => {
        const [spec] = generateSpec([step({ code: "await browser.custom$('ui5', 'x').click()" })], { title: 't', selectorProviders: [{ name: 'ui5', locator: '() => null' }] })
        expect(spec.contents).toContain('browser.strategies.delete("ui5"); browser.addLocatorStrategy("ui5", function () { return (() => null).apply(this, arguments) });')
    })

    it('registers a provider locator again without throwing, and the latest spec\'s locator wins in a shared browser', () => {
        const registrationFor = (locator: string) => {
            const [spec] = generateSpec([step({ code: "await browser.custom$('ui5', 'x').click()" })], { title: 't', selectorProviders: [{ name: 'ui5', locator }] })
            return spec.contents.split('\n').find((line) => line.includes('addLocatorStrategy'))!
        }
        const strategies = new Map<string, () => unknown>()
        const browser = {
            strategies,
            addLocatorStrategy (name: string, fn: unknown) {
                if (strategies.has(name)) {
                    throw new Error(`Strategy ${name} already exists`)
                }
                strategies.set(name, fn as () => unknown)
            }
        }
        new Function('browser', registrationFor('() => "a"'))(browser)
        new Function('browser', registrationFor('() => "a"'))(browser)
        new Function('browser', registrationFor('() => "b"'))(browser)
        expect([...strategies.keys()]).toEqual(['ui5'])
        expect(strategies.get('ui5')!()).toBe('b')
    })
})
