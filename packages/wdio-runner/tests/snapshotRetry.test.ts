import fs from 'node:fs/promises'
import os from 'node:os'
import path from 'node:path'
import { afterEach, describe, expect, it } from 'vitest'
import { SnapshotService } from 'expect-webdriverio'

import { wrapSnapshotServiceForRetries } from '../src/utils.js'

describe('wrapSnapshotServiceForRetries (#12882)', () => {
    const tempDirs: string[] = []

    afterEach(async () => {
        await Promise.all(tempDirs.splice(0).map((dir) => fs.rm(dir, { recursive: true, force: true })))
    })

    async function createSnapshotFixture (snapshotValue: string) {
        const dir = await fs.mkdtemp(path.join(os.tmpdir(), 'wdio-snapshot-retry-'))
        tempDirs.push(dir)
        const testFile = path.join(dir, 'snapshot.spec.ts')
        const snapPath = path.join(dir, '__snapshots__', 'snapshot.spec.ts.snap')
        await fs.mkdir(path.dirname(snapPath), { recursive: true })
        await fs.writeFile(
            snapPath,
            `// Vitest Snapshot v1, https://vitest.dev/guide/snapshot.html\n\nexports[\`Snapshot testing > should adequately assert texts > linkList 1\`] = \`"${snapshotValue}"\`;\n`
        )
        return { testFile, snapPath }
    }

    it('re-checks snapshot #1 instead of passing by adding #2 when Mocha retries a mismatched snapshot', async () => {
        const { testFile, snapPath } = await createSnapshotFixture('expected text')
        const service = wrapSnapshotServiceForRetries(new SnapshotService({
            updateState: 'new',
            resolveSnapshotPath: () => snapPath
        }))

        const baseTest = {
            parent: 'Snapshot testing',
            title: 'should adequately assert texts',
            file: testFile
        }

        // Attempt 1: mismatched snapshot
        await service.beforeTest({ ...baseTest, _currentRetry: 0 } as any)
        expect(() => service.client.assert({
            received: 'changed text',
            message: 'linkList',
            filepath: service.currentFilePath,
            name: service.currentTestName,
            isInline: false
        })).toThrow()

        // Attempt 2 (Mocha retry): must STILL mismatch snapshot #1 rather than creating snapshot #2 and passing
        await service.beforeTest({ ...baseTest, _currentRetry: 1 } as any)
        expect(() => service.client.assert({
            received: 'changed text',
            message: 'linkList',
            filepath: service.currentFilePath,
            name: service.currentTestName,
            isInline: false
        })).toThrow()

        await service.after()
        expect(service.results).toHaveLength(1)
        expect(service.results[0].added).toBe(0)
        expect(service.results[0].unmatched).toBe(1)
    })

    it('clears Attempt 1 unmatched snapshot when Attempt 2 passes on retry', async () => {
        const { testFile, snapPath } = await createSnapshotFixture('expected text')
        const service = wrapSnapshotServiceForRetries(new SnapshotService({
            updateState: 'new',
            resolveSnapshotPath: () => snapPath
        }))

        const baseTest = {
            parent: 'Snapshot testing',
            title: 'should adequately assert texts',
            file: testFile
        }

        // Attempt 1 fails with transient mismatch
        await service.beforeTest({ ...baseTest, _currentRetry: 0 } as any)
        expect(() => service.client.assert({
            received: 'transient text',
            message: 'linkList',
            filepath: service.currentFilePath,
            name: service.currentTestName,
            isInline: false
        })).toThrow()

        // Attempt 2 passes against snapshot #1
        await service.beforeTest({ ...baseTest, _currentRetry: 1 } as any)
        expect(() => service.client.assert({
            received: 'expected text',
            message: 'linkList',
            filepath: service.currentFilePath,
            name: service.currentTestName,
            isInline: false
        })).not.toThrow()

        await service.after()
        expect(service.results).toHaveLength(1)
        expect(service.results[0].added).toBe(0)
        expect(service.results[0].unmatched).toBe(0)
        expect(service.results[0].matched).toBe(1)
    })

    it('is idempotent when called more than once on the same snapshot service', async () => {
        const { testFile, snapPath } = await createSnapshotFixture('expected text')
        const raw = new SnapshotService({
            updateState: 'new',
            resolveSnapshotPath: () => snapPath
        })
        const wrappedOnce = wrapSnapshotServiceForRetries(raw)
        const wrappedTwice = wrapSnapshotServiceForRetries(wrappedOnce)
        expect(wrappedTwice).toBe(wrappedOnce)

        await wrappedTwice.beforeTest({
            parent: 'Snapshot testing',
            title: 'should adequately assert texts',
            file: testFile,
            _currentRetry: 0
        } as any)
        await wrappedTwice.after()
    })
})
