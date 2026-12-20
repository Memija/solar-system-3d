import { afterEach, beforeEach, describe, expect, it } from 'vitest'

import { i18n } from '../../../i18n'
import type { ControlCenterTab } from '../../../types'
import type { SceneManager } from '../../Scene/SceneManager'
import type { UIManager } from '../../UIManager'
import { CONTROL_CENTER_SPEED_PRESETS } from '../panels/ControlCenterPanelHelpers'
import type { ControlCenterSyncState } from './ControlCenterSync'
import {
  getControlCenterTabLabel,
  syncControlCenterSwitches,
  syncControlCenterTimePanel,
  updateControlCenterTranslations,
} from './ControlCenterSync'

describe('ControlCenterSync', () => {
  beforeEach(() => {
    i18n.setLanguage('en')
  })

  afterEach(() => {
    i18n.setLanguage('en')
  })

  it('resolves labels for all 6 tabs and matches every speed preset bucket', () => {
    const tabs: ControlCenterTab[] = ['target', 'time', 'layers', 'camera', 'optics', 'system']
    for (const tab of tabs) {
      expect(getControlCenterTabLabel(tab).length).toBeGreaterThan(0)
    }

    const keys = ['realTime', 'oneHour', 'oneDay', 'oneWeek', 'oneMonth']
    const presetButtons = new Map<string, HTMLElement>(
      keys.map((k) => [k, document.createElement('button')]),
    )

    const expectActive = (speed: number, expected: string | null) => {
      syncControlCenterTimePanel({ timeScale: speed } as unknown as SceneManager, presetButtons)
      for (const [k, btn] of presetButtons) {
        expect(btn.classList.contains('active')).toBe(k === expected)
      }
    }

    expectActive(0, null)
    expectActive(CONTROL_CENTER_SPEED_PRESETS.realTime, 'realTime')
    expectActive(CONTROL_CENTER_SPEED_PRESETS.oneHour, 'oneHour')
    expectActive(CONTROL_CENTER_SPEED_PRESETS.oneDay, 'oneDay')
    expectActive(CONTROL_CENTER_SPEED_PRESETS.oneWeek, 'oneWeek')
    expectActive(CONTROL_CENTER_SPEED_PRESETS.oneMonth, 'oneMonth')
    expectActive(9999, null)
  })

  it('syncs switches, camera modes, and translates all drawer elements cleanly', () => {
    const drawer = document.createElement('div')
    const hint = document.createElement('span')
    hint.className = 'toggle-info-hint'
    hint.dataset.i18nKey = 'controls.showOrbits'
    const stripped = document.createElement('span')
    stripped.dataset.i18nKey = 'ui.audioAmbience'
    stripped.dataset.stripShortcut = 'true'
    const unknownKeyEl = document.createElement('span')
    unknownKeyEl.dataset.i18nKey = 'controls.nonexistentXYZ'
    const infoBtn = document.createElement('button')
    infoBtn.className = 'ctrl-info-btn'
    infoBtn.dataset.optionId = 'showOrbits'
    drawer.append(hint, stripped, unknownKeyEl, infoBtn)

    const sw = document.createElement('input')
    sw.type = 'checkbox'
    sw.dataset.labelKey = 'ui.audioAmbience'
    sw.dataset.stripShortcut = 'true'

    const orbitBtn = document.createElement('button')
    const surfaceBtn = document.createElement('button')
    const detachBtn = document.createElement('button')
    const tourSliderEl = document.createElement('input')
    const tourSpeedDisplay = document.createElement('span')

    const state: ControlCenterSyncState = {
      uiManager: {
        minimap: { isVisible: true },
        performanceMonitor: { getVisible: () => true },
        audioManager: { getAudioEnabled: () => true },
      } as unknown as UIManager,
      sceneManager: {
        showOrbits: true,
        showMoons: true,
        showAsteroids: true,
        showKuiperBelt: true,
        showDwarfPlanets: true,
        showComets: true,
        showSpacecrafts: true,
        showMeteors: false,
        showTrails: true,
        showHabitableZone: false,
        showEclipticGrid: false,
        realisticLighting: true,
        showAxes: false,
        realisticDistances: false,
        tourMode: false,
        tourInterval: 8,
        surfaceViewBody: { data: { name: 'Earth' } },
      } as unknown as SceneManager,
      drawerElement: drawer,
      mainTitleEl: document.createElement('h2'),
      subTitleEl: document.createElement('span'),
      closeBtnEl: document.createElement('button'),
      tourSpeedDisplay,
      tourSliderEl,
      tabButtons: new Map([['target', document.createElement('button')]]),
      switches: new Map([['audio', sw]]),
      presetButtons: new Map([['realTime', document.createElement('button')]]),
      targetChipButtons: new Map(),
      camModeButtons: new Map([
        ['orbit', orbitBtn],
        ['surface', surfaceBtn],
        ['detach', detachBtn],
      ]),
    }

    // Null sceneManager exits safely
    expect(() =>
      syncControlCenterSwitches({ ...state, sceneManager: null as unknown as SceneManager }),
    ).not.toThrow()

    syncControlCenterSwitches(state)
    expect(surfaceBtn.classList.contains('active')).toBe(true)
    expect(tourSliderEl.value).toBe('7')
    expect(sw.checked).toBe(true)

    i18n.setLanguage('de')
    updateControlCenterTranslations(state)
    expect(hint.title).toBe(i18n.t('controls.showOrbits'))
    expect(stripped.textContent).not.toContain('(S)')
    expect(sw.getAttribute('aria-label')).not.toContain('(S)')
    expect(infoBtn.getAttribute('aria-label')).toContain(':')
  })
})
