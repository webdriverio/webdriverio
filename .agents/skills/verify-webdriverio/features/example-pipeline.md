# Example pipeline

A user installs WebdriverIO and runs an example. The script starts a real browser and a real driver, then performs the commands. That is the proof for session and browser behavior.

## Sub-features

- `example-standalone` starts Chrome headless through `remote()` and prints the loaded URL.
- `example-multi-remote-close-window` closes one instance's last window and uses the other instance in both BiDi and Classic.
- `example-css-custom-properties` reads CSS custom properties unchanged in Classic, BiDi and experimental BiDi sessions, including pseudo-elements and held frames.
- `example-debug` loads a local page object while a standalone session is paused.
- `example-mocha` runs the Mocha testrunner against Chrome and asserts the WebdriverIO docs title.
- `example-pageobject` runs a page-object suite against a real login form in Chrome.
- `example-frameworks` runs the Jasmine, Cucumber, multi-remote, custom reporter, and custom service testrunner examples.
- `example-bidi` runs a BiDi script that subscribes to browser log or network events, installs a preload script, mocks a request on two Chrome sessions, or traverses history with `back()` and `forward()`.
- `example-browser-breakpoints` pauses before a browser spec imports its application code.

## How to get to it (user POV)

- Standalone scripts: `examples/standalone/sample.js` and `examples/standalone/multi-remote-close-window.js`
- Standalone script: `examples/standalone/sample.js`
- CSS custom properties: `node examples/standalone/cssCustomProperties.js`
- Debug session: call `await browser.debug()` after navigation in a standalone script.
- Testrunner examples, from `examples/wdio`: `pnpm run test:mocha`, `test:jasmine`, `test:cucumber`, `test:multi-remote`, `test:customReporter`, `test:customService`
- Page objects: `examples/pageobject` then `pnpm run test`
- BiDi scripts: `examples/bidi/logging.js`, `examples/bidi/scripting.js`, `examples/bidi/multiremote-mock.js`, and `examples/bidi/history.js` (Chrome with `webSocketUrl: true`)
- Browser breakpoints: the Chrome attach example in `website/docs/ComponentTesting.md` under Debugging

## Driving it with the WebdriverIO harness

Preconditions:

- `.agents/resume` prints `Ready.`
- Google Chrome is installed. Both BiDi scripts request Chrome.
- No other example is already driving a browser you started.
- The machine can reach the URL the script opens.

- **Standalone Chrome.** Run `cd examples/standalone && node sample.js`. Exit 0 and stdout contains `https://webdriver.io/`. The script deletes the session. A thrown error prints `Something went wrong:` and still deletes the session; that is a failure.
- **Multi-remote last window.** Run `cd examples/standalone && node multi-remote-close-window.js`. Exit 0 and stdout contains both `BiDi: closed A; B remains usable` and `Classic: closed A; B remains usable`. Each mode starts two headless Chrome sessions, closes A, asserts B's title, then deletes the sessions. A failed assertion or cleanup makes the script fail.
- **CSS custom properties.** Run `node examples/standalone/cssCustomProperties.js`. Exit 0 and stdout contains `PASS classic:`, `PASS bidi:`, `PASS bidi-experimental:`, `PASS bidi held frame:` and `PASS bidi-experimental held frame:`. The script compares custom values to the DOM, including case-sensitive names, numeric and color strings, unset properties, `::before` and `::after`, with regular CSS controls. It opens a local `data:` page and deletes each session. Optional `CHROME_BINARY` and `CHROMEDRIVER_BINARY` select local binaries; `CHROME_NO_SANDBOX=1` disables the browser sandbox when the local environment requires it.
- **Debug session.** In the working directory, create `page.mjs` with `export default b => b.getTitle()`. At the debug prompt, run `import('./page.mjs').then(m => m.default(browser))`. Check the title. Change the function to return `b.getUrl()` and repeat with `./page.mjs?v=2`. Check the URL and resume with `.exit`.
- **Mocha testrunner.** Run `cd examples/wdio && pnpm run test:mocha`. Exit 0. The spec reporter shows the title assertion passing. `onPrepare` prints `let's go` and `onComplete` prints `that's it`.
- **Page objects.** Run `cd examples/pageobject && pnpm run test`. Exit 0. Specs assert `Your username is invalid!` and `You logged into a secure area!` on `http://the-internet.herokuapp.com`.
- **Other testrunner examples.** Run the matching script from `examples/wdio/package.json` (`test:jasmine`, `test:cucumber`, `test:multi-remote`, `test:customReporter`, `test:customService`). Exit 0 and the spec reporter shows passing tests.
- **BiDi logging.** Run `cd examples/bidi && node logging.js`. Exit 0 and stdout includes the log entry from `console.log('Hello Bidi')`.
- **BiDi scripting.** Run `cd examples/bidi && node scripting.js`. Exit 0 and stdout contains `foo`. The preload script sets `window.bar` to that value before the page loads.
- **BiDi multiremote mock.** Run `cd examples/bidi && node multiremote-mock.js`. Exit 0. Stdout contains `instances: myChromeBrowser,myOtherChromeBrowser`, `selected: myOtherChromeBrowser,myChromeBrowser`, `Multi-remote object has no instance named "missing"`, and a `myChromeBrowser calls:` line whose count is at least 1. The script deletes both sessions. A thrown error prints `Something went wrong:` and still deletes the sessions; that is a failure.
- **BiDi history.** Run `cd examples/bidi && node history.js`. Exit 0. Stdout contains `after back:` with a `webdriver.io` URL whose path is `/`, `after forward:` whose path contains `gettingstarted`, and `empty history back:` containing `no such history entry`. The script deletes the session.
- **Browser breakpoints.** Run the documented config with one passing spec that imports a module. At `Debug Mode Enabled`, attach to Chrome and set breakpoints on the first executable line of both files. Enter `wdioDebugContinue()`. Require a stop in the module, then the spec, then a passing run. Without `pauseBeforeSpec`, the same spec must pass unattended.
- **Proof.** Save output to `.agents/verify-artifacts/example-pipeline/`. `result.txt` quotes the URL, title, flash text, log entry, preload value, or mock instance lines the script asserted.

## Gotchas

- These examples open a real browser. Smoke cannot replace them.
- `examples/wdio/mocha/mocha.test.ts` asserts the live webdriver.io document title. A title change on that site fails the example even when the command works. Quote the actual title mismatch in `result.txt` instead of editing the assertion to force a pass.
- `sample.js` forces headless through `wdio:devtoolsOptions`. The `examples/wdio` configs request `browserName: 'chrome'` and do not set headless. If Chrome cannot open a window, say so and stop. Do not point the example at the mock service.
- `examples/cloudservices/` needs Sauce, BrowserStack, TestingBot, or Kobiton credentials. Without them the entry point is unreachable.
- One example at a time. Kill the PID you started. Do not kill every Chrome on the machine.
- `examples/bidi/multiremote-mock.js` starts two headless Chrome sessions. `examples/wdio/multiremote` still does not call `mock()`.
