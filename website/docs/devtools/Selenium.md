---
id: selenium
title: Selenium DevTools
description: "Add the DevTools debugging UI to Selenium WebDriver tests in JavaScript or Python with any test runner, and enable trace mode."
---

import Tabs from '@theme/Tabs';
import TabItem from '@theme/TabItem';

Selenium WebDriver adapter for [WebdriverIO DevTools](https://github.com/webdriverio/devtools), for debugging Selenium tests in **JavaScript** or **Python** with any test runner: a live dashboard and replayable trace files with each step's screenshot, page, network requests and console.

JavaScript works with **Mocha**, **Jest**, **Cucumber**, or a plain script - the plugin auto-detects the runner and wires test boundaries accordingly. Python works with **pytest** or a plain script, and under pytest needs no changes to your test files at all.

Pick your language in the tabs below; the choice follows you down the page.

## Installation

<Tabs groupId="devtools-language">
<TabItem value="node" label="JavaScript" default>

```bash
npm install @wdio/selenium-devtools
```

Requires Node.js 22.23.4+, 24.22.1+ or 26.12.1+ and `selenium-webdriver` 4.8 or later. Encoding a screencast `.webm` needs `ffmpeg` on `PATH`.

</TabItem>
<TabItem value="python" label="Python">

```bash
pip install selenium-devtools-py
```

**Requires Python 3.10+ and `selenium>=4.44`.** Both are declared in the package metadata, so pip enforces them rather than leaving you to find an empty Network tab at runtime. Network capture subscribes through the public BiDi event API that selenium regenerated in 4.44; the private connection it replaced was removed in the same release, and 4.44 is what sets the Python floor.

Then install the backend, once:

```bash
selenium-devtools install-backend
```

pip cannot do this for you: a wheel has no install hook, and the backend is a Node package. Skip it and runs still work, falling back to fetching `@wdio/devtools-backend` with `npx` on first use. That fallback costs a registry round trip on every run and fails mid-session if a proxy declines the package. `selenium-devtools backend-path` says whether the backend is installed, `install-backend --force` reinstalls a broken one, and `uninstall-backend` removes it. The install goes under `$XDG_CACHE_HOME` (default `~/.cache`).

A `chromedriver` on `PATH` that does not match your Chrome breaks every Selenium run; with none on `PATH`, Selenium Manager resolves a matching one.

</TabItem>
</Tabs>

## Setup

<Tabs groupId="devtools-language">
<TabItem value="node" label="JavaScript" default>

The minimum is one import, `import '@wdio/selenium-devtools'`, in your test file. Under Mocha, Jest and Cucumber nothing else is needed; `DevTools.configure(...)` is optional and only changes defaults.

Each block below is a **complete, copy-paste-ready example** including the `DevTools.configure(...)` call. Pick the runner you use, drop the snippet into your project, and run it.

### Mocha

```js
// tests/example.test.js
import { strict as assert } from 'node:assert'
import { Builder, By, until } from 'selenium-webdriver'
import { DevTools } from '@wdio/selenium-devtools'

DevTools.configure({
  screencast: { enabled: true, quality: 70, maxWidth: 1280, maxHeight: 720 }
})

describe('smoke test', function () {
  let driver

  before(async function () {
    driver = await new Builder().forBrowser('chrome').build()
  })

  after(async function () {
    if (driver) {
      await driver.quit()
    }
  })

  it('loads the login page and reads the heading', async function () {
    await driver.get('https://the-internet.herokuapp.com/login')
    const heading = await driver.wait(until.elementLocated(By.css('h2')), 10000)
    assert.equal(await heading.getText(), 'Login Page')
  })
})
```

Run it:

```bash
mocha --timeout 60000 tests/example.test.js
```

> Alternative: skip the per-file import and use `mocha --require @wdio/selenium-devtools` to load the plugin once for the whole run. You still need a one-time `DevTools.configure(...)` call somewhere if you want non-default options.

### Jest

```js
// test/example.js
import { DevTools } from '@wdio/selenium-devtools'
import { Builder, By, until } from 'selenium-webdriver'

DevTools.configure({
  screencast: { enabled: true, quality: 70, maxWidth: 1280, maxHeight: 720 }
})

describe('login flow', () => {
  let driver

  beforeEach(async () => {
    driver = await new Builder().forBrowser('chrome').build()
  }, 60000)

  afterEach(async () => {
    if (driver) {
      await driver.quit()
    }
  })

  test('logs in with valid credentials', async () => {
    await driver.get('https://the-internet.herokuapp.com/login')
    await driver.findElement(By.id('username')).sendKeys('tomsmith')
    await driver.findElement(By.id('password')).sendKeys('SuperSecretPassword!')
    await driver.findElement(By.css('button[type="submit"]')).click()

    await driver.wait(until.urlContains('/secure'), 10000)
    const flash = await driver.findElement(By.id('flash'))
    expect(await flash.getText()).toMatch(/You logged into a secure area/i)
  }, 60000)
})
```

`jest.config.json`:

```json
{
  "testEnvironment": "node",
  "testMatch": ["<rootDir>/test/example.js"],
  "testTimeout": 60000,
  "transform": {}
}
```

Run it (ESM needs the experimental flag):

```bash
NODE_OPTIONS=--experimental-vm-modules jest --config jest.config.json
```

### Cucumber

Cucumber's split layout means three small files - one to load the plugin, one for World/hooks, and one for step definitions.

`features/support/setup.js` - load the plugin and configure once:

```js
import { DevTools } from '@wdio/selenium-devtools'

DevTools.configure({
  screencast: { enabled: true, quality: 70, maxWidth: 1280, maxHeight: 720 }
})
```

`features/support/world.js` - driver lifecycle:

```js
import {
  setWorldConstructor,
  World,
  Before,
  After,
  setDefaultTimeout
} from '@cucumber/cucumber'
import { Builder } from 'selenium-webdriver'

setDefaultTimeout(60000)

class CustomWorld extends World {
  constructor (options) {
    super(options)
    this.driver = null
  }
}

setWorldConstructor(CustomWorld)

Before(async function () {
  this.driver = await new Builder().forBrowser('chrome').build()
})

After(async function () {
  if (this.driver) {
    await this.driver.quit()
    this.driver = null
  }
})
```

`cucumber.json` - wire the setup file in **first** so the plugin patches Selenium before any step runs:

```json
{
  "default": {
    "import": [
      "features/support/setup.js",
      "features/support/world.js",
      "features/support/steps.js"
    ],
    "paths": ["features/*.feature"],
    "format": ["progress"]
  }
}
```

Run it:

```bash
cucumber-js --config cucumber.json
```

### Parallel runs

The workers of one run (Mocha and Cucumber `--parallel`, Jest, Vitest) find each other by the runner that started them, so they share one dashboard, with nothing to configure. It stays open when the workers end.

### Plain Node script (no test runner)

If you run `node tests/google.test.js` directly there's no runner for the plugin to auto-hook. By default you get a single "Selenium Session" test in the dashboard, standing for the whole script: when the script ends it is closed as passed (or keeps the state it already had) and its suite is finalized, so the dashboard shows the run as finished. A script that quits its driver and builds another is still that one test. To get a named test boundary, call `DevTools.startTest` / `endTest` around your work; a test opened with `startTest` is closed by your own `endTest`, not at script end:

```js
// tests/google.test.js
import { DevTools } from '@wdio/selenium-devtools'
import { Builder, By, until, Key } from 'selenium-webdriver'

DevTools.configure({
  screencast: { enabled: true, quality: 70, maxWidth: 1280, maxHeight: 720 },
  headless: false
})

async function run () {
  DevTools.startTest('search Google for Selenium')   // optional - names the test row

  const driver = await new Builder().forBrowser('chrome').build()
  try {
    await driver.get('https://www.google.com')
    const searchBox = await driver.findElement(By.name('q'))
    await searchBox.sendKeys('Selenium WebDriver JavaScript', Key.ENTER)
    await driver.wait(until.titleContains('Selenium'), 10000)
    DevTools.endTest('passed')
  } catch (err) {
    DevTools.endTest('failed')
    throw err
  } finally {
    await driver.quit()
  }
}

run()
```

```bash
node tests/google.test.js
```

> Only use `startTest` / `endTest` for plain Node scripts. Under Mocha / Jest / Cucumber the plugin already knows when each test starts and ends - calling these manually would create duplicate rows.

</TabItem>
<TabItem value="python" label="Python">

### pytest

Nothing goes in your test files - the plugin is auto-discovered, and a flag turns it on for the run:

```bash
pytest --devtools tests/              # live dashboard
pytest --devtools-trace tests/        # write a trace archive instead (implies --devtools)
```

Or commit the choice, so nobody has to remember the flag:

```toml title="pyproject.toml"
[tool.pytest.ini_options]
devtools = true
# devtools_trace = true                          # trace archive instead of a dashboard
# devtools_trace_granularity = "test"            # ... one archive per test
# devtools_trace_policy = "retain-on-failure"    # ... keeping only what failed
```

A `pytest.ini` with a `[pytest]` section takes the same keys. The two trace settings are covered under [How many archives, and which ones to keep](#how-many-archives-and-which-ones-to-keep).

Capture is always opt-in - installing the package must never change how an existing suite behaves. All that differs is *how* you say yes:

| How you opt in | Scope |
|---|---|
| `--devtools` / `--devtools-trace` | this run |
| `devtools` / `devtools_trace` in `[tool.pytest.ini_options]` | this project |
| `DEVTOOLS_ENABLE=1` (or `DEVTOOLS_PORT=<n>`, which also attaches to a dashboard already running) | this shell - for CI |

Highest wins: CLI, then ini, then environment. `pytest -o devtools=false` turns a project default off for a single run, which is why there is no `--no-devtools`. `DEVTOOLS_TRACE=1` picks trace mode but does **not** switch capture on by itself, so exporting it for your own scripts never captures a pytest run you did not ask for.

In live mode the dashboard opens in a dedicated browser window and **stays open after the run** so you can inspect what happened; close it (or `Ctrl-C`) to finish. Two kinds of run stay uncaptured even when you opt in: `--collect-only`, where nothing executes, and a run that collected no tests - a mistyped path would otherwise park your terminal on an empty dashboard.

### Plain Python script (no test runner)

Two lines around your existing Selenium code:

```python title="login.py"
import selenium_devtools as devtools
from selenium import webdriver

devtools.enable()                     # open the dashboard, capture every command
# devtools.enable(trace=True)         # or: write a trace.zip and open no window

driver = webdriver.Chrome()
driver.get('https://the-internet.herokuapp.com/login')
driver.find_element('id', 'username').send_keys('tomsmith')
driver.quit()

devtools.wait_for_dashboard_close()   # keep the UI up to inspect (no-op when no window is open)
devtools.disable()
```

If the backend cannot be launched or reached, `enable()` logs a warning and returns `None`. Capture is skipped and your tests still run - a missing dashboard never fails a suite.

### Parallel runs (`pytest -n`)

**pytest-xdist works with no extra configuration.** Every process reporting into one run has to agree on a run id, or the backend treats each connect as a new run and wipes what the previous one captured. With xdist they do agree: the plugin loads in the **controller** as well, and enabling capture there resolves the id before xdist spawns any worker - workers are child processes, so they inherit it.

In trace mode each worker writes its own archives and prints their paths.

What genuinely reads as separate runs: two independent `pytest` invocations, or a worker started without the environment. Export `DEVTOOLS_RUN_ID` yourself to join such processes into one run.

### Run controls (Run, Rerun, Run-all)

All three work under pytest and for a plain script. A rerun is not a message to the running process: the backend spawns a fresh one from a command the adapter publishes at startup, and a control it cannot service stays disabled with a reason.

- Under pytest each control selects its row by **nodeid** (`file.py`, `file.py::Class`, `file.py::Class::test`), using the interpreter that ran your tests. For a plain script all three relaunch the script.
- Options that narrow a run are dropped from a targeted rerun: `-k`, `-m`, `--deselect`, `--lf`/`--ff`/`--sw`, and `-n`/`--dist`. A surviving filter could only narrow the named test to nothing, which pytest reports as a clean exit.
- The rerun spawns in pytest's **rootdir**, and positional paths in the Run-all command are made absolute. An option carrying a *relative* path (`-c`, `--junitxml`) resolves against rootdir on a rerun.
- A rerun reports into **the dashboard you pressed the button in** and opens no second window. Run-all keeps your original invocation even after a targeted rerun.

Two limits: a dashboard that was already running when you connected keeps the directory it was started in, and under `pytest -n` the dashboard's state belongs to whichever worker connected last.

### Preserve & Rerun

A failed row carries a second button beside Rerun. It snapshots the attempt, reruns the test, and the **Compare** tab diffs the two: commands, console and network side by side. The snapshot is taken before the rerun starts; preserving after a new run has connected is refused (HTTP 409). A plain Rerun drops every baseline, so the Compare tab disappears after an ordinary rerun.

</TabItem>
</Tabs>

## Configuration Options

<Tabs groupId="devtools-language">
<TabItem value="node" label="JavaScript" default>

| Option | Type | Default | Description |
|--------|------|---------|-------------|
| `port` | `number` | `3000` | Port for the DevTools backend server. Auto-incremented if already in use. |
| `hostname` | `string` | `'localhost'` | Hostname the backend server binds to. |
| `openUi` | `boolean` | `true` | Auto-open the DevTools UI in a new Chrome window. Set `false` for CI. |
| `captureScreenshots` | `boolean` | `true` | Capture a screenshot after every successful WebDriver command. Live mode only. |
| `headless` | `boolean` | `false` | Run the **test** browser headless (injects `--headless=old`). The DevTools UI window is unaffected. |
| `screencast` | `ScreencastOptions` | `{ enabled: false }` | Per-session `.webm` video recording. Options match the [WebdriverIO Screencast](/docs/devtools/wdio/screencast) page. |
| `rerunCommand` | `string` | auto | Command template for per-test rerun. `{{testName}}` is substituted. Auto-derived from runner argv if omitted. |
| `mode` | `'live' \| 'trace'` | `'live'` | `live` opens the DevTools UI; `trace` skips it and writes a portable artifact instead. See [Trace Mode](/docs/devtools/wdio/trace-mode). Overrides `openUi`. |
| `traceFormat` | `'zip' \| 'ndjson-directory'` | `'zip'` | Trace artifact layout. Only applies when `mode: 'trace'`. |
| `traceGranularity` | `'session' \| 'spec' \| 'test'` | `'session'` | One trace per session / spec file / test. `'test'` writes each to `test-results/<spec>-<title>-<browser>[-retryN]/trace.zip`. Only applies when `mode: 'trace'`. See [Trace Mode](/docs/devtools/wdio/trace-mode#trace-granularity--tracegranularity). |
| `tracePolicy` | `'on' \| 'retain-on-failure' \| 'retain-on-first-failure' \| 'on-first-retry' \| 'on-all-retries' \| 'retain-on-failure-and-retries'` | `'on'` | Which traces to keep. Pairs with `traceGranularity: 'test'`. Only applies when `mode: 'trace'`. |
| `filmstrip` | `boolean` | `true` | Record a dense, continuous screencast into the trace for frame-by-frame scrubbing in the player. Only applies when `mode: 'trace'`. The polling recorder skips a tick while a command or a per-action capture holds the driver (once the newest frame is three intervals old it polls anyway, so the longest gap is about three intervals plus one screenshot; never during a click, typing or a capture), and keeps each per-action capture's screenshot as a frame, so its polls do not queue in front of the test. |
| `traceResources` | `'styles' \| 'none'` | `'styles'` | Store the stylesheets and fonts the pages used, so the player replays them from the archive rather than the site; `'none'` stores nothing. Images always replay from the site. Only applies when `mode: 'trace'`. See [Trace Mode](/docs/devtools/wdio/trace-mode#stylesheets-and-fonts-traceresources). |
| `screenshot` | `'off' \| 'on' \| 'only-on-failure'` | `'off'` | Trace mode + `traceGranularity: 'test'`. Per-test screenshot, attached inline to Allure (`image/png`) via `allure-js-commons` when an Allure runner adapter is active. |
| `video` | `'off' \| TraceRetentionPolicy` | `'off'` | Trace mode + `traceGranularity: 'test'`. Per-test screencast video, retained per the given policy, attached inline to Allure (`video/webm`) via `allure-js-commons` when an Allure runner adapter is active. |
| `emitArtifactsManifest` | `boolean` | auto | Write the `devtools-artifacts-<sessionId>.json` manifest — the generic index reporters/CI consume to discover produced artifacts — next to the trace. Off by default; **auto-enables** when an `allure-js-commons` runtime is active. Trace mode only. |
| `captureAssertions` | `boolean` | `true` | Capture `node:assert`, jest `expect` and chai assertions (passing and failing) as trace action rows. See [Assertions](#assertions). Set `false` to opt out. |
| `recordOrder` | `boolean` | `false` | Record the order in which each page saw its `fetch`/XHR answers, timers, animation frames and input events, and where each command fell in it (one extra page call per command), kept with a preserved test and in trace files. Replay network then replays in that order. See [Recording the order of page events](/docs/devtools/wdio/preserve-and-rerun#recording-the-order-of-page-events). |
| `parallel` | `number` | `3` | How many suites **Run failed** and **Run all** in the dashboard run at once with its Parallel switch on. `1` runs them one after the other and hides the switch. Not set, a phone runs one at a time. |
| `watch` | `boolean` | `true` | Live mode. After a rerun from the dashboard, each save of a source file runs it again. `false` turns this off. |
| `maskInputs` | `boolean` | `true` | Replace the value of password fields with `••••` in the replayed page, and redact what was typed into them and the values of `Authorization`, `Proxy-Authorization`, `Cookie` and `Set-Cookie` headers from command rows, network, console and the trace, live and trace mode alike. `false` turns both off ([see Password masking](/docs/devtools/dashboard#password-masking) and [Secret redaction](/docs/devtools/dashboard#secret-redaction)) |
| `maskSelectors` | `string[]` | `[]` | Also mask the text and value of every element these CSS selectors match, and everything inside it, in the replayed page. |
| `secrets` | `Array<string \| { env: string }>` | `[]` | Values replaced by `••••` in everything the dashboard and the trace receive, on top of the typed passwords `maskInputs` redacts: command rows, console, network, DOM, sources. `{ env: 'NAME' }` reads the value from that variable at start; a value under 4 characters is ignored with a warning ([see Secret redaction](/docs/devtools/dashboard#secret-redaction)) |

```js
DevTools.configure({
  port: 3000,
  hostname: 'localhost',
  headless: false,
  openUi: true
})
```

> `port` and `hostname` only take effect before the backend starts, which happens when the first driver is built, so call `DevTools.configure(...)` before that; a later call ignores them with a warning. A rerun keeps its parent's backend whatever they say.

> **For CI**, set both `headless: true` (hide the test browser) and `openUi: false` (don't try to open the dashboard window - CI environments have no display). The backend keeps running on the configured port so you can still open the UI later if needed.

### Assertions

Passing and failing assertions appear as rows in the Actions list and the trace, and failures reach the Errors tab:

- **`node:assert`:** `assert.equal(actual, expected)` is an `assert.equal` row carrying **expected** and **actual**.
- **jest's global `expect`:** each matcher call is a row named after the call, such as `expect.toBe`, `expect.not.toBe` or `expect.resolves.toEqual`. A failing row carries jest's message and the values the matcher compared. An `expect` a spec imports (`import { expect } from '@jest/globals'`) is its own and is not captured.
- **chai:** `expect(x).to.equal(y)` and `x.should.equal(y)` are `expect.equal` rows (`expect.not.equal` when negated), and `assert.equal(a, b)` is an `assert.equal` row. The copy of chai your specs resolve is captured; a chai plugin registered after the adapter loads is not.

An assertion on a value read from the page names the element it was read from, so selecting the row boxes that element: `expect(await heading.getText()).toBe('Secure Area')` carries the locator `heading` was found by. jest's and chai's own errors and output are unchanged.

</TabItem>
<TabItem value="python" label="Python">

There is no options object - nothing devtools-specific has to appear in your test code. Under pytest you configure the adapter the way you configure pytest; a script passes keyword arguments to `enable()`; anything without a flag is an environment variable.

| pytest flag | `[tool.pytest.ini_options]` | Effect |
|---|---|---|
| `--devtools` | `devtools = true` | Capture this run and open the dashboard. |
| `--devtools-trace` | `devtools_trace = true` | Capture this run and write a trace archive instead of opening a dashboard. Implies `--devtools`. |
| `--devtools-trace-resources <styles\|none>` | `devtools_trace_resources = none` | Trace mode: store the stylesheets and fonts the pages used (`styles`, the default) or nothing (`none`). See [Stylesheets and fonts](/docs/devtools/wdio/trace-mode#stylesheets-and-fonts-traceresources). |
| `--devtools-trace-granularity <session\|test>` | `devtools_trace_granularity = test` | One archive for the whole run (`session`, the default) or one per test. Implies `--devtools-trace`, unless an explicit `devtools_trace` value outranks it (see [the precedence table](#how-many-archives-and-which-ones-to-keep)). |
| `--devtools-trace-policy <policy>` | `devtools_trace_policy = "retain-on-failure"` | Which archives are worth keeping. Implies `--devtools-trace` in the same way. See [How many archives, and which ones to keep](#how-many-archives-and-which-ones-to-keep). |
| `--devtools-no-mask-inputs` | `devtools_mask_inputs = false` | Record password fields as typed in the replayed page, and stop redacting typed passwords and credential headers from what the adapter sends. See [Password masking](/docs/devtools/dashboard#password-masking). |
| `--devtools-mask-selector <css>` (repeatable) | `devtools_mask_selectors` (one per line) | Also mask the text and value of every element the selector matches in the replayed page. |
| `--devtools-record-order` | `devtools_record_order = true` | Record the order of each page's answers, timers, frames and input events and place each command in it, so Replay network replays in that order. Also `record_order=True` in `enable()` and `DEVTOOLS_RECORD_ORDER=1`. See [Recording the order of page events](/docs/devtools/wdio/preserve-and-rerun#recording-the-order-of-page-events). |
| `--devtools-parallel <n>` | `devtools_parallel = 3` | How many suites **Run failed** and **Run all** in the dashboard run at once with its Parallel switch on, in several pytest processes (pytest-xdist is not needed; where a run uses it, **Run all** gives its `-n` this number). `1` runs them one after the other and hides the switch. Also `parallel=3` in `enable()` and `DEVTOOLS_PARALLEL=3`. Not set, a phone runs one at a time. |
| `--devtools-no-watch` | `devtools_watch = false` | Turn Watch off: a save no longer runs what the dashboard reran last again |
| `--devtools-secret <value>` (repeatable) | | Redact this value from everything the adapter sends, from the start of the run. It is dropped from the Run-all and rerun commands the dashboard holds, so a dashboard rerun does not redact it; prefer `--devtools-secret-env`. See [Secret redaction](/docs/devtools/dashboard#secret-redaction). |
| `--devtools-secret-env <NAME>` (repeatable) | `devtools_secret_envs` (variable names, one per line) | Redact the value of this environment variable, read at start; a rerun inherits it. `DEVTOOLS_SECRET_ENVS=NAME1,NAME2` does the same. |

Highest wins: CLI, then ini, then the environment below. `pytest -o devtools=false` turns a project default off for one run, and `pytest -o devtools_trace_policy=on` does the same for any of the others.

| Variable | Effect |
|---|---|
| `DEVTOOLS_ENABLE=1` | Turn capture on, when no flag or ini option already did. |
| `DEVTOOLS_PORT=<n>` | Attach to a dashboard already listening on this port; also opts in. |
| `DEVTOOLS_HOST=<host>` | Host the dashboard is reached on (default `localhost`). |
| `DEVTOOLS_TRACE=1` | Write a trace archive instead of opening a dashboard. Selects the mode for a plain script; under pytest it does not opt the run in by itself. |
| `DEVTOOLS_TRACE_GRANULARITY=<session\|test>` | Trace mode: one archive for the whole run, or one per test. Ambient, so it never selects trace mode by itself - pair it with `DEVTOOLS_TRACE=1`. |
| `DEVTOOLS_TRACE_RESOURCES=none` | Trace mode: store no stylesheets or fonts in the archive. |
| `DEVTOOLS_TRACE_POLICY=<policy>` | Trace mode: which archives are worth keeping. Ambient, so it never selects trace mode by itself - pair it with `DEVTOOLS_TRACE=1`. |
| `DEVTOOLS_FILMSTRIP=0` | Trace mode: leave the dense filmstrip out of the archive. |
| `DEVTOOLS_A11Y=0` | Trace mode: skip the per-action A11y tree and element rects. |
| `DEVTOOLS_MASK_INPUTS=0` | Record password fields as typed in the replayed page, and stop redacting typed passwords and credential headers from what the adapter sends. |
| `DEVTOOLS_SECRET_ENVS=NAME1,NAME2` | Redact the values of these environment variables, read at start, from everything the adapter sends. |
| `DEVTOOLS_MASK_SELECTORS=.a,.b` | Comma-separated CSS selectors whose matches are also masked in the replayed page. |
| `DEVTOOLS_OPEN=0` | Do not open the dashboard window (CI). |
| `DEVTOOLS_BIDI=0` | Disable BiDi, and with it console and network capture. |
| `DEVTOOLS_RUN_ID=<id>` | Join several processes into one run. |
| `DEVTOOLS_BACKEND_CMD=<cmd>` | Start the backend with an explicit command instead of the resolved one. |

Set for you rather than by you (listed so an unexpected value is recognisable): `DEVTOOLS_RUNNER_CWD`, `DEVTOOLS_APP_REUSE` / `DEVTOOLS_APP_HOST` / `DEVTOOLS_APP_PORT`, and `DEVTOOLS_RERUN_LAUNCH_COMMAND`.

The backend is a Node application, so **Node.js 22.23.4+, 24.22.1+ or 26.12.1+ must be available in every mode** (the first releases with the CA store fix for the eMudhra intermediate CA compromise; the odd lines 23 and 25 are refused) - even in trace mode, where no dashboard window ever opens. It is not only the UI: the page collector is served by the backend, the whole event stream travels over its WebSocket, and in trace mode it is also what builds the archive. `enable()` checks for Node up front and names what is missing rather than failing later as a spawn timeout. The adapter finds or launches the backend for you, in this order: a backend that spawned this run as a rerun, then `DEVTOOLS_PORT` (attach), then `DEVTOOLS_BACKEND_CMD`, then the backend installed by `selenium-devtools install-backend`, then `npx @wdio/devtools-backend@<pinned version>`. The pin is fixed per adapter release so the backend always speaks the adapter's wire contract. The backend also serves the page scripts the adapter runs after each command (the collector's readiness probe, its injection and drain, and the navigation timing read), so the scripts are the same ones the JavaScript adapters run. A backend you start yourself or attach to with `DEVTOOLS_PORT` or `DEVTOOLS_BACKEND_CMD` must be at least as new as the adapter's pinned version: against an older one the run logs a warning and continues with DOM replay and navigation timings off. See [running the backend on its own](/docs/devtools/dashboard#running-the-backend-on-its-own) if you would rather manage it yourself, or point `DEVTOOLS_PORT` at one you are already running, in which case no local Node is needed.

### Assertions

Passing and failing `assert` statements appear as rows carrying **expected** and **actual**, and failures reach the Errors tab. Python's `assert` is a statement rather than a call, so unlike the Node adapter's `node:assert` patching there is nothing to wrap - the outcome comes from the runner.

An assertion row also names the element its value was read from, so selecting the row boxes that element: `assert heading.text == "Secure Area"` carries the locator `heading` was found by, and so does a value from `get_attribute`, `is_displayed` or any other element read. Only a read made earlier in the same test counts. A value read from the page itself, such as `driver.title` or `driver.current_url`, names no element, even when some element's text reads the same.

**Under pytest**, values come from the assertion rewriter, so every row carries real operands. Capturing *passing* assertions needs pytest's `enable_assertion_pass_hook`, which the plugin switches on for itself. One caveat: pytest decides per module, *while rewriting it*, whether to emit that hook, so a module whose rewritten bytecode was cached before the plugin was installed keeps reporting failures only. The adapter says so once at collection and names the cache to delete - which is **not** always the `__pycache__` beside your tests, since `sys.pycache_prefix` (set by default on macOS's system Python) sends every rewritten module to one central tree.

**In a plain script** there is no rewriter, so outcomes come from the interpreter's line events and values are read from the frame about to run the assert. Only reads that cannot execute your code are resolved: a literal or a local resolves, an attribute or a call does not, because evaluating `driver.current_url` a second time would issue another WebDriver command. An assertion whose observed value could not be read this way names no element, since guessing from the expected value alone could box an element that once read the same text.

</TabItem>
</Tabs>

## Trace mode

Headless capture path, in **both languages** - no DevTools UI window opens, and the run writes a portable trace archive into a `test-results/` folder, with the same shape as the WebdriverIO trace artifact. The run prints the path of every trace it kept. The two differ only in how much of the artifact you can tune, and in who builds it.

`DEVTOOLS_CAPTURE_TIMING=1` on a trace-mode run, in either language, times every per-action capture. When the trace is written, the run prints a per-probe table to stderr and appends the raw records to `capture-timing-<pid>.ndjson` beside the trace. It only measures; see [Measuring capture cost](/docs/devtools/wdio/trace-mode#measuring-capture-cost).

<Tabs groupId="devtools-language">
<TabItem value="node" label="JavaScript" default>

At session end the adapter writes `trace-<sessionId>.zip` (or a directory) itself, into `test-results/` next to the resolved test / config directory.

```js
DevTools.configure({
  mode: 'trace',
  traceFormat: 'ndjson-directory'  // optional; default 'zip'
})
```

The backend port-bind, UI window, and `screencast` option are all skipped in trace mode. For the full feature reference (artifact contents, viewer, mobile testing, when to pick `zip` vs `ndjson-directory`), see the [Trace Mode page](/docs/devtools/wdio/trace-mode).

### Per-test artifacts and retention

At `traceGranularity: 'test'` each test gets its own artifact folder, and `tracePolicy` decides which are kept (e.g. `retain-on-failure`). In that mode you can also capture a per-test `screenshot` (PNG) and `video` (`.webm`), and enable a dense `filmstrip` recorded into the trace for frame-by-frame scrubbing. When an `allure-js-commons` runner adapter is active, per-test traces / screenshots / videos are attached inline to the Allure report (and `emitArtifactsManifest` auto-enables); otherwise they're written to `test-results/` and recorded in the manifest.

```js
DevTools.configure({
  mode: 'trace',
  traceGranularity: 'test',
  tracePolicy: 'retain-on-failure',
  filmstrip: true,
  screenshot: 'only-on-failure',
  video: 'retain-on-failure'
})
```

</TabItem>
<TabItem value="python" label="Python">

There is no options object to set - a flag under pytest, a keyword argument in a script:

```bash
pytest --devtools-trace tests/        # implies --devtools
DEVTOOLS_TRACE=1 python3 login.py     # plain script; same as devtools.enable(trace=True)
```

```python title="login.py"
devtools.enable(trace=True)           # write a trace.zip instead of opening a dashboard
```

The archive lands in `test-results/` beside the test file the first captured command came from - the same directory screencast videos already write to - named `trace-<sessionId>.zip`, or named after each test when you ask for [one archive per test](#how-many-archives-and-which-ones-to-keep). When no command carried a source location of yours, it falls back to `test-results/` under the current directory.

**No dashboard window opens.** The artifact is the output, and a live run blocks on the window until you close it - a window would turn writing a file into an interactive session. The backend still starts, because it is what *builds* the archive: the trace transforms are TypeScript, so a Python run asks the backend for them rather than shipping a second copy of them. That is the one way this differs from the JavaScript adapter's backend-free trace mode, and the reason [Node.js 22.23.4+, 24.22.1+ or 26.12.1+ is required in every mode](#configuration-options).

Trace mode captures the page (a screenshot, plus the A11y tree on a page) only after a command that can change it, as the JavaScript adapter does. A read, wait or lookup (`find_element`, `.text`, `is_displayed()`, `is_enabled()`, `current_url`, `title`, `get_attribute`, ...) takes no screenshot, and its row shows the capture of the last command that took one. A command the adapter does not know to be a read is captured, so a script or an `actions` chain that moves the page is. Each test's first command with a row in the trace is captured even when it reads, so a test that opens with reads has a frame, and when reads follow a test's last capture, the test's end takes one more, stamped at that capture and replacing it. On a native app the capture is the screenshot and the page source.

Without a pushed screencast (a native app, Safari, Firefox) the filmstrip is built from these screenshots, so a command that takes no capture can still take one for the filmstrip alone, with no row screenshot and no A11y tree: every command a `WebDriverWait` issues that returns (a poll that raises, such as `NoSuchElementException`, takes none), and any other read once 200 ms (the JavaScript adapter's poll interval) have passed since the last frame. The end-of-test capture is a frame too, so the filmstrip ends where the test did.

Beyond the command rows, screenshots and selectors, console and network described above, the archive carries:

| In the archive | Default | Opt out |
|---|---|---|
| DOM time-travel - the mutation stream the player replays step by step | on | - |
| Dense filmstrip - the screencast frames, carried into the trace instead of a `.webm` | on | `DEVTOOLS_FILMSTRIP=0` |
| A11y tree and element overlay - read beside each captured command, at two extra round trips each | on | `DEVTOOLS_A11Y=0` |

Trace mode encodes no `.webm`, so it needs no `ffmpeg` - the frames *are* the filmstrip.

**The export is requested when the run finishes, not when the process exits** - pytest asks at `sessionfinish` and a script's `disable()` exports before it closes the transport, so CI gets the artifact whether or not a window was ever involved.

### How many archives, and which ones to keep

Two settings decide that, and neither means anything outside trace mode.

**Granularity** - how many archives the run writes:

| `--devtools-trace-granularity` | Result |
|---|---|
| `session` (default) | One archive for the whole run. |
| `test` | One archive per test, each holding only that test's own commands, console, network, DOM mutations, a11y trees and screencast frames. |

There is deliberately no `spec` value here. This adapter's spec *is* its test file, so a third name could only quietly mean one of the two above.

**Policy** - which of those archives are kept:

| `--devtools-trace-policy` | Result |
|---|---|
| `on` (default) | Keep everything. |
| `retain-on-failure` | Keep only what failed. |
| `retain-on-first-failure`, `on-first-retry`, `on-all-retries`, `retain-on-failure-and-retries` | Accepted, but today they behave **exactly like `retain-on-failure`**. |

Those last four are not retry-aware yet, and it is worth saying plainly rather than discovering it from an archive you expected: nothing this adapter puts on the wire carries an attempt number, so a retried test overwrites its own earlier outcome and the retry-aware question cannot be asked at all. The backend logs the degradation rather than pretending otherwise. Pick one only if you want `retain-on-failure` under a name that will mean more later.

The two combine:

| Granularity | Policy | What you get |
|---|---|---|
| `test` | `retain-on-failure` | Only the tests that failed. |
| `session` | `retain-on-failure` | The whole run's archive, if anything in it failed. |
| either | `on` | Everything. |

Each archive kept at `test` granularity is named after its test (`trace-<test>-<hash>.zip`, the hash taken from the test's nodeid so two parametrised cases sharing a title cannot overwrite each other). A run that keeps nothing writes nothing at all, which is the point - the archives you are left with are the ones worth opening, and a declined export is the policy working rather than a failure.

Set them for one run:

```bash
pytest --devtools-trace-granularity test --devtools-trace-policy retain-on-failure tests/
```

Or commit them, so a contributor who clones the project captures the same way without being told:

```ini title="pytest.ini"
[pytest]
devtools_trace = true
devtools_trace_granularity = test
devtools_trace_policy = retain-on-failure
```

`[tool.pytest.ini_options]` in `pyproject.toml` takes the same keys, and `pytest -o devtools_trace_policy=on tests/` overrides one of them for a single run without editing the file. A fully commented version - every setting and every environment variable, with what each one is for - is in the repo at [`examples/selenium-py/pytest/`](https://github.com/webdriverio/devtools/tree/main/examples/selenium-py/pytest).

A plain script passes the same two as keyword arguments:

```python title="login.py"
devtools.enable(trace_granularity='test', trace_policy='retain-on-failure')
```

**Naming either one explicitly selects trace mode.** The CLI flag, the ini option and the `enable()` argument all imply it, since a policy or a granularity means nothing in live mode and honouring one without the mode would silently drop what you asked for. `DEVTOOLS_TRACE_POLICY` and `DEVTOOLS_TRACE_GRANULARITY` deliberately do **not**: an exported variable is ambient and may have been set for a different script in the same shell, so flipping a live run to trace mode on that basis would take away the dashboard nobody asked to lose - pair them with `DEVTOOLS_TRACE=1`. A run that ends up ignoring an exported trace setting logs a warning, rather than leaving you to notice an archive that never appeared.

Under pytest, an explicit `devtools_trace` value outranks that implication at its own level and below, so `pytest -o devtools_trace=false` gets a live run out of a project whose ini file commits a policy or a granularity. The command line (the `--devtools-trace*` flags and `-o`) is one level, the ini file the next, and the first row below that applies decides:

| Trace mode is decided by | Result |
|---|---|
| `--devtools-trace` | on |
| `-o devtools_trace=<bool>` | that value |
| `--devtools-trace-policy` / `--devtools-trace-granularity`, or `-o` for either | on |
| `devtools_trace` in the ini file | that value |
| a policy or granularity in the ini file | on |
| `DEVTOOLS_TRACE` | read by `enable()` when none of the above decided |

There is no flag for "trace off", so `-o devtools_trace=false` is how the command line says it. A policy or granularity left without trace mode has no effect, does not switch capture on by itself, and the run logs one warning naming it.

</TabItem>
</Tabs>

### Viewing the trace

Open any trace `.zip` in the first-party player — the same DevTools UI in a dedicated **player** mode:

```bash
npx show-trace path/to/trace.zip      # in a project that installs the adapter
npx show-trace test-results/          # a folder of per-test zips, listed by test
pnpm show-trace path/to/trace.zip     # from the devtools monorepo
```

The `show-trace` bin ships with `@wdio/selenium-devtools`, so it's available in any project that installs it — no extra dependency. A Python project installs no JavaScript adapter, but the same player ships with the backend the adapter already fetches for you: `npx -p @wdio/devtools-backend show-trace path/to/trace.zip`.

Because the Selenium adapter captures the page's **DOM mutation stream** and a per-command element / accessibility snapshot alongside each screenshot, a Selenium trace drives the player's full feature set — DOM time-travel, the A11y tab and pick-locator overlay, the Transcript tab with Copy-for-LLM, Cucumber Feature → Scenario → Step nesting, and the scrubbable timeline. A Python trace carries the same mutation stream and per-action snapshot (the element / a11y read is trace mode only there, and on by default); the Gherkin nesting is the one entry that has no pytest equivalent.

The trace uses a portable NDJSON schema, so the same `.zip` (or directory) also opens in other compatible trace viewers. See the **[Trace Player](/docs/devtools/trace-player)** page for the full walkthrough.

To open a trace without installing anything, or to share a link to one, use the [hosted player](/docs/devtools/trace-player#hosted-player) at [trace.webdriver.io](https://trace.webdriver.io): it parses the zip in your browser tab and uploads nothing, opens a zip from a URL with `?trace=<url>`, and a [link](/docs/devtools/trace-player#links) can name the action and tab to open on.

## Public API

<Tabs groupId="devtools-language">
<TabItem value="node" label="JavaScript" default>

```js
import { DevTools } from '@wdio/selenium-devtools'

DevTools.configure(opts)             // set runtime options (see above)
DevTools.startTest(name, meta?)      // mark a named test boundary (plain Node scripts only)
DevTools.endTest('passed'|'failed'|'skipped'|'pending')
```

Under Mocha / Jest / Cucumber the plugin auto-hooks the runner's lifecycle, so you don't need `startTest` / `endTest` manually - calling them would create duplicate rows.

</TabItem>
<TabItem value="python" label="Python">

```python
import selenium_devtools as devtools

devtools.enable()                     # connect and instrument; idempotent
devtools.disable()                    # tear down; safe to call twice
devtools.wait_for_dashboard_close()   # block until the window is closed
devtools.get_capturer()               # the live SessionCapturer, or None
devtools.dashboard_url()              # the URL the dashboard is served on
devtools.export_trace()               # write the trace archive now (trace mode only)
```

`enable()` takes an optional `host` and `port`, plus keyword arguments:

```python
devtools.enable(trace=True)                            # write a trace.zip; open no window
devtools.enable(trace=True, filmstrip=False)           # ... without the dense filmstrip
devtools.enable(trace=True, a11y=False)                # ... without the per-action element / a11y read
devtools.enable(trace_granularity='test')              # ... one archive per test (implies trace=True)
devtools.enable(trace_policy='retain-on-failure')      # ... keep only what failed (implies trace=True)
```

`filmstrip` and `a11y` apply to trace mode only, and each defaults to on (`DEVTOOLS_FILMSTRIP` / `DEVTOOLS_A11Y` set the same thing from the environment). `trace` falls back to `DEVTOOLS_TRACE`. `trace_granularity` and `trace_policy` fall back to `DEVTOOLS_TRACE_GRANULARITY` / `DEVTOOLS_TRACE_POLICY`, and passing either one turns trace mode on by itself - see [How many archives, and which ones to keep](#how-many-archives-and-which-ones-to-keep). A value outside the accepted set warns and falls back to the default rather than being discovered later as a missing file.

Under pytest the plugin drives all of this from `--devtools` / `--devtools-trace` (or the matching ini option, or `DEVTOOLS_ENABLE=1`), and test boundaries come from pytest's own hooks - there is no `startTest` / `endTest` equivalent to call.

</TabItem>
</Tabs>

## Examples

<Tabs groupId="devtools-language">
<TabItem value="node" label="JavaScript" default>

Working examples live in the repo's top-level `examples/` directory. Build the workspace once (`pnpm install && pnpm build`), then run from the repo root. `pnpm demo:selenium` runs the default (Cucumber) example; the per-runner variants are:

| Directory | Runner | Command |
|-----------|--------|---------|
| [`examples/selenium-js/mocha/`](https://github.com/webdriverio/devtools/tree/main/examples/selenium-js/mocha) | Mocha | `pnpm --filter @wdio/selenium-devtools example:mocha` |
| [`examples/selenium-js/mocha/`](https://github.com/webdriverio/devtools/tree/main/examples/selenium-js/mocha) | Mocha + allure-mocha | `pnpm --filter @wdio/selenium-devtools example:mocha:allure` |
| [`examples/selenium-js/jest/`](https://github.com/webdriverio/devtools/tree/main/examples/selenium-js/jest) | Jest | `pnpm --filter @wdio/selenium-devtools example:jest` |
| [`examples/selenium-js/cucumber/`](https://github.com/webdriverio/devtools/tree/main/examples/selenium-js/cucumber) | Cucumber | `pnpm demo:selenium` |
| [`examples/selenium-js/mobile/`](https://github.com/webdriverio/devtools/tree/main/examples/selenium-js/mobile) | Mocha on Appium | `pnpm demo:selenium:mobile` |

</TabItem>
<TabItem value="python" label="Python">

The Python examples live in [`examples/selenium-py/`](https://github.com/webdriverio/devtools/tree/main/examples/selenium-py). Install the adapter and build the workspace once (`pnpm install && pnpm build`, so the backend exists), then run from the repo root. The demos run bare `python3`, so the adapter must be installed into that interpreter: `python3 -m venv .venv && source .venv/bin/activate && pip install -e packages/selenium-devtools-py`.

| Example | What it shows | Command |
|---|---|---|
| `scripts/web_form.py` | The three-line plain-script setup | `pnpm demo:python` |
| `scripts/login.py` | A longer script: navigation, form fill, assertions | `pnpm demo:python:login` |
| `mobile/android/`, `mobile/ios/` | Appium: the Android Clock app, or iOS Settings with `DEVTOOLS_MOBILE_PLATFORM=ios` (`pip install -r examples/selenium-py/requirements-mobile.txt` first) | `pnpm demo:python:mobile` |
| `pytest/` | pytest with a class and a module-level test, plus a `pytest.ini` that commits `devtools = true` and comments every other setting with what it does. It runs live; `DEVTOOLS_MODE=trace` switches it to one archive per failing test through the example's own `conftest.py` (the adapter itself does not read `DEVTOOLS_MODE`) | `pnpm demo:python:pytest` |

</TabItem>
</Tabs>

## Features

The Selenium adapter provides the same DevTools UI experience as WebdriverIO, in both languages. Every feature below is captured automatically with no per-feature config — the base `DevTools.configure({})` in JavaScript, or `pytest --devtools` in Python. Console and network stream via Selenium's BiDi handlers, with an injected-collector fallback in JavaScript. Links go to each feature's full reference.

- **[Interactive Test Rerunning & Visualization](/docs/devtools/wdio/interactive-test-rerunning)** - Live browser previews, per-command screenshots, and one-click test/suite rerunning
- **[Preserve & Rerun (Compare)](/docs/devtools/wdio/preserve-and-rerun)** - Snapshot a failing test, rerun it, and diff the two runs side-by-side
- **[Multi-Framework Support](/docs/devtools/wdio/multi-framework-support)** - Auto-detects Mocha, Jest, Cucumber, or a plain script in JavaScript; pytest or a plain script in Python
- **[Console Logs](/docs/devtools/wdio/console-logs)** - Capture and inspect browser console output
- **[Network Logs](/docs/devtools/wdio/network-logs)** - Monitor API calls and network activity
- **[Metadata](/docs/devtools/wdio/metadata)** - Session capabilities, environment, and timing per browser session
- **[TestLens](/docs/devtools/wdio/testlens)** - Jump from any command to the source line that triggered it
- **[Session Screencast](/docs/devtools/wdio/screencast)** - Automatic video recording of browser sessions
- **Navigation timings** - After every navigation command, load / DOM-ready / response timings, resource counts, cookies and document info are attached to that command row. The row's summary shows the load time in milliseconds to two decimals, such as `246.40 ms`; the full-precision timings stay in the row's performance data
- **[Trace Mode](/docs/devtools/wdio/trace-mode)** - Headless capture producing a portable `trace.zip` (no UI window), in both languages, with per-test slicing and retention in both (`traceGranularity` / `tracePolicy` in JavaScript; `--devtools-trace-granularity` / `--devtools-trace-policy` in Python). Per-test `screenshot` / `video` and inline Allure attachment remain JavaScript only; see [Trace mode](#trace-mode)

In JavaScript, screencast is the one feature with its own options (see [Configuration Options](#configuration-options)):

```js
DevTools.configure({ screencast: { enabled: true, quality: 70, maxWidth: 1280, maxHeight: 720 } })
```

In Python the run's own output also reaches the Console tab: Python `logging` records (selenium's and the adapter's) and the test's `print()` output, which is teed so your terminal still shows it.

In Python screencast needs no configuration: Chrome streams frames over CDP, other browsers fall back to each command's screenshot, and encoding the `.webm` needs `ffmpeg` on `PATH`. In trace mode the same frames become the archive's dense filmstrip instead of a `.webm`, so nothing is encoded and `ffmpeg` is not needed; without a pushed stream that filmstrip is built from the captured commands' screenshots plus wait polls and reads at most every 200 ms (see [Trace mode](#trace-mode)).

## How It Works

<Tabs groupId="devtools-language">
<TabItem value="node" label="JavaScript" default>

The plugin patches `selenium-webdriver`'s `Builder`, `WebDriver`, and `WebElement` prototypes at import time:

- **`Builder.build()`** - after construction, the driver is registered with the session capturer and the DevTools backend is started in a detached child process.
- **Every public `WebDriver` / `WebElement` method** - wrapped with command capture (args + result + screenshot + call source).
- **`WebDriver.quit()`** - an awaited cleanup hook flushes screencast encoding, WebSocket buffer, and final metadata before the original quit runs.

The plugin asks for a BiDi session by setting `webSocketUrl`, and with it `unhandledPromptBehavior: 'ignore'` when your capabilities set none: a BiDi session otherwise dismisses every alert before the test can answer it. An alert the test did not expect fails the command that meets it and is then dismissed, as WebDriver does by default. When BiDi is available (Chrome ≥114), console logs, JavaScript exceptions, and network events stream directly via the Selenium BiDi handlers. Otherwise the plugin falls back to an injected browser-side collector script, so a Safari or Appium session still lists every request, from two sources of the page's own. A `fetch` / `XMLHttpRequest` call goes through the collector's patch and carries its method, headers, status and body. Every other load (the document, scripts, styles, images, fonts) comes from the page's Resource Timing buffer with its timing and size, but no headers or body, and on Safari no status; the Network tab says so on each such row.

A `driver.wait()` is one row named after what it waited for, with the commands its condition issued nested under it rather than a row per poll; see [Waits](/docs/devtools/wdio/trace-mode#waits).

The page-side collector is registered at document start through BiDi (`script.addPreloadScript`), so every page instruments itself before any of its own script runs; without BiDi it falls back to injecting a `<script>` after each navigation. It records the page's **DOM mutation stream** and a per-command element / accessibility snapshot, so a trace carries enough to rebuild the live DOM at each step (per-navigation mapping) — this is what powers the player's DOM time-travel and A11y tab rather than a screenshot-only replay.

</TabItem>
<TabItem value="python" label="Python">

There are no prototypes to patch, so Selenium for Python wraps the one method every command flows through, plus selenium's wait loop:

- **`WebDriver.execute()`** - the single chokepoint every command flows through. Element methods delegate to it too (`self._parent.execute`), so `click`, `send_keys` and `text` are captured by the same wrapper without touching the element classes.
- **`WebDriverWait.until()` / `until_not()`** - a wait is a client-side loop that `execute` sees only as its polls, so it is patched too: it becomes one row named after what it waited for, with the commands its condition issued nested under it, and a timed-out wait is a failed row carrying the `TimeoutException`. See [Waits](/docs/devtools/wdio/trace-mode#waits).
- **Session setup** - on the first real command the driver is registered, metadata is sent, and BiDi, the collector and the screencast are armed.
- **`quit()`** - intercepted before the session is torn down, so the screencast is encoded and the final frames flushed while the driver still exists.

Console, JavaScript exceptions and network stream over selenium's BiDi layer (4.44+), which the adapter enables for you by injecting the `webSocketUrl` capability into the `newSession` request. With it, a session that sets no `unhandledPromptBehavior` gets `ignore`, since a BiDi session otherwise dismisses every alert before the test can answer it. An alert the test did not expect fails the command that meets it and is then dismissed, as WebDriver does by default. Where the driver exposes no BiDi at all (Safari, and every session Appium serves) the injected page collector fills the Network tab instead, from two sources of the page's own. A `fetch` / `XMLHttpRequest` call goes through its patch and carries method, headers, status and body. Every other load comes from the document's Resource Timing buffer with its timing and size, but no headers or body, and on Safari no status.

The **DOM mutation stream** comes from the same browser-side collector as JavaScript, registered at document start through BiDi so a page instruments itself before any of its own script runs. With BiDi disabled (`DEVTOOLS_BIDI=0`) the collector is injected per document with a `<script>` instead. On Chrome the screencast is pushed by the browser over a CDP websocket of its own — separate from the session's command channel, which is what makes a real frame stream safe when a Selenium session is not thread-safe.

</TabItem>
</Tabs>

## Mobile (Appium)

Appium sessions are captured in live and trace mode, in both languages. A mobile-browser session is captured like a desktop one; a native app gets commands, screenshots and element data from the platform's XML tree, with no DOM: in trace mode each action's element list and accessibility tree are built from the app's page source, read beside its screenshot, which on iOS is most of the capture's cost. Selenium for Python sends the page source to the dashboard backend, which builds them when it writes the trace. This adapter decides from the startup capabilities, so a hybrid app's webview half is captured as if it were still native (only the WebdriverIO service follows context switches).

Try it with `pnpm demo:selenium:mobile` (JavaScript) or `pnpm demo:python:mobile` (Python), run from the root of a built checkout of the devtools repo (setup steps in [Running an example](/docs/devtools/mobile#running-an-example)). `DEVTOOLS_MOBILE_PLATFORM=ios` runs the iOS spec, and `DEVTOOLS_MOBILE=web` drives the device's own browser. Prerequisites are in [`examples/MOBILE.md`](https://github.com/webdriverio/devtools/blob/main/examples/MOBILE.md); see the [Mobile Testing page](/docs/devtools/mobile) for the full mobile reference. A native app's network is captured when the session sets `appium:intercept: true` and Appium runs the appium-interceptor plugin; see [Native app network](/docs/devtools/mobile#native-app-network).

## Limitations

<Tabs groupId="devtools-language">
<TabItem value="node" label="JavaScript" default>

| Limitation | Detail |
|-----------|--------|
| Cucumber leaf-step rerun | Cucumber's `--name` filter targets scenarios, not individual Gherkin steps. The dashboard's per-step rerun is disabled under Cucumber. |
| Headless mode caveat | `headless: true` injects `--headless=old`; `--headless=new` produces all-black CDP frames in the screencast. |
| Initial viewport | The dashboard's snapshot iframe falls back to 1280×800 until the first navigation completes and the browser-side collector reports the real viewport. |
| Safari in live mode | Safari delivers synthesized input only to its frontmost window and still reports success, so input issued while another window is in front reaches nothing. On Safari the plugin opens the dashboard behind the browser and brings the session's own window forward before each element click, key input, clear or submit. Trace mode opens no window and is not affected. |

</TabItem>
<TabItem value="python" label="Python">

| Limitation | Detail |
|-----------|--------|
| No per-test screenshot, video or Allure attach | Per-test **trace archives** are supported (`--devtools-trace-granularity test`), but the JavaScript adapter's per-test `screenshot` and `video` options and its inline `allure-js-commons` attachment have no Python equivalent - the archives are the artifacts. |
| Retry-aware retention degrades | `retain-on-first-failure`, `on-first-retry`, `on-all-retries` and `retain-on-failure-and-retries` are accepted but behave exactly like `retain-on-failure`: nothing on the wire carries an attempt number, so a retried test overwrites its own earlier outcome. The backend logs the degradation. |
| Node is required in every mode | The backend is a Node application - it serves the page collector, carries the event stream, and builds the trace archive - so Node.js 22.23.4+, 24.22.1+ or 26.12.1+ must be present even in trace mode, where no window opens. The adapter finds or launches it for you. |
| Browser options are yours | There is no `headless` option; configure Chrome through selenium's own `Options` object as you normally would. |
| Live-mode video needs ffmpeg | Without `ffmpeg` on `PATH` the `.webm` encode is skipped with a warning rather than an error. Trace mode encodes none - its frames go into the filmstrip - so it never needs ffmpeg. |

</TabItem>
</Tabs>
