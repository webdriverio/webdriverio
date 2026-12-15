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

## With WebDriver BiDi

Chrome and Firefox sessions report each request over WebDriver BiDi, with the driver's timing, status and headers. BiDi reports no bodies, so a `fetch` / `XMLHttpRequest` call the page makes is also recorded by the injected collector's patch, and its BiDi row carries the request and response bodies that patch read. The request is still listed once, on every adapter. A redirected call is one request to the page but a row per hop: its request body is on the row it was sent as (and on the next one when the redirect re-sends it: a 307 or 308, or a 301 or 302 for anything but a `POST`), and its response body on the row of the page it landed on.

A page load or form submit's row carries the HTML it was answered with as well. BiDi's events never include a body, so each adapter registers a WebDriver BiDi data collector when it attaches (WebdriverIO again after `reloadSession`) and reads each page's response from the browser, up to 10 MiB per page. Only HTML pages served as UTF-8 are read; a redirect the browser followed, a PDF opened directly, scripts, stylesheets and images are listed without their content. A browser or client without data collectors (WebdriverIO before 10) lists page loads as before.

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
