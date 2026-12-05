import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import { Minimap } from '../Minimap'
import { Modal } from '../Modal'
import type { SceneManager } from '../Scene/SceneManager'
import { UIManager } from './UIManager'

describe('Mobile Responsiveness & Touch Support', () => {
  describe('Minimap responsive sizing', () => {
    let container: HTMLElement
    let mockSceneManager: SceneManager

    beforeEach(() => {
      container = document.createElement('div')
      document.body.appendChild(container)

      mockSceneManager = {
        renderer: { domElement: document.createElement('canvas') },
        camera: { position: { x: 0, y: 100, z: 200 }, getWorldDirection: vi.fn() },
        controls: { target: { set: vi.fn() }, update: vi.fn() },
        detachCamera: vi.fn(),
        planets: [],
        showDwarfPlanets: true,
        showComets: true,
        showSpacecrafts: true,
        comets: [],
        spacecrafts: [],
      } as unknown as SceneManager
    })

    afterEach(() => {
      document.body.innerHTML = ''
    })

    it('should report 130px size for mobile screens (<= 768px)', () => {
      const origW = window.innerWidth
      const origH = window.innerHeight
      try {
        window.innerWidth = 390
        window.innerHeight = 844
        const minimap = new Minimap(mockSceneManager, container)
        expect(minimap.getEffectiveSize()).toBe(130)
        expect(minimap.size).toBe(130)
        minimap.dispose()
      } finally {
        window.innerWidth = origW
        window.innerHeight = origH
      }
    })

    it('should report 100px size for short mobile landscape screens (<= 500px height)', () => {
      const origW = window.innerWidth
      const origH = window.innerHeight
      const origDpr = window.devicePixelRatio
      try {
        window.innerWidth = 844
        window.innerHeight = 390
        Object.defineProperty(window, 'devicePixelRatio', { value: 3, configurable: true })
        const minimap = new Minimap(mockSceneManager, container)
        expect(minimap.getEffectiveSize()).toBe(100)
        expect(minimap.size).toBe(100)
        expect(minimap.canvas.width).toBe(200)
        minimap.update()
        minimap.dispose()
      } finally {
        window.innerWidth = origW
        window.innerHeight = origH
        Object.defineProperty(window, 'devicePixelRatio', { value: origDpr, configurable: true })
      }
    })

    it('should report 210px size for desktop screens (> 768px)', () => {
      const origW = window.innerWidth
      const origH = window.innerHeight
      try {
        window.innerWidth = 1200
        window.innerHeight = 800
        const minimap = new Minimap(mockSceneManager, container)
        expect(minimap.getEffectiveSize()).toBe(210)
        expect(minimap.size).toBe(210)
        minimap.dispose()
      } finally {
        window.innerWidth = origW
        window.innerHeight = origH
      }
    })
  })

  describe('UIManager Mobile HUD & Touch Interactions', () => {
    let uiContainer: HTMLElement
    let mockSceneManager: SceneManager
    let uiManager: UIManager

    beforeEach(() => {
      uiContainer = document.createElement('div')
      uiContainer.id = 'ui-container'
      document.body.appendChild(uiContainer)

      mockSceneManager = {
        renderer: {
          domElement: document.createElement('canvas'),
        },
        camera: {},
        simDate: new Date(),
        planets: [{ data: { name: 'Mars' }, moons: [] }],
        starMeshes: [],
        comets: [],
        spacecrafts: [],
        constellationManager: {
          getConstellationCenter: vi.fn(),
          constellationMeshes: [],
        },
        focusOnBody: vi.fn(),
        tourMode: false,
        tourTargets: [],
      } as unknown as SceneManager

      vi.spyOn(Modal.prototype, 'show').mockImplementation(vi.fn())
      vi.spyOn(Modal.prototype, 'hide').mockImplementation(vi.fn())

      window.innerWidth = 390
      uiManager = new UIManager(mockSceneManager)
    })

    afterEach(() => {
      uiManager?.dispose()
      document.body.innerHTML = ''
      vi.clearAllMocks()
    })

    it('should include mobile HUD toggle buttons for radar and controls', () => {
      const radarBtn = uiContainer.querySelector('#hudRadarBtn') as HTMLButtonElement
      const controlsBtn = uiContainer.querySelector('#hudControlsBtn') as HTMLButtonElement

      expect(radarBtn).toBeTruthy()
      expect(controlsBtn).toBeTruthy()
    })

    it('should toggle minimap visibility when radar button is clicked', () => {
      const radarBtn = uiContainer.querySelector('#hudRadarBtn') as HTMLButtonElement
      const initialVisible = uiManager.minimap.isVisible

      radarBtn.click()
      expect(uiManager.minimap.isVisible).toBe(!initialVisible)

      radarBtn.click()
      expect(uiManager.minimap.isVisible).toBe(initialVisible)
    })

    it('should tolerate touch drag jitter up to 22px on touch devices', () => {
      const onClickSpy = vi.spyOn(uiManager, 'onClick').mockImplementation(vi.fn())

      // Simulate touch pointer down at (100, 100)
      uiManager.onPointerDown({
        isPrimary: true,
        clientX: 100,
        clientY: 100,
        pointerType: 'touch',
      } as unknown as PointerEvent)

      // Simulate touch pointer up at (115, 100) - 15px movement
      uiManager.onPointerUp({
        isPrimary: true,
        clientX: 115,
        clientY: 100,
        pointerType: 'touch',
      } as unknown as PointerEvent)

      // 15px is < 22px touch threshold, so it SHOULD trigger onClick
      expect(onClickSpy).toHaveBeenCalledWith(115, 100)
    })

    it('should NOT trigger click if mouse drag exceeds 10px on desktop', () => {
      const onClickSpy = vi.spyOn(uiManager, 'onClick').mockImplementation(vi.fn())

      // Simulate mouse down at (100, 100)
      uiManager.onPointerDown({
        isPrimary: true,
        clientX: 100,
        clientY: 100,
        pointerType: 'mouse',
      } as unknown as PointerEvent)

      // Simulate mouse up at (115, 100) - 15px movement
      uiManager.onPointerUp({
        isPrimary: true,
        clientX: 115,
        clientY: 100,
        pointerType: 'mouse',
      } as unknown as PointerEvent)

      // 15px exceeds 10px mouse threshold, so it should NOT trigger onClick
      expect(onClickSpy).not.toHaveBeenCalled()
    })
  })
})
