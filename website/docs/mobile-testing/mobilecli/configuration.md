---
id: configuration
title: Configuration
description: "Configure the Mobilecli engine: the mobilecli server address, the device, the app to install and the waiting settings of @wdio/mobilecli-driver."
---

The Mobilecli engine is set up in `wdio.conf.ts` with the `automationProtocol` option, the connection options of WebdriverIO for the mobilecli server, and capabilities with the `mobilecli:` prefix. This page lists every option. For a first run, start with the [quick start](/docs/mobile-testing/mobilecli#quick-start).

The engine needs mobilecli, which you install yourself, and a running mobilecli server. The [mobilecli service](/docs/mobilecli-service) starts that server for every test run, or you start it yourself, see [Server address](#server-address). The examples on this page use the service.

```ts title="wdio.conf.ts"
import path from 'node:path'

export const config: WebdriverIO.Config = {
    // ...
    automationProtocol: '@wdio/mobilecli-driver',
    services: ['mobilecli'],
    capabilities: [{
        platformName: 'iOS',
        'mobilecli:udid': '5B9D4A2E-6C3F-4E8A-9B1D-2F7C8E0A4D6B',
        'mobilecli:app': path.resolve(import.meta.dirname, 'apps', 'MyApp.app.zip'),
        'mobilecli:options': {
            actionTimeout: 10000
        }
    }]
}
```

## Server address

The engine sends its commands to a mobilecli server on the machine that your emulators, simulators or devices are connected to. You can run that server in two ways:

| | With the mobilecli service | Without the service |
|---|---|---|
| Server | The service starts it for each test run and stops it after | You start it with `mobilecli server start` and keep it running |
| Address | Set by the service, leave `hostname` and `port` out | Set `hostname` and `port` in your config |
| Emulators and simulators | Started and shut down by the service | You start them yourself |
| iOS agent | Installed by the service | You install it with `mobilecli agent install` |
| Works with | The WDIO testrunner (`wdio run`) | The testrunner and [standalone mode](/docs/setuptypes#standalone-mode) (`remote()`) |

Use the service, unless you want to keep one server running across test runs, run the server on another machine, or run without the testrunner.

:::info

Device clouds are not supported yet: support for them is in progress.

:::

### With the mobilecli service

Add `@wdio/mobilecli-service` and leave the address out: the service starts the server on a free port and points your sessions to it.

```sh
npm install --save-dev @wdio/mobilecli-driver @wdio/mobilecli-service mobilecli
```

```ts title="wdio.conf.ts"
export const config: WebdriverIO.Config = {
    // ...
    automationProtocol: '@wdio/mobilecli-driver',
    services: ['mobilecli'],
    capabilities: [{
        platformName: 'Android',
        'mobilecli:udid': 'Pixel_8_API_35'
    }]
}
```

The options of the service, such as the port, the log file and whether it starts emulators, are on the [mobilecli service](/docs/mobilecli-service) page.

### Without the service

Install the driver and mobilecli, without the service:

```sh
npm install --save-dev @wdio/mobilecli-driver mobilecli
```

1. Start the server in a second terminal and keep it open. It listens on `localhost:12000`:

   ```sh
   npx mobilecli server start
   ```

   Use another port with `--listen localhost:13000`. To reach the server from another machine, let it listen on every address with `--listen 0.0.0.0:12000`.

2. Start your emulator or simulator, if it is not running. Find its id with `mobilecli devices --include-offline`, and add `--headed` to see its window:

   ```sh
   npx mobilecli device boot --device Pixel_8_API_35
   ```

3. For iOS, install the mobilecli agent on the device, and again after you update mobilecli. A real iOS device also needs `--provisioning-profile` with a `.mobileprovision` file. Android needs no agent.

   ```sh
   npx mobilecli agent install --device 5B9D4A2E-6C3F-4E8A-9B1D-2F7C8E0A4D6B
   ```

4. Point your config to the server, and leave `services` out:

   ```ts title="wdio.conf.ts"
   export const config: WebdriverIO.Config = {
       // ...
       automationProtocol: '@wdio/mobilecli-driver',
       hostname: 'localhost',
       port: 12000,
       capabilities: [{
           platformName: 'Android',
           'mobilecli:udid': 'Pixel_8_API_35'
       }]
   }
   ```

Set `hostname` and `port` even when they match the defaults, so it is clear where the commands go. The address comes from the connection options of WebdriverIO:

| Option | Default | Description |
|---|---|---|
| `protocol` | `http` | `http` or `https`. |
| `hostname` | `localhost` | The host of the mobilecli server. |
| `port` | `12000` | The port of the mobilecli server. |
| `path` | `/` | A path in front of `/rpc`, for example when a proxy serves the server under a path. |
| `headers` | | Headers sent with every request, for example the `Authorization` header of a proxy in front of the server. |
| `connectionRetryTimeout` | `120000` | How long one call to the server can take, in ms. |

When you are done, stop the server with Ctrl+C in its terminal. Mobilecli keeps a background process, the daemon, that stops by itself after 30 minutes without work. To stop it and your emulator right away:

```sh
npx mobilecli device shutdown --device Pixel_8_API_35
npx mobilecli daemon stop
```

If the server is not running, a session fails with `Could not reach the mobilecli server at http://localhost:12000/rpc.`

## Capabilities

| Capability | Description |
|---|---|
| `platformName` | `iOS` or `Android`. Optional: the session takes the platform from the device. If it is set and the device is of the other platform, the session does not start. |
| `mobilecli:udid` | The id of the device, as listed by `mobilecli devices --include-offline`. Optional when exactly one device is online. The mobilecli service starts an emulator or simulator that is not running; without the service, [start it yourself](#without-the-service). |
| `mobilecli:app` | The app to install and start when the session starts, see [Apps](#apps). Optional. |
| `mobilecli:options` | The settings of the engine, see [Settings](#settings). Optional. |

The `mobilecli:` capabilities use the same names as their Appium counterparts (`appium:udid`, `appium:app`), so a capability is easy to move from one protocol to the other. They are typed in `@wdio/types`, so you get autocompletion in `wdio.conf.ts` without an extra import.

### Choose a device

Without `mobilecli:udid`, the session uses the only device that is online. With more than one device online, the session does not start until you set `mobilecli:udid`:

```sh
mobilecli devices
```

With `alwaysMatch` and `firstMatch`, the session starts with the first `firstMatch` entry that matches a device.

### Run on more than one device

The engine does not divide devices over workers yet. To run test files in parallel, give each device its own capability with its own `mobilecli:udid`, and run one worker per device:

```ts title="wdio.conf.ts"
export const config: WebdriverIO.Config = {
    // ...
    capabilities: [{
        platformName: 'Android',
        'mobilecli:udid': 'emulator-5554',
        'wdio:maxInstances': 1
    }, {
        platformName: 'iOS',
        'mobilecli:udid': '5B9D4A2E-6C3F-4E8A-9B1D-2F7C8E0A4D6B',
        'wdio:maxInstances': 1
    }]
}
```

## Apps

With `mobilecli:app`, the session installs the app on the device and starts it, so the test starts in the app. Without it, the session starts with whatever is on the screen of the device.

| Device | App file |
|---|---|
| Android device or emulator | `.apk` |
| iOS simulator | `.app` folder, or a `.zip` with the `.app` folder in it |
| iOS device | `.ipa` |

The value is a path on the machine where the mobilecli server runs. Use an absolute path: the server resolves a relative path from the folder it was started in.

```ts title="wdio.conf.ts"
import path from 'node:path'

export const config: WebdriverIO.Config = {
    // ...
    capabilities: [{
        platformName: 'Android',
        'mobilecli:app': path.resolve(import.meta.dirname, 'apps', 'android.wdio.native.app.v2.2.0.apk')
    }]
}
```

An app that is already installed is replaced and keeps its data. If the app can not be installed or started, the session does not start, and the error has the reason that mobilecli gives.

After the start, the session waits until the app is in the foreground. It checks every 100 ms, for 20 seconds by default. If the app is not in the foreground by then, the session does not start:

```
The app com.wdiodemoapp was started, but it was not in the foreground within 20000ms (in the foreground: com.android.launcher). Give it more time with "appLaunchTimeout" in the capability "mobilecli:options".
```

A real device can need more time than a simulator or an emulator:

```ts title="wdio.conf.ts"
export const config: WebdriverIO.Config = {
    // ...
    capabilities: [{
        platformName: 'iOS',
        'mobilecli:app': '/Users/me/apps/MyApp.ipa',
        'mobilecli:options': { appLaunchTimeout: 60000 }
    }]
}
```

On some Android devices mobilecli can not tell which app is in the foreground, although the app did start. The session then logs this warning and starts:

```
Could not check that com.wdiodemoapp is in the foreground, a known problem of mobilecli on some Android devices. The session goes on.
```

:::info
Installing, starting or stopping an app during a test is not supported yet. Start the app with `mobilecli:app`, and run tests that need to restart or switch apps with [Appium](/docs/mobile-testing/mobilecli#run-the-same-tests-with-appium).
:::

## Settings

The capability `mobilecli:options` changes how long the engine waits, how it reads the screen and how fast it types. Every setting is optional. All values are in milliseconds, except `maxSearchesPerScreen` and `typingFrequency`.

```ts title="wdio.conf.ts"
export const config: WebdriverIO.Config = {
    // ...
    capabilities: [{
        platformName: 'iOS',
        'mobilecli:options': {
            actionTimeout: 10000,
            installTimeout: 300000
        }
    }]
}
```

| Setting | Default | Description |
|---|---|---|
| `actionTimeout` | `waitforTimeout` (5000) | How long a command waits until it can use its element, see [Waiting and timeouts](/docs/mobile-testing/mobilecli/waiting). |
| `pollInterval` | `waitforInterval` (100) | How long a command waits between two reads of the screen while it waits for its element. |
| `stabilityDelay` | 50 | An element is tapped when two reads of the screen show it at the same place. This is the time between these two reads. |
| `stabilityWindow` | 1000 | How long a read of the screen counts as the first of these two reads. |
| `screenFreshTime` | 100 | How long a read of the screen is reused instead of a new one, as long as nothing was done on the screen. Finds and reads in a row then share one read, which makes a test faster. With `0`, every find and every command reads the screen itself. |
| `maxSearchesPerScreen` | 2 | How often a find can search for the same selector in one read of the screen. WebdriverIO searches a second time right after it waited for an element. |
| `focusTimeout` | 3000 | How long `addValue()` waits until the element that it tapped has the focus, before it types. |
| `typingFrequency` | what mobilecli picks: 60 when the keyboard is up | How fast `setValue()` and `addValue()` type on iOS, in characters per second, as `appium:maxTypingFrequency` of Appium. Faster than 60 can lose characters, depending on how the app is built, see [Type and clear](/docs/mobile-testing/mobilecli/writing-tests#type-and-clear). Only type faster when your tests show that the app keeps up. Type slower for an app that loses characters. Android sets the text without typing and ignores it, and so does a version of mobilecli that does not have it. |
| `keyboardTimeout` | 60000 | How long `hideKeyboard()` can take. |
| `installTimeout` | 190000 | How long installing the app of `mobilecli:app` can take. |
| `appLaunchTimeout` | 20000 | How long the session waits until the app of `mobilecli:app` is in the foreground, see [Apps](#apps). |

A setting that the engine does not know, or a value that is not a number of 0 or more, stops the session from starting. For `typingFrequency` the value has to be a whole number of 1 or more.

## Sessions

Mobilecli has no sessions. Starting a session connects to the server and to the device. Ending it only disconnects: the device, the app and the server keep running.

:::info
`browser.reloadSession()` and attaching to a running session are not supported yet.
:::
