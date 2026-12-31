# Changelog

> **Tags:**
> - :boom:       [Breaking Change]
> - :eyeglasses: [Spec Compliancy]
> - :rocket:     [New Feature]
> - :bug:        [Bug Fix]
> - :memo:       [Documentation]
> - :house:      [Internal]
> - :nail_care:  [Polish]

_Note: Gaps between patch versions are faulty, broken or test releases._

See [CHANGELOG - v4](https://github.com/webdriverio-boneyard/v4/blob/master/CHANGELOG.md).

See [CHANGELOG - v5](https://github.com/webdriverio/webdriverio/blob/v5/CHANGELOG.md).

See [CHANGELOG - v6](https://github.com/webdriverio/webdriverio/blob/v6/CHANGELOG.md)

See [CHANGELOG - v7](https://github.com/webdriverio/webdriverio/blob/v7/CHANGELOG.md)

See [CHANGELOG - v8](https://github.com/webdriverio/webdriverio/blob/v8/CHANGELOG.md)

---

## v10.3.0 (2026-12-31)

#### :rocket: New Feature
* `wdio-protocols`, `webdriverio`
  * [#16677](https://github.com/webdriverio/webdriverio/pull/16677) feat(webdriverio): support Firefox private browsing for extension installs ([@Cassian433](https://github.com/Cassian433))
* `create-wdio`, `wdio-cli`
  * [#16520](https://github.com/webdriverio/webdriverio/pull/16520) feat(create-wdio): offer Vitest in the wizard, and add a Vitest framework guide ([@Winify](https://github.com/Winify))
* `wdio-cli`, `wdio-config`, `wdio-local-runner`, `wdio-types`
  * [#16169](https://github.com/webdriverio/webdriverio/pull/16169) feat(@wdio/cli): add globalTimeout to stop a test run before CI kills it ([@gjreddy](https://github.com/gjreddy))
* `wdio-session`
  * [#16464](https://github.com/webdriverio/webdriverio/pull/16464) feat(session): add experimental in-process launch entry ([@Winify](https://github.com/Winify))
  * [#16466](https://github.com/webdriverio/webdriverio/pull/16466) feat(session): emit action events from agent sessions ([@Winify](https://github.com/Winify))
* `wdio-cli`, `wdio-runner`, `wdio-types`, `webdriverio`
  * [#16609](https://github.com/webdriverio/webdriverio/pull/16609) feat(@wdio/runner): attach multi-remote workers to their running sessions ([@Winify](https://github.com/Winify))
* `wdio-utils`
  * [#16682](https://github.com/webdriverio/webdriverio/pull/16682) feat(@wdio/utils): fail the test if beforeTest or afterTest throws a SevereServiceError ([@christian-bromann](https://github.com/christian-bromann))

#### :bug: Bug Fix
* `wdio-browser-runner`, `wdio-cli`
  * [#16757](https://github.com/webdriverio/webdriverio/pull/16757) refactor(@wdio/cli): replace per-method Lodash packages with native code ([@christian-bromann](https://github.com/christian-bromann))
* `webdriverio`
  * [#16649](https://github.com/webdriverio/webdriverio/pull/16649) fix(webdriverio): support -android class chain as a direct selector strategy ([@ducnt3](https://github.com/ducnt3))
  * [#15973](https://github.com/webdriverio/webdriverio/pull/15973) fix(webdriverio): keep a multi-remote test running when one instance closes its last window ([@woahwhattheheck](https://github.com/woahwhattheheck))
  * [#16726](https://github.com/webdriverio/webdriverio/pull/16726) [het] fix(webdriverio): keep fixed elements in the viewport when emulating a mobile device in Chrome ([@avihet1405](https://github.com/avihet1405))
  * [#16428](https://github.com/webdriverio/webdriverio/pull/16428) fix(webdriverio): list each BiDi sub-request once in request.children and match responses by id ([@icguner](https://github.com/icguner))
  * [#16431](https://github.com/webdriverio/webdriverio/pull/16431) fix(webdriverio): support CSS custom properties in getCSSProperty ([@ML642](https://github.com/ML642))
  * [#16357](https://github.com/webdriverio/webdriverio/pull/16357) fix(webdriverio): don't pass the document element with the document as start nodes ([@ravendarque](https://github.com/ravendarque))
  * [#16402](https://github.com/webdriverio/webdriverio/pull/16402) fix(webdriverio): don't return a not found element without an id from the implicit wait ([@ravendarque](https://github.com/ravendarque))
  * [#16401](https://github.com/webdriverio/webdriverio/pull/16401) fix(webdriverio): preserve commas in quoted font families ([@ML642](https://github.com/ML642))
  * [#16375](https://github.com/webdriverio/webdriverio/pull/16375) fix(webdriverio): find an element again after a navigation that the page started in Chrome BiDi ([@DanLambe](https://github.com/DanLambe))
  * [#16399](https://github.com/webdriverio/webdriverio/pull/16399) fix(webdriverio): use the default script timeout when the driver answers no timeouts ([@plum117](https://github.com/plum117))
  * [#16396](https://github.com/webdriverio/webdriverio/pull/16396) fix(webdriverio): wait the full timeout when the clock moves during the last check ([@plum117](https://github.com/plum117))
  * [#16385](https://github.com/webdriverio/webdriverio/pull/16385) fix(webdriverio): keep the BiDi context when switchToWindow fails ([@DanLambe](https://github.com/DanLambe))
* `wdio-logger`
  * [#16426](https://github.com/webdriverio/webdriverio/pull/16426) fix(@wdio/logger): limit the cache of lines logged before the log file exists ([@icguner](https://github.com/icguner))
* `wdio-utils`, `webdriverio`
  * [#16662](https://github.com/webdriverio/webdriverio/pull/16662) fix(@wdio/utils, webdriverio): don't depend on function names a minifier drops ([@dor-sr](https://github.com/dor-sr))
* `wdio-session`
  * [#16756](https://github.com/webdriverio/webdriverio/pull/16756) fix(@wdio/session): pass one capability object to the Electron service ([@plum117](https://github.com/plum117))
  * [#16441](https://github.com/webdriverio/webdriverio/pull/16441) fix(session): import $ in exported specs ([@ML642](https://github.com/ML642))
* `wdio-snapshot`
  * [#16405](https://github.com/webdriverio/webdriverio/pull/16405) fix(@wdio/snapshot): don't emit role/ or aria/ candidates for a name the element doesn't carry ([@lexcusishere](https://github.com/lexcusishere))
  * [#16438](https://github.com/webdriverio/webdriverio/pull/16438) fix(@wdio/snapshot): read native page sources per XML rules and emit selectors that match ([@NUAAwqy](https://github.com/NUAAwqy))
* `wdio-vitest-framework`
  * [#16285](https://github.com/webdriverio/webdriverio/pull/16285) fix(@wdio/vitest-framework): ignore duplicate test events when bail settles a concurrent group ([@hoanle0126](https://github.com/hoanle0126))
  * [#16519](https://github.com/webdriverio/webdriverio/pull/16519) fix(@wdio/vitest-framework): crashed workers, hook titles, timing and suite hooks (#16232) ([@Winify](https://github.com/Winify))
  * [#16275](https://github.com/webdriverio/webdriverio/pull/16275) fix(@wdio/vitest-framework): emit runner:start and suite events outside test context ([@hoanle0126](https://github.com/hoanle0126))
  * [#16409](https://github.com/webdriverio/webdriverio/pull/16409) fix(vitest-framework): group capability projects by maxWorkers, and docs ([@Winify](https://github.com/Winify))
* `wdio-local-runner`, `wdio-logger`, `wdio-reporter`, `wdio-runner`
  * [#16709](https://github.com/webdriverio/webdriverio/pull/16709) fix(@wdio/runner): end the worker without an idle reporter sync interval ([@christian-bromann](https://github.com/christian-bromann))
* `wdio-repl`, `webdriverio`
  * [#16642](https://github.com/webdriverio/webdriverio/pull/16642) fix(@wdio/repl): load local page objects with dynamic import ([@sqa2022](https://github.com/sqa2022))
* `wdio-cli`
  * [#15980](https://github.com/webdriverio/webdriverio/pull/15980) fix: watch multiremote config ([@ML642](https://github.com/ML642))
* `wdio-shared-store-service`
  * [#16427](https://github.com/webdriverio/webdriverio/pull/16427) fix(@wdio/shared-store-service): hand a value to a waiting request as soon as it is added ([@icguner](https://github.com/icguner))
* `wdio-utils`, `webdriver`, `webdriverio`
  * [#16683](https://github.com/webdriverio/webdriverio/pull/16683) fix(webdriver): expose Appium commands in Appium sessions that are not mobile ([@christian-bromann](https://github.com/christian-bromann))
* `create-wdio`
  * [#16158](https://github.com/webdriverio/webdriverio/pull/16158) fix(create-wdio): stop exiting on SIGINT at import so wdio run ends sessions gracefully ([@Winify](https://github.com/Winify))
  * [#16442](https://github.com/webdriverio/webdriverio/pull/16442) fix(create-wdio): make pnpm create wdio work with pnpm 11+, and test npm, pnpm, Yarn and Bun in CI ([@plum117](https://github.com/plum117))
  * [#16423](https://github.com/webdriverio/webdriverio/pull/16423) fix(create-wdio): install the Appium 3 driver majors, show the npm error, and run npm init wdio in CI ([@plum117](https://github.com/plum117))
* `wdio-runner`
  * [#16696](https://github.com/webdriverio/webdriverio/pull/16696) fix(@wdio/runner): report the reloaded session to the parent in watch mode ([@Winify](https://github.com/Winify))
  * [#16398](https://github.com/webdriverio/webdriverio/pull/16398) fix(@wdio/runner): run the browser error check in the tab of the test page ([@plum117](https://github.com/plum117))
* Other
  * [#16674](https://github.com/webdriverio/webdriverio/pull/16674) fix(website): bundle the docs MCP function so it loads on Vercel ([@Winify](https://github.com/Winify))
  * [#16690](https://github.com/webdriverio/webdriverio/pull/16690) ci: fix the wdio bin lookup on Windows and the Chrome sandbox in the snapshot test ([@christian-bromann](https://github.com/christian-bromann))
* `wdio-protocols`, `webdriver`
  * [#16684](https://github.com/webdriverio/webdriverio/pull/16684) fix(webdriver): update the WebDriver BiDi protocol to the latest spec ([@christian-bromann](https://github.com/christian-bromann))
* `wdio-allure-reporter`
  * [#16145](https://github.com/webdriverio/webdriverio/pull/16145) fix(@wdio/allure-reporter): add host label to test results ([@MannXo](https://github.com/MannXo))
* `eslint-plugin-wdio`
  * [#16407](https://github.com/webdriverio/webdriverio/pull/16407) fix(eslint-plugin-wdio): flag un-awaited expect().not and expect.soft() in await-expect ([@devangpratap](https://github.com/devangpratap))
* `wdio-session`, `wdio-utils`, `webdriverio`
  * [#16376](https://github.com/webdriverio/webdriverio/pull/16376) fix(@wdio/session): retry a click after the Chrome BiDi stale element errors ([@DanLambe](https://github.com/DanLambe))
* `wdio-runner`, `webdriver`, `webdriverio`
  * [#16383](https://github.com/webdriverio/webdriverio/pull/16383) fix(webdriver): send a BiDi command again when a navigation that the page started replaced its document ([@plum117](https://github.com/plum117))
* `wdio-browser-runner`, `wdio-protocols`, `webdriver`, `webdriverio`
  * [#16321](https://github.com/webdriverio/webdriverio/pull/16321) fix(webdriver, webdriverio): resolve closeWindow only after the switch to the remaining window ([@plum117](https://github.com/plum117))

#### :nail_care: Polish
* `wdio-allure-reporter`, `wdio-appium-service`, `wdio-browser-runner`, `wdio-cli`, `wdio-concise-reporter`, `wdio-cucumberjs-json-reporter`, `wdio-junit-reporter`, `wdio-local-runner`, `wdio-logger`, `wdio-reporter`, `wdio-sumologic-reporter`, `wdio-utils`, `webdriver`, `webdriverio`
  * [#16763](https://github.com/webdriverio/webdriverio/pull/16763) refactor: replace small dependencies with built-in platform features ([@christian-bromann](https://github.com/christian-bromann))
* `wdio-utils`
  * [#16622](https://github.com/webdriverio/webdriverio/pull/16622) perf(@wdio/utils): skip download check for cached browser builds ([@Winify](https://github.com/Winify))

#### :memo: Documentation
* Other
  * [#16764](https://github.com/webdriverio/webdriverio/pull/16764) docs: document custom export conditions for TypeScript setups ([@christian-bromann](https://github.com/christian-bromann))
  * [#16658](https://github.com/webdriverio/webdriverio/pull/16658) docs(devtools): add a Debug Appium Tests guide ([@vishnuv688](https://github.com/vishnuv688))
  * [#16657](https://github.com/webdriverio/webdriverio/pull/16657) docs(devtools): link the debug guides from the pages that already rank ([@vishnuv688](https://github.com/vishnuv688))
  * [#16675](https://github.com/webdriverio/webdriverio/pull/16675) test(docs): add v10 migration tasks to the docs eval ([@Winify](https://github.com/Winify))
  * [#16641](https://github.com/webdriverio/webdriverio/pull/16641) docs(devtools): add OpenTelemetry push capability row ([@Winify](https://github.com/Winify))
  * [#16632](https://github.com/webdriverio/webdriverio/pull/16632) docs(blog): name the DevTools versions the replay post describes ([@vishnuv688](https://github.com/vishnuv688))
  * [#16629](https://github.com/webdriverio/webdriverio/pull/16629) docs(blog): replaying a flaky test's network with WebdriverIO DevTools ([@vishnuv688](https://github.com/vishnuv688))
  * [#16631](https://github.com/webdriverio/webdriverio/pull/16631) docs(devtools): name the Selenium binding JavaScript, as Selenium does ([@vishnuv688](https://github.com/vishnuv688))
  * [#16600](https://github.com/webdriverio/webdriverio/pull/16600) docs(devtools): record the order of page events with recordOrder ([@vishnuv688](https://github.com/vishnuv688))
  * [#16582](https://github.com/webdriverio/webdriverio/pull/16582) docs(devtools): rerun a preserved test live or with recorded network ([@vishnuv688](https://github.com/vishnuv688))
  * [#16598](https://github.com/webdriverio/webdriverio/pull/16598) docs(devtools): describe requests still waiting when a test ends ([@vishnuv688](https://github.com/vishnuv688))
  * [#16581](https://github.com/webdriverio/webdriverio/pull/16581) docs(devtools): a page load keeps its HTML on its BiDi row ([@vishnuv688](https://github.com/vishnuv688))
  * [#16541](https://github.com/webdriverio/webdriverio/pull/16541) docs(devtools): describe network differences in the Preserve & Rerun Compare view ([@vishnuv688](https://github.com/vishnuv688))
  * [#16583](https://github.com/webdriverio/webdriverio/pull/16583) docs(devtools): a failed expect on a plain value is a row of its own ([@vishnuv688](https://github.com/vishnuv688))
  * [#16588](https://github.com/webdriverio/webdriverio/pull/16588) docs(devtools): jest expect and chai assertions are rows in Selenium traces ([@vishnuv688](https://github.com/vishnuv688))
  * [#16587](https://github.com/webdriverio/webdriverio/pull/16587) docs(devtools): dashboard reruns reuse an open browser session ([@vishnuv688](https://github.com/vishnuv688))
  * [#16586](https://github.com/webdriverio/webdriverio/pull/16586) docs(devtools): every watch-mode run reports to the dashboard ([@vishnuv688](https://github.com/vishnuv688))
  * [#16542](https://github.com/webdriverio/webdriverio/pull/16542) docs(devtools): a page fetch keeps its bodies on its BiDi row ([@vishnuv688](https://github.com/vishnuv688))
  * [#16410](https://github.com/webdriverio/webdriverio/pull/16410) docs(devtools): document capture cost changes for the filmstrip, Python and native traces ([@vishnuv688](https://github.com/vishnuv688))
  * [#16002](https://github.com/webdriverio/webdriverio/pull/16002) docs: add a troubleshooting note for hover tests with headed parallel browsers ([@goosewobbler](https://github.com/goosewobbler))
  * [#16472](https://github.com/webdriverio/webdriverio/pull/16472) docs: update remaining LambdaTest references to TestMu AI ([@rahulj-123](https://github.com/rahulj-123))
  * [#16380](https://github.com/webdriverio/webdriverio/pull/16380) docs(devtools): document storing stylesheets and fonts in a trace ([@vishnuv688](https://github.com/vishnuv688))
  * [#16378](https://github.com/webdriverio/webdriverio/pull/16378) docs(devtools): document password masking in the replayed page ([@vishnuv688](https://github.com/vishnuv688))
  * [#16379](https://github.com/webdriverio/webdriverio/pull/16379) docs(devtools): note the trace path the WebdriverIO service prints ([@vishnuv688](https://github.com/vishnuv688))
  * [#16377](https://github.com/webdriverio/webdriverio/pull/16377) docs(devtools): document opening a whole run, script-free replay and capture timing ([@vishnuv688](https://github.com/vishnuv688))
  * [#16408](https://github.com/webdriverio/webdriverio/pull/16408) docs(devtools): document the hosted trace player and trace links ([@vishnuv688](https://github.com/vishnuv688))
* `create-wdio`, `wdio-cli`
  * [#16520](https://github.com/webdriverio/webdriverio/pull/16520) feat(create-wdio): offer Vitest in the wizard, and add a Vitest framework guide ([@Winify](https://github.com/Winify))

#### :house: Internal
* Other
  * [#16759](https://github.com/webdriverio/webdriverio/pull/16759) fix(deps): pin @babel/parser for every recast 0.24 version ([@plum117](https://github.com/plum117))
  * [#16576](https://github.com/webdriverio/webdriverio/pull/16576) chore(deps): bump fflate from 0.4.8 to 0.4.9 ([@dependabot[bot]](https://github.com/apps/dependabot))
  * [#16735](https://github.com/webdriverio/webdriverio/pull/16735) chore(deps): set the oxlint range floor to the locked 1.100.0 ([@plum117](https://github.com/plum117))
  * [#16731](https://github.com/webdriverio/webdriverio/pull/16731) ci: drop Node 22 from the macOS test matrix to reduce the macOS runner queue ([@plum117](https://github.com/plum117))
  * [#16706](https://github.com/webdriverio/webdriverio/pull/16706) test(e2e): remove the Chrome 157 workarounds from the AI and live-web specs ([@plum117](https://github.com/plum117))
  * [#16448](https://github.com/webdriverio/webdriverio/pull/16448) chore(deps): bump fedora from 44 to 45 in /e2e/wdio/display-server/docker in the docker-major-updates group across 1 directory ([@dependabot[bot]](https://github.com/apps/dependabot))
  * [#16686](https://github.com/webdriverio/webdriverio/pull/16686) ci: extract the build archive on Windows without unzip ([@christian-bromann](https://github.com/christian-bromann))
  * [#16101](https://github.com/webdriverio/webdriverio/pull/16101) test: guard internal snapshots and document update modes ([@carrerasdarren-cell](https://github.com/carrerasdarren-cell))
  * [#16454](https://github.com/webdriverio/webdriverio/pull/16454) ci: block PRs with compromised commits or sensitive install changes ([@plum117](https://github.com/plum117))
  * [#16400](https://github.com/webdriverio/webdriverio/pull/16400) ci: install without build scripts in the Display Server containers ([@plum117](https://github.com/plum117))
  * [#16393](https://github.com/webdriverio/webdriverio/pull/16393) ci: retry the Session apt download without the slow Azure mirror ([@plum117](https://github.com/plum117))
  * [#16372](https://github.com/webdriverio/webdriverio/pull/16372) chore(deps): bump minimatch from 10.2.5 to 11.0.5 ([@dependabot[bot]](https://github.com/apps/dependabot))
  * [#16373](https://github.com/webdriverio/webdriverio/pull/16373) chore(deps): bump the minor-deps-updates-main group across 1 directory with 11 updates ([@dependabot[bot]](https://github.com/apps/dependabot))
* `wdio-appium-service`, `wdio-browser-runner`, `wdio-lighthouse-service`
  * [#16746](https://github.com/webdriverio/webdriverio/pull/16746) chore(deps): bump the minor-deps-updates-main group across 1 directory with 20 updates ([@dependabot[bot]](https://github.com/apps/dependabot))
* `create-wdio`, `wdio-cucumberjs-json-reporter`, `wdio-utils`, `webdriverio`
  * [#16739](https://github.com/webdriverio/webdriverio/pull/16739) chore(deps): update cross-spawn to 8 and @stylistic/eslint-plugin to 6 ([@plum117](https://github.com/plum117))
* `wdio-ai-service`
  * [#16741](https://github.com/webdriverio/webdriverio/pull/16741) chore(deps): update the langchain packages together and group them in Dependabot ([@plum117](https://github.com/plum117))
* `wdio-appium-service`, `wdio-lighthouse-service`, `wdio-local-runner`, `wdio-mocha-framework`
  * [#16729](https://github.com/webdriverio/webdriverio/pull/16729) chore(deps): update oxlint to 1.100 and recast to 0.25 ([@plum117](https://github.com/plum117))
* `wdio-browser-runner`, `wdio-cucumber-framework`, `wdio-mocha-framework`
  * [#16371](https://github.com/webdriverio/webdriverio/pull/16371) test: keep the automocks of @wdio/utils and @wdio/local-runner on Vitest 5.1 ([@plum117](https://github.com/plum117))

#### Committers: 24
- Bryce! ([@woahwhattheheck](https://github.com/woahwhattheheck))
- Christian Bromann ([@christian-bromann](https://github.com/christian-bromann))
- Dan Lambe ([@DanLambe](https://github.com/DanLambe))
- David Prévost ([@plum117](https://github.com/plum117))
- Duc Nguyen Tien ([@ducnt3](https://github.com/ducnt3))
- Jyotheeswara Reddy Gottam ([@gjreddy](https://github.com/gjreddy))
- Lê Văn Xuân Hoàn ([@hoanle0126](https://github.com/hoanle0126))
- Martijn Kuhlemeier ([@martijnhjk](https://github.com/martijnhjk))
- Martsin Lazouski ([@ML642](https://github.com/ML642))
- Nix Crabtree ([@ravendarque](https://github.com/ravendarque))
- Parman Mohammadalizadeh ([@MannXo](https://github.com/MannXo))
- Rahul Jain ([@rahulj-123](https://github.com/rahulj-123))
- Vince Graics ([@Winify](https://github.com/Winify))
- Vishnu Vardhan ([@vishnuv688](https://github.com/vishnuv688))
- [@Cassian433](https://github.com/Cassian433)
- [@avihet1405](https://github.com/avihet1405)
- [@carrerasdarren-cell](https://github.com/carrerasdarren-cell)
- [@devangpratap](https://github.com/devangpratap)
- [@goosewobbler](https://github.com/goosewobbler)
- [@icguner](https://github.com/icguner)
- [@sqa2022](https://github.com/sqa2022)
- bob ([@NUAAwqy](https://github.com/NUAAwqy))
- dOR ([@dor-sr](https://github.com/dor-sr))
- lexcus ([@lexcusishere](https://github.com/lexcusishere))


## v10.2.0 (2026-11-06)

#### :boom: Breaking Change
* `wdio-cucumber-framework`, `wdio-cucumberjs-json-reporter`
  * [#16236](https://github.com/webdriverio/webdriverio/pull/16236) fix(@wdio/cucumber-framework): use the values of Cucumber profiles, default strict to true, and report BeforeAll / AfterAll as hooks of the feature ([@plum117](https://github.com/plum117))
* `create-wdio`, `eslint-plugin-wdio`, `wdio-ai-service`, `wdio-allure-reporter`, `wdio-appium-service`, `wdio-browser-runner`, `wdio-cli`, `wdio-concise-reporter`, `wdio-config`, `wdio-cucumber-framework`, `wdio-cucumberjs-json-reporter`, `wdio-display-server`, `wdio-dot-reporter`, `wdio-firefox-profile-service`, `wdio-globals`, `wdio-html-reporter`, `wdio-jasmine-framework`, `wdio-json-reporter`, `wdio-junit-reporter`, `wdio-lighthouse-service`, `wdio-local-runner`, `wdio-logger`, `wdio-mocha-framework`, `wdio-protocols`, `wdio-repl`, `wdio-reporter`, `wdio-runner`, `wdio-sauce-service`, `wdio-session`, `wdio-shared-store-service`, `wdio-smoke-test-cjs-service`, `wdio-smoke-test-reporter`, `wdio-smoke-test-service`, `wdio-snapshot`, `wdio-spec-reporter`, `wdio-static-server-service`, `wdio-sumologic-reporter`, `wdio-testingbot-service`, `wdio-types`, `wdio-utils`, `wdio-video-reporter`, `wdio-webdriver-mock-service`, `wdio`, `webdriver`, `webdriverio`
  * [#16211](https://github.com/webdriverio/webdriverio/pull/16211) fix: require Node.js 22.23.4, 24.22.1 or 26.12.1 for the eMudhra intermediate CA compromise ([@plum117](https://github.com/plum117))
* `wdio-cucumber-framework`, `wdio-reporter`
  * [#16073](https://github.com/webdriverio/webdriverio/pull/16073) fix(@wdio/cucumber-framework): make the feature uid from the path of the file ([@plum117](https://github.com/plum117))

#### :rocket: New Feature
* `wdio-allure-reporter`, `wdio-appium-service`, `wdio-concise-reporter`, `wdio-cucumber-framework`, `wdio-cucumberjs-json-reporter`, `wdio-dot-reporter`, `wdio-html-reporter`, `wdio-jasmine-framework`, `wdio-junit-reporter`, `wdio-mocha-framework`, `wdio-reporter`, `wdio-spec-reporter`, `wdio-types`, `wdio-video-reporter`, `wdio-vitest-framework`
  * [#16245](https://github.com/webdriverio/webdriverio/pull/16245) feat(@wdio/reporter): units and hook owners for parallel mode, used by all reporters ([@plum117](https://github.com/plum117))
* `wdio-html-reporter`
  * [#16198](https://github.com/webdriverio/webdriverio/pull/16198) feat(@wdio/html-reporter): support parallel mode ([@plum117](https://github.com/plum117))
* `wdio-allure-reporter`, `wdio-junit-reporter`, `wdio-reporter`, `wdio-vitest-framework`
  * [#16201](https://github.com/webdriverio/webdriverio/pull/16201) feat(@wdio/vitest-framework): report every retry attempt and send grouped hook events ([@Winify](https://github.com/Winify))
  * [#16164](https://github.com/webdriverio/webdriverio/pull/16164) feat(@wdio/vitest-framework): relay allure and junit runtime APIs from Vitest workers ([@Winify](https://github.com/Winify))
* `wdio-cli`, `wdio-config`, `wdio-cucumber-framework`, `wdio-mocha-framework`, `wdio-types`, `wdio-utils`, `wdio-vitest-framework`
  * [#16154](https://github.com/webdriverio/webdriverio/pull/16154) feat(@wdio/vitest-framework): Introducing Vitest with parallel run and fixtures ([@Winify](https://github.com/Winify))
* `wdio-reporter`, `wdio-video-reporter`
  * [#16173](https://github.com/webdriverio/webdriverio/pull/16173) feat(@wdio/video-reporter): record each parallel test in its own video ([@plum117](https://github.com/plum117))
* `wdio-reporter`
  * [#16172](https://github.com/webdriverio/webdriverio/pull/16172) feat(@wdio/reporter): keep the context and the parent uid on parallel test and suite stats ([@plum117](https://github.com/plum117))
* `create-wdio`, `wdio-html-reporter`, `wdio-video-reporter`
  * [#16047](https://github.com/webdriverio/webdriverio/pull/16047) feat(@wdio/html-reporter): move the HTML reporter into the main repository ([@plum117](https://github.com/plum117))
* `create-wdio`, `wdio-video-reporter`, `webdriver`
  * [#16046](https://github.com/webdriverio/webdriverio/pull/16046) feat(@wdio/video-reporter): move the video reporter into the main repository ([@plum117](https://github.com/plum117))
* `create-wdio`, `wdio-cucumberjs-json-reporter`
  * [#16045](https://github.com/webdriverio/webdriverio/pull/16045) feat(@wdio/cucumberjs-json-reporter): move the CucumberJS JSON reporter into the main repository ([@plum117](https://github.com/plum117))

#### :bug: Bug Fix
* `wdio-shared-store-service`
  * [#16360](https://github.com/webdriverio/webdriverio/pull/16360) fix(shared-store): preserve stored null values ([@everton-dgn](https://github.com/everton-dgn))
  * [#16362](https://github.com/webdriverio/webdriverio/pull/16362) fix(@wdio/shared-store-service): encode keys in request paths ([@everton-dgn](https://github.com/everton-dgn))
* `webdriverio`
  * [#16364](https://github.com/webdriverio/webdriverio/pull/16364) fix(webdriverio): encode a JSON body of mock.request() as UTF-8 ([@RaphaelFakhri](https://github.com/RaphaelFakhri))
  * [#16359](https://github.com/webdriverio/webdriverio/pull/16359) fix(webdriverio): remove the BiDi Mapper log workaround, Chrome 157 fixes the slowdown ([@plum117](https://github.com/plum117))
  * [#16322](https://github.com/webdriverio/webdriverio/pull/16322) fix(webdriverio): support non-BMP Unicode characters in key actions ([@ML642](https://github.com/ML642))
  * [#16157](https://github.com/webdriverio/webdriverio/pull/16157) fix(webdriverio): escape quotes in selectByAttribute values ([@ML642](https://github.com/ML642))
  * [#16306](https://github.com/webdriverio/webdriverio/pull/16306) fix(webdriverio): let a tab or parallel-test mock override a session-wide mock of the same url ([@plum117](https://github.com/plum117))
  * [#16230](https://github.com/webdriverio/webdriverio/pull/16230) Fix/setvalue rejected direct value 16228 ([@mccmrunal](https://github.com/mccmrunal))
  * [#16273](https://github.com/webdriverio/webdriverio/pull/16273) fix(webdriverio): scope mockRestoreAll and mockClearAll to the tab or parallel test that calls them ([@plum117](https://github.com/plum117))
  * [#15941](https://github.com/webdriverio/webdriverio/pull/15941) fix(webdriverio): port multiremote mockRestoreAll scoping to v10 (#15842) ([@dor-sr](https://github.com/dor-sr))
  * [#16225](https://github.com/webdriverio/webdriverio/pull/16225) fix(webdriverio): remove the log of the ChromeDriver BiDi Mapper so that BiDi commands do not get slower ([@plum117](https://github.com/plum117))
  * [#16194](https://github.com/webdriverio/webdriverio/pull/16194) fix(webdriverio): only match links with link text selectors in BiDi sessions ([@mccmrunal](https://github.com/mccmrunal))
  * [#16216](https://github.com/webdriverio/webdriverio/pull/16216) fix(webdriverio): open a tab or window of a parallel test from the window of that test ([@plum117](https://github.com/plum117))
  * [#16199](https://github.com/webdriverio/webdriverio/pull/16199) fix(webdriverio): allow WebDriver BiDi screenshots in parallel mode ([@plum117](https://github.com/plum117))
  * [#16139](https://github.com/webdriverio/webdriverio/pull/16139) fix(webdriverio): isEqual and scrollIntoView on an element that the page rendered again ([@plum117](https://github.com/plum117))
  * [#16138](https://github.com/webdriverio/webdriverio/pull/16138) fix(webdriverio): set the W3C script timeout when an Appium iOS session starts ([@plum117](https://github.com/plum117))
  * [#16136](https://github.com/webdriverio/webdriverio/pull/16136) fix(webdriverio): find a stale element of a BiDi frame or tab again ([@plum117](https://github.com/plum117))
* `wdio-browser-runner`, `wdio-globals`, `wdio-jasmine-framework`, `wdio-runner`, `wdio-session`, `wdio-snapshot`
  * [#16344](https://github.com/webdriverio/webdriverio/pull/16344) fix(@wdio/session,@wdio/snapshot): make webdriverio a peer dependency ([@Winify](https://github.com/Winify))
* `wdio-runner`
  * [#16331](https://github.com/webdriverio/webdriverio/pull/16331) fix(@wdio/runner): keep the worker alive on a late rejection that no framework reports, and fail the run ([@plum117](https://github.com/plum117))
  * [#16152](https://github.com/webdriverio/webdriverio/pull/16152) fix(@wdio/runner): ignore the browser error check that is in flight when the session ends ([@Winify](https://github.com/Winify))
* `wdio-utils`
  * [#16340](https://github.com/webdriverio/webdriverio/pull/16340) fix(@wdio/utils): measure the Mocha timer with the clock of the timers ([@plum117](https://github.com/plum117))
  * [#16337](https://github.com/webdriverio/webdriverio/pull/16337) fix(@wdio/utils): name the Jasmine spec in the WDIO timeout error ([@plum117](https://github.com/plum117))
  * [#16320](https://github.com/webdriverio/webdriverio/pull/16320) feat(@wdio/utils): create the Firefox profiles in RUNNER_TEMP on Windows in GitHub Actions, and type every driver option for users ([@plum117](https://github.com/plum117))
  * [#16303](https://github.com/webdriverio/webdriverio/pull/16303) fix(@wdio/utils): don't pass spawnOpts to Chromedriver as a --spawn-ppts flag ([@Winify](https://github.com/Winify))
* `wdio-snapshot`, `wdio-utils`, `webdriverio`
  * [#16323](https://github.com/webdriverio/webdriverio/pull/16323) fix(webdriverio, @wdio/utils, @wdio/snapshot): valid XPath literals in text selectors ([@plum117](https://github.com/plum117))
* `wdio-config`, `wdio-cucumber-framework`, `wdio-runner`, `wdio-utils`, `webdriverio`
  * [#16299](https://github.com/webdriverio/webdriverio/pull/16299) fix: reloadSession state, url() headers mock, spec selection and spec/hook timeouts ([@mccmrunal](https://github.com/mccmrunal))
* `wdio-protocols`, `webdriverio`
  * [#16219](https://github.com/webdriverio/webdriverio/pull/16219) fix(webdriverio, @wdio/protocols): follow WebDriver BiDi for cookies with wdio:experimentalBiDiCommands, and accept both sameSite spellings ([@plum117](https://github.com/plum117))
* `wdio-types`, `webdriver`
  * [#16305](https://github.com/webdriverio/webdriverio/pull/16305) fix(webdriver, @wdio/types): make Chrome on Android through Appium work in the default session ([@plum117](https://github.com/plum117))
* `wdio-ai-service`, `wdio-allure-reporter`, `wdio-cli`, `wdio-cucumber-framework`, `wdio-html-reporter`, `wdio-jasmine-framework`, `wdio-junit-reporter`, `wdio-mocha-framework`, `wdio-reporter`, `wdio-spec-reporter`, `wdio-utils`
  * [#16300](https://github.com/webdriverio/webdriverio/pull/16300) fix(@wdio/reporter, @wdio/html-reporter, @wdio/jasmine-framework): hide an empty (root) box and show the spec files of its tests ([@plum117](https://github.com/plum117))
* `wdio-session`, `webdriverio`
  * [#16308](https://github.com/webdriverio/webdriverio/pull/16308) fix(webdriverio, @wdio/session): report a value the browser rejected or reformatted in fill, and reject an empty range value ([@plum117](https://github.com/plum117))
* `wdio-protocols`, `webdriver`
  * [#16290](https://github.com/webdriverio/webdriverio/pull/16290) fix(webdriver): don't retry W3C errors, fix retried deleteSession and error args; uninstallAddOn is POST ([@mccmrunal](https://github.com/mccmrunal))
* `wdio-cli`, `webdriver`
  * [#16265](https://github.com/webdriverio/webdriverio/pull/16265) fix(webdriver, @wdio/cli): don't crash on a failed BiDi attach, and reject --shard 0/N ([@mccmrunal](https://github.com/mccmrunal))
* `wdio-html-reporter`, `wdio-mocha-framework`, `wdio-reporter`, `wdio-video-reporter`
  * [#16277](https://github.com/webdriverio/webdriverio/pull/16277) fix(@wdio/html-reporter, @wdio/reporter, @wdio/video-reporter, @wdio/mocha-framework): label each failed attempt of a retried test, copy the styles safely on Windows, give the Mocha config root hooks their own title, and use the base reporter's hook owner and spec file attempt ([@plum117](https://github.com/plum117))
* `wdio-allure-reporter`
  * [#16167](https://github.com/webdriverio/webdriverio/pull/16167) fix(@wdio/allure-reporter): carry the hook error and a historyId on failed hook results ([@horizonbymuneeb](https://github.com/horizonbymuneeb))
* `wdio-html-reporter`
  * [#16234](https://github.com/webdriverio/webdriverio/pull/16234) fix(@wdio/html-reporter): give before hook logs to the next test in sequential mode, and keep each spec file retry ([@plum117](https://github.com/plum117))
* `wdio-allure-reporter`, `wdio-cli`, `wdio-html-reporter`, `wdio-junit-reporter`, `wdio-reporter`, `wdio-vitest-framework`
  * [#16243](https://github.com/webdriverio/webdriverio/pull/16243) fix(@wdio/vitest-framework, @wdio/reporter, @wdio/html-reporter, @wdio/cli): Closes [#16232](https://github.com/webdriverio/webdriverio/issues/16232) items 1, 2 and 20, link grouped hooks to their test, and reject --repeat ([@Winify](https://github.com/Winify))
* `wdio-utils`, `webdriver`
  * [#16242](https://github.com/webdriverio/webdriverio/pull/16242) fix(@wdio/utils, webdriver): stop adding a shared Chrome profile on Windows, and delete the driver profile at the end ([@plum117](https://github.com/plum117))
* `wdio-session`
  * [#16244](https://github.com/webdriverio/webdriverio/pull/16244) fix(@wdio/session): act on a ref that has no selector instead of reporting it as stale ([@Winify](https://github.com/Winify))
* `wdio-allure-reporter`, `wdio-html-reporter`, `wdio-json-reporter`, `wdio-junit-reporter`, `wdio-reporter`, `wdio-spec-reporter`, `wdio-vitest-framework`
  * [#16233](https://github.com/webdriverio/webdriverio/pull/16233) fix(@wdio/vitest-framework, @wdio/reporter, @wdio/json-reporter, @wdio/junit-reporter, @wdio/html-reporter, @wdio/allure-reporter, @wdio/spec-reporter): count a hook error one time, as the failure of its test ([@plum117](https://github.com/plum117))
* `wdio-config`
  * [#16239](https://github.com/webdriverio/webdriverio/pull/16239) fix(@wdio/config): apply --headless to multi-remote capabilities ([@sp1r1n](https://github.com/sp1r1n))
* `wdio-cucumber-framework`, `wdio-cucumberjs-json-reporter`, `wdio-reporter`, `wdio-spec-reporter`
  * [#16226](https://github.com/webdriverio/webdriverio/pull/16226) fix(@wdio/cucumber-framework, @wdio/reporter, @wdio/spec-reporter): end a step of a retried attempt with test:retry, and name the pending scenarios under strict ([@plum117](https://github.com/plum117))
* `wdio-jasmine-framework`
  * [#16195](https://github.com/webdriverio/webdriverio/pull/16195) fix(@wdio/jasmine-framework): fail the run when an afterAll hook fails ([@mccmrunal](https://github.com/mccmrunal))
* `wdio-junit-reporter`
  * [#16196](https://github.com/webdriverio/webdriverio/pull/16196) fix(@wdio/junit-reporter): report failed Cucumber hooks ([@mccmrunal](https://github.com/mccmrunal))
* `webdriver`
  * [#16192](https://github.com/webdriverio/webdriverio/pull/16192) fix(webdriver): apply strictSSL to HTTP requests in Node ([@mccmrunal](https://github.com/mccmrunal))
  * [#16037](https://github.com/webdriverio/webdriverio/pull/16037) fix(webdriver): keep aborting in-flight commands after the first command completes ([@mccmrunal](https://github.com/mccmrunal))
* `wdio-sauce-service`, `wdio-testingbot-service`, `wdio-types`
  * [#16197](https://github.com/webdriverio/webdriverio/pull/16197) fix(@wdio/sauce-service, @wdio/testingbot-service): only count the last attempt of a retried Cucumber scenario ([@mccmrunal](https://github.com/mccmrunal))
* `wdio-cli`
  * [#16189](https://github.com/webdriverio/webdriverio/pull/16189) fix(@wdio/cli): support filesToWatch globs and wdio:specs capabilitieies ([@mccmrunal](https://github.com/mccmrunal))
* `wdio-allure-reporter`, `wdio-cucumber-framework`, `wdio-html-reporter`, `wdio-reporter`, `wdio-spec-reporter`, `wdio-video-reporter`
  * [#16221](https://github.com/webdriverio/webdriverio/pull/16221) fix(@wdio/cucumber-framework): send test:end, test:retry and context:end as Mocha does, in both modes ([@plum117](https://github.com/plum117))
* `wdio-allure-reporter`, `wdio-html-reporter`
  * [#16217](https://github.com/webdriverio/webdriverio/pull/16217) fix(@wdio/allure-reporter, @wdio/html-reporter): find an element screenshot by its command name ([@plum117](https://github.com/plum117))
* `wdio-mocha-framework`
  * [#16203](https://github.com/webdriverio/webdriverio/pull/16203) fix(@wdio/mocha-framework): fail the test of an uncaught error in parallel mode instead of ending the worker ([@plum117](https://github.com/plum117))
* `wdio-ai-service`
  * [#16207](https://github.com/webdriverio/webdriverio/pull/16207) fix(@wdio/ai-service): a stopped act() or extract() never uses the browser again ([@plum117](https://github.com/plum117))
  * [#16188](https://github.com/webdriverio/webdriverio/pull/16188) fix(@wdio/ai-service): stop act() and extract() when their test ends ([@plum117](https://github.com/plum117))
  * [#16155](https://github.com/webdriverio/webdriverio/pull/16155) fix(@wdio/ai-service): keep the response status when Chrome sends a false fetch error ([@plum117](https://github.com/plum117))
* `wdio-snapshot`
  * [#16131](https://github.com/webdriverio/webdriverio/pull/16131) fix(snapshot): skip role/ candidate on leading whitespace and anchor ambiguous css path ([@sh011](https://github.com/sh011))
* `wdio-allure-reporter`, `wdio-mocha-framework`, `wdio-reporter`, `wdio-utils`
  * [#16171](https://github.com/webdriverio/webdriverio/pull/16171) fix(@wdio/mocha-framework): send the hook and test events of a sequential run in parallel mode ([@plum117](https://github.com/plum117))
* `wdio-appium-service`
  * [#16048](https://github.com/webdriverio/webdriverio/pull/16048) @wdio/appium-service: smoothen out the appium-service ([@wswebcreation](https://github.com/wswebcreation))
* `wdio-browser-runner`, `wdio-cli`, `wdio-cucumber-framework`, `wdio-runner`
  * [#16186](https://github.com/webdriverio/webdriverio/pull/16186) Fix/v10 p1 bugs 16182 16185 ([@mccmrunal](https://github.com/mccmrunal))
* `wdio-cucumber-framework`, `wdio-spec-reporter`
  * [#16161](https://github.com/webdriverio/webdriverio/pull/16161) fix(@wdio/cucumber-framework): report step results in parallel mode as in sequential mode ([@plum117](https://github.com/plum117))
* `wdio-session`, `wdio-snapshot`
  * [#16150](https://github.com/webdriverio/webdriverio/pull/16150) fix(@wdio/snapshot): emit UiSelector for package-less Android resource ids ([@Winify](https://github.com/Winify))
* `wdio-allure-reporter`, `wdio-cucumber-framework`, `wdio-junit-reporter`, `wdio-mocha-framework`, `wdio-reporter`, `wdio-runner`, `wdio-spec-reporter`, `wdio-types`
  * [#16146](https://github.com/webdriverio/webdriverio/pull/16146) fix: Address gaps in reporters for parallel-mode ([@Winify](https://github.com/Winify))
* `create-wdio`, `wdio-cucumber-framework`
  * [#16148](https://github.com/webdriverio/webdriverio/pull/16148) fix(@wdio/cucumber-framework): list the matching step definitions of an ambiguous step ([@plum117](https://github.com/plum117))
  * [#16107](https://github.com/webdriverio/webdriverio/pull/16107) fix(cucumber): clarify ambiguous step definitions ([@carrerasdarren-cell](https://github.com/carrerasdarren-cell))

#### :nail_care: Polish
* `create-wdio`, `wdio-session`
  * [#16346](https://github.com/webdriverio/webdriverio/pull/16346) refactor(@wdio/session): expose snapshot diffing as `snapshot --diff` ([@Winify](https://github.com/Winify))

#### :memo: Documentation
* `create-wdio`, `wdio-ai-service`, `wdio-cli`, `wdio-html-reporter`, `wdio-junit-reporter`, `wdio-session`, `wdio-shared-store-service`, `wdio-snapshot`, `wdio-types`, `wdio-video-reporter`, `wdio-vitest-framework`, `webdriver`, `webdriverio`
  * [#16369](https://github.com/webdriverio/webdriverio/pull/16369) docs: add the missing v9 to v10 changes, with small reporter and template fixes ([@plum117](https://github.com/plum117))
* Other
  * [#16367](https://github.com/webdriverio/webdriverio/pull/16367) docs(devtools): render capability cells as a plain mark and a footnote number ([@vishnuv688](https://github.com/vishnuv688))
  * [#16353](https://github.com/webdriverio/webdriverio/pull/16353) docs(website): show the new BrowserStack logo everywhere, in both themes ([@vishnuv688](https://github.com/vishnuv688))
  * [#16351](https://github.com/webdriverio/webdriverio/pull/16351) docs(website): use new BrowserStack logo in sponsors section ([@AutomatedTester](https://github.com/AutomatedTester))
  * [#16302](https://github.com/webdriverio/webdriverio/pull/16302) docs(mcp): update MCP docs for v4 ([@Winify](https://github.com/Winify))
  * [#16287](https://github.com/webdriverio/webdriverio/pull/16287) docs(devtools): describe wait rows, assertion targets, pytest trace precedence, and plain capability ticks ([@vishnuv688](https://github.com/vishnuv688))
  * [#16283](https://github.com/webdriverio/webdriverio/pull/16283) Revert "docs(devtools): mark the Source tab tested for every adapter" ([@vishnuv688](https://github.com/vishnuv688))
  * [#16280](https://github.com/webdriverio/webdriverio/pull/16280) docs(devtools): mark the Source tab tested for every adapter ([@vishnuv688](https://github.com/vishnuv688))
  * [#16256](https://github.com/webdriverio/webdriverio/pull/16256) docs(devtools): generate the capability tables from the devtools feature list ([@vishnuv688](https://github.com/vishnuv688))
  * [#16270](https://github.com/webdriverio/webdriverio/pull/16270) docs(devtools): read a heading example.com still serves in the Selenium example ([@vishnuv688](https://github.com/vishnuv688))
  * [#16176](https://github.com/webdriverio/webdriverio/pull/16176) docs(devtools): Node.js 22.19 floor and native app network capture ([@vishnuv688](https://github.com/vishnuv688))
  * [#16071](https://github.com/webdriverio/webdriverio/pull/16071) docs(devtools): bring the DevTools pages to parity with the adapters ([@vishnuv688](https://github.com/vishnuv688))
* `wdio-lighthouse-service`, `wdio-vitest-framework`
  * [#16257](https://github.com/webdriverio/webdriverio/pull/16257) fix(@wdio/vitest-framework, @wdio/lighthouse-service): require Node.js 22.23.4, 24.22.1 or 26.12.1 in engines and docs ([@plum117](https://github.com/plum117))
* `wdio-types`, `webdriverio`
  * [#16170](https://github.com/webdriverio/webdriverio/pull/16170) docs: update Appium-related links ([@eglitise](https://github.com/eglitise))

#### :house: Internal
* `wdio-lighthouse-service`
  * [#16365](https://github.com/webdriverio/webdriverio/pull/16365) chore(deps): bump the patch-deps-updates-main group with 7 updates ([@dependabot[bot]](https://github.com/apps/dependabot))
  * [#16335](https://github.com/webdriverio/webdriverio/pull/16335) chore(deps): bump the minor-deps-updates-main group with 4 updates ([@dependabot[bot]](https://github.com/apps/dependabot))
  * [#16295](https://github.com/webdriverio/webdriverio/pull/16295) chore(deps): bump the patch-deps-updates-main group across 1 directory with 7 updates ([@dependabot[bot]](https://github.com/apps/dependabot))
  * [#16248](https://github.com/webdriverio/webdriverio/pull/16248) chore(deps): bump the patch-deps-updates-main group across 1 directory with 9 updates ([@dependabot[bot]](https://github.com/apps/dependabot))
  * [#16177](https://github.com/webdriverio/webdriverio/pull/16177) chore(deps): bump the patch-deps-updates-main group with 12 updates ([@dependabot[bot]](https://github.com/apps/dependabot))
* `wdio-local-runner`
  * [#16358](https://github.com/webdriverio/webdriverio/pull/16358) test(@wdio/local-runner): check the shutdown wait with fake timers ([@plum117](https://github.com/plum117))
* `wdio-vitest-framework`
  * [#16349](https://github.com/webdriverio/webdriverio/pull/16349) test(@wdio/vitest-framework): wait for the JUnit report file, and give the macOS unit job a 4 GB heap ([@plum117](https://github.com/plum117))
* `wdio-appium-service`, `wdio-lighthouse-service`
  * [#16338](https://github.com/webdriverio/webdriverio/pull/16338) chore(deps): bump the patch-deps-updates-main group across 1 directory with 7 updates ([@dependabot[bot]](https://github.com/apps/dependabot))
* Other
  * [#16341](https://github.com/webdriverio/webdriverio/pull/16341) ci: build the Void Display Server image from the Fastly mirror ([@plum117](https://github.com/plum117))
  * [#16328](https://github.com/webdriverio/webdriverio/pull/16328) ci: retry the Display Server image build once after a download error ([@plum117](https://github.com/plum117))
  * [#16329](https://github.com/webdriverio/webdriverio/pull/16329) ci: use the Dependabot default cooldown of 3 days ([@plum117](https://github.com/plum117))
  * [#16319](https://github.com/webdriverio/webdriverio/pull/16319) chore(deps): bump follow-redirects from 1.16.0 to 1.16.2 ([@dependabot[bot]](https://github.com/apps/dependabot))
  * [#16301](https://github.com/webdriverio/webdriverio/pull/16301) chore(deps): bump @hono/node-server from 2.1.1 to 2.1.5 ([@dependabot[bot]](https://github.com/apps/dependabot))
  * [#16297](https://github.com/webdriverio/webdriverio/pull/16297) chore(deps): bump the minor-deps-updates-main group with 4 updates ([@dependabot[bot]](https://github.com/apps/dependabot))
  * [#16271](https://github.com/webdriverio/webdriverio/pull/16271) ci: auto-merge only minor and patch Dependabot updates ([@plum117](https://github.com/plum117))
  * [#16268](https://github.com/webdriverio/webdriverio/pull/16268) ci: let Dependabot PRs auto-merge when CodeQL is neutral, and stop accepting cancelled checks ([@plum117](https://github.com/plum117))
  * [#16259](https://github.com/webdriverio/webdriverio/pull/16259) ci(dependabot): hold recast 0.24 on v9 ([@plum117](https://github.com/plum117))
  * [#16250](https://github.com/webdriverio/webdriverio/pull/16250) chore(deps): bump the minor-deps-updates-main group with 5 updates ([@dependabot[bot]](https://github.com/apps/dependabot))
  * [#16247](https://github.com/webdriverio/webdriverio/pull/16247) ci: let Dependabot open minor and patch updates for v9 ([@plum117](https://github.com/plum117))
  * [#16235](https://github.com/webdriverio/webdriverio/pull/16235) chore(deps): update @wdio/electron-service to 10.4.1 ([@plum117](https://github.com/plum117))
  * [#16215](https://github.com/webdriverio/webdriverio/pull/16215) chore(deps): bump fast-uri from 3.1.8 to 3.1.9 ([@dependabot[bot]](https://github.com/apps/dependabot))
  * [#16178](https://github.com/webdriverio/webdriverio/pull/16178) chore(deps): bump the minor-deps-updates-main group across 1 directory with 9 updates ([@dependabot[bot]](https://github.com/apps/dependabot))
  * [#16212](https://github.com/webdriverio/webdriverio/pull/16212) fix: repair the dev container base image and the Edge install ([@plum117](https://github.com/plum117))
  * [#16206](https://github.com/webdriverio/webdriverio/pull/16206) test(e2e): pin Chrome 155 for the specs that open a tab with window.open ([@plum117](https://github.com/plum117))
  * [#16200](https://github.com/webdriverio/webdriverio/pull/16200) chore(deps): bump dompurify from 3.4.16 to 3.4.17 ([@dependabot[bot]](https://github.com/apps/dependabot))
  * [#16159](https://github.com/webdriverio/webdriverio/pull/16159) chore(deps): bump launch-editor from 2.10.0 to 2.14.2 ([@dependabot[bot]](https://github.com/apps/dependabot))
  * [#16156](https://github.com/webdriverio/webdriverio/pull/16156) chore(deps): bump hono from 4.13.9 to 4.13.13 ([@dependabot[bot]](https://github.com/apps/dependabot))
  * [#16140](https://github.com/webdriverio/webdriverio/pull/16140) test(e2e): add local mobile web suites for iOS and Android with Appium ([@plum117](https://github.com/plum117))
* `wdio-config`, `wdio-cucumber-framework`
  * [#16317](https://github.com/webdriverio/webdriverio/pull/16317) chore(deps): bump glob from 13.0.6 to 14.0.2 ([@dependabot[bot]](https://github.com/apps/dependabot))
* `wdio-cli`, `wdio-config`
  * [#16318](https://github.com/webdriverio/webdriverio/pull/16318) chore(deps): bump minimatch from 10.2.6 to 11.0.1 ([@dependabot[bot]](https://github.com/apps/dependabot))
* `create-wdio`
  * [#16252](https://github.com/webdriverio/webdriverio/pull/16252) chore(deps): bump normalize-package-data from 8.0.0 to 9.0.0 in the major-deps-updates-main group ([@dependabot[bot]](https://github.com/apps/dependabot))
* `wdio-session`
  * [#16237](https://github.com/webdriverio/webdriverio/pull/16237) chore(@wdio/depcheck): fail on a peer dependency that Dependabot cannot update ([@plum117](https://github.com/plum117))
* `wdio-webdriver-mock-service`, `webdriver`
  * [#16222](https://github.com/webdriverio/webdriverio/pull/16222) fix(webdriver): require the patched undici 8.12.3 and move the undici 7 copies to 7.30.1 ([@plum117](https://github.com/plum117))
* `wdio-cli`, `wdio-concise-reporter`, `wdio-html-reporter`, `wdio-spec-reporter`, `wdio-utils`, `webdriverio`
  * [#16208](https://github.com/webdriverio/webdriverio/pull/16208) chore(deps): bump chokidar, pretty-ms, open, decamelize and safe-stable-stringify majors ([@plum117](https://github.com/plum117))
* `wdio-cucumber-framework`
  * [#16202](https://github.com/webdriverio/webdriverio/pull/16202) test(@wdio/cucumber-framework): remove the root folder link with unlinkSync ([@plum117](https://github.com/plum117))
* `wdio-allure-reporter`
  * [#16153](https://github.com/webdriverio/webdriverio/pull/16153) test(@wdio/allure-reporter): check step names, not the uuids, in the Mocha parallel fixture test ([@plum117](https://github.com/plum117))
* `wdio`
  * [#16151](https://github.com/webdriverio/webdriverio/pull/16151) test(wdio): retry the temp folder removal when Windows locks pnpm.exe ([@plum117](https://github.com/plum117))

#### Committers: 15
- David Burns ([@AutomatedTester](https://github.com/AutomatedTester))
- David Prévost ([@plum117](https://github.com/plum117))
- Denys Riabykh ([@sp1r1n](https://github.com/sp1r1n))
- Edgars Eglītis ([@eglitise](https://github.com/eglitise))
- MRUNAL CHAUDHARI ([@mccmrunal](https://github.com/mccmrunal))
- Martsin Lazouski ([@ML642](https://github.com/ML642))
- Muneeb Anjum ([@horizonbymuneeb](https://github.com/horizonbymuneeb))
- Raphael Fakhri ([@RaphaelFakhri](https://github.com/RaphaelFakhri))
- Shrey Shekhar ([@sh011](https://github.com/sh011))
- Vince Graics ([@Winify](https://github.com/Winify))
- Vishnu Vardhan ([@vishnuv688](https://github.com/vishnuv688))
- Wim Selles ([@wswebcreation](https://github.com/wswebcreation))
- [@carrerasdarren-cell](https://github.com/carrerasdarren-cell)
- dOR ([@dor-sr](https://github.com/dor-sr))
- Éverton Toffanetto ([@everton-dgn](https://github.com/everton-dgn))


## v10.1.0 (2026-10-18)

#### :boom: Breaking Change
* `eslint-plugin-wdio`, `wdio-browser-runner`, `wdio-globals`, `wdio-jasmine-framework`, `wdio-local-runner`, `wdio-runner`, `wdio-session`
  * [#16024](https://github.com/webdriverio/webdriverio/pull/16024) chore(deps): use expect-webdriverio 8.0.0 ([@plum117](https://github.com/plum117))

#### :rocket: New Feature
* `wdio-cucumber-framework`, `wdio-mocha-framework`, `wdio-reporter`, `wdio-runner`, `wdio-types`, `wdio-utils`, `wdio-webdriver-mock-service`, `webdriver`, `webdriverio`
  * [#16058](https://github.com/webdriverio/webdriverio/pull/16058) feat(parallel): Parallel it() execution via BiDi browsing contexts ([@Winify](https://github.com/Winify))

#### :bug: Bug Fix
* `webdriverio`
  * [#16133](https://github.com/webdriverio/webdriverio/pull/16133) fix(webdriverio): give the page its scroll events before a click in Safari on iOS ([@plum117](https://github.com/plum117))
  * [#16126](https://github.com/webdriverio/webdriverio/pull/16126) fix(webdriverio): run a command again with the new element id after a stale element ([@plum117](https://github.com/plum117))
  * [#16082](https://github.com/webdriverio/webdriverio/pull/16082) fix(webdriverio): emulate a device when Chrome says viewport meta is not implemented ([@plum117](https://github.com/plum117))
  * [#16077](https://github.com/webdriverio/webdriverio/pull/16077) fix(webdriverio): wait once for an element that the page removed (revert #15627) ([@plum117](https://github.com/plum117))
  * [#16066](https://github.com/webdriverio/webdriverio/pull/16066) fix(webdriverio): a stale list item whose index is gone is not found, like $() ([@plum117](https://github.com/plum117))
  * [#16067](https://github.com/webdriverio/webdriverio/pull/16067) fix(webdriverio): pass element arguments of execute() in BiDi as in Classic ([@plum117](https://github.com/plum117))
  * [#16064](https://github.com/webdriverio/webdriverio/pull/16064) fix(webdriverio): send the screenshot events of WebDriver BiDi screenshots to the reporters ([@plum117](https://github.com/plum117))
  * [#16059](https://github.com/webdriverio/webdriverio/pull/16059) fix(webdriverio): find a re-rendered element again in the BiDi checks of isDisplayed, isFocused and isStable ([@plum117](https://github.com/plum117))
  * [#16061](https://github.com/webdriverio/webdriverio/pull/16061) fix(webdriverio): catch a failed tree request in the context event handlers ([@plum117](https://github.com/plum117))
  * [#16057](https://github.com/webdriverio/webdriverio/pull/16057) fix(webdriverio): type at() and slice() of a $() list before it is awaited ([@plum117](https://github.com/plum117))
  * [#16055](https://github.com/webdriverio/webdriverio/pull/16055) fix(webdriverio): name the custom strategy in the messages of a custom$ element ([@plum117](https://github.com/plum117))
  * [#16049](https://github.com/webdriverio/webdriverio/pull/16049) fix(webdriverio): give the page its scroll events before a click ([@plum117](https://github.com/plum117))
  * [#16050](https://github.com/webdriverio/webdriverio/pull/16050) fix(webdriverio): use the not found item of $()[index] once the list reaches the index ([@plum117](https://github.com/plum117))
  * [#16044](https://github.com/webdriverio/webdriverio/pull/16044) fix(webdriverio): give a not found item per instance for a multi-remote index that the list never reaches ([@plum117](https://github.com/plum117))
  * [#16043](https://github.com/webdriverio/webdriverio/pull/16043) fix(webdriverio): give a not found element for a custom$ index that the list never reaches ([@plum117](https://github.com/plum117))
  * [#16041](https://github.com/webdriverio/webdriverio/pull/16041) fix(webdriverio): give a not found element for a $() index that the list never reaches ([@plum117](https://github.com/plum117))
  * [#16033](https://github.com/webdriverio/webdriverio/pull/16033) fix(webdriverio): scroll the element into view before a click with options ([@plum117](https://github.com/plum117))
  * [#16026](https://github.com/webdriverio/webdriverio/pull/16026) fix(webdriverio): find elements in declarative shadow roots ([@plum117](https://github.com/plum117))
  * [#16019](https://github.com/webdriverio/webdriverio/pull/16019) fix(webdriverio): use the window handle as the BiDi context on Appium web contexts ([@plum117](https://github.com/plum117))
  * [#15999](https://github.com/webdriverio/webdriverio/pull/15999) fix(webdriverio): ElementArray.at() without Array.prototype.at in the browser ([@plum117](https://github.com/plum117))
* `wdio-cli`
  * [#16080](https://github.com/webdriverio/webdriverio/pull/16080) fix(@wdio/cli): keep spec file URLs intact in the run summary ([@yasenltd](https://github.com/yasenltd))
* `wdio-utils`
  * [#16114](https://github.com/webdriverio/webdriverio/pull/16114) fix(@wdio/utils): import plugins specified as file:// URLs ([@NUAAwqy](https://github.com/NUAAwqy))
  * [#16008](https://github.com/webdriverio/webdriverio/pull/16008) fix(@wdio/utils): use an installed browser when only its archive cleanup fails ([@plum117](https://github.com/plum117))
  * [#16023](https://github.com/webdriverio/webdriverio/pull/16023) fix(@wdio/utils): install browsers and Chromedriver atomically, download once when processes set them up together ([@plum117](https://github.com/plum117))
  * [#16013](https://github.com/webdriverio/webdriverio/pull/16013) fix(@wdio/utils): warn when a browser download ignores the proxy, explain a missing unzip ([@plum117](https://github.com/plum117))
* `wdio-mocha-framework`, `wdio-utils`
  * [#16124](https://github.com/webdriverio/webdriverio/pull/16124) fix(@wdio/utils): name the WebdriverIO attempt in a Mocha timeout error ([@plum117](https://github.com/plum117))
  * [#16032](https://github.com/webdriverio/webdriverio/pull/16032) fix(@wdio/utils): follow the Mocha timeout and let Mocha wait for after hooks ([@plum117](https://github.com/plum117))
* `wdio-cucumber-framework`
  * [#16118](https://github.com/webdriverio/webdriverio/pull/16118) fix(@wdio/cucumber-framework): keep the feature uid as the parent of a scenario in a random order ([@plum117](https://github.com/plum117))
  * [#16068](https://github.com/webdriverio/webdriverio/pull/16068) fix(@wdio/cucumber-framework): report every scenario of grouped specs in a random order ([@plum117](https://github.com/plum117))
  * [#16063](https://github.com/webdriverio/webdriverio/pull/16063) fix(@wdio/cucumber-framework): keep the scenario title at the end of a scenario-level test ([@plum117](https://github.com/plum117))
* `create-wdio`, `wdio-types`, `wdio-utils`, `webdriverio`
  * [#16096](https://github.com/webdriverio/webdriverio/pull/16096) fix(webdriverio): run the command hooks once for each element command ([@plum117](https://github.com/plum117))
* `wdio-utils`, `webdriverio`
  * [#16056](https://github.com/webdriverio/webdriverio/pull/16056) fix(@wdio/utils): don't wrap event handler functions as commands ([@Winify](https://github.com/Winify))
  * [#16070](https://github.com/webdriverio/webdriverio/pull/16070) fix(@wdio/utils, webdriverio): give each list item its own element commands ([@plum117](https://github.com/plum117))
  * [#16053](https://github.com/webdriverio/webdriverio/pull/16053) fix(@wdio/utils): give the not found item for an index of an async $ overwrite or a custom $ command ([@plum117](https://github.com/plum117))
* `wdio-cucumber-framework`, `wdio-reporter`
  * [#16069](https://github.com/webdriverio/webdriverio/pull/16069) fix(@wdio/cucumber-framework, @wdio/reporter): keep the undefined suffix and the duration of a pending step ([@plum117](https://github.com/plum117))
* `webdriver`, `webdriverio`
  * [#16065](https://github.com/webdriverio/webdriverio/pull/16065) fix(webdriver, webdriverio): catch the commands of event listeners when the session ends ([@plum117](https://github.com/plum117))
  * [#16031](https://github.com/webdriverio/webdriverio/pull/16031) fix(webdriverio): apply the script timeout to execute in WebDriver BiDi sessions ([@plum117](https://github.com/plum117))
* `webdriver`
  * [#16054](https://github.com/webdriverio/webdriverio/pull/16054) fix(webdriver): reject pending BiDi commands when the connection closes ([@plum117](https://github.com/plum117))
  * [#16007](https://github.com/webdriverio/webdriverio/pull/16007) fix(webdriver): keep the worker log open after deleteSession ([@plum117](https://github.com/plum117))
  * [#15996](https://github.com/webdriverio/webdriverio/pull/15996) fix(webdriver): set the default of the bidiResponseTimeout option ([@plum117](https://github.com/plum117))
* `wdio-browser-runner`, `wdio-runner`
  * [#16040](https://github.com/webdriverio/webdriverio/pull/16040) fix(@wdio/runner): let Mocha report browser errors that happen during the tests ([@plum117](https://github.com/plum117))
* `wdio-runner`, `wdio-webdriver-mock-service`, `webdriver`
  * [#16039](https://github.com/webdriverio/webdriverio/pull/16039) fix(@wdio/runner): end the worker with reports when the session is already gone ([@plum117](https://github.com/plum117))
* `wdio-appium-service`
  * [#16021](https://github.com/webdriverio/webdriverio/pull/16021) fix(@wdio/appium-service): clear NODE_OPTIONS for the Appium version check ([@MannXo](https://github.com/MannXo))
* `wdio-session`
  * [#16025](https://github.com/webdriverio/webdriverio/pull/16025) fix(@wdio/session): accept only expect-webdriverio 8 as the optional peer ([@plum117](https://github.com/plum117))
* `wdio-runner`, `wdio-utils`, `webdriverio`
  * [#16009](https://github.com/webdriverio/webdriverio/pull/16009) fix(@wdio/utils): keep the worker log file when enableFileLogging runs again ([@plum117](https://github.com/plum117))
* `wdio-browser-runner`, `wdio-utils`
  * [#16015](https://github.com/webdriverio/webdriverio/pull/16015) fix(@wdio/utils): use geckodriver 8, edgedriver 8 and safaridriver 3 ([@plum117](https://github.com/plum117))
* `create-wdio`
  * [#15997](https://github.com/webdriverio/webdriverio/pull/15997) fix(create-wdio): use the select prompt instead of the removed list alias ([@plum117](https://github.com/plum117))
* `wdio-types`, `webdriver`
  * [#15987](https://github.com/webdriverio/webdriverio/pull/15987) feat(webdriver): add the bidiConnectTimeout option ([@plum117](https://github.com/plum117))
* `wdio-jasmine-framework`
  * [#15982](https://github.com/webdriverio/webdriverio/pull/15982) fix(@wdio/jasmine-framework): type expect.extend() on the global expect ([@plum117](https://github.com/plum117))

#### :nail_care: Polish
* `wdio-utils`, `wdio-webdriver-mock-service`, `webdriverio`
  * [#16090](https://github.com/webdriverio/webdriverio/pull/16090) perf(@wdio/utils, webdriverio): let the items of an element list share their commands ([@plum117](https://github.com/plum117))
* `wdio-session`
  * [#16030](https://github.com/webdriverio/webdriverio/pull/16030) chore(deps): use @wdio/visual-service 11.0.0 ([@plum117](https://github.com/plum117))

#### :memo: Documentation
* `wdio-cucumber-framework`, `wdio-mocha-framework`, `webdriverio`
  * [#16135](https://github.com/webdriverio/webdriverio/pull/16135) docs: Add parallel tests documentation and framework support- #16134 ([@Winify](https://github.com/Winify))
* Other
  * [#16042](https://github.com/webdriverio/webdriverio/pull/16042) docs: add the missing v10 migration notes (#15935) ([@plum117](https://github.com/plum117))
  * [#16028](https://github.com/webdriverio/webdriverio/pull/16028) docs: give PartialMatcher its type argument in the custom matcher example ([@plum117](https://github.com/plum117))
* `webdriverio`
  * [#16034](https://github.com/webdriverio/webdriverio/pull/16034) docs(webdriverio): say that a mock with the same definition replaces the first one ([@plum117](https://github.com/plum117))

#### :house: Internal
* Other
  * [#16089](https://github.com/webdriverio/webdriverio/pull/16089) chore(deps): bump camelcase from 9.0.0 to 10.0.0 in the major-deps-updates-main group ([@dependabot[bot]](https://github.com/apps/dependabot))
  * [#16088](https://github.com/webdriverio/webdriverio/pull/16088) chore(deps): bump the minor-deps-updates-main group with 7 updates ([@dependabot[bot]](https://github.com/apps/dependabot))
  * [#16085](https://github.com/webdriverio/webdriverio/pull/16085) chore(deps): bump actions/setup-node from 7.0.0 to 7.1.0 in the minor-deps-updates group ([@dependabot[bot]](https://github.com/apps/dependabot))
  * [#16084](https://github.com/webdriverio/webdriverio/pull/16084) chore(deps): bump actions/upload-artifact from 7.0.1 to 7.0.2 in the patch-deps-updates group ([@dependabot[bot]](https://github.com/apps/dependabot))
  * [#16035](https://github.com/webdriverio/webdriverio/pull/16035) chore(deps): override handlebars and shell-quote to patched versions ([@mccmrunal](https://github.com/mccmrunal))
  * [#16020](https://github.com/webdriverio/webdriverio/pull/16020) chore(deps): bump undici from 7.29.0 to 8.11.2 ([@dependabot[bot]](https://github.com/apps/dependabot))
  * [#16005](https://github.com/webdriverio/webdriverio/pull/16005) chore(deps): bump @nuxt/kit from 3.17.6 to 3.21.11 in the minor-deps-updates-main group ([@dependabot[bot]](https://github.com/apps/dependabot))
  * [#15985](https://github.com/webdriverio/webdriverio/pull/15985) chore(deps): bump handlebars from 4.7.9 to 4.7.10 ([@dependabot[bot]](https://github.com/apps/dependabot))
  * [#15970](https://github.com/webdriverio/webdriverio/pull/15970) chore(deps): bump compression from 1.8.1 to 1.8.2 ([@dependabot[bot]](https://github.com/apps/dependabot))
  * [#16003](https://github.com/webdriverio/webdriverio/pull/16003) test(e2e): run the React component tests with React 19 ([@plum117](https://github.com/plum117))
  * [#16001](https://github.com/webdriverio/webdriverio/pull/16001) chore(deps): hold the major updates that change user behavior ([@plum117](https://github.com/plum117))
  * [#15988](https://github.com/webdriverio/webdriverio/pull/15988) chore(deps): bump the patch-deps-updates-main group across 1 directory with 3 updates ([@dependabot[bot]](https://github.com/apps/dependabot))
  * [#15989](https://github.com/webdriverio/webdriverio/pull/15989) chore(deps-dev): bump @aws-sdk/client-device-farm from 3.1146.0 to 3.1147.0 in the minor-deps-updates-main group ([@dependabot[bot]](https://github.com/apps/dependabot))
  * [#15978](https://github.com/webdriverio/webdriverio/pull/15978) chore(deps): bump the patch-deps-updates-main group with 6 updates ([@dependabot[bot]](https://github.com/apps/dependabot))
* `wdio-lighthouse-service`
  * [#16087](https://github.com/webdriverio/webdriverio/pull/16087) chore(deps): bump the patch-deps-updates-main group across 1 directory with 16 updates ([@dependabot[bot]](https://github.com/apps/dependabot))
* `webdriverio`
  * [#16083](https://github.com/webdriverio/webdriverio/pull/16083) test(webdriverio): make the waitForEnabled test of a removed element stable ([@plum117](https://github.com/plum117))
  * [#15986](https://github.com/webdriverio/webdriverio/pull/15986) fix(webdriverio): derive fake-timers types from install() ([@plum117](https://github.com/plum117))
* `wdio-utils`
  * [#16052](https://github.com/webdriverio/webdriverio/pull/16052) test(@wdio/utils): make 2 atomicInstall tests independent of the speed of the machine ([@plum117](https://github.com/plum117))
* `wdio-ai-service`
  * [#16022](https://github.com/webdriverio/webdriverio/pull/16022) test(e2e): keep the AI suite logs and log what the effect recorder counts ([@plum117](https://github.com/plum117))
* `create-wdio`, `wdio-ai-service`, `wdio-browser-runner`, `wdio-cli`, `wdio-concise-reporter`, `wdio-config`, `wdio-cucumber-framework`, `wdio-dot-reporter`, `wdio-local-runner`, `wdio-logger`, `wdio-reporter`, `wdio-spec-reporter`, `webdriver`, `webdriverio`
  * [#16012](https://github.com/webdriverio/webdriverio/pull/16012) chore(deps): bump the major-deps-updates-main group across 1 directory with 25 updates ([@dependabot[bot]](https://github.com/apps/dependabot))
* `wdio-appium-service`
  * [#16014](https://github.com/webdriverio/webdriverio/pull/16014) chore(deps): bump the patch-deps-updates-main group across 1 directory with 5 updates ([@dependabot[bot]](https://github.com/apps/dependabot))
* `create-wdio`, `wdio-cli`
  * [#15998](https://github.com/webdriverio/webdriverio/pull/15998) chore: replace the deprecated read-pkg-up with read-package-up ([@plum117](https://github.com/plum117))

#### Committers: 6
- David Prévost ([@plum117](https://github.com/plum117))
- MRUNAL CHAUDHARI ([@mccmrunal](https://github.com/mccmrunal))
- Parman Mohammadalizadeh ([@MannXo](https://github.com/MannXo))
- Qingyuan Wang ([@NUAAwqy](https://github.com/NUAAwqy))
- Vince Graics ([@Winify](https://github.com/Winify))
- Yasen Dudin ([@yasenltd](https://github.com/yasenltd))


## v10.0.2 (2026-10-08)

#### :eyeglasses: Spec Compliancy
* `wdio-protocols`, `webdriver`, `webdriverio`
  * [#15977](https://github.com/webdriverio/webdriverio/pull/15977) fix(webdriver): regenerate BiDi types for the script.EvaluationResult rename ([@plum117](https://github.com/plum117))

#### :rocket: New Feature
* `wdio-session`, `wdio-snapshot`
  * [#15964](https://github.com/webdriverio/webdriverio/pull/15964) feat(snapshot): tag repeated controls with their row context ([@Winify](https://github.com/Winify))
* `wdio-ai-service`, `wdio-session`, `wdio-snapshot`
  * [#15943](https://github.com/webdriverio/webdriverio/pull/15943) feat(snapshot): prepare @wdio/snapshot and session packages for MCP integration ([@Winify](https://github.com/Winify))
* `create-wdio`, `wdio-session`, `wdio-snapshot`
  * [#15942](https://github.com/webdriverio/webdriverio/pull/15942) feat(snapshot): @wdio/snapshot POC implementation ([@Winify](https://github.com/Winify))

#### :bug: Bug Fix
* `create-wdio`, `wdio-session`, `wdio-snapshot`
  * [#15965](https://github.com/webdriverio/webdriverio/pull/15965) fix(@wdio/session): keep agents on the UI path and fail fast ([@Winify](https://github.com/Winify))
* `webdriverio`
  * [#15976](https://github.com/webdriverio/webdriverio/pull/15976) fix(webdriverio): find custom strategy, matcher and argument elements again ([@dprevost-LMI](https://github.com/dprevost-LMI))
  * [#15957](https://github.com/webdriverio/webdriverio/pull/15957) fix(webdriverio): preserve strict option and index in hasElementId ([@sh011](https://github.com/sh011))
* `wdio-jasmine-framework`
  * [#15967](https://github.com/webdriverio/webdriverio/pull/15967) fix(@wdio/jasmine-framework): add expect.multiRemote() to the Jasmine expect ([@dprevost-LMI](https://github.com/dprevost-LMI))
  * [#15947](https://github.com/webdriverio/webdriverio/pull/15947) fix(@wdio/jasmine-framework): support expect.extend() for custom matchers ([@devangpratap](https://github.com/devangpratap))
* `wdio-globals`, `wdio-jasmine-framework`
  * [#15954](https://github.com/webdriverio/webdriverio/pull/15954) fix(@wdio/jasmine-framework): keep expect-webdriverio's expect types and type expectAsync matchers ([@dprevost-LMI](https://github.com/dprevost-LMI))

#### :house: Internal
* [#15979](https://github.com/webdriverio/webdriverio/pull/15979) chore(deps): bump the minor-deps-updates-main group across 1 directory with 3 updates ([@dependabot[bot]](https://github.com/apps/dependabot))
* [#15953](https://github.com/webdriverio/webdriverio/pull/15953) chore(deps): bump nx from 22.5.4 to 22.7.12 ([@dependabot[bot]](https://github.com/apps/dependabot))
* [#15952](https://github.com/webdriverio/webdriverio/pull/15952) chore(deps): bump proxy-addr from 2.0.7 to 2.0.8 ([@dependabot[bot]](https://github.com/apps/dependabot))
* [#15951](https://github.com/webdriverio/webdriverio/pull/15951) chore(deps): bump @modelcontextprotocol/sdk from 1.30.1 to 1.32.1 ([@dependabot[bot]](https://github.com/apps/dependabot))
* [#15950](https://github.com/webdriverio/webdriverio/pull/15950) chore(deps): bump dompurify from 3.4.13 to 3.4.16 ([@dependabot[bot]](https://github.com/apps/dependabot))
* [#15960](https://github.com/webdriverio/webdriverio/pull/15960) test(e2e): keep the Windows OS cursor away from the testrunner e2e browsers ([@dprevost-LMI](https://github.com/dprevost-LMI))

#### Committers: 5
- David Prevost ([@dprevost-LMI](https://github.com/dprevost-LMI))
- David Prévost ([@plum117](https://github.com/plum117))
- Shrey Shekhar ([@sh011](https://github.com/sh011))
- Vince Graics ([@Winify](https://github.com/Winify))
- [@devangpratap](https://github.com/devangpratap)


## v10.0.1 (2026-10-07)

#### :rocket: New Feature
* `create-wdio`
  * [#15934](https://github.com/webdriverio/webdriverio/pull/15934) feat(create-wdio): offer the devtools service in the wizard ([@vishnuv688](https://github.com/vishnuv688))
* `wdio-sauce-service`, `wdio-spec-reporter`, `wdio-types`, `webdriverio`
  * [#15929](https://github.com/webdriverio/webdriverio/pull/15929) feat: support the Sauce Labs asia-south-2 data center ([@bahrimootaz](https://github.com/bahrimootaz))

#### :bug: Bug Fix
* `webdriverio`
  * [#15940](https://github.com/webdriverio/webdriverio/pull/15940) Fix/emulate device unsupported bidi 15938 ([@mccmrunal](https://github.com/mccmrunal))
* Other
  * [#15923](https://github.com/webdriverio/webdriverio/pull/15923) fix(website): fix and align the mobile navbar menu ([@christian-bromann](https://github.com/christian-bromann))

#### :memo: Documentation
* [#15926](https://github.com/webdriverio/webdriverio/pull/15926) docs(blog): benchmark results in the v10 release post ([@christian-bromann](https://github.com/christian-bromann))
* [#15925](https://github.com/webdriverio/webdriverio/pull/15925) feat(website): add large social share card ([@christian-bromann](https://github.com/christian-bromann))
* [#15924](https://github.com/webdriverio/webdriverio/pull/15924) docs(website): update testrunner page to the v10 CLI ([@christian-bromann](https://github.com/christian-bromann))

#### :house: Internal
* `wdio-browser-runner`, `wdio-lighthouse-service`
  * [#15933](https://github.com/webdriverio/webdriverio/pull/15933) chore(deps): bump the minor-deps-updates-main group across 1 directory with 22 updates ([@dependabot[bot]](https://github.com/apps/dependabot))
* `wdio-cucumber-framework`, `wdio-lighthouse-service`
  * [#15919](https://github.com/webdriverio/webdriverio/pull/15919) chore(deps): bump the patch-deps-updates-main group across 1 directory with 20 updates ([@dependabot[bot]](https://github.com/apps/dependabot))
* Other
  * [#15931](https://github.com/webdriverio/webdriverio/pull/15931) fix: template for v10 ([@dprevost-LMI](https://github.com/dprevost-LMI))
  * [#15917](https://github.com/webdriverio/webdriverio/pull/15917) chore(deps): bump fedora from 43 to 44 in /e2e/wdio/display-server/docker in the docker-major-updates group ([@dependabot[bot]](https://github.com/apps/dependabot))
  * [#15918](https://github.com/webdriverio/webdriverio/pull/15918) chore(deps): bump alpine from 3.22 to 3.24 in /e2e/wdio/display-server/docker in the docker-minor-updates group ([@dependabot[bot]](https://github.com/apps/dependabot))
  * [#15922](https://github.com/webdriverio/webdriverio/pull/15922) chore(website): temporarily disable translated locales ([@christian-bromann](https://github.com/christian-bromann))

#### Committers: 5
- Christian Bromann ([@christian-bromann](https://github.com/christian-bromann))
- David Prevost ([@dprevost-LMI](https://github.com/dprevost-LMI))
- MRUNAL CHAUDHARI ([@mccmrunal](https://github.com/mccmrunal))
- Vishnu Vardhan ([@vishnuv688](https://github.com/vishnuv688))
- [@bahrimootaz](https://github.com/bahrimootaz)


## v10.0.0 (2026-10-05)

#### :eyeglasses: Spec Compliancy
* `webdriverio`
  * [#15868](https://github.com/webdriverio/webdriverio/pull/15868) fix(webdriverio): follow the WebDriver spec for elements of other browsing contexts ([@christian-bromann](https://github.com/christian-bromann))

#### :boom: Breaking Change
* `webdriverio`
  * [#15909](https://github.com/webdriverio/webdriverio/pull/15909) feat(webdriverio): React 18 & 19 support for react$ / react$ with a built-in resq replacement ([@dprevost-LMI](https://github.com/dprevost-LMI))
  * [#15727](https://github.com/webdriverio/webdriverio/pull/15727) breaking(webdriverio): return a MultiRemoteMock from multiremote mock() ([@christian-bromann](https://github.com/christian-bromann))
  * [#15714](https://github.com/webdriverio/webdriverio/pull/15714) breaking(webdriverio): drop ignored startActivity legacy options ([@christian-bromann](https://github.com/christian-bromann))
  * [#15680](https://github.com/webdriverio/webdriverio/pull/15680) breaking(webdriverio): remove deprecated throttle and touchAction commands ([@devangpratap](https://github.com/devangpratap))
  * [#15675](https://github.com/webdriverio/webdriverio/pull/15675) breaking(webdriverio): stabilise multiremote select() and drop its env flag ([@PloneMraz](https://github.com/PloneMraz))
  * [#15674](https://github.com/webdriverio/webdriverio/pull/15674) breaking(webdriverio): return a MultiRemoteElementArray from multiremote $ ([@PloneMraz](https://github.com/PloneMraz))
* `wdio-session`, `wdio-types`, `wdio-utils`, `webdriver`, `webdriverio`
  * [#15833](https://github.com/webdriverio/webdriverio/pull/15833) feat(webdriverio): hold a browsing context for a tab, a window, and a frame ([@christian-bromann](https://github.com/christian-bromann))
* `wdio-session`, `webdriverio`
  * [#15824](https://github.com/webdriverio/webdriverio/pull/15824) feat: drive browser.emulate() from the BiDi emulation module ([@christian-bromann](https://github.com/christian-bromann))
* `wdio-browser-runner`, `wdio-session`, `webdriverio`
  * [#15827](https://github.com/webdriverio/webdriverio/pull/15827) feat: replace browser.uploadFile with element.setFiles ([@christian-bromann](https://github.com/christian-bromann))
* `wdio-protocols`, `webdriverio`
  * [#15841](https://github.com/webdriverio/webdriverio/pull/15841) breaking: reinstate modified Appium screen recording endpoints ([@eglitise](https://github.com/eglitise))
  * [#15705](https://github.com/webdriverio/webdriverio/pull/15705) breaking(webdriverio): remove executeAsync and hide switchToFrame ([@christian-bromann](https://github.com/christian-bromann))
* `eslint-plugin-wdio`
  * [#15837](https://github.com/webdriverio/webdriverio/pull/15837) breaking(eslint-plugin-wdio): require ESLint 10 and fix TypeScript mode ([@dprevost-LMI](https://github.com/dprevost-LMI))
* `wdio-jasmine-framework`
  * [#15808](https://github.com/webdriverio/webdriverio/pull/15808) breaking(@wdio/jasmine-framework): keep Jasmine sync matchers synchronous ([@dprevost-LMI](https://github.com/dprevost-LMI))
* `eslint-plugin-wdio`, `wdio-browser-runner`, `wdio-globals`, `wdio-jasmine-framework`, `wdio-local-runner`, `wdio-runner`, `wdio-session`
  * [#15767](https://github.com/webdriverio/webdriverio/pull/15767) breaking: upgrade expect-webdriverio to 8.0.0-alpha.0 ([@dprevost-LMI](https://github.com/dprevost-LMI))
* `wdio-appium-service`, `wdio-cli`, `wdio-concise-reporter`, `wdio-protocols`, `wdio-reporter`, `wdio-sauce-service`, `wdio-spec-reporter`, `wdio-utils`, `webdriver`, `webdriverio`
  * [#15742](https://github.com/webdriverio/webdriverio/pull/15742) breaking: drop remaining JSON Wire Protocol leftovers ([@christian-bromann](https://github.com/christian-bromann))
* `eslint-plugin-wdio`, `wdio-cli`, `wdio-globals`, `wdio-jasmine-framework`, `wdio-runner`, `wdio-types`, `webdriverio`
  * [#15697](https://github.com/webdriverio/webdriverio/pull/15697) V10/remove deprecated config globals reporter apis 15656 ([@JustasMonkev](https://github.com/JustasMonkev))
* `wdio-browser-runner`, `wdio-cli`, `wdio-display-server`, `wdio-jasmine-framework`, `wdio-local-runner`, `wdio-reporter`, `wdio-shared-store-service`, `wdio-utils`, `webdriver`, `webdriverio`
  * [#15737](https://github.com/webdriverio/webdriverio/pull/15737) breaking(browser-runner): upgrade Vitest 3 to 5 ([@dprevost-LMI](https://github.com/dprevost-LMI))
* `eslint-plugin-wdio`, `wdio-allure-reporter`, `wdio-appium-service`, `wdio-cli`, `wdio-config`, `wdio-display-server`, `wdio-firefox-profile-service`, `wdio-globals`, `wdio-junit-reporter`, `wdio-lighthouse-service`, `wdio-local-runner`, `wdio-reporter`, `wdio-runner`, `wdio-sauce-service`, `wdio-shared-store-service`, `wdio-spec-reporter`, `wdio-testingbot-service`, `wdio-types`, `wdio-utils`, `wdio-webdriver-mock-service`, `webdriverio`
  * [#15707](https://github.com/webdriverio/webdriverio/pull/15707) breaking: v10 Align dropped multiremote naming for multi-remote / multiRemote ([@dprevost-LMI](https://github.com/dprevost-LMI))
* `wdio-utils`, `webdriverio`
  * [#15716](https://github.com/webdriverio/webdriverio/pull/15716) breaking(webdriverio): drop the JSONWP element id ([@christian-bromann](https://github.com/christian-bromann))
* `wdio-runner`, `wdio-utils`, `webdriver`, `webdriverio`
  * [#15721](https://github.com/webdriverio/webdriverio/pull/15721) breaking: treat every session as W3C ([@christian-bromann](https://github.com/christian-bromann))
* `wdio-runner`, `webdriverio`
  * [#15720](https://github.com/webdriverio/webdriverio/pull/15720) breaking(webdriverio): look up multiremote instances with getInstance ([@christian-bromann](https://github.com/christian-bromann))
  * [#15672](https://github.com/webdriverio/webdriverio/pull/15672) breaking(@wdio/runner): remove the LegacyCustomStubCommand and setupExpect shims ([@PloneMraz](https://github.com/PloneMraz))
* `wdio-allure-reporter`, `wdio-reporter`, `wdio-runner`, `wdio-utils`, `webdriverio`
  * [#15719](https://github.com/webdriverio/webdriverio/pull/15719) breaking: drop four v10 compatibility leftovers ([@christian-bromann](https://github.com/christian-bromann))
* `wdio-cli`
  * [#15717](https://github.com/webdriverio/webdriverio/pull/15717) breaking(wdio-cli): drop unprefixed capability specs and exclude ([@christian-bromann](https://github.com/christian-bromann))
* `wdio-cli`, `wdio-jasmine-framework`, `wdio-utils`
  * [#15718](https://github.com/webdriverio/webdriverio/pull/15718) breaking(jasmine): pass spec results explicitly and drop legacy options ([@christian-bromann](https://github.com/christian-bromann))
* `wdio-cli`, `wdio-utils`, `webdriverio`
  * [#15715](https://github.com/webdriverio/webdriverio/pull/15715) breaking: drop JSONWP Appium caps and the mobile getValue fallback ([@christian-bromann](https://github.com/christian-bromann))
* `wdio-lighthouse-service`, `wdio-runner`, `wdio-utils`, `webdriverio`
  * [#15712](https://github.com/webdriverio/webdriverio/pull/15712) breaking(webdriverio): remove legacy command signatures ([@christian-bromann](https://github.com/christian-bromann))
* `create-wdio`, `wdio-appium-service`, `wdio-browser-runner`, `wdio-protocols`, `wdio-types`, `wdio-webdriver-mock-service`, `webdriver`, `webdriverio`
  * [#15709](https://github.com/webdriverio/webdriverio/pull/15709) breaking: require Appium 3 and drop Appium 1/2 HTTP fallbacks ([@christian-bromann](https://github.com/christian-bromann))
* `create-wdio`, `eslint-plugin-wdio`, `wdio-allure-reporter`, `wdio-appium-service`, `wdio-browser-runner`, `wdio-cli`, `wdio-concise-reporter`, `wdio-config`, `wdio-cucumber-framework`, `wdio-display-server`, `wdio-dot-reporter`, `wdio-firefox-profile-service`, `wdio-globals`, `wdio-jasmine-framework`, `wdio-json-reporter`, `wdio-junit-reporter`, `wdio-lighthouse-service`, `wdio-local-runner`, `wdio-logger`, `wdio-mocha-framework`, `wdio-protocols`, `wdio-repl`, `wdio-reporter`, `wdio-runner`, `wdio-sauce-service`, `wdio-shared-store-service`, `wdio-smoke-test-cjs-service`, `wdio-smoke-test-reporter`, `wdio-smoke-test-service`, `wdio-spec-reporter`, `wdio-static-server-service`, `wdio-sumologic-reporter`, `wdio-testingbot-service`, `wdio-utils`, `wdio-webdriver-mock-service`, `webdriver`, `webdriverio`
  * [#15696](https://github.com/webdriverio/webdriverio/pull/15696) breaking: upgrade remaining majors unlocked by Node 22.19 ([@christian-bromann](https://github.com/christian-bromann))
* `wdio-display-server`, `wdio-local-runner`, `wdio-types`, `wdio-xvfb`
  * [#15088](https://github.com/webdriverio/webdriverio/pull/15088) feat: native headless Wayland (weston) support ([@goosewobbler](https://github.com/goosewobbler))
* `eslint-plugin-wdio`, `wdio-browser-runner`, `wdio-cli`, `wdio-globals`, `wdio-jasmine-framework`, `wdio-local-runner`, `wdio-mocha-framework`, `wdio-runner`
  * [#15693](https://github.com/webdriverio/webdriverio/pull/15693) breaking(@wdio/mocha-framework): upgrade Mocha from 10 to 12 ([@christian-bromann](https://github.com/christian-bromann))
* `wdio-browser-runner`, `wdio-config`, `wdio-runner`, `wdio-types`, `webdriverio`
  * [#15684](https://github.com/webdriverio/webdriverio/pull/15684) breaking(webdriverio): make `# Changelog

> **Tags:**
> - :boom:       [Breaking Change]
> - :eyeglasses: [Spec Compliancy]
> - :rocket:     [New Feature]
> - :bug:        [Bug Fix]
> - :memo:       [Documentation]
> - :house:      [Internal]
> - :nail_care:  [Polish]

_Note: Gaps between patch versions are faulty, broken or test releases._

See [CHANGELOG - v4](https://github.com/webdriverio-boneyard/v4/blob/master/CHANGELOG.md).

See [CHANGELOG - v5](https://github.com/webdriverio/webdriverio/blob/v5/CHANGELOG.md).

See [CHANGELOG - v6](https://github.com/webdriverio/webdriverio/blob/v6/CHANGELOG.md)

See [CHANGELOG - v7](https://github.com/webdriverio/webdriverio/blob/v7/CHANGELOG.md)

See [CHANGELOG - v8](https://github.com/webdriverio/webdriverio/blob/v8/CHANGELOG.md)

 strict and throw on multiple matches ([@mccmrunal](https://github.com/mccmrunal))
* `create-wdio`, `eslint-plugin-wdio`, `wdio-allure-reporter`, `wdio-appium-service`, `wdio-browser-runner`, `wdio-cli`, `wdio-concise-reporter`, `wdio-config`, `wdio-cucumber-framework`, `wdio-dot-reporter`, `wdio-firefox-profile-service`, `wdio-globals`, `wdio-jasmine-framework`, `wdio-json-reporter`, `wdio-junit-reporter`, `wdio-local-runner`, `wdio-logger`, `wdio-mocha-framework`, `wdio-protocols`, `wdio-repl`, `wdio-reporter`, `wdio-runner`, `wdio-sauce-service`, `wdio-shared-store-service`, `wdio-smoke-test-cjs-service`, `wdio-smoke-test-reporter`, `wdio-smoke-test-service`, `wdio-spec-reporter`, `wdio-static-server-service`, `wdio-sumologic-reporter`, `wdio-testingbot-service`, `wdio-types`, `wdio-utils`, `wdio-webdriver-mock-service`, `wdio-xvfb`, `webdriver`, `webdriverio`
  * [#15692](https://github.com/webdriverio/webdriverio/pull/15692) breaking: require Node.js >=22.19.0 ([@christian-bromann](https://github.com/christian-bromann))
* `wdio-utils`
  * [#15553](https://github.com/webdriverio/webdriverio/pull/15553) breaking(wdio-utils): upgrade @puppeteer/browsers to v3 (CVE-2026-19693) ([@ilteoood](https://github.com/ilteoood))
* `create-wdio`, `wdio-cli`, `wdio-cucumber-framework`
  * [#15683](https://github.com/webdriverio/webdriverio/pull/15683) breaking(@wdio/cucumber-framework): upgrade @cucumber/cucumber to 13 ([@christian-bromann](https://github.com/christian-bromann))
* `wdio-config`, `wdio-firefox-profile-service`, `wdio-types`
  * [#15668](https://github.com/webdriverio/webdriverio/pull/15668) breaking(@wdio/types): rename `MultiremoteConfig` to `MultiRemoteConfig` ([@christian-bromann](https://github.com/christian-bromann))
* Other
  * [#15669](https://github.com/webdriverio/webdriverio/pull/15669) breaking(compiler): target Safari 14.1 and drop esbuild destructuring shim ([@christian-bromann](https://github.com/christian-bromann))
* `wdio-firefox-profile-service`
  * [#15667](https://github.com/webdriverio/webdriverio/pull/15667) breaking(@wdio/firefox-profile-service): remove `legacy` option for Firefox ≤ 55 ([@christian-bromann](https://github.com/christian-bromann))

#### :rocket: New Feature
* `wdio-session`, `webdriverio`
  * [#15912](https://github.com/webdriverio/webdriverio/pull/15912) fix(webdriverio, @wdio/session): widgets from live sites (C/4) ([@christian-bromann](https://github.com/christian-bromann))
* `create-wdio`, `wdio-session`
  * [#15910](https://github.com/webdriverio/webdriverio/pull/15910) feat(@wdio/session): output agents can act on (A/4) ([@christian-bromann](https://github.com/christian-bromann))
  * [#15887](https://github.com/webdriverio/webdriverio/pull/15887) feat(create-wdio): answer every wizard question with a CLI flag ([@christian-bromann](https://github.com/christian-bromann))
* `create-wdio`, `wdio-cli`, `wdio-session`
  * [#15892](https://github.com/webdriverio/webdriverio/pull/15892) feat(@wdio/session): make wdio session cheaper and faster for coding agents ([@christian-bromann](https://github.com/christian-bromann))
* `create-wdio`, `wdio-ai-service`, `wdio-session`
  * [#15864](https://github.com/webdriverio/webdriverio/pull/15864) feat(@wdio/ai-service): BiDi effects, frames and windows, heal videos and API responses for extract() ([@christian-bromann](https://github.com/christian-bromann))
* `wdio-ai-service`, `wdio-session`
  * [#15863](https://github.com/webdriverio/webdriverio/pull/15863) feat(@wdio/ai-service): browser.act() and browser.extract() with cached, self-healing steps ([@christian-bromann](https://github.com/christian-bromann))
* `wdio-session`, `wdio-utils`, `webdriverio`
  * [#15862](https://github.com/webdriverio/webdriverio/pull/15862) feat(webdriverio): add a role/ selector for role and accessible name ([@christian-bromann](https://github.com/christian-bromann))
* `wdio-types`, `wdio-utils`, `webdriverio`
  * [#15861](https://github.com/webdriverio/webdriverio/pull/15861) feat(webdriverio): add custom commands to browsing contexts ([@christian-bromann](https://github.com/christian-bromann))
* `wdio-types`, `wdio-utils`
  * [#15871](https://github.com/webdriverio/webdriverio/pull/15871) feat(@wdio/utils): download Chromedriver from Electron releases ([@goosewobbler](https://github.com/goosewobbler))
* `wdio-browser-runner`, `wdio-jasmine-framework`, `wdio-runner`, `wdio-session`, `wdio-types`, `wdio-utils`, `webdriverio`
  * [#15855](https://github.com/webdriverio/webdriverio/pull/15855) feat: brand mocks and browsing contexts with wdio.kind ([@dprevost-LMI](https://github.com/dprevost-LMI))
* `eslint-plugin-wdio`, `wdio-browser-runner`, `wdio-globals`, `wdio-jasmine-framework`, `wdio-local-runner`, `wdio-runner`, `wdio-session`, `wdio-types`
  * [#15860](https://github.com/webdriverio/webdriverio/pull/15860) feat: v10 Compliance + Multi-remote Assertion Support with expect-wdio upgrade ([@dprevost-LMI](https://github.com/dprevost-LMI))
* `wdio-protocols`, `webdriver`, `webdriverio`
  * [#15822](https://github.com/webdriverio/webdriverio/pull/15822) feat: use browsingContext.traverseHistory for back and forward ([@christian-bromann](https://github.com/christian-bromann))
* `wdio-globals`, `wdio-utils`, `webdriverio`
  * [#15828](https://github.com/webdriverio/webdriverio/pull/15828) feat: brand WebdriverIO objects with the wdio.kind and wdio.chainable symbols. ([@dprevost-LMI](https://github.com/dprevost-LMI))
* `wdio-protocols`, `wdio-session`, `webdriverio`
  * [#15826](https://github.com/webdriverio/webdriverio/pull/15826) feat(webdriverio): print PDFs in savePDF with browsingContext.print ([@christian-bromann](https://github.com/christian-bromann))
* `webdriverio`
  * [#15820](https://github.com/webdriverio/webdriverio/pull/15820) feat(webdriverio): add installExtension and uninstallExtension ([@christian-bromann](https://github.com/christian-bromann))
* `wdio-browser-runner`, `wdio-utils`, `webdriverio`
  * [#15768](https://github.com/webdriverio/webdriverio/pull/15768) feat(webdriverio): return element queries as an ElementArray ([@christian-bromann](https://github.com/christian-bromann))
* `create-wdio`, `wdio-appium-service`, `wdio-cli`, `wdio-runner`, `wdio-session`, `wdio-utils`, `wdio`, `webdriverio`
  * [#15728](https://github.com/webdriverio/webdriverio/pull/15728) feat: wdio session for browsers, apps, agents and docs (items 0–18) ([@christian-bromann](https://github.com/christian-bromann))
* `wdio-display-server`, `wdio-local-runner`, `wdio-types`, `wdio-xvfb`
  * [#15088](https://github.com/webdriverio/webdriverio/pull/15088) feat: native headless Wayland (weston) support ([@goosewobbler](https://github.com/goosewobbler))
* `wdio-lighthouse-service`
  * [#15635](https://github.com/webdriverio/webdriverio/pull/15635) feat(wdio-lighthouse-service): upgrade Google Lighthouse to v13 ([@christian-bromann](https://github.com/christian-bromann))

#### :bug: Bug Fix
* `wdio-session`
  * [#15914](https://github.com/webdriverio/webdriverio/pull/15914) fix(@wdio/session): readable failures: page load errors, no-op clicks, stale retries, stray rejections (D/4) ([@christian-bromann](https://github.com/christian-bromann))
  * [#15911](https://github.com/webdriverio/webdriverio/pull/15911) fix(@wdio/session): frames by context id, page URL over BiDi, no stalls from busy ad frames (B/4) ([@christian-bromann](https://github.com/christian-bromann))
* `wdio-session`, `webdriverio`
  * [#15912](https://github.com/webdriverio/webdriverio/pull/15912) fix(webdriverio, @wdio/session): widgets from live sites (C/4) ([@christian-bromann](https://github.com/christian-bromann))
  * [#15906](https://github.com/webdriverio/webdriverio/pull/15906) fix(webdriverio, @wdio/session): linear aria XPath fallback, unblockable session queue, bot-check decoys ([@christian-bromann](https://github.com/christian-bromann))
* `wdio-browser-runner`
  * [#15907](https://github.com/webdriverio/webdriverio/pull/15907) fix(browser-runner): keep source map lookups from deadlocking on page mocks ([@dprevost-LMI](https://github.com/dprevost-LMI))
  * [#15763](https://github.com/webdriverio/webdriverio/pull/15763) fix(@wdio/browser-runner): port Vite and Stencil file URL imports to v10 (#15597) ([@christian-bromann](https://github.com/christian-bromann))
* `create-wdio`, `wdio-session`, `webdriver`, `webdriverio`
  * [#15904](https://github.com/webdriverio/webdriverio/pull/15904) fix(@wdio/session, webdriver): fast, actionable clicks and navigations on busy live sites ([@christian-bromann](https://github.com/christian-bromann))
  * [#15825](https://github.com/webdriverio/webdriverio/pull/15825) fix: align TypeScript targets with Node 22 and the browser bundles ([@christian-bromann](https://github.com/christian-bromann))
* `webdriverio`
  * [#15898](https://github.com/webdriverio/webdriverio/pull/15898) fix(webdriverio): make mock.waitForResponse() work with Firefox 304 responses and in every session ([@dprevost-LMI](https://github.com/dprevost-LMI))
  * [#15884](https://github.com/webdriverio/webdriverio/pull/15884) fix(webdriverio): keep the element scope of a multi-remote entry that the first instance does not have ([@dprevost-LMI](https://github.com/dprevost-LMI))
  * [#15880](https://github.com/webdriverio/webdriverio/pull/15880) fix(webdriverio): multi-remote nextElement, previousElement and parentElement give a MultiRemoteElement ([@dprevost-LMI](https://github.com/dprevost-LMI))
  * [#15878](https://github.com/webdriverio/webdriverio/pull/15878) fix(webdriverio): give element references for a NodeList or HTMLColle… ([@dprevost-LMI](https://github.com/dprevost-LMI))
  * [#15877](https://github.com/webdriverio/webdriverio/pull/15877) fix(webdriverio): multi-remote custom$, react$ and shadow$ give a MultiRemoteElementArray ([@dprevost-LMI](https://github.com/dprevost-LMI))
  * [#15876](https://github.com/webdriverio/webdriverio/pull/15876) fix(webdriverio): multi-remote custom$, react$ and shadow$ give a MultiRemoteElement ([@dprevost-LMI](https://github.com/dprevost-LMI))
  * [#15870](https://github.com/webdriverio/webdriverio/pull/15870) fix(webdriverio): pass the query props when a list index is past the end ([@dprevost-LMI](https://github.com/dprevost-LMI))
  * [#15869](https://github.com/webdriverio/webdriverio/pull/15869) fix(webdriverio): store react$ options in the shape of the call ([@dprevost-LMI](https://github.com/dprevost-LMI))
  * [#15756](https://github.com/webdriverio/webdriverio/pull/15756) fix(webdriverio): port fetchResponse mock responses to v10 (#15691) ([@christian-bromann](https://github.com/christian-bromann))
  * [#15759](https://github.com/webdriverio/webdriverio/pull/15759) fix(webdriverio): port once-per-phase intercept release to v10 (#15643) ([@christian-bromann](https://github.com/christian-bromann))
  * [#15724](https://github.com/webdriverio/webdriverio/pull/15724) fix(webdriverio): return Blob and File values from BiDi execute ([@christian-bromann](https://github.com/christian-bromann))
* `wdio-utils`
  * [#15893](https://github.com/webdriverio/webdriverio/pull/15893) fix(@wdio/utils): keep a complete browser install when the install retries ([@dprevost-LMI](https://github.com/dprevost-LMI))
  * [#15761](https://github.com/webdriverio/webdriverio/pull/15761) fix(@wdio/utils): port shared driver install to v10 (#15678) ([@christian-bromann](https://github.com/christian-bromann))
* `wdio-ai-service`, `webdriverio`
  * [#15885](https://github.com/webdriverio/webdriverio/pull/15885) fix(webdriverio): deserialize BiDi execute nodes by their node type ([@christian-bromann](https://github.com/christian-bromann))
* `wdio-utils`, `wdio`, `webdriverio`
  * [#15840](https://github.com/webdriverio/webdriverio/pull/15840) fix(browser-runner): re-enable component mock tests` ([@JustasMonkev](https://github.com/JustasMonkev))
* `wdio-browser-runner`, `webdriverio`
  * [#15846](https://github.com/webdriverio/webdriverio/pull/15846) fix(webdriverio): multi-remote `$` items for missing and late elements ([@dprevost-LMI](https://github.com/dprevost-LMI))
* `wdio-local-runner`
  * [#15758](https://github.com/webdriverio/webdriverio/pull/15758) test: port watch mode smoke follow-up to v10 (#15688) ([@christian-bromann](https://github.com/christian-bromann))
  * [#15765](https://github.com/webdriverio/webdriverio/pull/15765) fix(@wdio/local-runner): port worker NODE_OPTIONS merge to v10 (#15634) ([@christian-bromann](https://github.com/christian-bromann))
* `wdio-lighthouse-service`, `wdio-runner`, `webdriverio`
  * [#15760](https://github.com/webdriverio/webdriverio/pull/15760) fix(webdriverio): port throwing multi-remote getInstance to v10 (#15704) ([@christian-bromann](https://github.com/christian-bromann))
* Other
  * [#15755](https://github.com/webdriverio/webdriverio/pull/15755) fix(website): stop the Ukraine banner drawing extra borders ([@christian-bromann](https://github.com/christian-bromann))
* `create-wdio`, `wdio-cli`, `wdio-firefox-profile-service`, `wdio-junit-reporter`, `wdio-reporter`
  * [#15732](https://github.com/webdriverio/webdriverio/pull/15732) fix(deps): v10, bump dependencies with security advisories ([@dprevost-LMI](https://github.com/dprevost-LMI))
* `wdio-json-reporter`
  * [#15722](https://github.com/webdriverio/webdriverio/pull/15722) fix(wdio-json-reporter): write the default merged results file ([@christian-bromann](https://github.com/christian-bromann))

#### :nail_care: Polish
* `create-wdio`, `wdio-session`
  * [#15867](https://github.com/webdriverio/webdriverio/pull/15867) feat(session): self-documenting `wdio session --help` and a slimmer agent skill ([@christian-bromann](https://github.com/christian-bromann))
* `wdio-browser-runner`, `wdio-jasmine-framework`, `wdio-runner`, `wdio-session`, `wdio-types`, `wdio-utils`, `webdriverio`
  * [#15834](https://github.com/webdriverio/webdriverio/pull/15834) refactor: identify WebdriverIO objects with the wdio.kind brand, with shared @wdio/utils helpers ([@dprevost-LMI](https://github.com/dprevost-LMI))
* `wdio-browser-runner`, `wdio-local-runner`, `wdio-runner`, `wdio-types`, `wdio-utils`
  * [#15723](https://github.com/webdriverio/webdriverio/pull/15723) feat(browser-runner): type the browser channel IPC ([@christian-bromann](https://github.com/christian-bromann))
* `wdio-cli`, `wdio-local-runner`, `wdio-mocha-framework`, `wdio-runner`, `wdio-utils`, `wdio-webdriver-mock-service`, `webdriver`
  * [#15706](https://github.com/webdriverio/webdriverio/pull/15706) perf: testrunner hot-path wins (mock bench) ([@christian-bromann](https://github.com/christian-bromann))

#### :memo: Documentation
* Other
  * [#15903](https://github.com/webdriverio/webdriverio/pull/15903) docs(v10): document $() / $() type and element list changes in the migration guide ([@christian-bromann](https://github.com/christian-bromann))
  * [#15886](https://github.com/webdriverio/webdriverio/pull/15886) docs(blog): schedule the v10 release post for Monday and sharpen it ([@christian-bromann](https://github.com/christian-bromann))
  * [#15866](https://github.com/webdriverio/webdriverio/pull/15866) docs(website): AI steps on the homepage and in the v10 release post ([@christian-bromann](https://github.com/christian-bromann))
  * [#15854](https://github.com/webdriverio/webdriverio/pull/15854) docs(v10): cover held browsing contexts in the release post ([@christian-bromann](https://github.com/christian-bromann))
  * [#15847](https://github.com/webdriverio/webdriverio/pull/15847) docs(v10): release blog post ([@christian-bromann](https://github.com/christian-bromann))
  * [#15839](https://github.com/webdriverio/webdriverio/pull/15839) docs(v10): scope the TypeScript ESLint config in the migration guide ([@dprevost-LMI](https://github.com/dprevost-LMI))
  * [#15762](https://github.com/webdriverio/webdriverio/pull/15762) fix(website): port AI chatbot responsiveness to v10 (#15682) ([@christian-bromann](https://github.com/christian-bromann))
  * [#15713](https://github.com/webdriverio/webdriverio/pull/15713) docs(website): redirect the removed MJSONWP protocol page ([@christian-bromann](https://github.com/christian-bromann))
* `wdio-session`
  * [#15804](https://github.com/webdriverio/webdriverio/pull/15804) docs(session): play the Android demo ([@christian-bromann](https://github.com/christian-bromann))
* `create-wdio`, `wdio-session`, `webdriverio`
  * [#15766](https://github.com/webdriverio/webdriverio/pull/15766) docs: correct the v10 migration guide and add an agent skill ([@christian-bromann](https://github.com/christian-bromann))
* `wdio-cli`, `wdio-display-server`, `wdio-local-runner`, `wdio-session`, `wdio-types`, `wdio-utils`
  * [#15751](https://github.com/webdriverio/webdriverio/pull/15751) docs(display-server): document Weston and the display server for v10 ([@goosewobbler](https://github.com/goosewobbler))
* `wdio-appium-service`, `wdio-cucumber-framework`, `wdio-firefox-profile-service`, `wdio-jasmine-framework`, `wdio-junit-reporter`, `wdio-sauce-service`, `wdio-spec-reporter`, `wdio-static-server-service`, `wdio-testingbot-service`, `webdriver`
  * [#15701](https://github.com/webdriverio/webdriverio/pull/15701) docs(website): v10 website revamp (#15700) ([@christian-bromann](https://github.com/christian-bromann))

#### :house: Internal
* Other
  * [#15915](https://github.com/webdriverio/webdriverio/pull/15915) test(e2e): run multi-remote specs in parallel workers again ([@dprevost-LMI](https://github.com/dprevost-LMI))
  * [#15901](https://github.com/webdriverio/webdriverio/pull/15901) ci: run the E2E launch tests with one browser per job ([@christian-bromann](https://github.com/christian-bromann))
  * [#15888](https://github.com/webdriverio/webdriverio/pull/15888) ci: check out the dispatched branch when publishing ([@christian-bromann](https://github.com/christian-bromann))
  * [#15872](https://github.com/webdriverio/webdriverio/pull/15872) ci: make the path filter's exclusions take effect ([@goosewobbler](https://github.com/goosewobbler))
  * [#15874](https://github.com/webdriverio/webdriverio/pull/15874) test(e2e): use guinea-pig pages instead of external sites ([@dprevost-LMI](https://github.com/dprevost-LMI))
  * [#15757](https://github.com/webdriverio/webdriverio/pull/15757) test: port watch mode smoke test to v10 (#15644) ([@christian-bromann](https://github.com/christian-bromann))
  * [#15754](https://github.com/webdriverio/webdriverio/pull/15754) test: cover --headless in the smoke harness ([@christian-bromann](https://github.com/christian-bromann))
  * [#15764](https://github.com/webdriverio/webdriverio/pull/15764) chore(deps): port pnpm/action-setup 6.1.0 bump to v10 (#15598) ([@christian-bromann](https://github.com/christian-bromann))
  * [#15753](https://github.com/webdriverio/webdriverio/pull/15753) fix(docs): don't fail docs:check when events.webdriver.io is down ([@devangpratap](https://github.com/devangpratap))
  * [#15741](https://github.com/webdriverio/webdriverio/pull/15741) fix(deps): v10, pin @vitest/istanbul-lib-* to 1.0.1 for pnpm minimumReleaseAge ([@dprevost-LMI](https://github.com/dprevost-LMI))
  * [#15735](https://github.com/webdriverio/webdriverio/pull/15735) chore: upgrade pnpm to 11 ([@dprevost-LMI](https://github.com/dprevost-LMI))
  * [#15733](https://github.com/webdriverio/webdriverio/pull/15733) test(e2e): narrow the h1 selector in the reloadSession launch test ([@dprevost-LMI](https://github.com/dprevost-LMI))
  * [#15725](https://github.com/webdriverio/webdriverio/pull/15725) docs(agents): prove changes with the existing harness ([@christian-bromann](https://github.com/christian-bromann))
* `eslint-plugin-wdio`, `wdio-browser-runner`, `wdio-globals`, `wdio-jasmine-framework`, `wdio-local-runner`, `wdio-runner`, `wdio-session`
  * [#15891](https://github.com/webdriverio/webdriverio/pull/15891) chore(deps)!: Upgrade to compliant v10 expect-wdio ([@dprevost-LMI](https://github.com/dprevost-LMI))
* `webdriverio`
  * [#15856](https://github.com/webdriverio/webdriverio/pull/15856) fix(webdriverio): route commands to their held browsing context, url() returns a context, frame() queries ([@christian-bromann](https://github.com/christian-bromann))
  * [#15770](https://github.com/webdriverio/webdriverio/pull/15770) test(webdriverio): drop duplicate command and selector assertions ([@christian-bromann](https://github.com/christian-bromann))
* `create-wdio`, `eslint-plugin-wdio`, `wdio-allure-reporter`, `wdio-appium-service`, `wdio-browser-runner`, `wdio-cli`, `wdio-concise-reporter`, `wdio-config`, `wdio-cucumber-framework`, `wdio-display-server`, `wdio-dot-reporter`, `wdio-firefox-profile-service`, `wdio-globals`, `wdio-jasmine-framework`, `wdio-json-reporter`, `wdio-junit-reporter`, `wdio-lighthouse-service`, `wdio-local-runner`, `wdio-logger`, `wdio-mocha-framework`, `wdio-protocols`, `wdio-repl`, `wdio-reporter`, `wdio-runner`, `wdio-sauce-service`, `wdio-session`, `wdio-shared-store-service`, `wdio-smoke-test-cjs-service`, `wdio-smoke-test-reporter`, `wdio-smoke-test-service`, `wdio-spec-reporter`, `wdio-static-server-service`, `wdio-sumologic-reporter`, `wdio-testingbot-service`, `wdio-types`, `wdio-utils`, `wdio-webdriver-mock-service`, `webdriver`, `webdriverio`
  * [#15830](https://github.com/webdriverio/webdriverio/pull/15830) chore(deps): v10, upgrade TypeScript to 6 ([@dprevost-LMI](https://github.com/dprevost-LMI))
* `wdio-display-server`
  * [#15823](https://github.com/webdriverio/webdriverio/pull/15823) test(@wdio/display-server): v10, install the stub signal handlers before the Wayland socket appears ([@dprevost-LMI](https://github.com/dprevost-LMI))
  * [#15787](https://github.com/webdriverio/webdriverio/pull/15787) test(display-server): drop test-only daemon and install seams ([@christian-bromann](https://github.com/christian-bromann))
* `webdriver`
  * [#15821](https://github.com/webdriverio/webdriverio/pull/15821) chore(webdriver): regenerate WebDriver BiDi bindings ([@christian-bromann](https://github.com/christian-bromann))
  * [#15769](https://github.com/webdriverio/webdriverio/pull/15769) test(webdriver): drop the test-only BiDi response hook ([@christian-bromann](https://github.com/christian-bromann))
* `wdio-sauce-service`
  * [#15780](https://github.com/webdriverio/webdriverio/pull/15780) test(sauce-service): drop dead emulator helper and duplicate coverage ([@christian-bromann](https://github.com/christian-bromann))
* `wdio-mocha-framework`
  * [#15783](https://github.com/webdriverio/webdriverio/pull/15783) test(mocha-framework): drop the dead compilers loader and vacuous tests ([@christian-bromann](https://github.com/christian-bromann))
* `wdio-lighthouse-service`
  * [#15802](https://github.com/webdriverio/webdriverio/pull/15802) test(lighthouse-service): drop unused gatherer and vacuous page-weight stub ([@christian-bromann](https://github.com/christian-bromann))
* `wdio-runner`
  * [#15782](https://github.com/webdriverio/webdriverio/pull/15782) test(runner): drop duplicate worker proofs and dead log filter ([@christian-bromann](https://github.com/christian-bromann))
* `wdio-session`
  * [#15781](https://github.com/webdriverio/webdriverio/pull/15781) test(session): drop dead helpers and a vacuous export assertion ([@christian-bromann](https://github.com/christian-bromann))
* `wdio-local-runner`
  * [#15791](https://github.com/webdriverio/webdriverio/pull/15791) test(local-runner): drop duplicate runner assertions ([@christian-bromann](https://github.com/christian-bromann))
* `wdio-testingbot-service`
  * [#15773](https://github.com/webdriverio/webdriverio/pull/15773) test(testingbot-service): guard annotation delivery and tunnel ids ([@christian-bromann](https://github.com/christian-bromann))
* `wdio-jasmine-framework`
  * [#15786](https://github.com/webdriverio/webdriverio/pull/15786) test(jasmine-framework): drop dead Jasmine 5 hooks and unread suite state ([@christian-bromann](https://github.com/christian-bromann))
* `create-wdio`
  * [#15784](https://github.com/webdriverio/webdriverio/pull/15784) test(create-wdio): drop tests that do not guard their claimed contract ([@christian-bromann](https://github.com/christian-bromann))
* `wdio-appium-service`
  * [#15794](https://github.com/webdriverio/webdriverio/pull/15794) test(appium-service): drop unused xpath converters and store duplicates ([@christian-bromann](https://github.com/christian-bromann))
* `wdio-config`
  * [#15792](https://github.com/webdriverio/webdriverio/pull/15792) test(config): repair vacuous parser checks and drop dead spies ([@christian-bromann](https://github.com/christian-bromann))
* `wdio-logger`
  * [#15788](https://github.com/webdriverio/webdriverio/pull/15788) test(logger): lock real log contracts and drop a dead mask guard ([@christian-bromann](https://github.com/christian-bromann))
* `wdio-cucumber-framework`
  * [#15789](https://github.com/webdriverio/webdriverio/pull/15789) test(cucumber-framework): drop vacuous skip and formatter assertions ([@christian-bromann](https://github.com/christian-bromann))
* `wdio-firefox-profile-service`
  * [#15790](https://github.com/webdriverio/webdriverio/pull/15790) test(firefox-profile-service): drop unreachable profile probes ([@christian-bromann](https://github.com/christian-bromann))
* `wdio-browser-runner`
  * [#15797](https://github.com/webdriverio/webdriverio/pull/15797) test(browser-runner): assert runner contracts instead of test seams ([@christian-bromann](https://github.com/christian-bromann))
* `wdio-concise-reporter`
  * [#15796](https://github.com/webdriverio/webdriverio/pull/15796) test(concise-reporter): assert printed reports instead of private state ([@christian-bromann](https://github.com/christian-bromann))
* `wdio-allure-reporter`
  * [#15800](https://github.com/webdriverio/webdriverio/pull/15800) test(allure-reporter): drop dead helper coverage ([@christian-bromann](https://github.com/christian-bromann))
* `wdio-types`
  * [#15779](https://github.com/webdriverio/webdriverio/pull/15779) test(types): drop the unused browser request predicate ([@christian-bromann](https://github.com/christian-bromann))
* `wdio-globals`
  * [#15785](https://github.com/webdriverio/webdriverio/pull/15785) test(globals): assert install forwarding instead of vacuous throws ([@christian-bromann](https://github.com/christian-bromann))
* `wdio-junit-reporter`
  * [#15795](https://github.com/webdriverio/webdriverio/pull/15795) test(junit-reporter): assert report output at the public boundary ([@christian-bromann](https://github.com/christian-bromann))
* `eslint-plugin-wdio`
  * [#15799](https://github.com/webdriverio/webdriverio/pull/15799) test(eslint-plugin-wdio): compose recommended globals instead of snapshotting them ([@christian-bromann](https://github.com/christian-bromann))
* `wdio-cli`
  * [#15801](https://github.com/webdriverio/webdriverio/pull/15801) test(cli): drop dead helpers and assertions that cannot fail ([@christian-bromann](https://github.com/christian-bromann))
* `wdio-shared-store-service`
  * [#15777](https://github.com/webdriverio/webdriverio/pull/15777) test(shared-store-service): assert the store over HTTP ([@christian-bromann](https://github.com/christian-bromann))
* `wdio-repl`
  * [#15775](https://github.com/webdriverio/webdriverio/pull/15775) test(repl): assert context, exit, and command results ([@christian-bromann](https://github.com/christian-bromann))
* `wdio-reporter`
  * [#15776](https://github.com/webdriverio/webdriverio/pull/15776) test(reporter): repair vacuous diff assertions and drop dead seams ([@christian-bromann](https://github.com/christian-bromann))
* `wdio-protocols`, `wdio-reporter`, `webdriver`
  * [#15743](https://github.com/webdriverio/webdriverio/pull/15743) refactor: extract /scripts into internal infra packages ([@christian-bromann](https://github.com/christian-bromann))
* `wdio-dot-reporter`, `wdio-globals`, `wdio-jasmine-framework`, `wdio-lighthouse-service`, `wdio-reporter`, `wdio-sauce-service`, `wdio-shared-store-service`, `wdio-testingbot-service`
  * [#15695](https://github.com/webdriverio/webdriverio/pull/15695) chore: remove pnpm overrides - v10 ([@dprevost-LMI](https://github.com/dprevost-LMI))
* `wdio-browser-runner`, `wdio-protocols`, `wdio-utils`, `webdriver`
  * [#15694](https://github.com/webdriverio/webdriverio/pull/15694) chore: bump drivers & cddl ([@dprevost-LMI](https://github.com/dprevost-LMI))
* `create-wdio`, `eslint-plugin-wdio`, `wdio-allure-reporter`, `wdio-appium-service`, `wdio-browser-runner`, `wdio-cli`, `wdio-concise-reporter`, `wdio-config`, `wdio-cucumber-framework`, `wdio-dot-reporter`, `wdio-firefox-profile-service`, `wdio-globals`, `wdio-jasmine-framework`, `wdio-json-reporter`, `wdio-junit-reporter`, `wdio-local-runner`, `wdio-logger`, `wdio-mocha-framework`, `wdio-repl`, `wdio-reporter`, `wdio-runner`, `wdio-sauce-service`, `wdio-shared-store-service`, `wdio-smoke-test-cjs-service`, `wdio-smoke-test-reporter`, `wdio-smoke-test-service`, `wdio-spec-reporter`, `wdio-static-server-service`, `wdio-sumologic-reporter`, `wdio-testingbot-service`, `wdio-types`, `wdio-utils`, `wdio-webdriver-mock-service`, `wdio-xvfb`, `webdriver`, `webdriverio`
  * [#15673](https://github.com/webdriverio/webdriverio/pull/15673) chore: refresh root package.json dependencies for v10 ([@christian-bromann](https://github.com/christian-bromann))
* `wdio-cli`, `wdio-protocols`, `wdio-reporter`, `webdriver`, `webdriverio`
  * [#15671](https://github.com/webdriverio/webdriverio/pull/15671) Adopt agent development infrastructure (Phase 1 + 2) ([@christian-bromann](https://github.com/christian-bromann))
* `eslint-plugin-wdio`, `wdio-jasmine-framework`, `webdriverio`
  * [#15670](https://github.com/webdriverio/webdriverio/pull/15670) chore: migrate repository linting from ESLint to Oxlint ([@christian-bromann](https://github.com/christian-bromann))

#### Committers: 9
- Christian Bromann ([@christian-bromann](https://github.com/christian-bromann))
- David Prevost ([@dprevost-LMI](https://github.com/dprevost-LMI))
- Edgars Eglītis ([@eglitise](https://github.com/eglitise))
- JustasM ([@JustasMonkev](https://github.com/JustasMonkev))
- MRUNAL CHAUDHARI ([@mccmrunal](https://github.com/mccmrunal))
- Matteo Pietro Dazzi ([@ilteoood](https://github.com/ilteoood))
- Plone Mraz ([@PloneMraz](https://github.com/PloneMraz))
- [@devangpratap](https://github.com/devangpratap)
- [@goosewobbler](https://github.com/goosewobbler)


## v9.32.0 (2026-09-20)

#### :rocket: New Feature
* `wdio-cli`, `wdio-runner`, `wdio-types`, `wdio-utils`
  * [#15092](https://github.com/webdriverio/webdriverio/pull/15092) feat(profiling): add support for cpu and heap profiling ([@mccmrunal](https://github.com/mccmrunal))
* `webdriverio`
  * [#15614](https://github.com/webdriverio/webdriverio/pull/15614) feat(webdriverio): add acceptDialog and dismissDialog for mobile permission dialogs ([@christian-bromann](https://github.com/christian-bromann))
* `create-wdio`
  * [#15528](https://github.com/webdriverio/webdriverio/pull/15528) feat(create-wdio): add Dioxus service to the project creation wizard and docs ([@goosewobbler](https://github.com/goosewobbler))

#### :bug: Bug Fix
* `webdriverio`
  * [#15632](https://github.com/webdriverio/webdriverio/pull/15632) fix(webdriverio): make addLocatorStrategy work on multi-remote browsers ([@nikolas-sapa](https://github.com/nikolas-sapa))
  * [#15637](https://github.com/webdriverio/webdriverio/pull/15637) fix(webdriverio): keep a valid top-level context on switchToParentFrame ([@PloneMraz](https://github.com/PloneMraz))
  * [#15638](https://github.com/webdriverio/webdriverio/pull/15638) fix(webdriverio): release the session-manager registration on removeListeners ([@PloneMraz](https://github.com/PloneMraz))
  * [#15073](https://github.com/webdriverio/webdriverio/pull/15073) fix: resolve mock state error and race condition (#15072) ([@mccmrunal](https://github.com/mccmrunal))
  * [#15089](https://github.com/webdriverio/webdriverio/pull/15089) fix(webdriverio): correctly use navigation ID for networkIdle wait ([@mccmrunal](https://github.com/mccmrunal))
  * [#15621](https://github.com/webdriverio/webdriverio/pull/15621) fix(webdriverio): avoid retaining closed browser instances ([@ML642](https://github.com/ML642))
  * [#15624](https://github.com/webdriverio/webdriverio/pull/15624) fix(webdriverio): let switchToParentFrame recover a destroyed context ([@PloneMraz](https://github.com/PloneMraz))
  * [#15615](https://github.com/webdriverio/webdriverio/pull/15615) fix(webdriverio): use BiDi accessibility locator for aria selectors ([@christian-bromann](https://github.com/christian-bromann))
  * [#15627](https://github.com/webdriverio/webdriverio/pull/15627) fix(webdriverio): re-throw original stale element error when refetch fails ([@nikolas-sapa](https://github.com/nikolas-sapa))
  * [#15629](https://github.com/webdriverio/webdriverio/pull/15629) fix(webdriverio): apply throttleNetwork conditions to service workers ([@nikolas-sapa](https://github.com/nikolas-sapa))
  * [#15613](https://github.com/webdriverio/webdriverio/pull/15613) fix(webdriverio): handle dynamic function payloads in mock.respond ([@christian-bromann](https://github.com/christian-bromann))
  * [#15574](https://github.com/webdriverio/webdriverio/pull/15574) fix(webdriverio): honor getHTML exclusion options ([@lucasmariano003-wq](https://github.com/lucasmariano003-wq))
  * [#15573](https://github.com/webdriverio/webdriverio/pull/15573) fix(webdriverio): recover owning window after nested frame destruction ([@lucasmariano003-wq](https://github.com/lucasmariano003-wq))
  * [#15607](https://github.com/webdriverio/webdriverio/pull/15607) fix(webdriverio): allow URLPattern as browser.mock url ([@Yash121l](https://github.com/Yash121l))
  * [#15575](https://github.com/webdriverio/webdriverio/pull/15575) fix(webdriverio): retain detached-first shadow hosts ([@lucasmariano003-wq](https://github.com/lucasmariano003-wq))
* Other
  * [#15639](https://github.com/webdriverio/webdriverio/pull/15639) fix(webdriverio): preserve original stale-element error when refetch fails (Closes [#15550](https://github.com/webdriverio/webdriverio/issues/15550)) ([@nikolas-sapa](https://github.com/nikolas-sapa))
  * [#15126](https://github.com/webdriverio/webdriverio/pull/15126) fix(wdio-protocols): map getActiveElement return type to ElementRefer… ([@mccmrunal](https://github.com/mccmrunal))
* `wdio-junit-reporter`
  * [#15616](https://github.com/webdriverio/webdriverio/pull/15616) fix(junit-reporter): uniquely associate Jasmine filename-only suites ([@christian-bromann](https://github.com/christian-bromann))
* `wdio-sumologic-reporter`
  * [#15617](https://github.com/webdriverio/webdriverio/pull/15617) fix(sumo-reporter):sumologic reporter bounded retries ([@ML642](https://github.com/ML642))
* `wdio-utils`
  * [#15619](https://github.com/webdriverio/webdriverio/pull/15619) fix(wdio-utils): settle some and every on all-hole arrays ([@devangpratap](https://github.com/devangpratap))
  * [#15625](https://github.com/webdriverio/webdriverio/pull/15625) fix(utils): clean up incomplete driver cache dir before retrying install ([@nikolas-sapa](https://github.com/nikolas-sapa))
  * [#15577](https://github.com/webdriverio/webdriverio/pull/15577) fix(wdio-utils): preserve sparse array length in async map ([@ML642](https://github.com/ML642))
  * [#15596](https://github.com/webdriverio/webdriverio/pull/15596) fix(utils): encode custom plugin file URLs ([@ML642](https://github.com/ML642))
* `wdio-browser-runner`
  * [#15620](https://github.com/webdriverio/webdriverio/pull/15620) fix(mock-factory): correct original module type ([@ML642](https://github.com/ML642))
* `wdio-allure-reporter`, `wdio-utils`
  * [#15610](https://github.com/webdriverio/webdriverio/pull/15610) fix(wdio-allure-reporter): stabilize Allure historyId across browser versions ([@christian-bromann](https://github.com/christian-bromann))
* `create-wdio`
  * [#15612](https://github.com/webdriverio/webdriverio/pull/15612) fix(create-wdio): generate tsconfig without overwriting or breaking root extends ([@christian-bromann](https://github.com/christian-bromann))
* `webdriver`
  * [#15611](https://github.com/webdriverio/webdriverio/pull/15611) fix(webdriver): enable followRedirects for BiDi connections ([@christian-bromann](https://github.com/christian-bromann))
* `wdio-lighthouse-service`, `wdio-runner`, `webdriverio`
  * [#15317](https://github.com/webdriverio/webdriverio/pull/15317) Add undefined to getInstance as possible return type ([@la122](https://github.com/la122))
* `wdio-allure-reporter`
  * [#15094](https://github.com/webdriverio/webdriverio/pull/15094) fix(allure-reporter): classify AssertionError by error name property ([@mcwanza](https://github.com/mcwanza))
  * [#15551](https://github.com/webdriverio/webdriverio/pull/15551) fix(wdio-allure-reporter): write results incrementally instead of only at runner end ([@devangpratap](https://github.com/devangpratap))
* `wdio-cli`, `wdio-local-runner`, `wdio-types`
  * [#15595](https://github.com/webdriverio/webdriverio/pull/15595) fix(@wdio/local-runner): report a non-zero exit code for signal terminated workers ([@nikolas-sapa](https://github.com/nikolas-sapa))

#### :nail_care: Polish
* `wdio-utils`
  * [#15609](https://github.com/webdriverio/webdriverio/pull/15609) fix(utils): include execution context in timeout errors ([@lucasmariano003-wq](https://github.com/lucasmariano003-wq))

#### :memo: Documentation
* Other
  * [#15642](https://github.com/webdriverio/webdriverio/pull/15642) fix(webdriverio): fix AI assistant reset button overlap with scrollbar ([@sh011](https://github.com/sh011))
  * [#15542](https://github.com/webdriverio/webdriverio/pull/15542) docs: add RobotActions to the cloud services page ([@krishtoautomate](https://github.com/krishtoautomate))
* `wdio-browser-runner`, `wdio-utils`
  * [#15074](https://github.com/webdriverio/webdriverio/pull/15074) docs: clarify component testing coverage setup ([@mccmrunal](https://github.com/mccmrunal))
* `webdriverio`
  * [#15601](https://github.com/webdriverio/webdriverio/pull/15601) docs(webdriverio): add iterating over elements section to $ ([@devangpratap](https://github.com/devangpratap))

#### :house: Internal
* Other
  * [#15636](https://github.com/webdriverio/webdriverio/pull/15636) ci: skip unrelated suites and shrink the PR test matrix ([@christian-bromann](https://github.com/christian-bromann))
* `webdriverio`
  * [#15604](https://github.com/webdriverio/webdriverio/pull/15604) chore(deps): update archiver to v8 ([@scs0209](https://github.com/scs0209))

#### Committers: 17
- Cesar Montoya ([@mcwanza](https://github.com/mcwanza))
- Changsu Seong ([@scs0209](https://github.com/scs0209))
- Christian Bromann ([@christian-bromann](https://github.com/christian-bromann))
- David Prevost ([@dprevost-LMI](https://github.com/dprevost-LMI))
- Jack VanSickle ([@jackvansickle1](https://github.com/jackvansickle1))
- Krish Pavuluri ([@krishtoautomate](https://github.com/krishtoautomate))
- MRUNAL CHAUDHARI ([@mccmrunal](https://github.com/mccmrunal))
- Martsin Lazouski ([@ML642](https://github.com/ML642))
- Nikolas Sapalidis ([@nikolas-sapa](https://github.com/nikolas-sapa))
- Plone Mraz ([@PloneMraz](https://github.com/PloneMraz))
- Shrey Shekhar ([@sh011](https://github.com/sh011))
- Sri Harsha ([@harsha509](https://github.com/harsha509))
- Yash Lunawat ([@Yash121l](https://github.com/Yash121l))
- [@devangpratap](https://github.com/devangpratap)
- [@goosewobbler](https://github.com/goosewobbler)
- [@la122](https://github.com/la122)
- [@lucasmariano003-wq](https://github.com/lucasmariano003-wq)


## v9.31.9 (2026-09-13)

#### :rocket: New Feature
* `wdio-utils`
  * [#15563](https://github.com/webdriverio/webdriverio/pull/15563) feat(@wdio/utils): support CHROMEDRIVER_CDNURL for custom driver mirrors ([@mccmrunal](https://github.com/mccmrunal))

#### :bug: Bug Fix
* `wdio-utils`
  * [#15586](https://github.com/webdriverio/webdriverio/pull/15586) fix: Upgrade EdgeDriver accounting browser's version missing corresponding driver architecture ([@dprevost-LMI](https://github.com/dprevost-LMI))

#### :house: Internal
* `wdio-utils`
  * [#15586](https://github.com/webdriverio/webdriverio/pull/15586) fix: Upgrade EdgeDriver accounting browser's version missing corresponding driver architecture ([@dprevost-LMI](https://github.com/dprevost-LMI))

#### Committers: 2
- David Prevost ([@dprevost-LMI](https://github.com/dprevost-LMI))
- MRUNAL CHAUDHARI ([@mccmrunal](https://github.com/mccmrunal))


## v9.31.8 (2026-09-12)

#### :bug: Bug Fix
* `webdriverio`
  * [#15533](https://github.com/webdriverio/webdriverio/pull/15533) fix(webdriverio): restore nested/Shadow DOM scrolling in scrollIntoView ([@mccmrunal](https://github.com/mccmrunal))

#### Committers: 2
- MRUNAL CHAUDHARI ([@mccmrunal](https://github.com/mccmrunal))
- Martsin Lazouski ([@ML642](https://github.com/ML642))


## v9.31.7 (2026-09-07)

#### :rocket: New Feature
* `wdio-utils`, `webdriverio`
  * [#15571](https://github.com/webdriverio/webdriverio/pull/15571) feat: Move select into BETA with env flag still ([@dprevost-LMI](https://github.com/dprevost-LMI))

#### :house: Internal
* `wdio-browser-runner`, `wdio-mocha-framework`
  * [#15566](https://github.com/webdriverio/webdriverio/pull/15566) chore(deps): Update to mocha 11 ([@dprevost-LMI](https://github.com/dprevost-LMI))

#### Committers: 1
- David Prevost ([@dprevost-LMI](https://github.com/dprevost-LMI))


## v9.31.6 (2026-09-06)

#### :rocket: New Feature
* `create-wdio`
  * [#15539](https://github.com/webdriverio/webdriverio/pull/15539) Third party service null-driver ([@ccharnkij](https://github.com/ccharnkij))

#### :bug: Bug Fix
* `wdio-sumologic-reporter`
  * [#15547](https://github.com/webdriverio/webdriverio/pull/15547) fix(sumologic-reporter): retry after failed sync ([@Fnine59](https://github.com/Fnine59))
* `wdio-utils`
  * [#15562](https://github.com/webdriverio/webdriverio/pull/15562) fix(wdio-utils): track dialog listener lifecycle ([@Fnine59](https://github.com/Fnine59))
* `webdriverio`
  * [#15470](https://github.com/webdriverio/webdriverio/pull/15470) fix(webdriverio): clear shadow roots when navigation starts ([@iamhaseebn](https://github.com/iamhaseebn))
  * [#15552](https://github.com/webdriverio/webdriverio/pull/15552) fix(webdriverio):reject invalid timeout values ([@ML642](https://github.com/ML642))
* `wdio-config`
  * [#15561](https://github.com/webdriverio/webdriverio/pull/15561) fix(wdio-config): apply keyword exclude to grouped specs ([@harsha509](https://github.com/harsha509))
* `webdriver`
  * [#15559](https://github.com/webdriverio/webdriverio/pull/15559) fix(webdriver): keep new driver PID after reloadSession ([@harsha509](https://github.com/harsha509))

#### :nail_care: Polish
* `wdio-utils`
  * [#15562](https://github.com/webdriverio/webdriverio/pull/15562) fix(wdio-utils): track dialog listener lifecycle ([@Fnine59](https://github.com/Fnine59))

#### :memo: Documentation
* `webdriverio`
  * [#15564](https://github.com/webdriverio/webdriverio/pull/15564) docs: Dialog auto dismis and once ([@dprevost-LMI](https://github.com/dprevost-LMI))
* Other
  * [#15301](https://github.com/webdriverio/webdriverio/pull/15301) Feat/add mobile flutter docs remastered ([@Kauanldsbarbosa](https://github.com/Kauanldsbarbosa))
  * [#15557](https://github.com/webdriverio/webdriverio/pull/15557) docs(devtools): document Python trace mode, granularity and retention ([@vishnuv688](https://github.com/vishnuv688))

#### :house: Internal
* Other
  * [#15549](https://github.com/webdriverio/webdriverio/pull/15549) chore(deps): bump actions/checkout from 6.0.3 to 7.0.1 in the major-deps-updates group ([@dependabot[bot]](https://github.com/apps/dependabot))
  * [#15555](https://github.com/webdriverio/webdriverio/pull/15555) chore(deps): bump @xmldom/xmldom from 0.9.8 to 0.9.12 ([@dependabot[bot]](https://github.com/apps/dependabot))
  * [#15548](https://github.com/webdriverio/webdriverio/pull/15548) chore(deps): bump lewagon/wait-on-check-action from 1.8.0 to 1.9.1 in the minor-deps-updates group ([@dependabot[bot]](https://github.com/apps/dependabot))
* `wdio-browser-runner`, `wdio-config`, `wdio-runner`, `wdio-utils`, `webdriver`
  * [#15509](https://github.com/webdriverio/webdriverio/pull/15509) chore(deps): bump deepmerge-ts from 7.1.5 to 8.0.0 ([@dependabot[bot]](https://github.com/apps/dependabot))
* `wdio-browser-runner`
  * [#15556](https://github.com/webdriverio/webdriverio/pull/15556) chore(deps): Upgrade to svelte 5 + unskip e2e ([@dprevost-LMI](https://github.com/dprevost-LMI))
  * [#15334](https://github.com/webdriverio/webdriverio/pull/15334) chore(deps): bump vite from 5.4.21 to 6.4.3 ([@dependabot[bot]](https://github.com/apps/dependabot))

#### Committers: 8
- Chanatan Charnkijtawarush ([@ccharnkij](https://github.com/ccharnkij))
- David Prevost ([@dprevost-LMI](https://github.com/dprevost-LMI))
- Fnine59 ([@Fnine59](https://github.com/Fnine59))
- Haseeb Nazir ([@iamhaseebn](https://github.com/iamhaseebn))
- Kauan Barbosa ([@Kauanldsbarbosa](https://github.com/Kauanldsbarbosa))
- Martsin Lazouski ([@ML642](https://github.com/ML642))
- Sri Harsha ([@harsha509](https://github.com/harsha509))
- Vishnu Vardhan ([@vishnuv688](https://github.com/vishnuv688))


## v9.31.5 (2026-08-29)

#### :rocket: New Feature
* `wdio-utils`, `webdriverio`
  * [#15538](https://github.com/webdriverio/webdriverio/pull/15538) feat: UNSTABLE Review Multi-remote `select` implementations and remove filter ([@dprevost-LMI](https://github.com/dprevost-LMI))

#### :bug: Bug Fix
* `wdio-utils`, `webdriverio`
  * [#15538](https://github.com/webdriverio/webdriverio/pull/15538) feat: UNSTABLE Review Multi-remote `select` implementations and remove filter ([@dprevost-LMI](https://github.com/dprevost-LMI))
* `webdriverio`
  * [#15535](https://github.com/webdriverio/webdriverio/pull/15535) fix(webdriverio): handle BiDi no such node errors as stale ([@Fnine59](https://github.com/Fnine59))
  * [#15537](https://github.com/webdriverio/webdriverio/pull/15537) fix(webdriverio): require all classic cookie filter attributes ([@ML642](https://github.com/ML642))

#### :memo: Documentation
* `wdio-protocols`, `webdriverio`
  * [#15536](https://github.com/webdriverio/webdriverio/pull/15536) Docs/actions api guidance ([@ML642](https://github.com/ML642))

#### Committers: 3
- David Prevost ([@dprevost-LMI](https://github.com/dprevost-LMI))
- Fnine59 ([@Fnine59](https://github.com/Fnine59))
- Martsin Lazouski ([@ML642](https://github.com/ML642))


## v9.31.4 (2026-08-27)

#### :rocket: New Feature
* `webdriverio`
  * [#15532](https://github.com/webdriverio/webdriverio/pull/15532) feat: Beta ElementArray under feature flag for `multiRemote.$()` e.g. MultiRemoteElement[] ([@dprevost-LMI](https://github.com/dprevost-LMI))
* `wdio-allure-reporter`
  * [#15278](https://github.com/webdriverio/webdriverio/pull/15278) feat(wdio-allure-reporter): add support for global errors and global attachments ([@todti](https://github.com/todti))

#### :bug: Bug Fix
* `webdriverio`
  * [#15478](https://github.com/webdriverio/webdriverio/pull/15478) fix(webdriverio): track document element per context ([@Badisi](https://github.com/Badisi))
* `webdriver`
  * [#15516](https://github.com/webdriverio/webdriverio/pull/15516) fix(webdriver): serialize IPv6 BiDi WebSocket candidates correctly ([@ML642](https://github.com/ML642))

#### :memo: Documentation
* `webdriverio`
  * [#15531](https://github.com/webdriverio/webdriverio/pull/15531) docs(webdriverio): document the $ async iterator methods ([@devangpratap](https://github.com/devangpratap))

#### Committers: 5
- Alex ([@todti](https://github.com/todti))
- David Prevost ([@dprevost-LMI](https://github.com/dprevost-LMI))
- Martsin Lazouski ([@ML642](https://github.com/ML642))
- [@Badisi](https://github.com/Badisi)
- [@devangpratap](https://github.com/devangpratap)


## v9.31.3 (2026-08-25)

#### :bug: Bug Fix
* `eslint-plugin-wdio`, `wdio-browser-runner`, `wdio-globals`, `wdio-jasmine-framework`, `wdio-local-runner`, `wdio-runner`, `wdio-webdriver-mock-service`
  * [#15518](https://github.com/webdriverio/webdriverio/pull/15518) fix: typing for `expect-wdio/api` ([@dprevost-LMI](https://github.com/dprevost-LMI))
* `wdio-local-runner`, `wdio-runner`
  * [#15513](https://github.com/webdriverio/webdriverio/pull/15513) fix(@wdio/local-runner): retry spec files when session creation fails ([@lorenaskosinskas](https://github.com/lorenaskosinskas))

#### :memo: Documentation
* Other
  * [#15524](https://github.com/webdriverio/webdriverio/pull/15524) docs(website): added Serenity/JS HTML Reporter ([@jan-molak](https://github.com/jan-molak))
  * [#15526](https://github.com/webdriverio/webdriverio/pull/15526) docs(devtools): document the Python adapter as language tabs on the S… ([@vishnuv688](https://github.com/vishnuv688))
  * [#15520](https://github.com/webdriverio/webdriverio/pull/15520) doc: A11y doc update ([@vishnuv688](https://github.com/vishnuv688))
* `webdriverio`
  * [#15510](https://github.com/webdriverio/webdriverio/pull/15510) docs(sponsor): add Momentic as Premium sponsor ([@christian-bromann](https://github.com/christian-bromann))

#### :house: Internal
* [#15517](https://github.com/webdriverio/webdriverio/pull/15517) fix(docs): unbreak non-English docs builds after flowchart component removal ([@AutomatedTester](https://github.com/AutomatedTester))

#### Committers: 6
- Christian Bromann ([@christian-bromann](https://github.com/christian-bromann))
- David Burns ([@AutomatedTester](https://github.com/AutomatedTester))
- David Prevost ([@dprevost-LMI](https://github.com/dprevost-LMI))
- Jan Molak ([@jan-molak](https://github.com/jan-molak))
- Lorenas ([@lorenaskosinskas](https://github.com/lorenaskosinskas))
- Vishnu Vardhan ([@vishnuv688](https://github.com/vishnuv688))


## v9.31.2 (2026-08-21)

#### :rocket: New Feature
* `wdio-types`, `wdio-utils`, `webdriverio`
  * [#15459](https://github.com/webdriverio/webdriverio/pull/15459) feat: UNSTABLE Enhance multi-remote instance/element support with `select` & `filter` ([@dprevost-LMI](https://github.com/dprevost-LMI))
* `wdio-allure-reporter`
  * [#15514](https://github.com/webdriverio/webdriverio/pull/15514) Add title path ([@formaceft-93](https://github.com/formaceft-93))

#### :bug: Bug Fix
* `webdriverio`
  * [#15479](https://github.com/webdriverio/webdriverio/pull/15479) fix(webdriverio): record matching mock responses even when not blocked ([@Badisi](https://github.com/Badisi))
* `wdio-config`
  * [#15511](https://github.com/webdriverio/webdriverio/pull/15511) fix: add .cts to supported file extensions ([@mauriciolauffer](https://github.com/mauriciolauffer))

#### :nail_care: Polish
* `create-wdio`
  * [#15515](https://github.com/webdriverio/webdriverio/pull/15515) fix(create-wdio): install @serenity-js/html-reporter instead of @senity-js/serenity-bdd ([@jan-molak](https://github.com/jan-molak))

#### Committers: 5
- David Prevost ([@dprevost-LMI](https://github.com/dprevost-LMI))
- Dmitrii ([@formaceft-93](https://github.com/formaceft-93))
- Jan Molak ([@jan-molak](https://github.com/jan-molak))
- Mauricio Lauffer ([@mauriciolauffer](https://github.com/mauriciolauffer))
- [@Badisi](https://github.com/Badisi)


## v9.31.0 (2026-08-18)

#### :rocket: New Feature
* `eslint-plugin-wdio`, `wdio-browser-runner`, `wdio-globals`, `wdio-jasmine-framework`, `wdio-local-runner`, `wdio-runner`
  * [#15471](https://github.com/webdriverio/webdriverio/pull/15471) feat: Expect's multi-element `$()` support ([@dprevost-LMI](https://github.com/dprevost-LMI))

#### :bug: Bug Fix
* `wdio-utils`
  * [#15480](https://github.com/webdriverio/webdriverio/pull/15480) fix(@wdio/utils): keep an undefined element that passes filter ([@luantaraschi](https://github.com/luantaraschi))
* `wdio-utils`, `webdriver`
  * [#15488](https://github.com/webdriverio/webdriverio/pull/15488) fix: respect WEBDRIVER_CACHE_DIR during driver setup ([@shixi-li](https://github.com/shixi-li))
* `webdriver`
  * [#15504](https://github.com/webdriverio/webdriverio/pull/15504) fix(webdriver): retry requests aborted by connectionRetryTimeout ([@birtles](https://github.com/birtles))
* `wdio-cli`
  * [#15474](https://github.com/webdriverio/webdriverio/pull/15474) feat(cli/repl): support TS files ([@Delta456](https://github.com/Delta456))
* `wdio-browser-runner`, `webdriverio`
  * [#15468](https://github.com/webdriverio/webdriverio/pull/15468) chore(pnpm): fix failing pnpm tests ([@Delta456](https://github.com/Delta456))
* `webdriverio`
  * [#15477](https://github.com/webdriverio/webdriverio/pull/15477) fix(webdriverio): reset current context when browsing context is destroyed ([@Badisi](https://github.com/Badisi))
  * [#15473](https://github.com/webdriverio/webdriverio/pull/15473) fix(webdriverio): scroll by deltaX/deltaY in scrollIntoView wheel action ([@wswebcreation](https://github.com/wswebcreation))
  * [#15350](https://github.com/webdriverio/webdriverio/pull/15350) fix(webdriverio): guard ShadowRootManager preload script against partial-Bidi remotes ([@navin772](https://github.com/navin772))
* `wdio-utils`, `webdriverio`
  * [#15493](https://github.com/webdriverio/webdriverio/pull/15493) fix(wdio-utils): compose element command overrides ([@KuznetsovRoman](https://github.com/KuznetsovRoman))
* `wdio-allure-reporter`
  * [#15502](https://github.com/webdriverio/webdriverio/pull/15502) fix(allure-reporter): don't collapse Windows paths to drive letter in toPackageLabel ([@mccmrunal](https://github.com/mccmrunal))
* Other
  * [#15463](https://github.com/webdriverio/webdriverio/pull/15463) Fix/win pnpm spawn enoent ([@mccmrunal](https://github.com/mccmrunal))

#### :memo: Documentation
* Other
  * [#15492](https://github.com/webdriverio/webdriverio/pull/15492) docs(website): publish a machine-readable surface and un-hide the flowcharts ([@AutomatedTester](https://github.com/AutomatedTester))
  * [#15489](https://github.com/webdriverio/webdriverio/pull/15489) doc: A11y documentation update ([@vishnuv688](https://github.com/vishnuv688))
* `webdriverio`
  * [#15490](https://github.com/webdriverio/webdriverio/pull/15490) docs: make generated API command pages machine-readable ([@AutomatedTester](https://github.com/AutomatedTester))
  * [#15491](https://github.com/webdriverio/webdriverio/pull/15491) docs: fix API doc generator output for machine extraction ([@AutomatedTester](https://github.com/AutomatedTester))
* `wdio-appium-service`
  * [#15501](https://github.com/webdriverio/webdriverio/pull/15501) docs(appium-service): document appiumStartTimeout option ([@wswebcreation](https://github.com/wswebcreation))

#### :house: Internal
* [#15503](https://github.com/webdriverio/webdriverio/pull/15503) ci: Force `'no-sandbox'` on macOS fixing `Failed to create a session` for Chromiun ([@dprevost-LMI](https://github.com/dprevost-LMI))
* [#15484](https://github.com/webdriverio/webdriverio/pull/15484) ci: fix alpine e2e issue by freezing pnpm to 10 ([@dprevost-LMI](https://github.com/dprevost-LMI))
* [#15463](https://github.com/webdriverio/webdriverio/pull/15463) Fix/win pnpm spawn enoent ([@mccmrunal](https://github.com/mccmrunal))

#### Committers: 13
- Brian Birtles ([@birtles](https://github.com/birtles))
- David Burns ([@AutomatedTester](https://github.com/AutomatedTester))
- David Prevost ([@dprevost-LMI](https://github.com/dprevost-LMI))
- Dimitar Mihaylov ([@mitk0936](https://github.com/mitk0936))
- Luan Taraschi ([@luantaraschi](https://github.com/luantaraschi))
- MRUNAL CHAUDHARI ([@mccmrunal](https://github.com/mccmrunal))
- Navin Chandra ([@navin772](https://github.com/navin772))
- Roman Kuznetsov ([@KuznetsovRoman](https://github.com/KuznetsovRoman))
- Shixi Li ([@shixi-li](https://github.com/shixi-li))
- Swastik Baranwal ([@Delta456](https://github.com/Delta456))
- Vishnu Vardhan ([@vishnuv688](https://github.com/vishnuv688))
- Wim Selles ([@wswebcreation](https://github.com/wswebcreation))
- [@Badisi](https://github.com/Badisi)


## v9.30.1 (2026-08-03)

#### :bug: Bug Fix
* `wdio-browser-runner`, `wdio-types`, `webdriver`
  * [#15461](https://github.com/webdriverio/webdriverio/pull/15461) fix(webdriver): make WebDriver Bidi response timeout configurable ([@mccmrunal](https://github.com/mccmrunal))
* `webdriver`
  * [#15221](https://github.com/webdriverio/webdriverio/pull/15221) fix(webdriver): guard Object.keys call on stringified request body ([@mnaoumov](https://github.com/mnaoumov))
* Other
  * [#15455](https://github.com/webdriverio/webdriverio/pull/15455) Fix/deps security overrides ([@mccmrunal](https://github.com/mccmrunal))
  * [#15453](https://github.com/webdriverio/webdriverio/pull/15453) Fix/deps security overrides ([@mccmrunal](https://github.com/mccmrunal))
* `wdio-junit-reporter`
  * [#15452](https://github.com/webdriverio/webdriverio/pull/15452) fix(wdio-junit-reporter): report scenarios as testcases with cucumber Opts.scenarioLevelReporter ([@mccmrunal](https://github.com/mccmrunal))
* `eslint-plugin-wdio`
  * [#15441](https://github.com/webdriverio/webdriverio/pull/15441) fix: Update es-lint-plugin globals peer deps ([@dprevost-LMI](https://github.com/dprevost-LMI))

#### :memo: Documentation
* [#15369](https://github.com/webdriverio/webdriverio/pull/15369) Added trace player devtools doc for webpage ([@vishnuv688](https://github.com/vishnuv688))

#### :house: Internal
* Other
  * [#15448](https://github.com/webdriverio/webdriverio/pull/15448) chore(deps): bump preact from 10.26.9 to 10.29.8 ([@dependabot[bot]](https://github.com/apps/dependabot))
  * [#15447](https://github.com/webdriverio/webdriverio/pull/15447) chore(deps): bump minimatch from 10.1.1 to 10.2.5 ([@dependabot[bot]](https://github.com/apps/dependabot))
  * [#15451](https://github.com/webdriverio/webdriverio/pull/15451) fix(deps): pin fast-xml-parser to 5.2.5 on the AWS SDK path to fix docs deploy ([@AutomatedTester](https://github.com/AutomatedTester))
* `wdio-browserstack-service`
  * [#15404](https://github.com/webdriverio/webdriverio/pull/15404) chore(@wdio/browserstack-service): remove service from this repository ([@christian-bromann](https://github.com/christian-bromann))

#### Committers: 7
- Christian Bromann ([@christian-bromann](https://github.com/christian-bromann))
- David Burns ([@AutomatedTester](https://github.com/AutomatedTester))
- David Prevost ([@dprevost-LMI](https://github.com/dprevost-LMI))
- MRUNAL CHAUDHARI ([@mccmrunal](https://github.com/mccmrunal))
- Michael Naumov ([@mnaoumov](https://github.com/mnaoumov))
- Mykyta Chursin ([@unickq](https://github.com/unickq))
- Vishnu Vardhan ([@vishnuv688](https://github.com/vishnuv688))


## v9.30.0 (2026-07-21)

#### :eyeglasses: Spec Compliancy
* `wdio-protocols`, `webdriver`
  * [#15370](https://github.com/webdriverio/webdriverio/pull/15370) fix: update CDDL and regenerate to fix null litteral ([@dprevost-LMI](https://github.com/dprevost-LMI))

#### :bug: Bug Fix
* `webdriverio`
  * [#15400](https://github.com/webdriverio/webdriverio/pull/15400) fix(webdriverio): stop unrelated shadow roots leaking into scoped element lookups ([@mccmrunal](https://github.com/mccmrunal))
* `wdio-browser-runner`, `wdio-utils`
  * [#15399](https://github.com/webdriverio/webdriverio/pull/15399) fix(deps): bump geckodriver to 6.1.1 to fix geckoDriverVersion CLI leak ([@mccmrunal](https://github.com/mccmrunal))
* `wdio-allure-reporter`
  * [#15390](https://github.com/webdriverio/webdriverio/pull/15390) PR: Bug Fix 🐛fix(allure-reporter): attach suite-level before/after all hook steps to every test ([@mccmrunal](https://github.com/mccmrunal))
* `wdio-browserstack-service`
  * [#15376](https://github.com/webdriverio/webdriverio/pull/15376) fix(browserstack-service): report mocha hooks in the CLI/testhub flow [SDK-6809] ([@pranay-v29](https://github.com/pranay-v29))
  * [#15381](https://github.com/webdriverio/webdriverio/pull/15381) fix(browserstack-service): coerce stringified boolean accessibility options ([@xxshubhamxx](https://github.com/xxshubhamxx))
  * [#15382](https://github.com/webdriverio/webdriverio/pull/15382) fix(browserstack-service): finalize orphaned test runs on interrupted exit (SDK-4671) ([@xxshubhamxx](https://github.com/xxshubhamxx))
  * [#15383](https://github.com/webdriverio/webdriverio/pull/15383) fix(a11y): route WDIO CLI-flow App Automate sessions to app-accessibility (SDK-3813) ([@xxshubhamxx](https://github.com/xxshubhamxx))
  * [#15380](https://github.com/webdriverio/webdriverio/pull/15380) fix(browserstack-service): skip a11y scan for BiDi window/context commands (SDK-5047) ([@xxshubhamxx](https://github.com/xxshubhamxx))
  * [#15379](https://github.com/webdriverio/webdriverio/pull/15379) fix(wdio-browserstack-service): ship a11y Browser type augmentations ([@harshit-browserstack](https://github.com/harshit-browserstack))
* `wdio-protocols`, `webdriver`
  * [#15370](https://github.com/webdriverio/webdriverio/pull/15370) fix: update CDDL and regenerate to fix null litteral ([@dprevost-LMI](https://github.com/dprevost-LMI))

#### :house: Internal
* `wdio-config`
  * [#15398](https://github.com/webdriverio/webdriverio/pull/15398) fix(deps): patch minimatch instances missed by prior override ([@mccmrunal](https://github.com/mccmrunal))
* Other
  * [#15396](https://github.com/webdriverio/webdriverio/pull/15396) Mrunal/vulnerabilities fixes ([@mccmrunal](https://github.com/mccmrunal))
* `wdio-browserstack-service`, `webdriver`
  * [#15393](https://github.com/webdriverio/webdriverio/pull/15393) chore: Fixed vulnerabilities ([@mccmrunal](https://github.com/mccmrunal))

#### Committers: 6
- David Prevost ([@dprevost-LMI](https://github.com/dprevost-LMI))
- MRUNAL CHAUDHARI ([@mccmrunal](https://github.com/mccmrunal))
- Pranay Varma ([@pranay-v29](https://github.com/pranay-v29))
- Shubham Garg ([@xxshubhamxx](https://github.com/xxshubhamxx))
- Wim Selles ([@wswebcreation](https://github.com/wswebcreation))
- [@harshit-browserstack](https://github.com/harshit-browserstack)


## v9.29.1 (2026-06-26)

#### :rocket: New Feature
* `wdio-browserstack-service`
  * [#15335](https://github.com/webdriverio/webdriverio/pull/15335) feat(browserstack-service): one-to-many Test-Case-ID tagging (setCust… ([@anish353](https://github.com/anish353))

#### :bug: Bug Fix
* `wdio-logger`
  * [#15354](https://github.com/webdriverio/webdriverio/pull/15354) fix: Force logger build by adjusting security doc on pattern masking ([@dprevost-LMI](https://github.com/dprevost-LMI))
* `webdriverio`
  * [#15353](https://github.com/webdriverio/webdriverio/pull/15353) fix(webdriverio): skip isConnected check for non-shadow element scope in BiDi ([@mccmrunal](https://github.com/mccmrunal))

#### :memo: Documentation
* `wdio-logger`
  * [#15354](https://github.com/webdriverio/webdriverio/pull/15354) fix: Force logger build by adjusting security doc on pattern masking ([@dprevost-LMI](https://github.com/dprevost-LMI))
* Other
  * [#15341](https://github.com/webdriverio/webdriverio/pull/15341) docs(tracing): Add blog post for Tracing Mode in `devtools` service ([@Winify](https://github.com/Winify))

#### Committers: 5
- Anish Kumar Sinha ([@anish353](https://github.com/anish353))
- David Prevost ([@dprevost-LMI](https://github.com/dprevost-LMI))
- MRUNAL CHAUDHARI ([@mccmrunal](https://github.com/mccmrunal))
- Shubham Garg ([@xxshubhamxx](https://github.com/xxshubhamxx))
- Vince Graics ([@Winify](https://github.com/Winify))


## v9.29.0 (2026-06-18)

#### :bug: Bug Fix
* `webdriverio`
  * [#15293](https://github.com/webdriverio/webdriverio/pull/15293) fix: make `waitForResponse` wait for networkCollector's response ([@dprevost-LMI](https://github.com/dprevost-LMI))
* `wdio-utils`
  * [#15305](https://github.com/webdriverio/webdriverio/pull/15305) fix(wdio-utils): use supported EdgeDriver CDN ([@cyphercodes](https://github.com/cyphercodes))

#### :nail_care: Polish
* `wdio-browserstack-service`
  * [#15316](https://github.com/webdriverio/webdriverio/pull/15316) Fix/wdio reloadsession finishedmetadata ([@shivamku-BS](https://github.com/shivamku-BS))

#### :house: Internal
* [#15320](https://github.com/webdriverio/webdriverio/pull/15320) ci: fix ubuntu e2e failures ([@dprevost-LMI](https://github.com/dprevost-LMI))

#### Committers: 6
- David Prevost ([@dprevost-LMI](https://github.com/dprevost-LMI))
- MRUNAL CHAUDHARI ([@mccmrunal](https://github.com/mccmrunal))
- Rayan Salhab ([@cyphercodes](https://github.com/cyphercodes))
- Shivam Kumar ([@shivamku-BS](https://github.com/shivamku-BS))
- Vince Graics ([@Winify](https://github.com/Winify))
- Vishnu Vardhan ([@vishnuv688](https://github.com/vishnuv688))


## v9.28.0 (2026-06-10)

#### :bug: Bug Fix
* [#15291](https://github.com/webdriverio/webdriverio/pull/15291) fix: logger not cjs compliant ([@dprevost-LMI](https://github.com/dprevost-LMI))

#### :house: Internal
* Other
  * [#15292](https://github.com/webdriverio/webdriverio/pull/15292) ci: Fix unzip hangs issue with node 24.16 ([@dprevost-LMI](https://github.com/dprevost-LMI))
* `wdio-browserstack-service`, `wdio-protocols`, `webdriver`
  * [#15283](https://github.com/webdriverio/webdriverio/pull/15283) fix: main pipeline failures & browserStack `config.accessibility` & more ([@dprevost-LMI](https://github.com/dprevost-LMI))

#### Committers: 9
- Aakash Hotchandani ([@AakashHotchandani](https://github.com/AakashHotchandani))
- David Prevost ([@dprevost-LMI](https://github.com/dprevost-LMI))
- JinHyuk Sung ([@sjh9714](https://github.com/sjh9714))
- Kamalpreet Kaur ([@kamal-kaur04](https://github.com/kamal-kaur04))
- MRUNAL CHAUDHARI ([@mccmrunal](https://github.com/mccmrunal))
- Noritaka Kobayashi ([@noritaka1166](https://github.com/noritaka1166))
- Vishnu Vardhan ([@vishnuv688](https://github.com/vishnuv688))
- Wim Selles ([@wswebcreation](https://github.com/wswebcreation))
- [@harshit-browserstack](https://github.com/harshit-browserstack)


## v9.27.2 (2026-05-26)

#### :rocket: New Feature
* `create-wdio`, `wdio-xvfb`
  * [#15235](https://github.com/webdriverio/webdriverio/pull/15235) feat(create-wdio): migrate to @wdio/electron-service and add Tauri service ([@goosewobbler](https://github.com/goosewobbler))

#### :bug: Bug Fix
* `wdio-browserstack-service`
  * [#15246](https://github.com/webdriverio/webdriverio/pull/15246) fix: resolve etxtbsy issue(file busy error) at spawn ([@shivamku-BS](https://github.com/shivamku-BS))

#### :nail_care: Polish
* `wdio-browserstack-service`, `wdio-types`
  * [#15232](https://github.com/webdriverio/webdriverio/pull/15232) Honouring the skipped status ([@Bhargavi-BS](https://github.com/Bhargavi-BS))
* `wdio-browserstack-service`
  * [#15215](https://github.com/webdriverio/webdriverio/pull/15215) fix(browserstack-service): omit unset accessibility config ([@kbrooks](https://github.com/kbrooks))
  * [#15201](https://github.com/webdriverio/webdriverio/pull/15201) Update gRPC message limit in WDIO-v9 to 20 MB ([@xxshubhamxx](https://github.com/xxshubhamxx))

#### :memo: Documentation
* [#15255](https://github.com/webdriverio/webdriverio/pull/15255) Selenium devtools doc ([@vishnuv688](https://github.com/vishnuv688))

#### Committers: 11
- Christian Bromann ([@christian-bromann](https://github.com/christian-bromann))
- Kamalpreet Kaur ([@kamal-kaur04](https://github.com/kamal-kaur04))
- Kyle Brooks ([@kbrooks](https://github.com/kbrooks))
- MRUNAL CHAUDHARI ([@mccmrunal](https://github.com/mccmrunal))
- Shivam Kumar ([@shivamku-BS](https://github.com/shivamku-BS))
- Shubham Garg ([@xxshubhamxx](https://github.com/xxshubhamxx))
- Vishnu Vardhan ([@vishnuv688](https://github.com/vishnuv688))
- Wim Selles ([@wswebcreation](https://github.com/wswebcreation))
- YASH JAIN ([@osho-20](https://github.com/osho-20))
- [@goosewobbler](https://github.com/goosewobbler)
- bhargavi vaidya ([@Bhargavi-BS](https://github.com/Bhargavi-BS))


## v9.27.1 (2026-04-30)

#### :eyeglasses: Spec Compliancy
* `wdio-protocols`, `wdio-types`, `webdriver`, `webdriverio`
  * [#15158](https://github.com/webdriverio/webdriverio/pull/15158) fix: cddl generation ([@dprevost-LMI](https://github.com/dprevost-LMI))

#### :rocket: New Feature
* `wdio-protocols`, `wdio-types`, `webdriverio`
  * [#15153](https://github.com/webdriverio/webdriverio/pull/15153) feat: Add bidi network data ([@dprevost-LMI](https://github.com/dprevost-LMI))

#### :bug: Bug Fix
* `wdio-types`, `wdio-utils`
  * [#15204](https://github.com/webdriverio/webdriverio/pull/15204) fix(utils): skip desktop browser download when androidPackage is set ([@mccmrunal](https://github.com/mccmrunal))
* `wdio-local-runner`, `wdio-runner`
  * [#15193](https://github.com/webdriverio/webdriverio/pull/15193) fix: call afterSession hook on session init failure and guard worker IPC against kill race ([@mccmrunal](https://github.com/mccmrunal))
* `webdriverio`
  * [#15192](https://github.com/webdriverio/webdriverio/pull/15192) enhancement: prevent shadow root memory leak in SPA navigation ([@lacell75](https://github.com/lacell75))
  * [#15191](https://github.com/webdriverio/webdriverio/pull/15191) fix shadow element stale ([@lacell75](https://github.com/lacell75))
* `wdio-allure-reporter`
  * [#15112](https://github.com/webdriverio/webdriverio/pull/15112) Fix Allure reporter historyId — use capability key instead of cid ([@todti](https://github.com/todti))
* `wdio-protocols`, `wdio-types`, `webdriverio`
  * [#15153](https://github.com/webdriverio/webdriverio/pull/15153) feat: Add bidi network data ([@dprevost-LMI](https://github.com/dprevost-LMI))
* `wdio-runner`
  * [#15186](https://github.com/webdriverio/webdriverio/pull/15186) fix: `disableElementImplicitWait` not working when defined too early ([@dprevost-LMI](https://github.com/dprevost-LMI))
* `wdio-protocols`, `wdio-types`, `webdriver`, `webdriverio`
  * [#15158](https://github.com/webdriverio/webdriverio/pull/15158) fix: cddl generation ([@dprevost-LMI](https://github.com/dprevost-LMI))

#### :nail_care: Polish
* `wdio-browserstack-service`
  * [#15206](https://github.com/webdriverio/webdriverio/pull/15206) V9 username accesskey redaction ([@minavkaria-bs](https://github.com/minavkaria-bs))
* `wdio-protocols`, `wdio-types`, `webdriver`, `webdriverio`
  * [#15158](https://github.com/webdriverio/webdriverio/pull/15158) fix: cddl generation ([@dprevost-LMI](https://github.com/dprevost-LMI))

#### :memo: Documentation
* `wdio-protocols`, `wdio-types`, `webdriver`, `webdriverio`
  * [#15158](https://github.com/webdriverio/webdriverio/pull/15158) fix: cddl generation ([@dprevost-LMI](https://github.com/dprevost-LMI))

#### :house: Internal
* `wdio-protocols`, `wdio-types`, `webdriver`, `webdriverio`
  * [#15158](https://github.com/webdriverio/webdriverio/pull/15158) fix: cddl generation ([@dprevost-LMI](https://github.com/dprevost-LMI))
* `webdriverio`
  * [#15173](https://github.com/webdriverio/webdriverio/pull/15173) ci: enable vitest typecheck tests ([@dprevost-LMI](https://github.com/dprevost-LMI))

#### Committers: 9
- #QualityWithMillan ([@eaccmk](https://github.com/eaccmk))
- Alex ([@todti](https://github.com/todti))
- David Prevost ([@dprevost-LMI](https://github.com/dprevost-LMI))
- Fabien CELLIER ([@lacell75](https://github.com/lacell75))
- MRUNAL CHAUDHARI ([@mccmrunal](https://github.com/mccmrunal))
- Vishnu Vardhan ([@vishnuv688](https://github.com/vishnuv688))
- YASH JAIN ([@osho-20](https://github.com/osho-20))
- [@Badisi](https://github.com/Badisi)
- [@minavkaria-bs](https://github.com/minavkaria-bs)


## v9.27.0 (2026-03-23)

#### :bug: Bug Fix
* `wdio-appium-service`
  * [#15155](https://github.com/webdriverio/webdriverio/pull/15155) fix(appium-service): fix startup failure caused by Appium stderr log output ([@wswebcreation](https://github.com/wswebcreation))
* `wdio-globals`
  * [#15135](https://github.com/webdriverio/webdriverio/pull/15135) fix: TypeScript 7 compatibility ([@mscrivo](https://github.com/mscrivo))
* `wdio-protocols`, `webdriverio`
  * [#15159](https://github.com/webdriverio/webdriverio/pull/15159) fix(webdriverio): revert queryAppState protocol rename and remove mobile command wrapper ([@wswebcreation](https://github.com/wswebcreation))

#### Committers: 2
- Michael Scrivo ([@mscrivo](https://github.com/mscrivo))
- Wim Selles ([@wswebcreation](https://github.com/wswebcreation))


## v9.26.1 (2026-03-15)

#### :bug: Bug Fix
* `webdriverio`
  * [#15154](https://github.com/webdriverio/webdriverio/pull/15154) fix(webdriverio): fix mobile command argument mismatches for Appium 3 compatibility ([@wswebcreation](https://github.com/wswebcreation))

#### Committers: 1
- Wim Selles ([@wswebcreation](https://github.com/wswebcreation))


## v9.26.0 (2026-03-15)

#### :rocket: New Feature
* `wdio-protocols`, `webdriver`, `webdriverio`
  * [#15141](https://github.com/webdriverio/webdriverio/pull/15141) fix(appium): rename deprecated Appium protocol commands for Appium 3 compatibility ([@wswebcreation](https://github.com/wswebcreation))

#### Committers: 2
- David Prevost ([@dprevost-LMI](https://github.com/dprevost-LMI))
- Wim Selles ([@wswebcreation](https://github.com/wswebcreation))


## v9.25.0 (2026-03-10)

#### :rocket: New Feature
* `eslint-plugin-wdio`
  * [#15084](https://github.com/webdriverio/webdriverio/pull/15084) feat: Use no floating promise eslint rule for missing `await` ([@dprevost-LMI](https://github.com/dprevost-LMI))

#### :bug: Bug Fix
* `wdio-browserstack-service`
  * [#15117](https://github.com/webdriverio/webdriverio/pull/15117) fix: update exit signal for CLI process termination on Unix systems ([@xxshubhamxx](https://github.com/xxshubhamxx))
* `webdriverio`
  * [#15098](https://github.com/webdriverio/webdriverio/pull/15098) fix: Ensure getValue returns a string ([@dprevost-LMI](https://github.com/dprevost-LMI))
  * [#15131](https://github.com/webdriverio/webdriverio/pull/15131) fix(webdriverio): ignore 'no such frame' error in handleUserPrompt (#… ([@mccmrunal](https://github.com/mccmrunal))
* `wdio-junit-reporter`
  * [#15133](https://github.com/webdriverio/webdriverio/pull/15133) fix(wdio-junit-reporter): correctly detect Cucumber framework in mult… ([@mccmrunal](https://github.com/mccmrunal))
* `wdio-allure-reporter`
  * [#15130](https://github.com/webdriverio/webdriverio/pull/15130) fix(wdio-allure-reporter): properly resolve pending steps and status … ([@mccmrunal](https://github.com/mccmrunal))

#### Committers: 10
- Anish Kumar Sinha ([@anish353](https://github.com/anish353))
- Christian Bromann ([@christian-bromann](https://github.com/christian-bromann))
- David Prevost ([@dprevost-LMI](https://github.com/dprevost-LMI))
- Kamalpreet Kaur ([@kamal-kaur04](https://github.com/kamal-kaur04))
- MRUNAL CHAUDHARI ([@mccmrunal](https://github.com/mccmrunal))
- Rounak Bhatia ([@rounak610](https://github.com/rounak610))
- Shubham Garg ([@xxshubhamxx](https://github.com/xxshubhamxx))
- Vishnu Vardhan ([@vishnuv688](https://github.com/vishnuv688))
- Wim Selles ([@wswebcreation](https://github.com/wswebcreation))
- Yevhen Laichenkov ([@elaichenkov](https://github.com/elaichenkov))


## v9.24.0 (2026-02-10)

#### :rocket: New Feature
* `wdio-appium-service`
  * [#14980](https://github.com/webdriverio/webdriverio/pull/14980) Ws/appium service selector performance ([@wswebcreation](https://github.com/wswebcreation))

#### :nail_care: Polish
* `wdio-appium-service`
  * [#14980](https://github.com/webdriverio/webdriverio/pull/14980) Ws/appium service selector performance ([@wswebcreation](https://github.com/wswebcreation))

#### :memo: Documentation
* [#15079](https://github.com/webdriverio/webdriverio/pull/15079) fix: resolve broken link in docs ([@mccmrunal](https://github.com/mccmrunal))

#### Committers: 3
- MRUNAL CHAUDHARI ([@mccmrunal](https://github.com/mccmrunal))
- Vince Graics ([@Winify](https://github.com/Winify))
- Wim Selles ([@wswebcreation](https://github.com/wswebcreation))


## v9.23.3 (2026-02-01)

#### :bug: Bug Fix
* `wdio-config`
  * [#15044](https://github.com/webdriverio/webdriverio/pull/15044) fix(wdio-config): restore jiti fallback for CJS named imports ([@mccmrunal](https://github.com/mccmrunal))
* `wdio-sauce-service`
  * [#15000](https://github.com/webdriverio/webdriverio/pull/15000) Fix/sauce service jasmine error ([@mccmrunal](https://github.com/mccmrunal))
* `webdriverio`
  * [#15045](https://github.com/webdriverio/webdriverio/pull/15045) fix(webdriverio): allow waitForClickable in native context if browser… ([@mccmrunal](https://github.com/mccmrunal))
  * [#15034](https://github.com/webdriverio/webdriverio/pull/15034) Fix/bidi cookie robustness ([@mccmrunal](https://github.com/mccmrunal))
* `webdriver`
  * [#15046](https://github.com/webdriverio/webdriverio/pull/15046) Fix/14946 overlapping capabilities ([@mccmrunal](https://github.com/mccmrunal))
* `wdio-protocols`, `webdriverio`
  * [#15003](https://github.com/webdriverio/webdriverio/pull/15003) fix: Fix incorrect typings and commands inconsistency ([@dprevost-LMI](https://github.com/dprevost-LMI))
* `wdio-local-runner`
  * [#15047](https://github.com/webdriverio/webdriverio/pull/15047) feat: add spec file name to log file prefix ([@mccmrunal](https://github.com/mccmrunal))
* `wdio-appium-service`
  * [#15070](https://github.com/webdriverio/webdriverio/pull/15070) fix(appium): pass through clean NODE_OPTIONS ([@christian-bromann](https://github.com/christian-bromann))
* `wdio-allure-reporter`
  * [#15041](https://github.com/webdriverio/webdriverio/pull/15041) fix(allure-reporter): attach cucumber data table to step instead of s… ([@mccmrunal](https://github.com/mccmrunal))

#### :nail_care: Polish
* `wdio-browserstack-service`
  * [#15066](https://github.com/webdriverio/webdriverio/pull/15066) Allow parallel runs to download CLI ([@xxshubhamxx](https://github.com/xxshubhamxx))

#### :memo: Documentation
* [#15057](https://github.com/webdriverio/webdriverio/pull/15057) fix(website): Change Expect API docs, manage Event docs generation error and update website packages ([@Winify](https://github.com/Winify))
* [#15056](https://github.com/webdriverio/webdriverio/pull/15056) fix(website): ensure footer copyright year is dynamic ([@mccmrunal](https://github.com/mccmrunal))
* [#15035](https://github.com/webdriverio/webdriverio/pull/15035) Add WebdriverIO 9 Mobile Automation Boilerplate with Appium ([@syamphaneendra](https://github.com/syamphaneendra))

#### Committers: 8
- Aakash Hotchandani ([@AakashHotchandani](https://github.com/AakashHotchandani))
- Christian Bromann ([@christian-bromann](https://github.com/christian-bromann))
- David Prevost ([@dprevost-LMI](https://github.com/dprevost-LMI))
- MRUNAL CHAUDHARI ([@mccmrunal](https://github.com/mccmrunal))
- Shubham Garg ([@xxshubhamxx](https://github.com/xxshubhamxx))
- Swastik Baranwal ([@Delta456](https://github.com/Delta456))
- Syamphaneendra Kalluri ([@syamphaneendra](https://github.com/syamphaneendra))
- Vince Graics ([@Winify](https://github.com/Winify))


## v9.23.1 (2026-01-18)

#### :eyeglasses: Spec Compliancy
* `wdio-protocols`
  * [#14914](https://github.com/webdriverio/webdriverio/pull/14914) fix(protocols): update WebDriver & Appium protocols ([@eglitise](https://github.com/eglitise))

#### :rocket: New Feature
* `wdio-config`
  * [#14915](https://github.com/webdriverio/webdriverio/pull/14915) feat(config): allow --exclude to exclude suites by name ([@mccmrunal](https://github.com/mccmrunal))

#### :bug: Bug Fix
* `wdio-browser-runner`
  * [#15010](https://github.com/webdriverio/webdriverio/pull/15010) fix(wdio-browser-runner): prioritize @tailwindcss/postcss for Tailwin… ([@mccmrunal](https://github.com/mccmrunal))
* `wdio-cli`
  * [#15012](https://github.com/webdriverio/webdriverio/pull/15012) fix(wdio-cli): ensure dynamic specs added in onPrepare are correctly … ([@mccmrunal](https://github.com/mccmrunal))
* `wdio-allure-reporter`, `wdio-jasmine-framework`
  * [#15013](https://github.com/webdriverio/webdriverio/pull/15013) fix(jasmine,allure): preserve nested describe structure (#13953) ([@mccmrunal](https://github.com/mccmrunal))
* `webdriver`
  * [#14951](https://github.com/webdriverio/webdriverio/pull/14951) fix(webdriver): normalize overlapping W3C capabilities (webdriverio#14946) ([@mccmrunal](https://github.com/mccmrunal))
* `wdio-utils`
  * [#15011](https://github.com/webdriverio/webdriverio/pull/15011) Fix/retry timeout propagation ([@mccmrunal](https://github.com/mccmrunal))
* `wdio-local-runner`
  * [#14997](https://github.com/webdriverio/webdriverio/pull/14997) fix(local-runner): force kill stuck workers after shutdown timeout ([@mccmrunal](https://github.com/mccmrunal))
  * [#14971](https://github.com/webdriverio/webdriverio/pull/14971) fix(wdio-local-runner): use gracefulExit to avoid synchronous termina… ([@mccmrunal](https://github.com/mccmrunal))
* `wdio-jasmine-framework`, `wdio-sauce-service`
  * [#15001](https://github.com/webdriverio/webdriverio/pull/15001) fix(jasmine-framework): move @types/jasmine to dependencies ([@mccmrunal](https://github.com/mccmrunal))
* `webdriverio`
  * [#15019](https://github.com/webdriverio/webdriverio/pull/15019) fix(webdriverio): prevent waitForExist from swapping valid indexed el… ([@mccmrunal](https://github.com/mccmrunal))
  * [#15018](https://github.com/webdriverio/webdriverio/pull/15018) fix(webdriverio): handle 'no such frame' error in BiDi navigation ([@mccmrunal](https://github.com/mccmrunal))
  * [#14912](https://github.com/webdriverio/webdriverio/pull/14912) fix: relative XPath chaining in BiDi mode ([@mccmrunal](https://github.com/mccmrunal))
  * [#14972](https://github.com/webdriverio/webdriverio/pull/14972) fix(session): eliminate memory leak in session managers ([@mccmrunal](https://github.com/mccmrunal))
* `wdio-cli`, `wdio-local-runner`, `wdio-runner`, `wdio-types`
  * [#14859](https://github.com/webdriverio/webdriverio/pull/14859) fix: Allow specFileRetries to be overriden in the beforeSession hook ([@bgrozev](https://github.com/bgrozev))
* `wdio-cli`, `webdriverio`
  * [#14913](https://github.com/webdriverio/webdriverio/pull/14913) Fix/watcher files to watch 14685 ([@mccmrunal](https://github.com/mccmrunal))
* `wdio-appium-service`
  * [#14961](https://github.com/webdriverio/webdriverio/pull/14961) fix: remove double ports for `start-appium-inspector` ([@wswebcreation](https://github.com/wswebcreation))
* `wdio-junit-reporter`
  * [#14965](https://github.com/webdriverio/webdriverio/pull/14965) fix(junit-reporter): do not report skipped test when no tests are exe… ([@mccmrunal](https://github.com/mccmrunal))
* `wdio-shared-store-service`
  * [#14966](https://github.com/webdriverio/webdriverio/pull/14966) fix(shared-store): use 127.0.0.1 instead of localhost (#14761) ([@mccmrunal](https://github.com/mccmrunal))
* `wdio-mocha-framework`
  * [#14982](https://github.com/webdriverio/webdriverio/pull/14982) fix(mocha): don't report this.skip() in hooks as failure (#14649) ([@mccmrunal](https://github.com/mccmrunal))
* `wdio-browserstack-service`
  * [#14985](https://github.com/webdriverio/webdriverio/pull/14985) Prevent undefined binds when chaining element command overwrites ([@anish353](https://github.com/anish353))

#### :memo: Documentation
* [#14963](https://github.com/webdriverio/webdriverio/pull/14963) docs: add documentation on LT accessibility ([@harsha509](https://github.com/harsha509))

#### Committers: 9
- Aditya Hirapara ([@AdityaHirapara](https://github.com/AdityaHirapara))
- Anish Kumar Sinha ([@anish353](https://github.com/anish353))
- Edgars Eglītis ([@eglitise](https://github.com/eglitise))
- MRUNAL CHAUDHARI ([@mccmrunal](https://github.com/mccmrunal))
- Rounak Bhatia ([@rounak610](https://github.com/rounak610))
- Sri Harsha ([@harsha509](https://github.com/harsha509))
- Wim Selles ([@wswebcreation](https://github.com/wswebcreation))
- [@bgrozev](https://github.com/bgrozev)
- [@vipin-bs](https://github.com/vipin-bs)


## v9.23.0 (2026-01-03)

#### :rocket: New Feature
* `eslint-plugin-wdio`, `wdio-browserstack-service`, `wdio-globals`, `wdio-runner`, `webdriverio`
  * [#14975](https://github.com/webdriverio/webdriverio/pull/14975) fix: Rename `multiremotebrowser` to `multiRemoteBrowser` to follow camelCasing Rules ([@dprevost-LMI](https://github.com/dprevost-LMI))

#### :bug: Bug Fix
* `wdio-jasmine-framework`
  * [#14976](https://github.com/webdriverio/webdriverio/pull/14976) fix(wdio-jasmine-framework): restore hook data for Jasmine 5.10+ ([@mccmrunal](https://github.com/mccmrunal))
* `wdio-utils`
  * [#14977](https://github.com/webdriverio/webdriverio/pull/14977) fix(wdio-utils): rethrow pending/skip errors for Jasmine (#14688) ([@mccmrunal](https://github.com/mccmrunal))
* `webdriverio`
  * [#14979](https://github.com/webdriverio/webdriverio/pull/14979) fix(webdriverio): respect element index in waitForExist (#14418) ([@mccmrunal](https://github.com/mccmrunal))
  * [#14957](https://github.com/webdriverio/webdriverio/pull/14957) fix(webdriverio): handle 'no such alert' error when dialog closes ([@mccmrunal](https://github.com/mccmrunal))

#### :nail_care: Polish
* `webdriverio`
  * [#14958](https://github.com/webdriverio/webdriverio/pull/14958) feat: enhance `getContext(s)|switchContext` ([@wswebcreation](https://github.com/wswebcreation))

#### :memo: Documentation
* `wdio-utils`
  * [#14978](https://github.com/webdriverio/webdriverio/pull/14978) docu: fix wdio/utils description ([@mauriciolauffer](https://github.com/mauriciolauffer))

#### :house: Internal
* `wdio-appium-service`
  * [#14956](https://github.com/webdriverio/webdriverio/pull/14956) chore: UTs genering errors on main ([@dprevost-LMI](https://github.com/dprevost-LMI))

#### Committers: 5
- David Prevost ([@dprevost-LMI](https://github.com/dprevost-LMI))
- Kamalpreet Kaur ([@kamal-kaur04](https://github.com/kamal-kaur04))
- MRUNAL CHAUDHARI ([@mccmrunal](https://github.com/mccmrunal))
- Mauricio Lauffer ([@mauriciolauffer](https://github.com/mauriciolauffer))
- Wim Selles ([@wswebcreation](https://github.com/wswebcreation))


## v9.22.0 (2025-12-24)

#### :rocket: New Feature
* `wdio-appium-service`
  * [#14932](https://github.com/webdriverio/webdriverio/pull/14932) feat:add start appium inspector from the cli ([@wswebcreation](https://github.com/wswebcreation))
  * [#14939](https://github.com/webdriverio/webdriverio/pull/14939) Adding ability to pass in custom timeout for appium start  ([@samuelfreiberg](https://github.com/samuelfreiberg))

#### :bug: Bug Fix
* `wdio-utils`
  * [#14918](https://github.com/webdriverio/webdriverio/pull/14918) fix(wdio-utils): propagate framework timeouts to shim to avoid premat… ([@mccmrunal](https://github.com/mccmrunal))
  * [#14896](https://github.com/webdriverio/webdriverio/pull/14896) fix: add unique user-data-dir for Chrome workers on Windows (#14729) ([@mccmrunal](https://github.com/mccmrunal))
* `webdriverio`
  * [#14901](https://github.com/webdriverio/webdriverio/pull/14901) fix(attach): flatten options to top-level for waitFor commands (#14715) ([@mccmrunal](https://github.com/mccmrunal))
  * [#14909](https://github.com/webdriverio/webdriverio/pull/14909) fix: use type-specific action IDs to comply with W3C WebDriver spec (… ([@mccmrunal](https://github.com/mccmrunal))
  * [#14910](https://github.com/webdriverio/webdriverio/pull/14910) Fix isElementDisplayed and isElementClickable on Perfecto Mobile Devices ([@nheiser](https://github.com/nheiser))
  * [#14933](https://github.com/webdriverio/webdriverio/pull/14933) fix: handle multiple webviews with same package when first is empty (… ([@mccmrunal](https://github.com/mccmrunal))
  * [#14937](https://github.com/webdriverio/webdriverio/pull/14937) Fix/ getCSSProperty implicit wait on stale element ([@ivanovicu](https://github.com/ivanovicu))
  * [#14944](https://github.com/webdriverio/webdriverio/pull/14944) fix(webdriverio): fix wildcard support in browser.mock ([@mccmrunal](https://github.com/mccmrunal))
* `wdio-allure-reporter`
  * [#14907](https://github.com/webdriverio/webdriverio/pull/14907) fix(@wdio/allure-reporter): include cid in historyId for multi-capabi… ([@mccmrunal](https://github.com/mccmrunal))
* `wdio-cli`
  * [#14904](https://github.com/webdriverio/webdriverio/pull/14904) fixes double config file loading issue and tsx file timing load issue ([@mccmrunal](https://github.com/mccmrunal))
  * [#14917](https://github.com/webdriverio/webdriverio/pull/14917) fix(cli): correct isParallelMultiremote check for empty capabilities ([@mccmrunal](https://github.com/mccmrunal))
* `wdio-browserstack-service`
  * [#14923](https://github.com/webdriverio/webdriverio/pull/14923) fix(wdio-browserstack-service): resolve BiDi syntax error (#14922) ([@mccmrunal](https://github.com/mccmrunal))
  * [#14950](https://github.com/webdriverio/webdriverio/pull/14950) Fix/browserstack cli file contention 14943 ([@mccmrunal](https://github.com/mccmrunal))
  * [#14931](https://github.com/webdriverio/webdriverio/pull/14931) fix: Logs leaking creds ([@Tanmay-Bstack](https://github.com/Tanmay-Bstack))
* `wdio-appium-service`
  * [#14952](https://github.com/webdriverio/webdriverio/pull/14952) fixed test cases for PR #14932 ([@mccmrunal](https://github.com/mccmrunal))

#### :nail_care: Polish
* `wdio-appium-service`
  * [#14932](https://github.com/webdriverio/webdriverio/pull/14932) feat:add start appium inspector from the cli ([@wswebcreation](https://github.com/wswebcreation))

#### :memo: Documentation
* [#14938](https://github.com/webdriverio/webdriverio/pull/14938) docs: add TestPlanIt Reporter to 3rd-party reporters list ([@therealbrad](https://github.com/therealbrad))
* [#14916](https://github.com/webdriverio/webdriverio/pull/14916) Add smartUI doc ([@harsha509](https://github.com/harsha509))

#### :house: Internal
* Other
  * [#14925](https://github.com/webdriverio/webdriverio/pull/14925) chore: update GitHub Actions macOS runner from 13 to 15 ([@mccmrunal](https://github.com/mccmrunal))
* `webdriverio`
  * [#14900](https://github.com/webdriverio/webdriverio/pull/14900) added mocking for fs/promises ([@mccmrunal](https://github.com/mccmrunal))

#### Committers: 9
- Brad DerManouelian ([@therealbrad](https://github.com/therealbrad))
- MRUNAL CHAUDHARI ([@mccmrunal](https://github.com/mccmrunal))
- Samuel Freiberg ([@samuelfreiberg](https://github.com/samuelfreiberg))
- Sri Harsha ([@harsha509](https://github.com/harsha509))
- Uros Ivanovic ([@ivanovicu](https://github.com/ivanovicu))
- Vishnu Vardhan ([@vishnuv688](https://github.com/vishnuv688))
- Wim Selles ([@wswebcreation](https://github.com/wswebcreation))
- [@Tanmay-Bstack](https://github.com/Tanmay-Bstack)
- [@nheiser](https://github.com/nheiser)


## v9.21.0 (2025-11-29)

#### :rocket: New Feature
* `wdio-browserstack-service`
  * [#14796](https://github.com/webdriverio/webdriverio/pull/14796) [v9] Implement BrowserStack CLI support in browserstack service ([@Pritishchugh22](https://github.com/Pritishchugh22))

#### :bug: Bug Fix
* `wdio-cucumber-framework`
  * [#14856](https://github.com/webdriverio/webdriverio/pull/14856) fix(@wdio/cucumber-framework): fix HookFunctionExtension hook return types ([@christian-bromann](https://github.com/christian-bromann))
* `webdriverio`
  * [#14793](https://github.com/webdriverio/webdriverio/pull/14793) fix(webdriverio): get absolute paths using native `path.resolve` ([@macarie](https://github.com/macarie))
  * [#14886](https://github.com/webdriverio/webdriverio/pull/14886) fix: detect stale elements in BiDi mode for getCSSProperty (#14885) ([@mccmrunal](https://github.com/mccmrunal))
  * [#14832](https://github.com/webdriverio/webdriverio/pull/14832) fix(webdriverio): fix getHTML return-type ([@gavvvr](https://github.com/gavvvr))
  * [#14817](https://github.com/webdriverio/webdriverio/pull/14817) fix(webdriverio): Fix request mock with hostname only not working ([@Dziurdzikowski](https://github.com/Dziurdzikowski))
  * [#14836](https://github.com/webdriverio/webdriverio/pull/14836) fix: update waitForExist function to maintain elementIds for shadow e… ([@b-kirby](https://github.com/b-kirby))
  * [#14872](https://github.com/webdriverio/webdriverio/pull/14872) fix(webdriverio): correct withinViewport check logic for isDisplayed … ([@mccmrunal](https://github.com/mccmrunal))
* `wdio-junit-reporter`
  * [#14881](https://github.com/webdriverio/webdriverio/pull/14881) fix(wdio-junit-reporter): add property support for Cucumber tests ([@mccmrunal](https://github.com/mccmrunal))
* `wdio-cli`, `wdio-config`, `webdriver`
  * [#14880](https://github.com/webdriverio/webdriverio/pull/14880) fix(wdio-cli): respect maxInstancesPerCapability for dynamic capabili… ([@mccmrunal](https://github.com/mccmrunal))
* `wdio-appium-service`
  * [#14877](https://github.com/webdriverio/webdriverio/pull/14877) fix(appium-service): ignore warnings and debugger messages in launcher ([@mccmrunal](https://github.com/mccmrunal))
* `wdio-allure-reporter`, `wdio-browserstack-service`, `wdio-config`, `wdio-runner`, `webdriver`, `webdriverio`
  * [#14862](https://github.com/webdriverio/webdriverio/pull/14862) refactor: remove unused import ([@noritaka1166](https://github.com/noritaka1166))
* `webdriver`
  * [#14799](https://github.com/webdriverio/webdriverio/pull/14799) fix(webdriver): pass all options to fetch ([@omjadas](https://github.com/omjadas))
* `create-wdio`
  * [#14875](https://github.com/webdriverio/webdriverio/pull/14875) fix(create-wdio): add missing ts dependencies ([@mccmrunal](https://github.com/mccmrunal))

#### :nail_care: Polish
* `wdio-allure-reporter`
  * [#14888](https://github.com/webdriverio/webdriverio/pull/14888) allure-reporter: add mode and excluded properties for parameters ([@todti](https://github.com/todti))
* `wdio-browser-runner`, `wdio-utils`, `webdriver`
  * [#14879](https://github.com/webdriverio/webdriverio/pull/14879) fix(@wdio/utils): update driver packages for @wdio/utils ([@mccmrunal](https://github.com/mccmrunal))

#### :memo: Documentation
* [#14889](https://github.com/webdriverio/webdriverio/pull/14889) docs(wdio-camera-service): Add `wdio-camera-service` to 3rd-party services list ([@Winify](https://github.com/Winify))
* [#14813](https://github.com/webdriverio/webdriverio/pull/14813) Replacing of Twitter with 𝕏 ([@fpereira1](https://github.com/fpereira1))

#### :house: Internal
* [#14861](https://github.com/webdriverio/webdriverio/pull/14861) chore: fix typos in e2e ([@noritaka1166](https://github.com/noritaka1166))

#### Committers: 12
- Adi Dziurdzikowski ([@Dziurdzikowski](https://github.com/Dziurdzikowski))
- Alex ([@todti](https://github.com/todti))
- Christian Bromann ([@christian-bromann](https://github.com/christian-bromann))
- Filype ([@fpereira1](https://github.com/fpereira1))
- Kirill Gavrilov ([@gavvvr](https://github.com/gavvvr))
- MRUNAL CHAUDHARI ([@mccmrunal](https://github.com/mccmrunal))
- Noritaka Kobayashi ([@noritaka1166](https://github.com/noritaka1166))
- Pritish Chugh ([@Pritishchugh22](https://github.com/Pritishchugh22))
- Raul Macarie ([@macarie](https://github.com/macarie))
- Vince Graics ([@Winify](https://github.com/Winify))
- [@b-kirby](https://github.com/b-kirby)
- [@omjadas](https://github.com/omjadas)


## v9.20.1 (2025-11-18)

#### :bug: Bug Fix
* `wdio-browserstack-service`, `wdio-cli`, `wdio-config`, `wdio-sauce-service`, `wdio-shared-store-service`, `webdriverio`
  * [#14802](https://github.com/webdriverio/webdriverio/pull/14802) 🐛⏪️ revert: "tsConfigPath in wdio.conf (#14664)" ([@sh41](https://github.com/sh41))
* `webdriverio`
  * [#14843](https://github.com/webdriverio/webdriverio/pull/14843) Add semicolon to fix browser.execute on Perfecto ([@nheiser](https://github.com/nheiser))
* `webdriver`
  * [#14756](https://github.com/webdriverio/webdriverio/pull/14756) fix(webdriver): invoke terminate on all unsuccessful websocket candidates ([@pokdeep](https://github.com/pokdeep))
* `wdio-webdriver-mock-service`, `webdriverio`
  * [#14853](https://github.com/webdriverio/webdriverio/pull/14853) Fix: Prevent stale CSS property reads in WebDriver Bidi mode ([@ivanovicu](https://github.com/ivanovicu))
* `wdio-cli`
  * [#14846](https://github.com/webdriverio/webdriverio/pull/14846) fix `wdio repl` when run with multiremote capabilities ([@zhirzh](https://github.com/zhirzh))

#### :memo: Documentation
* `webdriverio`
  * [#14834](https://github.com/webdriverio/webdriverio/pull/14834) docs: add page for waitForResponse mock method ([@icholy](https://github.com/icholy))
* Other
  * [#14825](https://github.com/webdriverio/webdriverio/pull/14825) fix: update React logo and alt text for accessibility ([@ritwickrajmakhal](https://github.com/ritwickrajmakhal))
  * [#14821](https://github.com/webdriverio/webdriverio/pull/14821) Fix 3rd-party reporters links ([@gavvvr](https://github.com/gavvvr))
  * [#14790](https://github.com/webdriverio/webdriverio/pull/14790) README update to use https ([@fpereira1](https://github.com/fpereira1))

#### Committers: 10
- Filype ([@fpereira1](https://github.com/fpereira1))
- Ilia Choly ([@icholy](https://github.com/icholy))
- Kirill Gavrilov ([@gavvvr](https://github.com/gavvvr))
- Pokdeep Sandhu ([@pokdeep](https://github.com/pokdeep))
- RITWICK RAJ MAKHAL ([@ritwickrajmakhal](https://github.com/ritwickrajmakhal))
- Shirsh Zibbu ([@zhirzh](https://github.com/zhirzh))
- Steve Hall ([@sh41](https://github.com/sh41))
- Uros Ivanovic ([@ivanovicu](https://github.com/ivanovicu))
- Will Brock ([@WillBrock](https://github.com/WillBrock))
- [@nheiser](https://github.com/nheiser)


## v9.20.0 (2025-09-27)

#### :rocket: New Feature
* `wdio-allure-reporter`
  * [#14719](https://github.com/webdriverio/webdriverio/pull/14719) Update wdio-allure-reporter for Allure 3 ([@todti](https://github.com/todti))

#### :bug: Bug Fix
* `webdriver`
  * [#14760](https://github.com/webdriverio/webdriverio/pull/14760) fix(webdriver): Fix no retrying requests when unexpected token on responses occurs (like on HTML responses) ([@Nyaran](https://github.com/Nyaran))
* `wdio-cucumber-framework`
  * [#14763](https://github.com/webdriverio/webdriverio/pull/14763) feat(cucumber): Fix skipping tests with skip tag using complex regular expressions ([@Nyaran](https://github.com/Nyaran))
* `wdio-allure-reporter`
  * [#14723](https://github.com/webdriverio/webdriverio/pull/14723) fix(@wdio/allure-reporter): Encode HTML entities ([@sventschui](https://github.com/sventschui))
* `webdriverio`
  * [#14714](https://github.com/webdriverio/webdriverio/pull/14714) fix(attach-params): user options should override detectBackend ([@NaamuKim](https://github.com/NaamuKim))
* `wdio-utils`
  * [#14750](https://github.com/webdriverio/webdriverio/pull/14750) feat(utils): Fix reduce function to use the initial value parameter ([@Nyaran](https://github.com/Nyaran))

#### :nail_care: Polish
* `wdio-browserstack-service`
  * [#14783](https://github.com/webdriverio/webdriverio/pull/14783) Exhaustive logging for better capability flow debug ([@pranay-v29](https://github.com/pranay-v29))
  * [#14781](https://github.com/webdriverio/webdriverio/pull/14781) SDK-4104 Updated the build url format for azure pipelines ([@pranay-v29](https://github.com/pranay-v29))
* `wdio-cli`, `wdio-config`
  * [#14664](https://github.com/webdriverio/webdriverio/pull/14664) tsConfigPath in wdio.conf ([@sh41](https://github.com/sh41))
* `webdriverio`
  * [#14744](https://github.com/webdriverio/webdriverio/pull/14744) fix: polish waitForClickable ([@wswebcreation](https://github.com/wswebcreation))
  * [#14745](https://github.com/webdriverio/webdriverio/pull/14745) fix: polish isStable commands ([@wswebcreation](https://github.com/wswebcreation))
* `wdio-browserstack-service`, `wdio-local-runner`
  * [#14734](https://github.com/webdriverio/webdriverio/pull/14734)  Support added for change in product name:- Observability -> Test Reporting and Analytics v9 ([@Tanmay-Bstack](https://github.com/Tanmay-Bstack))

#### :memo: Documentation
* Other
  * [#14786](https://github.com/webdriverio/webdriverio/pull/14786) Updated refs due to changes in the example-recipes repo ([@fpereira1](https://github.com/fpereira1))
  * [#14787](https://github.com/webdriverio/webdriverio/pull/14787) Update docs on selector to warn that aria/ selectors can be slow ([@fpereira1](https://github.com/fpereira1))
  * [#14776](https://github.com/webdriverio/webdriverio/pull/14776) corrected typo in the index page ([@alphabetkrish](https://github.com/alphabetkrish))
* `wdio-junit-reporter`
  * [#14735](https://github.com/webdriverio/webdriverio/pull/14735) docs(@wdio/junit-reporter): update readme ([@eglitise](https://github.com/eglitise))

#### :house: Internal
* [#14748](https://github.com/webdriverio/webdriverio/pull/14748) chore(.nvmrc) upgrade node version to fix continuous release ([@NaamuKim](https://github.com/NaamuKim))

#### Committers: 15
- Alex ([@todti](https://github.com/todti))
- David Prevost ([@dprevost-LMI](https://github.com/dprevost-LMI))
- Edgars Eglītis ([@eglitise](https://github.com/eglitise))
- Erkan Erol ([@erkanerol](https://github.com/erkanerol))
- Filype ([@fpereira1](https://github.com/fpereira1))
- Luis Zurro ([@Nyaran](https://github.com/Nyaran))
- Luke ([@NaamuKim](https://github.com/NaamuKim))
- Nathan Zhao ([@phantomwolf](https://github.com/phantomwolf))
- Pranay Varma ([@pranay-v29](https://github.com/pranay-v29))
- Steve Hall ([@sh41](https://github.com/sh41))
- Sven ([@sventschui](https://github.com/sventschui))
- Ulises Gascón ([@UlisesGascon](https://github.com/UlisesGascon))
- Wim Selles ([@wswebcreation](https://github.com/wswebcreation))
- [@Tanmay-Bstack](https://github.com/Tanmay-Bstack)
- [@alphabetkrish](https://github.com/alphabetkrish)


## v9.19.2 (2025-08-24)

#### :bug: Bug Fix
* `wdio-junit-reporter`
  * [#14706](https://github.com/webdriverio/webdriverio/pull/14706) fix(junit-reporter): improve error handling and skipped test reportin… ([@nair-sumesh](https://github.com/nair-sumesh))
* `webdriverio`
  * [#14717](https://github.com/webdriverio/webdriverio/pull/14717) fix(webdriverio): escape scripts in addInitScript ([@birtles](https://github.com/birtles))
* `wdio-local-runner`, `wdio-types`, `wdio-xvfb`
  * [#14700](https://github.com/webdriverio/webdriverio/pull/14700) fix(wdio-xvfb): `autoXvfb` should disable xvfb completely ([@goosewobbler](https://github.com/goosewobbler))

#### :nail_care: Polish
* `wdio-browserstack-service`
  * [#14704](https://github.com/webdriverio/webdriverio/pull/14704) Add chaining of multiple layers of overwritten command definitions ([@amaanbs](https://github.com/amaanbs))

#### Committers: 4
- Amaan Hakim ([@amaanbs](https://github.com/amaanbs))
- Brian Birtles ([@birtles](https://github.com/birtles))
- [@goosewobbler](https://github.com/goosewobbler)
- [@nair-sumesh](https://github.com/nair-sumesh)


## v9.19.1 (2025-08-12)

#### :nail_care: Polish
* `wdio-local-runner`, `wdio-types`, `wdio-xvfb`
  * [#14696](https://github.com/webdriverio/webdriverio/pull/14696) feat(wdio-xvfb): add `xvfbAutoInstall` option ([@goosewobbler](https://github.com/goosewobbler))

#### Committers: 1
- [@goosewobbler](https://github.com/goosewobbler)


## v9.19.0 (2025-08-11)

#### :rocket: New Feature
* `wdio-local-runner`, `wdio-types`, `wdio-xvfb`
  * [#14663](https://github.com/webdriverio/webdriverio/pull/14663) feat: @wdio/xvfb ([@goosewobbler](https://github.com/goosewobbler))
* `wdio-browserstack-service`
  * [#14680](https://github.com/webdriverio/webdriverio/pull/14680) Add ignore hooks support for v9 ([@xxshubhamxx](https://github.com/xxshubhamxx))

#### :bug: Bug Fix
* `webdriverio`
  * [#14694](https://github.com/webdriverio/webdriverio/pull/14694) fix(webdriverio): don't fail if last window is closed ([@christian-bromann](https://github.com/christian-bromann))
  * [#14683](https://github.com/webdriverio/webdriverio/pull/14683) fix: fix longpress on iOS Safari ([@wswebcreation](https://github.com/wswebcreation))
  * [#14589](https://github.com/webdriverio/webdriverio/pull/14589) [BUG-14514] - Switch frame to an iframe in a Shadow DOM ([@vishnuv688](https://github.com/vishnuv688))
  * [#14661](https://github.com/webdriverio/webdriverio/pull/14661) fix: simplify the getNativeContext check ([@wswebcreation](https://github.com/wswebcreation))
* `wdio-cucumber-framework`
  * [#14672](https://github.com/webdriverio/webdriverio/pull/14672) feat(cucumber): Fix skipping tests with skip tag ([@Nyaran](https://github.com/Nyaran))

#### :nail_care: Polish
* `wdio-browserstack-service`
  * [#14677](https://github.com/webdriverio/webdriverio/pull/14677) A11y targeted scans v9 ([@xxshubhamxx](https://github.com/xxshubhamxx))

#### :memo: Documentation
* [#14660](https://github.com/webdriverio/webdriverio/pull/14660) core: update visual docs with `@wdio/image-comparison-core` ([@wswebcreation](https://github.com/wswebcreation))

#### Committers: 6
- Christian Bromann ([@christian-bromann](https://github.com/christian-bromann))
- Luis Zurro ([@Nyaran](https://github.com/Nyaran))
- Shubham Garg ([@xxshubhamxx](https://github.com/xxshubhamxx))
- Vishnu Vardhan ([@vishnuv688](https://github.com/vishnuv688))
- Wim Selles ([@wswebcreation](https://github.com/wswebcreation))
- [@goosewobbler](https://github.com/goosewobbler)


## v9.18.4 (2025-07-23)

#### :nail_care: Polish
* `webdriverio`
  * [#14659](https://github.com/webdriverio/webdriverio/pull/14659) polish(webdriverio): expose contentVisibilityAuto, opacityProperty and visibilityProperty to waitForDisplayed ([@erwinheitzman](https://github.com/erwinheitzman))

#### Committers: 1
- Erwin Heitzman ([@erwinheitzman](https://github.com/erwinheitzman))


## v9.18.3 (2025-07-22)

#### :bug: Bug Fix
* `webdriverio`
  * [#14656](https://github.com/webdriverio/webdriverio/pull/14656) fix(webdriverio): fix element chaining if element is not found ([@erwinheitzman](https://github.com/erwinheitzman))

#### Committers: 1
- Erwin Heitzman ([@erwinheitzman](https://github.com/erwinheitzman))


## v9.18.2 (2025-07-21)

#### :bug: Bug Fix
* `create-wdio`
  * [#14650](https://github.com/webdriverio/webdriverio/pull/14650) fix(create-wdio): better resolve template directory in test ([@christian-bromann](https://github.com/christian-bromann))

#### Committers: 3
- Christian Bromann ([@christian-bromann](https://github.com/christian-bromann))
- Erwin Heitzman ([@erwinheitzman](https://github.com/erwinheitzman))
- [@mato533](https://github.com/mato533)


## v9.18.0 (2025-07-16)

#### :bug: Bug Fix
* `create-wdio`, `wdio-browserstack-service`, `wdio-cucumber-framework`, `wdio-json-reporter`, `wdio-logger`, `wdio-mocha-framework`, `wdio-utils`, `webdriver`, `webdriverio`
  * [#14570](https://github.com/webdriverio/webdriverio/pull/14570) fix(security): address multiple security vulnerabilities across codebase ([@christian-bromann](https://github.com/christian-bromann))
* `webdriverio`
  * [#14642](https://github.com/webdriverio/webdriverio/pull/14642) fix: avoid starting a timeout if the timer was resolved immediately ([@sheremet-va](https://github.com/sheremet-va))
* `webdriver`, `webdriverio`
  * [#14640](https://github.com/webdriverio/webdriverio/pull/14640) fix(webdriverio): properly toggle DISABLE_WEBDRIVERIO_DEPRECATION_WARNINGS ([@christian-bromann](https://github.com/christian-bromann))

#### :nail_care: Polish
* `wdio-utils`
  * [#14634](https://github.com/webdriverio/webdriverio/pull/14634) feat: do not attach prefs when debuggerAddress is specified ([@uladhsi](https://github.com/uladhsi))
* `wdio-cli`
  * [#14632](https://github.com/webdriverio/webdriverio/pull/14632) feat(wdio-cli): enhance job completion logging format ([@NaamuKim](https://github.com/NaamuKim))

#### :memo: Documentation
* `create-wdio`
  * [#14631](https://github.com/webdriverio/webdriverio/pull/14631) chore: Update services.json to add TV Labs service ([@regan-karlewicz](https://github.com/regan-karlewicz))

#### :house: Internal
* `wdio-browserstack-service`, `wdio-cli`, `wdio-lighthouse-service`, `wdio-reporter`, `wdio-static-server-service`, `wdio-sumologic-reporter`, `wdio-webdriver-mock-service`, `webdriver`, `webdriverio`
  * [#14641](https://github.com/webdriverio/webdriverio/pull/14641) chore(*): update major dependencies where possible ([@christian-bromann](https://github.com/christian-bromann))
* Other
  * [#14633](https://github.com/webdriverio/webdriverio/pull/14633) ci: skip test suite for pushes that change only markdown files ([@kitsiosk](https://github.com/kitsiosk))

#### Committers: 6
- Christian Bromann ([@christian-bromann](https://github.com/christian-bromann))
- Kitsios Konstantinos ([@kitsiosk](https://github.com/kitsiosk))
- Luke ([@NaamuKim](https://github.com/NaamuKim))
- Regan Karlewicz ([@regan-karlewicz](https://github.com/regan-karlewicz))
- Vladimir ([@sheremet-va](https://github.com/sheremet-va))
- [@uladhsi](https://github.com/uladhsi)


## v9.17.0 (2025-07-09)

#### :rocket: New Feature
* `create-wdio`, `wdio-cli`
  * [#14618](https://github.com/webdriverio/webdriverio/pull/14618) feat: integrate the `create-wdio` package ([@mato533](https://github.com/mato533))

#### :bug: Bug Fix
* `wdio-browser-runner`, `wdio-cucumber-framework`, `wdio-globals`, `wdio-mocha-framework`, `wdio-utils`
  * [#14626](https://github.com/webdriverio/webdriverio/pull/14626) chore(linter) fixed linter warnings with --fix ([@smarkows](https://github.com/smarkows))
* `webdriver`
  * [#14625](https://github.com/webdriverio/webdriverio/pull/14625) fix(webdriver): #14622 added ability to proxy websocket connections ([@smarkows](https://github.com/smarkows))
  * [#14623](https://github.com/webdriverio/webdriverio/pull/14623) fix(webdriver): re-enable undici global dispatcher ([@christian-bromann](https://github.com/christian-bromann))
* `webdriverio`
  * [#14587](https://github.com/webdriverio/webdriverio/pull/14587) [BUG-14499] - Improved switchFrame for delayed iframe contexts ([@vishnuv688](https://github.com/vishnuv688))
* `wdio-allure-reporter`, `wdio-reporter`, `wdio-utils`, `webdriverio`
  * [#14581](https://github.com/webdriverio/webdriverio/pull/14581) fix: Emit browser custom command `beforeCommand` to fix broken reports ([@dprevost-LMI](https://github.com/dprevost-LMI))
* `wdio-local-runner`
  * [#14611](https://github.com/webdriverio/webdriverio/pull/14611) fix(@wdio/local-runner): added graceful exit on SIGINT ([@DQRI](https://github.com/DQRI))
* `wdio-browser-runner`, `wdio-cli`, `wdio-globals`, `wdio-jasmine-framework`, `wdio-local-runner`, `wdio-runner`, `wdio-utils`, `webdriver`, `webdriverio`
  * [#14592](https://github.com/webdriverio/webdriverio/pull/14592) fix(@wdio/jasmine-framework): become independant from expect-webdriverio ([@christian-bromann](https://github.com/christian-bromann))
* `wdio-mocha-framework`
  * [#14506](https://github.com/webdriverio/webdriverio/pull/14506) fix(mocha-framework): report spec load error as failure in `after` hook ([@lezram](https://github.com/lezram))

#### :memo: Documentation
* Other
  * [#14615](https://github.com/webdriverio/webdriverio/pull/14615) fix(docs): correct typos and improve clarity in Best Practices guide ([@Agnes-Au](https://github.com/Agnes-Au))
  * [#14599](https://github.com/webdriverio/webdriverio/pull/14599) Update BoilerplateProjects.md ([@amiya-pattnaik](https://github.com/amiya-pattnaik))
* `wdio-browserstack-service`
  * [#14614](https://github.com/webdriverio/webdriverio/pull/14614) Add URLs to Browserstack WebDriverIO services ([@sindhupullapantula](https://github.com/sindhupullapantula))
* `webdriverio`
  * [#14612](https://github.com/webdriverio/webdriverio/pull/14612) docs: add note about WebDriver Bidi support in browser.url command ([@Siolto](https://github.com/Siolto))
* `wdio-cli`
  * [#14606](https://github.com/webdriverio/webdriverio/pull/14606) Add wdio-obsidian-service to docs and cli ([@jesse-r-s-hines](https://github.com/jesse-r-s-hines))

#### :house: Internal
* `wdio-browserstack-service`, `wdio-lighthouse-service`, `wdio-utils`
  * [#14607](https://github.com/webdriverio/webdriverio/pull/14607) chore: replace asset to with at import statement ([@mato533](https://github.com/mato533))
* Other
  * [#14593](https://github.com/webdriverio/webdriverio/pull/14593) internal(security): update security policy with threat model ([@christian-bromann](https://github.com/christian-bromann))

#### Committers: 12
- Agnes Au ([@Agnes-Au](https://github.com/Agnes-Au))
- Amiya Pattanaik ([@amiya-pattnaik](https://github.com/amiya-pattnaik))
- Christian Bromann ([@christian-bromann](https://github.com/christian-bromann))
- David Prevost ([@dprevost-LMI](https://github.com/dprevost-LMI))
- Dmytro 🇺🇦 ([@DQRI](https://github.com/DQRI))
- Jesse Hines ([@jesse-r-s-hines](https://github.com/jesse-r-s-hines))
- Marcel ([@lezram](https://github.com/lezram))
- Simon Coen ([@Siolto](https://github.com/Siolto))
- Simon Markowski ([@smarkows](https://github.com/smarkows))
- Sindhu Pullapantula ([@sindhupullapantula](https://github.com/sindhupullapantula))
- Vishnu Vardhan ([@vishnuv688](https://github.com/vishnuv688))
- [@mato533](https://github.com/mato533)


## v9.16.0 (2025-06-23)

#### :eyeglasses: Spec Compliancy
* [#14534](https://github.com/webdriverio/webdriverio/pull/14534) fix(infra) have not present required generate optional argument ([@dprevost-LMI](https://github.com/dprevost-LMI))

#### :rocket: New Feature
* `wdio-config`, `wdio-runner`, `wdio-types`
  * [#14546](https://github.com/webdriverio/webdriverio/pull/14546) feat(wdio-runner): automatically include SoftAssertionService ([@JustasMonkev](https://github.com/JustasMonkev))

#### :bug: Bug Fix
* `wdio-config`
  * [#14236](https://github.com/webdriverio/webdriverio/pull/14236) fix: Combines exclude and wdio:exclude. ([@damencho](https://github.com/damencho))
* `wdio-utils`
  * [#14572](https://github.com/webdriverio/webdriverio/pull/14572) Fix for isAndroid outside of test ([@AakashHotchandani](https://github.com/AakashHotchandani))
  * [#14565](https://github.com/webdriverio/webdriverio/pull/14565) fix(wdio-utils):fix to support windows path string  ([@mato533](https://github.com/mato533))
  * [#14531](https://github.com/webdriverio/webdriverio/pull/14531) fix(webdriverio): detect Samsung devices as Android in BrowserStack ([@christian-bromann](https://github.com/christian-bromann))
* `wdio-browserstack-service`
  * [#14557](https://github.com/webdriverio/webdriverio/pull/14557) fix for accessibility build error [wdio-browsertstack-service] ([@rounak610](https://github.com/rounak610))
* `webdriverio`
  * [#14549](https://github.com/webdriverio/webdriverio/pull/14549) fix(types): Fix `overwriteCommand` inconsistent typing ([@dprevost-LMI](https://github.com/dprevost-LMI))
* `wdio-local-runner`
  * [#14511](https://github.com/webdriverio/webdriverio/pull/14511) refactor(wdio-local-runner): replace async-exit-hook with exit-hook ([@harsha509](https://github.com/harsha509))
* `wdio-protocols`
  * [#14522](https://github.com/webdriverio/webdriverio/pull/14522) fix(@wdio/protocols): Have `options` of appium terminateApp command optional  ([@dprevost-LMI](https://github.com/dprevost-LMI))

#### :nail_care: Polish
* `wdio-browserstack-service`
  * [#14538](https://github.com/webdriverio/webdriverio/pull/14538) Added support for running accessibility on Non-browserstack infrastructure ([@Bhargavi-BS](https://github.com/Bhargavi-BS))

#### :memo: Documentation
* Other
  * [#14578](https://github.com/webdriverio/webdriverio/pull/14578) fix: Updates exclude docs. ([@damencho](https://github.com/damencho))
  * [#14547](https://github.com/webdriverio/webdriverio/pull/14547) fix(docs) Masking doc glitches + update Appium required version following PR merge ([@dprevost-LMI](https://github.com/dprevost-LMI))
* `wdio-appium-service`, `wdio-cli`, `wdio-protocols`, `wdio-types`, `webdriverio`
  * [#14523](https://github.com/webdriverio/webdriverio/pull/14523) fix(docs): update various Appium-related links ([@eglitise](https://github.com/eglitise))

#### :house: Internal
* [#14569](https://github.com/webdriverio/webdriverio/pull/14569) fix(ci): hardening security of GH actions ([@christian-bromann](https://github.com/christian-bromann))

#### Committers: 10
- Aakash Hotchandani ([@AakashHotchandani](https://github.com/AakashHotchandani))
- Christian Bromann ([@christian-bromann](https://github.com/christian-bromann))
- David Prevost ([@dprevost-LMI](https://github.com/dprevost-LMI))
- Edgars Eglītis ([@eglitise](https://github.com/eglitise))
- JustasM ([@JustasMonkev](https://github.com/JustasMonkev))
- Rounak Bhatia ([@rounak610](https://github.com/rounak610))
- Sri Harsha ([@harsha509](https://github.com/harsha509))
- [@Bhargavi-BS](https://github.com/Bhargavi-BS)
- [@mato533](https://github.com/mato533)
- Дамян Минков ([@damencho](https://github.com/damencho))


## v9.15.0 (2025-05-30)

#### :rocket: New Feature
* `wdio-logger`, `wdio-runner`, `wdio-types`, `webdriver`, `webdriverio`
  * [#13938](https://github.com/webdriverio/webdriverio/pull/13938) feat(runner+browserstack): Mask sensitive data for Reporters (and more) ([@dprevost-LMI](https://github.com/dprevost-LMI))
* `wdio-protocols`
  * [#14507](https://github.com/webdriverio/webdriverio/pull/14507) feat(protocol): extend Appium protocol ([@eglitise](https://github.com/eglitise))
  * [#14462](https://github.com/webdriverio/webdriverio/pull/14462) feat(protocol): add Chromium log commands to Appium protocol ([@christian-bromann](https://github.com/christian-bromann))

#### :bug: Bug Fix
* `webdriverio`
  * [#14496](https://github.com/webdriverio/webdriverio/pull/14496) fix(webdriverio): write polyfill script as ES3 ([@romainmenke](https://github.com/romainmenke))
  * [#14465](https://github.com/webdriverio/webdriverio/pull/14465) fix(webdriverio): improve typing for execute and executeAsync ([@christian-bromann](https://github.com/christian-bromann))
* `webdriver`
  * [#14491](https://github.com/webdriverio/webdriverio/pull/14491) fix(webdriver): handle large images on screenshot (fix for 14489 bug) ([@nikoslytras](https://github.com/nikoslytras))

#### :nail_care: Polish
* `webdriver`
  * [#14493](https://github.com/webdriverio/webdriverio/pull/14493) Cache the wd request dispatcher ([@dragosMC91](https://github.com/dragosMC91))

#### :memo: Documentation
* `webdriverio`
  * [#14488](https://github.com/webdriverio/webdriverio/pull/14488) docs: improve browser.keys documentation ([@vitmf](https://github.com/vitmf))

#### Committers: 7
- Christian Bromann ([@christian-bromann](https://github.com/christian-bromann))
- David Prevost ([@dprevost-LMI](https://github.com/dprevost-LMI))
- Dragos Campean ([@dragosMC91](https://github.com/dragosMC91))
- Edgars Eglītis ([@eglitise](https://github.com/eglitise))
- Nikos Lytras ([@nikoslytras](https://github.com/nikoslytras))
- Romain Menke ([@romainmenke](https://github.com/romainmenke))
- Vitor de Mello Freitas ([@vitmf](https://github.com/vitmf))


## v9.14.0 (2025-05-15)

#### :rocket: New Feature
* `wdio-protocols`, `webdriver`, `webdriverio`
  * [#14478](https://github.com/webdriverio/webdriverio/pull/14478) feat(protocol): WebDriver Bidi Protocol update ([@christian-bromann](https://github.com/christian-bromann))

#### :bug: Bug Fix
* `wdio-spec-reporter`
  * [#14472](https://github.com/webdriverio/webdriverio/pull/14472) chore(@wdio/spec-reporter): file name print format ([@unickq](https://github.com/unickq))

#### :nail_care: Polish
* `wdio-types`
  * [#14474](https://github.com/webdriverio/webdriverio/pull/14474) add browserstack camera-image-injection to wdio-types capabilities ([@DoreyKiss](https://github.com/DoreyKiss))
* `wdio-browserstack-service`
  * [#14466](https://github.com/webdriverio/webdriverio/pull/14466) Added changes to skip tests for mocha framework for browserstack session ([@pri-gadhiya](https://github.com/pri-gadhiya))

#### :house: Internal
* `wdio-types`
  * [#14481](https://github.com/webdriverio/webdriverio/pull/14481) feat: adding check in normalizeDoc function to make sure readmeArr is of string type ([@Kauanldsbarbosa](https://github.com/Kauanldsbarbosa))

#### Committers: 5
- Christian Bromann ([@christian-bromann](https://github.com/christian-bromann))
- Dory ([@DoreyKiss](https://github.com/DoreyKiss))
- Kauan Barbosa ([@Kauanldsbarbosa](https://github.com/Kauanldsbarbosa))
- Mykyta Chursin ([@unickq](https://github.com/unickq))
- Priyanka Gadhiya ([@pri-gadhiya](https://github.com/pri-gadhiya))


## v9.13.0 (2025-05-12)

#### :eyeglasses: Spec Compliancy
* `wdio-protocols`
  * [#14431](https://github.com/webdriverio/webdriverio/pull/14431) change gridProxyDetails request from GET to POST method ([@ArtMathArt](https://github.com/ArtMathArt))

#### :bug: Bug Fix
* `webdriver`
  * [#14463](https://github.com/webdriverio/webdriverio/pull/14463) fix(webdriver): stop cloning request so `await response.json()` can abort properly ([@dprevost-LMI](https://github.com/dprevost-LMI))
  * [#14437](https://github.com/webdriverio/webdriverio/pull/14437) Fix avoid misleading BiDi connection failure message ([@Rondleysg](https://github.com/Rondleysg))
* `webdriverio`
  * [#14449](https://github.com/webdriverio/webdriverio/pull/14449) fix(bidi-dialog): only dismiss dialogs in active browsing context ([@Rondleysg](https://github.com/Rondleysg))
  * [#14448](https://github.com/webdriverio/webdriverio/pull/14448) fix(bidi-dialog): only accept dialogs in active browsing context ([@Rondleysg](https://github.com/Rondleysg))
* `wdio-utils`
  * [#14427](https://github.com/webdriverio/webdriverio/pull/14427) fix: disable Chrome's password manager leak detection as it can block test execution ([@erwinheitzman](https://github.com/erwinheitzman))
* `wdio-junit-reporter`
  * [#14422](https://github.com/webdriverio/webdriverio/pull/14422) Add suite and test field of skipped test to xml report ([@ccharnkij](https://github.com/ccharnkij))

#### :nail_care: Polish
* `wdio-allure-reporter`, `wdio-concise-reporter`, `wdio-reporter`, `wdio-spec-reporter`
  * [#14454](https://github.com/webdriverio/webdriverio/pull/14454) feat(reporter): add browserName function and use where required ([@Delta456](https://github.com/Delta456))
* `wdio-browserstack-service`
  * [#14438](https://github.com/webdriverio/webdriverio/pull/14438) Auto enable accessibility [v9] ([@rounak610](https://github.com/rounak610))

#### :memo: Documentation
* Other
  * [#14467](https://github.com/webdriverio/webdriverio/pull/14467) Update method-options.md ([@wswebcreation](https://github.com/wswebcreation))
  * [#14451](https://github.com/webdriverio/webdriverio/pull/14451) Update BoilerplateProjects.md ([@amiya-pattnaik](https://github.com/amiya-pattnaik))
  * [#14452](https://github.com/webdriverio/webdriverio/pull/14452) Fix: button alignment, update Twitter icon to X,. feat: add version dropdown ([@Kauanldsbarbosa](https://github.com/Kauanldsbarbosa))
  * [#14442](https://github.com/webdriverio/webdriverio/pull/14442) feature: contributor components in the index ([@Kauanldsbarbosa](https://github.com/Kauanldsbarbosa))
* `wdio-types`
  * [#14435](https://github.com/webdriverio/webdriverio/pull/14435) docs: fix typo ([@fetsorn](https://github.com/fetsorn))
* `webdriverio`
  * [#14424](https://github.com/webdriverio/webdriverio/pull/14424) chore: update mobile docs ([@wswebcreation](https://github.com/wswebcreation))

#### :house: Internal
* [#14464](https://github.com/webdriverio/webdriverio/pull/14464) chore: reenable headless/test.e2e.ts tests ([@dprevost-LMI](https://github.com/dprevost-LMI))

#### Committers: 12
- Amiya Pattanaik ([@amiya-pattnaik](https://github.com/amiya-pattnaik))
- Artem Sukhinin ([@ArtMathArt](https://github.com/ArtMathArt))
- Chanatan Charnkijtawarush ([@ccharnkij](https://github.com/ccharnkij))
- Christian Bromann ([@christian-bromann](https://github.com/christian-bromann))
- David Prevost ([@dprevost-LMI](https://github.com/dprevost-LMI))
- Erwin Heitzman ([@erwinheitzman](https://github.com/erwinheitzman))
- Kauan Barbosa ([@Kauanldsbarbosa](https://github.com/Kauanldsbarbosa))
- Rondley Gregório ([@Rondleysg](https://github.com/Rondleysg))
- Rounak Bhatia ([@rounak610](https://github.com/rounak610))
- Swastik Baranwal ([@Delta456](https://github.com/Delta456))
- Wim Selles ([@wswebcreation](https://github.com/wswebcreation))
- [@fetsorn](https://github.com/fetsorn)


## v9.12.7 (2025-04-21)

#### :bug: Bug Fix
* `webdriverio`
  * [#14413](https://github.com/webdriverio/webdriverio/pull/14413) Returns full body for mock response ([@ccharnkij](https://github.com/ccharnkij))

#### Committers: 2
- Chanatan Charnkijtawarush ([@ccharnkij](https://github.com/ccharnkij))
- Wim Selles ([@wswebcreation](https://github.com/wswebcreation))


## v9.12.6 (2025-04-17)

#### :rocket: New Feature
* `webdriver`
  * [14350](https://github.com/webdriverio/webdriverio/pull/14350) feat: introduce defineConfig function to create a typed configuration object ([@erwinheitzman](https://github.com/erwinheitzman))

#### :bug: Bug Fix
* `wdio-utils`
  * [#14417](https://github.com/webdriverio/webdriverio/pull/14417) Fix Windows Automation on WebDriverIO V9 ([@samuelfreiberg](https://github.com/samuelfreiberg))
  * [#14412](https://github.com/webdriverio/webdriverio/pull/14412) Address skipping tests for mocha and jasmine in aftertest ([@ccharnkij](https://github.com/ccharnkij))

#### :nail_care: Polish
* `webdriverio`
  * [#14398](https://github.com/webdriverio/webdriverio/pull/14398) catching error from addPreloadScript ([@ccharnkij](https://github.com/ccharnkij))
* `wdio-browserstack-service`
  * [#14410](https://github.com/webdriverio/webdriverio/pull/14410) fix(@wdio/browserstack-service): node fetch() failure over HTTPS_PROXY=<proxy_url> setup ([@mitya555](https://github.com/mitya555))
* `@wdio/config`
  * [14351](https://github.com/webdriverio/webdriverio/pull/14351) polish(@wdio/config): decrease waitforInterval from 500 to 100 to improve execution speed ([@erwinheitzman](https://github.com/erwinheitzman)) 

#### Committers: 4
- Chanatan Charnkijtawarush ([@ccharnkij](https://github.com/ccharnkij))
- Dmitriy Mukhin ([@mitya555](https://github.com/mitya555))
- Erwin Heitzman ([@erwinheitzman](https://github.com/erwinheitzman))
- Samuel Freiberg ([@samuelfreiberg](https://github.com/samuelfreiberg))


## v9.12.5 (2025-04-11)

#### :eyeglasses: Spec Compliancy
* `wdio-protocols`
  * [#14379](https://github.com/webdriverio/webdriverio/pull/14379) feat(@wdio/protocols): Add "options" parameter to "terminateApp" command ([@Nyaran](https://github.com/Nyaran))

#### :bug: Bug Fix
* `webdriverio`
  * [#14406](https://github.com/webdriverio/webdriverio/pull/14406) fix(interception): Return raw non-binary responses without metadata wrapper ([@Norva-bugged](https://github.com/Norva-bugged))
  * [#14401](https://github.com/webdriverio/webdriverio/pull/14401) fix(#14368): desync puppeteer-core peer-dep version ([@Badisi](https://github.com/Badisi))
  * [#14402](https://github.com/webdriverio/webdriverio/pull/14402) fix: unexpected token '?' on older browsers ([@will-stone](https://github.com/will-stone))
  * [#14403](https://github.com/webdriverio/webdriverio/pull/14403) fix(element): improve checkVisibility fallback handling in element.isDisplayed ([@paymand](https://github.com/paymand))
* `webdriver`
  * [#14391](https://github.com/webdriverio/webdriverio/pull/14391) fix(webdriver): undici fetch() failure with HTTPS_PROXY=<proxy_url> setup ([@mitya555](https://github.com/mitya555))
* `wdio-browserstack-service`
  * [#14393](https://github.com/webdriverio/webdriverio/pull/14393) fix: Failed hook reporting on observability ([@sauravdas1997](https://github.com/sauravdas1997))

#### :nail_care: Polish
* `wdio-utils`
  * [#14392](https://github.com/webdriverio/webdriverio/pull/14392) fix(utils): fix not to judged as screenshot the arg of switch* ([@mato533](https://github.com/mato533))
* `wdio-browserstack-service`
  * [#14383](https://github.com/webdriverio/webdriverio/pull/14383) chore: ignore error handling for command wrapping ([@sauravdas1997](https://github.com/sauravdas1997))

#### :memo: Documentation
* `webdriverio`
  * [#14387](https://github.com/webdriverio/webdriverio/pull/14387) docs: fixing deprecated tag display and returns ([@Rondleysg](https://github.com/Rondleysg))

#### Committers: 10
- Avron Souto ([@Norva-bugged](https://github.com/Norva-bugged))
- Christian Bromann ([@christian-bromann](https://github.com/christian-bromann))
- Dmitriy Mukhin ([@mitya555](https://github.com/mitya555))
- Luis ([@Nyaran](https://github.com/Nyaran))
- Payman Delshad ([@paymand](https://github.com/paymand))
- Rondley Gregório ([@Rondleysg](https://github.com/Rondleysg))
- Will Stone ([@will-stone](https://github.com/will-stone))
- [@Badisi](https://github.com/Badisi)
- [@mato533](https://github.com/mato533)
- [@sauravdas1997](https://github.com/sauravdas1997)


## v9.12.4 (2025-04-05)

#### :bug: Bug Fix
* `webdriver`
  * [#14376](https://github.com/webdriverio/webdriverio/pull/14376) fix(webdriver): add timeout-related configurable options to ProxyAgent ([@mitya555](https://github.com/mitya555))

#### :nail_care: Polish
* `wdio-browserstack-service`
  * [#14373](https://github.com/webdriverio/webdriverio/pull/14373) refactor: Avoid making extra calls for eTag ([@sauravdas1997](https://github.com/sauravdas1997))

#### :memo: Documentation
* `webdriverio`
  * [#14369](https://github.com/webdriverio/webdriverio/pull/14369) Migrate documentation parsing to comment-parser ([@Rondleysg](https://github.com/Rondleysg))
* Other
  * [#14366](https://github.com/webdriverio/webdriverio/pull/14366) [docs]: fix reference links ([@navin772](https://github.com/navin772))

#### :house: Internal
* `webdriverio`
  * [#14361](https://github.com/webdriverio/webdriverio/pull/14361) fix(webdriverio): fix order of execution in session polyfill ([@erwinheitzman](https://github.com/erwinheitzman))

#### Committers: 5
- Dmitriy Mukhin ([@mitya555](https://github.com/mitya555))
- Erwin Heitzman ([@erwinheitzman](https://github.com/erwinheitzman))
- Navin Chandra ([@navin772](https://github.com/navin772))
- Rondley Gregório ([@Rondleysg](https://github.com/Rondleysg))
- [@sauravdas1997](https://github.com/sauravdas1997)


## v9.12.3 (2025-04-03)

#### :bug: Bug Fix
* `webdriverio`
  * [#14360](https://github.com/webdriverio/webdriverio/pull/14360) fix(interception): Properly handle binary response data in WebDriverInterception ([@Norva-bugged](https://github.com/Norva-bugged))
  * [#14338](https://github.com/webdriverio/webdriverio/pull/14338) fix: Fixes isDisplayed to always use default params for checkVisibility. ([@damencho](https://github.com/damencho))
* Other
  * [#14341](https://github.com/webdriverio/webdriverio/pull/14341) SDK-2064 A11y-Platform-Level-Support ([@xxshubhamxx](https://github.com/xxshubhamxx))

#### :memo: Documentation
* [#14357](https://github.com/webdriverio/webdriverio/pull/14357) fix(docs): resolving broken sumologic reporter link ([@rbronz](https://github.com/rbronz))
* [#14353](https://github.com/webdriverio/webdriverio/pull/14353) fix broken link in docs. Closes [#14348](https://github.com/webdriverio/webdriverio/issues/14348) ([@harsha509](https://github.com/harsha509))

#### :house: Internal
* `wdio-allure-reporter`, `wdio-browser-runner`, `wdio-browserstack-service`, `wdio-cli`, `wdio-config`, `wdio-cucumber-framework`, `wdio-firefox-profile-service`, `wdio-jasmine-framework`, `wdio-lighthouse-service`, `wdio-mocha-framework`, `wdio-protocols`, `wdio-runner`, `wdio-types`, `wdio-utils`, `webdriver`, `webdriverio`
  * [#14363](https://github.com/webdriverio/webdriverio/pull/14363) chore: bump @wdio/eslint and format ([@alcpereira](https://github.com/alcpereira))

#### Committers: 8
- Avron Souto ([@Norva-bugged](https://github.com/Norva-bugged))
- Erwin Heitzman ([@erwinheitzman](https://github.com/erwinheitzman))
- Shubham Garg ([@xxshubhamxx](https://github.com/xxshubhamxx))
- Sri Harsha ([@harsha509](https://github.com/harsha509))
- [@alcpereira](https://github.com/alcpereira)
- [@fetsorn](https://github.com/fetsorn)
- [@rbronz](https://github.com/rbronz)
- Дамян Минков ([@damencho](https://github.com/damencho))


## v9.12.2 (2025-03-27)

#### :rocket: New Feature
* `webdriver`
  * [#14304](https://github.com/webdriverio/webdriverio/pull/14304) feat(webdriver): support WebSocket options at the BiDi connection ([@mato533](https://github.com/mato533))

#### :bug: Bug Fix
* `webdriver`
  * [#14336](https://github.com/webdriverio/webdriverio/pull/14336) fix(webdriverio): try/catch dns lookup ([@christian-bromann](https://github.com/christian-bromann))
* `webdriverio`
  * [#14321](https://github.com/webdriverio/webdriverio/pull/14321) fix: android deepLink using package instead of packageName ([@fabioatcorreia](https://github.com/fabioatcorreia))
* `wdio-utils`
  * [#14311](https://github.com/webdriverio/webdriverio/pull/14311) Reduce wait port retry interval ([@dragosMC91](https://github.com/dragosMC91))
* `wdio-browserstack-service`
  * [#14280](https://github.com/webdriverio/webdriverio/pull/14280) Bug Fix: missing Platform version on BrowserStack Observability ([@AdityaHirapara](https://github.com/AdityaHirapara))

#### :nail_care: Polish
* `wdio-browserstack-service`
  * [#14332](https://github.com/webdriverio/webdriverio/pull/14332) SDK-2064 A11y-Platform-Level-Support ([@xxshubhamxx](https://github.com/xxshubhamxx))
  * [#14312](https://github.com/webdriverio/webdriverio/pull/14312) Percy binary update ([@sauravdas1997](https://github.com/sauravdas1997))

#### :memo: Documentation
* Other
  * [#14335](https://github.com/webdriverio/webdriverio/pull/14335) fix: fix in docs formatter to accept new types ([@Rondleysg](https://github.com/Rondleysg))
  * [#14329](https://github.com/webdriverio/webdriverio/pull/14329) fix(docs): resolving broken sauce connect proxy link ([@rbronz](https://github.com/rbronz))
  * [#14318](https://github.com/webdriverio/webdriverio/pull/14318) docs: boilerplate project added to MD ([@Rondleysg](https://github.com/Rondleysg))
  * [#14320](https://github.com/webdriverio/webdriverio/pull/14320) docs: update docker docs to use official puppeteer image ([@alcpereira](https://github.com/alcpereira))
  * [#14308](https://github.com/webdriverio/webdriverio/pull/14308) fix(docs): resolving broken github actions links ([@Sandi2212](https://github.com/Sandi2212))
* `wdio-cli`, `wdio-protocols`, `wdio-sauce-service`, `wdio-spec-reporter`, `wdio-types`
  * [#14327](https://github.com/webdriverio/webdriverio/pull/14327) docs: fix all references to Sauce Labs docs ([@Rondleysg](https://github.com/Rondleysg))
* `wdio-spec-reporter`
  * [#14306](https://github.com/webdriverio/webdriverio/pull/14306) updated spec reporter readme - sharable links value with valid sauce sharable link ([@vjuturu](https://github.com/vjuturu))

#### Committers: 13
- Aditya Hirapara ([@AdityaHirapara](https://github.com/AdityaHirapara))
- Chanatan Charnkijtawarush ([@ccharnkij](https://github.com/ccharnkij))
- Christian Bromann ([@christian-bromann](https://github.com/christian-bromann))
- Dragos Campean ([@dragosMC91](https://github.com/dragosMC91))
- Fábio Correia ([@fabioatcorreia](https://github.com/fabioatcorreia))
- Rondley Gregório ([@Rondleysg](https://github.com/Rondleysg))
- Shubham Garg ([@xxshubhamxx](https://github.com/xxshubhamxx))
- [@Sandi2212](https://github.com/Sandi2212)
- [@alcpereira](https://github.com/alcpereira)
- [@mato533](https://github.com/mato533)
- [@rbronz](https://github.com/rbronz)
- [@sauravdas1997](https://github.com/sauravdas1997)
- [@vjuturu](https://github.com/vjuturu)


## v9.12.1 (2025-03-20)

#### :bug: Bug Fix
* `webdriverio`
  * [#14288](https://github.com/webdriverio/webdriverio/pull/14288) Fix isClickable auto-scroll ([@dragosMC91](https://github.com/dragosMC91))
  * [#14296](https://github.com/webdriverio/webdriverio/pull/14296) Allow switchWindow with no current window ([@ccharnkij](https://github.com/ccharnkij))
  * [#14298](https://github.com/webdriverio/webdriverio/pull/14298) fix(webdriverio): update listener registration logic of SessionManager ([@mato533](https://github.com/mato533))
  * [#14270](https://github.com/webdriverio/webdriverio/pull/14270) fix(webdriverio): wait for element to exist before executing on it ([@christian-bromann](https://github.com/christian-bromann))
* `wdio-utils`, `webdriver`, `webdriverio`
  * [#14287](https://github.com/webdriverio/webdriverio/pull/14287) fix: support windows/mac apps for isDisplayed ([@wswebcreation](https://github.com/wswebcreation))

#### :nail_care: Polish
* `wdio-cli`
  * [#14294](https://github.com/webdriverio/webdriverio/pull/14294) Add Roku service to default services ([@jcantfell](https://github.com/jcantfell))
  * [#14279](https://github.com/webdriverio/webdriverio/pull/14279) chore(cli): remove unnecessary definition of the variables ([@mato533](https://github.com/mato533))
* `webdriver`
  * [#14278](https://github.com/webdriverio/webdriverio/pull/14278) fix(webdriver): update the registration logic for  abort listener ([@mato533](https://github.com/mato533))
  * [#14274](https://github.com/webdriverio/webdriverio/pull/14274) chore(webdriver): fix typo ([@Delta456](https://github.com/Delta456))
* `wdio-browser-runner`, `webdriver`
  * [#14259](https://github.com/webdriverio/webdriverio/pull/14259) fix: Try to resolve ip addresses if no BiDi connection to the host could be established ([@mykola-mokhnach](https://github.com/mykola-mokhnach))

#### :memo: Documentation
* [#14277](https://github.com/webdriverio/webdriverio/pull/14277) docs: update service-options broken links ([@bimlote](https://github.com/bimlote))
* [#14269](https://github.com/webdriverio/webdriverio/pull/14269) docs: add compareoptions object for visual test docs ([@alcpereira](https://github.com/alcpereira))

#### :house: Internal
* `webdriver`
  * [#14272](https://github.com/webdriverio/webdriverio/pull/14272) chore(webdriver): add unit tests for DNS patch ([@christian-bromann](https://github.com/christian-bromann))

#### Committers: 11
- -bimlote- ([@bimlote](https://github.com/bimlote))
- Chanatan Charnkijtawarush ([@ccharnkij](https://github.com/ccharnkij))
- Christian Bromann ([@christian-bromann](https://github.com/christian-bromann))
- Dragos Campean ([@dragosMC91](https://github.com/dragosMC91))
- Jason Cantfell ([@jcantfell](https://github.com/jcantfell))
- Mykola Mokhnach ([@mykola-mokhnach](https://github.com/mykola-mokhnach))
- Swastik Baranwal ([@Delta456](https://github.com/Delta456))
- Volodymyr Parlah ([@vparlah](https://github.com/vparlah))
- Wim Selles ([@wswebcreation](https://github.com/wswebcreation))
- [@alcpereira](https://github.com/alcpereira)
- [@mato533](https://github.com/mato533)


## v9.12.0 (2025-03-11)

#### :rocket: New Feature
* `webdriverio`
  * [#14267](https://github.com/webdriverio/webdriverio/pull/14267) feat(webdriverio): allow more options for screenshot taking with Bidi ([@christian-bromann](https://github.com/christian-bromann))

#### :nail_care: Polish
* `webdriverio`
  * [#14268](https://github.com/webdriverio/webdriverio/pull/14268) fix(webdriverio): fail implicitly when trying to use Puppeteer with the browser runner ([@christian-bromann](https://github.com/christian-bromann))

#### :memo: Documentation
* Other
  * [#14266](https://github.com/webdriverio/webdriverio/pull/14266) docs: fix waitforfontsloaded position in docs ([@alcpereira](https://github.com/alcpereira))
* `webdriverio`
  * [#14263](https://github.com/webdriverio/webdriverio/pull/14263) docs: mention that Chrome DevTools protocol is not installed by default and what package is required ([@ianrenauld](https://github.com/ianrenauld))

#### Committers: 4
- Christian Bromann ([@christian-bromann](https://github.com/christian-bromann))
- Erwin Heitzman ([@erwinheitzman](https://github.com/erwinheitzman))
- Ian Renauld ([@ianrenauld](https://github.com/ianrenauld))
- [@alcpereira](https://github.com/alcpereira)


## v9.11.0 (2025-03-05)

#### :rocket: New Feature
* `wdio-cucumber-framework`, `wdio-reporter`, `wdio-spec-reporter`
  * [#14234](https://github.com/webdriverio/webdriverio/pull/14234) feat(cucumber): Distinguish Cucumber PENDING status in reporters ([@Norva-bugged](https://github.com/Norva-bugged))

#### :bug: Bug Fix
* `webdriver`, `webdriverio`
  * [#14246](https://github.com/webdriverio/webdriverio/pull/14246) fix(webdriver): abort all operation when session closes ([@christian-bromann](https://github.com/christian-bromann))
* `wdio-browser-runner`
  * [#14250](https://github.com/webdriverio/webdriverio/pull/14250) fix(@wdio/browser-runner): fix resolve of Mocha dependencies ([@christian-bromann](https://github.com/christian-bromann))
* `wdio-cli`, `wdio-config`
  * [#14243](https://github.com/webdriverio/webdriverio/pull/14243) [WDIO9] added wildcards for cli ([@udarrr](https://github.com/udarrr))
  * [#14244](https://github.com/webdriverio/webdriverio/pull/14244) fix(cli): bring back support for glob pattern in filesToWatch ([@christian-bromann](https://github.com/christian-bromann))
* `wdio-cli`
  * [#14229](https://github.com/webdriverio/webdriverio/pull/14229) fix(cli): properly check and find the config file ([@mato533](https://github.com/mato533))

#### :nail_care: Polish
* `wdio-utils`
  * [#14245](https://github.com/webdriverio/webdriverio/pull/14245) fix(@wdio/utils): better detect functions in parameter ([@christian-bromann](https://github.com/christian-bromann))
* `webdriverio`
  * [#14242](https://github.com/webdriverio/webdriverio/pull/14242) fix(webdriverio): don't continue failing context request ([@christian-bromann](https://github.com/christian-bromann))

#### :memo: Documentation
* [#14251](https://github.com/webdriverio/webdriverio/pull/14251) docs: improve typescript example with webdriverio namespace ([@alcpereira](https://github.com/alcpereira))

#### :house: Internal
* [#14215](https://github.com/webdriverio/webdriverio/pull/14215) fix(webdriverio): fix failing e2e tests due to language and timezone differences ([@erwinheitzman](https://github.com/erwinheitzman))

#### Committers: 6
- Avron Souto ([@Norva-bugged](https://github.com/Norva-bugged))
- Christian Bromann ([@christian-bromann](https://github.com/christian-bromann))
- Erwin Heitzman ([@erwinheitzman](https://github.com/erwinheitzman))
- Siarhei Kliushnikau ([@udarrr](https://github.com/udarrr))
- [@alcpereira](https://github.com/alcpereira)
- [@mato533](https://github.com/mato533)


## v9.10.1 (2025-02-25)

#### :bug: Bug Fix
* `wdio-junit-reporter`, `wdio-reporter`, `wdio-runner`, `wdio-spec-reporter`, `wdio-types`, `webdriver`
  * [#14223](https://github.com/webdriverio/webdriverio/pull/14223) fix(@wdio/reporter): propagate failing session creation to report ([@christian-bromann](https://github.com/christian-bromann))
* `wdio-browser-runner`, `wdio-cli`, `wdio-config`, `wdio-runner`, `wdio-utils`, `webdriverio`
  * [#14219](https://github.com/webdriverio/webdriverio/pull/14219) polish: performance improvements and some general code improvements ([@erwinheitzman](https://github.com/erwinheitzman))

#### Committers: 2
- Christian Bromann ([@christian-bromann](https://github.com/christian-bromann))
- Erwin Heitzman ([@erwinheitzman](https://github.com/erwinheitzman))


## v9.10.0 (2025-02-22)

#### :rocket: New Feature
* `webdriverio`
  * [#14212](https://github.com/webdriverio/webdriverio/pull/14212) feat: add deepLink command ([@wswebcreation](https://github.com/wswebcreation))
  * [#14202](https://github.com/webdriverio/webdriverio/pull/14202) feat: add restartApp ([@wswebcreation](https://github.com/wswebcreation))

#### :bug: Bug Fix
* `wdio-sauce-service`
  * [#14205](https://github.com/webdriverio/webdriverio/pull/14205) Fix logFile case for sauce service ([@Nyaran](https://github.com/Nyaran))

#### :nail_care: Polish
* `webdriverio`
  * [#14213](https://github.com/webdriverio/webdriverio/pull/14213) fix(webdriverio): wait for option to become available before clicking ([@christian-bromann](https://github.com/christian-bromann))
* `wdio-sauce-service`
  * [#14209](https://github.com/webdriverio/webdriverio/pull/14209) fix: Remove unused typings file on sauce service ([@Nyaran](https://github.com/Nyaran))
  * [#14207](https://github.com/webdriverio/webdriverio/pull/14207) Remove default values for `tlsPassthroughDomains` on sauce service ([@Nyaran](https://github.com/Nyaran))

#### Committers: 3
- Christian Bromann ([@christian-bromann](https://github.com/christian-bromann))
- Luis ([@Nyaran](https://github.com/Nyaran))
- Wim Selles ([@wswebcreation](https://github.com/wswebcreation))


## v9.9.3 (2025-02-18)

#### :bug: Bug Fix
* `webdriverio`
  * [#14197](https://github.com/webdriverio/webdriverio/pull/14197) fix(webdriverio): listen on browsingContext.fragmentNavigated ([@christian-bromann](https://github.com/christian-bromann))

#### :nail_care: Polish
* `wdio-browserstack-service`
  * [#14163](https://github.com/webdriverio/webdriverio/pull/14163) WDIO-V9 [fixes for consoleLog patch] ([@rounak610](https://github.com/rounak610))

#### Committers: 2
- Christian Bromann ([@christian-bromann](https://github.com/christian-bromann))
- Rounak Bhatia ([@rounak610](https://github.com/rounak610))


## v9.9.2 (2025-02-18)

#### :bug: Bug Fix
* `webdriverio`
  * [#14196](https://github.com/webdriverio/webdriverio/pull/14196) fix(webdriverio): find the right request when loading hash urls ([@christian-bromann](https://github.com/christian-bromann))
  * [#14191](https://github.com/webdriverio/webdriverio/pull/14191) fix: 14084 - displayed method broken after context switching ([@wswebcreation](https://github.com/wswebcreation))
* `wdio-cli`
  * [#14195](https://github.com/webdriverio/webdriverio/pull/14195) fix(cli): properly find ts as default config file ([@christian-bromann](https://github.com/christian-bromann))

#### :memo: Documentation
* `wdio-cli`
  * [#14194](https://github.com/webdriverio/webdriverio/pull/14194) Update-addingreporter ([@aswinchembath](https://github.com/aswinchembath))

#### Committers: 3
- Aswin Chembath ([@aswinchembath](https://github.com/aswinchembath))
- Christian Bromann ([@christian-bromann](https://github.com/christian-bromann))
- Wim Selles ([@wswebcreation](https://github.com/wswebcreation))


## v9.9.1 (2025-02-14)

#### :bug: Bug Fix
* `webdriverio`
  * [#14190](https://github.com/webdriverio/webdriverio/pull/14190) fix(webdriverio): fallback to classic navigate on concurrent request issues ([@christian-bromann](https://github.com/christian-bromann))
  * [#14183](https://github.com/webdriverio/webdriverio/pull/14183) fix(webdriverio): fix initializing session manager after attaching to new session ([@christian-bromann](https://github.com/christian-bromann))
* `wdio-webdriver-mock-service`, `webdriverio`
  * [#14184](https://github.com/webdriverio/webdriverio/pull/14184) fix(webdriverio): populate new elementId after waitForExist call ([@christian-bromann](https://github.com/christian-bromann))

#### :nail_care: Polish
* `eslint-plugin-wdio`
  * [#14188](https://github.com/webdriverio/webdriverio/pull/14188) feat(eslint): Add support for multiple browser instances in eslint rules ([@christian-bromann](https://github.com/christian-bromann))
* `wdio-browser-runner`, `wdio-globals`, `wdio-jasmine-framework`, `wdio-runner`
  * [#14185](https://github.com/webdriverio/webdriverio/pull/14185) Smoke test cucumber snapshot ([@jbblanchet](https://github.com/jbblanchet))

#### Committers: 2
- Christian Bromann ([@christian-bromann](https://github.com/christian-bromann))
- [@jbblanchet](https://github.com/jbblanchet)


## v9.8.0 (2025-02-06)

#### :bug: Bug Fix
* `webdriverio`
  * [#14158](https://github.com/webdriverio/webdriverio/pull/14158) fix(webdriverio): only manage context navigation for desktop ([@christian-bromann](https://github.com/christian-bromann))

#### :nail_care: Polish
* `wdio-sauce-service`, `wdio-spec-reporter`
  * [#14130](https://github.com/webdriverio/webdriverio/pull/14130) Add support for Sauce Connect 5, drop support for Sauce Connect 4 ([@budziam](https://github.com/budziam))
* `wdio-cli`
  * [#14154](https://github.com/webdriverio/webdriverio/pull/14154) for in changed to for of for execArgv ([@udarrr](https://github.com/udarrr))

#### Committers: 3
- Christian Bromann ([@christian-bromann](https://github.com/christian-bromann))
- Michał Budziak ([@budziam](https://github.com/budziam))
- Siarhei Kliushnikau ([@udarrr](https://github.com/udarrr))


## v9.7.3 (2025-02-05)

#### :bug: Bug Fix
* `webdriverio`
  * [#14153](https://github.com/webdriverio/webdriverio/pull/14153) fix(webdriverio): properly run and test switch to frame by function ([@christian-bromann](https://github.com/christian-bromann))
  * [#14128](https://github.com/webdriverio/webdriverio/pull/14128) fix(webdriverio): reset context on navigation events ([@christian-bromann](https://github.com/christian-bromann))

#### :nail_care: Polish
* `wdio-cli`
  * [#14132](https://github.com/webdriverio/webdriverio/pull/14132) Copy capability before onWorkerStart is called ([@mato533](https://github.com/mato533))

#### Committers: 2
- Christian Bromann ([@christian-bromann](https://github.com/christian-bromann))
- [@mato533](https://github.com/mato533)


## v9.7.2 (2025-01-29)

#### :bug: Bug Fix
* `wdio-browserstack-service`
  * [#14054](https://github.com/webdriverio/webdriverio/pull/14054) fix: Handle paths for accessibility ([@sauravdas1997](https://github.com/sauravdas1997))
  * [#14122](https://github.com/webdriverio/webdriverio/pull/14122) fixes in packages/wdio-browserstack-service to support wdio-v9 ([@rounak610](https://github.com/rounak610))

#### :nail_care: Polish
* `wdio-utils`, `webdriverio`
  * [#14024](https://github.com/webdriverio/webdriverio/pull/14024) wdio: implement `.entries()` for `ChainablePromiseArray` ([@Delta456](https://github.com/Delta456))

#### :memo: Documentation
* [#14121](https://github.com/webdriverio/webdriverio/pull/14121) chore: update visual docs ([@wswebcreation](https://github.com/wswebcreation))

#### Committers: 4
- Rounak Bhatia ([@rounak610](https://github.com/rounak610))
- Swastik Baranwal ([@Delta456](https://github.com/Delta456))
- Wim Selles ([@wswebcreation](https://github.com/wswebcreation))
- [@sauravdas1997](https://github.com/sauravdas1997)


## v9.7.1 (2025-01-25)

#### :bug: Bug Fix
* `webdriverio`
  * [#14113](https://github.com/webdriverio/webdriverio/pull/14113) fix(webdriverio): fix isDisplayed call if element is non existant ([@christian-bromann](https://github.com/christian-bromann))

#### :memo: Documentation
* `wdio-cli`
  * [#14111](https://github.com/webdriverio/webdriverio/pull/14111) updating constants and services lists with wdio-roku-service refs ([@jonyet](https://github.com/jonyet))

#### Committers: 2
- Christian Bromann ([@christian-bromann](https://github.com/christian-bromann))
- jonathan terry ([@jonyet](https://github.com/jonyet))


## v9.7.0 (2025-01-24)

#### :bug: Bug Fix
* `webdriverio`
  * [#14110](https://github.com/webdriverio/webdriverio/pull/14110) fix(webdriverio): have the cjs export use the Node environment ([@christian-bromann](https://github.com/christian-bromann))

#### :nail_care: Polish
* `wdio-protocols`, `webdriverio`
  * [#14060](https://github.com/webdriverio/webdriverio/pull/14060) feat: enrich Appium context methods ([@wswebcreation](https://github.com/wswebcreation))

#### Committers: 2
- Christian Bromann ([@christian-bromann](https://github.com/christian-bromann))
- Wim Selles ([@wswebcreation](https://github.com/wswebcreation))


## v9.6.4 (2025-01-24)

#### :nail_care: Polish
* `wdio-utils`
  * [#14106](https://github.com/webdriverio/webdriverio/pull/14106) chore(@wdio/utils): allow to set spawnOpts for Chromedriver as well ([@christian-bromann](https://github.com/christian-bromann))

#### Committers: 1
- Christian Bromann ([@christian-bromann](https://github.com/christian-bromann))


## v9.6.3 (2025-01-23)

#### :bug: Bug Fix
* `wdio-browser-runner`
  * [#14104](https://github.com/webdriverio/webdriverio/pull/14104) fix(@wdio/browser-runner): export mocha source map ([@christian-bromann](https://github.com/christian-bromann))

#### Committers: 1
- Christian Bromann ([@christian-bromann](https://github.com/christian-bromann))


## v9.6.2 (2025-01-23)

#### :bug: Bug Fix
* `wdio-webdriver-mock-service`, `webdriverio`
  * [#14103](https://github.com/webdriverio/webdriverio/pull/14103) fix(webdriverio): double check elements that have a display: contents ([@christian-bromann](https://github.com/christian-bromann))
* `wdio-cli`, `wdio-types`, `webdriverio`
  * [#14101](https://github.com/webdriverio/webdriverio/pull/14101) fix(webdriverio): enable arbitrary automation protocol packages ([@christian-bromann](https://github.com/christian-bromann))
* `wdio-mocha-framework`, `wdio-runner`
  * [#14102](https://github.com/webdriverio/webdriverio/pull/14102) fix(@wdio/runner): make sure there is at least one reporter initiated ([@christian-bromann](https://github.com/christian-bromann))

#### :memo: Documentation
* `webdriver`
  * [#14100](https://github.com/webdriverio/webdriverio/pull/14100) fix: typos on readme ([@shiv-jirwankar](https://github.com/shiv-jirwankar))

#### Committers: 2
- Christian Bromann ([@christian-bromann](https://github.com/christian-bromann))
- Shiv Jirwankar ([@shiv-jirwankar](https://github.com/shiv-jirwankar))


## v9.6.1 (2025-01-23)

#### :bug: Bug Fix
* `webdriverio`
  * [#14097](https://github.com/webdriverio/webdriverio/pull/14097) fix(webdriverio): remove obsolete export ([@christian-bromann](https://github.com/christian-bromann))

#### Committers: 2
- Christian Bromann ([@christian-bromann](https://github.com/christian-bromann))
- Kirill Gavrilov ([@gavvvr](https://github.com/gavvvr))


## v9.6.0 (2025-01-21)

#### :rocket: New Feature
* `wdio-browserstack-service`
  * [#14069](https://github.com/webdriverio/webdriverio/pull/14069) Accessibility Support for Browserstack app automate sessions ([@nishath-bs](https://github.com/nishath-bs))
* `webdriver`, `webdriverio`
  * [#14075](https://github.com/webdriverio/webdriverio/pull/14075) feat(webdriverio): use checkVisibility for display checks ([@christian-bromann](https://github.com/christian-bromann))

#### :bug: Bug Fix
* `webdriverio`
  * [#14070](https://github.com/webdriverio/webdriverio/pull/14070) fix(webdriverio): properly switch context using switchToParentFrame() ([@christian-bromann](https://github.com/christian-bromann))
  * [#14079](https://github.com/webdriverio/webdriverio/pull/14079) fix(webdriverio): allow it to visit chrome pages ([@christian-bromann](https://github.com/christian-bromann))
* `webdriver`, `webdriverio`
  * [#14085](https://github.com/webdriverio/webdriverio/pull/14085) fix(webdriverio): don't initialize session manager for stub ([@christian-bromann](https://github.com/christian-bromann))

#### :nail_care: Polish
* `webdriverio`
  * [#14080](https://github.com/webdriverio/webdriverio/pull/14080) fix(webdriverio): make WebdriverIO load-able in browser environments ([@christian-bromann](https://github.com/christian-bromann))
  * [#14050](https://github.com/webdriverio/webdriverio/pull/14050) fix(webdriverio): handle `closeWindow` for WDIO classic when no window is open ([@navin772](https://github.com/navin772))

#### :memo: Documentation
* Other
  * [#14092](https://github.com/webdriverio/webdriverio/pull/14092) docs(website): fix multiremote link ([@alcpereira](https://github.com/alcpereira))
* `eslint-plugin-wdio`
  * [#14087](https://github.com/webdriverio/webdriverio/pull/14087) docs(eslint-plugin-wdio): fix typo in readme ([@alcpereira](https://github.com/alcpereira))

#### Committers: 4
- Christian Bromann ([@christian-bromann](https://github.com/christian-bromann))
- Mohamed Nishath N ([@nishath-bs](https://github.com/nishath-bs))
- Navin Chandra ([@navin772](https://github.com/navin772))
- [@alcpereira](https://github.com/alcpereira)


## v9.5.7 (2025-01-12)

#### :bug: Bug Fix
* `webdriverio`
  * [#14063](https://github.com/webdriverio/webdriverio/pull/14063) fix(webdriverio): further polyfill improvements ([@christian-bromann](https://github.com/christian-bromann))

#### Committers: 1
- Christian Bromann ([@christian-bromann](https://github.com/christian-bromann))


## v9.5.6 (2025-01-12)

#### :bug: Bug Fix
* `webdriverio`
  * [#14061](https://github.com/webdriverio/webdriverio/pull/14061) fix(webdriverio): register polyfill on all windows ([@christian-bromann](https://github.com/christian-bromann))

#### Committers: 1
- Christian Bromann ([@christian-bromann](https://github.com/christian-bromann))


## v9.5.5 (2025-01-10)

#### :bug: Bug Fix
* `wdio-cli`
  * [#14058](https://github.com/webdriverio/webdriverio/pull/14058) fix(@wdio/cli): initialize launcher also within watcher ([@christian-bromann](https://github.com/christian-bromann))

#### Committers: 1
- Christian Bromann ([@christian-bromann](https://github.com/christian-bromann))


## v9.5.4 (2025-01-10)

#### :bug: Bug Fix
* `webdriverio`
  * [#14056](https://github.com/webdriverio/webdriverio/pull/14056) fix(webdriverio): resolve target element in d&d command ([@christian-bromann](https://github.com/christian-bromann))

#### :nail_care: Polish
* `webdriver`
  * [#14049](https://github.com/webdriverio/webdriverio/pull/14049) chore(webdriver): remove dependency to Node.js in webdriver package ([@christian-bromann](https://github.com/christian-bromann))

#### Committers: 1
- Christian Bromann ([@christian-bromann](https://github.com/christian-bromann))


## v9.5.3 (2025-01-09)

#### :bug: Bug Fix
* `webdriver`, `webdriverio`
  * [#13906](https://github.com/webdriverio/webdriverio/pull/13906) fix(webdriverio): consolidate session manager ([@christian-bromann](https://github.com/christian-bromann))

#### Committers: 1
- Christian Bromann ([@christian-bromann](https://github.com/christian-bromann))


## v9.5.2 (2025-01-09)

#### :bug: Bug Fix
* `webdriverio`
  * [#14025](https://github.com/webdriverio/webdriverio/pull/14025) fix(webdriverio): better handle window switching in webdriver classic ([@navin772](https://github.com/navin772))
  * [#14037](https://github.com/webdriverio/webdriverio/pull/14037) fix(webdriverio): define getProperty return type as 'unknown' ([@christian-bromann](https://github.com/christian-bromann))
* `wdio-testingbot-service`
  * [#14033](https://github.com/webdriverio/webdriverio/pull/14033) Add setAnnotation to TestingBot service ([@jochen-testingbot](https://github.com/jochen-testingbot))
* `wdio-appium-service`
  * [#14032](https://github.com/webdriverio/webdriverio/pull/14032) fix(@wdio/appium-service): start Appium server with multiremote capabilities ([@christian-bromann](https://github.com/christian-bromann))

#### :memo: Documentation
* [#14040](https://github.com/webdriverio/webdriverio/pull/14040) docs: document how to retrive browser logs ([@christian-bromann](https://github.com/christian-bromann))

#### :house: Internal
* [#14026](https://github.com/webdriverio/webdriverio/pull/14026) update pnpm-lock.yaml ([@navin772](https://github.com/navin772))

#### Committers: 3
- Christian Bromann ([@christian-bromann](https://github.com/christian-bromann))
- Jochen ([@jochen-testingbot](https://github.com/jochen-testingbot))
- Navin Chandra ([@navin772](https://github.com/navin772))


## v9.5.1 (2025-01-03)

#### :bug: Bug Fix
* `webdriverio`
  * [#14023](https://github.com/webdriverio/webdriverio/pull/14023) fix: direction and scrollableElement error ([@wswebcreation](https://github.com/wswebcreation))
* `wdio-appium-service`
  * [#13913](https://github.com/webdriverio/webdriverio/pull/13913) chore(appium-service): filter out `Debugger attached` as errorMessage ([@Delta456](https://github.com/Delta456))

#### :nail_care: Polish
* `wdio-appium-service`
  * [#14022](https://github.com/webdriverio/webdriverio/pull/14022) fix: Close appium server onComplete completly ([@saikrishna321](https://github.com/saikrishna321))
* `webdriver`
  * [#14020](https://github.com/webdriverio/webdriverio/pull/14020) fix(webdriver): allow BiDiCore to send declared headers ([@navin772](https://github.com/navin772))

#### Committers: 4
- Navin Chandra ([@navin772](https://github.com/navin772))
- Sai Krishna ([@saikrishna321](https://github.com/saikrishna321))
- Swastik Baranwal ([@Delta456](https://github.com/Delta456))
- Wim Selles ([@wswebcreation](https://github.com/wswebcreation))


## v9.5.0 (2024-12-30)

#### :rocket: New Feature
* `webdriverio`
  * [#14014](https://github.com/webdriverio/webdriverio/pull/14014) feat: add native mobile swipe ([@wswebcreation](https://github.com/wswebcreation))
  * [#14012](https://github.com/webdriverio/webdriverio/pull/14012) Add mobile tap command ([@wswebcreation](https://github.com/wswebcreation))

#### :bug: Bug Fix
* `webdriverio`
  * [#14018](https://github.com/webdriverio/webdriverio/pull/14018) fix(webdriverio): support resolve references from internalId ([@christian-bromann](https://github.com/christian-bromann))
* `wdio-sauce-service`
  * [#14013](https://github.com/webdriverio/webdriverio/pull/14013) fix(@wdio/sauce-service): set unique values for noSslBumpDomains ([@christian-bromann](https://github.com/christian-bromann))
* `wdio-cli`, `wdio-jasmine-framework`, `wdio-types`
  * [#14001](https://github.com/webdriverio/webdriverio/pull/14001) fix(@wdio/cli): adjust default value for specFileRetriesDeferred ([@christian-bromann](https://github.com/christian-bromann))
* `wdio-utils`
  * [#14000](https://github.com/webdriverio/webdriverio/pull/14000) fix(@wdio/utils): detect Appium if 'appium:options' is used ([@christian-bromann](https://github.com/christian-bromann))

#### :nail_care: Polish
* `wdio-types`, `wdio-utils`, `webdriverio`
  * [#14010](https://github.com/webdriverio/webdriverio/pull/14010) Update Appium detection ([@wswebcreation](https://github.com/wswebcreation))

#### Committers: 2
- Christian Bromann ([@christian-bromann](https://github.com/christian-bromann))
- Wim Selles ([@wswebcreation](https://github.com/wswebcreation))


## v9.4.5 (2024-12-19)

#### :nail_care: Polish
* `webdriverio`
  * [#13995](https://github.com/webdriverio/webdriverio/pull/13995) fix: Fixes an error message. ([@damencho](https://github.com/damencho))

#### Committers: 1
- Дамян Минков ([@damencho](https://github.com/damencho))


## v9.4.4 (2024-12-19)

#### :nail_care: Polish
* `wdio-testingbot-service`
  * [#13991](https://github.com/webdriverio/webdriverio/pull/13991) @wdio/testingbot-service: Update TestingBot Tunnel typings: add noCache and noBump ([@jochen-testingbot](https://github.com/jochen-testingbot))

#### :house: Internal
* `eslint-plugin-wdio`, `wdio-allure-reporter`, `wdio-appium-service`, `wdio-browser-runner`, `wdio-browserstack-service`, `wdio-cli`, `wdio-config`, `wdio-cucumber-framework`, `wdio-firefox-profile-service`, `wdio-globals`, `wdio-jasmine-framework`, `wdio-json-reporter`, `wdio-junit-reporter`, `wdio-lighthouse-service`, `wdio-local-runner`, `wdio-logger`, `wdio-mocha-framework`, `wdio-protocols`, `wdio-repl`, `wdio-reporter`, `wdio-runner`, `wdio-sauce-service`, `wdio-shared-store-service`, `wdio-smoke-test-cjs-service`, `wdio-smoke-test-service`, `wdio-spec-reporter`, `wdio-static-server-service`, `wdio-sumologic-reporter`, `wdio-testingbot-service`, `wdio-types`, `wdio-utils`, `wdio-webdriver-mock-service`, `webdriver`, `webdriverio`
  * [#13867](https://github.com/webdriverio/webdriverio/pull/13867) chore: upgrade to Eslint v9 ([@christian-bromann](https://github.com/christian-bromann))

#### Committers: 2
- Christian Bromann ([@christian-bromann](https://github.com/christian-bromann))
- Jochen ([@jochen-testingbot](https://github.com/jochen-testingbot))


## v9.4.3 (2024-12-17)

#### :bug: Bug Fix
* `wdio-cli`, `wdio-config`, `wdio-local-runner`, `webdriver`
  * [#13962](https://github.com/webdriverio/webdriverio/pull/13962) fix(@wdio/cli): propagate node-options to worker env ([@christian-bromann](https://github.com/christian-bromann))
* `wdio-utils`, `webdriver`
  * [#13978](https://github.com/webdriverio/webdriverio/pull/13978) fix(webdriver): enable Bidi commands for Appium sessions ([@christian-bromann](https://github.com/christian-bromann))
* `wdio-types`
  * [#13988](https://github.com/webdriverio/webdriverio/pull/13988) wdio-types: add `platformVersion` field for BrowserStackCapabilities ([@Delta456](https://github.com/Delta456))

#### :nail_care: Polish
* `wdio-utils`
  * [#13983](https://github.com/webdriverio/webdriverio/pull/13983) fix(@wdio/utils): Unset geckodriver when stable is set as browserVersion ([@nextlevelbeard](https://github.com/nextlevelbeard))

#### Committers: 4
- Christian Bromann ([@christian-bromann](https://github.com/christian-bromann))
- Ricardo Barbosa ([@nextlevelbeard](https://github.com/nextlevelbeard))
- Swastik Baranwal ([@Delta456](https://github.com/Delta456))
- [@alphabetkrish](https://github.com/alphabetkrish)


## v9.4.2 (2024-12-12)

#### :bug: Bug Fix
* `wdio-cli`
  * [#13963](https://github.com/webdriverio/webdriverio/pull/13963) Remove unused cli-spinners dependency ([@alexparish](https://github.com/alexparish))
  * [#13944](https://github.com/webdriverio/webdriverio/pull/13944) fix(@wdio/cli): use require to import json file ([@christian-bromann](https://github.com/christian-bromann))
  * [#13932](https://github.com/webdriverio/webdriverio/pull/13932) fix(@wdio/cli): ensure onComplete hooks is executed ([@christian-bromann](https://github.com/christian-bromann))
* `wdio-utils`, `webdriverio`
  * [#13960](https://github.com/webdriverio/webdriverio/pull/13960) fix(webdriverio): support opening file urls ([@christian-bromann](https://github.com/christian-bromann))
* `wdio-utils`
  * [#13949](https://github.com/webdriverio/webdriverio/pull/13949) fix(@wdio/utils): properly detect Appium browser sessions ([@christian-bromann](https://github.com/christian-bromann))
* `wdio-runner`
  * [#13958](https://github.com/webdriverio/webdriverio/pull/13958) fix(@wdio/runner): Continue emitting event on the runner even when a reporter throws an error ([@dprevost-LMI](https://github.com/dprevost-LMI))
* `webdriverio`
  * [#13941](https://github.com/webdriverio/webdriverio/pull/13941) fix(webdriverio): add 'appium:options' when checking for native context ([@ricardorlg](https://github.com/ricardorlg))
* `wdio-allure-reporter`, `webdriver`
  * [#13922](https://github.com/webdriverio/webdriverio/pull/13922) fix: Catch requests failure to trigger the `result` and `onAfterCommand` event ([@dprevost-LMI](https://github.com/dprevost-LMI))

#### :nail_care: Polish
* `wdio-cli`
  * [#13970](https://github.com/webdriverio/webdriverio/pull/13970) fix(@wdio/cli): Serenity/JS supports WebdriverIO 9 ([@jan-molak](https://github.com/jan-molak))
* `wdio-utils`, `webdriverio`
  * [#13950](https://github.com/webdriverio/webdriverio/pull/13950) fix(webdriverio): don't fail if getContext is not supported ([@christian-bromann](https://github.com/christian-bromann))
* `wdio-browserstack-service`, `wdio-types`
  * [#13951](https://github.com/webdriverio/webdriverio/pull/13951) Changes to send SDK instrumentation in capabilities  v9 ([@jainam-bs](https://github.com/jainam-bs))

#### :memo: Documentation
* [#13965](https://github.com/webdriverio/webdriverio/pull/13965) Update Emulation.md - device emulation ([@jochen-testingbot](https://github.com/jochen-testingbot))

#### Committers: 7
- Alex Parish ([@alexparish](https://github.com/alexparish))
- Christian Bromann ([@christian-bromann](https://github.com/christian-bromann))
- David Prevost ([@dprevost-LMI](https://github.com/dprevost-LMI))
- Jainam Shah ([@jainam-bs](https://github.com/jainam-bs))
- Jan Molak ([@jan-molak](https://github.com/jan-molak))
- Jochen ([@jochen-testingbot](https://github.com/jochen-testingbot))
- ricardo larrahondo ([@ricardorlg](https://github.com/ricardorlg))


## v9.4.1 (2024-11-27)

#### :bug: Bug Fix
* `webdriverio`
  * [#13925](https://github.com/webdriverio/webdriverio/pull/13925) fix(webdriverio): support types for sync iteration ([@christian-bromann](https://github.com/christian-bromann))

#### Committers: 1
- Christian Bromann ([@christian-bromann](https://github.com/christian-bromann))


## v9.4.0 (2024-11-26)

#### :rocket: New Feature
* `webdriverio`
  * [#13914](https://github.com/webdriverio/webdriverio/pull/13914) feat: add pinch and zoom ([@wswebcreation](https://github.com/wswebcreation))

#### :bug: Bug Fix
* `webdriver`
  * [#13852](https://github.com/webdriverio/webdriverio/pull/13852) fix(webdriver): use undici for requests in Node.js ([@christian-bromann](https://github.com/christian-bromann))

#### :nail_care: Polish
* `webdriverio`
  * [#13916](https://github.com/webdriverio/webdriverio/pull/13916) feat: Add dragAndDrop for Mobile ([@wswebcreation](https://github.com/wswebcreation))

#### Committers: 2
- Christian Bromann ([@christian-bromann](https://github.com/christian-bromann))
- Wim Selles ([@wswebcreation](https://github.com/wswebcreation))


## v9.3.1 (2024-11-22)

#### :rocket: New Feature
* `webdriver`, `webdriverio`
  * [#13905](https://github.com/webdriverio/webdriverio/pull/13905) feat: add two new mobile flags ([@wswebcreation](https://github.com/wswebcreation))

#### :nail_care: Polish
* `wdio-cucumber-framework`
  * [#13910](https://github.com/webdriverio/webdriverio/pull/13910) chore(@wdio/cucumber-framework): better re-export all Cucumber primitives ([@christian-bromann](https://github.com/christian-bromann))
* `webdriverio`
  * [#13904](https://github.com/webdriverio/webdriverio/pull/13904) propagate addCommand to children for multiremote ([@ccharnkij](https://github.com/ccharnkij))

#### Committers: 3
- Chanatan Charnkijtawarush ([@ccharnkij](https://github.com/ccharnkij))
- Christian Bromann ([@christian-bromann](https://github.com/christian-bromann))
- Wim Selles ([@wswebcreation](https://github.com/wswebcreation))


## v9.3.0 (2024-11-20)

#### :rocket: New Feature
* `webdriverio`
  * [#13895](https://github.com/webdriverio/webdriverio/pull/13895) Add an element `longPress` command ([@wswebcreation](https://github.com/wswebcreation))

#### :bug: Bug Fix
* `webdriver`
  * [#13838](https://github.com/webdriverio/webdriverio/pull/13838) fix(webdriverio): reconnect to bidi on reloadSession ([@christian-bromann](https://github.com/christian-bromann))
  * [#13896](https://github.com/webdriverio/webdriverio/pull/13896) fix(webdriver): make isBidi flag dependent on whether WebdriverIO can connect to the websocket url ([@christian-bromann](https://github.com/christian-bromann))
* `webdriverio`
  * [#13892](https://github.com/webdriverio/webdriverio/pull/13892) fix(webdriverio): better handle context when closing windows ([@christian-bromann](https://github.com/christian-bromann))
* `wdio-cli`
  * [#13902](https://github.com/webdriverio/webdriverio/pull/13902) fix(@wdio/cli): fix typing when creating cucumber projects ([@christian-bromann](https://github.com/christian-bromann))

#### :nail_care: Polish
* `webdriverio`
  * [#13888](https://github.com/webdriverio/webdriverio/pull/13888) feat: add longpress logic ([@wswebcreation](https://github.com/wswebcreation))
  * [#13883](https://github.com/webdriverio/webdriverio/pull/13883) polish(webdriverio): improve error stack of waitUntil command ([@christian-bromann](https://github.com/christian-bromann))

#### :memo: Documentation
* [#13903](https://github.com/webdriverio/webdriverio/pull/13903) chore(docs): add info setting up maxInstances and specs in docs ([@harsha509](https://github.com/harsha509))

#### Committers: 3
- Christian Bromann ([@christian-bromann](https://github.com/christian-bromann))
- Sri Harsha ([@harsha509](https://github.com/harsha509))
- Wim Selles ([@wswebcreation](https://github.com/wswebcreation))


## v9.2.15 (2024-11-14)

#### :nail_care: Polish
* `wdio-runner`
  * [#13878](https://github.com/webdriverio/webdriverio/pull/13878) fix(@wdio/runner): Respect excludes in capabilities in multiremote case. ([@damencho](https://github.com/damencho))

#### Committers: 1
- Дамян Минков ([@damencho](https://github.com/damencho))


## v9.2.14 (2024-11-14)

#### :rocket: New Feature
* `webdriverio`
  * [#13870](https://github.com/webdriverio/webdriverio/pull/13870) feat: enhance scrollIntoView to support native mobile ([@wswebcreation](https://github.com/wswebcreation))

#### :nail_care: Polish
* `wdio-cucumber-framework`, `wdio-reporter`, `wdio-spec-reporter`
  * [#13880](https://github.com/webdriverio/webdriverio/pull/13880) polish(@wdio/reporter): better display retried scenarios ([@christian-bromann](https://github.com/christian-bromann))

#### Committers: 2
- Christian Bromann ([@christian-bromann](https://github.com/christian-bromann))
- Wim Selles ([@wswebcreation](https://github.com/wswebcreation))


## v9.2.12 (2024-11-11)

#### :bug: Bug Fix
* `webdriverio`
  * [#13874](https://github.com/webdriverio/webdriverio/pull/13874) fix(webdriverio): include documentElement when looking up elements without scope ([@christian-bromann](https://github.com/christian-bromann))
  * [#13869](https://github.com/webdriverio/webdriverio/pull/13869) fix(webdriverio): null check for switchFrame ([@christian-bromann](https://github.com/christian-bromann))

#### :nail_care: Polish
* `wdio-sauce-service`
  * [#13872](https://github.com/webdriverio/webdriverio/pull/13872) fix(@wdio/sauce-service): don't rely on vulnerable ip package ([@christian-bromann](https://github.com/christian-bromann))

#### Committers: 1
- Christian Bromann ([@christian-bromann](https://github.com/christian-bromann))


## v9.2.11 (2024-11-07)

#### :bug: Bug Fix
* `webdriverio`
  * [#13863](https://github.com/webdriverio/webdriverio/pull/13863) fix(webdriverio): properly handle unresolved element on `switchFrame` input in non-BIDI scenario ([@gavvvr](https://github.com/gavvvr))
  * [#13857](https://github.com/webdriverio/webdriverio/pull/13857) fix(webdriverio): switchWindow supports exact window handle match ([@jan-molak](https://github.com/jan-molak))
* `wdio-browserstack-service`
  * [#13858](https://github.com/webdriverio/webdriverio/pull/13858) fix: stacktrace for testobservability ([@07souravkunda](https://github.com/07souravkunda))
  * [#13833](https://github.com/webdriverio/webdriverio/pull/13833) Build Unification - WDIO Mocha, Cucumber, Jasmine - Browserstack Test Observability, Accessibility & Percy ([@amaanbs](https://github.com/amaanbs))

#### :nail_care: Polish
* `wdio-browserstack-service`
  * [#13864](https://github.com/webdriverio/webdriverio/pull/13864) Show complete error ([@07souravkunda](https://github.com/07souravkunda))

#### :memo: Documentation
* `eslint-plugin-wdio`
  * [#13866](https://github.com/webdriverio/webdriverio/pull/13866) docs(eslint-plugin-wdio): add example to use Eslint v9 ([@christian-bromann](https://github.com/christian-bromann))
* `wdio-cli`
  * [#13865](https://github.com/webdriverio/webdriverio/pull/13865) docs: various documentation fixes ([@gavvvr](https://github.com/gavvvr))

#### Committers: 6
- Amaan Hakim ([@amaanbs](https://github.com/amaanbs))
- Christian Bromann ([@christian-bromann](https://github.com/christian-bromann))
- Jan Molak ([@jan-molak](https://github.com/jan-molak))
- Kirill Gavrilov ([@gavvvr](https://github.com/gavvvr))
- Sourav Kunda ([@07souravkunda](https://github.com/07souravkunda))
- Wim Selles ([@wswebcreation](https://github.com/wswebcreation))


## v9.2.10 (2024-11-05)

#### :bug: Bug Fix
* `wdio-cli`
  * [#13850](https://github.com/webdriverio/webdriverio/pull/13850) fix(@wdio/cli): improve detection when no capabilities are provided ([@christian-bromann](https://github.com/christian-bromann))

#### :nail_care: Polish
* `wdio-cli`
  * [#13854](https://github.com/webdriverio/webdriverio/pull/13854) fix(@wdio/cli): improve passing framework parameters ([@christian-bromann](https://github.com/christian-bromann))
  * [#13844](https://github.com/webdriverio/webdriverio/pull/13844) Fixing typo during wdio config wizard ([@diemol](https://github.com/diemol))

#### Committers: 2
- Christian Bromann ([@christian-bromann](https://github.com/christian-bromann))
- Diego Molina ([@diemol](https://github.com/diemol))


## v9.2.9 (2024-11-01)

#### :bug: Bug Fix
* `wdio-appium-service`
  * [#13843](https://github.com/webdriverio/webdriverio/pull/13843) fix(@wdio/appium-service): don't transform chromedriver_autodownload arg ([@christian-bromann](https://github.com/christian-bromann))

#### Committers: 1
- Christian Bromann ([@christian-bromann](https://github.com/christian-bromann))


## v9.2.8 (2024-11-01)

#### :bug: Bug Fix
* `webdriverio`
  * [#13837](https://github.com/webdriverio/webdriverio/pull/13837) fix(webdriverio): reset frame context if refresh command is called ([@christian-bromann](https://github.com/christian-bromann))
* `wdio-utils`
  * [#13796](https://github.com/webdriverio/webdriverio/pull/13796) feat(chromedriver): set NODE_OPTIONS empty to allow electron to work ([@Delta456](https://github.com/Delta456))

#### :nail_care: Polish
* `wdio-spec-reporter`
  * [#13842](https://github.com/webdriverio/webdriverio/pull/13842) chore(@wdio/spec-reporter): use base name of app path in prefix ([@christian-bromann](https://github.com/christian-bromann))

#### Committers: 2
- Christian Bromann ([@christian-bromann](https://github.com/christian-bromann))
- Swastik Baranwal ([@Delta456](https://github.com/Delta456))


## v9.2.5 (2024-10-29)

#### :bug: Bug Fix
* `webdriverio`
  * [#13827](https://github.com/webdriverio/webdriverio/pull/13827) fix(webdriverio): disable context manager for mobile ([@christian-bromann](https://github.com/christian-bromann))
* `wdio-cli`
  * [#13825](https://github.com/webdriverio/webdriverio/pull/13825) Fix moduleLoaderFlag ([@jenskuhrjorgensen](https://github.com/jenskuhrjorgensen))

#### Committers: 2
- Christian Bromann ([@christian-bromann](https://github.com/christian-bromann))
- Jens Kuhr Jørgensen ([@jenskuhrjorgensen](https://github.com/jenskuhrjorgensen))


## v9.2.4 (2024-10-28)

#### :bug: Bug Fix
* `webdriverio`
  * [#13814](https://github.com/webdriverio/webdriverio/pull/13814) fix(webdriverio): enhance protocol stub to allow context initialization ([@christian-bromann](https://github.com/christian-bromann))

#### Committers: 1
- Christian Bromann ([@christian-bromann](https://github.com/christian-bromann))


## v9.2.2 (2024-10-28)

#### :bug: Bug Fix
* `wdio-browser-runner`, `wdio-cli`, `wdio-config`, `wdio-local-runner`, `wdio-spec-reporter`, `webdriver`, `webdriverio`
  * [#13781](https://github.com/webdriverio/webdriverio/pull/13781) fix(webdriverio): improve switchFrame behavior ([@christian-bromann](https://github.com/christian-bromann))
* `webdriver`
  * [#13805](https://github.com/webdriverio/webdriverio/pull/13805) fix(webdriver): allow WebdriverIO to handle alerts ([@christian-bromann](https://github.com/christian-bromann))
* `wdio-browser-runner`, `webdriver`
  * [#13782](https://github.com/webdriverio/webdriverio/pull/13782) fix(@wdio/browser-runner): publish Mocha assets as part of package ([@christian-bromann](https://github.com/christian-bromann))
* `webdriverio`
  * [#13798](https://github.com/webdriverio/webdriverio/pull/13798) fix(webdriverio): Misfound elements when using WebDriver BiDi ([@nextlevelbeard](https://github.com/nextlevelbeard))
  * [#13800](https://github.com/webdriverio/webdriverio/pull/13800) reorder shadowroot removal ([@ccharnkij](https://github.com/ccharnkij))
  * [#13772](https://github.com/webdriverio/webdriverio/pull/13772) fix(webdriverio): ensure BiDi browsingContext is updated after switchToWindow ([@harsha509](https://github.com/harsha509))
  * [#13760](https://github.com/webdriverio/webdriverio/pull/13760) Prevent switchWindow from switching on invalid window requested ([@gavvvr](https://github.com/gavvvr))
* `wdio-browserstack-service`
  * [#13773](https://github.com/webdriverio/webdriverio/pull/13773) 🐛 Bug Fix: TypeError: fetch failed ([@kamal-kaur04](https://github.com/kamal-kaur04))
* `wdio-types`, `webdriverio`
  * [#13777](https://github.com/webdriverio/webdriverio/pull/13777) fix(webdriverio): wait for request information to come in ([@christian-bromann](https://github.com/christian-bromann))
* `wdio-cli`
  * [#13768](https://github.com/webdriverio/webdriverio/pull/13768) Fix moduleLoaderFlag ([@jenskuhrjorgensen](https://github.com/jenskuhrjorgensen))

#### :nail_care: Polish
* `wdio-appium-service`
  * [#13804](https://github.com/webdriverio/webdriverio/pull/13804) chore(@wdio/appium-service): log to stdout if no log path is set ([@christian-bromann](https://github.com/christian-bromann))
* `wdio-protocols`
  * [#13806](https://github.com/webdriverio/webdriverio/pull/13806) feat(wdio-protocols): extend BiDi type definitions ([@harsha509](https://github.com/harsha509))
* `webdriverio`
  * [#13793](https://github.com/webdriverio/webdriverio/pull/13793) feat: enhance newWindow function to support 'tab' or 'window' types ([@harsha509](https://github.com/harsha509))

#### :memo: Documentation
* `webdriverio`
  * [#13802](https://github.com/webdriverio/webdriverio/pull/13802) fix(webdriverio): typo in keys description ([@cuvar](https://github.com/cuvar))
  * [#13794](https://github.com/webdriverio/webdriverio/pull/13794) docs(browser.mock): remove outdated parameter comment ([@Delta456](https://github.com/Delta456))
* Other
  * [#13795](https://github.com/webdriverio/webdriverio/pull/13795) rename `attachSession` to `attachToSession` ([@navin772](https://github.com/navin772))
  * [#13797](https://github.com/webdriverio/webdriverio/pull/13797) docs(BACKERS.md): fix LambdaTest logo link ([@Delta456](https://github.com/Delta456))
  * [#13758](https://github.com/webdriverio/webdriverio/pull/13758) docs: Updated examples guide to mention PNPM for setup instead of NPM ([@gavvvr](https://github.com/gavvvr))
  * [#13761](https://github.com/webdriverio/webdriverio/pull/13761) docs: correct links to flowcharts ([@gavvvr](https://github.com/gavvvr))

#### :house: Internal
* [#13792](https://github.com/webdriverio/webdriverio/pull/13792) add missing test:e2e script to package.json ([@harsha509](https://github.com/harsha509))

#### Committers: 11
- Chanatan Charnkijtawarush ([@ccharnkij](https://github.com/ccharnkij))
- Christian Bromann ([@christian-bromann](https://github.com/christian-bromann))
- Jens Kuhr Jørgensen ([@jenskuhrjorgensen](https://github.com/jenskuhrjorgensen))
- Kamalpreet Kaur ([@kamal-kaur04](https://github.com/kamal-kaur04))
- Kirill Gavrilov ([@gavvvr](https://github.com/gavvvr))
- Luca Müller ([@cuvar](https://github.com/cuvar))
- Navin Chandra ([@navin772](https://github.com/navin772))
- Ricardo Barbosa ([@nextlevelbeard](https://github.com/nextlevelbeard))
- Sri Harsha ([@harsha509](https://github.com/harsha509))
- Swastik Baranwal ([@Delta456](https://github.com/Delta456))
- Wim Selles ([@wswebcreation](https://github.com/wswebcreation))


## v9.2.0 (2024-10-12)

#### :house: Internal
* `wdio-runner`
  * [#13756](https://github.com/webdriverio/webdriverio/pull/13756) Remove unused gaze dependency ([@alexparish](https://github.com/alexparish))

#### Committers: 2
- Alex Parish ([@alexparish](https://github.com/alexparish))
- Christian Bromann ([@christian-bromann](https://github.com/christian-bromann))


## v9.1.6 (2024-10-10)

#### :bug: Bug Fix
* `wdio-browser-runner`
  * [#13754](https://github.com/webdriverio/webdriverio/pull/13754) fix(@wdio/browser-runner): use expect v30 beta ([@christian-bromann](https://github.com/christian-bromann))

#### Committers: 1
- Christian Bromann ([@christian-bromann](https://github.com/christian-bromann))


## v9.1.5 (2024-10-10)

#### :bug: Bug Fix
* `webdriver`, `webdriverio`
  * [#13753](https://github.com/webdriverio/webdriverio/pull/13753) fix(webdriverio): selector engine improvements ([@christian-bromann](https://github.com/christian-bromann))

#### Committers: 1
- Christian Bromann ([@christian-bromann](https://github.com/christian-bromann))


## v9.1.4 (2024-10-09)

#### :bug: Bug Fix
* `webdriverio`
  * [#13751](https://github.com/webdriverio/webdriverio/pull/13751) fix(webdriverio): make name polyfill compatible with old browsers ([@mhassan1](https://github.com/mhassan1))

#### Committers: 2
- Marc Hassan ([@mhassan1](https://github.com/mhassan1))
- Wim Selles ([@wswebcreation](https://github.com/wswebcreation))


## v9.1.3 (2024-10-08)

#### :bug: Bug Fix
* `wdio-browser-runner`, `wdio-logger`, `webdriverio`
  * [#13746](https://github.com/webdriverio/webdriverio/pull/13746) fix(webdriverio): make command more compatible with v8 behavior ([@christian-bromann](https://github.com/christian-bromann))
* `webdriverio`
  * [#13731](https://github.com/webdriverio/webdriverio/pull/13731) fix(webdriverio): mark mock as being called even without overwrites ([@christian-bromann](https://github.com/christian-bromann))
  * [#13695](https://github.com/webdriverio/webdriverio/pull/13695) fix(webdriverio): apply script polyfills also for classic sessions ([@christian-bromann](https://github.com/christian-bromann))
  * [#13730](https://github.com/webdriverio/webdriverio/pull/13730) fix(webdriverio): remove default params in actions ([@lacell75](https://github.com/lacell75))
  * [#13694](https://github.com/webdriverio/webdriverio/pull/13694) Allow transformation from classic tag name selector to BiDi ([@danielhjacobs](https://github.com/danielhjacobs))
* `wdio-sauce-service`, `wdio-spec-reporter`
  * [#13701](https://github.com/webdriverio/webdriverio/pull/13701) fix(@wdio/sauce-service): fix setting annotations ([@christian-bromann](https://github.com/christian-bromann))

#### :nail_care: Polish
* `webdriverio`
  * [#13744](https://github.com/webdriverio/webdriverio/pull/13744) chore(webdriverio): provide a better error message if no debuggerAddress is available ([@christian-bromann](https://github.com/christian-bromann))
* `webdriver`
  * [#13736](https://github.com/webdriverio/webdriverio/pull/13736) chore(webdriver): add exponential backoff to request retries ([@romainmenke](https://github.com/romainmenke))

#### :house: Internal
* `wdio-browser-runner`
  * [#13720](https://github.com/webdriverio/webdriverio/pull/13720) chore(deps): bump the minor-deps-updates-main group with 4 updates ([@dependabot[bot]](https://github.com/apps/dependabot))
* Other
  * [#13717](https://github.com/webdriverio/webdriverio/pull/13717) fix(ci) group dependabot PRs by version type ([@BorisOsipov](https://github.com/BorisOsipov))

#### Committers: 5
- Boris Osipov ([@BorisOsipov](https://github.com/BorisOsipov))
- Christian Bromann ([@christian-bromann](https://github.com/christian-bromann))
- Daniel Jacobs ([@danielhjacobs](https://github.com/danielhjacobs))
- Fabien CELLIER ([@lacell75](https://github.com/lacell75))
- Romain Menke ([@romainmenke](https://github.com/romainmenke))


## v9.1.2 (2024-09-28)

#### :bug: Bug Fix
* `webdriverio`
  * [#13669](https://github.com/webdriverio/webdriverio/pull/13669) fix(webdriverio): fix execute command when passing in a string ([@christian-bromann](https://github.com/christian-bromann))
  * [#13668](https://github.com/webdriverio/webdriverio/pull/13668) fix(webdriverio): fix mock filtering ([@christian-bromann](https://github.com/christian-bromann))
* `wdio-utils`
  * [#13665](https://github.com/webdriverio/webdriverio/pull/13665) Reject promise if test is skipped via async method ([@sebastian-sauer](https://github.com/sebastian-sauer))

#### :nail_care: Polish
* `wdio-types`, `webdriver`
  * [#13667](https://github.com/webdriverio/webdriverio/pull/13667) chore(webdriver): refactor request/response error handling ([@christian-bromann](https://github.com/christian-bromann))
* `wdio-cli`, `wdio-sauce-service`, `wdio-spec-reporter`, `wdio-types`, `webdriverio`
  * [#13666](https://github.com/webdriverio/webdriverio/pull/13666) Removing APAC region ([@diemol](https://github.com/diemol))

#### Committers: 3
- Christian Bromann ([@christian-bromann](https://github.com/christian-bromann))
- Diego Molina ([@diemol](https://github.com/diemol))
- [@sebastian-sauer](https://github.com/sebastian-sauer)


## v9.1.1 (2024-09-26)

#### :bug: Bug Fix
* `webdriver`
  * [#13660](https://github.com/webdriverio/webdriverio/pull/13660) fix(webdriver): also retry on various error codes ([@christian-bromann](https://github.com/christian-bromann))
* `webdriverio`
  * [#13659](https://github.com/webdriverio/webdriverio/pull/13659) fix(webdriverio): better handle context switches ([@christian-bromann](https://github.com/christian-bromann))
  * [#13657](https://github.com/webdriverio/webdriverio/pull/13657) fix(webdriverio): recognise shadow tree after context reload ([@christian-bromann](https://github.com/christian-bromann))
* `wdio-junit-reporter`
  * [#13650](https://github.com/webdriverio/webdriverio/pull/13650) [junit-reporter] compare files ignoring case on win32 ([@sebastian-sauer](https://github.com/sebastian-sauer))

#### :nail_care: Polish
* `wdio-local-runner`
  * [#13655](https://github.com/webdriverio/webdriverio/pull/13655) chore: improve log formatting for args ([@alcpereira](https://github.com/alcpereira))

#### :memo: Documentation
* [#13653](https://github.com/webdriverio/webdriverio/pull/13653) fix(build): website build issue on windows ([@amardeep2006](https://github.com/amardeep2006))

#### Committers: 4
- Amar Deep Singh ([@amardeep2006](https://github.com/amardeep2006))
- Christian Bromann ([@christian-bromann](https://github.com/christian-bromann))
- [@alcpereira](https://github.com/alcpereira)
- [@sebastian-sauer](https://github.com/sebastian-sauer)


## v9.1.0 (2024-09-24)

#### :rocket: New Feature
* `wdio-cucumber-framework`
  * [#13616](https://github.com/webdriverio/webdriverio/pull/13616) Add file to cucumber options ([@ccharnkij](https://github.com/ccharnkij))
* `wdio-junit-reporter`
  * [#13604](https://github.com/webdriverio/webdriverio/pull/13604) [junit-reporter]: Add function to add additional properties to testcases ([@sebastian-sauer](https://github.com/sebastian-sauer))
  * [#13526](https://github.com/webdriverio/webdriverio/pull/13526) [junit-reporter] Add option to include nodejs console log in junit report ([@sebastian-sauer](https://github.com/sebastian-sauer))

#### :bug: Bug Fix
* `wdio-webdriver-mock-service`, `webdriver`
  * [#13649](https://github.com/webdriverio/webdriverio/pull/13649) fix(webdriver): restore request retries ([@christian-bromann](https://github.com/christian-bromann))
* `webdriverio`
  * [#13625](https://github.com/webdriverio/webdriverio/pull/13625) Refetches element on bidi context change ([@ccharnkij](https://github.com/ccharnkij))
  * [#13523](https://github.com/webdriverio/webdriverio/pull/13523) Fix  customElement wrapper for custom elements which don't define connectedCallback or disconnectedCallback ([@swendlandt](https://github.com/swendlandt))
  * [#13520](https://github.com/webdriverio/webdriverio/pull/13520) fix the second deepselector call ([@lacell75](https://github.com/lacell75))
* `wdio-cucumber-framework`
  * [#13564](https://github.com/webdriverio/webdriverio/pull/13564) fix(wdio-cucumber-framework): filter cucumberFeaturesWithLineNumbers ([@johnp](https://github.com/johnp))
* `wdio-browser-runner`
  * [#13605](https://github.com/webdriverio/webdriverio/pull/13605) fix(@wdio/cli): fix type for config when generating a project ([@christian-bromann](https://github.com/christian-bromann))
* `wdio-cli`
  * [#13606](https://github.com/webdriverio/webdriverio/pull/13606) fix ci by removing unexpected ts-expect-error statements ([@sebastian-sauer](https://github.com/sebastian-sauer))
  * [#13603](https://github.com/webdriverio/webdriverio/pull/13603) fix(@wdio/cli): fix type for config when generating a project ([@christian-bromann](https://github.com/christian-bromann))
  * [#13566](https://github.com/webdriverio/webdriverio/pull/13566) fix(@wdio/cli): cucumber generated config spec path ([@alcpereira](https://github.com/alcpereira))
  * [#13568](https://github.com/webdriverio/webdriverio/pull/13568) fix(@wdio/cli): package manager detection improvements ([@alcpereira](https://github.com/alcpereira))
  * [#13557](https://github.com/webdriverio/webdriverio/pull/13557) fix(#11999): regression with Jasmine types ([@Badisi](https://github.com/Badisi))
* `wdio-types`
  * [#13567](https://github.com/webdriverio/webdriverio/pull/13567) fix(@wdio/types): make 'moz:debuggerAddress' a string or boolean ([@christian-bromann](https://github.com/christian-bromann))

#### :nail_care: Polish
* `wdio-utils`, `webdriver`
  * [#13648](https://github.com/webdriverio/webdriverio/pull/13648) fix(@wdio/utils): disable Bidi for Appium sessions ([@christian-bromann](https://github.com/christian-bromann))
* `wdio-appium-service`, `wdio-sauce-service`, `wdio-testingbot-service`, `wdio-utils`, `webdriver`, `webdriverio`
  * [#13622](https://github.com/webdriverio/webdriverio/pull/13622) fix(webdriverio): don't send `desiredCapabilities` anymore when initializing a session ([@christian-bromann](https://github.com/christian-bromann))
* `wdio-spec-reporter`, `wdio-types`, `webdriverio`
  * [#13612](https://github.com/webdriverio/webdriverio/pull/13612) Removing us-east-1 region ([@diemol](https://github.com/diemol))
* `wdio-junit-reporter`
  * [#13613](https://github.com/webdriverio/webdriverio/pull/13613) feat(@wdio/junit-reporter): provide CJS export ([@christian-bromann](https://github.com/christian-bromann))
* `wdio-browserstack-service`
  * [#13571](https://github.com/webdriverio/webdriverio/pull/13571) v9: Auto Enable App Percy for App Automate ([@akanksha1909](https://github.com/akanksha1909))

#### :memo: Documentation
* [#13627](https://github.com/webdriverio/webdriverio/pull/13627) docs(integration): added selenium grid integration docs ([@amardeep2006](https://github.com/amardeep2006))
* [#13565](https://github.com/webdriverio/webdriverio/pull/13565) docs: fix bun create tab on gettingstarted ([@alcpereira](https://github.com/alcpereira))
* [#13549](https://github.com/webdriverio/webdriverio/pull/13549) docs: missing async in timeout docs ([@yusufcankaya](https://github.com/yusufcankaya))
* [#13527](https://github.com/webdriverio/webdriverio/pull/13527) docs(watch-mode): update running instructions ([@tech-dm-klymenko](https://github.com/tech-dm-klymenko))

#### Committers: 13
- Akanksha singh ([@akanksha1909](https://github.com/akanksha1909))
- Amar Deep Singh ([@amardeep2006](https://github.com/amardeep2006))
- Chanatan Charnkijtawarush ([@ccharnkij](https://github.com/ccharnkij))
- Christian Bromann ([@christian-bromann](https://github.com/christian-bromann))
- Diego Molina ([@diemol](https://github.com/diemol))
- Dmytro Klymenko ([@tech-dm-klymenko](https://github.com/tech-dm-klymenko))
- Fabien CELLIER ([@lacell75](https://github.com/lacell75))
- Johannes Pfrang ([@johnp](https://github.com/johnp))
- Yuka ([@yusufcankaya](https://github.com/yusufcankaya))
- [@Badisi](https://github.com/Badisi)
- [@alcpereira](https://github.com/alcpereira)
- [@sebastian-sauer](https://github.com/sebastian-sauer)
- [@swendlandt](https://github.com/swendlandt)


## v9.0.8 (2024-09-05)

#### :rocket: New Feature
* `wdio-protocols`, `webdriverio`
  * [#13481](https://github.com/webdriverio/webdriverio/pull/13481) feat(webdriverio): set cookies via Bidi if supported ([@christian-bromann](https://github.com/christian-bromann))

#### :bug: Bug Fix
* `webdriverio`
  * [#13470](https://github.com/webdriverio/webdriverio/pull/13470) fix(webdriverio): fix script execution ([@christian-bromann](https://github.com/christian-bromann))
* Other
  * [#13478](https://github.com/webdriverio/webdriverio/pull/13478) fix(webdriverio): better detect manually created shadow roots ([@christian-bromann](https://github.com/christian-bromann))
* `eslint-plugin-wdio`, `wdio-allure-reporter`, `wdio-appium-service`, `wdio-browser-runner`, `wdio-browserstack-service`, `wdio-cli`, `wdio-concise-reporter`, `wdio-config`, `wdio-cucumber-framework`, `wdio-dot-reporter`, `wdio-firefox-profile-service`, `wdio-globals`, `wdio-jasmine-framework`, `wdio-junit-reporter`, `wdio-lighthouse-service`, `wdio-local-runner`, `wdio-logger`, `wdio-mocha-framework`, `wdio-repl`, `wdio-reporter`, `wdio-runner`, `wdio-sauce-service`, `wdio-shared-store-service`, `wdio-smoke-test-cjs-service`, `wdio-smoke-test-reporter`, `wdio-smoke-test-service`, `wdio-spec-reporter`, `wdio-static-server-service`, `wdio-sumologic-reporter`, `wdio-testingbot-service`, `wdio-types`, `wdio-utils`, `wdio-webdriver-mock-service`, `webdriver`, `webdriverio`
  * [#13482](https://github.com/webdriverio/webdriverio/pull/13482) fix(core): specify minimum node version to be 18.20.0 or higher ([@christian-bromann](https://github.com/christian-bromann))
* `wdio-browser-runner`
  * [#13489](https://github.com/webdriverio/webdriverio/pull/13489) fix(@wdio/browser-runner): support Firefox using Bidi ([@christian-bromann](https://github.com/christian-bromann))

#### :nail_care: Polish
* `wdio-browserstack-service`
  * [#13437](https://github.com/webdriverio/webdriverio/pull/13437) Browserstack Turboscale Observability Integration ([@amaanbs](https://github.com/amaanbs))

#### :memo: Documentation
* `wdio-shared-store-service`
  * [#13514](https://github.com/webdriverio/webdriverio/pull/13514) Added information on typescript types for wdio-shared-store-service ([@sauterl](https://github.com/sauterl))
* Other
  * [#13486](https://github.com/webdriverio/webdriverio/pull/13486) Fix `addInitScript` example in v9 blog post ([@Mr0grog](https://github.com/Mr0grog))
  * [#13483](https://github.com/webdriverio/webdriverio/pull/13483) docs: small typo in BestPractices.md ([@alcpereira](https://github.com/alcpereira))
  * [#13466](https://github.com/webdriverio/webdriverio/pull/13466) Argos visual testing page ([@gregberge](https://github.com/gregberge))

#### Committers: 8
- Amaan Hakim ([@amaanbs](https://github.com/amaanbs))
- Boris Osipov ([@BorisOsipov](https://github.com/BorisOsipov))
- Christian Bromann ([@christian-bromann](https://github.com/christian-bromann))
- Greg Bergé ([@gregberge](https://github.com/gregberge))
- Loris Sauter ([@sauterl](https://github.com/sauterl))
- Rob Brackett ([@Mr0grog](https://github.com/Mr0grog))
- Wim Selles ([@wswebcreation](https://github.com/wswebcreation))
- [@alcpereira](https://github.com/alcpereira)


## v9.0.7 (2024-08-21)

#### :bug: Bug Fix
* `wdio-spec-reporter`
  * [#13435](https://github.com/webdriverio/webdriverio/pull/13435) fix(@wdio/spec-reporter): recognise appPackage capability in spec reporter ([@christian-bromann](https://github.com/christian-bromann))
* `webdriver`, `webdriverio`
  * [#13434](https://github.com/webdriverio/webdriverio/pull/13434) fix(webdriverio): don't have commands rely on browser global ([@christian-bromann](https://github.com/christian-bromann))

#### Committers: 1
- Christian Bromann ([@christian-bromann](https://github.com/christian-bromann))


## v9.0.6 (2024-08-21)

#### :bug: Bug Fix
* `webdriver`
  * [#13431](https://github.com/webdriverio/webdriverio/pull/13431) fix(webdriver): lowercase browserName when checking whether to opt-in for bidi ([@christian-bromann](https://github.com/christian-bromann))
* `webdriver`, `webdriverio`
  * [#13430](https://github.com/webdriverio/webdriverio/pull/13430) fix(webdriverio): better approach to amend custom component prototype ([@christian-bromann](https://github.com/christian-bromann))
* `wdio-utils`
  * [#13426](https://github.com/webdriverio/webdriverio/pull/13426) fix(@wdio/cli): correctly detect chrome headless shell as chrome #13390 ([@BorisOsipov](https://github.com/BorisOsipov))

#### Committers: 2
- Boris Osipov ([@BorisOsipov](https://github.com/BorisOsipov))
- Christian Bromann ([@christian-bromann](https://github.com/christian-bromann))


## v9.0.5 (2024-08-20)

#### :bug: Bug Fix
* `eslint-plugin-wdio`, `wdio-browser-runner`, `wdio-cli`, `wdio-globals`, `wdio-jasmine-framework`, `wdio-runner`
  * [#13422](https://github.com/webdriverio/webdriverio/pull/13422) fix(website): update expect-webdriverio to latest ([@christian-bromann](https://github.com/christian-bromann))
* `wdio-cli`
  * [#13421](https://github.com/webdriverio/webdriverio/pull/13421) fix(@wdio/cli): preset type should be `null` ([@christian-bromann](https://github.com/christian-bromann))
  * [#13416](https://github.com/webdriverio/webdriverio/pull/13416) fix(webdriverio): issue generating sample project on V9  (#13413) ([@giuseppe-salvatore](https://github.com/giuseppe-salvatore))
* `wdio-utils`, `webdriver`
  * [#13417](https://github.com/webdriverio/webdriverio/pull/13417) fix(webdriver): better type check for webSocketUrl capability ([@christian-bromann](https://github.com/christian-bromann))

#### :nail_care: Polish
* `webdriver`
  * [#13423](https://github.com/webdriverio/webdriverio/pull/13423) polish(webdriver): throw better error message if 'incognito' is used as chrome arg ([@christian-bromann](https://github.com/christian-bromann))

#### :memo: Documentation
* [#13424](https://github.com/webdriverio/webdriverio/pull/13424) fix(docs): remove docs around intercept assertions in jasmine ([@christian-bromann](https://github.com/christian-bromann))

#### Committers: 2
- Christian Bromann ([@christian-bromann](https://github.com/christian-bromann))
- Giuseppe Salvatore ([@giuseppe-salvatore](https://github.com/giuseppe-salvatore))


## v9.0.4 (2024-08-19)

#### :bug: Bug Fix
* `webdriverio`
  * [#13389](https://github.com/webdriverio/webdriverio/pull/13389) fix(webdriverio): execute command when using bidi ([@christian-bromann](https://github.com/christian-bromann))
  * [#13388](https://github.com/webdriverio/webdriverio/pull/13388) fix(webdriverio): update getHTML docs ([@christian-bromann](https://github.com/christian-bromann))
* `wdio-reporter`, `wdio-webdriver-mock-service`
  * [#13219](https://github.com/webdriverio/webdriverio/pull/13219) fix(@wdio/reporter): transform scripts in TestStats (#13209) ([@johnp](https://github.com/johnp))

#### :house: Internal
* `wdio-browser-runner`, `wdio-cucumber-framework`, `wdio-mocha-framework`, `wdio-smoke-test-cjs-service`, `wdio-smoke-test-service`, `wdio-utils`, `webdriverio`
  * [#13385](https://github.com/webdriverio/webdriverio/pull/13385) fix(infra): retry type generation ([@christian-bromann](https://github.com/christian-bromann))
* Other
  * [#13383](https://github.com/webdriverio/webdriverio/pull/13383) feat: pkg.pr.new ([@Aslemammad](https://github.com/Aslemammad))

#### Committers: 3
- Christian Bromann ([@christian-bromann](https://github.com/christian-bromann))
- Johannes Pfrang ([@johnp](https://github.com/johnp))
- Mohammad Bagher Abiyat ([@Aslemammad](https://github.com/Aslemammad))


## v9.0.3 (2024-08-16)

#### :bug: Bug Fix
* `wdio-cli`
  * [#13381](https://github.com/webdriverio/webdriverio/pull/13381) fix(@wdio/cli): fix path for copy templates ([@christian-bromann](https://github.com/christian-bromann))

#### Committers: 1
- Christian Bromann ([@christian-bromann](https://github.com/christian-bromann))


## v9.0.2 (2024-08-16)

#### :bug: Bug Fix
* `wdio-browserstack-service`
  * [#13374](https://github.com/webdriverio/webdriverio/pull/13374) fix(@wdio/browserstack-service): support v9 of WebdriverIO ([@christian-bromann](https://github.com/christian-bromann))

#### Committers: 2
- Christian Bromann ([@christian-bromann](https://github.com/christian-bromann))
- Erwin Heitzman ([@erwinheitzman](https://github.com/erwinheitzman))


## v9.0.1 (2024-08-15)

#### :bug: Bug Fix
* `wdio-browser-runner`, `webdriverio`
  * [#13373](https://github.com/webdriverio/webdriverio/pull/13373) fix(webdriverio): don't allow to pass in empty array for startNodes ([@christian-bromann](https://github.com/christian-bromann))

#### Committers: 1
- Christian Bromann ([@christian-bromann](https://github.com/christian-bromann))


## v9.0.0 (2024-08-15)

#### :boom: Breaking Change
* `wdio-cli`, `wdio-devtools-service`, `wdio-lighthouse-service`, `wdio-utils`, `webdriver`, `webdriverio`
  * [#12300](https://github.com/webdriverio/webdriverio/pull/12300) (@wdio/lighthouse-service): migrate over from devtools service ([@christian-bromann](https://github.com/christian-bromann))
* `wdio-allure-reporter`, `wdio-appium-service`, `wdio-browser-runner`, `wdio-browserstack-service`, `wdio-cli`, `wdio-concise-reporter`, `wdio-config`, `wdio-cucumber-framework`, `wdio-devtools-service`, `wdio-firefox-profile-service`, `wdio-jasmine-framework`, `wdio-json-reporter`, `wdio-junit-reporter`, `wdio-local-runner`, `wdio-mocha-framework`, `wdio-reporter`, `wdio-runner`, `wdio-sauce-service`, `wdio-shared-store-service`, `wdio-spec-reporter`, `wdio-testingbot-service`, `wdio-types`, `wdio-utils`, `wdio-webdriver-mock-service`, `webdriver`, `webdriverio`
  * [#12987](https://github.com/webdriverio/webdriverio/pull/12987) breaking(*): better type definitions for capabilities ([@christian-bromann](https://github.com/christian-bromann))
  * [#11942](https://github.com/webdriverio/webdriverio/pull/11942) breaking(*): V9 migrate from got to fetch ([@tamil777selvan](https://github.com/tamil777selvan))
* `@wdio/protocols`
  * [#12006](https://github.com/webdriverio/webdriverio/pull/12006) breaking(@wdio/protocols): V9 Remove JSONWireProtocol ([@tamil777selvan](https://github.com/tamil777selvan))
* `webdriverio`
  * [#12490](https://github.com/webdriverio/webdriverio/pull/12490) allow getHTML to pierce through Shadow DOM ([@christian-bromann](https://github.com/christian-bromann))

#### :rocket: New Feature
* `webdriverio`
  * [#13258](https://github.com/webdriverio/webdriverio/pull/13258) feat(webdriverio): new command to set viewport ([@christian-bromann](https://github.com/christian-bromann))
  * [#13250](https://github.com/webdriverio/webdriverio/pull/13250) feat(webdriverio): make using preload script easier ([@christian-bromann](https://github.com/christian-bromann))
  * [#13252](https://github.com/webdriverio/webdriverio/pull/13252) feat(webdriverio): support fake timers ([@christian-bromann](https://github.com/christian-bromann))
  * [#13247](https://github.com/webdriverio/webdriverio/pull/13247) feat(webdriverio): dialog handler ([@christian-bromann](https://github.com/christian-bromann))
  * [#13371](https://github.com/webdriverio/webdriverio/pull/13371) feat(webdriverio): implement auto waiting for element to become interactable ([@erwinheitzman](https://github.com/erwinheitzman))
* `wdio-types`, `webdriverio`
  * [#13222](https://github.com/webdriverio/webdriverio/pull/13222) feat(webdriverio): new features for url command ([@christian-bromann](https://github.com/christian-bromann))
* `wdio-browser-runner`
  * [#13212](https://github.com/webdriverio/webdriverio/pull/13212) feat(@wdio/browser-runner): allow to define custom hostname for component tests ([@christian-bromann](https://github.com/christian-bromann))
* `wdio-lighthouse-service`, `wdio-types`, `wdio-utils`, `webdriver`
  * [#13210](https://github.com/webdriverio/webdriverio/pull/13210) feat(webdriver): automatically opt-into WebDriver Bidi ([@christian-bromann](https://github.com/christian-bromann))
* `wdio-protocols`, `wdio-utils`, `webdriver`, `webdriverio`
  * [#12720](https://github.com/webdriverio/webdriverio/pull/12720) feat(webdriverio): deep shadow root piercing ([@christian-bromann](https://github.com/christian-bromann))

#### :bug: Bug Fix
* `wdio-appium-service`
  * [#13151](https://github.com/webdriverio/webdriverio/pull/13151) In @wdio/appium-service, kill entire Appium process tree ([@samuelfreiberg](https://github.com/samuelfreiberg))
* `webdriver`
  * [#13150](https://github.com/webdriverio/webdriverio/pull/13150) fix(webdriver): better error response detection for Safari and FF ([@christian-bromann](https://github.com/christian-bromann))

#### :nail_care: Polish
* `webdriver`
  * [#13214](https://github.com/webdriverio/webdriverio/pull/13214) chore(webdriver): show stack trace for bidi errors ([@christian-bromann](https://github.com/christian-bromann))
* `wdio-cli`, `wdio-config`, `wdio-local-runner`, `wdio-runner`, `wdio-types`, `webdriverio`
  * [#12752](https://github.com/webdriverio/webdriverio/pull/12752) feat: replace `ts-node` with `tsx`, remove autoCompileOpts ([@goosewobbler](https://github.com/goosewobbler))

#### :house: Internal
* [#12779](https://github.com/webdriverio/webdriverio/pull/12779) fix: convert npm to pnpm in gitpod ([@sangcnguyen](https://github.com/sangcnguyen))
* migrate package manager from NPM to pnpm
* [#11493](https://github.com/webdriverio/webdriverio/pull/11942) breaking(*): V9 drop support for Node.js 16 ([@erwinheitzman](https://github.com/erwinheitzman))

#### Committers: 5
- Christian Bromann ([@christian-bromann](https://github.com/christian-bromann))
- Erwin Heitzman ([@erwinheitzman](https://github.com/erwinheitzman))
- Samuel Freiberg ([@samuelfreiberg](https://github.com/samuelfreiberg))
- [@goosewobbler](https://github.com/goosewobbler)
- [@tamil777selvan](https://github.com/tamil777selvan)
