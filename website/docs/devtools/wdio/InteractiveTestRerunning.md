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
- **Same dashboard window** - Reruns spawn a fresh test process and stream into the existing dashboard window, without opening new tabs
- **Scrollable history** - Review any point in test execution
- **Watch mode** - Under `wdio run wdio.conf.ts --watch`, every run after a spec file changes reports to the same dashboard: the rerun attaches to the browser session the last run left open and shows as a fresh run

## Demo

### ▶️ Test Runner
![Test Runner Demo](/img/devtools/test-runner.gif)

### 🛠️ Test Rerunner
![Test Rerunner Demo](/img/devtools/test-rerunner.gif)

### 🛑 Stop Test Runner
![Stop Test Runner Demo](/img/devtools/stop-runner.gif)

### ⚡ Actions, Snapshot & Command Logs
![Actions, Snapshot & Command Logs Demo](/img/devtools/actions-command-logs.gif)
