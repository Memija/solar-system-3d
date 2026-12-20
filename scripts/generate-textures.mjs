#!/usr/bin/env node
/**
 * Pre-bake procedural planetary surface, bump & mobile cloud maps from
 * `src/utils/textures/texture-generator.ts` into static `.webp` assets under
 * `public/textures/planets/`.
 *
 * Usage:
 *   npm run generate:textures
 */

import fs from 'node:fs/promises'
import path from 'node:path'
import process from 'node:process'
import { fileURLToPath } from 'node:url'

import { isDirectRun } from './lib/cli-utils.mjs'

const projectRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')
export const DEFAULT_OUT_DIR = path.join(projectRoot, 'public', 'textures', 'planets')

export const WORLD_TEXTURES = [
  'Mercury',
  'Venus',
  'EarthClouds',
  'Mars',
  'Phobos',
  'Deimos',
  'Jupiter',
  'Io',
  'Europa',
  'Ganymede',
  'Callisto',
  'Saturn',
  'Mimas',
  'Enceladus',
  'Titan',
  'Iapetus',
  'Uranus',
  'Neptune',
  'Triton',
  'Pluto',
  'Charon',
  'Ceres',
  'Eris',
  'Haumea',
  'Makemake',
]

export const PREBAKED_BUMP_WORLDS = ['Mercury', 'Mars', 'Mimas', 'Iapetus']
export const MOBILE_VARIANT_WORLDS = ['EarthClouds']

export function buildGeneratorModulePath(baseUrl) {
  const { pathname } = new URL(baseUrl)
  const normalizedBase = pathname.endsWith('/') ? pathname : `${pathname}/`
  return `${normalizedBase}src/utils/textures/texture-generator.ts`
}

/* v8 ignore start -- executes inside Playwright's browser page context */
function stripTouchSupportInPage() {
  Object.defineProperty(Navigator.prototype, 'maxTouchPoints', {
    get: () => 0,
    configurable: true,
  })
  delete window.ontouchstart
}

async function renderWorldInPage({ worldName, modulePath, shouldBakeBump, shouldBakeMobile }) {
  const mod = await import(/* @vite-ignore */ modulePath)
  const { TextureGenerator } = mod
  const encodeCanvas = async (canvas, quality) => {
    const blob = await new Promise((resolve) => canvas.toBlob(resolve, 'image/webp', quality))
    if (!blob) {
      throw new Error(`Failed to encode WebP texture for ${worldName}`)
    }
    const buf = await blob.arrayBuffer()
    const bytes = new Uint8Array(buf)
    let binary = ''
    const chunk = 0x8000
    for (let i = 0; i < bytes.length; i += chunk) {
      binary += String.fromCharCode(...bytes.subarray(i, i + chunk))
    }
    return btoa(binary)
  }

  const tex = TextureGenerator.getPlanetTexture(worldName)
  const surface = await encodeCanvas(tex.image, 0.86)

  let bump = null
  if (shouldBakeBump) {
    const bumpTex = TextureGenerator.getPlanetBumpMap(worldName)
    if (bumpTex?.image) {
      bump = await encodeCanvas(bumpTex.image, 0.96)
    }
  }

  let mobile = null
  if (shouldBakeMobile && tex.image) {
    const mobileCanvas = document.createElement('canvas')
    mobileCanvas.width = Math.max(1, Math.min(1024, Math.round(tex.image.width / 2)))
    mobileCanvas.height = Math.max(1, Math.min(512, Math.round(tex.image.height / 2)))
    const ctx = mobileCanvas.getContext('2d')
    if (ctx) {
      ctx.drawImage(tex.image, 0, 0, mobileCanvas.width, mobileCanvas.height)
      mobile = await encodeCanvas(mobileCanvas, 0.84)
    }
  }

  TextureGenerator.dispose()
  return { surface, bump, mobile }
}
/* v8 ignore stop */

