import { StringDecoder } from 'node:string_decoder'
import type { Readable, TransformCallback } from 'node:stream'
import { Transform } from 'node:stream'
import { DEBUGGER_MESSAGES } from './constants.js'

export default function runnerTransformStream(cid: string, inputStream: Readable, aggregator?: string[]): Readable {
    return inputStream
        .pipe(splitLines())
        .pipe(ignore(DEBUGGER_MESSAGES))
        .pipe(map((line) => {
            const newLine = `[${cid}] ${line}`
            aggregator?.push(newLine)
            return newLine
        }))
}

/**
 * split the stream into its lines, every chunk it emits is a single line ending with `\n`
 */
function splitLines() {
    const decoder = new StringDecoder('utf8')
    let last = ''
    return new Transform({
        readableObjectMode: true,
        transform(chunk: Buffer, encoding: BufferEncoding, next: TransformCallback) {
            const lines = (last + decoder.write(chunk)).split(/\r?\n/)
            last = lines.pop() as string
            for (const line of lines) {
                this.push(`${line}\n`)
            }
            next()
        },
        flush(next: TransformCallback) {
            last += decoder.end()
            if (last) {
                this.push(`${last}\n`)
            }
            next()
        }
    })
}

function ignore(patternsToIgnore: string[]) {
    return new Transform({
        decodeStrings: false,
        transform(chunk, encoding, next) {
            if (patternsToIgnore.some(m => chunk.startsWith(m))) {
                return next()
            }
            return next(null, chunk)
        },
        final(next: TransformCallback): void {
            this.unpipe()
            next()
        },
    })
}

function map(mapper: (line: Buffer) => string) {
    return new Transform({
        decodeStrings: false,
        transform(chunk: Buffer, encoding: BufferEncoding, next: TransformCallback) {
            return next(null, mapper(chunk))
        },
        final(next: TransformCallback): void {
            this.unpipe()
            next()
        },
    })
}
