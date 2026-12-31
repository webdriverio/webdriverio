---
id: debug-with-an-agent
title: Debug with a Coding Agent
description: "Let any MCP-capable coding agent, such as Claude Code, Cursor, VS Code with Copilot or Gemini CLI, find why a test failed by querying its DevTools trace through the WebdriverIO MCP server, a small piece at a time, with passwords and credential headers masked."
---

import Tabs from '@theme/Tabs';
import TabItem from '@theme/TabItem';

A [trace](/docs/devtools/wdio/trace-mode) holds everything a failed test did: every command with its arguments and error, the page at each step, the console and the network. That is more than an agent should read at once. The trace tools of the [WebdriverIO MCP server](/docs/mcp) let a coding agent ask for one piece at a time: the errors, one failed command with the test source around it, the console lines and requests around it, and the page as it was at that moment. Each answer is capped in size, and typed passwords and credential headers come back masked.

The tools read traces from every DevTools adapter: WebdriverIO, Selenium (Node.js and Python) and Nightwatch. They also open a `trace.zip` in the same format written by another test tool: its actions with their errors and source, the console, the requests and the filmstrip, though not the page's accessibility tree. They need no browser and start no session.

## What you need

- **An MCP client.** The tools are a standard [Model Context Protocol](https://modelcontextprotocol.io) server, so any agent that supports MCP and tool calls can use them, with any model: Claude Code, Cursor, VS Code with Copilot, Windsurf, Gemini CLI, Codex and others. A chat app without MCP support cannot.
- **No account or API key.** The server runs on your machine from npm and reads trace files from your disk. It calls no service of its own; what it returns goes to your agent's model provider, as everything else in the conversation does.
- **Traces from trace mode, or a run in live mode.** The trace tools read the `trace.zip` files that trace mode writes; turn trace mode on where you want to debug failures afterwards, usually in CI: see [Record traces](#record-traces). A run in live mode writes no zip, but with `mcp: true` an AI can use its dashboard while it happens: see [Follow a live run](#follow-a-live-run).

## Set up the MCP server

The trace tools ship with `@wdio/mcp`. They read files only under the folders you allow, which is the directory the client starts the server in unless you set `WDIO_MCP_TRACE_ROOTS`.

<Tabs groupId="mcp-client">
<TabItem value="claude-code" label="Claude Code" default>

Run this in your project:

```sh
claude mcp add wdio-mcp -- npx -y @wdio/mcp@latest
```

Claude Code starts the server in your project, so it can read every trace under it. The trace tools stay hidden until the agent calls `enable_tools({ groups: ["traces"] })`, which it does when you ask about a trace, and Claude Code picks up the new tools straight away.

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
        "WDIO_MCP_TOOLS": "traces",
        "WDIO_MCP_TRACE_ROOTS": "/absolute/path/to/project/test-results"
      }
    }
  }
}
```

`WDIO_MCP_TOOLS=traces` lists the trace tools from the start and keeps the server's other optional groups hidden. Without it they stay hidden until the agent calls `enable_tools({ groups: ["traces"] })`. Use an absolute path for `WDIO_MCP_TRACE_ROOTS`, since a relative one is resolved from the directory Cursor starts the server in.

</TabItem>
<TabItem value="vscode" label="VS Code">

Add the server to `.vscode/mcp.json` in your project, then use it from Copilot's agent mode:

```json title=".vscode/mcp.json"
{
  "servers": {
    "wdio-mcp": {
      "type": "stdio",
      "command": "npx",
      "args": ["-y", "@wdio/mcp@latest"],
      "env": {
        "WDIO_MCP_TOOLS": "traces",
        "WDIO_MCP_TRACE_ROOTS": "${workspaceFolder}"
      }
    }
  }
}
```

</TabItem>
<TabItem value="other" label="Other clients">

Every MCP client needs the same three things, written in its own settings file. Most clients, such as Windsurf, Gemini CLI and Claude Desktop, take the `mcpServers` shape shown for Cursor:

- the command `npx -y @wdio/mcp@latest`, run over stdio;
- `WDIO_MCP_TOOLS=traces`, so the trace tools are listed from the start;
- `WDIO_MCP_TRACE_ROOTS` set to the absolute path of the folders your traces are in.

Set `WDIO_MCP_TOOLS=traces` even if your agent could call `enable_tools` itself: some clients, such as Codex, do not fetch the tool list again when a server changes it, and would never see the trace tools.

</TabItem>
</Tabs>

Every option is listed under [Configuration](#configuration).

## Record traces

The agent reads the traces your tests write in trace mode. Each guide shows the setup for its framework: [WebdriverIO](/docs/devtools/debug-webdriverio-tests), [Selenium](/docs/devtools/debug-selenium-tests) and [Nightwatch](/docs/devtools/debug-nightwatch-tests). In short:

```js title="wdio.conf.js"
services: [['devtools', { mode: 'trace', traceGranularity: 'test', tracePolicy: 'retain-on-failure' }]]
```

```js title="Selenium in Node.js"
DevTools.configure({ mode: 'trace', traceGranularity: 'test', tracePolicy: 'retain-on-failure' })
```

```sh title="Selenium in Python"
pytest --devtools-trace tests/
```

```js title="nightwatch.conf.js"
globals: nightwatchDevtools({ mode: 'trace' })
```

With `traceGranularity: 'test'`, every test writes its own zip, so the agent reads only the test that failed, and `retain-on-failure` keeps only the tests that failed. Nightwatch's `describe`/`it` interface writes one trace per session instead, as its guide explains. The guides show how to turn trace mode on only in CI and keep the live dashboard on your machine.

### Traces from CI

The tools read files on your machine, or an https URL that needs no sign-in. A CI artifact usually needs one, so download it first. On GitHub Actions, with the `devtools-traces` artifact the guides upload:

```sh
gh run download <run-id> --name devtools-traces --dir test-results/ci
```

Then point the agent at `test-results/ci`. A trace stored where it can be fetched without credentials, such as a pre-signed bucket URL, can be opened by its URL once its host is listed in `WDIO_MCP_TRACE_HOSTS`.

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

- **A zip.** Any trace a DevTools adapter wrote, or a `trace.zip` in the same format from another test tool.
- **A run's output folder.** When the folder holds artifacts manifests (`devtools-artifacts-<sessionId>.json`), the agent picks the test by its uid and spec file, and opens its final attempt unless you ask for an earlier one. Opened without a test, the folder lists its tests, failed ones first. A folder without a manifest, which is what the Python adapter writes, opens its only zip, or lists its zips when it holds several.
- **An https URL.** A trace stored in CI or a bucket, fetched only from hosts you list in `WDIO_MCP_TRACE_HOSTS`. The download is held in memory and never written to disk.

### From an OpenTelemetry span

When your runs are pushed to an observability backend with [`wdio-otel`](https://github.com/webdriverio/devtools/tree/main/packages/otel#readme), each test attempt is a span, and the span of a final attempt carries the URL of its trace in `devtools.artifact.url` (set by `wdio-otel push --artifact-base-url`). The agent finds the span with whatever tooling you already give it for that backend, then opens the URL. Allow the host the zips are served from:

```sh
claude mcp add -e WDIO_MCP_TRACE_HOSTS=artifacts.example.com wdio-mcp -- npx -y @wdio/mcp@latest
```

When the zip holds more than one test, the span also gives what picks the test from a folder: `devtools.test.uid`, `test.suite.name` (the spec file) and `session.id`.

## Follow a live run

While a run in [live mode](/docs/devtools/dashboard) is going, an AI can use the dashboard as you do: see what passed and failed so far, read each test's commands, errors, console, network, page and source, and Rerun, Preserve & Rerun, Compare and Stop. Nothing extra is recorded, and no trace mode is needed. Turn it on in the devtools options:

<Tabs groupId="framework">
<TabItem value="wdio" label="WebdriverIO" default>

```ts title="wdio.conf.ts"
export const config: WebdriverIO.Config = {
    // ...
    services: [['devtools', { mcp: true }]]
}
```

</TabItem>
<TabItem value="selenium" label="Selenium (Node.js)">

```js
DevTools.configure({ mcp: true })
```

</TabItem>
<TabItem value="nightwatch" label="Nightwatch">

```js title="nightwatch.conf.cjs"
globals: nightwatchDevtools({ mcp: true })
```

</TabItem>
<TabItem value="pytest" label="pytest">

```ini title="pytest.ini"
[pytest]
devtools = true
devtools_mcp = true
```

</TabItem>
</Tabs>

Then add the DevTools tools to your AI client once. In Claude Code:

```sh
claude mcp add wdio-devtools -- npx -y -p @wdio/devtools-backend devtools-mcp
```

In any other MCP client, add the command `npx -y -p @wdio/devtools-backend devtools-mcp`. It finds the running dashboard on whatever port it took, so you never configure a port, and it ships with the DevTools package your framework already installs. With several dashboards running, no tool answers from any until you pick one: the AI lists each with its port, framework, project folder, start time and first tests, and the AI then answers from the one you chose until you ask to switch. A client configured by URL can use the dashboard's own address instead, `http://localhost:<port>/mcp`; the run prints both when it starts.

