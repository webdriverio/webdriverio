import { AsyncLocalStorage } from 'node:async_hooks'
import path from 'node:path'
import url from 'node:url'

import logger from '@wdio/logger'
import { describe, expect, it, vi, afterEach, beforeEach, onTestFinished } from 'vitest'
import { executeHooksWithArgs, initializePlugin } from '@wdio/utils'
import { ConfigParser } from '@wdio/config/node'
import WebDriver from 'webdriver'
import type { Instances } from 'webdriverio'
import { attach, PARALLEL_CONTEXT_STORE_KEY } from 'webdriverio'
import { _setGlobal } from '@wdio/globals'
import { setDefaultOptions, SnapshotService, SoftAssertionService } from 'expect-webdriverio'

import WDIORunner from '../src/index.js'
import BaseReporter from '../src/reporter.js'
import type { CustomStubCommand } from '../src/types.js'

vi.mock('expect-webdriverio', () => ({
    setDefaultOptions: vi.fn(),
    expect: vi.fn(),
    SoftAssertionService: vi.fn(),
    SnapshotService: {
        initiate: vi.fn().mockReturnValue({
            results: ['foobar']
        })
    }
}))
vi.mock('webdriverio', () => import(path.join(process.cwd(), '__mocks__', 'webdriverio')))
vi.mock('@wdio/utils', () => import(path.join(process.cwd(), '__mocks__', '@wdio/utils')))
vi.mock('@wdio/logger', () => import(path.join(process.cwd(), '__mocks__', '@wdio/logger')))
vi.mock('@wdio/globals', () => ({
    _setGlobal: vi.fn()
}))

type BrowserObject = WebdriverIO.Browser
type MultiRemoteBrowserObject = WebdriverIO.MultiRemoteBrowser

