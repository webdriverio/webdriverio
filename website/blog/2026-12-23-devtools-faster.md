---
title: "WebdriverIO DevTools Got Faster"
authors: vishnuv688
---

export const Bars = ({ before, after }) => (
  <span style={{ display: 'flex', flexDirection: 'column', gap: 3, minWidth: 140 }}>
    <span title="Before" style={{ display: 'block', height: 8, width: '100%', borderRadius: 4, background: 'var(--ifm-color-emphasis-300)' }} />
    <span title="After" style={{ display: 'block', height: 8, width: `${Math.max((after / before) * 100, 2)}%`, borderRadius: 4, background: 'var(--ifm-color-primary)' }} />
  </span>
)

Waiting on a debugging tool is the worst kind of waiting: the test already failed, and you just want to see why. Over the last few releases we made WebdriverIO DevTools quicker to show a run, rerun a test and open a trace.

<!-- truncate -->

{/* The UI changes shipping next week go here, above or below the speed section. */}

## At a glance

The grey bar is before, the orange bar is after.

| | Before | After | Change | |
|---|---:|---:|---|---|
| First command shown in the dashboard | 12.6&nbsp;s | 3.8&nbsp;s | **3x&nbsp;faster** | <Bars before={12.6} after={3.8} /> |
| First test worker starts | 2.76&nbsp;s | 0.48&nbsp;s | **5.8x&nbsp;faster** | <Bars before={2.76} after={0.48} /> |
| Dashboard rerun, click to result | up&nbsp;to&nbsp;16.6&nbsp;s | 2.7&nbsp;s | **up&nbsp;to&nbsp;6x&nbsp;faster** | <Bars before={16.6} after={2.7} /> |
| Page load inside a rerun | up&nbsp;to&nbsp;16.5&nbsp;s | 0.3&nbsp;s | **up&nbsp;to&nbsp;55x&nbsp;faster** | <Bars before={16.5} after={0.3} /> |
| Peak memory opening a 23.5&nbsp;MB trace | 263&nbsp;MB | 128&nbsp;MB | **half** | <Bars before={263} after={128} /> |

## What changed

- **Commands show while they run.** A command appears in the Actions list as soon as it starts, not when it finishes.
- **The dashboard opens beside your tests**, instead of the tests waiting for its window.
- **Reruns reuse the browser.** With WebdriverIO and Mocha or Jasmine, a rerun attaches to the browser the spec's last rerun kept open, cache included.
- **The [trace player](/docs/devtools/trace-player) reads lazily:** screenshots and response bodies load only when they are shown.

## Try it

Everything above ships in `@wdio/devtools-service` 11.4.0, `@wdio/selenium-devtools` 2.4.0, `@wdio/nightwatch-devtools` 2.4.0 and `selenium-devtools-py` 0.6.0. Update to those versions or later:

```sh
npm install --save-dev @wdio/devtools-service
npm install --save-dev @wdio/selenium-devtools
npm install --save-dev @wdio/nightwatch-devtools
pip install -U selenium-devtools-py
```

Start from [Getting Started](/docs/devtools/getting-started), and tell us what you find on [GitHub](https://github.com/webdriverio/devtools/issues) or in our [Discord](https://discord.webdriver.io).
