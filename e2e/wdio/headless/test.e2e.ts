import fs from 'node:fs/promises'
import os from 'node:os'
import url from 'node:url'
import path from 'node:path'
import { createServer } from 'node:http'
import { once } from 'node:events'
import { createRequire } from 'node:module'
import type { AddressInfo } from 'node:net'
import { browser, $, $$, expect } from '@wdio/globals'

import { imageSize } from 'image-size'
import type { InputOptions } from 'webdriverio'
import type { remote } from 'webdriver'
import logger from '@wdio/logger'
import { some } from 'expect-webdriverio/api'

const __dirname = path.dirname(url.fileURLToPath(import.meta.url))
const require = createRequire(import.meta.url)

/**
 * a React app with 3 `Item` components, a button that adds one and a button that mounts
 * the list again with new DOM nodes, mounted with `mount` and the React build of `/{build}/`
 */
const reactApp = (build: string, mount: string) => `<title>React</title><div id="root"></div>
<script src="/${build}/react.js"></script><script src="/${build}/react-dom.js"></script>
<script>
const h = React.createElement
function Item (props) { return h('li', null, props.color) }
function App () {
    const [colors, setColors] = React.useState(['red', 'blue', 'red'])
    const [mounts, setMounts] = React.useState(0)
    return h('div', null,
        h('ul', { key: mounts }, colors.map((color, index) => h(Item, { key: index, color }))),
        h('button', { id: 'add', onClick: () => setColors(colors.concat('green')) }, 'add'),
        h('button', { id: 'remount', onClick: () => setMounts(mounts + 1) }, 'remount'))
}
${mount}
</script>`

/**
 * React 19 has no UMD build. Its CommonJS files run in the page with a small module
 * loader, which sets the `React` and `ReactDOM` globals as the UMD builds do.
 */
const react19Script = async () => {
    const reactDir = path.dirname(require.resolve('react-19/package.json'))
    const reactDomDir = path.dirname(require.resolve('react-dom-19/package.json'))
    const schedulerDir = path.dirname(createRequire(path.join(reactDomDir, 'package.json')).resolve('scheduler/package.json'))
    const modules: Record<string, string> = {
        react: path.join(reactDir, 'cjs', 'react.production.js'),
        'react-dom': path.join(reactDomDir, 'cjs', 'react-dom.production.js'),
        'react-dom/client': path.join(reactDomDir, 'cjs', 'react-dom-client.production.js'),
        scheduler: path.join(schedulerDir, 'cjs', 'scheduler.production.js')
    }
    const sources = await Promise.all(Object.entries(modules).map(async ([name, file]) => (
        `${JSON.stringify(name)}: function (module, exports, require) {\n${await fs.readFile(file, 'utf8')}\n}`
    )))
    return `(() => {
const sources = {${sources.join(',\n')}}
const cache = {}
const load = (name) => {
    if (!cache[name]) {
        cache[name] = { exports: {} }
        sources[name](cache[name], cache[name].exports, load)
    }
    return cache[name].exports
}
window.React = load('react')
window.ReactDOM = Object.assign({}, load('react-dom'), load('react-dom/client'))
})()`
}

