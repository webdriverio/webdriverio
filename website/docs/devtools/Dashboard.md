---
id: dashboard
title: The Dashboard
description: "Watch test runs live in the DevTools dashboard, rerun single tests or suites, and configure the dashboard window and backend."
---

The dashboard is the live-mode UI for watching and rerunning tests on your machine. It opens in an external browser window and streams the run as it happens. To keep a portable file for CI or sharing, use [Trace Mode](/docs/devtools/wdio/trace-mode) instead.

Live mode is the default (`mode: 'live'`), so running your WebdriverIO tests opens the dashboard.

## What the dashboard shows

- **Live browser preview.** The browser under test, as commands run.
- **Test progress.** Suites and tests update as they run.
- **Command execution.** Each action streams in as it starts. A wait is one row with its commands nested under it; see [Waits](/docs/devtools/wdio/trace-mode#waits). A running row shows "running" instead of a duration.
- **Navigation rows.** Each navigation row shows load, DOM-ready and response timings, resource counts, cookies and document info. The load time appears in the row summary.
- **Workbench tabs.** Actions, Metadata, Source, Log, Console, Network and Errors, with counts. Compare appears after a [Preserve & Rerun](/docs/devtools/wdio/preserve-and-rerun).

## Running and rerunning tests

Click the play button on a test or suite to rerun only that one. Click stop to end a running test. Reruns stream into the same dashboard window.

![Test Rerunner Demo](/img/devtools/test-rerunner.gif)

**Reruns reuse a browser.** The first rerun of a spec file opens a browser, and later reruns of that file reuse it. Before each reuse, DevTools closes extra windows, deletes cookies, clears the last origin's storage and opens `about:blank`. Pages can then load from the browser's cache. Set `warmReruns: false` to turn this off; see the [Reference](/docs/devtools/reference).

To compare a failed run with a rerun of it, use [Preserve & Rerun](/docs/devtools/wdio/preserve-and-rerun).

## Console logs

The Console tab shows browser console output: `console.log()`, `warn()`, `error()`, `info()` and `debug()`. It also shows WebdriverIO framework logs at the level set by `logLevel`. Each message is timestamped and appears beside the test steps.

```ts title="wdio.conf.ts"
export const config: WebdriverIO.Config = {
    // trace | debug | info | warn | error | silent
    logLevel: 'info',
    // ...
}
```

![Console Logs](/img/devtools/console-logs.gif)

## Metadata

The Metadata tab shows each browser session's capabilities: browser name and version, platform and the negotiated WebDriver capabilities. It also shows the session ID, base URL, viewport size, and the test's duration, status and timestamps. A session started by `browser.reloadSession()` keeps its own entry in the session dropdown.

![Metadata Demo](/img/devtools/metadata.gif)

## TestLens

Click a test or command to open its line in the **Source** tab. The suite tree lists suites, tests and scenarios, and each one links to its source location. The **Open in editor** link opens that line in VS Code.

![TestLens Demo](/img/devtools/testlens.gif)

## Network and screencasts

The Network tab lists each request, with its status and headers; see [Network Logs](/docs/devtools/wdio/network-logs). When screencasts are on, the recorded video appears in the dashboard; see [Session Screencast](/docs/devtools/wdio/screencast).

## Masking

Passwords are masked in the dashboard by default. To hide other values, such as API tokens, list them in `secrets`. See [Masking and Secret Redaction](/docs/devtools/masking).

## Configuring the dashboard window

The `port`, `hostname` and `devtoolsCapabilities` options control the DevTools UI server and the window it opens. See the [Configuration Reference](/docs/devtools/reference). The window opens alongside the first test, so tests do not wait for it. Commands sent before the window connects appear once it does.

## Running the backend on its own

The adapters start the dashboard server in-process, so you normally never touch it. The backend also ships as a standalone binary, for a dashboard that outlives one run, or for non-JavaScript tests such as the Python adapter; see [Selenium (Python)](/docs/devtools/selenium-python).

```bash
npx @wdio/devtools-backend
```

```
Usage: devtools-backend [options]

Options:
  --port <number>     Preferred port; a free one is chosen if it is taken
  --hostname <host>   Host to bind (default: localhost)
  -h, --help          Show this message
```

Both `--port 8080` and `--port=8080` are accepted. `--port` is a preference: if it is taken, the server binds a free port. Read the port it prints:

```
devtools-backend listening at http://localhost:3000
```

The Python adapter attaches to a running server when `DEVTOOLS_PORT` is set. The JavaScript adapters start their backend in-process; use their `port` option to choose the port.

A second binary, `show-trace`, opens a trace archive in the offline player. The same player runs at [trace.webdriver.io](https://trace.webdriver.io). See [Trace Player](/docs/devtools/trace-player).

## Limits

- Rerun browser reuse applies to Mocha and Jasmine with one capability on the local runner. Run all and Cucumber start a fresh process.
- A driver your config connects to (a `port`, a remote host or cloud credentials) keeps running after the session ends.
- A rerun that exits before reaching the kept browser, or crashes, ends that browser. The next rerun starts a fresh one.
- Watch mode (`wdio run wdio.conf.ts --watch`) reports each run after a spec change to the same dashboard, attached to the browser the last run left open.
