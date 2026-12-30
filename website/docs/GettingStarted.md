---
id: gettingstarted
title: Getting Started
description: Create a WebdriverIO project with npm init wdio@latest, run your first test and find the next guide for your platform.
---

Set up WebdriverIO in an existing or new project with one command, then run your first test. The configuration wizard asks what you want to test (web, mobile, desktop or VS Code extensions), which framework and reporters to use, and installs everything for you.

:::info
These are the docs for WebdriverIO __v10__. Still on v9? Use the [v9 documentation](https://v9.webdriver.io) or follow the [v10 migration guide](/docs/v10-migration).
:::

:::tip Using a coding agent?
Point it at [`https://webdriver.io/llms.txt`](https://webdriver.io/llms.txt) or connect the docs MCP server at `https://webdriver.io/mcp`. See [WebdriverIO for Coding Agents](/docs/ai-agents).
:::

## Initiate a WebdriverIO Setup

The [WebdriverIO Starter Toolkit](https://www.npmjs.com/package/create-wdio) adds a complete WebdriverIO setup to an existing or new project. In the root directory of an existing project, run:

<Tabs
  defaultValue="npm"
  values={[
    {label: 'NPM', value: 'npm'},
    {label: 'Yarn', value: 'yarn'},
    {label: 'pnpm', value: 'pnpm'},
    {label: 'bun', value: 'bun'},
  ]
}>
<TabItem value="npm">

```sh
npm init wdio@latest .
```

or if you want to create a new project:

```sh
npm init wdio@latest ./path/to/new/project
```

</TabItem>
<TabItem value="yarn">

:::note

With Yarn 2 or later, Plug'n'Play is not supported. Before you run the wizard, add `nodeLinker: node-modules` to the `.yarnrc.yml` file of the project:

```sh
echo 'nodeLinker: node-modules' >> .yarnrc.yml
```

Yarn 1 is not supported.

:::

```sh
yarn create wdio .
```

or if you want to create a new project:

```sh
yarn create wdio ./path/to/new/project
```

</TabItem>
<TabItem value="pnpm">

```sh
pnpm create wdio@latest .
```

or if you want to create a new project:

```sh
pnpm create wdio@latest ./path/to/new/project
```

With pnpm 11 or later, the wizard saves `strictDepBuilds: false` in the `pnpm-workspace.yaml` file of the project: pnpm then skips the build scripts of the installed packages instead of failing on them. WebdriverIO does not need these scripts. When only a parent folder has a `pnpm-workspace.yaml` file, the wizard changes no file and tells you where to add the setting.

</TabItem>
<TabItem value="bun">

```sh
bun create wdio@latest .
```

or if you want to create a new project:

```sh
bun create wdio@latest ./path/to/new/project
```

</TabItem>
</Tabs>

This single command downloads the WebdriverIO CLI tool and runs a configuration wizard that helps you to configure your test suite.

<CreateProjectAnimation />

The wizard will prompt a set questions that guides you through the setup. You can pass a `--yes` parameter to pick a default set up which will use Mocha with Chrome using the [Page Object](https://martinfowler.com/bliki/PageObject.html) pattern.

<Tabs
  defaultValue="npm"
  values={[
    {label: 'NPM', value: 'npm'},
    {label: 'Yarn', value: 'yarn'},
    {label: 'pnpm', value: 'pnpm'},
    {label: 'bun', value: 'bun'},
  ]
}>
<TabItem value="npm">

```sh
npm init wdio@latest . -- --yes
```

</TabItem>
<TabItem value="yarn">

With Yarn 2 or later, add `nodeLinker: node-modules` to the `.yarnrc.yml` file of the project first: Plug'n'Play is not supported.

```sh
yarn create wdio . --yes
```

</TabItem>
<TabItem value="pnpm">

```sh
pnpm create wdio@latest . --yes
```

</TabItem>
<TabItem value="bun">

```sh
bun create wdio@latest . --yes
```

</TabItem>
</Tabs>

### Answer the wizard with flags

Every question in the wizard has a command line flag. A flag answers its question and the wizard asks only the rest. Together with `--yes`, the wizard uses the defaults for the rest and never prompts, which is what a coding agent or a CI job needs:

```sh
# Cucumber in JavaScript, with the spec and JUnit reporters
npm init wdio@latest . -- --yes --framework cucumber --no-typescript --reporters spec,junit

# Firefox and Edge instead of Chrome
npm init wdio@latest . -- --yes --browsers firefox,edge

# An Android app with Appium
npm init wdio@latest . -- --yes --mobile-environment android

# React component tests
npm init wdio@latest . -- --yes --runner component --preset react

# Write the config, but install the dependencies yourself
npm init wdio@latest . -- --yes --no-npm-install
```

With Yarn, pnpm and bun, pass the flags without the `--` separator, e.g. `pnpm create wdio@latest . --yes --framework cucumber`.

The most common flags:

| Flag | Values |
| --- | --- |
| `--runner` | `e2e` (default), `component`, `desktop`, `vscode`, `roku` |
| `--framework` | `mocha` (default), `jasmine`, `cucumber`, `vitest`, `serenity-mocha`, `serenity-jasmine`, `serenity-cucumber` |
| `--typescript` / `--no-typescript` | TypeScript is the default when the project has a `tsconfig.json` |
| `--browsers` | Comma-separated list of `chrome` (default), `firefox`, `safari`, `edge` |
| `--mobile-environment` | `android`, `ios` |
| `--backend` | `local` (default), `saucelabs`, `browserstack`, `experitest`, `grid`, `other` |
| `--preset` | `lit`, `vue`, `svelte`, `solid`, `stencil`, `react`, `preact`, `other`, with `--runner component` |
| `--desktop-framework` | `electron`, `tauri`, `dioxus`, `macos`, with `--runner desktop` |
| `--reporters`, `--services`, `--plugins` | Comma-separated short names, e.g. `--reporters spec,junit --services visual` |
| `--agent-support` / `--no-agent-support` | Write the `AGENTS.md` section and the `wdio-session` skill (on by default) |
| `--npm-install` / `--no-npm-install` | Install the dependencies (on by default) |

`npm init wdio@latest -- --help` lists every flag, the values it accepts and the question it answers. Boolean flags take a `--no-` prefix. The same flags work with `npx wdio config`.

The wizard checks each flag against your setup. An unknown value, a flag for a question it would not ask, or a value it would not offer for your setup stops it with exit code 2 before it writes any file:

```
Error: --preset does not apply to this setup. UI framework of your components (with --runner component).
```

## Install CLI Manually

You can also add the CLI package to your project manually via:

```sh
npm i --save-dev @wdio/cli
npx wdio --version # prints e.g. `8.13.10`

# run configuration wizard
npx wdio config
```

pnpm 11 stops the install with `ERR_PNPM_IGNORED_BUILDS` for the `edgedriver` and `geckodriver` install scripts. These scripts only pre-download the drivers, and WebdriverIO downloads a missing driver when a session starts. To skip them, add them to `allowBuilds` in your `pnpm-workspace.yaml`. Set an entry to `true` instead to keep the pre-download:

```yaml
allowBuilds:
  edgedriver: false
  geckodriver: false
```

## Run Test

You can start your test suite by using the `run` command and pointing to the WebdriverIO config that you just created:

```sh
npx wdio run ./wdio.conf.js
```

If you like to run specific test files you can add a `--spec` parameter:

```sh
npx wdio run ./wdio.conf.js --spec example.e2e.js
```

or define suites in your config file and run just the test files defined by in a suite:

```sh
npx wdio run ./wdio.conf.js --suite exampleSuiteName
```

## Run in a script

If you would like to use WebdriverIO as an automation engine in [Standalone Mode](/docs/setuptypes#standalone-mode) within a Node.JS script you can also directly install WebdriverIO and use it as a package, e.g. to generate a screenshot of a website:

```js reference useHTTPS
https://github.com/webdriverio/example-recipes/blob/fc362f2f8dd823d294b9bb5f92bd5991339d4591/getting-started/run-in-script.js#L2-L19
```

__Note:__ all WebdriverIO commands are asynchronous and need to be properly handled using [`async/await`](https://javascript.info/async-await).

## Record tests

WebdriverIO provides tools to help you get started by recording your test actions on screen and generate WebdriverIO test scripts automatically. See [Recorder tests with Chrome DevTools Recorder](/docs/record) for more information.

## System Requirements

You’ll need [Node.js](http://nodejs.org) installed.

- Install at least v22.23.4, v24.22.1 or v26.12.1 (or a later release of these lines). These are the first releases with the [updated CA store](https://nodejs.org/en/blog/vulnerability/october-2026-security-releases) for the eMudhra intermediate CA compromise
- Only releases that are or will become an LTS release are officially supported

If Node is not currently installed on your system, we suggest utilizing a tool such as [NVM](https://github.com/creationix/nvm) or [Volta](https://volta.sh/) to assist in managing multiple active Node.js versions. NVM is a popular choice, while Volta is also a good alternative.

## Watch the Introduction

<LiteYouTubeEmbed
    id="rA4IFNyW54c"
    title="Getting Started with WebdriverIO"
/>

More videos are on the [official YouTube channel](https://youtube.com/@webdriverio).

## Next Steps

- Pick your platform: [Web Browsers](/docs/platforms/web), [Mobile Apps](/docs/platforms/mobile), [Desktop Apps](/docs/platforms/desktop) or [Extensions & Editors](/docs/platforms/apps-and-extensions)
- Learn how to [select elements](/docs/selectors) and write [assertions](/docs/assertion)
- Configure the test runner in [`wdio.conf.ts`](/docs/configurationfile)
- Get help on [Discord](https://discord.webdriver.io)
