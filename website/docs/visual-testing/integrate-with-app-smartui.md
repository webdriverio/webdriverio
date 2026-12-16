---
id: integrate-with-app-smartui
title: SmartUI for Mobile Apps
description: "Add visual regression testing to WebdriverIO native app tests on real Android and iOS devices with TestMu AI (formerly LambdaTest) SmartUI."
---

TestMu AI (Formerly LambdaTest) [SmartUI](https://www.testmuai.com/support/docs/smart-visual-testing/) can compare screenshots of native Android and iOS apps that run on real devices. You capture a screenshot from your WebdriverIO test, and SmartUI compares it against the baseline build of your project.

## Setup

**Create a SmartUI project**

[Sign in](https://accounts.lambdatest.com/register) to TestMu AI (Formerly LambdaTest) and navigate to [SmartUI Projects](https://smartui.lambdatest.com/) to create a new project for your app.

**Set up credentials**

Get your `LT_USERNAME` and `LT_ACCESS_KEY` from the TestMu AI (Formerly LambdaTest) dashboard and set them as environment variables:

```sh
export LT_USERNAME="<your username>"
export LT_ACCESS_KEY="<your access key>"
```

**Upload your app**

```sh
curl -u "$LT_USERNAME:$LT_ACCESS_KEY" \
  -X POST "https://manual-api.lambdatest.com/app/upload/realDevice" \
  -F "appFile=@app-debug.apk" \
  -F "name=my-app"
```

The response contains an `app_url` such as `lt://APP1234567890`. For iOS, upload the `.ipa` file instead.

**Configure WebdriverIO**

```ts
// wdio.conf.ts
export const config: WebdriverIO.Config = {
    user: process.env.LT_USERNAME,
    key: process.env.LT_ACCESS_KEY,
    hostname: 'mobile-hub.lambdatest.com',
    port: 443,
    protocol: 'https',
    path: '/wd/hub',
    specs: ['./test/specs/**/*.ts'],
    capabilities: [{
        platformName: 'Android',
        'LT:Options': {
            deviceName: 'Galaxy S23',
            platformVersion: '14',
            isRealMobile: true,
            app: 'lt://APP1234567890', // app_url from the upload
            visual: true, // required for SmartUI screenshots
            'smartUI.project': '<Your Project Name>'
        }
    }]
}
```

For iOS, set `platformName` to `iOS`, use an iPhone `deviceName` and `platformVersion`, for example `iPhone 15` and `17`, and pass the `app_url` of your `.ipa`.

## Usage

Call the SmartUI hook with a screenshot name when the screen you want to compare is shown. Save the test under `test/specs/`, for example as `test/specs/home.e2e.ts`:

```ts
// test/specs/home.e2e.ts
import { $, browser } from '@wdio/globals'

describe('home screen', () => {
    it('captures the home screen', async () => {
        await $('~home').waitForDisplayed()
        await browser.execute('smartui.takeScreenshot=Home screen')
    })
})
```

**Run tests**

```sh
npx wdio run wdio.conf.ts
```

The first build in a project becomes the baseline, and later builds are compared against it. View results in the [SmartUI Dashboard](https://smartui.lambdatest.com/).

## Resources

| Resource                                                                                          | Description                              |
|---------------------------------------------------------------------------------------------------|------------------------------------------|
| [Official Documentation](https://www.testmuai.com/support/docs/smartui-appium-hooks/)             | SmartUI with Appium on real devices      |
| [SmartUI Dashboard](https://smartui.lambdatest.com/)                                              | Access your SmartUI projects and builds  |
| [Appium with WebdriverIO](https://www.testmuai.com/support/docs/appium-nodejs-webdriverio/)       | Real device capabilities                 |
