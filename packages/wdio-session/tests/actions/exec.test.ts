import { describe, expect, it } from 'vitest'

import { rewriteRefs } from '../../src/actions/exec.js'
import type { Session } from '../../src/session.js'

const providers = [{ name: 'ui5', locator: '() => null' }]

function session (selector: string, held?: { contextId: string }) {
    const store = new Map<string, unknown>([
        ['activeContext', held],
        ['contextVars', { names: { 'frame-1': 'frame' } }]
    ])
    return {
        browser: {},
        plan: { selectorProviders: providers },
        refs: { stableSelector: async () => selector },
        get: (key: string) => store.get(key)
    } as unknown as Session
}

describe('rewriteRefs', () => {
    it('replays a provider selector on the top page when no frame is held', async () => {
        const out = await rewriteRefs(session('ui5:x'), "await ref('e1').click()", new Map([['e1', {} as WebdriverIO.Element]]))
        expect(out).toBe('await browser.custom$(\'ui5\', "x").click()')
    })

    it('replays a provider selector on the held frame that the step resolved it in', async () => {
        const out = await rewriteRefs(session('ui5:x', { contextId: 'frame-1' }), "await ref('e1').click()", new Map([['e1', {} as WebdriverIO.Element]]))
        expect(out).toBe('await frame.custom$(\'ui5\', "x").click()')
    })

    it('replays a plain selector on the held frame that the step resolved it in', async () => {
        const out = await rewriteRefs(session('#save', { contextId: 'frame-1' }), "await ref('e1').click()", new Map([['e1', {} as WebdriverIO.Element]]))
        expect(out).toBe("await frame.$('#save').click()")
    })
})
