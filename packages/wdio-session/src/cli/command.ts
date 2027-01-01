import fs from 'node:fs'
import path from 'node:path'

import yargs, { type Argv } from 'yargs'

import { ACTIONS, ACTION_MAP, actionIsMutation, actionTimeout, type ActionSpec } from '../actions/specs.js'
import { DEFAULT_SESSION, SESSION_NAME_PATTERN } from '../constants.js'
import { SessionError, usage } from '../errors.js'
import { parseArgsJson } from '../exec/args.js'
import type * as Targets from '../targets/index.js'
import type * as Doctor from '../doctor.js'
import type * as Skill from '../skill.js'
import type * as Deps from '../deps.js'

/**
 * Most invocations are one action on a running session: parse the
 * arguments, send them to the daemon, print the answer. Opening a session,
 * the doctor, the skill installer and the visual check need much heavier
 * code (target plans pull in webdriverio), so they load it when they run.
 */
const lazy = {
    buildPlan: async (...args: Parameters<typeof Targets.buildPlan>) => (await import('../targets/index.js')).buildPlan(...args),
    runDoctor: async (...args: Parameters<typeof Doctor.runDoctor>) => (await import('../doctor.js')).runDoctor(...args),
    skill: async (...args: Parameters<typeof Skill.skill>) => (await import('../skill.js')).skill(...args),
    checkVisualDependency: async (...args: Parameters<typeof Deps.checkVisualDependency>) => (await import('../deps.js')).checkVisualDependency(...args)
}
import { getArtifactsDir, getRuntimeDir, isPidAlive, listStates, readState, removeStaleState } from '../daemon/state.js'
import { getLiveState, send } from './client.js'
import { GLOBAL_OPTIONS, GLOBAL_VALUE_FLAGS, commandString, findHelpRequest, helpWidth, renderHelp } from './help.js'
import { printError, printResult, useColor, type OutputOptions } from './output.js'
import { spawnDaemon, waitForExit } from './spawn.js'
import type { ActionResult, StateFile } from '../types.js'

/** a longer wait on one action is a hung page; `wait` sets its own limit */
export const MAX_ACTION_TIMEOUT_MS = 60_000

export interface CliIO {
    stdin?: NodeJS.ReadStream
    stdout?: NodeJS.WriteStream
    stderr?: NodeJS.WriteStream
    env?: NodeJS.ProcessEnv
    cwd?: string
}

/**
 * `wdio session <<'JS' … JS` runs `exec` when no action is given and stdin
 * is piped.
 */
export function hasAction (args: string[]) {
    for (let i = 0; i < args.length; i++) {
        const arg = args[i]
        if (arg === '--') {
            return i + 1 < args.length
        }
        if (GLOBAL_VALUE_FLAGS.has(arg)) {
            i++
            continue
        }
        if (!arg.startsWith('-')) {
            return true
        }
        if (arg === '--version') {
            return true
        }
    }
    return false
}

let literalTokenSeq = 0

function beforeDoubleDash (args: string[]) {
    const idx = args.indexOf('--')
    return idx === -1 ? args : args.slice(0, idx)
}

/**
 * yargs drops a bare `-` positional to `""`/`[]` when post-processing
 * positionals, and excludes arguments after `--` from command positional
 * matching. Protect literal `-` tokens and `-`-prefixed values after `--`
 * with unique placeholders during parsing, then restore them in the parsed
 * argv and error messages.
 */
