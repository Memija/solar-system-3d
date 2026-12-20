/**
 * Shared CLI, networking, and filesystem helpers for repository Node scripts.
 */

import fsp from 'node:fs/promises'
import net from 'node:net'
import path from 'node:path'
import process from 'node:process'
import { fileURLToPath } from 'node:url'

/**
 * Determines whether the current ES module is being executed directly as the Node entrypoint.
 * Handles relative paths, path separator differences, and Windows case-insensitivity.
 *
 * @param {string} importMetaUrl - `import.meta.url` of the calling module
 * @param {string | undefined} [argv1=process.argv[1]] - Entry script path from `process.argv[1]`
 * @param {NodeJS.Platform} [platform=process.platform] - Platform override for testing
 * @returns {boolean}
 */
export function isDirectRun(importMetaUrl, argv1 = process.argv[1], platform = process.platform) {
  if (!argv1) {
    return false
  }
  const scriptPath = path.resolve(fileURLToPath(importMetaUrl))
  const entryPath = path.resolve(argv1)
  return platform === 'win32'
    ? scriptPath.toLowerCase() === entryPath.toLowerCase()
    : scriptPath === entryPath
}

/**
 * Resolves an available ephemeral TCP port on loopback (127.0.0.1).
 *
 * @returns {Promise<number>}
 */
export function getFreePort() {
  return new Promise((resolve, reject) => {
    const srv = net.createServer()
    srv.unref()
    srv.on('error', reject)
    srv.listen(0, '127.0.0.1', () => {
      const address = srv.address()
      const port = typeof address === 'object' && address ? address.port : 0
      srv.close(() => resolve(port))
    })
  })
}

/**
 * Recursively removes a directory with retries for Windows file-handle teardown latency.
 * Logs a warning instead of throwing if removal still fails.
 *
 * @param {string} dir
 * @returns {Promise<void>}
 */
export async function rmrf(dir) {
  await fsp
    .rm(dir, { recursive: true, force: true, maxRetries: 10, retryDelay: 300 })
    .catch((err) => {
      console.warn(`warning: could not remove ${dir}: ${err.message}`)
    })
}
