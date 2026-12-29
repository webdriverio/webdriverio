export const DISPLAY_ENV_KEYS = ['DISPLAY', 'WAYLAND_DISPLAY'] as const

export type OwnedDisplay = Partial<Record<typeof DISPLAY_ENV_KEYS[number], string>>

let owned: OwnedDisplay = {}

export function ownedDisplay (): OwnedDisplay {
    return owned
}

export function snapshotDisplay (env: NodeJS.ProcessEnv): OwnedDisplay {
    return Object.fromEntries(DISPLAY_ENV_KEYS.map((key) => [key, env[key]]))
}

/** Records only the keys the display start changed, so a user's pre-existing display stays theirs. */
export function setOwnedDisplay (before: OwnedDisplay, env: NodeJS.ProcessEnv) {
    owned = Object.fromEntries(DISPLAY_ENV_KEYS.filter((key) => env[key] !== before[key]).map((key) => [key, env[key]]))
}

export function clearOwnedDisplay () {
    owned = {}
}
