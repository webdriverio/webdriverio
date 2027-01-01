---
id: debug-appium-tests
title: Debug Appium Tests
description: "Record an Appium test run step by step, with a screenshot and the app's element tree after each step that changes the screen, and replay it after it fails, on Android and iOS, on your machine and in CI."
---

import Tabs from '@theme/Tabs';
import TabItem from '@theme/TabItem';

A failing Appium test gives you an error, such as a `NoSuchElementError` or a timed-out wait, but not what the screen showed or which elements were on it at that moment. [WebdriverIO DevTools](/docs/devtools) records an Appium test run step by step: every command with its arguments and result and, after each command that can change the screen (a tap, typing, a swipe), a screenshot and, in a native app, the element tree the app had at that point. You replay the recording after the run, so you can see why a test failed without running it again. It works with WebdriverIO, Selenium (JavaScript), Nightwatch and Python with the Appium client, on Android and iOS, for native apps, hybrid apps and mobile browsers. It runs on your machine and in your CI, and the recording is a file you keep.

## What a recording contains

| Session | Each step has |
| --- | --- |
| **Native app** | the command, its screenshot, and the element tree and accessibility tree read from the app's page source |
| **Mobile browser** (Chrome on Android, Safari on iOS) | the command, its screenshot, the page's DOM, console and network requests |
| **Hybrid app** | native steps as an app. Under WebdriverIO, webview steps as a page, without per-step element data; the other adapters record webview steps as native |

A native app has no DOM or console, and Appium serves no network events. To list a native Android app's requests, add the appium-interceptor plugin as described in [Native app network](/docs/devtools/mobile#native-app-network). The [Mobile Testing](/docs/devtools/mobile) page has the full list of what each adapter captures.

## Set up DevTools

The setup below records in **trace mode**: it writes one replayable trace per test and keeps only the tests that failed (Nightwatch writes one per session and keeps them all). Trace mode is where native steps get their element tree. Start Appium as you usually do; the examples assume it listens on `127.0.0.1:4723`.

<Tabs groupId="devtools-appium">
<TabItem value="wdio" label="WebdriverIO" default>

```sh
npm install @wdio/devtools-service --save-dev
```

```ts title="wdio.conf.ts"
export const config: WebdriverIO.Config = {
    // ...
    hostname: '127.0.0.1',
    port: 4723,
    capabilities: [{
        platformName: 'Android',
        'appium:automationName': 'UiAutomator2',
        'appium:app': '/path/to/app.apk',
        'wdio:enforceWebDriverClassic': true
    }],
    services: [
        ['devtools', { mode: 'trace', traceGranularity: 'test', tracePolicy: 'retain-on-failure' }]
    ]
}
```

`'wdio:enforceWebDriverClassic': true` is needed because Appium's BiDi support does not implement every command DevTools uses. All options are on the [WebdriverIO DevTools](/docs/devtools/wdio) page.

</TabItem>
<TabItem value="selenium" label="Selenium (JavaScript)">

```sh
npm install @wdio/selenium-devtools --save-dev
```

Configure the adapter in a module your test files import before they build a driver:

```js title="test/devtools.js"
import { DevTools } from '@wdio/selenium-devtools'

DevTools.configure({
    mode: 'trace',
    traceGranularity: 'test',
    tracePolicy: 'retain-on-failure'
})
```

```js title="test/app.test.js"
import './devtools.js'
import { Builder, By } from 'selenium-webdriver'

describe('app', function () {
    let driver

    before(async function () {
        driver = await new Builder()
            .usingServer('http://127.0.0.1:4723')
            .withCapabilities({
                platformName: 'Android',
                'appium:automationName': 'UiAutomator2',
                'appium:app': '/path/to/app.apk'
            })
            .build()
    })

    after(async function () {
        await driver?.quit()
    })

    it('opens the login screen', async function () {
        await driver.findElement(By.xpath('//*[@content-desc="Login"]')).click()
    })
})
```

Mocha, Jest and Cucumber work without further setup. All options are on the [Selenium DevTools](/docs/devtools/selenium) page.

</TabItem>
<TabItem value="nightwatch" label="Nightwatch">

```sh
npm install @wdio/nightwatch-devtools --save-dev
```

```js title="nightwatch.conf.cjs"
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
                'appium:automationName': 'UiAutomator2',
                'appium:app': '/path/to/app.apk'
            },
            globals: nightwatchDevtools({ mode: 'trace', bidi: false })
        }
    }
}
```

Set `browserName: null` for a native app, otherwise Nightwatch fills in Firefox. This writes one trace per session; per-test traces and retention are described in [Debug Nightwatch Tests](/docs/devtools/debug-nightwatch-tests). All options are on the [Nightwatch DevTools](/docs/devtools/nightwatch) page.

</TabItem>
<TabItem value="python" label="Python">

```sh
pip install selenium-devtools-py Appium-Python-Client
selenium-devtools install-backend
```

Under pytest nothing goes in your test files. An ordinary Appium test:

```python title="tests/test_app.py"
import pytest
from appium import webdriver
from appium.options.android import UiAutomator2Options
from appium.webdriver.common.appiumby import AppiumBy


@pytest.fixture
def driver():
    options = UiAutomator2Options()
    options.app = "/path/to/app.apk"
    driver = webdriver.Remote("http://127.0.0.1:4723", options=options)
    yield driver
    driver.quit()


def test_open_login(driver):
    driver.find_element(AppiumBy.ACCESSIBILITY_ID, "Login").click()
```

The trace options go on the command line in the next section. The adapter needs Python 3.10+ and Node.js on `PATH` for the trace writer. All options are on the [Selenium (Python)](/docs/devtools/selenium-python) page.

