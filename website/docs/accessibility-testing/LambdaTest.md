---
id: testmuai
title: TestMu AI (Formerly LambdaTest) Accessibility Testing
description: "Enable TestMu AI (formerly LambdaTest) accessibility testing in your WebdriverIO suite, configure scan options and view the accessibility reports."
---

# TestMu AI Accessibility Testing

You can easily integrate accessibility tests in your WebdriverIO test suites using [TestMu AI Accessibility Testing](https://www.testmuai.com/support/docs/accessibility-automation-settings/).

## Advantages of TestMu AI Accessibility Testing

TestMu AI Accessibility Testing helps you identify and fix accessibility issues in your web applications. The following are the key advantages:

* Seamlessly integrates with your existing WebdriverIO test automation.
* Automated accessibility scanning during test execution.
* Comprehensive WCAG compliance reporting.
* Detailed issue tracking with remediation guidance.
* Support for multiple WCAG standards (WCAG 2.0, WCAG 2.1, WCAG 2.2).
* Real-time accessibility insights in the TestMu AI dashboard.

## Get Started with TestMu AI Accessibility Testing

Follow these steps to integrate your WebdriverIO test suites with TestMu AI's Accessibility Testing:

1. Install the TestMu AI WebdriverIO service package.

```bash npm2yarn
npm install --save-dev wdio-lambdatest-service
```

2. Update your `wdio.conf.js` configuration file.

```javascript
exports.config = {
    //...
    user: process.env.LT_USERNAME || '<lambdatest_username>',
    key: process.env.LT_ACCESS_KEY || '<lambdatest_access_key>',

    capabilities: [{
        browserName: 'chrome',
        'LT:Options': {
            platform: 'Windows 10',
            version: 'latest',
            accessibility: true, // Enable accessibility testing
            'accessibility.wcagVersion': 'wcag21a', // WCAG version, e.g. wcag21aa or wcag22aa
            'accessibility.bestPractice': false,
            'accessibility.needsReview': true
        }
    }],

    services: [
        ['lambdatest', {
            tunnel: false
        }]
    ],
    //...
};
```

3. Run your tests as usual. TestMu AI will automatically scan for accessibility issues during test execution.

```bash
npx wdio run wdio.conf.js
```

### Scan a page on demand

To scan at a specific point in a web test, call the scan hook. The hook needs a WebDriver Classic session, so add `'wdio:enforceWebDriverClassic': true` to the capability:

```javascript
await browser.url('https://example.com')
await browser.execute('lambda-accessibility-scan')
```

## Configuration Options

Set these options as flat keys inside `LT:Options`:

* **`accessibility.wcagVersion`**: The WCAG standard to test against, for example:
  - `wcag21a` - WCAG 2.1 Level A
  - `wcag21aa` - WCAG 2.1 Level AA (default)
  - `wcag22aa` - WCAG 2.2 Level AA

* **`accessibility.bestPractice`**: Include best practice rules.

* **`accessibility.needsReview`**: Include issues that need manual review.

See [Scan configurations](https://www.testmuai.com/support/docs/accessibility-automation-scan-configurations/) for every WCAG version and option, with their defaults.

## Native Apps

You can also scan native Android and iOS apps on real devices. Upload your app first. The response contains an `app_url` such as `lt://APP1234567890`:

```sh
curl -u "$LT_USERNAME:$LT_ACCESS_KEY" \
  -X POST "https://manual-api.lambdatest.com/app/upload/realDevice" \
  -F "appFile=@app-debug.apk" \
  -F "name=my-app"
```

Then connect to the TestMu AI mobile hub and turn on accessibility in `LT:Options`:

```javascript
exports.config = {
    //...
    user: process.env.LT_USERNAME,
    key: process.env.LT_ACCESS_KEY,
    hostname: 'mobile-hub.lambdatest.com',
    port: 443,
    protocol: 'https',
    path: '/wd/hub',

    capabilities: [{
        platformName: 'Android',
        'LT:Options': {
            deviceName: 'Galaxy S23',
            platformVersion: '14',
            isRealMobile: true,
            app: 'lt://APP1234567890', // app_url from the upload
            accessibility: true,
            'accessibility.wcagVersion': 'wcag21aa'
        }
    }],
    //...
};
```

Call the scan hook when the screen you want to check is shown:

```javascript
describe('home screen', () => {
    it('is scanned for accessibility issues', async () => {
        await $('~home').waitForDisplayed()
        await browser.execute('lambda-accessibility-scan')
    })
})
```

To scan without calling the hook, set `'accessibility.autoScan': true` in `LT:Options`. See [AutoScan for Mobile App Accessibility](https://www.testmuai.com/support/docs/accessibility-mobile-autoscan/) for details.

## Viewing Accessibility Reports

After your tests complete, open [Accessibility Automation](https://accessibility.lambdatest.com/automation) in the TestMu AI dashboard. Each test shows the WCAG version it was checked against, the pages or app screens that were scanned and the number of issues found. Open a test to review each issue.

For more detailed information, visit the [TestMu AI Accessibility Automation documentation](https://www.testmuai.com/support/docs/accessibility-automation-settings/).

## Troubleshooting

### `ReferenceError: lambda is not defined`

The scan hook is not available in a WebDriver BiDi session, which WebdriverIO opens for Chrome by default. Add `'wdio:enforceWebDriverClassic': true` to the capability.

### The report shows WCAG 2.1 AA although you set another version

The options are probably nested in an `accessibilityOptions` object, which is ignored. Set them as flat keys such as `'accessibility.wcagVersion'` inside `LT:Options`.
