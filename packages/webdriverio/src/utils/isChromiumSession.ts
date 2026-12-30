const CHROMIUM_BROWSER_NAMES = ['chrome', 'chromium', 'chrome-headless-shell', 'msedge', 'microsoftedge']

/**
 * `browser.isChromium` misses a Chrome session whose capabilities have no
 * `goog:chromeOptions`, for example one started with
 * `--remote-debugging-pipe`, so the browser name counts as well.
 */
export function isChromiumSession (browser: WebdriverIO.Browser) {
    const browserName = (browser.capabilities?.browserName || '').toLowerCase()
    return Boolean(browser.isChromium) || CHROMIUM_BROWSER_NAMES.includes(browserName)
}
