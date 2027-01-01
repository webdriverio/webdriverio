---
id: windows
title: Windows
description: "Automate native Windows applications with WebdriverIO through Appium and the Windows driver, from a test suite or from wdio session."
---

WebdriverIO automates native Windows applications (UWP, WinForms, WPF and classic Win32) through [Appium](/docs/appium) and the [Appium Windows Driver](https://github.com/appium/appium-windows-driver). Apps built with Electron, Tauri or Dioxus don't need this setup: use their [dedicated services](/docs/platforms/desktop) instead.

:::caution Know the driver's limits

The Appium Windows Driver proxies to Microsoft's [WinAppDriver](https://github.com/microsoft/WinAppDriver) server, which Microsoft no longer maintains. It works for many apps, and it has [known bugs](https://github.com/microsoft/WinAppDriver/issues) that will not be fixed. The driver itself is deprecated in favour of the [WinCore driver](https://github.com/appium/appium-wincore-driver), which requires Appium 4. WebdriverIO 10 runs on Appium 3, so this page documents the Windows Driver. [NovaWindows](https://github.com/AutomateThePlanet/appium-novawindows-driver) is a community driver that accepts the same capabilities without WinAppDriver.

:::

## Requirements

- A Windows 10 or newer host. The tests have to run on Windows.
- [Developer mode](https://learn.microsoft.com/windows/apps/get-started/enable-your-device-for-development) enabled.
- WinAppDriver, which the driver installs with a script (see below).

## Setup

The setup wizard has no Windows option yet, so install the packages by hand:

```sh
npm install --save-dev @wdio/cli @wdio/local-runner @wdio/mocha-framework @wdio/spec-reporter @wdio/appium-service appium@^3
npx appium driver install --source=npm appium-windows-driver
npx appium driver run windows install-wad
```

The last command downloads and installs WinAppDriver.

```ts title="wdio.conf.ts"
export const config: WebdriverIO.Config = {
    runner: 'local',
    port: 4723,
    specs: ['./test/specs/**/*.ts'],
    capabilities: [{
        platformName: 'windows',
        'appium:automationName': 'Windows',
        'appium:app': 'Microsoft.WindowsCalculator_8wekyb3d8bbwe!App'
    }],
    services: ['appium'],
    framework: 'mocha',
    reporters: ['spec'],
    mochaOpts: {
        ui: 'bdd',
        timeout: 60000
    }
}
```

`appium:app` names the application to start:

| Value | Starts |
|-------|--------|
| `Microsoft.WindowsCalculator_8wekyb3d8bbwe!App` | An installed UWP app, by its application id |
| `C:\\Windows\\System32\\notepad.exe` | A classic app, by its full path |
| `Root` | No app. The session attaches to the desktop, so you can reach any open window |

Use `appium:appArguments` to pass arguments to a classic app and `appium:appTopLevelWindow` to attach to a window that is already open. The [driver README](https://github.com/appium/appium-windows-driver#usage) lists every capability.

## Example

This test opens the Calculator, multiplies two numbers and checks the result:

```ts title="test/specs/calculator.e2e.ts"
import { expect, $ } from '@wdio/globals'

describe('Windows Calculator', () => {
    it('should calculate the meaning of life', async () => {
        await $('~num7Button').click()
        await $('~multiplyButton').click()
        await $('~num6Button').click()
        await $('~equalButton').click()
        await expect($('~CalculatorResults')).toHaveText(expect.stringContaining('42'))
    })
})
```

`~num7Button` is an accessibility id selector: it matches the element's `AutomationId`. Find these ids with [Accessibility Insights for Windows](https://accessibilityinsights.io/docs/windows/overview/) or [Appium Inspector](https://github.com/appium/appium-inspector).

## From a coding agent or the shell

[`wdio session`](/docs/session) drives a Windows app without a config file. `doctor` reports a missing Appium server or driver with the install command:

```sh
npx wdio session doctor windows
npx wdio session open windows --app Microsoft.WindowsCalculator_8wekyb3d8bbwe!App
npx wdio session snapshot --interactive
npx wdio session click e3
```

`--app Root` attaches to the desktop, and a path or an `.exe` is resolved as a file. See [Session targets](/docs/session/targets#desktop-apps).

## More Information

- [Appium Windows Driver](https://github.com/appium/appium-windows-driver): capabilities, PowerShell execution and the `windows:` extension commands.
- [Desktop Apps](/docs/platforms/desktop): the other desktop setups WebdriverIO supports.
