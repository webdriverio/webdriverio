import { describe, it } from 'vitest'
import { RuleTester } from 'eslint'
import tseslint from 'typescript-eslint'
import rule from '../src/rules/no-pause.js'

const ruleTester = new RuleTester({})
const tsRuleTester = new RuleTester({ languageOptions: { parser: tseslint.parser } })
const errors = [{ messageId : 'unexpectedPause' }]

describe('no-pause', () => {
    it('should pass rule tester', () => {
        ruleTester.run('no-pause', rule, {
            valid: [
                'foo();',
                'browser.url();',
                'driver.url();',
                'it(`foo`, async () => { await browser.url(); });',
            ],
            invalid: [
                {
                    code : 'browser.pause();',
                    errors
                },
                {
                    code : 'driver.pause(500);',
                    errors
                },
                {
                    code : 'it(`foo`, async () => { await browser.pause(); });',
                    errors
                },
                {
                    code : 'it(`foo`, async () => { await driver.pause(500); });',
                    errors
                }
            ]
        })
    })

    it('reports the called instance in the message', () => {
        ruleTester.run('no-pause', rule, {
            valid: [],
            invalid: [
                {
                    code: 'driver.pause(500);',
                    errors: [{ message: 'Unexpected driver.pause() not allowed' }]
                },
                {
                    code: 'browser.pause(500);',
                    errors: [{ message: 'Unexpected browser.pause() not allowed' }]
                }
            ]
        })
    })

    it('handles computed member access', () => {
        ruleTester.run('no-pause', rule, {
            valid: [
                // `pause` here is a variable, not the method name
                'const pause = "url"; browser[pause]();',
                'browser[1]();',
            ],
            invalid: [
                {
                    code: "browser['pause'](500);",
                    errors
                },
                {
                    code: 'driver["pause"](500);',
                    errors
                },
                {
                    code: 'browser[`pause`](500);',
                    errors
                }
            ]
        })
    })

    it('handles TypeScript wrapped instances', () => {
        tsRuleTester.run('no-pause', rule, {
            valid: [
                'browser!.url();',
                '(other as any).pause();',
            ],
            invalid: [
                {
                    code: 'driver!.pause();',
                    errors: [{ message: 'Unexpected driver.pause() not allowed' }]
                },
                {
                    code: '(browser as any).pause();',
                    errors
                },
                {
                    code: '(browser satisfies object)!.pause();',
                    errors
                }
            ]
        })
    })

    it('support different browser instances', () => {
        ruleTester.run('no-pause', rule, {
            valid: [
                {
                    code: 'browser.pause();',
                    options: [{ instances: ['aa'] }],
                },
                {
                    code: 'driver.pause(500);',
                    options: [{ instances: ['aa'] }],
                },
            ],
            invalid: [
                {
                    code: 'aa.pause();',
                    options: [{ instances: ['aa'] }],
                    errors: [{ message: 'Unexpected aa.pause() not allowed' }]
                }
            ]
        })
    })
})
