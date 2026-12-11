import * as THREE from 'three'

import { drawMoon } from './moon-textures'
import { configurePlanetCanvasTexture } from './texture-cache'
import { fillLinearNoiseSurface, getUint32View } from './texture-canvas'
import { hashSeed } from './texture-noise'

export function drawPluto(ctx: CanvasRenderingContext2D, w: number, h: number): void {
  fillLinearNoiseSurface(ctx, w, h, {
    octaves: 6,
    persistence: 0.55,
    r0: 155,
    rScale: 80,
    g0: 90,
    gScale: 60,
    b0: 72,
    bScale: 48,
  })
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
  if (
    !fillLinearNoiseSurface(ctx, w, h, {
      octaves: 4,
      persistence: 0.5,
      r0: 180,
      rScale: 65,
      g0: 190,
      gScale: 65,
      b0: 195,
      bScale: 65,
    })
  ) {
    return
  }

  // Dark red spot
  ctx.fillStyle = 'rgba(160, 60, 40, 0.6)'
  ctx.beginPath()
  ctx.arc(w * 0.35, h * 0.5, 30, 0, Math.PI * 2)
  ctx.fill()
}

export function drawMakemake(ctx: CanvasRenderingContext2D, w: number, h: number): void {
  fillLinearNoiseSurface(ctx, w, h, {
    octaves: 5,
    persistence: 0.5,
    r0: 180,
    rScale: 50,
    g0: 100,
    gScale: 40,
    b0: 70,
    bScale: 30,
  })
}

export function drawGenericPlanet(
  ctx: CanvasRenderingContext2D,
  w: number,
  h: number,
  name: string,
): void {
  fillLinearNoiseSurface(ctx, w, h, {
    octaves: 4,
    persistence: 0.5,
    seed: hashSeed(name),
    r0: 120,
    rScale: 80,
    g0: 120,
    gScale: 80,
    b0: 120,
    bScale: 80,
  })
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
