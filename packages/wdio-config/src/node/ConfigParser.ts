import path from 'node:path'
import { createHash } from 'node:crypto'

import logger from '@wdio/logger'
import { deepmerge, deepmergeCustom } from 'deepmerge-ts'
import type { Capabilities, Options, Reporters, Services } from '@wdio/types'

import FileSystemPathService from './FileSystemPathService.js'
import { makeRelativeToCWD } from './utils.js'
import { removeLineNumbers, isCucumberFeatureWithLineNumber, validObjectOrArray, applyHeadlessFlag } from '../utils.js'
import { SUPPORTED_HOOKS, SUPPORTED_FILE_EXTENSIONS, DEFAULT_CONFIGS, NO_NAMED_CONFIG_EXPORT } from '../constants.js'

import type { PathService } from '../types.js'

const log = logger('@wdio/config:ConfigParser')

/**
 * exclude paths already warned about: the config is parsed several times in a process
 */
const warnedExcludes = new Set<string>()
const MERGE_DUPLICATION = ['services', 'reporters', 'capabilities', 'snapshots'] as const

type KeyWithMergeDuplication = (typeof MERGE_DUPLICATION)[number]
type Spec = string | string[]
type ESMImport = { config?: TestrunnerOptionsWithParameters }
type DefaultImport = { default?: { config?: TestrunnerOptionsWithParameters } }
type ImportedConfigModule = ESMImport | DefaultImport

interface TestrunnerOptionsWithParameters extends Options.Testrunner {
    watch?: boolean
    coverage?: boolean
    headless?: boolean
    spec?: string[]
    suite?: string[]
    repeat?: number
    capabilities?: Capabilities.TestrunnerCapabilities
    rootDir: string
    tsConfigPath?: string
}

interface MergeConfig extends Omit<Partial<TestrunnerOptionsWithParameters>, 'specs' | 'exclude'> {
    specs?: Spec[]
    'wdio:specs'?: Spec[]
    exclude?: string[]
    'wdio:exclude'?: string[]
    group?: boolean
}

export default class ConfigParser {
    #isInitialised = false
    #specCache = new Map<string, Spec[]>()
    #configFilePath: string
    private _config: TestrunnerOptionsWithParameters
    private _capabilities?: Capabilities.TestrunnerCapabilities = []

    constructor(
        configFilePath: string,
        /**
         * config options parsed in via CLI arguments and applied before
         * trying to compile config file
         */
        private _initialConfig: Partial<TestrunnerOptionsWithParameters> = {},
        private _pathService: PathService = new FileSystemPathService()
    ) {
        this.#configFilePath = configFilePath
        this._config = Object.assign(
            { rootDir: path.dirname(configFilePath) },
            DEFAULT_CONFIGS()
        )

        /**
         * specs applied as CLI arguments should be relative from CWD
         * rather than relative to the config file
         */
        if (_initialConfig.spec) {
            _initialConfig.spec = makeRelativeToCWD(_initialConfig.spec) as string[]
        }

        this.merge(_initialConfig, false)
    }

