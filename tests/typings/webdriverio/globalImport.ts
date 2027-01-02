import { expectType } from 'tsd'
import { $, $$, browser, driver, multiRemoteBrowser } from '@wdio/globals'
// @ts-expect-error removed in favor of multiRemoteBrowser
import { multiremotebrowser } from '@wdio/globals'
import { fn, spyOn, mock, unmock, mocked } from '@wdio/browser-runner'

;(async () => {
    const elem = await $('foo').getElement()
    expectType<string>(elem.elementId)
    const label = await $('foo').$('bar').getComputedLabel()
    expectType<string>(label)

    const elems = await $$('foo').getElements()
    expectType<string>(elems.foundWith)
    const tagNames = await $$('foo').map((el) => el.getTagName())
    expectType<string[]>(tagNames)

    const title = await browser.getTitle()
    expectType<string>(title)
    const anotherTitle = await driver.getTitle()
    expectType<string>(anotherTitle)

    const multiTitle = await multiRemoteBrowser.getTitle()
    expectType<string[]>(multiTitle)

    expectType<Function>(fn)
    expectType<Function>(spyOn)

    const runner: WebdriverIO.BrowserRunnerOptions = { pauseBeforeSpec: true }
    expectType<boolean | undefined>(runner.pauseBeforeSpec)

    mock('foobar', (originalModule) => {
        expectType<Readonly<Record<string, unknown>>>(originalModule)
        return { default: 'foobar' }
    })
    unmock('foobar')
    expectType<[string][]>(mocked((foo: string) => 'bar').mock.calls)
})
