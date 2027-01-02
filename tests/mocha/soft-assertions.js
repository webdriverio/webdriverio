const failOnce = (isHard) => {
    let attempts = 0
    return async () => {
        if (++attempts === 1) {
            await expect.soft('foo').toBe('bar')
            if (isHard) {
                throw new Error('fails the first attempt')
            }
        }
    }
}

describe('soft assertions', () => {
    it('fails the test at its end', async () => {
        await expect.soft('foo').toBe('bar')
        await expect.soft(1).toBe(2)
    })

    it('does not fail the next test', () => {})

    it('drops the failures of a failed attempt (WebdriverIO retry)', failOnce(true), 1)

    it('retries a test that only failed softly (WebdriverIO retry)', failOnce(false), 1)

    const run = failOnce(true)
    it('drops the failures of a failed attempt (Mocha retry)', async function () {
        this.retries(1)
        await run()
    })

    const runSoft = failOnce(false)
    it('retries a test that only failed softly (Mocha retry)', async function () {
        this.retries(1)
        await runSoft()
    })
})
