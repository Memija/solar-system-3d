import * as THREE from 'three'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import { i18n } from '../../i18n'
import { PreferencesManager } from '../../store/preferences-manager'
import type { SceneManager } from '../Scene/SceneManager'
import { Minimap } from './Minimap'

function createMockSceneManager(): SceneManager {
  const camera = new THREE.PerspectiveCamera(45, 16 / 9, 0.1, 10000)
  camera.position.set(120, 180, 220)
  camera.lookAt(0, 0, 0)

  const earthGroup = new THREE.Group()
  earthGroup.position.set(150, 0, 0)

  const sunGroup = new THREE.Group()
  sunGroup.position.set(0, 0, 0)

  const plutoGroup = new THREE.Group()
  plutoGroup.position.set(5000, 0, 5000)

  const cometGroup = new THREE.Group()
  cometGroup.position.set(200, 0, -150)

  const spacecraftMesh = new THREE.Mesh()
  spacecraftMesh.position.set(155, 0, 10)
  const hiddenSpacecraftBase = new THREE.Group()
  hiddenSpacecraftBase.visible = false

  const earthBody = {
    data: { name: 'Earth', color: 0x3b82f6, isDwarfPlanet: false },
    orbitGroup: earthGroup,
  }
  const sunBody = {
    data: { name: 'Sun', color: 0xfbbf24, isDwarfPlanet: false },
    orbitGroup: sunGroup,
  }
  const plutoBody = {
    data: { name: 'Pluto', color: 0x94a3b8, isDwarfPlanet: true },
    orbitGroup: plutoGroup,
  }

  return {
    camera,
    controls: {
      target: new THREE.Vector3(),
      update: vi.fn(),
    },
    planets: [sunBody, earthBody, plutoBody],
    focusedBody: earthBody,
    comets: [{ orbitGroup: cometGroup }],
    spacecrafts: [
      { mesh: spacecraftMesh, baseGroup: new THREE.Group() },
      { mesh: new THREE.Mesh(), baseGroup: hiddenSpacecraftBase },
    ],
    realisticDistances: false,
    showDwarfPlanets: true,
    showComets: true,
    showSpacecrafts: true,
    detachCamera: vi.fn(),
  } as unknown as SceneManager
}

