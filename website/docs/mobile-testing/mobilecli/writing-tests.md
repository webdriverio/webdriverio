---
id: writing-tests
title: Writing Tests
description: "Find, tap, type into and read elements with the Mobilecli engine: the supported selectors, iOS picker wheels, the keyboard and the page source of @wdio/mobilecli-driver."
---

WebdriverIO now also runs your tests through [mobilecli](https://github.com/mobile-next/mobilecli), the tool that Mobilewright uses to drive devices. What changes is the protocol, not the API: you write tests with the same WebdriverIO API as for Appium, with `$`, `$$`, element commands and `expect` matchers. The Mobilewright API itself, such as `locator.tap()` or `locator.fill()`, is not supported. The engine is there to make mobile testing easier when you do not want to set up Appium, while your tests stay the same. If you know Mobilewright, [Coming from Mobilewright](/docs/mobile-testing/mobilecli/coming-from-mobilewright) shows where each part of its API is in WebdriverIO.

This page covers what is specific to the engine: which selectors it supports, how it taps and types, how it turns an iOS picker wheel, and what to do about the on-screen keyboard.

```ts title="test/specs/login.e2e.ts"
import { browser, expect, $ } from '@wdio/globals'

describe('Login', () => {
    it('logs in with valid credentials', async () => {
        await $('~Login').click()
        await $('~input-email').setValue('test@webdriver.io')
        await $('~input-password').setValue('Test1234!', { mask: true })
        if (await browser.isKeyboardShown()) {
            await browser.hideKeyboard()
        }
        await $('~button-LOGIN').click()
        await expect($('~You are logged in!')).toHaveText('You are logged in!')
    })
})
```

## Selectors

Mobilecli has no element search of its own. The engine reads the UI tree of the screen and matches the selector itself. `$` and `$$` support these selectors today:

| Selector | iOS | Android |
|---|---|---|
| `~login` (accessibility id) | The accessibility identifier, or the label of an element without one. | The `content-desc`. |
| `id=login` | The same as `~login`. | The `resource-id`: the whole id (`com.example:id/login`) or only its name (`login`). |
| `XCUIElementTypeButton`, `android.widget.Button` (class name) | The element type. | The class. |
| `android.webkit.WebView`, `button` (css selector that is only a class) | `XCUIElementType` and the tag: `button` is `XCUIElementTypeButton`. | The whole class. |

They match the same attributes as in Appium, so a selector that works with Appium finds the same element here. Prefer `~` with an accessibility id: it works on both platforms and survives changes to the layout.

```ts
await $('~login').click()                              // accessibility id
await $('id=login').click()                            // id
await $('android.widget.Button').click()               // class name
await $('android.webkit.WebView').waitForDisplayed()   // class name, sent as a css selector
```

WebdriverIO sends a class as a class name only if it starts with `android.widget`, `android.view` or `XCUIElementType`. Any other class, such as `android.webkit.WebView`, goes out as a css selector. Appium finds that css selector as a class, and so does the engine. See [Class Name](/docs/selectors#class-name).

XPath, `-ios predicate string` and `-ios class chain` are not supported yet. XPath is planned.

The engine does not support these selectors, and there are no plans to add them:

- `-android uiautomator`, such as `$('android=new UiSelector().text("Login")')`.
- CSS that is more than a class, such as `#login` or `[text="Login"]`. WebdriverIO does not support CSS as a selector for native apps.

To find an Android element that only has a text, get all elements of its class with `$$` and compare `getText()`, as in [Android dropdowns](#android-dropdowns). This also works with Appium.

Any selector that is not supported fails with an `invalid selector` error that lists the supported ones:

```
The selector "//android.widget.Button" uses the strategy "xpath", which @wdio/mobilecli-driver does not support. Supported are: accessibility id, id, class name, and a css selector that is only a class, such as "android.webkit.WebView".
```

:::warning
Chained selectors like `$('~list').$('~item')` are not supported yet.
:::

Mobilecli leaves elements out of the UI tree that have no label, text or id and can not be used. Such an element can not be found. Give the elements that your tests use an accessibility id.

## Tap

Mobilecli has no click. `click()` and `tap()` do the same thing: a tap in the middle of the element.

```ts
await $('~button-LOGIN').click()
await $('~button-LOGIN').tap()
```

Before the tap, the engine waits until the element is visible, enabled and no longer moving, see [Waiting and timeouts](/docs/mobile-testing/mobilecli/waiting).

:::info
An element that is not on the screen is not scrolled to. `click()` and `tap()` with options (a place in the element, a button, a duration) and `browser.tap({ x, y })` are not supported yet.
:::

## Type and clear

| Command | What happens |
|---|---|
| `$('~input-email').setValue('test@webdriver.io')` | Replaces what is in the field with the text. |
| `$('~input-email').addValue('.nl')` | Adds the text to what is in the field. |
| `$('~input-email').clearValue()` | Empties the field, and fails if the field still has a value after that. |

Mobilecli types into the field that has the focus, so the engine taps the element first. An element that already has the focus is not tapped again: `addValue()` then adds the text where the cursor is. On iOS a tap on a field that has the focus would open the edit menu and lose the text. Only `string` and `number` values are supported. On an iOS picker wheel `setValue()` and `addValue()` turn the wheel instead, see [iOS picker wheels](#ios-picker-wheels).

With `{ mask: true }`, the text is replaced with `**MASKED**` in the logs and in the events for reporters, as with every protocol. Mobilecli still gets the real text:

```ts
await $('~input-password').setValue(process.env.PASSWORD!, { mask: true })
```

On iOS, mobilecli types the text key by key, 60 characters a second when the keyboard is up. You can type faster with `typingFrequency`, but above 60 characters can get lost, depending on how the app is built. A React Native text field whose value is set from JavaScript can lose the characters after the first one right after the app started ("Hello" becomes "Hlo"), where a native iOS text field kept up at four times that speed. Only type faster when your tests show that the app keeps up. If an app loses characters at 60, type slower with `typingFrequency` in the capability `mobilecli:options`, as with `appium:maxTypingFrequency` of Appium, see [Settings](/docs/mobile-testing/mobilecli/configuration#settings). Android sets the text without typing.

## Pickers and dropdowns

iOS and Android show a list of options in a different way, so a test handles them in a different way:

| Platform | What opens | How to select a value |
|---|---|---|
| iOS | A picker wheel | `setValue()` on the wheel, then tap the button that closes it. |
| Android | A list | Tap the item with the right text. The list closes. |

The examples use the dropdown of the [WebdriverIO demo app](https://github.com/webdriverio/native-demo-app). On iOS only a tap on its chevron opens it.

### iOS picker wheels

Typing does not move a picker wheel on iOS. On an element of type `XCUIElementTypePickerWheel`, `setValue()` and `addValue()` turn the wheel to the value that you pass, as Appium does. The engine does not tap the wheel and does not open the keyboard.

```ts
await $('~dropdown-chevron').click()
await $('XCUIElementTypePickerWheel').setValue('Appium is awesome')
await $('~done_button').click()
```

The value is the text of a row of the wheel, as it is shown on the screen. If the wheel has no row with that text, the command fails.

A date picker has a wheel per column. `$$('XCUIElementTypePickerWheel')` finds them from left to right, so you set each wheel on its own:

```ts
const [month, day, year] = await $$('XCUIElementTypePickerWheel')
await month.setValue('March')
await day.setValue('14')
await year.setValue('2027')
```

### Android dropdowns

Android has no picker wheels: `setValue()` on a dropdown does not select a value. Tap the dropdown to open its list, then tap the item.

The items of a standard dropdown have no accessibility id, and they all have the same `resource-id` (`android:id/text1`). Only their text is different, so get all items by their class and compare `getText()`:

```ts
await $('~Dropdown').click()
await $('android.widget.ListView').waitForDisplayed()
const item = await $$('android.widget.CheckedTextView').find(
    async (option) => (await option.getText()) === 'Appium is awesome'
)
if (!item) {
    throw new Error('The dropdown has no item "Appium is awesome"')
}
await item.click()
```

A custom dropdown can use other classes, such as `android.widget.TextView` for its items. Its items can also have an accessibility id, and then `~` finds them. To see what your app uses, open the dropdown and look at the [page source](#page-source).

:::info
The UI tree only has the items that are on the screen, and the engine can not scroll a list yet. To select an item further down a long list, run the test with Appium.
:::

### One test for both platforms

Check the platform in the test:

```ts
const value = 'Appium is awesome'

if (browser.isIOS) {
    await $('~dropdown-chevron').click()
    await $('XCUIElementTypePickerWheel').setValue(value)
    await $('~done_button').click()
} else {
    await $('~Dropdown').click()
    await $('android.widget.ListView').waitForDisplayed()
    const item = await $$('android.widget.CheckedTextView').find(
        async (option) => (await option.getText()) === value
    )
    if (!item) {
        throw new Error(`The dropdown has no item "${value}"`)
    }
    await item.click()
}
```

This also works with Appium.

## The keyboard

Typing opens the on-screen keyboard, and it stays open. Mobilecli leaves the keyboard out of the UI tree, so the engine can not see that an element is behind it: a tap on that element hits the keyboard. Close the keyboard before you tap an element that it may cover:

```ts
if (await browser.isKeyboardShown()) {
    await browser.hideKeyboard()
}
await $('~button-LOGIN').click()
```

`hideKeyboard()` takes no strategy: mobilecli decides how it closes the keyboard. It does nothing if no keyboard is open, and fails if the keyboard stays open. On a real iOS device it only works in an app that can be debugged.

## Read an element

| Command | Returns |
|---|---|
| `getText()` | The text of the element. If it has none, its label (the `content-desc` on Android). If it has none either, its value. |
| `getValue()` | The value of the element, for example what is typed in a field. An empty string if it has none. |
| `isDisplayed()` | Whether the element is on the screen and visible. `false` for an element that is not there. |
| `isEnabled()` | Whether the element is enabled. `false` for an element that is not there. |

:::info
`getText()` can return something else than with Appium, which returns the value before the label on iOS and never the `content-desc` on Android. Check `getText()` assertions when you move a suite from Appium.
:::

The matchers of `expect` that use these commands work too:

```ts
await expect($('~You are logged in!')).toHaveText('You are logged in!')
await expect($('~button-LOGIN')).toBeDisplayed()
await expect($('~button-LOGIN')).toBeEnabled()
```

## Read an attribute

`getAttribute(name)` returns what Appium returns, so a test that reads an attribute with Appium reads the same with the engine:

```ts
// Android: 'true' or 'false'
const checked = await $('~switch').getAttribute('checked')
// iOS: '1' or '0'
const value = await $('~switch').getAttribute('value')
```

Booleans are the strings `'true'` and `'false'`. A value that the element does not have is the string `'null'` on Android and `null` on iOS, as with Appium. It does not wait for the element to be visible.

| Platform | Supported attributes |
|---|---|
| Android | `checkable`, `checked`, `class`, `clickable`, `content-desc`, `displayed`, `enabled`, `focusable`, `focused`, `hint`, `long-clickable`, `package`, `password`, `resource-id`, `scrollable`, `selected`, `text`, `bounds`, and their aliases (`className`, `contentDescription`, `longClickable`, `resourceId`, `name`) |
| iOS | `type`, `name`, `label`, `value`, `placeholderValue`, `enabled`, `selected`, `focused`, `visible`, `rect`, and their `wd` aliases (`wdValue`) |

Other attributes fail. `hittable`, `accessible`, `traits`, `index`, `minValue` and `maxValue` on iOS are not in the UI tree of mobilecli: XCUITest reads them with an extra call for every element. On Android, `checkable`, `focusable`, `long-clickable`, `package`, `password`, `scrollable` and `displayed` need mobilecli 1.0.30 or later. `rect` on iOS can be 1 or 2 points smaller than with Appium.

## Page source

`browser.getPageSource()` returns the UI tree as mobilecli gives it, as a JSON string. It is not the XML that Appium returns:

```ts
const { elements } = JSON.parse(await browser.getPageSource())
// [{ type: 'Button', label: 'General', name: 'com.apple.settings.general', rect: { x: 16, y: 293, width: 370, height: 52 }, children: [...] }, ...]
```

Use it to find the labels and ids of the elements on a screen while you write a test.

## Next steps

- [Waiting and timeouts](/docs/mobile-testing/mobilecli/waiting): what each command waits for, and how long.
- [Supported commands](/docs/mobile-testing/mobilecli/commands): every command that works today.
