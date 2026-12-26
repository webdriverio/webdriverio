import WebDriver from 'webdriver'
import { expectType } from 'tsd'

;(async () => {
    const client = await WebDriver.newSession({
        hostname: '',
        transformRequest: (options) => {
            options.body = 'other body'
            return options
        },
        transformResponse: (res, options) => {
            res.rawBody = Buffer.from(options.body.toString())
            return res
        },
        capabilities: {
            alwaysMatch: {},
            firstMatch: [{
                'sauce:options': {
                    name: 'foo'
                },
                'appium:autoWebview': true,
                // @ts-expect-error unprefixed capability
                platform: 'foo'
            }],
            browserName: 'foo'
        }
    })

    const rect = await client.getWindowRect()
    expectType<number>(rect.height)

    expectType<string>(await client.installAddOn('UEsDBA==', true))
    expectType<string>(await client.installAddOn('UEsDBA==', true, false))
    // @ts-expect-error allowPrivateBrowsing must be a boolean
    await client.installAddOn('UEsDBA==', true, 'true')

    const newClient = WebDriver.attachToSession({
        sessionId: client.sessionId
    })

    const sessionId = await WebDriver.reloadSession(newClient)
    expectType<string>(sessionId)
})
