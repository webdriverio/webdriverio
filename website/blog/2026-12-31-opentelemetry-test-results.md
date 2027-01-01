---
title: "Your Observability Stack Is Already a Test Dashboard"
authors: winify
---

Have you thought about using your OTel stack as a test management tool?

Your team already runs OpenTelemetry and Grafana for production. You have dashboards, traces, and alerts, and people who know how to read them. So why buy a separate test reporting tool that only gets opened when a release is blocked?

With `@wdio/opentelemetry`, your test runs become telemetry like everything else. They land in the same backend as the services they exercise.

<!-- truncate -->

## The Morning CI Went Red

CI is red. You open Grafana, the same place you check when production gets noisy. The "WebdriverIO DevTools - Test Results" dashboard shows Results by status, Failures, Flaky, and Top failing actions. The failing action sits at the top of that list. The flaky panel counts tests that passed after a retry, including `specFileRetries` reruns, so it shows which tests need a second look.

Click the failing trace in the Tempo panel. Each test attempt is a root span named after the test title. With trace zips on, each action of the final attempt is a child span, and `devtools.failed_action` names the step that broke. You land on the failing step without scrolling through a log.

Then open the replay from the Replay column of the Test results panel. It opens the trace player with the screenshots, DOM, and network of that run. The hosted player only opens https zip URLs, so the bucket must serve https, allow anonymous `GET`, and allow CORS from the player host. For a local http bucket, download the zip and open it in the [Trace Player](/docs/devtools/trace-player) instead.

## Set Up the Service

The [OpenTelemetry docs](/docs/devtools/opentelemetry) cover every option and the collector settings. Install the package next to the devtools service:

```sh
npm install @wdio/opentelemetry --save-dev
```

The `otel` option needs `@wdio/devtools-service` 11.5.0 or later and `@wdio/opentelemetry` 1.0 or later, an optional peer of the devtools service. It works in trace or telemetry mode; live mode ignores it. Telemetry mode writes no zips, so there are no action spans and Top failing actions stays empty. Setting `otel` also enables `emitArtifactsManifest`, so you don't set it yourself.

```ts title="wdio.conf.ts"
process.env.DEVTOOLS_RUN_ID ??= `local-${Date.now()}`

export const config = {
    // ... your existing config ...
    capabilities: [{
        browserName: 'chrome'
    }],
    services: [['devtools', {
        mode: 'trace',
        traceGranularity: 'test',
        tracePolicy: 'on',
        otel: {
            artifactBaseUrl: `http://127.0.0.1:9000/traces/${process.env.DEVTOOLS_RUN_ID}`,
            traceZips: true
        }
    }]]
}
```

`artifactBaseUrl` ends in the run ID, so the run ID picks the bucket folder. Set `DEVTOOLS_RUN_ID` before the run: to your CI run ID in CI, or to a shell value locally. The `??=` line only fills it in when it is unset, so the upload must use the same value. The local flow below does. `pushTimeoutMs` caps the push and defaults to 30000.

The local flow, against the RustFS stack from the o11y example:

```sh
export DEVTOOLS_RUN_ID=local-$(date +%s)
npx wdio run wdio.conf.ts
AWS_ACCESS_KEY_ID=devtools AWS_SECRET_ACCESS_KEY=devtools-secret \
  aws --endpoint-url http://127.0.0.1:9000 s3 cp --recursive ./test-results/ s3://traces/$DEVTOOLS_RUN_ID/
