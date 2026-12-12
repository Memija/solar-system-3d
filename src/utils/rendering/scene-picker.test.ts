import * as THREE from 'three'
import { describe, expect, it, vi } from 'vitest'

import { HeaderSlotsManager } from '../../components/Header/HeaderSlotsManager'
import { ScenePicker, type ScenePickerUIContext } from './scene-picker'

function createMockUIContext(): ScenePickerUIContext {
  const camera = new THREE.PerspectiveCamera(45, 1, 0.1, 1000)
  camera.position.set(0, 0, 50)
  camera.lookAt(0, 0, 0)
  camera.updateMatrixWorld()

  const earthMesh = new THREE.Mesh(new THREE.SphereGeometry(2, 8, 8), new THREE.MeshBasicMaterial())
  const earthData = {
    name: 'Earth',
    radius: 1,
    distance: 150,
    period: 365,
    color: 0x3b82f6,
    description: 'Earth',
    imageUrl: '',
  }
  const moonMesh = new THREE.Mesh(
    new THREE.SphereGeometry(0.5, 8, 8),
    new THREE.MeshBasicMaterial(),
  )
  const moonData = { name: 'Moon', radius: 0.3, distance: 5, period: 27, color: 0xcccccc }

  const cometMesh = new THREE.Mesh(new THREE.SphereGeometry(0.5, 6, 6))
  const cometData = {
    name: 'Halley',
    radius: 0.4,
    semiMajorAxis: 300,
    eccentricity: 0.9,
    period: 75,
    inclination: 162,
    argumentOfPeriapsis: 111,
    color: 0x67e8f9,
  }

  const scGroup = new THREE.Group()
  const scChild = new THREE.Mesh(new THREE.BoxGeometry(1, 1, 1))
  scGroup.add(scChild)
  const scData = { name: 'ISS', distance: 2, period: 0.06, color: 0xffffff }

  const starMesh = new THREE.Mesh(new THREE.SphereGeometry(1, 6, 6))
  starMesh.userData = { name: 'Sirius', ra: 6.75, dec: -16.7 }

  const constellationMesh = new THREE.Mesh(new THREE.SphereGeometry(1, 6, 6))
  constellationMesh.userData = { name: 'Orion', stars: [], connections: [], color: 0xffffff }

  return {
    selectedBody: null,
    headerSlotsContainer: null,
    audioManager: { playTick: vi.fn() },
    controlCenter: { syncSwitches: vi.fn() },
    updateMeasureHud: vi.fn(),
    syncDropdownSelection: vi.fn(),
    focusOrSurfaceTarget: vi.fn(),
    showModal: vi.fn(),
    sceneManager: {
      camera,
      planets: [
        {
          data: earthData,
          mesh: earthMesh,
          moons: [{ data: moonData, mesh: moonMesh }],
        },
      ],
      comets: [{ data: cometData, mesh: cometMesh }],
      spacecrafts: [{ data: scData, mesh: scGroup }],
      starMeshes: [starMesh],
      constellationManager: {
        isVisible: true,
        getInteractableObjects: () => [constellationMesh],
      },
      showDwarfPlanets: true,
      showMoons: true,
      showComets: true,
      showSpacecrafts: true,
      showConstellations: true,
      measureMode: false,
      tourMode: false,
      setMeasureTarget: vi.fn(),
      focusOnConstellation: vi.fn(),
      focusOnStar: vi.fn(),
    },
  }
}

