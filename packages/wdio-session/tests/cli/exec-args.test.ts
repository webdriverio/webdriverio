import { beforeEach, describe, expect, it, vi } from 'vitest'

import type * as Client from '../../src/cli/client.js'

const client = vi.hoisted(() => ({ send: vi.fn() }))
vi.mock('../../src/cli/client.js', async (importOriginal) => ({ ...(await importOriginal<typeof Client>()), send: client.send }))

import { runSessionCli } from '../../src/cli/command.js'

function capture () {
    let text = ''
    return { stream: { write: (chunk: string) => { text += chunk; return true } } as unknown as NodeJS.WriteStream, text: () => text }
}

describe('exec --args', () => {
    beforeEach(() => {
        client.send.mockReset()
    })

    it('rejects a value that is not JSON', async () => {
        const stderr = capture()
        const code = await runSessionCli(['exec', '--args', 'nope', '-e', 'x'], { stdout: capture().stream, stderr: stderr.stream, env: { WDIO_SESSION_DIR: '/nonexistent-wdio-session-dir' } })
        expect(code).not.toBe(0)
        expect(stderr.text()).toContain('"exec" args must be a JSON array.')
        expect(client.send).not.toHaveBeenCalled()
    })

    it('sends a JSON array as args for the daemon to check', async () => {
        client.send.mockResolvedValue({ text: 'ok' })
        await runSessionCli(['exec', '--args', '["a"]', '-e', 'x'], { stdout: capture().stream, stderr: capture().stream, env: { WDIO_SESSION_DIR: '/nonexistent-wdio-session-dir' } })
        expect(client.send).toHaveBeenCalledWith(expect.anything(), 'exec', expect.objectContaining({ code: 'x', args: ['a'] }), expect.anything())
    })
})
