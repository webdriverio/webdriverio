#!/usr/bin/env node
/**
 * usage: notes.cli.ts <version> <outFile>
 * Writes to a file, not to stdout: pnpm also writes its own lines to stdout.
 */
import fs from 'node:fs'
import path from 'node:path'
import { getRootDir } from '@wdio/repo-utils'
import { readReleaseNotes } from './notes.js'

const [version, outFile] = process.argv.slice(2)
if (!version || !outFile) {
    throw new Error('usage: notes.cli.ts <version> <outFile>')
}
const changelog = fs.readFileSync(path.join(getRootDir(), 'CHANGELOG.md'), 'utf8')
fs.writeFileSync(path.resolve(outFile), readReleaseNotes(changelog, version) + '\n')
