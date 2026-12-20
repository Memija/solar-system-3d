import fs from 'node:fs'
import fsp from 'node:fs/promises'
import os from 'node:os'
import path from 'node:path'
import { afterEach, describe, expect, it, vi } from 'vitest'

import {
  bakeSingleWorld,
  buildGeneratorModulePath,
  DEFAULT_OUT_DIR,
  main,
  MOBILE_VARIANT_WORLDS,
  openGeneratorPage,
  PREBAKED_BUMP_WORLDS,
  WORLD_TEXTURES,
} from './generate-textures.mjs'

describe('generate-textures', () => {
  const tempDirs = []

  afterEach(() => {
    for (const dir of tempDirs.splice(0)) {
      fs.rmSync(dir, { recursive: true, force: true })
    }
  })

  it('stays in sync with PREBAKED_BUMP_WORLDS in texture-cache.ts and baked public assets', () => {
    const cacheSource = fs.readFileSync(
      path.resolve(process.cwd(), 'src', 'utils', 'textures', 'texture-cache.ts'),
      'utf8',
    )
    const match = cacheSource.match(/PREBAKED_BUMP_WORLDS[\s\S]*?new Set\(\[([\s\S]*?)\]\)/)
    expect(match).not.toBeNull()
    const runtimeBumpWorlds = [...match[1].matchAll(/'([^']+)'/g)].map((m) => m[1])
    expect([...PREBAKED_BUMP_WORLDS].sort()).toEqual(runtimeBumpWorlds.sort())

    const existingFiles = new Set(fs.readdirSync(DEFAULT_OUT_DIR))
    for (const world of WORLD_TEXTURES) {
      expect(existingFiles.has(`${world}.webp`)).toBe(true)
    }
    for (const world of PREBAKED_BUMP_WORLDS) {
      expect(existingFiles.has(`${world}_bump.webp`)).toBe(true)
    }
    for (const world of MOBILE_VARIANT_WORLDS) {
      expect(existingFiles.has(`${world}_mobile.webp`)).toBe(true)
    }
  })

  it('builds the Vite module import path from baseUrl with or without trailing slash', () => {
    expect(buildGeneratorModulePath('http://127.0.0.1:5173/solar-system-3d/')).toBe(
      '/solar-system-3d/src/utils/textures/texture-generator.ts',
    )
    expect(buildGeneratorModulePath('http://127.0.0.1:5173/solar-system-3d')).toBe(
      '/solar-system-3d/src/utils/textures/texture-generator.ts',
    )
  })

  it('bakes surface, bump, and mobile variants into WebP files', async () => {
    vi.spyOn(console, 'log').mockImplementation(() => {})
    const outDir = await fsp.mkdtemp(path.join(os.tmpdir(), 'gen-tex-bake-'))
    tempDirs.push(outDir)

    const surfaceB64 = Buffer.from('surface-bytes').toString('base64')
    const bumpB64 = Buffer.from('bump-bytes').toString('base64')
    const mobileB64 = Buffer.from('mobile-bytes').toString('base64')
    const page = {
      evaluate: vi.fn(async (_fn, args) => ({
        surface: surfaceB64,
        bump: args.shouldBakeBump ? bumpB64 : null,
        mobile: args.shouldBakeMobile ? mobileB64 : null,
      })),
    }

    const bytesMars = await bakeSingleWorld(page, 'Mars', { outDir })
    expect(bytesMars).toBe('surface-bytes'.length + 'bump-bytes'.length)
    expect(fs.existsSync(path.join(outDir, 'Mars.webp'))).toBe(true)
    expect(fs.existsSync(path.join(outDir, 'Mars_bump.webp'))).toBe(true)

    const bytesClouds = await bakeSingleWorld(page, 'EarthClouds', { outDir })
    expect(bytesClouds).toBe('surface-bytes'.length + 'mobile-bytes'.length)
    expect(fs.existsSync(path.join(outDir, 'EarthClouds.webp'))).toBe(true)
    expect(fs.existsSync(path.join(outDir, 'EarthClouds_mobile.webp'))).toBe(true)
  })

  it('configures desktop page route for __gen.html in openGeneratorPage', async () => {
    const fulfill = vi.fn()
    const page = {
      route: vi.fn(async (_pattern, handler) => handler({ fulfill })),
      goto: vi.fn(async () => {}),
    }
    const context = {
      addInitScript: vi.fn(async () => {}),
      newPage: vi.fn(async () => page),
    }
    const browser = { newContext: vi.fn(async () => context) }

    const opened = await openGeneratorPage(browser, 'http://127.0.0.1:5173/solar-system-3d')
    expect(opened).toBe(page)
    expect(fulfill).toHaveBeenCalledWith(expect.objectContaining({ status: 200 }))
    expect(page.goto).toHaveBeenCalledWith('http://127.0.0.1:5173/solar-system-3d/__gen.html', {
      waitUntil: 'domcontentloaded',
    })
  })

  it('orchestrates Vite + Playwright in main() and always closes server on launch failure', async () => {
    vi.spyOn(console, 'log').mockImplementation(() => {})
    const outDir = await fsp.mkdtemp(path.join(os.tmpdir(), 'gen-tex-main-'))
    tempDirs.push(outDir)

    const closeServer = vi.fn(async () => {})
    const closeBrowser = vi.fn(async () => {})
    const page = {
      route: vi.fn(async () => {}),
      goto: vi.fn(async () => {}),
      evaluate: vi.fn(async () => ({
        surface: Buffer.from('webp').toString('base64'),
        bump: null,
        mobile: null,
      })),
    }
    const browser = {
      newContext: vi.fn(async () => ({
        addInitScript: vi.fn(async () => {}),
        newPage: vi.fn(async () => page),
      })),
      close: closeBrowser,
    }

    const total = await main({
      outDir,
      worlds: ['Venus'],
      env: { PERF_CHANNEL: 'bundled' },
      vite: {
        createServer: vi.fn(async () => ({
          listen: vi.fn(async () => {}),
          resolvedUrls: { local: ['http://127.0.0.1:5173/solar-system-3d/'] },
          close: closeServer,
        })),
      },
      chromium: { launch: vi.fn(async () => browser) },
    })

    expect(total).toBe(4)
    expect(closeBrowser).toHaveBeenCalledTimes(1)
    expect(closeServer).toHaveBeenCalledTimes(1)

    const leakedServerClose = vi.fn(async () => {})
    await expect(
      main({
        outDir,
        worlds: ['Venus'],
        vite: {
          createServer: vi.fn(async () => ({
            listen: vi.fn(async () => {}),
            resolvedUrls: { local: ['http://127.0.0.1:5173/solar-system-3d/'] },
            close: leakedServerClose,
          })),
        },
        chromium: { launch: vi.fn().mockRejectedValue(new Error('No browser')) },
      }),
    ).rejects.toThrow('No browser')
    expect(leakedServerClose).toHaveBeenCalledTimes(1)

    const noUrlServerClose = vi.fn(async () => {})
    await expect(
      main({
        outDir,
        worlds: ['Venus'],
        vite: {
          createServer: vi.fn(async () => ({
            listen: vi.fn(async () => {}),
            resolvedUrls: { local: [] },
            close: noUrlServerClose,
          })),
        },
        chromium: { launch: vi.fn() },
      }),
    ).rejects.toThrow('Failed to resolve local Vite server URL')
    expect(noUrlServerClose).toHaveBeenCalledTimes(1)
  })
})