describe('ScenePicker', () => {
  it('picks a planet, cancels active tour mode, syncs dropdown, and opens dossier modal', () => {
    const ui = createMockUIContext()
    ui.sceneManager!.tourMode = true
    const picker = new ScenePicker(ui)
    const earthMesh = ui.sceneManager!.planets![0].mesh

    vi.spyOn(picker.raycaster, 'intersectObjects').mockReturnValue([
      { object: earthMesh } as THREE.Intersection,
    ])

    picker.pick(512, 384)

    expect(ui.sceneManager!.tourMode).toBe(false)
    expect(ui.controlCenter!.syncSwitches).toHaveBeenCalled()
    expect(ui.selectedBody).toEqual(ui.sceneManager!.planets![0].data)
    expect(ui.syncDropdownSelection).toHaveBeenCalledWith('Earth', 'Planet')
    expect(ui.focusOrSurfaceTarget).toHaveBeenCalledWith('Earth')
    expect(ui.showModal).toHaveBeenCalledWith(ui.sceneManager!.planets![0].data)
  })

  it('walks ancestor chain for hierarchical spacecraft sub-meshes', () => {
    const ui = createMockUIContext()
    const picker = new ScenePicker(ui)
    const scChild = ui.sceneManager!.spacecrafts![0].mesh.children[0]

    vi.spyOn(picker.raycaster, 'intersectObjects').mockReturnValue([
      { object: scChild } as THREE.Intersection,
    ])

    picker.pick(400, 300)

    expect(ui.syncDropdownSelection).toHaveBeenCalledWith('ISS', 'Spacecraft')
    expect(ui.focusOrSurfaceTarget).toHaveBeenCalledWith('ISS')
  })

  it('routes physical bodies to measure targets when measureMode is active', () => {
    const ui = createMockUIContext()
    ui.sceneManager!.measureMode = true
    const picker = new ScenePicker(ui)
    const cometMesh = ui.sceneManager!.comets![0].mesh!

    vi.spyOn(picker.raycaster, 'intersectObjects').mockReturnValue([
      { object: cometMesh } as THREE.Intersection,
    ])

    picker.pick(500, 350)

    expect(ui.sceneManager!.setMeasureTarget).toHaveBeenCalledWith('Halley')
    expect(ui.updateMeasureHud).toHaveBeenCalled()
    expect(ui.showModal).not.toHaveBeenCalled()
  })

  it('focuses stars and constellations with dedicated scene focus handlers', () => {
    const ui = createMockUIContext()
    const picker = new ScenePicker(ui)
    const starMesh = ui.sceneManager!.starMeshes![0]
    const constellationMesh = ui.sceneManager!.constellationManager!.getInteractableObjects!()[0]

    const spy = vi.spyOn(picker.raycaster, 'intersectObjects')
    spy.mockReturnValueOnce([{ object: starMesh } as THREE.Intersection])
    picker.pick(300, 200)
    expect(ui.sceneManager!.focusOnStar).toHaveBeenCalledWith(starMesh)
    expect(ui.syncDropdownSelection).toHaveBeenCalledWith('Sirius', 'Star')

    spy.mockReturnValueOnce([{ object: constellationMesh } as THREE.Intersection])
    picker.pick(300, 200)
    expect(ui.sceneManager!.focusOnConstellation).toHaveBeenCalledWith('Orion')
    expect(ui.syncDropdownSelection).toHaveBeenCalledWith('Orion', 'Constellation')
  })

  it('safely exits when camera or intersections are absent', () => {
    const ui = createMockUIContext()
    const picker = new ScenePicker(ui)
    vi.spyOn(picker.raycaster, 'intersectObjects').mockReturnValue([])
    picker.pick(100, 100)
    expect(ui.showModal).not.toHaveBeenCalled()

    ui.sceneManager!.camera = undefined
    picker.pick(100, 100)
    expect(ui.showModal).not.toHaveBeenCalled()
  })

  it('syncs header slots on tour cancel, ignores unmatched intersections, and skips distant stars in measureMode', () => {
    const ui = createMockUIContext()
    const slotsContainer = document.createElement('div')
    ui.headerSlotsContainer = slotsContainer
    ui.sceneManager!.tourMode = true
    const slotSpy = vi.spyOn(HeaderSlotsManager, 'updateSlotStates').mockImplementation(() => {})

    const picker = new ScenePicker(ui)
    const earthMesh = ui.sceneManager!.planets![0].mesh
    const spy = vi.spyOn(picker.raycaster, 'intersectObjects')
    spy.mockReturnValueOnce([{ object: earthMesh } as THREE.Intersection])
    picker.pick(512, 384)
    expect(slotSpy).toHaveBeenCalledWith(slotsContainer, ui)

    // Unregistered object intersection exits cleanly
    spy.mockReturnValueOnce([{ object: new THREE.Mesh() } as unknown as THREE.Intersection])
    picker.pick(512, 384)
    expect(ui.showModal).toHaveBeenCalledTimes(1)

    // Distant catalog star is ignored as a solar-system measure target
    ui.sceneManager!.measureMode = true
    spy.mockReturnValueOnce([{ object: ui.sceneManager!.starMeshes![0] } as THREE.Intersection])
    picker.pick(300, 200)
    expect(ui.sceneManager!.setMeasureTarget).not.toHaveBeenCalled()

    // Empty targets exits before calling intersectObjects
    ui.sceneManager!.planets = []
    ui.sceneManager!.comets = []
    ui.sceneManager!.spacecrafts = []
    ui.sceneManager!.starMeshes = []
    ui.sceneManager!.constellationManager = null
    spy.mockClear()
    picker.pick(100, 100)
    expect(spy).not.toHaveBeenCalled()

    slotSpy.mockRestore()
  })
})
