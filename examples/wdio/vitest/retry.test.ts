import { inject, test } from 'vitest'

let attempts = 0

test('passes on the retry', { retry: 2 }, async ({ expect }) => {
    attempts += 1
    await browser.url(inject('baseUrl'))
    expect(attempts).toBeGreaterThan(1)
})

test.fails('fails because the default list has items', async () => {
    await browser.url(inject('baseUrl'))
    await expect($$('#todo-list li')).toBeElementsArrayOfSize(0)
})
