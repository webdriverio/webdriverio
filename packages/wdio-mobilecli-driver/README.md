WebdriverIO Mobilecli Driver
============================

> Run WebdriverIO tests on Android and iOS through mobilecli.

This package is the Mobilecli engine of WebdriverIO. It runs your tests on mobile devices through [mobilecli](https://github.com/mobile-next/mobilecli), a device automation tool. You keep writing tests with the WebdriverIO API and the testrunner. Only the `automationProtocol` in your config changes, so the same tests also run on Appium.

For the full guide, see [webdriver.io/docs/mobile-testing/mobilecli](https://webdriver.io/docs/mobile-testing/mobilecli).

**Beta:** the engine runs on local emulators, simulators and devices only, support for device clouds is in progress. It finds elements by accessibility id, id, class name, and a css selector that is only a class (such as `android.webkit.WebView`), and taps, types, turns iOS picker wheels, reads text and closes the keyboard. More selectors and commands are added during the beta. See [Supported commands](https://webdriver.io/docs/mobile-testing/mobilecli/commands).

## Install

```sh
npm install --save-dev @wdio/mobilecli-driver @wdio/mobilecli-service mobilecli
```

Mobilecli is a separate tool with its own license ([FSL-1.1-ALv2](https://github.com/mobile-next/mobilecli/blob/main/LICENSE)). This package does not install it or depend on it. The [mobilecli service](https://webdriver.io/docs/mobilecli-service) starts its server for every test run, and starts your emulator or simulator when it is not running.

## Configure

```ts
// wdio.conf.ts
import path from 'node:path'

export const config: WebdriverIO.Config = {
    // ...
    automationProtocol: '@wdio/mobilecli-driver',
    services: ['mobilecli'],
    capabilities: [{
        platformName: 'Android',
        'mobilecli:app': path.resolve(import.meta.dirname, 'apps', 'my-app.apk')
    }]
}
```

With more than one device, add `'mobilecli:udid'` with an id from `mobilecli devices --include-offline`.

Without the service, start the server yourself with `mobilecli server start`, and set `hostname: 'localhost'` and `port: 12000` in your config.

## Docs

- [Quick start](https://webdriver.io/docs/mobile-testing/mobilecli#quick-start)
- [Configuration](https://webdriver.io/docs/mobile-testing/mobilecli/configuration): the server, capabilities, apps and settings
- [Mobilecli service](https://webdriver.io/docs/mobilecli-service): starts the mobilecli server for a test run
- [Writing tests](https://webdriver.io/docs/mobile-testing/mobilecli/writing-tests): selectors, taps, typing, the keyboard and reading elements
- [Waiting and timeouts](https://webdriver.io/docs/mobile-testing/mobilecli/waiting)
- [Supported commands](https://webdriver.io/docs/mobile-testing/mobilecli/commands)
