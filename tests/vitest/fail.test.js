import { appendFileSync } from 'node:fs'
import path from 'node:path'
import { inject } from 'vitest'

const record = (name) => appendFileSync(path.join(inject('wdioArgs').outputDir, 'fail.log'), `${name}\n`)

test('fails an assertion', () => {
    record('fails an assertion')
    expect(1).toBe(2)
})

test('fails with an error', () => {
    record('fails with an error')
    throw new Error('deliberate failure')
})

test('fails on the browser title', async () => {
    record('fails on the browser title')
    expect(await browser.getTitle()).toBe('Not the mock title')
})
