import { queryAll, refId } from '@wdio/snapshot'

import { SessionError, usage } from '../errors.js'
import { quote } from '../quote.js'
import { inScope, providerCode, providerNames, resolveTarget, scopeOf, scopeTarget } from '../snapshot/target.js'
import type { ActionFn, ActionOutcome, Session } from '../session.js'

const read = (text: string, code: string, data?: Record<string, unknown>): ActionOutcome => ({
    text,
    code,
    ...(data ? { data } : {})
})

async function targetOf (session: Session, value: unknown) {
    return resolveTarget(session, value)
}

export const get: ActionFn = async (session, args) => {
    const sub = String(args.sub ?? '')
    const scope = scopeOf(session)
    const receiver = scopeTarget(session)
    if (sub === 'title') {
        const title = await scope.getTitle()
        return read(title, `await ${receiver}.getTitle()`, { title })
    }
    if (sub === 'url') {
        const held = session.get?.<WebdriverIO.BrowsingContext>('activeContext')
        const url = (held ? await held.getUrl() : await session.currentUrl({ throwOnError: true })) ?? ''
        return read(url, `await ${receiver}.getUrl()`, { url })
    }
    if (sub === 'count') {
        const selector = String(args.target ?? '')
        if (!selector) {
            throw usage('Pass a selector.', `Example: ${session.cmd('get', { sub: 'count', target: 'aria/button' }, 'wdio session get count "aria/button"')}`)
        }
        if (refId(selector)) {
            try {
                const target = await targetOf(session, selector)
                return read('1', `(await ${target.code}.isExisting()) ? 1 : 0`, { count: 1 })
            } catch (err) {
                if (err instanceof SessionError && (err.code === 'REF_STALE' || err.code === 'REF_NOT_FOUND' || err.code === 'ELEMENT_NOT_FOUND')) {
                    return read('0', '0', { count: 0 })
                }
                throw err
            }
        }
        const names = providerNames(session.plan)
        const count = (await queryAll(scope, selector, names)).length
        const code = providerCode(selector, names, scopeTarget(session), 'custom$$')
        return read(String(count), code ? `(await ${code}).length` : `await ${inScope(session, `$$(${quote(selector)})`)}.length`, { count })
    }

    const needsTarget = new Set(['text', 'html', 'value', 'attr', 'box'])
    if (!needsTarget.has(sub)) {
        throw usage(`Unknown get "${sub}".`, 'Use text, html, value, attr, title, url, count or box.')
    }
    const target = await targetOf(session, args.target)
    if (sub === 'text') {
        const text = await target.element.getText()
        return read(text, `await ${target.code}.getText()`, { text })
    }
    if (sub === 'html') {
        const html = await target.element.getHTML({ includeSelectorTag: false, prettify: false })
        return read(html, `await ${target.code}.getHTML({ includeSelectorTag: false, prettify: false })`, { html })
    }
    if (sub === 'value') {
        const value = await target.element.getValue()
        return read(value, `await ${target.code}.getValue()`, { value })
    }
    if (sub === 'attr') {
        const name = String(args.name ?? '')
        if (!name) {
            throw usage('Pass an attribute name.', `Example: ${session.cmd('get', { sub: 'attr', target: 'e3', name: 'href' }, 'wdio session get attr e3 href')}`)
        }
        const value = await target.element.getAttribute(name)
        return read(value ?? '', `await ${target.code}.getAttribute(${quote(name)})`, { name, value })
    }
    const location = await target.element.getLocation()
    const size = await target.element.getSize()
    const box = { x: location.x, y: location.y, width: size.width, height: size.height }
    return read(`${box.x},${box.y} ${box.width}x${box.height}`, `await ${target.code}.getLocation(); await ${target.code}.getSize()`, { box })
}

const IS_COMMANDS = {
    visible: ['isDisplayed', 'visible'],
    enabled: ['isEnabled', 'enabled'],
    checked: ['isSelected', 'checked']
} as const

export const is: ActionFn = async (session, args) => {
    const sub = String(args.sub ?? '') as keyof typeof IS_COMMANDS
    const command = IS_COMMANDS[sub]
    if (!command) {
        throw usage(`Unknown is "${sub}".`, 'Use visible, enabled or checked.')
    }
    const target = await targetOf(session, args.target)
    const value = await target.element[command[0]]()
    return read(String(value), `await ${target.code}.${command[0]}()`, { [command[1]]: value })
}
