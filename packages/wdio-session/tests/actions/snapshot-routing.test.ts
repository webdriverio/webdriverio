import { describe, expect, it, vi } from 'vitest'

import { takeSnapshot } from '../../src/actions/observe.js'
import { takeNativeSnapshot } from '../../src/snapshot/native.js'
import { RefRegistry } from '@wdio/snapshot'
import type { Session } from '../../src/session.js'

vi.mock('../../src/snapshot/native.js', () => ({
    takeNativeSnapshot: vi.fn(async () => ({ text: 'native', tree: { role: 'document', name: '', children: [] } }))
}))

const WEB_REFS = [{ id: 'e1', role: 'button', name: 'Add', candidates: [{ kind: 'testid', selector: '[data-testid="add"]' }] }]

function session (applies: string[], isMobile: boolean, isNativeContext: boolean) {
    const tree = { role: 'document', name: 'Shop', children: [{ role: 'button', name: 'Add', ref: 'e1', interactive: true, box: [0, 40, 50, 20] }] }
    return {
        isWeb: applies.includes('W'),
        applies,
        currentUrl: async () => 'https://shop.test/',
        refs: new RefRegistry(),
        get: () => undefined,
        timestamp: () => 't',
        browser: {
            isMobile,
            isNativeContext,
            execute: async () => ({ tree, refs: WEB_REFS, counter: 1 })
        }
    } as unknown as Session
}

describe('snapshot routing by the current Appium context', () => {
    it.each([
        { label: 'native app in a webview', applies: ['M'], isMobile: true, isNativeContext: false, path: 'web' },
        { label: 'native app in NATIVE_APP', applies: ['M'], isMobile: true, isNativeContext: true, path: 'native' },
        { label: 'mobile browser in NATIVE_APP', applies: ['W', 'M'], isMobile: true, isNativeContext: true, path: 'native' },
        { label: 'mobile browser in its browser context', applies: ['W', 'M'], isMobile: true, isNativeContext: false, path: 'web' },
        { label: 'mobile browser opened with --browser in NATIVE_APP', applies: ['W'], isMobile: true, isNativeContext: true, path: 'native' },
        { label: 'desktop web', applies: ['W'], isMobile: false, isNativeContext: false, path: 'web' }
    ])('$label takes the $path snapshot', async ({ applies, isMobile, isNativeContext, path }) => {
        vi.mocked(takeNativeSnapshot).mockClear()
        const s = session(applies, isMobile, isNativeContext)
        const result = await takeSnapshot(s)
        expect(takeNativeSnapshot).toHaveBeenCalledTimes(path === 'native' ? 1 : 0)
        if (path === 'web') {
            expect(result.text).toContain('Add')
            expect(s.refs.get('e1')?.kind).toBe('web')
        }
    })
})
