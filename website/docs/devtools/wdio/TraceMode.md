---
id: trace-mode
title: Trace Mode
description: "Capture headless trace artifacts with DevTools trace mode and configure format, granularity, retention, screenshots, video and assertions."
---

DevTools has three modes. **Live** opens the [dashboard](/docs/devtools/dashboard) while tests run. **Trace** writes portable trace artifacts without a UI, for CI, archives and AI agents. **Telemetry** writes the artifacts manifest. Pushing it to OpenTelemetry is the `otel` option or the `wdio-otel` CLI; see [OpenTelemetry](/docs/devtools/opentelemetry).

This page covers trace mode. A session runs in trace mode or live mode, not both.

## Enable

```ts
// wdio.conf.ts
services: [
  [
    'devtools',
    {
      mode: 'trace',
      traceFormat: 'zip' // optional; 'zip' (default) | 'ndjson-directory'
    }
  ]
]
```

WebdriverIO desktop sessions need WebDriver BiDi (Chrome 114+, Firefox 130+). WebdriverIO enables it automatically.

Trace files go into a `test-results/` folder. For WebdriverIO it sits under `outputDir` or `rootDir`. For Selenium and Nightwatch it sits next to the test file. Without either, it falls back to the config directory, then the current directory.

When a worker finishes, WebdriverIO prints the path of each trace it kept:

```text
DevTools trace saved to /path/to/project/test-results/trace-<sessionId>.zip
```

