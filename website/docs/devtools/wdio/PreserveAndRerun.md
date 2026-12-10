---
id: preserve-and-rerun
title: Preserve & Rerun (Compare)
description: "Snapshot a failing run and rerun the test in one click with Preserve & Rerun, then compare both runs to find what changed."
---

When a test fails, the usual debugging loop is: rerun it, then compare two walls of logs to work out what changed. Preserve & Rerun collapses that into a single click. It **snapshots the failing run and re-executes the test in one action**, then shows both runs side-by-side in a **Compare** view aligned command-by-command - so you can see exactly where the two diverged without re-reading anything.

This is the fastest way to diagnose a flaky test: the command that behaved differently between the pass and the fail is highlighted for you, along with the assertion that broke.

Available on every adapter - **WebdriverIO**, **[Selenium WebDriver](/docs/devtools/selenium)** (Node.js and Python), and **[Nightwatch.js](/docs/devtools/nightwatch)**. The rerun filter differs per framework (WebdriverIO `--spec` plus a grep, Selenium `--grep` / `--testNamePattern`, Nightwatch `DEVTOOLS_RERUN_LABEL`, pytest node ids); the dashboard is identical.

## Demo

![Preserve & Rerun Demo](/img/devtools/preserve-rerun.gif)

## How it works

1. Run your tests as normal. When a test finishes in a **failed** state, hover its row in the sidebar.
2. A bug-play icon (🐞▶) appears next to the regular ▶ rerun button. It only shows on failed test/suite rows, wherever a plain rerun is already supported (e.g. Cucumber scenarios at the scenario row, Mocha/Jasmine tests at the test or suite row).
3. Click it. DevTools captures a snapshot of the failing run, then re-launches just that test with the network responses the failing run recorded (see [Replay the recorded network, or rerun live](#replay-the-recorded-network-or-rerun-live)).
4. The **Compare** tab opens with the two runs aligned by command. The point of divergence and the assertion error (**Expected vs Received**) are called out.

## Replay the recorded network, or rerun live

Preserve & Rerun reruns the failure as it happened: with the network responses the failing run recorded. Once you have chosen **Rerun live** in Compare, Preserve & Rerun on that test reruns live too, until you choose **Replay network** again. The **Compare** tab then reruns the test against that same baseline, as often as you like, in two ways:

- **Replay network** reruns it with every `fetch` / `XMLHttpRequest` call answered from the baseline's recording instead of the server. A call is matched by method and URL, and by how many times the test had made it, so the third call to an endpoint gets the third recorded response. Counting starts when the test starts, so requests made by session setup and `before` hooks are left alone. In Firefox page loads and form submits are replayed too.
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

Replay needs WebDriver BiDi, which Chrome, Edge and Firefox provide. In Chrome and Edge page loads, scripts and images always reach the server: ChromeDriver cannot answer a page load held while a click or another WebDriver command waits for it. If the baseline recorded nothing this browser can be served (a server-rendered page in Chrome, or a Safari or Appium session), Preserve & Rerun reruns live instead and **Replay network** does not rerun, and a notice in the dashboard says why. A rerun browser without BiDi logs a warning and lets its requests reach the server.

## Key Features

- **One-click snapshot + rerun** - Preserve the failing run and re-execute it with its recorded network in a single action, no code changes or full-suite restart.
- **Command-by-command alignment** - Both runs are laid out side-by-side and aligned by command, so differences stand out instantly.
- **Failure point highlighted** - Jumps you straight to the command where the two runs diverged.
- **Assertion diff** - Shows the assertion that broke with Expected vs Received side-by-side.
- **Pop-out window** - Open the comparison in a separate, themed window for a roomier view.
- **Flaky-test triage** - See which command differed between a pass and a fail without re-reading logs.
- **Replay or rerun live** - Rerun against the same baseline with recorded or live API responses, to tell a data cause from a timing or code one.

## Limitations

- **Replay** serves only calls the page made with `fetch` or `XMLHttpRequest` (and, in Firefox, page loads whose HTML was recorded). A redirect is not replayed itself; the request it leads to is.
- **Cucumber**: per-step rerun is disabled because Cucumber's `--name` filter targets scenarios, not individual Gherkin steps. Scenario-level Preserve & Rerun still works.
