import type { Hooks, ServiceEntry } from './Services.js'
import type { ReporterEntry } from './Reporters.js'

export type WebDriverLogTypes = 'trace' | 'debug' | 'info' | 'warn' | 'error' | 'silent'
export type Method = 'GET' | 'POST' | 'PUT' | 'PATCH' | 'HEAD' | 'DELETE' | 'OPTIONS' | 'TRACE' | 'get' | 'post' | 'put' | 'patch' | 'head' | 'delete' | 'options' | 'trace'

export interface RequestLibResponse<Body = unknown> {
    statusCode: number
    body?: Body
    rawBody?: Buffer
}

export interface ShardOptions {
    /**
     * Total number of shards
     */
    total: number
    /**
     * Shard index to start from (starts with index 1)
     */
    current: number
}

export interface SnapshotSelectorProvider {
    name: string
    attributes?: string[]
    // `unknown` here would reject providers typed for a concrete element
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    candidates?: (el: any) => unknown
    locator?: (arg: string) => unknown
}

export type SnapshotEntry = string | [string, Record<string, unknown>] | SnapshotSelectorProvider

/**
 * WebdriverIO allows to connect to different WebDriver endpoints by capability
 * so these connection options need to be part of capabilities
 */
export interface Connection {
    /**
     * Protocol to use when communicating with the Selenium standalone server (or driver).
     *
     * @default 'http'
     */
    protocol?: string
    /**
     * Host of your WebDriver server.
     *
     * @default 'localhost'
     */
    hostname?: string
    /**
     * Port your WebDriver server is on.
     */
    port?: number
    /**
     * Path to WebDriver endpoint or grid server.
     *
     * @default '/'
     */
    path?: string
    /**
     * Query parameters that are propagated to the driver server.
     */
    queryParams?: {
        [name: string]: string
    }
    /**
     * Your cloud service username (only works for [Sauce Labs](https://saucelabs.com),
     * [Browserstack](https://www.browserstack.com), [TestingBot](https://testingbot.com) or
     * [TestMu AI (Formerly LambdaTest)](https://www.testmuai.com/) accounts). If set, WebdriverIO will
     * automatically set connection options for you. If you don't use a cloud provider this
     * can be used to authenticate any other WebDriver backend.
     */
    user?: string
    /**
     * Your cloud service access key or secret key (only works for
     * [Sauce Labs](https://saucelabs.com), [Browserstack](https://www.browserstack.com),
     * [TestingBot](https://testingbot.com) or [TestMu AI (Formerly LambdaTest)](https://www.testmuai.com/) accounts).
     * If set, WebdriverIO will automatically set connection options for you. If you don't use
     * a cloud provider this can be used to authenticate any other WebDriver backend.
     */
    key?: string
}

export interface WebDriver extends Connection {
    /**
     * Level of logging verbosity.
     *
     * @default 'info'
     */
    logLevel?: WebDriverLogTypes
    /**
     * Set specific log levels per logger
     * use 'silent' level to disable logger
     */
    logLevels?: Record<string, WebDriverLogTypes>
    /**
     * Timeout for any WebDriver request to a driver or grid.
     *
     * @default 120000
     */
    connectionRetryTimeout?: number
    /**
     * Count of request retries to the WebDriver server.
     *
     * @default 3
     */
    connectionRetryCount?: number
    /**
     * Timeout (in milliseconds) for creating or reloading a WebDriver session.
     * Unlike connectionRetryTimeout, this only applies to POST /session. Use it
     * when a remote grid may take minutes to allocate a slot while ordinary
     * commands should time out quickly.
     *
     * @default connectionRetryTimeout (120000 if unspecified)
     */
    sessionConnectionRetryTimeout?: number
    /**
     * Number of retries for creating or reloading a WebDriver session.
     * Retries are still subject to the existing retryable-error rules. Set to
     * zero to avoid repeating session creation on transient failures.
     *
     * @default connectionRetryCount (3 if unspecified)
     */
    sessionConnectionRetryCount?: number
    /**
     * Timeout (in ms) for a WebDriver Bidi command to receive a response from the browser.
     *
     * @default 180000
     */
    bidiResponseTimeout?: number
    /**
     * Timeout (in ms) for the browser to accept the WebDriver Bidi connection. After it,
     * the session continues with WebDriver Classic, where Bidi-only commands fail.
     * Node.js only: in a browser (for example the browser runner) the connection waits
     * until it opens or fails.
     *
     * @default 10000
     */
    bidiConnectTimeout?: number
    /**
     * Specify custom headers to pass into every request.
     */
    headers?: {
        [name: string]: string
    }
    /**
     * Function intercepting [HTTP request options](https://github.com/sindresorhus/got#options) before a WebDriver request is made.
     */
    transformRequest?: (requestOptions: RequestInit) => RequestInit
    /**
     * Function intercepting HTTP response objects after a WebDriver response has arrived.
     */
    transformResponse?: (response: RequestLibResponse, requestOptions: RequestInit) => RequestLibResponse

