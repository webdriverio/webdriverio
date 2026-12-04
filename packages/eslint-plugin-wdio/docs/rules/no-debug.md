# Disallow browser.debug() and driver.debug() in tests (wdio/no-debug)

`browser.debug()` and `driver.debug()` statements are only useful for debugging tests and should not be committed into the codebase.

## Rule Details

Examples of **incorrect** code for this rule:

```js
describe('my feature', () => {
    it('should do something', async () => {
        await browser.url('/');
        await browser.debug('/');
        // ...
    });
});
```

Examples of **correct** code for this rule:

```js
describe('my feature', () => {
    it('should do something', async () => {
        await browser.url('/');
        // ...
    });
});
```

## Config

An object containing:

- `instances`: **string[]** name of instances to check, default is `["browser", "driver"]`, this covers both the `browser` and `driver` variables. Set it to a custom list if you are using [multi-remote](https://webdriver.io/docs/multiremote) instances.

### Config examples

```js
{
    'wdio/no-debug': ['error', { instances: ['myChromeBrowser', 'myFirefoxBrowser'] }]
}
```
