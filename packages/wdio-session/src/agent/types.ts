import type { SnapshotNode } from '@wdio/snapshot'

import type { ErrorCode } from '../constants.js'
import type { SnapshotOptions, TakenSnapshot } from '../actions/observe.js'

export interface PageInfo { url?: string; title?: string }

export type PageChange =
    | { kind: 'page'; frame: boolean; url?: string; title?: string; refs: number; snapshot?: string }
    | { kind: 'changed'; added: string[]; omitted: number }
    | { kind: 'removed'; removed: number }

/** @experimental the fields may change */
export interface AgentActionEvent {
    phase: 'before' | 'after'
    /** per-session counter, same on both phases of one action */
    id: number
    action: string
    /** the caller's arguments, without `$`-prefixed internal keys */
    args: Record<string, unknown>
    /** epoch ms */
    startedAt: number
    durationMs?: number
    code?: string
    changes?: PageChange
    page?: PageInfo
    error?: { code: ErrorCode, message: string }
}

export interface TabData { index: number; handle: string; title: string; url: string; current: boolean }

export interface ContextData { id: string; title?: string; url?: string }

/**
 * What the actions return in `data` today, by action name. Actions that are
 * not listed return `unknown`.
 */
export interface ActionDataMap {
    snapshot: {
        lines: number
        refs: number
        chars: number
        /** the snapshot file, always written on the CLI path and written by the agent when `tooBig` or `fileOnly` is set */
        file?: string
        /** the page shown in this answer, when the text is paged */
        from?: number
        to?: number
        /** the whole snapshot text, whatever the text shows */
        snapshot?: string
        tree?: SnapshotNode
        tooBig?: boolean
    }
    find: { matches: { line: number; text: string }[]; total: number; hidden: boolean }
    diff: { changed: boolean; baseline?: boolean; diff?: string }
    read: { chars: number; truncated?: boolean; from?: string }
    screenshot: { file: string; width?: number; height?: number; selector?: string }
    tabs: { tabs?: TabData[]; tab?: TabData }
    get: {
        title?: string
        url?: string
        count?: number
        text?: string
        html?: string
        value?: string | null
        name?: string
        box?: { x: number; y: number; width: number; height: number }
    }
    is: { visible?: boolean; enabled?: boolean; checked?: boolean }
    dialog: { open: boolean; type?: string; message?: string; defaultValue?: string }
    contexts: { contexts: ContextData[]; current?: string }
}

export type ActionData<A extends string = string> = A extends keyof ActionDataMap ? ActionDataMap[A] : unknown

export interface AgentActionResult<A extends string = string> {
    text?: string
    /**
     * the WebdriverIO code the action ran, e.g. `await $('role/button[name="Save"]').click()`
     */
    code?: string
    files?: string[]
    data?: ActionData<A>
    /**
     * what the page shows after the action, same as the "Page:" or "Changes:" text
     */
    changes?: PageChange
    /**
     * a click or tap after which the page shows no change
     */
    noVisibleChange?: boolean
    page?: PageInfo
    /**
     * load-error and bot-check notes, also appended to `text`
     */
    notes?: string[]
}

export interface AgentRunOptions {
    /**
     * ms budget for `exec`: it fails with TIMEOUT 1 s before the budget runs out and is given up (see Session.abandon).
     * Only `exec` enforces a timeout: it defaults to 60 s, other actions have no limit. 2000 ms or less (0 and finite negatives included) = no limit; a non-finite value or more than 2147483647 ms is rejected with USAGE.
     */
    timeout?: number
}

export interface AgentSnapshotOptions extends SnapshotOptions {
    /**
     * the snapshot is not returned above this size, `tooBig` is set, the full snapshot is written to `file`, and `text` is a summary
     */
    maxChars?: number
    /**
     * write the snapshot to `file` and return a one-line summary with the path instead of returning the snapshot inline
     */
    fileOnly?: boolean
}

export interface AgentSnapshot extends TakenSnapshot {
    file?: string
    lines: number
    refs: number
    chars: number
    page?: PageInfo
    notes?: string[]
    tooBig: boolean
}
