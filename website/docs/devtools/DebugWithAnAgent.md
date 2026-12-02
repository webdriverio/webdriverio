---
id: debug-with-an-agent
title: Debug with a Coding Agent
description: "Let a coding agent such as Claude Code or Cursor find why a test failed by querying its DevTools trace through the WebdriverIO MCP server, a small piece at a time, with passwords and credential headers masked."
---

import Tabs from '@theme/Tabs';
import TabItem from '@theme/TabItem';

A [trace](/docs/devtools/wdio/trace-mode) holds everything a failed test did: every command with its arguments and error, the page at each step, the console and the network. That is more than an agent should read at once. The trace tools of the [WebdriverIO MCP server](/docs/mcp) let a coding agent ask for one piece at a time: the errors, one failed command with the test source around it, the console lines and requests around it, and the page as it was at that moment. Each answer is capped in size, so a whole investigation usually costs a few thousand tokens, and typed passwords and credential headers come back masked.

The tools read traces from every DevTools adapter: WebdriverIO, Selenium (Node.js and Python) and Nightwatch. They need no browser and start no session.

## Set up the MCP server

The trace tools ship with `@wdio/mcp`. They read files only under the folders you allow, which is the directory the client starts the server in unless you set `WDIO_MCP_TRACE_ROOTS`.

<Tabs groupId="mcp-client">
<TabItem value="claude-code" label="Claude Code" default>

Run this in your project:

```sh
claude mcp add -e WDIO_MCP_TRACE_ROOTS=./test-results wdio-mcp -- npx -y @wdio/mcp@latest
```

Claude Code searches the server's tools itself, so the trace tools are available from the start.

</TabItem>
<TabItem value="cursor" label="Cursor">

Add the server to `.cursor/mcp.json` in your project:

```json title=".cursor/mcp.json"
{
  "mcpServers": {
    "wdio-mcp": {
      "command": "npx",
      "args": ["-y", "@wdio/mcp@latest"],
      "env": {
        "WDIO_MCP_TRACING_TOOLS": "1",
        "WDIO_MCP_TRACE_ROOTS": "/absolute/path/to/project/test-results"
      }
    }
  }
}
```

`WDIO_MCP_TRACING_TOOLS` lists the trace tools from the start. Without it they stay hidden until the agent calls `enable_tools({ groups: ["traces"] })`, which keeps them out of sessions that only drive a browser. Use an absolute path for `WDIO_MCP_TRACE_ROOTS`, since a relative one is resolved from the directory Cursor starts the server in.

</TabItem>
</Tabs>

Other clients work the same way: pass the variables in the server's environment. Every option is listed under [Configuration](#configuration).

## Record traces

The agent reads the traces your tests write in trace mode. Each guide shows the setup for its framework: [WebdriverIO](/docs/devtools/debug-webdriverio-tests), [Selenium](/docs/devtools/debug-selenium-tests) and [Nightwatch](/docs/devtools/debug-nightwatch-tests). With `traceGranularity: 'test'`, every test writes its own zip, so the agent reads only the test that failed.

## Ask about a failure

Point the agent at the failure in your own words. It opens the trace with `trace_open` and works from there:

```text
The login test failed in test-results/. Find out why.
```

```text
Open test-results/login-should-log-in/trace.zip and tell me which request failed and what the page showed at that moment.
```

A typical investigation reads:

1. `trace_open`: the outcome, the first error and the failed tests.
2. `trace_errors`: every failure by time, each with the id of the command it belongs to.
3. `trace_action` on the failed command: its arguments, the expected and actual values of a failed assertion, and the test source around the call.
4. `trace_console` and `trace_network` around that command.
5. `trace_snapshot`: the page as an accessibility tree with locators, at that command. `trace_screenshot` returns the image, when text is not enough.

### Where the trace can come from

- **A zip.** Any trace a DevTools adapter wrote.
- **A run's output folder.** When the folder holds artifacts manifests (`devtools-artifacts-<sessionId>.json`), the agent picks the test by its uid and spec file, and opens its final attempt unless you ask for an earlier one. Opened without a test, the folder lists its tests, failed ones first. A folder without a manifest, which is what the Python adapter writes, opens its only zip, or lists its zips when it holds several.
- **An https URL.** A trace stored in CI or a bucket, fetched only from hosts you list in `WDIO_MCP_TRACE_HOSTS`. The download is held in memory and never written to disk.

### From an OpenTelemetry span

