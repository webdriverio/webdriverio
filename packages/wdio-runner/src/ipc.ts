/**
 * Messages to the launcher that Node has not written to the IPC channel yet.
 * `process.send()` can queue a message (mainly on Windows), and `process.exit()`
 * drops what is still queued.
 */
const unsentMessages = new Set<Promise<void>>()

/**
 * `process.send()` for a message that must reach the launcher before the worker
 * exits: {@link parentMessagesSent} resolves once Node has written it.
 */
export function sendToParent (message: unknown): boolean {
    let markAsSent!: () => void
    const sent = new Promise<void>((resolve) => { markAsSent = resolve })
    unsentMessages.add(sent)
    void sent.then(() => unsentMessages.delete(sent))

    try {
        return process.send!(message, undefined, undefined, (err) => {
            markAsSent()
            /**
             * with a callback Node no longer emits the error of a closed channel
             * on `process`, so do it here to keep that behavior
             */
            if (err) {
                (process as NodeJS.EventEmitter).emit('error', err)
            }
        })
    } catch (err) {
        markAsSent()
        throw err
    }
}

export function hasUnsentParentMessages () {
    return unsentMessages.size > 0
}

/**
 * resolves when every message passed to {@link sendToParent} so far was written
 * to the IPC channel
 */
export async function parentMessagesSent () {
    await Promise.all([...unsentMessages])
}
