---
title: "WebdriverIO DevTools Has a New Look"
authors: vishnuv688
---

import { useEffect, useRef } from 'react'

export const Clip = ({ src, poster, label, width = '100%' }) => {
  const video = useRef(null)
  useEffect(() => {
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
      return
    }
    const seen = new IntersectionObserver(([entry]) => {
      if (entry.isIntersecting) {
        video.current.play().catch(() => {})
      } else {
        video.current.pause()
      }
    }, { threshold: 0.4 })
    seen.observe(video.current)
    return () => seen.disconnect()
  }, [])
  return <video ref={video} src={`/img/devtools/${src}.mp4`} poster={`/img/devtools/${poster}`} aria-label={label} controls loop muted playsInline preload="none" style={{ display: 'block', width: '100%', maxWidth: width, margin: '0 auto 1.5rem', borderRadius: 8 }} />
}

When a test fails you ask three things: which test, what did the page look like, and what went wrong. The old dashboard answered them in three different places. The new one answers them on one screen.

<!-- truncate -->

<Clip src="new-look" poster="new-look-poster.jpg" width="640px" label="The new DevTools in 35 seconds: one screen, each test's actions under it, a trace played back, and two runs compared" />

Your tests are on the left, the page they drive is in the middle, and every panel is one click away at the right edge. Live runs and the [trace player](/docs/devtools/trace-player) share this layout, with WebdriverIO, Nightwatch and Selenium alike.

## Every action sits under its test

Tests and actions used to be two tabs, so you had to work out which test ran which command. Now there is one tree: open a test and its commands and page loads are right there, each with its time. Pick one, and the page, the source line and the log follow.

<Clip src="actions-command-logs" poster="actions-command-logs.png" label="Picking actions under a test, with the page and the log following along" />

## A failure comes to you

The first test to fail opens the Errors panel, with the actual and the expected value side by side. Where the recording shows why it failed, such as a request that came back with an error or a locator that matches nothing on the page, the panel names that as the likely cause and links to the proof. No model is involved, and nothing leaves your machine.

The bar over the page has the next step ready: **Run again**, or **Rerun and compare** to see the failed run and the new one side by side.

<Clip src="preserve-rerun" poster="preserve-rerun.png" label="Rerunning a failed test and comparing the two runs" />

## Traces read the same way

A trace from CI opens in the same layout, on the action that failed. The timeline under the page shows what it looked like over time, with a mark where each test begins.

<Clip src="trace-player" poster="trace-player.png" label="Playing a recorded trace in the new player" />

## Small things you will use every day

- **`Cmd`/`Ctrl` + `K`** searches the run: tests, actions, requests and console lines.
- **Try a selector** on the recorded page and see what it matches, without running the test again.
- **Watch** repeats your last rerun each time you save the file, with nothing to turn on.
- **The keyboard** gets you everywhere: `↑` and `↓` go from test to test, `F` jumps to the failure, and `?` lists the rest.
- **A light and a dark theme**, both with readable contrast.

## Try it

{/* Before publishing: name the first release that includes webdriverio/devtools#733 and the pull requests stacked on it. */}

The new look ships in `@wdio/devtools-service` X.Y.Z, `@wdio/selenium-devtools` X.Y.Z, `@wdio/nightwatch-devtools` X.Y.Z and `selenium-devtools-py` X.Y.Z. There is nothing to switch on: update, and run your tests.

```sh
npm install --save-dev @wdio/devtools-service
npm install --save-dev @wdio/selenium-devtools
npm install --save-dev @wdio/nightwatch-devtools
pip install -U selenium-devtools-py
```

New here? Start from [Getting Started](/docs/devtools/getting-started). Tell us what you think on [GitHub](https://github.com/webdriverio/devtools/issues) or in our [Discord](https://discord.webdriver.io).
