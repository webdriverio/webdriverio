---
id: devtools
title: DevTools
description: "Visualize, control and inspect test runs in a browser-based debugging UI that works with WebdriverIO, Nightwatch.js and Selenium WebDriver."
---

DevTools shows what happened in each step of an end-to-end test, so you can find out why it failed. Use it to debug WebdriverIO, Nightwatch.js or Selenium tests, in JavaScript or Python, in browsers and Appium apps.

## Pick a mode

- **Live mode** opens a dashboard at `http://localhost:3000` while tests run. Each step shows its screenshot, page, network requests and console output.
- **Trace mode** writes a portable `trace.zip` per session by default, kept even when tests pass. For one zip per failed test, set `traceGranularity: 'test'` and `tracePolicy: 'retain-on-failure'`. Open it later, attach it to a CI run, or give it to an AI agent.

## Choose your framework

- [WebdriverIO](/docs/devtools/wdio): `@wdio/devtools-service` for Mocha, Jasmine or Cucumber.
- [Nightwatch](/docs/devtools/nightwatch): `@wdio/nightwatch-devtools`, with no change to your tests.
- [Selenium JavaScript](/docs/devtools/selenium): `@wdio/selenium-devtools` for Mocha, Jest, Cucumber or a plain script.
- [Selenium Python](/docs/devtools/selenium-python): `selenium-devtools-py` for pytest or a plain script. Live and trace modes only.
- [Mobile](/docs/devtools/mobile): Appium sessions in live and trace mode.

[Adapter Support and Limits](/docs/devtools/cross-framework) lists which features each adapter supports.

## Features

- [Rerun tests](/docs/devtools/dashboard#running-and-rerunning-tests) from the dashboard, one test or one suite at a time.
- [Preserve & Rerun](/docs/devtools/wdio/preserve-and-rerun) compares a failing run with a rerun, command by command.
- [Network logs](/docs/devtools/wdio/network-logs) and [console logs](/docs/devtools/dashboard#console-logs) for each step.
- [TestLens](/docs/devtools/dashboard#testlens) jumps from a test to its source file.
- [Screencast](/docs/devtools/wdio/screencast) records a video of each session.
- [Trace mode](/docs/devtools/wdio/trace-mode) and the [Trace Player](/docs/devtools/trace-player).
- [Masking](/docs/devtools/masking) hides passwords and secrets from the replayed page, rows and traces.
- [Allure](/docs/devtools/allure) reports, and [OpenTelemetry](/docs/devtools/opentelemetry) pushes trace artifacts to an OTLP collector.

To open a trace file, run `show-trace`. See the [Trace Player](/docs/devtools/trace-player) for details.

## Debug a failing test

Step-by-step guides for a failing test on your machine, a flaky test, or a test that fails only in CI: [WebdriverIO](/docs/devtools/debug-webdriverio-tests), [Selenium](/docs/devtools/debug-selenium-tests) (JavaScript and Python), [Nightwatch](/docs/devtools/debug-nightwatch-tests) and [Appium](/docs/devtools/debug-appium-tests).
