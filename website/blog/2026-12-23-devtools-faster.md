---
title: "WebdriverIO DevTools Got Faster"
authors: vishnuv688
---

Waiting on a debugging tool is the worst kind of waiting: the test already failed, and you just want to see why. Over the last few releases we worked on how quickly WebdriverIO DevTools shows a run, reruns a test and opens a trace.

<!-- truncate -->

{/* The UI changes shipping next week go here, above or below the speed section. */}

## Faster to start, faster to rerun

- **The first command shows up sooner.** A command now appears in the Actions list while it is still running, not only once it finishes. On a slow first page load, the first row now appears after 3.8 s, down from 12.6 s.
- **Tests start sooner.** The dashboard window opens beside your tests instead of before them, so the first test worker starts 0.48 s after the dashboard, down from 2.76 s.
- **Reruns reuse the browser.** With WebdriverIO and Mocha or Jasmine, a dashboard rerun attaches to the browser the spec's last rerun kept open, cache included. A rerun now finishes in about 2.7 s, down from as much as 16.6 s, and the page load inside it takes 0.3 s, down from as much as 16.5 s.

## Lighter traces

- **Smaller trace files.** Each screenshot is now stored once per trace zip, so a WebdriverIO Cucumber run's zip is 33% smaller.
- **Big traces open lighter.** The [trace player](/docs/devtools/trace-player) now reads screenshots and response bodies only when it shows them. Opening a 23.5 MB trace hands the player 0.02 MB up front instead of 34 MB, with half the peak memory, and a real 3.8 MB trace opens in 102 ms, down from 204 ms.

## Try it

Everything above ships in `@wdio/devtools-service` 11.4.0, `@wdio/selenium-devtools` 2.4.0, `@wdio/nightwatch-devtools` 2.4.0 and `selenium-devtools-py` 0.6.0. Update to those versions or later:

```sh
npm install --save-dev @wdio/devtools-service
npm install --save-dev @wdio/selenium-devtools
npm install --save-dev @wdio/nightwatch-devtools
pip install -U selenium-devtools-py
```

Start from [Getting Started](/docs/devtools/getting-started), and tell us what you find on [GitHub](https://github.com/webdriverio/devtools/issues) or in our [Discord](https://discord.webdriver.io).
