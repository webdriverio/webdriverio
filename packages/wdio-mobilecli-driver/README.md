WebdriverIO mobilecli Driver
============================

> Run WebdriverIO tests on Android and iOS through mobilecli, the engine behind Mobilewright.

This package is the Mobilewright engine of WebdriverIO. It runs your tests on mobile devices through [mobilecli](https://github.com/mobile-next/mobilecli), the device automation tool that Mobilewright is built on. You keep writing tests with the WebdriverIO API and the testrunner. Only the `automationProtocol` in your config changes, so the same tests also run on Appium.

For the full guide, see [webdriver.io/docs/mobile-testing/mobilewright](https://webdriver.io/docs/mobile-testing/mobilewright).

**Beta:** the engine runs on local emulators, simulators and devices only, support for device clouds is in progress. It finds elements by accessibility id, id and class name, and taps, types, reads text and closes the keyboard. More selectors and commands are added during the beta. See [Supported commands](https://webdriver.io/docs/mobile-testing/mobilewright/commands).

## Install

mobilecli is a separate tool with its own license ([FSL-1.1-ALv2](https://github.com/mobile-next/mobilecli/blob/main/LICENSE)). This package does not install it or depend on it. Install it and start its server before a test run:

```sh
npm install -g mobilecli
mobilecli devices        # the devices that mobilecli sees
mobilecli server start   # listens on http://localhost:12000
```

```sh
npm install --save-dev @wdio/mobilecli-driver
```

## Configure

```ts
// wdio.conf.ts
import path from 'node:path'

export const config: WebdriverIO.Config = {
    // ...
    automationProtocol: '@wdio/mobilecli-driver',
    hostname: 'localhost',
    port: 12000,
    capabilities: [{
        platformName: 'Android',
        'mobilecli:app': path.resolve(import.meta.dirname, 'apps', 'my-app.apk')
    }]
}
```

With more than one device online, add `'mobilecli:udid'` with an id from `mobilecli devices`.

## Docs

- [Quick start](https://webdriver.io/docs/mobile-testing/mobilewright#quick-start)
- [Configuration](https://webdriver.io/docs/mobile-testing/mobilewright/configuration): the server address, capabilities, apps and settings
- [Writing tests](https://webdriver.io/docs/mobile-testing/mobilewright/writing-tests): selectors, taps, typing, the keyboard and reading elements
- [Waiting and timeouts](https://webdriver.io/docs/mobile-testing/mobilewright/waiting)
- [Supported commands](https://webdriver.io/docs/mobile-testing/mobilewright/commands)
- [Coming from Mobilewright](https://webdriver.io/docs/mobile-testing/mobilewright/coming-from-mobilewright)
