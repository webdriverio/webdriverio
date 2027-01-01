import { parse } from 'acorn'

import type { JsonValue } from '../actions/args.js'
import { usage } from '../errors.js'
import { quote } from '../quote.js'
import { assignmentTarget, PARSE_OPTIONS, stripTypes, walk, writes, type AnyNode } from './transform.js'

const ARGS = 'args'

interface ArgsEdit {
    start: number
    end: number
    /** `args[N]`: the whole member expression becomes element N */
    index?: number
    /** `{ args }`: the key stays and the value becomes the array */
    shorthand?: boolean
    /** the reference starts an expression statement */
    statement?: boolean
}

function shape (value: unknown): string {
    if (typeof value === 'object' && value !== null) {
        return (Object.getPrototypeOf(value)?.constructor?.name as string | undefined) ?? 'object'
    }
    return typeof value === 'number' ? String(value) : typeof value
}

/**
 * The args as a deep copy of JSON values, or `undefined` when none were given.
 */
export function toJsonArgs (value: unknown): JsonValue[] | undefined {
    if (value === undefined) {
        return undefined
    }
    const parsed = typeof value === 'string' ? parseArgsJson(value) : value
    if (!Array.isArray(parsed)) {
        throw usage('"exec" args must be an array of JSON values.')
    }
    return jsonValue(parsed, 'args', new Set()) as JsonValue[]
}

export function parseArgsJson (text: string): unknown {
    try {
        return JSON.parse(text)
    } catch {
        throw usage('"exec" args must be a JSON array.')
    }
}

function jsonValue (value: unknown, at: string, seen: Set<object>): JsonValue {
    if (value === null || typeof value === 'string' || typeof value === 'boolean' || (typeof value === 'number' && Number.isFinite(value))) {
        return value
    }
    const proto = typeof value === 'object' && value !== null ? Object.getPrototypeOf(value) : undefined
    const plain = Array.isArray(value) || proto === Object.prototype || proto === null
    if (!plain) {
        throw usage(`"exec" ${at} is not a JSON value (${shape(value)}).`)
    }
    const object = value as object
    if (seen.has(object)) {
        throw usage(`"exec" ${at} is circular; args must be plain JSON.`)
    }
    seen.add(object)
    const out = Array.isArray(value)
        ? Array.from(value, (item, i) => jsonValue(item, `${at}[${i}]`, seen))
        : Object.fromEntries(Object.entries(value as Record<string, unknown>).map(([key, item]) => {
            if (key === '__proto__') {
                throw usage(`"exec" ${at}.__proto__ is reserved; args cannot have that key.`)
            }
            return [key, jsonValue(item, `${at}.${key}`, seen)]
        }))
    seen.delete(object)
    return out as JsonValue
}

const isArgsId = (node: unknown) => (node as AnyNode | undefined)?.type === 'Identifier' && (node as AnyNode).name === ARGS
const nameIs = (node: unknown) => (node as { name?: unknown } | null | undefined)?.name === ARGS

/** the object at the root of a member chain: `args` in `args[0].x` or `args?.x` */
function rootOf (node: AnyNode | undefined): AnyNode | undefined {
    let current = node
    while (current?.type === 'MemberExpression' || current?.type === 'ChainExpression') {
        current = (current.type === 'ChainExpression' ? current.expression : current.object) as AnyNode
    }
    return current
}

/** whether an assignment target writes `args`, through destructuring patterns and member chains */
function assignsArgs (node: AnyNode | null | undefined): boolean {
    if (!node) {
        return false
    }
    switch (node.type) {
    case 'Identifier':
        return node.name === ARGS
    case 'MemberExpression':
        return isArgsId(rootOf(node))
    case 'ArrayPattern':
        return (node.elements as (AnyNode | null)[]).some(assignsArgs)
    case 'ObjectPattern':
        return (node.properties as AnyNode[]).some((property) => assignsArgs((property.type === 'RestElement' ? property.argument : property.value) as AnyNode))
    case 'AssignmentPattern':
        return assignsArgs(node.left as AnyNode)
    case 'RestElement':
        return assignsArgs(node.argument as AnyNode)
    default:
        return false
    }
}

/** statement lists, where a statement follows another token; a braceless body (`if (a) x`) is not one */
const STATEMENT_LISTS = new Set(['Program', 'BlockStatement', 'SwitchCase', 'StaticBlock'])

