---
id: preserve-and-rerun
title: Preserve & Rerun (Compare)
description: "Snapshot a failing run and rerun the test in one click with Preserve & Rerun, then compare both runs to find what changed."
---

Preserve & Rerun snapshots a failed test and reruns it in one click. The **Compare** view then shows both runs side by side, aligned command by command. Use it to find why a test fails only sometimes. It works on WebdriverIO, Selenium (JavaScript and Python) and Nightwatch. The rerun filter differs per framework; the dashboard is the same.

![Preserve & Rerun Demo](/img/devtools/preserve-rerun.gif)

## Outcome of the two reruns

After a snapshot, Compare offers two reruns. **Replay network** answers each request from the failing run's recording. **Rerun live** hits the real server. Run both and read the pair together:

| Rerun live | Replay network | What it tells you |
|---|---|---|
| passes | fails | The data the server sent that time caused the failure, and replay reproduces it on demand |
| fails | passes | Not the data: look at timing, ordering or the app |
| passes | passes | A timing race the recorded data does not reproduce |
| fails | fails | Not flaky: the test or the app is broken |

Compare states the reading under **Latest run** once both reruns have finished. After one of them, it names the rerun to try next. Only reruns started from the dashboard count.

## Run a preserved rerun

1. Run your tests. When a test fails, hover its row in the sidebar.
2. Click the bug-and-play icon next to the ▶ button. It appears only on failed test and suite rows where a plain rerun is supported.
3. DevTools snapshots the failing run, then reruns that test with the network responses the failing run recorded.
4. The **Compare** tab opens. It marks the command where the runs diverged, and the assertion error (**Expected vs Received**).

## Replay network

Replay answers each `fetch` and XHR call from the recording. A call is matched by method, URL and count, so the third call to an endpoint gets the third recorded response. Counting starts when the test starts, so session setup and `before` hooks are not affected. In Firefox, page loads and form submits are replayed too.

Compare marks each replayed request as **replayed** in its network section, and the Network tab's request details say so. An unmarked request reached the server. Nightwatch marks requests only with its `bidi: true` option.

After you choose **Rerun live** in Compare, Preserve & Rerun reruns that test live until you choose **Replay network** again.

## What Compare shows

- **Alignment.** Both runs are aligned by command. The failure point is highlighted, with the assertion diff.
- **Network differences.** Compare lists requests whose order, status, response body or presence differs. Requests match by method, path and call count, so changes to host, port or query do not count. Requests to other sites are folded under **Other sites**.
- **Answer order.** `answer order` marks a `fetch` or XHR answered before another request in one run and after it in the other.
- **Response bodies.** Click a request to see both runs' bodies side by side, with differing lines marked. JSON is indented one field per line.
- **The response behind the failure.** When the failure shows a received value, such as `Received string: "playa"`, the response holding it is listed first, marked `has "playa"`, even with **Differences only** on. A value matches only as a whole, so `100` does not match `1000`.
- **Pop-out window.** Open the comparison in a separate, themed window.

## Limits

- Replay serves only `fetch` and XHR calls, plus page loads whose HTML was recorded in Firefox. A redirect is not replayed; the request it leads to is.
- Replay needs WebDriver BiDi, which Chrome, Edge and Firefox provide. In Chrome and Edge, page loads, scripts and images always reach the server, because ChromeDriver cannot hold a page load while a command waits for it.
- If the baseline recorded nothing replayable (a server-rendered page in Chrome, or a Safari or Appium session), **Replay network** does not rerun. A notice in the dashboard says why, and the rerun goes live.
- A rerun browser without BiDi logs a warning and sends its requests to the server.
- Request order uses the browser's clock and command order uses the test runner's clock. On a remote grid with skewed clocks, a request can show a false `order` difference.
- Cucumber: per-step rerun is disabled, because Cucumber's `--name` filter targets scenarios. Scenario-level Preserve & Rerun works.

## Advanced: recorded order

Replay answers each request with the body from the preserved run, but a test that fails only when responses arrive in a different order can still pass or fail at random. Set `recordOrder: true` to record the order and have Replay network repeat it. On the Python adapter, use `record_order`; see [Selenium (Python)](/docs/devtools/selenium-python).

With the option on, each page numbers the events it receives from outside, in the order it saw them:

- a `fetch` or XHR answered or failed, a timer callback and an animation frame;
- a click, key press, input, change or form submit dispatched by the browser. Events the page creates itself are left out.

Each test command is placed among these events. Reading the page's position before each command adds a small cost. The order is kept with the preserved test and written to trace files as `trace.order`. Without the option, nothing is recorded.

When the preserved run recorded its order, Replay network releases each answer, timer and frame one at a time, in the order the preserved page saw them. The page clock moves to each event's recorded time, and `Math.random` is seeded. Events the replay cannot follow are skipped and logged, and the test's assertions decide the result. Only the top frame is ordered. A held timer not released 5 seconds after it was due runs on its own.

Every replay checks itself against the recording, and the **Latest run** reading starts with the result. "Replay followed the recording" means its pass or fail reflects the baseline. "Replay left the recording" names the first place it diverged and gives no reading. WebdriverIO, Selenium (JavaScript) and Nightwatch check the page as well when the order was recorded. Python reports events and calls only.

A `fetch` or XHR that the recording does not have is failed at the intercept, so it never reaches the server. A URL that changes every run, such as a cache-busting query, still matches the next recorded call to the same method and path.
