# webdriver

Low-level WebDriver, WebDriver BiDi, and Appium client. No `$` / element
sugar — that lives in `webdriverio`.

## Layout

- `src/` — session factory, request pipeline, command wrapper
- `src/bidi/` — BiDi types and helpers; many files are generated
- `src/cjs/` — CJS interop entry

Protocol *definitions* live in `@wdio/protocols`. This package *implements*
the HTTP / BiDi calls those specs describe.

## Generated BiDi

```sh
GITHUB_AUTH=$(gh auth token) pnpm run generate:bidi
```

Without `GITHUB_AUTH` the generator skips and changes nothing.

Do not hand-edit generated files under `src/bidi/`. Change the CDDL pipeline
in `infra/bidiCodegen/` and regenerate. `pnpm run generate:bidi` also oxlint-fixes
the output.

## Commands

```sh
pnpm run dev webdriver
pnpm run test:package webdriver
pnpm run test:typings:webdriver
```

New protocol methods: add the spec in `packages/wdio-protocols/src/protocols/`
first, compile, then wire the client here if a custom implementation is
required. Most commands are generated from the spec and need no hand-written
client method.

## Guardrails

- Do not import `webdriverio` from this package (layering).
- Session / request middleware changes affect every command. Cover them with
  unit tests around the request pipeline, not one test per command.
- Interop: CJS consumers are checked by `pnpm run test:interop`.
- BiDi unit tests deliver bytes through the socket `message` listener registered
  by `BidiCore.connect`. Do not add a test-only response accessor.
- `deleteSession` skips `logger.clearLogger()` only when
  `environment.value.variables.WDIO_WORKER_ID` is set. Unit tests must set that
  field. `process.env.WDIO_WORKER_ID` is not read here.
- Base64 summarization of command arguments belongs to `@wdio/utils`
  `transformCommandLogResult`. Tests in this package only check that a string
  result from that helper is copied into the WebDriver error.