```text
My tests are running in the DevTools dashboard. Which ones failed so far, and why? Rerun the failed one and compare.
```

The AI starts with `live_status` (each test so far, failed first, with its error), opens a test with `live_open`, reads it with the same `trace_*` tools as a zip, and can rerun it with `live_rerun`, Preserve & Rerun and network replay included (or run every test, as Run All does), then compare the two runs with `live_compare`. A rerun is refused where the dashboard refuses it: in a Cucumber run it takes a scenario, which `live_status` names as each step's `parent`.

The AI never connects as a dashboard, so it neither starts nor ends the run, and the dashboard stays up until you close it. Only a caller on your machine is answered: no web page in your browser can reach the tools except the dashboard's own, and a dashboard bound to an address other than `localhost` or `0.0.0.0` serves no MCP and says so when it starts. A live run carries what the dashboard shows. It records no accessibility snapshot, so `trace_snapshot` rebuilds the page from the changes the dashboard replays: for one test at its failed actions and the ones nearest its end, for the whole run at the failed actions only. It therefore also lists elements that only a stylesheet hides, and it has nothing to show for a native app. With Nightwatch's BDD interface, a test's assertion rows reach the dashboard when its spec file ends, so the AI sees a failed assertion then.

### Try a locator before you rerun

When a test failed because its locator found nothing, the AI can check a corrected one without running the test again. `trace_test_selector` takes a command's id and a selector (CSS, XPath, or WebdriverIO's text forms such as `=Login` and `button*=Log`), and returns how many elements it finds on the page that command left behind, and which: each with its tag, its text and, where one is known, a locator of its own.

