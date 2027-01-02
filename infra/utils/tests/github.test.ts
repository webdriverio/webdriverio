import { describe, it, expect, vi, afterEach } from 'vitest'

import fs from 'node:fs/promises'
import os from 'node:os'
import path from 'node:path'

import { LOCAL_REPOS_ENV, downloadFromGitHub, getLocalRepos } from '../src/github.js'

afterEach(() => {
    vi.unstubAllGlobals()
    vi.unstubAllEnvs()
    vi.restoreAllMocks()
})

describe('downloadFromGitHub', () => {
    it('rewrites github.com URLs to raw.githubusercontent.com and defaults to README.md', async () => {
        const fetchMock = vi.fn().mockResolvedValue({
            text: async () => '# hello'
        })
        vi.stubGlobal('fetch', fetchMock)

        const content = await downloadFromGitHub('https://github.com/webdriverio/webdriverio', 'main')

        expect(content).toBe('# hello')
        expect(fetchMock).toHaveBeenCalledWith(
            'https://raw.githubusercontent.com/webdriverio/webdriverio/main//README.md'
        )
    })

    it('keeps raw.githubusercontent.com URLs and honors a custom location', async () => {
        const fetchMock = vi.fn().mockResolvedValue({
            text: async () => 'docs'
        })
        vi.stubGlobal('fetch', fetchMock)

        await downloadFromGitHub(
            'https://raw.githubusercontent.com/webdriverio/desktop-mobile',
            'abc123',
            'packages/electron-service/docs/api.md'
        )

        expect(fetchMock).toHaveBeenCalledWith(
            'https://raw.githubusercontent.com/webdriverio/desktop-mobile/abc123/packages/electron-service/docs/api.md'
        )
    })
})

describe('a local checkout of a repo', () => {
    it('reads a file of a repo of DOCS_LOCAL_REPOS from its folder, whatever the branch, and downloads the others', async () => {
        const fetchMock = vi.fn().mockResolvedValue({ text: async () => 'remote' })
        vi.stubGlobal('fetch', fetchMock)
        vi.spyOn(console, 'log').mockImplementation(() => {})
        const folder = await fs.mkdtemp(path.join(os.tmpdir(), 'local-repo-'))
        await fs.mkdir(path.join(folder, 'docs'))
        await fs.writeFile(path.join(folder, 'docs', 'page.md'), 'local page')
        await fs.writeFile(path.join(folder, 'README.md'), 'local readme')
        vi.stubEnv(LOCAL_REPOS_ENV, `WebdriverIO/driver=${folder}`)

        expect(await downloadFromGitHub('https://raw.githubusercontent.com/webdriverio/driver', 'abc123', 'docs/page.md')).toBe('local page')
        expect(await downloadFromGitHub('https://github.com/webdriverio/driver', 'main')).toBe('local readme')
        expect(fetchMock).not.toHaveBeenCalled()
        expect(await downloadFromGitHub('https://github.com/webdriverio/other', 'main')).toBe('remote')
        await fs.rm(folder, { recursive: true })
    })

    it('takes the folders from the root of the repo, and fails on an entry that is not owner/repo=folder', () => {
        expect(getLocalRepos('webdriverio/driver=../driver, webdriverio/desktop-mobile=/tmp/desktop', '/repos/webdriverio')).toEqual({
            'webdriverio/driver': path.resolve('/repos/driver'),
            'webdriverio/desktop-mobile': path.resolve('/tmp/desktop')
        })
        expect(getLocalRepos('', '/repos/webdriverio')).toEqual({})
        expect(() => getLocalRepos('../driver', '/repos/webdriverio')).toThrow('DOCS_LOCAL_REPOS has the entry "../driver", which is not "owner/repo=folder"')
    })
})
