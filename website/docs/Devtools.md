---
id: devtools
title: DevTools
description: "Visualize, control and inspect test runs in a browser-based debugging UI that works with WebdriverIO, Nightwatch.js and Selenium WebDriver."
---

DevTools helps you find out why an end-to-end test fails. It shows each step's screenshot, page, network requests and console output in a live dashboard while your tests run, and keeps the same in replayable trace files for failures in CI. It works with **WebdriverIO**, **Nightwatch.js**, **Selenium WebDriver** (any runner) and **Python Selenium**, in browsers and in Appium apps.

## What It Provides

- **Rerun tests selectively** - Click on any test case or suite to re-execute it instantly ([details](/docs/devtools/wdio/interactive-test-rerunning))
- **Preserve & Rerun (Compare)** - Snapshot a failing test, rerun it, and diff the two runs side-by-side aligned by command ([details](/docs/devtools/wdio/preserve-and-rerun))
- **Debug visually** - See live browser previews with automatic screenshots after each command
- **Track execution** - View detailed command logs with timestamps and results
- **Monitor network & console** - Inspect API calls and JavaScript logs ([network](/docs/devtools/wdio/network-logs) · [console](/docs/devtools/wdio/console-logs))
- **Navigate to code** - Jump directly to test source files with TestLens ([details](/docs/devtools/wdio/testlens))
- **Record sessions** - Continuous `.webm` video of the browser, per session ([details](/docs/devtools/wdio/screencast))
- **Mobile** - Appium sessions (mobile browser, native and hybrid apps) in live and trace mode ([details](/docs/devtools/mobile))
- **Trace mode** - Headless capture path producing a portable `trace.zip` artifact for offline replay or agentic consumption ([details](/docs/devtools/wdio/trace-mode))

## How It Works

1. Start your tests as normal
2. DevTools automatically opens a browser window at `http://localhost:3000`
3. The UI shows test hierarchy, browser preview, command timeline, and logs in real-time
4. After tests complete, click any test to rerun it; the rerun runs in a fresh test process and streams into the same dashboard window

## Choose Your Framework

- **[WebdriverIO](/docs/devtools/wdio)**: `@wdio/devtools-service` debugs WebdriverIO tests run with Mocha, Jasmine or Cucumber, in browsers and Appium apps.
- **[Nightwatch](/docs/devtools/nightwatch)**: `@wdio/nightwatch-devtools` debugs Nightwatch.js tests, in browsers and Appium apps, with no change to your tests.
- **[Selenium](/docs/devtools/selenium)**: `@wdio/selenium-devtools` debugs Selenium WebDriver tests in JavaScript run with Mocha, Jest, Cucumber or a plain script.
- **[Python Selenium](/docs/devtools/selenium)**: `selenium-devtools-py` debugs Python Selenium tests run with pytest or a plain script (see the Python tabs).

To open a trace file, run `show-trace`. It ships with each adapter and with `@wdio/devtools-backend`, the server behind the dashboard ([Trace Player](/docs/devtools/trace-player)).

## Debug a Failing Test

Step-by-step guides for finding why a test fails, on your machine, as a flaky test, or only in CI: [WebdriverIO](/docs/devtools/debug-webdriverio-tests), [Selenium](/docs/devtools/debug-selenium-tests) (JavaScript and Python) and [Nightwatch](/docs/devtools/debug-nightwatch-tests).
