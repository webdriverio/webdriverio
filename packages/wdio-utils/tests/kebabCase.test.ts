import { describe, it, expect } from 'vitest'

import { kebabCase } from '../src/utils.js'

describe('kebabCase', () => {
    it('transforms strings into kebab case', () => {
        expect(kebabCase('port')).toBe('port')
        expect(kebabCase('logLevel')).toBe('log-level')
        expect(kebabCase('log-level')).toBe('log-level')
        expect(kebabCase('log_level')).toBe('log-level')
        expect(kebabCase('log level')).toBe('log-level')
        expect(kebabCase('LogLevel')).toBe('log-level')
        expect(kebabCase('webkitDebugProxyPort')).toBe('webkit-debug-proxy-port')
        expect(kebabCase('XMLHttpRequest')).toBe('xml-http-request')
        expect(kebabCase('foo2Bar')).toBe('foo2-bar')
        expect(kebabCase('--fooBar--')).toBe('foo-bar')
    })
})
