import { mkdtemp, rm, writeFile } from 'node:fs/promises'
import { promisify } from 'node:util'
import { expect, it } from 'vitest'
import WDIORepl from '../src/index.js'

it('loads and reloads a local page object from a paused session', async () => {
    const repl = new WDIORepl()
    const evaluate = promisify(repl.eval.bind(repl))
    const context = { browser: { title: 'Checkout' } }
    const dir = await mkdtemp('wdio-repl-')
    const page = `./${dir}/page.mjs`
    try {
        await writeFile(page, 'export const title = browser => browser.title')
        const readTitle = (path: string) => evaluate(`import('${path}').then(page => page.title(browser))`, context, undefined)
        await expect(readTitle(page)).resolves.toBe('Checkout')

        await writeFile(page, 'export const title = browser => browser.title.toUpperCase()')
        await expect(readTitle(`${page}?v=2`)).resolves.toBe('CHECKOUT')
    } finally {
        await rm(dir, { recursive: true, force: true })
    }
})

it('loads a local page object when the testrunner worker evaluates against global', async () => {
    const repl = new WDIORepl()
    const evaluate = promisify(repl.eval.bind(repl))
    const dir = await mkdtemp('wdio-repl-')
    try {
        await writeFile(`./${dir}/page.mjs`, 'export const title = () => typeof process.cwd')
        const cmd = `import('./${dir}/page.mjs').then(page => page.title())`
        await expect(evaluate(cmd, globalThis, undefined)).resolves.toBe('function')
    } finally {
        await rm(dir, { recursive: true, force: true })
    }
})
