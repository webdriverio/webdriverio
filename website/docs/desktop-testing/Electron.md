---
id: electron
title: Electron
description: "Test Electron apps with the WebdriverIO Electron service, which sets up Chromedriver, detects your app binary and lets you mock Electron APIs."
---

Electron is a framework for building desktop applications using JavaScript, HTML, and CSS. By embedding Chromium and Node.js into its binary, Electron allows you to maintain one JavaScript codebase and create cross-platform apps that work on Windows, macOS, and Linux — no native development experience is required.

WebdriverIO provides an integrated service that simplifies the interaction with your Electron app and makes testing it very simple. The advantages of using WebdriverIO for testing Electron applications are:

- 🚗 auto-setup of required Chromedriver
- 📦 automatic path detection of your Electron application - supports [Electron Forge](https://www.electronforge.io/) and [Electron Builder](https://www.electron.build/)
- 🧩 access Electron APIs within your tests
- 🕵️ mocking of Electron APIs via a Vitest-like API

You just need a few simple steps to get started. Watch this simple step-by-step getting started video tutorial from the [WebdriverIO YouTube](https://www.youtube.com/@webdriverio) channel:

<LiteYouTubeEmbed
    id="iQNxTdWedk0"
    title="Getting Started with ElectronJS Testing in WebdriverIO"
/>

Or follow the guide in the following section.

## Getting Started

To initiate a new WebdriverIO project, run:

```sh
npm create wdio@latest ./
```

An installation wizard will guide you through the process. When asked what type of testing you'd like to do, select _"Desktop Testing - of Electron, Tauri, Dioxus, or macOS Applications"_, then choose _Electron_ at the framework prompt. Afterwards provide the path to your compiled Electron application, e.g. `./dist`, then just keep the defaults or modify based on your preference.

The configuration wizard will install all required packages and create a `wdio.conf.js` or `wdio.conf.ts` with the necessary configuration to test your application. If you agree to autogenerate some test files you can run your first test via `npm run wdio`.

## Manual Setup

The service supports WebdriverIO v9 (9.33.0 or later) and v10 (10.2.0 or later). If you are already using WebdriverIO in your project you can skip the installation wizard and just add the following dependencies:

```sh
npm install --save-dev @wdio/electron-service
```

Then you can use the following configuration:

```ts
// wdio.conf.ts
export const config: WebdriverIO.Config = {
    // ...
    services: [['electron', {
        appEntryPoint: './path/to/bundled/electron/main.bundle.js',
        // replaces the default ['--no-sandbox'], so keep it in the list if your app needs it
        appArgs: ['--no-sandbox', /** ... */],
    }]]
}
```

That's it 🎉

Learn more about how [to configure the Electron Service](/docs/desktop-testing/electron/configuration), [how to mock Electron APIs](/docs/desktop-testing/electron/api-reference) and [how to access Electron APIs](/docs/desktop-testing/electron/api).

Upgrading from version 10 of the service? See the [v10 to v11 migration guide](https://github.com/webdriverio/desktop-mobile/blob/wdio-electron-service@v11.0.0/packages/electron-service/docs/migration/v10-to-v11.md).
