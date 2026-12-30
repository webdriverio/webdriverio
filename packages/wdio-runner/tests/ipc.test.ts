import { describe, expect, it, vi, afterEach } from 'vitest'

import { sendToParent, hasUnsentParentMessages, parentMessagesSent } from '../src/ipc.js'

type SendCallback = (err: Error | null) => void

describe('sendToParent', () => {
    const originalSend = process.send
    const callbacks: SendCallback[] = []

    function mockSend (result = true) {
        process.send = vi.fn((_message: unknown, _handle: unknown, _options: unknown, callback: SendCallback) => {
            callbacks.push(callback)
            return result
        }) as unknown as typeof process.send
    }

    afterEach(() => {
        callbacks.splice(0).forEach((callback) => callback(null))
        process.send = originalSend
    })

    it('sends the message and returns what process.send returns', () => {
        mockSend(false)
        expect(sendToParent({ name: 'workerTimings' })).toBe(false)
        expect(process.send).toHaveBeenCalledWith({ name: 'workerTimings' }, undefined, undefined, expect.any(Function))
    })

    it('keeps a message as unsent until Node wrote it to the IPC channel', async () => {
        mockSend()
        expect(hasUnsentParentMessages()).toBe(false)
        sendToParent({ name: 'first' })
        sendToParent({ name: 'second' })
        expect(hasUnsentParentMessages()).toBe(true)

        const onSent = vi.fn()
        const sent = parentMessagesSent().then(onSent)
        callbacks.shift()!(null)
        await new Promise((resolve) => setImmediate(resolve))
        expect(onSent).not.toHaveBeenCalled()
        expect(hasUnsentParentMessages()).toBe(true)

        callbacks.shift()!(null)
        await sent
        expect(hasUnsentParentMessages()).toBe(false)
    })

    it('emits the error of a closed channel on process, as process.send without a callback does', async () => {
        mockSend()
        const onError = vi.fn()
        process.once('error' as 'exit', onError)
        sendToParent({ name: 'first' })

        const error = new Error('Channel closed')
        callbacks.shift()!(error)
        await parentMessagesSent()
        expect(onError).toHaveBeenCalledWith(error)
        expect(hasUnsentParentMessages()).toBe(false)
    })

    it('does not keep a message that process.send did not take', () => {
        process.send = vi.fn(() => { throw new Error('not serializable') }) as unknown as typeof process.send
        expect(() => sendToParent({ name: 'first' })).toThrow('not serializable')
        return expect(parentMessagesSent()).resolves.toBeUndefined()
    })
})
