/**
 * Environment and authentication detection helpers for local security scanners.
 */

import { spawnSync } from 'node:child_process'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import process from 'node:process'

/**
 * Ensures Windows PATH includes WinGet package directories and links so newly installed
 * CLI tools are immediately recognized without requiring a shell/IDE restart.
 *
 * @param {object} [deps]
 * @param {NodeJS.Platform} [deps.platform]
 * @param {NodeJS.ProcessEnv} [deps.env]
 * @param {{ existsSync: typeof fs.existsSync, readdirSync: typeof fs.readdirSync }} [deps.fsApi]
 */
export function refreshWindowsPath({
  platform = process.platform,
  env = process.env,
  fsApi = fs,
} = {}) {
  if (platform !== 'win32') {
    return
  }

  const localAppData = env.LOCALAPPDATA
  if (!localAppData) {
    return
  }

  const wingetPackagesDir = path.join(localAppData, 'Microsoft', 'WinGet', 'Packages')
  const wingetLinksDir = path.join(localAppData, 'Microsoft', 'WinGet', 'Links')

  const extraDirs = []
  if (fsApi.existsSync(wingetLinksDir)) {
    extraDirs.push(wingetLinksDir)
  }

  if (fsApi.existsSync(wingetPackagesDir)) {
    try {
      const subdirs = fsApi.readdirSync(wingetPackagesDir)
      for (const subdir of subdirs) {
        extraDirs.push(path.join(wingetPackagesDir, subdir))
      }
    } catch {
      // Ignore unreadable WinGet package directory
    }
  }

  const currentPathParts = (env.PATH || '')
    .split(';')
    .map((p) => p.trim())
    .filter(Boolean)
  const pathSet = new Set(currentPathParts.map((p) => p.toLowerCase()))

  for (const dir of extraDirs) {
    if (!pathSet.has(dir.toLowerCase())) {
      currentPathParts.push(dir)
      pathSet.add(dir.toLowerCase())
    }
  }

  env.PATH = currentPathParts.join(';')
}

/**
 * Checks if a command/executable exists in PATH without invoking a shell.
 *
 * @param {string} cmd
 * @param {object} [deps]
 * @param {NodeJS.Platform} [deps.platform]
 * @param {typeof spawnSync} [deps.spawn]
 * @returns {boolean}
 */
export function checkCommandExists(cmd, { platform = process.platform, spawn = spawnSync } = {}) {
  if (typeof cmd !== 'string' || !cmd.trim()) {
    return false
  }
  const locator = platform === 'win32' ? 'where.exe' : 'which'
  const result = spawn(locator, [cmd.trim()], { stdio: 'ignore' })
  return !result.error && result.status === 0
}

/**
 * Checks if the Docker daemon is reachable without invoking a shell.
 *
 * @param {object} [deps]
 * @param {typeof spawnSync} [deps.spawn]
 * @returns {boolean}
 */
export function isDockerAvailable({ spawn = spawnSync } = {}) {
  const result = spawn('docker', ['info'], { stdio: 'ignore' })
  return !result.error && result.status === 0
}

/**
 * Parses a Socket CLI configuration file (plain JSON or base64-encoded JSON).
 *
 * @param {string} filePath
 * @param {{ readFileSync?: typeof fs.readFileSync }} [deps]
 * @returns {{ authenticated: boolean, isDemoToken: boolean } | null}
 */
export function parseSocketConfigFile(filePath, { readFileSync = fs.readFileSync } = {}) {
  try {
    const raw = readFileSync(filePath, 'utf8').trim()
    let jsonStr = raw
    try {
      const decoded = Buffer.from(raw, 'base64').toString('utf8')
      if (decoded.includes('apiToken')) {
        jsonStr = decoded
      }
    } catch {
      // Fall back to parsing raw JSON directly
    }
    const parsed = JSON.parse(jsonStr)
    if (!parsed.apiToken || parsed.apiToken === 'undefined') {
      return null
    }
    if (parsed.defaultOrg === 'SocketDemo') {
      return { authenticated: false, isDemoToken: true }
    }
    return { authenticated: true, isDemoToken: false }
  } catch {
    return null
  }
}

/**
 * Checks if Socket API authentication is configured with valid scan permissions.
 *
 * @param {object} [deps]
 * @param {NodeJS.ProcessEnv} [deps.env]
 * @param {() => string} [deps.homedir]
 * @param {typeof fs.existsSync} [deps.existsSync]
 * @param {typeof fs.readFileSync} [deps.readFileSync]
 * @returns {{ authenticated: boolean, isDemoToken: boolean }}
 */
export function checkSocketAuth({
  env = process.env,
  homedir = os.homedir,
  existsSync = fs.existsSync,
  readFileSync = fs.readFileSync,
} = {}) {
  if (env.SOCKET_CLI_API_TOKEN || env.SOCKET_SECURITY_API_KEY) {
    return { authenticated: true, isDemoToken: false }
  }

  const home = homedir()
  const candidates = [
    env.LOCALAPPDATA && path.join(env.LOCALAPPDATA, 'socket', 'settings', 'config.json'),
    path.join(home, '.config', 'socket', 'settings', 'config.json'),
    path.join(home, '.socket', 'settings', 'config.json'),
  ].filter(Boolean)

  for (const candidate of candidates) {
    if (!existsSync(candidate)) {
      continue
    }
    const status = parseSocketConfigFile(candidate, { readFileSync })
    if (status) {
      return status
    }
  }

  return { authenticated: false, isDemoToken: false }
}
