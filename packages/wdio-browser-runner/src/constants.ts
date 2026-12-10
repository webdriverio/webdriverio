import type { Environment } from './types.js'
import type { ReportOptions } from 'istanbul-reports'

export const SESSIONS = new Map<string, Environment>()
export const WDIO_EVENT_NAME = 'wdio:workerMessage'

export const EVENTS = {
    'suite': 'suite:start',
    'suite end': 'suite:end',
    'test': 'test:start',
    'test end': 'test:end',
    'hook': 'hook:start',
    'hook end': 'hook:end',
    'pass': 'test:pass',
    'fail': 'test:fail',
    'retry': 'test:retry',
    'pending': 'test:pending'
} as const

/**
 * The WebdriverIO logo (https://webdriver.io/img/favicon.png, 32x32) inlined, so the
 * test page makes no request for it. A favicon that fails to load logs a severe
 * browser error, and the runner fails the spec for any severe error logged before
 * its tests start. Without a favicon link, Chrome requests `/favicon.ico` from the
 * Vite server instead, which answers 404 and fails the spec the same way.
 */
export const FAVICON = 'data:image/png;base64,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'

export const FRAMEWORK_SUPPORT_ERROR = 'Currently only "mocha" is supported as framework when using @wdio/browser-runner.'

export const DEFAULT_INCLUDE = ['**']
export const DEFAULT_FILE_EXTENSIONS = ['.js', '.cjs', '.mjs', '.ts', '.mts', '.cts', '.tsx', '.jsx', '.vue', '.svelte', '.html']
export const DEFAULT_REPORTS_DIRECTORY = 'coverage'
export const DEFAULT_AUTOMOCK = true
export const DEFAULT_MOCK_DIRECTORY = '__mocks__'
export const SUMMARY_REPORTER = 'json-summary'
export const COVERAGE_FACTORS = ['lines', 'functions', 'branches', 'statements'] as const
export const DEFAULT_COVERAGE_REPORTS: (keyof ReportOptions)[] = ['text', 'html', 'clover', SUMMARY_REPORTER]
export const GLOBAL_TRESHOLD_REPORTING = 'ERROR: Coverage for %s (%s%) does not meet global threshold (%s%)'
export const FILE_TRESHOLD_REPORTING = 'ERROR: Coverage for %s (%s%) does not meet threshold (%s%) for %s'

export const MOCHA_VARIABELS = /*css*/`:root {
    --mocha-color: #000;
    --mocha-bg-color: #fff;
    --mocha-pass-icon-color: #00d6b2;
    --mocha-pass-color: #fff;
    --mocha-pass-shadow-color: rgba(0, 0, 0, .2);
    --mocha-pass-mediump-color: #c09853;
    --mocha-pass-slow-color: #b94a48;
    --mocha-test-pending-color: #0b97c4;
    --mocha-test-pending-icon-color: #0b97c4;
    --mocha-test-fail-color: #c00;
    --mocha-test-fail-icon-color: #c00;
    --mocha-test-fail-pre-color: #000;
    --mocha-test-fail-pre-error-color: #c00;
    --mocha-test-html-error-color: #000;
    --mocha-box-shadow-color: #eee;
    --mocha-box-bottom-color: #ddd;
    --mocha-test-replay-color: #000;
    --mocha-test-replay-bg-color: #eee;
    --mocha-stats-color: #888;
    --mocha-stats-em-color: #000;
    --mocha-stats-hover-color: #eee;
    --mocha-error-color: #c00;

    --mocha-code-comment: #ddd;
    --mocha-code-init: #2f6fad;
    --mocha-code-string: #5890ad;
    --mocha-code-keyword: #8a6343;
    --mocha-code-number: #2f6fad;
}

@media (prefers-color-scheme: dark) {
    :root {
        --mocha-color: #fff;
        --mocha-bg-color: #222;
        --mocha-pass-icon-color: #00d6b2;
        --mocha-pass-color: #222;
        --mocha-pass-shadow-color: rgba(255, 255, 255, .2);
        --mocha-pass-mediump-color: #f1be67;
        --mocha-pass-slow-color: #f49896;
        --mocha-test-pending-color: #0b97c4;
        --mocha-test-pending-icon-color: #0b97c4;
        --mocha-test-fail-color: #f44;
        --mocha-test-fail-icon-color: #f44;
        --mocha-test-fail-pre-color: #fff;
        --mocha-test-fail-pre-error-color: #f44;
        --mocha-test-html-error-color: #fff;
        --mocha-box-shadow-color: #444;
        --mocha-box-bottom-color: #555;
        --mocha-test-replay-color: #fff;
        --mocha-test-replay-bg-color: #444;
        --mocha-stats-color: #aaa;
        --mocha-stats-em-color: #fff;
        --mocha-stats-hover-color: #444;
        --mocha-error-color: #f44;

        --mocha-code-comment: #ddd;
        --mocha-code-init: #9cc7f1;
        --mocha-code-string: #80d4ff;
        --mocha-code-keyword: #e3a470;
        --mocha-code-number: #4ca7ff;
    }
}
`
