import fs from 'node:fs/promises'
import os from 'node:os'
import path from 'node:path'
import { afterEach, beforeEach, describe, it, expect, vi } from 'vitest'

import { applyDesktopTransforms, buildDesktopFrontMatter, generateDesktopServiceDocs } from '../src/desktopDocs.js'
import { ELECTRON_DOCS_CONFIG } from '../src/electronDocs.js'
import { TAURI_DOCS_CONFIG } from '../src/tauriDocs.js'
import { DIOXUS_DOCS_CONFIG } from '../src/dioxusDocs.js'

vi.mock('@wdio/repo-utils', async (importOriginal) => ({
    ...await importOriginal<object>(),
    downloadFromGitHub: vi.fn().mockResolvedValue('# Title\n\nText\n')
}))

const helpers = {
    resolveRelativePath: (relativePath: string) => `https://raw.example/${relativePath}`,
    resolveRepoBlobUrl: (relativePath: string) => `https://github.example/${relativePath}`
}

describe('buildDesktopFrontMatter', () => {
    it('points the edit URL at the source file in desktop-mobile', () => {
        expect(buildDesktopFrontMatter(
            'configuration',
            'Configuration',
            'webdriverio/desktop-mobile',
            'packages/electron-service/docs/configuration.md'
        )).toContain('custom_edit_url: https://github.com/webdriverio/desktop-mobile/edit/main/packages/electron-service/docs/configuration.md')
    })
})

describe('applyDesktopTransforms', () => {
    it('rewrites in-doc links and relative images for Electron', () => {
        const raw = '# Title\n\nSee [api](./api-reference.md)\n\n![shot](../../assets/shot.png)\n<img src="../../assets/logo.png">'
        const result = applyDesktopTransforms(raw, ELECTRON_DOCS_CONFIG, helpers)
        expect(result).not.toContain('# Title')
        expect(result).toContain('/docs/desktop-testing/electron/api-reference')
        expect(result).toContain('https://raw.example/../../assets/shot.png')
        expect(result).toContain('https://raw.example/../../assets/logo.png')
    })

    it('escapes component-like tags in Tauri prose but not in code fences', () => {
        const raw = '# Title\n\nUse <Result> here\n\n```ts\nconst x: Result<T> = 1\n```\n'
        const result = applyDesktopTransforms(raw, TAURI_DOCS_CONFIG, helpers)
        expect(result).toContain('\\<Result>')
        expect(result).toContain('const x: Result<T> = 1')
    })

    it('points relative links to unpublished docs at GitHub', () => {
        const raw = '# Title\n\nSee [migration](./migration/v10-to-v11.md#mocks) and [types](../../native-types/src/foo.ts)'
        const result = applyDesktopTransforms(raw, ELECTRON_DOCS_CONFIG, helpers)
        expect(result).toContain('(https://github.example/./migration/v10-to-v11.md#mocks)')
        expect(result).toContain('(https://github.example/../../native-types/src/foo.ts)')
    })

    it('escapes generics for Dioxus', () => {
        const raw = '# Title\n\nUse Record<string, string>'
        const result = applyDesktopTransforms(raw, DIOXUS_DOCS_CONFIG, helpers)
        expect(result).toContain('Record\\<string, string>')
    })
})

describe('generateDesktopServiceDocs', () => {
    let rootDir: string

    beforeEach(async () => {
        rootDir = await fs.mkdtemp(path.join(os.tmpdir(), 'desktop-docs-'))
    })

    afterEach(() => fs.rm(rootDir, { recursive: true, force: true }))

    it('removes pages that are no longer in the page list', async () => {
        const docsPath = path.join(rootDir, ...DIOXUS_DOCS_CONFIG.websiteDocsPath)
        await fs.mkdir(docsPath, { recursive: true })
        await fs.writeFile(path.join(docsPath, 'plugin-setup.md'), 'old page')

        await generateDesktopServiceDocs(DIOXUS_DOCS_CONFIG, rootDir)

        expect((await fs.readdir(docsPath)).sort())
            .toEqual(Object.keys(DIOXUS_DOCS_CONFIG.allDocs).map((id) => `${id}.md`).sort())
    })
})