    /**
     * Appium direct connect options (see: https://appiumpro.com/editions/86-connecting-directly-to-appium-hosts-in-distributed-environments)
     */
    enableDirectConnect?: boolean;

    /**
     * Whether it requires SSL certificates to be valid in HTTP/s requests
     * for an environment which cannot get process environment well.
     *
     * @default true
     */
    strictSSL?: boolean

    /**
     * Directory to store all testrunner log files (including reporter logs and `wdio` logs).
     * If not set, all logs are streamed to `stdout`. Since most reporters are made to log to
     * `stdout`, it is recommended to only use this option for specific reporters where it
     * makes more sense to push report into a file (like the `junit` reporter, for example).
     *
     * When running in standalone mode, the only log generated by WebdriverIO will be
     * the `wdio` log.
     */
    outputDir?: string
    /**
     * The path to the root of the cache directory. This directory is used to store all drivers that are downloaded
     * when attempting to start a session.
     */
    cacheDir?: string

    /**
     * Mask sensitive data in logs by replacing matching string or all captured groups for the provided regular expressions as string
     * It replaces the matched string or the capture groups with `**MASKED**`
     * Useful for masking sensitive data like cloud provider credentials for example with '/--key=([^ ]*)/'
     * Use comma separated strings to use multiple patterns.
     */
    maskingPatterns?: string
}

export type SauceRegions = 'us' | 'eu' | 'us-west-1' | 'us-east-4' | 'eu-central-1' | 'asia-south-2' | 'staging'

export interface WebdriverIO extends WebDriver, Pick<Hooks, 'onReload' | 'beforeCommand' | 'afterCommand'> {
    /**
     * Define the underlying driver package that executes the WebDriver commands.
     * @default 'webdriver'
     */
    automationProtocol?: string
    /**
     * If running on Sauce Labs, you can choose to run tests between different data centers:
     * US or EU. To change your region to EU, add region: 'eu' to your config.
     */
    region?: SauceRegions
    /**
     * Shorten url command calls by setting a base URL.
     */
    baseUrl?: string
    /**
     * Default timeout for all `waitFor*` commands. (Note the lowercase f in the option name.)
     * This timeout only affects commands starting with `waitFor*` and their default wait time.
     * @default 5000
     */
    waitforTimeout?: number
    /**
     * Default interval for all `waitFor*` commands to check if an expected state (e.g.,
     * visibility) has been changed.
     * @default 500
     */
    waitforInterval?: number
    /**
     * If set to `true`, the `$` command throws a `StrictSelectorError` when the given
     * selector resolves to more than one element. Use `$$` when you expect multiple
     * matches or opt out per call via `$(selector, { strict: false })`.
     * @default true
     */
    strictSelectors?: boolean

    /**
     * Maximum size of the response body (in bytes) that can be returned when using the `mock` command.
     * Use 0 to disable data collection of the spied response payload.
     *
     * @default 10485760 (10MB)
     */
    maxSpyCollectedBodySize?: number
}

