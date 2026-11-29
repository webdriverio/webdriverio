import { describe, inject, test } from 'vitest'

describe.each([
    { term: 'milk', expected: 'Buy milk' },
    { term: 'tests', expected: 'Write tests' }
])('default item $term', ({ expected }) => {
    test('shows the item', async () => {
        await browser.url(inject('baseUrl'))
        await expect($('#todo-list')).toHaveText(expected, { containing: true })
    })
})

test.each([
    { term: 'milk', expected: 'Buy milk' },
    { term: 'tests', expected: 'Write tests' }
])('finds the $term item', async ({ expected }) => {
    await browser.url(inject('baseUrl'))
    await expect($('#todo-list')).toHaveText(expected, { containing: true })
})
