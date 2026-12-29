---
title: "WebdriverIO DevTools Got Faster"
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

export const Bars = ({ before, after }) => (
  <span style={{ display: 'flex', flexDirection: 'column', gap: 3, minWidth: 140 }}>
    <span title="Before" style={{ display: 'block', height: 8, width: '100%', borderRadius: 4, background: 'var(--ifm-color-emphasis-300)' }} />
    <span title="After" style={{ display: 'block', height: 8, width: `${Math.max((after / before) * 100, 2)}%`, borderRadius: 4, background: 'var(--ifm-color-primary)' }} />
  </span>
)

Waiting on a debugging tool is the worst kind of waiting: the test already failed, and you just want to see why. We made WebdriverIO DevTools quicker to show a run, to rerun a test and to get out of the way of your commands.

<!-- truncate -->

<Clip src="faster" poster="faster-poster.jpg" width="640px" label="Old and new DevTools side by side: the first command, a rerun, a test in trace mode, and memory over ten minutes" />

## At a glance

The grey bar is before, the orange bar is after.

| | Before | After | Change | |
|---|---:|---:|---|---|
| First command shown in the dashboard | 12.6&nbsp;s | 3.5&nbsp;s | **over 3x&nbsp;faster** | <Bars before={12.6} after={3.5} /> |
| Dashboard rerun, click to result | 16.6&nbsp;s | 2.1&nbsp;s | **almost 8x&nbsp;faster** | <Bars before={16.6} after={2.1} /> |
| A test of 54 actions, in trace mode | 22.5&nbsp;s | 7.2&nbsp;s | **3x&nbsp;faster** | <Bars before={22.5} after={7.2} /> |
| Memory after a 10-minute trace-mode run | 269&nbsp;MB | 82&nbsp;MB | **3x&nbsp;less** | <Bars before={269} after={82} /> |

All times are from WebdriverIO runs on one Apple M2 laptop, against [the-internet.herokuapp.com](https://the-internet.herokuapp.com). For the first two rows, before was measured on 7 December, a day when that site was slow to load, and after on 29 December, so part of the difference is the site. Your own gain depends on how fast your pages load. For the 54 actions, version 11.3.0 and the new one took turns on the same day. The same 54 actions take 4.1&nbsp;s with DevTools switched off. The first rerun of a spec opens the browser that later ones reuse, so it takes longer: 4.5&nbsp;s. Memory was measured with the Selenium adapter and per-test traces.

## What changed

- **Commands show while they run.** A command appears in the Actions list as soon as it starts, not when it finishes.
- **Your commands wait less.** DevTools does most of its capturing beside the test instead of between its commands. A text read went from 101&nbsp;ms to 5&nbsp;ms, and a click from 602&nbsp;ms to 75&nbsp;ms.
- **Reruns reuse the browser.** With WebdriverIO and Mocha or Jasmine, a rerun attaches to the browser the spec's last rerun kept open, cache included.
- **Long trace-mode runs stay flat.** With per-test or per-spec traces, each trace is freed as soon as it is written, instead of everything being kept until the run ends.

## Try it

{/* Before publishing: name the first release that includes webdriverio/devtools#786 in each of the four packages. The times above were measured with it, and it is not in 11.4.1. */}

Everything above ships in `@wdio/devtools-service` X.Y.Z, `@wdio/selenium-devtools` X.Y.Z, `@wdio/nightwatch-devtools` X.Y.Z and `selenium-devtools-py` X.Y.Z. Update to those versions or later:

```sh
npm install --save-dev @wdio/devtools-service
npm install --save-dev @wdio/selenium-devtools
npm install --save-dev @wdio/nightwatch-devtools
pip install -U selenium-devtools-py
```

Start from [Getting Started](/docs/devtools/getting-started), and tell us what you find on [GitHub](https://github.com/webdriverio/devtools/issues) or in our [Discord](https://discord.webdriver.io).