A trace that [`tracePolicy`](#retention--tracepolicy) drops is neither written nor printed.

Selenium JavaScript, [Selenium Python](/docs/devtools/selenium-python) and [Nightwatch](/docs/devtools/nightwatch) use the same artifacts, with their own enable syntax. Appium sessions are covered in [Mobile Testing](/docs/devtools/mobile).

## What's inside the artifact

| File | Contents |
|---|---|
| `trace.trace` | NDJSON action records (`before` / `after`), one per line, plus one frame per action. |
| `trace.network` | HAR-style network entries, one per line. Entries read from the page's Resource Timing buffer have `_source: "resource-timing"`. |
| `trace.mutations` | DOM mutation stream behind DOM time-travel. Omitted when nothing was captured. |
| `transcript.md` | Markdown summary of actions with timing, selectors and values. Written for people and LLMs. |
| `resources/page@<id>-<ts>.png` (or `.jpeg`) | Screenshot at each user-facing action. |
| `resources/page@<id>-<ts>-elements.json` | Interactable elements at that action. |
| `resources/page@<id>-<ts>-snapshot.txt` | Indented accessibility-tree snapshot. |
| `resources/<sha1>.png` (or `.jpeg`) | Dense filmstrip frames, content-addressed. |
| `resources/src@<sha1>.txt` | Captured test source for the Source tab. |
| `resources/<sha1>` | Network response bodies, and stored stylesheets and fonts. Content-addressed. |
| `page-resources.ndjson` | Index of stored stylesheets and fonts, one line per URL. Omitted when none were stored. |

### What counts as an action

Commands such as `url`, `click`, `setValue` and `submit` become action rows. Locator lookups and the internal clear that `setValue` issues are left out. Element and page reads, waits and assertions do appear.

### Which actions capture the page

Each action row carries a capture: a screenshot, the accessibility tree and the element list. A native app capture uses the page source instead. Reads, waits and assertions take no capture. Their rows show the last capture taken.

### Waits

A wait is one row, named after what it waits for. `Element.waitForExist` covers an element locator, `Element.waitForDisplayed` covers visibility, and `Browser.waitForFunction` covers any other condition. The row appears when the wait starts and updates when it ends. A timed-out wait is a failed row that shows the timeout.

Commands that a wait's condition issues nest under its row, one per distinct call. They stay collapsed unless the wait failed or is selected. A command that fails before the wait passes is a retried poll. It is shown neutral and kept out of the Errors tab. Under a timed-out wait, its error stays visible.

| Adapter | Waits shown as rows |
|---|---|
| WebdriverIO | `waitUntil` and the `waitFor*` family. |
| Nightwatch | `waitUntil` and `waitForElement*`. `waitForElement*` rows have no nested commands. |
| Selenium JavaScript | `driver.wait(...)`. `until.elementLocated` and `until.elementIsVisible` map to the element waits; other conditions map to `Browser.waitForFunction`. |
| Selenium Python | `WebDriverWait(...).until(...)` and `until_not(...)`, mapped as for Selenium JavaScript. |

## Output format — `traceFormat`

```ts
{
  mode: 'trace',
  traceFormat: 'zip' | 'ndjson-directory'  // default: 'zip'
}
```

- **`zip`** (default): one archive, `test-results/trace-<sessionId>.zip`.
- **`ndjson-directory`**: the same files unpacked into `test-results/trace-<sessionId>/`, for tools that read the NDJSON directly. Zip it to open it in the player.

To view a trace, see the [Trace Player](/docs/devtools/trace-player).

## Trace granularity — `traceGranularity`

```ts
{
  mode: 'trace',
  traceGranularity: 'session' | 'spec' | 'test' // default: 'session'
}
```

| Value | Output |
|---|---|
| `session` (default) | One trace per worker session: `test-results/trace-<sessionId>.zip`. |
| `spec` | One trace per spec file: `test-results/trace-<spec>-<hash>-<sessionId8>.zip`. |
| `test` | One trace per test, in its own folder: `test-results/<spec>-<title>-<browser>[-retry<N>]/trace.zip`. |

Retried attempts get a `-retry<N>` suffix, for example `test-results/login_e2e-logs-in-chrome-retry1/trace.zip`. Per-test traces pair best with a retention policy. To open a whole run, see [Opening a whole run](/docs/devtools/trace-player#opening-a-whole-run).

With `test` granularity, Nightwatch `describe`/`it` modules and exports-object modules get one trace slice per module, keyed to the first test. Only Cucumber gets one slice per scenario. Do not expect a per-test trace from those two interfaces.

## Retention — `tracePolicy`

```ts
{
  mode: 'trace',
  traceGranularity: 'test',
  tracePolicy: 'retain-on-failure' // default: 'on'
}
```

| Policy | Keeps the trace when |
|---|---|
| `'on'` (default) | Always. Every trace is written. |
| `'retain-on-failure'` | The final attempt failed. A retry that passed is not kept. |
| `'retain-on-first-failure'` | Attempt 0 failed, even if a later retry passed. |
| `'on-first-retry'` | The test was retried at least once. |
| `'on-all-retries'` | Any retried attempt exists. |
| `'retain-on-failure-and-retries'` | The final attempt failed, or the test was retried. |

A dropped trace is never written to disk. The retry-aware policies need per-attempt outcomes. If a runner does not report them, every policy except `retain-on-failure` acts as `retain-on-failure`. A run with no observed outcomes keeps its traces.

## Dense filmstrip — `filmstrip`

```ts
{
  mode: 'trace',
  filmstrip: false // default: true; one frame per action
}
```

By default the trace records a dense, continuous screencast, so the player scrubs smoothly. The dense frames sit alongside the per-action frames, so no DOM data is lost. Frames are at least 100 ms apart. The live buffer is capped by `screencast.maxBufferFrames` (default 2000).

## Stylesheets and fonts: `traceResources`

```ts
{
  mode: 'trace',
  traceResources: 'none' // 'styles' (default) | 'none'
}
```

By default the trace stores the stylesheets and fonts its pages used. The player replays the page from the archive, so it renders the same after the site changes. Images still load from the site. `'none'` stores nothing.

The stored size is capped at 1 MiB per resource and 8 MiB per archive. A resource past a cap replays from the site.

The Python adapter stores them too. Turn it off with `--devtools-trace-resources none`, the ini key `devtools_trace_resources = none`, `DEVTOOLS_TRACE_RESOURCES=none`, or `enable(trace_resources="none")`. It needs a backend at least as new as the adapter's pinned version.

## Per-test screenshot & video — `screenshot` / `video`

```ts
{
  mode: 'trace',
  traceGranularity: 'test',
  screenshot: 'only-on-failure', // 'off' (default) | 'on' | 'only-on-failure'
  video: 'retain-on-failure'     // 'off' (default) | any tracePolicy value
}
```

| Option | Values | Behavior |
|---|---|---|
| `screenshot` | `'off'` · `'on'` · `'only-on-failure'` | Writes a PNG after each test, or only after a failing one. |
| `video` | `'off'` · any `tracePolicy` value | Keeps each test's WebM slice under the same retention rules. Needs `ffmpeg` on `PATH`. |

Both need trace mode and `traceGranularity: 'test'`. At coarser granularities they do nothing. A non-`off` `video` starts the recorder by itself.

WebdriverIO and Selenium attach both to the Allure report inline. Nightwatch writes the files only. See [Allure Integration](/docs/devtools/allure).

`screencast.enabled` is the live-mode recording and is ignored in trace mode. Use `filmstrip` or `video` instead.

## Artifacts manifest — `emitArtifactsManifest`

```ts
{
  mode: 'trace',
  emitArtifactsManifest: true // default: off
}
```

The manifest is a `devtools-artifacts-<sessionId>.json` file next to the trace. CI and reporters read it to find every trace, screenshot and video, and each test's state.

- **Trace mode, WebdriverIO**: on when `@wdio/allure-reporter` is configured. The `otel` option forces it on.
- **Trace mode, Selenium JavaScript**: on when an Allure runtime is active.
- **Trace mode, Nightwatch**: off unless you set it. Nightwatch never detects Allure.
- **Telemetry mode**: always written. **Live mode** ignores it. The Python adapter writes no manifest.

Artifact paths are relative to the manifest's folder, so the folder can move. The attempt that decided a test has `final: true`. Without a `TRACEPARENT`, all attempts of one test share a trace id derived from `DEVTOOLS_RUN_ID`.

## Assertions — `captureAssertions`

```ts
{
  mode: 'trace',
  captureAssertions: false // default: true
}
```

Assertions appear as action rows. Passing ones render green, and failing ones render red with the error message.

- **`node:assert`** (JavaScript adapters) and Python's `assert`: `assert.<method>` rows.
- **WebdriverIO `expect`**: `expect.<matcher>` rows, passing or failing, with the expected value and the source location.
- **Nightwatch `browser.assert.*` and `browser.verify.*`**: `assert.<m>` and `verify.<m>` rows.

An assertion row names the element it checks, and the snapshot boxes that element. For a `node:assert` on a value, the element is the one read earlier in the same test. A page value such as the title names no element.

## Limits

- Retry-aware retention is verified end to end for WebdriverIO (Mocha and Cucumber) and Selenium (Mocha).
- On Nightwatch, `describe/it` and exports-object tests record only attempt 0, so `on-first-retry` and `on-all-retries` keep nothing. Cucumber records each attempt. See [Nightwatch limits](/docs/devtools/cross-framework#nightwatch).
- `filmstrip` on a non-Chrome browser polls screenshots, so it sends many `takeScreenshot` commands. Silence the reporter's step logging; see [Allure Integration](/docs/devtools/allure).
- The Python adapter has no polling recorder. On Chromium, frames are streamed from the browser. Command screenshots are the fallback only when no stream is pushed. It writes no artifacts manifest.
- Nightwatch video is not attached to Allure.
- Images, media and tracking-host resources always replay from the site. So do resources past the size caps, and cross-origin stylesheets whose server sends no CORS headers.
- The stored-resource reads happen in the page under test. Real-user-monitoring scripts can see them in Resource Timing.
- A native app has no document, so `traceResources` stores nothing.
- For what trace mode does not capture, see [Adapter Support and Limits](/docs/devtools/cross-framework#what-trace-mode-skips).
