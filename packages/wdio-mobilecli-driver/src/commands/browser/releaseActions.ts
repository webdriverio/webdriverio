/**
 * WebdriverIO sends it after every `performActions`. There is nothing to
 * release: mobilecli lifts every finger at the end of a gesture.
 */
export async function releaseActions () {
    return null
}
