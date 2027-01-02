import path from 'node:path'
// @ts-expect-error - mock
import { logMock } from '@wdio/logger'
import { attach, attachMultiRemote, remote, multiRemote } from 'webdriverio'
import { describe, expect, it, vi, afterEach, beforeEach } from 'vitest'
import { expect as wdioExpect } from 'expect-webdriverio'

import type { ConfigWithSessionId } from '../src/utils.js'
import {
    initializeInstance, sanitizeCaps, getInstancesData,
    transformExpectArgs
} from '../src/utils.js'

// @ts-expect-error -- Simulate global expect object for testing transformExpectArgs
global.expect = wdioExpect

vi.mock('@wdio/logger', () => import(path.join(process.cwd(), '__mocks__', '@wdio/logger')))
vi.mock('webdriverio', () => import(path.join(process.cwd(), '__mocks__', 'webdriverio')))
vi.mock('@wdio/utils', () => import(path.join(process.cwd(), '__mocks__', '@wdio/utils')))

process.send = vi.fn()

describe('utils', () => {
    beforeEach(() => {
        logMock.error.mockClear()
    })

    describe('initializeInstance', () => {
        /**
         * @wdio/local-runner gives each worker its own log file
         */
        it('keeps the log file of the worker', async () => {
            const { enableFileLogging } = await import('@wdio/utils')
            vi.mocked(enableFileLogging).mockClear()

            await initializeInstance({ outputDir: '/logs' } as WebdriverIO.Config, { browserName: 'chrome' })

            expect(enableFileLogging).toHaveBeenCalledWith('/logs', { keepLogPath: true })
        })

        it('should attach to an existing session if sessionId is within config', async () => {
            const config: ConfigWithSessionId = {
                sessionId: '123',
                // @ts-ignore test invalid params
                foo: 'bar'
            }
            await initializeInstance(config, {
                browserName: 'chrome',
                maxInstances: 2,
                hostname: 'foobar'
            })
            const attachParams = {
                sessionId: '123',
                foo: 'bar',
                hostname: 'foobar',
                capabilities: {
                    hostname: 'foobar',
                    maxInstances: 2,
                    browserName: 'chrome'
                },
                requestedCapabilities: { browserName: 'chrome' }
            }

            expect(attach).toBeCalledWith({ ...attachParams, options: attachParams })
            expect(config.capabilities).toEqual({ browserName: 'chrome' })
            expect(multiRemote).toHaveBeenCalledTimes(0)
            expect(remote).toHaveBeenCalledTimes(0)
        })

        it('should not attach when sessionId property is undefined', async () => {
            await initializeInstance(
                {
                    sessionId: undefined,
                    hostname: 'localhost'
                } as any,
                { browserName: 'chrome' }
            )

            expect(attach).toHaveBeenCalledTimes(0)
            expect(remote).toBeCalledWith({
                sessionId: undefined,
                hostname: 'localhost',
                capabilities: { browserName: 'chrome' }
            })
        })

        it('should run multi-remote tests if flag is given', async () => {
            const capabilities = { someBrowser: { browserName: 'chrome' } }
            await initializeInstance(
                // @ts-ignore test invalid params
                { foo: 'bar' },
                capabilities,
                true
            )
            expect(attach).toHaveBeenCalledTimes(0)
            expect(multiRemote).toBeCalledWith({
                someBrowser: {
                    browserName: 'chrome',
                    foo: 'bar'
                }
            }, { foo: 'bar' })
            expect(remote).toHaveBeenCalledTimes(0)
        })

        it('attaches each multi-remote instance to its session if sessions are given', async () => {
            const config = {
                foo: 'bar',
                hostname: 'localhost',
                instances: {
                    browserA: { sessionId: 'session-a', port: 1111 },
                    browserB: { sessionId: 'session-b', port: 2222 }
                }
            }
            await initializeInstance(
                config as unknown as ConfigWithSessionId,
                {
                    browserA: { capabilities: { browserName: 'chrome' } },
                    browserB: { capabilities: { browserName: 'firefox' } }
                },
                true
            )

            const paramsA = { foo: 'bar', hostname: 'localhost', capabilities: { browserName: 'chrome' }, requestedCapabilities: { browserName: 'chrome' }, sessionId: 'session-a', port: 1111 }
            const paramsB = { foo: 'bar', hostname: 'localhost', capabilities: { browserName: 'firefox' }, requestedCapabilities: { browserName: 'firefox' }, sessionId: 'session-b', port: 2222 }
            expect(attachMultiRemote).toBeCalledWith({
                browserA: { ...paramsA, options: paramsA },
                browserB: { ...paramsB, options: paramsB }
            }, config)
            expect(multiRemote).toHaveBeenCalledTimes(0)
            expect(attach).toHaveBeenCalledTimes(0)
        })

        it('gives the driver pid of a multi-remote instance to the session that attaches', async () => {
            await initializeInstance(
                {
                    instances: {
                        browserA: { sessionId: 'session-a', port: 1111, driverPid: 42 },
                        browserB: { sessionId: 'session-b', port: 2222 }
                    }
                } as unknown as ConfigWithSessionId,
                {
                    browserA: { capabilities: { browserName: 'chrome' } },
                    browserB: { capabilities: { browserName: 'firefox' } }
                },
                true
            )

            const [{ browserA, browserB }] = vi.mocked(attachMultiRemote).mock.calls[0]
            // `deleteSession` stops the driver that has this pid
            expect(browserA.capabilities).toEqual({ browserName: 'chrome', 'wdio:driverPID': 42 })
            // a session that `reloadSession` requests must not ask for it
            expect(browserA.requestedCapabilities).toEqual({ browserName: 'chrome' })
            expect(browserA).not.toHaveProperty('driverPid')
            expect(browserB.capabilities).toEqual({ browserName: 'firefox' })
        })

        it('attaches to multi-remote sessions before a single session id', async () => {
            await initializeInstance(
                { sessionId: '', instances: { browserA: { sessionId: 'session-a' } } } as unknown as ConfigWithSessionId,
                { browserA: { capabilities: { browserName: 'chrome' } } },
                true
            )
            expect(attachMultiRemote).toHaveBeenCalledTimes(1)
            expect(attach).toHaveBeenCalledTimes(0)
        })

        it('creates the browser stub of a watch rerun without attaching to its sessions', async () => {
            const automationProtocol = './protocol-stub.js'
            await initializeInstance(
                { automationProtocol, instances: { browserA: { sessionId: 'session-a' } } } as unknown as ConfigWithSessionId,
                { browserA: { capabilities: { browserName: 'chrome' } } },
                true
            )
            await initializeInstance(
                { automationProtocol, sessionId: '123' } as unknown as ConfigWithSessionId,
                { browserName: 'chrome' }
            )
            expect(attachMultiRemote).toHaveBeenCalledTimes(0)
            expect(attach).toHaveBeenCalledTimes(0)
            expect(multiRemote).toHaveBeenCalledTimes(1)
            expect(remote).toHaveBeenCalledTimes(1)
        })

        it('names the instance that has no session to attach to', async () => {
            await expect(initializeInstance(
                { instances: { browserA: { sessionId: 'session-a' } } } as unknown as ConfigWithSessionId,
                {
                    browserA: { capabilities: { browserName: 'chrome' } },
                    browserB: { capabilities: { browserName: 'firefox' } }
                },
                true
            )).rejects.toThrow('No session to attach to for multi-remote instance "browserB", sessions given for: browserA')
            expect(attachMultiRemote).toHaveBeenCalledTimes(0)
        })

        it('injects the attached multi-remote instances as globals', async () => {
            await initializeInstance(
                { injectGlobals: true, instances: { attachedBrowserA: { sessionId: 'session-a' } } } as unknown as ConfigWithSessionId,
                { attachedBrowserA: { capabilities: { browserName: 'chrome' } } },
                true
            )
            expect((globalThis as Record<string, unknown>).attachedBrowserA).toBe('attachedBrowserA')
            delete (globalThis as Record<string, unknown>).attachedBrowserA
        })

        it('should create normal remote session', async () => {
            await initializeInstance({
                // @ts-ignore test invalid params
                foo: 'bar'
            },
            {
                browserName: 'chrome',
                maxInstances: 123
            })
            expect(attach).toHaveBeenCalledTimes(0)
            expect(multiRemote).toHaveBeenCalledTimes(0)
            expect(remote).toBeCalledWith({
                foo: 'bar',
                maxInstances: 123,
                capabilities: { browserName: 'chrome' }
            })
        })

        it('should overwrite connection properties if set in capabilities', async () => {
            const caps = {
                browserName: 'chrome',
                hostname: 'barfoo',
                port: 4321,
                path: '/'
            }
            await initializeInstance({
                hostname: 'foobar',
                port: 1234,
                path: '/some/path'
            } as any, caps)
            expect(remote).toBeCalledWith({
                hostname: 'barfoo',
                port: 4321,
                path: '/',
                capabilities: { browserName: 'chrome' }
            })
        })

        afterEach(() => {
            vi.mocked(attach).mockClear()
            vi.mocked(multiRemote).mockClear()
            vi.mocked(attachMultiRemote).mockClear()
            vi.mocked(remote).mockClear()
        })
    })

    it('sanitizeCaps', () => {
        const validCaps = {
            browserName: 'chrome',
            browserVersion: 'latest',
            platformName: 'macOS 10.13'
        }

        const invalidCaps = {
            maxInstances: 123,
            specs: ['./foo.test.js', './bar.test.js']
        }

        expect(sanitizeCaps({
            ...invalidCaps,
            ...validCaps
        })).toEqual(validCaps)
    })

    describe('getInstancesData', () => {
        it('isMultiRemote = true', () => {
            const { sessionId, protocol, hostname, port, path, queryParams } = {
                sessionId: 'bar',
                protocol: 'http',
                hostname: 'localhost',
                port: 4441,
                path: '/foo/bar',
                queryParams: { foo: '123' }
            }

            expect(getInstancesData({
                instances: ['foo'],
                getInstance: vi.fn().mockReturnValue({
                    sessionId,
                    options: { protocol, hostname, port, path, queryParams }
                })
            // @ts-expect-error
            } as unknown as WebdriverIO.MultiRemoteBrowserObject, true))
                .toEqual({ foo: { sessionId, protocol, hostname, port, path, queryParams } })
        })

        it('reports the pid of a driver that WebdriverIO started', () => {
            const instances: Record<string, object> = {
                foo: { sessionId: 'foo', options: { port: 1 }, capabilities: { browserName: 'chrome', 'wdio:driverPID': 42 } },
                bar: { sessionId: 'bar', options: { port: 2 }, capabilities: { browserName: 'chrome' } }
            }

            expect(getInstancesData({
                instances: ['foo', 'bar'],
                getInstance: (name: string) => instances[name]
            } as unknown as WebdriverIO.MultiRemoteBrowser, true)).toEqual({
                foo: { sessionId: 'foo', port: 1, driverPid: 42 },
                bar: { sessionId: 'bar', port: 2 }
            })
        })

        it('isMultiRemote = false', () => {
            expect(getInstancesData({} as any, false))
                .toEqual(undefined)
        })
    })

    describe(transformExpectArgs, () => {
        it('should return primitives as-is', () => {
            expect(transformExpectArgs('hello')).toBe('hello')
            expect(transformExpectArgs(42)).toBe(42)
            expect(transformExpectArgs(null)).toBe(null)
            expect(transformExpectArgs(undefined)).toBe(undefined)
            expect(transformExpectArgs(true)).toBe(true)
        })

        it('should return a plain object that is not a serialized matcher as-is', () => {
            const obj = { foo: 'bar' }
            expect(transformExpectArgs(obj)).toBe(obj)
        })

        it('should recursively transform arrays', () => {
            const result = transformExpectArgs([1, 'two', null]) as unknown[]
            expect(result).toEqual([1, 'two', null])
        })

        it('should transform a serialized ArrayContaining matcher', () => {
            const arg = { $$typeof: 'ArrayContaining', sample: [1, 2, 3] }
            const result = transformExpectArgs(arg)
            expect(result).toEqual(expect.arrayContaining([1, 2, 3]))
        })

        it('should transform a serialized ObjectContaining matcher', () => {
            const arg = { $$typeof: 'ObjectContaining', sample: { key: 'value' } }
            const result = transformExpectArgs(arg)
            expect(result).toEqual(expect.objectContaining({ key: 'value' }))
        })

        it('should transform a serialized StringContaining matcher', () => {
            const arg = { $$typeof: 'StringContaining', sample: 'foo' }
            const result = transformExpectArgs(arg)
            expect(result).toEqual(expect.stringContaining('foo'))
        })

        it('should transform a serialized StringMatching matcher', () => {
            const arg = { $$typeof: 'StringMatching', sample: /foo/ }
            const result = transformExpectArgs(arg)
            expect(result).toEqual(expect.stringMatching(/foo/))
        })

        it('should transform a serialized CloseTo matcher', () => {
            const arg = { $$typeof: 'CloseTo', sample: 1.5 }
            const result = transformExpectArgs(arg)
            expect(result).toEqual(expect.closeTo(1.5))
        })

        it('should transform a serialized OneOf matcher, spreading the sample array as arguments', () => {
            const arg = { $$typeof: 'OneOf', sample: ['a', 'b', 'c'] }
            const result = transformExpectArgs(arg)
            // expect.oneOf spreads the sample entries as individual arguments
            expect(result).toEqual(wdioExpect.oneOf('a', 'b', 'c'))
        })

        it('should apply inverse (expect.not) when inverse flag is set', () => {
            const arg = { $$typeof: 'StringContaining', sample: 'foo', inverse: true }
            const result = transformExpectArgs(arg)
            expect(result).toEqual(expect.not.stringContaining('foo'))
        })

        it('should recursively transform nested matchers inside an array', () => {
            const arg = [
                { $$typeof: 'StringContaining', sample: 'hello' },
                { $$typeof: 'ArrayContaining', sample: [1, 2] }
            ]
            const result = transformExpectArgs(arg) as unknown[]
            expect(result[0]).toEqual(expect.stringContaining('hello'))
            expect(result[1]).toEqual(expect.arrayContaining([1, 2]))
        })

        it('should recursively transform a nested matcher inside sample', () => {
            const arg = {
                $$typeof: 'ObjectContaining',
                sample: { $$typeof: 'StringContaining', sample: 'nested' }
            }
            const result = transformExpectArgs(arg)
            expect(result).toEqual(expect.objectContaining(expect.stringContaining('nested')))
        })

        it('should reject an inverse OneOf matcher because expect.not has no oneOf', () => {
            const arg = { $$typeof: 'OneOf', sample: ['a', 'b'], inverse: true }
            expect(() => transformExpectArgs(arg)).toThrow('Matcher "oneOf" is not supported by expect-webdriverio')
        })
    })
})
