---
id: opentelemetry
title: OpenTelemetry
description: "Push DevTools test results to an OpenTelemetry backend as spans, with a replay link to each attempt's trace zip, using @wdio/opentelemetry."
---

`@wdio/opentelemetry` pushes test results to an OpenTelemetry backend over OTLP, so they sit next to your other telemetry. Each test attempt becomes a span. With trace zips, each action of the final attempt becomes a child span. The zips stay in your own bucket and open in the [Trace Player](/docs/devtools/trace-player) from a replay link on the span.

The package exports standard OTLP/HTTP, so it works with any OTLP backend. The example stack uses Grafana with Tempo. The Python adapter has no telemetry mode and writes no artifacts manifest, so it cannot push.

## Install

```sh
npm i -D @wdio/opentelemetry
```

`@wdio/opentelemetry` is an optional peer of `@wdio/devtools-service`, range `>=1.0.0 <2`. The `otel` option needs `@wdio/devtools-service` 11.5.0 or later. Without `@wdio/opentelemetry`, setting `otel` logs `otel is set but @wdio/opentelemetry is not installed: npm i -D @wdio/opentelemetry` and the run goes on.

## WebdriverIO

Set the `otel` service option. It works in `mode: 'trace'` and `mode: 'telemetry'`.

```ts title="wdio.conf.ts"
process.env.DEVTOOLS_RUN_ID ??= `local-${Date.now()}`

export const config = {
    // ... your existing config ...
    services: [['devtools', {
        mode: 'trace',
        traceGranularity: 'test',
        otel: {
            artifactBaseUrl: `https://bucket.example/traces/${process.env.DEVTOOLS_RUN_ID}`,
            traceZips: true
        }
    }]]
}
```

| Option | Type | Default | Notes |
|---|---|---|---|
| `artifactBaseUrl` | `string` | - | Base URL the trace zips are served from. See [Replay links](#replay-links). |
| `traceZips` | `boolean` | `false` | Read each test's trace zip and push its actions as child spans. Only per-test zips (`traceGranularity: 'test'`) have actions to read. |
| `pushTimeoutMs` | `number` | `30000` | How long the run waits for the push. |

- The push runs in the `wdio` launcher at the end of the run. Set the `OTEL_*` variables on the process that runs `wdio`, not in a worker.
- Setting `otel` forces the artifacts manifest on. With `emitArtifactsManifest: false`, the service warns `emitArtifactsManifest: false is ignored because otel is set` and writes it anyway.
- When the push finishes, the run prints one line: `[devtools] pushed N test(s) from M manifest(s) across K run(s)`.
- A failed or timed-out push only logs a warning. The run's exit code does not change.
- In `mode: 'live'` the option is ignored with the warning `otel is ignored in live mode; use trace or telemetry`.

### Telemetry mode

`mode: 'telemetry'` writes the artifacts manifest and no zips. You get a root span per attempt, with no action spans and no `devtools.failed_action`. Use it when the results are all you need. `traceZips` has no effect there, and the service warns `telemetry mode writes no zips, so otel.traceZips has no effect`.

## Configure the collector

The collector is set with the standard OpenTelemetry variables, read from `process.env`:

| Variable | Meaning |
|---|---|
| `OTEL_EXPORTER_OTLP_ENDPOINT` | Base URL. Spans are sent to `/v1/traces` under it. |
| `OTEL_EXPORTER_OTLP_HEADERS` | Auth headers, such as a token. Keep it in CI secrets. |
| `OTEL_SERVICE_NAME` | Service name. Default `devtools-tests`. |
| `OTEL_RESOURCE_ATTRIBUTES` | Comma-separated `key=value` pairs, such as `deployment.environment.name=staging`. |

```sh
export OTEL_EXPORTER_OTLP_ENDPOINT=http://127.0.0.1:4318
npx wdio run wdio.conf.ts
```

Under GitHub Actions and GitLab CI, the pipeline and branch are added as resource attributes automatically.

`DEVTOOLS_RUN_ID` groups a run: every span of a run carries the same `devtools.run.id`. Set it to your CI run ID for a stable value. The snippet above fills it in only when it is unset.

If the process that starts the run has a `TRACEPARENT` variable, as a CI job can set, each attempt joins that trace as a child of the CI span, so the whole job is one trace. An invalid `TRACEPARENT` is logged and ignored.

## Nightwatch and Selenium

Neither has an `otel` option. Record a manifest during the run, then push it with the CLI.

1. Set the mode. `telemetry` writes the manifest only. `trace` writes zips and the manifest.
   - Nightwatch: `globals: nightwatchDevtools({ mode: 'telemetry' })`. In trace mode, set `emitArtifactsManifest: true`; the manifest is opt-in there. For action spans, Cucumber also needs `traceGranularity: 'test'`. Keep `describe`/`it` and exports-object tests at the default granularity; those tests then get root spans only. With `'test'`, Nightwatch writes one trace slice per module, keyed to its first test.
   - Selenium: `DevTools.configure({ mode: 'telemetry' })`, from `@wdio/selenium-devtools`. In trace mode, set `traceGranularity: 'test'` and `emitArtifactsManifest: true` unless an Allure runtime enables the manifest.
2. Push after the run. Leave the glob unquoted, so the shell expands it:

```sh
npx --package=@wdio/opentelemetry wdio-otel push test-results/devtools-artifacts-*.json \
  --artifact-base-url https://bucket.example/traces/run-1 \
  --run-id run-1 \
  --trace-zips
