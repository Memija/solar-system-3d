import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import { i18n } from '../../../i18n'
import type {
  SceneManager,
  SpacecraftJourneyPhase,
  SpacecraftJourneyState,
} from '../../Scene/SceneManager'
import { UIJourneyHud } from './UIJourneyHud'

function createJourneyState(
  overrides: Partial<SpacecraftJourneyState> = {},
): SpacecraftJourneyState {
  return {
    spacecraftName: 'Voyager 1',
    startMs: Date.UTC(1977, 8, 5),
    endMs: Date.UTC(2026, 0, 1),
    progress: 0.425,
    phase: 'cruise',
    isPaused: false,
    isComplete: false,
    ...overrides,
  } as unknown as SpacecraftJourneyState
}

describe('UIJourneyHud', () => {
  let uiContainer: HTMLElement

  beforeEach(() => {
    i18n.setLanguage('en')
    uiContainer = document.createElement('div')
    document.body.appendChild(uiContainer)
  })

  afterEach(() => {
    vi.restoreAllMocks()
    uiContainer.remove()
    i18n.setLanguage('en')
  })

  it('mounts hidden initially, updates on active journey state and measure HUD flag, and hides when cleared', () => {
    let currentState: SpacecraftJourneyState | null = null
    let measureVisible = false
    const sceneManager = {
      simDate: new Date('1998-06-10T00:00:00Z'),
      getSpacecraftJourneyState: vi.fn(() => currentState),
      seekSpacecraftJourney: vi.fn(),
      setSpacecraftJourneyPaused: vi.fn(),
      replaySpacecraftJourney: vi.fn(),
      stopSpacecraftJourney: vi.fn(),
    } as unknown as SceneManager

    const hud = new UIJourneyHud({
      sceneManager,
      uiContainer,
      isMeasureHudVisible: () => measureVisible,
    })

    // Calling update() before init() is a safe no-op
    expect(() => hud.update()).not.toThrow()

    hud.init()
    const bar = uiContainer.querySelector<HTMLElement>('#journeyHudBar')
    expect(bar).not.toBeNull()
    expect(bar?.style.display).toBe('none')

    // Calling init() again reuses the existing HUD bar without duplicating DOM
    hud.init()
    expect(uiContainer.querySelectorAll('#journeyHudBar')).toHaveLength(1)

    // Active journey state via sceneManager.onJourneyStateChange callback
    currentState = createJourneyState({ phase: 'interstellar', progress: 0.425 })
    measureVisible = true
    sceneManager.onJourneyStateChange?.(currentState)

    expect(bar?.style.display).toBe('flex')
    expect(bar?.classList.contains('has-measure-hud')).toBe(true)
    expect(bar?.querySelector('.journey-hud-name')?.textContent).toBe('Voyager 1')
    expect(bar?.querySelector('.journey-hud-date')?.textContent).toBe('1998-06-10')
    expect(bar?.querySelector('.journey-hud-phase')?.getAttribute('data-phase')).toBe(
      'interstellar',
    )
    const slider = bar?.querySelector<HTMLInputElement>('.journey-hud-scrubber')
    expect(slider?.value).toBe('425')
    expect(slider?.style.getPropertyValue('--journey-pct')).toBe('42.5%')

    // Falls back to state.startMs when sceneManager.simDate is missing
    sceneManager.simDate = undefined as unknown as Date
    hud.update()
    expect(bar?.querySelector('.journey-hud-date')?.textContent).toBe('1977-09-05')

    // Clearing state hides HUD bar
    currentState = null
    hud.update()
    expect(bar?.style.display).toBe('none')

    hud.dispose()
    expect(uiContainer.querySelector('#journeyHudBar')).toBeNull()
    expect(sceneManager.onJourneyStateChange).toBeUndefined()
    expect(() => hud.dispose()).not.toThrow()
  })

  it('wires scrubber seeking, play/pause/complete transitions, replay, and close actions', () => {
    let currentState: SpacecraftJourneyState | null = null
    const onJourneyPlay = vi.fn()
    const seekSpacecraftJourney = vi.fn()
    const setSpacecraftJourneyPaused = vi.fn((paused: boolean) => {
      if (currentState) {
        currentState = { ...currentState, isPaused: paused }
      }
    })
    const replaySpacecraftJourney = vi.fn(() => {
      if (currentState) {
        currentState = { ...currentState, isPaused: false, isComplete: false, progress: 0 }
      }
    })
    const stopSpacecraftJourney = vi.fn(() => {
      currentState = null
    })

    const sceneManager = {
      simDate: new Date('2005-01-14T00:00:00Z'),
      getSpacecraftJourneyState: vi.fn(() => currentState),
      seekSpacecraftJourney,
      setSpacecraftJourneyPaused,
      replaySpacecraftJourney,
      stopSpacecraftJourney,
    } as unknown as SceneManager

    const hud = new UIJourneyHud({
      sceneManager,
      uiContainer,
      isMeasureHudVisible: () => false,
      onJourneyPlay,
    })
    hud.init()

    const bar = uiContainer.querySelector<HTMLElement>('#journeyHudBar')!
    const slider = bar.querySelector<HTMLInputElement>('.journey-hud-scrubber')!
    const playPauseBtn = bar.querySelector<HTMLButtonElement>('.play-pause-btn')!
    const replayBtn = bar.querySelector<HTMLButtonElement>('.replay-btn')!
    const closeBtn = bar.querySelector<HTMLButtonElement>('.close-btn')!

    // Clicking play/pause when no active state returns early
    playPauseBtn.click()
    expect(setSpacecraftJourneyPaused).not.toHaveBeenCalled()
    expect(replaySpacecraftJourney).not.toHaveBeenCalled()
    expect(onJourneyPlay).not.toHaveBeenCalled()

    // Active running state -> pause does NOT trigger onJourneyPlay
    currentState = createJourneyState({ isPaused: false, isComplete: false })
    hud.update()
    playPauseBtn.click()
    expect(setSpacecraftJourneyPaused).toHaveBeenCalledWith(true)
    expect(onJourneyPlay).not.toHaveBeenCalled()
    expect(playPauseBtn.getAttribute('aria-label')).toBe(i18n.t('journey.play'))

    // Paused state -> resume triggers onJourneyPlay
    playPauseBtn.click()
    expect(setSpacecraftJourneyPaused).toHaveBeenCalledWith(false)
    expect(onJourneyPlay).toHaveBeenCalledTimes(1)
    expect(playPauseBtn.getAttribute('aria-label')).toBe(i18n.t('journey.pause'))

    // Completed state -> play/pause button replays and triggers onJourneyPlay
    currentState = createJourneyState({ isComplete: true, progress: 1, phase: 'arrived' })
    hud.update()
    expect(bar.classList.contains('is-complete')).toBe(true)
    playPauseBtn.click()
    expect(replaySpacecraftJourney).toHaveBeenCalledTimes(1)
    expect(onJourneyPlay).toHaveBeenCalledTimes(2)
    expect(bar.classList.contains('is-complete')).toBe(false)

    // Scrubber input seeks normalized fraction
    slider.value = '750'
    slider.dispatchEvent(new Event('input'))
    expect(seekSpacecraftJourney).toHaveBeenCalledWith(0.75)

    // Replay button replays and triggers onJourneyPlay
    replayBtn.click()
    expect(replaySpacecraftJourney).toHaveBeenCalledTimes(2)
    expect(onJourneyPlay).toHaveBeenCalledTimes(3)

    // Close button stops journey and hides HUD
    closeBtn.click()
    expect(stopSpacecraftJourney).toHaveBeenCalledWith(true)
    expect(bar.style.display).toBe('none')

    hud.dispose()
  })

  it('refreshes localized labels on invalidateTranslations and handles unknown phase fallbacks', () => {
    let currentState = createJourneyState({ phase: 'launch', isPaused: false })
    const sceneManager = {
      simDate: new Date('1977-09-05T00:00:00Z'),
      getSpacecraftJourneyState: vi.fn(() => currentState),
    } as unknown as SceneManager

    const hud = new UIJourneyHud({
      sceneManager,
      uiContainer,
      isMeasureHudVisible: () => false,
    })
    hud.init()

    const bar = uiContainer.querySelector<HTMLElement>('#journeyHudBar')!
    const phaseEl = bar.querySelector<HTMLElement>('.journey-hud-phase')!

    const enPhase = phaseEl.textContent
    const enReplay = bar.querySelector('.replay-btn .journey-btn-label')?.textContent

    i18n.setLanguage('de')
    hud.invalidateTranslations()
    hud.update()

    const deReplay = bar.querySelector('.replay-btn .journey-btn-label')?.textContent
    expect(phaseEl.textContent).toBe(i18n.t('journey.phaseLaunch'))
    expect(phaseEl.textContent).not.toBe(enPhase)
    expect(deReplay).toBe(i18n.t('journey.replay'))
    expect(deReplay).not.toBe(enReplay)

    // Unknown phase falls back safely to Deep Space Cruise
    i18n.setLanguage('en')
    currentState = createJourneyState({
      phase: 'custom-unknown' as SpacecraftJourneyPhase,
    })
    hud.update()
    expect(phaseEl.textContent).toBe(i18n.t('journey.phaseCruise'))

    hud.dispose()
  })
})