```

The push is opt-in. The service pushes in `onComplete` only when `otel` is set, so leaving `otel` out turns it off. The upload source is `test-results/`, the directory the zip URLs are relative to, so each link resolves under `artifactBaseUrl`. Run the upload from the directory that holds `test-results/`: WDIO's `outputDir`, or the config directory when `outputDir` is unset.

The exporter speaks standard OTLP and reads `OTEL_EXPORTER_OTLP_ENDPOINT` and `OTEL_EXPORTER_OTLP_HEADERS`. The service name comes from `OTEL_SERVICE_NAME` and defaults to `devtools-tests`. The example is tested with Tempo through `grafana/otel-lgtm`. The shipped dashboard filters on `service.name` `devtools-tests`, so a custom `OTEL_SERVICE_NAME` needs its dashboard queries adjusted.

That's it. The terminal prints `[devtools] pushed N test(s) from M manifest(s) across K run(s)`.

Pushing from a separate CI job instead? Leave `otel` out and keep the manifest. The service then writes the manifest and pushes nothing, and the CLI pushes the same spans:

```ts title="wdio.conf.ts"
services: [['devtools', {
    mode: 'trace',
    traceGranularity: 'test',
    tracePolicy: 'on',
    emitArtifactsManifest: true
}]]
```

```sh
npx wdio-otel push ./test-results/devtools-artifacts-*.json \
  --artifact-base-url http://127.0.0.1:9000/traces/$DEVTOOLS_RUN_ID \
  --run-id $DEVTOOLS_RUN_ID \
  --trace-zips
```

Use the same flow as above: export `DEVTOOLS_RUN_ID`, run the tests with this config, upload `test-results/`, then push. `$DEVTOOLS_RUN_ID` must hold the same value in every step; in CI, use the CI run ID shared across jobs. The glob also picks up manifests that earlier runs left in `test-results/`, and `--run-id` relabels them as this run, so clear `test-results/` before the run. The flags are in the [package README](https://github.com/webdriverio/devtools/tree/main/packages/otel).

## Traces Stay in Your Bucket

Trace zips stay in your S3-compatible bucket. They never go to the OTLP backend. The service does not upload them either; the upload is the step shown above. For AWS S3, drop `--endpoint-url` from that command; for another S3-compatible store, point it at that store's endpoint. Either way, use your own credentials and bucket, and set `artifactBaseUrl` to that bucket's public https address plus the run ID. The address must serve the zips to your browser, with anonymous read and CORS for `https://trace.webdriver.io`.

The push reads the zips from disk, so it does not wait for the upload; only the replay link needs them in the bucket. The [o11y example](https://github.com/webdriverio/devtools/tree/main/examples/o11y) also shows a GitHub Actions step and an `onComplete` hook that does the upload. Once the zips are in the bucket, your browser fetches them directly, so they never transit Grafana. The dashboard's Replay link opens `${player_base}/?trace=<zip URL>`. `player_base` defaults to `https://trace.webdriver.io`, and the hosted player needs an https zip URL. To open a zip locally, use the [Trace Player](/docs/devtools/trace-player).

:::warning
Anyone who can reach the bucket can download the trace zips, which contain typed input; password fields, credential headers, cookies, and listed `secrets` are redacted. The push adds no redaction of its own: span text is redacted only where `maskInputs` and `secrets` already covered it in the manifest and zips. The config above exports failed-test and failed-action messages, every action's title and selector (with `traceZips`), and failed request paths, so those may carry personal data. The CLI adds console text with `--console-messages`.
:::

## What the Dashboard Shows

The "WebdriverIO DevTools - Test Results" dashboard ships in `examples/o11y`. Its panels cover:

- Results by status and test executions
- Failures and flaky tests (tests that passed after a retry, including `specFileRetries` reruns)
- Executions by status and p95 test duration
- Top failing actions and failing test traces in Tempo
- Test results and replays

## What's Next

These are not in 1.0 yet:

- span links between attempts
- a run root span
- traceparent injection into the app under test, so test spans connect to backend spans
- metrics and logs signals

## Learn More

- [OpenTelemetry](/docs/devtools/opentelemetry): setup, options and the CLI
- [Trace Mode](/docs/devtools/wdio/trace-mode): the artifacts the service writes
- [Trace Player](/docs/devtools/trace-player): open trace zips locally or in the hosted player
- [This WebDriver Went Tracing](/blog/2026/06/18/webdriverio-tracing): the trace mode announcement
- [`@wdio/opentelemetry`](https://github.com/webdriverio/devtools/tree/main/packages/otel): package README and source
- [Observability example](https://github.com/webdriverio/devtools/tree/main/examples/o11y): the Grafana and Tempo stack with the dashboard

Questions or feedback? Find us on [Discord](https://discord.webdriver.io).

Happy dashboarding.
