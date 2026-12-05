#!/usr/bin/env node
/**
 * Pre-bake procedural planetary surface & cloud maps from `src/utils/textures/texture-generator.ts`
 * into static `.webp` assets under `public/textures/planets/`.
 *
 * Usage:
 *   npm run generate:textures
 */

import fs from 'node:fs/promises'
import path from 'node:path'
import process from 'node:process'
import { fileURLToPath } from 'node:url'

const projectRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')
const outDir = path.join(projectRoot, 'public', 'textures', 'planets')

const WORLD_TEXTURES = [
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

async function bakeSingleWorld(page, name) {
  const t0 = Date.now()
  const result = await page.evaluate(
    async ({ worldName }) => {
      const mod = await import('/solar-system-3d/src/utils/textures/texture-generator.ts')
      const { TextureGenerator } = mod
      const encodeCanvas = async (canvas, quality) => {
        const blob = await new Promise((resolve) => canvas.toBlob(resolve, 'image/webp', quality))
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
      if (worldName === 'Mimas' || worldName === 'Iapetus') {
        const bumpTex = TextureGenerator.getPlanetBumpMap(worldName)
        if (bumpTex?.image) {
          bump = await encodeCanvas(bumpTex.image, 0.96)
        }
      }
      TextureGenerator.dispose()
      return { surface, bump }
    },
    { worldName: name },
  )

  const buffer = Buffer.from(result.surface, 'base64')
  await fs.writeFile(path.join(outDir, `${name}.webp`), buffer)
  let bytes = buffer.length
  console.log(
    `  ✓ ${name.padEnd(12)} ${(buffer.length / 1024).toFixed(1).padStart(6)} KB  (${Date.now() - t0} ms)`,
  )

  if (result.bump) {
    const bumpBuffer = Buffer.from(result.bump, 'base64')
    await fs.writeFile(path.join(outDir, `${name}_bump.webp`), bumpBuffer)
    bytes += bumpBuffer.length
    console.log(
      `  ✓ ${(name + '_bump').padEnd(12)} ${(bumpBuffer.length / 1024).toFixed(1).padStart(6)} KB`,
    )
  }

  return bytes
}

async function openGeneratorPage(browser, baseUrl) {
  const context = await browser.newContext({
    viewport: { width: 1600, height: 900 },
    deviceScaleFactor: 1,
    hasTouch: false,
    isMobile: false,
  })
  await context.addInitScript(() => {
    Object.defineProperty(Navigator.prototype, 'maxTouchPoints', {
      get: () => 0,
      configurable: true,
    })
    delete window.ontouchstart
  })
  const page = await context.newPage()
  await page.route('**/__gen.html', (route) =>
    route.fulfill({
      status: 200,
      contentType: 'text/html',
      body: '<!doctype html><html><body></body></html>',
    }),
  )
  await page.goto(`${baseUrl}__gen.html`, { waitUntil: 'domcontentloaded' })
  return page
}

async function main() {
  const vite = await import('vite')
  const { chromium } = await import('playwright')

  await fs.mkdir(outDir, { recursive: true })

  const server = await vite.createServer({
    root: projectRoot,
    logLevel: 'error',
    server: { host: '127.0.0.1', port: 0, strictPort: false },
  })
  await server.listen()
  const baseUrl = server.resolvedUrls?.local?.[0]
  if (!baseUrl) {
    await server.close()
    throw new Error('Failed to resolve local Vite server URL')
  }

  const channel = process.env.PERF_CHANNEL || 'chrome'
  const browser = await chromium.launch({
    headless: true,
    ...(channel === 'bundled' ? {} : { channel }),
    args: ['--enable-gpu', '--ignore-gpu-blocklist'],
  })

  try {
    const page = await openGeneratorPage(browser, baseUrl)
    let totalBytes = 0
    for (const name of WORLD_TEXTURES) {
      totalBytes += await bakeSingleWorld(page, name)
    }
    console.log(
      `\nGenerated ${WORLD_TEXTURES.length} WebP textures in ${path.relative(projectRoot, outDir)} (${(totalBytes / 1024).toFixed(1)} KB total).`,
    )
  } finally {
    await browser.close()
    await server.close()
  }
}

const isDirectRun =
  process.argv[1] && fileURLToPath(import.meta.url).toLowerCase() === process.argv[1].toLowerCase()

if (isDirectRun) {
  main().catch((err) => {
    console.error('generate-textures failed:', err)
    process.exit(1)
  })
}
