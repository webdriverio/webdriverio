import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { describe, it, expect, beforeEach, afterEach } from 'vitest'

import { loadEnvFile } from '../src/loadEnvFile.js'

describe('loadEnvFile', () => {
    let dir: string

    beforeEach(() => {
        dir = fs.mkdtempSync(path.join(os.tmpdir(), 'wdio-env-'))
    })

    afterEach(() => {
        fs.rmSync(dir, { recursive: true, force: true })
        delete process.env.WDIO_ENV_TEST_A
        delete process.env.WDIO_ENV_TEST_B
    })

    it('loads the file and keeps variables that are already set', () => {
        const file = path.join(dir, '.env')
        fs.writeFileSync(file, '# comment\nWDIO_ENV_TEST_A=fromFile\nWDIO_ENV_TEST_B="with spaces"\n')
        process.env.WDIO_ENV_TEST_A = 'fromEnv'
        loadEnvFile(file)
        expect(process.env.WDIO_ENV_TEST_A).toBe('fromEnv')
        expect(process.env.WDIO_ENV_TEST_B).toBe('with spaces')
    })

    it('does not fail if the file does not exist', () => {
        expect(() => loadEnvFile(path.join(dir, '.env'))).not.toThrow()
        expect(process.env.WDIO_ENV_TEST_B).toBeUndefined()
    })
})
