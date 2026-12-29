---
id: tauri
title: Tauri
description: "Test Tauri desktop apps on Windows, macOS and Linux with the WebdriverIO Tauri service, using the setup wizard or a manual configuration."
---

[Tauri](https://tauri.app/) is a framework for building lightweight, secure cross-platform desktop applications using a Rust backend and the operating system's native webview. WebdriverIO's Tauri service automates the discovery, launch, and driving of Tauri apps on Windows (WebView2), macOS (WKWebView), and Linux (WebKitGTK) so the same test suite works everywhere.

The advantages of using WebdriverIO for testing Tauri applications are:

- 🚗 auto-provisioning of the WebDriver layer — the in-app embedded plugin by default, or `tauri-driver` or the CrabNebula driver
- 📦 cross-platform binary detection (Edge WebView2 driver bundled on Windows)
- 🧩 the `tauri-plugin-wdio` plugin for `browser.tauri.execute()`, mocking of Tauri commands and log capture
- 🔗 deeplink + protocol handler testing
- 🪵 forwarding of Rust + frontend logs into the WebdriverIO test reporter

## Getting Started

To initiate a new WebdriverIO project, run:

```sh
npm create wdio@latest ./
```

When the wizard asks what type of testing you'd like to do, select _"Desktop Testing - of Electron, Tauri, Dioxus, or macOS Applications"_, then choose _Tauri_ at the framework prompt. The wizard then asks which WebDriver provider you want to use and the path to your debug binary. Choose the embedded driver, the service's default. If you leave the path blank, replace the placeholder app name in the generated config.

The wizard installs the npm packages, including `@wdio/tauri-plugin`, and prints the changes to make in your app: the Rust plugins, their permissions, `withGlobalTauri`, the frontend import and the debug build. [Manual Setup](#manual-setup) shows each one for the embedded driver.

## Manual Setup

The service supports WebdriverIO v9 (9.33.0 or later) and v10 (10.2.0 or later). If you already have a WebdriverIO project, install the service, and the plugin's frontend package in your app:

```sh
npm install --save-dev @wdio/tauri-service
npm install @wdio/tauri-plugin
```

Import the plugin at the top of your frontend's entry point, such as `src/main.ts`:

```ts
import '@wdio/tauri-plugin'
```

Your app needs two Rust plugins: `tauri-plugin-wdio` for `execute`, mocking and log capture, and `tauri-plugin-wdio-webdriver`, the WebDriver server that the default `embedded` provider connects to. Add both to `src-tauri/Cargo.toml`:

```toml
[dependencies]
tauri-plugin-wdio = "2"
tauri-plugin-wdio-webdriver = "2"
```

Register them in `src-tauri/src/lib.rs`. The WebDriver server is only registered in debug builds:

```rust
let builder = tauri::Builder::default().plugin(tauri_plugin_wdio::init());

#[cfg(debug_assertions)]
let builder = builder.plugin(tauri_plugin_wdio_webdriver::init());
```

`tauri-plugin-wdio` is registered in every build, so the builds you ship include it. To leave it out, see [Should I Include the Plugin in Production?](/docs/desktop-testing/tauri/plugin-setup#should-i-include-the-plugin-in-production).

Add both plugins' permissions to the `permissions` list in `src-tauri/capabilities/default.json`:

```json
{
    "permissions": [
        "core:default",
        "wdio:default",
        "wdio-webdriver:default"
    ]
}
```

Set `app.withGlobalTauri` to `true` in `src-tauri/tauri.conf.json`, then build a debug binary:

```sh
npm run tauri build -- --debug
```

Then add the service and capabilities to your config:

```ts
// wdio.conf.ts
export const config: WebdriverIO.Config = {
    // ...
    services: ['tauri'],
    capabilities: [{
        browserName: 'tauri',
        'tauri:options': {
            application: './src-tauri/target/debug/my-tauri-app' // my-tauri-app.exe on Windows
        }
    }]
}
```

That's it 🎉

Learn more about [platform requirements](/docs/desktop-testing/tauri/quick-start), [configuring the Tauri Service](/docs/desktop-testing/tauri/configuration), [the Tauri plugin setup](/docs/desktop-testing/tauri/plugin-setup), and [common usage patterns](/docs/desktop-testing/tauri/usage-examples).

Upgrading from version 1 of the service? See the [v1 to v2 migration guide](https://github.com/webdriverio/desktop-mobile/blob/wdio-tauri-service@v2.0.0/packages/tauri-service/docs/migration/v1-to-v2.md).
