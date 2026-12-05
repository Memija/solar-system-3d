import * as THREE from 'three'

import { drawMoon } from './inner-planet-textures'
import { configurePlanetCanvasTexture } from './texture-cache'
import { createNoise, getUint32View, hashSeed, safeCreateImageData } from './texture-noise'

export function drawPluto(ctx: CanvasRenderingContext2D, w: number, h: number): void {
  const imgData = safeCreateImageData(ctx, w, h)
  if (!imgData) {
    return
  }
  const data = imgData.data
  const total = w * h
  const u32 = getUint32View(data, total)
  const noise = createNoise(w, h, 6, 0.55)

  for (let idx = 0; idx < total; idx++) {
    const base = 120 + noise[idx] * 80
    const r = (base + 35) | 0
    const g = (base * 0.75) | 0
    const b = (base * 0.6) | 0
    if (u32) {
      u32[idx] = (255 << 24) | (b << 16) | (g << 8) | r
    } else {
      const p = idx * 4
      data[p] = r
      data[p + 1] = g
      data[p + 2] = b
      data[p + 3] = 255
    }
  }
  ctx.putImageData(imgData, 0, 0)
}

export function drawCeres(ctx: CanvasRenderingContext2D, w: number, h: number): void {
  drawMoon(ctx, w, h)
  // Bright salt spots (Occator crater)
  ctx.fillStyle = 'rgba(255, 255, 255, 0.95)'
  ctx.beginPath()
  ctx.arc(w * 0.48, h * 0.42, 6, 0, Math.PI * 2)
  ctx.fill()
}

export function drawHaumea(ctx: CanvasRenderingContext2D, w: number, h: number): void {
  const imgData = safeCreateImageData(ctx, w, h)
  if (!imgData) {
    return
  }
  const data = imgData.data
  const total = w * h
  const u32 = getUint32View(data, total)
  const noise = createNoise(w, h, 4, 0.5)

  if (u32) {
    for (let i = 0; i < total; i++) {
      const r = (180 + noise[i] * 65) | 0
      const g = r + 10 > 255 ? 255 : r + 10
      const b = r + 15 > 255 ? 255 : r + 15
      u32[i] = 0xff000000 | (b << 16) | (g << 8) | r
    }
  } else {
    for (let i = 0; i < total; i++) {
      const n = noise[i]
      const p = i * 4
      const b = 180 + n * 65
      data[p] = b
      data[p + 1] = b + 10
      data[p + 2] = b + 15
      data[p + 3] = 255
    }
  }
  ctx.putImageData(imgData, 0, 0)

  // Dark red spot
  ctx.fillStyle = 'rgba(160, 60, 40, 0.6)'
  ctx.beginPath()
  ctx.arc(w * 0.35, h * 0.5, 30, 0, Math.PI * 2)
  ctx.fill()
}

export function drawMakemake(ctx: CanvasRenderingContext2D, w: number, h: number): void {
  const imgData = safeCreateImageData(ctx, w, h)
  if (!imgData) {
    return
  }
  const data = imgData.data
  const total = w * h
  const u32 = getUint32View(data, total)
  const noise = createNoise(w, h, 5, 0.5)

  if (u32) {
    for (let i = 0; i < total; i++) {
      const n = noise[i]
      const r = (180 + n * 50) | 0
      const g = (100 + n * 40) | 0
      const b = (70 + n * 30) | 0
      u32[i] = 0xff000000 | (b << 16) | (g << 8) | r
    }
  } else {
    for (let i = 0; i < total; i++) {
      const n = noise[i]
      const p = i * 4
      data[p] = (180 + n * 50) | 0 // Reddish brown
      data[p + 1] = (100 + n * 40) | 0
      data[p + 2] = (70 + n * 30) | 0
      data[p + 3] = 255
    }
  }
  ctx.putImageData(imgData, 0, 0)
}

export function drawGenericPlanet(
  ctx: CanvasRenderingContext2D,
  w: number,
  h: number,
  name: string,
): void {
  const imgData = safeCreateImageData(ctx, w, h)
  if (!imgData) {
    return
  }
  const data = imgData.data
  const total = w * h
  const u32 = getUint32View(data, total)
  const noise = createNoise(w, h, 4, 0.5, hashSeed(name))

  if (u32) {
    for (let i = 0; i < total; i++) {
      const b = (120 + noise[i] * 80) | 0
      u32[i] = 0xff000000 | (b << 16) | (b << 8) | b
    }
  } else {
    for (let i = 0; i < total; i++) {
      const p = i * 4
      const b = (120 + noise[i] * 80) | 0
      data[p] = b
      data[p + 1] = b
      data[p + 2] = b
      data[p + 3] = 255
    }
  }
  ctx.putImageData(imgData, 0, 0)
}

let canvasFilterSupported: boolean | null = null

/** Whether CanvasRenderingContext2D.filter is implemented (Chromium, Firefox; not older Safari). */
function supportsCanvasFilter(ctx: CanvasRenderingContext2D): boolean {
  if (canvasFilterSupported === null) {
    canvasFilterSupported =
      typeof CanvasRenderingContext2D !== 'undefined' &&
      'filter' in CanvasRenderingContext2D.prototype &&
      ctx instanceof CanvasRenderingContext2D
  }
  return canvasFilterSupported
}

function applyCpuLuminanceContrast(
  ctx: CanvasRenderingContext2D,
  width: number,
  height: number,
): void {
  if (typeof ctx.getImageData !== 'function') {
    return
  }
  const imgData = ctx.getImageData(0, 0, width, height)
  if (!imgData || !imgData.data) {
    return
  }
  const d = imgData.data
  const total = width * height
  const u32 = getUint32View(d, total)
  for (let i = 0; i < total; i++) {
    const p = i * 4
    // Perceptual luminance boosted around midtones for crisp crater/ridge normal relief
    const lum = 0.299 * d[p] + 0.587 * d[p + 1] + 0.114 * d[p + 2]
    const contrasted = Math.max(0, Math.min(255, ((lum - 128) * 1.35 + 128.5) | 0))
    if (u32) {
      u32[i] = (255 << 24) | (contrasted << 16) | (contrasted << 8) | contrasted
    } else {
      d[p] = contrasted
      d[p + 1] = contrasted
      d[p + 2] = contrasted
      d[p + 3] = 255
    }
  }
  ctx.putImageData(imgData, 0, 0)
}

export function deriveLuminanceBumpTexture(
  srcCanvas: HTMLCanvasElement,
): THREE.CanvasTexture | null {
  const width = Math.min(1024, srcCanvas.width || 1024)
  const height = Math.min(512, srcCanvas.height || 512)
  const canvas = document.createElement('canvas')
  canvas.width = width
  canvas.height = height
  const ctx = canvas.getContext('2d')
  if (!ctx) {
    return null
  }

  try {
    const useCanvasFilter = supportsCanvasFilter(ctx)
    if (useCanvasFilter) {
      // GPU path: luminance + midtone contrast applied by the canvas filter pipeline,
      // avoiding a synchronous GPU->CPU getImageData readback per bump map.
      ctx.filter = 'grayscale(1) contrast(1.35)'
      ctx.drawImage(srcCanvas, 0, 0, width, height)
      ctx.filter = 'none'
    } else {
      ctx.drawImage(srcCanvas, 0, 0, width, height)
      applyCpuLuminanceContrast(ctx, width, height)
    }
  } catch {
    // Safe fallback in test environment
  }

  return configurePlanetCanvasTexture(new THREE.CanvasTexture(canvas))
}
