---
id: preserve-and-rerun
title: Preserve & Rerun (Compare)
description: "Snapshot a failing run and rerun the test in one click with Preserve & Rerun, then compare both runs to find what changed."
---

When a test fails, the usual debugging loop is: rerun it, then compare two walls of logs to work out what changed. Preserve & Rerun collapses that into a single click. It **snapshots the failing run and re-executes the test in one action**, then shows both runs side-by-side in a **Compare** view aligned command-by-command - so you can see exactly where the two diverged without re-reading anything.

This is the fastest way to diagnose a flaky test: the command that behaved differently between the pass and the fail is highlighted for you, along with the assertion that broke.

Available on every adapter - **WebdriverIO**, **[Selenium WebDriver](/docs/devtools/selenium)** (JavaScript and Python), and **[Nightwatch.js](/docs/devtools/nightwatch)**. The rerun filter differs per framework (WebdriverIO `--spec` plus a grep, Selenium `--grep` / `--testNamePattern`, Nightwatch `DEVTOOLS_RERUN_LABEL`, pytest node ids); the dashboard is identical.

## Demo

![Preserve & Rerun Demo](/img/devtools/preserve-rerun.gif)

## How it works

1. Run your tests as normal. When a test finishes in a **failed** state, hover its row in the list of tests.
2. A compare icon (two arrows between two dots, the same one the **Compare** tab carries) appears next to the regular ▶ rerun button. It only shows on failed test/suite rows, wherever a plain rerun is already supported (e.g. Cucumber scenarios at the scenario row, Mocha/Jasmine tests at the test or suite row).
3. Click it. DevTools captures a snapshot of the failing run, then re-launches just that test with the network responses the failing run recorded (see [Replay the recorded network, or rerun live](#replay-the-recorded-network-or-rerun-live)).
4. The **Compare** tab opens with the two runs aligned by command. The point of divergence and the assertion error (**Expected vs Received**) are called out.

## Replay the recorded network, or rerun live

Preserve & Rerun reruns the failure as it happened: with the network responses the failing run recorded. Once you have chosen **Rerun live** in Compare, Preserve & Rerun on that test reruns live too, until you choose **Replay network** again. The **Compare** tab then reruns the test against that same baseline, as often as you like, in two ways:

- **Replay network** reruns it with every page load, form submit and `fetch` / `XMLHttpRequest` call answered from the baseline's recording instead of the server. A request is matched by method and URL, and by how many times the test had made it, so the third call to an endpoint gets the third recorded response. Counting starts when the test starts, so requests made by session setup and `before` hooks are left alone. A form submit that redirects takes its recorded redirect to the recorded page, and a call that failed in the preserved run fails again.
- **Rerun live** reruns the test against the real server.

Compare highlights the button the latest run came from. Run both and read them together:

| Rerun live | Replay network | What it tells you |
|---|---|---|
| passes | fails | The data the server sent that time caused the failure, and replay reproduces it on demand |
| fails | passes | Not the data: look at timing, ordering or the app |
| passes | passes | A timing race the recorded data does not reproduce |
| fails | fails | Not flaky: the test or the app is broken |

Compare reads the pair for you: once the latest replayed and the latest live rerun have both finished, the reading appears under **Latest run**, for example "Failed when replayed, passed live: the recorded data caused it." After only one of them, it names the rerun to try next. Only reruns started from the dashboard count: a run started from a terminal records nothing, and neither does a rerun started while that test is still running.

In a replayed rerun, Compare's network section marks each request answered from the recording as **replayed**, and the Network tab's request details say it was served from the baseline's recording. An unmarked request reached the server. Nightwatch marks them only with its `bidi: true` option, since without it its network rows do not come from WebDriver BiDi.

Replay needs WebDriver BiDi, which Chrome, Edge and Firefox provide. Scripts, stylesheets and images always reach the server. In Chrome and Edge page loads are answered over the browser's own DevTools address, because ChromeDriver cannot answer one held while a click or another WebDriver command waits for it; a remote grid that does not pass that address on lets them reach the server. Firefox follows no recorded redirect, so a page load that was redirected reaches the server there, and it needs a version that keeps response bodies for WebDriver BiDi to have page loads to replay. If the baseline recorded nothing to answer with (a Safari or Appium session), Preserve & Rerun reruns live instead and **Replay network** does not rerun, and a notice in the dashboard says why. A rerun browser without BiDi logs a warning and lets its requests reach the server.

## Key Features

- **One-click snapshot + rerun** - Preserve the failing run and re-execute it with its recorded network in a single action, no code changes or full-suite restart.
- **Command-by-command alignment** - Both runs are laid out side-by-side and aligned by command, so differences stand out instantly.
- **Failure point highlighted** - Jumps you straight to the command where the two runs diverged.
- **Assertion diff** - Shows the assertion that broke with Expected vs Received side-by-side.
- **Network differences** - Below the commands, Compare lists both runs' requests and marks each one whose order, status, response body or presence differs between them; with **Differences only** on, it lists only those. Each request shows the command it finished before, so a response that arrived before a click in one run and after it in the other is marked `order`; click its position to open that command. Requests are matched by method, path and call count, so changing hosts, ports and query strings do not count as differences. Each request shows its host, and requests to other sites than the page's (ads, analytics, fonts) are folded under **Other sites** with their own count, since they differ on every run.
- **Answer order** - A `fetch` or XHR answered before another in one run and after it in the other is marked `answer order`, and each run's cell shows its place among that run's answers ("answered 1st", "answered 2nd"). A test that fails on the same responses arriving in a different order shows the race here: a greeting drawn before the user it needs has answered, for example. Other sites' requests and failed ones are left out. A replay without a recorded order answers each recorded request as soon as the page asks, so the requests it answered carry neither mark nor a rank; its live requests still compare.
- **Response bodies side by side** - Click a request to open both runs' response bodies next to each other, with the lines that differ marked. JSON is indented one field per line, and every value stays as the server sent it.
- **The response behind the failure** - When the preserved run failed on a received value, such as `Received string: "playa"`, the response holding that value is marked `has "playa"` and listed first, even with **Differences only** on, and its matching lines are outlined. A value only counts on its own, so `100` is not found in `1000`.
- **Pop-out window** - Open the comparison in a separate, themed window for a roomier view.
- **Flaky-test triage** - See which command differed between a pass and a fail without re-reading logs.
- **Replay or rerun live** - Rerun against the same baseline with recorded or live API responses, to tell a data cause from a timing or code one.

## Limitations

- **Replay** serves page loads whose HTML was recorded and calls the page made with `fetch` or `XMLHttpRequest`. The recording masks `Set-Cookie` values, so a replayed login sets no session cookie, and the server sees none of the replayed requests: a page or script that still reaches it is answered as for a visitor who never logged in.
- **Network order and clock skew**: a request's position is worked out from the browser's clock and each command's from the test runner's. On a remote grid whose clocks differ, a request can land on the wrong side of a command and show an `order` difference that did not happen.
- **Cucumber**: per-step rerun is disabled because Cucumber's `--name` filter targets scenarios, not individual Gherkin steps. Scenario-level Preserve & Rerun still works.

## Recording the order of page events

A replayed rerun answers each request with the body it had in the preserved run. A test that fails only when the same responses arrive in a different order, a timing flake, would still pass or fail at random if the replay ignored that order. `recordOrder: true` records it, and Replay network then repeats it.

With the option on, each page numbers the events that reach it from outside, in the order it saw them:

- a `fetch` or `XMLHttpRequest` answered, or failed;
- a `setTimeout` or `setInterval` callback, and an animation frame;
- a click, key press, input, change or form submit dispatched by the browser (events a page script creates itself are left out).

Each test command is placed in that order too: before it runs, the adapter reads the page's position, which costs one page call per command. Every adapter records it: WebdriverIO, Nightwatch and Selenium in JavaScript with `recordOrder: true`, and Selenium for Python with `record_order` (see [Selenium](/docs/devtools/selenium)). The order is kept with the test Preserve & Rerun preserves, and trace files carry it as `trace.order`. With the option off, the default, nothing is recorded and no extra calls are made.

### Replaying in the recorded order

When the preserved run recorded its order, Replay network replays that order as well as the bodies. Each `fetch` or `XMLHttpRequest` answer, timer and animation frame is held, then released one at a time in the order the preserved run's page saw it, before the test command that came after it in that run. The page's clock moves only to each released event's recorded time, and `Math.random` is seeded. A failure caused by the order things happened in, such as one answer arriving before another or after a click, then fails on every replay.

What the replay cannot follow (a request the page never makes, a timer it never sets) is skipped and logged, and the test's own assertions decide the result. Only the top frame is ordered, and a held timer the replay has not released 5 seconds after it was due runs on its own, so a script waiting on it cannot hang.

### Order marks in Compare

Compare's network section marks a request `order` when its response arrived before a command in one run and after it in the other, and `answer order` when it was answered before another request in one run and after it in the other. Each `fetch` or XHR answered in both runs shows its place among that run's answers ("answered 1st"), red where it moved. With `recordOrder`, the line under the verdict also says the order the failed run's page saw its answers, timers and input in, for example "Failed run's page saw: answer /settings › timer › answer /user › click", so a replay that kept that order, and so matches it on every row, still names it.

A replay without a recorded order answers each recorded request as soon as the page asks, so the requests it answered carry neither mark nor a rank; its live requests still compare.

### Whether a replay followed the recording

Every replay checks itself against the recording, and Compare's reading under **Latest run** starts with the result. There is no separate mode to choose.

- "Replay followed the recording: 4 recorded events released in order, the page matched at every check" means the replay stood for the recorded run, so its pass or fail reads the baseline.
- "Replay left the recording: ..." names the first place it did not, and then gives no reading, since that pass or fail is not one of the baseline. Such places include requests the replay could not intercept (no WebDriver BiDi), a recorded event it could not release, a recorded command the test ended before, a call to a recorded URL that reached the server (the recording has no response for it, or the browser refused the recorded one), or the page looking different from the recorded page.
- A replay without a recorded order says how many recorded responses it served. A page the recording could not keep, such as a download, is let through and named as a request that reached the server. The recording masks cookies, so the browser does not get them from a replay; when one fails otherwise than its baseline did, the reading says which responses set some.

WebdriverIO, Selenium (JavaScript) and Nightwatch compare the page with the recording when the run recorded its order. Selenium for Python reports the events and calls, without the page comparison.

### Requests the recording does not have

A `fetch` or `XMLHttpRequest` the recording does not have never reaches the server during a replay. The page refuses one whose method and path the preserved run never requested before it leaves, as a network error would, and a call beyond the ones the recording made to a URL is failed at the intercept. A request whose URL changes every run, such as a cache-busting or session query, still matches: when its exact URL misses, it takes the next recorded call to the same method and path.

A call the recorded run never got an answer to, such as a long poll still open when it ended, stays open in the replay until the run ends, when it is failed so none outlives the run; the replay counts it neither as served nor as reaching the server. A recorded response with no content (a 204 beacon) is served from the recording.

A replay that blocked requests still followed the recording, and Compare's reading adds what it blocked, for example "1 request the recording does not have was blocked (first: GET http://127.0.0.1:4570/extra)". Scripts, stylesheets, fonts, images and pages the recording does not have still reach the server, and only the top frame is guarded.
