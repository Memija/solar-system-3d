import { createNoise, getUint32View, safeCreateImageData } from './texture-noise'

export function drawIo(ctx: CanvasRenderingContext2D, w: number, h: number): void {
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
      const r = (220 + n * 35) | 0
      const g = (190 + n * 40) | 0
      const b = (40 + n * 30) | 0
      u32[i] = 0xff000000 | (b << 16) | (g << 8) | r
    }
  } else {
    for (let i = 0; i < total; i++) {
      const n = noise[i]
      const p = i * 4
      data[p] = (220 + n * 35) | 0 // Sulfur yellow & orange
      data[p + 1] = (190 + n * 40) | 0
      data[p + 2] = (40 + n * 30) | 0
      data[p + 3] = 255
    }
  }
  ctx.putImageData(imgData, 0, 0)

  // Volcanic calderas (Loki Patera, Pele)
  ctx.fillStyle = 'rgba(80, 20, 10, 0.85)'
  for (let i = 0; i < 40; i++) {
    ctx.beginPath()
    ctx.arc((i * 53) % w, (i * 29) % h, 4 + (i % 6), 0, Math.PI * 2)
    ctx.fill()
  }
}

export function drawEuropa(ctx: CanvasRenderingContext2D, w: number, h: number): void {
  const imgData = safeCreateImageData(ctx, w, h)
  if (!imgData) {
    return
  }
  const data = imgData.data
  const total = w * h
  const u32 = getUint32View(data, total)
  const noise = createNoise(w, h, 4, 0.4)

  if (u32) {
    for (let i = 0; i < total; i++) {
      const r = (220 + noise[i] * 35) | 0
      const b = r + 5 > 255 ? 255 : r + 5
      u32[i] = 0xff000000 | (b << 16) | (r << 8) | r
    }
  } else {
    for (let i = 0; i < total; i++) {
      const n = noise[i]
      const p = i * 4
      const b = 220 + n * 35
      data[p] = b
      data[p + 1] = b
      data[p + 2] = b + 5
      data[p + 3] = 255
    }
  }
  ctx.putImageData(imgData, 0, 0)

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
      const b = (110 + noise[i] * 80) | 0
      u32[i] = 0xff000000 | (b << 16) | ((b + 5) << 8) | (b + 10)
    }
  } else {
    for (let i = 0; i < total; i++) {
      const n = noise[i]
      const p = i * 4
      const b = 110 + n * 80
      data[p] = b + 10
      data[p + 1] = b + 5
      data[p + 2] = b
      data[p + 3] = 255
    }
  }
  ctx.putImageData(imgData, 0, 0)
}

export function drawCallisto(ctx: CanvasRenderingContext2D, w: number, h: number): void {
  const imgData = safeCreateImageData(ctx, w, h)
  if (!imgData) {
    return
  }
  const data = imgData.data
  const total = w * h
  const u32 = getUint32View(data, total)
  const noise = createNoise(w, h, 6, 0.55)

  if (u32) {
    for (let i = 0; i < total; i++) {
      const b = (70 + noise[i] * 65) | 0
      u32[i] = 0xff000000 | (b << 16) | (b << 8) | b
    }
  } else {
    for (let i = 0; i < total; i++) {
      const n = noise[i]
      const p = i * 4
      const b = 70 + n * 65
      data[p] = b
      data[p + 1] = b
      data[p + 2] = b
      data[p + 3] = 255
    }
  }
  ctx.putImageData(imgData, 0, 0)
}

export function drawTitan(ctx: CanvasRenderingContext2D, w: number, h: number): void {
  const imgData = safeCreateImageData(ctx, w, h)
  if (!imgData) {
    return
  }
  const data = imgData.data
  const total = w * h
  const u32 = getUint32View(data, total)
  const noise = createNoise(w, h, 3, 0.4)

  if (u32) {
    for (let i = 0; i < total; i++) {
      const n = noise[i]
      const r = (220 + n * 25) | 0
      const g = (140 + n * 30) | 0
      const b = (40 + n * 20) | 0
      u32[i] = 0xff000000 | (b << 16) | (g << 8) | r
    }
  } else {
    for (let i = 0; i < total; i++) {
      const n = noise[i]
      const p = i * 4
      data[p] = (220 + n * 25) | 0 // Deep orange photochemical haze
      data[p + 1] = (140 + n * 30) | 0
      data[p + 2] = (40 + n * 20) | 0
      data[p + 3] = 255
    }
  }
  ctx.putImageData(imgData, 0, 0)
}

export function drawEnceladus(ctx: CanvasRenderingContext2D, w: number, h: number): void {
  const imgData = safeCreateImageData(ctx, w, h)
  if (!imgData) {
    return
  }
  const data = imgData.data
  const total = w * h
  const u32 = getUint32View(data, total)
  const noise = createNoise(w, h, 4, 0.4)

  if (u32) {
    for (let i = 0; i < total; i++) {
      const b = (240 + noise[i] * 15) | 0
      const c = b > 255 ? 255 : b
      u32[i] = 0xff000000 | (c << 16) | (c << 8) | c
    }
  } else {
    for (let i = 0; i < total; i++) {
      const n = noise[i]
      const p = i * 4
      const b = 240 + n * 15
      data[p] = b
      data[p + 1] = b
      data[p + 2] = b
      data[p + 3] = 255
    }
  }
  ctx.putImageData(imgData, 0, 0)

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
      const r = (205 + n * 35) | 0
      const g = (215 + n * 30) | 0
      const b = (220 + n * 30) | 0
      u32[i] = 0xff000000 | (b << 16) | (g << 8) | r
    }
  } else {
    for (let i = 0; i < total; i++) {
      const n = noise[i]
      const p = i * 4
      data[p] = (205 + n * 35) | 0 // Cantaloupe terrain & nitrogen frost
      data[p + 1] = (215 + n * 30) | 0
      data[p + 2] = (220 + n * 30) | 0
      data[p + 3] = 255
    }
  }
  ctx.putImageData(imgData, 0, 0)
}
