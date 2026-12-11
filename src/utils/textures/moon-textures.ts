import {
  drawWrappedCrater,
  fillLinearNoiseSurface,
  getUint32View,
  safeCreateImageData,
} from './texture-canvas'
import { createLcgRandom, createNoise } from './texture-noise'

export function drawMoon(ctx: CanvasRenderingContext2D, w: number, h: number): void {
  const imgData = safeCreateImageData(ctx, w, h)
  if (!imgData) {
    return
  }
  const data = imgData.data
  const total = w * h
  const u32 = getUint32View(data, total)
  const noise = createNoise(w, h, 6, 0.55)

  for (let idx = 0; idx < total; idx++) {
    const n = noise[idx]
    const base = (n < 0.45 ? 65 + n * 60 : 140 + n * 90) | 0
    if (u32) {
      u32[idx] = 0xff000000 | (base << 16) | (base << 8) | base
    } else {
      const p = idx * 4
      data[p] = base
      data[p + 1] = base
      data[p + 2] = base
      data[p + 3] = 255
    }
  }
  ctx.putImageData(imgData, 0, 0)

  // Impact craters and ray systems
  ctx.fillStyle = 'rgba(30, 30, 30, 0.5)'
  ctx.strokeStyle = 'rgba(240, 240, 240, 0.4)'
  ctx.lineWidth = 1.5

  const rand = createLcgRandom(101)

  for (let i = 0; i < 400; i++) {
    const cx = rand() * w
    const cy = (0.05 + rand() * 0.9) * h
    const r = 2 + rand() * 18

    drawWrappedCrater(w, cx, cy, r, (x, y, rad) => {
      ctx.beginPath()
      ctx.arc(x, y, rad, 0, Math.PI * 2)
      ctx.fill()
      ctx.stroke()
    })
  }
}

export function drawIo(ctx: CanvasRenderingContext2D, w: number, h: number): void {
  if (
    !fillLinearNoiseSurface(ctx, w, h, {
      octaves: 5,
      persistence: 0.5,
      r0: 220,
      rScale: 35,
      g0: 190,
      gScale: 40,
      b0: 40,
      bScale: 30,
    })
  ) {
    return
  }

  // Volcanic calderas (Loki Patera, Pele)
  ctx.fillStyle = 'rgba(80, 20, 10, 0.85)'
  for (let i = 0; i < 40; i++) {
    ctx.beginPath()
    ctx.arc((i * 53) % w, (i * 29) % h, 4 + (i % 6), 0, Math.PI * 2)
    ctx.fill()
  }
}

export function drawEuropa(ctx: CanvasRenderingContext2D, w: number, h: number): void {
  if (
    !fillLinearNoiseSurface(ctx, w, h, {
      octaves: 4,
      persistence: 0.4,
      r0: 220,
      rScale: 35,
      g0: 220,
      gScale: 35,
      b0: 225,
      bScale: 35,
    })
  ) {
    return
  }

  // Lineae (reddish-brown cracked ice fractures)
  ctx.strokeStyle = 'rgba(160, 75, 45, 0.65)'
  ctx.lineWidth = 2.5
  for (let i = 0; i < 30; i++) {
    ctx.beginPath()
    ctx.moveTo((i * 70) % w, (i * 35) % h)
    ctx.bezierCurveTo(
      (i * 70 + 200) % w,
      (i * 35 + 100) % h,
      (i * 70 + 400) % w,
      (i * 35 - 80 + h) % h,
      (i * 70 + 600) % w,
      (i * 35 + 40) % h,
    )
    ctx.stroke()
  }
}

export function drawGanymede(ctx: CanvasRenderingContext2D, w: number, h: number): void {
  fillLinearNoiseSurface(ctx, w, h, {
    octaves: 5,
    persistence: 0.5,
    r0: 120,
    rScale: 80,
    g0: 115,
    gScale: 80,
    b0: 110,
    bScale: 80,
  })
}

export function drawCallisto(ctx: CanvasRenderingContext2D, w: number, h: number): void {
  fillLinearNoiseSurface(ctx, w, h, {
    octaves: 6,
    persistence: 0.55,
    r0: 70,
    rScale: 65,
    g0: 70,
    gScale: 65,
    b0: 70,
    bScale: 65,
  })
}

export function drawTitan(ctx: CanvasRenderingContext2D, w: number, h: number): void {
  fillLinearNoiseSurface(ctx, w, h, {
    octaves: 3,
    persistence: 0.4,
    r0: 220,
    rScale: 25,
    g0: 140,
    gScale: 30,
    b0: 40,
    bScale: 20,
  })
}

export function drawEnceladus(ctx: CanvasRenderingContext2D, w: number, h: number): void {
  if (
    !fillLinearNoiseSurface(ctx, w, h, {
      octaves: 4,
      persistence: 0.4,
      r0: 240,
      rScale: 15,
      g0: 240,
      gScale: 15,
      b0: 240,
      bScale: 15,
    })
  ) {
    return
  }

  // Tiger stripes (South polar geyser rifts)
  ctx.strokeStyle = 'rgba(100, 160, 220, 0.7)'
  ctx.lineWidth = 3
  for (let i = 0; i < 4; i++) {
    ctx.beginPath()
    ctx.moveTo(w * 0.4 + i * 40, h * 0.88)
    ctx.lineTo(w * 0.45 + i * 40, h * 0.96)
    ctx.stroke()
  }
}

export function drawTriton(ctx: CanvasRenderingContext2D, w: number, h: number): void {
  fillLinearNoiseSurface(ctx, w, h, {
    octaves: 5,
    persistence: 0.5,
    r0: 205,
    rScale: 35,
    g0: 215,
    gScale: 30,
    b0: 220,
    bScale: 30,
  })
}
