---
id: masking
title: Masking and Secret Redaction
description: "How DevTools masks password fields and redacts typed passwords and listed secrets from the dashboard, traces and files, and what it does not cover."
---

DevTools hides passwords and other secrets from the dashboard, the trace and the files it writes. Use this page to decide which values to list in `secrets` and which masking options to change. Masking applies in live and trace mode, on all four adapters.

## Default password masking

Password fields are masked without configuration:

- The replayed page shows `••••` for the value of every `<input type="password">`, keystroke by keystroke. The placeholder hides the password's length.
- A typed password is redacted from every row, network entry, console line and trace event. The row for `setValue("#password", "••••")` shows the placeholder.
- The values of `Authorization`, `Proxy-Authorization`, `Cookie` and `Set-Cookie` headers are redacted. Header names stay. Cookie values from `document.cookie` and from `getCookies` are redacted, and cookie names stay.

To find password fields, DevTools asks the browser for each field's type before a typing command. The request adds one short round trip, capped at 2 seconds. If it cannot tell, or the request fails, DevTools redacts the value and logs one warning. Nightwatch's `setPassword` is always treated as a password.

## Masking options

`maskInputs` and `maskSelectors` set the masking; the [Reference](/docs/devtools/reference#options) lists every option and default.

- `maskInputs` (default `true`) controls password masking and automatic redaction. `false` records passwords as typed, though a password's live value still stays out of the DOM snapshot. Selectors and `secrets` still apply.
- `maskSelectors` (default `[]`) masks the text, value, `aria-label`, `title`, `alt` and `placeholder` of each matching element, and everything inside it. Use it for data that is not a password, such as an account number.

## Listing secrets

Use `secrets` for values that are not password fields: API tokens, usernames, session IDs, text typed into a plain field, or a native app's password.

```ts
secrets: ['SuperSecretPassword!', { env: 'LOGIN_PASSWORD' }]
```

- A string is the value itself. `{ env: 'NAME' }` reads the variable when the adapter starts, so a committed config names the variable and not the value.
- A listed value is redacted from the start of the run, not only once it is typed.
- Encoded forms are redacted too: JSON-escaped, URL-encoded, form-encoded and XML-escaped.
- Selenium's `DevTools.configure()` re-reads `secrets` and keeps the passwords already learned, unless it sets `maskInputs: false`.

## Python options

The Python adapter takes the same settings in four places:

- `enable(mask_inputs=..., mask_selectors=[...], secrets=[...])`, with `{"env": "LOGIN_PASSWORD"}` allowed in `secrets`.
- Flags: `--devtools-no-mask-inputs`, `--devtools-mask-selector SELECTOR`, `--devtools-secret VALUE` and `--devtools-secret-env NAME`. The last two repeat.
- ini keys: `devtools_mask_inputs`, `devtools_mask_selectors` and `devtools_secret_envs` (variable names, one per line).
- Environment: `DEVTOOLS_MASK_INPUTS=0`, `DEVTOOLS_MASK_SELECTORS=".a,.b"` and `DEVTOOLS_SECRET_ENVS=LOGIN_PASSWORD,API_TOKEN`.

A `--devtools-secret` value is dropped from the Run-all and rerun commands the dashboard holds, so a rerun started from the dashboard does not redact it. Use `--devtools-secret-env` instead, because reruns inherit environment variables. On the JavaScript adapters, pass secrets through an environment variable too: a secret on the command line shows as `••••` in Run-all and rerun.

## Limits

- **Pixels.** Screenshots, the screencast, the filmstrip and the video show what the browser painted.
- **Live run before typing.** The live dashboard holds what was sent before a password was typed. The spec source can show a password written as a literal, and so can the login page's text. A trace written at the end of the run carries neither.
- **Keyboard input with no target field.** `browser.keys()`, Selenium `actions().sendKeys()`, Nightwatch `keys()` and Python `ActionChains` name no field to read. List the value in `secrets`.
- **Fields that are not password fields.** Text typed into them is not masked. A password field the page turns into a text field before typing is not masked either. On Nightwatch, a field whose selector first matches another element is not read. List the value in `secrets`.
- **Partial values.** No prefix of a value is replaced. Partial values typed into a field the page does not mask stay in its value updates.
- **Passwords written in pieces.** In `sendKeys('Super', Key.SHIFT, 'Secret')` the typed row is redacted, but the source keeps each literal. List the value in `secrets`, and type it from that variable.
- **Native apps.** A native app has no field type to read. List its passwords in `secrets`.
- **Allure attachments.** A test's trace, screenshot and video are attached when that test ends. Archives written before a later test typed a password are rewritten at the end of the run, but the copy in the Allure results is not. List the value in `secrets` to redact it from the start.
- **Binary and base64 data.** Images, fonts and long base64 bodies are left alone, unless a value is exactly the secret. A short secret can occur in base64 by chance.
- **Other encodings.** Base64 inside a header other than the four credential headers, and HTML entities, are not redacted.
- **Keys and file names.** Object keys in captured data and file names are kept, so the data keeps its shape.
- **The terminal.** Output from the test runner itself is not redacted.
- **Fields that report no type.** Not treated as passwords, except on WebdriverIO Appium mobile-web sessions, which redact them.
- **Short values.** A listed value under 4 characters is never redacted, because replacing it would rewrite unrelated text across the trace.
- **Selector scope.** Under a `maskSelectors` match, only the text, the field value and the `aria-label`, `title`, `alt` and `placeholder` attributes are masked. Other attributes, such as `data-*` and `href`, replay as written.
- **Page text.** Text the page displays by itself is unmasked unless a `maskSelectors` entry covers it.
