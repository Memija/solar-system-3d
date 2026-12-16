import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import { i18n } from '../../../i18n'
import type { SceneManager } from '../../Scene/SceneManager'
import type { UISelectionControllerHost } from './UISelectionController'
import { UISelectionController } from './UISelectionController'

function createMockHost(): {
  host: UISelectionControllerHost
  sceneManager: SceneManager
  targetPill: HTMLElement
} {
  const targetPill = document.createElement('div')
  targetPill.innerHTML = '<span class="target-icon"></span><span class="target-name"></span>'

  const sun = { name: 'Sun', radius: 10, distance: 0, period: 0, color: 0xfacc15 }
  const earth = { name: 'Earth', radius: 2, distance: 130, period: 1, color: 0x38bdf8 }
  const mars = { name: 'Mars', radius: 1.5, distance: 180, period: 1.88, color: 0xef4444 }
  const siriusMesh = {
    userData: {
      name: 'Sirius',
      spectralType: 'A1V',
      distanceLightYears: 8.6,
    },
  }
  const orionMesh = {
    userData: {
      name: 'Orion',
      description: 'The Hunter',
    },
  }

  const sceneManager = {
    simDate: new Date('2026-06-15T12:00:00Z'),
    tourMode: false,
    measureMode: false,
    surfaceViewBody: null as unknown,
    planets: [{ data: sun }, { data: earth }, { data: mars }],
    comets: [],
    spacecrafts: [],
    starMeshes: [siriusMesh],
    constellationManager: {
      constellationMeshes: [orionMesh],
      getConstellationCenter: vi.fn((name: string) =>
        name === 'Orion' ? { x: 1, y: 2, z: 3 } : null,
      ),
    },
    setMeasureTarget: vi.fn(),
    focusOnBody: vi.fn(),
    setSurfaceView: vi.fn(() => true),
    focusOnStar: vi.fn(),
    focusOnConstellation: vi.fn(),
  } as unknown as SceneManager

  const host: UISelectionControllerHost = {
    sceneManager,
    cameraTarget: 'Earth',
    selectedBody: null,
    targetPill,
    controlCenter: { updateActiveTargetChips: vi.fn() },
    setTourMode: vi.fn(),
    updateMeasureHud: vi.fn(),
    hideInfo: vi.fn(),
    showModal: vi.fn(),
    focusOrSurfaceTarget: vi.fn(),
    syncSwitchesAndSlots: vi.fn(),
    syncSimDateAfterFocus: vi.fn(),
  }

  return { host, sceneManager, targetPill }
}

