---
id: screencast
title: Session Screencast
description: "Record browser sessions as .webm videos with DevTools screencast, configure capture options and find the output files."
---

Session Screencast records each browser session as a `.webm` video. The dashboard shows the video beside the snapshot and DOM views. Use it to see what the page looked like when a step ran.

Available on WebdriverIO, Selenium, Nightwatch and [Selenium (Python)](/docs/devtools/selenium-python). Selenium (Python) records in live mode with no configuration. Selenium and Nightwatch set up screencasts on their own pages: [Selenium](/docs/devtools/selenium) and [Nightwatch](/docs/devtools/nightwatch#screencast).

![Screencast Demo](/img/devtools/screencast.gif)

## Setup

Recording encodes with the `ffmpeg` binary, which must be on `PATH`. The JavaScript adapters install the `fluent-ffmpeg` wrapper, so nothing else is needed. Without ffmpeg, recording still runs, but no file is written and a warning is logged. Download ffmpeg from [ffmpeg.org](https://ffmpeg.org/download.html), or install it with a package manager:

```sh
brew install ffmpeg        # macOS
sudo apt install ffmpeg    # Ubuntu/Debian
```

## Configuration

```ts
services: [
  [
    'devtools',
    {
      screencast: {
        enabled: true,
        captureFormat: 'jpeg',
        quality: 70,
        maxWidth: 1280,
        maxHeight: 720,
      }
    }
  ]
]
```

## Options

| Option | Type | Default | Description |
|---|---|---|---|
| `enabled` | `boolean` | `false` | Enable session recording. |
| `captureFormat` | `'jpeg' \| 'png'` | `'jpeg'` | Frame format. Chrome and Chromium only; other browsers record PNG. |
| `quality` | `number` | `70` | JPEG quality, 0 to 100. Chrome and Chromium with `captureFormat: 'jpeg'` only. |
| `maxWidth` | `number` | `1280` | Maximum frame width in pixels. Chrome and Chromium only. |
| `maxHeight` | `number` | `720` | Maximum frame height in pixels. Chrome and Chromium only. |
| `pollIntervalMs` | `number` | `200` | Screenshot interval in milliseconds in polling mode. Lower is smoother, with more WebDriver calls. |
| `maxBufferFrames` | `number` | `2000` | Maximum frames held in memory. Past it, the buffer thins out, keeping the first and last frames. |

The output is always `.webm`, whatever `captureFormat` is.

## Browser support

The mode is chosen automatically, and the service logs which one is active. No configuration change is needed.

| Browser | Mode | Notes |
|---|---|---|
| Chrome, Chromium, Edge | Push | Chrome sends frames as the page changes. Does not slow test commands. |
| Firefox, Safari, others | Polling | Takes a screenshot every `pollIntervalMs`. Adds overhead in proportion to the interval. |

## Behaviour

- Recording starts when the browser session opens and stops when it closes.
- Blank frames before the first navigation are trimmed, so the video starts at the first page action.
- `browser.reloadSession()` ends the current recording and starts a new one. Each session gets its own `.webm`, and a **Recording N** dropdown in the dashboard switches between them.

## Output files

Live mode writes no trace file. It writes the screencast video only when `screencast.enabled` is `true`. For a portable artifact, use [Trace Mode](/docs/devtools/wdio/trace-mode).

| Adapter | Folder | Video file |
|---|---|---|
| WebdriverIO | `<outputDir>/test-results/` if `outputDir` is set, else `<rootDir>/test-results/` | `wdio-video-{sessionId}.webm` |
| Selenium | `test-results/` beside the test file that ran, else the working directory | `selenium-video-{sessionId}.webm` |
| Nightwatch | `test-results/` beside the test file, else beside `nightwatch.conf.*`, else the working directory | `nightwatch-video-{sessionId}.webm` |

Do not set `outputDir` only to move videos: WebdriverIO writes worker logs there too. Selenium and Nightwatch skip `node_modules` and folders that are not writable.
