import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import { i18n } from '../../../i18n'
import { SceneManager } from '../../Scene/SceneManager'
import type { UITransportDeckHost } from './UITransportDeck'
import { UI_SPEED_TIERS, UITransportDeck } from './UITransportDeck'

describe('UITransportDeck', () => {
  let uiContainer: HTMLElement

  beforeEach(() => {
    i18n.setLanguage('en')
    uiContainer = document.createElement('div')
    document.body.appendChild(uiContainer)
  })

  afterEach(() => {
    uiContainer.remove()
    i18n.setLanguage('en')
  })

  function createHost(overrides: Partial<UITransportDeckHost> = {}): UITransportDeckHost {
    const sm = {
      simDate: new Date('2026-06-15T12:34:56Z'),
      timeScale: SceneManager.SPEED_PRESETS.oneDay,
      focusedBody: { data: { name: 'Earth' } },
      onTimeScaleChange: vi.fn(),
      getSpacecraftJourneyState: vi.fn(() => null),
      setSpacecraftJourneyPaused: vi.fn(),
      stopSpacecraftJourney: vi.fn(),
      getFormattedTimeSpeed: () => '1 day/s',
    } as unknown as SceneManager

    const host: UITransportDeckHost = {
      sceneManager: sm,
      uiContainer,
      previousTimeSpeed: null,
      fastOrbiterSavedTimeScale: null,
      _modal: { syncSimDate: vi.fn() },
      minimap: { invalidate: vi.fn() },
      controlCenter: { syncTimePanel: vi.fn() },
      audioManager: { playTick: vi.fn() },
      applySimDateChange: vi.fn(),
      pauseSimulationPreservingSpeed: vi.fn(),
      dismissOverlaysForDatePicker: vi.fn(),
      syncTransportState: vi.fn(),
      slowDown: vi.fn(),
      speedUp: vi.fn(),
      togglePause: vi.fn(),
      updateJourneyHud: vi.fn(),
      ...overrides,
    }
    return host
  }

  it('steps through speed tiers, toggles pause/journey pause, syncs UTC clock frames, and updates translations', () => {
    const host = createHost()
    const deck = new UITransportDeck(host)

    // Initial frame sync populates UTC clock and modal simDate
    deck.updateFrame(100)
    expect(deck.timeBadge.textContent).toContain('12:34:56')
    expect(host._modal!.syncSimDate).toHaveBeenCalledTimes(1)

    // Speed up to oneWeek, then oneMonth (max)
    deck.speedUp()
    expect(host.sceneManager.timeScale).toBe(SceneManager.SPEED_PRESETS.oneWeek)
    deck.speedUp()
    expect(host.sceneManager.timeScale).toBe(UI_SPEED_TIERS[UI_SPEED_TIERS.length - 1])
    expect(deck.speedUpBtn.disabled).toBe(true)

    // Slow down back to paused
    for (let i = 0; i < UI_SPEED_TIERS.length; i++) {
      deck.slowDown()
    }
    expect(host.sceneManager.timeScale).toBe(0)
    expect(deck.slowDownBtn.disabled).toBe(true)

    // Toggle pause restores saved speed, then pauses again
    deck.togglePause()
    expect(host.sceneManager.timeScale).toBeGreaterThan(0)
    deck.togglePause()
    expect(host.sceneManager.timeScale).toBe(0)

    // Toggle pause during active spacecraft journey pauses journey instead of sim clock
    ;(host.sceneManager.getSpacecraftJourneyState as ReturnType<typeof vi.fn>).mockReturnValueOnce({
      isComplete: false,
      isPaused: false,
    })
    deck.togglePause()
    expect(host.sceneManager.setSpacecraftJourneyPaused).toHaveBeenCalledWith(true)
    expect(host.updateJourneyHud).toHaveBeenCalledTimes(1)

    // applyTimeSpeed > 0 stops active journey
    ;(host.sceneManager.getSpacecraftJourneyState as ReturnType<typeof vi.fn>).mockReturnValueOnce({
      isComplete: false,
      isPaused: false,
    })
    deck.applyTimeSpeed(SceneManager.SPEED_PRESETS.oneHour)
    expect(host.sceneManager.stopSpacecraftJourney).toHaveBeenCalledWith(false)

    // Locale change refreshes ARIA labels and text
    i18n.setLanguage('de')
    deck.updateTranslations()
    expect(deck.liveIndicator.title).toBe(i18n.t('ui.liveRealTime'))

    // Mark synced & dispose cleanly
    deck.markSimDateSynced(new Date('2026-06-16T00:00:00Z'))
    deck.dispose()
    expect(uiContainer.querySelector('.date-panel-hud')).toBeNull()
  })
})
