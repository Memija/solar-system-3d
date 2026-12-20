import * as THREE from 'three'

import { i18n } from '../../i18n'
import type { SceneManager } from '../Scene/SceneManager'

const DEG_TO_RAD = Math.PI / 180
const DEFAULT_CAMERA_FOV_DEG = 45
const RADAR_INSET_PX = 10
const SWEEP_SECTOR_RAD = 0.5
const COMPASS_TICK_STEP_DEG = 15
const DESKTOP_RING_MIN_SIZE = 160
const COMPACT_RING_MIN_SIZE = 115

export interface RadarPoint {
  rx: number
  ry: number
}

export interface RadarProjection {
  cx: number
  cy: number
  usableRadius: number
  radarScale: number
}

interface HexColorEntry {
  solid: string
  glow: string
}

export interface MinimapFrameParams {
  ctx: CanvasRenderingContext2D
  sceneManager: SceneManager
  size: number
  dpr: number
  effectiveMaxDistance: number
  sweepAngle: number
  reducedMotion: boolean
}

const HEX_COLOR_CACHE = new Map<number, HexColorEntry>()

export function getBodyColorEntry(color: number): HexColorEntry {
  let entry = HEX_COLOR_CACHE.get(color)
  if (!entry) {
    const solid = `#${(color >>> 0).toString(16).padStart(6, '0')}`
    entry = { solid, glow: `${solid}44` }
    HEX_COLOR_CACHE.set(color, entry)
  }
  return entry
}

export function mapWorldToRadar(
  x3d: number,
  z3d: number,
  proj: RadarProjection,
  out: RadarPoint,
): RadarPoint {
  let dx = x3d * proj.radarScale
  let dy = z3d * proj.radarScale
  const distSq = dx * dx + dy * dy
  if (distSq > proj.usableRadius * proj.usableRadius) {
    const invDist = proj.usableRadius / Math.sqrt(distSq)
    dx *= invDist
    dy *= invDist
  }
  out.rx = proj.cx + dx
  out.ry = proj.cy + dy
  return out
}

export function renderStaticBackdrop(
  targetCtx: CanvasRenderingContext2D,
  width: number,
  height: number,
  dpr: number,
  logicalSize: number,
): void {
  const cx = width / 2
  const cy = height / 2

  targetCtx.clearRect(0, 0, width, height)

  const sweepGrad = targetCtx.createRadialGradient(cx, cy, 0, cx, cy, cx)
  sweepGrad.addColorStop(0, 'rgba(56, 189, 248, 0.03)')
  sweepGrad.addColorStop(0.7, 'rgba(56, 189, 248, 0.06)')
  sweepGrad.addColorStop(1, 'rgba(129, 140, 248, 0.13)')
  targetCtx.fillStyle = sweepGrad
  targetCtx.beginPath()
  targetCtx.arc(cx, cy, cx - 2 * dpr, 0, Math.PI * 2)
  targetCtx.fill()

  targetCtx.save()
  const outerR = cx - 3 * dpr
  for (let deg = 0; deg < 360; deg += COMPASS_TICK_STEP_DEG) {
    if (deg % 90 === 0) {
      continue
    }
    const rad = deg * DEG_TO_RAD
    const isMajor = deg % 45 === 0
    const tickLen = (isMajor ? 5 : 2.5) * dpr
    const cosR = Math.cos(rad)
    const sinR = Math.sin(rad)
    targetCtx.beginPath()
    targetCtx.moveTo(cx + cosR * (outerR - tickLen), cy + sinR * (outerR - tickLen))
    targetCtx.lineTo(cx + cosR * outerR, cy + sinR * outerR)
    targetCtx.strokeStyle = isMajor ? 'rgba(125, 211, 252, 0.45)' : 'rgba(56, 189, 248, 0.22)'
    targetCtx.lineWidth = (isMajor ? 1.2 : 0.8) * dpr
    targetCtx.stroke()
  }
  targetCtx.restore()

  const unitAU = i18n.t('measurement.unitAU') || 'AU'
  const showDesktopRings = logicalSize >= DESKTOP_RING_MIN_SIZE
  const showCompactMidRing =
    logicalSize >= COMPACT_RING_MIN_SIZE && logicalSize < DESKTOP_RING_MIN_SIZE
  targetCtx.fillStyle = 'rgba(186, 230, 253, 0.78)'
  targetCtx.font = `600 ${8.5 * dpr}px "JetBrains Mono", "Orbitron", monospace`
  targetCtx.textAlign = 'center'
  for (let i = 1; i <= 4; i++) {
    const r = (cx * i) / 4.2
    targetCtx.beginPath()
    targetCtx.arc(cx, cy, r, 0, Math.PI * 2)
    targetCtx.strokeStyle = i === 4 ? 'rgba(56, 189, 248, 0.4)' : 'rgba(56, 189, 248, 0.18)'
    targetCtx.lineWidth = 1 * dpr
    targetCtx.stroke()

    if ((showDesktopRings && i <= 3) || (showCompactMidRing && i === 2)) {
      targetCtx.fillText(`${i * 10} ${unitAU}`, cx, cy - r + 10 * dpr)
    }
  }

  targetCtx.strokeStyle = 'rgba(56, 189, 248, 0.18)'
  targetCtx.lineWidth = 1 * dpr
  targetCtx.beginPath()
  targetCtx.moveTo(cx, 16 * dpr)
  targetCtx.lineTo(cx, height - 16 * dpr)
  targetCtx.moveTo(16 * dpr, cy)
  targetCtx.lineTo(width - 16 * dpr, cy)
  targetCtx.stroke()

  targetCtx.fillStyle = 'rgba(224, 242, 254, 0.9)'
  targetCtx.font = `bold ${8.5 * dpr}px "Exo 2", "Space Grotesk", sans-serif`
  targetCtx.textAlign = 'center'
  targetCtx.textBaseline = 'middle'
  targetCtx.fillText(i18n.t('ui.compassN') || 'N', cx, 9.5 * dpr)
  targetCtx.fillText(i18n.t('ui.compassS') || 'S', cx, height - 9.5 * dpr)
  targetCtx.fillText(i18n.t('ui.compassW') || 'W', 9.5 * dpr, cy)
  targetCtx.fillText(i18n.t('ui.compassE') || 'E', width - 9.5 * dpr, cy)
}

