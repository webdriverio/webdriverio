import { describe, it, expect } from 'vitest'

import { tokenize } from '../../../website/api/_docs.js'

describe('tokenize', () => {
    it('finds a camelCase command by its words', () => {
        expect(tokenize('saveScreenshot')).toEqual(['savescreenshot', 'save', 'screenshot'])
        expect(tokenize('waitForDisplayed')).toEqual(['waitfordisplay', 'wait', 'display'])
    })

    it('finds a $ command by its name', () => {
        expect(tokenize('shadow$$')).toEqual(['shadow$$', 'shadow'])
        expect(tokenize('$$')).toEqual(['$$'])
    })

    it('keeps names whose capitals do not start a word whole', () => {
        expect(tokenize('getHTML WebdriverIO')).toEqual(['gethtml'])
    })

    it('keeps identifiers whole when asked to, as for titles', () => {
        expect(tokenize('saveScreenshot', false)).toEqual(['savescreenshot'])
        expect(tokenize('shadow$', false)).toEqual(['shadow$'])
    })

    it('lowercases, drops stopwords and stems plain words', () => {
        expect(tokenize('How to run the Tests')).toEqual(['run', 'test'])
    })
})
