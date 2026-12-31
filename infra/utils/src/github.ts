import fs from 'node:fs/promises'
import path from 'node:path'

import { getRootDir } from './helpers.js'

const githubReadme = '/README.md'
const githubHost = 'https://github.com/'
const githubRawHost = 'https://raw.githubusercontent.com/'

/**
 * The name of the environment variable that maps GitHub repos to local
 * checkouts, to read docs that are not pushed yet:
 *
 *     DOCS_LOCAL_REPOS="webdriverio/driver=../driver,webdriverio/desktop-mobile=../desktop-mobile"
 *
 * A folder is relative to the root of this repo. A file of a repo in the
 * map is read from its folder, whatever the branch or the commit.
 */
export const LOCAL_REPOS_ENV = 'DOCS_LOCAL_REPOS'

/**
 * The local checkouts of `DOCS_LOCAL_REPOS`: the folder per `owner/repo`.
 * @throws for an entry that is not `owner/repo=folder`
 */
export function getLocalRepos (value = process.env[LOCAL_REPOS_ENV], rootDir = getRootDir()): Record<string, string> {
    const repos: Record<string, string> = {}
    for (const entry of (value ?? '').split(',').map((entry) => entry.trim()).filter(Boolean)) {
        const [repo, folder] = entry.split('=').map((part) => part.trim())
        if (!/^[\w.-]+\/[\w.-]+$/.test(repo ?? '') || !folder) {
            throw new Error(`${LOCAL_REPOS_ENV} has the entry "${entry}", which is not "owner/repo=folder"`)
        }
        repos[repo.toLowerCase()] = path.resolve(rootDir, folder)
    }
    return repos
}

/**
 * the `owner/repo` of a GitHub url (github.com or raw.githubusercontent.com)
 */
function repoOf (githubUrl: string) {
    const [owner, repo] = githubUrl.replace(githubHost, '').replace(githubRawHost, '').split('/')
    return `${owner}/${repo}`.toLowerCase()
}

/**
 * Download a file from GitHub (defaults to README.md), or read it from the
 * local checkout of its repo when `DOCS_LOCAL_REPOS` has one.
 * @param {string}              githubUrl   github url to project
 * @param {string}              location    file location in repo
 * @return {Promise<string>}                file content
 */
export async function downloadFromGitHub(githubUrl: string, branch: string, location = githubReadme) {
    const localRepo = getLocalRepos()[repoOf(githubUrl)]
    if (localRepo) {
        const file = path.join(localRepo, location)
        console.log(`Reading: ${file}`)
        return fs.readFile(file, 'utf8')
    }
    const url = `${githubUrl}/${branch}/${location}`.replace(githubHost, githubRawHost)
    console.log(`Downloading: ${url}`)
    const res = await fetch(url)
    return await res.text()
}
