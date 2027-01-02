---
id: debugging
title: Debugging
description: "Debug WebdriverIO tests with browser.debug, DevTools replay of failed runs, VS Code or WebStorm breakpoints, strategies for flaky tests, and CPU and heap profiling."
---

Debugging is significantly more difficult when several processes spawn dozens of tests in multiple browsers.

<iframe width="560" height="315" src="https://www.youtube.com/embed/_bw_VWn5IzU" frameborder="0" allowFullScreen></iframe>

For starters, it is extremely helpful to limit parallelism by setting `maxInstances` to `1`, and targeting only those specs and browsers that need to be debugged.

In `wdio.conf`:

```js
export const config = {
    // ...
    maxInstances: 1,
    specs: [
        '**/myspec.spec.js'
    ],
    capabilities: [{
        browserName: 'firefox'
    }],
    // ...
}
```

## The Debug Command

In many cases, you can use [`browser.debug()`](/docs/api/browser/debug) to pause your test and inspect the browser.

Your command line interface will also switch into REPL mode. This mode allows you to fiddle around with commands and elements on the page. In REPL mode, you can access the `browser` object&mdash;or `$` and `$$` functions&mdash;like you can in your tests.

When using `browser.debug()`, you will likely need to increase the timeout of the test runner to prevent the test runner from failing the test for taking to long.  For example:

In `wdio.conf`:

```js
jasmineOpts: {
    defaultTimeoutInterval: (24 * 60 * 60 * 1000)
}
```

See [timeouts](timeouts) for more information on how to do that using other frameworks.

To proceed with the tests after debugging, in the shell use `^C` shortcut or the `.exit` command.

### Pause for a coding agent (`--debug=agent`)

`wdio run --debug=agent` raises the framework timeout to 24 hours and pauses the worker when a spec calls `await browser.debug()` or when a test fails. The run prints a line like:

```text
Paused in cart.e2e.ts › adds a blue t-shirt. Inspect with `wdio session -s debug-0-0 snapshot`, continue with `wdio session -s debug-0-0 resume`.
```

Inspect the paused browser with [`wdio session`](/docs/session/debug) (`snapshot`, `exec`, …), then `wdio session -s debug-0-0 resume` to continue. `wdio session -s debug-0-0 close` fails the paused test with `Session closed from wdio session`. The session name is `debug-<cid>` (`debug-0-0` for the first worker). The rest of that workflow is in the [WebdriverIO Session](/docs/session) section.

## Replay a failed test with DevTools

`browser.debug()` pauses a test that is still running. To find out why a test already failed, including one that fails only in CI, [WebdriverIO DevTools](/docs/devtools) records each command's page, screenshot, network requests and console output, so you can step through the run afterwards. Install `@wdio/devtools-service`, add `'devtools'` to `services` in `wdio.conf`, run the failing spec, and select the failed command in the dashboard. In CI, trace mode keeps a replayable file of each failed test.

The [Debug WebdriverIO Tests](/docs/devtools/debug-webdriverio-tests) guide walks through a failing test on your machine, a test that fails only in CI, and a flaky test. The same works for [Selenium](/docs/devtools/debug-selenium-tests) (JavaScript and Python) and [Nightwatch](/docs/devtools/debug-nightwatch-tests) tests.

## Dynamic configuration

Note that `wdio.conf.js` can contain Javascript. Since you probably do not want to permanently change your timeout value to 1 day, it can be often helpful to change these settings from the command line using an environment variable.

Using this technique, you can dynamically change the configuration:

```js
const debug = process.env.DEBUG
const defaultCapabilities = ...
const defaultTimeoutInterval = ...
const defaultSpecs = ...

export const config = {
    // ...
    maxInstances: debug ? 1 : 100,
    capabilities: debug ? [{ browserName: 'chrome' }] : defaultCapabilities,
    execArgv: debug ? ['--inspect'] : [],
    jasmineOpts: {
      defaultTimeoutInterval: debug ? (24 * 60 * 60 * 1000) : defaultTimeoutInterval
    }
    // ...
}
```