function createLiteralProtector (endOfOptionsFlag: string) {
    const literals = new Map<string, string>()

    const restoreString = (value: string) => {
        if (!literals.size) {
            return value
        }
        let out = value
        for (const [token, raw] of literals) {
            if (out.includes(token)) {
                out = out.replaceAll(token, raw)
            }
        }
        return out
    }

    const restoreValue = (value: unknown): unknown => {
        if (typeof value === 'string') {
            return literals.get(value) ?? restoreString(value)
        }
        if (Array.isArray(value)) {
            return value.map(restoreValue)
        }
        return value
    }

    const restoreArgv = <T>(argv: T): T => {
        if (!argv || typeof argv !== 'object') {
            return argv
        }
        const record = argv as Record<string, unknown>
        delete record[endOfOptionsFlag]
        if (!literals.size) {
            return argv
        }
        for (const key of Object.keys(record)) {
            record[key] = restoreValue(record[key])
        }
        return argv
    }

    const restoreError = <T>(err: T): T => {
        if (literals.size && err && typeof err === 'object' && 'message' in err && typeof (err as { message: unknown }).message === 'string') {
            (err as { message: string }).message = restoreString((err as { message: string }).message)
        }
        return err
    }

    const escape = (args: readonly string[]) => {
        const keys: string[] = []
        const escaped: string[] = []
        let after = false
        const register = (raw: string) => {
            let token: string
            do {
                token = `__wdio_lit_${++literalTokenSeq}__`
            } while (literals.has(token) || args.some((a) => a.includes(token)))
            literals.set(token, raw)
            keys.push(token)
            return token
        }
        for (const arg of args) {
            if (!after && arg === '--') {
                after = true
                // Keep an explicit option boundary so greedy array flags like `--arg`
                // before `--` cannot consume positional arguments after `--`.
                escaped.push(`--${endOfOptionsFlag}`)
                continue
            }
            if (after ? arg.startsWith('-') : arg === '-') {
                escaped.push(register(arg))
            } else {
                escaped.push(arg)
            }
        }
        return {
            escaped,
            cleanup: () => {
                for (const key of keys) {
                    literals.delete(key)
                }
            }
        }
    }

    return { escape, restoreArgv, restoreError, restoreString }
}

export function buildParser (onAction: (spec: ActionSpec, argv: Record<string, unknown>) => void) {
    const endOfOptionsFlag = `wdio_eoo_${++literalTokenSeq}`
    const protector = createLiteralProtector(endOfOptionsFlag)
    let parser: Argv = yargs()
        .scriptName('wdio session')
        .usage('$0 <action> [args] [flags]\n\nDrive a browser, mobile app or desktop app from the shell. Pipe WebdriverIO code on stdin to run it.')
        .options(GLOBAL_OPTIONS)
        .option(endOfOptionsFlag, { type: 'boolean', nargs: 0, hidden: true })
        .updateStrings({ 'Commands:': 'Actions:' })
        .strict()
        // `setvalue e2 x` → "Did you mean fill?" instead of a bare unknown-argument error
        .recommendCommands()
        .exitProcess(false)
        .version(false)
        .help(false)
        .demandCommand(1, 'Specify an action, e.g. `wdio session open chrome`.')

    for (const spec of ACTIONS as readonly ActionSpec[]) {
        parser = parser.command(
            commandString(spec),
            spec.desc,
            (y: Argv) => {
                for (const p of spec.positionals || []) {
                    y = y.positional(p.name, { desc: p.desc, type: 'string', ...(p.choices ? { choices: p.choices } : {}) })
                }
                if (spec.options) {
                    y = y.options(spec.options)
                }
                return y
            },
            (argv: Record<string, unknown>) => onAction(spec, protector.restoreArgv(argv))
        )
    }

    const originalParseAsync = parser.parseAsync.bind(parser)
    parser.parseAsync = (async (...callArgs: unknown[]) => {
        const [raw, context, parseCallback] = callArgs
        if (!Array.isArray(raw)) {
            return (originalParseAsync as (...a: unknown[]) => unknown)(...callArgs)
        }
        const callback = typeof context === 'function' ? context : parseCallback
        const ctx = typeof context === 'function' ? undefined : context
        const { escaped, cleanup } = protector.escape(raw)
        const wrappedCallback = typeof callback === 'function'
            ? (err: Error | undefined, argv: Record<string, unknown>, output: string) => (callback as Function)(
                protector.restoreError(err),
                protector.restoreArgv(argv),
                typeof output === 'string' ? protector.restoreString(output) : output
            )
            : undefined
        try {
            const result = wrappedCallback
                ? await originalParseAsync(escaped, (ctx ?? {}) as object, wrappedCallback as never)
                : ctx !== undefined
                    ? await originalParseAsync(escaped, ctx as object)
                    : await originalParseAsync(escaped)
            return protector.restoreArgv(result)
        } catch (err) {
            throw protector.restoreError(err)
        } finally {
            cleanup()
        }
    }) as typeof parser.parseAsync

    const originalParse = parser.parse.bind(parser)
    parser.parse = ((...callArgs: unknown[]) => {
        const [raw, context, parseCallback] = callArgs
        if (!Array.isArray(raw)) {
            return (originalParse as (...a: unknown[]) => unknown)(...callArgs)
        }
        const callback = typeof context === 'function' ? context : parseCallback
        const ctx = typeof context === 'function' ? undefined : context
        const { escaped, cleanup } = protector.escape(raw)
        const wrappedCallback = typeof callback === 'function'
            ? (err: Error | undefined, argv: Record<string, unknown>, output: string) => (callback as Function)(
                protector.restoreError(err),
                protector.restoreArgv(argv),
                typeof output === 'string' ? protector.restoreString(output) : output
            )
            : undefined
        try {
            const result = wrappedCallback
                ? originalParse(escaped, (ctx ?? {}) as object, wrappedCallback as never)
                : ctx !== undefined
                    ? originalParse(escaped, ctx as object)
                    : originalParse(escaped)
            return protector.restoreArgv(result)
        } catch (err) {
            throw protector.restoreError(err)
        } finally {
            cleanup()
        }
    }) as typeof parser.parse

    return parser
}

