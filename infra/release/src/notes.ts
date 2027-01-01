/**
 * NPM Publish: the GitHub release body is the CHANGELOG.md entry that the version PR showed.
 */
export function readReleaseNotes(changelog: string, version: string) {
    const start = changelog.indexOf(`\n## v${version} `)
    if (start === -1) {
        // same body as the old changelog hook for a version with no entry
        return 'No updates!'
    }
    const end = changelog.indexOf('\n## v', start + 1)
    return changelog.slice(start + 1, end === -1 ? undefined : end).trim()
}
