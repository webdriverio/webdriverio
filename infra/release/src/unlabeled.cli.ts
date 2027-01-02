#!/usr/bin/env node
/**
 * usage: unlabeled.cli.ts <outFile>
 * Lists the feat, fix and breaking commits since the last tag whose PR has no changelog label.
 * Writes the version PR warning to a file (empty when none is missing) and prints a workflow warning.
 */
import fs from 'node:fs'
import path from 'node:path'
import { execFileSync } from 'node:child_process'
import { Octokit } from '@octokit/rest'
import { getRootDir } from '@wdio/repo-utils'
import { parseGitLog, findUnlabeled, formatUnlabeled, warningAnnotation } from './unlabeled.js'

const [outFile] = process.argv.slice(2)
const auth = process.env.GITHUB_AUTH
if (!outFile || !auth) {
    throw new Error('usage: GITHUB_AUTH=<token> unlabeled.cli.ts <outFile>')
}

const rootDir = getRootDir()
const { repo, labels } = JSON.parse(fs.readFileSync(path.join(rootDir, 'lerna.json'), 'utf8')).changelog
const [owner, name] = repo.split('/')
const git = (...args: string[]) => execFileSync('git', args, { cwd: rootDir, encoding: 'utf8' })

// The same first tag as the changelog entry (changelog.ts).
const from = git('describe', '--abbrev=0', '--tags').trim()
const commits = parseGitLog(git('log', '--format=%H%x1f%s%x1f%b%x1e', `${from}..HEAD`))

const api = new Octokit({ auth })
const unlabeled = await findUnlabeled(commits, Object.keys(labels), async (pr) => {
    const { data } = await api.issues.get({ owner, repo: name, issue_number: pr })
    return data.labels.map((label) => typeof label === 'string' ? label : label.name ?? '')
})

fs.writeFileSync(path.resolve(outFile), formatUnlabeled(unlabeled) + '\n')
if (unlabeled.length > 0) {
    console.log(warningAnnotation(unlabeled))
} else {
    console.log(`Every feat and fix commit since ${from} has a changelog label.`)
}
