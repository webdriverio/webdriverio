const failOnce = () => {
    let attempts = 0
    return async () => {
        if (++attempts === 1) {
            await expect.soft('foo').toBe('bar')
            throw new Error('fails the first attempt')
        }
    }
}

describe('soft assertions', () => {
    it('fails the test at its end', async () => {
        await expect.soft('foo').toBe('bar')
        await expect.soft(1).toBe(2)
    })

    it('does not fail the next test', () => {})

    it('drops the failures of a failed attempt (WebdriverIO retry)', failOnce(), 1)

    const run = failOnce()
    it('drops the failures of a failed attempt (Mocha retry)', async function () {
        this.retries(1)
        await run()
    })
})
