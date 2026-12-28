/**
 * Oxlint JS plugin wrapper for the WebdriverIO ESLint rules used by this repo.
 * The published `eslint-plugin-wdio` package stays ESLint-first; this file is a
 * plain ESM entry so Oxlint can load the rules without a prior TypeScript build.
 */
import pkg from '../packages/eslint-plugin-wdio/package.json' with { type: 'json' }

const MATCHERS = [
    'toBeChecked',
    'toBeClickable',
    'toBeDisabled',
    'toBeDisplayed',
    'toBeDisplayedInViewport',
    'toBeElementsArrayOfSize',
    'toBeEnabled',
    'toBeExisting',
    'toBeFocused',
    'toBePresent',
    'toBeReadOnly',
    'toBeRequested',
    'toBeRequestedTimes',
    'toBeRequestedWith',
    'toBeRequired',
    'toBeSelected',
    'toBeStable',
    'toExist',
    'toHaveAttribute',
    'toHaveChildren',
    'toHaveClipboardText',
    'toHaveComputedLabel',
    'toHaveComputedRole',
    'toHaveCookie',
    'toHaveElementClass',
    'toHaveElementProperty',
    'toHaveHTML',
    'toHaveHeight',
    'toHaveHref',
    'toHaveId',
    'toHaveLink',
    'toHaveLocalStorageItem',
    'toHaveSessionStorageItem',
    'toHaveSize',
    'toHaveStyle',
    'toHaveTagName',
    'toHaveText',
    'toHaveTitle',
    'toHaveUrl',
    'toHaveValue',
    'toHaveWidth',
    'toHaveWindowCount',
]

const selectorFunctions = ['$', '$$']
const snapshotMatchers = ['toMatchSnapshot', 'toMatchInlineSnapshot']

const DEFAULT_INSTANCES = ['browser', 'driver']
const TS_WRAPPERS = ['TSNonNullExpression', 'TSAsExpression', 'TSSatisfiesExpression']

function getMethodName (callee) {
    const { property } = callee
    if (!callee.computed) {
        return property.type === 'Identifier' ? property.name : undefined
    }
    if (property.type === 'TemplateLiteral' && property.expressions.length === 0) {
        return property.quasis[0].value.cooked ?? undefined
    }
    return property.type === 'Literal' && typeof property.value === 'string'
        ? property.value
        : undefined
}

function getCommandInstance (expression, command, instances = DEFAULT_INSTANCES) {
    const callee = expression?.callee
    if (callee?.type !== 'MemberExpression') {
        return undefined
    }
    let object = callee.object
    while (TS_WRAPPERS.includes(object.type) && object.expression) {
        object = object.expression
    }
    if (
        object.type === 'Identifier' &&
        instances.includes(object.name) &&
        getMethodName(callee) === command
    ) {
        return object.name
    }
    return undefined
}

function commandRule (command, messageId, description) {
    return {
        meta: {
            type: 'problem',
            docs: { description },
            messages: { [messageId]: `Unexpected {{ instance }}.${command}() not allowed` },
            schema: [{
                type: 'object',
                properties: {
                    instances: {
                        type: 'array',
                        items: { type: 'string' },
                    },
                },
                additionalProperties: false,
            }],
        },
        create (context) {
            const instances = context.options[0]?.instances || DEFAULT_INSTANCES
            return {
                CallExpression (node) {
                    const instance = getCommandInstance(node, command, instances)
                    if (instance) {
                        context.report({ node, messageId, data: { instance } })
                    }
                }
            }
        }
    }
}

const awaitExpect = {
    meta: {
        type: 'problem',
        docs: { description: 'expect must be prefixed with await' },
        messages: {
            missingAwait: 'Missing await before an expect statement'
        },
    },
    create (context) {
        return {
            CallExpression (node) {
                if (node.callee.type !== 'MemberExpression') {
                    return
                }
                /**
                 * look through `.not` and accept `expect.soft(...)`
                 */
                let expectCall = node.callee.object
                if (expectCall.type === 'MemberExpression' && expectCall.property.name === 'not') {
                    expectCall = expectCall.object
                }
                if (expectCall.type !== 'CallExpression') {
                    return
                }
                const { callee } = expectCall
                const expectFn = callee.type === 'MemberExpression' && callee.property.name === 'soft'
                    ? callee.object
                    : callee
                if (expectFn.name !== 'expect') {
                    return
                }

                const propertyName = node.callee.property.name
                const isWdioMatcher = MATCHERS.includes(propertyName)
                const isSnapshotMatcher = snapshotMatchers.includes(propertyName)

                if (!isWdioMatcher && !isSnapshotMatcher) {
                    return
                }

                if (isSnapshotMatcher) {
                    const expectArg = expectCall.arguments[0]
                    const isLikelyWdioElement = (
                        (expectArg?.type === 'CallExpression' &&
                        expectArg.callee.type === 'Identifier' &&
                        selectorFunctions.includes(expectArg.callee.name)) ||
                        (expectArg?.type === 'CallExpression' &&
                        expectArg.callee.type === 'MemberExpression' &&
                        expectArg.callee.property.name &&
                        selectorFunctions.includes(expectArg.callee.property.name))
                    )

                    if (!isLikelyWdioElement) {
                        return
                    }
                }

                if (node.parent.type === 'ExpressionStatement') {
                    context.report({ node, messageId: 'missingAwait' })
                }
            }
        }
    }
}

export default {
    meta: {
        name: pkg.name,
        version: pkg.version
    },
    rules: {
        'await-expect': awaitExpect,
        'no-debug': commandRule('debug', 'unexpectedDebug', 'Disallow browser.debug() and driver.debug() in tests'),
        'no-pause': commandRule('pause', 'unexpectedPause', 'Disallow browser.pause() and driver.pause() in tests'),
    }
}
