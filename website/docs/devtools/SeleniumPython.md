---
id: selenium-python
title: "Selenium (Python)"
description: "Set up DevTools for Selenium WebDriver tests in Python with pytest or a plain script: install, pytest options, trace archives and the Python API."
---

Selenium adapter for [WebdriverIO DevTools](/docs/devtools) in Python, shipped as `selenium-devtools-py`. Use it under pytest or in a plain script to get a live dashboard or a trace archive for each Selenium test. Under pytest, nothing goes in your test files.

The Python adapter supports **live** and **trace** modes. It has no telemetry mode and writes no artifacts manifest, so the OpenTelemetry push is not available for Python tests.

For JavaScript, see [Selenium (JavaScript)](/docs/devtools/selenium). To find out why a test fails, follow [Debug Selenium Tests](/docs/devtools/debug-selenium-tests).

## Installation

```bash
pip install selenium-devtools-py
selenium-devtools install-backend
```

Requires Python 3.10+ and `selenium>=4.44`. pip enforces both from the package metadata.

A `chromedriver` on `PATH` that does not match your Chrome breaks every run. With none on `PATH`, Selenium Manager resolves a matching one.

## The dashboard backend

**Node.js 22.23.4+, 24.22.1+ or 26.12.1+ is required, also in trace mode**, because the backend writes the trace. The adapter starts the backend itself; run `selenium-devtools install-backend` once. To use your own backend, set `DEVTOOLS_PORT` (attach to a running one, no local Node needed) or `DEVTOOLS_BACKEND_CMD`. It must be at least as new as the adapter's pinned version, or DOM replay and navigation timings are turned off with a warning.

Without `install-backend`, each run falls back to `npx @wdio/devtools-backend`. That costs a registry round trip per run, and it fails mid-session if a proxy blocks the package.

Backend commands:

- `selenium-devtools backend-path` shows whether the backend is installed.
- `selenium-devtools install-backend --force` reinstalls a broken one.
- `selenium-devtools uninstall-backend` removes it. The install lives under `$XDG_CACHE_HOME` (default `~/.cache`).

## Setup

### pytest

```bash
pytest --devtools tests/              # live dashboard
pytest --devtools-trace tests/        # trace archive instead (implies --devtools)
```

Or commit the choice, so nobody has to remember the flag:

```toml title="pyproject.toml"
[tool.pytest.ini_options]
devtools = true
# devtools_trace = true                          # trace archive instead of a dashboard
# devtools_trace_granularity = "test"            # ... one archive per test
# devtools_trace_policy = "retain-on-failure"    # ... keeping only what failed
```

A `pytest.ini` with a `[pytest]` section takes the same keys.

Capture is opt-in, so installing the package never changes an existing suite:

| How you opt in | Scope |
|---|---|
| `--devtools` / `--devtools-trace` | This run. |
| `devtools` / `devtools_trace` in the pytest ini options | This project. |
| `DEVTOOLS_ENABLE=1`, or `DEVTOOLS_PORT=<n>` (which also attaches to a running dashboard) | This shell, for CI. |

The command line wins over the ini file, and the ini file over the environment. `pytest -o devtools=false` turns a project default off for one run. `DEVTOOLS_TRACE=1` selects trace mode but does not opt a pytest run in by itself.

In live mode the dashboard opens in its own browser window and stays open after the run. Close it, or press `Ctrl-C`, to finish. Two kinds of run are not captured: `--collect-only`, where nothing runs, and a run that collected no tests.

### Plain Python script

Two lines around your existing Selenium code:

```python title="login.py"
import selenium_devtools as devtools
from selenium import webdriver

devtools.enable()                     # open the dashboard, capture every command
# devtools.enable(trace=True)         # or: write a trace.zip and open no window

driver = webdriver.Chrome()
driver.get('https://the-internet.herokuapp.com/login')
driver.find_element('id', 'username').send_keys('tomsmith')
driver.quit()

devtools.wait_for_dashboard_close()   # keep the UI up to inspect (no-op when no window is open)
devtools.disable()
```

If the backend cannot start or be reached, `enable()` logs a warning and returns `None`. Your tests still run.

Python `logging` records (Selenium's and the adapter's) and the test's `print()` output reach the Console tab. `print()` output still appears in your terminal.

### Parallel runs

pytest-xdist works with no extra configuration. Workers join the controller's run automatically. Two independent `pytest` invocations are two runs. To join them into one, export the same `DEVTOOLS_RUN_ID` in each.

### Running and rerunning under pytest

