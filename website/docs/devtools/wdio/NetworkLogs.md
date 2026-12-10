---
id: network-logs
title: Network Logs
description: "Inspect every HTTP request and response captured by DevTools during a test to debug API calls, payloads and slow requests."
---

Monitor and inspect all network activity during your tests. DevTools captures every HTTP request and response, giving you complete visibility into API calls, resource loading, and network timing - just like browser DevTools.

**What Gets Captured:**
- **Request details** - URL, method, headers, query parameters, request body
- **Response data** - Status code, response headers, response body, timing
- **Resource types** - XHR/Fetch requests, scripts, stylesheets, images, and more
- **Performance metrics** - Request timing, duration, and network waterfall

This is invaluable for debugging API issues, identifying slow requests, validating data payloads, and understanding your application's network behavior during tests.

## Requests still waiting

A request is listed when the browser sends it, and its row is completed when the answer arrives. A request still waiting when the test ends, such as a slow API the test timed out on, stays in the list with no status, in the dashboard and in a reopened trace, so the trace shows it was sent. A request the browser gave up on is listed as failed with its error, which a request still waiting never has.

On Nightwatch without its `bidi` option, the Chrome performance log lists a request once a read of the log shows it start, and completes its row on the read that shows it finish. Where only the page's own Resource Timing fills the tab (see below), a request appears once it finishes.

## Without WebDriver BiDi

Safari and every session Appium serves (Safari on iOS, Chrome on Android) expose no WebDriver BiDi, so there the Network tab is filled by the page itself, through the same injected collector that records the DOM. It uses two sources of the page's own:

- **`fetch` / `XMLHttpRequest` patch**: each call the page makes carries its method, headers, status and body.
- **Resource Timing buffer**: every load the browser made (the document, scripts, styles, images, fonts) with its timing phases and size, plus a status on Chromium. The buffer is read when the collector installs, so loads made before it existed are included.

Resource Timing cannot see headers or bodies, and on Safari it reports no status. Each such row says so in its detail card, a row with no status is coloured as unknown rather than as failed or still in flight, and the method column shows a dash where the browser names none. In a trace, the row's `trace.network` entry carries `_source: "resource-timing"` and the captured `_resourceType`, so a reopened trace renders the same row. A request both sources saw is listed once.

When BiDi is serving the session, meaning it has delivered a network event and not merely accepted a subscription, the Resource Timing rows are dropped so each request is listed once. On Nightwatch, the Chrome performance log upgrades those rows in place with the headers and status it has.

A native app session has no document, so neither source applies. Its network can be read from the appium-interceptor plugin instead when the session sets `appium:intercept: true` on an Appium 3 server; see [Native app network](/docs/devtools/mobile#native-app-network).

## Demo

### 🌐 Network Logs
![Network Logs](/img/devtools/network-logs.gif)
