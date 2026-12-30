---
id: testlens
title: TestLens
description: "Jump from a test or command in the DevTools UI straight to its source line, in the Source tab or in VS Code, with TestLens."
---

TestLens provides intelligent code navigation between the DevTools UI and your test source files. Click on any test or command in the UI to open its source at the exact line in the dashboard's **Source** tab, and from there open the file in VS Code.

**How It Works:**
- **Visual test hierarchy** - See your test structure (suites, tests, scenarios) in a tree view
- **Source mapping** - Each test links to its exact location in your source files
- **One-click navigation** - Click any test or command to show its source line in the **Source** tab
- **Every file of the run** - The file's name in the **Source** tab lists every file the run captured or called from, the selected step's own first with its command and line; more than eight can be searched
- **Back to the step** - The chip beside the name goes to the step's line, or back to the step from another file, and is red when the step failed
- **Editor link** - The Source tab's **Open in editor** link opens the file at that line in VS Code (`vscode://file/...`)

This seamless connection between UI and code speeds up debugging by eliminating manual code searching when investigating test failures.

## Demo

### 🔍︎ TestLens
![TestLens Demo](/img/devtools/testlens.gif)
