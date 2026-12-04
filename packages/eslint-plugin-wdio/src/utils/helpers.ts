import type { Rule } from 'eslint'

type CallExpression = Parameters<NonNullable<Rule.NodeListener['CallExpression']>>[0]
type MemberExpression = Extract<CallExpression['callee'], { type: 'MemberExpression' }>

/**
 * Instances checked by default. `driver` is the same object as `browser`.
 */
export const DEFAULT_INSTANCES: string[] = ['browser', 'driver']

/**
 * Name of the called method: `pause` for `browser.pause()` and `browser['pause']()`.
 * `browser[pause]()` (a variable) has no static name.
 */
const getMethodName = function(callee: MemberExpression): string | undefined {
    const { property } = callee
    if (!callee.computed) {
        return property.type === 'Identifier' ? property.name : undefined
    }
    return property.type === 'Literal' && typeof property.value === 'string'
        ? property.value
        : undefined
}

/**
 * Returns the name of the instance (e.g. `browser` or `driver`) when the call
 * is `<instance>.<command>()` and the instance is in the given list.
 */
export const getCommandInstance = function(
    expression: CallExpression,
    command: 'pause' | 'debug',
    instances: string[] = DEFAULT_INSTANCES
): string | undefined {
    const callee = expression?.callee
    if (
        callee?.type === 'MemberExpression' &&
        callee.object.type === 'Identifier' &&
        instances.includes(callee.object.name) &&
        getMethodName(callee) === command
    ) {
        return callee.object.name
    }
    return undefined
}
