import { describe, expectTypeOf, it } from 'vitest'

import type { ActionArgsOf, AgentActionName, ExecArgs } from '../src/actions/args.js'
import { createAgentSession, type AgentActionEvent, type AgentActionResult, type AgentSession, type AgentSnapshot, type AgentSnapshotOptions } from '../src/agent.js'

declare const agent: AgentSession
declare const browser: WebdriverIO.Browser

describe('onAction', () => {
    it('receives typed action events', () => {
        void createAgentSession(browser, {
            onAction: (event) => {
                expectTypeOf(event).toEqualTypeOf<AgentActionEvent>()
                expectTypeOf(event.phase).toEqualTypeOf<'before' | 'after'>()
            }
        })
    })
})

describe('action args types', () => {
    it('click requires target', () => {
        expectTypeOf<ActionArgsOf<'click'>>().toMatchTypeOf<{ target: string }>()
        expectTypeOf<ActionArgsOf<'click'>['double']>().toEqualTypeOf<boolean | undefined>()
        expectTypeOf<ActionArgsOf<'click'>['newTab']>().toEqualTypeOf<boolean | undefined>()
        // @ts-expect-error target is required
        const missing: ActionArgsOf<'click'> = {}
        void missing
    })

    it('fill takes target and text', () => {
        expectTypeOf<ActionArgsOf<'fill'>>().toEqualTypeOf<{ target: string, text: string }>()
    })

    it('snapshot options are optional and camelCased', () => {
        expectTypeOf<{ interactive: true }>().toMatchTypeOf<ActionArgsOf<'snapshot'>>()
        expectTypeOf<ActionArgsOf<'snapshot'>['maxChars']>().toEqualTypeOf<number | undefined>()
        expectTypeOf<ActionArgsOf<'snapshot'>['fileOnly']>().toEqualTypeOf<boolean | undefined>()
        expectTypeOf<AgentSnapshotOptions['maxChars']>().toEqualTypeOf<number | undefined>()
        expectTypeOf<AgentSnapshotOptions['fileOnly']>().toEqualTypeOf<boolean | undefined>()
        expectTypeOf<AgentSnapshot['file']>().toEqualTypeOf<string | undefined>()
        void agent.snapshot({ fileOnly: true })
    })

    it('choices narrow the value', () => {
        expectTypeOf<ActionArgsOf<'rotate'>['orientation']>().toEqualTypeOf<'portrait' | 'landscape'>()
    })

    it('agent action names exclude local actions', () => {
        expectTypeOf<'click'>().toMatchTypeOf<AgentActionName>()
        // @ts-expect-error not an action
        expectTypeOf<'clickk'>().toMatchTypeOf<AgentActionName>()
        // @ts-expect-error `open` is local
        expectTypeOf<'open'>().toMatchTypeOf<AgentActionName>()
    })

    it('run requires args only when the action has required keys', () => {
        // @ts-expect-error click requires target
        void agent.run('click')
        void agent.run('click', { target: 'e3' })
        void agent.run('snapshot')
        void agent.run('snapshot', { interactive: true })
    })
})

describe('exec', () => {
    it('takes code and optional args and timeout', () => {
        expectTypeOf<ActionArgsOf<'exec'>>().toEqualTypeOf<ExecArgs>()
        expectTypeOf<ActionArgsOf<'exec'>['code']>().toEqualTypeOf<string>()
        void agent.run('exec', { code: 'await browser.getTitle()' })
        void agent.run('exec', { code: 'args[0]', args: ['a', 1, { x: [true, null] }] })
        void agent.run('exec', { code: 'x' }, { timeout: 5000 })
        void agent.run('snapshot', undefined, { timeout: 1000 })
        void agent.runAction('exec', { code: 'x' }, { timeout: 0 })
        // @ts-expect-error code is required
        void agent.run('exec')
        // @ts-expect-error `e` is the CLI flag
        void agent.run('exec', { e: 'x' })
        // @ts-expect-error args are JSON values
        void agent.run('exec', { code: 'x', args: [() => 1] })
        // @ts-expect-error args are JSON values
        void agent.run('exec', { code: 'x', args: [new Date()] })
        expectTypeOf<AgentActionResult<'exec'>['code']>().toEqualTypeOf<string | undefined>()
    })
})
