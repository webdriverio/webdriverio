import { Given } from '@wdio/cucumber-framework'

let attempts = 0

Given('a soft assertion fails', async () => {
    await expect.soft('foo').toBe('bar')
})

Given('a soft assertion and the step fail once', { wrapperOptions: { retry: 1 } }, async () => {
    if (++attempts === 1) {
        await expect.soft('foo').toBe('bar')
        throw new Error('fails the first attempt')
    }
})

let softAttempts = 0

Given('only a soft assertion fails once', { wrapperOptions: { retry: 1 } }, async () => {
    if (++softAttempts === 1) {
        await expect.soft('foo').toBe('bar')
    }
})

let skippedAttempts = 0

Given('a soft assertion fails in a skipped step', { wrapperOptions: { retry: 1 } }, async () => {
    await expect.soft('foo').toBe('bar')
    return ++skippedAttempts === 1 ? 'skipped' : undefined
})
