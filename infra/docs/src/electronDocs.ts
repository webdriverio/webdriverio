import { generateDesktopServiceDocs, type DesktopDocsConfig } from './desktopDocs.js'
import type { PageProps } from './docsUtils.js'
import { getRootDir } from '@wdio/repo-utils'

/**
 * Source files in `packages/electron-service/docs/` of the wdio-desktop-mobile
 * monorepo, keyed by the docusaurus `id` they should be published under.
 */
export const ELECTRON_DOCS: Record<string, PageProps> = {
    'quick-start': { sourcePath: 'quick-start.md', title: 'Quick Start' },
    configuration: { sourcePath: 'configuration.md', title: 'Configuration' },
    api: { sourcePath: 'electron-apis.md', title: 'Accessing Electron APIs' },
    'api-reference': { sourcePath: 'api-reference.md', title: 'API Reference' },
    'window-management': { sourcePath: 'window-management.md', title: 'Window Management' },
    'browser-mode': { sourcePath: 'browser-mode.md', title: 'Browser Mode' },
    'deeplink-testing': { sourcePath: 'deeplink-testing.md', title: 'Deeplink Testing' },
    'standalone': { sourcePath: 'standalone-mode.md', title: 'Standalone Mode' },
    'log-forwarding': { sourcePath: 'log-forwarding.md', title: 'Log Forwarding' },
    troubleshooting: { sourcePath: 'troubleshooting.md', title: 'Troubleshooting' }
}

export const ELECTRON_DOCS_CONFIG: DesktopDocsConfig = {
    allDocs: ELECTRON_DOCS,
    githubRepo: 'webdriverio/desktop-mobile',
    docsSha: '60c192e174883e9d6ee97081cfdc5d4547b2dbe5',
    docsSourceDir: 'packages/electron-service/docs',
    websiteDocsPath: ['website', 'docs', 'desktop-testing', 'electron'],
    publishedUrlPrefix: '/docs/desktop-testing/electron'
}

export async function generateElectronDocs (rootDir = getRootDir()) {
    return generateDesktopServiceDocs(ELECTRON_DOCS_CONFIG, rootDir)
}
