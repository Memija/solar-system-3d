interface StarParticle {
  x: number
  y: number
  radius: number
  baseAlpha: number
  twinkleSpeed: number
  phase: number
  depth: number
  color: string
}

const STAR_COLORS = [
  '248, 250, 252',
  '248, 250, 252',
  '125, 211, 252',
  '129, 140, 248',
  '251, 191, 36',
]

export class NotFoundStarfield {
  private readonly canvas: HTMLCanvasElement
  private readonly ctx: CanvasRenderingContext2D | null
  private readonly reducedMotion: boolean
  private stars: StarParticle[] = []
  private rafId: number | null = null
  private pointerX: number = 0
  private pointerY: number = 0
  private targetPointerX: number = 0
  private targetPointerY: number = 0
  private isDisposed: boolean = false
  private readonly cleanupFns: Array<() => void> = []

  constructor(canvas: HTMLCanvasElement, reducedMotion: boolean) {
    this.canvas = canvas
    this.reducedMotion = reducedMotion

    let ctx: CanvasRenderingContext2D | null = null
    try {
      ctx = canvas.getContext('2d')
    } catch {
      ctx = null
    }
    this.ctx = ctx

    if (this.ctx && typeof window !== 'undefined') {
      this.init()
    }
  }

  private seedStars(width: number, height: number): void {
    const count = Math.min(130, Math.max(55, Math.round((width * height) / 11000)))
    const stars: StarParticle[] = []
    let seed = 4042026
    const nextRand = () => {
      seed = (seed * 1664525 + 1013904223) >>> 0
      return seed / 4294967296
    }
    for (let i = 0; i < count; i++) {
      stars.push({
        x: nextRand() * width,
        y: nextRand() * height,
        radius: 0.6 + nextRand() * 1.5,
        baseAlpha: 0.25 + nextRand() * 0.65,
        twinkleSpeed: 0.0008 + nextRand() * 0.0022,
        phase: nextRand() * Math.PI * 2,
        depth: 0.2 + nextRand() * 0.8,
        color: STAR_COLORS[Math.floor(nextRand() * STAR_COLORS.length)],
      })
    }
    this.stars = stars
  }

  private draw(timeMs: number): void {
    if (!this.ctx) {
      return
    }
    const width = window.innerWidth || 1280
    const height = window.innerHeight || 800
    this.ctx.clearRect(0, 0, width, height)

    for (const star of this.stars) {
      const twinkle = 0.65 + 0.35 * Math.sin(timeMs * star.twinkleSpeed + star.phase)
      const alpha = Math.max(0.08, Math.min(1, star.baseAlpha * twinkle))
      const sx = (star.x - this.pointerX * star.depth + width) % width
      const sy = (star.y - this.pointerY * star.depth + height) % height

      this.ctx.beginPath()
      this.ctx.arc(sx, sy, star.radius, 0, Math.PI * 2)
      this.ctx.fillStyle = `rgba(${star.color}, ${alpha.toFixed(3)})`
      this.ctx.fill()
    }
  }

  private init(): void {
    const resize = () => {
      if (!this.ctx) {
        return
      }
      const dpr = Math.min(window.devicePixelRatio || 1, 2)
      const width = window.innerWidth || 1280
      const height = window.innerHeight || 800
      this.canvas.width = Math.floor(width * dpr)
      this.canvas.height = Math.floor(height * dpr)
      this.canvas.style.width = `${width}px`
      this.canvas.style.height = `${height}px`
      this.ctx.setTransform(dpr, 0, 0, dpr, 0, 0)
      this.seedStars(width, height)
      if (this.reducedMotion) {
        this.draw(0)
      }
    }

    resize()
    window.addEventListener('resize', resize, { passive: true })
    this.cleanupFns.push(() => window.removeEventListener('resize', resize))

    if (this.reducedMotion) {
      return
    }

    const onPointerMove = (e: PointerEvent) => {
      const w = window.innerWidth || 1
      const h = window.innerHeight || 1
      this.targetPointerX = (e.clientX / w - 0.5) * 18
      this.targetPointerY = (e.clientY / h - 0.5) * 18
    }
    window.addEventListener('pointermove', onPointerMove, { passive: true })
    this.cleanupFns.push(() => window.removeEventListener('pointermove', onPointerMove))

    const tick = (now: number) => {
      if (this.isDisposed || document.hidden) {
        this.rafId = null
        return
      }
      this.pointerX += (this.targetPointerX - this.pointerX) * 0.06
      this.pointerY += (this.targetPointerY - this.pointerY) * 0.06
      this.draw(now)
      this.rafId = requestAnimationFrame(tick)
    }

    const onVisibilityChange = () => {
      if (document.hidden) {
        if (this.rafId !== null) {
          cancelAnimationFrame(this.rafId)
          this.rafId = null
        }
      } else if (!this.isDisposed && this.rafId === null) {
        this.rafId = requestAnimationFrame(tick)
      }
    }
    document.addEventListener('visibilitychange', onVisibilityChange)
    this.cleanupFns.push(() => document.removeEventListener('visibilitychange', onVisibilityChange))

    this.rafId = requestAnimationFrame(tick)
  }

  public dispose(): void {
    this.isDisposed = true
    if (this.rafId !== null) {
      cancelAnimationFrame(this.rafId)
      this.rafId = null
    }
    while (this.cleanupFns.length > 0) {
      this.cleanupFns.pop()?.()
    }
  }
}