    /**
     * initializes the config object
     */
    async initialize(object: MergeConfig = {}) {
        this.clearSpecCache()
        /**
         * only run auto compile functionality once but allow the config parse to be initialized
         * multiple times, e.g. when used with the packages/wdio-cli/src/watcher.ts
         */
        if (!this.#isInitialised) {
            await this.addConfigFile(this.#configFilePath)
        }

        this.merge({ ...object })

        /**
         * enable/disable coverage reporting
         */
        if (Object.keys(this._initialConfig || {}).includes('coverage')) {
            if (this._config.runner === 'browser') {
                this._config.runner = ['browser', {
                    coverage: { enabled: this._initialConfig.coverage }
                }]
            } else if (Array.isArray(this._config.runner) && this._config.runner[0] === 'browser') {
                // eslint-disable-next-line @typescript-eslint/no-explicit-any
                (this._config.runner[1] as any).coverage = {
                    // eslint-disable-next-line @typescript-eslint/no-explicit-any
                    ...(this._config.runner[1] as any).coverage,
                    enabled: this._initialConfig.coverage
                }
            }
        }

        /**
         * Apply --headless CLI flag: inject or strip headless args from all capabilities
         */
        if (typeof this._initialConfig.headless === 'boolean') {
            const headless = this._initialConfig.headless
            if (Array.isArray(this._capabilities)) {
                for (const cap of this._capabilities) {
                    applyHeadlessFlag(cap as WebdriverIO.Capabilities, headless)
                }
            } else if (this._capabilities && typeof this._capabilities === 'object') {
                applyHeadlessFlag(this._capabilities as unknown as WebdriverIO.Capabilities, headless)
            }
        }

        this.#isInitialised = true
    }

    /**
     * merges config file with default values
     * @param {string} filename path of file relative to current directory
     */
    private async addConfigFile(filename: string) {
        if (typeof filename !== 'string') {
            throw new Error('addConfigFile requires filepath')
        }

        /**
         * resolve config file path always relative to working directory
         */
        const filePath = this._pathService.ensureAbsolutePath(filename, process.cwd())

        try {
            /**
             * Check if direct exports got assigned as default exports and if so
             * be more flexible and pick allow for these as well.
             */
            const importedModule = await this._pathService.loadFile<ImportedConfigModule>(filePath)
            const config = (importedModule as ESMImport).config || (importedModule as DefaultImport).default?.config
            if (typeof config !== 'object') {
                throw new Error(NO_NAMED_CONFIG_EXPORT)
            }

            const configFileCapabilities = config.capabilities
            if (!configFileCapabilities) {
                throw new Error(`No \`capabilities\` property found in WebdriverIO.Config defined in file: ${filePath}`)
            }

            /**
             * clone the original config
             */
            const fileConfig = Object.assign({}, config)

            /**
             * merge capabilities
             */
            const defaultTo = (Array.isArray(this._capabilities) ? [] : {}) as Capabilities.TestrunnerCapabilities
            this._capabilities = deepmerge(this._capabilities, fileConfig.capabilities || defaultTo)
            delete fileConfig.capabilities

            /**
             * Add hooks from the file config and remove them from file config object to avoid
             * complications when using merge function
             */
            this.addService(fileConfig)
            for (const hookName of SUPPORTED_HOOKS) {
                delete fileConfig[hookName]
            }

            this._config = deepmerge(this._config, fileConfig)

            /**
             * remove `watch` from config as far as it can be only passed as command line argument
             */
            delete this._config.watch
        } catch (e: unknown) {
            if (!filename.endsWith('&log_errors=false')) {
                log.error(`Failed loading configuration file: ${filePath}:`, (e as Error).message)
            }
            throw e
        }
    }

    /**
     * merge external object with config object
     * @param  {Object} object  desired object to merge into the config object
     * @param {boolean} [addPathToSpecs=true] this flag determines whether it is necessary to find paths to specs if the --spec parameter was passed in CLI
     */
    private merge(object: MergeConfig = {}, addPathToSpecs = true) {
        const spec = Array.isArray(object.spec) ? object.spec : []
        const exclude = Array.isArray(object.exclude) ? object.exclude : []
        // the exclude list of the config, before the one of the command line replaces it
        const ownExclude = this._config.exclude ?? []

        /**
         * Add deepmergeCustom to remove array('services', 'reporters', 'capabilities') duplication in the config object
         */
        const customDeepMerge = deepmergeCustom({
            mergeArrays: ([oldValue, newValue], utils, meta) => {
                const key = meta?.key as KeyWithMergeDuplication
                if (meta && MERGE_DUPLICATION.includes(key)) {
                    /**
                     * object entries are replaceable service/reporter classes; snapshot providers are kept as-is
                     */
                    const origWithoutObjectEntries = key === 'snapshots'
                        ? oldValue
                        : oldValue.filter((value: [Services.ServiceClass, WebdriverIO.ServiceOption] | [Reporters.ReporterClass, WebdriverIO.ReporterOption]) => typeof value !== 'object')
                    return Array.from(new Set(deepmerge(newValue, origWithoutObjectEntries)))
                }
                return utils.actions.defaultMerge
            }
        })
        this._config = customDeepMerge(this._config, object) as TestrunnerOptionsWithParameters
        /**
         * overwrite config specs that got piped into the wdio command,
         * also adhering to the wdio-prefixes from a capability
         */
        if (object['wdio:specs'] && object['wdio:specs'].length > 0) {
            this._config.specs = object['wdio:specs'] as Spec[]
        } else if (object.specs && object.specs.length > 0) {
            this._config.specs = object.specs as string[]
        }
        if (object['wdio:exclude'] && object['wdio:exclude'].length > 0) {
            this._config.exclude = object['wdio:exclude'] as string[]
        } else if (object.exclude && object.exclude.length > 0) {
            this._config.exclude = object.exclude as string[]
        }

        /**
         * cleanup duplicated "suite" if the same value was provided
         */
        if (object.suite && object.suite.length > 0) {
            this._config.suite = this._config.suite?.filter((suite, idx, suites) => suites.indexOf(suite) === idx)
        }

        /**
         * overwrite capabilities
         */
        this._capabilities = validObjectOrArray(this._config.capabilities as object) ? this._config.capabilities : this._capabilities

        /**
         * save original specs if Cucumber's feature line number is provided
         */
        if (this._config.spec && isCucumberFeatureWithLineNumber(this._config.spec)) {
            /**
             * `this._config.spec` is string instead of Array in watch mode
             */
            this._config.cucumberFeaturesWithLineNumbers = Array.isArray(this._config.spec) ? [...new Set(this._config.spec)] : [this._config.spec]
        }

        /**
         * run single spec file only, regardless of multiple-spec specification
         */
        if (addPathToSpecs && spec.length > 0) {
            this._config.specs = this.setFilePathToFilterOptions(spec, this._config.specs!, object.group)
        }
        /**
         * Every argument of '--exclude' is either a path (or glob) to specs or a keyword,
         * e.g. 'dialog', 'test.component'. Only the paths can be processed in
         * setFilePathToFilterOptions(), otherwise the application crashes with an error.
         * Keywords stay as they are, the filtering of excluded specs for them occurs in the
         * filterSpecs() method. A relative path is relative to the current working directory,
         * like the one of '--spec'.
         */
        if (exclude.length > 0) {
            const excludePaths = exclude.filter(isPathEntry).map((entry) => resolveFromCwd(entry, this._pathService))
            const excludeKeywords = exclude.filter((entry) => !isPathEntry(entry))
            let excludedFiles: string[] = []
            if (excludePaths.length > 0) {
                try {
                    excludedFiles = this.setFilePathToFilterOptions(excludePaths, ownExclude)
                } catch (err) {
                    /**
                     * paths that match nothing do not keep the keywords next to them from applying
                     */
                    if (excludeKeywords.length === 0) {
                        throw err
                    }
                    const message = `--exclude path(s) ${exclude.filter(isPathEntry).join(', ')} match no file, excluding by ${excludeKeywords.join(', ')} only`
                    if (!warnedExcludes.has(message)) {
                        warnedExcludes.add(message)
                        log.warn(message)
                    }
                }
            }
            this._config.exclude = [...excludedFiles, ...excludeKeywords]
        }
    }

    /**
     * Add hooks from an existing service to the runner config.
     * @param {object} service - an object that contains hook methods.
     */
    addService(service: Services.Hooks) {
        const addHook = (hookName: string, hook: Function) => {
            // @ts-ignore Expression produces a union type that is too complex to represent
            const existingHooks = this._config[hookName]
            if (!existingHooks) {
                // @ts-ignore Expression produces a union type that is too complex to represent
                this._config[hookName] = hook.bind(service)
            } else if (typeof existingHooks === 'function') {
                // @ts-ignore Expression produces a union type that is too complex to represent
                this._config[hookName] = [existingHooks, hook.bind(service)]
            } else {
                // @ts-ignore Expression produces a union type that is too complex to represent
                this._config[hookName] = [...existingHooks, hook.bind(service)]
            }
        }

        for (const hookName of SUPPORTED_HOOKS) {
            const hooksToBeAdded = service[hookName]
            if (!hooksToBeAdded) {
                continue
            }

            if (typeof hooksToBeAdded === 'function') {
                addHook(hookName, hooksToBeAdded)
            } else if (Array.isArray(hooksToBeAdded)) {
                for (const hookToAdd of hooksToBeAdded) {
                    if (typeof hookToAdd === 'function') {
                        addHook(hookName, hookToAdd)
                    }
                }
            }
        }
    }

    /**
     * Refresh discovery after creating or removing spec files without changing the config.
     */
    clearSpecCache() {
        this.#specCache.clear()
    }

    /**
     * determine what specs to run based on the spec(s), suite(s), exclude
     * attributes from CLI, config and capabilities. Pass { cache: true } only while
     * the spec files are stable; clearSpecCache() starts a new discovery snapshot.
     */
    getSpecs(capSpecs?: Spec[], capExclude?: Spec[], { cache = false }: { cache?: boolean } = {}) {
        // Only cache a stable scheduling snapshot. Programmatic callers and watch mode
        // must discover added and removed files on every request.
        const useCache = cache && !this._config.watch
        if (!useCache) {
            this.clearSpecCache()
        }
        const cacheKey = useCache ? createHash('sha256').update(JSON.stringify({
            cwd: process.cwd(),
            rootDir: this._config.rootDir,
            specs: this._config.specs,
            spec: this._config.spec,
            exclude: this._config.exclude,
            suites: this._config.suites,
            suite: this._config.suite,
            shard: this._config.shard,
            repeat: this._config.repeat,
            capSpecs,
            capExclude
        })).digest('hex') : undefined
        const cached = cacheKey ? this.#specCache.get(cacheKey) : undefined
        if (cached) {
            return cached.map(spec => Array.isArray(spec) ? [...spec] : spec)
        }
        const isSpecParamPassed = Array.isArray(this._config.spec) && this._config.spec.length > 0
        const repeat = this._config.repeat
        // when CLI --spec is explicitly specified, this._config.specs contains the filtered
        // specs matching the passed pattern else the specs defined inside the config are returned
        let specs = ConfigParser.getFilePaths(this._config.specs!, this._config.rootDir, this._pathService)

        // Partition exclude list into suite exclusions vs spec exclusions
        // Suite exclusions are items that match a defined suite name and don't look like file paths
        const configSuiteNames = Object.keys(this._config.suites || {})
        const excludeSuites: string[] = []
        const excludeSpecPatterns: string[] = []
        for (const item of this._config.exclude || []) {
            if (!isSpecPattern(item) && configSuiteNames.includes(item)) {
                excludeSuites.push(item)
            } else {
                excludeSpecPatterns.push(item)
            }
        }

        let exclude: string[] = [
            ...<string[]>ConfigParser.getFilePaths(excludeSpecPatterns.filter(isPathEntry), this._config.rootDir, this._pathService),
            ...excludeSpecPatterns.filter((entry) => !isPathEntry(entry))
        ]
        const suites = Array.isArray(this._config.suite) ? this._config.suite : []

        if (Array.isArray(capExclude)) {
            exclude = [...exclude, ...<string[]>ConfigParser.getFilePaths(capExclude, this._config.rootDir, this._pathService)]
        }

        // only use capability specs if (CLI) --spec is not defined
        if (!isSpecParamPassed && Array.isArray(capSpecs)) {
            specs = ConfigParser.getFilePaths(capSpecs, this._config.rootDir, this._pathService)
        }

        // handle case where user passes --suite via CLI
        if (suites.length > 0) {
            let suiteSpecs: Spec[] = []
            for (const suiteName of suites) {
                // Skip suites that are excluded via --exclude
                if (excludeSuites.includes(suiteName)) {
                    log.info(`Suite "${suiteName}" excluded via --exclude`)
                    continue
                }
                const suite = this._config.suites?.[suiteName]
                if (!suite) {
                    log.warn(`No suite was found with name "${suiteName}"`)
                }
                if (Array.isArray(suite)) {
                    suiteSpecs = suiteSpecs.concat(ConfigParser.getFilePaths(suite, this._config.rootDir, this._pathService))
                }
            }

            // Check if all requested suites were excluded
            const nonExcludedSuites = suites.filter(s => !excludeSuites.includes(s))
            if (suiteSpecs.length === 0 && nonExcludedSuites.length > 0) {
                throw new Error(`The suite(s) "${nonExcludedSuites.join('", "')}" you specified don't exist ` +
                    'in your config file or doesn\'t contain any files!')
            }

            // Allow --suite and --spec to both be defined on the command line
            specs = isSpecParamPassed ? [...specs, ...suiteSpecs] : suiteSpecs
        }

        // Remove any duplicate tests from the final specs array
        specs = filterDublicationArrayItems(specs)

        // If the --repeat flag is set, duplicate the specs array N times
        // Ensure that when --repeat is used that either --spec or --suite is also used
        const hasSubsetOfSpecsDefined = isSpecParamPassed || suites.length > 0
        if (repeat && hasSubsetOfSpecsDefined) {
            specs = Array.from({ length: repeat }, () => specs).flat()
        } else if (repeat && !hasSubsetOfSpecsDefined) {
            throw new Error('The --repeat flag requires that either the --spec or --suite flag is also set')
        }

        const selected = this.shard(this.filterSpecs(specs, <string[]>exclude))
        if (cacheKey) {
            this.#specCache.set(cacheKey, selected.map(spec => Array.isArray(spec) ? [...spec] : spec))
        }
        return selected
    }

    /**
     * sets config attribute with file paths from filtering
     * options from cli argument
     *
     * @param  {string[]} cliArgFileList  list of files in a string form
     * @param  {Object} config  config object that stores the spec and exclude attributes
     * cli argument
     * @return {String[]} List of files that should be included or excluded
     */
    setFilePathToFilterOptions(cliArgFileList: string[], specs: Spec[], group?: boolean) {
        const filesToFilter = new Set<string>()
        const fileList = ConfigParser.getFilePaths(specs, this._config.rootDir, this._pathService)
        cliArgFileList.forEach(filteredFile => {
            filteredFile = removeLineNumbers(filteredFile)
            // Send wildcard or single file glob to getFilePaths
            // Return value will always be string[] or string [][]
            const globMatchedFiles = <string[]>ConfigParser.getFilePaths(
                group ? [[filteredFile]] : [filteredFile],
                this._config.rootDir,
                this._pathService
            )
            if (this._pathService.isFile(filteredFile)) {
                filesToFilter.add(
                    this._pathService.ensureAbsolutePath(
                        filteredFile,
                        path.dirname(this.#configFilePath)
                    )
                )
            } else if (globMatchedFiles.length) {
                globMatchedFiles.forEach(file => filesToFilter.add(file))
            } else {
                // fileList can be a string[] or a string[][]
                fileList.forEach(file => {
                    if (typeof file === 'string') {
                        // TODO: filteredFile is not a regex and thus this is a false positive
                        if (isValidRegex(filteredFile) && file.match(filteredFile)) {
                            filesToFilter.add(file)
                        }
                    } else if (Array.isArray(file)) {
                        file.forEach(subFile => {
                            // TODO: filteredFile is not a regex and thus this is a false positive
                            if (isValidRegex(filteredFile) && subFile.match(filteredFile)) {
                                filesToFilter.add(subFile)
                            }
                        })
                    } else {
                        log.warn('Unexpected entry in specs that is neither string nor array: ', file)
                    }
                })
            }
        })
        if (filesToFilter.size === 0) {
            throw new Error(`spec file(s) ${cliArgFileList.join(', ')} not found`)
        }
        return [...filesToFilter]
    }

    /**
     * return configs
     */
    getConfig() {
        if (!this.#isInitialised) {
            throw new Error('ConfigParser was not initialized, call "await config.initialize()" first!')
        }
        return this._config as Required<WebdriverIO.Config>
    }

    /**
     * return capabilities
     */
    getCapabilities(i?: number): Capabilities.TestrunnerCapabilities | Capabilities.RequestedStandaloneCapabilities {
        if (!this.#isInitialised) {
            throw new Error('ConfigParser was not initialized, call "await config.initialize()" first!')
        }

        if (typeof i === 'number' && Array.isArray(this._capabilities) && this._capabilities[i]) {
            return this._capabilities[i]
        }

        return this._capabilities!
    }

    /**
     * returns a flattened list of globbed files
     *
     * @param  {String[] | String[][]} patterns list of files to glob
     * @param  {Boolean} omitWarnings to indicate omission of warnings
     * @param  {FileSystemPathService} findAndGlob system path service for expanding globbed file names
     * @param  {number} hierarchyDepth depth to prevent recursive calling beyond a depth of 1
     * @return {String[] | String[][]} list of files
     */
    static getFilePaths(patterns: Spec[], rootDir: string, findAndGlob: PathService = new FileSystemPathService(), hierarchyDepth?: number) {
        let files: Spec[] = []
        let groupedFiles: string[] = []

        if (typeof patterns === 'string') {
            patterns = [patterns]
        }

        // patterns must be an array of strings and/or string arrays
        if (!Array.isArray(patterns)) {
            throw new Error('specs or exclude property should be an array of strings, specs may also be an array of string arrays')
        }

        patterns = patterns.map(pattern => {
            if (Array.isArray(pattern)) {
                return pattern.map(subPattern => removeLineNumbers(subPattern))
            }
            return removeLineNumbers(pattern)
        })

        for (let pattern of patterns) {
            // If pattern is an array, then call getFilePaths again
            // But only call one level deep, can't have multiple levels of hierarchy
            if (Array.isArray(pattern) && !hierarchyDepth) {
                // Will always only get a string array back
                groupedFiles = <string[]>ConfigParser.getFilePaths(pattern, rootDir, findAndGlob, 1)
                files.push(groupedFiles)
            } else if (Array.isArray(pattern) && hierarchyDepth) {
                log.error('Unexpected depth of hierarchical arrays')
            } else if ((pattern as string).startsWith('file://')) {
                // files are already absolute, no need to glob them
                files.push(pattern)
            } else {
                pattern = pattern.toString().replace(/\\/g, '/')
                let filenames = findAndGlob.glob(<string>pattern, rootDir)
                filenames = filenames.filter(
                    (filename) => SUPPORTED_FILE_EXTENSIONS.find(
                        (ext) => filename.endsWith(ext)))

                filenames = filenames.map(filename => findAndGlob.ensureAbsolutePath(filename, rootDir))

                if (filenames.length === 0) {
                    log.warn('pattern', pattern, 'did not match any file')
                }
                files = [...files, ...new Set(filenames)]
            }
        }
        return files
    }

    /**
     * returns specs files with the excludes filtered
     *
     * @param  {String[] | String[][]} spec files -  list of spec files
     * @param  {string[]} excludeList files -  list of exclude files
     * @return {String[] | String[][]} list of spec files with excludes removed
     */
    filterSpecs(specs: Spec[], excludeList: string[]) {
        // a path excludes that spec only, a keyword every spec that contains it
        const isExcluded = (spec: string) => excludeList.some((entry) => isPathEntry(entry) ? entry === spec : spec.includes(entry))
        const filteredSpec = specs.reduce((returnVal: Spec[], currSpec) => {
            if (Array.isArray(currSpec)) {
                returnVal.push(currSpec.filter(specItem => !isExcluded(specItem)))
            } else if (!isExcluded(currSpec)) {
                returnVal.push(currSpec)
            }
            return returnVal
        }, [])
        return filterEmptyArrayItems(filteredSpec)
    }

    /**
     * the specs of a multi-remote instance: the specs of the worker without the ones of the
     * `wdio:exclude` of the instance, independent of the CLI selection (--spec, --suite, --shard)
     */
    getInstanceSpecs(capSpecs: Spec[], capExclude: Spec[]) {
        return this.filterSpecs(
            ConfigParser.getFilePaths(capSpecs, this._config.rootDir, this._pathService),
            <string[]>ConfigParser.getFilePaths(capExclude, this._config.rootDir, this._pathService)
        )
    }

    shard(specs: Spec[]) {
        if (!this._config.shard || this._config.shard.total === 1) {
            return specs
        }

        const { total, current } = this._config.shard
        const totalSpecs = specs.length
        const specsPerShard = Math.max(Math.round(totalSpecs / total), 1)
        const end = current === total ? undefined : specsPerShard * current
        return specs.slice(current * specsPerShard - specsPerShard, end)
    }
}

/**
 * an entry of an exclude list is a path (or glob) when it has a separator or a wildcard,
 * else it is a keyword
 */
function isPathEntry(entry: string) {
    return entry.includes('/') || entry.includes('\\') || entry.includes('*')
}

/**
 * a relative path of the command line is relative to the current working directory
 */
function resolveFromCwd(entry: string, pathService: PathService) {
    if (entry.startsWith('file://') || path.isAbsolute(entry)) {
        return entry
    }
    /**
     * keep a path that matches nothing from the working directory as it is: it stays
     * relative to the config file, as before. A Cucumber line number (`:12`) is no part
     * of the file name, so it is left out of the check and kept on the resolved path.
     */
    const file = removeLineNumbers(entry)
    const fromCwd = path.resolve(process.cwd(), file)
    const matches = file.includes('*')
        ? pathService.glob(fromCwd.replace(/\\/g, '/'), process.cwd()).length > 0
        : pathService.isFile(fromCwd)
    return matches ? fromCwd + entry.slice(file.length) : entry
}

/**
 * Determines if a string looks like a spec file path or glob pattern.
 * Used to distinguish between suite names and file patterns in --exclude.
 * @param str - The string to check
 * @returns true if the string looks like a file path or glob pattern
 */
function isSpecPattern(str: string): boolean {
    // Contains path separators or glob wildcards
    if (/[/\\*?]/.test(str)) {
        return true
    }
    // Ends with common test file extensions
    if (/\.(js|ts|mjs|cjs|es6|feature)$/i.test(str)) {
        return true
    }
    return false
}

function filterEmptyArrayItems(specList: Spec[]) {
    return specList.filter(item => (Array.isArray(item) && item.length) || !Array.isArray(item))
}

function filterDublicationArrayItems(specList: Spec[]) {
    return [...new Set(specList.map(item => Array.isArray(item) ? [...new Set(item)] : item))]
}

function isValidRegex(expression: string) {
    try {
        new RegExp(expression)
        return true
    } catch {
        return false
    }
}
