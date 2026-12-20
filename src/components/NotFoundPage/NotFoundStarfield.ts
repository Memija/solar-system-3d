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

const DEFAULT_VIEWPORT_WIDTH = 1280
const DEFAULT_VIEWPORT_HEIGHT = 800
const MIN_STARS = 55
const MAX_STARS = 130
const STAR_DENSITY_DIVISOR = 11000
const STARFIELD_SEED = 4042026
const MAX_DPR = 2
const POINTER_PARALLAX_RANGE = 18
const POINTER_LERP = 0.06

const STAR_COLORS: readonly string[] = [
  '248, 250, 252',
  '248, 250, 252',
  '125, 211, 252',
  '129, 140, 248',
  '251, 191, 36',
]

function wrapCoordinate(value: number, span: number): number {
  return ((value % span) + span) % span
}

export class NotFoundStarfield {
  private readonly canvas: HTMLCanvasElement
  private readonly ctx: CanvasRenderingContext2D | null
  private readonly reducedMotion: boolean
  private stars: StarParticle[] = []
  private width: number = DEFAULT_VIEWPORT_WIDTH
  private height: number = DEFAULT_VIEWPORT_HEIGHT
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
    const count = Math.min(
      MAX_STARS,
      Math.max(MIN_STARS, Math.round((width * height) / STAR_DENSITY_DIVISOR)),
    )
    const stars: StarParticle[] = []
    let seed = STARFIELD_SEED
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
    const ctx = this.ctx!
    const { width, height } = this
    ctx.clearRect(0, 0, width, height)

    for (const star of this.stars) {
      const twinkle = 0.65 + 0.35 * Math.sin(timeMs * star.twinkleSpeed + star.phase)
      const alpha = Math.max(0.08, Math.min(1, star.baseAlpha * twinkle))
      const sx = wrapCoordinate(star.x - this.pointerX * star.depth, width)
      const sy = wrapCoordinate(star.y - this.pointerY * star.depth, height)

      ctx.beginPath()
      ctx.arc(sx, sy, star.radius, 0, Math.PI * 2)
      ctx.fillStyle = `rgba(${star.color}, ${alpha.toFixed(3)})`
      ctx.fill()
    }
  }

  private init(): void {
    const ctx = this.ctx!
    const resize = () => {
      const dpr = Math.min(Math.max(window.devicePixelRatio || 1, 1), MAX_DPR)
      const width = Math.max(1, window.innerWidth || DEFAULT_VIEWPORT_WIDTH)
      const height = Math.max(1, window.innerHeight || DEFAULT_VIEWPORT_HEIGHT)
      this.width = width
      this.height = height
      this.canvas.width = Math.floor(width * dpr)
      this.canvas.height = Math.floor(height * dpr)
      this.canvas.style.width = `${width}px`
      this.canvas.style.height = `${height}px`
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0)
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
      this.targetPointerX = (e.clientX / this.width - 0.5) * POINTER_PARALLAX_RANGE
      this.targetPointerY = (e.clientY / this.height - 0.5) * POINTER_PARALLAX_RANGE
    }
    window.addEventListener('pointermove', onPointerMove, { passive: true })
    this.cleanupFns.push(() => window.removeEventListener('pointermove', onPointerMove))

    const tick = (now: number) => {
      if (this.isDisposed || document.hidden) {
        this.rafId = null
        return
      }
      this.pointerX += (this.targetPointerX - this.pointerX) * POINTER_LERP
      this.pointerY += (this.targetPointerY - this.pointerY) * POINTER_LERP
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

    if (!document.hidden) {
      this.rafId = requestAnimationFrame(tick)
    }
  }

  public dispose(): void {
    if (this.isDisposed) {
      return
    }
    this.isDisposed = true
    if (this.rafId !== null) {
      cancelAnimationFrame(this.rafId)
      this.rafId = null
    }
    while (this.cleanupFns.length > 0) {
      this.cleanupFns.pop()?.()
    }
    this.stars = []
  }
}
