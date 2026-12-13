---
id: commands
title: Supported Commands
description: "See which WebdriverIO commands and selectors the Mobilecli engine supports today, which are not supported yet, and the error you get for the rest."
---

import SupportedCommands from '../../_mobilecli-commands.md'

The Mobilecli engine is in beta and supports a part of the WebdriverIO API. This page lists what works today. A command that is not listed fails with:

```
The command "<name>" is not supported by @wdio/mobilecli-driver
```

The name in that message is the protocol command that WebdriverIO sent, which can differ from the command in your test. For example `$('~login').click({ x: 10 })` reports `performActions`.

## Supported

<SupportedCommands />

The `expect` matchers that use these commands work as well, such as `toHaveText()`, `toBeDisplayed()` and `toBeEnabled()`.

## Not supported yet

These work with [Appium](/docs/appium) and are not built for the Mobilecli engine yet:

| Area | Examples |
|---|---|
| Selectors | XPath, `-ios predicate string`, `-ios class chain`, chained `$('~list').$('~item')` |
| Gestures | `swipe()`, `scrollIntoView()`, `longPress()`, `pinch()`, `zoom()`, `dragAndDrop()`, `click()` and `tap()` with options, `browser.tap({ x, y })` |
| Screen | `takeScreenshot()`, `saveScreenshot()`, orientation |
| Apps during a test | `launchApp()`, `closeApp()`, installing or stopping an app. To start an app, use [`mobilecli:app`](/docs/mobile-testing/mobilecli/configuration#apps). |
| Hybrid apps | `getContexts()`, `switchContext()`, webviews |
| Sessions | `browser.reloadSession()`, attaching to a running session |
| Device clouds | Only local devices are supported. Support for device clouds is in progress. |
| Other mobile commands | The other [mobile commands](/docs/api/mobile) and `mobile:` scripts with `browser.execute()` |

`-android uiautomator` (`android=new UiSelector()...`) and, for native apps, CSS that is more than a class (`#login`, `[text="Login"]`) are not in this list: the engine does not support them, and there are no plans to add them. See [Selectors](/docs/mobile-testing/mobilecli/writing-tests#selectors) for what to use instead.

More commands and selectors are added during the beta. To run a test that needs one of them today, run it with Appium: see [Run the same tests with Appium](/docs/mobile-testing/mobilecli#run-the-same-tests-with-appium).
