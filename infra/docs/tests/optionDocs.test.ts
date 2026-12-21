import { describe, it, expect } from 'vitest'

import { formatOptionDocs } from '../src/optionDocs.js'

describe('formatOptionDocs', () => {
    it('turns a typed heading into an Option component', () => {
        const result = formatOptionDocs('## `timeout` (number, optional)\n\nHow long to wait.\n')
        expect(result).toContain('## `timeout` {#timeout-number-optional}')
        expect(result).toContain('<Option type="number" required="No">')
        expect(result).toContain('How long to wait.')
        expect(result).toContain('</Option>')
    })

    it('keeps the GitHub anchor of a heading with a union type', () => {
        const result = formatOptionDocs("### `driverProvider` ('embedded' | 'external', optional)\n\nWhich driver.\n")
        expect(result).toContain('### `driverProvider` {#driverprovider-embedded--external-optional}')
    })

    it('leaves a heading whose suffix is not a type and a required flag', () => {
        const doc = '### `webviewOptions` (Windows, external provider)\n\nWebView2 options.\n'
        expect(formatOptionDocs(doc)).toBe(doc)
    })
})
