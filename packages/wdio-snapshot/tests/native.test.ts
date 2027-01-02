import fs from 'node:fs'
import path from 'node:path'
import { describe, it, expect } from 'vitest'

import { parseNativeSource, scopeNativeTree } from '../src/native.js'
import { formatSnapshot } from '../src/format.js'
import { attachSelectors } from '../src/selectors.js'
import { uiSelectorLiteral } from '../src/nativeSelectors.js'

const fixture = (name: string) => fs.readFileSync(path.join(__dirname, '__fixtures__', 'pagesource', name), 'utf-8')

function text (name: string, platform: 'android' | 'ios' | 'mac' | 'windows', opts: { all?: boolean, interactive?: boolean, boxes?: boolean } = {}) {
    const parsed = parseNativeSource(fixture(name), platform, { all: opts.all })
    return formatSnapshot(parsed.tree, opts)
}

describe('native snapshots', () => {
    it('maps an Android page source', () => {
        expect(text('android.xml', 'android')).toBe([
            '- document',
            '  - group',
            '    - text "Hello"',
            '    - button "save" [ref=e1]',
            '    - textbox "Email" [ref=e2]',
            '    - checkbox "Agree" [ref=e3] [checked]',
            '    - scrollview'
        ].join('\n'))
        expect(text('android.xml', 'android', { interactive: true })).toContain('button "save" [ref=e1]')
        expect(text('android.xml', 'android', { interactive: true })).not.toContain('text "Hello"')
        expect(text('android.xml', 'android', { boxes: true })).toContain('[box=0,40,200,40]')
        expect(text('android.xml', 'android', { all: true })).toContain('text "Hidden"')
    })

    it('maps an iOS page source', () => {
        expect(text('ios.xml', 'ios')).toBe([
            '- document',
            '  - application "Fixture"',
            '    - button "Save" [ref=e1]',
            '    - textbox "Email" [ref=e2]'
        ].join('\n'))
        expect(text('ios.xml', 'ios', { boxes: true })).toContain('[box=0,40,80,40]')
        expect(text('ios.xml', 'ios', { all: true })).toContain('[hidden]')
    })

    it('keeps a visible menu under a hidden window', () => {
        const parsed = parseNativeSource(`<AppiumAUT>
  <XCUIElementTypeApplication type="XCUIElementTypeApplication" name="App" visible="true" accessible="false" x="0" y="0" width="393" height="852">
    <XCUIElementTypeWindow type="XCUIElementTypeWindow" visible="false" accessible="false" x="0" y="0" width="393" height="852">
      <XCUIElementTypeOther type="XCUIElementTypeOther" visible="false" accessible="false" x="0" y="0" width="393" height="852">
        <XCUIElementTypeOther type="XCUIElementTypeOther" visible="true" accessible="false" x="16" y="161" width="255" height="48">
          <XCUIElementTypeCollectionView type="XCUIElementTypeCollectionView" visible="true" accessible="false" x="16" y="161" width="255" height="48">
            <XCUIElementTypeMenuItem type="XCUIElementTypeMenuItem" name="Select All" label="Select All" visible="true" accessible="true" x="91" y="161" width="97" height="48"/>
            <XCUIElementTypeMenuItem type="XCUIElementTypeMenuItem" name="AutoFill" label="AutoFill" visible="true" accessible="true" x="187" y="161" width="84" height="48"/>
          </XCUIElementTypeCollectionView>
        </XCUIElementTypeOther>
      </XCUIElementTypeOther>
    </XCUIElementTypeWindow>
  </XCUIElementTypeApplication>
</AppiumAUT>`, 'ios')
        expect(formatSnapshot(parsed.tree, {})).toBe([
            '- document',
            '  - application "App"',
            '    - group',
            '      - list',
            '        - menuitem "Select All" [ref=e1]',
            '        - menuitem "AutoFill" [ref=e2]'
        ].join('\n'))
    })

    it('prunes a hidden subtree that has no visible descendant', () => {
        const parsed = parseNativeSource(`<AppiumAUT>
  <XCUIElementTypeApplication type="XCUIElementTypeApplication" name="App" visible="true" accessible="false" x="0" y="0" width="393" height="852">
    <XCUIElementTypeWindow type="XCUIElementTypeWindow" visible="false" accessible="false" x="0" y="0" width="393" height="852">
      <XCUIElementTypeButton type="XCUIElementTypeButton" name="Ghost" visible="false" accessible="true" x="0" y="0" width="50" height="50"/>
      <XCUIElementTypeOther type="XCUIElementTypeOther" visible="false" accessible="false" x="0" y="0" width="393" height="852">
        <XCUIElementTypeButton type="XCUIElementTypeButton" name="Inner" visible="false" accessible="true" x="0" y="0" width="50" height="50"/>
      </XCUIElementTypeOther>
    </XCUIElementTypeWindow>
    <XCUIElementTypeButton type="XCUIElementTypeButton" name="Save" visible="true" accessible="true" x="0" y="100" width="80" height="40"/>
  </XCUIElementTypeApplication>
</AppiumAUT>`, 'ios')
        expect(formatSnapshot(parsed.tree, {})).toBe([
            '- document',
            '  - application "App"',
            '    - button "Save" [ref=e1]'
        ].join('\n'))
    })

    it('maps a Mac2 page source', () => {
        expect(text('mac2.xml', 'mac')).toBe([
            '- document',
            '  - application "TextEdit"',
            '    - button "Bold" [ref=e1]'
        ].join('\n'))
    })

    it('maps a Windows page source', () => {
        expect(text('windows.xml', 'windows')).toBe([
            '- window "Fixture"',
            '  - button "Save" [ref=e1]',
            '  - textbox "Email" [ref=e2] [disabled]'
        ].join('\n'))
        expect(text('windows.xml', 'windows', { boxes: true })).toContain('[box=10,10,80,30]')
    })

    it('keeps only the candidates that one element has, and an indexed selector when none is left', () => {
        const xml = `<hierarchy>
  <android.widget.Button text="One" content-desc="go" clickable="true" displayed="true" bounds="[0,0][10,10]" resource-id="com.example:id/one" />
  <android.widget.Button text="Two" content-desc="go" clickable="true" displayed="true" bounds="[0,20][10,30]" />
  <android.widget.Button content-desc="go" clickable="true" displayed="true" bounds="[0,40][10,50]" />
</hierarchy>`
        const { refs } = parseNativeSource(xml, 'android')
        expect(refs.map((ref) => ref.candidates[0].selector)).toEqual([
            'id=com.example:id/one',
            'android=new UiSelector().text("Two")',
            'android=new UiSelector().description("go").instance(2)'
        ])
        expect(refs.every((ref) => !ref.candidates.some((candidate) => candidate.selector === '~go'))).toBe(true)
    })

    it('matches a package-less Android resource id by its raw attribute', () => {
        const parsed = parseNativeSource(`<hierarchy>
  <android.widget.EditText text="Select an item..." focusable="true" displayed="true" bounds="[0,0][10,10]" resource-id="text_input" />
</hierarchy>`, 'android')
        attachSelectors(parsed.tree, parsed.refs)
        expect(parsed.tree.children?.[0].selector).toBe('android=new UiSelector().resourceId("text_input")')
    })

    it('gives two controls that share an accessibility id distinct indexed selectors', () => {
        const android = parseNativeSource(`<hierarchy>
  <android.widget.Button content-desc="go" clickable="true" displayed="true" bounds="[0,0][10,10]" />
  <android.widget.Button content-desc="go" clickable="true" displayed="true" bounds="[0,20][10,30]" />
</hierarchy>`, 'android')
        const ios = parseNativeSource(`<AppiumAUT>
  <XCUIElementTypeButton type="XCUIElementTypeButton" name="go" visible="true" x="0" y="0" width="10" height="10" />
  <XCUIElementTypeButton type="XCUIElementTypeButton" name="go" visible="true" x="0" y="20" width="10" height="10" />
</AppiumAUT>`, 'ios')
        const selectors = (refs: { candidates: { selector: string }[] }[]) => refs.map((ref) => ref.candidates.map((candidate) => candidate.selector))
        expect(selectors(android.refs)).toEqual([
            ['android=new UiSelector().description("go").instance(0)'],
            ['android=new UiSelector().description("go").instance(1)']
        ])
        expect(selectors(ios.refs)).toEqual([
            ['(//XCUIElementTypeButton[@name="go"])[1]'],
            ['(//XCUIElementTypeButton[@name="go"])[2]']
        ])
    })

    it('numbers indexed selectors in document order across hidden nodes', () => {
        const android = parseNativeSource(`<hierarchy>
  <android.widget.TextView text="x" displayed="false" bounds="[0,0][0,0]" />
  <android.widget.Button text="x" clickable="true" displayed="true" bounds="[0,0][10,10]" />
  <android.widget.Button text="x" clickable="true" displayed="true" bounds="[0,20][10,30]" />
</hierarchy>`, 'android')
        expect(android.refs.map((ref) => ref.candidates[0].selector)).toEqual([
            'android=new UiSelector().text("x").instance(1)',
            'android=new UiSelector().text("x").instance(2)'
        ])
        const ios = parseNativeSource(`<AppiumAUT>
  <XCUIElementTypeButton type="XCUIElementTypeButton" visible="true" x="0" y="0" width="10" height="10" />
  <XCUIElementTypeButton type="XCUIElementTypeButton" visible="false" x="0" y="0" width="0" height="0" />
  <XCUIElementTypeButton type="XCUIElementTypeButton" visible="true" x="0" y="20" width="10" height="10" />
</AppiumAUT>`, 'ios')
        expect(ios.refs.map((ref) => ref.candidates[0].selector)).toEqual(['(//XCUIElementTypeButton)[1]', '(//XCUIElementTypeButton)[3]'])
    })

    it('counts an indexed selector across every node it matches, whatever those nodes prefer', () => {
        const android = parseNativeSource(`<hierarchy>
  <android.widget.Button text="x" content-desc="a" clickable="true" displayed="true" bounds="[0,0][10,10]" />
  <android.widget.Button text="x" clickable="true" displayed="true" bounds="[0,20][10,30]" />
  <android.widget.Button text="x" clickable="true" displayed="true" bounds="[0,40][10,50]" />
</hierarchy>`, 'android')
        expect(android.refs.map((ref) => ref.candidates[0].selector)).toEqual([
            '~a',
            'android=new UiSelector().text("x").instance(1)',
            'android=new UiSelector().text("x").instance(2)'
        ])
        const ios = parseNativeSource(`<AppiumAUT>
  <XCUIElementTypeButton type="XCUIElementTypeButton" name="a" label="x" visible="true" x="0" y="0" width="10" height="10" />
  <XCUIElementTypeButton type="XCUIElementTypeButton" label="x" visible="true" x="0" y="20" width="10" height="10" />
  <XCUIElementTypeButton type="XCUIElementTypeButton" label="x" visible="true" x="0" y="40" width="10" height="10" />
</AppiumAUT>`, 'ios')
        expect(ios.refs.map((ref) => ref.candidates.at(-1)!.selector)).toEqual([
            '~a',
            '(//XCUIElementTypeButton[@label="x"])[2]',
            '(//XCUIElementTypeButton[@label="x"])[3]'
        ])
    })

    it('does not treat a bare tag selector as unique when a named sibling of the same tag also matches it', () => {
        const android = parseNativeSource(`<hierarchy>
  <android.widget.Button clickable="true" displayed="true" bounds="[0,0][10,10]" />
  <android.widget.Button text="Save" clickable="true" displayed="true" bounds="[0,20][10,30]" />
</hierarchy>`, 'android')
        expect(android.refs.map((ref) => ref.candidates.map((candidate) => candidate.selector))).toEqual([
            ['(//android.widget.Button)[1]'],
            ['android=new UiSelector().text("Save")', '//android.widget.Button[@text="Save"]']
        ])
        const ios = parseNativeSource(`<AppiumAUT>
  <XCUIElementTypeButton type="XCUIElementTypeButton" visible="true" x="0" y="0" width="10" height="10" />
  <XCUIElementTypeButton type="XCUIElementTypeButton" name="Save" visible="true" x="0" y="20" width="10" height="10" />
</AppiumAUT>`, 'ios')
        expect(ios.refs[0].candidates.map((candidate) => candidate.selector)).toEqual(['(//XCUIElementTypeButton)[1]'])
    })

    it('reads the resource id from a UiSelector in either quote style without backtracking', () => {
        const located = (selector: string) => [{
            node: { role: 'button', ref: 'e1' },
            candidates: [selector],
            matches: [],
            fallback: ''
        }]
        const tree = { role: 'document' }
        const scope = (candidate: string, scoped: string) => scopeNativeTree(tree, located(candidate), scoped).children?.length
        expect(scope('android=new UiSelector().resourceId("com.example:id/save")', 'id=save')).toBe(1)
        expect(scope('android=new UiSelector().resourceId(\'com.example:id/save\')', 'id=save')).toBe(1)
        const adversarial = 'resourceId("' + 'a'.repeat(50000)
        const start = performance.now()
        expect(() => scope(adversarial, 'id=save')).toThrow()
        expect(performance.now() - start).toBeLessThan(50)
    })

    it('prefers an exact resource id over a suffix match for a legacy id= scope', () => {
        const { tree, located } = parseNativeSource(`<hierarchy>
  <android.widget.EditText resource-id="text_input" text="Bare" clickable="true" displayed="true" bounds="[0,0][10,10]" />
  <android.widget.EditText resource-id="com.example:id/text_input" text="Packaged" clickable="true" displayed="true" bounds="[0,20][10,30]" />
</hierarchy>`, 'android')
        const output = formatSnapshot(scopeNativeTree(tree, located, 'id=text_input'))
        expect(output).toContain('Bare')
        expect(output).not.toContain('Packaged')
    })

    it('decodes escaped characters in a UiSelector resource id', () => {
        const scope = (id: string) => scopeNativeTree({ role: 'document' }, [{
            node: { role: 'button', ref: 'e1' },
            candidates: [`android=new UiSelector().resourceId(${uiSelectorLiteral(id)})`],
            matches: [],
            fallback: ''
        }], `id=${id}`).children
        expect(scope('say "hi" \\ there')).toHaveLength(1)
        expect(scope('a\\"b')).toHaveLength(1)
        const start = performance.now()
        expect(() => scopeNativeTree({ role: 'document' }, [], 'android=new UiSelector().resourceId("' + '\\"'.repeat(25000))).toThrow()
        expect(performance.now() - start).toBeLessThan(50)
    })

    it('resolves a hand-typed UiSelector scope with a literal backslash', () => {
        const { tree, located } = parseNativeSource(`<hierarchy>
  <android.widget.Button resource-id="a\\qb" clickable="true" displayed="true" bounds="[0,0][10,10]" />
</hierarchy>`, 'android')
        const scoped = scopeNativeTree(tree, located, 'android=new UiSelector().resourceId("a\\qb")')
        expect(scoped.children).toHaveLength(1)
    })

    it('keeps the unique resource-id candidate for an id containing a backslash', () => {
        const { refs } = parseNativeSource(`<hierarchy>
  <android.widget.Button resource-id="a\\b" clickable="true" displayed="true" bounds="[0,0][10,10]" />
  <android.widget.Button resource-id="com.example:id/other" clickable="true" displayed="true" bounds="[0,20][10,30]" />
</hierarchy>`, 'android')
        expect(refs[0].candidates[0].kind).toBe('resource-id')
    })

    it('scopes to the indexed selector printed for a ref', () => {
        const { tree, located, refs } = parseNativeSource(`<hierarchy>
  <android.widget.Button content-desc="go" clickable="true" displayed="true" bounds="[0,0][10,10]" />
  <android.widget.Button content-desc="go" clickable="true" displayed="true" bounds="[0,20][10,30]" />
</hierarchy>`, 'android')
        const selector = refs[1].candidates[0].selector
        expect(selector).toBe('android=new UiSelector().description("go").instance(1)')
        expect(scopeNativeTree(tree, located, selector).children).toEqual([located[1].node])
    })

    it('tags every candidate with its kind', () => {
        const android = parseNativeSource(fixture('android.xml'), 'android').refs[0]
        expect(android.candidates.map((candidate) => candidate.kind)).toEqual(['accessibility-id', 'resource-id', 'uiautomator', 'xpath', 'xpath'])
        const ios = parseNativeSource(fixture('ios.xml'), 'ios').refs[0]
        expect(ios.candidates.map((candidate) => candidate.kind)).toEqual(['accessibility-id', 'predicate', 'class-chain'])
        const refs = [android, ios, ...parseNativeSource(fixture('windows.xml'), 'windows').refs, ...parseNativeSource(fixture('mac2.xml'), 'mac').refs]
        const kinds = new Set(['accessibility-id', 'resource-id', 'predicate', 'class-chain', 'uiautomator', 'xpath', 'tag', 'indexed'])
        expect(refs.flatMap((ref) => ref.candidates).every((candidate) => kinds.has(candidate.kind))).toBe(true)
    })

    it('maps Android classes to roles', () => {
        expect(text('android-roles.xml', 'android')).toBe([
            '- document',
            '  - group',
            '    - button "Back" [ref=e1]',
            '    - textbox "City" [ref=e2]',
            '    - combobox "Country" [ref=e3]',
            '    - switch "Wifi" [ref=e4]',
            '    - slider "Volume" [ref=e5]',
            '    - progressbar',
            '    - img "Logo"',
            '    - text "Remember"',
            '    - list',
            '    - webview',
            '    - button "Tap" [ref=e6]'
        ].join('\n'))
    })

    it('maps iOS types to roles', () => {
        expect(text('ios-roles.xml', 'ios')).toBe([
            '- document',
            '  - application "Roles"',
            '    - link "Docs" [ref=e1]',
            '    - searchbox "Search" [ref=e2]',
            '    - slider "Volume" [ref=e3]',
            '    - combobox "Mode" [ref=e4]',
            '    - img "Star" [ref=e5]',
            '    - switch "Wifi" [ref=e6] [checked]',
            '    - listitem "Row" [ref=e7]',
            '    - combobox "When" [ref=e8]'
        ].join('\n'))
    })
})