export class MinimapRenderer {
  private readonly tempPos = new THREE.Vector3()
  private readonly camDir = new THREE.Vector3()
  private readonly radarPt: RadarPoint = { rx: 0, ry: 0 }
  private staticCanvas: HTMLCanvasElement | null = null
  private staticCtx: CanvasRenderingContext2D | null = null
  private staticCacheKey: string = ''
  private cachedBeamGrad: CanvasGradient | null = null
  private cachedBeamGradKey: string = ''

  private drawBackdrop(
    ctx: CanvasRenderingContext2D,
    width: number,
    height: number,
    dpr: number,
    logicalSize: number,
  ): void {
    const cacheKey = `${width}x${height}:${dpr}:${logicalSize}:${i18n.currentLanguage}`
    if (typeof ctx.drawImage !== 'function') {
      renderStaticBackdrop(ctx, width, height, dpr, logicalSize)
      return
    }
    if (!this.staticCanvas) {
      this.staticCanvas = document.createElement('canvas')
      this.staticCtx = this.staticCanvas.getContext('2d')
    }
    if (!this.staticCtx) {
      renderStaticBackdrop(ctx, width, height, dpr, logicalSize)
      return
    }
    if (this.staticCacheKey !== cacheKey) {
      this.staticCanvas.width = width
      this.staticCanvas.height = height
      renderStaticBackdrop(this.staticCtx, width, height, dpr, logicalSize)
      this.staticCacheKey = cacheKey
    }
    ctx.drawImage(this.staticCanvas, 0, 0)
  }

  private drawSweepBeam(
    ctx: CanvasRenderingContext2D,
    cx: number,
    cy: number,
    dpr: number,
    sweepAngle: number,
  ): void {
    ctx.save()
    ctx.beginPath()
    ctx.moveTo(cx, cy)
    ctx.arc(cx, cy, cx - 4 * dpr, sweepAngle - SWEEP_SECTOR_RAD, sweepAngle)
    ctx.closePath()
    const beamKey = `${cx}:${cy}`
    if (!this.cachedBeamGrad || this.cachedBeamGradKey !== beamKey) {
      const beamGrad = ctx.createRadialGradient(cx, cy, 0, cx, cy, cx)
      beamGrad.addColorStop(0, 'rgba(56, 189, 248, 0.0)')
      beamGrad.addColorStop(0.65, 'rgba(56, 189, 248, 0.12)')
      beamGrad.addColorStop(1, 'rgba(125, 211, 252, 0.24)')
      this.cachedBeamGrad = beamGrad
      this.cachedBeamGradKey = beamKey
    }
    ctx.fillStyle = this.cachedBeamGrad
    ctx.fill()

    ctx.beginPath()
    ctx.moveTo(cx, cy)
    ctx.lineTo(
      cx + Math.cos(sweepAngle) * (cx - 4 * dpr),
      cy + Math.sin(sweepAngle) * (cy - 4 * dpr),
    )
    ctx.strokeStyle = 'rgba(125, 211, 252, 0.82)'
    ctx.lineWidth = 1.4 * dpr
    ctx.stroke()
    ctx.restore()
  }