/**
 * Collect the arguments an action understands from parsed argv.
 */
export function pickArgs (spec: ActionSpec, argv: Record<string, unknown>) {
    const args: Record<string, unknown> = {}
    const camel = (s: string) => s.replace(/-([a-z])/g, (_, c) => c.toUpperCase())
    for (const p of spec.positionals || []) {
        const value = argv[p.name]
        if (value !== undefined) {
            args[camel(p.name)] = p.variadic && Array.isArray(value) ? value.map(String).join(' ') : value
        }
    }
    for (const key of Object.keys(spec.options || {})) {
        const name = camel(key)
        if (argv[name] !== undefined) {
            args[name] = argv[name]
        }
    }
    return args
}

async function readStdin (stdin: NodeJS.ReadStream) {
    const chunks: Buffer[] = []
    for await (const chunk of stdin) {
        chunks.push(Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk))
    }
    return Buffer.concat(chunks).toString('utf-8')
}

interface RunContext {
    name: string
    runtimeDir: string
    cwd: string
    env: NodeJS.ProcessEnv
    io: Required<Pick<CliIO, 'stdin' | 'stdout' | 'stderr'>>
    output: OutputOptions
    timeout?: number
    rawArgs: string[]
}

/**
 * Run `wdio session` with the given arguments (without `wdio session`).
 * Returns the exit code.
 */
