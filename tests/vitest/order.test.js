import { appendFileSync } from 'node:fs'
import path from 'node:path'
import { inject } from 'vitest'

for (const name of ['alpha', 'bravo', 'charlie', 'delta', 'echo']) {
    test(name, () => {
        appendFileSync(path.join(inject('wdioArgs').outputDir, 'order.log'), `${name}\n`)
    })
}
