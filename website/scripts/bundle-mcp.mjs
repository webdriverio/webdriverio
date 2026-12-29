#!/usr/bin/env node
/**
 * Bundles the MCP handler into `api/mcp.mjs`, the only file Vercel deploys for
 * the function. pnpm links the SDK and zod out of website/, and the function
 * trace does not follow those links, so the bundle carries its dependencies.
 */
import { build } from 'esbuild'
import fs from 'node:fs'
import url from 'node:url'
import path from 'node:path'

const __dirname = path.dirname(url.fileURLToPath(import.meta.url))
const WEBSITE_DIR = path.join(__dirname, '..')

await build({
    entryPoints: [path.join(WEBSITE_DIR, 'api', '_mcp.ts')],
    outfile: path.join(WEBSITE_DIR, 'api', 'mcp.mjs'),
    bundle: true,
    platform: 'node',
    format: 'esm',
    target: 'node24',
    /** CJS dependencies of the SDK (such as ajv) call require() */
    banner: { js: "import { createRequire } from 'node:module'; const require = createRequire(import.meta.url);" },
})
console.log(`Bundled api/mcp.mjs (${Math.round(fs.statSync(path.join(WEBSITE_DIR, 'api', 'mcp.mjs')).size / 1024)} KB)`)