function declaresArgs (node: AnyNode) {
    switch (node.type) {
    case 'VariableDeclarator':
        return writes(node.id as AnyNode, ARGS)
    case 'FunctionDeclaration':
    case 'FunctionExpression':
    case 'ArrowFunctionExpression':
        return (node.params as AnyNode[]).some((param) => writes(param, ARGS)) || nameIs(node.id)
    case 'ClassDeclaration':
    case 'ClassExpression':
        return nameIs(node.id)
    case 'CatchClause':
        return writes(node.param as AnyNode | null, ARGS)
    case 'ImportSpecifier':
    case 'ImportDefaultSpecifier':
    case 'ImportNamespaceSpecifier':
        return nameIs(node.local)
    default:
        return false
    }
}

/** a key, member name or label is not a reference to the binding */
function isReference (node: AnyNode, parent?: AnyNode) {
    if (!parent) {
        return true
    }
    if (parent.type === 'MemberExpression' && parent.property === node && !parent.computed) {
        return false
    }
    if ((parent.type === 'Property' || parent.type === 'MethodDefinition' || parent.type === 'PropertyDefinition') && parent.key === node && !parent.computed && !parent.shorthand) {
        return false
    }
    if (parent.type === 'ImportSpecifier' && parent.imported === node) {
        return false
    }
    return !((parent.type === 'LabeledStatement' || parent.type === 'BreakStatement' || parent.type === 'ContinueStatement') && parent.label === node)
}

/**
 * Where `args` is referenced in the source, and whether the source declares
 * or writes it. Positions are those of `source`.
 */
export function argsUses (source: string) {
    const edits = new Map<number, ArgsEdit>()
    const covered = new Set<unknown>()
    const statements = new Set<number>()
    let declares = false
    let writesArgs = false
    walk(parse(stripTypes(source), PARSE_OPTIONS), (node, parent) => {
        declares ||= declaresArgs(node)
        if (node.type === 'ExpressionStatement' && parent && STATEMENT_LISTS.has(parent.type)) {
            statements.add(node.start)
        }
        const target = assignmentTarget(node)
        if (target && assignsArgs(target)) {
            writesArgs = true
        }
        if (node.type === 'UnaryExpression' && node.operator === 'delete' && isArgsId(rootOf(node.argument as AnyNode))) {
            writesArgs = true
        }
        const property = node.property as AnyNode | undefined
        if (node.type === 'MemberExpression' && node.computed && isArgsId(node.object) && property?.type === 'Literal' && Number.isInteger(property.value) && (property.value as number) >= 0) {
            edits.set(node.start, { start: node.start, end: node.end, index: property.value as number })
            covered.add(node.object)
        }
        if (isArgsId(node) && !covered.has(node) && isReference(node, parent)) {
            const shorthand = parent?.type === 'Property' && parent.shorthand === true && parent.value === node
            edits.set(node.start, { start: node.start, end: node.end, ...(shorthand ? { shorthand } : {}) })
        }
    })
    return {
        edits: [...edits.values()].map((edit) => ({ ...edit, statement: statements.has(edit.start) })),
        declares,
        writes: writesArgs
    }
}

/** every value is parenthesized, so a member access after it binds to the value */
function literal (value: JsonValue) {
    const text = typeof value === 'string' ? quote(value) : `(${JSON.stringify(value)})`
    // the export guard rejects `ref` followed by `(`, with or without space; a value must not produce one
    return text.replace(/\bref(\s*)\(/g, 'ref$1\\u0028')
}

/**
 * The source with every `args` reference replaced by its value, so the code
 * runs on its own. Returns `source` when no args were passed.
 */
export function inlineArgs (source: string, args: readonly JsonValue[] | undefined) {
    if (args === undefined) {
        return source
    }
    const array = literal(args as JsonValue[])
    let out = source
    for (const edit of argsUses(source).edits.sort((a, b) => b.start - a.start)) {
        let text = edit.index === undefined ? array : edit.index < args.length ? literal(args[edit.index]) : 'undefined'
        if (edit.shorthand) {
            text = `${ARGS}: ${text}`
        } else if (edit.statement && /^[([]/.test(text)) {
            // without it, the value would continue the expression of the previous line
            text = `;${text}`
        }
        out = out.slice(0, edit.start) + text + out.slice(edit.end)
    }
    return out
}