export async function runSessionCli (rawArgs: string[], io: CliIO = {}): Promise<number> {
    const stdin = io.stdin || process.stdin
    const stdout = io.stdout || process.stdout
    const stderr = io.stderr || process.stderr
    const env = io.env || process.env
    const cwd = io.cwd || process.cwd()

    let args = [...rawArgs]
    const help = findHelpRequest(args)
    if (help) {
        const text = renderHelp(help, helpWidth(stdout.columns))
        if (text === undefined) {
            return printError(usage(`Unknown action "${help.action}".`, 'Run `wdio session --help` for the list of actions.'), {
                json: beforeDoubleDash(args).includes('--json'), session: DEFAULT_SESSION, action: help.action || '', stdout, stderr
            })
        }
        stdout.write(text + '\n')
        return 0
    }
    if (!hasAction(args) && !stdin.isTTY) {
        args = ['exec', ...args]
    }

    let selected: { spec: ActionSpec, argv: Record<string, unknown> } | undefined
    const parser = buildParser((spec, argv) => {
        selected = { spec, argv }
    })
    let parseError: Error | undefined
    try {
        await parser.parseAsync(args, {}, (err: Error | undefined) => {
            parseError = err || undefined
        })
    } catch (err) {
        parseError = err as Error
    }

    const json = beforeDoubleDash(args).includes('--json') || env.WDIO_SESSION_JSON === '1'
    if (parseError || !selected) {
        const message = parseError?.message || 'Specify an action.'
        return printError(usage(message, 'Run `wdio session --help` for the list of actions.'), {
            json, session: DEFAULT_SESSION, action: args[0] || '', stdout, stderr
        })
    }
    const { spec, argv } = selected
    const name = String(argv.session || env.WDIO_SESSION || DEFAULT_SESSION)
    const output: OutputOptions = {
        json: Boolean(argv.json) || env.WDIO_SESSION_JSON === '1',
        quiet: Boolean(argv.quiet),
        color: useColor(argv.color, stdout, env),
        session: name,
        action: spec.name,
        mutation: actionIsMutation(spec, argv),
        stdout,
        stderr
    }
    if (!SESSION_NAME_PATTERN.test(name)) {
        return printError(usage(`Invalid session name "${name}", use letters, digits, "_" and "-" (max 64).`), output)
    }

    const ctx: RunContext = {
        name,
        runtimeDir: getRuntimeDir({ env }),
        cwd,
        env,
        io: { stdin, stdout, stderr },
        output,
        timeout: typeof argv.timeout === 'number' ? argv.timeout : undefined,
        rawArgs
    }

    const actionArgs = pickArgs(spec, argv)
    // `wait --text X --timeout 20000` reads naturally, but --timeout is the
    // request's limit and the wait's own is --limit: take it for both
    if (spec.name === 'wait' && ctx.timeout !== undefined && actionArgs.limit === undefined) {
        actionArgs.limit = ctx.timeout
        ctx.timeout += 5_000
    }

    if (!spec.local && spec.name !== 'wait' && ctx.timeout !== undefined && ctx.timeout > MAX_ACTION_TIMEOUT_MS) {
        stderr.write(`--timeout ${ctx.timeout} is capped at ${MAX_ACTION_TIMEOUT_MS} ms: an action that has not finished by then is stuck, not slow.\n`)
        ctx.timeout = MAX_ACTION_TIMEOUT_MS
    }

    try {
        const result = await runAction(spec, actionArgs, ctx)
        printResult(result, output)
        return typeof (result.data as { exitCode?: number })?.exitCode === 'number' ? (result.data as { exitCode: number }).exitCode : 0
    } catch (err) {
        return printError(err, output)
    }
}

async function runAction (spec: ActionSpec, args: Record<string, unknown>, ctx: RunContext): Promise<ActionResult> {
    switch (spec.name) {
    case 'open':
        return open(args, ctx)
    case 'close':
        return close(args, ctx)
    case 'list':
        return list(ctx)
    case 'status':
        return status(ctx)
    case 'restart':
        return restart(ctx)
    case 'doctor':
        return lazy.runDoctor(args, ctx)
    case 'skill':
        return lazy.skill(args, ctx)
    case 'exec':
        return send(ctx.name, 'exec', await execArgs(args, ctx), { runtimeDir: ctx.runtimeDir, timeout: ctx.timeout ?? actionTimeout('exec'), cwd: ctx.cwd })
    default:
        if (spec.name === 'visual') {
            await lazy.checkVisualDependency(ctx.cwd, getLiveState(ctx.name, ctx.runtimeDir).cwd)
        }
        return send(ctx.name, spec.name, args, { runtimeDir: ctx.runtimeDir, timeout: ctx.timeout ?? actionTimeout(spec.name), cwd: ctx.cwd })
    }
}

