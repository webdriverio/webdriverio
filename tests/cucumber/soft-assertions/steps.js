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
