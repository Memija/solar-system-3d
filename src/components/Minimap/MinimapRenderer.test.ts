import * as THREE from 'three'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import { i18n } from '../../i18n'
import { createMockCanvasContext } from '../../test/canvas-mock'
import type { SceneManager } from '../Scene/SceneManager'
import {
  getBodyColorEntry,
  mapWorldToRadar,
  MinimapRenderer,
  renderStaticBackdrop,
} from './MinimapRenderer'

function createSceneManagerStub(): SceneManager {
  const camera = new THREE.PerspectiveCamera(45, 16 / 9, 0.1, 10000)
  camera.position.set(100, 150, 200)
  camera.lookAt(0, 0, 0)

  const makeGroupAt = (x: number, y: number, z: number) => {
    const group = new THREE.Group()
    group.position.set(x, y, z)
    return group
  }

  const sun = {
    data: { name: 'Sun', color: 0xfbbf24, isDwarfPlanet: false },
    orbitGroup: new THREE.Group(),
  }
  const earth = {
    data: { name: 'Earth', color: 0x38bdf8, isDwarfPlanet: false },
    orbitGroup: makeGroupAt(150, 0, 40),
  }
  const pluto = {
    data: { name: 'Pluto', color: 0x94a3b8, isDwarfPlanet: true },
    orbitGroup: makeGroupAt(3000, 0, 3000),
  }
  const comet = {
    orbitGroup: makeGroupAt(-120, 0, 80),
  }
  const visibleScMesh = new THREE.Mesh()
  visibleScMesh.position.set(160, 0, 50)
  const visibleScBase = new THREE.Group()
  visibleScBase.visible = true
  const visibleSc = {
    mesh: visibleScMesh,
    baseGroup: visibleScBase,
  }
  const hiddenScBase = new THREE.Group()
  hiddenScBase.visible = false
  const hiddenSc = {
    mesh: new THREE.Mesh(),
    baseGroup: hiddenScBase,
  }

  return {
    camera,
    planets: [sun, earth, pluto],
    focusedBody: earth,
    comets: [comet],
    spacecrafts: [visibleSc, hiddenSc],
    showDwarfPlanets: true,
    showComets: true,
    showSpacecrafts: true,
  } as unknown as SceneManager
}

