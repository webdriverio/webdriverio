---
id: interactive-test-rerunning
title: Interactive Test Rerunning & Visualization
description: "Watch tests run with live browser previews and per-command screenshots, then rerun single tests or suites from the DevTools UI."
---

Watch your tests execute in real-time with live browser previews and automatic screenshots captured after each WebDriver command. The UI displays a complete visual timeline of your test execution, showing the exact browser state at each step.

After your initial test run completes, click on any test case or suite in the DevTools UI to re-execute it instantly. This eliminates the need to restart your entire test runner or modify your code, dramatically speeding up debugging cycles.

**Key Features:**
- **Real-time visualization** - Automatic screenshot capture after every command (click, toBeExisting, etc.)
- **Live browser preview** - See your application's current state during test execution
- **Command timeline** - View detailed logs with timestamps for each action
- **Interactive rerunning** - Click any test or suite to re-execute it instantly
- **Run the failed tests in parallel** - **Run 3 failed** under the list of tests reruns just the failed ones, up to `parallel` suites at once (3 by default). **Run all** does the same, and also runs suites of one file beside each other with Mocha and Jasmine. Turn the **Parallel** switch below it off to run them one after the other, which suites that depend on each other need
- **Same dashboard window** - Reruns stream into the existing dashboard window, without opening new tabs
- **Reruns reuse a browser** - The first rerun of a spec file starts a browser and keeps it open; every later rerun of that file attaches to it, so it starts no launcher, driver or browser and loads pages from the browser's cache. The browser is reset before each such rerun (extra windows closed, cookies deleted, the last origin's storage cleared, the page left on `about:blank`). Run all, Cucumber, several capabilities and other runners start a fresh test process as before; turn it off with `warmReruns: false`. Stop ends the kept session, and closing the dashboard ends them all. The driver behind a kept session is stopped with it when WebdriverIO started that driver; a driver your config connects to (a `port`, a remote host or path, or cloud credentials) is left running. A rerun that exits before it reaches the kept session, such as one whose edited config fails to load, ends that session, so the next rerun of the file starts a fresh browser. So does a rerun killed or crashed before it finished cleaning up, since the session may still hold what that run set up
- **Scrollable history** - Review any point in test execution
- **Watch** - Rerun a test once, and each save of its file runs it again. It is on by default; turn it off with `watch: false`
- **WebdriverIO's own `--watch`** - Under `wdio run wdio.conf.ts --watch`, every run after a spec file changes reports to the same dashboard: the rerun attaches to the browser session the last run left open and shows as a fresh run

## Demo

### ▶️ Test Runner
![Test Runner Demo](/img/devtools/test-runner.gif)

### 🛠️ Test Rerunner
![Test Rerunner Demo](/img/devtools/test-rerunner.gif)

### 🛑 Stop Test Runner
![Stop Test Runner Demo](/img/devtools/stop-runner.gif)

### ⚡ Actions, Snapshot & Command Logs
![Actions, Snapshot & Command Logs Demo](/img/devtools/actions-command-logs.gif)
