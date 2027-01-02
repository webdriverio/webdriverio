import { describe, it, expect } from 'vitest'

import { formatChangelogEntry, insertChangelog } from '../src/changelog.js'
import { readReleaseNotes } from '../src/notes.js'

describe('formatChangelogEntry', () => {
    it('returns undefined when there are no changes after the version date', () => {
        expect(formatChangelogEntry('## Unreleased\n\n', '9.32.0')).toBeUndefined()
    })

    it('keeps the portion starting at the date and prefixes the package version', () => {
        const markdown = '## Unreleased (2026-09-20)\n\n* fix: something (#1)\n'
        expect(formatChangelogEntry(markdown, '9.32.0')).toBe(
            '## v9.32.0 (2026-09-20)\n\n* fix: something (#1)\n\n'
        )
    })
})

describe('insertChangelog', () => {
    it('inserts the new entry after the leading --- of CHANGELOG.md', () => {
        const existing = '# Changelog\n\n---\n\n## v9.31.0\n'
        expect(insertChangelog(existing, '## v9.32.0 (today)\n')).toBe(
            '# Changelog\n\n---\n\n## v9.32.0 (today)\n\n\n## v9.31.0\n'
        )
    })
})

describe('readReleaseNotes', () => {
    const changelog = [
        '# Changelog', '', '---', '',
        '## v10.3.10 (2027-01-03)', '', '* fix: ten (#3)', '', '',
        '## v10.3.1 (2027-01-02)', '', '* fix: one (#2)', '', '',
        '## v10.3.0 (2026-12-31)', '', '* feat: zero (#1)', ''
    ].join('\n')

    it('returns the entry of that version, up to the next entry', () => {
        expect(readReleaseNotes(changelog, '10.3.1')).toBe('## v10.3.1 (2027-01-02)\n\n* fix: one (#2)')
    })

    it('returns the last entry up to the end of the file', () => {
        expect(readReleaseNotes(changelog, '10.3.0')).toBe('## v10.3.0 (2026-12-31)\n\n* feat: zero (#1)')
    })

    it('does not match a longer version with the same start', () => {
        expect(readReleaseNotes(changelog, '10.3.10')).toBe('## v10.3.10 (2027-01-03)\n\n* fix: ten (#3)')
    })

    it('publishes a placeholder body when the version has no entry', () => {
        expect(readReleaseNotes(changelog, '10.4.0')).toBe('No updates!')
    })
})
