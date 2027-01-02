---
id: integrate-with-smartui
title: SmartUI
description: "Add AI-powered visual regression testing to WebdriverIO tests with TestMu AI (formerly LambdaTest) SmartUI, including setup and options."
---

TestMu AI (Formerly LambdaTest) [SmartUI](https://www.testmuai.com/support/docs/smart-visual-testing/) provides AI-powered visual regression testing for your WebdriverIO tests. It captures screenshots, compares them against baselines, and highlights visual differences with intelligent comparison algorithms.

## Setup

**Create a SmartUI project**

[Sign in](https://accounts.lambdatest.com/register) to TestMu AI (Formerly LambdaTest) and navigate to [SmartUI Projects](https://smartui.lambdatest.com/) to create a new project. Select **Web** as the platform and configure your project name, approvers, and tags.

**Set up credentials**

Get your `LT_USERNAME` and `LT_ACCESS_KEY` from the TestMu AI (Formerly LambdaTest) dashboard and set them as environment variables:

```sh
export LT_USERNAME="<your username>"
export LT_ACCESS_KEY="<your access key>"
```

**Configure WebdriverIO**

The SmartUI hooks run on the TestMu AI grid, so no extra package is needed. Update your `wdio.conf.js`:

```javascript
exports.config = {
  user: process.env.LT_USERNAME,
  key: process.env.LT_ACCESS_KEY,

  capabilities: [{
    browserName: 'chrome',
    browserVersion: 'latest',
    'wdio:enforceWebDriverClassic': true, // SmartUI hooks need WebDriver Classic
    'LT:Options': {
      platform: 'Windows 10',
      build: 'SmartUI Build',
      name: 'SmartUI Test',
      'smartUI.project': '<Your Project Name>',
      'smartUI.build': '<Your Build Name>',
      'smartUI.baseline': false
    }
  }]
}
```

## Usage

Use `browser.execute('smartui.takeScreenshot')` to capture screenshots:

```javascript
describe('WebdriverIO SmartUI Test', () => {
  it('should capture screenshot for visual testing', async () => {
    await browser.url('https://webdriver.io');

    await browser.execute('smartui.takeScreenshot', {
      screenshotName: 'Homepage Screenshot'
    });

    await browser.execute('smartui.takeScreenshot', {
      screenshotName: 'Homepage with Options',
      ignoreDOM: {
        id: ['dynamic-element-id'],
        class: ['ad-banner']
      }
    });
  });
});
```

**Run tests**

```sh
npx wdio wdio.conf.js
```

View results in the [SmartUI Dashboard](https://smartui.lambdatest.com/).

## Advanced Options

**Ignore elements**

```javascript
await browser.execute('smartui.takeScreenshot', {
  screenshotName: 'Ignore Dynamic Elements',
  ignoreDOM: {
    id: ['element-id'],
    class: ['dynamic-class'],
    xpath: ['//div[@class="ad"]']
  }
});
```

**Select specific areas**

```javascript
await browser.execute('smartui.takeScreenshot', {
  screenshotName: 'Compare Specific Area',
  selectDOM: {
    id: ['main-content']
  }
});
```

**Ignore content that only moved**

Set `'smartUI.smartIgnore': true` in `LT:Options` to ignore differences caused by elements that shifted position. The first build sets the baseline, and the comparison applies from the next build. See [Smart Ignore](https://www.testmuai.com/support/docs/smartui-smartignore/).

## Troubleshooting

**`ReferenceError: smartui is not defined`**

The SmartUI hooks are not available in a WebDriver BiDi session, which WebdriverIO opens for Chrome by default. Add `'wdio:enforceWebDriverClassic': true` to the capability.

## Resources

| Resource                                                                                          | Description                              |
|---------------------------------------------------------------------------------------------------|------------------------------------------|
| [Official Documentation](https://www.testmuai.com/support/docs/selenium-visual-regression/)    | SmartUI Documentation                    |
| [SmartUI Dashboard](https://smartui.lambdatest.com/)                                              | Access your SmartUI projects and builds  |
| [Advanced Settings](https://www.testmuai.com/support/docs/test-settings-options/)              | Configure comparison sensitivity         |
| [Build Options](https://www.testmuai.com/support/docs/smart-ui-build-options/)                 | Advanced build configuration             |
