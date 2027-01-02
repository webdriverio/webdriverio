/**
 * Prepare Release: the feat, fix and breaking commits whose PR has no changelog label.
 * lerna-changelog leaves such a PR out of the entry with no message.
 */
export interface Commit {
    sha: string
    subject: string
    body: string
}

export interface UnlabeledCommit extends Commit {
    pr?: number
}

const INTRO = 'The changelog entry leaves out these commits: their PR has no changelog label.'

// The same commits as the "Merged after the version PR" warning of publish.yml.
const RELEASE_SUBJECT = /^(feat|fix|perf|revert)(\(.+\))?!?:|^[a-z]+(\(.+\))?!:/
const BREAKING_FOOTER = /^BREAKING[ -]CHANGE/m

/**
 * Reads `git log --format=%H%x1f%s%x1f%b%x1e`.
 */
export function parseGitLog(log: string): Commit[] {
    return log.split('\x1e').map((record) => record.replace(/^\n/, '')).filter(Boolean).map((record) => {
        const [sha, subject, body = ''] = record.split('\x1f')
        return { sha, subject, body: body.trim() }
    })
}

export function isReleaseChange({ subject, body }: Commit) {
    return RELEASE_SUBJECT.test(subject) || BREAKING_FOOTER.test(body)
}

// The same rules as lerna-changelog's find-pull-request-id.
export function findPullRequestId(subject: string) {
    const match = subject.match(/^Merge pull request #(\d+) from /)
        ?? subject.match(/\(#(\d+)\)$/)
        ?? subject.match(/^Auto merge of #(\d+) - /)
    return match ? Number(match[1]) : undefined
}

export async function findUnlabeled(
    commits: Commit[],
    changelogLabels: string[],
    getLabels: (pr: number) => Promise<string[]>
): Promise<UnlabeledCommit[]> {
    const wanted = new Set(changelogLabels.map((label) => label.toLowerCase()))
    const labelsOf = new Map<number, Promise<string[]>>()
    const unlabeled: UnlabeledCommit[] = []
    for (const commit of commits.filter(isReleaseChange)) {
        const pr = findPullRequestId(commit.subject)
        if (pr !== undefined) {
            if (!labelsOf.has(pr)) {
                labelsOf.set(pr, getLabels(pr))
            }
            const labels = await labelsOf.get(pr)!
            if (labels.some((label) => wanted.has(label.toLowerCase()))) {
                continue
            }
        }
        unlabeled.push({ ...commit, pr })
    }
    return unlabeled
}

function line({ sha, subject, pr }: UnlabeledCommit) {
    return `${sha.slice(0, 7)} ${subject}${pr === undefined ? ' (no PR)' : ''}`
}

/**
 * The warning block of the version PR body; empty when no commit is missing.
 */
export function formatUnlabeled(commits: UnlabeledCommit[]) {
    if (commits.length === 0) {
        return ''
    }
    return [
        '> [!WARNING]',
        `> ${INTRO}`,
        '> Add a `PR: …` label to each PR, then run Prepare Release again.',
        '>',
        ...commits.map((commit) => `> - ${line(commit)}`)
    ].join('\n')
}

/**
 * The same list as a workflow warning, so it also shows on the Prepare Release run.
 */
export function warningAnnotation(commits: UnlabeledCommit[]) {
    if (commits.length === 0) {
        return ''
    }
    const escape = (text: string) => text.replaceAll('%', '%25').replaceAll('\r', '%0D').replaceAll('\n', '%0A')
    return `::warning title=No changelog label::${escape([INTRO, ...commits.map(line)].join('\n'))}`
}
