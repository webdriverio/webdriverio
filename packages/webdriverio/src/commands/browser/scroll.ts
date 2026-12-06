import logger from '@wdio/logger'

const log = logger('webdriverio')

/**
 *
 * Scroll within the browser viewport. Note that `x` and `y` coordinates are relative to the current
 * scroll positon, therefore `browser.scroll(0, 0)` is a non operation.
 *
 * <example>
    :scroll.js
    it('should demonstrate the scroll command', async () => {
        await browser.url('https://webdriver.io')

        console.log(await browser.execute(() => window.scrollY)) // returns 0
        await browser.scroll(0, 200)
        console.log(await browser.execute(() => window.scrollY)) // returns 200
    });
 * </example>
 *
 * @alias element.scroll
 * @param {number} [x=0]  horizontal scroll position (default: `0`)
 * @param {number} [y=0]  vertical scroll position (default: `0`)
 * @uses protocol/execute
 * @type utility
 *
 */
export async function scroll (
    this: WebdriverIO.Browser,
    x = 0,
    y = 0
): Promise<void> {
    if (!x && !y) {
        log.warn('"scroll" command was called with no parameters, skipping execution')
        return
    }

    // Native mobile contexts have no DOM `window`, so scroll via W3C touch pointer actions
    if (this.isMobile && this.isNativeContext) {
        const { width, height } = await this.getWindowRect()
        const { from: fromX, to: toX } = clampAxisPoints(width, x)
        const { from: fromY, to: toY } = clampAxisPoints(height, y)
        await this.action('pointer', { parameters: { pointerType: 'touch' } })
            .move({ x: fromX, y: fromY, duration: 0 })
            .down()
            .pause(10)
            .move({ x: toX, y: toY, duration: 250 })
            .up()
            .perform()
        return
    }

    // Appium does not support the "wheel" action in mobile web contexts
    if (this.isMobile) {
        return this.execute((x, y) => window.scrollBy(x, y), x, y)
    }

    return this.action('wheel')
        .scroll({
            deltaX: x,
            deltaY: y,
            duration: 0
        })
        .perform()
}

// Match mobile/swipe.ts (SWIPE_DEFAULTS.PERCENT = 0.95) to keep touch endpoints clear of OS edge gestures.
const NATIVE_SCROLL_SAFE_PERCENT = 0.95

function clampAxisPoints (size: number, delta: number) {
    if (size <= 2) {
        const center = Math.max(0, Math.round(size / 2))
        return { from: center, to: center }
    }
    const inset = Math.max(1, Math.round((size - size * NATIVE_SCROLL_SAFE_PERCENT) / 2))
    const min = inset
    const max = size - inset
    if (min >= max) {
        const center = Math.round(size / 2)
        return { from: center, to: center }
    }
    const maxSpan = max - min
    const clamped = Math.sign(delta) * Math.min(Math.abs(delta), maxSpan)
    const center = size / 2
    return {
        from: Math.min(max, Math.max(min, Math.round(center + clamped / 2))),
        to: Math.min(max, Math.max(min, Math.round(center - clamped / 2)))
    }
}
