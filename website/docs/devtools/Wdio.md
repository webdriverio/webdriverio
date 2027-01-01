---
id: wdio
title: WebdriverIO DevTools
description: "Install and configure the WebdriverIO DevTools service for DOM replay, screenshots, network and console capture, and screencasts."
---

The WebdriverIO DevTools service debugs WebdriverIO tests with a live dashboard, or with replayable trace files that hold each step's screenshot, DOM, network requests and console. Use it on your machine or in CI. For a failing-test walkthrough, see [Debug WebdriverIO Tests](/docs/devtools/debug-webdriverio-tests).

## Installation

```sh
npm install @wdio/devtools-service --save-dev
```

Requires Node.js 22.23.4+, 24.22.1+ or 26.12.1+, also with WebdriverIO v9.

## Usage

### Test runner

```ts
// wdio.conf.ts
export const config = {
  services: ['devtools'],
}
```

### Standalone

```ts
import { remote } from 'webdriverio'
import { setupForDevtools } from '@wdio/devtools-service'

const browser = await remote(setupForDevtools({
  capabilities: { browserName: 'chrome' }
}))
await browser.url('https://example.com')
await browser.deleteSession()
```

Page capture needs a WebDriver BiDi session (Chrome 114+, Firefox 130+), which WebdriverIO enables automatically. Appium sessions skip it. Set `'wdio:enforceWebDriverClassic': true` in the Appium capability block; see [Mobile Testing](/docs/devtools/mobile).

## Service options

The service takes the shared options in the [Configuration Reference](/docs/devtools/reference), plus these WebdriverIO-only options:

```ts
services: [['devtools', options]]
```

| Option | Type | Default | Description |
|---|---|---|---|
| `devtoolsCapabilities` | `Capabilities` | Chrome 1600x1200 | Browser used for the dashboard window. Live mode only. |
| `warmReruns` | `boolean` | `true` | Dashboard reruns reuse one browser per spec file. See [Dashboard](/docs/devtools/dashboard#running-and-rerunning-tests). |
| `otel` | `{ artifactBaseUrl?: string; traceZips?: boolean; pushTimeoutMs?: number }` | - | Pushes run manifests to OpenTelemetry at run end. Trace and telemetry modes only. |

## Test tree

The sidebar lists each spec's suites and tests as they run. For Cucumber, it lists each feature's scenarios and steps. The behaviour is the same on WebdriverIO 9 and 10.

- **Retries.** A retried test stays one row. It shows the final attempt's result and retry count. The failed attempt is still recorded for `tracePolicy`.
- **Cucumber hooks.** A failed hook shows as a failed row of its feature or scenario, with the error. Each failed hook has its own row, titled by position, such as `After #2`. Mocha and Jasmine hooks use the framework's own reporting.

## Runtime snapshot

`browser.getSnapshot()` returns the current page's accessibility tree as `text`, and an `elements` map from short refs (`e1`, `e2`) to selectors. It reads the live page, with no trace-mode overhead.

```ts
const { text, elements } = await browser.getSnapshot({ inViewportOnly: true })
```

Its locators are portable CSS or XPath, so they can differ from the WebdriverIO-dialect locators on the trace player's A11y tab.

## Getting started

1. Run your WebdriverIO tests.
2. The DevTools dashboard opens in a separate browser window.
3. Tests run with live browser preview, test progress and command execution.
4. Use the play buttons to rerun a test or suite after the run completes.
5. Click stop at any time to end the run.
6. Inspect actions, console logs, network and source code in the workbench tabs.

## Trace mode

Set `mode: 'trace'` to write a trace archive instead of opening the dashboard. The trace options and their behaviour are on the [Trace Mode](/docs/devtools/wdio/trace-mode) page.

## Trace player

Open a trace with `npx show-trace path/to/trace.zip`. The [Trace Player](/docs/devtools/trace-player) page covers the viewer.

## Allure reporting

With `@wdio/allure-reporter` in the config, trace artifacts attach to the Allure report automatically. See [Allure Integration](/docs/devtools/allure).

## OpenTelemetry

Set `otel` to push each test attempt as a span when the run ends. It needs the optional peer `@wdio/opentelemetry`.

```ts title="wdio.conf.ts"
services: [['devtools', {
  mode: 'trace',
  traceGranularity: 'test',
  otel: { artifactBaseUrl: 'https://bucket.example/traces/run-1', traceZips: true }
}]]
```

The collector settings and replay links are on the [OpenTelemetry](/docs/devtools/opentelemetry) page.
