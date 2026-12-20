import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import { i18n } from '../../../i18n'
import * as deviceCaps from '../../../utils/ui/device-capabilities'
import type { SceneManager } from '../../Scene/SceneManager'
import type { UIManager } from '../../UIManager'
import type { ControlCenterPanelContext } from './ControlCenterPanelHelpers'
import { createSystemPanel } from './ControlCenterSystemPanel'

describe('ControlCenterSystemPanel', () => {
  beforeEach(() => {
    i18n.setLanguage('en')
    document.body.innerHTML = ''
  })

  afterEach(() => {
    vi.restoreAllMocks()
    document.body.innerHTML = ''
    i18n.setLanguage('en')
  })

  it('wires minimap, telemetry, measureMode, audio, fullscreen, snapshot, and shortcuts controls', () => {
    vi.spyOn(deviceCaps, 'isFullscreenSupported').mockReturnValue(true)

    const radarBtn = document.createElement('button')
    radarBtn.id = 'hudRadarBtn'
    const perfBtn = document.createElement('button')
    perfBtn.id = 'hudPerfBtn'
    const measureBtn = document.createElement('button')
    measureBtn.id = 'hudSlot_measureMode'
    document.body.append(radarBtn, perfBtn, measureBtn)

    const minimap = { isVisible: false, setVisible: vi.fn() }
    const performanceMonitor = { getVisible: () => true, setVisible: vi.fn() }
    const audioManager = {
      getAudioEnabled: () => false,
      setEnabled: vi.fn(),
      playTick: vi.fn(),
      playShutter: vi.fn(),
    }
    const uiManager = {
      cameraTarget: 'Saturn',
      minimap,
      performanceMonitor,
      audioManager,
      updateMeasureHud: vi.fn(),
      toggleShortcutsModal: vi.fn(),
    }
    const sceneManager = {
      measureMode: false,
      toggleMeasureMode: vi.fn(),
      captureScreenshot: vi.fn(),
    }
    const closeDrawer = vi.fn()

    const ctx: ControlCenterPanelContext = {
      uiManager: uiManager as unknown as UIManager,
      sceneManager: sceneManager as unknown as SceneManager,
      switches: new Map(),
      presetButtons: new Map(),
      targetChipButtons: new Map(),
      camModeButtons: new Map(),
      configureTabPanel: vi.fn(),
      createInfoButton: () => document.createElement('button'),
      syncSwitches: vi.fn(),
      syncTimePanel: vi.fn(),
      updateActiveTargetChips: vi.fn(),
      closeDrawer,
      setTourSpeedDisplay: vi.fn(),
      setTourSlider: vi.fn(),
    }

    const panel = createSystemPanel(ctx)

    const toggle = (key: string, val: boolean) => {
      const input = ctx.switches.get(key)!
      input.checked = val
      input.dispatchEvent(new Event('change'))
    }

    toggle('minimap', true)
    expect(minimap.setVisible).toHaveBeenCalledWith(true)
    expect(radarBtn.classList.contains('active')).toBe(true)

    toggle('telemetry', false)
    expect(performanceMonitor.setVisible).toHaveBeenCalledWith(false)
    expect(perfBtn.classList.contains('active')).toBe(false)

    toggle('measureMode', true)
    expect(sceneManager.toggleMeasureMode).toHaveBeenCalledWith(true)
    expect(measureBtn.classList.contains('active')).toBe(true)
    expect(uiManager.updateMeasureHud).toHaveBeenCalledTimes(1)

    toggle('audio', true)
    expect(audioManager.setEnabled).toHaveBeenCalledWith(true)

    // Fullscreen toggle rendered when isFullscreenSupported() is true
    expect(ctx.switches.has('fullscreen')).toBe(true)
    toggle('fullscreen', true)

    // Snapshot & shortcuts buttons
    panel.querySelector<HTMLButtonElement>('.snap-action-btn')!.click()
    expect(audioManager.playShutter).toHaveBeenCalledTimes(1)
    expect(sceneManager.captureScreenshot).toHaveBeenCalledWith('Saturn')

    panel.querySelector<HTMLButtonElement>('.shortcuts-action-btn')!.click()
    expect(closeDrawer).toHaveBeenCalledTimes(1)
    expect(uiManager.toggleShortcutsModal).toHaveBeenCalledTimes(1)
  })

  it('supports fallback audio.toggle and direct sceneManager.measureMode assignment', () => {
    const toggleAudio = vi.fn(() => true)
    const ctx: ControlCenterPanelContext = {
      uiManager: {
        minimap: { isVisible: false, setVisible: vi.fn() },
        performanceMonitor: { getVisible: () => false, setVisible: vi.fn() },
        audioManager: { getAudioEnabled: () => false, toggle: toggleAudio },
      } as unknown as UIManager,
      sceneManager: { measureMode: false } as unknown as SceneManager,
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

    createSystemPanel(ctx)
    const mInput = ctx.switches.get('measureMode')!
    mInput.checked = true
    mInput.dispatchEvent(new Event('change'))
    expect(ctx.sceneManager.measureMode).toBe(true)

    const aInput = ctx.switches.get('audio')!
    aInput.checked = true
    aInput.dispatchEvent(new Event('change'))
    expect(toggleAudio).toHaveBeenCalledTimes(1)
  })
})
