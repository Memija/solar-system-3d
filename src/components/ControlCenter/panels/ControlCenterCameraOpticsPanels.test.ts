import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import { i18n } from '../../../i18n'
import { EventBus } from '../../../store/event-bus'
import type { SceneManager } from '../../Scene/SceneManager'
import type { UIManager } from '../../UIManager'
import { createCameraPanel, createOpticsPanel } from './ControlCenterCameraOpticsPanels'
import type { ControlCenterPanelContext } from './ControlCenterPanelHelpers'

function makeContext(
  uiOverrides: Record<string, unknown> = {},
  smOverrides: Record<string, unknown> = {},
): {
  ctx: ControlCenterPanelContext
  sm: Record<string, unknown>
  ui: Record<string, unknown>
  tourDisplay: () => HTMLElement | null
  tourSlider: () => HTMLInputElement | null
} {
  let displayEl: HTMLElement | null = null
  let sliderEl: HTMLInputElement | null = null

  const sm: Record<string, unknown> = {
    tourMode: false,
    tourTimer: 5,
    tourIndex: 0,
    tourTargets: ['Mars', 'Jupiter'],
    tourInterval: 12,
    focusOnBody: vi.fn(),
    setSurfaceView: vi.fn(),
    detachCamera: vi.fn(),
    realisticDistances: false,
    showHabitableZone: false,
    showEclipticGrid: false,
    bloomPass: { enabled: true },
    realisticLighting: true,
    showAxes: false,
    toggleRealisticDistances: vi.fn(),
    toggleHabitableZone: vi.fn(),
    toggleEclipticGrid: vi.fn(),
    toggleBloom: vi.fn(),
    toggleRealisticLighting: vi.fn(),
    toggleAxes: vi.fn(),
    planets: [{ data: { name: 'Earth' }, moons: [] }],
    starMeshes: [],
    ...smOverrides,
  }

  const ui: Record<string, unknown> = {
    cameraTarget: 'Earth',
    modal: {
      isOpen: false,
      isShowingPopup: vi.fn(() => true),
      show: vi.fn(),
      hide: vi.fn(),
    },
    ...uiOverrides,
  }

  const ctx: ControlCenterPanelContext = {
    uiManager: ui as unknown as UIManager,
    sceneManager: sm as unknown as SceneManager,
    switches: new Map(),
    presetButtons: new Map(),
    targetChipButtons: new Map(),
    camModeButtons: new Map(),
    configureTabPanel: vi.fn(),
    createInfoButton: () => document.createElement('button'),
    syncSwitches: vi.fn(),
    syncTimePanel: vi.fn(),
    updateActiveTargetChips: vi.fn(),
    closeDrawer: vi.fn(),
    setTourSpeedDisplay: (el) => {
      displayEl = el
    },
    setTourSlider: (el) => {
      sliderEl = el
    },
  }

  return {
    ctx,
    sm,
    ui,
    tourDisplay: () => displayEl,
    tourSlider: () => sliderEl,
  }
}

describe('ControlCenterCameraOpticsPanels', () => {
  beforeEach(() => {
    i18n.setLanguage('en')
  })

  afterEach(() => {
    vi.restoreAllMocks()
    i18n.setLanguage('en')
  })

  it('wires camera mode buttons, tour switch fallback & delegate, and tour dwell slider', () => {
    const tourEvents: string[] = []
    const unsub = EventBus.on('tour-focus', (name) => tourEvents.push(name))

    const { ctx, sm, tourDisplay, tourSlider } = makeContext()
    createCameraPanel(ctx)

    ctx.camModeButtons.get('orbit')!.click()
    ctx.camModeButtons.get('surface')!.click()
    ctx.camModeButtons.get('detach')!.click()
    expect(sm.focusOnBody).toHaveBeenCalledWith('Earth')
    expect(sm.setSurfaceView).toHaveBeenCalledWith('Earth')
    expect(sm.detachCamera).toHaveBeenCalledTimes(1)

    // Tour switch fallback ON -> focuses first tourTarget & emits tour-focus
    const tourInput = ctx.switches.get('tourMode')!
    tourInput.checked = true
    tourInput.dispatchEvent(new Event('change'))
    expect(sm.tourMode).toBe(true)
    expect(sm.focusOnBody).toHaveBeenCalledWith('Mars')
    expect(tourEvents).toEqual(['Mars'])

    // Tour switch fallback OFF -> detaches camera
    tourInput.checked = false
    tourInput.dispatchEvent(new Event('change'))
    expect(sm.tourMode).toBe(false)
    expect(sm.detachCamera).toHaveBeenCalledTimes(2)

    // Tour speed slider updates tourInterval and display label
    const slider = tourSlider()!
    slider.value = '8'
    slider.dispatchEvent(new Event('input'))
    expect(sm.tourInterval).toBe(6)
    expect(tourDisplay()?.textContent).toContain('6')

    // With uiManager.setTourMode provided
    const setTourMode = vi.fn()
    const { ctx: ctx2 } = makeContext({ setTourMode })
    createCameraPanel(ctx2)
    const tourInput2 = ctx2.switches.get('tourMode')!
    tourInput2.checked = true
    tourInput2.dispatchEvent(new Event('change'))
    expect(setTourMode).toHaveBeenCalledWith(true)

    unsub()
  })

  it('wires all optics toggles including realisticDistances delegate and modal fallback', () => {
    const { ctx, sm, ui } = makeContext()
    createOpticsPanel(ctx)

    const toggle = (key: string, val: boolean) => {
      const input = ctx.switches.get(key)!
      input.checked = val
      input.dispatchEvent(new Event('change'))
    }

    toggle('realisticDistances', true)
    expect(sm.toggleRealisticDistances).toHaveBeenCalledWith(true)
    expect((ui.modal as { show: ReturnType<typeof vi.fn> }).show).toHaveBeenCalledTimes(1)

    ;(ui.modal as { isOpen: boolean }).isOpen = true
    toggle('realisticDistances', false)
    expect((ui.modal as { hide: ReturnType<typeof vi.fn> }).hide).toHaveBeenCalledTimes(1)

    toggle('showHabitableZone', true)
    toggle('showEclipticGrid', true)
    toggle('enableBloom', false)
    toggle('realisticLighting', false)
    toggle('showAxes', true)

    expect(sm.toggleHabitableZone).toHaveBeenCalledWith(true)
    expect(sm.toggleEclipticGrid).toHaveBeenCalledWith(true)
    expect(sm.toggleBloom).toHaveBeenCalledWith(false)
    expect(sm.toggleRealisticLighting).toHaveBeenCalledWith(false)
    expect(sm.toggleAxes).toHaveBeenCalledWith(true)

    // With uiManager.setRealisticDistances provided
    const setRealisticDistances = vi.fn()
    const { ctx: ctx2 } = makeContext({ setRealisticDistances })
    createOpticsPanel(ctx2)
    const rdInput = ctx2.switches.get('realisticDistances')!
    rdInput.checked = true
    rdInput.dispatchEvent(new Event('change'))
    expect(setRealisticDistances).toHaveBeenCalledWith(true)
  })
})