```

The glob also picks up manifests that earlier runs left in `test-results/`, and `--run-id` relabels them as this run. Clear `test-results/` before the run.

| Flag | Meaning |
|---|---|
| `--artifact-base-url <url>` | Base URL the zips are served from. See [Replay links](#replay-links). |
| `--run-id <id>` | Run identity for every span. Default: each manifest's `runId`, else its `sessionId`, with a warning. |
| `--trace-zips` | Read each test's final-attempt zip and push its actions as child spans. |
| `--console-messages` | Push console warnings and errors as span events. Needs `--trace-zips`. |
| `--ignore-parent-sampling` | Push manifests recorded under an unsampled `TRACEPARENT` anyway. |
| `--dry-run` | Print the spans to stdout instead of exporting. Needs no collector. |

An unreadable or invalid manifest stops the whole push before anything is exported, and the CLI exits non-zero.

## Replay links

Upload `test-results/` to the bucket with its folder structure intact. A zip's `devtools.artifact.url` is the base URL with the zip's path, relative to the manifest's folder, appended. A query on the base, such as a container-wide SAS token, stays on every link. Only the final attempt gets `devtools.artifact.url`.

The push reads zips from disk, so it does not wait for the upload. The replay opens the zip in the hosted player: `https://trace.webdriver.io/?trace=<zip URL>`. The player only opens `https:` zips, and the bucket must allow anonymous `GET` and CORS from the player's origin. For a local `http` bucket, download the zip and drop it on the [Trace Player](/docs/devtools/trace-player).

:::warning
The base URL's query is exported in every `devtools.artifact.url` attribute. Use a container-scoped token, never a per-object pre-signed URL, which cannot be a base. The push adds no redaction of its own: span text is redacted only where `maskInputs` and `secrets` already covered it in the manifest and zips. These are exported: failed-test and failed-action messages, every action's title and selector (with `traceZips` / `--trace-zips`), failed request paths, and console text (with `--console-messages`). Anyone who can reach the bucket can download its zips without credentials. Zips hold what the run typed and displayed, and `maskInputs` and `secrets` redact only what they cover ([Masking and Secret Redaction](/docs/devtools/masking)).
:::

## Try it locally

The [o11y example](https://github.com/webdriverio/devtools/tree/main/examples/o11y) in the devtools repo runs the whole stack. From its folder:

```sh
docker compose up -d
```

Use `127.0.0.1`, not `localhost`. The ports are:

- Grafana: `127.0.0.1:3001`
- OTLP: `127.0.0.1:4317` (gRPC), `127.0.0.1:4318` (HTTP)
- Bucket S3 API: `127.0.0.1:9000` (`devtools` / `devtools-secret`, local use only)

Open the "WebdriverIO DevTools - Test Results" dashboard. Its panels are Results by status, Test executions, Failures, Flaky (in-process retries only), Executions by status, p95 test duration, Top failing actions, Failing test traces (Tempo) and Test results. The Replay column opens zips at the `player_base` variable, which defaults to `https://trace.webdriver.io`. The Flaky panel counts every test that passed after a retry, including `specFileRetries` reruns, despite its title and description saying in-process only. Set the dashboard time range to when the tests ran; it defaults to the last 6 hours.

## Troubleshooting

- `otel is set but @wdio/opentelemetry is not installed: npm i -D @wdio/opentelemetry`: install the package. See [Install](#install).
- `OpenTelemetry push timed out after <ms> ms; it may be partial or incomplete`: raise `pushTimeoutMs`, or check the collector. Rerunning the push sends the whole set again.
- `[devtools] OpenTelemetry push failed: ...`: the push with the `otel` option threw. Fix the cause and rerun the test run.
- `wdio-otel: export failed: ...`: the CLI could not export spans, so the collector did not accept a batch. Fix the collector and rerun the push.
- `Could not open the trace URL: Only https URLs can be opened`: the zip is on an `http` bucket. Use an `https` bucket, or download the zip locally.

## Reference

The attribute table is in the [package README](https://github.com/webdriverio/devtools/tree/main/packages/otel#stable-attributes). These keys are the most useful when you query runs:

- `devtools.run.id`: the run. One value per run.
- `test.case.result.status`: `pass`, `fail`, `skipped`, or the attempt's state.
- `devtools.failed_action`: key of the first failing action in the final attempt. Needs `--trace-zips`.
- `devtools.artifact.url`: replay zip link. Final attempt only.

A retried test has one root span per attempt. Filter on `devtools.test.final_attempt=true` to count it once.

For the trace contents, see [Trace Mode](/docs/devtools/wdio/trace-mode). For every option, see [Reference](/docs/devtools/reference).
