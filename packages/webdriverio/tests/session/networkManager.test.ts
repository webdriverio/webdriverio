import { describe, it, expect, vi, beforeEach } from 'vitest'
import { NetworkManager } from '../../src/session/networkManager.js'

describe('NetworkManager', () => {
    let browser: any
    let manager: NetworkManager

    const navigate = (context: string, navigation: string) => browser.emit('browsingContext.navigationStarted', {
        context, navigation, url: `http://${navigation}.test/`, timestamp: 1
    })
    const subresource = (context: string, id: string) => ({
        context,
        navigation: null,
        timestamp: 2,
        request: { request: id, url: `http://sub.test/${id}`, headers: [], cookies: [] }
    })

    beforeEach(async () => {
        const { EventEmitter } = await import('node:events')
        browser = Object.assign(new EventEmitter(), {
            isBidi: true,
            sessionId: 'session-id',
            sessionSubscribe: vi.fn().mockResolvedValue({})
        })
        vi.spyOn(NetworkManager.prototype, 'isEnabled').mockReturnValue(true)
        manager = new NetworkManager(browser)
    })

    it('attributes subresources to the last navigation of their own context', () => {
        navigate('A', 'nav-A')
        navigate('B', 'nav-B')

        browser.emit('network.beforeRequestSent', subresource('A', 'sub-1'))

        expect(manager.getPendingRequests('nav-A').map((r) => r.id)).toEqual(['sub-1'])
        expect(manager.getPendingRequests('nav-B')).toEqual([])

        browser.emit('network.responseCompleted', {
            ...subresource('A', 'sub-1'),
            response: { url: 'http://sub.test/sub-1', fromCache: false, headers: [], mimeType: 'text/css', status: 200 }
        })
        expect(manager.getPendingRequests('nav-A')).toEqual([])
        expect(manager.getRequestResponseData('nav-A')?.children).toMatchObject([
            { id: 'sub-1', response: { status: 200 } }
        ])
        expect(manager.getRequestResponseData('nav-B')?.children).toEqual([])
    })

    it('drops superseded and closed navigations without changing returned requests', () => {
        navigate('A', 'first')
        const first = manager.getRequestResponseData('first')
        browser.emit('network.beforeRequestSent', subresource('A', 'image'))
        navigate('B', 'other')
        navigate('A', 'second')

        expect(manager.getRequestResponseData('first')).toBeUndefined()
        expect(first?.children?.map((r) => r.id)).toEqual(['image'])
        browser.emit('network.fetchError', { ...subresource('A', 'image'), errorText: 'stale' })
        expect(first?.children?.[0].error).toBeUndefined()
        browser.emit('browsingContext.contextDestroyed', { context: 'A' })
        expect(manager.getRequestResponseData('second')).toBeUndefined()
        expect(manager.getRequestResponseData('other')?.navigation).toBe('other')
    })

    it.each(['about:blank', 'blob:http://example.test/id'])('retires the previous page when navigating to %s', (url) => {
        navigate('A', 'first')
        const release = manager.retainNavigations('A')
        browser.emit('browsingContext.navigationStarted', { context: 'A', navigation: 'next', url, timestamp: 2 })

        expect(manager.getRequestResponseData('next')).toBeUndefined()
        expect(manager.getRequestResponseData('first')).toBeDefined()
        release()
        expect(manager.getRequestResponseData('first')).toBeUndefined()
    })

    it('keeps requests from a blob page out of other tabs', () => {
        navigate('A', 'first')
        navigate('B', 'other')
        browser.emit('browsingContext.navigationStarted', {
            context: 'A', navigation: 'blob', url: 'blob:http://example.test/id', timestamp: 2
        })
        browser.emit('network.beforeRequestSent', subresource('A', 'image'))

        expect(manager.getRequestResponseData('other')?.children).toEqual([])
        navigate('A', 'next')
        browser.emit('network.beforeRequestSent', subresource('A', 'script'))
        expect(manager.getPendingRequests('next').map((r) => r.id)).toEqual(['script'])
    })

    it('keeps a navigation readable until overlapping commands have finished', () => {
        const release = manager.retainNavigations('A')
        navigate('A', 'first')
        browser.emit('network.beforeRequestSent', subresource('A', 'image'))
        browser.emit('network.beforeRequestSent', subresource('A', 'script'))
        const finish = manager.retainNavigations('A')
        navigate('A', 'second')
        navigate('A', 'third')
        finish()

        browser.emit('network.responseCompleted', {
            ...subresource('A', 'image'),
            response: { status: 200, headers: [] }
        })
        browser.emit('network.fetchError', { ...subresource('A', 'script'), errorText: 'aborted' })
        expect(manager.getPendingRequests('first')).toEqual([])
        expect(manager.getRequestResponseData('first')?.children).toMatchObject([
            { id: 'image', response: { status: 200 } },
            { id: 'script', error: 'aborted' }
        ])
        expect(manager.getRequestResponseData('third')?.children).toEqual([])
        release()
        expect(manager.getRequestResponseData('first')).toBeUndefined()
        expect(manager.getRequestResponseData('second')).toBeUndefined()
        expect(manager.getRequestResponseData('third')?.navigation).toBe('third')
    })

    it('unregisters lifecycle events and drops request data on teardown', () => {
        navigate('A', 'first')
        manager.removeListeners()
        expect(browser.listenerCount('browsingContext.contextDestroyed')).toBe(0)
        expect(manager.getRequestResponseData('first')).toBeUndefined()
    })

    it('accepts a navigation id first reported with the response on older Chrome', () => {
        browser.emit('browsingContext.navigationStarted', { context: 'A', navigation: null, url: '', timestamp: 1 })
        const request = subresource('A', 'document')
        browser.emit('network.responseCompleted', {
            ...request, navigation: 'first',
            response: { url: request.request.url, status: 200, headers: [] }
        })
        expect(manager.getRequestResponseData('UNKNOWN_NAVIGATION_ID')).toMatchObject({
            navigation: 'first', response: { status: 200 }
        })
    })

    it('falls back to the last navigation overall for unknown contexts', () => {
        navigate('A', 'nav-A')
        navigate('B', 'nav-B')

        browser.emit('network.beforeRequestSent', subresource('iframe', 'sub-1'))

        expect(manager.getPendingRequests('nav-B').map((r) => r.id)).toEqual(['sub-1'])
    })
})
