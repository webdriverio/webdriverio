---
id: automationProtocols
title: Automation Protocols
description: "Understand the WebDriver Bidi and WebDriver automation protocols and the Mobilewright engine, and choose which one WebdriverIO uses to automate browsers and devices."
---

With WebdriverIO, you can choose between multiple automation technologies when running your E2E tests locally or in the cloud. By default, WebdriverIO will attempt to start a local automation session using the [WebDriver Bidi](https://w3c.github.io/webdriver-bidi/) protocol.

The protocol is part of your configuration, not of your tests. The [`automationProtocol`](/docs/configuration#automationprotocol) option picks the driver that runs your commands, so the same tests can run on another protocol without changes.

## WebDriver Bidi Protocol

The [WebDriver Bidi](https://w3c.github.io/webdriver-bidi/) is an automation protocol to automate browsers using bi-directional communication. It's the successor of the [WebDriver](https://w3c.github.io/webdriver/) protocol and enables a lot more introspection capabilities for various testing use cases.

This protocol is currently under development and new primitives might be added in the future. All browser vendors have committed to implementing this web standard and a lot of [primitives](https://wpt.fyi/results/webdriver/tests/bidi?label=experimental&label=master&aligned) have already been landed in browsers.

## WebDriver Protocol

> [WebDriver](https://w3c.github.io/webdriver/) is a remote control interface that enables introspection and control of user agents. It provides a platform- and language-neutral wire protocol as a way for out-of-process programs to remotely instruct the behavior of web browsers.

The WebDriver protocol was designed to automate a browser from the user perspective, meaning that everything a user is able to do, you can do with the browser. It provides a set of commands that abstract away common interactions with an application (e.g., navigating, clicking, or reading the state of an element). Since it is a web standard, it is well supported across all major browser vendors and also is being used as an underlying protocol for mobile automation using [Appium](http://appium.io).

To use this automation protocol, you need a proxy server that translates all commands and executes them in the target environment (i.e. the browser or the mobile app).

For browser automation, the proxy server is usually the browser driver. There are drivers  available for all browsers:

- Chrome – [ChromeDriver](http://chromedriver.chromium.org/downloads)
- Firefox – [Geckodriver](https://github.com/mozilla/geckodriver/releases)
- Microsoft Edge – [Edge Driver](https://developer.microsoft.com/en-us/microsoft-edge/tools/webdriver/)
- Internet Explorer – [InternetExplorerDriver](https://github.com/SeleniumHQ/selenium/wiki/InternetExplorerDriver)
- Safari – [SafariDriver](https://developer.apple.com/documentation/webkit/testing_with_webdriver_in_safari)

For mobile automation, install and set up [Appium](http://appium.io). It will allow you to automate mobile (iOS/Android) or even desktop (macOS/Windows) applications using the same WebdriverIO setup. For native mobile apps on local devices, you can also use the [Mobilewright engine](#mobilewright-engine-beta).

There are also plenty of services that allow you to run your automation test in the cloud at high scale. Instead of having to setup all these drivers locally, you can just talk to these services (e.g. [Sauce Labs](https://saucelabs.com)) in the cloud and inspect the results on their platform. The communication between the test script and the automation environment looks like this:

```mermaid
flowchart LR
    Script["Test script"] <--> Driver["Browser driver or Appium"]
    Driver <--> Network["Local network or Internet"]
    Network <--> Target["Browser or device"]
```

## Mobilewright Engine (beta)

The [Mobilewright engine](/docs/mobile-testing/mobilewright) runs your tests on Android and iOS through [mobilecli](https://github.com/mobile-next/mobilecli), the device automation tool that Mobilewright is built on. It is not a WebDriver driver: the `@wdio/mobilecli-driver` package translates the WebdriverIO commands into calls to a local mobilecli server. Select it in your config, and keep your tests:

```ts title="wdio.conf.ts"
export const config: WebdriverIO.Config = {
    // ...
    automationProtocol: '@wdio/mobilecli-driver',
    hostname: 'localhost',
    port: 12000,
    capabilities: [{
        platformName: 'Android'
    }]
}
```

```mermaid
flowchart LR
    Script["Test script"] <--> Driver["@wdio/mobilecli-driver"]
    Driver <--> Server["mobilecli server"]
    Server <--> Target["Local Android or iOS device"]
```

The engine is in beta: it runs on local devices only and supports a part of the WebdriverIO API. See [Supported commands](/docs/mobile-testing/mobilewright/commands).
