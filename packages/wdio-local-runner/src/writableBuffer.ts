import { Writable } from 'node:stream'

/**
 * writable stream that keeps everything written to it in memory
 */
export default class WritableBuffer extends Writable {
    #chunks: Buffer[] = []

    _write (chunk: Buffer | string, encoding: BufferEncoding, next: (error?: Error | null) => void) {
        this.#chunks.push(typeof chunk === 'string' ? Buffer.from(chunk, encoding) : chunk)
        next()
    }

    /**
     * number of bytes written to the stream that were not read yet
     */
    size () {
        return this.#chunks.reduce((size, chunk) => size + chunk.length, 0)
    }

    /**
     * get and clear what was written to the stream
     * @return content of the stream or `false` if nothing was written to it
     */
    getContents (): Buffer | false {
        if (this.#chunks.length === 0) {
            return false
        }
        const contents = Buffer.concat(this.#chunks)
        this.#chunks = []
        return contents
    }

    /**
     * get and clear what was written to the stream as string
     * @return content of the stream or `false` if nothing was written to it
     */
    getContentsAsString (encoding: BufferEncoding = 'utf8'): string | false {
        const contents = this.getContents()
        return contents && contents.toString(encoding)
    }
}
