import {
  drawWrappedCrater,
  fillLinearNoiseSurface,
  getUint32View,
  safeCreateImageData,
} from './texture-canvas'
import { createLcgRandom, createNoise } from './texture-noise'

export function drawMercury(ctx: CanvasRenderingContext2D, w: number, h: number): void {
  if (
    !fillLinearNoiseSurface(ctx, w, h, {
      octaves: 6,
      persistence: 0.55,
      seed: 10113,
      r0: 108,
      rScale: 110,
      g0: 104,
      gScale: 110,
      b0: 100,
      bScale: 110,
    })
  ) {
    return
  }

  // Add impact craters wrapped seamlessly across u = 0 / 1
  ctx.fillStyle = 'rgba(40, 40, 40, 0.4)'
  ctx.strokeStyle = 'rgba(210, 210, 210, 0.35)'
  ctx.lineWidth = 2

  const rand = createLcgRandom(42)

  for (let i = 0; i < 350; i++) {
    const cx = rand() * w
    const cy = (0.1 + rand() * 0.8) * h
    const r = 3 + rand() * 22

    drawWrappedCrater(w, cx, cy, r, (x, y, rad) => {
      ctx.beginPath()
      ctx.arc(x, y, rad, 0, Math.PI * 2)
      ctx.fill()
      ctx.stroke()

      if (rad > 12) {
        ctx.fillStyle = 'rgba(230, 230, 230, 0.4)'
        ctx.beginPath()
        ctx.arc(x, y, rad * 0.25, 0, Math.PI * 2)
        ctx.fill()
        ctx.fillStyle = 'rgba(40, 40, 40, 0.4)'
      }
    })
  }
}

export function drawVenus(ctx: CanvasRenderingContext2D, w: number, h: number): void {
  const imgData = safeCreateImageData(ctx, w, h)
  if (!imgData) {
    return
  }
  const data = imgData.data
  const u32 = getUint32View(data, w * h)
  const noise1 = createNoise(w, h, 5, 0.5, 20229)
  const noise2 = createNoise(w, h, 3, 0.6, 20987)

  for (let y = 0; y < h; y++) {
    const lat = (y / h) * Math.PI
    const latFlow = Math.sin(lat * 3) * 0.15
    const shiftOffset = (Math.floor(latFlow * w) + w) % w
    const rowBase = y * w

    for (let x = 0; x < w; x++) {
      const shiftX = (x + shiftOffset) % w
      const idx = rowBase + shiftX
      const n = noise1[idx] * 0.6 + noise2[idx] * 0.4
      const r = (220 + n * 35) | 0
      const g = (180 + n * 45) | 0
      const b = (110 + n * 40) | 0
      const outIdx = rowBase + x

      if (u32) {
        u32[outIdx] = (255 << 24) | (b << 16) | (g << 8) | r
      } else {
        const p = outIdx * 4
        data[p] = r
        data[p + 1] = g
        data[p + 2] = b
        data[p + 3] = 255
      }
    }
  }
  ctx.putImageData(imgData, 0, 0)

  // Add prominent horizontal cloud storm bands
  const grad = ctx.createLinearGradient(0, 0, 0, h)
  grad.addColorStop(0, 'rgba(190, 140, 70, 0.35)')
  grad.addColorStop(0.2, 'rgba(245, 210, 140, 0.1)')
  grad.addColorStop(0.5, 'rgba(215, 165, 90, 0.25)')
  grad.addColorStop(0.8, 'rgba(245, 210, 140, 0.1)')
  grad.addColorStop(1, 'rgba(190, 140, 70, 0.35)')
  ctx.fillStyle = grad
  ctx.fillRect(0, 0, w, h)
}
