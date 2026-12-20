import { i18n } from '../../i18n'
import { PreferencesManager } from '../../store/preferences-manager'
import { isMobileViewport } from '../../utils/ui/device-capabilities'
import type { SceneManager } from '../Scene/SceneManager'
import { MinimapRenderer } from './MinimapRenderer'

const LANDSCAPE_SHORT_HEIGHT_PX = 500
const MOBILE_BREAKPOINT_PX = 768
const SIZE_LANDSCAPE_SHORT_PX = 100
const SIZE_COMPACT_PX = 130
const SIZE_DESKTOP_PX = 210
const DEFAULT_MAX_DISTANCE = 850
const REALISTIC_MAX_DISTANCE = 5850
const MAX_DPR = 2
const FRAME_THROTTLE_MS = 42
const SWEEP_SPEED_RAD = 0.055
const RADAR_CLICK_INSET_PX = 10
const MIN_CAMERA_Y_THRESHOLD = 10
const MIN_CAMERA_Y_SCHEMATIC = 100
const MIN_CAMERA_Y_REALISTIC = 150

export class Minimap {
  canvas: HTMLCanvasElement
  context: CanvasRenderingContext2D
  sceneManager: SceneManager
  size: number
  maxDistance: number
  sweepAngle: number = 0
  public isVisible: boolean = true

  private readonly renderer = new MinimapRenderer()
  private readonly onPointerDownBound: (e: PointerEvent) => void
  private readonly onResizeBound: () => void
  private unregisterI18n: (() => void) | null = null
  private lastDrawTime: number = -1
  private readonly reducedMotion: boolean = false
  private isDisposed: boolean = false

  constructor(sceneManager: SceneManager, container: HTMLElement) {
    this.sceneManager = sceneManager
    this.size = this.getEffectiveSize()
    this.maxDistance = DEFAULT_MAX_DISTANCE
    this.isVisible = PreferencesManager.get('minimap')

    if (typeof window.matchMedia === 'function') {
      this.reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches
    }

    this.canvas = document.createElement('canvas')
    this.canvas.className = 'minimap-radar'
    this.canvas.setAttribute('role', 'img')
    this.syncAccessibleLabel()
    this.canvas.style.display = this.isVisible ? 'block' : 'none'
    this.resize(this.size)

    const ctx = this.canvas.getContext('2d')
    if (!ctx) {
      throw new Error('Could not get 2D context for minimap')
    }
    this.context = ctx

    container.appendChild(this.canvas)

    this.onPointerDownBound = (e: PointerEvent) => this.onPointerDown(e)
    this.onResizeBound = () => {
      const eff = this.getEffectiveSize()
      const expectedWidth = Math.round(eff * this.getCanvasDpr())
      if (this.size !== eff || this.canvas.width !== expectedWidth) {
        this.resize(eff)
      }
    }

    this.unregisterI18n = i18n.onLanguageChange(() => {
      this.syncAccessibleLabel()
      this.lastDrawTime = -1
      if (this.isVisible) {
        this.update()
      }
    })

    this.canvas.addEventListener('pointerdown', this.onPointerDownBound)
    window.addEventListener('resize', this.onResizeBound, { passive: true })
  }

  private syncAccessibleLabel(): void {
    this.canvas.setAttribute('aria-label', i18n.t('controls.showMinimap'))
  }

  getEffectiveSize(): number {
    if (
      window.innerHeight > 0 &&
      window.innerHeight <= LANDSCAPE_SHORT_HEIGHT_PX &&
      window.innerWidth > window.innerHeight
    ) {
      return SIZE_LANDSCAPE_SHORT_PX
    }
    if (window.innerWidth > 0 && window.innerWidth <= MOBILE_BREAKPOINT_PX) {
      return SIZE_COMPACT_PX
    }
    return SIZE_DESKTOP_PX
  }

  private getEffectiveMaxDistance(): number {
    return this.sceneManager.realisticDistances ? REALISTIC_MAX_DISTANCE : this.maxDistance
  }

  private getCanvasDpr(): number {
    return Math.min(Math.max(window.devicePixelRatio || 1, 1), MAX_DPR)
  }

  resize(newSize: number): void {
    this.size = newSize
    const dpr = this.getCanvasDpr()
    const backingSize = Math.round(this.size * dpr)
    this.canvas.width = backingSize
    this.canvas.height = backingSize
    this.canvas.style.width = `${this.size}px`
    this.canvas.style.height = `${this.size}px`
    this.lastDrawTime = -1
  }

  dispose(): void {
    if (this.isDisposed) {
      return
    }
    this.isDisposed = true

    this.canvas.removeEventListener('pointerdown', this.onPointerDownBound)
    window.removeEventListener('resize', this.onResizeBound)
    if (this.unregisterI18n) {
      this.unregisterI18n()
      this.unregisterI18n = null
    }
    this.renderer.dispose()
    if (this.canvas.parentElement) {
      this.canvas.parentElement.removeChild(this.canvas)
    }
  }

  onPointerDown(event: PointerEvent): void {
    if (this.isDisposed || !this.isVisible || isMobileViewport()) {
      return
    }
    event.stopPropagation()

    const rect = this.canvas.getBoundingClientRect()
    const radius = rect.width / 2
    if (radius <= 0) {
      return
    }

    const x = event.clientX - rect.left
    const y = event.clientY - rect.top
    const cx = radius
    const cy = radius

    const distFromCenter = Math.hypot(x - cx, y - cy)
    if (distFromCenter > radius) {
      return
    }

    const effectiveMax = this.getEffectiveMaxDistance()
    const scale = effectiveMax / Math.max(1, radius - RADAR_CLICK_INSET_PX)
    const x3d = (x - cx) * scale
    const z3d = (y - cy) * scale

    this.sceneManager.detachCamera()

    const minHeight = this.sceneManager.realisticDistances
      ? MIN_CAMERA_Y_REALISTIC
      : MIN_CAMERA_Y_SCHEMATIC
    let currentY = this.sceneManager.camera.position.y
    if (currentY < MIN_CAMERA_Y_THRESHOLD) {
      currentY = minHeight
    }

    this.sceneManager.controls.target.set(x3d, 0, z3d)
    this.sceneManager.camera.position.set(x3d, currentY, z3d + currentY)
    this.sceneManager.controls.update()
    this.lastDrawTime = -1
  }

  setVisible(visible: boolean): void {
    if (this.isDisposed) {
      return
    }
    this.isVisible = visible
    this.canvas.style.display = visible ? 'block' : 'none'
    this.lastDrawTime = -1
    PreferencesManager.set('minimap', visible)
  }

  invalidate(): void {
    this.lastDrawTime = -1
  }

  update(): void {
    if (this.isDisposed || !this.isVisible || isMobileViewport()) {
      return
    }

    const now = typeof performance !== 'undefined' ? performance.now() : Date.now()
    if (this.lastDrawTime >= 0 && now - this.lastDrawTime < FRAME_THROTTLE_MS) {
      return
    }
    this.lastDrawTime = now

    if (!this.reducedMotion) {
      this.sweepAngle = (this.sweepAngle + SWEEP_SPEED_RAD) % (Math.PI * 2)
    }

    this.renderer.drawFrame({
      ctx: this.context,
      sceneManager: this.sceneManager,
      size: this.size,
      dpr: this.getCanvasDpr(),
      effectiveMaxDistance: this.getEffectiveMaxDistance(),
      sweepAngle: this.sweepAngle,
      reducedMotion: this.reducedMotion,
    })
  }
}
