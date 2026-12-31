---
id: reference
title: Configuration Reference
description: "Look up every DevTools option for the WebdriverIO, Selenium and Nightwatch adapters, with types, defaults and the modes each applies to."
---

Every DevTools option, for every adapter, in one table. Check the **Adapters** column, then pass the option the way that adapter takes options:

- **WebdriverIO**: `services: [['devtools', { … }]]`
- **Selenium**: `DevTools.configure({ … })`
- **Nightwatch**: `globals: nightwatchDevtools({ … })`

"All JS" means WebdriverIO, Selenium and Nightwatch. The Python adapter takes no options object; its settings are command-line flags, listed on the [Selenium (Python)](/docs/devtools/selenium-python) page.

## Options

| Option | Adapters | Type | Default | Description |
|---|---|---|---|---|
| `mode` | All JS; Python (live, trace) | `'live' \| 'trace' \| 'telemetry'` | `'live'` | Live opens the dashboard. Trace writes an archive without a window. Telemetry writes only the artifacts manifest. |
| `port` | All JS | `number` | `3000` | Dashboard server port. A free port is used if 3000 is taken. Live mode only. |
| `hostname` | All JS | `string` | `'localhost'` | Host the dashboard server binds to. Live mode only. |
| `screencast` | All JS | `ScreencastOptions` | `{ enabled: false }` | Live-mode `.webm` recording of each session. Ignored in trace mode, which uses `filmstrip` and `video`. See [Screencast](/docs/devtools/wdio/screencast). |
| `devtoolsCapabilities` | WebdriverIO | `Capabilities` | Chrome 1600×1200 | Browser used for the dashboard window. Live mode only. |
| `warmReruns` | WebdriverIO | `boolean` | `true` | Dashboard reruns reuse one browser per spec file. Mocha and Jasmine with one capability on the local runner. See [Dashboard](/docs/devtools/dashboard#running-and-rerunning-tests). |
| `openUi` | Selenium | `boolean` | `true` | Open the dashboard window automatically. Set `false` in CI. |
| `headless` | Selenium | `boolean` | `false` | Run the test browser headless (`--headless=old`, Chrome only). The dashboard window is unaffected. |
| `rerunCommand` | Selenium | `string` | Derived from the runner's argv | Command template for per-test reruns. `{{testName}}` is replaced with the test name. |
| `recordOrder` | All JS; Python as `record_order` | `boolean` | `false` | Records page event order and each command's place in it, for replay in that order. One extra page call per command. See [Preserve and Rerun](/docs/devtools/wdio/preserve-and-rerun). |
| `maskInputs` | All JS | `boolean` | `true` | Masks password fields, typed passwords and credential headers in the replay, command rows, network, console and trace. See [Masking](/docs/devtools/masking). |
| `maskSelectors` | All JS | `string[]` | `[]` | Masks text and values of elements matching these CSS selectors, and their contents, in the replay. See [Masking](/docs/devtools/masking). |
| `secrets` | All JS | `Array<string \| { env: string }>` | `[]` | Values replaced by `••••` in the dashboard and trace. `{ env: 'NAME' }` reads one from a variable. Values under 4 characters are ignored. See [Masking](/docs/devtools/masking). |
| `traceFormat` | All JS | `'zip' \| 'ndjson-directory'` | `'zip'` | One archive, or an unpacked directory. Trace mode only. See [Trace Mode](/docs/devtools/wdio/trace-mode). |
| `traceGranularity` | All JS | `'session' \| 'spec' \| 'test'` | `'session'` | One trace per session, spec file or test. `'test'` is needed for per-test screenshot and video. Trace mode only. |
| `tracePolicy` | All JS | `'on' \| 'retain-on-failure' \| 'retain-on-first-failure' \| 'on-first-retry' \| 'on-all-retries' \| 'retain-on-failure-and-retries'` | `'on'` | Which traces to keep. Pairs with `traceGranularity: 'test'`. Retry-aware values degrade on some Nightwatch tests. |
| `filmstrip` | All JS | `boolean` | `true` | Dense screencast frames for smooth scrubbing in the player. `false` keeps one frame per action. Trace mode only. |
| `traceResources` | All JS | `'styles' \| 'none'` | `'styles'` | Stores the stylesheets and fonts pages used, so replays skip the site. Each resource is capped at 1 MiB, the archive at 8 MiB. |
| `screenshot` | All JS | `'off' \| 'on' \| 'only-on-failure'` | `'off'` | Per-test screenshot. Needs trace mode and `traceGranularity: 'test'`. Attached to Allure on WebdriverIO and Selenium only. |
| `video` | All JS | `'off' \| <tracePolicy value>` | `'off'` | Per-test video, kept by the given policy. Needs trace mode, `traceGranularity: 'test'` and `ffmpeg` on `PATH`. Allure attachment on WebdriverIO and Selenium only. |
| `emitArtifactsManifest` | All JS | `boolean` | Per mode, see [defaults](#emitartifactsmanifest-defaults) | Writes `devtools-artifacts-<sessionId>.json`, an index of produced artifacts for reporters and CI. |
| `captureAssertions` | All JS | `boolean` | `true` | Captures `node:assert` and framework `expect` matchers as trace action rows. `false` opts out. |
| `captureScreenshots` | Selenium | `boolean` | `true` | Takes a screenshot for every command row. `false` turns per-command screenshots off. |
| `otel` | WebdriverIO | `{ artifactBaseUrl?: string; traceZips?: boolean; pushTimeoutMs?: number }` | - | Pushes run manifests to OpenTelemetry at run end. Trace and telemetry modes only. Needs peer `@wdio/opentelemetry`. See [OpenTelemetry](/docs/devtools/opentelemetry). |
| `bidi` | Nightwatch | `boolean` | `false` | Opts into WebDriver BiDi console, JS exception and network capture. Needs `webSocketUrl: true`. See [BiDi capture](/docs/devtools/nightwatch#bidi-capture-opt-in). |
| `mcp` | All JS; Python (live) | `boolean` | `false` | Let an AI use the live dashboard over MCP: rerun, Preserve & Rerun, compare and stop. Connect through `npx -y -p @wdio/devtools-backend devtools-mcp` or the dashboard's `/mcp` URL. Live mode only. |

## emitArtifactsManifest defaults

| Adapter | Live mode | Trace mode | Telemetry mode |
|---|---|---|---|
| WebdriverIO | Ignored | On when an Allure reporter is configured. `otel` forces it on. | Always written |
| Selenium | Ignored | On when the `allure-js-commons` runtime is active | Always written |
| Nightwatch | Ignored | Off. Set `true` to opt in. | Always written |
| Python | No manifest | No manifest | Not available |

## Per-adapter differences

- **Nightwatch retention.** On `describe/it` and exports-object tests, `on-first-retry` and `on-all-retries` keep nothing, because only attempt 0 is recorded. Cucumber records each attempt. See [Nightwatch limits](/docs/devtools/cross-framework#nightwatch).
- **Nightwatch per-test slicing.** `traceGranularity: 'test'` gives one slice per file on `describe/it` and exports-object tests. Only Cucumber slices per scenario.
- **Nightwatch Allure.** `screenshot` and `video` write files and manifest entries, but do not attach to Allure.
- **WebdriverIO and Selenium BiDi.** BiDi capture attaches automatically when the browser supports it. Nightwatch needs `bidi: true`.
- **Python.** Live and trace modes only. It has no telemetry mode and writes no manifest.
