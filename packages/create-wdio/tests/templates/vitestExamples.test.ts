import path from 'node:path'
import url from 'node:url'
import { describe, expect, it } from 'vitest'

import { renderFile } from '../../src/utils.js'
import { EjsHelpers } from '../../src/templates/EjsHelpers.js'

const TEMPLATES_DIR = path.resolve(path.dirname(url.fileURLToPath(import.meta.url)), '../../src/templates')
const EXAMPLES_DIR = path.join(TEMPLATES_DIR, 'exampleFiles/vitest')
const SNIPPET = path.join(TEMPLATES_DIR, 'snippets/vitest.ejs')

function renderExample (file: string, { isUsingTypeScript, usePageObjects }: { isUsingTypeScript: boolean, usePageObjects: boolean }) {
    return renderFile(path.join(EXAMPLES_DIR, file), {
        answers: { isUsingTypeScript, usePageObjects },
        _: new EjsHelpers({ useEsm: true, useTypeScript: isUsingTypeScript }),
        fixturesImport: '../fixtures',
        pageObjectsImport: './page-objects'
    })
}

describe('vitest snippet', () => {
    it('emits empty vitestOpts with a link to the Vitest docs', async () => {
        const snippet = await renderFile(SNIPPET, {})
        expect(snippet).toContain('vitestOpts: {},')
        expect(snippet).toContain('https://webdriver.io/docs/frameworks#using-vitest')
    })
})

describe('vitest examples', () => {
    describe('with page objects', () => {
        it('renders typed fixtures in TypeScript', async () => {
            const fixtures = await renderExample('fixtures.js.ejs', { isUsingTypeScript: true, usePageObjects: true })
            expect(fixtures).toContain("import { test as base } from 'vitest'")
            expect(fixtures).toContain('export const test = base.extend<PageFixtures>({')
            expect(fixtures).toContain('loginPage: typeof loginPage')
        })

        it('renders untyped fixtures in JavaScript', async () => {
            const fixtures = await renderExample('fixtures.js.ejs', { isUsingTypeScript: false, usePageObjects: true })
            expect(fixtures).toContain("import { test as base } from 'vitest'")
            expect(fixtures).toContain('export const test = base.extend({')
            expect(fixtures).not.toContain('PageFixtures')
        })

        it('renders the test with the fixture destructure in TypeScript', async () => {
            const spec = await renderExample('test.e2e.js.ejs', { isUsingTypeScript: true, usePageObjects: true })
            expect(spec).toContain("import { describe } from 'vitest'")
            expect(spec).toContain("import { test } from '../fixtures.js'")
            expect(spec).toContain('async ({ loginPage, securePage }) => {')
        })

        it('renders the test with the fixture destructure in JavaScript without type annotations', async () => {
            const spec = await renderExample('test.e2e.js.ejs', { isUsingTypeScript: false, usePageObjects: true })
            expect(spec).toContain("import { describe } from 'vitest'")
            expect(spec).toContain("import { test } from '../fixtures.js'")
            expect(spec).toContain('async ({ loginPage, securePage }) => {')
            expect(spec).not.toContain('PageFixtures')
            expect(spec).not.toMatch(/\(\w+: \w+\)/)
        })
    })

    describe('without page objects', () => {
        it('renders the test in TypeScript with vitest imports and no fixtures', async () => {
            const spec = await renderExample('test.e2e.js.ejs', { isUsingTypeScript: true, usePageObjects: false })
            expect(spec).toContain("import { describe, test } from 'vitest'")
            expect(spec).toContain('async () => {')
            expect(spec).not.toContain('../fixtures')
        })

        it('renders the test in JavaScript with vitest imports and no fixtures', async () => {
            const spec = await renderExample('test.e2e.js.ejs', { isUsingTypeScript: false, usePageObjects: false })
            expect(spec).toContain("import { describe, test } from 'vitest'")
            expect(spec).toContain('async () => {')
            expect(spec).not.toContain('../fixtures')
        })
    })
})