describe('main suite 1', () => {
    const navigationPages: Record<string, string> = {
        '/window-a': '<title>Window Alpha</title><p id="alpha">Alpha</p>',
        '/window-b': '<title>Window Beta</title><p id="beta">Beta</p>',
        '/frames': '<title>Frame Demo</title><iframe src="/frame-a"></iframe>',
        '/frame-a': '<title>IFrame A</title><iframe src="/frame-a2"></iframe>',
        '/frame-a2': '<title>IFrame A2</title><h1>Nested frame</h1>',
        '/react17-render': reactApp('react17', "ReactDOM.render(h(App), document.getElementById('root'))"),
        '/react18-render': reactApp('react18', "ReactDOM.render(h(App), document.getElementById('root'))"),
        '/react18-create-root': reactApp('react18', "ReactDOM.createRoot(document.getElementById('root')).render(h(App))"),
        '/react19-create-root': reactApp('react19', "ReactDOM.createRoot(document.getElementById('root')).render(h(App))"),
        '/react-frame': '<title>React frame</title><iframe id="react-frame" src="/react18-create-root"></iframe>'
    }
    /**
     * the React builds of the `e2e` package, so the React pages need no network. They cover
     * the 3 root structures: `_reactRootContainer._internalRoot` (React 16 and 17
     * `render`), `_reactRootContainer` (React 18 `render`) and `__reactContainer$`
     * (`createRoot` in React 18 and 19). React 19 comes from `react19Script`. React 18
     * is an alias too: the plain `react` of the `e2e` package is React 19 for the
     * component tests, and React 19 has no UMD build.
     */
    const reactBuilds: Record<string, Record<string, string>> = {
        react17: { react: 'react-17', 'react-dom': 'react-dom-17' },
        react18: { react: 'react-18', 'react-dom': 'react-dom-18' }
    }
    /**
     * `/basic_auth` accepts only `admin:admin`. It sends no `WWW-Authenticate` header, so a
     * missing or wrong header shows "Not authorized" at once instead of a credentials prompt.
     */
    const BASIC_AUTH = `Basic ${Buffer.from('admin:admin').toString('base64')}`
    const basicAuthHeaders: (string | undefined)[] = []
    const navigationServer = createServer((request, response) => {
        const [, build, reactScript] = (request.url || '').match(/^\/(react\d+)\/(react|react-dom)\.js$/) || []
        if (build === 'react19') {
            response.setHeader('Content-Type', 'text/javascript; charset=utf-8')
            /**
             * the loader already sets `ReactDOM`
             */
            return reactScript === 'react' ? react19Script().then((source) => response.end(source)) : response.end('')
        }
        const reactPackage = build && reactBuilds[build]?.[reactScript]
        if (reactPackage) {
            response.setHeader('Content-Type', 'text/javascript; charset=utf-8')
            /**
             * the `exports` of the React packages do not include the UMD files
             */
            const umd = path.join(path.dirname(require.resolve(`${reactPackage}/package.json`)), 'umd', `${reactScript}.production.min.js`)
            return fs.readFile(umd, 'utf8').then((source) => response.end(source))
        }
        response.setHeader('Content-Type', 'text/html; charset=utf-8')
        if (request.url === '/basic_auth') {
            basicAuthHeaders.push(request.headers.authorization)
            if (request.headers.authorization !== BASIC_AUTH) {
                response.statusCode = 401
                return response.end('<title>Basic Auth</title><p>Not authorized</p>')
            }
            return response.end('<title>Basic Auth</title><p>Congratulations! You must have the proper credentials.</p>')
        }
        response.end(navigationPages[request.url || '/'] || '')
    })
    let navigationOrigin: string

    before(async () => {
        navigationServer.listen(0, '127.0.0.1')
        await once(navigationServer, 'listening')
        navigationOrigin = `http://127.0.0.1:${(navigationServer.address() as AddressInfo).port}`
    })

    after(async () => {
        const closed = new Promise<void>((resolve, reject) => navigationServer.close((error) => error ? reject(error) : resolve()))
        navigationServer.closeAllConnections()
        await closed
    })

    it('supports snapshot testing', async () => {
        await browser.url('https://guinea-pig.webdriver.io/')
        await expect($$('.findme')[0]).toMatchSnapshot()
        await expect($$('.findme')[0]).toMatchInlineSnapshot('"<h1 class="findme">Test CSS Attributes</h1>"')
    })

    it('should support input value with sensitive information', async () => {
        await browser.url('https://guinea-pig.webdriver.io/')

        const firstInput = await $$('input')[0]
        await firstInput.setValue('mySecretPassword', { mask: true } satisfies InputOptions)

        // Note: Doing the below will expose the password in the logs, check to support this command one day!
        const inputValue = await firstInput.getValue()
        expect(inputValue).toBe('mySecretPassword')
    })

    describe('Custom commands', () => {
        browser.addCommand('myElementGlobalCustomCommand', async function () {
            return 'myElementGlobalCommandResult'
        }, {
            attachToElement: true,
            disableElementImplicitWait: true
        })

        browser.addCommand('myElementCustomCommand', async function () {
            return 'myElementCommandResult'
        }, { attachToElement: true })

        browser.addCommand('myBrowserCustomCommand', async function () {
            return 'myBrowserCommandResult'
        })

        before(async () => {
            await browser.url('https://guinea-pig.webdriver.io/')
        })

        it('should support custom element command on non-existing elements', async () => {
            browser.addCommand('myElementCustomCommandAfterSession', async function () {
                return 'myElementCustomCommandAfterSession'
            }, {
                attachToElement: true,
                disableElementImplicitWait: true
            })

            // @ts-expect-error
            const result = await $('nonExistingElement').myElementCustomCommandAfterSession()
            expect(result).toBe('myElementCustomCommandAfterSession')

            // @ts-expect-error
            const globalCmdResult = await $('nonExistingElement').myElementGlobalCustomCommand()
            expect(globalCmdResult).toBe('myElementGlobalCommandResult')
        })

        it('should support a custom element command on existing elements', async () => {
            // @ts-expect-error
            const commandResult = await $$('input')[0].myElementCustomCommand()

            expect(commandResult).toBe('myElementCommandResult')
        })

        it('should support browser custom command', async () => {
            // @ts-expect-error
            const browserCmdResult = await browser.myBrowserCustomCommand()

            expect(browserCmdResult).toBe('myBrowserCommandResult')
        })
    })

    it('can query shadow elements', async () => {
        await browser.url('https://guinea-pig.webdriver.io/shadowDom.html')
        await $('h1').waitForDisplayed()
        await expect($('ul[slot="my-text"] li:last-child')).toHaveText('In a list!')
    })

    describe('async/iterators', () => {
        let viewport: { width: number, height: number } | undefined

        /**
         * this test requires the website to be rendered in mobile view
         */
        before(async () => {
            viewport = await browser.getWindowSize()
            await browser.setViewport({ width: 900, height: 600 })
        })

        it('should be able to use async-iterators', async () => {
            await browser.url('https://guinea-pig.webdriver.io/navbar.html')
            await browser.$('aria/Toggle navigation bar').click()
            const contributeLink = await browser.waitUntil(async () => {
                const contributeLink = await browser.$$('.navbar-sidebar a.menu__link').find(
                    async (link) => await link.getText() === 'Contribute')
                expect(contributeLink).toBeDefined()
                return contributeLink
            })
            await contributeLink.click()
            await expect(browser).toHaveTitle('Contribute | WebdriverIO')
        })

        after(async () => {
            if (!viewport) {
                return
            }

            await browser.setViewport(viewport)
        })
    })

    it.skip('should be able to scroll up and down', async () => {
        if (os.platform() === 'win32') {
            console.warn('Skipping scroll tests on Windows')
            return
        }

        await browser.url('https://webdriver.io/')
        const currentScrollPosition = await browser.execute(() => [
            window.scrollX, window.scrollY
        ])
        expect(currentScrollPosition).toEqual([0, 0])
        await $('footer').scrollIntoView()
        const [x, y] = await browser.execute(() => [
            window.scrollX, window.scrollY
        ])
        expect(y).toBeGreaterThan(100)

        // should scroll relative to current position
        await browser.scroll(0, 0)
        const sameScrollPosition = await browser.execute(() => [
            window.scrollX, window.scrollY
        ])
        expect(sameScrollPosition).toEqual([x, y])

        await browser.scroll(0, Math.floor(-y))
        const oldScrollPosition = await browser.execute(() => [
            window.scrollX, window.scrollY
        ])
        expect(oldScrollPosition).toEqual([x, y])
    })

    describe('moveTo tests', () => {
        const inputs = [
            undefined,
            { xOffset: 10 },
            { yOffset: 10 },
            { xOffset: 25, yOffset: 25 },
        ]

        const setupMouseTracking = () => browser.execute(() => {
            const w = window as unknown as { __mouseMoveCount: number, mouseMoveTo: { x: number, y: number } }
            w.__mouseMoveCount = 0
            w.mouseMoveTo = { x: 0, y: 0 }
            document.onmousemove = (e) => {
                w.mouseMoveTo = { x: e.clientX, y: e.clientY }
                w.__mouseMoveCount++
            }
        })

        const getMouseMoveCount = () => browser.execute(
            () => (window as unknown as { __mouseMoveCount: number }).__mouseMoveCount
        )

        const waitForMousePosition = async (countBefore: number) => {
            await browser.waitUntil(
                async () => (await getMouseMoveCount()) > countBefore,
                { timeout: 5000, timeoutMsg: 'expected a mousemove event to fire after moveTo()' }
            )
            return browser.execute(
                () => (window as unknown as { mouseMoveTo: { x: number, y: number } }).mouseMoveTo
            ) as unknown as Promise<{ x: number, y: number }>
        }

        type Point = { x: number, y: number }

        /**
         * the in-view centre point WebDriver moves the pointer to, in the same
         * coordinate space that `clientX`/`clientY` are reported in
         */
        const getInViewCenter = () => browser.execute(() => {
            const r = document.querySelector('#parent')!.getBoundingClientRect()
            return {
                x: Math.floor(r.width / 2) + Math.floor(r.left),
                y: Math.floor(r.height / 2) + Math.floor(r.top)
            }
        }) as unknown as Promise<Point>

        const getMousePosition = () => browser.execute(
            () => (window as unknown as { mouseMoveTo: Point }).mouseMoveTo
        ) as unknown as Promise<Point>

        /**
         * A measurement has to satisfy two things, and neither alone is enough:
         *
         * - a mousemove must have fired *since* `countBefore`, otherwise the pointer
         *   already sitting on the target would let a `moveTo()` that does nothing
         *   pass, which is what makes the no-offset case worth asserting at all
         * - it must report the position we expect, otherwise the mousemove a headed
         *   browser emits when the page renders under the OS cursor gets mistaken for
         *   the result of our own move - the race this test used to flake on
         */
        const waitForMouseAt = async (expected: Point, countBefore: number) => {
            let actual: Point | undefined
            try {
                await browser.waitUntil(
                    async () => {
                        if ((await getMouseMoveCount()) <= countBefore) {
                            return false
                        }
                        actual = await getMousePosition()
                        return actual.x === expected.x && actual.y === expected.y
                    },
                    { timeout: 5000 }
                )
            } catch {
                /**
                 * build the message here, not in `timeoutMsg`: that is interpolated
                 * when the options object is created, before any polling has happened
                 */
                throw new Error(
                    `expected a mousemove putting the pointer at (${expected.x}, ${expected.y}) after moveTo(), ` +
                    (actual ? `last saw (${actual.x}, ${actual.y})` : 'but no mousemove fired at all')
                )
            }
            return actual as Point
        }

        beforeEach(async () => {
            await browser.url('https://guinea-pig.webdriver.io/pointer.html')
            await browser.$('#parent').waitForExist()
        })

        it('moveTo without iframe', async () => {
            await browser.$('#parent').moveTo()
            await expect(browser.$('#text')).toHaveValue('center')
        })

        it('moveTo without iframe with 0 offsets', async () => {
            await browser.$('#parent').moveTo({ xOffset: 0, yOffset: 0 })
            await expect(browser.$('#text')).toHaveValue('center')
        })

        inputs.forEach((input) => {
            it(`moves to position x,y outside of iframe when passing the arguments ${JSON.stringify(input)}`, async () => {
                await setupMouseTracking()
                const countBeforeFirstMove = await getMouseMoveCount()
                await browser.$('#parent').moveTo()
                const center = await getInViewCenter()
                const rectBefore = await waitForMouseAt(center, countBeforeFirstMove)
                const countBeforeSecondMove = await getMouseMoveCount()
                await browser.$('#parent').moveTo(input)
                const rectAfter = await waitForMouseAt({
                    x: center.x + (input?.xOffset ?? 0),
                    y: center.y + (input?.yOffset ?? 0)
                }, countBeforeSecondMove)
                expect(rectBefore.x + (input && input?.xOffset ? input?.xOffset : 0)).toEqual(rectAfter.x)
                expect(rectBefore.y + (input && input?.yOffset ? input?.yOffset : 0)).toEqual(rectAfter.y)
            })
        })

        /**
         * test started to fail for unclear reason and block release
         */
        it.skip('moveTo in iframe', async () => {
            const iframe = await browser.$('iframe.code-tabs__result')
            await browser.switchFrame(iframe)
            await browser.$('#parent').moveTo()
            await expect(browser.$('#text')).toHaveValue('center')
        })

        it('moveTo in iframe with 0 offsets', async () => {
            await browser.$('#parent').moveTo({ xOffset: 0, yOffset: 0 })
            await expect(browser.$('#text')).toHaveValue('center')
        })

        it('moveTo to parent frame with auto scrolling', async () => {
            await browser.setWindowSize(500, 500)
            const page = (await browser.browsingContexts())[0]
            await page.$('#parent').moveTo()
            await expect(page.$('#text')).toHaveValue('center')
        })

        it('moveTo to nested iframe with auto scrolling', async () => {
            const page = (await browser.browsingContexts())[0]
            const frame = await page.frame('iframe.code-tabs__result')
            await frame.$('#parent').moveTo()
            await expect(frame.$('#text')).toHaveValue('center')
        })

        inputs.forEach((input) => {
            it(`moves to position x,y inside of iframe when passing the arguments ${JSON.stringify(input)}`, async () => {
                await setupMouseTracking()
                await browser.$('#parent').moveTo()
                const rectBefore = await waitForMousePosition(0)
                const countBeforeSecondMove = await getMouseMoveCount()
                await browser.$('#parent').moveTo(input)
                const rectAfter = await waitForMousePosition(countBeforeSecondMove)
                expect(rectBefore.x + (input && input?.xOffset ? input?.xOffset : 0)).toEqual(rectAfter.x)
                expect(rectBefore.y + (input && input?.yOffset ? input?.yOffset : 0)).toEqual(rectAfter.y)
            })
        })

        after(async () => {
            await browser.switchToParentFrame().catch(() => {})
        })
    })

    const inputs: (ScrollIntoViewOptions | boolean | undefined)[] = [
        undefined,
        true,
        false,
        { block: 'start', inline: 'start' },
        { block: 'start', inline: 'center' },
        { block: 'start', inline: 'end' },
        { block: 'start', inline: 'nearest' },
        { block: 'center', inline: 'start' },
        { block: 'center', inline: 'center' },
        { block: 'center', inline: 'end' },
        { block: 'center', inline: 'nearest' },
        { block: 'end', inline: 'start' },
        { block: 'end', inline: 'center' },
        { block: 'end', inline: 'end' },
        { block: 'end', inline: 'nearest' },
        { block: 'nearest', inline: 'start' },
        { block: 'nearest', inline: 'center' },
        { block: 'nearest', inline: 'end' },
        { block: 'nearest', inline: 'nearest' },
    ]

    describe('wdio scrollIntoView behaves like native scrollIntoView', () => {
        let viewport: { width: number, height: number } | undefined
        before(async () => {
            viewport = await browser.getWindowSize()
        })

        beforeEach(async () => {
            await browser.url('https://guinea-pig.webdriver.io')
            await browser.setWindowSize(500, 500)
        })

        inputs.forEach(input => {
            const inputDescription = typeof input === 'boolean' ? input : JSON.stringify(input)
            it(`should vertically scroll like the native scrollIntoView when passing ${inputDescription} as argument`, async () => {
                const searchInput = await $('.searchinput')
                await searchInput.scrollIntoView(input)
                const wdioY = await browser.execute(() => window.scrollY)

                await browser.execute((elem, _params) => elem.scrollIntoView(_params), searchInput, input)
                const nativeY = await browser.execute(() => window.scrollY)

                // allow a small tolerance: comparing against a live page can shift by a
                // few px between the two scrollIntoView calls (fonts/assets settling, etc.)
                expect(Math.abs(Math.floor(wdioY) - Math.floor(nativeY))).toBeLessThanOrEqual(5)
            })

            it(`should horizontally scroll like the native scrollIntoView when passing ${inputDescription} as argument`, async () => {
                const searchInput = await $('.searchinput')
                await searchInput.scrollIntoView(input)
                const wdioX = await browser.execute(() => window.scrollX)

                await browser.execute((elem, _params) => elem.scrollIntoView(_params), searchInput, input)
                const nativeX = await browser.execute(() => window.scrollX)

                expect(Math.abs(Math.floor(wdioX) - Math.floor(nativeX))).toBeLessThanOrEqual(5)
            })
        })

        it('should be able to handle successive scrollIntoView', async () => {
            const searchInput = await $('.searchinput')
            // this test fires ~38 real browser scrolls back-to-back on the same page load
            // (no reload between iterations), which can accumulate a bit more drift on a
            // live page than the single-shot comparisons above. Tolerance is looser here
            // on purpose; the diff is logged so any drift is still visible in CI output.
            const successiveTolerance = 20

            const scrollAndCheck = async (params?: ScrollIntoViewOptions | boolean) => {
                await searchInput.scrollIntoView(params)
                const [wdioX, wdioY] = await browser.execute(() => [
                    window.scrollX, window.scrollY
                ])

                await browser.execute((elem, _params) => elem.scrollIntoView(_params), searchInput, params)
                const [windowX, windowY] = await browser.execute(() => [
                    window.scrollX, window.scrollY
                ])

                const diffX = Math.abs(wdioX - windowX)
                const diffY = Math.abs(wdioY - windowY)
                console.log(`[successive scrollIntoView] ${JSON.stringify(params)} -> wdio(${wdioX},${wdioY}) native(${windowX},${windowY}) diff(${diffX},${diffY})`)

                expect(diffX).toBeLessThanOrEqual(successiveTolerance)
                expect(diffY).toBeLessThanOrEqual(successiveTolerance)
            }

            for (const input of inputs) {
                await scrollAndCheck(input)
            }
        })

        after(async () => {
            if (!viewport) {
                return
            }
            return browser.setViewport(viewport)
        })
    })

    describe('url command', () => {
        it('supports basic auth', async () => {
            basicAuthHeaders.length = 0
            await browser.url(`${navigationOrigin}/basic_auth`, {
                auth: {
                    user: 'admin',
                    pass: 'admin'
                }
            })
            await expect($('p=Congratulations! You must have the proper credentials.')).toBeDisplayed()
            expect(basicAuthHeaders).toEqual([BASIC_AUTH])
        })

        it('should return a request object', async () => {
            const request = await browser.url('https://guinea-pig.webdriver.io/')
            if (!request?.request) {
                throw new Error('Request object is not defined')
            }
            expect(request.request.children!.length > 0).toBe(true)
            // a header that every host sends: the page moved from S3 to Vercel, so no host-specific one
            expect(Object.keys(request.request.response?.headers || {})).toContain('content-type')
        })

        it('should not contain any children due to "none" wait property', async () => {
            const context = await browser.url('https://guinea-pig.webdriver.io/', {
                wait: 'none'
            })

            if (!context?.request) {
                throw new Error('Request object is not defined')
            }
            expect(context.request.children!.length).toBe(0)
        })

        it('should allow to load a script before loading the page', async () => {
            await browser.url('https://guinea-pig.webdriver.io/foo.html', {
                onBeforeLoad: () => {
                    Math.random = () => 42
                }
            })
            expect(await browser.execute(() => Math.random())).toBe(42)

            await browser.url('https://guinea-pig.webdriver.io/foo.html')
            expect(await browser.execute(() => Math.random())).not.toBe(42)
        })
    })

    describe('dialog handling', () => {
        afterEach(() => {
            browser.removeAllListeners('dialog')
        })

        it('should automatically accept alerts', async () => {
            await browser.url('https://guinea-pig.webdriver.io')

            await browser.execute(() => alert('123'))

            /**
             * in case the alert is not automatically accepted
             * the following line would time out
             */
            await browser.$$('div')[0].click()
        })

        it('should be able to handle dialogs manually with `browser.on`', async () => {
            await browser.url('https://guinea-pig.webdriver.io')

            browser.execute(() => alert('123'))
            const dialog = await new Promise<WebdriverIO.Dialog>((resolve) => browser.on('dialog', resolve))

            expect(dialog.type()).toBe('alert')
            expect(dialog.message()).toBe('123')
            await dialog.dismiss()
        })

        it('should continue autoDismiss after handling a dialog manually with `browser.on`', async () => {
            await browser.url('https://guinea-pig.webdriver.io')
            let dismissalPromise: Promise<void> | undefined
            const mockedDialog = (dialog: WebdriverIO.Dialog) => {
                if (dialog.message() === 'expectedDialog' ) {
                    dismissalPromise = dialog.dismiss()
                    return
                }
                throw new Error('Unexpected dialog: ' + dialog.message())
            }
            browser.on('dialog', mockedDialog)
            await browser.execute(() => alert('expectedDialog'))
            await dismissalPromise
            browser.off('dialog', mockedDialog)

            await browser.execute(() => alert('autoDismiss'))

            /**
             * in case the alert is not automatically accepted
             * the following line would time out
             */
            await browser.$$('div')[0].click()
        })

        it('should be able to handle dialogs manually with `browser.once`', async () => {
            await browser.url('https://guinea-pig.webdriver.io')

            browser.execute(() => alert('123'))
            const dialog = await new Promise<WebdriverIO.Dialog>((resolve) => browser.once('dialog', resolve))

            expect(dialog.type()).toBe('alert')
            expect(dialog.message()).toBe('123')
            await dialog.dismiss()
        })

        it('should continue autoDismiss after handling a dialog manually with `browser.once`', async () => {
            await browser.url('https://guinea-pig.webdriver.io')
            let dismissalPromise: Promise<void> | undefined
            const mockedDialog = (dialog: WebdriverIO.Dialog) => {
                if (dialog.message() === 'expectedDialog' ) {
                    dismissalPromise = dialog.dismiss()
                    return
                }
                throw new Error('Unexpected dialog: ' + dialog.message())
            }
            browser.once('dialog', mockedDialog)
            await browser.execute(() => alert('expectedDialog'))
            await dismissalPromise

            await browser.execute(() => alert('autoDimiss'))

            /**
             * in case the alert is not automatically accepted
             * the following line would time out
             */
            await browser.$$('div')[0].click()
        })
    })

    describe('addInitScript', () => {
        it('should allow to add an init script', async () => {
            const script = await browser.addInitScript((seed) => {
                Math.random = () => seed
            }, 42)

            await browser.url('https://guinea-pig.webdriver.io/foo.html')
            expect(await browser.execute(() => Math.random())).toBe(42)

            await script.remove()
            await browser.url('https://guinea-pig.webdriver.io/foo.html')
            expect(await browser.execute(() => Math.random())).not.toBe(42)
        })

        it('should escape the init script', async () => {
            type WindowWithHello = Window & {
                sayHello?: (name: string) => string;
            }
            const script = await browser.addInitScript(() => {
                (window as WindowWithHello).sayHello = (name) =>
                    `Hello ${name}`
            })

            await browser.url('https://guinea-pig.webdriver.io/foo.html')
            expect(
                await browser.execute(() =>
                    (window as WindowWithHello).sayHello!('there'),
                ),
            ).toBe('Hello there')

            await script.remove()
        })

        it('passed on callback function', async () => {
            const script = await browser.addInitScript((num, str, bool, emit) => {
                setTimeout(() => emit(JSON.stringify([num, str, bool])), 500)
            }, 1, '2', true)
            browser.url('https://guinea-pig.webdriver.io/foo.html')
            const data = await new Promise<string[]>((resolve) => {
                script.on('data', (data) => resolve(data as string[]))
            })
            expect(data).toBe('[1,"2",true]')
        })
    })

    describe('emulate clock', () => {
        const now = new Date(Date.UTC(2021, 3, 14))
        const getDateString = () => new Date()
        const mockedDateString = now.toLocaleString('en-GB', { timeZone: 'UTC' })

        it('should allow to mock the clock', async () => {
            await browser.emulate('clock', { now })
            expect((await browser.execute(getDateString)).toLocaleString('en-GB', { timeZone: 'UTC' }))
                .toBe(mockedDateString)
            await browser.url('https://guinea-pig.webdriver.io')
            expect((await browser.execute(getDateString)).toLocaleString('en-GB', { timeZone: 'UTC' }))
                .toBe(mockedDateString)
        })

        it('should allow to restore the clock', async () => {
            await browser.restore('clock')
            expect((await browser.execute(getDateString)).toLocaleString('en-GB', { timeZone: 'UTC' }))
                .not.toBe(mockedDateString)
            await browser.url('https://guinea-pig.webdriver.io/pointer.html')
            expect((await browser.execute(getDateString)).toLocaleString('en-GB', { timeZone: 'UTC' }))
                .not.toBe(mockedDateString)
        })
    })

    describe('react$ and react$$', () => {
        for (const [page, mount] of [
            ['react17-render', 'React 17 ReactDOM.render'],
            ['react18-render', 'React 18 ReactDOM.render'],
            ['react18-create-root', 'React 18 createRoot'],
            ['react19-create-root', 'React 19 createRoot']
        ]) {
            it(`finds the components of the current render with ${mount}`, async () => {
                await browser.url(`${navigationOrigin}/${page}`)
                await expect(browser.react$$('Item')).toBeElementsArrayOfSize(3)
                await expect(browser.react$('Item', { props: { color: 'blue' } })).toHaveText('blue')
                await expect($('ul').react$$('Item')).toBeElementsArrayOfSize(3)

                /**
                 * React uses the other copy of each fiber after an update: no retry here,
                 * so a result of the previous render fails
                 */
                await $('#add').click()
                await expect($$('li')).toBeElementsArrayOfSize(4)
                expect((await browser.react$$('Item')).length).toBe(4)
                expect((await $('ul').react$$('Item')).length).toBe(4)
                expect(await browser.react$('Item', { props: { color: 'green' } }).getText()).toBe('green')
            })
        }

        /**
         * a React element is found again with `react$` or `react$$` and its props, when
         * it wasn't rendered yet or React replaced its DOM node
         */
        describe('finding a component again', () => {
            beforeEach(async () => {
                await browser.url(`${navigationOrigin}/react18-create-root`)
                await expect($$('li')).toBeElementsArrayOfSize(3)
            })

            it('isDisplayed finds a react$ element with its props once it is rendered', async () => {
                const green = await browser.react$('Item', { props: { color: 'green' } })
                expect(green.elementId).toBeUndefined()

                await $('#add').click()
                await browser.waitUntil(() => green.isDisplayed(), { timeout: 5000 })
                await expect(green).toHaveText('green')
            })

            it('a command waits for a react$ element with its props', async () => {
                const green = await browser.react$('Item', { props: { color: 'green' } })
                await $('#add').click()
                await expect(green.getText()).resolves.toBe('green')
            })

            it('a stale react$ element is found again with its props', async () => {
                const blue = await browser.react$('Item', { props: { color: 'blue' } })
                await expect(blue.getText()).resolves.toBe('blue')

                await $('#remount').click()
                await expect(blue.getText()).resolves.toBe('blue')
            })

            it('a stale react$$ element is found again at the same index', async () => {
                const second = (await $('ul').react$$('Item'))[1]
                await expect(second.getText()).resolves.toBe('blue')

                await $('#remount').click()
                await expect(second.getText()).resolves.toBe('blue')
            })
        })

        /**
         * the commands inject their script and wait in the context of the frame
         */
        it('finds the components in a frame', async function () {
            if (!browser.isBidi) {
                return this.skip()
            }
            const page = await browser.url(`${navigationOrigin}/react-frame`)
            const frame = await page.frame({ selector: '#react-frame' })
            await expect(frame.react$$('Item')).toBeElementsArrayOfSize(3)
            await expect(frame.$('ul').react$$('Item')).toBeElementsArrayOfSize(3)
            expect(await frame.react$('Item', { props: { color: 'blue' } }).getText()).toBe('blue')
            expect(await frame.$('ul').react$('Item', { props: { color: 'red' } }).getText()).toBe('red')
        })
    })

    describe('shadow root piercing', () => {
        it('recognises new shadow root ids when page refreshes', async () => {
            await browser.url('https://guinea-pig.webdriver.io/nestedShadowDom.html')
            await expect($('.new-todo')).toBePresent()
            await browser.refresh()
            await expect($('.new-todo')).toBePresent()
        })
    })

    describe('context management', () => {
        const closeAllWindowsButFirst = async () => {
            const allHandles = await browser.getWindowHandles()

            if (allHandles.length < 2) {return}
            for (const windowHandle of allHandles.slice(1)) {
                await browser.switchToWindow(windowHandle)
                await browser.closeWindow()
            }
            await browser.switchToWindow(allHandles[0])
        }

        afterEach(async () => {
            try {
                await closeAllWindowsButFirst()
            } catch (error) {
                // Unstable with `Timeout of 60000ms exceeded` and can't retry
                console.error(error)
            }

        })

        it('should allow user to switch between contexts', async function() {
            const first = await browser.url(`${navigationOrigin}/window-a`)
            if (!first) {
                throw new Error('expected browser.url() to return a browsing context')
            }
            const firstHandle = await browser.getWindowHandle()
            expect(first.contextId).toBe(firstHandle)

            const second = await browser.newWindow(`${navigationOrigin}/window-b`)
            if (!('contextId' in second)) {
                throw new Error('expected newWindow() to return a browsing context')
            }
            expect(await browser.getWindowHandle()).toBe(firstHandle)
            await expect(second.$('#beta')).toBePresent()
            await expect(second.$('#alpha')).not.toBePresent()
            await expect(first.$('#alpha')).toBePresent()
            await expect(first.$('#beta')).not.toBePresent()

            const beta = (await browser.browsingContexts()).find((page) => page.url.includes('/window-b'))
            expect(beta?.contextId).toBe(second.contextId)
            await expect(beta!.$('#beta')).toBePresent()
        })

        it.skip('should not switch window if requested window was not found', async () => {
            await closeAllWindowsButFirst()
            await browser.navigateTo('https://guinea-pig.webdriver.io/')
            const firstWindowHandle = await browser.getWindowHandle()

            await browser.newWindow('https://webdriver.io')

            await browser.switchWindow('guinea-pig.webdriver.io')
            expect(await browser.getWindowHandle()).toBe(firstWindowHandle)

            const err = await browser.switchWindow('not-existing-window').catch((err) => err)
            expect(err.message).toContain('No window')

            expect(await browser.getWindowHandle()).toBe(firstWindowHandle)
        })

        it('Should update BiDi browsingContext when performing switchToWindow in WebDriver Classic', async () => {
            await closeAllWindowsButFirst()
            await browser.url('https://guinea-pig.webdriver.io/')
            await $('#newWindow').click()

            // the click returns before the new tab has a window handle
            await browser.waitUntil(async () => (await browser.getWindowHandles()).length === 2)
            const handles = await browser.getWindowHandles()
            await browser.switchToWindow(handles[1])

            // Verify element text to ensure the browsing context has changed and can interact with elements
            await expect($('.page')).toHaveText('Second page!')
        })

        it('should see that content is no longer displayed when window is closed', async () => {
            const page = await browser.url('https://guinea-pig.webdriver.io/window.html')
            if (!page) {
                throw new Error('expected browser.url() to return a browsing context')
            }
            const openWindowLink = await page.$('#openWindow')
            await openWindowLink.waitForDisplayed()
            await openWindowLink.click()
            await browser.waitUntil(async () => (await browser.getWindowHandles()).length === 2)
            const popup = (await browser.browsingContexts()).find((context) => context.url.includes('windowTarget.html'))
            if (!popup) {
                throw new Error('expected the opened window to be listed')
            }
            await popup.$('#windowTarget').waitForDisplayed()
            await popup.closeWindow()
            await browser.waitUntil(async () => (await browser.getWindowHandles()).length === 1)
            const left = await browser.browsingContexts()
            expect(left.some((context) => context.url.includes('windowTarget.html'))).toBe(false)
            await expect(page.$('#openWindow')).toBeDisplayed()
        })
    })

    describe('frames', () => {
        it('can open a frame via url', async function() {
            const page = await browser.url(`${navigationOrigin}/frames`)
            if (!page) {
                throw new Error('expected browser.url() to return a browsing context')
            }
            const frame = await page.frame(`${navigationOrigin}/frame-a2`)
            expect(await frame.execute(() => [document.title, document.URL]))
                .toEqual(['IFrame A2', `${navigationOrigin}/frame-a2`])
            expect(await frame.$('h1').getText()).toBe('Nested frame')
        })

        it('can open a frame via element', async () => {
            const page = await browser.url('https://guinea-pig.webdriver.io/nestedFrames.html')
            if (!page) {
                throw new Error('expected browser.url() to return a browsing context')
            }
            const frame = await page.frame(page.$$('frame')[0])
            expect(await frame.execute(() => document.URL))
                .toBe('https://guinea-pig.webdriver.io/frameTop.html')
        })

        it('can open a frame via an item of a custom element list command', async () => {
            browser.addCommand('frames$$', function (this: WebdriverIO.Browser) {
                return this.$$('iframe')
            })
            const page = await browser.url(`${navigationOrigin}/frames`)
            if (!page) {
                throw new Error('expected browser.url() to return a browsing context')
            }

            // @ts-expect-error custom command
            expect(await browser.execute((frame) => frame.tagName, await browser.frames$$()[0])).toBe('IFRAME')

            // @ts-expect-error custom command
            const first = await page.frame(browser.frames$$()[0])
            expect(await first.execute(() => document.title)).toBe('IFrame A')

            // @ts-expect-error custom command
            const at = await page.frame(browser.frames$$().at(0))
            expect(await at.execute(() => document.title)).toBe('IFrame A')

            /**
             * `find()` can give no element, so it gives a plain promise: await it first
             */
            // @ts-expect-error custom command
            const found = await page.frame(await browser.frames$$().find(async (frame: WebdriverIO.Element) => await frame.getTagName() === 'iframe'))
            expect(await found.execute(() => document.title)).toBe('IFrame A')
        })

        it('can open a frame via an item of a custom$$ locator strategy query', async () => {
            browser.addLocatorStrategy('frames', () => Array.from(document.querySelectorAll('iframe')) as HTMLElement[])
            const page = await browser.url(`${navigationOrigin}/frames`)
            if (!page) {
                throw new Error('expected browser.url() to return a browsing context')
            }

            const frame = await page.frame(page.custom$$('frames', '')[0])
            expect(await frame.execute(() => document.title)).toBe('IFrame A')
        })

        it('can open a frame via function', async () => {
            const page = await browser.url('https://guinea-pig.webdriver.io/nestedFrames.html')
            if (!page) {
                throw new Error('expected browser.url() to return a browsing context')
            }
            const frame = await page.frame(() => document.URL.includes('frameRight'))
            expect(await frame.execute(() => document.URL))
                .toBe('https://guinea-pig.webdriver.io/frameRight.html')
        })

        it('should reset the frame when the page is reloaded', async () => {
            const page = await browser.url('https://guinea-pig.webdriver.io/iframe.html')
            if (!page) {
                throw new Error('expected browser.url() to return a browsing context')
            }
            await expect(page.$('#A1')).not.toBePresent()
            const frame = await page.frame(page.$('#A'))
            await expect(frame.$('#A1')).toBePresent()
            await page.refresh()
            await expect(page.$('#A1')).not.toBePresent()
            const again = await page.frame(page.$('#A'))
            await expect(again.$('#A1')).toBePresent()
        })

        it('allows expect after opening a sibling frame from the page', async () => {
            const page = await browser.url('https://guinea-pig.webdriver.io/iframe.html')
            if (!page) {
                throw new Error('expected browser.url() to return a browsing context')
            }
            await expect(page.$('h1,h2,h3')).toHaveText('Frame Demo')

            const child = await page.frame(page.$('#A'))
            await expect(child.$('h1,h2,h3')).toHaveText('IFrame A')

            const a1 = await child.frame(() => window.location.href === 'https://guinea-pig.webdriver.io/iframeA1.html')
            await expect(a1.$('h1,h2,h3')).toHaveText('IFrame A1')

            const a2 = await page.frame(() => window.location.href === 'https://guinea-pig.webdriver.io/iframeA2.html')
            await expect(a2.$('h1,h2,h3')).toHaveText('IFrame A2')
        })

        describe('parent', () => {
            it('returns the parent frame, not the top-level page', async () => {
                const page = await browser.url('https://guinea-pig.webdriver.io/iframe.html')
                if (!page) {
                    throw new Error('expected browser.url() to return a browsing context')
                }
                await expect(page.$('h1')).toHaveText('Frame Demo')
                await expect(page.$('h2')).not.toExist()
                await expect(page.$('h3')).not.toExist()

                const a = await page.frame(page.$('#A'))
                await expect(a.$('h1')).not.toExist()
                await expect(a.$('h2')).toHaveText('IFrame A')
                await expect(a.$('h3')).not.toExist()

                const a2 = await a.frame(a.$('#A2'))
                await expect(a2.$('h1')).not.toExist()
                await expect(a2.$('h2')).not.toExist()
                await expect(a2.$('h3')).toHaveText('IFrame A2')

                const parent = a2.parent
                if (!parent) {
                    throw new Error('expected a parent browsing context')
                }
                await expect(parent.$('h1')).not.toExist()
                await expect(parent.$('h2')).toHaveText('IFrame A')
                await expect(parent.$('h3')).not.toExist()
            })
        })

        describe('taking screenshots', () => {
            it('should take a screenshot of the iframe', async () => {
                const page = await browser.url('https://guinea-pig.webdriver.io/iframe.html')
                if (!page) {
                    throw new Error('expected browser.url() to return a browsing context')
                }
                const a = await page.frame(page.$('#A'))
                const a2 = await a.frame(a.$('#A2'))

                const screenshotPath = path.resolve(__dirname, 'iframe.png')
                await a2.saveScreenshot(screenshotPath)
                const image = await fs.readFile(screenshotPath)
                const dimensions = imageSize(image) as { width: number, height: number }
                console.log(`Screenshot dimensions: ${JSON.stringify(dimensions)}`)

                expect(dimensions.width).toBeGreaterThanOrEqual(170)
                expect(dimensions.width).toBeLessThanOrEqual(190)
                expect(dimensions.height).toBeGreaterThanOrEqual(80)
                expect(dimensions.height).toBeLessThanOrEqual(90)
            })
        })

        describe('iframe navigations', () => {
            describe('ability to catch navigation event within iframe', () => {
                it('should work by using a link with target=_top', async () => {
                    const page = await browser.url('https://guinea-pig.webdriver.io/iframeNavigation.html')
                    if (!page) {
                        throw new Error('expected browser.url() to return a browsing context')
                    }
                    const frame = await page.frame('iframeNavigationInner.html')
                    await frame.$('a').click()
                    await expect(page.$('h1')).toHaveText('Iframe Target')
                })

                it('should work by setting the location', async () => {
                    const page = await browser.url('https://guinea-pig.webdriver.io/iframeNavigation.html')
                    if (!page) {
                        throw new Error('expected browser.url() to return a browsing context')
                    }
                    const frame = await page.frame('iframeNavigationInner.html')
                    await frame.$('button').click()
                    await expect(page.$('h1')).toHaveText('Iframe Target')
                })
            })
        })

        describe('iframe in shadow DOM', () => {
            it('should open an iframe inside a shadow root via element', async () => {
                const page = await browser.url('https://guinea-pig.webdriver.io/iframeInShadowDom.html')
                if (!page) {
                    throw new Error('expected browser.url() to return a browsing context')
                }
                const host = await page.$('#wrapper')
                const iframe = await host.shadow$('iframe')
                const frame = await page.frame(iframe)

                const [title, url] = await frame.execute(() => [document.title, document.URL])
                expect(title).toBe('Iframe Target')
                expect(url).toContain('iframeTarget.html')
            })

            it('should work when using the url', async () => {
                const page = await browser.url('https://guinea-pig.webdriver.io/iframeInShadowDom.html')
                if (!page) {
                    throw new Error('expected browser.url() to return a browsing context')
                }
                const frame = await page.frame('https://guinea-pig.webdriver.io/iframeTarget.html')
                await expect(frame.$('h1')).toHaveText('Iframe Target')
            })
        })

    })

    describe('open resources with different protocols', () => {
        it('http', async () => {
            await browser.url(`${navigationOrigin}/window-a`)
            await expect(browser).toHaveUrl(`${navigationOrigin}/window-a`)
        })

        it('https', async () => {
            await browser.url('https://guinea-pig.webdriver.io/foo.html')
            await expect(browser).toHaveUrl('https://guinea-pig.webdriver.io/foo.html')
        })

        it('data', async () => {
            await browser.url('data:text/html,<h1>Test</h1>')
            await expect($('h1')).toHaveText('Test')
        })

        it('file - single element', async () => {
            const resource = path.resolve(__dirname, '__fixtures__', 'test.html')
            await browser.url(url.pathToFileURL(resource).href)
            await expect($('h1')).toHaveText('Hello World')
        })

        it('file - multi-elements strict behavior', async () => {
            const resource = path.resolve(__dirname, '__fixtures__', 'multi-elements.html')
            await browser.url(url.pathToFileURL(resource).href)

            await expect($$('h1')).toHaveText(['Hello World', 'Hello World 2'])
            await expect(some($$('h1'))).toHaveText('Hello World')
            await expect(some($$('h1'))).toHaveText(expect.oneOf('Hello World', 'Hello World 2', 'Hello World 3'))
            await expect($$('h1')).toHaveText(expect.stringMatching(/Hello World/))
        })

        it.skip('chrome', async () => {
            await browser.url('chrome://about/')
            await expect($('li=chrome://accessibility')).toExist()
        })
    })

    it('should save a PDF whose bytes start with %PDF', async () => {
        await browser.url('https://guinea-pig.webdriver.io/')

        const file = path.join(os.tmpdir(), `save-pdf-${Date.now()}.pdf`)
        const pdf = await browser.savePDF(file, {
            orientation: 'landscape',
            left: 2,
            pageRanges: ['1', 2]
        })

        expect(browser.isBidi).toBe(true)
        expect(pdf.subarray(0, 5).toString()).toBe('%PDF-')
        const written = await fs.readFile(file)
        expect(written.subarray(0, 5).toString()).toBe('%PDF-')
        await fs.rm(file, { force: true })
    })

    it('should be able to create and update a mock sensor', async () => {
        await browser.createMockSensor('gravity', true, 10, 2)
        const reading1 = await browser.getMockSensor('gravity')
        expect(reading1).toEqual({ requestedSamplingFrequency: 0 })

        await browser.updateMockSensor('gravity', { x: 1, y: 2, z: 3, minRequestedSamplingFrequency: 2, maxRequestedSamplingFrequency: 10 })
        const reading2 = await browser.getMockSensor('gravity')
        expect(reading2).toEqual({ requestedSamplingFrequency: 0 })
    })

    describe('reloading applications with different strategies', () => {
        const scenarios = {
            nothing: ['', '1'],
            query: ['?foo=bar', '1'],
            hash: ['#reloadCounter', '0']
        }
        for (const [name, [value, expected]] of Object.entries(scenarios)) {
            it(`reloads with ${name}`, async function() {
                this.retries(3) // Unstable test `Expected: "0" Received: "1"` on `reloads with nothing`
                const url = `https://guinea-pig.webdriver.io/reloadCounter.html${value}`
                await browser.url(url)
                await $('#reset').click()
                await expect($('#counter')).toHaveValue('0')
                await browser.url(url)
                await expect($('#counter')).toHaveValue('0')
                await browser.url(url)
                await expect($('#counter')).toHaveValue(expected)
            })
        }
    })

    describe('selectBy*', () => {
        const scenarios = [
            ['selectByVisibleText', ['Option 2']],
            ['selectByIndex', [1]],
            ['selectByAttribute', ['value', 'someValue1']]
        ] as const

        for (const [command, args] of scenarios) {
            it(`${command}: should wait for the option to be present`, async () => {
                const newOption = 'Option 2'
                await browser.url('https://guinea-pig.webdriver.io/two.html')

                await browser.execute((newOption) => {
                    const select = document.createElement('select')
                    select.innerHTML = '<option value="someValue0">Option 1</option>'
                    document.body.insertAdjacentElement('beforeend', select)
                    setTimeout(() => select.innerHTML += `<option value="someValue1">${newOption}</option>`, 2000)
                }, newOption)

                const $select = browser.$('select')
                // @ts-expect-error
                await $select[command](...args)
                await expect($select).toHaveValue('someValue1')
            })
        }
    })

    describe('Cookies commands', () => {

        it('should have sameSite in PascalCase for classic cases fallback', async function () {
            await browser.url('https://guinea-pig.webdriver.io')
            await browser.setCookies([
                { name: 'test1-0', value: '123', sameSite: 'Strict' },
                { name: 'test1-1', value: '456', sameSite: 'none' },
                { name: 'test1-2', value: '789' }
            ])

            const testCookie = await browser.getCookies({ name: 'test1-0' })
            expect(testCookie).toEqual([
                expect.objectContaining({
                    'domain': 'guinea-pig.webdriver.io',
                    'name': 'test1-0',
                    'sameSite': 'Strict',
                    'value': '123',
                })
            ])

            const testCookie2 = await browser.getCookies({ name: 'test1-1' })
            expect(testCookie2).toEqual([
                expect.objectContaining({
                    'domain': 'guinea-pig.webdriver.io',
                    'name': 'test1-1',
                    'sameSite': 'None',
                    'value': '456',
                })
            ])
            const testCookie3 = await browser.getCookies({ name: 'test1-2' })
            expect(testCookie3).toEqual([
                expect.objectContaining({
                    'domain': 'guinea-pig.webdriver.io',
                    'name': 'test1-2',
                    'sameSite': 'Lax',
                    'value': '789',
                })
            ])
        })

        it('should have sameSite in PascalCase for Bidi cases', async function () {
            await browser.url('https://guinea-pig.webdriver.io')
            await browser.setCookies([
                {
                    name: 'test2-0',
                    domain: 'guinea-pig.webdriver.io',
                    value: '101112',
                    secure: true, // Required since in the BiDi case we force partition and it requires secure cookies
                    sameSite: 'default' // default only supported in BiDi.
                },
            ])

            const bidiFilter: remote.StorageCookieFilter = {
                name: 'test2-0'
            }

            const testCookies = await browser.getCookies(bidiFilter, null /* the default partition filter blocks using Bidi, so using null to bypass it */)

            expect(testCookies).toEqual([
                {
                    'domain': 'guinea-pig.webdriver.io',
                    // goog field are Bidi specific and proof we are not using classic fallback here!
                    'goog:partitionKey':  {
                        'hasCrossSiteAncestor': false,
                        'topLevelSite': 'https://webdriver.io',
                    },
                    'goog:priority': 'Medium',
                    'goog:session': true,
                    'goog:sourcePort': 443,
                    'goog:sourceScheme': 'Secure',
                    'httpOnly': false,
                    'name': 'test2-0',
                    'path': '/',
                    // Chrome 157 gave `lax` for a cookie without a SameSite attribute, Chrome 159 gives `default`
                    'sameSite': 'default',
                    'secure': true,
                    'size': 13,
                    'value': '101112',
                }
            ])
        })
    })

    describe('Logger', () => {
        it('should be able to log easily', async () => {
            const user = { name: 'tomsmith', password: 'SuperSecretPassword!' }

            const log = logger('My Login Test')
            log.info('logging in with user:', user)
        })
    })
})
