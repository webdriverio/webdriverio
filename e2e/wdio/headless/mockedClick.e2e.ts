import { createServer, type Server } from 'node:http'
import { once } from 'node:events'
import type { AddressInfo } from 'node:net'
import { browser, expect } from '@wdio/globals'

const SCRIPTS = 12

/**
 * ChromeDriver waits for the new document during a classic element click and
 * does not answer the BiDi commands that resume the intercepted requests of
 * that document, so the click of a link timed out while a mock was active.
 *
 * @see https://github.com/webdriverio/webdriverio/issues/13977
 */
describe('click that navigates while a network mock is active', () => {
    let server: Server
    let baseUrl: string
    let requests: { path: string, mocked: boolean }[]

    before(async function () {
        if (!browser.isBidi) {
            return this.skip()
        }
        server = createServer((request, response) => {
            const path = request.url || '/'
            requests.push({ path, mocked: request.headers['x-mocked'] === 'true' })
            if (path.endsWith('.js')) {
                response.setHeader('Content-Type', 'text/javascript')
                return response.end('window.loaded = (window.loaded || 0) + 1')
            }
            response.setHeader('Content-Type', 'text/html; charset=utf-8')
            if (path === '/next') {
                const scripts = Array.from({ length: SCRIPTS }, (_, i) => `<script src="/script${i}.js"></script>`).join('')
                return response.end(`<!doctype html><title>next</title>${scripts}`)
            }
            if (path === '/history') {
                return response.end('<!doctype html><title>history</title><button onclick="history.back()">back</button>')
            }
            if (path === '/frame') {
                return response.end('<!doctype html><a id="top" href="/next" target="_top">top</a>')
            }
            response.end(`<!doctype html><title>start</title>
                <a id="go" href="/next">go</a>
                <a id="history" href="/history">history</a>
                <button id="forward" onclick="history.forward()">forward</button>
                <a id="unreachable" href="http://127.0.0.1:1/">unreachable</a>
                <iframe src="/frame"></iframe>`)
        })
        server.listen(0, '127.0.0.1')
        await once(server, 'listening')
        baseUrl = `http://127.0.0.1:${(server.address() as AddressInfo).port}`
    })

    beforeEach(() => {
        requests = []
    })

    afterEach(async () => {
        await browser.mockRestoreAll()
    })

    after(async () => {
        if (!server) {
            return
        }
        const closed = new Promise<void>((resolve, reject) => server.close((error) => error ? reject(error) : resolve()))
        server.closeAllConnections()
        await closed
    })

    async function expectNextPage () {
        // a classic command right after the click
        await expect(browser).toHaveTitle('next', { wait: 0 })
        expect(await browser.execute(() => (window as unknown as { loaded: number }).loaded)).toBe(SCRIPTS)
        const afterClick = requests.filter(({ path }) => path === '/next' || path.endsWith('.js'))
        expect(afterClick).toHaveLength(SCRIPTS + 1)
        expect(afterClick.every(({ mocked }) => mocked)).toBe(true)
    }

    it('loads the page of a link with a session-wide mock', async () => {
        const mock = await browser.mock(`${baseUrl}/**`)
        mock.request({ headers: { 'x-mocked': 'true' } })
        const page = await browser.url(baseUrl)
        await page.$('#go').click()
        await expectNextPage()
    })

    it('loads the page of a link with a mock of the tab', async () => {
        const page = await browser.url(baseUrl)
        const mock = await page.mock(`${baseUrl}/**`)
        mock.request({ headers: { 'x-mocked': 'true' } })
        await browser.$('#go').click()
        await expectNextPage()
    })

    it('loads the page that a link in a frame opens in the tab', async () => {
        const mock = await browser.mock(`${baseUrl}/**`)
        mock.request({ headers: { 'x-mocked': 'true' } })
        const page = await browser.url(baseUrl)
        const frame = await page.frame(await page.$('iframe'))
        await frame.$('#top').click()
        await expectNextPage()
    })

    it('returns from a click that goes back or forward to a page of the back-forward cache', async () => {
        const mock = await browser.mock(`${baseUrl}/**`)
        mock.request({ headers: { 'x-mocked': 'true' } })
        await browser.url(baseUrl)
        await browser.$('#history').click()
        await expect(browser).toHaveTitle('history', { wait: 0 })
        // a restored page gets no `load` event: the click waited for the page load timeout
        await browser.setTimeout({ pageLoad: 5000 })
        await browser.$('button').click()
        await expect(browser).toHaveTitle('start', { wait: 0 })
        await browser.$('#forward').click()
        await expect(browser).toHaveTitle('history', { wait: 0 })
    })

    it('does not fail the click when the navigation fails', async () => {
        const mock = await browser.mock(`${baseUrl}/**`)
        mock.request({ headers: { 'x-mocked': 'true' } })
        await browser.url(baseUrl)
        await browser.$('#unreachable').click()
        await expect(browser).not.toHaveTitle('start')
    })
})
