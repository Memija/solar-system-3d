import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import { i18n } from '../../../i18n'
import { EventBus } from '../../../store/event-bus'
import type { SceneManager } from '../../Scene/SceneManager'
import type { UIManager } from '../../UIManager'
import { createLayersPanel, createTargetPanel, createTimePanel } from './ControlCenterNavPanels'
import type { ControlCenterPanelContext } from './ControlCenterPanelHelpers'

function makeContext(
  uiOverrides: Record<string, unknown> = {},
  smOverrides: Record<string, unknown> = {},
): {
  ctx: ControlCenterPanelContext
  sm: Record<string, unknown>
  ui: Record<string, unknown>
} {
  const sm: Record<string, unknown> = {
    timeScale: 0,
    onTimeScaleChange: vi.fn(),
    focusOnBody: vi.fn(),
    setSurfaceView: vi.fn(),
    showOrbits: true,
    showMoons: true,
    showConstellations: true,
    showAsteroids: true,
    showKuiperBelt: true,
    showDwarfPlanets: true,
    showComets: true,
    showSpacecrafts: true,
    showMeteors: false,
    showTrails: true,
    toggleOrbits: vi.fn(),
    toggleMoons: vi.fn(),
    toggleConstellations: vi.fn(),
    constellationManager: { isVisible: true, toggleVisibility: vi.fn() },
    toggleAsteroids: vi.fn(),
    toggleKuiperBelt: vi.fn(),
    toggleDwarfPlanets: vi.fn(),
    toggleComets: vi.fn(),
    toggleSpacecrafts: vi.fn(),
    toggleMeteors: vi.fn(),
    toggleTrails: vi.fn(),
    planets: [{ data: { name: 'Earth' }, moons: [] }],
    starMeshes: [],
    constellationManagerMeshes: [],
    ...smOverrides,
  }

  const ui: Record<string, unknown> = {
    cameraTarget: 'Earth',
    syncDropdownSelection: vi.fn(),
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
    setTourSpeedDisplay: vi.fn(),
    setTourSlider: vi.fn(),
  }

  return { ctx, sm, ui }
}

describe('ControlCenterNavPanels', () => {
  beforeEach(() => {
    i18n.setLanguage('en')
  })

  afterEach(() => {
    vi.restoreAllMocks()
    i18n.setLanguage('en')
  })

  it('wires target chips, focus fallback vs uiManager.focusCurrentTarget, and surface view', () => {
    const events: string[] = []
    const unsub = EventBus.on('select-celestial-body', (e) =>
      events.push(typeof e === 'string' ? e : e.name),
    )

    const { ctx, sm, ui } = makeContext()
    const panel = createTargetPanel(ctx)

    // Clicking Mars chip syncs dropdown, emits event, and updates active chips
    ctx.targetChipButtons.get('Mars')!.click()
    expect(ui.syncDropdownSelection).toHaveBeenCalledWith('Mars', 'Planet')
    expect(events).toEqual(['Mars'])
    expect(ctx.updateActiveTargetChips).toHaveBeenCalledWith('Mars')

    // Fallback focus button without uiManager.focusCurrentTarget
    panel.querySelector<HTMLButtonElement>('.focus-action-btn')!.click()
    expect(sm.focusOnBody).toHaveBeenCalledWith('Earth')
    expect(ctx.syncSwitches).toHaveBeenCalledTimes(1)

    // Surface action button
    panel.querySelector<HTMLButtonElement>('.surface-action-btn')!.click()
    expect(sm.setSurfaceView).toHaveBeenCalledWith('Earth')

    // With uiManager.focusCurrentTarget provided
    const focusCurrentTarget = vi.fn()
    const { ctx: ctx2 } = makeContext({ focusCurrentTarget })
    const panel2 = createTargetPanel(ctx2)
    panel2.querySelector<HTMLButtonElement>('.focus-action-btn')!.click()
    expect(focusCurrentTarget).toHaveBeenCalledWith('Earth')

    unsub()
  })

  it('wires speed presets through both uiManager.applyTimeSpeed and sceneManager fallback', () => {
    const { ctx, sm } = makeContext()
    createTimePanel(ctx)
    ctx.presetButtons.get('oneDay')!.click()
    expect(sm.onTimeScaleChange).toHaveBeenCalled()
    expect(ctx.syncTimePanel).toHaveBeenCalledTimes(1)

    const applyTimeSpeed = vi.fn()
    const { ctx: ctx2 } = makeContext({ applyTimeSpeed })
    createTimePanel(ctx2)
    ctx2.presetButtons.get('oneWeek')!.click()
    expect(applyTimeSpeed).toHaveBeenCalledTimes(1)
  })

  it('wires all 10 layer toggles including constellations and meteors fallback paths', () => {
    const { ctx, sm, ui } = makeContext()
    createLayersPanel(ctx)

    const toggleSwitch = (key: string, val: boolean) => {
      const input = ctx.switches.get(key)!
      input.checked = val
      input.dispatchEvent(new Event('change'))
    }

    toggleSwitch('showOrbits', false)
    toggleSwitch('showMoons', false)
    toggleSwitch('showConstellations', false)
    toggleSwitch('showAsteroids', false)
    toggleSwitch('showKuiperBelt', false)
    toggleSwitch('showDwarfPlanets', false)
    toggleSwitch('showComets', false)
    toggleSwitch('showSpacecraft', false)
    toggleSwitch('showTrails', false)

    expect(sm.toggleOrbits).toHaveBeenCalledWith(false)
    expect(sm.toggleMoons).toHaveBeenCalledWith(false)
    expect(sm.toggleConstellations).toHaveBeenCalledWith(false)
    expect(sm.toggleAsteroids).toHaveBeenCalledWith(false)
    expect(sm.toggleKuiperBelt).toHaveBeenCalledWith(false)
    expect(sm.toggleDwarfPlanets).toHaveBeenCalledWith(false)
    expect(sm.toggleComets).toHaveBeenCalledWith(false)
    expect(sm.toggleSpacecrafts).toHaveBeenCalledWith(false)
    expect(sm.toggleTrails).toHaveBeenCalledWith(false)

    // Meteors fallback path opens popup on ON and hides popup on OFF
    toggleSwitch('showMeteors', true)
    expect(sm.toggleMeteors).toHaveBeenCalledWith(true)
    expect((ui.modal as { show: ReturnType<typeof vi.fn> }).show).toHaveBeenCalledTimes(1)

    ;(ui.modal as { isOpen: boolean }).isOpen = true
    toggleSwitch('showMeteors', false)
    expect((ui.modal as { hide: ReturnType<typeof vi.fn> }).hide).toHaveBeenCalledTimes(1)

    // Constellations manager fallback & uiManager.setMeteorsVisible path
    const setMeteorsVisible = vi.fn()
    const { ctx: ctx2, sm: sm2 } = makeContext(
      { setMeteorsVisible },
      { toggleConstellations: undefined },
    )
    createLayersPanel(ctx2)
    const constInput = ctx2.switches.get('showConstellations')!
    constInput.checked = false
    constInput.dispatchEvent(new Event('change'))
    expect(
      (sm2.constellationManager as { toggleVisibility: ReturnType<typeof vi.fn> }).toggleVisibility,
    ).toHaveBeenCalledWith(false)

    const meteorInput = ctx2.switches.get('showMeteors')!
    meteorInput.checked = true
    meteorInput.dispatchEvent(new Event('change'))
    expect(setMeteorsVisible).toHaveBeenCalledWith(true)
  })
})
