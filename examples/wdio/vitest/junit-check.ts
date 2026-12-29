import { existsSync, readFileSync, rmSync } from 'node:fs'

export function removeJunit (file: string) {
    rmSync(file, { force: true })
}

export function checkJunit (file: string, expectedTestcases: string[]) {
    const xml = existsSync(file) ? readFileSync(file, 'utf-8') : ''
    const summary = xml.match(/<testsuites [^>]*>/)?.[0] ?? ''
    const errors: string[] = []
    if (!/ failures="0"/.test(summary) || !/ errors="0"/.test(summary)) {
        errors.push(`no clean testsuites summary in ${file}: ${summary || 'missing'}`)
    }
    const testcaseCount = xml.match(/<testcase\b/g)?.length ?? 0
    if (testcaseCount !== expectedTestcases.length) {
        errors.push(`expected ${expectedTestcases.length} testcases, found ${testcaseCount} in ${file}`)
    }
    for (const name of expectedTestcases) {
        if (!xml.includes(`name="${name.replaceAll('>', '&gt;')}"`)) {
            errors.push(`missing testcase: ${name}`)
        }
    }
    if (errors.length) {
        throw new Error(`Vitest junit check failed:\n  - ${errors.join('\n  - ')}`)
    }
    console.log(`Vitest junit check passed: ${expectedTestcases.length} testcases in ${file}`)
}
