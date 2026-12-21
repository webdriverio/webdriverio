import path from 'node:path'
import { vi, describe, it, expect, afterEach, beforeEach } from 'vitest'
// @ts-expect-error mock
import { yargs } from 'yargs'
import { remote } from 'webdriverio'

import { handler, builder } from '../../src/commands/repl.js'
import { attachRepl } from '../../src/replSession.js'

vi.mock('@wdio/utils', () => {
    let syncSupport = false

    return {
        HOOK_DEFINITION: {},
        default: {
            setSyncSupport: (val: boolean) => (syncSupport = val),
            get hasWdioSyncSupport () {
                return syncSupport
            }
        }
    }
})

vi.mock('repl')
vi.mock('yargs')
vi.mock('webdriverio', () => import(path.join(process.cwd(), '__mocks__', 'webdriverio')))
vi.mock('../../src/replSession.js', () => ({ attachRepl: vi.fn(async () => {}) }))

describe('repl commandDir', () => {
    it('should call debug command', async () => {
        const client = await handler({ browserName: 'chrome' } as any) as any
        expect(client.debug).toHaveBeenCalledTimes(1)
        expect(client.deleteSession).toHaveBeenCalledTimes(1)
    })

    it('keeps REPL and connection options but omits test runner options', () => {
        builder(yargs)
        expect(yargs.options).toHaveBeenCalledWith(expect.objectContaining({
            deviceName: expect.any(Object),
            port: expect.any(Object)
        }))
        expect(yargs.options).not.toHaveBeenCalledWith(expect.objectContaining({ spec: expect.anything() }))
        expect(yargs.example).toHaveBeenCalled()
        expect(yargs.epilogue).toHaveBeenCalled()
        expect(yargs.help).toHaveBeenCalled()
    })

    afterEach(() => {
        // @ts-ignore mock feature
        delete global.$
        // @ts-ignore mock feature
        delete global.$$
        // @ts-ignore mock feature
        delete global.browser
    })
})

describe('Command: repl', () => {
    beforeEach(() => {
        vi.mocked(remote).mockClear()
    })

    it('should attach global variables', async () => {
        await handler({} as any)

        expect(global.$).not.toBeUndefined()
        expect(global.$$).not.toBeUndefined()
        expect(global.browser).not.toBeUndefined()
    })

    it('attaches to a session without starting a browser', async () => {
        await handler({ session: 'default' } as any)
        expect(remote).not.toHaveBeenCalled()
        expect(attachRepl).toHaveBeenCalledWith('default')
    })

    it('should set the correct browser', async () => {
        await handler({ option: 'foobar' } as any)

        expect(remote).toHaveBeenCalledWith({ capabilities: { browserName: 'foobar' }, option: 'foobar' } as any)
    })

    afterEach(() => {
        // @ts-ignore mock feature
        delete global.$
        // @ts-ignore mock feature
        delete global.$$
        // @ts-ignore mock feature
        delete global.browser
    })
})
