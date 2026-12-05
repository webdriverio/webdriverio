const assert = require('node:assert')
const webdriverio = require('webdriverio')
const {
    remote, attach, multiRemote, Key, SevereServiceError, WDIO_KIND, WDIO_CHAINABLE,
    PARALLEL_CONTEXT_STORE_KEY, StrictSelectorError, getContextManager, deviceDescriptorsSource,
    MobileScrollDirection, KeyAction, PointerAction, WheelAction, buttonValue, toBidiActions,
    DEFAULT_DURATION_MOVES
} = webdriverio
const os = require('node:os')

const isLinux = os.platform() === 'linux'

;(async () => {
    assert.equal(typeof remote, 'function')
    assert.equal(typeof attach, 'function')
    assert.equal(typeof multiRemote, 'function')
    assert.equal(typeof Key, 'object')
    assert.equal(typeof SevereServiceError, 'function')
    assert.equal(WDIO_KIND, Symbol.for('wdio.kind'))
    assert.equal(WDIO_CHAINABLE, Symbol.for('wdio.chainable'))
    assert.equal(typeof PARALLEL_CONTEXT_STORE_KEY, 'string')
    assert.equal(typeof StrictSelectorError, 'function')
    assert.equal(typeof getContextManager, 'function')
    assert.equal(typeof deviceDescriptorsSource, 'object')
    assert.equal(MobileScrollDirection.Down, 'down')
    assert.equal(typeof KeyAction, 'function')
    assert.equal(typeof PointerAction, 'function')
    assert.equal(typeof WheelAction, 'function')
    assert.equal(typeof buttonValue, 'object')
    assert.equal(typeof toBidiActions, 'function')
    assert.equal(typeof DEFAULT_DURATION_MOVES, 'object')

    /**
     * the CommonJS entry exports the same values as the ESM entry, so errors
     * thrown by WebdriverIO match `instanceof` checks in CommonJS code
     */
    const esm = await import('webdriverio')
    for (const name of Object.keys(esm)) {
        assert.equal(webdriverio[name], esm[name], `${name} differs between require('webdriverio') and import('webdriverio')`)
    }
    assert.ok(new esm.StrictSelectorError('div', 2) instanceof StrictSelectorError)
    assert.ok(new esm.SevereServiceError() instanceof SevereServiceError)

    const client = await remote({
        logLevel: 'trace',
        capabilities: {
            browserName: 'chrome',
            browserVersion: 'stable',
            'goog:chromeOptions': {
                args: [
                    'headless', 'disable-gpu',
                    // Having `WebDriverError: session not created: Chrome instance exited` since ubuntu 22.04 to 24.04, since the below is no more wrapped by default.
                    // See https://github.com/webdriverio/webdriverio/issues/14168.
                    ...(isLinux ? ['no-sandbox'] : [])

                ]
            }
        },
    })

    assert.equal(client[WDIO_KIND], 'browser')

    await client.url('https://www.google.com/ncr')
    assert.equal(await client.getTitle(), 'Google')
    assert.equal(client.$('body')[WDIO_KIND], 'element')
    assert.equal(client.$('body')[WDIO_CHAINABLE], true)
    assert.equal((await client.$('body'))[WDIO_KIND], 'element')
    assert.equal((await client.$('body'))[WDIO_CHAINABLE], undefined)
    assert.equal(client.$$('body')[WDIO_KIND], 'element-array')
    await client.deleteSession()
})().then(
    () => {
        console.log('WebdriverIO CJS Test Passed!')
        process.exit(0)
    },
    (err) => {
        console.log('WebdriverIO CJS Test Failed!', err)
        process.exit(1)
    }
)