export interface Testrunner extends Hooks, WebdriverIO, WebdriverIO.HookFunctionExtension {
    /**
     * Type of runner
     * - local: every spec file group is spawned in its own local process
     *   running an independant browser session
     * - browser: all spec files are run within the browser
     */
    runner?: 'local' | 'browser' | ['browser', WebdriverIO.BrowserRunnerOptions] | ['local', never]
    /**
     * Project root directory path.
     */
    rootDir?: string
    /**
     * Define specs for test execution. You can either specify a glob
     * pattern to match multiple files at once or wrap a glob or set of
     * paths into an array to run them within a single worker process.
     */
    specs?: (string | string[])[]
    /**
     * Exclude specs from test execution.
     */
    exclude?: string[]
    /**
     * An object describing various suites, which you can then specify
     * with the --suite option on the wdio CLI.
     */
    suites?: Record<string, (string |string[])[] | string[][]>
    /**
     * Maximum number of total parallel running workers.
     */
    maxInstances?: number
    /**
     * Maximum number of total parallel running workers per capability.
     */
    maxInstancesPerCapability?: number
    /**
     * Inserts WebdriverIO's globals (e.g. `browser`, `$` and `$$`) into the
     * global environment. If you set to `false`, you should import from
     * `@wdio/globals`, e.g.:
     *
     * ```ts
     * import { browser, $, $$, expect } from '@wdio/globals'
     * ```
     *
     * Note: WebdriverIO doesn't handle injection of test framework specific
     * globals.
     *
     * @default true
     */
    injectGlobals?: boolean
    /**
     * If you want your test run to stop after a specific number of test failures, use bail.
     * (It defaults to 0, which runs all tests no matter what.) Note: Please be aware that
     * when using a third party test runner (such as Mocha), additional configuration might
     * be required.
     */
    bail?: number
    /**
     * Maximum time in milliseconds the test run may take, counted from the moment the first
     * spec file starts. When it elapses, the testrunner starts no further spec files, ends the
     * running ones gracefully, runs the `onComplete` hooks (so reporters can still write their
     * results) and exits with code 1. Ignored in watch mode.
     *
     * @default 0 (no limit)
     */
    globalTimeout?: number
    /**
     * Set to true if you want to update your snapshots.
     */
    updateSnapshots?: 'all' | 'new' | 'none'
    /**
     * Overrides default snapshot path. For example, to store snapshots next to test files.
     * @default __snapshots__ stores snapshot files in __snapshots__ directory next to the test file.
     */
    resolveSnapshotPath?: (testPath: string, snapExtension: string) => string
    /**
     * If set to true, soft assertions will be automatically asserted at the end of each test.
     * @default true
     */
    autoAssertOnTestEnd?: boolean
    /**
     * The number of retry attempts for an entire specfile when it fails as a whole.
     */
    specFileRetries?: number
    /**
     * Delay in seconds between the spec file retry attempts
     */
    specFileRetriesDelay?: number
    /**
     * Whether or not retried spec files should be retried immediately or deferred to the end of the queue
     *
     * @default true
     */
    specFileRetriesDeferred?: boolean
    /**
     * Choose the log output view.
     * If set to "false" logs from different test files will be printed in real-time.
     * Please note that this may result in the mixing of log outputs from different Test Specs when running in parallel.
     * If set to "true" log outputs will be grouped by test files and printed only when the test is completed.
     * By default, it is set to "false" so logs are printed in real-time.
     *
     * @default false
     */
    groupLogsByTestSpec?: boolean,
    /**
     * Services take over a specific job you don't want to take care of. They enhance
     * your test setup with almost no effort.
     */
    services?: ServiceEntry[]
    /**
     * Selector providers that `wdio session` uses to build element selectors. Provider
     * candidates rank before the built-in ones.
     *
     * An entry is a file path (relative to the config file), a package name (loads
     * `<package>/selector-provider`, else the default export), a `[path, options]` tuple
     * (a default export that is a function is called with the options), or an inline
     * provider object. Services listed in `services` are also checked for a
     * `<package>/selector-provider` export. `candidates` and `locator` run in the page
     * and must be self-contained. `candidates` returns CSS selectors that match one element,
     * or `name:arg` selectors resolved by `locator`; other forms (`aria/…`, XPath) are dropped.
     *
     * e.g. `snapshots: [{ name: 'e2e', attributes: ['data-e2e'] }]`
     */
    snapshots?: SnapshotEntry[]
    /**
     * Defines the test framework to be used by the WDIO testrunner.
     */
    framework?: string
    /**
     * List of reporters to use. A reporter can be either a string, or an array of
     * `['reporterName', { <reporter options> }]` where the first element is a string
     * with the reporter name and the second element an object with reporter options.
     */
    reporters?: ReporterEntry[]
    /**
     * Determines in which interval the reporter should check if they are synchronised
     * if they report their logs asynchronously (e.g. if logs are streamed to a 3rd
     * party vendor).
     */
    reporterSyncInterval?: number
    /**
     * Determines the maximum time reporters have to finish uploading all their logs
     * until an error is being thrown by the testrunner.
     */
    reporterSyncTimeout?: number
    /**
     * Node arguments to specify when launching child processes.
     */
    execArgv?: string[]
    /**
     * A set of environment variables to be injected into the worker process.
     */
    runnerEnv?: Record<string, string>
    /**
     * Files to watch when running `wdio` with the `--watch` flag.
     */
    filesToWatch?: string[]
    /**
     * List of cucumber features with line numbers (when using [cucumber framework](https://webdriver.io/docs/frameworks.html#using-cucumber)).
     * @default []
     */
    cucumberFeaturesWithLineNumbers?: string[]
    // flags
    /**
     * Toggle watch mode on/off
     */
    watch?: boolean
    /**
     * Shard tests and execute only the selected shard. Specify in the one-based form like `{ total: 5, current: 2 }`.
     */
    shard?: ShardOptions
    /**
     * Enable automatic display-server setup for headless testing on Linux.
     * @default true
     */
    displayServerEnabled?: boolean
    /**
     * Enable automatic installation of display-server packages if missing.
     * @default false
     */
    displayServerAutoInstall?: boolean
    /**
     * Mode for automatic installation.
     * - 'root': install only if running as root (no sudo)
     * - 'sudo': install if root or via non-interactive sudo (`sudo -n`) if available
     * @default 'sudo'
     */
    displayServerAutoInstallMode?: 'root' | 'sudo'
    /**
     * Custom install command, bypassing built-in package-manager detection.
     */
    displayServerAutoInstallCommand?: string | string[]
    /**
     * Which display server to use for headless testing on Linux.
     * - 'auto': installed servers before auto-installing, Wayland before Xvfb, falling back when one fails to start
     * - 'wayland': Force Wayland only
     * - 'xvfb': Force Xvfb only (Enterprise Linux 10 has no Xvfb package)
     * @default 'auto'
     */
    displayServer?: 'auto' | 'wayland' | 'xvfb'
    /**
     * Screen width in pixels.
     * @default 1920
     */
    displayServerWidth?: number
    /**
     * Screen height in pixels.
     * @default 1080
     */
    displayServerHeight?: number
    /**
     * Color depth — Xvfb only, ignored by Wayland.
     * @default 24
     */
    displayServerDepth?: number
    /** @deprecated Use `displayServerEnabled` instead. */
    autoXvfb?: boolean
    /** @deprecated Use `displayServerAutoInstall` instead. */
    xvfbAutoInstall?: boolean
    /** @deprecated Use `displayServerAutoInstallMode` instead. */
    xvfbAutoInstallMode?: 'root' | 'sudo'
    /** @deprecated Use `displayServerAutoInstallCommand` instead. */
    xvfbAutoInstallCommand?: string | string[]
    /** @deprecated Has no effect: display-server startup is not retried. */
    xvfbMaxRetries?: number
    /** @deprecated Has no effect: display-server startup is not retried. */
    xvfbRetryDelay?: number
    // framework options
    /**
     * Mocha specific options
     */
    mochaOpts?: WebdriverIO.MochaOpts
    /**
     * Jasmine specific options
     */
    jasmineOpts?: WebdriverIO.JasmineOpts
    /**
     * Cucumber specific options
     */
    cucumberOpts?: WebdriverIO.CucumberOpts
    /**
     * Enable Node.js CPU profiling for worker processes.
     * Uses `--cpu-prof` and writes .cpuprofile files compatible with Chrome DevTools.
     */
    cpuProf?: boolean
    /**
     * Enable Node.js heap profiling for worker processes.
     * Uses `--heap-prof` (sampling heap profiler) and writes .heapprofile files compatible with Chrome DevTools.
     */
    heapProf?: boolean
    /**
     * Directory to save profiling output.
     * @default './profiles'
     */
    profileOutputDir?: string
    /**
     * TSX custom TSConfig path
     */
    tsConfigPath?: string
}

export interface TSConfigPathsOptions {
    baseUrl: string
    paths: Record<string, string[]>
    mainFields?: string[]
    addMatchAll?: boolean
}

export type Definition<T> = {
    [k in keyof T]: {
        type: 'string' | 'number' | 'object' | 'boolean' | 'function'
        default?: T[k]
        required?: boolean
        validate?: (option: T[k], keysToKeep?: (keyof T)[]) => void
        match?: RegExp
    }
}

export interface RunnerStart {
    cid: string
    specs: string[]
    config: Testrunner
    isMultiRemote: boolean
    instanceOptions: Record<string, WebdriverIO>
    sessionId: string
    capabilities: WebdriverIO.Capabilities
    retry?: number
    failures?: number
    retries?: number
}

export interface RunnerEnd {
    failures: number
    cid: string
    retries: number
    error?: string
}
