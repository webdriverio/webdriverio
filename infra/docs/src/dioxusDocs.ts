import { generateDesktopServiceDocs, type DesktopDocsConfig } from './desktopDocs.js'
import type { PageProps } from './docsUtils.js'
import { getRootDir } from '@wdio/repo-utils'

/**
 * Source files in `packages/dioxus-service/docs/` of the wdio-desktop-mobile
 * monorepo, keyed by the docusaurus `id` they should be published under.
 */
export const DIOXUS_DOCS: Record<string, PageProps> = {
    'quick-start': { sourcePath: 'quick-start.md', title: 'Quick Start' },
    'app-setup': { sourcePath: 'app-setup.md', title: 'App Setup' },
    configuration: { sourcePath: 'configuration.md', title: 'Configuration' },
    api: { sourcePath: 'api-reference.md', title: 'API Reference' },
    'browser-mode': { sourcePath: 'browser-mode.md', title: 'Browser Mode' },
    'usage-examples': { sourcePath: 'usage-examples.md', title: 'Usage Examples' },
    'log-forwarding': { sourcePath: 'log-forwarding.md', title: 'Log Forwarding' },
    'deeplink-testing': { sourcePath: 'deeplink-testing.md', title: 'Deeplink Testing' },
    troubleshooting: { sourcePath: 'troubleshooting.md', title: 'Troubleshooting' }
}

export const DIOXUS_DOCS_CONFIG: DesktopDocsConfig = {
    allDocs: DIOXUS_DOCS,
    githubRepo: 'webdriverio/desktop-mobile',
    docsSha: '60c192e174883e9d6ee97081cfdc5d4547b2dbe5',
    docsSourceDir: 'packages/dioxus-service/docs',
    websiteDocsPath: ['website', 'docs', 'desktop-testing', 'dioxus'],
    publishedUrlPrefix: '/docs/desktop-testing/dioxus',
    transformLine: (line, inCodeBlock) => {
        if (inCodeBlock) {
            return line
        }
        return line
            // Standalone component-like tags, e.g. <Result>.
            .replace(/<([A-Z][a-zA-Z0-9]+)>/g, '\\<$1>')
            // Type generics, e.g. Record<string, string> or Array<T> — the identifier
            // before `<` distinguishes them from real tags like <br> or <img …>.
            .replace(/([A-Za-z0-9_\]])<(?=[A-Za-z])/g, '$1\\<')
    }
}

export async function generateDioxusDocs (rootDir = getRootDir()) {
    return generateDesktopServiceDocs(DIOXUS_DOCS_CONFIG, rootDir)
}
