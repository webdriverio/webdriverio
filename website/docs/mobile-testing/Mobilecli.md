---
id: mobilecli
title: Mobilecli Engine
description: "Run WebdriverIO tests on Android and iOS through mobilecli, the engine behind Mobilewright, by changing the automation protocol in your config instead of your tests."
---

The Mobilecli engine runs your WebdriverIO tests on Android and iOS through [mobilecli](https://github.com/mobile-next/mobilecli), the device automation tool that Mobilewright is built on. You keep writing tests with the WebdriverIO API (`$`, `click`, `setValue`, `expect`) and the testrunner. Only the automation protocol in `wdio.conf.ts` changes. The engine is an alternative to [Appium](/docs/appium) for native apps and comes in the `@wdio/mobilecli-driver` package.

:::warning Beta

The Mobilecli engine is in beta:

- It runs on local emulators, simulators and devices only. Support for device clouds is in progress.
- It finds elements by accessibility id, id, class name, and a css selector that is only a class, such as `android.webkit.WebView`. More selectors are added in the next releases.
- It taps, swipes, scrolls, drags, pinches and zooms, types, reads text and closes the keyboard. Screenshots and webviews are not supported yet.

See [Supported commands](/docs/mobile-testing/mobilecli/commands) for the full list.

:::

## One test suite, two protocols

WebdriverIO keeps your tests apart from the protocol that runs them. The [`automationProtocol`](/docs/configuration#automationprotocol) option picks the driver:

| `automationProtocol` | Runs on |
|---|---|
| `webdriver` (default) | WebDriver BiDi and WebDriver: browsers, and mobile apps through Appium |
| `@wdio/mobilecli-driver` | The Mobilecli engine: mobile apps through mobilecli |

```mermaid
flowchart LR
    Tests["Your tests<br/>(WebdriverIO API)"] --> WDIO["WebdriverIO"]
    WDIO -- "webdriver" --> Appium["Appium server"]
    WDIO -- "@wdio/mobilecli-driver" --> CLI["mobilecli server"]
    Appium --> Device["Android or iOS device"]
    CLI --> Device
```

A spec that uses the [supported commands](/docs/mobile-testing/mobilecli/commands) runs on both without a change. The selectors match the same attributes as in Appium: `~login` is the accessibility id on iOS and the `content-desc` on Android in both, and `android.widget.Button` is the class of the element. To move a suite to the Mobilecli engine, or to try it next to Appium, you add a second config file. See [Run the same tests with Appium](#run-the-same-tests-with-appium).

## When to use it

The Mobilecli engine is a good fit when:

- **You want a short setup.** mobilecli is one tool, installed with npm. You do not install an Appium server or an Appium driver per platform.
- **You want every action to wait for its element.** Before a tap or typing, the engine waits until the element is visible, enabled and no longer moving. A read waits until the element is visible. On top of that, WebdriverIO waits for the element to exist, as it does with every protocol. Your tests need no waits of their own.
- **Your tests read a lot from one screen.** Finds and reads on a screen that did not change share one read of the screen. Four `getText()` calls in a row cost one read.
- **You know Mobilewright.** Every command makes the same mobilecli calls as its Mobilewright counterpart and waits by the same rules. See [Coming from Mobilewright](/docs/mobile-testing/mobilecli/coming-from-mobilewright).

Use [Appium](/docs/appium) when you need a device cloud, XPath, screenshots, webviews or any other command that is [not supported yet](/docs/mobile-testing/mobilecli/commands#not-supported-yet). Appium stays the default for mobile testing in WebdriverIO.

## Quick start

### Prerequisites

Mobilecli is a separate tool with its own license ([FSL-1.1-ALv2](https://github.com/mobile-next/mobilecli/blob/main/LICENSE)). WebdriverIO does not depend on it: you install it in your project with the packages below. For Android you need the Android SDK with `adb`, for iOS simulators Xcode on macOS.

The [mobilecli service](/docs/mobilecli-service) starts the mobilecli server for each test run, starts your emulator or simulator when it is not running, and installs the mobilecli agent on iOS devices. A real iOS device needs a provisioning profile for that agent, see [`provisioningProfile`](/docs/mobilecli-service#provisioningprofile).

### Install

```sh
npm install --save-dev @wdio/cli @wdio/local-runner @wdio/mocha-framework @wdio/spec-reporter @wdio/mobilecli-driver @wdio/mobilecli-service mobilecli tsx
```

To see the devices that mobilecli knows, and their ids:

```sh
npx mobilecli devices --include-offline
```

```json title="tsconfig.json"
{
    "compilerOptions": {
        "types": ["node", "@wdio/globals/types", "@wdio/mocha-framework"]
    }
}
```

### Configure

This example uses the [WebdriverIO demo app](https://github.com/webdriverio/native-demo-app). Download [android.wdio.native.app.v2.2.0.apk](https://github.com/webdriverio/native-demo-app/releases/download/v2.2.0/android.wdio.native.app.v2.2.0.apk) into an `apps` folder in your project. Set `'mobilecli:udid'` to the id of your Android emulator from `mobilecli devices --include-offline`: for an emulator that is not running, that is the name of its AVD.

```ts title="wdio.conf.ts"
import path from 'node:path'

export const config: WebdriverIO.Config = {
    runner: 'local',
    automationProtocol: '@wdio/mobilecli-driver',
    // starts the mobilecli server and the emulator for the run
    services: ['mobilecli'],
    specs: ['./test/specs/**/*.ts'],
    // one device, so one test file at a time
    maxInstances: 1,
    capabilities: [{
        platformName: 'Android',
        'mobilecli:udid': 'Pixel_8_API_35',
        'mobilecli:app': path.resolve(import.meta.dirname, 'apps', 'android.wdio.native.app.v2.2.0.apk')
    }],
    framework: 'mocha',
    reporters: ['spec'],
    mochaOpts: {
        ui: 'bdd',
        timeout: 60000
    }
}
```

The service starts the emulator if it is not running, and shuts it down after the run. The session installs the app, starts it and waits until it is in the foreground. All capabilities and settings are on the [Configuration](/docs/mobile-testing/mobilecli/configuration) page, the options of the service on the [mobilecli service](/docs/mobilecli-service) page.

### Write a test

```ts title="test/specs/login.e2e.ts"
import { browser, expect, $ } from '@wdio/globals'

describe('Login', () => {
    it('logs in with valid credentials', async () => {
        await $('~Login').click()
        await $('~input-email').setValue('test@webdriver.io')
        await $('~input-password').setValue('Test1234!', { mask: true })

        // the keyboard covers the login button
        if (await browser.isKeyboardShown()) {
            await browser.hideKeyboard()
        }
        await $('~button-LOGIN').click()

        await expect($('~You are logged in!')).toHaveText('You are logged in!')
    })
})
```

### Run

```sh
npx wdio run ./wdio.conf.ts
```

## Run the same tests with Appium

Keep the specs and add a second config file for Appium. Only the protocol, the service and the capabilities change:

```ts title="wdio.appium.conf.ts"
import path from 'node:path'

export const config: WebdriverIO.Config = {
    runner: 'local',
    // automationProtocol defaults to 'webdriver'
    port: 4723,
    services: ['appium'],
    specs: ['./test/specs/**/*.ts'],
    maxInstances: 1,
    capabilities: [{
        platformName: 'Android',
        'appium:automationName': 'UiAutomator2',
        'appium:app': path.resolve(import.meta.dirname, 'apps', 'android.wdio.native.app.v2.2.0.apk')
    }],
    framework: 'mocha',
    reporters: ['spec'],
    mochaOpts: {
        ui: 'bdd',
        timeout: 60000
    }
}
```

```sh
npx wdio run ./wdio.conf.ts          # Mobilecli engine
npx wdio run ./wdio.appium.conf.ts   # Appium
```

The Appium config needs `appium`, `@wdio/appium-service` and the UiAutomator2 driver, see [Mobile Apps](/docs/platforms/mobile#quick-start). Stop one run before you start the other: Appium and mobilecli can not drive the same Android device at the same time.

## Troubleshooting

- `Could not reach the mobilecli server at http://localhost:12000/rpc.`: the server is not running, or runs somewhere else. Add `services: ['mobilecli']` to your config, or start the server yourself with `mobilecli server start` and check `hostname` and `port` in your config. If mobilecli is not installed, the message says how to install it.
- `The mobilecli service found 1 capability for mobilecli, but "automationProtocol" is not "@wdio/mobilecli-driver".`: add `automationProtocol: '@wdio/mobilecli-driver'` to your config. See [automationProtocol](/docs/mobilecli-service#automationprotocol).
- `multiple devices found` with `In WebdriverIO, set the capability "mobilecli:udid" to one of them.`: more than one device is online. Add `'mobilecli:udid'` with an id from `mobilecli devices --include-offline`.
- `The capability "platformName" is "iOS", but the device emulator-5554 is an Android device.`: the device that mobilecli picked is of the other platform. Set `'mobilecli:udid'` to a device of the platform you want.
- `The selector "//android.widget.Button" uses the strategy "xpath", which @wdio/mobilecli-driver does not support.`: use an accessibility id (`~`), an id (`id=`) or a class name (`android.widget.Button`, `android.webkit.WebView`). See [Selectors](/docs/mobile-testing/mobilecli/writing-tests#selectors).
- `The command "takeScreenshot" is not supported by @wdio/mobilecli-driver`: the command is not built yet. See [Supported commands](/docs/mobile-testing/mobilecli/commands), or run this test with Appium.
- `The app com.wdiodemoapp was started, but it was not in the foreground within 20000ms`: the app takes longer to start, which is common on a real device. Raise `appLaunchTimeout` in `mobilecli:options`, see [Apps](/docs/mobile-testing/mobilecli/configuration#apps).
- A tap does nothing, or hits the wrong element: the on-screen keyboard may cover the element. Mobilecli leaves the keyboard out of the UI tree, so the engine can not see that the element is behind it. Close the keyboard with `browser.hideKeyboard()` first, see [The keyboard](/docs/mobile-testing/mobilecli/writing-tests#the-keyboard).

## Next steps

- [Configuration](/docs/mobile-testing/mobilecli/configuration): the server address, capabilities, apps and settings.
- [Writing tests](/docs/mobile-testing/mobilecli/writing-tests): selectors, taps, typing, the keyboard and reading elements.
- [Waiting and timeouts](/docs/mobile-testing/mobilecli/waiting): what each command waits for, and how long.
- [Supported commands](/docs/mobile-testing/mobilecli/commands): what works today and what does not yet.
- [Coming from Mobilewright](/docs/mobile-testing/mobilecli/coming-from-mobilewright): the Mobilewright API next to the WebdriverIO API.