You can then prefix the `wdio` command with the `debug` flag:

```
$ DEBUG=true npx wdio wdio.conf.js --spec ./tests/e2e/myspec.test.js
```

...and debug your spec file with the DevTools!

## Debugging with Visual Studio Code (VSCode)

For tests that run in a Node.js worker, VS Code can attach automatically or through a launch configuration. For component tests that use `runner: 'browser'`, see [Browser runner breakpoints](#browser-runner-breakpoints).

### VSCode Toggle Auto Attach

You can automatically attach the debugger by following these steps in VSCode:
 - Press CMD + Shift + P (Linux and Macos) or CTRL + Shift + P (Windows)
 - Type "attach" into the input field
 - Select "Debug: Toggle Auto Attach"
 - Select "Only With Flag"

 That's it! Now when you run your tests (remember you will need the --inspect flag set in your config as shown earlier) it will automatically start the debugger and stop on the first breakpoint that it reaches.

### VSCode Configuration file

It's possible to run all or selected spec file(s). Debug configuration(s) have to be added to `.vscode/launch.json`, to debug selected spec add the following config:
```
{
    "name": "run select spec",
    "type": "node",
    "request": "launch",
    "args": ["wdio.conf.js", "--spec", "${file}"],
    "cwd": "${workspaceFolder}",
    "autoAttachChildProcesses": true,
    "program": "${workspaceRoot}/node_modules/@wdio/cli/bin/wdio.js",
    "console": "integratedTerminal",
    "skipFiles": [
        "${workspaceFolder}/node_modules/**/*.js",
        "${workspaceFolder}/lib/**/*.js",
        "<node_internals>/**/*.js"
    ]
},
```

To run all spec files remove `"--spec", "${file}"` from `"args"`

Example: [.vscode/launch.json](https://github.com/mgrybyk/webdriverio-devtools/blob/master/.vscode/launch.json)

Additional info: https://code.visualstudio.com/docs/nodejs/nodejs-debugging

### Browser runner breakpoints

The [browser runner](/docs/runner#browser-runner) runs the spec and the application code in the same browser tab. To debug even a fast test on its first run, let Mocha load the suite and wait while you attach VS Code to Chrome.

Use a local debug configuration with a single Chrome instance. If your project uses a browser runner preset, keep that preset in your debug configuration.

```ts title="wdio.browser-debug.conf.ts"
export const config: WebdriverIO.Config = {
    runner: 'browser',
    framework: 'mocha',
    specs: ['./test/**/*.test.ts'],
    maxInstances: 1,
    capabilities: [{
        browserName: 'chrome',
        'goog:chromeOptions': { args: ['--remote-debugging-port=9222'] }
    }],
    mochaOpts: { ui: 'bdd', delay: true, timeout: 10 * 60 * 1000 }
}
```

Add this browser debugger to VS Code. Set `webRoot` to your browser runner's project root. If port `9222` is in use, choose a free port in both configurations.

```json title=".vscode/launch.json"
{
    "version": "0.2.0",
    "configurations": [{
        "name": "Attach to WebdriverIO browser tests",
        "type": "chrome",
        "request": "attach",
        "address": "127.0.0.1",
        "port": 9222,
        "webRoot": "${workspaceFolder}"
    }]
}
```

1. Run `npx wdio run wdio.browser-debug.conf.ts --spec ./test/tally.test.ts` from the project root, using your spec path.
2. When the test page has loaded, start **Attach to WebdriverIO browser tests** in VS Code. Set breakpoints inside the test and the source function it calls. You can use the original TypeScript files.
3. In VS Code's **Debug Console**, enter `window.run()` to start the delayed suite. Press **Continue** at each breakpoint. WebdriverIO reports the result when the spec finishes.

## Dynamic Repl with Atom

If you are an [Atom](https://atom.io/) hacker you can try [`wdio-repl`](https://github.com/kurtharriger/wdio-repl) by [@kurtharriger](https://github.com/kurtharriger) which is a dynamic repl that allows you to execute single code lines in Atom. Watch [this](https://www.youtube.com/watch?v=kdM05ChhLQE) YouTube video to see a demo.

## Debugging with WebStorm / Intellij
You can create a node.js debug configuration like this:
![Screenshot from 2021-05-29 17-33-33](https://user-images.githubusercontent.com/18728354/120088460-81844c00-c0a5-11eb-916b-50f21c8472a8.png)
Watch this [YouTube Video](https://www.youtube.com/watch?v=Qcqnmle6Wu8) for more information about how to make a configuration.

## Debugging flaky tests

Flaky tests can be really hard to debug so here are some tips how you can try and get that flaky result you got in your CI, reproduced locally.

### Compare a failed run with a passing one
DevTools [Preserve & Rerun](/docs/devtools/wdio/preserve-and-rerun) keeps the failed run, reruns the test, and lines the two runs up command by command, with their network and console, so the first point where they differ is highlighted. See [Debug a flaky test](/docs/devtools/debug-webdriverio-tests#debug-a-flaky-test).

### Network
To debug network related flakiness use the [throttleNetwork](https://webdriver.io/docs/api/browser/throttleNetwork) command.
```js
await browser.throttleNetwork('Regular3G')
```

### Rendering speed
To debug device speed related flakiness use the [throttleCPU](https://webdriver.io/docs/api/browser/throttleCPU) command.
This will cause your pages to render slower which can be caused by many things like running multiple processes in your CI which could be slowing down your tests.
```js
await browser.throttleCPU(4)
```

### Test execution speed

If your tests do not seem to be affected it is possible that WebdriverIO is faster than the update from the frontend framework / browser. This happens when using synchronous assertions since WebdriverIO has no chance to retry these assertions anymore. Some examples of code that can break because of this:
```js
expect(elementList.length).toEqual(7) // list might not be populated at the time of the assertion
expect(await elem.getText()).toEqual('this button was clicked 3 times') // text might not be updated yet at the time of assertion resulting in an error ("this button was clicked 2 times" does not match the expected "this button was clicked 3 times")
expect(await elem.isDisplayed()).toBe(true) // might not be displayed yet
```
To resolve this problem, asynchronous assertions should be used instead. The above examples would looks like this:
```js
await expect(elementList).toBeElementsArrayOfSize(7)
await expect(elem).toHaveText('this button was clicked 3 times')
await expect(elem).toBeDisplayed()
```
Using these assertions, WebdriverIO will automatically wait until the condition matches. When asserting text this means that the element needs to exist and the text needs to be equal to the expected value.
We talk more about this in our [Best Practices Guide](https://webdriver.io/docs/bestpractices#use-the-built-in-assertions).

## Performance Profiling

WebdriverIO allows you to capture performance profiles of your tests to identify bottlenecks in your test execution or memory leaks. This uses Node.js native profiling capabilities.

### CPU Profiling

To capture a CPU profile, you can use the `--cpu-prof` CLI flag or set `cpuProf: true` in your configuration.

```bash
npx wdio run wdio.conf.js --cpu-prof
```

This will generate a `.cpuprofile` file in the `./profiles` directory (default) for each worker process. You can load this file into **Chrome DevTools > Performance > Load Profile** to analyze the execution.

### Heap Profiling

To capture a Heap profile, use the `--heap-prof` CLI flag or set `heapProf: true` in your configuration.

```bash
npx wdio run wdio.conf.js --heap-prof
```

This generates a `.heapprofile` file in the `./profiles` directory (uses sampling heap profiler). You can load this into **Chrome DevTools > Memory > Load** to analyze memory usage.

### Timing Metrics

When profiling is enabled, WebdriverIO also automatically logs timing metrics for the setup, execution, and teardown phases of your test, helping you understand where time is being spent.

```
📊 Performance Metrics:
────────────────────────────────────────
  Setup:     1.25s
  Execution: 3.42s
  Teardown:  0.15s
```