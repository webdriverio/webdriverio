import fs from 'node:fs/promises'
import os from 'node:os'
import path from 'node:path'
import { afterEach, describe, expect, it } from 'vitest'

import FileSystemPathService from '../../src/node/FileSystemPathService.js'

describe('FileSystemPathService.glob Windows backslash patterns (#12983)', () => {
    const tempDirs: string[] = []

    afterEach(async () => {
        await Promise.all(tempDirs.splice(0).map((dir) => fs.rm(dir, { recursive: true, force: true })))
    })

    it.runIf(process.platform === 'win32')('resolves Windows backslash-separated relative and absolute glob patterns', async () => {
        const root = await fs.mkdtemp(path.join(os.tmpdir(), 'wdio-win-glob-'))
        tempDirs.push(root)
        const filtersDir = path.join(root, 'tests', 'filters')
        await fs.mkdir(filtersDir, { recursive: true })
        await fs.writeFile(path.join(filtersDir, 'alpha.spec.ts'), '')
        await fs.writeFile(path.join(filtersDir, 'beta.spec.ts'), '')

        const svc = new FileSystemPathService()

        const relPattern = 'tests\\filters\\*.spec.ts'
        expect(svc.glob(relPattern, root)).toEqual([
            path.join('tests', 'filters', 'alpha.spec.ts'),
            path.join('tests', 'filters', 'beta.spec.ts')
        ])

        const absPattern = path.join(root, 'tests', 'filters', '*.spec.ts')
        expect(svc.glob(absPattern, root)).toEqual([
            path.join(filtersDir, 'alpha.spec.ts'),
            path.join(filtersDir, 'beta.spec.ts')
        ])
    })
})
