import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import { i18n } from '../../../i18n'
import { HeaderSlotsManager } from '../../Header'
import type { SceneManager } from '../../Scene/SceneManager'
import type { UIManager } from '../../UIManager'
import type { ControlCenterPanelContext } from './ControlCenterPanelHelpers'
import {
  appendToggleRow,
  cleanControlLabel,
  createSectionHeading,
  formatTourSpeedText,
  getQuickTargetChipLabel,
  setFullscreen,
  trControlCenter,
} from './ControlCenterPanelHelpers'

describe('ControlCenterPanelHelpers', () => {
  beforeEach(() => {
    i18n.setLanguage('en')
  })

  afterEach(() => {
    vi.restoreAllMocks()
    i18n.setLanguage('en')
  })

  it('translates labels with fallbacks, strips shortcuts/emojis, and formats tour speed', () => {
    expect(trControlCenter('controls.showOrbits', 'Fallback')).toBe(i18n.t('controls.showOrbits'))
    expect(trControlCenter('controls.missingKeyXYZ', 'Fallback')).toBe('Fallback')

    expect(cleanControlLabel('ui.audioAmbience', 'Audio (S)')).not.toContain('(S)')
    expect(getQuickTargetChipLabel('ISS (International Space Station)', 'Spacecraft')).toBe('ISS')
    expect(getQuickTargetChipLabel('Mars', 'Planet')).toBe('Mars')

    expect(formatTourSpeedText(12)).toContain('12')
    vi.spyOn(i18n, 't').mockReturnValue('ui.secPerBody')
    expect(formatTourSpeedText(8)).toBe('8s / body')
  })

  it('handles fullscreen enter and exit requests safely even when rejected', () => {
    const reqSpy = vi.fn(() => Promise.reject(new Error('denied')))
    const exitSpy = vi.fn(() => Promise.reject(new Error('denied')))
    const origFs = Object.getOwnPropertyDescriptor(document, 'fullscreenElement')
    const origReq = document.documentElement.requestFullscreen
    const origExit = document.exitFullscreen

    try {
      Object.defineProperty(document, 'fullscreenElement', { value: null, configurable: true })
      document.documentElement.requestFullscreen = reqSpy
      document.exitFullscreen = exitSpy

      setFullscreen(true)
      expect(reqSpy).toHaveBeenCalledTimes(1)

      Object.defineProperty(document, 'fullscreenElement', {
        value: document.documentElement,
        configurable: true,
      })
      setFullscreen(false)
      expect(exitSpy).toHaveBeenCalledTimes(1)
    } finally {
      document.documentElement.requestFullscreen = origReq
      document.exitFullscreen = origExit
      if (origFs) {
        Object.defineProperty(document, 'fullscreenElement', origFs)
      } else {
        Object.defineProperty(document, 'fullscreenElement', { value: null, configurable: true })
      }
    }
  })

  it('builds section headings and toggle rows with accessible icons, infoOptionId, and slot sync', () => {
    const heading = createSectionHeading('controls.speedPreset', 'Speed Presets')
    expect(
      heading.querySelector('[data-i18n-key="controls.speedPreset"]')?.textContent,
    ).toBeTruthy()

    const group = document.createElement('div')
    const onChange = vi.fn()
    const createInfoButton = vi.fn((id: string) => {
      const btn = document.createElement('button')
      btn.dataset.optionId = id
      return btn
    })
    const slotsSpy = vi.spyOn(HeaderSlotsManager, 'updateSlotStates').mockImplementation(() => {})
    const headerSlotsContainer = document.createElement('div')

    const ctx: ControlCenterPanelContext = {
      uiManager: { headerSlotsContainer } as unknown as UIManager,
      sceneManager: {} as unknown as SceneManager,
      switches: new Map(),
      presetButtons: new Map(),
      targetChipButtons: new Map(),
      camModeButtons: new Map(),
      configureTabPanel: vi.fn(),
      createInfoButton,
      syncSwitches: vi.fn(),
      syncTimePanel: vi.fn(),
      updateActiveTargetChips: vi.fn(),
      closeDrawer: vi.fn(),
      setTourSpeedDisplay: vi.fn(),
      setTourSlider: vi.fn(),
    }

    const input = appendToggleRow(group, ctx, {
      prop: 'tourMode',
      infoOptionId: 'cinematicTour',
      labelKey: 'controls.sections.autonomousTour',
      fallback: 'Autonomous Tour',
      iconHtml: '<svg></svg>',
      kbd: 'T',
      initial: false,
      stripShortcut: true,
      desktopOnly: true,
      onChange,
    })

    expect(createInfoButton).toHaveBeenCalledWith('cinematicTour', 'Autonomous Tour')
    expect(group.querySelector('.toggle-icon')?.getAttribute('aria-hidden')).toBe('true')
    expect(group.querySelector('.ctrl-row-toggle.desktop-only-control')).not.toBeNull()
    expect(ctx.switches.get('tourMode')).toBe(input)

    input.checked = true
    input.dispatchEvent(new Event('change'))
    expect(onChange).toHaveBeenCalledWith(true)
    expect(slotsSpy).toHaveBeenCalledTimes(1)
  })
})
