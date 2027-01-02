import { describe, it, expect } from 'vitest'

import { convertPackageHashToObject } from '../src/utils.js'
import { buildTauriBanner, buildDioxusBanner, getResolvedPurpose, QUESTIONNAIRE, SUPPORTED_PACKAGES, DesktopFrameworkChoice, TauriDriverProviderChoice } from '../src/constants.js'

const supportedInstallations = [
    ...SUPPORTED_PACKAGES.runner.map(({ value }) => convertPackageHashToObject(value)),
    ...SUPPORTED_PACKAGES.plugin.map(({ value }) => convertPackageHashToObject(value)),
    ...SUPPORTED_PACKAGES.service.map(({ value }) => convertPackageHashToObject(value)),
    ...SUPPORTED_PACKAGES.reporter.map(({ value }) => convertPackageHashToObject(value)),
    ...SUPPORTED_PACKAGES.framework.map(({ value }) => convertPackageHashToObject(value))
]

/**
 * The prompt types that inquirer 13 and later register. Inquirer 13 removed `list`, the
 * alias of `select`, and inquirer 14 throws for a type that is not registered.
 */
const INQUIRER_PROMPT_TYPES = ['checkbox', 'confirm', 'editor', 'expand', 'input', 'number', 'password', 'rawlist', 'search', 'select']

describe('constants', () => {
    it('uses only prompt types that inquirer 13 and later register', () => {
        const types = new Set(QUESTIONNAIRE.map((question) => question.type))
        expect([...types].filter((type) => !INQUIRER_PROMPT_TYPES.includes(type))).toEqual([])
    })

    describe('plugin list', () => {
        it('should provide all a short name', () => {
            const pluginsWithoutShorts = supportedInstallations.filter((plugin) => !plugin.short)
            expect(pluginsWithoutShorts).toHaveLength(0)
        })
    })

    describe('desktop testing runner', () => {
        const runnerEntry = SUPPORTED_PACKAGES.runner.find(
            ({ value }) => convertPackageHashToObject(value).purpose === 'desktop'
        )
        const desktopAnswers = (framework?: DesktopFrameworkChoice) => ({
            runner: runnerEntry!.value,
            desktopFramework: framework
        }) as any

        it('exposes a single Desktop Testing entry', () => {
            expect(runnerEntry).toBeTruthy()
            const desktopRunners = SUPPORTED_PACKAGES.runner.filter(
                ({ value }) => ['electron', 'macos'].includes(convertPackageHashToObject(value).purpose)
            )
            expect(desktopRunners).toHaveLength(0)
        })

        it('uses the new scoped @wdio/electron-service package', () => {
            const electron = SUPPORTED_PACKAGES.service.find(({ name }) => name === 'electron')!
            expect(convertPackageHashToObject(electron.value).package).toBe('@wdio/electron-service')
        })

        it('exposes @wdio/tauri-service, and not the frontend plugin as a service', () => {
            const tauri = SUPPORTED_PACKAGES.service.find(({ name }) => name === 'tauri')!
            expect(convertPackageHashToObject(tauri.value).package).toBe('@wdio/tauri-service')
            expect(SUPPORTED_PACKAGES.service.find(({ name }) => name === 'tauri-plugin')).toBeUndefined()
        })

        it('exposes @wdio/dioxus-service', () => {
            const dioxus = SUPPORTED_PACKAGES.service.find(({ name }) => name === 'dioxus')!
            expect(convertPackageHashToObject(dioxus.value).package).toBe('@wdio/dioxus-service')
        })

        it('resolves the desktop sub-question into a concrete purpose', () => {
            expect(getResolvedPurpose(desktopAnswers(DesktopFrameworkChoice.Electron))).toBe('electron')
            expect(getResolvedPurpose(desktopAnswers(DesktopFrameworkChoice.Tauri))).toBe('tauri')
            expect(getResolvedPurpose(desktopAnswers(DesktopFrameworkChoice.Dioxus))).toBe('dioxus')
            expect(getResolvedPurpose(desktopAnswers(DesktopFrameworkChoice.MacOS))).toBe('macos')
            expect(getResolvedPurpose(desktopAnswers())).toBe('electron')
        })
    })

    describe('framework question', () => {
        const VITEST = '@wdio/vitest-framework$--$vitest'
        const frameworkQuestion = QUESTIONNAIRE.find(({ name }) => name === 'framework') as any
        const offeredFrameworks = (answers: object) => frameworkQuestion.choices(answers).map(({ value }: { value: string }) => value)
        const runnerFor = (purpose: string) => SUPPORTED_PACKAGES.runner.find(
            ({ value }) => convertPackageHashToObject(value).purpose === purpose
        )!.value

        it('offers Vitest for E2E tests', () => {
            expect(offeredFrameworks({ runner: runnerFor('e2e') })).toContain(VITEST)
        })

        it.each([
            ['Electron', { runner: runnerFor('desktop'), desktopFramework: DesktopFrameworkChoice.Electron }],
            ['Tauri', { runner: runnerFor('desktop'), desktopFramework: DesktopFrameworkChoice.Tauri }],
            ['Dioxus', { runner: runnerFor('desktop'), desktopFramework: DesktopFrameworkChoice.Dioxus }],
            ['macOS', { runner: runnerFor('desktop'), desktopFramework: DesktopFrameworkChoice.MacOS }],
            ['VS Code', { runner: runnerFor('vscode') }],
            ['Roku', { runner: runnerFor('roku') }]
        ])('does not offer Vitest for %s', (_, answers) => {
            expect(offeredFrameworks(answers)).not.toContain(VITEST)
        })

        it('offers only Mocha for the browser runner', () => {
            expect(offeredFrameworks({ runner: runnerFor('component') })).toEqual(['@wdio/mocha-framework$--$mocha'])
        })
    })

    describe('buildTauriBanner', () => {
        it('emits both 2.x plugins for the embedded driver', () => {
            const banner = buildTauriBanner(TauriDriverProviderChoice.Embedded)
            expect(banner).toContain('tauri-plugin-wdio = "2"')
            expect(banner).toContain('tauri-plugin-wdio-webdriver = "2"')
            expect(banner).toContain('"wdio-webdriver:default"')
            expect(banner).toContain("import '@wdio/tauri-plugin'")
        })

        it('emits tauri-driver instructions, without the WebDriver plugin, for the external driver', () => {
            const banner = buildTauriBanner(TauriDriverProviderChoice.External)
            expect(banner).toContain('tauri-plugin-wdio = "2"')
            expect(banner).not.toContain('tauri-plugin-wdio-webdriver')
            expect(banner).toContain('cargo install tauri-driver')
        })

        it('emits the npm driver, without the WebDriver plugin, for CrabNebula', () => {
            const banner = buildTauriBanner(TauriDriverProviderChoice.CrabNebula)
            expect(banner).not.toContain('tauri-plugin-wdio-webdriver')
            expect(banner).not.toContain('cargo install')
            expect(banner).toContain('npm install -D @crabnebula/tauri-driver')
        })

        it('offers the embedded driver first, so --yes picks it', () => {
            const question = QUESTIONNAIRE.find((q) => (q as any).name === 'tauriDriverProvider') as any
            expect(question.choices[0]).toBe(TauriDriverProviderChoice.Embedded)
        })
    })

    describe('buildDioxusBanner', () => {
        it('emits the wdio-dioxus 2.x crate and the dx build', () => {
            const banner = buildDioxusBanner()
            expect(banner).toContain('wdio-dioxus = "2"')
            expect(banner).toContain('wdio_dioxus::install')
            expect(banner).toContain('dx build --desktop')
        })
    })
})
