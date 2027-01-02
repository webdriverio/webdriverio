---
id: dioxus
title: Dioxus
description: "Test Dioxus desktop apps on Windows, macOS and Linux with the WebdriverIO Dioxus service, using the setup wizard or a manual configuration."
---

[Dioxus](https://dioxuslabs.com/) is a Rust framework for building cross-platform apps from a single codebase. Its desktop apps render in the operating system's native webview (Wry), and WebdriverIO's Dioxus service automates their discovery, launch, and driving on Windows (WebView2), macOS (WKWebView), and Linux (WebKitGTK) so the same test suite works everywhere.

The advantages of using WebdriverIO for testing Dioxus applications are:

- 🚗 an embedded in-process WebDriver server, so no external driver binary is needed on any platform
- 🧩 `browser.dioxus.execute()`, mocking and window management, provided by the service via the `wdio-dioxus` crate
- 🔗 deeplink + protocol handler testing
- 🪵 forwarding of Rust + frontend logs into the WebdriverIO test reporter

## Getting Started

To initiate a new WebdriverIO project, run:

```sh
npm create wdio@latest ./
```

When the wizard asks what type of testing you'd like to do, select _"Desktop Testing - of Electron, Tauri, Dioxus, or macOS Applications"_, then choose _Dioxus_ at the framework prompt. The wizard then asks for the path to your debug binary. If you leave it blank, the generated config points at the `dx build --desktop` output: replace the placeholder crate and app names in it.

The wizard installs the npm packages and prints the changes to make in your app: the `wdio-dioxus` crate, its setup in `src/main.rs` and the debug build. [Manual Setup](#manual-setup) shows each one.

## Manual Setup

The service supports WebdriverIO v9 (9.33.0 or later) and v10 (10.2.0 or later). If you already have a WebdriverIO project, install the service:

```sh
npm install --save-dev @wdio/dioxus-service
```

Testing requires the `wdio-dioxus` crate. When the service launches the app, it starts the WebDriver server the service connects to, and enables `browser.dioxus.execute()`, mocking, and log capture. Add it to your `Cargo.toml`:

```toml
[dependencies]
wdio-dioxus = "2"
```

…and install it into your Dioxus desktop config in `src/main.rs`. The `#[cfg(debug_assertions)]` guard keeps it out of release builds:

```rust
fn main() {
    let mut config = dioxus::desktop::Config::new();

    #[cfg(debug_assertions)]
    {
        config = wdio_dioxus::install(config);
    }

    dioxus::LaunchBuilder::desktop()
        .with_cfg(config)
        .launch(App);
}
```

Build the app for testing with the [Dioxus CLI](https://dioxuslabs.com/learn) (a debug build keeps the driver active). `dx` bundles the files your app loads with `asset!()`, which a plain `cargo build` binary can't load:

```sh
dx build --desktop
```

Then add the service and capabilities to your config. `dx` prints the binary's path, which differs on each OS:

```ts
// wdio.conf.ts
export const config: WebdriverIO.Config = {
    // ...
    services: ['dioxus'],
    capabilities: [{
        browserName: 'dioxus',
        'dioxus:options': {
            // on Linux ./target/dx/my_app/debug/linux/app/my_app,
            // on Windows ./target/dx/my_app/debug/windows/app/my_app.exe
            application: './target/dx/my_app/debug/macos/MyApp.app/Contents/MacOS/my_app'
        }
    }]
}
```

That's it 🎉

Learn more about [platform requirements](/docs/desktop-testing/dioxus/quick-start), [configuring the Dioxus Service](/docs/desktop-testing/dioxus/configuration), [the app setup](/docs/desktop-testing/dioxus/app-setup), and [common usage patterns](/docs/desktop-testing/dioxus/usage-examples).

Upgrading from version 1 of the service? See the [v1 to v2 migration guide](https://github.com/webdriverio/desktop-mobile/blob/wdio-dioxus-service@v2.0.0/packages/dioxus-service/docs/migration/v1-to-v2.md).
