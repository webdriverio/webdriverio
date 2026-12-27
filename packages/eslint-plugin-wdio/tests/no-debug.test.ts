import { describe, it } from 'vitest'
import { RuleTester } from 'eslint'
import tseslint from 'typescript-eslint'
import rule from '../src/rules/no-debug.js'

const ruleTester = new RuleTester({})
const tsRuleTester = new RuleTester({ languageOptions: { parser: tseslint.parser } })
const errors = [{ messageId : 'unexpectedDebug' }]

describe('no-debug', () => {
    it('should pass rule tester', () => {
        ruleTester.run('no-debug', rule, {
            valid: [
                'foo();',
                'browser.url();',
                'driver.url();',
                'it(`foo`, async () => { await browser.url(); });',
            ],
            invalid: [
                {
                    code : 'browser.debug();',
                    errors
                },
                {
                    code : 'driver.debug();',
                    errors
                },
                {
                    code : 'it(`foo`, async () => { await browser.debug(); });',
                    errors
                },
                {
                    code : 'it(`foo`, async () => { await driver.debug(); });',
                    errors
                }
            ]
        })
    })

    it('reports the called instance in the message', () => {
        ruleTester.run('no-debug', rule, {
            valid: [],
            invalid: [
                {
                    code: 'driver.debug();',
                    errors: [{ message: 'Unexpected driver.debug() not allowed' }]
                },
                {
                    code: 'browser.debug();',
                    errors: [{ message: 'Unexpected browser.debug() not allowed' }]
                }
            ]
        })
    })

    it('handles computed member access', () => {
        ruleTester.run('no-debug', rule, {
            valid: [
                // `debug` here is a variable, not the method name
                'const debug = "url"; browser[debug]();',
                'browser[1]();',
            ],
            invalid: [
                {
                    code: "browser['debug']();",
                    errors
                },
                {
                    code: 'driver["debug"]();',
                    errors
                },
                {
                    code: 'browser[`debug`]();',
                    errors
                }
            ]
        })
    })

    it('handles TypeScript wrapped instances', () => {
        tsRuleTester.run('no-debug', rule, {
            valid: [
                'browser!.url();',
                '(other as any).debug();',
            ],
            invalid: [
                {
                    code: 'driver!.debug();',
                    errors: [{ message: 'Unexpected driver.debug() not allowed' }]
                },
                {
                    code: '(browser as any).debug();',
                    errors
                },
                {
                    code: '(browser satisfies object)!.debug();',
                    errors
                }
            ]
        })
    })

    it('support different browser instances', () => {
        ruleTester.run('no-debug', rule, {
            valid: [
                {
                    code: 'browser.debug();',
                    options: [{ instances: ['aa'] }],
                },
                {
                    code: 'driver.debug();',
                    options: [{ instances: ['aa'] }],
                },
            ],
            invalid: [
                {
                    code: 'aa.debug();',
                    options: [{ instances: ['aa'] }],
                    errors: [{ message: 'Unexpected aa.debug() not allowed' }]
                }
            ]
        })
    })
})
