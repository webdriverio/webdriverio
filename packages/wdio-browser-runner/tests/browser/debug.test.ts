// @vitest-environment jsdom

import { expect, it, vi } from 'vitest'
import debug from '../../src/browser/commands/debug.js'

it('waits for the console command and removes it before resuming', async () => {
    const resume = vi.fn()
    const paused = debug().then(resume)
    await Promise.resolve()
    expect(resume).not.toHaveBeenCalled()

    expect(window.wdioDebugContinue).toBeTypeOf('function')
    window.wdioDebugContinue!()
    await paused
    expect(resume).toHaveBeenCalledOnce()
    expect(window).not.toHaveProperty('wdioDebugContinue')
})
