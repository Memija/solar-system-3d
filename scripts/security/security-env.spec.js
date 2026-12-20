import path from 'node:path'
import { describe, expect, it, vi } from 'vitest'

import {
  checkCommandExists,
  checkSocketAuth,
  isDockerAvailable,
  parseSocketConfigFile,
  refreshWindowsPath,
} from './security-env.mjs'

describe('security-env', () => {
  describe('refreshWindowsPath', () => {
    it('does nothing on non-win32 platforms or when LOCALAPPDATA is unset', () => {
      const env = { PATH: '/usr/bin', LOCALAPPDATA: 'C:\\Users\\Test\\AppData\\Local' }
      refreshWindowsPath({ platform: 'linux', env })
      expect(env.PATH).toBe('/usr/bin')

      const winEnv = { PATH: 'C:\\Windows' }
      refreshWindowsPath({ platform: 'win32', env: winEnv })
      expect(winEnv.PATH).toBe('C:\\Windows')
    })

    it('appends WinGet Links and package directories without case-insensitive duplicates', () => {
      const localAppData = path.join('C:', 'Users', 'Test', 'AppData', 'Local')
      const linksDir = path.join(localAppData, 'Microsoft', 'WinGet', 'Links')
      const packagesDir = path.join(localAppData, 'Microsoft', 'WinGet', 'Packages')
      const pkgA = path.join(packagesDir, 'Trivy')
      const env = {
        LOCALAPPDATA: localAppData,
        PATH: `${linksDir.toUpperCase()};C:\\Windows`,
      }
      const fsApi = {
        existsSync: vi.fn((target) => target === linksDir || target === packagesDir),
        readdirSync: vi.fn(() => ['Trivy', 'Gitleaks']),
      }

      refreshWindowsPath({ platform: 'win32', env, fsApi })

      const parts = env.PATH.split(';')
      expect(parts).toContain(pkgA)
      expect(parts).toContain(path.join(packagesDir, 'Gitleaks'))
      expect(parts.filter((p) => p.toLowerCase() === linksDir.toLowerCase())).toHaveLength(1)
    })

    it('ignores unreadable WinGet package directories', () => {
      const env = { LOCALAPPDATA: 'C:\\Local', PATH: 'C:\\Windows' }
      const fsApi = {
        existsSync: vi.fn(() => true),
        readdirSync: vi.fn(() => {
          throw new Error('EACCES')
        }),
      }

      refreshWindowsPath({ platform: 'win32', env, fsApi })
      expect(env.PATH).toContain('Links')
    })
  })

  describe('checkCommandExists', () => {
    it('uses where.exe on win32 and which on posix without spawning a shell', () => {
      const spawn = vi.fn(() => ({ status: 0, error: undefined }))
      expect(checkCommandExists('trivy', { platform: 'win32', spawn })).toBe(true)
      expect(spawn).toHaveBeenCalledWith('where.exe', ['trivy'], { stdio: 'ignore' })

      expect(checkCommandExists('trivy', { platform: 'linux', spawn })).toBe(true)
      expect(spawn).toHaveBeenCalledWith('which', ['trivy'], { stdio: 'ignore' })
    })

    it('returns false on empty command, non-zero exit, or spawn error', () => {
      expect(checkCommandExists('', { spawn: vi.fn() })).toBe(false)
      expect(checkCommandExists('  ', { spawn: vi.fn() })).toBe(false)
      expect(checkCommandExists('missing', { spawn: vi.fn(() => ({ status: 1 })) })).toBe(false)
      expect(
        checkCommandExists('missing', {
          spawn: vi.fn(() => ({ status: 0, error: new Error('ENOENT') })),
        }),
      ).toBe(false)
    })
  })

  describe('isDockerAvailable', () => {
    it('returns true only when docker info succeeds without error', () => {
      const okSpawn = vi.fn(() => ({ status: 0 }))
      expect(isDockerAvailable({ spawn: okSpawn })).toBe(true)
      expect(okSpawn).toHaveBeenCalledWith('docker', ['info'], { stdio: 'ignore' })

      expect(isDockerAvailable({ spawn: vi.fn(() => ({ status: 1 })) })).toBe(false)
      expect(
        isDockerAvailable({ spawn: vi.fn(() => ({ status: null, error: new Error('ENOENT') })) }),
      ).toBe(false)
    })
  })

  describe('parseSocketConfigFile & checkSocketAuth', () => {
    it('parses plain JSON, base64 JSON, demo tokens, missing tokens, and invalid files', () => {
      const realToken = ['skt', 'demo_placeholder_token'].join('_')
      expect(
        parseSocketConfigFile('/cfg.json', {
          readFileSync: () => JSON.stringify({ apiToken: realToken, defaultOrg: 'Acme' }),
        }),
      ).toEqual({ authenticated: true, isDemoToken: false })

      const encodedDemo = Buffer.from(
        JSON.stringify({ apiToken: realToken, defaultOrg: 'SocketDemo' }),
      ).toString('base64')
      expect(
        parseSocketConfigFile('/cfg.json', {
          readFileSync: () => encodedDemo,
        }),
      ).toEqual({ authenticated: false, isDemoToken: true })

      expect(
        parseSocketConfigFile('/cfg.json', {
          readFileSync: () => JSON.stringify({ apiToken: 'undefined' }),
        }),
      ).toBeNull()

      expect(
        parseSocketConfigFile('/cfg.json', {
          readFileSync: () => '{bad json',
        }),
      ).toBeNull()
    })

    it('detects Socket auth via env vars, config files, or unauthenticated fallback', () => {
      expect(checkSocketAuth({ env: { SOCKET_CLI_API_TOKEN: 'configured' } })).toEqual({
        authenticated: true,
        isDemoToken: false,
      })
      expect(checkSocketAuth({ env: { SOCKET_SECURITY_API_KEY: 'configured' } })).toEqual({
        authenticated: true,
        isDemoToken: false,
      })

      const targetPath = path.join('/home/user', '.config', 'socket', 'settings', 'config.json')
      expect(
        checkSocketAuth({
          env: {},
          homedir: () => '/home/user',
          existsSync: (p) => p === targetPath,
          readFileSync: () => JSON.stringify({ apiToken: 'tok', defaultOrg: 'Org' }),
        }),
      ).toEqual({ authenticated: true, isDemoToken: false })

      expect(
        checkSocketAuth({
          env: {},
          homedir: () => '/home/user',
          existsSync: () => false,
        }),
      ).toEqual({ authenticated: false, isDemoToken: false })
    })
  })
})
