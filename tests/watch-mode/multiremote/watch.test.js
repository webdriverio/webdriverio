import assert from 'node:assert/strict'

const step = 'first'

describe('multi-remote watch mode', () => {
    it(`runs the ${step} spec in both browsers`, async () => {
        for (const name of browser.instances) {
            await browser.getInstance(name).url(`http://watch-mode.test/${name}/${step}`)
        }
        assert.deepEqual(await browser.getTitle(), ['Watch mode', 'Watch mode'])
    })
})
