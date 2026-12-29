import { appendFileSync } from 'node:fs'
import path from 'node:path'
import { inject } from 'vitest'

const record = (name) => appendFileSync(path.join(inject('wdioArgs').outputDir, 'pass.log'), `${name}\n`)

test('shows the mock page title', async () => {
    record('shows the mock page title')
    browser.cucumberScenario()
    await browser.url('https://mymockpage.com/')
    expect(await browser.getTitle()).toBe('Mock Page Title')
})

test('adds numbers', () => {
    record('adds numbers')
    expect(1 + 1).toBe(2)
})