async function execArgs (args: Record<string, unknown>, ctx: RunContext) {
    let code: string
    let filename: string | undefined
    if (typeof args.e === 'string') {
        code = args.e
    } else if (typeof args.file === 'string') {
        filename = path.resolve(ctx.cwd, args.file)
        if (!fs.existsSync(filename)) {
            throw usage(
                `File ${filename} does not exist.`,
                /[\s(;]/.test(args.file) ? `To run inline code use -e: wdio session exec -e ${JSON.stringify(args.file)}` : undefined
            )
        }
        code = fs.readFileSync(filename, 'utf-8')
    } else if (!ctx.io.stdin.isTTY) {
        code = await readStdin(ctx.io.stdin)
    } else {
        throw usage('No code given.', 'Pass code with -e, a file, or pipe it on stdin: wdio session <<\'JS\' … JS')
    }
    if (!code.trim()) {
        throw usage('No code given.', 'Pass code with -e, a file, or pipe it on stdin.')
    }
    let values: unknown
    if (typeof args.args === 'string') {
        values = parseArgsJson(args.args)
    }
    return { code, filename, history: args.history !== false, args: values }
}

function describe (state: StateFile) {
    const version = state.browserVersion ? ` ${state.browserVersion}` : ''
    return `${state.label || state.target}${version}`
}

async function open (args: Record<string, unknown>, ctx: RunContext): Promise<ActionResult> {
    const plan = await lazy.buildPlan(args as { target: string }, {
        name: ctx.name,
        cwd: ctx.cwd,
        runtimeDir: ctx.runtimeDir,
        artifactsDir: getArtifactsDir(ctx.name, ctx.cwd, ctx.env),
        argv: ctx.rawArgs,
        env: ctx.env
    })
    if (args.keepHistory) {
        plan.keepHistory = true
    }
    const existing = readState(ctx.runtimeDir, ctx.name)
    if (existing && isPidAlive(existing.pid) && existing.status !== 'failed') {
        if (!args.replace) {
            throw new SessionError('SESSION_EXISTS', `Session "${ctx.name}" is already running (${describe(existing)}).`, {
                hint: `Use it, close it with \`wdio session close${ctx.name === DEFAULT_SESSION ? '' : ` -s ${ctx.name}`}\`, or pass --replace.`
            })
        }
        await closeOne(ctx.name, ctx)
    }
    for (const note of plan.notes) {
        ctx.io.stderr.write(`${note}\n`)
    }
    const showProgress = Boolean(ctx.io.stderr.isTTY) && !ctx.output.json
    const state = await spawnDaemon(plan, {
        onLog: showProgress ? (line) => ctx.io.stderr.write(`… ${line}\n`) : undefined
    })
    const mode = plan.platform === 'browser' ? (plan.headless ? ' (headless)' : ' (headed)') : ''
    const url = state.url ? ` · ${state.url}` : ''
    // the first thing anyone does after `open` is look at the page
    let page = ''
    if (plan.platform === 'browser' && state.url && args.snapshot !== false) {
        try {
            // a large page prints its start and how to see the rest
            const snapshot = await send(ctx.name, 'snapshot', { interactive: true, maxChars: 1500, $preview: true }, { runtimeDir: ctx.runtimeDir, cwd: ctx.cwd })
            page = snapshot.text ? `\n${snapshot.text}` : ''
        } catch {
            // the session is up; a failed snapshot must not fail `open`
        }
    }
    return {
        text: `Session "${ctx.name}" ready: ${describe(state)}${mode}${url}\nArtifacts: ${state.artifactsDir}${page}`,
        data: {
            name: ctx.name,
            sessionId: state.sessionId,
            target: state.target,
            platform: state.platform,
            browserName: state.browserName,
            browserVersion: state.browserVersion,
            bidi: state.bidi,
            url: state.url,
            artifactsDir: state.artifactsDir,
            pid: state.pid
        },
        files: [state.artifactsDir]
    }
}

async function closeOne (name: string, ctx: RunContext, clean = false) {
    const state = getLiveState(name, ctx.runtimeDir)
    try {
        await send(name, 'close', {}, { runtimeDir: ctx.runtimeDir, timeout: 30_000, cwd: ctx.cwd })
    } catch (err) {
        // a daemon that can't answer is stopped instead; waitForExit kills it if it doesn't exit
        if (state.debug || !state.pid || (err as SessionError).code === 'SESSION_NOT_FOUND') {
            throw err
        }
        ctx.io.stderr.write(`Session "${name}" did not answer \`close\`, stopping it.\n`)
        try {
            process.kill(state.pid, 'SIGTERM')
        } catch {
            // already gone
        }
    }
    if (!state.debug) {
        await waitForExit(ctx.runtimeDir, name, state.pid)
    }
    if (clean) {
        fs.rmSync(state.artifactsDir, { recursive: true, force: true })
    }
    return state
}

async function close (args: Record<string, unknown>, ctx: RunContext): Promise<ActionResult> {
    if (args.all) {
        const names: string[] = []
        for (const state of listStates(ctx.runtimeDir)) {
            try {
                await closeOne(state.name, ctx, Boolean(args.clean))
                names.push(state.name)
            } catch (err) {
                if ((err as SessionError).code !== 'SESSION_NOT_FOUND') {
                    throw err
                }
            }
        }
        return { text: names.length ? names.map((n) => `Closed "${n}"`).join('\n') : 'No sessions running.', data: { closed: names } }
    }
    await closeOne(ctx.name, ctx, Boolean(args.clean))
    return { text: `Closed "${ctx.name}"`, data: { closed: [ctx.name] } }
}

function age (iso?: string) {
    if (!iso) {
        return ''
    }
    const s = Math.max(0, Math.round((Date.now() - Date.parse(iso)) / 1000))
    if (s < 60) {
        return `${s}s`
    }
    if (s < 3600) {
        return `${Math.round(s / 60)}m`
    }
    return `${Math.round(s / 3600)}h`
}

async function list (ctx: RunContext): Promise<ActionResult> {
    const sessions: StateFile[] = []
    const stale: string[] = []
    for (const state of listStates(ctx.runtimeDir)) {
        const spawning = state.status === 'starting' && (state.pid === null || isPidAlive(state.pid))
        if (spawning || (state.status === 'ready' && isPidAlive(state.pid))) {
            sessions.push(state)
        } else {
            removeStaleState(ctx.runtimeDir, state)
            stale.push(state.name)
        }
    }
    const lines = sessions.map((s) => {
        const what = s.debug ? `wdio run (${s.debug.spec || ''})` : describe(s)
        return [s.name.padEnd(12), what.padEnd(20), (s.url || '').padEnd(30), s.status === 'starting' ? 'starting' : age(s.startedAt)].join('  ').trimEnd()
    })
    for (const name of stale) {
        lines.push(`Removed stale session "${name}"`)
    }
    return {
        text: lines.length ? lines.join('\n') : 'No sessions running.',
        data: {
            sessions: sessions.map(({ token: _token, socket: _socket, ...rest }) => rest),
            stale
        }
    }
}

async function status (ctx: RunContext): Promise<ActionResult> {
    try {
        getLiveState(ctx.name, ctx.runtimeDir)
        return { text: 'running', data: { running: true } }
    } catch (err) {
        if ((err as SessionError).code === 'SESSION_NOT_FOUND') {
            if (ctx.output.json) {
                return { text: 'not running', data: { running: false, exitCode: 4 } }
            }
            ctx.io.stdout.write('not running\n')
            return { data: { running: false, exitCode: 4 } }
        }
        throw err
    }
}

async function restart (ctx: RunContext): Promise<ActionResult> {
    const state = getLiveState(ctx.name, ctx.runtimeDir)
    if (!state.argv?.length) {
        throw new SessionError('NOT_SUPPORTED', `Session "${ctx.name}" cannot be restarted.`)
    }
    await closeOne(ctx.name, ctx)
    const openArgs = state.argv.filter((a) => a !== '--replace')
    const parser = buildParser(() => {})
    let parsed: Record<string, unknown> = {}
    await parser.parseAsync(openArgs, {}, (_err: unknown, argv: Record<string, unknown>) => {
        parsed = argv
    })
    const args = pickArgs(ACTION_MAP.get('open')!, parsed)
    return open({ ...args, keepHistory: true }, { ...ctx, rawArgs: state.argv })
}
