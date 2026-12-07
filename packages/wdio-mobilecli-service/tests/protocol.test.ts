import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import url from 'node:url'
import { PassThrough } from 'node:stream'
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import { resolveOptionalDependency } from '@wdio/utils/node'

import {
    askToSetProtocol, canAsk, countCapabilities, getMissingProtocolMessage, getProtocolQuestion, isDriverProtocol, resolveDriver
} from '../src/protocol.js'

vi.mock('@wdio/utils/node', () => ({
    resolveOptionalDependency: vi.fn(),
    installCommand: vi.fn((pkg: string) => `npm i -D ${pkg}`)
}))

let root: string
let entry: string

beforeEach(() => {
    root = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), 'wdio-mobilecli-protocol-')))
    entry = path.join(root, 'node_modules', '@wdio', 'mobilecli-driver', 'build', 'index.js')
    fs.mkdirSync(path.dirname(entry), { recursive: true })
    fs.writeFileSync(entry, '')
    vi.mocked(resolveOptionalDependency).mockReset()
})

afterEach(() => {
    fs.rmSync(root, { recursive: true, force: true })
})

describe('resolveDriver', () => {
    it('returns the entry of the driver and its file URL', async () => {
        vi.mocked(resolveOptionalDependency).mockResolvedValue(entry)

        expect(await resolveDriver(root)).toEqual({ entry, specifier: url.pathToFileURL(entry).href })
        expect(resolveOptionalDependency).toHaveBeenCalledWith('@wdio/mobilecli-driver', expect.objectContaining({ cwd: root }))
    })

    it('says how to install the driver if it is missing', async () => {
        vi.mocked(resolveOptionalDependency).mockResolvedValue(null)

        await expect(resolveDriver(root)).rejects.toThrow(
            '@wdio/mobilecli-driver is not installed. The mobilecli service starts the server that this driver runs the tests on. ' +
            'Install it with "npm i -D @wdio/mobilecli-driver".'
        )
    })
})

describe('isDriverProtocol', () => {
    const driver = () => ({ entry, specifier: url.pathToFileURL(entry).href })

    it('knows the package name', async () => {
        expect(await isDriverProtocol('@wdio/mobilecli-driver', driver(), root)).toBe(true)
    })

    it('knows the file URL that import.meta.resolve gives', async () => {
        expect(await isDriverProtocol(url.pathToFileURL(entry).href, driver(), root)).toBe(true)
    })

    it('knows an absolute and a relative path of the driver', async () => {
        expect(await isDriverProtocol(entry, driver(), root)).toBe(true)
        expect(await isDriverProtocol('./node_modules/@wdio/mobilecli-driver/build/index.js', driver(), root)).toBe(true)
    })

    it('resolves another package name to compare it', async () => {
        vi.mocked(resolveOptionalDependency).mockResolvedValueOnce(path.join(root, 'webdriver.js'))
        expect(await isDriverProtocol('webdriver', driver(), root)).toBe(false)
        expect(resolveOptionalDependency).toHaveBeenCalledWith('webdriver', { cwd: root })
    })

    it('is false without a protocol, and for a package that is not installed', async () => {
        expect(await isDriverProtocol(undefined, driver(), root)).toBe(false)
        vi.mocked(resolveOptionalDependency).mockResolvedValueOnce(null)
        expect(await isDriverProtocol('some-driver', driver(), root)).toBe(false)
    })
})

describe('canAsk', () => {
    it('asks only in a terminal and not in CI', () => {
        expect(canAsk({ isTTY: true }, { isTTY: true }, {})).toBe(true)
        expect(canAsk({ isTTY: true }, { isTTY: true }, { CI: 'true' })).toBe(false)
        expect(canAsk({ isTTY: false }, { isTTY: true }, {})).toBe(false)
        expect(canAsk({ isTTY: true }, {}, {})).toBe(false)
    })
})

describe('askToSetProtocol', () => {
    const ask = async (answer: string) => {
        const input = new PassThrough()
        const output = new PassThrough()
        let printed = ''
        output.on('data', (data: Buffer) => { printed += data.toString() })
        const result = askToSetProtocol(2, input, output)
        input.write(`${answer}\n`)
        return { answer: await result, printed }
    }

    it('takes enter and yes as yes', async () => {
        expect((await ask('')).answer).toBe(true)
        expect((await ask('y')).answer).toBe(true)
        expect((await ask('YES')).answer).toBe(true)
    })

    it('takes n and no as no', async () => {
        expect((await ask('n')).answer).toBe(false)
        expect((await ask(' No ')).answer).toBe(false)
    })

    it('says what it asks', async () => {
        expect((await ask('')).printed).toContain(getProtocolQuestion(2))
    })
})

describe('messages', () => {
    it('counts the capabilities', () => {
        expect(getProtocolQuestion(1)).toBe(
            'The mobilecli service found 1 capability for mobilecli, but "automationProtocol" is not "@wdio/mobilecli-driver", ' +
            'so it would not run on the Mobilecli engine. Set it for this run? (Y/n) '
        )
        expect(getProtocolQuestion(3)).toContain('found 3 capabilities for mobilecli')
        expect(getProtocolQuestion(3)).toContain('so they would not run')
        expect(getMissingProtocolMessage(2)).toBe(
            'The mobilecli service found 2 capabilities for mobilecli, but "automationProtocol" is not "@wdio/mobilecli-driver". ' +
            'Add automationProtocol: \'@wdio/mobilecli-driver\' to your config.'
        )
    })

    it('counts the capabilities', () => {
        expect(countCapabilities(1)).toBe('1 capability')
        expect(countCapabilities(3)).toBe('3 capabilities')
    })
})
