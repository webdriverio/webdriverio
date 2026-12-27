import type { Rule } from 'eslint'

type CallExpression = Parameters<NonNullable<Rule.NodeListener['CallExpression']>>[0]
type MemberExpression = Extract<CallExpression['callee'], { type: 'MemberExpression' }>

/**
 * Instances checked by default. `driver` is the same object as `browser`.
 */
export const DEFAULT_INSTANCES: string[] = ['browser', 'driver']

const TS_WRAPPERS = ['TSNonNullExpression', 'TSAsExpression', 'TSSatisfiesExpression']

/**
 * Strips TypeScript wrappers: `browser!` and `(browser as Foo)` become `browser`.
 * These node types are not part of the ESTree typings.
 */
const unwrap = function(node: MemberExpression['object']): MemberExpression['object'] {
    type Wrapped = { type: string, expression?: Wrapped }
    let current = node as unknown as Wrapped
    while (TS_WRAPPERS.includes(current.type) && current.expression) {
        current = current.expression
    }
    return current as unknown as MemberExpression['object']
}

/**
 * Name of the called method: `pause` for `browser.pause()`, `browser['pause']()`
 * and ``browser[`pause`]()``. `browser[pause]()` (a variable) has no static name.
 */
const getMethodName = function(callee: MemberExpression): string | undefined {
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
    if (callee?.type !== 'MemberExpression') {
        return undefined
    }
    const object = unwrap(callee.object)
    if (
        object.type === 'Identifier' &&
        instances.includes(object.name) &&
        getMethodName(callee) === command
    ) {
        return object.name
    }
    return undefined
}
