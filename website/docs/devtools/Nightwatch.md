---
id: nightwatch
title: Nightwatch DevTools
description: "Add the DevTools debugging UI to a Nightwatch test suite without changing tests, and configure screencasts, BiDi capture and trace mode."
---

The Nightwatch adapter of [WebdriverIO DevTools](/docs/devtools) debugs Nightwatch.js tests without changing them. It gives a live dashboard, or replayable trace files that hold each step's screenshot, DOM, network requests and console. For a walkthrough of a failing test, see [Debug Nightwatch Tests](/docs/devtools/debug-nightwatch-tests). This page covers setup and Nightwatch-specific behaviour. Every option is in the [Configuration Reference](/docs/devtools/reference).

## Installation

```bash
npm install @wdio/nightwatch-devtools
```

Requires Node.js 22.23.4+, 24.22.1+ or 26.12.1+, and Nightwatch 3 or later. For Cucumber, `@cucumber/cucumber` must be installed in your project; the adapter uses your copy.

## Setup

### Standard Nightwatch (mocha-style)

```js
// nightwatch.conf.cjs
const nightwatchDevtools = require('@wdio/nightwatch-devtools').default

module.exports = {
  src_folders: ['tests'],

  test_settings: {
    default: {
      desiredCapabilities: {
        browserName: 'chrome',
        // Required for network request capture
        'goog:loggingPrefs': { performance: 'ALL' }
      },
      globals: nightwatchDevtools({ port: 3000 })
    }
  }
}
```

Run your tests as normal. The DevTools dashboard opens in a new browser window:

```bash
nightwatch
```

No changes to your test files are needed. In live mode, the run stays open after the tests finish. Close the DevTools window to end it, or press Ctrl+C to exit and leave the window open.

### Cucumber / BDD

Import `cucumberHooksPath` and pass it to the Cucumber `require` option. This registers the hooks that record each scenario and step. A pre-quit `After` hook flushes each scenario's trace while its browser session is still live.

```js
// nightwatch.conf.cjs
const nightwatchDevtools = require('@wdio/nightwatch-devtools').default
const { cucumberHooksPath } = require('@wdio/nightwatch-devtools')

module.exports = {
  src_folders: ['features/step_definitions'],

  test_runner: {
    type: 'cucumber',
    options: {
      feature_path: 'features',
      require: [cucumberHooksPath] // <-- register DevTools Cucumber hooks
    }
  },

  test_settings: {
    default: {
      desiredCapabilities: {
        browserName: 'chrome',
        'goog:loggingPrefs': { performance: 'ALL' }
      },
      globals: nightwatchDevtools({ port: 3000 })
    }
  }
}
```

Remote grids on https or behind basic authentication need no extra configuration. DevTools uses the `webdriver` connection settings that Nightwatch already has.

## Configuration

The adapter-only option:

| Option | Type | Default | Description |
|--------|------|---------|-------------|
| `bidi` | `boolean` | `false` | Opts into WebDriver BiDi capture. Needs `webSocketUrl: true` in capabilities. See [BiDi capture](#bidi-capture-opt-in). |

## Screencast

Nightwatch records the screencast by polling WebDriver screenshots, because it has no CDP connection. Enable it with `screencast`:

```js
globals: nightwatchDevtools({
  port: 3000,
  screencast: { enabled: true, pollIntervalMs: 200 }
})
```

`pollIntervalMs` (default `200`) sets the trade-off. A lower value gives smoother video and more WebDriver requests. A `browser.end()` in the middle of a run finishes the current recording and starts a new one for the next session. Browser support and output paths are on the [Screencast](/docs/devtools/wdio/screencast) page.

## BiDi capture (opt-in)

With `bidi: true`, the adapter captures console messages, JS exceptions and network requests through WebDriver BiDi. The browser capabilities must expose the BiDi channel:

```js
globals: nightwatchDevtools({ port: 3000, bidi: true })

desiredCapabilities: {
  browserName: 'chrome',
  webSocketUrl: true,
}
```

If `webSocketUrl` is missing or chromedriver lacks BiDi, the adapter logs a warning and falls back to the performance log. With BiDi attached, each request is listed once. The [Network Logs](/docs/devtools/wdio/network-logs) page covers the rows without BiDi.

Set `webSocketUrl: true` even without `bidi: true`. The page collector then loads at document start on every page, which keeps DOM time-travel accurate across navigations.

## Trace mode

Trace mode skips the dashboard window. At session end, the adapter writes a portable `trace-<sessionId>.zip` (or directory) into a `test-results/` folder beside the test. The artifact has the same shape as the WebdriverIO trace. The [Trace Mode](/docs/devtools/wdio/trace-mode) page describes its contents.

```js
globals: nightwatchDevtools({
  mode: 'trace',
  traceFormat: 'ndjson-directory'  // optional; default 'zip'
})
```

### Granularity and Cucumber

`traceGranularity` sets what one artifact covers: `'session'` (default), `'spec'` or `'test'`.

Nightwatch quits the browser after each Cucumber scenario. A `'session'` trace covers the whole run, with each scenario nested under its feature. Use `'test'` for Cucumber to get one zip per scenario. Retention policies key on this granularity.

```js
globals: nightwatchDevtools({
  mode: 'trace',
  traceGranularity: 'test'  // one trace per Cucumber scenario
})
```

For `describe/it` and exports-object files, `'test'` gives one slice per file. See [Limits](#limits).

### Opening a trace

Open a trace with the `show-trace` binary, which ships with `@wdio/nightwatch-devtools`:

```sh
npx show-trace test-results/trace-<sessionId>.zip
npx show-trace test-results/   # a folder of per-test zips, listed by test
```

The [Trace Player](/docs/devtools/trace-player) page covers the viewer. To open a trace without installing anything, use the [hosted player](/docs/devtools/trace-player).

## Mobile (Appium)

Appium sessions are captured in live and trace modes. Declare Appium under `selenium` with `use_appium: true`, `start_process: false` and `default_path_prefix: ''`. For a native app, set `browserName: null`. Otherwise Nightwatch fills in Firefox. Leave `bidi` off, because Appium serves no BiDi.

```js
// nightwatch.mobile.conf.cjs
const nightwatchDevtools = require('@wdio/nightwatch-devtools').default

module.exports = {
  selenium: {
    start_process: false,
    use_appium: true,
    host: '127.0.0.1',
    port: 4723,
    default_path_prefix: ''
  },
  test_settings: {
    default: {
      desiredCapabilities: {
        browserName: null,
        platformName: 'Android',
        'appium:automationName': 'UiAutomator2'
      },
      globals: nightwatchDevtools({ mode: 'trace', bidi: false })
    }
  }
}
```

A native app has no DOM. Its commands, screenshots and element data come from the platform's XML tree. A hybrid app's webview is captured as if it were native. Native app network needs `'appium:intercept': true` and the appium-interceptor plugin. See [Mobile Testing](/docs/devtools/mobile).

## Limits

Nightwatch-specific limits, including per-test slicing and retry-aware retention, are on [Adapter Support and Limits](/docs/devtools/cross-framework#nightwatch).