describe('native snapshots of awkward page sources', () => {
    it('keeps the name of a control whose text or description contains >', () => {
        expect(text('android-gt.xml', 'android')).toBe([
            '- document',
            '  - group',
            '    - button "next > page" [ref=e1]',
            '    - textbox "a > b" [ref=e2]',
            '    - text "Total > 0"'
        ].join('\n'))
    })

    it('emits UiSelector text and description selectors with a single backslash', () => {
        const parsed = parseNativeSource(`<hierarchy>
  <android.widget.EditText text="C:\\path" focusable="true" displayed="true" bounds="[0,0][10,10]" />
</hierarchy>`, 'android')
        const selectors = parsed.refs[0].candidates.map((candidate) => candidate.selector)
        expect(selectors).toContain('android=new UiSelector().text("C:\\path")')
        expect(parsed.located[0].matches).toContain('android=new UiSelector().text("C:\\path")')
    })

    it('counts a twin inside a hidden container towards the visible candidate', () => {
        // a visible element and a hidden container holding a twin of it share
        // the same resource id: the selector matches two elements, so the
        // visible one must not keep a unique candidate
        const xml = `<hierarchy>
  <android.widget.Button resource-id="com.app:id/save" clickable="true" displayed="true" bounds="[0,0][100,40]" />
  <android.view.ViewGroup displayed="false" bounds="[0,0][0,0]">
    <android.widget.Button resource-id="com.app:id/save" clickable="true" displayed="true" bounds="[0,0][0,0]" />
  </android.view.ViewGroup>
</hierarchy>`
        const { refs } = parseNativeSource(xml, 'android')
        expect(refs[0].candidates[0].kind).toBe('indexed')
        expect(refs[0].candidates[0].selector).toBe('android=new UiSelector().resourceId("com.app:id/save").instance(0)')
    })

    it('does not count a hidden twin towards a unique candidate', () => {
        const xml = `<hierarchy>
  <android.widget.Button resource-id="com.app:id/save" clickable="true" displayed="true" bounds="[0,0][100,40]" />
  <android.widget.Button resource-id="com.app:id/save" clickable="true" displayed="false" bounds="[0,0][0,0]" />
</hierarchy>`
        const { refs } = parseNativeSource(xml, 'android')
        expect(refs[0].candidates[0].kind).toBe('indexed')
        expect(refs[0].candidates[0].selector).toBe('android=new UiSelector().resourceId("com.app:id/save").instance(0)')
    })

    it('keeps a Windows name that contains > and quotes the XPath literal right', () => {
        const parsed = parseNativeSource(`<Window>
  <Button Name="Next >" IsEnabled="True" BoundingRectangle="0,0,80,30" />
  <Edit Name='a > "b"' IsEnabled="True" BoundingRectangle="0,30,80,30" />
</Window>`, 'windows')
        expect(parsed.refs[0].name).toBe('Next >')
        expect(parsed.refs[1].name).toBe('a > "b"')
        expect(parsed.refs[1].candidates.map((candidate) => candidate.selector)).toContain(
            "//Edit[@Name='a > \"b\"']"
        )
    })

    it('quotes an iOS name with a quote in the predicate and the xpath candidate', () => {
        const parsed = parseNativeSource(`<AppiumAUT>
  <XCUIElementTypeButton type="XCUIElementTypeButton" name='say "hi"' label='say "hi"' visible="true" x="0" y="0" width="10" height="10" />
</AppiumAUT>`, 'ios')
        const selectors = parsed.refs[0].candidates.map((candidate) => candidate.selector)
        expect(selectors).toContain('-ios predicate string:name == "say \\"hi\\""')
        expect(parsed.located[0].matches).toContain("//XCUIElementTypeButton[@name='say \"hi\"']")
    })

    it('emits a Windows indexed xpath that keeps counting hidden controls', () => {
        const parsed = parseNativeSource(`<Window>
  <Button Name="Save" IsEnabled="True" BoundingRectangle="0,0,80,30" />
  <Button Name="Save" IsEnabled="False" BoundingRectangle="0,0,0,0" />
  <Button Name="Save" IsEnabled="True" BoundingRectangle="0,30,80,30" />
</Window>`, 'windows')
        expect(parsed.refs.map((ref) => ref.candidates[0].selector)).toEqual([
            '(//Button[@Name="Save"])[1]',
            '(//Button[@Name="Save"])[3]'
        ])
    })

    it('never gives a Windows control a Name selector when it only has an AutomationId', () => {
        const parsed = parseNativeSource('<Window><Button AutomationId="save"/><Button Name="save"/></Window>', 'windows')
        expect(parsed.refs.map((ref) => ref.candidates)).toEqual([
            [{ kind: 'accessibility-id', selector: '~save' }],
            [{ kind: 'xpath', selector: '//Button[@Name="save"]' }]
        ])
        const alone = parseNativeSource('<Window><Button AutomationId="save"/></Window>', 'windows')
        expect(alone.refs[0].name).toBe('save')
        expect(alone.refs[0].candidates).toEqual([{ kind: 'accessibility-id', selector: '~save' }])
    })

    it('does not count a hidden twin of a text selector either', () => {
        const xml = `<hierarchy>
  <android.widget.Button text="Go" clickable="true" displayed="true" bounds="[0,0][100,40]" />
  <android.widget.Button text="Go" clickable="true" displayed="false" bounds="[0,0][0,0]" />
</hierarchy>`
        const { refs } = parseNativeSource(xml, 'android')
        expect(refs[0].candidates[0].kind).toBe('indexed')
    })
})
