WebdriverIO Mobilecli Service
=============================

> Start and stop the mobilecli server for the Mobilecli engine.

The [Mobilecli engine](https://webdriver.io/docs/mobile-testing/mobilecli) (`@wdio/mobilecli-driver`) runs your tests on Android and iOS through the server of [mobilecli](https://github.com/mobile-next/mobilecli). This service runs that server for you during a test run with the [WDIO testrunner](https://webdriver.io/docs/clioptions). You do not start `mobilecli server start` yourself, and you do not set `hostname` and `port`.

When the run starts, the service:

1. checks that `@wdio/mobilecli-driver` is installed and that `automationProtocol` is set to it
2. finds mobilecli in your project, or on the `PATH`
3. starts the mobilecli server on a free port, with its own mobilecli daemon for this run, and points your sessions to it
4. starts the emulators and simulators of your capabilities that are not running
5. installs the mobilecli agent on iOS devices, or updates it

When the run ends, it shuts down the emulators and simulators that it started, stops the server and the daemon, and removes the files of the daemon. It does the same when you stop the run with Ctrl+C.

**Beta:** the Mobilecli engine runs on local emulators, simulators and devices only. Support for device clouds is in progress.

## Installation

```sh
npm install --save-dev @wdio/mobilecli-service @wdio/mobilecli-driver mobilecli
```

Mobilecli is a separate tool with its own license ([FSL-1.1-ALv2](https://github.com/mobile-next/mobilecli/blob/main/LICENSE)). The service does not depend on it: you install it yourself, in your project as above, or globally with `npm install -g mobilecli`.

## Configuration

Add the service and set `automationProtocol` to the Mobilecli engine:

```ts title="wdio.conf.ts"
import path from 'node:path'

export const config: WebdriverIO.Config = {
    // ...
    automationProtocol: '@wdio/mobilecli-driver',
    services: ['mobilecli'],
    capabilities: [{
        platformName: 'Android',
        'mobilecli:udid': 'Pixel_8_API_35',
        'mobilecli:app': path.resolve(import.meta.dirname, 'apps', 'my-app.apk')
    }]
}
```

`'mobilecli:udid'` is an id from `mobilecli devices --include-offline`. For an emulator that is not running, that is the name of its AVD, and the service starts it. Without `'mobilecli:udid'`, exactly one device must be online. All capabilities are on the [Configuration](https://webdriver.io/docs/mobile-testing/mobilecli/configuration) page of the Mobilecli engine.

### automationProtocol

The service only works for sessions that run on `@wdio/mobilecli-driver`. When it finds capabilities that are meant for mobilecli, but `automationProtocol` is not set to the driver, it asks in the terminal:

```
The mobilecli service found 1 capability for mobilecli, but "automationProtocol" is not "@wdio/mobilecli-driver", so it would not run on the Mobilecli engine. Set it for this run? (Y/n)
```

With yes (or enter), the run uses the driver, and you can add `automationProtocol: '@wdio/mobilecli-driver'` to your config to skip the question next time. With no, the service does not start anything for these capabilities. In CI, or without a terminal, the service does not ask: the run stops with a message that says what to add to your config.

`automationProtocol` in a config applies to every capability in it. So when the run also has capabilities that are not for mobilecli, such as a `browserName` capability, the service does not ask: the run stops, and you put the capabilities for mobilecli in a config file of their own. In a multi-remote config, every instance can have its own `automationProtocol`.

A capability is meant for mobilecli when it has a `mobilecli:` capability, or when `automationProtocol` is not set and the capability has no `browserName` and no `appium:` capabilities. Capabilities for a device cloud (`bstack:options`, `sauce:options`, `tb:options`) are left alone.

If `@wdio/mobilecli-driver` is not installed, the run stops with the command to install it.

## Options

Pass the options as the second item of the service entry. To check them with TypeScript, use the exported type:

```ts title="wdio.conf.ts"
import type { MobilecliServiceOptions } from '@wdio/mobilecli-service'

export const config: WebdriverIO.Config = {
    // ...
    services: [['mobilecli', {
        headed: true,
        logPath: './logs'
    } satisfies MobilecliServiceOptions]]
}
```

### command

The mobilecli binary to start: a path, or a command on the `PATH`. Without it, the service takes mobilecli from your project (`node_modules`), and else from the `PATH`. From an npm package, the service starts the binary for your system directly, not the Node.js script around it.

Type: `string`

### args

The flags of `mobilecli server start`.

| Option | Type | Default | Description |
|---|---|---|---|
| `address` | `string` | `'127.0.0.1'` | The address the server listens on. Use `'0.0.0.0'` to reach the server from another machine. |
| `port` | `number` | `12000`, or a free port | The port of the server. Without it, the service takes 12000, or a free port if 12000 is in use. A port that you set must be free. |
| `cors` | `boolean` | `false` | Allow requests from web pages of other origins (`--cors`). |
| `verbose` | `boolean` | `false` | Log more of what mobilecli does (`--verbose`). |
| `insecureStorage` | `boolean` | `false` | Read the token of mobilecli from a plain file instead of the keyring of the system (`--insecure-storage`), for machines without a keyring. |

```js
services: [['mobilecli', { args: { port: 13000, verbose: true } }]]
```

The service sets `hostname` and `port` of your sessions to the server it starts. A `hostname` or `port` in a capability wins.

### logPath

A folder or file for the log of the mobilecli server. A folder gets `wdio-mobilecli.log`, and the log of the mobilecli daemon goes next to it as `wdio-mobilecli-daemon.log`. Without it, the service uses the `outputDir` of your config, and else writes the output of the server to the log of WebdriverIO at the debug level.

Type: `string`

### startTimeout

How long the server may take to start, in ms.

Type: `number`<br />
Default: `30000`

### isolateDaemon

Run mobilecli in its own folder for this run. Mobilecli keeps its devices, iOS tunnels and agents in a background process, the daemon, that all mobilecli commands of a user share. With its own folder, a mobilecli that you run yourself, or another test run, does not share that daemon with this run. The service stops the daemon and removes the folder when the run ends.

With `false`, the run uses the daemon of `MOBILECLI_HOME`, or of `~/.mobilecli`. The service then stops the daemon at the end only if it was not running before the run.

Type: `boolean`<br />
Default: `true`

### bootDevices

Start the emulator or simulator of `'mobilecli:udid'` if it is not running. A real device that is not connected stops the run with a message.

Type: `boolean`<br />
Default: `true`

### headed

Show the window of an emulator or simulator that the service starts.

Type: `boolean`<br />
Default: `false`

### shutdownDevices

Shut down the emulators and simulators that the service started when the run ends. Devices that were running before the run keep running.

Type: `boolean`<br />
Default: `true`

### installAgent

Install the mobilecli agent on the iOS devices of your capabilities before the run, or update it to the version of your mobilecli. Android devices need no agent.

Type: `boolean`<br />
Default: `true`

### provisioningProfile

The `.mobileprovision` file that mobilecli signs its agent with, needed to install the agent on a real iOS device. A relative path is relative to your config file.

Type: `string`

```js
services: [['mobilecli', { provisioningProfile: './certs/development.mobileprovision' }]]
```

## Systems

The service works the same on macOS, Linux and Windows. What you can test on comes from mobilecli:

| | macOS | Linux | Windows |
|---|---|---|---|
| Android emulators and devices | yes | yes | yes |
| iOS simulators | yes | no | no |
| Real iOS devices | yes | as mobilecli supports them | as mobilecli supports them |

Android needs the Android SDK with `adb`, iOS simulators need Xcode. On every system, the service stops the server and the daemon through mobilecli itself (`server.shutdown` and `mobilecli daemon stop`), and kills a process only if it does not stop.

## Troubleshooting

- `@wdio/mobilecli-driver is not installed`: install the driver next to the service.
- `mobilecli is not installed`: install mobilecli in your project, or set [`command`](#command) to the mobilecli binary.
- `mobilecli is installed in ..., but not its binary for ...`: your package manager skipped the optional dependency of mobilecli with the binary for your system. Install mobilecli again.
- `Port 12000 of "args.port" is in use`: another program uses the port. Leave `args.port` out to get a free port.
- `mobilecli does not know the device "..."`: the id in `'mobilecli:udid'` is not in `mobilecli devices --include-offline`. The message lists the devices that mobilecli knows.
- `The mobilecli agent is not installed on the real iOS device ...`: set [`provisioningProfile`](#provisioningprofile).
- The server log is in `wdio-mobilecli.log`, the daemon log in `wdio-mobilecli-daemon.log`, both in your `outputDir` or [`logPath`](#logpath).

For more information on WebdriverIO see the [homepage](https://webdriver.io).