describe('MinimapRenderer', () => {
  beforeEach(() => {
    i18n.setLanguage('en')
  })

  afterEach(() => {
    vi.restoreAllMocks()
    i18n.setLanguage('en')
  })

  it('projects world coordinates and clamps distant objects to usable radar radius', () => {
    const proj = { cx: 100, cy: 100, usableRadius: 90, radarScale: 0.1 }
    const out = { rx: 0, ry: 0 }

    mapWorldToRadar(100, -50, proj, out)
    expect(out.rx).toBeCloseTo(110, 5)
    expect(out.ry).toBeCloseTo(95, 5)

    // Clamps far point strictly onto radius 90
    mapWorldToRadar(5000, 0, proj, out)
    expect(out.rx).toBeCloseTo(190, 5)
    expect(out.ry).toBeCloseTo(100, 5)

    // Color cache returns consistent hex & alpha glow strings
    const entry1 = getBodyColorEntry(0x00ffaa)
    const entry2 = getBodyColorEntry(0x00ffaa)
    expect(entry1).toBe(entry2)
    expect(entry1).toEqual({ solid: '#00ffaa', glow: '#00ffaa44' })
  })

  it('renders desktop, compact, and tiny static backdrops with appropriate AU ring labels', () => {
    const desktopCtx = createMockCanvasContext()
    renderStaticBackdrop(desktopCtx as unknown as CanvasRenderingContext2D, 210, 210, 1, 210)
    const desktopTexts = desktopCtx.fillText.mock.calls.map((c) => c[0])
    expect(desktopTexts).toContain('10 AU')
    expect(desktopTexts).toContain('20 AU')
    expect(desktopTexts).toContain('30 AU')
    expect(desktopTexts).toContain('N')

    const compactCtx = createMockCanvasContext()
    renderStaticBackdrop(compactCtx as unknown as CanvasRenderingContext2D, 130, 130, 1, 130)
    const compactTexts = compactCtx.fillText.mock.calls.map((c) => c[0])
    expect(compactTexts).not.toContain('10 AU')
    expect(compactTexts).toContain('20 AU')
    expect(compactTexts).not.toContain('30 AU')

    const tinyCtx = createMockCanvasContext()
    renderStaticBackdrop(tinyCtx as unknown as CanvasRenderingContext2D, 100, 100, 1, 100)
    const tinyTexts = tinyCtx.fillText.mock.calls.map((c) => c[0])
    expect(tinyTexts).not.toContain('20 AU')
    expect(tinyTexts).toContain('N')
  })

  it('caches offscreen backdrop, falls back when drawImage/2D context unavailable, handles undefined fov, and disposes cleanly', () => {
    const renderer = new MinimapRenderer()
    const sceneManager = createSceneManagerStub()
    const ctx = createMockCanvasContext()

    // First draw builds offscreen backdrop and draws sweep beam
    renderer.drawFrame({
      ctx: ctx as unknown as CanvasRenderingContext2D,
      sceneManager,
      size: 210,
      dpr: 1,
      effectiveMaxDistance: 850,
      sweepAngle: 0.5,
      reducedMotion: false,
    })
    expect(ctx.drawImage).toHaveBeenCalledTimes(1)
    expect(ctx.createRadialGradient).toHaveBeenCalledTimes(1)

    // Second draw at same size/dpr/lang reuses both offscreen backdrop and sweep beam gradient
    renderer.drawFrame({
      ctx: ctx as unknown as CanvasRenderingContext2D,
      sceneManager,
      size: 210,
      dpr: 1,
      effectiveMaxDistance: 850,
      sweepAngle: 0.6,
      reducedMotion: false,
    })
    expect(ctx.drawImage).toHaveBeenCalledTimes(2)
    expect(ctx.createRadialGradient).toHaveBeenCalledTimes(1)

    // Undefined camera fov falls back safely to 45 deg (no NaN arc arguments)
    ;(sceneManager.camera as unknown as { fov: number | undefined }).fov = undefined
    renderer.drawFrame({
      ctx: ctx as unknown as CanvasRenderingContext2D,
      sceneManager,
      size: 210,
      dpr: 1,
      effectiveMaxDistance: 850,
      sweepAngle: 0,
      reducedMotion: true,
    })
    for (const call of ctx.arc.mock.calls) {
      for (const arg of call as number[]) {
        expect(Number.isFinite(arg)).toBe(true)
      }
    }

    // Fallback when ctx.drawImage is absent
    const noDrawImageCtx = {
      ...createMockCanvasContext(),
      drawImage: undefined,
    } as unknown as CanvasRenderingContext2D
    expect(() =>
      renderer.drawFrame({
        ctx: noDrawImageCtx,
        sceneManager,
        size: 130,
        dpr: 1,
        effectiveMaxDistance: 850,
        sweepAngle: 0,
        reducedMotion: true,
      }),
    ).not.toThrow()

    // Dispose releases offscreen canvas and caches cleanly
    renderer.dispose()

    // Fallback when offscreen canvas.getContext('2d') returns null
    const origCreateElement = document.createElement.bind(document)
    vi.spyOn(document, 'createElement').mockImplementation((tag: string) => {
      const el = origCreateElement(tag)
      if (tag === 'canvas') {
        vi.spyOn(el as HTMLCanvasElement, 'getContext').mockReturnValue(null)
      }
      return el
    })
    const directCtx = createMockCanvasContext()
    renderer.drawFrame({
      ctx: directCtx as unknown as CanvasRenderingContext2D,
      sceneManager,
      size: 210,
      dpr: 1,
      effectiveMaxDistance: 850,
      sweepAngle: 0,
      reducedMotion: true,
    })
    expect(directCtx.drawImage).not.toHaveBeenCalled()
    expect(directCtx.fillText).toHaveBeenCalled()

    renderer.dispose()
  })
})