Run, Rerun and Run-all work under pytest and in plain scripts. See [Running and rerunning tests](/docs/devtools/dashboard#running-and-rerunning-tests) for the controls. Under pytest:

- Each control selects its row by nodeid, such as `file.py::Class::test`.
- A targeted rerun drops `-k`, `-m`, `--deselect`, `--lf`, `--ff`, `--sw`, `-n` and `--dist`, since a surviving filter could narrow the test to nothing.
- A rerun starts in pytest's rootdir, and positional paths in Run-all are made absolute. A relative path in an option such as `-c` resolves against rootdir.
- A rerun reports into the dashboard you pressed the button in. It opens no second window.

### Preserve and rerun

A failed row has a second button beside Rerun. It snapshots the attempt, reruns the test, and the Compare tab diffs the two. See [Preserve & Rerun](/docs/devtools/wdio/preserve-and-rerun).

## Trace mode

Trace mode writes a `trace.zip` archive and opens no window. The general behaviour is on [Trace Mode](/docs/devtools/wdio/trace-mode). This section covers the Python adapter.

```bash
pytest --devtools-trace tests/
DEVTOOLS_TRACE=1 python3 login.py     # plain script; same as devtools.enable(trace=True)
```

```python title="login.py"
devtools.enable(trace=True)           # write a trace.zip instead of opening a dashboard
```

### Where archives go

The archive lands in `test-results/` beside the test file of the first captured command, named `trace-<sessionId>.zip`, or named after each test with one archive per test. With no command from your code, it falls back to `test-results/` under the current directory.

The export happens when the run finishes: pytest exports at session finish, and a script exports in `disable()`. A run that keeps nothing writes nothing.

### What gets captured

- A screenshot and the page's accessibility tree are captured after each command that can change the page.
- Reads, waits and lookups, such as `find_element`, `.text`, `is_displayed()` or `title`, get no row screenshot. Their rows show the last captured one.
- A test's first page-changing command, or first read such as `title` or `.text`, is captured. Lookups such as `find_element` and reads such as `get_cookies()` never take that first capture.
- The screencast needs no configuration. Chromium streams its frames from the browser. Other browsers take one screenshot per command in live mode. In trace mode they take one per page-changing command, plus filmstrip-only frames on wait polls that return and on reads at most every 200 ms.
- Filmstrip-only frames appear in the filmstrip, not on the rows.

The filmstrip and the element read can be turned off with `DEVTOOLS_FILMSTRIP=0` and `DEVTOOLS_A11Y=0`, or `filmstrip=False` and `a11y=False` in `enable()`. Trace mode encodes no `.webm`, so it needs no `ffmpeg`.

### How many archives, and which to keep

**Granularity** sets how many archives a run writes. `session` (default) writes one for the whole run. `test` writes one per test, holding only that test's commands, console, network, DOM mutations, accessibility trees and frames.

**Policy** sets which archives are kept. `on` (default) keeps all of them. `retain-on-failure` keeps only the ones that failed.

Set both for one run:

```bash
pytest --devtools-trace-granularity test --devtools-trace-policy retain-on-failure tests/
```

Or in `pyproject.toml` or `pytest.ini`, with the keys `devtools_trace_granularity` and `devtools_trace_policy`. A plain script passes them as keyword arguments:

```python title="login.py"
devtools.enable(trace_granularity='test', trace_policy='retain-on-failure')
```

Naming a granularity or a policy selects trace mode. `DEVTOOLS_TRACE_GRANULARITY` and `DEVTOOLS_TRACE_POLICY` do not, because an exported variable may belong to another script in the same shell. Pair them with `DEVTOOLS_TRACE=1`. To force a live run despite a committed policy, use `pytest -o devtools_trace=false`.

Archives kept at `test` granularity are named `trace-<test>-<hash>.zip`. The hash comes from the test's nodeid, so parametrised cases with one title do not overwrite each other.

## Options

### pytest flags

| pytest flag | ini option | Effect |
|---|---|---|
| `--devtools` | `devtools = true` | Capture this run and open the dashboard. |
| `--devtools-trace` | `devtools_trace = true` | Capture this run and write archives. Implies `--devtools`. |
| `--devtools-trace-granularity <session\|test>` | `devtools_trace_granularity` | One archive per run, or one per test. Implies trace mode. |
| `--devtools-trace-policy <policy>` | `devtools_trace_policy` | Which archives to keep. Implies trace mode. |
| `--devtools-trace-resources <styles\|none>` | `devtools_trace_resources` | Store the stylesheets and fonts the pages used (`styles`, default), or none. |
| `--devtools-no-mask-inputs` | `devtools_mask_inputs = false` | Turn off password and credential masking. See [Masking](/docs/devtools/masking). |
| `--devtools-mask-selector <css>` | `devtools_mask_selectors` | Also mask matching elements in the replayed page. Repeatable. |
| `--devtools-record-order` | `devtools_record_order = true` | Record the order of each page's responses, timers and input events. See [Preserve & Rerun](/docs/devtools/wdio/preserve-and-rerun). |
| `--devtools-secret <value>` | | Redact this value from everything sent. Dashboard reruns drop it, so prefer the next flag. |
| `--devtools-secret-env <NAME>` | `devtools_secret_envs` | Redact the value of this environment variable, read at start. Reruns inherit it. |
| `--devtools-mcp` | `devtools_mcp = true` | Let an AI use the live dashboard over MCP, through `npx -y -p @wdio/devtools-backend devtools-mcp` or the dashboard's `/mcp` URL. Live mode only. |

Highest wins: command line, then ini file, then environment. `pytest -o <key>=<value>` overrides one ini option for a single run.

### Environment variables

| Variable | Effect |
|---|---|
| `DEVTOOLS_ENABLE=1` | Turn capture on, when no flag or ini option already did. |
| `DEVTOOLS_PORT=<n>` | Attach to a dashboard already listening on this port. Also opts in. |
| `DEVTOOLS_HOST=<host>` | Host the dashboard is reached on. Default `localhost`. |
| `DEVTOOLS_TRACE=1` | Write archives instead of opening a dashboard. |
| `DEVTOOLS_TRACE_GRANULARITY=<session\|test>` | Trace granularity. Pair with `DEVTOOLS_TRACE=1`. |
| `DEVTOOLS_TRACE_POLICY=<policy>` | Which archives to keep. Pair with `DEVTOOLS_TRACE=1`. |
| `DEVTOOLS_TRACE_RESOURCES=none` | Store no stylesheets or fonts in the archive. |
| `DEVTOOLS_FILMSTRIP=0` | Leave the filmstrip out of the archive. |
| `DEVTOOLS_A11Y=0` | Skip the per-action element and accessibility read. |
| `DEVTOOLS_MASK_INPUTS=0` | Turn off password and credential masking. |
| `DEVTOOLS_SECRET_ENVS=NAME1,NAME2` | Redact these environment variables' values. |
| `DEVTOOLS_MASK_SELECTORS=.a,.b` | Comma-separated selectors to mask in the replayed page. |
| `DEVTOOLS_RECORD_ORDER=1` | Record the order of page events. |
| `DEVTOOLS_OPEN=0` | Do not open the dashboard window. For CI. |
| `DEVTOOLS_MCP=1` | Let an AI use the live dashboard over MCP. Same as `--devtools-mcp`. |
| `DEVTOOLS_BIDI=0` | Disable BiDi. Console and network then come from the page collector, with fewer network details. |
| `DEVTOOLS_RUN_ID=<id>` | Join several processes into one run. |
| `DEVTOOLS_BACKEND_CMD=<cmd>` | Start the backend with this command instead. |

### Python API

```python
import selenium_devtools as devtools

devtools.enable()                     # connect and instrument; idempotent
devtools.disable()                    # tear down; safe to call twice
devtools.wait_for_dashboard_close()   # block until the window is closed
devtools.get_capturer()               # the live SessionCapturer, or None
devtools.dashboard_url()              # the URL the dashboard is served on
devtools.export_trace()               # write the trace archive now (trace mode only)
```

`enable()` takes an optional `host` and `port`, plus keyword arguments: `trace`, `trace_granularity`, `trace_policy`, `trace_resources`, `filmstrip`, `a11y`, `record_order`, `mask_inputs`, `mask_selectors`, `secrets`, and `mcp`. `trace` falls back to `DEVTOOLS_TRACE`. An unaccepted value logs a warning and uses the default.

## Assertions

Under pytest, failing `assert` statements appear as rows with their real operands, and failures reach the Errors tab. Passing assertions need pytest's assertion-pass hook, which the plugin enables. A module whose rewritten bytecode was cached before the plugin loaded reports only failures. Delete that module's cache entry to see its passing ones. `sys.pycache_prefix` can move the cache elsewhere.

In a plain script there is no assertion rewriter. Values come from the frame at the `assert`. A value that needs a second evaluation of your code, such as an attribute or a call, is not read, and its row names no element.

An assertion on a value read from an element names that element, so selecting the row boxes it. Only a read made earlier in the same test counts.

## Mobile (Appium)

Appium sessions are captured in live and trace mode. Setup and native app network are on [Mobile Testing](/docs/devtools/mobile).

## Examples

The Python examples are in the [examples folder](https://github.com/webdriverio/devtools/tree/main/examples/selenium-py) of the devtools repository.

## Limits

- No telemetry mode and no artifacts manifest, so OpenTelemetry push is unavailable.
- No per-test screenshot, video or Allure attachment. Per-test trace archives work, and the archives are the artifacts.
- `retain-on-first-failure`, `on-first-retry`, `on-all-retries` and `retain-on-failure-and-retries` are accepted but behave like `retain-on-failure`. Nothing on the wire carries an attempt number, so a retried test overwrites its earlier outcome.
- Node.js is required in every mode. See [The dashboard backend](#the-dashboard-backend).
- There is no `headless` option. Configure Chrome through selenium's `Options` object.
- Live-mode video needs `ffmpeg` on `PATH`. Without it the `.webm` encode is skipped with a warning.
- Without BiDi (Safari, Appium), only `fetch` and XHR calls carry headers and bodies. Other loads show timing and size. On Safari they show no status.
- Under `pytest -n`, the dashboard's state belongs to whichever worker connected last.
- A dashboard that was running before you connected keeps the directory it started in.
- Limits for all adapters are on [Adapter Support and Limits](/docs/devtools/cross-framework).
