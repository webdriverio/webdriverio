import { describe, it, expect, vi } from 'vitest'

import {
    parseGitLog, isReleaseChange, findPullRequestId, findUnlabeled, formatUnlabeled, warningAnnotation
} from '../src/unlabeled.js'

const LABELS = ['PR: Bug Fix :bug:', 'PR: New Feature :rocket:', 'PR: Internal :house:']
const commit = (subject: string, body = '', sha = 'a'.repeat(40)) => ({ sha, subject, body })

describe('parseGitLog', () => {
    it('splits the %H%x1f%s%x1f%b%x1e format into commits, with a multi-line body', () => {
        const log = `${'a'.repeat(40)}\x1ffix: one (#1)\x1fline 1\nline 2\n\x1e\n${'b'.repeat(40)}\x1ffeat: two (#2)\x1f\x1e\n`
        expect(parseGitLog(log)).toEqual([
            { sha: 'a'.repeat(40), subject: 'fix: one (#1)', body: 'line 1\nline 2' },
            { sha: 'b'.repeat(40), subject: 'feat: two (#2)', body: '' }
        ])
    })

    it('returns no commit for an empty log', () => {
        expect(parseGitLog('')).toEqual([])
    })
})

describe('isReleaseChange', () => {
    it.each([
        'feat: a', 'fix: a', 'feat(webdriverio): a', 'fix(@wdio/cli): a', 'perf(webdriver): a',
        'revert: feat(x): a', 'chore!: drop Node 20', 'refactor(webdriverio)!: a'
    ])('is true for %s', (subject) => {
        expect(isReleaseChange(commit(subject))).toBe(true)
    })

    it.each([
        'chore(deps): bump x', 'docs: a', 'ci: a', 'test(webdriverio): a', 'chore: release v10.4.0', 'feature: a'
    ])('is false for %s', (subject) => {
        expect(isReleaseChange(commit(subject))).toBe(false)
    })

    it('is true for a BREAKING CHANGE footer in the body', () => {
        expect(isReleaseChange(commit('refactor: a', 'text\n\nBREAKING CHANGE: the option is gone'))).toBe(true)
        expect(isReleaseChange(commit('refactor: a', 'BREAKING-CHANGE: the option is gone'))).toBe(true)
    })
})

describe('findPullRequestId', () => {
    it('reads the PR of a squash merge, a merge commit and a homu merge, like lerna-changelog', () => {
        expect(findPullRequestId('fix(x): a (#16529)')).toBe(16529)
        expect(findPullRequestId('Merge pull request #42 from user/branch')).toBe(42)
        expect(findPullRequestId('Auto merge of #7 - user:branch')).toBe(7)
    })

    it('has no PR for a direct push or a number that is not at the end', () => {
        expect(findPullRequestId('fix: a')).toBeUndefined()
        expect(findPullRequestId('fix: see #12 for details')).toBeUndefined()
    })
})

describe('findUnlabeled', () => {
    it('lists the feat and fix commits whose PR has none of the changelog labels', async () => {
        const labels: Record<number, string[]> = { 1: ['PR: Bug Fix :bug:'], 2: ['needs review'], 3: [] }
        const getLabels = vi.fn(async (pr: number) => labels[pr])
        const commits = [
            commit('fix: labeled (#1)', '', '1'.repeat(40)),
            commit('feat: other label only (#2)', '', '2'.repeat(40)),
            commit('fix: no label (#3)', '', '3'.repeat(40)),
            commit('chore(deps): no label, not a release change (#4)', '', '4'.repeat(40)),
        ]
        expect(await findUnlabeled(commits, LABELS, getLabels)).toEqual([
            { ...commits[1], pr: 2 },
            { ...commits[2], pr: 3 }
        ])
        expect(getLabels.mock.calls.map(([pr]) => pr)).toEqual([1, 2, 3])
    })

    it('matches the labels with any case, like lerna-changelog', async () => {
        const commits = [commit('fix: a (#1)')]
        expect(await findUnlabeled(commits, LABELS, async () => ['pr: bug fix :BUG:'])).toEqual([])
    })

    it('lists a feat or fix commit with no PR, because the changelog leaves it out too', async () => {
        const getLabels = vi.fn()
        const commits = [commit('fix: pushed to main')]
        expect(await findUnlabeled(commits, LABELS, getLabels)).toEqual([{ ...commits[0], pr: undefined }])
        expect(getLabels).not.toHaveBeenCalled()
    })

    it('reads the labels of a PR once when two commits name it', async () => {
        const getLabels = vi.fn(async () => [])
        const commits = [commit('fix: a (#5)', '', '1'.repeat(40)), commit('revert: fix: a (#5)', '', '2'.repeat(40))]
        expect(await findUnlabeled(commits, LABELS, getLabels)).toHaveLength(2)
        expect(getLabels).toHaveBeenCalledTimes(1)
    })
})

describe('formatUnlabeled', () => {
    it('is empty when no commit is missing', () => {
        expect(formatUnlabeled([])).toBe('')
    })

    it('is a warning block with one line per commit', () => {
        const text = formatUnlabeled([
            { ...commit('fix(eslint-plugin): a (#16529)', '', 'abcdef1234'.repeat(4)), pr: 16529 },
            { ...commit('feat: pushed to main', '', '1234567890'.repeat(4)), pr: undefined }
        ])
        expect(text).toBe([
            '> [!WARNING]',
            '> The changelog entry leaves out these commits: their PR has no changelog label.',
            '> Add a `PR: …` label to each PR, then run Prepare Release again.',
            '>',
            '> - abcdef1 fix(eslint-plugin): a (#16529)',
            '> - 1234567 feat: pushed to main (no PR)',
        ].join('\n'))
    })
})

describe('warningAnnotation', () => {
    it('is one workflow warning with one line per commit, with % and line ends escaped', () => {
        expect(warningAnnotation([
            { ...commit('fix: 100% a (#1)', '', 'abcdef1234'.repeat(4)), pr: 1 },
            { ...commit('feat: b', '', '1234567890'.repeat(4)), pr: undefined }
        ])).toBe(
            '::warning title=No changelog label::The changelog entry leaves out these commits: their PR has no changelog label.' +
            '%0Aabcdef1 fix: 100%25 a (#1)%0A1234567 feat: b (no PR)'
        )
    })

    it('is empty when no commit is missing', () => {
        expect(warningAnnotation([])).toBe('')
    })
})
