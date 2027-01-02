---
id: reference
title: Configuration Reference
description: "Look up every DevTools option for live mode and trace mode across the WebdriverIO, Selenium and Nightwatch adapters, with defaults."
---

All DevTools options at a glance, across the three adapters. Shared options have the same **names, types and defaults** on every adapter; where behaviour or availability differs, it's noted, and adapter-only options are listed separately. The Python adapter takes no options object; see the Python tabs on the [Selenium](/docs/devtools/selenium#configuration-options) page. For the full explanation of each trace option see the linked section on the [Trace Mode](/docs/devtools/wdio/trace-mode) page.

Pass options the way each adapter takes them:

- **WebdriverIO** — `services: [['devtools', { … }]]`
- **Selenium** — `DevTools.configure({ … })`
- **Nightwatch** — `globals: nightwatchDevtools({ … })`

## Mode & live-mode options

| Option | Type / values | Default | Notes |
|---|---|---|---|
| `mode` | `'live' \| 'trace' \| 'telemetry'` | `'live'` | `'live'` opens the DevTools UI dashboard; `'trace'` skips it and writes a portable artifact; `'telemetry'` writes only the artifacts manifest, for the OpenTelemetry push. The modes are mutually exclusive. |
| `port` | `number` | `3000` (a free port is used if it is taken) | Port the DevTools UI / backend binds to. Live mode only. |
| `hostname` | `string` | `'localhost'` | Hostname the server binds to. Live mode only. |
| `screencast` | `ScreencastOptions` | `{ enabled: false }` | Continuous session video (`.webm`). Live mode only — for trace mode use `video`. Includes `maxBufferFrames` (default `2000`), the cap on frames held in memory. See [Screencast](/docs/devtools/wdio/screencast). |
| `devtoolsCapabilities` | `Capabilities` | Chrome 1600×1200 | Capabilities used to open the DevTools UI window. WebdriverIO, live mode only. |
| `warmReruns` | `boolean` | `true` | Run the dashboard's reruns in a browser session kept open for each spec file. WebdriverIO, live mode only: Mocha and Jasmine with one capability on the local runner. See [Interactive Test Rerunning](/docs/devtools/wdio/interactive-test-rerunning). |
| `recordOrder` | `boolean` | `false` | Record the order in which each page saw its `fetch`/XHR answers, timers, animation frames and input events, and where each test command fell in it (one extra page call per command), kept with a preserved test and in trace files. Replay network then replays in that order. The Python adapter takes it as `record_order`. [Recording the order of page events](/docs/devtools/wdio/preserve-and-rerun#recording-the-order-of-page-events) |

## Masking options

Apply in live and trace mode alike. See [Password masking](/docs/devtools/dashboard#password-masking) for what is and is not covered.

| Option | Type / values | Default | Notes |
|---|---|---|---|
| `maskInputs` | `boolean` | `true` | Replace the value of password fields with `••••` in the replayed page, and redact what was typed into them and the values of `Authorization`, `Proxy-Authorization`, `Cookie` and `Set-Cookie` headers from command rows, network, console and the trace, live and trace mode alike. `false` turns both off ([see Password masking](/docs/devtools/dashboard#password-masking) and [Secret redaction](/docs/devtools/dashboard#secret-redaction)) |
| `maskSelectors` | `string[]` | `[]` | Also mask the text, value and text-bearing attributes of every element these CSS selectors match, and everything inside it, in the replayed page. |
| `secrets` | `Array<string \| { env: string }>` | `[]` | Values replaced by `••••` in everything the dashboard and the trace receive, on top of the typed passwords `maskInputs` redacts: command rows, console, network, DOM, sources. `{ env: 'NAME' }` reads the value from that variable at start; a value under 4 characters is ignored with a warning ([see Secret redaction](/docs/devtools/dashboard#secret-redaction)) |

## Trace-mode options

Only apply when `mode: 'trace'`.

| Option | Type / values | Default | Details |
|---|---|---|---|
| `traceFormat` | `'zip' \| 'ndjson-directory'` | `'zip'` | Single archive vs. an unpacked directory. [Output format](/docs/devtools/wdio/trace-mode#output-format--traceformat) |
| `traceGranularity` | `'session' \| 'spec' \| 'test'` | `'session'` | One trace per session / spec file / test. `'test'` is required for per-test screenshot/video and inline Allure attach. With `'spec'` or `'test'` the JavaScript adapters hold about two traces' worth in memory; `'session'` holds the whole session until it ends. [Trace granularity](/docs/devtools/wdio/trace-mode#trace-granularity--tracegranularity) |
| `tracePolicy` | `'on' \| 'retain-on-failure' \| 'retain-on-first-failure' \| 'on-first-retry' \| 'on-all-retries' \| 'retain-on-failure-and-retries'` | `'on'` | Which traces to keep. Pairs with `traceGranularity: 'test'`. [Retention](/docs/devtools/wdio/trace-mode#retention--tracepolicy) |
| `filmstrip` | `boolean` | `true` | Dense, continuous screencast into the trace for smooth scrubbing; `false` records one frame per action. Thinned at export to frames at least 100 ms apart, about 600 at most. Without CDP the recorder polls a screenshot, skipping a tick while the driver is busy. [Dense filmstrip](/docs/devtools/wdio/trace-mode#dense-filmstrip--filmstrip) |
| `traceResources` | `'styles' \| 'none'` | `'styles'` | Store the stylesheets and fonts the pages used, so the replay does not load them from the site; images always do. Capped at 1 MiB per resource and 8 MiB per archive. [Stylesheets and fonts](/docs/devtools/wdio/trace-mode#stylesheets-and-fonts-traceresources) |
| `screenshot` | `'off' \| 'on' \| 'only-on-failure'` | `'off'` | Per-test screenshot (needs `traceGranularity: 'test'`). Attached inline to Allure on WebdriverIO and Selenium; produce-only on Nightwatch. [Per-test screenshot & video](/docs/devtools/wdio/trace-mode#per-test-screenshot--video--screenshot--video) |
| `video` | `'off' \| <tracePolicy value>` | `'off'` | Per-test video slice (needs `traceGranularity: 'test'`; encoding needs `ffmpeg` on `PATH`). Attached inline to Allure on WebdriverIO and Selenium; produce-only on Nightwatch. [Per-test screenshot & video](/docs/devtools/wdio/trace-mode#per-test-screenshot--video--screenshot--video) |
| `emitArtifactsManifest` | `boolean` | `false` | Write `devtools-artifacts-<sessionId>.json`. Auto-enabled when an Allure reporter is detected (opt-in on Nightwatch). Telemetry mode always writes it; on WebdriverIO, `otel` forces it on. [Artifacts manifest](/docs/devtools/wdio/trace-mode#artifacts-manifest--emitartifactsmanifest) |
| `captureAssertions` | `boolean` | `true` | Capture `node:assert` (and framework `expect` matchers where supported) as trace actions. [Assertions](/docs/devtools/wdio/trace-mode#assertions--captureassertions) |

## WebdriverIO-only

| Option | Type / values | Default | Notes |
|---|---|---|---|
| `otel` | `{ artifactBaseUrl?: string; traceZips?: boolean; pushTimeoutMs?: number }` | - | Trace and telemetry modes; ignored with a warning in live mode. Forces the artifacts manifest on. Pushes the run's manifests to OpenTelemetry at the end of the run, via the optional peer `@wdio/opentelemetry`. `pushTimeoutMs` (default `30000`) bounds the wait. [OpenTelemetry](/docs/devtools/opentelemetry) |

## Selenium-only (JavaScript)

| Option | Type / values | Default | Notes |
|---|---|---|---|
| `openUi` | `boolean` | `true` | Open the dashboard window automatically. Set `false` for CI. |
| `headless` | `boolean` | `false` | Run the test browser headless (`--headless=old`). The dashboard window is unaffected. |
| `rerunCommand` | `string` | auto | Command template for a per-test rerun; `{{testName}}` is substituted. Derived from the runner's argv when omitted. |

## Nightwatch-only

| Option | Type / values | Default | Notes |
|---|---|---|---|
| `bidi` | `boolean` | `false` | Opt into WebDriver BiDi capture (console + JS exceptions + network). Requires `webSocketUrl: true` in capabilities. On WebdriverIO and Selenium, BiDi is auto-attached. See [Nightwatch → BiDi capture](/docs/devtools/nightwatch#bidi-capture-opt-in). |

## Per-adapter differences

Some trace capabilities degrade on certain adapters — see the [cross-framework support matrix](/docs/devtools/cross-framework) for the full picture. The notable ones:

- **Nightwatch retry-aware retention** — only `retain-on-failure` is reliable; other `tracePolicy` values degrade to it.
- **Nightwatch BDD `describe/it`** — `traceGranularity: 'test'` collapses to one session-scoped slice.
- **Nightwatch Allure attach** — per-test `screenshot`/`video` are produce-only (files + manifest), not attached inline.
