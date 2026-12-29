const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms))

describe('global timeout', () => {
    it('waits on the browser when the globalTimeout elapses', async () => {
        const end = Date.now() + 20000
        while (Date.now() < end) {
            await browser.getTitle()
            await sleep(100)
        }
    })
})
