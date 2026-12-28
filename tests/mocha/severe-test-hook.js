describe('severe error in a test hook', () => {
    it('is failed by the hook', () => {
        globalThis.WDIO_SEVERE_TEST_HOOK_BODY_RAN = true
    })

    it('is not affected', () => {
        // passes
    })
})
