import fs from 'node:fs'
import fsp from 'node:fs/promises'
import os from 'node:os'
import path from 'node:path'
import { fileURLToPath, pathToFileURL } from 'node:url'
import { describe, expect, it, vi } from 'vitest'

import { getFreePort, isDirectRun, rmrf } from './cli-utils.mjs'

describe('cli-utils', () => {
  describe('isDirectRun', () => {
    it('returns false when argv1 is missing or empty', () => {
      expect(isDirectRun(import.meta.url, undefined)).toBe(false)
      expect(isDirectRun(import.meta.url, '')).toBe(false)
    })

    it('matches exact and relative paths for the same module', () => {
      const currentPath = fileURLToPath(import.meta.url)
      const relativePath = path.relative(process.cwd(), currentPath)
      expect(isDirectRun(import.meta.url, currentPath, 'linux')).toBe(true)
      expect(isDirectRun(import.meta.url, relativePath, 'linux')).toBe(true)
    })

    it('handles case-insensitivity on win32 and strict casing on posix', () => {
      const fakePath = path.resolve('scripts', 'SampleScript.mjs')
      const fakeUrl = pathToFileURL(fakePath).href
      const upperVariant = path.resolve('scripts', 'SAMPLESCRIPT.MJS')

      expect(isDirectRun(fakeUrl, upperVariant, 'win32')).toBe(true)
      expect(isDirectRun(fakeUrl, upperVariant, 'linux')).toBe(false)
    })
  })

  describe('getFreePort', () => {
    it('allocates a valid ephemeral TCP port', async () => {
      const port = await getFreePort()
      expect(Number.isInteger(port)).toBe(true)
      expect(port).toBeGreaterThan(0)
      expect(port).toBeLessThanOrEqual(65535)
    })
  })

  describe('rmrf', () => {
    it('removes a temporary directory recursively', async () => {
      const tmpDir = await fsp.mkdtemp(path.join(os.tmpdir(), 'cli-utils-rmrf-'))
      await fsp.writeFile(path.join(tmpDir, 'file.txt'), 'hello', 'utf8')
      expect(fs.existsSync(tmpDir)).toBe(true)

      await rmrf(tmpDir)
      expect(fs.existsSync(tmpDir)).toBe(false)
    })

    it('logs a warning instead of throwing when fs.rm rejects', async () => {
      const rmSpy = vi.spyOn(fsp, 'rm').mockRejectedValueOnce(new Error('EBUSY'))
      const warnSpy = vi.spyOn(console, 'warn').mockImplementation(() => {})

      await expect(rmrf('/locked/dir')).resolves.toBeUndefined()
      expect(rmSpy).toHaveBeenCalledTimes(1)
      expect(warnSpy).toHaveBeenCalledWith(expect.stringContaining('EBUSY'))
    })
  })
})