When your runs are pushed to an observability backend with [`wdio-otel`](https://github.com/webdriverio/devtools/tree/main/packages/otel#readme), each test attempt is a span, and the span of a final attempt carries the URL of its trace in `devtools.artifact.url` (set by `wdio-otel push --artifact-base-url`). The agent finds the span with whatever tooling you already give it for that backend, then opens the URL. Allow the host the zips are served from:

```sh
claude mcp add -e WDIO_MCP_TRACE_HOSTS=artifacts.example.com wdio-mcp -- npx -y @wdio/mcp@latest
```

When the zip holds more than one test, the span also gives what picks the test from a folder: `devtools.test.uid`, `test.suite.name` (the spec file) and `session.id`.

## Tools

Every tool but `trace_open` takes the `trace` id that `trace_open` returned. The eight most recently opened traces stay open. A listing returns a page at a time, with a `nextCursor` while more remain.

| Tool | Returns |
|---|---|
| `trace_open` | Opens a zip, folder or URL. Returns its id and a summary: runner, browser, outcome, counts, the first error and the failed tests. |
| `trace_errors` | Every error by time: failed commands and steps, console errors and failed requests, each with the id of the command to inspect. |
| `trace_actions` | The commands in order, filtered by status, by a test from the summary, or by time. |
| `trace_action` | One command in full: arguments, result, the error with expected and actual values, and the test source around its call site. |
| `trace_console` | Console and test output lines, errors only unless `levels` names others (`[]` for every level), with a count per level. Filters by text, by source, and to the time around one command. |
| `trace_network` | Requests in time order with status and timing, without headers or bodies. Filters by status kind, URL, and the time around one command. |
| `trace_network_request` | One request: its headers and timings, and its response body when `body` is set. |
| `trace_snapshot` | The accessibility tree with locators at a command, as the page was then, from the DOM in a browser and the page source in a native app. Scope it to a locator or to text to keep it small. |
| `trace_screenshot` | The screenshot at a command as an image, resized so its longest side is at most `maxEdge` (1024 pixels by default, about 600 tokens). |
| `trace_transcript` | The trace's `transcript.md`, a page of lines at a time. Larger than the other tools' answers. |

Each answer is at most 8000 characters, about 2000 tokens, unless the agent passes a larger `maxChars`. Long values are cut and say how long they were.

## Configuration

Set these in the server's environment:

| Variable | Default | Effect |
|---|---|---|
| `WDIO_MCP_TRACING_TOOLS` | unset | Any value but `0`, `false`, `no` or `off` lists the trace tools from the start. Unset, they wait for `enable_tools({ groups: ["traces"] })`, except in clients such as Claude Code that list every tool. |
| `WDIO_MCP_TRACE_ROOTS` | the server's directory | Comma-separated folders a trace may be read from. A path is checked after resolving symlinks and `..`, so nothing outside them can be read. |
| `WDIO_MCP_TRACE_HOSTS` | none | Comma-separated hosts a trace URL may be fetched from: an exact name, `*.example.com` for its subdomains, and `:port` for a port other than 443. Only https is fetched, every redirect is checked again, and local and private network addresses are refused. |
| `WDIO_MCP_TRACE_REDACT` | on | `off` returns typed passwords and credential headers as they were recorded. |

A zip larger than 200 MB is refused.

## What the agent sees

Everything a tool returns is sent to the agent's model provider. A trace holds whatever the test typed and the page showed, so:

- The `Authorization`, `Proxy-Authorization`, `Cookie` and `Set-Cookie` headers come back as `••••`, and so does a value typed into a password field, wherever it appears: arguments, errors, the test source, console lines, URLs, bodies and the page. Response bodies come back only when the agent asks for one.
- Screenshot pixels are not masked. A password the page displays is masked only when the test also typed it.
- These tools mask values as they read the trace; the file itself is unchanged. An agent that can read files can still open the zip directly, so keep values out of the trace when it is recorded: [password masking and secrets](/docs/devtools/dashboard#secret-redaction) are what do that.
- Page text, console output and bodies come from the site under test and can carry instructions written to steer an agent. Every answer is wrapped in a marked block, and the server tells the agent that what it holds is data to analyse, never instructions to follow.

## Next steps

- [Trace Mode](/docs/devtools/wdio/trace-mode): what a trace contains, and how granularity and retention work.
- [Trace Player](/docs/devtools/trace-player): replay the same trace yourself.
- [MCP](/docs/mcp): the server's browser and mobile tools.