async function writeEncodedTexture(outDir, fileBase, base64, elapsedMs = null) {
  const buffer = Buffer.from(base64, 'base64')
  await fs.writeFile(path.join(outDir, `${fileBase}.webp`), buffer)
  const timing = elapsedMs === null ? '' : `  (${elapsedMs} ms)`
  console.log(
    `  ✓ ${fileBase.padEnd(18)} ${(buffer.length / 1024).toFixed(1).padStart(6)} KB${timing}`,
  )
  return buffer.length
}

export async function bakeSingleWorld(
  page,
  name,
  {
    outDir = DEFAULT_OUT_DIR,
    modulePath = '/solar-system-3d/src/utils/textures/texture-generator.ts',
    bumpWorlds = PREBAKED_BUMP_WORLDS,
    mobileWorlds = MOBILE_VARIANT_WORLDS,
  } = {},
) {
  const t0 = Date.now()
  const result = await page.evaluate(renderWorldInPage, {
    worldName: name,
    modulePath,
    shouldBakeBump: bumpWorlds.includes(name),
    shouldBakeMobile: mobileWorlds.includes(name),
  })

  let bytes = await writeEncodedTexture(outDir, name, result.surface, Date.now() - t0)
  if (result.bump) {
    bytes += await writeEncodedTexture(outDir, `${name}_bump`, result.bump)
  }
  if (result.mobile) {
    bytes += await writeEncodedTexture(outDir, `${name}_mobile`, result.mobile)
  }
  return bytes
}

export async function openGeneratorPage(browser, baseUrl) {
  const normalizedBase = baseUrl.endsWith('/') ? baseUrl : `${baseUrl}/`
  const context = await browser.newContext({
    viewport: { width: 1600, height: 900 },
    deviceScaleFactor: 1,
    hasTouch: false,
    isMobile: false,
  })
  await context.addInitScript(stripTouchSupportInPage)
  const page = await context.newPage()
  await page.route('**/__gen.html', (route) =>
    route.fulfill({
      status: 200,
      contentType: 'text/html',
      body: '<!doctype html><html><body></body></html>',
    }),
  )
  await page.goto(`${normalizedBase}__gen.html`, { waitUntil: 'domcontentloaded' })
  return page
}

export async function main(deps = {}) {
  const vite = deps.vite ?? (await import('vite'))
  const chromium = deps.chromium ?? (await import('playwright')).chromium
  const outDir = deps.outDir ?? DEFAULT_OUT_DIR
  const worlds = deps.worlds ?? WORLD_TEXTURES
  const env = deps.env ?? process.env

  await fs.mkdir(outDir, { recursive: true })

  const server = await vite.createServer({
    root: projectRoot,
    logLevel: 'error',
    server: { host: '127.0.0.1', port: 0, strictPort: false },
  })
  await server.listen()

  let browser = null
  try {
    const baseUrl = server.resolvedUrls?.local?.[0]
    if (!baseUrl) {
      throw new Error('Failed to resolve local Vite server URL')
    }

    const channel = env.PERF_CHANNEL || 'chrome'
    browser = await chromium.launch({
      headless: true,
      ...(channel === 'bundled' ? {} : { channel }),
      args: ['--enable-gpu', '--ignore-gpu-blocklist'],
    })

    const modulePath = buildGeneratorModulePath(baseUrl)
    const page = await openGeneratorPage(browser, baseUrl)
    let totalBytes = 0
    for (const name of worlds) {
      totalBytes += await bakeSingleWorld(page, name, { outDir, modulePath })
    }
    console.log(
      `\nGenerated ${worlds.length} WebP textures in ${path.relative(projectRoot, outDir)} (${(totalBytes / 1024).toFixed(1)} KB total).`,
    )
    return totalBytes
  } finally {
    if (browser) {
      await browser.close()
    }
    await server.close()
  }
}

if (isDirectRun(import.meta.url)) {
  main().catch((err) => {
    console.error('generate-textures failed:', err)
    process.exit(1)
  })
}