  public drawFrame(params: MinimapFrameParams): void {
    const { ctx, sceneManager, size, dpr, effectiveMaxDistance, sweepAngle, reducedMotion } = params
    const width = Math.round(size * dpr)
    const height = Math.round(size * dpr)
    const cx = width / 2
    const cy = height / 2

    ctx.clearRect(0, 0, width, height)
    this.drawBackdrop(ctx, width, height, dpr, size)

    if (!reducedMotion) {
      this.drawSweepBeam(ctx, cx, cy, dpr, sweepAngle)
    }

    const usableRadius = Math.max(1, cx - RADAR_INSET_PX * dpr)
    const proj: RadarProjection = {
      cx,
      cy,
      usableRadius,
      radarScale: usableRadius / Math.max(1, effectiveMaxDistance),
    }

    for (const planet of sceneManager.planets) {
      if (planet.data.isDwarfPlanet && !sceneManager.showDwarfPlanets) {
        continue
      }

      const pos = planet.orbitGroup.position
      const pt = mapWorldToRadar(pos.x, pos.z, proj, this.radarPt)
      const isSun = planet.data.name === 'Sun'
      const isFocused = sceneManager.focusedBody === planet
      const colorEntry = getBodyColorEntry(planet.data.color)

      ctx.beginPath()
      ctx.arc(pt.rx, pt.ry, (isSun ? 7.5 : isFocused ? 6 : 4.2) * dpr, 0, Math.PI * 2)
      ctx.fillStyle = isSun ? 'rgba(251, 191, 36, 0.38)' : colorEntry.glow
      ctx.fill()

      if (isFocused && !isSun) {
        ctx.beginPath()
        ctx.arc(pt.rx, pt.ry, 6.5 * dpr, 0, Math.PI * 2)
        ctx.strokeStyle = 'rgba(125, 211, 252, 0.92)'
        ctx.lineWidth = 1 * dpr
        ctx.stroke()
      }

      ctx.beginPath()
      ctx.arc(pt.rx, pt.ry, (isSun ? 4.5 : 2.6) * dpr, 0, Math.PI * 2)
      ctx.fillStyle = colorEntry.solid
      ctx.fill()
      ctx.strokeStyle = 'rgba(255, 255, 255, 0.88)'
      ctx.lineWidth = 0.8 * dpr
      ctx.stroke()
    }

    if (sceneManager.showComets) {
      ctx.fillStyle = '#67e8f9'
      for (const comet of sceneManager.comets) {
        comet.orbitGroup.getWorldPosition(this.tempPos)
        const pt = mapWorldToRadar(this.tempPos.x, this.tempPos.z, proj, this.radarPt)
        ctx.beginPath()
        ctx.arc(pt.rx, pt.ry, 2.1 * dpr, 0, Math.PI * 2)
        ctx.fill()
      }
    }

    if (sceneManager.showSpacecrafts) {
      ctx.fillStyle = '#f59e0b'
      for (const sc of sceneManager.spacecrafts) {
        if (sc.baseGroup && !sc.baseGroup.visible) {
          continue
        }
        sc.mesh.getWorldPosition(this.tempPos)
        const pt = mapWorldToRadar(this.tempPos.x, this.tempPos.z, proj, this.radarPt)
        ctx.beginPath()
        ctx.arc(pt.rx, pt.ry, 1.8 * dpr, 0, Math.PI * 2)
        ctx.fill()
      }
    }

    const camPos = sceneManager.camera.position
    const camPt = mapWorldToRadar(camPos.x, camPos.z, proj, this.radarPt)
    sceneManager.camera.getWorldDirection(this.camDir)
    const angle = Math.atan2(this.camDir.z, this.camDir.x)
    const coneLength = 22 * dpr
    const fovDeg = Number.isFinite(sceneManager.camera.fov)
      ? sceneManager.camera.fov
      : DEFAULT_CAMERA_FOV_DEG
    const fovRad = fovDeg * DEG_TO_RAD

    ctx.fillStyle = 'rgba(56, 189, 248, 0.25)'
    ctx.beginPath()
    ctx.moveTo(camPt.rx, camPt.ry)
    ctx.arc(camPt.rx, camPt.ry, coneLength, angle - fovRad / 2, angle + fovRad / 2)
    ctx.lineTo(camPt.rx, camPt.ry)
    ctx.fill()

    ctx.beginPath()
    ctx.arc(camPt.rx, camPt.ry, 3.5 * dpr, 0, Math.PI * 2)
    ctx.fillStyle = '#38bdf8'
    ctx.fill()
    ctx.strokeStyle = '#ffffff'
    ctx.lineWidth = 1 * dpr
    ctx.stroke()
  }

  public dispose(): void {
    if (this.staticCanvas) {
      this.staticCanvas.width = 0
      this.staticCanvas.height = 0
      this.staticCanvas = null
    }
    this.staticCtx = null
    this.staticCacheKey = ''
    this.cachedBeamGrad = null
    this.cachedBeamGradKey = ''
  }
}