```text
The login button was not found. Work out a locator that matches exactly one element on that page, check it, then fix the test and rerun it.
```

- It answers what the selector matches, not whether the element was visible or clickable: the recorded page has no layout.
- For a command that opened another page, name the command before it.
- An element inside an iframe or a shadow root is not in the recorded page, so it is not found.
- A selector the browser would refuse is refused, with the reason.
- Browser pages only: a native app's run is answered with why it cannot be searched.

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

## How many tokens it uses

The tools run on your machine and use no tokens themselves. Your agent's model reads three things:

- **The answers.** A typical investigation calls six to eight tools and reads about 6,000 characters of answers, 1,500 to 2,000 tokens.
- **The tool definitions.** While the trace tools are listed, their definitions and the server's instructions add about 4,700 tokens to every request (counted with Claude's tokenizer; other models count a little differently). That is why they stay hidden until `enable_tools` asks for them, unless `WDIO_MCP_TOOLS` names `traces`.
- **The conversation so far.** Your client sends the whole conversation again with each tool call, so the input tokens it bills grow with every call. Measured with Claude, an investigation of six to eight calls billed about 40,000 input tokens and 1,500 output tokens, most of the input read from the prompt cache at a fraction of the usual price.

Point the agent at the failed test, as in the examples above, rather than at a whole run: it then opens one trace and needs fewer calls.

## Configuration

Set these in the server's environment:

| Variable | Default | Effect |
|---|---|---|
| `WDIO_MCP_TOOLS` | unset | `traces` lists the trace tools from the start; a comma-separated list such as `traces,mocks` lists those groups, and `all` lists every tool. Unset, the trace tools wait for `enable_tools({ groups: ["traces"] })`. |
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
