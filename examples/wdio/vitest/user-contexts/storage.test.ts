import { describe, inject, test } from 'vitest'

async function storageKeysAfterWrite (name: string) {
    await browser.url(inject('baseUrl'))
    await browser.execute((key: string) => localStorage.setItem(key, key), name)
    return browser.execute(() => Object.keys(localStorage))
}

describe.concurrent('user contexts', () => {
    test('alpha sees only its own storage key', async ({ expect }) => {
        expect(await storageKeysAfterWrite('alpha')).toEqual(['alpha'])
    })

    test('beta sees only its own storage key', async ({ expect }) => {
        expect(await storageKeysAfterWrite('beta')).toEqual(['beta'])
    })
})
