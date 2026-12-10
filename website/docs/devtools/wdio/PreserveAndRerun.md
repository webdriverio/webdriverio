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

A replayed rerun answers each request with the body it had in the preserved run, but not in the same order. A test that fails only when the same responses arrive in a different order, a timing flake, still passes or fails at random when replayed. `recordOrder: true` records that order, so the preserved run keeps it next to its recorded responses.

With the option on, each page numbers the events that reach it from outside, in the order it saw them:

- a `fetch` or `XMLHttpRequest` answered, or failed;
- a `setTimeout` or `setInterval` callback, and an animation frame;
- a click, key press, input, change or form submit dispatched by the browser (events a page script creates itself are left out).

The WebdriverIO service also records where each test command fell in that order: before each command it reads the page's position, which costs one page call per command. Selenium (Node.js) and Nightwatch record the page's events only. The Python adapter does not record the order.

The order is kept only in live mode, with the test Preserve & Rerun preserves. Compare does not show it, reruns do not replay it in that order, and trace files do not include it. With the option off, the default, nothing is recorded and no extra calls are made.