describe('wdio-runner', () => {
    beforeEach(() => {
        vi.mocked(_setGlobal).mockClear()
        vi.mocked(setDefaultOptions).mockClear()
        // as Node, which calls the callback when it wrote the message to the IPC channel
        process.send = vi.fn((_message: unknown, _handle?: unknown, _options?: unknown, callback?: (err: Error | null) => void) => {
            callback?.(null)
            return true
        }) as unknown as typeof process.send
    })

    describe('endSession', () => {
        it('should work normally when called after framework run', async () => {
            const hook = vi.fn()
            const runner = new WDIORunner()
            runner['_shutdown'] = vi.fn()
            runner['_browser'] = {
                deleteSession: vi.fn(),
                sessionId: '123',
                config: { afterSession: [hook] }
            } as unknown as BrowserObject
            runner['_config'] = { logLevel: 'info', afterSession: [hook] } as any
            await runner.endSession()
            expect(executeHooksWithArgs).toBeCalledWith(
                'afterSession',
                [hook],
                [{ logLevel: 'info', afterSession: [hook] }, {}, undefined])
            expect(runner['_browser'].deleteSession).toBeCalledTimes(1)
            expect(!runner['_browser'].sessionId).toBe(true)
            expect(runner['_shutdown']).toBeCalledTimes(0)
        })

        it('should skip teardown when no session was created', async () => {
            const runner = new WDIORunner()
            runner['_config'] = { afterSession: [vi.fn()] } as any
            await runner.endSession()
            expect(executeHooksWithArgs).not.toBeCalled()
            expect(attach).not.toBeCalled()
        })

        it('should attach and clean up in a fresh watch-mode shutdown worker when _config is unset', async () => {
            const runner = new WDIORunner()
            const deleteSession = vi.fn().mockResolvedValue(undefined)
            vi.mocked(attach).mockResolvedValueOnce({
                sessionId: 'watch-sid',
                capabilities: { browserName: 'chrome', 'wdio:driverPID': 9999 },
                deleteSession
            } as any)

            await runner.endSession({
                specs: ['/path/to/spec.js'],
                args: {
                    config: {
                        sessionId: 'watch-sid',
                        hostname: 'localhost',
                        port: 9515,
                        watch: true
                    },
                    capabilities: { browserName: 'chrome', 'wdio:driverPID': 9999 }
                }
            })

            expect(attach).toBeCalledWith(expect.objectContaining({
                sessionId: 'watch-sid',
                capabilities: { browserName: 'chrome', 'wdio:driverPID': 9999 }
            }))
            expect(deleteSession).toBeCalledTimes(1)
            expect(executeHooksWithArgs).toBeCalledWith(
                'afterSession',
                [],
                [
                    expect.objectContaining({ sessionId: 'watch-sid' }),
                    { browserName: 'chrome', 'wdio:driverPID': 9999 },
                    ['/path/to/spec.js']
                ]
            )
        })

        it('should attach and clean up all multi-remote sessions in a fresh watch-mode shutdown worker', async () => {
            const runner = new WDIORunner()
            const instances: Record<string, { sessionId?: string, capabilities: Record<string, unknown>, deleteSession: ReturnType<typeof vi.fn> }> = {
                browserA: {
                    sessionId: 'sid-a',
                    capabilities: { browserName: 'chrome', 'wdio:driverPID': 1001 },
                    deleteSession: vi.fn().mockResolvedValue(undefined)
                },
                browserB: {
                    sessionId: 'sid-b',
                    capabilities: { browserName: 'firefox', 'wdio:driverPID': 1002 },
                    deleteSession: vi.fn().mockResolvedValue(undefined)
                }
            }
            vi.mocked(attach)
                .mockResolvedValueOnce(instances.browserA as any)
                .mockResolvedValueOnce(instances.browserB as any)

            const shutdownConfig = {
                hostname: 'localhost',
                watch: true
            }
            await runner.endSession({
                specs: ['/path/to/multi.spec.js'],
                args: {
                    config: shutdownConfig,
                    watch: true,
                    isMultiRemote: true,
                    instances: {
                        browserA: {
                            sessionId: 'sid-a',
                            port: 1111,
                            capabilities: { browserName: 'chrome', 'wdio:driverPID': 1001 }
                        },
                        browserB: {
                            sessionId: 'sid-b',
                            port: 2222
                        }
                    },
                    capabilities: {
                        browserA: { capabilities: { browserName: 'chrome' } },
                        browserB: { capabilities: { browserName: 'firefox', 'wdio:driverPID': 1002 } }
                    }
                }
            })

            const paramsA = {
                hostname: 'localhost',
                watch: true,
                capabilities: { browserName: 'chrome', 'wdio:driverPID': 1001 },
                sessionId: 'sid-a',
                port: 1111
            }
            const paramsB = {
                hostname: 'localhost',
                watch: true,
                capabilities: { browserName: 'firefox', 'wdio:driverPID': 1002 },
                sessionId: 'sid-b',
                port: 2222
            }
            expect(attach).toBeCalledTimes(2)
            expect(attach).toHaveBeenNthCalledWith(1, { ...paramsA, options: paramsA })
            expect(attach).toHaveBeenNthCalledWith(2, { ...paramsB, options: paramsB })
            expect(instances.browserA.deleteSession).toBeCalledTimes(1)
            expect(instances.browserB.deleteSession).toBeCalledTimes(1)
            expect(instances.browserA.sessionId).toBeUndefined()
            expect(instances.browserB.sessionId).toBeUndefined()
            expect(executeHooksWithArgs).toBeCalledWith(
                'afterSession',
                [],
                [
                    shutdownConfig,
                    {
                        browserA: { browserName: 'chrome', 'wdio:driverPID': 1001 },
                        browserB: { browserName: 'firefox', 'wdio:driverPID': 1002 }
                    },
                    ['/path/to/multi.spec.js']
                ]
            )
        })

        it('should attach and clean up multi-remote sessions when instances are provided on payload.args.config', async () => {
            const runner = new WDIORunner()
            const instances: Record<string, { sessionId?: string, capabilities: Record<string, unknown>, deleteSession: ReturnType<typeof vi.fn> }> = {
                browserA: {
                    sessionId: 'cfg-sid-a',
                    capabilities: { browserName: 'chrome', 'wdio:driverPID': 2001 },
                    deleteSession: vi.fn().mockResolvedValue(undefined)
                },
                browserB: {
                    sessionId: 'cfg-sid-b',
                    capabilities: { browserName: 'edge', 'wdio:driverPID': 2002 },
                    deleteSession: vi.fn().mockResolvedValue(undefined)
                }
            }
            vi.mocked(attach)
                .mockResolvedValueOnce(instances.browserA as any)
                .mockResolvedValueOnce(instances.browserB as any)

            const shutdownConfig = {
                hostname: 'localhost',
                watch: true,
                instances: {
                    browserA: { sessionId: 'cfg-sid-a', port: 3111 },
                    browserB: { sessionId: 'cfg-sid-b', port: 3222 }
                }
            }
            await runner.endSession({
                specs: ['/path/to/config-multi.spec.js'],
                args: {
                    config: shutdownConfig,
                    capabilities: {
                        browserA: { browserName: 'chrome', 'wdio:driverPID': 2001 },
                        browserB: { browserName: 'edge', 'wdio:driverPID': 2002 }
                    }
                }
            })

            const paramsA = {
                hostname: 'localhost',
                watch: true,
                capabilities: { browserName: 'chrome', 'wdio:driverPID': 2001 },
                sessionId: 'cfg-sid-a',
                port: 3111
            }
            const paramsB = {
                hostname: 'localhost',
                watch: true,
                capabilities: { browserName: 'edge', 'wdio:driverPID': 2002 },
                sessionId: 'cfg-sid-b',
                port: 3222
            }
            expect(attach).toBeCalledTimes(2)
            expect(attach).toHaveBeenNthCalledWith(1, { ...paramsA, options: paramsA })
            expect(attach).toHaveBeenNthCalledWith(2, { ...paramsB, options: paramsB })
            expect(instances.browserA.deleteSession).toBeCalledTimes(1)
            expect(instances.browserB.deleteSession).toBeCalledTimes(1)
            expect(instances.browserA.sessionId).toBeUndefined()
            expect(instances.browserB.sessionId).toBeUndefined()
            expect(executeHooksWithArgs).toBeCalledWith(
                'afterSession',
                [],
                [
                    shutdownConfig,
                    {
                        browserA: { browserName: 'chrome', 'wdio:driverPID': 2001 },
                        browserB: { browserName: 'edge', 'wdio:driverPID': 2002 }
                    },
                    ['/path/to/config-multi.spec.js']
                ]
            )
        })

        it('should clean up all multi-remote instances and fall back to raw WebDriver teardown when one browser is already closed', async () => {
            const log = logger('@wdio/runner')
            vi.spyOn(log, 'warn').mockImplementation(() => {})
            const runner = new WDIORunner()
            runner['_cid'] = '0-0'

            const fallbackBrowserA = {
                sessionId: 'sid-a',
                capabilities: { browserName: 'chrome', 'wdio:driverPID': 1001 },
                deleteSession: vi.fn().mockResolvedValue(undefined)
            }
            const browserB = {
                sessionId: 'sid-b',
                capabilities: { browserName: 'firefox', 'wdio:driverPID': 1002 },
                deleteSession: vi.fn().mockResolvedValue(undefined)
            }
            vi.mocked(attach)
                .mockRejectedValueOnce(new Error('no such window: target window already closed'))
                .mockResolvedValueOnce(browserB as any)
            const attachToSessionSpy = vi.spyOn(WebDriver, 'attachToSession').mockReturnValueOnce(fallbackBrowserA as any)
            onTestFinished(() => { attachToSessionSpy.mockRestore() })

            const shutdownConfig = { hostname: 'localhost', watch: true }
            await expect(runner.endSession({
                specs: ['/path/to/closed-multi.spec.js'],
                args: {
                    config: shutdownConfig,
                    watch: true,
                    isMultiRemote: true,
                    instances: {
                        browserA: {
                            sessionId: 'sid-a',
                            port: 1111,
                            capabilities: { browserName: 'chrome', 'wdio:driverPID': 1001, webSocketUrl: 'ws://127.0.0.1:9222/session' }
                        },
                        browserB: {
                            sessionId: 'sid-b',
                            port: 2222,
                            capabilities: { browserName: 'firefox', 'wdio:driverPID': 1002 }
                        }
                    }
                }
            })).resolves.toBeUndefined()

            expect(attachToSessionSpy).toBeCalledTimes(1)
            expect(attachToSessionSpy).toBeCalledWith(expect.objectContaining({
                sessionId: 'sid-a',
                port: 1111,
                capabilities: { browserName: 'chrome', 'wdio:driverPID': 1001 }
            }))
            expect(fallbackBrowserA.deleteSession).toBeCalledTimes(1)
            expect(browserB.deleteSession).toBeCalledTimes(1)
            expect(process.send).toBeCalledWith({ origin: 'worker', name: 'sessionEnded', cid: '0-0' })
            expect(executeHooksWithArgs).toBeCalledWith(
                'afterSession',
                [],
                [
                    shutdownConfig,
                    {
                        browserA: { browserName: 'chrome', 'wdio:driverPID': 1001, webSocketUrl: 'ws://127.0.0.1:9222/session' },
                        browserB: { browserName: 'firefox', 'wdio:driverPID': 1002 }
                    },
                    ['/path/to/closed-multi.spec.js']
                ]
            )
        })

        it('should still clean up remaining multi-remote instances when a custom protocol instance fails to attach', async () => {
            const log = logger('@wdio/runner')
            vi.spyOn(log, 'error').mockImplementation(() => {})
            const runner = new WDIORunner()
            const browserB = {
                sessionId: 'sid-b',
                capabilities: { browserName: 'firefox' },
                deleteSession: vi.fn().mockResolvedValue(undefined)
            }
            vi.mocked(attach)
                .mockRejectedValueOnce(new Error('session closed'))
                .mockResolvedValueOnce(browserB as any)
            const attachToSessionSpy = vi.spyOn(WebDriver, 'attachToSession')
            onTestFinished(() => { attachToSessionSpy.mockRestore() })

            await expect(runner.endSession({
                specs: ['/path/to/custom-proto.spec.js'],
                args: {
                    config: { hostname: 'localhost', watch: true, automationProtocol: './custom-protocol.js' },
                    watch: true,
                    isMultiRemote: true,
                    instances: {
                        browserA: { sessionId: 'sid-a', port: 1111, capabilities: { browserName: 'chrome' } },
                        browserB: { sessionId: 'sid-b', port: 2222, capabilities: { browserName: 'firefox' } }
                    }
                }
            })).resolves.toBeUndefined()

            expect(attachToSessionSpy).not.toBeCalled()
            expect(browserB.deleteSession).toBeCalledTimes(1)
            expect(log.error).toHaveBeenCalledWith(expect.stringContaining('Failed to attach to session of "browserA": session closed'))
            expect(executeHooksWithArgs).toBeCalledWith(
                'afterSession',
                [],
                [
                    expect.objectContaining({ automationProtocol: './custom-protocol.js' }),
                    {
                        browserA: { browserName: 'chrome' },
                        browserB: { browserName: 'firefox' }
                    },
                    ['/path/to/custom-proto.spec.js']
                ]
            )
        })

        it('should fall back to raw WebDriver teardown for a single watch session when the browser is already closed', async () => {
            const log = logger('@wdio/runner')
            vi.spyOn(log, 'warn').mockImplementation(() => {})
            const runner = new WDIORunner()
            const fallbackBrowser = {
                sessionId: 'watch-sid',
                capabilities: { browserName: 'chrome', 'wdio:driverPID': 9999 },
                deleteSession: vi.fn().mockResolvedValue(undefined)
            }
            vi.mocked(attach).mockRejectedValueOnce(new Error('invalid session id'))
            const attachToSessionSpy = vi.spyOn(WebDriver, 'attachToSession').mockReturnValueOnce(fallbackBrowser as any)
            onTestFinished(() => { attachToSessionSpy.mockRestore() })

            await expect(runner.endSession({
                specs: ['/path/to/spec.js'],
                args: {
                    config: { sessionId: 'watch-sid', hostname: 'localhost', port: 9515, watch: true },
                    capabilities: { browserName: 'chrome', 'wdio:driverPID': 9999 }
                }
            })).resolves.toBeUndefined()

            expect(attachToSessionSpy).toBeCalledTimes(1)
            expect(fallbackBrowser.deleteSession).toBeCalledTimes(1)
            expect(executeHooksWithArgs).toBeCalledTimes(1)
        })

        it('should work normally when called after framework run in multi-remote', async () => {
            const hook = vi.fn()
            const runner = new WDIORunner()
            runner['_isMultiRemote'] = true
            runner['_shutdown'] = vi.fn()
            const instances: Record<string, { sessionId?: string, deleteSession: () => Promise<void> }> = {
                foo: { sessionId: '123', deleteSession: vi.fn() },
                bar: { sessionId: '456', deleteSession: vi.fn() }
            }
            runner['_browser'] = {
                deleteSession: vi.fn(),
                instances: ['foo', 'bar'],
                getInstance: vi.fn((name: string) => instances[name]),
                capabilities: {
                    foo: {
                        browserName: 'Chrome'
                    },
                    bar: {
                        browserName: 'Chrome'
                    }
                },
                config: { afterSession: [hook] }
            } as any
            runner['_config'] = { logLevel: 'error', afterSession: [hook] } as any
            await runner.endSession()
            expect(executeHooksWithArgs).toBeCalledWith(
                'afterSession',
                [hook],
                [{ logLevel: 'error', afterSession: [hook] }, { foo: undefined, bar: undefined }, undefined])
            expect(instances.foo.deleteSession).toBeCalledTimes(1)
            expect(instances.bar.deleteSession).toBeCalledTimes(1)
            expect(runner['_browser']!.deleteSession).not.toBeCalled()
            expect(!(runner['_browser'] as unknown as MultiRemoteBrowserObject).getInstance('foo').sessionId).toBe(true)
            expect(!(runner['_browser'] as unknown as MultiRemoteBrowserObject).getInstance('bar').sessionId).toBe(true)
            expect(runner['_shutdown']).toBeCalledTimes(0)
        })

        it('should still end the worker when the session is already gone', async () => {
            const log = logger('wdio-runner')
            vi.spyOn(log, 'error').mockImplementation(() => {})
            const hook = vi.fn()
            const runner = new WDIORunner()
            runner['_cid'] = '0-0'
            runner['_browser'] = {
                deleteSession: vi.fn().mockRejectedValue(new Error('invalid session id: A session is either terminated or not started')),
                sessionId: '123'
            } as unknown as BrowserObject
            runner['_config'] = { afterSession: [hook] } as any

            await expect(runner.endSession()).resolves.toBeUndefined()

            expect(log.error).toHaveBeenCalledWith(expect.stringContaining('Failed to end the session: invalid session id'))
            expect(log.error).toHaveBeenCalledWith(expect.stringContaining('Close it manually if needed.'))
            expect(process.send).toBeCalledWith({ origin: 'worker', name: 'sessionEnded', cid: '0-0' })
            expect(runner['_browser']!.sessionId).toBeUndefined()
            expect(executeHooksWithArgs).toBeCalledWith('afterSession', [hook], expect.any(Array))
        })

        it('should delete every multi-remote session when one of them is already gone', async () => {
            const log = logger('wdio-runner')
            vi.spyOn(log, 'error').mockImplementation(() => {})
            const runner = new WDIORunner()
            runner['_isMultiRemote'] = true
            const instances: Record<string, { sessionId?: string, capabilities: object, deleteSession: () => Promise<void> }> = {
                foo: { sessionId: '123', capabilities: {}, deleteSession: vi.fn().mockRejectedValue(new Error('fetch failed')) },
                bar: { sessionId: '456', capabilities: {}, deleteSession: vi.fn().mockResolvedValue(undefined) }
            }
            runner['_browser'] = {
                instances: ['foo', 'bar'],
                getInstance: vi.fn((name: string) => instances[name]),
                capabilities: {}
            } as any
            runner['_config'] = { afterSession: [] } as any

            await expect(runner.endSession()).resolves.toBeUndefined()

            expect(instances.foo.deleteSession).toBeCalledTimes(1)
            expect(instances.bar.deleteSession).toBeCalledTimes(1)
            expect(log.error).toHaveBeenCalledTimes(1)
            expect(log.error).toHaveBeenCalledWith(expect.stringContaining('Failed to end the session of "foo": fetch failed'))
            expect(instances.foo.sessionId).toBeUndefined()
            expect(instances.bar.sessionId).toBeUndefined()
            expect(executeHooksWithArgs).toBeCalledWith('afterSession', [], expect.any(Array))
        })
    })

    describe('run', () => {
        beforeEach(() => {
            // @ts-expect-error mock private
            vi.spyOn(ConfigParser.prototype, 'addConfigFile').mockReturnValue(undefined)
        })

        afterEach(() => {
            vi.spyOn(ConfigParser.prototype, 'initialize').mockRestore()
            // @ts-expect-error mock private
            vi.spyOn(ConfigParser.prototype, 'addConfigFile').mockRestore()
            vi.spyOn(ConfigParser.prototype, 'getConfig').mockRestore()
        })

        it('should shut down when config initialization fails', async () => {
            vi.spyOn(ConfigParser.prototype, 'initialize').mockRejectedValueOnce(new Error('ups'))
            const runner = new WDIORunner()
            runner['_shutdown'] = vi.fn()
            await runner.run({ args: {}, configFile: '/foo/bar' } as any)
            expect(runner['_shutdown']).toBeCalledWith(1, undefined, true)
        })

        it('should run session hooks and return framework failures', async () => {
            const runner = new WDIORunner()
            const beforeSession = vi.fn()
            const before = vi.fn()
            const caps = { browserName: '123' }
            const specs = ['foobar']
            const config:any = {
                reporters: [],
                before: [before],
                beforeSession: [beforeSession],
                framework: 'testWithFailures',
                runner: 'local'
            }
            vi.spyOn(ConfigParser.prototype, 'getConfig').mockReturnValue(config)

            runner['_shutdown'] = vi.fn()
            const stubBrowser = {
                capabilities: { browserName: 'chrome' },
                options: {}
            }
            runner['_initSession'] = vi.fn().mockReturnValue(stubBrowser)
            await runner.run({
                args: { reporters: [] },
                cid: '0-0',
                retries: 2,
                caps,
                specs,
                configFile: '/foo/bar'
            })

            expect(runner['_shutdown']).toBeCalledWith(123, 2)
            expect(executeHooksWithArgs).toBeCalledWith('beforeSession', [beforeSession], [config, {
                browserName: '123'
            }, ['foobar'], '0-0'])
            expect(executeHooksWithArgs).toBeCalledWith('before', config.before, [caps, specs, stubBrowser])

            // session capabilities should be passed to reporter
            expect(runner['_reporter']?.caps).toEqual({ browserName: 'chrome' })
        })

        it('should shut down and report when the session is already gone at the end', async () => {
            const log = logger('wdio-runner')
            vi.spyOn(log, 'error').mockImplementation(() => {})
            const runner = new WDIORunner()
            const config: any = {
                reporters: [],
                before: [],
                beforeSession: [],
                framework: 'testWithFailures',
                runner: 'local'
            }
            vi.spyOn(ConfigParser.prototype, 'getConfig').mockReturnValue(config)
            runner['_shutdown'] = vi.fn().mockResolvedValue(123)
            const stubBrowser = {
                sessionId: '123',
                capabilities: { browserName: 'chrome' },
                options: {},
                deleteSession: vi.fn().mockRejectedValue(new Error('invalid session id'))
            }
            runner['_initSession'] = vi.fn().mockImplementation(async () => {
                runner['_browser'] = stubBrowser as unknown as BrowserObject
                return stubBrowser
            })

            await expect(runner.run({
                args: { reporters: [] },
                cid: '0-0',
                retries: 0,
                caps: { browserName: '123' },
                specs: ['foobar'],
                configFile: '/foo/bar'
            })).resolves.toBe(123)

            expect(stubBrowser.deleteSession).toBeCalledTimes(1)
            expect(process.send).toBeCalledWith({ origin: 'worker', name: 'sessionEnded', cid: '0-0' })
            expect(runner['_shutdown']).toBeCalledWith(123, 0)
        })

        it('should send the post-beforeSession retry budget with testFrameworkInit', async () => {
            const runner = new WDIORunner()
            const config: any = {
                reporters: [],
                before: [],
                beforeSession: [vi.fn()],
                specFileRetries: 2,
                framework: 'testWithFailures',
                runner: 'local'
            }
            vi.spyOn(ConfigParser.prototype, 'getConfig').mockReturnValue(config)
            vi.mocked(executeHooksWithArgs).mockImplementation(async (name: unknown, _hooks: unknown, args: unknown) => {
                if (name === 'beforeSession') {
                    (args as any[])[0].specFileRetries = 5
                }
                return []
            })
            onTestFinished(() => vi.mocked(executeHooksWithArgs).mockReset())

            runner['_shutdown'] = vi.fn()
            runner['_initSession'] = vi.fn().mockReturnValue({
                capabilities: { browserName: 'chrome' },
                options: {}
            })
            await runner.run({
                args: { reporters: [] },
                cid: '0-0',
                retries: -1,
                caps: { browserName: '123' },
                specs: ['foobar'],
                configFile: '/foo/bar'
            })

            expect(process.send).toBeCalledWith(expect.objectContaining({
                name: 'testFrameworkInit',
                // budget overridden in `beforeSession` (5) minus the -1 launcher
                // sentinel, mirroring the `sessionStarted` accounting
                specFileRetries: 6
            }))
        })

        it('should hand the browser to the framework before running it', async () => {
            const calls: string[] = []
            const stubBrowser = { capabilities: {}, options: {} }
            const framework: any = {
                init: () => framework,
                hasTests: () => true,
                setBrowser: vi.fn(() => calls.push('setBrowser')),
                run: vi.fn(async () => { calls.push('run'); return 0 })
            }
            vi.mocked(initializePlugin).mockResolvedValueOnce({ default: framework } as any)
            vi.spyOn(ConfigParser.prototype, 'getConfig').mockReturnValue({
                framework: 'testNoFailures', reporters: [], beforeSession: [], runner: 'local'
            } as any)
            const runner = new WDIORunner()
            runner['_shutdown'] = vi.fn()
            runner['_initSession'] = vi.fn().mockReturnValue(stubBrowser)
            await runner.run({ args: {}, caps: {}, configFile: '/bar/foo' } as any)

            expect(framework.setBrowser).toBeCalledWith(stubBrowser)
            expect(calls).toEqual(['setBrowser', 'run'])
        })

        it('should return failures count', async () => {
            const runner = new WDIORunner()
            const config: any = {
                framework: 'testNoFailures',
                reporters: [],
                beforeSession: [],
                runner: 'local'
            }
            vi.spyOn(ConfigParser.prototype, 'getConfig').mockReturnValue(config)
            runner['_initSession'] = vi.fn().mockReturnValue({ options: { capabilities: {} } })
            const failures = await runner.run({ args: {}, caps: {}, configFile: '/bar/foo' } as any)

            expect(failures).toBe(0)
        })

        it('should start the pre-session stub without a side-channel protocol field', async () => {
            const runner = new WDIORunner()
            const config: any = {
                framework: 'testNoFailures',
                reporters: [],
                beforeSession: [],
                runner: 'local',
                automationProtocol: 'webdriver'
            }
            vi.spyOn(ConfigParser.prototype, 'getConfig').mockReturnValue(config)
            runner['_shutdown'] = vi.fn()
            const startSession = vi.spyOn(runner as any, '_startSession').mockResolvedValue({
                capabilities: { browserName: 'chrome' },
                options: {}
            })
            runner['_initSession'] = vi.fn().mockResolvedValue({
                capabilities: { browserName: 'chrome' },
                options: {},
                sessionId: 'sid'
            })

            await runner.run({
                args: { reporters: [] },
                cid: '0-0',
                caps: { browserName: 'chrome' },
                specs: ['foobar'],
                configFile: '/foo/bar'
            } as any)

            const stubConfig = startSession.mock.calls[0][0]
            expect(stubConfig.automationProtocol).toBe('./protocol-stub.js')
            expect(stubConfig).not.toHaveProperty('_automationProtocol')
            expect(config.automationProtocol).toBe('webdriver')
        })

        it('should leave the session open in watch mode', async () => {
            const runner = new WDIORunner()
            const config: any = {
                framework: 'testNoFailures',
                reporters: [],
                beforeSession: [],
                runner: 'local'
            }
            vi.spyOn(ConfigParser.prototype, 'getConfig').mockReturnValue(config)
            runner['_startSession'] = vi.fn().mockReturnValue({ })
            runner['_initSession'] = vi.fn().mockReturnValue({ options: { capabilities: {} } })
            const endSession = vi.spyOn(runner, 'endSession').mockResolvedValue(undefined)

            expect(await runner.run({ args: { watch: true }, caps: {}, configFile: '/foo/bar' } as any)).toBe(0)
            expect(endSession).not.toBeCalled()

            endSession.mockClear()
            expect(await runner.run({ args: {}, caps: {}, configFile: '/foo/bar' } as any)).toBe(0)
            expect(endSession).toBeCalledTimes(1)
        })

        it.each([
            [undefined, true],
            [true, true],
            [false, false]
        ])('should pass autoAssertOnTestEnd=%s to the soft assertion service as %s', async (value, expected) => {
            vi.mocked(SoftAssertionService).mockClear()
            const runner = new WDIORunner()
            const config: any = {
                framework: 'testNoFailures',
                reporters: [],
                beforeSession: [],
                runner: 'local',
                autoAssertOnTestEnd: value
            }
            vi.spyOn(ConfigParser.prototype, 'getConfig').mockReturnValue(config)
            runner['_browser'] = { url: vi.fn(url => url) } as unknown as BrowserObject
            runner['_startSession'] = vi.fn().mockReturnValue({ })
            runner['_initSession'] = vi.fn().mockReturnValue({ options: { capabilities: {} } })
            await runner.run({ args: { watch: true }, caps: {}, configFile: '/foo/bar' } as any)

            expect(SoftAssertionService).toBeCalledWith({ autoAssertOnTestEnd: expected })
        })

        it('should attach snapshot service to service list', async () => {
            const runner = new WDIORunner()
            const config: any = {
                framework: 'testNoFailures',
                reporters: [],
                beforeSession: [],
                runner: 'local',
                updateSnapshots: 'do it',
                resolveSnapshotPath: 'resolve me'
            }
            vi.spyOn(ConfigParser.prototype, 'getConfig').mockReturnValue(config)
            const addServiceSpy = vi.spyOn(ConfigParser.prototype, 'addService')
            runner['_browser'] = { url: vi.fn(url => url) } as unknown as BrowserObject
            runner['_startSession'] = vi.fn().mockReturnValue({ })
            runner['_initSession'] = vi.fn().mockReturnValue({ options: { capabilities: {} } })
            await runner.run({ args: { watch: true }, caps: {}, configFile: '/foo/bar' } as any)

            expect(addServiceSpy).toBeCalledWith({
                results: ['foobar']
            })
            expect(SnapshotService.initiate).toBeCalledWith({
                updateState: 'do it',
                resolveSnapshotPath: 'resolve me'
            })
            // sent with a callback, for the runner to wait until the launcher got it
            expect(process.send).toBeCalledWith({
                origin: 'worker',
                name: 'snapshot',
                content: ['foobar']
            }, undefined, undefined, expect.any(Function))
        })

        it('should set failures to 1 in case of error', async () => {
            const runner = new WDIORunner()
            const config:any = {
                framework: 'testThrows',
                reporters: [],
                beforeSession: [],
                runner: 'local'
            }
            vi.spyOn(ConfigParser.prototype, 'getConfig').mockReturnValue(config)
            runner['_initSession'] = vi.fn().mockReturnValue({ options: { capabilities: {} } })
            runner.emit = vi.fn()
            const failures = await runner.run({ args: {}, caps: {}, configFile: '/foo/bar' } as any)

            expect(failures).toBe(1)
            expect(vi.mocked(runner.emit).mock.calls[0])
                .toEqual(['error', new Error('framework testThrows failed')])
        })

        it('should return if sigintWasCalled', async () => {
            const runner = new WDIORunner()
            const caps = { browserName: '123' }
            const specs = ['foobar']
            const config: any = {
                framework: 'testThrows',
                reporters: [],
                beforeSession: [],
                runner: 'local'
            }
            vi.spyOn(ConfigParser.prototype, 'getConfig').mockReturnValue(config)
            runner['_shutdown'] = vi.fn()
            runner.endSession = vi.fn()
            runner['_initSession'] = vi.fn().mockReturnValue({})
            runner['_sigintWasCalled'] = true
            await runner.run({
                args: { reporters: [] },
                cid: '0-0',
                caps,
                specs,
                configFile: '/foo/bar',
                retries: 0
            })

            expect(runner.endSession).toBeCalledTimes(1)
            expect(runner['_shutdown']).toBeCalledWith(0, 0, true)
        })

        it('should not initSession if there are no tests to run', async () => {
            const runner = new WDIORunner()
            const config: any = {
                framework: 'testNoTests',
                reporters: [],
                beforeSession: [],
                runner: 'local'
            }
            vi.spyOn(ConfigParser.prototype, 'getConfig').mockReturnValue(config)
            runner['_shutdown'] = vi.fn().mockImplementation((arg) => arg)
            runner['_initSession'] = vi.fn()

            expect(await runner.run({ args: {}, caps: {}, configFile: '/foo/bar' } as any)).toBe(0)
            expect(runner['_shutdown']).toBeCalledWith(0, undefined, true)
            expect(runner['_initSession']).not.toBeCalled()
        })

        it('should shutdown if session was not created', async () => {
            const runner = new WDIORunner()
            const caps = { browserName: '123' }
            const specs = ['foobar']
            const config: any = {
                framework: 'testNoFailures',
                reporters: [],
                beforeSession: [],
                after: 'foobar',
                runner: 'local'
            }
            vi.spyOn(ConfigParser.prototype, 'getConfig').mockReturnValue(config)
            runner['_shutdown'] = vi.fn().mockReturnValue('_shutdown')
            runner.endSession = vi.fn()
            runner['_initSession'] = vi.fn().mockReturnValue(null)
            expect(await runner.run({
                args: { reporters: [] },
                cid: '0-0',
                caps,
                specs,
                configFile: '/foo/bar',
                retries: 0
            })).toBe('_shutdown')

            expect(runner['_shutdown']).toBeCalledWith(1, 0, true)
            expect(executeHooksWithArgs).toBeCalledWith(
                'after',
                'foobar',
                [1, caps, specs]
            )

            // user defined capabilities should be used until
            // browser session is started
            expect(runner['_reporter']?.caps).toEqual(caps)
        })

        it('should call afterSession hook when session initialization fails', async () => {
            const afterSessionHook = vi.fn()
            const runner = new WDIORunner()
            const caps = { browserName: '123' }
            const specs = ['foobar']
            const config: any = {
                framework: 'testNoFailures',
                reporters: [],
                beforeSession: [],
                after: [],
                afterSession: [afterSessionHook],
                runner: 'local'
            }
            vi.spyOn(ConfigParser.prototype, 'getConfig').mockReturnValue(config)
            runner['_shutdown'] = vi.fn().mockReturnValue('_shutdown')
            runner['_initSession'] = vi.fn().mockReturnValue(null)

            await runner.run({
                args: { reporters: [] },
                cid: '0-0',
                caps,
                specs,
                configFile: '/foo/bar',
                retries: 0
            })

            // afterSession must run to allow services to clean up resources
            // allocated during beforeSession, even when browser init fails
            expect(executeHooksWithArgs).toBeCalledWith(
                'afterSession',
                [afterSessionHook],
                expect.any(Array)
            )
        })

        describe('error that no framework reports', () => {
            const startWith = (frameworkRun: () => unknown, args: Record<string, unknown> = {}, browser: Record<string, unknown> = {}, caps: Record<string, unknown> = {}) => {
                const runner = new WDIORunner()
                const config: any = { reporters: [], before: [], beforeSession: [], framework: 'late', runner: 'local' }
                vi.spyOn(ConfigParser.prototype, 'getConfig').mockReturnValue(config)
                vi.mocked(initializePlugin).mockResolvedValueOnce({
                    default: { init () { return this }, hasTests: () => true, run: frameworkRun }
                } as any)
                const stub = { capabilities: {}, options: {}, ...browser }
                runner['_initSession'] = vi.fn().mockImplementation(async () => {
                    runner['_browser'] = stub as unknown as BrowserObject
                    return stub
                })
                const errors: { message: string }[] = []
                const exits: number[] = []
                runner.on('error', (err) => errors.push(err))
                runner.on('exit', (code) => exits.push(code))
                const done = runner.run({ args: { reporters: [], ...args }, cid: '0-0', retries: 0, caps, specs: ['foobar'], configFile: '/foo/bar' })
                return { runner, errors, exits, done }
            }
            const runWith = async (frameworkRun: () => unknown, args: Record<string, unknown> = {}) => {
                const { done, ...rest } = startWith(frameworkRun, args)
                return { ...rest, failures: await done }
            }
            const runnerEnds = () => vi.mocked(BaseReporter.prototype.emit).mock.calls.filter(([event]) => event === 'runner:end')
            const lateRejection = () => process.emit('uncaughtException', new Error('late rejection'), 'unhandledRejection')
            const never = () => new Promise(() => {})

            // Jasmine removes every listener during its run and puts them back after it, so do the same here
            const withOnlyRunnerListeners = () => {
                const saved = process.listeners('uncaughtException')
                process.removeAllListeners('uncaughtException')
                onTestFinished(() => {
                    process.removeAllListeners('uncaughtException')
                    saved.forEach((listener) => process.on('uncaughtException', listener))
                })
            }

            it('keeps the worker alive, shows the error and fails the run', async () => {
                withOnlyRunnerListeners()
                const log = logger('@wdio/runner')
                vi.spyOn(log, 'error').mockImplementation(() => {})
                const late = new Error('late rejection')
                let listeners = 0
                const { errors, exits, failures } = await runWith(() => {
                    listeners = process.listenerCount('uncaughtException')
                    process.emit('uncaughtException', late, 'unhandledRejection')
                    return 0
                })

                expect(listeners).toBe(1)
                expect(failures).toBe(1)
                expect(exits).toEqual([1])
                expect(errors).toHaveLength(1)
                expect(errors[0].message).toContain('Unhandled promise rejection')
                expect(errors[0].message).toContain(late.stack)
                expect(log.error).toBeCalledWith(errors[0].message)
            })

            it('also fails the run when Node\'s domain module adds its own listener', async () => {
                withOnlyRunnerListeners()
                await import('node:domain')
                const log = logger('@wdio/runner')
                vi.spyOn(log, 'error').mockImplementation(() => {})
                let listeners: string[] = []
                const { errors, failures } = await runWith(() => {
                    listeners = process.listeners('uncaughtException').map((listener) => listener.name)
                    process.emit('uncaughtException', new Error('late rejection'), 'unhandledRejection')
                    return 0
                })

                expect(listeners).toContain('domainUncaughtExceptionClear')
                expect(failures).toBe(1)
                expect(errors).toHaveLength(1)
            })

            it('fails the run for an error that comes after the end of the session', async () => {
                withOnlyRunnerListeners()
                const log = logger('@wdio/runner')
                vi.spyOn(log, 'error').mockImplementation(() => {})
                const { failures, exits } = await runWith(() => {
                    setImmediate(() => process.emit('uncaughtException', new Error('late rejection'), 'unhandledRejection'))
                    return 0
                })

                expect(failures).toBe(1)
                expect(exits).toEqual([1])
            })

            it('keeps the listener with mochaOpts.allowUncaught of a shared config (the Mocha adapter owns that option)', async () => {
                withOnlyRunnerListeners()
                let listeners: string[] = []
                const runner = new WDIORunner()
                const config: any = { reporters: [], before: [], beforeSession: [], framework: 'jasmine', runner: 'local', mochaOpts: { allowUncaught: true } }
                vi.spyOn(ConfigParser.prototype, 'getConfig').mockReturnValue(config)
                vi.mocked(initializePlugin).mockResolvedValueOnce({
                    default: { init () { return this }, hasTests: () => true, run: () => {
                        listeners = process.listeners('uncaughtException').map((listener) => listener.name)
                        return 0
                    } }
                } as any)
                runner['_initSession'] = vi.fn().mockReturnValue({ capabilities: {}, options: {} })
                await runner.run({ args: { reporters: [] }, cid: '0-0', retries: 0, caps: {}, specs: ['foobar'], configFile: '/foo/bar' })
                expect(listeners).toContain('onLateError')
            })

            describe('forced end', () => {
                beforeEach(() => {
                    withOnlyRunnerListeners()
                    vi.spyOn(logger('@wdio/runner'), 'error').mockImplementation(() => {})
                    vi.spyOn(BaseReporter.prototype, 'emit')
                    return () => { vi.useRealTimers() }
                })

                it('ends the worker with the reports on an uncaught exception', async () => {
                    const deleteSession = vi.fn().mockResolvedValue(undefined)
                    const { errors, exits } = startWith(() => {
                        process.emit('uncaughtException', new Error('timer error'), 'uncaughtException')
                        return never()
                    }, {}, { sessionId: 's', deleteSession })

                    await vi.waitFor(() => expect(exits).toEqual([1]))
                    expect(errors[0].message).toMatch(/^Uncaught error that no test reports/)
                    expect(deleteSession).toBeCalledTimes(1)
                    expect(runnerEnds()).toHaveLength(1)
                    expect(runnerEnds()[0][1]).toMatchObject({ failures: 1 })
                })

                it('runs the shutdown once when the hook resolves after the forced end', async () => {
                    let release = () => {}
                    const { exits, done } = startWith(() => {
                        process.emit('uncaughtException', new Error('timer error'), 'uncaughtException')
                        return new Promise<number>((resolve) => { release = () => resolve(0) })
                    }, {}, { sessionId: 's', deleteSession: vi.fn().mockResolvedValue(undefined) })

                    await vi.waitFor(() => expect(exits).toEqual([1]))
                    release()
                    await done
                    expect(exits).toEqual([1])
                    expect(runnerEnds()).toHaveLength(1)
                })

                it('ends the worker also when closing the session does not answer', async () => {
                    vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout', 'Date'] })
                    const { exits } = startWith(() => {
                        process.emit('uncaughtException', new Error('timer error'), 'uncaughtException')
                        return never()
                    }, {}, { sessionId: 's', deleteSession: vi.fn(never) })

                    await vi.advanceTimersByTimeAsync(4_900)
                    expect(exits).toEqual([])
                    await vi.advanceTimersByTimeAsync(200)
                    await vi.waitFor(() => expect(exits).toEqual([1]))
                })

                it('ends the worker with the reports when a hook waits for the rejected promise', async () => {
                    vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout', 'Date'] })
                    const { errors, exits } = startWith(() => {
                        lateRejection()
                        return never()
                    })

                    await vi.advanceTimersByTimeAsync(59_000)
                    expect(exits).toEqual([])
                    await vi.advanceTimersByTimeAsync(1_000)
                    await vi.waitFor(() => expect(exits).toEqual([1]))
                    expect(errors.map((e) => e.message)).toEqual([
                        expect.stringMatching(/^Unhandled promise rejection that no test reports/),
                        expect.stringMatching(/^The worker did not finish 60s after an unhandled rejection/)
                    ])
                    expect(runnerEnds()).toHaveLength(1)
                })

                it('does not end the worker while reporter events go on', async () => {
                    vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout', 'Date'] })
                    let release = () => {}
                    const { runner, errors, exits, done } = startWith(() => {
                        lateRejection()
                        return new Promise<number>((resolve) => { release = () => resolve(0) })
                    })
                    await vi.advanceTimersByTimeAsync(0)
                    for (let i = 0; i < 12; i++) {
                        runner['_reporter']!.emit('client:beforeCommand', {})
                        await vi.advanceTimersByTimeAsync(10_000)
                    }
                    release()
                    await done
                    expect(exits).toEqual([1])
                    expect(errors).toHaveLength(1)
                })

                it('does not end the worker while a framework listener is there', async () => {
                    vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout', 'Date'] })
                    let release = () => {}
                    const frameworkListener = () => {}
                    const { errors, exits, done } = startWith(() => {
                        lateRejection()
                        process.on('uncaughtException', frameworkListener)
                        return new Promise<number>((resolve) => { release = () => resolve(0) })
                    })

                    await vi.advanceTimersByTimeAsync(120_000)
                    expect(exits).toEqual([])
                    process.removeListener('uncaughtException', frameworkListener)
                    release()
                    await done
                    expect(exits).toEqual([1])
                    expect(errors).toHaveLength(1)
                })

                it.each(['beforeSession', 'before'])('ends the worker as without this listener on an uncaught exception in %s, before the tests start', async (hook) => {
                    const thrown: string[] = []
                    vi.mocked(executeHooksWithArgs).mockImplementation(async (name: string) => {
                        if (name === hook) {
                            try {
                                process.emit('uncaughtException', new Error('service timer error'), 'uncaughtException')
                            } catch (err) {
                                thrown.push((err as Error).message)
                            }
                        }
                        return []
                    })
                    onTestFinished(() => { vi.mocked(executeHooksWithArgs).mockReset() })
                    const { errors, done } = startWith(() => 0, {}, { sessionId: 's', deleteSession: vi.fn().mockResolvedValue(undefined) })

                    await done
                    expect(thrown).toEqual(['service timer error'])
                    expect(errors).toHaveLength(0)
                })

                it('ends the worker with exit code 1 when the watchdog fires before the reporters exist, and starts no session', async () => {
                    vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout', 'Date'] })
                    vi.mocked(executeHooksWithArgs).mockImplementation(async (name: string) => {
                        if (name === 'beforeSession') {
                            lateRejection()
                            // the hook ends after the watchdog
                            await new Promise((resolve) => setTimeout(resolve, 61_000))
                        }
                        return []
                    })
                    onTestFinished(() => { vi.mocked(executeHooksWithArgs).mockReset() })
                    // no framework mock: the run must stop before it loads the framework
                    const runner = new WDIORunner()
                    vi.spyOn(ConfigParser.prototype, 'getConfig').mockReturnValue({ reporters: [], before: [], beforeSession: [], framework: 'late', runner: 'local' } as any)
                    runner['_initSession'] = vi.fn()
                    const exits: number[] = []
                    runner.on('exit', (code) => exits.push(code))
                    runner.on('error', () => {})
                    const done = runner.run({ args: { reporters: [] }, cid: '0-0', retries: 0, caps: {}, specs: ['foobar'], configFile: '/foo/bar' })

                    await vi.advanceTimersByTimeAsync(61_000)
                    expect(await done).toBe(1)
                    expect(exits).toEqual([1])
                    expect(runner['_initSession']).not.toBeCalled()
                    expect(runnerEnds()).toHaveLength(0)
                })

                it('fails the run for a rejection that comes while the reporters write', async () => {
                    vi.spyOn(BaseReporter.prototype, 'waitForSync').mockImplementationOnce(async () => {
                        lateRejection()
                        return true
                    })
                    const { exits, done } = startWith(() => 0)
                    await done
                    expect(exits).toEqual([1])
                })

                it('fails the run for a rejection that Node reports right after the reporters are in sync', async () => {
                    // Node reports an unhandled rejection, e.g. of an `onRunnerEnd` that rejects, after the promise callbacks that end `waitForSync`
                    vi.spyOn(BaseReporter.prototype, 'waitForSync').mockImplementationOnce(async () => {
                        process.nextTick(lateRejection)
                        return true
                    })
                    const { exits, done } = startWith(() => 0)
                    await done
                    expect(exits).toEqual([1])
                })

                it('closes the session once for two uncaught exceptions', async () => {
                    const deleteSession = vi.fn(() => new Promise((resolve) => setTimeout(resolve, 50)))
                    const { exits } = startWith(() => {
                        process.emit('uncaughtException', new Error('first'), 'uncaughtException')
                        process.emit('uncaughtException', new Error('second'), 'uncaughtException')
                        return never()
                    }, {}, { sessionId: 's', deleteSession })
                    await vi.waitFor(() => expect(exits).toEqual([1]))
                    expect(deleteSession).toBeCalledTimes(1)
                    expect(vi.mocked(process.send!).mock.calls.filter(([m]: any) => m.name === 'sessionEnded')).toHaveLength(1)
                })

                it('sends runner:start before runner:end when the worker ends in the before hook', async () => {
                    vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout', 'Date'] })
                    vi.mocked(executeHooksWithArgs).mockImplementation(async (name: string) => {
                        if (name === 'before') {
                            lateRejection()
                            await never()
                        }
                        return []
                    })
                    onTestFinished(() => { vi.mocked(executeHooksWithArgs).mockReset() })
                    const { exits } = startWith(() => 0, {}, { sessionId: 's', deleteSession: vi.fn().mockResolvedValue(undefined) })

                    await vi.advanceTimersByTimeAsync(60_000)
                    await vi.waitFor(() => expect(exits).toEqual([1]))
                    const events = vi.mocked(BaseReporter.prototype.emit).mock.calls.map(([event]) => event)
                    expect(events.filter((e) => e.startsWith('runner:'))).toEqual(['runner:start', 'runner:end'])
                })

                it('keeps the session in watch mode when the worker ends early', async () => {
                    const deleteSession = vi.fn().mockResolvedValue(undefined)
                    const { exits } = startWith(() => {
                        process.emit('uncaughtException', new Error('timer error'), 'uncaughtException')
                        return never()
                    }, { watch: true }, { sessionId: 's', deleteSession })

                    await vi.waitFor(() => expect(exits).toEqual([1]))
                    expect(deleteSession).not.toBeCalled()
                    expect(runnerEnds()).toHaveLength(1)
                })

                it('closes the session in watch mode when the parent does not know it yet', async () => {
                    vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout', 'Date'] })
                    vi.mocked(executeHooksWithArgs).mockImplementation(async (name: string) => {
                        if (name === 'before') {
                            lateRejection()
                            await never()
                        }
                        return []
                    })
                    onTestFinished(() => { vi.mocked(executeHooksWithArgs).mockReset() })
                    const deleteSession = vi.fn().mockResolvedValue(undefined)
                    const { exits } = startWith(() => 0, { watch: true }, { sessionId: 's', deleteSession })

                    await vi.advanceTimersByTimeAsync(60_000)
                    await vi.waitFor(() => expect(exits).toEqual([1]))
                    expect(deleteSession).toBeCalledTimes(1)
                })

                it('keeps the session of a watch rerun, which the parent already knows', async () => {
                    vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout', 'Date'] })
                    vi.mocked(executeHooksWithArgs).mockImplementation(async (name: string) => {
                        if (name === 'before') {
                            lateRejection()
                            await never()
                        }
                        return []
                    })
                    onTestFinished(() => { vi.mocked(executeHooksWithArgs).mockReset() })
                    const deleteSession = vi.fn().mockResolvedValue(undefined)
                    const { exits } = startWith(() => 0, { watch: true, sessionId: 's' }, { sessionId: 's', deleteSession })

                    await vi.advanceTimersByTimeAsync(60_000)
                    await vi.waitFor(() => expect(exits).toEqual([1]))
                    expect(deleteSession).not.toBeCalled()
                })

                it('reports the session again when a reloadSession during a watch run changed it', async () => {
                    const started = startWith(() => {
                        (started.runner['_browser'] as { sessionId: string }).sessionId = 'new'
                        return 0
                    }, { watch: true, sessionId: 's' }, { sessionId: 's', deleteSession: vi.fn().mockResolvedValue(undefined) })
                    await started.done

                    const sessionIds = vi.mocked(process.send!).mock.calls
                        .map(([m]: any) => m)
                        .filter((m: any) => m.name === 'sessionStarted')
                        .map((m: any) => m.content.sessionId)
                    expect(sessionIds).toEqual(['s', 'new'])
                })

                it('reports every multi-remote instance with its session after a reloadSession in a watch run', async () => {
                    const instances: Record<string, { sessionId: string, options: object, capabilities: object }> = {
                        foo: { sessionId: 'foo-1', options: {}, capabilities: {} },
                        bar: { sessionId: 'bar-1', options: {}, capabilities: {} }
                    }
                    const started = startWith(() => {
                        instances.foo.sessionId = 'foo-2'
                        return 0
                    }, { watch: true }, { instances: ['foo', 'bar'], getInstance: (name: string) => instances[name] }, { foo: { capabilities: {} }, bar: { capabilities: {} } })
                    await started.done

                    const messages = vi.mocked(process.send!).mock.calls
                        .map(([m]: any) => m)
                        .filter((m: any) => m.name === 'sessionStarted')
                    expect(messages).toHaveLength(2)
                    expect(messages[1].content.instances).toMatchObject({ foo: { sessionId: 'foo-2' }, bar: { sessionId: 'bar-1' } })
                })

                it('sends one sessionStarted for a run that is not in watch mode', async () => {
                    // keeps the session open until the end, where a watch run would report it again
                    const endSession = vi.spyOn(WDIORunner.prototype, 'endSession').mockResolvedValue(undefined)
                    onTestFinished(() => { endSession.mockRestore() })
                    const { done } = startWith(() => 0, {}, { sessionId: 's', deleteSession: vi.fn().mockResolvedValue(undefined) })
                    await done
                    expect(vi.mocked(process.send!).mock.calls.filter(([m]: any) => m.name === 'sessionStarted')).toHaveLength(1)
                })

                it('shows at most 10 late errors and then the number of the others', async () => {
                    const { errors, exits } = startWith(() => {
                        for (let i = 0; i < 25; i++) { lateRejection() }
                        return 0
                    })

                    await vi.waitFor(() => expect(exits).toEqual([1]))
                    expect(errors.map((e) => e.message.split(' (')[0])).toEqual([
                        ...Array(10).fill('Unhandled promise rejection that no test reports, for example of a command without await in the last hook'),
                        '15 more late errors that no test reports were not shown'
                    ])
                    expect(runnerEnds()[0][1]).toMatchObject({ failures: 25 })
                })

                it('still shows the watchdog message after 10 late errors', async () => {
                    vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout', 'Date'] })
                    const { errors, exits } = startWith(() => {
                        for (let i = 0; i < 12; i++) { lateRejection() }
                        return never()
                    })

                    await vi.advanceTimersByTimeAsync(60_000)
                    await vi.waitFor(() => expect(exits).toEqual([1]))
                    expect(errors.slice(10).map((e) => e.message)).toEqual([
                        expect.stringMatching(/^The worker did not finish 60s after an unhandled rejection/),
                        '2 more late errors that no test reports were not shown'
                    ])
                })

                it('stops a loop where reporting a late error causes the next one', async () => {
                    let turns = 0
                    const { runner, exits } = startWith(() => {
                        lateRejection()
                        return 0
                    })
                    // like a report that fails again (a broken log or IPC channel): each report gives a new late error
                    runner.on('error', () => {
                        if (++turns < 1000) {
                            setImmediate(lateRejection)
                        }
                    })

                    await vi.waitFor(() => expect(exits).toEqual([1]))
                    await new Promise((resolve) => setTimeout(resolve, 50))
                    expect(turns).toBeLessThanOrEqual(11)
                })

                it('deletes the session once when an uncaught error comes while the session ends', async () => {
                    // a timer that throws while the slow DELETE of the session is in progress
                    const deleteSession = vi.fn(() => {
                        setImmediate(() => process.emit('uncaughtException', new Error('timer error'), 'uncaughtException'))
                        return new Promise((resolve) => setTimeout(resolve, 50))
                    })
                    const { exits, done } = startWith(() => 0, {}, { sessionId: 's', deleteSession })

                    await done
                    await vi.waitFor(() => expect(exits).toEqual([1]))
                    expect(deleteSession).toBeCalledTimes(1)
                    expect(vi.mocked(process.send!).mock.calls.filter(([m]: any) => m.name === 'sessionEnded')).toHaveLength(1)
                })

                it('adds no listener for the browser runner, which ends the worker on a failed state check itself', async () => {
                    const runner = new WDIORunner()
                    const config: any = { reporters: [], before: [], beforeSession: [], after: [], framework: 'late', runner: ['browser', {}] }
                    vi.spyOn(ConfigParser.prototype, 'getConfig').mockReturnValue(config)
                    runner['_initSession'] = vi.fn().mockResolvedValue(undefined)
                    runner['_shutdown'] = vi.fn().mockResolvedValue(1)
                    await runner.run({ args: { reporters: [] }, cid: '0-0', retries: 0, caps: {}, specs: ['foobar'], configFile: '/foo/bar' })

                    expect(process.listeners('uncaughtException').map((listener) => listener.name)).not.toContain('onLateError')
                })

                it('does not start the tests when the worker ends during the before hook', async () => {
                    vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout', 'Date'] })
                    vi.mocked(executeHooksWithArgs).mockImplementation(async (name: string) => {
                        if (name === 'before') {
                            lateRejection()
                            // the hook ends after the watchdog
                            await new Promise((resolve) => setTimeout(resolve, 61_000))
                        }
                        return []
                    })
                    onTestFinished(() => { vi.mocked(executeHooksWithArgs).mockReset() })
                    const frameworkRun = vi.fn(() => 0)
                    const { exits, done } = startWith(frameworkRun, {}, { sessionId: 's', deleteSession: vi.fn().mockResolvedValue(undefined) })

                    await vi.advanceTimersByTimeAsync(61_000)
                    await done
                    expect(exits).toEqual([1])
                    expect(frameworkRun).not.toBeCalled()
                    expect(vi.mocked(BaseReporter.prototype.emit).mock.calls.filter(([event]) => event === 'runner:start')).toHaveLength(1)
                    expect(vi.mocked(process.send!).mock.calls.filter(([m]: any) => m.name === 'sessionStarted')).toHaveLength(0)
                })

                it('keeps the test failures when a late error ends the worker after the tests', async () => {
                    // a timer that throws while the session ends
                    const deleteSession = vi.fn(() => {
                        setImmediate(() => process.emit('uncaughtException', new Error('timer error'), 'uncaughtException'))
                        return new Promise((resolve) => setTimeout(resolve, 30))
                    })
                    const { exits, done } = startWith(() => 3, {}, { sessionId: 's', deleteSession })

                    expect(await done).toBe(4)
                    expect(exits).toEqual([1])
                    expect(runnerEnds()).toHaveLength(1)
                    expect(runnerEnds()[0][1]).toMatchObject({ failures: 4 })
                })

                it('runs the shutdown once when a late error comes while the worker ends normally', async () => {
                    const { exits, done } = startWith(() => {
                        // comes in the task after the tests, while the normal shutdown waits
                        setImmediate(() => process.emit('uncaughtException', new Error('timer error'), 'uncaughtException'))
                        return 0
                    }, {}, { sessionId: 's', deleteSession: vi.fn().mockResolvedValue(undefined) })

                    await done
                    await vi.waitFor(() => expect(exits).toEqual([1]))
                    await new Promise((resolve) => setTimeout(resolve, 20))
                    expect(exits).toEqual([1])
                    expect(runnerEnds()).toHaveLength(1)
                })

                it('does not end the worker while a slow session start is in flight after a rejection', async () => {
                    vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout', 'Date'] })
                    vi.mocked(executeHooksWithArgs).mockImplementation(async (name: string) => {
                        if (name === 'beforeSession') {
                            lateRejection()
                        }
                        if (name === 'before') {
                            // 30s of work with no browser command, right after the slow session start
                            await new Promise((resolve) => setTimeout(resolve, 30_000))
                        }
                        return []
                    })
                    onTestFinished(() => { vi.mocked(executeHooksWithArgs).mockReset() })
                    const deleteSession = vi.fn().mockResolvedValue(undefined)
                    const { runner, errors, exits, done } = startWith(() => 0)
                    // a cloud grid that queues the session request for 70s
                    runner['_initSession'] = vi.fn(() => new Promise((resolve) => setTimeout(() => {
                        const stub = { sessionId: 's', capabilities: {}, options: {}, deleteSession }
                        runner['_browser'] = stub as unknown as BrowserObject
                        resolve(stub)
                    }, 70_000))) as any

                    await vi.advanceTimersByTimeAsync(100_000)
                    await done
                    expect(exits).toEqual([1])
                    expect(deleteSession).toBeCalledTimes(1)
                    expect(errors.map((e) => e.message)).not.toContainEqual(expect.stringMatching(/^The worker did not finish/))
                })

                it('starts no watchdog without a late rejection', async () => {
                    vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout', 'Date'] })
                    const { errors, exits, done } = startWith(() => new Promise<number>((resolve) => setTimeout(() => resolve(0), 120_000)))

                    await vi.advanceTimersByTimeAsync(120_000)
                    await done
                    expect(exits).toEqual([0])
                    expect(errors).toHaveLength(0)
                })
            })

            it('names the spec file and the last test that ended in the message', async () => {
                withOnlyRunnerListeners()
                vi.spyOn(logger('@wdio/runner'), 'error').mockImplementation(() => {})
                let reporter: BaseReporter | undefined
                const runner = new WDIORunner()
                const config: any = { reporters: [], before: [], beforeSession: [], framework: 'late', runner: 'local' }
                vi.spyOn(ConfigParser.prototype, 'getConfig').mockReturnValue(config)
                vi.mocked(initializePlugin).mockResolvedValueOnce({
                    default: { init (...args: any[]) { reporter = args[4]; return this }, hasTests: () => true, run: () => {
                        reporter!.emit('test:end', { title: 'only test', fullTitle: 'suite only test' })
                        lateRejection()
                        return 0
                    } }
                } as any)
                runner['_initSession'] = vi.fn().mockReturnValue({ capabilities: {}, options: {} })
                const errors: { message: string }[] = []
                runner.on('error', (err) => errors.push(err))
                const spec = path.resolve('project', 'test', 'a.spec.ts')
                await runner.run({ args: { reporters: [] }, cid: '0-0', retries: 0, caps: {}, specs: [url.pathToFileURL(spec).href, 'file://host/share/b.spec.ts'], configFile: '/foo/bar' })

                expect(errors[0].message).toContain(
                    `Unhandled promise rejection that no test reports, for example of a command without await in the last hook (spec file: ${spec}, `
                )
                expect(errors[0].message).toContain(', last test or hook: "suite only test"): Error: late rejection')
            })

            it('describes a rejection reason that cannot be made a string', async () => {
                withOnlyRunnerListeners()
                vi.spyOn(logger('@wdio/runner'), 'error').mockImplementation(() => {})
                const { errors, failures } = await runWith(() => {
                    process.emit('uncaughtException', Object.create(null), 'unhandledRejection')
                    return 0
                })

                expect(failures).toBe(1)
                expect(errors[0].message).toMatch(/\[Object: null prototype\] \{\}$/)
            })

            it('ends the worker at once, as without the listener, when the parent process is gone', async () => {
                withOnlyRunnerListeners()
                const connected = Object.getOwnPropertyDescriptor(process, 'connected')
                Object.defineProperty(process, 'connected', { value: false, configurable: true, writable: true })
                onTestFinished(() => {
                    if (connected) {
                        Object.defineProperty(process, 'connected', connected)
                    } else {
                        delete (process as { connected?: boolean }).connected
                    }
                })
                const thrown: string[] = []
                const { errors } = await runWith(() => {
                    for (const origin of ['uncaughtException', 'unhandledRejection'] as const) {
                        try {
                            process.emit('uncaughtException', Object.assign(new Error('Channel closed'), { code: 'ERR_IPC_CHANNEL_CLOSED' }), origin)
                        } catch (err) {
                            thrown.push((err as Error).message)
                        }
                    }
                    return 0
                })

                expect(thrown).toEqual(['Channel closed', 'Channel closed'])
                expect(errors).toHaveLength(0)
            })

            it('leaves the error to the framework when it has its own listener', async () => {
                withOnlyRunnerListeners()
                const frameworkListener = vi.fn()
                const { errors, exits, failures } = await runWith(() => {
                    process.on('uncaughtException', frameworkListener)
                    process.emit('uncaughtException', new Error('in a test'), 'uncaughtException')
                    process.removeListener('uncaughtException', frameworkListener)
                    return 0
                })

                expect(frameworkListener).toBeCalledTimes(1)
                expect(failures).toBe(0)
                expect(exits).toEqual([0])
                expect(errors).toHaveLength(0)
            })

            it('adds one listener and counts the errors of each run (watch mode)', async () => {
                withOnlyRunnerListeners()
                const log = logger('@wdio/runner')
                vi.spyOn(log, 'error').mockImplementation(() => {})
                const { runner, failures } = await runWith(() => {
                    process.emit('uncaughtException', new Error('late rejection'), 'unhandledRejection')
                    return 2
                }, { watch: true })
                expect(failures).toBe(3)

                vi.mocked(initializePlugin).mockResolvedValueOnce({
                    default: { init () { return this }, hasTests: () => true, run: () => 0 }
                } as any)
                expect(await runner.run({ args: { reporters: [], watch: true }, cid: '0-0', retries: 0, caps: {}, specs: ['foobar'], configFile: '/foo/bar' })).toBe(0)
                expect(process.listeners('uncaughtException').filter((listener) => listener.name === 'onLateError')).toHaveLength(1)
            })
        })
    })

    describe('_initSession', () => {
        it('should register browser to global scope', async () => {
            const runner = new WDIORunner()
            const browser = await runner['_initSession'](
                { hostname: 'foobar', waitforTimeout: 1, waitforInterval: 2 } as any,
                [{ browserName: 'chrome1' }] as any
            )

            expect(_setGlobal).toBeCalledWith('browser', browser, undefined)
            expect(_setGlobal).toBeCalledWith('driver', browser, undefined)
            expect(_setGlobal).toBeCalledWith('expect', expect.any(Function), undefined)
            expect(_setGlobal).toBeCalledWith('$', expect.any(Function), undefined)
            expect(_setGlobal).toBeCalledWith('$$', expect.any(Function), undefined)

            expect(setDefaultOptions).toBeCalledTimes(1)
            expect(setDefaultOptions).toBeCalledWith({
                afterAssertion: expect.any(Function),
                beforeAssertion: expect.any(Function),
                wait: 1,
                interval: 2
            })
        })

        it('should register before and after command listener', async () => {
            const reporter = { emit: vi.fn() }
            const runner = new WDIORunner()

            runner['_reporter'] = reporter as any
            const browser = await runner['_initSession'](
                { hostname: 'foobar' } as any,
                [{ browserName: 'chrome' }] as any
            )

            const beforeListener = vi.mocked(browser!.on).mock.calls[0]
            expect(beforeListener[0]).toBe('command')
            // @ts-expect-error
            beforeListener[1]({ foo: 'bar' })
            expect(reporter.emit).toBeCalledWith(
                'client:beforeCommand',
                { foo: 'bar', sessionId: 'fakeid' })

            reporter.emit.mockClear()

            const afterListener = vi.mocked(browser!.on).mock.calls[1]
            expect(afterListener[0]).toBe('result')
            // @ts-expect-error
            afterListener[1]({ bar: 'foo' })
            expect(reporter.emit).toBeCalledWith(
                'client:afterCommand',
                { bar: 'foo', sessionId: 'fakeid' })
        })

        it('should forward the parallel context id from the async store', async () => {
            const reporter = { emit: vi.fn() }
            const runner = new WDIORunner()
            runner['_reporter'] = reporter as any
            const browser = await runner['_initSession'](
                { hostname: 'foobar' } as any,
                [{ browserName: 'chrome' }] as any
            )
            const store = new AsyncLocalStorage<string>()
            ;(browser as any)[PARALLEL_CONTEXT_STORE_KEY] = store
            const [, beforeListener] = vi.mocked(browser!.on).mock.calls[0] as any
            const [, afterListener] = vi.mocked(browser!.on).mock.calls[1] as any

            store.run('ctx-1', () => beforeListener({ foo: 'bar' }))
            store.run('ctx-2', () => afterListener({ bar: 'foo' }))
            expect(reporter.emit).toBeCalledWith('client:beforeCommand', { foo: 'bar', sessionId: 'fakeid', contextId: 'ctx-1' })
            expect(reporter.emit).toBeCalledWith('client:afterCommand', { bar: 'foo', sessionId: 'fakeid', contextId: 'ctx-2' })

            reporter.emit.mockClear()
            beforeListener({ foo: 'bar' })
            expect(reporter.emit).toBeCalledWith('client:beforeCommand', { foo: 'bar', sessionId: 'fakeid' })
        })

        it('should return null if initiating session fails', async () => {
            // @ts-ignore test scenario
            global.throwRemoteCall = true
            const runner = new WDIORunner()
            runner.emit = vi.fn()
            const browser = await runner['_initSession'](
                { hostname: 'foobar' } as any,
                [{ browserName: 'chrome' }] as any
            )

            expect(browser).toBe(undefined)
        })

        afterEach(() => {
            // @ts-ignore test scenario
            delete global.throwRemoteCall
        })
    })

    describe('_startSession', () => {
        it('can start a session', async () => {
            const runner = new WDIORunner()
            const browser = await runner['_startSession']({} as any, {} as any)
            expect(typeof browser?.deleteSession).toBe('function')
            expect(_setGlobal).toBeCalledTimes(3)
            expect(setDefaultOptions).toBeCalledTimes(1)
        })

        it('transfers stubbed custom commands onto the new session', async () => {
            const runner = new WDIORunner()
            const myCustomFunction = () => {}
            const options = {
                attachToElement: true,
                disableElementImplicitWait: true,
                proto: { foo: 'bar' },
                instances: { baz: 'qux' as unknown as Instances }
            }
            const customCommands: CustomStubCommand[] = [['myCustomCommandName', myCustomFunction, options]]

            runner['_browser'] = { customCommands } as any
            const browser = await runner['_startSession']({} as any, {} as any)

            expect(browser?.addCommand).toBeCalledWith('myCustomCommandName', myCustomFunction, options)
        })

        it('transfers overwritten commands from old instance to new one', async () => {
            const runner = new WDIORunner()

            runner['_browser'] = {
                overwrittenCommands: [[3, 2, 1]]
            } as any
            const browser = await runner['_startSession']({} as any, {} as any)

            expect(browser?.overwriteCommand).toBeCalledWith(3, 2, 1)
        })

        it('clears a stale _sessionInitError after a subsequent session succeeds', async () => {
            const runner = new WDIORunner()
            runner['_sessionInitError'] = new Error('stale init error')
            const browser = await runner['_startSession']({} as any, {} as any)

            expect(browser).toBeDefined()
            expect(runner['_sessionInitError']).toBeUndefined()
        })
    })

    describe('_shutdown', () => {
        it('should emit exit', async () => {
            const runner = new WDIORunner()
            runner['_browser'] = {} as unknown as BrowserObject
            runner['_reporter'] = {
                waitForSync: vi.fn().mockReturnValue(Promise.resolve()),
                emit: vi.fn()
            } as any
            runner.emit = vi.fn()

            expect(await runner['_shutdown'](123, 123)).toBe(123)
            expect(runner['_reporter']!.waitForSync).toBeCalledTimes(1)
            expect(runner.emit).toBeCalledWith('exit', 1)
        })

        describe('worker log file', () => {
            const reporterStub = (waitForSync = vi.fn().mockResolvedValue(true)) => ({ waitForSync, emit: vi.fn() }) as any
            const tick = () => new Promise((resolve) => setImmediate(resolve))

            afterEach(() => {
                vi.mocked(logger.waitForBuffer).mockReset()
                vi.useRealTimers()
            })

            it('emits exit only after the log file of the worker is written', async () => {
                let written!: () => void
                vi.mocked(logger.waitForBuffer).mockReturnValue(new Promise<void>((resolve) => { written = resolve }))
                const runner = new WDIORunner()
                runner['_reporter'] = reporterStub()
                runner.emit = vi.fn()

                const shutdown = runner['_shutdown'](0, 0)
                for (let i = 0; i < 5; i++) {
                    await tick()
                }
                expect(runner.emit).not.toBeCalled()

                written()
                await shutdown
                expect(runner.emit).toBeCalledWith('exit', 0)
            })

            it('writes the log file also when the reporters are not in sync', async () => {
                vi.spyOn(logger('wdio-runner'), 'error').mockImplementation(() => {})
                const order: string[] = []
                vi.mocked(logger.waitForBuffer).mockImplementation(async () => { order.push('log written') })
                const runner = new WDIORunner()
                runner['_reporter'] = reporterStub(vi.fn().mockRejectedValue(new Error('unsynced')))
                runner.emit = vi.fn(() => { order.push('exit'); return true })

                await runner['_shutdown'](0, 0)
                expect(order).toEqual(['log written', 'exit'])
            })

            it('writes the log file when the worker ends without a reporter', async () => {
                const order: string[] = []
                vi.mocked(logger.waitForBuffer).mockImplementation(async () => { order.push('log written') })
                const runner = new WDIORunner()
                runner.emit = vi.fn((event: string) => {
                    if (event === 'exit') {
                        order.push('exit')
                    }
                    return true
                }) as any
                vi.spyOn(logger('wdio-runner'), 'error').mockImplementation(() => {})

                // an uncaught exception during the tests ends the worker, here before a reporter exists
                runner['_testsStarted'] = true
                runner['_onLateError'](new Error('late'), 'uncaughtException')
                expect(await runner['_endWorkerRun']).toBe(1)
                expect(order).toEqual(['log written', 'exit'])
            })

            it('does not wait longer than 5s for a log file that is never written', async () => {
                vi.mocked(logger.waitForBuffer).mockReturnValue(new Promise<void>(() => {}))
                const runner = new WDIORunner()
                runner['_reporter'] = reporterStub()
                runner.emit = vi.fn()

                vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout', 'Date'] })
                const shutdown = runner['_shutdown'](0, 0)
                // the shutdown reaches the log file after two turns of the event loop
                for (let i = 0; i < 5; i++) {
                    await tick()
                }
                await vi.advanceTimersByTimeAsync(4_999)
                expect(runner.emit).not.toBeCalled()
                await vi.advanceTimersByTimeAsync(1)
                await shutdown
                expect(runner.emit).toBeCalledWith('exit', 0)
            })
        })

        it('should emit exit when reporter unsync', async () => {
            const log = logger('wdio-runner')
            vi.spyOn(log, 'error').mockImplementation((string) => string)

            const runner = new WDIORunner()
            runner['_browser'] = {} as unknown as BrowserObject
            runner['_reporter'] = {
                waitForSync: vi.fn().mockRejectedValue('foo'),
                emit: vi.fn()
            } as any
            runner.emit = vi.fn()

            expect(await runner['_shutdown'](123, 123)).toBe(123)
            expect(runner['_reporter']!.waitForSync).toBeCalledTimes(1)
            expect(runner.emit).toBeCalledWith('exit', 1)
            expect(log.error).toHaveBeenCalledWith('foo')
        })

        it('should emit runner:start if the initialization failed', async () => {
            const runner = new WDIORunner()
            runner['_configParser'] = { getCapabilities: vi.fn().mockReturnValue([{ browserName: 'safari' }]) } as any
            runner['_browser'] = {} as unknown as BrowserObject
            runner['_caps'] = { 'browserName': 'safari' }
            runner['_reporter'] = {
                waitForSync: vi.fn().mockReturnValue(Promise.resolve()),
                emit: vi.fn()
            } as any
            const reporter = runner['_reporter'] as any
            runner.emit = vi.fn()

            const args = [
                ['runner:start', {
                    'capabilities': { 'browserName': 'safari' },
                    'cid': undefined,
                    'config': undefined,
                    'instanceOptions': {},
                    'isMultiRemote': false,
                    'retry': 0,
                    'specs': undefined
                }],
                ['runner:end', { 'cid': undefined, 'failures': 123, 'retries': 123 }]
            ]
            expect(await runner['_shutdown'](123, 123, true)).toBe(123)
            expect(reporter.emit.mock.calls).toEqual(args)
            expect(runner.emit).toBeCalledWith('exit', 1)
        })
    })

    afterEach(() => {
        vi.mocked(executeHooksWithArgs).mockClear()
        vi.mocked(attach).mockClear()
        delete process.send
    })
})