describe('UISelectionController', () => {
  beforeEach(() => {
    i18n.setLanguage('en')
    document.body.innerHTML = ''
  })

  afterEach(() => {
    vi.restoreAllMocks()
    i18n.setLanguage('en')
    document.body.innerHTML = ''
  })

  it('initializes dropdowns, selects initial body, syncs selection quietly, and updates translations', () => {
    const { host, sceneManager, targetPill } = createMockHost()
    const controller = new UISelectionController(host)
    document.body.append(controller.typeSelect, controller.bodySelect)

    expect(controller.typeSelect.value).toBe('Planet')
    expect(controller.bodySelect.value).toBe('Earth')

    // selectInitialBody returns false for unknown bodies and focuses + opens modal for known ones
    expect(controller.selectInitialBody('UnknownPlanet', true)).toBe(false)
    expect(controller.selectInitialBody('Mars', true)).toBe(true)
    expect(host.cameraTarget).toBe('Mars')
    expect(host.selectedBody?.name).toBe('Mars')
    expect(sceneManager.focusOnBody).toHaveBeenCalledWith('Mars', false)
    expect(host.showModal).toHaveBeenCalledWith(expect.objectContaining({ name: 'Mars' }))
    expect(host.syncSwitchesAndSlots).toHaveBeenCalled()

    // Programmatic syncDropdownSelection switches category without triggering user selection callbacks
    vi.clearAllMocks()
    controller.syncDropdownSelection('Sirius', 'Star')
    expect(controller.typeSelect.value).toBe('Star')
    expect(controller.bodySelect.value).toBe('Sirius')
    expect(host.showModal).not.toHaveBeenCalled()
    expect(host.controlCenter?.updateActiveTargetChips).toHaveBeenCalledWith('Sirius')
    expect(targetPill.querySelector('.target-name')?.textContent).toBeTruthy()

    // Updating translations preserves current type and body selection while localizing labels
    i18n.setLanguage('de')
    controller.updateTranslations()
    expect(controller.typeSelect.value).toBe('Star')
    expect(controller.bodySelect.value).toBe('Sirius')
    expect(controller.typeSelect.title).toBe(i18n.t('controls.sections.celestialNav'))
    expect(controller.bodySelect.title).toBe(i18n.t('ui.targetPillTitle'))
  })

  it('routes planet, star, Sun, constellation, tour-exit, and measure-mode selections', async () => {
    const { host, sceneManager } = createMockHost()
    const controller = new UISelectionController(host)
    document.body.append(controller.typeSelect, controller.bodySelect)

    // Measure mode intercepts selection without hiding info or opening modal
    sceneManager.measureMode = true
    controller.bodySelect.value = 'Mars'
    controller.bodySelect.dispatchEvent(new Event('change'))
    expect(sceneManager.setMeasureTarget).toHaveBeenCalledWith('Mars')
    expect(host.updateMeasureHud).toHaveBeenCalledTimes(1)
    expect(host.showModal).not.toHaveBeenCalled()

    // Normal planet selection exits active tour mode, focuses body, and shows modal
    await Promise.resolve()
    sceneManager.measureMode = false
    sceneManager.tourMode = true
    controller.bodySelect.value = 'Earth'
    controller.bodySelect.dispatchEvent(new Event('change'))
    expect(host.setTourMode).toHaveBeenCalledWith(false, false)
    expect(host.hideInfo).toHaveBeenCalled()
    expect(host.focusOrSurfaceTarget).toHaveBeenCalledWith('Earth')
    expect(host.showModal).toHaveBeenCalledWith(expect.objectContaining({ name: 'Earth' }))

    // Switching category to Star auto-selects Sun and opens Sun dossier
    await Promise.resolve()
    vi.clearAllMocks()
    controller.typeSelect.value = 'Star'
    controller.typeSelect.dispatchEvent(new Event('change'))
    expect(controller.bodySelect.value).toBe('Sun')
    expect(host.focusOrSurfaceTarget).toHaveBeenCalledWith('Sun')
    expect(host.showModal).toHaveBeenCalledWith(expect.objectContaining({ name: 'Sun' }))

    // Selecting catalog star Sirius focuses star mesh and opens modal
    await Promise.resolve()
    vi.clearAllMocks()
    controller.bodySelect.value = 'Sirius'
    controller.bodySelect.dispatchEvent(new Event('change'))
    expect(sceneManager.focusOnStar).toHaveBeenCalledWith(sceneManager.starMeshes[0])
    expect(host.showModal).toHaveBeenCalledWith(expect.objectContaining({ name: 'Sirius' }))
    expect(host.syncSwitchesAndSlots).toHaveBeenCalledTimes(1)

    // Switching category to Constellation selects Orion, focuses constellation, and opens modal
    await Promise.resolve()
    vi.clearAllMocks()
    controller.typeSelect.value = 'Constellation'
    controller.typeSelect.dispatchEvent(new Event('change'))
    expect(controller.bodySelect.value).toBe('Orion')
    expect(sceneManager.focusOnConstellation).toHaveBeenCalledWith('Orion')
    expect(host.showModal).toHaveBeenCalledWith(expect.objectContaining({ name: 'Orion' }))
    expect(host.syncSwitchesAndSlots).toHaveBeenCalledTimes(1)
  })

  it('handles reselect mirror arming, cleanup, keyboard shortcuts, option click, and tick deduplication', async () => {
    const { host } = createMockHost()
    const controller = new UISelectionController(host)
    const select = controller.bodySelect

    // pointerdown arms hidden mirror option; subsequent mousedown is ignored while pointerDown handled
    select.dispatchEvent(new Event('pointerdown'))
    expect(select.querySelector('option[data-reselect-mirror]')).not.toBeNull()
    select.dispatchEvent(new Event('mousedown'))
    expect(select.querySelectorAll('option[data-reselect-mirror]')).toHaveLength(1)

    // Non-zero click detail marks mirror as armed-open; next pointerdown cleans it up
    select.dispatchEvent(new MouseEvent('click', { detail: 1 }))
    select.dispatchEvent(new Event('pointerdown'))
    expect(select.querySelector('option[data-reselect-mirror]')).toBeNull()

    // mousedown alone arms mirror; Escape key cleans up without selecting
    select.dispatchEvent(new Event('mouseup'))
    select.dispatchEvent(new Event('mousedown'))
    expect(select.querySelector('option[data-reselect-mirror]')).not.toBeNull()
    select.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' }))
    expect(select.querySelector('option[data-reselect-mirror]')).toBeNull()
    expect(host.showModal).not.toHaveBeenCalled()

    // blur also cleans up an armed mirror
    select.dispatchEvent(new Event('mousedown'))
    expect(select.querySelector('option[data-reselect-mirror]')).not.toBeNull()
    select.dispatchEvent(new Event('blur'))
    expect(select.querySelector('option[data-reselect-mirror]')).toBeNull()

    // Enter triggers fallback selection once; duplicate zero-detail click in same tick is deduplicated
    select.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter' }))
    select.dispatchEvent(new MouseEvent('click', { detail: 0 }))
    expect(host.showModal).toHaveBeenCalledTimes(1)

    // After microtask flush, clicking an option directly triggers selection again
    await Promise.resolve()
    const marsOption = Array.from(select.options).find((opt) => opt.value === 'Mars')
    expect(marsOption).toBeDefined()
    marsOption?.click()
    expect(host.cameraTarget).toBe('Mars')
    expect(host.showModal).toHaveBeenCalledTimes(2)
  })

  it('preserves surface view when supported, falls back to orbital focus on failure, and syncs simDate jumps', () => {
    const { host, sceneManager } = createMockHost()
    const controller = new UISelectionController(host)

    // Empty target name is a safe no-op
    controller.focusOrSurfaceTarget('')
    expect(sceneManager.focusOnBody).not.toHaveBeenCalled()

    // Standard orbital focus without surface view
    controller.focusOrSurfaceTarget('Mars')
    expect(sceneManager.focusOnBody).toHaveBeenCalledWith('Mars')
    expect(host.syncSwitchesAndSlots).toHaveBeenCalledTimes(1)

    // Active surface view calls setSurfaceView and avoids focusOnBody when it succeeds
    vi.clearAllMocks()
    sceneManager.surfaceViewBody = { data: { name: 'Earth' } } as SceneManager['surfaceViewBody']
    ;(sceneManager.setSurfaceView as ReturnType<typeof vi.fn>).mockReturnValueOnce(true)
    controller.focusOrSurfaceTarget('Mars')
    expect(sceneManager.setSurfaceView).toHaveBeenCalledWith('Mars')
    expect(sceneManager.focusOnBody).not.toHaveBeenCalled()

    // Failed surface view falls back to focusOnBody and syncs simDate if focus shifted the simulation clock
    vi.clearAllMocks()
    const shiftedDate = new Date('2027-01-01T00:00:00Z')
    ;(sceneManager.setSurfaceView as ReturnType<typeof vi.fn>).mockReturnValueOnce(false)
    ;(sceneManager.focusOnBody as ReturnType<typeof vi.fn>).mockImplementationOnce(() => {
      sceneManager.simDate = shiftedDate
    })
    controller.focusOrSurfaceTarget('Earth')
    expect(sceneManager.setSurfaceView).toHaveBeenCalledWith('Earth')
    expect(sceneManager.focusOnBody).toHaveBeenCalledWith('Earth')
    expect(host.syncSimDateAfterFocus).toHaveBeenCalledWith(shiftedDate)
    expect(host.syncSwitchesAndSlots).toHaveBeenCalledTimes(1)
  })
})