</TabItem>
</Tabs>

For iOS, use `'appium:automationName': 'XCUITest'` and your app's `.app` or bundle id. Device setup, driver versions and Appium 3 or 4 are covered under [Prerequisites](/docs/devtools/mobile#prerequisites).

## Replay a failed Appium test step by step

Run the test that fails:

<Tabs groupId="devtools-appium">
<TabItem value="wdio" label="WebdriverIO" default>

```sh
npx wdio run wdio.conf.ts --spec test/specs/app.e2e.ts
```

</TabItem>
<TabItem value="selenium" label="Selenium (JavaScript)">

```sh
npx mocha --timeout 120000 test/app.test.js
```

</TabItem>
<TabItem value="nightwatch" label="Nightwatch">

```sh
npx nightwatch tests/app.js
```

</TabItem>
<TabItem value="python" label="Python">

```sh
pytest --devtools-trace-granularity test --devtools-trace-policy retain-on-failure tests/test_app.py
```

</TabItem>
</Tabs>

The trace of each failed test is written to a `test-results/` folder: next to your WebdriverIO config (or inside `outputDir` if you set one), and next to the test files for the other adapters. With the examples above, open it in the trace player from the project root:

<Tabs groupId="devtools-appium">
<TabItem value="wdio" label="WebdriverIO" default>

```sh
npx show-trace test-results/
```

</TabItem>
<TabItem value="selenium" label="Selenium (JavaScript)">

```sh
npx show-trace test/test-results/
```

</TabItem>
<TabItem value="nightwatch" label="Nightwatch">

```sh
npx show-trace tests/test-results/
```

</TabItem>
<TabItem value="python" label="Python">

```sh
npx -p @wdio/devtools-backend show-trace tests/test-results/
```

</TabItem>
</Tabs>

The player frames the recording as the device it ran on:

![A test of Android's Clock app in the trace player: the test's Appium commands on the left, the phone's screen in the middle, and the test code beside it](/img/devtools/mobile-tests.gif)

Then:

1. Select the failed test. Its Appium commands are listed under it in the order they ran, and the one that failed is marked.
2. Step through the commands, or drag along the timeline under the screen. The screen shows the screenshot taken after the selected command. Reads, waits and element lookups take no capture of their own: they show the one from the last command that could change the screen. A wait that timed out therefore shows the app as it was when the wait began, not when it gave up.
3. Use the panels at the right edge to find the cause:

| You want to know | Look at |
| --- | --- |
| The error and the line that raised it | **Errors**, then **Source** to see the test code |
| Whether the element you looked for was on screen, and under which id or label | **A11y**, the app's element tree at the selected command |
| What the command was called with and what it returned | **Log** |
| Which requests the app made (mobile browser, or a native Android app with appium-interceptor) | **Network** |

A selector that fails with "element not found" while the screenshot shows the element usually means the element's id, label or text differs from the selector; the **A11y** tab shows what the app really exposes. Locators there read in Appium's form, such as `android=new UiSelector()…` or `-ios predicate string:…`.

To open a trace without installing anything, drop the folder on [trace.webdriver.io](https://trace.webdriver.io); the file is read in your browser tab and uploaded nowhere.

## Replay a test that fails only in CI

The same configuration works in CI, where no window can open. Upload the `test-results/` folders as a build artifact and open it as above; with `retain-on-failure`, a green run leaves nothing to upload. On GitHub Actions:

```yaml title=".github/workflows/test.yml"
      - name: Upload DevTools traces
        if: ${{ !cancelled() }}
        uses: actions/upload-artifact@v4
        with:
          name: devtools-traces
          path: |
            **/test-results/
            !**/node_modules/**
          if-no-files-found: ignore
```

Mask passwords, API tokens and other values before you share a trace; see [Masking and Secret Redaction](/docs/devtools/masking).

## Debug a flaky Appium test

A flaky test fails on one run and passes on the next, often because an element was not on screen yet, an animation was still running or the keyboard covered the target. Keep the failed attempt next to one that passed and compare their steps.

With WebdriverIO or Selenium under Mocha, retry failed tests once and change the policy to keep every test that needed a retry:

```ts
{ mode: 'trace', traceGranularity: 'test', tracePolicy: 'retain-on-failure-and-retries' }
```

Each attempt writes its own folder, with a `-retry1` suffix on the retry. Open both and find the first step where the screenshots or the element tree differ. Python, and Nightwatch `describe/it` and exports-object tests, do not know which attempt they record, so keep every trace on the runs where you hunt the flake: `--devtools-trace-policy on` under pytest. The Nightwatch configuration above already keeps every trace. Nightwatch Cucumber records each attempt.

## Watch a run live

Leave out `mode: 'trace'` (or the `--devtools-trace-*` options under pytest, and pass `--devtools` instead) to open the DevTools dashboard while the test runs. It shows each command and its screenshot as it happens. The element tree per step is recorded in trace mode only.

## Hand a failure to a coding agent

Every trace contains `transcript.md`, a Markdown summary of the test's commands with their selectors, values and errors. Point your agent at the failed test's trace and ask it to read `transcript.md` first, or click **Copy** on the player's **Transcript** tab. [AI Agents](/docs/ai-agents) covers the rest of that setup.

## Next steps

- [Mobile Testing](/docs/devtools/mobile): what each adapter captures on Android and iOS, native app network, and the runnable mobile examples.
- [Trace Mode](/docs/devtools/wdio/trace-mode): every trace option, including granularity and retention.
- [Trace Player](/docs/devtools/trace-player): the player's tabs, keyboard shortcuts and shareable links.
