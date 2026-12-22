import { describe, expect, it } from 'vitest'

import { parseXml } from '../src/xml.js'

describe('Appium page source', () => {
    it('ends a tag only outside quoted attributes', () => {
        const root = parseXml('<hierarchy><node text = "Next > page" label=\'a /> b\' index="0"/><next/></hierarchy>')
        expect(root.children.map((node) => node.name)).toEqual(['node', 'next'])
        expect(root.children[0].attrs).toEqual({ text: 'Next > page', label: 'a /> b', index: '0' })
    })

    it('keeps complete siblings when the last tag is truncated', () => {
        const attributes = ' text="value"'.repeat(64)
        const root = parseXml(`<hierarchy><first/><node${attributes} label="unfinished`)
        expect(root.children.map((node) => node.name)).toEqual(['first'])
    })

    it('skips markup inside CDATA, comments and processing instructions in source order', () => {
        const root = parseXml(`<hierarchy>
            <![CDATA[<fake/><!--]]><first/><!-- <fake/> -->
            <?test <fake/> ?><second/>
            <!-- <![CDATA[ --><third/><!-- ]]> -->
        </hierarchy>`)
        expect(root.children.map((node) => node.name)).toEqual(['first', 'second', 'third'])
    })

    it('leaves out-of-range references intact and keeps decoding the rest of the label', () => {
        const node = parseXml('<node text="&#x110000; &#99999999999; &#x1f34e; &amp; &#62;"/>')
        expect(node.attrs.text).toBe('&#x110000; &#99999999999; 🍎 & >')
    })
})
