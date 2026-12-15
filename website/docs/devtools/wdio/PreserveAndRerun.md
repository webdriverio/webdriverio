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
3. Click it. DevTools captures a snapshot of the failing run, then re-launches just that test.
4. The **Compare** tab opens with the two runs aligned by command. The point of divergence and the assertion error (**Expected vs Received**) are called out.

## Key Features

- **One-click snapshot + rerun** - Preserve the failing run and re-execute it in a single action, no code changes or full-suite restart.
- **Command-by-command alignment** - Both runs are laid out side-by-side and aligned by command, so differences stand out instantly.
- **Failure point highlighted** - Jumps you straight to the command where the two runs diverged.
- **Assertion diff** - Shows the assertion that broke with Expected vs Received side-by-side.
- **Network differences** - Below the commands, Compare lists both runs' requests and marks each one whose order, status, response body or presence differs between them; with **Differences only** on, it lists only those. Each request shows the command it finished before, so a response that arrived before a click in one run and after it in the other is marked `order`; click its position to open that command. Requests are matched by method, path and call count, so changing hosts, ports and query strings do not count as differences. Each request shows its host, and requests to other sites than the page's (ads, analytics, fonts) are folded under **Other sites** with their own count, since they differ on every run.
- **Answer order** - A `fetch` or XHR answered before another in one run and after it in the other is marked `answer order`, and each run's cell shows its place among that run's answers ("answered 1st", "answered 2nd"). A test that fails on the same responses arriving in a different order shows the race here: a greeting drawn before the user it needs has answered, for example. Other sites' requests and failed ones are left out. A replay without a recorded order answers each recorded request as soon as the page asks, so the requests it answered carry neither mark nor a rank; its live requests still compare.
- **Response bodies side by side** - Click a request to open both runs' response bodies next to each other, with the lines that differ marked. JSON is indented one field per line, and every value stays as the server sent it.
- **The response behind the failure** - When the preserved run failed on a received value, such as `Received string: "playa"`, the response holding that value is marked `has "playa"` and listed first, even with **Differences only** on, and its matching lines are outlined. A value only counts on its own, so `100` is not found in `1000`.
- **Pop-out window** - Open the comparison in a separate, themed window for a roomier view.
- **Flaky-test triage** - See which command differed between a pass and a fail without re-reading logs.

## Limitations

- **Network order and clock skew**: a request's position is worked out from the browser's clock and each command's from the test runner's. On a remote grid whose clocks differ, a request can land on the wrong side of a command and show an `order` difference that did not happen.
- **Cucumber**: per-step rerun is disabled because Cucumber's `--name` filter targets scenarios, not individual Gherkin steps. Scenario-level Preserve & Rerun still works.
