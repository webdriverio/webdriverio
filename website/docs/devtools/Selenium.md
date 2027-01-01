---
id: selenium
title: "Selenium (JavaScript)"
description: "Set up DevTools for Selenium WebDriver tests in JavaScript with Mocha, Jest, Cucumber or a plain script, and the adapter's own options."
---

Selenium WebDriver adapter for [WebdriverIO DevTools](/docs/devtools) in JavaScript. Use it to get a live dashboard or a replayable trace for each Selenium test under Mocha, Jest, Cucumber or a plain Node script.

The plugin detects the runner and sets test boundaries itself. For Python, see [Selenium (Python)](/docs/devtools/selenium-python). To find out why a test fails, follow [Debug Selenium Tests](/docs/devtools/debug-selenium-tests).

## Installation

```bash
npm install @wdio/selenium-devtools
```

Requires Node.js 22.23.4+, 24.22.1+ or 26.12.1+ and `selenium-webdriver` 4.8 or later. Encoding a live screencast `.webm` needs `ffmpeg` on `PATH`.

## Setup

The minimum is one import, `import '@wdio/selenium-devtools'`, in your test file. Under Mocha, Jest and Cucumber nothing else is needed. `DevTools.configure(...)` is optional and only changes defaults. Each example below is complete and runs as written.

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

> Alternative: `mocha --require @wdio/selenium-devtools` loads the plugin once for the whole run. Non-default options still need a `DevTools.configure(...)` call.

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

Cucumber's split layout takes three small files: one loads the plugin, one holds the World and hooks, and one holds the step definitions.

`features/support/setup.js`, which loads the plugin and configures it once:

```js
import { DevTools } from '@wdio/selenium-devtools'

DevTools.configure({
  screencast: { enabled: true, quality: 70, maxWidth: 1280, maxHeight: 720 }
})
```

`features/support/world.js`, which owns the driver lifecycle:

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

`cucumber.json`. List the setup file **first** so the plugin patches Selenium before any step runs:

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

### Plain Node script

Without a test runner the plugin has nothing to hook. The script then shows one test, "Selenium Session", closed as passed when the script ends. Wrap work in `DevTools.startTest` and `DevTools.endTest` to name a test boundary:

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

> Only use `startTest` / `endTest` in plain Node scripts. Under Mocha, Jest or Cucumber the plugin already marks test boundaries, and calling them creates duplicate rows.

## Configuration options

Shared options, such as `mode`, `port`, `screencast`, trace retention and masking, are in the [Reference](/docs/devtools/reference). This table lists the options only the JavaScript adapter has.

| Option | Type | Default | Description |
|--------|------|---------|-------------|
| `openUi` | `boolean` | `true` | Open the dashboard in a new Chrome window. Set `false` in CI. |
| `headless` | `boolean` | `false` | Run the test browser headless (`--headless=old`). The dashboard window is unaffected. |
| `captureScreenshots` | `boolean` | `true` | Take a screenshot after every successful WebDriver command. |
| `rerunCommand` | `string` | auto | Command template for a per-test rerun. `{{testName}}` is substituted. Derived from the runner's argv when omitted. |

```js
DevTools.configure({
  openUi: false,
  headless: true
})
```

Call `DevTools.configure(...)` before the first driver is built. `port` and `hostname` are read then, and a later call ignores them with a warning.

For a screencast, set `screencast: { enabled: true }`. Its options are on the [Session Screencast](/docs/devtools/wdio/screencast) page.

> For CI, set `headless: true` and `openUi: false`. The backend keeps running on its port, so you can still open the dashboard later.

## Assertions

Passing and failing assertions appear as rows in the Actions list and the trace. Failures also reach the Errors tab.

- **`node:assert`:** `assert.equal(actual, expected)` is an `assert.equal` row carrying **expected** and **actual**.
- **Jest's global `expect`:** each matcher call is a row, such as `expect.toBe`. An `expect` imported from `@jest/globals` is not captured.
- **chai:** `expect(x).to.equal(y)` and `assert.equal(a, b)` are rows. A chai plugin registered after the adapter loads is not captured.

An assertion on a value read from the page names the element it was read from, so selecting the row boxes that element. Set `captureAssertions: false` to turn assertion capture off.

## Trace mode

Trace mode writes a portable archive and opens no dashboard window. Set `mode: 'trace'`; the general behaviour is on [Trace Mode](/docs/devtools/wdio/trace-mode).

```js
DevTools.configure({
  mode: 'trace',
  traceGranularity: 'test',
  tracePolicy: 'retain-on-failure',
  screenshot: 'only-on-failure',
  video: 'retain-on-failure'
})
```

- The adapter writes `trace-<sessionId>.zip` into `test-results/`, next to the resolved test or config directory. `traceFormat: 'ndjson-directory'` writes a folder instead.
- `screenshot` and `video` apply at `traceGranularity: 'test'`. With an `allure-js-commons` runner adapter active they attach inline to Allure. Otherwise they are written to `test-results/` and listed in the artifacts manifest. See [Allure Integration](/docs/devtools/allure).
- The artifacts manifest (`emitArtifactsManifest`) is written in trace mode when an Allure runtime is active. In telemetry mode it is always written. See [OpenTelemetry](/docs/devtools/opentelemetry#telemetry-mode).

To open a trace, run `npx show-trace path/to/trace.zip`. The `show-trace` bin ships with this package. The [Trace Player](/docs/devtools/trace-player) page covers the viewer, and its [hosted player](/docs/devtools/trace-player#hosted-player) opens a trace without installing anything.

## Public API

```js
import { DevTools } from '@wdio/selenium-devtools'

DevTools.configure(opts)             // set runtime options
DevTools.startTest(name, meta?)      // mark a named test boundary (plain Node scripts only)
DevTools.endTest('passed'|'failed'|'skipped'|'pending')
```

## Examples

Runnable examples for each runner are in the [examples folder](https://github.com/webdriverio/devtools/tree/main/examples/selenium-js) of the devtools repository.

## Mobile (Appium)

Appium sessions are captured in live and trace mode. A native app's network is captured when the session sets `appium:intercept: true` and Appium runs the appium-interceptor plugin. Setup is on [Mobile Testing](/docs/devtools/mobile).

## Limits

- Cucumber's `--name` filter targets scenarios, not Gherkin steps. The per-step rerun is disabled under Cucumber.
- `headless: true` injects `--headless=old`. `--headless=new` produces all-black frames in the screencast.
- The dashboard's snapshot iframe uses 1280×800 until the first navigation completes.
- Jest and Vitest workers each load the plugin and report as separate runs. The dashboard keeps only the latest worker's state. Run with `--runInBand` for one dashboard run.
- Console output, JavaScript exceptions and network events stream directly over BiDi, which Chrome 114 and later provide. Without BiDi, the injected collector captures console calls and network requests only, with the network limits below. JavaScript exceptions need BiDi.
- Without BiDi (Safari, Appium), only `fetch` and XHR calls carry headers and bodies. Other loads show timing and size. On Safari they show no status. Each such row says so.
- Safari delivers input only to its frontmost window. In live mode the plugin brings the session's window forward before each click, key input, clear or submit. Trace mode is not affected.
- Live-mode screencast needs `ffmpeg` on `PATH`. Trace mode encodes no `.webm`, so it needs none.
- Limits for all adapters are on [Adapter Support and Limits](/docs/devtools/cross-framework).
