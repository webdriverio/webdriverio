---
title: "Catch a Flaky Test Once, Reproduce It Every Time"
authors: vishnuv688
---

A test passes nine times and fails on the tenth. You rerun it, it passes, and the failure is gone along with everything that caused it. Often the cause was never in the test at all: the server sent different data that one time, or two responses arrived in a different order.

WebdriverIO DevTools can now keep that failing run and play it back. **Replay network** reruns a failed test with the exact responses it received and, with `recordOrder` on, in the exact order its page saw them, so a failure that happened once fails again on every replay. It works with WebdriverIO, Selenium (JavaScript and Python) and Nightwatch.

<!-- truncate -->

<video controls playsInline width="100%" poster="/img/devtools/replay-network-poster.jpg">
  <source src="/img/devtools/replay-network.mp4" type="video/mp4" />
</video>

## Save the failure in one click

When a test fails in the [DevTools dashboard](/docs/devtools/dashboard), hover its row and click **Preserve & Rerun**. DevTools keeps the failing run as a baseline, reruns the test, and opens **Compare** with both runs side by side, aligned command by command, with the failing assertion called out.

From Compare you can rerun the test against that baseline as often as you like, in two ways:

- **Replay network** answers every `fetch` and `XMLHttpRequest` from the baseline's recording instead of the server.
- **Rerun live** lets the server answer.

## Replay and live together tell you why

Run both, and the pair of results points at the cause:

| Replay network | Rerun live | What it tells you |
|---|---|---|
| fails | passes | The responses, or the order they arrived in, caused the failure |
| passes | fails | Not the responses: look at the server or your setup |
| passes | passes | A timing issue in the browser that the replay cannot hold |
| fails | fails | Not flaky at all: the test or the app is broken |

You don't have to read the table yourself. Once a replayed and a live rerun have both finished, Compare states the reading under **Latest run**, for example "Failed when replayed, passed live: the recorded data caused it."

## Replaying the order, not only the data

Some tests fail on the same data arriving in a different order: the user's details answer before the settings the page needs, or a response lands just after a click instead of before it. Replaying the bodies alone would still pass or fail at random.

Turn on `recordOrder` and DevTools records the order each page saw its responses, timers, animation frames and input in, and where each test command fell in it:

```js
// wdio.conf.js
services: [['devtools', { recordOrder: true }]]
```

```js
// Selenium (JavaScript)
DevTools.configure({ recordOrder: true })
```

```js
// Nightwatch
const devtools = nightwatchDevtools({ bidi: true, recordOrder: true })
```

```ini
; pytest.ini (Python)
[pytest]
devtools = true
devtools_record_order = true
```

Replay network then holds every response, timer and frame and releases them one at a time in the recorded order, before the same test command as in the failing run. The page's clock moves only to each event's recorded time, and `Math.random` is seeded. A race that failed once now fails on every replay, so you can debug it, fix it, and watch the replay go green.

## A replay that checks itself

A replay is only useful if it really reproduces the recorded run, so every replay checks itself and Compare's reading starts with the result:

- "Replay followed the recording: 4 recorded events released in order, the page matched at every check" means the replayed pass or fail speaks for the original failure.
- "Replay left the recording: ..." names the first place it didn't, such as a recorded response the browser refused or a page that looks different from the recorded one, and gives no reading.

During a replay the server stays out of the picture. A `fetch` or XHR the recording doesn't have is refused before it leaves the page, and Compare lists what was blocked. A request whose URL changes every run, like a cache-busting query, still matches its recorded call.

Compare's network section helps you find the cause, too. It marks each request whose status, body or order differed between the two runs, ranks the answers by the order they arrived in ("answered 1st", "answered 2nd"), and puts the response holding the value your assertion failed on at the top of the list.

Replay needs WebDriver BiDi, so it runs in Chrome, Edge and Firefox. In Chrome and Edge, page loads, scripts and styles still come from the server; the data your app fetches is what gets replayed. The [Preserve & Rerun docs](/docs/devtools/wdio/preserve-and-rerun) cover every detail and limit.

## Try it

Replay network as described here ships in `@wdio/devtools-service` 11.4.0, `@wdio/selenium-devtools` 2.4.0, `@wdio/nightwatch-devtools` 2.4.0 and `selenium-devtools-py` 0.6.0. Update to those versions or later:

```sh
npm install --save-dev @wdio/devtools-service
npm install --save-dev @wdio/selenium-devtools
npm install --save-dev @wdio/nightwatch-devtools
pip install -U selenium-devtools-py
```

Then run your tests with the dashboard, wait for a failure, and click **Preserve & Rerun**. Start from [Getting Started](/docs/devtools/getting-started), and tell us what you find on [GitHub](https://github.com/webdriverio/devtools/issues) or in our [Discord](https://discord.webdriver.io).
