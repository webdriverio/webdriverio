---
id: waiting
title: Waiting and Timeouts
description: "Learn what each command of the Mobilecli engine waits for before it acts, how to change the timeouts, and how to give a single command more time."
---

With the Mobilecli engine a test needs no waits of its own. WebdriverIO first waits until the element exists, as it does with every protocol, see [Auto-waiting](/docs/autowait). The engine then waits until the element can be used: an action until the element is visible, enabled and no longer moving, a read until it is visible. This page explains these waits and their timeouts.

```ts title="wdio.conf.ts"
export const config: WebdriverIO.Config = {
    // ...
    waitforTimeout: 5000,   // how long a command waits for its element, in ms
    waitforInterval: 100    // the time between two reads of the screen, in ms
}
```

## What a command waits for

| Command | Waits until the element |
|---|---|
| `click()`, `tap()`, `setValue()`, `addValue()`, `clearValue()` | is on the screen, is visible, is enabled, and does not move: it is at the same place in two reads of the screen. On iOS the UI tree also has the elements that are scrolled away: the engine first swipes such an element onto the screen, as XCTest does with Appium. |
| `doubleClick()`, `pinch()`, `zoom()`, and the tap, touch, pinch and drag scripts of Appium with an `elementId` | is visible, is enabled, does not move, and at least a part of it is on the screen. On iOS the engine first swipes an element that is scrolled away onto the screen, as XCTest does with Appium. The fingers go to the part that is on the screen. `mobile: dragFromToWithVelocity` fails when the swipe to its second element takes the first off the screen. |
| A finger that moves to an element in `browser.action('pointer')`, and so in `dragAndDrop()`, `longPress()` and `click()` with options, which WebdriverIO sends as pointer actions, and the element of a swipe or scroll script | is visible, is enabled, does not move, and at least a part of it is on the screen. On iOS the engine waits until an element that is scrolled away is scrolled onto the screen, so that every finger touches the screen: it does not swipe, as WebDriver does not scroll for pointer actions, and a swipe or scroll script swipes in its element, not to it. The fingers go to the part that is on the screen. |
| `getText()`, `getValue()` | is on the screen and is visible. |
| `getLocation()`, `getSize()` | is visible, and at least a part of it is on the screen. On iOS the UI tree also has the elements that are scrolled away: the engine waits until such an element is scrolled onto the screen, the same as `isDisplayed()` says. |

On Android the UI tree only has the elements that are on the screen, so WebdriverIO does not find an element that is scrolled away, as with Appium: scroll to it first with [`scrollIntoView()`](/docs/mobile-testing/mobilecli/writing-tests#swipe-and-scroll), or use `tap()`, which scrolls to an element that WebdriverIO did not find. The engine does not swipe for it on its own, because it can not tell an element below the screen from one that is not there yet.

An element is visible if mobilecli says so, or else if it has a size. An element that keeps moving is used where it is when the time is up.

The engine never reads the text, place or size of an element that can not be seen. This differs from Appium and the WebDriver protocol: there `getLocation()` and `getSize()` return at once, also for a hidden element, and a finger moves to an element without waiting for it.

If the time is up, the command fails with the reason:

```
Element with the selector "login" (accessibility id): element found but not enabled after 5000ms
```

`isDisplayed()` and `isEnabled()` do not wait: they return how the element is now, and `false` for an element that is not on the screen. `getAttribute()` does not wait until the element is visible or enabled either: it returns the attribute as it is now.

## Timeouts

How long a command waits can be set in three places. The first one in this list that is set is used:

| Where | Timeout | Interval |
|---|---|---|
| The test, from that line on | `browser.setTimeout({ implicit: 10000 })` | |
| The capability `mobilecli:options` | `actionTimeout` | `pollInterval` |
| The WebdriverIO config | `waitforTimeout` (5000) | `waitforInterval` (100) |

```ts title="wdio.conf.ts"
export const config: WebdriverIO.Config = {
    // ...
    capabilities: [{
        platformName: 'Android',
        'mobilecli:options': {
            actionTimeout: 10000,
            pollInterval: 200
        }
    }]
}
```

An element that is not on the screen at all is waited for by WebdriverIO first, for `waitforTimeout`. The timeout of the engine starts when the element is there.

`browser.setTimeout()` only uses `implicit`. A native app has no page load and no scripts, so `pageLoad` and `script` do nothing.

The timeouts of your test framework stay as they are, for example `mochaOpts.timeout` for the time a whole test can take. See [Timeouts](/docs/timeouts).

## Give one command more time

The commands of WebdriverIO have no timeout of their own: `$('~login').click({ timeout: 10000 })` is not supported. For one command that needs more time, wait for its element first with the matching wait command:

| Command | Wait first with |
|---|---|
| `click()`, `tap()`, `setValue()`, `addValue()`, `clearValue()` | `await $('~login').waitForEnabled({ timeout: 20000 })` |
| `getText()`, `getValue()` | `await $('~message').waitForDisplayed({ timeout: 20000 })` |

```ts
await $('~button-LOGIN').waitForEnabled({ timeout: 20000 })
await $('~button-LOGIN').click()
```

To give all commands more time from a line on, use `browser.setTimeout({ implicit: 20000 })`.

## Wait without a command

To wait for a state without acting on the element, use the wait commands of WebdriverIO:

| Wait until the element | Command |
|---|---|
| is visible | `await $('~message').waitForDisplayed({ timeout: 10000 })` |
| is gone or hidden | `await $('~spinner').waitForDisplayed({ reverse: true })` |
| is enabled | `await $('~submit').waitForEnabled()` |
| is disabled | `await $('~submit').waitForEnabled({ reverse: true })` |
| exists | `await $('~message').waitForExist()` |

## Next steps

- [Settings](/docs/mobile-testing/mobilecli/configuration#settings): the other waiting settings, such as `stabilityDelay` and `screenFreshTime`.
- [Coming from Mobilewright](/docs/mobile-testing/mobilecli/coming-from-mobilewright#timeouts): how the timeouts of Mobilewright map to WebdriverIO.
