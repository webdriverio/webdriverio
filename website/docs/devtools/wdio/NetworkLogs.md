---
id: network-logs
title: Network Logs
description: "Inspect every HTTP request and response captured by DevTools during a test to debug API calls, payloads and slow requests."
---

Network Logs lists every HTTP request and response a test makes, with method, headers, status, timing and body where the browser provides them. Use it to debug API calls, payloads and slow requests in the dashboard's Network tab or a reopened trace.

![Network Logs](/img/devtools/network-logs.gif)

## Requests still waiting

A request is listed when the browser sends it, and its row completes when the response arrives. A request still waiting when the test ends stays listed with no status, so the trace shows it was sent. A request the browser gave up on is listed as failed, with its error.

## Chrome and Firefox

Chrome and Firefox report each request with its timing, status and headers. The bodies come from the page: `fetch` and XHR calls show their request and response bodies. A page load or form submit shows the HTML it returned, up to 10 MiB per page. Scripts, stylesheets, images and PDFs are listed without content.

## Safari and Appium sessions

Safari and Appium sessions do not report requests through WebDriver BiDi. The page fills the Network tab instead, in two ways:

- `fetch` and XHR calls, with method, headers, status and body.
- The browser's resource timing for every load made by the page: document, scripts, styles, images and fonts, with timing and size. Loads made before the test starts are included.

Resource timing has no headers or bodies, and Safari reports no status for it. Such rows say so in their detail card, and a row with no status shows as unknown, not failed. A request both sources see is listed once.

## Limits

- A redirect creates one row per hop. The response body appears on the row of the page the redirect lands on.
- WebdriverIO before version 10 lists page loads without their HTML.
- Nightwatch without its `bidi` option lists a request once the Chrome performance log shows it, and completes it when the log shows it finish.
- A native app has no document, so neither source applies. Read the app's traffic with the appium-interceptor plugin; see [Native app network](/docs/devtools/mobile#native-app-network).
