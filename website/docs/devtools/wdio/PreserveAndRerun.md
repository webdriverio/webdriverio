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
- **Pop-out window** - Open the comparison in a separate, themed window for a roomier view.
- **Flaky-test triage** - See which command differed between a pass and a fail without re-reading logs.

## Limitations

- **Cucumber**: per-step rerun is disabled because Cucumber's `--name` filter targets scenarios, not individual Gherkin steps. Scenario-level Preserve & Rerun still works.

## Recording the order of page events

A replayed rerun answers each request with the body it had in the preserved run. A test that fails only when the same responses arrive in a different order, a timing flake, would still pass or fail at random if the replay ignored that order. `recordOrder: true` records it, and Replay network then repeats it.

With the option on, each page numbers the events that reach it from outside, in the order it saw them:

- a `fetch` or `XMLHttpRequest` answered, or failed;
- a `setTimeout` or `setInterval` callback, and an animation frame;
- a click, key press, input, change or form submit dispatched by the browser (events a page script creates itself are left out).

Each test command is placed in that order too: before it runs, the adapter reads the page's position, which costs one page call per command. Every adapter records it: WebdriverIO, Selenium (Node.js) and Nightwatch with `recordOrder: true`, and the Python adapter with `record_order` (see [Selenium](/docs/devtools/selenium)). The order is kept with the test Preserve & Rerun preserves, and trace files carry it as `trace.order`. With the option off, the default, nothing is recorded and no extra calls are made.

### Replaying in the recorded order

When the preserved run recorded its order, Replay network replays that order as well as the bodies. Each `fetch` or `XMLHttpRequest` answer, timer and animation frame is held, then released one at a time in the order the preserved run's page saw it, before the test command that came after it in that run. The page's clock moves only to each released event's recorded time, and `Math.random` is seeded. A failure caused by the order things happened in, such as one answer arriving before another or after a click, then fails on every replay.

What the replay cannot follow, such as a request the page never makes or a timer it never sets, is skipped and logged, and the test's own assertions decide the result. Only the top frame is ordered, and a held timer the replay has not released 5 seconds after it was due runs on its own, so a script waiting on it cannot hang.

### Replay strict

Replay strict (WebdriverIO) replays in order and also checks each step against the recording: what the page looked like before each released event and each command, what the page did between events (requests made, timers and frames asked for or cleared), and that each released event reached the page. At the first difference, Compare shows where it happened, for example "The page after answer GET /settings differs from the recording", in place of the pass or fail. Past that point the replay no longer stands for the recorded run. Use it to tell a test or app that changed since the recording from a failure the recording explains.

Recording what strict mode compares costs one hash of the page's DOM per event and per command, taken again only after the DOM changed, and a short list of what the page did between events.