describe('Minimap', () => {
  let container: HTMLDivElement
  let sceneManager: SceneManager
  let minimap: Minimap | null = null

  beforeEach(() => {
    localStorage.clear()
    PreferencesManager.reset()
    container = document.createElement('div')
    document.body.appendChild(container)
    Object.defineProperty(window, 'innerWidth', { value: 1280, configurable: true, writable: true })
    sceneManager = createMockSceneManager()
  })

  afterEach(() => {
    minimap?.dispose()
    minimap = null
    container.remove()
  })

  it('initializes desktop and mobile canvas sizes and handles resize events', () => {
    minimap = new Minimap(sceneManager, container)
    expect(minimap.size).toBe(210)
    expect(container.querySelector('canvas.minimap-radar')).not.toBeNull()

    Object.defineProperty(window, 'innerWidth', { value: 640, configurable: true, writable: true })
    window.dispatchEvent(new Event('resize'))
    expect(minimap.size).toBe(130)
    expect(minimap.canvas.style.width).toBe('130px')
  })

  it('renders planets, clamped outer bodies, comets, spacecraft, and camera cone on update', () => {
    minimap = new Minimap(sceneManager, container)
    const arcSpy = vi.spyOn(minimap.context, 'arc')

    minimap.update()
    expect(arcSpy).toHaveBeenCalled()
    expect(minimap.sweepAngle).toBeGreaterThan(0)

    // Throttled immediate call should skip redraw
    const countAfterFirst = arcSpy.mock.calls.length
    minimap.update()
    expect(arcSpy.mock.calls.length).toBe(countAfterFirst)

    // Invalidate forces redraw and skips dwarf planets when hidden
    sceneManager.showDwarfPlanets = false
    sceneManager.realisticDistances = true
    minimap.invalidate()
    minimap.update()
    expect(arcSpy.mock.calls.length).toBeGreaterThan(countAfterFirst)
  })

  it('toggles visibility, persists preference, and skips updates when hidden', () => {
    minimap = new Minimap(sceneManager, container)
    const clearSpy = vi.spyOn(minimap.context, 'clearRect')

    minimap.setVisible(false)
    expect(minimap.isVisible).toBe(false)
    expect(minimap.canvas.style.display).toBe('none')
    expect(PreferencesManager.get('minimap')).toBe(false)

    minimap.update()
    expect(clearSpy).not.toHaveBeenCalled()

    minimap.setVisible(true)
    expect(minimap.canvas.style.display).toBe('block')
    minimap.update()
    expect(clearSpy).toHaveBeenCalled()
  })

  it('pans camera on pointerdown inside radar circle and ignores clicks outside or when hidden', () => {
    minimap = new Minimap(sceneManager, container)
    vi.spyOn(minimap.canvas, 'getBoundingClientRect').mockReturnValue({
      left: 0,
      top: 0,
      width: 210,
      height: 210,
      right: 210,
      bottom: 210,
      x: 0,
      y: 0,
      toJSON: () => ({}),
    })

    // Click outside radar circle (corner)
    minimap.onPointerDown({
      clientX: 2,
      clientY: 2,
      stopPropagation: vi.fn(),
    } as unknown as PointerEvent)
    expect(sceneManager.detachCamera).not.toHaveBeenCalled()

    // Click inside radar circle with low camera Y clamps to minHeight
    sceneManager.camera.position.y = 2
    const stopPropagation = vi.fn()
    minimap.onPointerDown({
      clientX: 140,
      clientY: 120,
      stopPropagation,
    } as unknown as PointerEvent)
    expect(stopPropagation).toHaveBeenCalled()
    expect(sceneManager.detachCamera).toHaveBeenCalledTimes(1)
    expect(sceneManager.controls.update).toHaveBeenCalledTimes(1)
    expect(sceneManager.camera.position.y).toBe(100)

    // Hidden minimap ignores clicks
    minimap.setVisible(false)
    minimap.onPointerDown({
      clientX: 105,
      clientY: 105,
      stopPropagation: vi.fn(),
    } as unknown as PointerEvent)
    expect(sceneManager.detachCamera).toHaveBeenCalledTimes(1)
  })

  it('re-renders on language change and detaches cleanly on dispose', () => {
    minimap = new Minimap(sceneManager, container)
    const updateSpy = vi.spyOn(minimap, 'update')

    i18n.setLanguage('de')
    expect(updateSpy).toHaveBeenCalled()

    minimap.dispose()
    expect(container.querySelector('canvas.minimap-radar')).toBeNull()
    minimap = null
    i18n.setLanguage('en')
  })

  it('skips canvas redraws and pointer interactions on mobile viewports', () => {
    const originalMatchMedia = window.matchMedia
    window.matchMedia = vi.fn((query: string) => ({
      matches: query === '(max-width: 768px)',
      media: query,
      onchange: null,
      addListener: vi.fn(),
      removeListener: vi.fn(),
      addEventListener: vi.fn(),
      removeEventListener: vi.fn(),
      dispatchEvent: vi.fn(),
    })) as unknown as typeof window.matchMedia

    try {
      minimap = new Minimap(sceneManager, container)
      const clearSpy = vi.spyOn(minimap.context, 'clearRect')
      minimap.update()
      expect(clearSpy).not.toHaveBeenCalled()

      minimap.onPointerDown({
        clientX: 105,
        clientY: 105,
        stopPropagation: vi.fn(),
      } as unknown as PointerEvent)
      expect(sceneManager.detachCamera).not.toHaveBeenCalled()
    } finally {
      window.matchMedia = originalMatchMedia
    }
  })
})
